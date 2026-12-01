#!/usr/bin/env node
/**
 * design-library entry point. Runs the scan (core.mjs) into a staging folder, then decides what to keep.
 *
 *   node scripts/design-library/build-model.mjs [--root .] [--out design-library] [--strict] [--quiet]
 *   node scripts/design-library/build-model.mjs --impact --color-primary
 *   node scripts/design-library/build-model.mjs --restore        put the last good output back
 *
 * Save policy (config "onError", default "keep-last-good"):
 *   no structural errors      -> the new output replaces the old one and is copied to .last-good/
 *   structural errors, policy keep-last-good, a previous output exists
 *                             -> the previous output stays; the new one goes to partial/ and the report shows a banner
 *   structural errors, policy write-partial   -> the new output replaces the old one, with the errors listed in the report
 *   structural errors, policy fail            -> like keep-last-good, and the exit code is 1
 *   the scan crashes          -> nothing is replaced; diagnostics.json and a banner explain what happened
 * Baseline (config "baseline": { file, failOn }): with --strict, only problems missing from design-library.baseline.json fail
 *   the run (failOn new-errors by default; new-warnings or errors also allowed). --update-baseline accepts the current problems.
 * Exit codes: 0 ok · 1 new errors with --strict, coverage below minCoverage, or policy fail · 2 crash
 */
import fs from 'node:fs';
import path from 'node:path';
import { diagnostics, report, STRUCTURAL, makeBaseline } from './validate.mjs';

// Node version guard: the scanner uses fs.cpSync, structuredClone-era APIs and top-level await.
if (+process.versions.node.split('.')[0] < 18) { console.error(`design-library needs Node 18 or later; this is Node ${process.versions.node}.`); process.exit(2); }

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const ROOT = path.resolve(arg('root', '.'));
let cfg = {}; try { cfg = JSON.parse(fs.readFileSync(path.resolve(ROOT, arg('config', 'design-library.config.json')), 'utf8')); } catch { /* core reports config problems */ }
const OUT = path.resolve(ROOT, arg('out', typeof cfg.outDir === 'string' ? cfg.outDir : 'design-library'));
const STAGE = path.join(OUT, '.staging'), LAST = path.join(OUT, '.last-good'), PARTIAL = path.join(OUT, 'partial');
const policy = ['keep-last-good', 'write-partial', 'fail'].includes(cfg.onError) ? cfg.onError : 'keep-last-good';
const strict = argv.includes('--strict') || cfg.strict === true;
const OUTPUTS = ['design-library.json', 'tokens.dtcg.json', 'tokens.studio.json', 'component-tokens.json', 'CHANGES.md', 'diagnostics.json', 'index.html', 'exports'];

const rm = (p) => fs.rmSync(p, { recursive: true, force: true });
const copy = (a, b) => { if (fs.existsSync(a)) fs.cpSync(a, b, { recursive: true }); };
const writeAtomic = (file, content) => { fs.mkdirSync(path.dirname(file), { recursive: true }); const tmp = `${file}.${process.pid}.tmp`; fs.writeFileSync(tmp, content); fs.renameSync(tmp, file); };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const banner = (title, body) => `<div role="alert" style="font-family:Arial,sans-serif;background:#fdecea;color:#5f1410;border:2px solid #b3261e;padding:12px 16px;margin:0 0 16px"><strong>${esc(title)}</strong><br>${body}</div>`;
const addBanner = (file, html) => { if (!fs.existsSync(file)) return; let t = fs.readFileSync(file, 'utf8').replace(/<div role="alert" data-dl-banner[\s\S]*?<\/div>/, ''); t = t.replace(/<main[^>]*>/, (m) => `${m}${html.replace('<div role="alert"', '<div role="alert" data-dl-banner')}`); writeAtomic(file, t); };
const status = (s) => writeAtomic(path.join(OUT, 'status.json'), JSON.stringify({ ...s, at: new Date().toISOString(), policy }, null, 2) + '\n');

if (argv.includes('--restore')) {
  if (!fs.existsSync(LAST)) { console.error(fs.existsSync(PARTIAL) ? 'The current output is already the last good one; the failed run is in partial/.' : 'No clean run has been saved yet, so there is nothing to restore.'); process.exit(1); }
  for (const f of OUTPUTS) { rm(path.join(OUT, f)); copy(path.join(LAST, f), path.join(OUT, f)); }
  rm(PARTIAL); status({ status: 'restored' }); console.log(`Restored the last good output into ${OUT}`); process.exit(0);
}

rm(STAGE); fs.mkdirSync(STAGE, { recursive: true });
const pass = argv.filter((a, i) => !['--out', '--prev', '--cache-dir'].includes(a) && !['--out', '--prev', '--cache-dir'].includes(argv[i - 1]) && !['--strict', '--update-baseline'].includes(a));
process.argv = [process.argv[0], process.argv[1], ...pass, '--out', STAGE, '--prev', path.join(OUT, 'design-library.json'), '--exclude', OUT, '--cache-dir', path.join(OUT, '.cache')];

