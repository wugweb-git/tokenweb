#!/usr/bin/env node
/**
 * Design-library kit setup: installs the kit into a target repo, or updates an existing install.
 * It never overwrites a file it did not put there, and only pushes with --ship.
 *
 *   npx -y https://github.com/wugweb-git/tokenweb/releases/latest/download/design-library-kit.tgz <target-repo> [options]
 *   npx github:wugweb-git/tokenweb#design-library-kit <target-repo> [options]     (unreleased branch head)
 *   node setup.mjs <target-repo> [options]
 *
 * Install modes
 *   action (default for new installs): the repo's workflow calls the kit as a GitHub Action
 *     (uses: wugweb-git/tokenweb@dlk/v<major>), so no scanner files are copied in and every release
 *     reaches the repo without a pull request. The repo keeps only its config, docs and baseline.
 *   copy (--mode copy; existing copied installs stay copy): the scanner is copied into scripts/design-library/.
 *
 * The kit's tools, run from the package in the current repo (what the npm scripts call in action mode):
 *   design-library-kit scan [--strict | --update-baseline | --restore] · test · tune [...] · doctor [--offline] · hosts [--apply]
 *
 * Options
 *   --mode action|copy     how the kit runs (see above). On --update, switching a copied install to action
 *                          mode removes scripts/design-library/ and the weekly update workflow.
 *   --pin                  action mode: pin the workflow to this exact release (@dlk-vX.Y.Z) instead of
 *                          following every release of this major version (@dlk/vX)
 *   --preset a,b           merge starting settings into a new config: a name from presets/ (e.g. wugweb),
 *                          a JSON file, or an https URL. capacitor and design-sync apply on their own when
 *                          detected; --no-presets turns that off
 *   --ship                 --auto, then also push the branch, open the pull request, wait for the first
 *                          Design library run and print its result (needs gh, signed in)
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
const PINNED = process.argv.includes('--pinned') || !!process.env.DESIGN_LIBRARY_KIT_PINNED; // a pinned repo never moves to another release
const argv = process.argv.slice(2).filter((a) => a !== '--pinned');
const opt = (k) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : null; };
const flag = (k) => argv.includes('--' + k);
const target = argv.find((a, i) => !a.startsWith('--') && !['--base', '--branches', '--mode', '--preset'].includes(argv[i - 1]));
const dry = flag('dry-run'), update = flag('update'), force = flag('force');
const ship = flag('ship') && !dry, auto = (flag('auto') || ship) && !dry;
const MAJOR = VERSION.split('.')[0];
const PKG_LATEST = 'https://github.com/wugweb-git/tokenweb/releases/latest/download/design-library-kit.tgz';

// ---------- the kit's tools, run in the current repo: design-library-kit scan|test|tune|doctor [args] ----------
const TOOLS = { scan: 'build-model.mjs', test: 'test.mjs', tune: 'tune.mjs', doctor: 'doctor.mjs', hosts: 'hosts.mjs' };

// npx caches a package by its URL, so the fixed "latest" URL can keep serving an old copy. Check the newest release
// and, if this copy is older, run that release from its own URL (new to npx, so it is downloaded fresh). The tools stay
// within this major version (the repo's workflow follows dlk/v<major>); pinned repos and offline runs are left alone.
if (!PINNED) {
  let tags = '';
  try { tags = execSync('git ls-remote --tags https://github.com/wugweb-git/tokenweb "refs/tags/dlk-v*"', { stdio: ['ignore', 'pipe', 'ignore'], timeout: 15000 }).toString(); } catch { /* offline: use this copy */ }
  const cmpV = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
  const sameMajor = !!TOOLS[argv[0]];
  const newest = tags.split('\n').map((l) => (l.match(/refs\/tags\/dlk-v(\d+\.\d+\.\d+)$/) || [])[1]).filter((v) => v && (!sameMajor || v.split('.')[0] === MAJOR)).sort(cmpV).pop();
  if (newest && cmpV(newest, VERSION) > 0) {
    const url = `https://github.com/wugweb-git/tokenweb/releases/download/dlk-v${newest}/design-library-kit-${newest}.tgz`;
    console.error(`design-library-kit: this copy is ${VERSION} (npx had it cached); running ${newest}, the latest release, instead.`);
    const r = spawnSync('npx', ['-y', url, ...argv], { stdio: 'inherit', env: { ...process.env, DESIGN_LIBRARY_KIT_PINNED: '1' }, shell: process.platform === 'win32' });
    process.exit(r.status ?? 1);
  }
}
if (TOOLS[argv[0]]) {
  const r = spawnSync(process.execPath, [path.join(KIT, 'scripts', 'design-library', TOOLS[argv[0]]), ...argv.slice(1)], { cwd: process.cwd(), stdio: 'inherit' });
  process.exit(r.status ?? 1);
}

