// Documentation sources. Nothing here needs CSS or HTML.
//  1. design-library.docs.json  (tokens, collections, components, pages)
//  2. docs/design-library/*.md  (one page per file; optional front matter: title, group, order)
//  3. comments in CSS / SCSS right above or beside a token declaration
//  4. $description in DTCG token files
import fs from 'node:fs';
import path from 'node:path';
import { parseJsonSafe, validateDocs, report } from './validate.mjs';

export function loadDocs(root, cfg) {
  const docs = { intro: '', tokens: [], collections: {}, components: {}, pages: [], files: [] };
  const jsonPath = path.resolve(root, cfg.docsFile || 'design-library.docs.json');
  if (fs.existsSync(jsonPath)) {
    try {
      const rel = path.relative(root, jsonPath);
      const j = validateDocs(parseJsonSafe(fs.readFileSync(jsonPath, 'utf8'), rel, 'docs-syntax'), rel);
      docs.files.push(rel);
      docs.intro = j.intro || '';
      docs.tokens = Object.entries(j.tokens || {}).map(([pattern, text]) => ({ pattern, text }));
      docs.collections = j.collections || {};
      docs.components = j.components || {};
      for (const p of j.pages || []) docs.pages.push({ id: slug(p.id || p.title), title: p.title || p.id, group: p.group || 'Docs', order: p.order ?? 100, markdown: p.markdown || '' });
    } catch (e) { report('error', 'docs-syntax', `design-library.docs.json: ${e.message}`); }
  }
  const dir = path.resolve(root, cfg.docsDir || 'docs/design-library');
  if (fs.existsSync(dir)) {
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.md')).sort()) {
      let raw; try { raw = fs.readFileSync(path.join(dir, f), 'utf8'); } catch (e) { report('warning', 'docs-invalid', `${f}: ${e.message}`); continue; }
      const fm = raw.match(/^---\n([\s\S]*?)\n---\n?/);
      const meta = {}; if (fm) for (const l of fm[1].split('\n')) { const k = l.indexOf(':'); if (k > 0) meta[l.slice(0, k).trim()] = l.slice(k + 1).trim(); }
      const body = fm ? raw.slice(fm[0].length) : raw;
      const title = meta.title || (body.match(/^#\s+(.+)$/m) || [])[1] || f.replace(/\.md$/, '');
      docs.pages.push({ id: slug(meta.id || f.replace(/\.md$/, '')), title, group: meta.group || 'Docs', order: +(meta.order ?? 100), markdown: body, file: path.relative(root, path.join(dir, f)) });
      docs.files.push(path.relative(root, path.join(dir, f)));
    }
  }
  docs.pages.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  return docs;
}

export const slug = (s) => String(s || 'page').toLowerCase().replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
const globRe = (p) => new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
export function docForToken(docs, name) {
  for (const { pattern, text } of docs.tokens) if (pattern === name || globRe(pattern).test(name)) return text;
  return null;
}

/* Small markdown renderer: headings, paragraphs, lists, tables, code, quotes, bold, italic, links, images. */
const escH = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const inline = (s) => escH(s)
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, a, u) => (/^(https?:|\.?\/|[\w-]+\.)/.test(u) ? `<img alt="${a}" src="${u}">` : m))
  .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => (/^(https?:|#|\.?\/|[\w-]+)/.test(u) && !/^javascript:/i.test(u) ? `<a href="${u}">${t}</a>` : t))
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
// top: the level the text's biggest heading becomes, so headings follow the page's own (h1 title, then h2) with no skipped level.
export function mdToHtml(md, top = 2) {
  const lines = String(md || '').replace(/\r/g, '').split('\n'); const out = []; let i = 0;
  let fence = false; const levels = lines.filter((l) => (/^```/.test(l) ? ((fence = !fence), false) : !fence && /^#{1,4}\s+\S/.test(l))).map((l) => l.match(/^#+/)[0].length);
  const shift = levels.length ? top - Math.min(...levels) : top - 1;
  while (i < lines.length) {
    const l = lines[i];
    if (/^```/.test(l)) { const buf = []; i++; while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]); i++; out.push(`<pre><code>${escH(buf.join('\n'))}</code></pre>`); continue; }
    let m;
    if ((m = l.match(/^(#{1,4})\s+(.+)$/))) { const n = Math.max(2, Math.min(6, m[1].length + shift)); out.push(`<h${n}>${inline(m[2])}</h${n}>`); i++; continue; }
    if (/^\s*\|.*\|\s*$/.test(l) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] || '')) {
      const row = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const head = row(l); i += 2; const rows = []; while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(row(lines[i++]));
      out.push(`<table><thead><tr>${head.map((h) => `<th>${inline(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`); continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) { const ordered = /^\s*\d+\./.test(l); const items = []; while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*]|\d+\.)\s+/, '')); out.push(`<${ordered ? 'ol' : 'ul'}>${items.map((x) => `<li>${inline(x)}</li>`).join('')}</${ordered ? 'ol' : 'ul'}>`); continue; }
    if (/^>\s?/.test(l)) { const buf = []; while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, '')); out.push(`<blockquote>${inline(buf.join(' '))}</blockquote>`); continue; }
    if (!l.trim()) { i++; continue; }
    const buf = []; while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|```|\s*([-*]|\d+\.)\s|>|\s*\|)/.test(lines[i])) buf.push(lines[i++]);
    if (!buf.length) buf.push(lines[i++]);
    out.push(`<p>${inline(buf.join(' '))}</p>`);
  }
  return out.join('\n');
}