let fatal = null;
try { await import('./core.mjs'); } catch (e) { fatal = e; report('error', 'fatal', `${e.message}`, { stack: String(e.stack || '').split('\n').slice(0, 6).join('\n') }); }

const errors = diagnostics.filter((d) => d.severity === 'error');
// structural errors already accepted in the baseline no longer hold the output back
const structural = errors.filter((d) => STRUCTURAL.has(d.code) && d.new !== false);
const hasPrev = fs.existsSync(path.join(OUT, 'design-library.json'));
const listHtml = (l) => `<ul>${l.slice(0, 8).map((d) => `<li>${esc(d.code)}: ${esc(d.message)}${d.file ? ` (${esc(d.file)}${d.line ? ':' + d.line : ''})` : ''}</li>`).join('')}</ul>${l.length > 8 ? `<p>${l.length - 8} more in diagnostics.json</p>` : ''}`;
let code = globalThis.__dlExit || 0;

if (fatal) {
  writeAtomic(path.join(OUT, 'diagnostics.json'), JSON.stringify({ status: 'crashed', diagnostics }, null, 2) + '\n');
  if (fs.existsSync(path.join(OUT, 'index.html'))) addBanner(path.join(OUT, 'index.html'), banner('The latest scan crashed. This page shows the last good scan.', `${listHtml(errors)}See diagnostics.json for details.`));
  else writeAtomic(path.join(OUT, 'index.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><title>Design library: scan failed</title><body style="font-family:Arial,sans-serif;max-width:760px;margin:40px auto;padding:0 16px"><main><h1>The scan failed</h1>${listHtml(errors)}<p>Nothing was saved. Fix the problem above and run the scan again.</p></main></body></html>`);
  status({ status: 'crashed', errors: errors.length });
  rm(STAGE); console.error(`design-library: scan crashed: ${fatal.message}`); process.exit(2);
}

if (structural.length && hasPrev && policy !== 'write-partial') {
  rm(PARTIAL); fs.renameSync(STAGE, PARTIAL);
  addBanner(path.join(OUT, 'index.html'), banner(`The latest scan found ${structural.length} structural error${structural.length > 1 ? 's' : ''}, so the last good scan was kept.`, `${listHtml(structural)}The new, partial result is in <a href="partial/index.html">partial/index.html</a>. Fix the errors and run again to replace this page.`));
  status({ status: 'kept-last-good', structural: structural.length, errors: errors.length });
  console.warn(`design-library: ${structural.length} structural error(s); kept the last good output, new result in ${path.relative(ROOT, PARTIAL)}/`);
  if (policy === 'fail') code = 1;
} else {
  for (const f of OUTPUTS) { const src = path.join(STAGE, f); if (!fs.existsSync(src)) continue; rm(path.join(OUT, f)); fs.renameSync(src, path.join(OUT, f)); }
  rm(STAGE); rm(PARTIAL);
  // .last-good always holds the latest output with no structural errors
  if (!structural.length) { rm(LAST); fs.mkdirSync(LAST, { recursive: true }); for (const f of OUTPUTS) copy(path.join(OUT, f), path.join(LAST, f)); }
  if (structural.length) addBanner(path.join(OUT, 'index.html'), banner(`This scan has ${structural.length} structural error${structural.length > 1 ? 's' : ''}. Some data may be missing.`, `${listHtml(structural)}See the Validation page.`));
  status({ status: structural.length ? 'partial' : 'ok', errors: errors.length, warnings: diagnostics.filter((d) => d.severity === 'warning').length });
}
const failOn = ['new-errors', 'new-warnings', 'errors'].includes(cfg.baseline?.failOn) ? cfg.baseline.failOn : 'new-errors';
const blocking = failOn === 'errors' ? errors : diagnostics.filter((d) => d.new && (d.severity === 'error' || (failOn === 'new-warnings' && d.severity === 'warning')));
if (strict && blocking.length) { code = Math.max(code, 1); console.error(`design-library: ${blocking.length} ${failOn === 'errors' ? 'errors' : 'new problems'} (failOn: ${failOn}):\n${blocking.slice(0, 10).map((d) => `  ${d.severity} ${d.code} ${d.message}${d.file ? ` (${d.file}${d.line ? ':' + d.line : ''})` : ''}`).join('\n')}`); }
if (argv.includes('--update-baseline')) { const bf = path.resolve(ROOT, typeof cfg.baseline?.file === 'string' ? cfg.baseline.file : 'design-library.baseline.json'); writeAtomic(bf, JSON.stringify(makeBaseline(diagnostics), null, 2) + '\n'); console.log(`design-library: baseline written to ${path.relative(ROOT, bf)} (${diagnostics.length} accepted problems). Commit it.`); }
process.exit(code);
