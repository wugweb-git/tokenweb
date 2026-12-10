#!/usr/bin/env node
/**
 * One-time setup in your repo. Changes nothing it does not list, never overwrites (except its own outdated hook
 * block, see Hook below), and --dry-run shows the plan only.
 *
 *   node scripts/design-library/install.mjs            add npm scripts and .gitignore lines
 *   node scripts/design-library/install.mjs --hook     also add a pre-commit hook
 *   node scripts/design-library/install.mjs --dry-run  show what would change
 *   install.mjs --mode action --pkg <npx spec>        action mode: the npm scripts run the released kit with npx,
 *                                                     because no scanner files live in the repo (setup passes these)
 *
 * npm scripts:  design-library · design-library:strict · design-library:test · design-library:baseline · design-library:restore · design-library:tune · design-library:doctor
 * Hook: when scanner files are staged, runs the self-test; when design files are staged, runs a quick strict scan
 *       (new errors only). Uses Husky if .husky/ exists, otherwise .git/hooks/pre-commit. Skip once with --no-verify.
 *       A design-library block that still runs node scripts/design-library/build-model.mjs after the repo moved to
 *       action mode (or lost that file) is replaced with the current one; the rest of the hook is kept.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const argv = process.argv.slice(2);
const dry = argv.includes('--dry-run');
const root = path.resolve(argv.find((a, i) => argv[i - 1] === '--root') || '.');
const S = 'scripts/design-library';
const val = (k) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : null; };
const ACTION = val('mode') === 'action';
const PKG = val('pkg') || 'https://github.com/wugweb-git/tokenweb/releases/latest/download/design-library-kit.tgz';
const pinnedPkg = /\/releases\/download\/dlk-v/.test(PKG); // a pinned repo's scripts say so, so the kit never moves them to a newer release
const run = (sub, extra = '') => `npx -y ${PKG} ${sub}${extra ? ' ' + extra : ''}${pinnedPkg ? ' --pinned' : ''}`;
const changes = [], skipped = [];
const write = (file, content, what) => { changes.push(what); if (!dry) fs.writeFileSync(file, content); };
// A hook written by an older install that runs the scanner from the repo (`node <dir>/build-model.mjs`) is stale
// when the repo now runs the kit as an action, or when that file is gone. Returns the path it calls, or null.
function staleHook(text, root, action) {
  if (!text.includes('design-library')) return null;
  const m = text.match(/node\s+(\S*build-model\.mjs)/);
  if (!m) return null;
  return action || !fs.existsSync(path.resolve(root, m[1])) ? m[1] : null;
}

// 1. npm scripts
const pkgFile = path.join(root, 'package.json');
const SCRIPTS = ACTION ? {
  'design-library': run('scan'),
  'design-library:strict': run('scan', '--strict'),
  'design-library:test': run('test'),
  'design-library:baseline': run('scan', '--update-baseline'),
  'design-library:restore': run('scan', '--restore'),
  'design-library:tune': run('tune'),
  'design-library:doctor': run('doctor'),
  'design-library:hosts': run('hosts'),
} : {
  'design-library': `node ${S}/build-model.mjs`,
  'design-library:strict': `node ${S}/build-model.mjs --strict`,
  'design-library:test': `node ${S}/test.mjs`,
  'design-library:baseline': `node ${S}/build-model.mjs --update-baseline`,
  'design-library:restore': `node ${S}/build-model.mjs --restore`,
  'design-library:tune': `node ${S}/tune.mjs`,
  'design-library:doctor': `node ${S}/doctor.mjs`,
  'design-library:hosts': `node ${S}/hosts.mjs`,
};
if (fs.existsSync(pkgFile)) {
  const raw = fs.readFileSync(pkgFile, 'utf8'); let pkg;
  try { pkg = JSON.parse(raw); } catch (e) { console.error(`package.json is not valid JSON (${e.message}). Nothing was changed.`); process.exit(1); }
  pkg.scripts ??= {}; let added = 0;
  // Switching to action mode: scripts that still run the copied scanner (scripts/design-library/) are replaced; anything else the repo wrote stays.
  const copied = (v) => typeof v === 'string' && v.startsWith(`node ${S}/`);
  let replaced = 0;
  for (const [k, v] of Object.entries(SCRIPTS)) {
    if (pkg.scripts[k] == null) { pkg.scripts[k] = v; added++; }
    else if (ACTION && pkg.scripts[k] !== v && copied(pkg.scripts[k])) { pkg.scripts[k] = v; replaced++; }
    else if (pkg.scripts[k] !== v) skipped.push(`npm script "${k}" already exists and was left as it is`);
  }
  const indent = (raw.match(/^\{\n([ \t]+)/) || [, '  '])[1];
  if (added || replaced) write(pkgFile, JSON.stringify(pkg, null, indent) + (raw.endsWith('\n') ? '\n' : ''), `package.json: ${[added && `added ${added} npm script${added > 1 ? 's' : ''}`, replaced && `switched ${replaced} npm script${replaced > 1 ? 's' : ''} to the released kit`].filter(Boolean).join('; ')}`);
} else skipped.push('no package.json, so no npm scripts were added; run the node commands directly');

// 2. .gitignore
const gi = path.join(root, '.gitignore');
const LINES = ['design-library/index.html', 'design-library/partial/', 'design-library/.staging/', 'design-library/.last-good/', 'design-library/.cache/', 'design-library/status.json'];
const have = fs.existsSync(gi) ? fs.readFileSync(gi, 'utf8') : '';
const missing = LINES.filter((l) => !have.split(/\r?\n/).includes(l));
if (missing.length) write(gi, have + (have && !have.endsWith('\n') ? '\n' : '') + '\n# design-library (generated)\n' + missing.join('\n') + '\n', `.gitignore: added ${missing.length} line${missing.length > 1 ? 's' : ''}`);

// 2b. Keep the repo's linters and formatters off the kit's own scripts and generated files
const KIT_PATHS = ACTION ? ['design-library/'] : ['scripts/design-library/', 'design-library/'];
for (const name of ['.prettierignore', '.eslintignore', '.stylelintignore', '.biomeignore']) {
  const f = path.join(root, name); if (!fs.existsSync(f)) continue;
  const txt = fs.readFileSync(f, 'utf8'); const lack = KIT_PATHS.filter((l) => !txt.split(/\r?\n/).includes(l));
  if (lack.length) write(f, txt + (txt && !txt.endsWith('\n') ? '\n' : '') + '\n# design-library kit (its own code and generated output)\n' + lack.join('\n') + '\n', `${name}: added ${lack.join(', ')}`);
}
// ESLint flat config: add to a single top-level ignores list when there is exactly one; otherwise say what to add.
const eslintCfg = ['eslint.config.js', 'eslint.config.mjs', 'eslint.config.cjs', 'eslint.config.ts'].map((n) => path.join(root, n)).find((f) => fs.existsSync(f));
if (eslintCfg) {
  const txt = fs.readFileSync(eslintCfg, 'utf8'); const base = path.basename(eslintCfg);
  const lack = KIT_PATHS.filter((l) => !txt.includes(`"${l}"`) && !txt.includes(`'${l}'`));
  const at = [...txt.matchAll(/ignores:\s*\[/g)];
  if (!lack.length) { /* already ignored */ }
  else if (at.length === 1) {
    const q = (txt.match(/ignores:\s*\[\s*(["'])/) || [, '"'])[1]; const indent = (txt.slice(at[0].index + at[0][0].length).match(/^\n([ \t]*)/) || [, '      '])[1];
    const ins = `\n${indent}// design-library kit: its own code and generated output.` + lack.map((l) => `\n${indent}${q}${l}${q},`).join('');
    write(eslintCfg, txt.slice(0, at[0].index + at[0][0].length) + ins + txt.slice(at[0].index + at[0][0].length), `${base}: ignores ${lack.join(', ')}`);
  } else skipped.push(`${base}: add ${lack.map((l) => `"${l}"`).join(', ')} to its ignores so the linter skips the kit's own files`);
}

// 3. pre-commit hook
if (argv.includes('--hook')) {
  const scanCmd = ACTION ? run('scan', '--strict --quiet') : `node ${S}/build-model.mjs --strict --quiet`;
  const body = `# design-library: ${ACTION ? '' : 'self-test when the scanner changes, '}quick strict scan when design files change
files=$(git diff --cached --name-only --diff-filter=ACMR)
${ACTION ? '' : `if echo "$files" | grep -q '^${S}/'; then node ${S}/test.mjs || exit 1; fi\n`}if echo "$files" | grep -Eq '\\.(css|scss|less|pcss)$|tokens?.*\\.(json|ya?ml)$|tailwind\\.config|\\.(tsx|jsx|vue|svelte|astro)$|\\.svg$|design-library\\.(config|docs|baseline)\\.json$'; then
  ${scanCmd} || { echo "design-library: new problems found. See design-library/diagnostics.json, or commit with --no-verify to skip."; exit 1; }
fi
`;
  const husky = path.join(root, '.husky');
  // Ask git where hooks live: works in normal clones, worktrees (where .git is a file) and with core.hooksPath.
  let hooksDir = null;
  try { const p = execSync('git rev-parse --git-path hooks', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); hooksDir = path.resolve(root, p); } catch { /* not a git repo */ }
  const target = fs.existsSync(husky) ? path.join(husky, 'pre-commit') : hooksDir ? path.join(hooksDir, 'pre-commit') : null;
  const cur = target && fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;
  const st = cur != null ? staleHook(cur, root, ACTION) : null;
  if (!target) skipped.push('not a git repository (and no .husky/ folder), so no hook was added');
  else if (st) {
    // The hook's design-library block calls a scanner this repo does not use any more (copy mode → action mode).
    // Replace just that block, from its "# design-library" line to the "fi" that closes the scan, and keep the rest.
    const lines = cur.split('\n');
    const from = lines.findIndex((l) => /^#\s*design-library\b/.test(l));
    const call = lines.findIndex((l, i) => i > from && /node\s+\S*build-model\.mjs/.test(l));
    const to = call < 0 ? -1 : lines.findIndex((l, i) => i > call && /^fi\s*$/.test(l));
    const rel = path.relative(root, target);
    if (from < 0 || to < 0) skipped.push(`${rel} calls ${st}, which this repo does not have. Replace its design-library lines with:\n${body.trimEnd().replace(/^/gm, '      ')}`);
    else write(target, [...lines.slice(0, from), ...body.trimEnd().split('\n'), ...lines.slice(to + 1)].join('\n'), `${rel}: replaced the design-library check, which called ${st} (not in this repo)`);
  }
  else if (cur != null && cur.includes('design-library')) skipped.push(`${path.relative(root, target)} already runs design-library`);
  else if (fs.existsSync(target)) { changes.push(`${path.relative(root, target)}: appended the design-library check`); if (!dry) fs.appendFileSync(target, '\n' + body); }
  else { if (!dry) fs.mkdirSync(path.dirname(target), { recursive: true }); write(target, '#!/bin/sh\n' + body, `${path.relative(root, target)}: created`); if (!dry) fs.chmodSync(target, 0o755); }
}

console.log(`${dry ? 'Would change' : 'Changed'}:${changes.length ? '\n  ' + changes.join('\n  ') : ' nothing'}`);
if (skipped.length) console.log(`Left alone:\n  ${skipped.join('\n  ')}`);
if (!dry && changes.length) console.log('Next: npm run design-library   (then npm run design-library:baseline once, and commit design-library.baseline.json)');
