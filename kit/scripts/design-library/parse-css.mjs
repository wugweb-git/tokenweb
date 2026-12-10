// Tolerant, dependency-free CSS / SCSS / Less parser.
// Produces flat rules with their media / container / layer context, plus keyframes etc.

// Comments are blanked (newlines kept, so line numbers hold). Quoted strings are skipped, so "/*" inside a string
// (for example @source './**/*.{ts,tsx}') is not a comment. unclosed: set to the line of a comment that never ends.
export function stripComments(src, loose, onUnclosed) {
  let out = '', i = 0; const n = src.length;
  while (i < n) {
    const c = src[i];
    if (c === '\\') { out += src.slice(i, i + 2); i += 2; continue; }
    if (c === '"' || c === "'") { let j = i + 1; while (j < n && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1; out += src.slice(i, j + 1); i = j + 1; continue; }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); const end = e < 0 ? n : e + 2; if (e < 0 && onUnclosed) onUnclosed(src.slice(0, i).split('\n').length); out += src.slice(i, end).replace(/[^\n]/g, ' '); i = end; continue; }
    if (loose && c === '/' && src[i + 1] === '/' && !/[:(]/.test(src[i - 1] || '')) { let e = src.indexOf('\n', i); if (e < 0) e = n; out += ' '.repeat(e - i); i = e; continue; }
    out += c; i++;
  }
  return out;
}

