#!/usr/bin/env node
/**
 * Design-library kit setup: installs the kit into a target repo, or updates an existing install.
 * It never commits, never pushes, and never overwrites a file it did not put there.
 *
 *   npx github:wugweb-git/tokenweb#design-library-kit <target-repo> [options]
 *   node setup.mjs <target-repo> [options]
 *
 * Options
 *   --base <branch>        branch the setup branch starts from (checked on GitHub; default: the remote's default branch)
 *   --branches a,b         branches the workflow runs on (default: the remote's default branch)
 *   --update               upgrade an existing install: replace the scanner and workflow, keep config, docs, baseline
 *   --hook                 also install the pre-commit hook
 *   --dry-run              show the plan, change nothing
 *   --force                on a fresh install, overwrite files that differ (they are listed first)
 *   --no-verify-pins       skip checking that the pinned GitHub Action versions exist
 *   --hosts                keep the kit's own commits from starting app builds: sets each host's skip rule
 *                          (vercel.json, netlify.toml; Cloudflare Workers by API with CLOUDFLARE_API_TOKEN)
 *   --pages                publish the library at https://<owner>.github.io/<repo>/ (turns on GitHub Pages with
 *                          your gh sign-in; prints the commands if gh isn't available)
 *   --auto                 do the whole first setup: new branch, install, scan, apply the safe setup hints,
 *                          scan again, save the baseline, commit locally. Never pushes. Needs no uncommitted
 *                          changes to tracked files.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const KIT = path.join(HERE, 'kit');
const VERSION = fs.readFileSync(path.join(HERE, 'VERSION'), 'utf8').trim();
const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : null; };
const flag = (k) => argv.includes('--' + k);
const target = argv.find((a, i) => !a.startsWith('--') && !['--base', '--branches'].includes(argv[i - 1]));
const dry = flag('dry-run'), update = flag('update'), force = flag('force'), auto = flag('auto') && !flag('dry-run');

const out = { did: [], kept: [], warn: [], next: [] };
const die = (msg) => { console.error(`design-library-kit setup: ${msg}`); process.exit(1); };
const git = (args, cwd = root) => { try { return execSync(`git ${args}`, { cwd, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return null; } };

if (+process.versions.node.split('.')[0] < 18) die(`needs Node 18 or later; this is ${process.version}.`);
if (!target) die('name the target repo folder, for example:  npx github:wugweb-git/tokenweb#design-library-kit ../my-app');
const root = path.resolve(target);
if (!fs.existsSync(root)) die(`${root} does not exist.`);
if (git('rev-parse --is-inside-work-tree') !== 'true') die(`${root} is not a git repository.`);
if (git('rev-parse --show-toplevel') !== fs.realpathSync(root)) die(`run it on the repo root (${git('rev-parse --show-toplevel')}), not a subfolder.`);
if (fs.existsSync(path.join(root, '.partition-tokenweb')) || fs.existsSync(path.join(root, '.partition-design-library-kit'))) die('this is the TokenWeb repo (or the kit\'s own branch). The kit is never installed there.');

// ---------- branches: what exists on GitHub, and which the workflow runs on ----------
const remote = git('remote get-url origin');
let defaultBranch = null;
if (remote) {
  const sym = git('ls-remote --symref origin HEAD');
  defaultBranch = (sym && (sym.match(/ref: refs\/heads\/(\S+)\s+HEAD/) || [])[1]) || null;
  if (!defaultBranch) out.warn.push('could not read the default branch from GitHub (offline or no access); pass --branches to be explicit.');
} else out.warn.push('no "origin" remote, so branches on GitHub could not be checked.');
const base = opt('base') || defaultBranch;
if (remote && base) {
  const exists = git(`ls-remote --heads origin ${base}`);
  if (exists === '') die(`branch "${base}" does not exist on GitHub (${remote}). Remote branches: ${(git('ls-remote --heads origin') || '').split('\n').map((l) => l.split('refs/heads/')[1]).filter(Boolean).join(', ') || 'none'}. Pass --base with one of them.`);
}
const branches = (opt('branches') || defaultBranch || 'main').split(',').map((s) => s.trim()).filter(Boolean);

// ---------- --auto: start a branch before anything is written ----------
const setupBranch = update ? `design-library/update-${VERSION}` : 'design-library/setup';
if (auto) {
  if ((git('status --porcelain --untracked-files=no') || '') !== '') die('--auto needs a clean working tree (commit or stash your changes first), so the setup commit holds only the kit.');
  if (git(`rev-parse --verify -q refs/heads/${setupBranch}`)) die(`branch ${setupBranch} already exists. Delete it or run without --auto.`);
  const from = remote && base ? `origin/${base}` : '';
  if (from) git(`fetch -q origin ${base}`);
  if (git(`switch -q -c ${setupBranch} ${from}`) === null) die(`could not create branch ${setupBranch}${from ? ` from ${from}` : ''}.`);
  out.did.push(`created branch ${setupBranch}${from ? ` from ${from}` : ''}`);
}

// ---------- files ----------
const listFiles = (dir, rel = '') => fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? listFiles(dir, path.join(rel, e.name)) : [path.join(rel, e.name)]));
const kitFiles = listFiles(KIT);
// On update these are replaced; everything else (config, docs, baseline) belongs to the repo and is kept.
const MANAGED = (f) => f.startsWith(path.join('scripts', 'design-library') + path.sep) || f === path.join('.github', 'workflows', 'design-library.yml') || f === path.join('.github', 'workflows', 'design-library-update.yml') || f === path.join('.github', 'dependabot.yml') || f.startsWith(path.join('.claude', 'skills', 'design-library'));
const installed = fs.existsSync(path.join(root, 'scripts', 'design-library', 'build-model.mjs'));
if (installed && !update) die(`the kit is already installed (version ${(() => { try { return fs.readFileSync(path.join(root, 'scripts/design-library/VERSION'), 'utf8').trim(); } catch { return 'unknown'; } })()}). Use --update to upgrade it to ${VERSION}.`);
if (!installed && update) die('the kit is not installed yet; run without --update.');

const conflicts = [];
const plan = [];
for (const f of kitFiles) {
  const src = path.join(KIT, f), dst = path.join(root, f);
  let content = fs.readFileSync(src);
  if (f === path.join('.github', 'workflows', 'design-library.yml')) content = Buffer.from(String(content).replace(/branches: \[main\][^\n]*/, `branches: [${branches.join(', ')}]`));
  const exists = fs.existsSync(dst);
  if (update) {
    if (!MANAGED(f)) { if (!exists) plan.push([f, content, 'added']); else out.kept.push(f); continue; }
    if (f === path.join('.github', 'workflows', 'design-library.yml') && exists) { // keep the repo's own branch list
      const mine = (fs.readFileSync(dst, 'utf8').match(/branches: \[[^\]]*\]/) || [])[0];
      if (mine) content = Buffer.from(String(content).replace(/branches: \[[^\]]*\]/, mine));
    }
    if (!exists || !fs.readFileSync(dst).equals(content)) plan.push([f, content, exists ? 'updated' : 'added']);
    continue;
  }
  if (exists && !fs.readFileSync(dst).equals(content)) conflicts.push(f);
  else if (!exists) plan.push([f, content, 'added']);
}
if (conflicts.length && !force) die(`these files already exist and differ, so nothing was changed:\n  ${conflicts.join('\n  ')}\nMove them aside, or pass --force to overwrite them.`);
for (const f of conflicts) plan.push([f, fs.readFileSync(path.join(KIT, f)), 'overwritten']);
for (const [f, content, how] of plan) { out.did.push(`${how} ${f}`); if (!dry) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), content); } }
if (update) { // drop scanner files that no longer exist in this version
  const now = new Set(kitFiles);
  for (const f of listFiles(root, path.join('scripts', 'design-library'))) if (!now.has(f) && /\.(mjs|md)$|^VERSION$/.test(path.basename(f)) && f !== path.join('scripts', 'design-library', 'README.md')) { out.did.push(`removed ${f} (not in ${VERSION})`); if (!dry) fs.rmSync(path.join(root, f)); }
}

