#!/usr/bin/env node
// Static checks on a built report (index.html), so template bugs fail CI instead of reaching target repos.
// Usage: node .github/check-report.mjs <index.html>...   Exit 1 on any failure.
//   - every in-report link (#/page or #/page/anchor) reaches a page that exists, and the anchor exists on that page
//   - no id is used twice inside one page (the page script looks anchors up inside the shown page)
//   - headings inside a page never skip a level (h1, then h2, then h3 ...)
//   - a coverage figure is never shown when nothing was scanned
import fs from 'node:fs';
import path from 'node:path';
let fail = 0;
for (const file of process.argv.slice(2)) {
  const html = fs.readFileSync(file, 'utf8');
  const main = html.slice(html.indexOf('<main'), html.lastIndexOf('</main>'));
  const pages = new Map();
  for (const m of main.matchAll(/<section class="page[^"]*" id="p-([^"]+)"[\s\S]*?(?=<section class="page|$)/g)) pages.set(m[1], m[0]);
  const errs = [];
  for (const [id, body] of pages) {
    const ids = [...body.matchAll(/\sid="([^"]+)"/g)].map((x) => x[1]);
    const dup = [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))];
    if (dup.length) errs.push(`page ${id}: ids used twice: ${dup.slice(0, 5).join(', ')}`);
    const hs = [...body.matchAll(/<h([1-6])[\s>]/g)].map((x) => +x[1]);
    for (let i = 1; i < hs.length; i++) if (hs[i] - hs[i - 1] > 1) { errs.push(`page ${id}: heading h${hs[i - 1]} is followed by h${hs[i]}`); break; }
  }
  const links = [...html.slice(0, html.lastIndexOf('<script>')).matchAll(/href="#\/([^"]*)"/g)].map((x) => x[1].replace(/&amp;/g, '&'));
  for (const l of new Set(links)) {
    const [page, anchor] = l.split(/\/(.*)/s);
    if (!pages.has(page)) { errs.push(`link #/${l}: no page "${page}"`); continue; }
    if (anchor && !pages.get(page).includes(`id="${anchor}"`)) errs.push(`link #/${l}: no "${anchor}" on that page`);
  }
  const json = path.join(path.dirname(file), 'design-library.json');
  if (fs.existsSync(json)) { const c = JSON.parse(fs.readFileSync(json, 'utf8')).issues?.coverage || {};
    if (!(c.tokenized + c.hardcoded) && /of styles use tokens/.test(pages.get('overview') || '')) errs.push('overview shows a coverage figure with no styles scanned'); }
  console.log(`${file}: ${pages.size} pages, ${links.length} links, ${errs.length} problems`);
  for (const e of errs.slice(0, 40)) console.log('  ' + e);
  if (errs.length) fail++;
}
process.exit(fail ? 1 : 0);