const out = { did: [], kept: [], warn: [], next: [] };
const die = (msg) => { console.error(`design-library-kit setup: ${msg}`); process.exit(1); };
const git = (args, cwd = root) => { try { return execSync(`git ${args}`, { cwd, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return null; } };

if (+process.versions.node.split('.')[0] < 18) die(`needs Node 18 or later; this is ${process.version}.`);
if (!target) die(`name the target repo folder, for example:  npx -y ${PKG_LATEST} ../my-app`);
const root = path.resolve(target);
if (!fs.existsSync(root)) die(`${root} does not exist.`);
if (git('rev-parse --is-inside-work-tree') !== 'true') {
  // Often run from the folder that holds the repos: name them, so the next command is obvious.
  const repos = fs.readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory() && fs.existsSync(path.join(root, e.name, '.git'))).map((e) => e.name).sort();
  die(`${root} is not a git repository.${repos.length ? `\nIt holds ${repos.length} repo${repos.length > 1 ? 's' : ''}; name the one to set up instead of ".", for example:\n  npx -y ${PKG_LATEST} ${(() => { const ex = path.join(root, repos.find((r) => !/\s/.test(r)) || repos[0]); return /\s/.test(ex) ? JSON.stringify(ex) : ex; })()} --dry-run\nRepos here: ${repos.slice(0, 30).join(', ')}${repos.length > 30 ? ', …' : ''}` : ' Run it inside a repo, or give the repo\'s path instead of ".".'}`);
}
if (git('rev-parse --show-toplevel') !== fs.realpathSync(root)) die(`run it on the repo root (${git('rev-parse --show-toplevel')}), not a subfolder.`);
if (fs.existsSync(path.join(root, '.partition-tokenweb')) || fs.existsSync(path.join(root, '.partition-design-library-kit'))) die('this is the TokenWeb repo (or the kit\'s own branch). The kit is never installed there.');

// ---------- what is installed, and which mode to use ----------
const WF = path.join('.github', 'workflows', 'design-library.yml');
const wfNow = fs.existsSync(path.join(root, WF)) ? fs.readFileSync(path.join(root, WF), 'utf8') : '';
const copyInstalled = fs.existsSync(path.join(root, 'scripts', 'design-library', 'build-model.mjs'));
const actionInstalled = /uses:\s*wugweb-git\/tokenweb@/.test(wfNow);
const installed = copyInstalled || actionInstalled;
if (opt('mode') && !['action', 'copy'].includes(opt('mode'))) die(`--mode is "action" or "copy", not "${opt('mode')}".`);
const mode = opt('mode') || (copyInstalled ? 'copy' : 'action');
const ACTION = mode === 'action';
// action mode: follow every release of this major version, or pin this exact release
const oldRef = (wfNow.match(/uses:\s*wugweb-git\/tokenweb@(\S+)/) || [])[1];
const pinned = flag('pin') || /^dlk-v/.test(oldRef || '');
const kitRef = pinned ? `dlk-v${VERSION}` : `dlk/v${MAJOR}`;
const PKG = process.env.DESIGN_LIBRARY_KIT_PKG || (pinned ? `https://github.com/wugweb-git/tokenweb/releases/download/dlk-v${VERSION}/design-library-kit-${VERSION}.tgz` : PKG_LATEST);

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
const slug = (remote || '').replace(/\.git$/, '').match(/github\.com[:/](.+\/.+)$/)?.[1];
const gh = (args, input) => { const r = spawnSync('gh', args, { cwd: root, encoding: 'utf8', input, timeout: 120000 }); return r.status === 0 ? r.stdout.trim() : null; };
if (ship) {
  if (!slug) die('--ship needs a GitHub "origin" remote.');
  if (gh(['auth', 'status']) === null) die('--ship needs the GitHub CLI, signed in (gh auth login). Or use --auto and push yourself.');
  if (!base) die('--ship needs to know the branch to open the pull request into; pass --base.');
}

// ---------- presets: starting settings for a new config ----------
const presets = [];
if (!update) {
  const pkgJson = (() => { try { return JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')); } catch { return {}; } })();
  const deps = { ...pkgJson.dependencies, ...pkgJson.devDependencies };
  const has = (d) => fs.existsSync(path.join(root, d));
  const found = [];
  if (!flag('no-presets')) {
    if (deps['@capacitor/core'] || fs.readdirSync(root).some((n) => /^capacitor\.config\.(ts|js|json)$/.test(n))) found.push(['capacitor', deps['@capacitor/core'] ? 'found @capacitor/core' : 'found capacitor.config']);
    if (has('.design-sync') || has('.ds-sync')) found.push(['design-sync', `found ${['.design-sync', '.ds-sync'].filter(has).join(', ')}`]);
  }
  const named = (opt('preset') || '').split(',').map((x) => x.trim()).filter(Boolean);
  const load = async (spec) => {
    if (/^https:\/\//.test(spec)) { const r = await fetch(spec); if (!r.ok) die(`--preset ${spec}: HTTP ${r.status}`); return r.json(); }
    const file = /[\\/]|\.json$/.test(spec) ? path.resolve(process.cwd(), spec) : path.join(HERE, 'presets', `${spec}.json`);
    if (!fs.existsSync(file)) die(`--preset ${spec}: no such preset (built in: ${fs.readdirSync(path.join(HERE, 'presets')).filter((n) => n.endsWith('.json')).map((n) => n.slice(0, -5)).join(', ')}).`);
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { die(`--preset ${spec}: ${e.message}`); }
  };
  for (const [name, why] of found) {
    const p = await load(name);
    if (Array.isArray(p.ignoreDirs)) p.ignoreDirs = p.ignoreDirs.filter(has); // detected presets only exclude folders that exist
    presets.push([name, why, p]);
  }
  for (const spec of named) presets.push([spec, 'asked for', await load(spec)]);
}
const merge = (a, b) => {
  const o = { ...a };
  for (const [k, v] of Object.entries(b || {})) {
    if (k.startsWith('$')) continue;
    if (Array.isArray(v)) o[k] = [...new Set([...(Array.isArray(o[k]) ? o[k] : []), ...v])];
    else if (v && typeof v === 'object') o[k] = merge(o[k] && typeof o[k] === 'object' ? o[k] : {}, v);
    else o[k] = v;
  }
  return o;
};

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
// What lands in the repo: copy mode, everything in kit/; action mode, only the workflow, Dependabot, the skill, config and docs.
const SOURCES = ACTION
  ? new Map([
    [WF, path.join(HERE, 'templates', 'action', 'design-library.yml')],
    [path.join('.github', 'dependabot.yml'), path.join(KIT, '.github', 'dependabot.yml')],
    [path.join('.claude', 'skills', 'design-library', 'SKILL.md'), path.join(HERE, 'templates', 'action', 'SKILL.md')],
    ['design-library.config.json', path.join(KIT, 'design-library.config.json')],
    ['design-library.docs.json', path.join(KIT, 'design-library.docs.json')],
  ])
  : new Map(listFiles(KIT).map((f) => [f, path.join(KIT, f)]));
const kitFiles = [...SOURCES.keys()];
// On update these are replaced; everything else (config, docs, baseline) belongs to the repo and is kept.
const MANAGED = (f) => f.startsWith(path.join('scripts', 'design-library') + path.sep) || f === path.join('.github', 'workflows', 'design-library.yml') || f === path.join('.github', 'workflows', 'design-library-update.yml') || f === path.join('.github', 'dependabot.yml') || f.startsWith(path.join('.claude', 'skills', 'design-library'));
if (installed && !update) die(`the kit is already installed (${actionInstalled ? `as an action, @${oldRef}` : `version ${(() => { try { return fs.readFileSync(path.join(root, 'scripts/design-library/VERSION'), 'utf8').trim(); } catch { return 'unknown'; } })()}, copied in`}). Use --update to upgrade it to ${VERSION}.`);
if (!installed && update) die('the kit is not installed yet; run without --update.');

const conflicts = [];
const plan = [];
for (const f of kitFiles) {
  const src = SOURCES.get(f), dst = path.join(root, f);
  let content = fs.readFileSync(src);
  if (f === WF) content = Buffer.from(String(content).replace(/branches: \[main\][^\n]*/, `branches: [${branches.join(', ')}]`).replace('__KIT_REF__', kitRef));
  if (f === 'design-library.config.json' && presets.length) content = Buffer.from(JSON.stringify(presets.reduce((c, [, , p]) => merge(c, p), JSON.parse(String(content))), null, 2) + '\n');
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
for (const f of conflicts) plan.push([f, fs.readFileSync(SOURCES.get(f)), 'overwritten']);
for (const [f, content, how] of plan) { out.did.push(`${how} ${f}`); if (!dry) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), content); } }
if (presets.length) out.did.push(`presets in design-library.config.json: ${presets.map(([n, why]) => `${n} (${why})`).join(', ')}`);
if (update && copyInstalled && !ACTION) { // drop scanner files that no longer exist in this version
  const now = new Set(kitFiles);
  for (const f of listFiles(root, path.join('scripts', 'design-library'))) if (!now.has(f) && /\.(mjs|md)$|^VERSION$/.test(path.basename(f)) && f !== path.join('scripts', 'design-library', 'README.md')) { out.did.push(`removed ${f} (not in ${VERSION})`); if (!dry) fs.rmSync(path.join(root, f)); }
}
if (update && copyInstalled && ACTION) { // switching a copied install to action mode: the copied scanner and its updater go
  const n = listFiles(root, path.join('scripts', 'design-library')).length;
  out.did.push(`removed scripts/design-library/ (${n} files; action mode runs the kit from the action)`);
  if (!dry) fs.rmSync(path.join(root, 'scripts', 'design-library'), { recursive: true, force: true });
  if (!dry && fs.existsSync(path.join(root, 'scripts')) && !fs.readdirSync(path.join(root, 'scripts')).length) fs.rmdirSync(path.join(root, 'scripts'));
  const upd = path.join('.github', 'workflows', 'design-library-update.yml');
  if (fs.existsSync(path.join(root, upd))) { out.did.push(`removed ${upd} (releases reach action mode without it)`); if (!dry) fs.rmSync(path.join(root, upd)); }
}

// ---------- .claude/ ignored? ----------
if (git('check-ignore -q .claude/skills/design-library/SKILL.md') !== null) {
  out.warn.push('.claude/ is gitignored, so the skill file would be left out of commits.');
  out.next.push('git add -f .claude/skills/design-library/SKILL.md');
}

// ---------- npm scripts, .gitignore, hook ----------
if (!dry) {
  const installer = ACTION ? path.join(KIT, 'scripts', 'design-library', 'install.mjs') : path.join(root, 'scripts/design-library/install.mjs');
  const r = spawnSync(process.execPath, [installer, '--root', root, ...(ACTION ? ['--mode', 'action', '--pkg', PKG] : []), ...(flag('hook') ? ['--hook'] : [])], { cwd: root, encoding: 'utf8' });
  out.did.push(...r.stdout.split('\n').filter((l) => /^\s{2}\S/.test(l)).map((l) => l.trim()));
} else out.did.push(`(dry run) would add the npm scripts and .gitignore lines${ACTION ? ` (running the kit with npx -y ${PKG})` : ''}` + (flag('hook') ? ' and the pre-commit hook' : ''));

// ---------- pinned action versions ----------
let pinsOk = null; // null: not checked
if (!flag('no-verify-pins')) {
  const wf = fs.readFileSync(SOURCES.get(WF), 'utf8');
  const pins = [...new Set([...wf.matchAll(/uses:\s*([\w-]+\/[\w-]+)@([\w.]+)/g)].filter((m) => m[1] !== 'wugweb-git/tokenweb').map((m) => `${m[1]}@${m[2]}`))];
  const missing = [];
  for (const p of pins) { const [repo, v] = p.split('@'); const r = git(`ls-remote --tags https://github.com/${repo} refs/tags/${v}`, HERE); if (r === null) { out.warn.push('could not reach GitHub to check action pins; skipped.'); break; } if (!r) missing.push(p); }
  if (missing.length) out.warn.push(`these pinned actions do not exist: ${missing.join(', ')}. Update them in .github/workflows/design-library.yml.`); else if (pins.length) out.did.push(`checked ${pins.length} pinned action versions: all exist`);
  pinsOk = !missing.length;
}

// ---------- self-test ----------
const SD = ACTION ? path.join(KIT, 'scripts', 'design-library') : 'scripts/design-library'; // where the scanner runs from
if (!dry) { const t = spawnSync(process.execPath, [ACTION ? path.join(SD, 'test.mjs') : path.join(root, SD, 'test.mjs')], { encoding: 'utf8' }); const last = t.stdout.trim().split('\n').pop(); if (t.status !== 0) die(`self-test failed: ${last}`); out.did.push(`self-test: ${last}`); }

// ---------- hosting: which hosts would build on the kit's commits, and their skip rules ----------
let hostTodo = [];
if (!dry) {
  const h = spawnSync(process.execPath, [ACTION ? path.join(SD, 'hosts.mjs') : path.join(root, SD, 'hosts.mjs'), '--json', ...(flag('hosts') ? ['--apply'] : [])], { cwd: root, encoding: 'utf8', env: process.env });
  let hr = []; try { hr = JSON.parse(h.stdout.trim().split('\n').pop()); } catch {}
  for (const r of hr) { if (r.state === 'done') out.did.push(`${r.host}: ${r.msg}`); else if (r.state === 'todo' || r.state === 'manual' || r.state === 'error') { out.warn.push(`${r.host}: ${r.msg}`); hostTodo.push(r); } }
  if (hostTodo.length && !flag('hosts')) out.warn.push('Run setup with --hosts (or npm run design-library:hosts -- --apply) so the kit\'s commits don\'t start app builds.');
}

// ---------- --auto: scan, tune, baseline, commit ----------
let waiting = [];
const msg = update ? `Update design-library kit to ${VERSION}` : `Add design-library kit ${VERSION}`;
let committed = false;
if (auto) {
  const node = (args) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8' });
  const scan = () => { const r = node([path.join(SD, 'build-model.mjs')]); if (r.status === 2) die(`the scan crashed:\n${(r.stderr || r.stdout).trim().split('\n').slice(-5).join('\n')}`); return r; };
  scan(); out.did.push('first scan done');
  const t = node([path.join(SD, 'tune.mjs'), '--json']);
  const info = JSON.parse(((t.stdout.match(/^@@TUNE (.*)$/m) || [])[1]) || '{"applied":0,"waiting":[],"conflicts":[]}');
  waiting = info.waiting;
  if (info.applied) { out.did.push(`applied ${info.applied} safe setup hint${info.applied > 1 ? 's' : ''} to design-library.config.json`); scan(); out.did.push('scanned again with the tuned config'); }
  if (!update) { const b = node([path.join(SD, 'build-model.mjs'), '--update-baseline']); if (b.status === 0) out.did.push('saved design-library.baseline.json'); else out.warn.push('could not save the baseline; run npm run design-library:baseline'); }
  const LINT = ['.prettierignore', '.eslintignore', '.stylelintignore', '.biomeignore', 'eslint.config.js', 'eslint.config.mjs', 'eslint.config.cjs', 'eslint.config.ts']; // install.mjs may add the kit's paths to these
  const files = [...new Set([...plan.map(([f]) => f), 'package.json', '.gitignore', 'design-library.config.json', 'design-library.baseline.json', ...LINT, 'vercel.json', 'netlify.toml'])].filter((f) => fs.existsSync(path.join(root, f)));
  const removed = out.did.filter((l) => l.startsWith('removed ')).map((l) => l.split(' ')[1]);
  const ignoredSkill = git('check-ignore -q .claude/skills/design-library/SKILL.md') !== null;
  const q = (f) => `"${f}"`;
  git(`add -- ${files.filter((f) => !(ignoredSkill && f.startsWith('.claude/'))).map(q).join(' ')}`);
  if (removed.length) git(`add -A -- ${removed.map(q).join(' ')}`);
  if (ignoredSkill) git('add -f .claude/skills/design-library/SKILL.md');
  out.next = out.next.filter((l) => !l.startsWith('git add -f'));
  if (git(`commit -q -m "${msg}"`) === null) out.warn.push('could not commit (is git user.name / user.email set?). The files are staged; commit them yourself.');
  else { committed = true; out.did.push(`committed "${msg}" on ${setupBranch} (generated design-library/ output not included)`); }
}

// ---------- --pages: GitHub Pages from Actions, plus the switch the workflow reads ----------
let pagesUrl = null, pagesEnvOk = null;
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
    // Preflight: the github-pages environment must let the default branch deploy, or the first publish fails.
    const env = (() => { try { return JSON.parse(gh(`api repos/${slugP}/environments/github-pages`)); } catch { return null; } })();
    const pol = env?.deployment_branch_policy;
    if (!env || !pol) pagesEnvOk = true; // no environment yet (GitHub creates it on the first deploy) or every branch allowed
    else if (pol.protected_branches) { pagesEnvOk = false; out.warn.push(`--pages: the github-pages environment only allows protected branches. Protect ${defaultBranch || 'the default branch'}, or change it in Settings → Environments → github-pages.`); }
    else if (pol.custom_branch_policies && defaultBranch) {
      const names = (() => { try { return JSON.parse(gh(`api repos/${slugP}/environments/github-pages/deployment-branch-policies`)).branch_policies.map((b) => b.name); } catch { return null; } })();
      if (names && names.includes(defaultBranch)) pagesEnvOk = true;
      else if (gh(`api -X POST repos/${slugP}/environments/github-pages/deployment-branch-policies -f name=${defaultBranch} -f type=branch`) !== null) { pagesEnvOk = true; out.did.push(`allowed ${defaultBranch} to deploy to the github-pages environment`); }
      else { pagesEnvOk = false; out.warn.push(`--pages: the github-pages environment doesn't allow ${defaultBranch} to deploy. Add it in Settings → Environments → github-pages.`); }
    }
    else { out.warn.push('--pages: gh could not change the Pages settings (needs admin on the repo). Run these once:'); out.warn.push(...cmds.map((c) => '  ' + c)); }
  }
}

// ---------- --ship: settings, push, pull request, first run ----------
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
let shipped = null;
if (ship && committed) {
  if (!ACTION) { // copy mode's weekly update opens pull requests, which GitHub blocks by default
    const perm = (() => { try { return JSON.parse(gh(['api', `repos/${slug}/actions/permissions/workflow`])); } catch { return null; } })();
    if (perm && !perm.can_approve_pull_request_reviews) {
      if (gh(['api', '-X', 'PUT', `repos/${slug}/actions/permissions/workflow`, '-f', `default_workflow_permissions=${perm.default_workflow_permissions}`, '-F', 'can_approve_pull_request_reviews=true']) !== null) out.did.push('allowed GitHub Actions to open pull requests (for the weekly kit update)');
      else out.warn.push('could not allow GitHub Actions to open pull requests (needs admin). Settings → Actions → General → "Allow GitHub Actions to create and approve pull requests".');
    }
  }
  if (git(`push -q -u origin ${setupBranch}`) === null) out.warn.push(`could not push ${setupBranch}. Push it yourself: git push -u origin ${setupBranch}`);
  else {
    out.did.push(`pushed ${setupBranch}`);
    const body = [`Adds the design-library kit ${VERSION}${ACTION ? ` in action mode (\`wugweb-git/tokenweb@${kitRef}\`)` : ''}.`, '', 'Opened by `design-library-kit --ship`. The Design library check on this pull request is the first scan.', ...(waiting.length ? ['', 'Decisions left for a person (npm run design-library:tune -- --accept <code>, or edit design-library.config.json):', ...waiting.map((h) => `- \`${h.code}\`: ${h.message}`)] : [])].join('\n');
    const pr = gh(['pr', 'create', '-R', slug, '--base', base, '--head', setupBranch, '--title', msg, '--body-file', '-'], body);
    if (!pr) out.warn.push(`could not open the pull request. Open it yourself: gh pr create --base ${base} --head ${setupBranch}`);
    else {
      out.did.push(`opened ${pr}`);
      let run = null;
      for (let i = 0; i < 24 && !run; i++) { sleep(5000); try { run = JSON.parse(gh(['run', 'list', '-R', slug, '--branch', setupBranch, '--workflow', 'design-library.yml', '--json', 'databaseId,url', '-L', '1']) || '[]')[0] || null; } catch { run = null; } }
      if (!run) out.warn.push(`no Design library run started within 2 minutes. Check ${pr}/checks`);
      else {
        process.stdout.write(`design-library-kit: waiting for the first run (${run.url}) ...\n`);
        spawnSync('gh', ['run', 'watch', String(run.databaseId), '-R', slug, '--exit-status', '--interval', '15'], { cwd: root, stdio: 'ignore', timeout: 25 * 60000 });
        const v = (() => { try { return JSON.parse(gh(['run', 'view', String(run.databaseId), '-R', slug, '--json', 'conclusion,url'])); } catch { return {}; } })();
        shipped = { pr, run: v.url || run.url, conclusion: v.conclusion || 'unknown' };
        (shipped.conclusion === 'success' ? out.did : out.warn).push(`first Design library run: ${shipped.conclusion} (${shipped.run})`);
      }
    }
  }
}