// ---------- .claude/ ignored? ----------
if (git('check-ignore -q .claude/skills/design-library/SKILL.md') !== null) {
  out.warn.push('.claude/ is gitignored, so the skill file would be left out of commits.');
  out.next.push('git add -f .claude/skills/design-library/SKILL.md');
}

// ---------- npm scripts, .gitignore, hook ----------
if (!dry) {
  const r = spawnSync(process.execPath, [path.join(root, 'scripts/design-library/install.mjs'), '--root', root, ...(flag('hook') ? ['--hook'] : [])], { cwd: root, encoding: 'utf8' });
  out.did.push(...r.stdout.split('\n').filter((l) => /^\s{2}\S/.test(l)).map((l) => l.trim()));
} else out.did.push('(dry run) would run scripts/design-library/install.mjs' + (flag('hook') ? ' --hook' : ''));

// ---------- pinned action versions ----------
if (!flag('no-verify-pins')) {
  const wf = fs.readFileSync(path.join(KIT, '.github/workflows/design-library.yml'), 'utf8');
  const pins = [...new Set([...wf.matchAll(/uses:\s*([\w-]+\/[\w-]+)@([\w.]+)/g)].map((m) => `${m[1]}@${m[2]}`))];
  const missing = [];
  for (const p of pins) { const [repo, v] = p.split('@'); const r = git(`ls-remote --tags https://github.com/${repo} refs/tags/${v}`, HERE); if (r === null) { out.warn.push('could not reach GitHub to check action pins; skipped.'); break; } if (!r) missing.push(p); }
  if (missing.length) out.warn.push(`these pinned actions do not exist: ${missing.join(', ')}. Update them in .github/workflows/design-library.yml.`); else if (pins.length) out.did.push(`checked ${pins.length} pinned action versions: all exist`);
}

