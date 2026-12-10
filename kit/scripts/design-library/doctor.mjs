#!/usr/bin/env node
/**
 * Health check for an installed design-library kit. Says what is wrong and the one command that fixes it.
 *
 *   node scripts/design-library/doctor.mjs            all checks
 *   node scripts/design-library/doctor.mjs --offline  skip the checks that need GitHub
 *
 * Exit code 1 when any check fails; warnings don't fail.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { validateConfig, validateDocs, parseJsonSafe, diagnostics } from './validate.mjs';
import { GROUP_BY_CAT } from './taxonomy.mjs';

const argv = process.argv.slice(2);
const ROOT = path.resolve((() => { const i = argv.indexOf('--root'); return i >= 0 ? argv[i + 1] : process.cwd(); })());
const offline = argv.includes('--offline');
const KIT_REPO = 'https://github.com/wugweb-git/tokenweb';
const rows = [];
const ok = (m) => rows.push(['ok', m]);
const warn = (m, fix) => rows.push(['warn', m, fix]);
const fail = (m, fix) => rows.push(['fail', m, fix]);
const git = (a) => { try { return execSync(`git ${a}`, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'], timeout: 20000 }).toString().trim(); } catch { return null; } };
const read = (f) => { try { return fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch { return null; } };
const PKG = 'https://github.com/wugweb-git/tokenweb/releases/latest/download/design-library-kit.tgz';
const UPDATE = `npx -y ${PKG} . --update`;
// Action mode: the workflow calls the kit as an action and no scanner files live in the repo.
const WF = read('.github/workflows/design-library.yml') || '';
const actionRef = (WF.match(/uses:\s*wugweb-git\/tokenweb@(\S+)/) || [])[1] || null;
const ACTION = !!actionRef;
const SETUP_FIX = ACTION ? `npx -y ${PKG} . --update --mode action` : 'node scripts/design-library/install.mjs';

// Node
const major = +process.versions.node.split('.')[0], [mj, mn] = process.versions.node.split('.').map(Number);
if (major < 18) fail(`Node ${process.version} is too old; the kit needs 18 or later.`, 'install Node 22 LTS');
else if (fs.existsSync(path.join(ROOT, 'tailwind.config.ts')) && (mj < 22 || (mj === 22 && mn < 18))) warn(`Node ${process.version} can't read tailwind.config.ts; Tailwind tokens from it are skipped locally (CI uses 22.18).`, 'use Node 22.18 or later');
else ok(`Node ${process.version}`);

// Files
let version = (read('scripts/design-library/VERSION') || '').trim();
if (ACTION) {
  const floating = actionRef.match(/^dlk\/v(\d+)$/), pinned = actionRef.match(/^dlk-v([\d.]+)$/);
  if (floating) ok(`kit runs as an action (wugweb-git/tokenweb@${actionRef}); every ${floating[1]}.x release reaches this repo automatically`);
  else if (pinned) { version = pinned[1]; ok(`kit runs as an action, pinned to ${version}`); }
  else warn(`kit runs as an action from "${actionRef}", which is not a release.`, 'use @dlk/v3 (follows releases) or @dlk-v<version> (pinned) in .github/workflows/design-library.yml');
  if (fs.existsSync(path.join(ROOT, 'scripts/design-library/build-model.mjs'))) warn('scripts/design-library/ is still here, but the workflow runs the kit as an action, so these files are unused.', 'git rm -r scripts/design-library');
} else {
  const need = ['scripts/design-library/build-model.mjs', 'scripts/design-library/core.mjs', '.github/workflows/design-library.yml'];
  const missing = need.filter((f) => !fs.existsSync(path.join(ROOT, f)));
  if (missing.length) fail(`kit files missing: ${missing.join(', ')}`, UPDATE); else ok(`kit ${version || '(no VERSION file)'} installed (copied into the repo)`);
}

// Newer kit
if (!offline && version) {
  const tags = git(`ls-remote --tags ${KIT_REPO} "refs/tags/dlk-v*"`);
  if (tags === null) warn('could not check for a newer kit (no access to the kit repo from here).');
  else {
    const vs = tags.split('\n').map((l) => (l.match(/refs\/tags\/dlk-v([\d.]+)$/) || [])[1]).filter(Boolean);
    const cmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
    const latest = vs.sort(cmp).pop();
    if (latest && cmp(latest, version) > 0) warn(`kit ${latest} is available (installed: ${version}).`, UPDATE); else if (latest) ok('kit is the latest release');
  }
}

// Git and the workflow's branches
if (git('rev-parse --is-inside-work-tree') !== 'true') fail('not a git repository, so the workflow will never run.', 'git init, or run from the repo root');
else {
  const wf = WF;
  const branches = ((wf.match(/branches: \[([^\]]*)\]/) || [])[1] || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!offline && git('remote get-url origin')) {
    const remote = (git('ls-remote --heads origin') || '').split('\n').map((l) => l.split('refs/heads/')[1]).filter(Boolean);
    const gone = branches.filter((b) => !remote.includes(b));
    if (!remote.length) warn('could not list branches on GitHub.');
    else if (gone.length) fail(`the workflow runs on ${gone.join(', ')}, which ${gone.length > 1 ? "don't" : "doesn't"} exist on GitHub, so it never runs there.`, `edit branches: in .github/workflows/design-library.yml (GitHub has: ${remote.slice(0, 8).join(', ')})`);
    else ok(`workflow runs on ${branches.join(', ')}`);
  } else ok(`workflow runs on ${branches.join(', ') || '(no branch filter)'}`);
  const hooks = git('rev-parse --git-path hooks');
  const hook = hooks && read(path.relative(ROOT, path.resolve(ROOT, hooks, 'pre-commit')));
  const hookCall = hook && hook.includes('design-library') && (hook.match(/node\s+(\S*build-model\.mjs)/) || [])[1];
  if (hookCall && (ACTION || read(hookCall) == null)) warn(`pre-commit hook runs ${hookCall}, which this repo ${ACTION ? 'no longer uses (the kit runs as an action)' : 'does not have'}. Commits that touch design files fail, or the hook skips its check.`, ACTION ? `${SETUP_FIX} --hook` : 'node scripts/design-library/install.mjs --hook');
  else if (hook && hook.includes('design-library')) ok('pre-commit hook installed'); else warn('no pre-commit hook (optional).', ACTION ? `${SETUP_FIX} --hook` : 'node scripts/design-library/install.mjs --hook');
  if (git('check-ignore -q .claude/skills/design-library/SKILL.md') !== null && !git('ls-files .claude/skills/design-library/SKILL.md')) warn('.claude/ is gitignored, so the skill file is not committed.', 'git add -f .claude/skills/design-library/SKILL.md');
  const staged = (git('diff --cached --name-only') || '').split('\n').filter((f) => /^design-library\/(?!.*baseline)/.test(f));
  if (staged.length) warn(`${staged.length} generated file${staged.length > 1 ? 's are' : ' is'} staged (design-library/). CI commits those itself.`, 'git restore --staged design-library/');
}

// Config and docs
for (const [file, check] of [['design-library.config.json', (j, f) => validateConfig(j, f, new Set([...GROUP_BY_CAT.keys(), 'config.flag']))], ['design-library.docs.json', validateDocs]]) {
  const raw = read(file);
  if (raw == null) { warn(`${file} not found; defaults are used.`); continue; }
  const before = diagnostics.length;
  const j = parseJsonSafe(raw, file, 'config-syntax');
  if (j) check(j, file);
  const bad = diagnostics.slice(before).filter((d) => d.severity !== 'info');
  if (bad.length) (bad.some((d) => d.severity === 'error') ? fail : warn)(`${file}: ${bad.map((d) => d.message).join('; ')}`, `fix ${file}`); else ok(`${file} is valid`);
}

// npm scripts and .gitignore
const pkg = (() => { try { return JSON.parse(read('package.json')); } catch { return null; } })();
if (pkg) { const lack = ['design-library', 'design-library:tune', 'design-library:doctor'].filter((k) => !pkg.scripts?.[k]); if (lack.length) warn(`npm scripts missing: ${lack.join(', ')}`, SETUP_FIX); else ok('npm scripts present'); }
const gi = read('.gitignore') || '';
if (!gi.includes('design-library/.cache/')) warn('.gitignore lacks the design-library lines.', SETUP_FIX); else ok('.gitignore lines present');

// Last run
const cfg = (() => { try { return JSON.parse(read('design-library.config.json')); } catch { return {}; } })();
const OUT = typeof cfg.outDir === 'string' ? cfg.outDir : 'design-library';
const st = (() => { try { return JSON.parse(read(`${OUT}/status.json`)); } catch { return null; } })();
if (!st) warn('no local scan yet.', 'npm run design-library');
else {
  const msg = { ok: 'last scan is clean', partial: 'last scan wrote output with errors', 'kept-last-good': `last scan had ${st.structural || 0} structural error(s); the previous good output was kept`, crashed: 'last scan crashed; nothing was replaced', restored: 'last good output was restored' }[st.status] || `last scan: ${st.status}`;
  (st.status === 'ok' || st.status === 'restored' ? ok : st.status === 'partial' ? warn : fail)(`${msg} (${st.at || 'unknown time'})`, st.status === 'kept-last-good' ? `read ${OUT}/partial/diagnostics.json and fix the structural entries` : st.status === 'crashed' ? `read ${OUT}/diagnostics.json` : undefined);
  const d = (() => { try { return JSON.parse(read(st.status === 'kept-last-good' ? `${OUT}/partial/diagnostics.json` : `${OUT}/diagnostics.json`)); } catch { return null; } })();
  // A hint whose config is already in design-library.config.json counts as done, even before the next scan.
  const inCfg = (want, have) => Object.entries(want).every(([k, v]) => Array.isArray(v) ? Array.isArray(have?.[k]) && v.every((x) => have[k].includes(x)) : v && typeof v === 'object' ? inCfg(v, have?.[k] || {}) : have?.[k] !== undefined);
  const open = (d?.diagnostics || []).filter((x) => x.hint && x.config && !inCfg(x.config, cfg));
  const safe = open.filter((x) => ['hint-duplicate-folder', 'hint-native-shell'].includes(x.code));
  if (safe.length) warn(`${safe.length} safe setup hint${safe.length > 1 ? 's' : ''} not applied yet.`, 'npm run design-library:tune');
  const decide = open.length - safe.length;
  if (decide) warn(`${decide} setup hint${decide > 1 ? 's' : ''} waiting for your decision.`, 'npm run design-library:tune -- --dry-run   (lists them; apply with -- --accept <code>, or edit the config)');
}
if (!fs.existsSync(path.join(ROOT, 'design-library.baseline.json'))) warn('no baseline, so every existing problem counts as new.', 'npm run design-library:baseline (once the config is right)'); else ok('baseline present');

// Hosting skip rules (offline-safe: file checks only; Cloudflare needs the API token in the environment)
try {
  const { spawnSync } = await import('node:child_process');
  const h = spawnSync(process.execPath, [fileURLToPath(new URL('./hosts.mjs', import.meta.url)), '--json', '--root', ROOT], { encoding: 'utf8', env: offline ? { ...process.env, CLOUDFLARE_API_TOKEN: '' } : process.env, timeout: 30000 });
  for (const r of JSON.parse(h.stdout.trim().split('\n').pop() || '[]')) (r.state === 'ok' || r.state === 'done' || r.state === 'skip' ? ok : warn)(`${r.host}: ${r.msg}`, r.state === 'ok' || r.state === 'done' || r.state === 'skip' ? undefined : 'npm run design-library:hosts -- --apply');
} catch { warn('could not check hosting skip rules.'); }

// Report
const mark = { ok: 'ok  ', warn: 'warn', fail: 'FAIL' };
console.log(`design-library doctor: ${ROOT}`);
for (const [s, m, fix] of rows) console.log(`  ${mark[s]}  ${m}${fix ? `\n        fix: ${fix}` : ''}`);
const n = (s) => rows.filter((r) => r[0] === s).length;
console.log(`\n${n('fail')} failed, ${n('warn')} warning${n('warn') === 1 ? '' : 's'}, ${n('ok')} ok.`);
process.exitCode = n('fail') ? 1 : 0;
