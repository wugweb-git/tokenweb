#!/usr/bin/env node
/**
 * Apply the setup hints from the last scan to design-library.config.json, so nobody has to paste them by hand.
 *
 *   node scripts/design-library/tune.mjs                 apply the safe hints, list the ones that need a decision
 *   node scripts/design-library/tune.mjs --dry-run       show what would change
 *   node scripts/design-library/tune.mjs --accept all    also apply every hint that needs a decision
 *   node scripts/design-library/tune.mjs --accept hint-role-by-usage,hint-unplaced-folder
 *
 * Safe hints only exclude folders that are copies (hint-duplicate-folder) or near-empty native shells (hint-native-shell).
 * Hints that decide what something is (a folder's layer, a colour's role) are only applied with --accept.
 * The config is checked before it is written, and the previous version is kept in design-library/.cache/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { validateConfig, diagnostics } from './validate.mjs';
import { GROUP_BY_CAT } from './taxonomy.mjs';

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const ROOT = path.resolve(arg('root', process.cwd()));
const cfgPath = path.resolve(ROOT, arg('config', 'design-library.config.json'));
const dry = argv.includes('--dry-run');
const accept = new Set((arg('accept', '') || '').split(',').map((s) => s.trim()).filter(Boolean));
const SAFE = new Set(['hint-duplicate-folder', 'hint-native-shell']);
const die = (m) => { console.error(`design-library tune: ${m}`); process.exit(1); };

let cfg = {};
if (fs.existsSync(cfgPath)) { try { cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')); } catch (e) { die(`${path.basename(cfgPath)} is not valid JSON (${e.message}). Fix it first; nothing was changed.`); } }
const OUT = path.resolve(ROOT, typeof cfg.outDir === 'string' ? cfg.outDir : 'design-library');
let st = {}; try { st = JSON.parse(fs.readFileSync(path.join(OUT, 'status.json'), 'utf8')); } catch {}
const diagFile = ['kept-last-good'].includes(st.status) ? path.join(OUT, 'partial', 'diagnostics.json') : path.join(OUT, 'diagnostics.json');
if (!fs.existsSync(diagFile)) die(`no scan results at ${path.relative(ROOT, diagFile)}. Run "npm run design-library" first.`);
let diag; try { diag = JSON.parse(fs.readFileSync(diagFile, 'utf8')); } catch (e) { die(`could not read ${path.relative(ROOT, diagFile)}: ${e.message}`); }
const hints = (diag.diagnostics || []).filter((d) => d.hint && d.config && typeof d.config === 'object');

// Merge without ever overwriting: arrays gain new items, objects gain new keys, an existing different value is a conflict.
const conflicts = [];
const merge = (into, from, at) => {
  let changed = false;
  for (const [k, v] of Object.entries(from)) {
    const p = at ? `${at}.${k}` : k;
    if (Array.isArray(v)) { into[k] ??= []; if (!Array.isArray(into[k])) { conflicts.push(`${p} is not a list in your config`); continue; } for (const x of v) if (!into[k].includes(x)) { into[k].push(x); changed = true; } }
    else if (v && typeof v === 'object') { into[k] ??= {}; if (typeof into[k] !== 'object' || Array.isArray(into[k])) { conflicts.push(`${p} is not an object in your config`); continue; } changed = merge(into[k], v, p) || changed; }
    else if (into[k] === undefined) { into[k] = v; changed = true; }
    else if (into[k] !== v) conflicts.push(`${p} is already "${into[k]}"; the hint suggests "${v}"`);
  }
  return changed;
};

const next = structuredClone(cfg);
const applied = [], waiting = [], already = [];
for (const h of hints) {
  const take = SAFE.has(h.code) || accept.has('all') || accept.has(h.code);
  if (!take) { waiting.push(h); continue; }
  if (merge(next, h.config, '')) applied.push(h); else already.push(h);
}

// Check the result the same way the scanner will.
const before = diagnostics.length;
validateConfig(structuredClone(next), path.basename(cfgPath), new Set([...GROUP_BY_CAT.keys(), 'config.flag']));
const problems = diagnostics.slice(before).filter((d) => d.severity !== 'info');
if (problems.length) die(`the tuned config would not be valid, so nothing was changed:\n  ${problems.map((d) => d.message).join('\n  ')}`);

const show = (h) => `${h.code}: ${h.message}\n      ${JSON.stringify(h.config)}`;
console.log(`design-library tune${dry ? ' (dry run: nothing changed)' : ''}: ${hints.length} setup hint${hints.length === 1 ? '' : 's'} in the last scan`);
if (applied.length) console.log(`\n${dry ? 'Would apply' : 'Applied'}:\n  ${applied.map(show).join('\n  ')}`);
if (already.length) console.log(`\nAlready in your config: ${already.length}`);
if (conflicts.length) console.log(`\nLeft as they are (your config already says otherwise):\n  ${conflicts.join('\n  ')}`);
if (waiting.length) console.log(`\nNeed your decision (apply with --accept <code> or --accept all, or edit the config):\n  ${waiting.map(show).join('\n  ')}`);
if (applied.length && !dry) {
  fs.mkdirSync(path.join(OUT, '.cache'), { recursive: true });
  if (fs.existsSync(cfgPath)) fs.copyFileSync(cfgPath, path.join(OUT, '.cache', 'config.before-tune.json'));
  const tmp = cfgPath + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(next, null, 2) + '\n'); fs.renameSync(tmp, cfgPath);
  console.log(`\nWrote ${path.relative(ROOT, cfgPath)} (previous version: ${path.relative(ROOT, path.join(OUT, '.cache', 'config.before-tune.json'))}). Run "npm run design-library" again to see the effect.`);
}
if (!hints.length) console.log('Nothing to tune.');
process.exitCode = 0;
// Machine-readable line for setup.mjs --auto
if (argv.includes('--json')) console.log('@@TUNE ' + JSON.stringify({ applied: applied.length, waiting: waiting.map((h) => ({ code: h.code, message: h.message, config: h.config })), conflicts }));