// ---------- self-test ----------
if (!dry) { const t = spawnSync(process.execPath, [path.join(root, 'scripts/design-library/test.mjs')], { encoding: 'utf8' }); const last = t.stdout.trim().split('\n').pop(); if (t.status !== 0) die(`self-test failed: ${last}`); out.did.push(`self-test: ${last}`); }

// ---------- hosting: which hosts would build on the kit's commits, and their skip rules ----------
let hostTodo = [];
if (!dry) {
  const h = spawnSync(process.execPath, [path.join(root, 'scripts/design-library/hosts.mjs'), '--json', ...(flag('hosts') ? ['--apply'] : [])], { cwd: root, encoding: 'utf8', env: process.env });
  let hr = []; try { hr = JSON.parse(h.stdout.trim().split('\n').pop()); } catch {}
  for (const r of hr) { if (r.state === 'done') out.did.push(`${r.host}: ${r.msg}`); else if (r.state === 'todo' || r.state === 'manual' || r.state === 'error') { out.warn.push(`${r.host}: ${r.msg}`); hostTodo.push(r); } }
  if (hostTodo.length && !flag('hosts')) out.warn.push('Run setup with --hosts (or npm run design-library:hosts -- --apply) so the kit\'s commits don\'t start app builds.');
}

// ---------- --auto: scan, tune, baseline, commit ----------
let waiting = [];
if (auto) {
  const node = (args) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8' });
  const scan = () => { const r = node(['scripts/design-library/build-model.mjs']); if (r.status === 2) die(`the scan crashed:\n${(r.stderr || r.stdout).trim().split('\n').slice(-5).join('\n')}`); return r; };
  scan(); out.did.push('first scan done');
  const t = node(['scripts/design-library/tune.mjs', '--json']);
  const info = JSON.parse(((t.stdout.match(/^@@TUNE (.*)$/m) || [])[1]) || '{"applied":0,"waiting":[],"conflicts":[]}');
  waiting = info.waiting;
  if (info.applied) { out.did.push(`applied ${info.applied} safe setup hint${info.applied > 1 ? 's' : ''} to design-library.config.json`); scan(); out.did.push('scanned again with the tuned config'); }
  if (!update) { const b = node(['scripts/design-library/build-model.mjs', '--update-baseline']); if (b.status === 0) out.did.push('saved design-library.baseline.json'); else out.warn.push('could not save the baseline; run npm run design-library:baseline'); }
  const files = [...new Set([...plan.map(([f]) => f), 'package.json', '.gitignore', 'design-library.config.json', 'design-library.baseline.json', 'vercel.json', 'netlify.toml', 'eslint.config.js', 'eslint.config.mjs', 'eslint.config.cjs', 'eslint.config.ts', '.prettierignore', '.eslintignore', '.stylelintignore', '.biomeignore'])].filter((f) => fs.existsSync(path.join(root, f)));
  const removed = out.did.filter((l) => l.startsWith('removed ')).map((l) => l.split(' ')[1]);
  const ignoredSkill = git('check-ignore -q .claude/skills/design-library/SKILL.md') !== null;
  const q = (f) => `"${f}"`;
  git(`add -- ${files.filter((f) => !(ignoredSkill && f.startsWith('.claude/'))).map(q).join(' ')}`);
  if (removed.length) git(`add -A -- ${removed.map(q).join(' ')}`);
  if (ignoredSkill) git('add -f .claude/skills/design-library/SKILL.md');
  out.next = out.next.filter((l) => !l.startsWith('git add -f'));
  const msg = update ? `Update design-library kit to ${VERSION}` : `Add design-library kit ${VERSION}`;
  if (git(`commit -q -m "${msg}"`) === null) out.warn.push('could not commit (is git user.name / user.email set?). The files are staged; commit them yourself.');
  else out.did.push(`committed "${msg}" on ${setupBranch} (generated design-library/ output not included)`);
}