export function splitTop(str, sep = ',') {
  const out = [];
  let depth = 0, quote = null, cur = '';
  for (let i = 0; i < str.length; i++) {
    const c = str[i];
    if (quote) { cur += c; if (c === quote && str[i - 1] !== '\\') quote = null; continue; }
    if (c === '"' || c === "'") { quote = c; cur += c; continue; }
    if (c === '(' || c === '[') depth++;
    if (c === ')' || c === ']') depth--;
    if (c === sep && depth === 0) { out.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export function parseCSS(srcRaw, { loose = false } = {}) {
  // comments become docs: a comment on the line above a declaration, or after it on the same line
  const docAt = new Map();
  { const re = loose ? /\/\*([\s\S]*?)\*\/|(?:^|[^:'"(\\])\/\/\/?([^\n]*)/g : /\/\*([\s\S]*?)\*\//g; let m;
    while ((m = re.exec(srcRaw))) { const text = (m[1] ?? m[2] ?? '').replace(/^\s*\*+\s?/gm, '').trim(); if (!text || text.length > 300) continue; const startLine = srcRaw.slice(0, m.index).split('\n').length; const endLine = startLine + (m[0].match(/\n/g) || []).length; docAt.set('end:' + endLine, text); docAt.set('start:' + startLine, text); } }
  const diags = [];
  const src = stripComments(srcRaw, loose, (ln) => diags.push({ code: 'css-unclosed-comment', line: ln }));
  const n = src.length;
  let i = 0, line = 1;

  function readUntilDelim() {
    let buf = '', quote = null, paren = 0;
    const startLine = line;
    while (i < n) {
      const c = src[i];
      if (quote) {
        buf += c;
        if (c === '\\') { i++; if (i < n) { buf += src[i]; if (src[i] === '\n') line++; } }
        else if (c === quote) quote = null;
        else if (c === '\n') line++;
        i++; continue;
      }
      if (c === '\\') { buf += c; i++; if (i < n) { buf += src[i]; if (src[i] === '\n') line++; i++; } continue; }
      if (c === '"' || c === "'") { quote = c; buf += c; i++; continue; }
      if (c === '{' && src[i - 1] === '#') { // scss interpolation
        let d = 0;
        while (i < n) {
          const ch = src[i]; buf += ch;
          if (ch === '\n') line++;
          if (ch === '{') d++;
          if (ch === '}') { d--; if (d === 0) { i++; break; } }
          i++;
        }
        continue;
      }
      if (c === '(') paren++; else if (c === ')') paren = Math.max(0, paren - 1);
      if (paren === 0 && (c === '{' || c === '}' || c === ';')) break;
      if (c === '\n') line++;
      buf += c; i++;
    }
    return { buf, startLine };
  }

  function mkStmt(text, ln) {
    if (/^@[\w-]+\s*:/.test(text)) { // less variable
      const k = text.indexOf(':');
      return { type: 'decl', prop: text.slice(0, k).trim(), value: text.slice(k + 1).trim(), line: ln, doc: docAt.get('end:' + (ln - 1)) || docAt.get('start:' + ln) || null };
    }
    if (text.startsWith('@')) {
      const m = text.match(/^@([\w-]+)\s*([\s\S]*)$/);
      return { type: 'at', name: m[1].toLowerCase(), params: m[2].trim(), children: null, line: ln };
    }
    const k = text.indexOf(':');
    if (k < 0) return null;
    let prop = text.slice(0, k).trim();
    let value = text.slice(k + 1).trim();
    const important = /!important\s*$/i.test(value);
    value = value.replace(/\s*!important\s*$/i, '').replace(/\s*!default\s*$/i, '');
    if (!prop.startsWith('--') && !prop.startsWith('$') && !prop.startsWith('@')) prop = prop.toLowerCase();
    const doc = docAt.get('end:' + (ln - 1)) || docAt.get('start:' + ln) || null;
    return { type: 'decl', prop, value, important, line: ln, doc };
  }

  function parseBlock(depth = 0, openLine = 0) {
    const nodes = [];
    while (i < n) {
      const { buf, startLine } = readUntilDelim();
      const text = buf.trim();
      const ln = startLine + ((buf.match(/^\s*/)[0].match(/\n/g) || []).length);
      const c = src[i];
      if (c === '{') {
        i++;
        const children = parseBlock(depth + 1, ln);
        if (text.startsWith('@')) {
          const m = text.match(/^@([\w-]+)\s*([\s\S]*)$/);
          nodes.push({ type: 'at', name: m[1].toLowerCase(), params: m[2].trim(), children, line: ln });
        } else {
          nodes.push({ type: 'rule', selector: text.replace(/\s+/g, ' '), children, line: ln });
        }
      } else if (c === ';') {
        i++;
        if (text) { const s = mkStmt(text, ln); if (s) nodes.push(s); }
      } else {
        if (text) { const s = mkStmt(text, ln); if (s) nodes.push(s); }
        if (c === '}') { if (depth === 0) diags.push({ code: 'css-stray-brace', line }); i++; }
        else if (depth > 0) diags.push({ code: 'css-unclosed-block', line: openLine });
        return nodes;
      }
    }
    if (depth > 0) diags.push({ code: 'css-unclosed-block', line: openLine });
    return nodes;
  }

  const all = [];
  while (i < n) all.push(...parseBlock(0));
  all.diagnostics = diags;
  return all;
}

function combine(parents, child) {
  const kids = splitTop(child);
  if (!parents) return kids;
  const out = [];
  for (const p of parents) for (const k of kids) {
    out.push(k.includes('&') ? k.replace(/&/g, p) : `${p} ${k}`);
    if (out.length > 40) return out;
  }
  return out;
}

export function flatten(nodes, file, lineOffset = 0) {
  const rules = [], keyframes = [], fontFaces = [], atProps = [], topVars = [];
  const L = (l) => l + lineOffset;

  function walk(ns, ctx) {
    const decls = ns.filter((x) => x.type === 'decl');
    const applies = ns.filter((x) => x.type === 'at' && x.name === 'apply').map((x) => x.params);
    if (ctx.selectors && (decls.length || applies.length)) {
      rules.push({
        selectors: ctx.selectors, selector: ctx.selectors.join(', '),
        media: ctx.media, container: ctx.container, supports: ctx.supports, layer: ctx.layer,
        theme: !!ctx.theme, decls: decls.map((d) => ({ ...d, line: L(d.line) })), applies,
        file, line: L(ctx.line || 0),
      });
    } else if (!ctx.selectors) {
      for (const d of decls) if (/^[$@]/.test(d.prop)) topVars.push({ ...d, line: L(d.line), file });
    }
    for (const nd of ns) {
      if (nd.type === 'rule') {
        walk(nd.children, { ...ctx, selectors: combine(ctx.selectors, nd.selector), line: nd.line });
      } else if (nd.type === 'at' && nd.children) {
        const nm = nd.name;
        if (nm === 'media') walk(nd.children, { ...ctx, media: [...ctx.media, nd.params] });
        else if (nm === 'container') walk(nd.children, { ...ctx, container: [...ctx.container, nd.params] });
        else if (nm === 'supports') walk(nd.children, { ...ctx, supports: [...ctx.supports, nd.params] });
        else if (nm === 'layer') walk(nd.children, { ...ctx, layer: nd.params || ctx.layer });
        else if (nm.endsWith('keyframes')) {
          keyframes.push({
            name: nd.params, file, line: L(nd.line),
            frames: nd.children.filter((r) => r.type === 'rule').map((r) => ({
              stop: r.selector,
              decls: r.children.filter((d) => d.type === 'decl').map((d) => ({ prop: d.prop, value: d.value })),
            })),
          });
        } else if (nm === 'font-face') {
          const o = {}; for (const d of nd.children.filter((x) => x.type === 'decl')) o[d.prop] = d.value;
          fontFaces.push({ ...o, file, line: L(nd.line) });
        } else if (nm === 'property') {
          const o = {}; for (const d of nd.children.filter((x) => x.type === 'decl')) o[d.prop] = d.value;
          atProps.push({ name: nd.params, ...o, file });
        } else if (nm === 'utility') { // tailwind v4 custom utility
          walk(nd.children, { ...ctx, selectors: ['.' + nd.params.replace(/-\*$/, '-N')], line: nd.line });
        } else if (nm === 'variant' || nm === 'custom-variant') {
          if (/^dark$/.test(nd.params)) walk(nd.children, { ...ctx, media: [...ctx.media, '(prefers-color-scheme: dark)'] });
          else if (ctx.selectors) walk(nd.children, { ...ctx, selectors: ctx.selectors.map((s) => `${s}:${nd.params}`) });
        } else if (nm === 'theme') {
          walk(nd.children, { ...ctx, selectors: [':root'], theme: true, line: nd.line });
        } else if (nm === 'mixin' || nm === 'function' || nm === 'include' || nm === 'each' || nm === 'if' || nm === 'else') {
          // sass control flow: ignore bodies
        } else walk(nd.children, ctx);
      }
    }
  }
  walk(nodes, { selectors: null, media: [], container: [], supports: [], layer: null });
  return { rules, keyframes, fontFaces, atProps, topVars };
}
