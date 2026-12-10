#!/usr/bin/env node
// Scans .github/fixtures/tailwind-v4 (a copy, in a temp folder) and checks the patterns real Tailwind v4 + shadcn repos
// use are read right: no false errors, no 1:1 contrast rows, Tailwind classes in coverage, a unique page per component.
// Run: node .github/check-tailwind-fixture.mjs   (exit 1 on any failure)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-tw4-'));
fs.cpSync(path.join(HERE, 'fixtures/tailwind-v4'), dir, { recursive: true });
execFileSync(process.execPath, [path.join(HERE, '../kit/scripts/design-library/build-model.mjs'), '--root', dir, '--quiet'], { stdio: 'inherit' });
const out = path.join(dir, 'design-library');
const m = JSON.parse(fs.readFileSync(path.join(out, 'design-library.json'), 'utf8'));
const dg = JSON.parse(fs.readFileSync(path.join(out, 'diagnostics.json'), 'utf8')).diagnostics;
const codes = (c) => dg.filter((d) => d.code === c);
const tok = (n) => m.tokens.list.find((t) => t.name === n);
let fail = 0, pass = 0;
const ok = (label, cond, detail) => { if (cond) pass++; else { fail++; console.error(`FAIL ${label}${detail !== undefined ? `\n  got: ${JSON.stringify(detail)}` : ''}`); } };

// CSS reader: "/*" inside a quoted @source glob, and escaped selectors, are not errors; the file is read to the end
ok('no css-unclosed-comment', !codes('css-unclosed-comment').length, codes('css-unclosed-comment'));
ok('no css-unclosed-block', !codes('css-unclosed-block').length, codes('css-unclosed-block'));
ok('read past escaped selectors', tok('--after-escapes')?.resolved?.default === '8px', tok('--after-escapes')?.resolved);
// @theme inline self-references re-expose a real value: no cycle, no unresolved, value kept
ok('no alias-cycle', !codes('alias-cycle').length, codes('alias-cycle').map((d) => d.message));
ok('no unresolved', !codes('unresolved').length, codes('unresolved').map((d) => d.message));
ok('--radius-sm keeps 4px', tok('--radius-sm')?.resolved?.default === '4px', tok('--radius-sm')?.resolved);
// easing named "timing-function" is an easing, not a duration
ok('no invalid-duration', !codes('invalid-duration').length, codes('invalid-duration').map((d) => d.message));
ok('timing-function is motion.easing', tok('--default-transition-timing-function')?.category === 'motion.easing', tok('--default-transition-timing-function')?.category);
// an ESM config calling require() for a missing plugin is read; settings such as container.center are not tokens
ok('config imported', !codes('import-failed').length, codes('import-failed').map((d) => d.message));
ok('missing plugin reported', codes('config-packages-skipped').length === 1);
ok('config theme read', m.tokens.list.some((t) => t.kind === 'tailwind'));
ok('no boolean token errors', !codes('invalid-dimension').length, codes('invalid-dimension').map((d) => d.message));
// a committed Tailwind build next to its source is skipped, so its copies don't conflict with the source
ok('compiled build skipped', codes('compiled-css-skipped').length === 1);
ok('no conflicting-definition', !codes('conflicting-definition').length, codes('conflicting-definition').map((d) => d.message));
ok('Tailwind defaults not project tokens', !tok('--color-blue-500') && !tok('--text-lg'));
// contrast: opacity modifiers are applied, and one colour on itself is "not checked", never 1:1
const cc = m.foundry.contrastChecks;
ok('no 1:1 contrast rows', !cc.some((x) => x.ratio === 1), cc.filter((x) => x.ratio === 1));
ok('bg-accent/10 checked at 10%', cc.some((x) => x.component === 'Badge' && x.bgAlpha === 0.1), cc.filter((x) => x.component === 'Badge'));
const sk = m.foundry.contrastSkipped || [];
ok('solid colour on itself not checked', sk.some((x) => x.component === 'IconChip' && x.state === 'default' && x.bgAlpha == null), sk);
ok('white on white/10 not checked', sk.some((x) => x.component === 'IconChip' && x.state === 'hover' && x.bgAlpha === 0.1), sk);
ok('amber on amber/10 scored below AA', cc.some((x) => x.component === 'Badge' && x.ratio > 1.5 && !x.AA), cc.filter((x) => x.component === 'Badge'));
// coverage counts Tailwind classes, and splits out arbitrary values
const cl = m.issues.coverage.classes || {};
ok('coverage counts classes', cl.tokenized > 0 && cl.arbitrary === 1, cl);
// three files each exporting Route: three components, three names, three pages
const routes = m.components.list.filter((c) => c.name.split('~')[0] === 'Route');
ok('three Route components', routes.length === 3 && new Set(routes.map((c) => c.name)).size === 3, routes.map((c) => c.name));
// menu: no two links in one folder read the same
const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8'); const i = html.indexOf('<nav class="side"'); const nav = html.slice(i, html.indexOf('</nav>', i));
const stack = [[]], dupes = [];
const close = (l) => { const seen = new Set(); for (const x of l) { if (seen.has(x)) dupes.push(x); seen.add(x); } };
for (const t of nav.matchAll(/<div class="tree">|<div[^>]*>|<\/div>|<a [^>]*>([\s\S]*?)<\/a>/g)) {
  if (t[0] === '<div class="tree">') stack.push([]); else if (t[0].startsWith('<div')) stack.push(null);
  else if (t[0] === '</div>') { const s = stack.pop(); if (s) close(s); } else if (stack.at(-1)) stack.at(-1).push(t[1].replace(/<[^>]+>/g, '').trim());
}
close(stack[0]);
ok('no repeated menu labels', !dupes.length, dupes);

fs.rmSync(dir, { recursive: true, force: true });
console.log(`tailwind fixture: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