// ---------- --pages: GitHub Pages from Actions, plus the switch the workflow reads ----------
let pagesUrl = null;
if (flag('pages') && !dry) {
  const slugP = (remote || '').replace(/\.git$/, '').match(/github\.com[:/](.+\/.+)$/)?.[1];
  const cmds = slugP ? [`gh api -X POST repos/${slugP}/pages -f build_type=workflow   # or -X PUT if Pages is already on`, `gh variable set DESIGN_LIBRARY_PAGES --body true -R ${slugP}`] : [];
  const gh = (a) => { try { return execSync(`gh ${a}`, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim(); } catch (e) { return null; } };
  if (!slugP) out.warn.push('--pages: no GitHub remote, so Pages could not be set up.');
  else if (gh('auth status') === null) { out.warn.push('--pages: gh is not installed or not signed in. Run these once:'); out.warn.push(...cmds.map((c) => '  ' + c)); }
  else {
    const on = gh(`api repos/${slugP}/pages -X PUT -f build_type=workflow`) !== null || gh(`api repos/${slugP}/pages -X POST -f build_type=workflow`) !== null;
    const v = gh(`variable set DESIGN_LIBRARY_PAGES --body true -R ${slugP}`) !== null;
    if (on && v) { const [o, r] = slugP.split('/'); pagesUrl = `https://${o.toLowerCase()}.github.io/${r}/`; out.did.push(`GitHub Pages on (source: GitHub Actions); the next run on ${defaultBranch || 'the default branch'} publishes ${pagesUrl}`); }
    else { out.warn.push('--pages: gh could not change the Pages settings (needs admin on the repo). Run these once:'); out.warn.push(...cmds.map((c) => '  ' + c)); }
  }
}

// ---------- report ----------
const slug = (remote || '').replace(/\.git$/, '').match(/github\.com[:/](.+\/.+)$/)?.[1];
console.log(`design-library-kit ${VERSION} ${update ? 'update' : 'install'}${dry ? ' (dry run: nothing changed)' : ''} in ${root}`);
const runsOn = update ? ((fs.existsSync(path.join(root, '.github/workflows/design-library.yml')) && (fs.readFileSync(path.join(root, '.github/workflows/design-library.yml'), 'utf8').match(/branches: \[([^\]]*)\]/) || [])[1]) || branches.join(', ')) : branches.join(', ');
console.log(`Branches: base ${base || '(unknown)'} · workflow runs on [${runsOn}]${defaultBranch ? ` · GitHub default ${defaultBranch}` : ''}`);
if (out.did.length) console.log(`\n${dry ? 'Would do' : 'Done'}:\n  ${out.did.join('\n  ')}`);
if (out.kept.length) console.log(`\nKept as they are (this repo's own): ${out.kept.join(', ')}`);
if (out.warn.length) console.log(`\nWarnings:\n  ${out.warn.join('\n  ')}`);
if (auto) {
  out.next = [`git push -u origin ${setupBranch}`, `then open a pull request into ${base || 'your default branch'}, or merge it directly`];
  if (waiting.length) out.next.push(`Decide these (npm run design-library:tune -- --accept <code>, or edit design-library.config.json):\n    ${waiting.map((h) => `${h.code}: ${h.message}`).join('\n    ')}`);
  out.next.push('npm run design-library:doctor   # health check at any time');
  if (pagesUrl) out.next.push(`After the next run on the default branch, the library is at ${pagesUrl}`);
  if (slug) out.next.push(`After pushing, the run appears at https://github.com/${slug}/actions/workflows/design-library.yml`);
  console.log(`\nNext:\n  ${out.next.join('\n  ')}`);
} else if (!dry) {
  out.next.unshift(...(update ? [`git switch -c design-library/update-${VERSION}${base ? ` origin/${base}` : ''}`] : [`git switch -c design-library/setup${base ? ` origin/${base}` : ''}`]),
    'npm run design-library          # first scan',
    'npm run design-library:tune     # applies the safe setup hints, lists the ones that need your decision',
    ...(update ? [] : ['npm run design-library:baseline # once the config is right; commit design-library.baseline.json']),
    'git add -A && git commit -m "' + (update ? `Update design-library kit to ${VERSION}` : 'Add design-library kit') + '"   # do not commit design-library/ outputs; CI commits them');
  if (slug) out.next.push(`After pushing, the run appears at https://github.com/${slug}/actions/workflows/design-library.yml`);
  console.log(`\nNext:\n  ${out.next.join('\n  ')}`);
}