// ---------- report ----------
console.log(`design-library-kit ${VERSION} ${update ? 'update' : 'install'} · ${ACTION ? `action mode (wugweb-git/tokenweb@${kitRef})` : 'copy mode'}${dry ? ' (dry run: nothing changed)' : ''} in ${root}`);
const runsOn = update ? ((fs.existsSync(path.join(root, '.github/workflows/design-library.yml')) && (fs.readFileSync(path.join(root, '.github/workflows/design-library.yml'), 'utf8').match(/branches: \[([^\]]*)\]/) || [])[1]) || branches.join(', ')) : branches.join(', ');
console.log(`Branches: base ${base || '(unknown)'} · workflow runs on [${runsOn}]${defaultBranch ? ` · GitHub default ${defaultBranch}` : ''}`);
const runsOnList = String(runsOn).split(',').map((b) => b.trim()).filter(Boolean);
const heads = remote && !dry ? (() => { const h = git('ls-remote --heads origin'); return h === null ? null : h.split('\n').map((l) => l.split('refs/heads/')[1]).filter(Boolean); })() : null;
if (out.did.length) console.log(`\n${dry ? 'Would do' : 'Done'}:\n  ${out.did.join('\n  ')}`);
if (out.kept.length) console.log(`\nKept as they are (this repo's own): ${out.kept.join(', ')}`);
if (out.warn.length) console.log(`\nWarnings:\n  ${out.warn.join('\n  ')}`);
// ---------- readiness: one line per thing the first run needs ----------
if (!dry) {
  const ready = [];
  const mark = (ok, label, fix) => ready.push(`${ok === true ? 'ok  ' : ok === false ? 'TODO' : '--  '}  ${label}${ok === false && fix ? `  (${fix})` : ''}`);
  mark(true, 'self-test passed');
  mark(pinsOk, pinsOk === null ? 'pinned actions not checked (--no-verify-pins)' : 'pinned action versions exist', 'see Warnings');
  if (heads) { const gone = runsOnList.filter((b) => !heads.includes(b)); mark(!gone.length, `workflow branches exist on GitHub (${runsOnList.join(', ')})`, `missing: ${gone.join(', ')}`); }
  else mark(null, 'workflow branches not checked (no GitHub remote)');
  if (auto) {
    const st = (() => { try { return JSON.parse(fs.readFileSync(path.join(root, 'design-library', 'status.json'), 'utf8')).status; } catch { return 'missing'; } })();
    mark(st === 'ok', `first local scan: ${st}`, 'read design-library/diagnostics.json');
    if (!update) mark(fs.existsSync(path.join(root, 'design-library.baseline.json')), 'baseline saved', 'npm run design-library:baseline');
    mark(committed, `committed on ${setupBranch}`, 'commit the staged files');
    mark(waiting.length ? false : true, waiting.length ? `${waiting.length} setup decision${waiting.length > 1 ? 's' : ''} left for a person` : 'no setup decisions left', 'listed under Next');
  }
  if (flag('pages')) mark(pagesUrl ? pagesEnvOk !== false : false, 'GitHub Pages on, and the default branch may deploy', 'see Warnings');
  if (ship) mark(shipped ? shipped.conclusion === 'success' : false, shipped ? `first Design library run: ${shipped.conclusion}` : 'pushed, pull request and first run', 'see Warnings');
  console.log(`\nReadiness:\n  ${ready.join('\n  ')}`);
}
if (auto) {
  out.next = shipped ? [`review and merge ${shipped.pr}`] : ship ? [] : [`git push -u origin ${setupBranch}`, `then open a pull request into ${base || 'your default branch'}, or merge it directly`];
  if (waiting.length) out.next.push(`Decide these (npm run design-library:tune -- --accept <code>, or edit design-library.config.json):\n    ${waiting.map((h) => `${h.code}: ${h.message}`).join('\n    ')}`);
  out.next.push('npm run design-library:doctor   # health check at any time');
  if (pagesUrl) out.next.push(`After the next run on the default branch, the library is at ${pagesUrl}`);
  if (slug && !shipped) out.next.push(`After pushing, the run appears at https://github.com/${slug}/actions/workflows/design-library.yml`);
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
