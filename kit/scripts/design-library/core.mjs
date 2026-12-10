#!/usr/bin/env node
/**
 * design-library: scans a repo and builds an end-to-end design-library model
 * (tokens -> styles -> components -> states -> responsive/PWA -> motion) and
 * writes design-library.json, tokens.dtcg.json, CHANGES.md and index.html.
 * Zero dependencies. Node >= 18.
 *
 *   node build-model.mjs [--root .] [--config design-library.config.json] [--out design-library]
 *   node build-model.mjs --impact --color-primary     (what moves if this token changes?)
 */
process.removeAllListeners('warning');
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { parseCSS, flatten, splitTop } from './parse-css.mjs';
import {
  uniq, kebab, pascal, isColor, toCssColor, isRawHsl, COLOR_LITERAL_RE, refsOf, widthsFromMedia,
  bucketsOfMedia, mediaFeatures, isGlobalScope, modeOf, parseTransition,
  extractBalanced, lineOf,
} from './util.mjs';
import { renderHTML } from './render-html.mjs';
import { tokenizeComponents, buildExports, componentTokenFiles, buildTokensStudio } from './foundry.mjs';
import { COLLECTIONS, GROUP_BY_CAT, classify, classifyWhy, groupPathFor, collectionOf, PROP_TO_CAT, valueTypeOf, VALUE_TYPES, ACCEPTS } from './taxonomy.mjs';
import { diagnostics, report, safe, safeAsync, parseJsonSafe, validateConfig, validateToken, findCycles, DTCG_TYPES, STRUCTURAL, guardrailsFrom, checkGuardrails, applyBaseline, loadBaseline } from './validate.mjs';
import { parseYaml, isTokensStudio, tokensStudioSets, TOKENS_STUDIO_TYPES, isFigmaVariables, importFigmaVariables, importAndroid, importColorset, importStorybookMdx, storyMeta, isDesignGuide, importGuideMarkdown } from './importers.mjs';
import { loadDocs, docForToken } from './docs.mjs';
import { colorMetrics, analyseRamp } from './color.mjs';
import { analyseScale } from './scales.mjs';
import { scanSvgFiles, iconUsage, iconCss } from './icons.mjs';
import { openCache, hash } from './cache.mjs';

// The kit's version, from the VERSION file installed next to this script (so the report's generator label can't go stale).
const VERSION = (() => { try { return fs.readFileSync(new URL('./VERSION', import.meta.url), 'utf8').trim(); } catch { return 'unknown'; } })();
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const ROOT = path.resolve(arg('root', '.'));
const cfgPath = path.resolve(ROOT, arg('config', 'design-library.config.json'));
const KNOWN_CATS = new Set([...GROUP_BY_CAT.keys(), 'config.flag']);
const userCfg = fs.existsSync(cfgPath) ? validateConfig(parseJsonSafe(fs.readFileSync(cfgPath, 'utf8'), path.basename(cfgPath), 'config-syntax') || {}, path.basename(cfgPath), KNOWN_CATS) : {};
const cfg = {
  outDir: 'design-library', ignoreDirs: [], ignorePaths: [], tokenModules: [], maxHardcoded: 400, onError: 'keep-last-good', autoImportTokenModules: true, exportFallbacks: true,
  layers: {}, ...userCfg,
  breakpoints: { tablet: 768, desktop: 1024, ...(userCfg.breakpoints || {}) },
  tailwindScreens: { sm: 640, md: 768, lg: 1024, xl: 1280, '2xl': 1536, ...(userCfg.tailwindScreens || {}) },
};
const BP = cfg.breakpoints;

/* ---- surfaces (UI kits such as admin / user) and brands ---- */
const COLOR_MODES = new Set(['default', 'light', 'dark', 'high-contrast', 'dim', 'contrast']);
const ADMIN_WORDS = /^(admin|dashboard|backoffice|back-office|cms|console|internal|staff|ops|manage|management)$/i;
const USER_WORDS = /^(user|users|customer|customers|client|storefront|shop|store|portal|consumer|account|member|members)$/i;
let WORD_KITS = null; // set after the file list is known: admin/user kits only when both kinds of folder exist
function surfaceOf(rp) {
  const segs = rp.split('/');
  for (const [name, dirs] of Object.entries(cfg.surfaces || {})) if (segs.some((s) => dirs.includes(s)) || dirs.some((d) => d.includes('/') && rp.startsWith(d))) return name;
  const ai = segs.findIndex((s) => s === 'apps' || s === 'sites' || s === 'packages');
  if (ai >= 0 && segs[ai + 1] && ai + 1 < segs.length - 1 && !/^(ui|design-system|ds|tokens|theme|config|core|shared|common|utils|lib|components)$/i.test(segs[ai + 1])) return segs[ai + 1];
  if (WORD_KITS !== false) for (const s of segs.slice(0, -1)) { if (ADMIN_WORDS.test(s)) return 'admin'; if (USER_WORDS.test(s)) return 'user'; }
  return 'shared';
}
function surfaceOfSelector(sel) {
  const m = sel.match(/data-(?:surface|app|kit|area|portal)\s*=\s*["']?([\w-]+)/) || sel.match(/\.(admin|user|customer|dashboard)(?:-(?:theme|ui|app|kit))?\b/);
  return m ? (ADMIN_WORDS.test(m[1]) ? 'admin' : USER_WORDS.test(m[1]) ? 'user' : m[1]) : null;
}
function brandFromPath(rp) { const m = rp.match(/(?:^|\/)(?:brands?|themes?)\/([\w-]+)(?:\/|\.)/); return m && !COLOR_MODES.has(m[1]) ? m[1] : null; }
const OUT = path.resolve(ROOT, arg('out', cfg.outDir));
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');
const cache = openCache(arg('cache-dir', null), cfg.cache !== false && !argv.includes('--no-cache'));
// never scan our own output: the configured outDir, plus anything passed with --exclude (the wrapper passes the real output folder)
const EXCLUDE = [path.resolve(ROOT, cfg.outDir || 'design-library'), ...argv.flatMap((a, i) => (argv[i - 1] === '--exclude' ? [path.resolve(ROOT, a)] : []))];
const warnings = [];
const warn = (m, code = 'scan-warning', extra = {}) => { warnings.push(m); report('warning', code, m, extra); };

/* ====================================================================== 1. SYNC / WALK */
const IGNORE = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.nuxt', '.svelte-kit', 'out', 'coverage', '.turbo', '.cache', 'vendor', 'storybook-static', '.output', '.vercel', '.parcel-cache', '.angular']);
const files = [];
const skipDir = (abs, name) => IGNORE.has(name) || cfg.ignoreDirs.includes(name) || abs === OUT || EXCLUDE.some((x) => abs === x || abs.startsWith(x + path.sep));
const addFile = (abs) => {
  const r = rel(abs); const base = path.basename(abs);
  if (cfg.ignorePaths.some((p) => r.includes(p)) || /\.min\.|\.map$/.test(base)) return;
  let st; try { st = fs.statSync(abs); } catch { return; }
  if (!st.isFile() || st.size > 1_500_000) return;
  files.push({ abs, rel: r, ext: path.extname(base).toLowerCase(), base });
};
// Inside a git repo, read only the files git knows about (tracked, plus new files that are not ignored),
// so build output and anything in .gitignore is skipped without listing it in ignoreDirs.
let gitListed = null;
if (cfg.useGit !== false && !argv.includes('--no-git')) {
  try { gitListed = execSync('git ls-files -z --cached --others --exclude-standard', { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 256 * 1024 * 1024 }).toString().split('\0').filter(Boolean); } catch { gitListed = null; }
}
if (gitListed) {
  const outDirs = new Set();
  for (const r of gitListed) {
    const abs = path.join(ROOT, r); const segs = r.split('/');
    let skip = false; let cur = ROOT;
    for (const s of segs.slice(0, -1)) { cur = path.join(cur, s); if (skipDir(cur, s) || outDirs.has(cur)) { skip = true; break; } }
    if (!skip) addFile(abs);
  }
} else {
  (function walk(dir) {
    let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const abs = path.join(dir, e.name);
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) { if (skipDir(abs, e.name) || ((fs.existsSync(path.join(abs, 'status.json')) || fs.existsSync(path.join(abs, 'diagnostics.json'))) && fs.existsSync(path.join(abs, 'design-library.json')))) continue; walk(abs); continue; }
      addFile(abs);
    }
  })(ROOT);
}
const fileSource = gitListed ? 'git' : 'folder walk';
{ const dirs = new Set(files.flatMap((f) => f.rel.split('/').slice(0, -1))); WORD_KITS = [...dirs].some((d) => ADMIN_WORDS.test(d)) && [...dirs].some((d) => USER_WORDS.test(d)) ? null : false; }
const txt = (f) => (f._t ??= fs.readFileSync(f.abs, 'utf8'));
const byRel = new Map(files.map((f) => [f.rel, f]));

/* ====================================================================== 2. STACK */
const deps = {};
for (const f of files.filter((x) => x.base === 'package.json')) {
  try { const j = JSON.parse(txt(f)); Object.assign(deps, j.dependencies, j.devDependencies); } catch { /* ignore */ }
}
const has = (...n) => n.some((x) => x in deps || Object.keys(deps).some((d) => d.startsWith(x + '/')));
const stack = {
  frameworks: [['react', 'React'], ['next', 'Next.js'], ['vue', 'Vue'], ['nuxt', 'Nuxt'], ['svelte', 'Svelte'], ['astro', 'Astro'], ['@angular/core', 'Angular'], ['solid-js', 'Solid'], ['lit', 'Lit']].filter(([k]) => has(k)).map(([, n]) => n),
  styling: [['tailwindcss', 'Tailwind'], ['styled-components', 'styled-components'], ['@emotion/react', 'Emotion'], ['sass', 'Sass'], ['less', 'Less'], ['@vanilla-extract/css', 'vanilla-extract'], ['@pandacss/dev', 'Panda CSS'], ['class-variance-authority', 'cva'], ['tailwind-variants', 'tailwind-variants']].filter(([k]) => has(k)).map(([, n]) => n),
  ui: [['@radix-ui', 'Radix'], ['@headlessui/react', 'Headless UI'], ['@mui/material', 'MUI'], ['@chakra-ui/react', 'Chakra'], ['antd', 'Ant Design'], ['bits-ui', 'Bits UI']].filter(([k]) => has(k)).map(([, n]) => n),
  motion: [['gsap', 'GSAP'], ['framer-motion', 'Framer Motion'], ['motion', 'Motion'], ['@react-spring/web', 'react-spring'], ['lottie-web', 'Lottie'], ['animejs', 'anime.js']].filter(([k]) => has(k)).map(([, n]) => n),
  tooling: [['storybook', 'Storybook'], ['@storybook/react', 'Storybook'], ['style-dictionary', 'Style Dictionary'], ['vite-plugin-pwa', 'vite-plugin-pwa'], ['next-pwa', 'next-pwa'], ['@serwist/next', 'Serwist'], ['workbox-build', 'Workbox']].filter(([k]) => has(k)).map(([, n]) => n),
};
for (const k of Object.keys(stack)) stack[k] = uniq(stack[k]);

/* ====================================================================== 3. CSS INGEST */
const CSS_EXT = new Set(['.css', '.scss', '.less', '.pcss', '.postcss']);
const SFC_EXT = new Set(['.vue', '.svelte', '.astro', '.html']);
const rules = [], keyframes = [], fontFaces = [], atProps = [], topVars = [];
function ingestCss(text, file, lineOffset, loose) {
  try {
    const r = cache.memo('css', hash(text, file, lineOffset, loose), () => { const parsed = parseCSS(text, { loose }); return { ...flatten(parsed, file, lineOffset), diags: parsed.diagnostics || [] }; });
    for (const d of r.diags) report('error', d.code, `${file}:${d.line + lineOffset}`, { file, line: d.line + lineOffset });
    rules.push(...r.rules); keyframes.push(...r.keyframes); fontFaces.push(...r.fontFaces); atProps.push(...r.atProps); topVars.push(...r.topVars);
  } catch (e) { report('error', 'phase-failed', `CSS ${file}: ${e.message}`, { file }); }
}
// A committed Tailwind build (it starts with the "/*! tailwindcss v…" banner) repeats the theme and adds Tailwind's
// defaults, so reading it next to the real source reports every token twice and with conflicting values. It is skipped
// when the repo has other CSS or a Tailwind config to read; on its own it is still read, as the only source there is.
const isCompiledTw = (f) => CSS_EXT.has(f.ext) && /^(?:\s|@import\s+(?:url\((?:"[^"]*"|'[^']*'|[^)]*)\)|"[^"]*"|'[^']*')[^;]*;)*\/\*!\s*tailwindcss v\d/.test(txt(f).slice(0, 4000));
const compiledCss = files.filter(isCompiledTw);
const sourceCss = files.filter((f) => CSS_EXT.has(f.ext) && !compiledCss.includes(f));
const cssFiles = sourceCss.length || files.some((f) => /^tailwind\.config\./.test(f.base)) ? sourceCss : files.filter((f) => CSS_EXT.has(f.ext));
for (const f of compiledCss) if (!cssFiles.includes(f)) report('info', 'compiled-css-skipped', `${f.rel} is a Tailwind build (it starts with the tailwindcss banner), so its tokens are read from the source instead. To read it anyway, remove it from git or list the source in ignorePaths.`, { file: f.rel });
for (const f of cssFiles) ingestCss(txt(f), f.rel, 0, f.ext === '.scss' || f.ext === '.less');
for (const f of files.filter((x) => SFC_EXT.has(x.ext))) {
  const t = txt(f);
  for (const m of t.matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)) {
    const off = lineOf(t, m.index + m[0].indexOf('>') + 1) - 1;
    ingestCss(m[2], f.rel, off, /lang=["'](scss|less)/.test(m[1]));
  }
}

/* ====================================================================== 4. TOKEN STORE */
const tokens = new Map();
function addToken({ name, kind, value, mode = 'default', bp = null, scope = 'global', file, line, category = null, type = null, description = null, tw = null, surface = null, source = null }) {
  if (value == null) return;
  if (mode === 'default' && file && brandFromPath(file)) mode = brandFromPath(file);
  let t = tokens.get(name);
  if (!t) { t = { name, kind, category, type, description, tw, values: [] }; tokens.set(name, t); }
  if (category && !t.category) t.category = category;
  if (description && !t.description) t.description = description;
  if (tw) t.tw = tw;
  t.values.push({ value: String(value), mode, bp, scope, file, line, surface: surface || (file ? surfaceOf(file) : 'shared'), ...(source ? { source } : {}) });
}
const widthQuery = (media) => { const w = media.filter((m) => /width/.test(m)); return w.length ? w.join(' and ') : null; };

const selfRefs = [];
const isSelfRef = (d) => new RegExp('^var\\(\\s*' + d.prop.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*(,[^)]*)?\\)$').test(d.value.trim());
for (const r of rules) {
  const global = r.selectors.every(isGlobalScope);
  for (const d of r.decls) {
    if (!d.prop.startsWith('--') || d.prop.startsWith('--tw-')) continue;
    if (isSelfRef(d)) { selfRefs.push({ r, d }); continue; }
    const kitSel = surfaceOfSelector(r.selector); const md0 = modeOf(r.selector, r.media);
    addToken({ name: d.prop, kind: 'css-var', value: d.value, description: d.doc || null, mode: kitSel && md0 === 'default' ? `kit:${kitSel}` : md0, bp: widthQuery(r.media), scope: global ? 'global' : r.selector, file: r.file, line: d.line, surface: surfaceOfSelector(r.selector) });
  }
}
for (const { r, d } of selfRefs) {
  const t = tokens.get(d.prop);
  if (t) { (t.exposedIn ??= []).push({ file: r.file, line: d.line, theme: !!r.theme }); continue; }
  addToken({ name: d.prop, kind: 'css-var', value: d.value, description: d.doc || null, mode: modeOf(r.selector, r.media), bp: widthQuery(r.media), scope: r.selectors.every(isGlobalScope) ? 'global' : r.selector, file: r.file, line: d.line });
}
for (const d of topVars) {
  const kind = d.prop[0] === '$' ? 'scss-var' : 'less-var';
  const mv = d.value.trim();
  if (kind === 'scss-var' && /^\(.*:.*\)$/s.test(mv)) { // sass map -> one token per key
    for (const pair of splitTop(mv.slice(1, -1))) { const k = pair.indexOf(':'); if (k < 0) continue; const key = pair.slice(0, k).trim().replace(/["']/g, ''); const val = pair.slice(k + 1).trim(); if (!key || /^\(/.test(val)) continue; addToken({ name: `${d.prop}-${key}`, kind, value: val, file: d.file, line: d.line, description: d.doc || null }); }
    continue;
  }
  addToken({ name: d.prop, kind, value: d.value, file: d.file, line: d.line, description: d.doc || null });
}

/* ---- JSON tokens (W3C DTCG / Style Dictionary) ---- */
const dim = (x) => (x && typeof x === 'object' && 'value' in x ? `${x.value}${x.unit ?? ''}` : x);
function dtcgToCss(raw, type) {
  if (raw == null || typeof raw !== 'object') return raw;
  if ('value' in raw && 'unit' in raw) return dim(raw);
  if (type === 'color' || 'colorSpace' in raw) { if (raw.hex) return raw.hex; const c = raw.components || []; const a = raw.alpha != null && raw.alpha !== 1 ? ` / ${raw.alpha}` : ''; return raw.colorSpace === 'srgb' ? `rgb(${c.map((v) => Math.round(v * 255)).join(' ')}${a})` : `${raw.colorSpace === 'oklch' || raw.colorSpace === 'oklab' || raw.colorSpace === 'lab' || raw.colorSpace === 'lch' || raw.colorSpace === 'hsl' ? raw.colorSpace : 'color(' + raw.colorSpace}(${c.join(' ')}${a})`.replace('color((', 'color('); }
  if (Array.isArray(raw) && (type === 'cubicBezier' || (raw.length === 4 && raw.every((n) => typeof n === 'number')))) return `cubic-bezier(${raw.join(', ')})`;
  if (Array.isArray(raw) && (type === 'fontFamily' || raw.every((n) => typeof n === 'string'))) return raw.map((f) => (/\s/.test(f) && !/^["']/.test(f) ? `"${f}"` : f)).join(', ');
  const pxn = (x) => (x == null ? 0 : /^-?\d+(\.\d+)?$/.test(String(x)) ? (+x === 0 ? '0' : `${x}px`) : dim(x));
  const shadow = (s) => `${s.inset || s.type === 'innerShadow' ? 'inset ' : ''}${pxn(s.offsetX ?? s.x)} ${pxn(s.offsetY ?? s.y)} ${pxn(s.blur)} ${pxn(s.spread)} ${s.color ?? ''}`.trim();
  if (type === 'shadow' || type === 'boxShadow' || (Array.isArray(raw) ? (raw[0]?.offsetX ?? raw[0]?.x) !== undefined : (raw.offsetX ?? raw.x) !== undefined)) return (Array.isArray(raw) ? raw : [raw]).map(shadow).join(', ');
  if (type === 'gradient' || (Array.isArray(raw) && raw[0]?.position !== undefined)) return `linear-gradient(90deg, ${raw.map((s) => `${s.color} ${Math.round((s.position ?? 0) * 100)}%`).join(', ')})`;
  if (type === 'border' || ('width' in raw && 'style' in raw)) return `${dim(raw.width)} ${typeof raw.style === 'string' ? raw.style : 'dashed'} ${raw.color}`;
  if (type === 'transition' || 'timingFunction' in raw) return `${dim(raw.duration)} ${Array.isArray(raw.timingFunction) ? `cubic-bezier(${raw.timingFunction.join(', ')})` : raw.timingFunction} ${dim(raw.delay) ?? ''}`.trim();
  if (type === 'typography' || 'fontSize' in raw) return JSON.stringify(Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, dtcgToCss(v, k === 'fontFamily' ? 'fontFamily' : null)])));
  return JSON.stringify(raw);
}
const DTCG_TYPE = { color: 'color', dimension: null, duration: 'motion.duration', cubicBezier: 'motion.easing', fontFamily: 'typography.fontFamily', fontWeight: 'typography.fontWeight', shadow: 'shadow', border: 'border', transition: 'motion.transition', typography: 'typography.composite', gradient: 'color', number: null, strokeStyle: 'border' };
function walkTokenObj(obj, p, inheritedType, file, sd, mode = 'default') {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return;
  const isTok = '$value' in obj || (sd && 'value' in obj && (typeof obj.value !== 'object' || obj.type in TOKENS_STUDIO_TYPES || Array.isArray(obj.value)));
  if (isTok) {
    const raw = '$value' in obj ? obj.$value : obj.value;
    const type = obj.$type || obj.type || inheritedType || null;
    const name = p.join('.');
    if (obj.$type && !DTCG_TYPES.has(obj.$type)) report('warning', 'dtcg-unknown-type', `${name}: $type "${obj.$type}"`, { file, token: name });
    const children = Object.entries(obj).filter(([k, v]) => !k.startsWith('$') && !['value', 'type', 'description', 'comment', 'extensions', 'attributes'].includes(k) && v && typeof v === 'object');
    if (children.length) report('error', 'dtcg-structure', `${name} has $value and child tokens (${children.map(([k]) => k).slice(0, 3).join(', ')}). The children were read as separate tokens.`, { file, token: name });
    const val = dtcgToCss(raw, type);
    const category = type && TOKENS_STUDIO_TYPES[type] !== undefined ? TOKENS_STUDIO_TYPES[type] : null;
    addToken({ name, kind: 'dtcg', value: val, mode, file, line: 1, category, type: DTCG_TYPES.has(type) ? type : null, description: obj.$description || obj.description || obj.comment || null });
    const modes = obj.$extensions?.mode || obj.$extensions?.modes || obj.$extensions?.['design-library']?.modes;
    if (modes && typeof modes === 'object') for (const [m, v] of Object.entries(modes)) addToken({ name, kind: 'dtcg', value: dtcgToCss(v, type), mode: m, file, line: 1 });
    for (const [k, v] of children) walkTokenObj(v, [...p, k], type, file, sd, mode);
    return;
  }
  const t = obj.$type || inheritedType;
  for (const [k, v] of Object.entries(obj)) if (!k.startsWith('$')) walkTokenObj(v, [...p, k], t, file, sd, mode);
}
function ingestTokenData(j, f, nameHit) {
  if (isFigmaVariables(j)) { for (const r of importFigmaVariables(j, f.rel)) addToken({ ...r, kind: 'dtcg', line: 1 }); return; }
  if (isTokensStudio(j)) { for (const s of tokensStudioSets(j)) walkTokenObj(s.data, [], null, f.rel, true, s.mode); return; }
  walkTokenObj(j, [], null, f.rel, nameHit && !JSON.stringify(j).includes('"$value"'));
}
for (const f of files.filter((x) => x.ext === '.json' && !/^(package(-lock)?|tsconfig.*|jsconfig.*|composer|manifest|components|design-library\.(config|docs))\.json$/.test(x.base) && !/\.webmanifest$/.test(x.base) && !/\.colorset\//.test(x.rel))) {
  const nameHit = /tokens?\.json$|design-tokens|theme\.json$|\.tokens\.json$|variables\.json$|figma/i.test(f.base) || /(^|\/)tokens\//.test(f.rel);
  const t = txt(f);
  if (!nameHit && !t.includes('"$value"') && !t.includes('"variableCollections"') && !t.includes('"$themes"')) continue;
  safe(`tokens ${f.rel}`, () => { const j = parseJsonSafe(t, f.rel); if (j !== undefined) ingestTokenData(j, f, nameHit); });
}
for (const f of files.filter((x) => /\.(ya?ml)$/.test(x.ext) && /tokens?|design-tokens|theme/i.test(x.rel) && !/(^|\/)\.github\/|docker|compose|pnpm-lock|workflow|action\.ya?ml$/i.test(x.rel)))
  safe(`yaml ${f.rel}`, () => { const j = parseYaml(txt(f), f.rel); if (j) ingestTokenData(j, f, true); });
for (const f of files.filter((x) => x.ext === '.xml' && /(^|\/)res\/values[\w-]*\/(colors?|dimens?|integers?)\.xml$/.test(x.rel)))
  safe(`android ${f.rel}`, () => { for (const r of importAndroid(txt(f), f.rel)) addToken({ ...r, kind: 'dtcg' }); });
for (const f of files.filter((x) => /\.colorset\/Contents\.json$/.test(x.rel)))
  safe(`ios ${f.rel}`, () => { for (const r of importColorset(txt(f), f.rel)) addToken({ ...r, kind: 'dtcg', line: 1 }); });
const importedPages = [];
for (const f of files.filter((x) => x.ext === '.mdx'))
  safe(`storybook ${f.rel}`, () => { const r = importStorybookMdx(txt(f), f.rel); for (const tk of r.tokens) addToken({ ...tk, kind: 'dtcg' }); if (r.page) importedPages.push(r.page); });
const guideTokens = [];
for (const f of files.filter((x) => (x.ext === '.md' || x.ext === '.mdx') && isDesignGuide(x.rel) && !x.rel.startsWith((cfg.docsDir || 'docs/design-library') + '/')))
  safe(`guide ${f.rel}`, () => { const r = importGuideMarkdown(txt(f), f.rel); guideTokens.push(...r.tokens); importedPages.push(r.page); });

/* ---- Tailwind config + custom token modules (best effort dynamic import) ---- */
const TW_SECTION = { // tailwind theme key -> default category (refined by name inside the same collection)
  colors: 'color.palette', spacing: 'spacing.scale', gap: 'spacing.gap', padding: 'spacing.padding', margin: 'spacing.margin', inset: 'spacing.position',
  fontSize: 'typography.fontSize', fontFamily: 'typography.fontFamily', fontWeight: 'typography.fontWeight', lineHeight: 'typography.lineHeight', letterSpacing: 'typography.letterSpacing',
  borderRadius: 'radius.scale', borderWidth: 'border.width', boxShadow: 'elevation.shadow', dropShadow: 'elevation.dropShadow', screens: 'layout.breakpoint', container: 'layout.container',
  transitionDuration: 'motion.duration', transitionDelay: 'motion.delay', transitionTimingFunction: 'motion.easing', animation: 'motion.animation',
  zIndex: 'layout.zIndex', opacity: 'opacity.scale', aspectRatio: 'layout.aspect', gridTemplateColumns: 'layout.grid', blur: 'effects.blur', backdropBlur: 'effects.backdropBlur',
  maxWidth: 'sizing.width', minWidth: 'sizing.width', width: 'sizing.width', height: 'sizing.height', minHeight: 'sizing.height', size: 'sizing.size',
};
function flattenTheme(sectionKey, obj, p, file, kind) {
  const cat = TW_SECTION[sectionKey];
  if (obj == null || typeof obj === 'function' || typeof obj === 'boolean') return; // options such as container.center: true are settings, not tokens
  if (Array.isArray(obj)) {
    let v = obj.join(', ');
    let desc = null;
    if (sectionKey === 'fontSize') { v = String(obj[0]); const lh = typeof obj[1] === 'object' ? obj[1]?.lineHeight : obj[1]; if (lh) desc = `line-height ${lh}`; }
    addToken({ name: p.join('.'), kind, value: v, file, line: 1, category: cat, description: desc, tw: { section: sectionKey, key: p.slice(2).filter((x) => x !== 'DEFAULT').join('-') } });
    return;
  }
  if (typeof obj === 'object') { for (const [k, v] of Object.entries(obj)) flattenTheme(sectionKey, v, [...p, k], file, kind); return; }
  addToken({ name: p.join('.'), kind, value: obj, file, line: 1, category: cat, tw: { section: sectionKey, key: p.slice(2).filter((x) => x !== 'DEFAULT').join('-') } });
}
// A package the scan can't load (not installed) stands in as an empty, callable, iterable stub: configs mostly
// require plugins, which don't change the theme. Returns the stubbed names so the report can say what was skipped.
const stubbed = new Set();
function stub(name) { stubbed.add(name); const f = function () { return p; }; const p = new Proxy(f, { get: (_, k) => (k === Symbol.iterator ? function* () {} : k === Symbol.toPrimitive ? () => '' : k === 'default' || k === '__esModule' ? p : p), apply: () => p }); return p; }
async function importConfig(f) {
  const url = pathToFileURL(f.abs).href + '?t=' + Date.now();
  try { const m = await import(url); return m.default ?? m; }
  catch (e) {
    // ES-module configs that still call require(): give them one, as Tailwind's own loader does, then try again.
    if (/require is not defined|module is not defined|__dirname is not defined/.test(e.message)) {
      const real = createRequire(f.abs); const saved = { require: globalThis.require, module: globalThis.module, __dirname: globalThis.__dirname, __filename: globalThis.__filename };
      Object.assign(globalThis, { require: (id) => { try { return real(id); } catch { return stub(id); } }, module: { exports: {} }, __dirname: path.dirname(f.abs), __filename: f.abs });
      try { const m = await import(url + '&cjs'); const c = m.default ?? (Object.keys(globalThis.module.exports).length ? globalThis.module.exports : m);
        if (stubbed.size) report('info', 'config-packages-skipped', `${f.rel}: ${[...stubbed].join(', ')} not installed, so read as empty (plugins only; the theme is read). Run npm ci before the scan to include them.`, { file: f.rel });
        return c; }
      catch (e2) { e = e2; }
      finally { for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; } }
    }
    report('warning', 'import-failed', `${f.rel}: ${e.code || e.message.split('\n')[0]}. Run npm ci before the scan, or use Node >= 22 for .ts configs.`, { file: f.rel }); return null;
  }
}
const twConfigFile = files.find((f) => /^tailwind\.config\.(js|cjs|mjs|ts)$/.test(f.base));
let twConfigLoaded = false;
if (twConfigFile) {
  const c = await importConfig(twConfigFile);
  if (c?.theme) {
    twConfigLoaded = true;
    const theme = { ...c.theme }; const ext = theme.extend || {}; delete theme.extend;
    const merged = {};
    for (const k of new Set([...Object.keys(theme), ...Object.keys(ext)])) merged[k] = typeof theme[k] === 'object' && typeof ext[k] === 'object' && !Array.isArray(theme[k]) ? { ...theme[k], ...ext[k] } : (ext[k] ?? theme[k]);
    for (const [k, v] of Object.entries(merged)) {
      if (k === 'keyframes' && v && typeof v === 'object') {
        for (const [kn, frames] of Object.entries(v)) keyframes.push({ name: kn, file: twConfigFile.rel, line: 1, frames: Object.entries(frames).map(([stop, d]) => ({ stop, decls: Object.entries(d).map(([prop, value]) => ({ prop, value: String(value) })) })) });
      } else if (TW_SECTION[k]) flattenTheme(k, v, ['theme', k], twConfigFile.rel, 'tailwind');
    }
  }
}
const autoMods = cfg.autoImportTokenModules ? files.filter((f) => /^(design-)?tokens?\.(mjs|js|cjs)$|^theme\.(mjs|js)$/.test(f.base) && !/(^|\/)(test|tests|__tests__|dist|build|scripts\/design-library)\//.test(f.rel)).map((f) => f.rel) : [];
for (const mod of uniq([...cfg.tokenModules, ...autoMods])) {
  const f = byRel.get(mod); if (!f) { warn(`tokenModule not found: ${mod}`); continue; }
  const c = await importConfig(f); if (!c || typeof c !== 'object') continue;
  safe(`module ${f.rel}`, () => walkTokenObj({ ...(c.tokens || c.theme || c) }, [f.base.replace(/\.\w+$/, '')], null, f.rel, true));
}

/* ---- design-guide tables: confirm code values, or add documented-only tokens ---- */
const guideNotes = new Map();
for (const g of guideTokens) {
  const key = tokens.has(g.name) ? g.name : tokens.has('--' + g.name) ? '--' + g.name : null;
  if (key) { guideNotes.set(key, g); continue; }
  addToken({ name: g.name, kind: g.name.startsWith('$') ? 'scss-var' : g.name.startsWith('--') ? 'css-var' : 'dtcg', value: g.value, file: g.file, line: g.line, description: g.description, source: 'guide' });
  report('info', 'guide-only', `${g.name} is in the design guide (${g.file}:${g.line}) but not in code.`, { file: g.file, line: g.line, token: g.name });
}

/* ====================================================================== 5. COMPONENT DISCOVERY */
const LAYERS = {
  icons: ['icons', 'icon', 'glyphs', 'iconography'],
  primitives: ['primitive', 'primitives', 'atoms', 'atom', 'base', 'foundation', 'foundations', 'core'],
  ui: ['ui'],
  components: ['components', 'component', 'molecules', 'molecule', 'elements', 'widgets'],
  blocks: ['blocks', 'block', 'sections', 'section', 'organisms', 'organism', 'modules'],
  patterns: ['patterns', 'pattern', 'compositions', 'recipes', 'features'],
  layouts: ['layouts', 'layout', 'shells', 'templates', 'template'],
  pages: ['pages', 'page', 'screens', 'screen', 'views', 'routes', 'app'],
};
for (const [k, v] of Object.entries(cfg.layers || {})) LAYERS[k] = uniq([...(LAYERS[k] || []), ...v]);
const LAYER_ORDER = ['icons', 'primitives', 'ui', 'components', 'blocks', 'patterns', 'layouts', 'pages', 'unclassified'];
function layerOfPath(rp) {
  const segs = rp.split('/').slice(0, -1).reverse().map((s) => s.toLowerCase());
  for (const s of segs) for (const [layer, names] of Object.entries(LAYERS)) if (names.includes(s)) return layer;
  return null;
}
const isStory = (f) => /\.(stories|story)\.[jt]sx?$|\.stories\.mdx$/.test(f.rel);
const isTest = (f) => /\.(test|spec)\.[jt]sx?$|__tests__|\.d\.ts$/.test(f.rel);
const exportsOf = (t) => {
  const out = [];
  for (const m of t.matchAll(/export\s+(?:default\s+)?(?:async\s+)?(?:function\*?|class|const|let)\s+([A-Z]\w*)/g)) out.push(m[1]);
  for (const m of t.matchAll(/export\s*\{([^}]+)\}/g)) for (const p of m[1].split(',')) { const n = p.trim().split(/\s+as\s+/).pop(); if (/^[A-Z]\w*$/.test(n)) out.push(n); }
  return uniq(out);
};
const comps = [];
for (const f of files.filter((x) => ['.tsx', '.jsx', '.vue', '.svelte', '.astro'].includes(x.ext) && !isStory(x) && !isTest(x))) {
  const t = txt(f);
  const ex = exportsOf(t);
  const isJsx = f.ext === '.tsx' || f.ext === '.jsx';
  if (isJsx && !(ex.length && /<[A-Za-z][\w.]*[\s>/]/.test(t))) continue;
  { // a file that only wraps children in providers renders no UI of its own: not a component
    const intrinsic = /<(?!\/)(?:[a-z][a-z0-9]*(?:-[a-z0-9]+)*)[\s>/]/.test(t.replace(/<(script|style)[\s\S]*?<\/\1>/g, ''));
    const onlyProviders = [...t.matchAll(/<([A-Z][\w.]*)/g)].every((m) => /Provider$|\.Provider$|Context|Fragment|Suspense|ErrorBoundary|Router|Outlet|Slot$/.test(m[1]));
    const nonUiDir = /(^|\/)(lib|libs|utils|util|hooks|providers|context|contexts|services|api|server|store|stores|state|helpers)\//.test(f.rel);
    if (isJsx && !intrinsic && (onlyProviders || nonUiDir)) { report('info', 'skipped-non-ui', `${f.rel} renders no UI of its own (providers or logic only), so it is not listed as a component.`, { file: f.rel }); continue; }
  }
  let base = f.base.replace(/\.[^.]+$/, '');
  const dir = path.basename(path.dirname(f.rel));
  let name;
  if (['index', 'page', 'layout', 'route', 'template'].includes(base)) name = pascal(dir) + (base === 'index' ? '' : pascal(base));
  else name = pascal(base);
  if (isJsx) { if (ex.includes(name)) { /* ok */ } else if (ex.length) name = ex[0]; }
  const parts = ex.filter((e) => e !== name).slice(0, 12);
  let layer = layerOfPath(f.rel), layerSource = 'path';
  comps.push({ id: f.rel, name, file: f.rel, f, text: t, layer, layerSource, exports: ex, parts, framework: f.ext.slice(1), surface: surfaceOf(f.rel) });
}
const compByExport = new Map();
for (const c of comps) { compByExport.set(c.name, c); for (const p of c.parts) if (!compByExport.has(p)) compByExport.set(p, c); }
// disambiguate duplicate names
// Same-named components get a suffix: their kit, else their folder. When that is taken too (a router with one "Route"
// export per file in one folder), the file name, then a number, so every component keeps its own name and page.
{ const taken = new Set(); for (const c of comps) { if (!taken.has(c.name)) { taken.add(c.name); continue; }
  const base = c.name; const tries = [c.surface !== 'shared' ? c.surface : path.basename(path.dirname(c.file)), path.basename(c.file).replace(/\.[^.]+$/, '')];
  let name = tries.map((x) => `${base}~${x}`).find((x) => !taken.has(x)); for (let i = 2; !name; i++) if (!taken.has(`${base}~${tries[1]}-${i}`)) name = `${base}~${tries[1]}-${i}`;
  c.name = name; taken.add(name); } }

/* ---- uses / composition (also feeds layer inference) ---- */
for (const c of comps) {
  const tags = new Set();
  for (const m of c.text.matchAll(/<([A-Z][\w]*)(?:\.[\w.]+)?[\s/>]/g)) tags.add(m[1]);
  for (const m of c.text.matchAll(/<([a-z]+(?:-[a-z0-9]+)+)[\s/>]/g)) tags.add(pascal(m[1]));
  c.uses = uniq([...tags].map((n) => compByExport.get(n)?.name).filter((n) => n && n !== c.name));
}
for (const c of comps) c.usedBy = [];
for (const c of comps) for (const u of c.uses) { const t = comps.find((x) => x.name === u); if (t && !t.usedBy.includes(c.name)) t.usedBy.push(c.name); }
for (const c of comps) {
  if (!c.layer) {
    c.layerSource = 'composition';
    c.layer = c.uses.length === 0 ? 'primitives' : c.uses.length <= 3 ? 'components' : 'blocks';
  }
}

/* ---- props / variants (code) ---- */
function parseObjectKeys(objText) {
  // top-level keys -> array of sub-keys ({a:{x:..,y:..}} => {a:[x,y]})
  const out = {}; const raw = objText.slice(1, -1);
  // blank string contents (keep length) so "hover:bg-x" inside class strings is never read as a key
  const inner = raw.replace(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g, (q, d, body) => d + body.replace(/[^\n]/g, '_') + d);
  const keyAt = (idx, len) => raw.substr(idx, len).replace(/['"]/g, '');
  const re = /(?:^|[,{\s])(\w+|'[^']+'|"[^"]+")\s*:\s*\{/g; let m;
  const depthAt = (idx) => { let d = 0; for (let i = 0; i < idx; i++) { if (inner[i] === '{') d++; else if (inner[i] === '}') d--; } return d; };
  while ((m = re.exec(inner))) {
    const open = m.index + m[0].length - 1;
    if (depthAt(open) !== 0) continue;
    const body = extractBalanced(inner, open); if (!body) continue;
    const key = keyAt(m.index + m[0].indexOf(m[1]), m[1].length);
    const subs = []; const sre = /(?:^|[,{\s])(\w[\w-]*|'[^']+'|"[^"]+")\s*:/g; let s;
    const b = body.slice(1, -1); const bOff = open + 1;
    while ((s = sre.exec(b))) { let d = 0; for (let i = 0; i < s.index; i++) { if (b[i] === '{') d++; else if (b[i] === '}') d--; } if (d === 0) subs.push(keyAt(bOff + s.index + s[0].indexOf(s[1]), s[1].length)); }
    out[key] = uniq(subs);
    re.lastIndex = open + body.length;
  }
  return out;
}
const VARIANT_KEYS = /^(variant|size|intent|tone|color|kind|shape|appearance|status|severity|density|elevation|orientation|align|type)$/;
for (const c of comps) {
  c.props = []; c.variants = {}; c.defaults = {};
  const t = c.text;
  const bodies = [];
  for (const m of t.matchAll(/(?:interface\s+\w*Props\b[^{]*|type\s+\w*Props\s*=\s*(?:[^{;]*?))\{/g)) {
    const body = extractBalanced(t, m.index + m[0].length - 1); if (body) bodies.push(body);
  }
  const dp = t.search(/defineProps\s*<\s*\{/); if (dp >= 0) { const body = extractBalanced(t, t.indexOf('{', dp)); if (body) bodies.push(body); }
  for (const body of bodies) {
    for (const m of body.slice(1, -1).matchAll(/^\s*(\w+)(\?)?\s*:\s*([^;\n]+)/gm)) {
      const type = m[3].trim().replace(/,$/, '');
      const opts = [...type.matchAll(/(["'])([^"']+)\1/g)].map((x) => x[2]);
      c.props.push({ name: m[1], type, optional: !!m[2], options: opts.length > 1 && /\|/.test(type) ? opts : undefined });
    }
  }
  for (const m of t.matchAll(/export\s+let\s+(\w+)(?:\s*:\s*([^=;]+))?(?:\s*=\s*([^;\n]+))?/g)) c.props.push({ name: m[1], type: (m[2] || '').trim() || 'any', optional: m[3] !== undefined, default: m[3]?.trim() });
  for (const p of c.props) if (p.options && !c.variants[p.name]) c.variants[p.name] = { options: p.options, source: 'prop-type' };
  for (const m of t.matchAll(/\bvariants\s*:\s*\{/g)) {
    const body = extractBalanced(t, m.index + m[0].length - 1); if (!body) continue;
    const axes = Object.entries(parseObjectKeys(body));
    for (const [k, subs] of axes) if (subs.length) c.variants[k] = { options: subs, source: 'cva' };
    // remember which classes belong to which variant option, so Tailwind styles can be filed per variant
    c.classVariant ??= new Map();
    { const pre = t.slice(Math.max(0, m.index - 4000), m.index); const bm = [...pre.matchAll(/\b(?:cva|tv)\s*\(\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)].pop();
      if (bm) for (const cl of bm[2].split(/\s+/).filter(Boolean)) { if (!c.classVariant.has(cl)) c.classVariant.set(cl, []); c.classVariant.get(cl).push(null); } }
    axes.forEach(([axis], ai) => {
      const am = body.match(new RegExp(`(?:^|[,{\\s])["']?${axis.replace(/[-]/g, '\\-')}["']?\\s*:\\s*\\{`)); if (!am) return;
      const ab = extractBalanced(body, am.index + am[0].length - 1); if (!ab) return;
      for (const om of ab.matchAll(/(?:^|[,{\s])(["']?)([\w-]+)\1\s*:\s*(["'`])((?:\\.|(?!\3)[^\\])*)\3/g)) {
        const label = ai === 0 ? om[2] : `${axis}-${om[2]}`;
        for (const cl of om[4].split(/\s+/).filter(Boolean)) { if (!c.classVariant.has(cl)) c.classVariant.set(cl, []); c.classVariant.get(cl).push(label); }
      }
    });
  }
  const dv = t.match(/defaultVariants\s*:\s*\{([^}]*)\}/);
  if (dv) for (const m of dv[1].matchAll(/(\w+)\s*:\s*["']([^"']+)["']/g)) c.defaults[m[1]] = m[2];
  c.props = c.props.filter((p, i, a) => a.findIndex((x) => x.name === p.name) === i).slice(0, 40);
}

/* ---- stories ---- */
for (const c of comps) c.stories = [];
for (const f of files.filter(isStory)) {
  const t = txt(f);
  const base = pascal(f.base.replace(/\.(stories|story)\.[^.]+$/, ''));
  const title = (t.match(/title\s*:\s*["']([^"']+)["']/) || [])[1];
  const target = comps.find((c) => c.name === base) || (title && comps.find((c) => c.name === pascal(title.split('/').pop())));
  if (!target) continue;
  { const sm = safe(`story meta ${f.rel}`, () => storyMeta(t), { variants: {} }); if (sm.description) target.storyDescription = sm.description; for (const [k, o] of Object.entries(sm.variants)) if (!target.variants[k]) target.variants[k] = { options: o, source: 'storybook' }; }
  for (const m of t.matchAll(/export\s+const\s+(\w+)\s*(?::[^=]+)?=\s*(\{)?/g)) {
    if (['meta', 'default'].includes(m[1])) continue;
    let args = {};
    if (m[2]) { const body = extractBalanced(t, m.index + m[0].length - 1); const a = body && body.match(/args\s*:\s*\{([^}]*)\}/); if (a) for (const x of a[1].matchAll(/(\w+)\s*:\s*(["'][^"']*["']|true|false|[\d.]+)/g)) args[x[1]] = x[2].replace(/["']/g, ''); }
    target.stories.push({ name: m[1], file: f.rel, args });
  }
}

/* ====================================================================== 6. TOKEN RESOLUTION */
function substVars(str, fn) {
  let out = '', i = 0;
  while (i < str.length) {
    const k = str.indexOf('var(', i);
    if (k < 0) { out += str.slice(i); break; }
    out += str.slice(i, k);
    const span = extractBalanced(str, k + 3, '(', ')');
    if (!span) { out += str.slice(k); break; }
    const inner = span.slice(1, -1); const parts = splitTop(inner, ',');
    out += fn(parts[0].trim(), parts.slice(1).join(',').trim() || null, 'var' + span);
    i = k + 3 + span.length;
  }
  return out;
}
function pickValue(t, mode) {
  const cands = t.values.filter((v) => v.bp == null && (v.scope === 'global' || t.kind !== 'css-var'));
  const pool = cands.length ? cands : t.values.filter((v) => v.bp == null).length ? t.values.filter((v) => v.bp == null) : t.values;
  const exact = pool.filter((v) => v.mode === mode);
  if (exact.length) return exact[exact.length - 1];
  if (mode !== 'default') return null;
  return pool.find((v) => v.mode === 'light') || pool[pool.length - 1] || null;
}
function resolve(name, mode, seen = new Set()) {
  const t = tokens.get(name); if (!t || seen.has(name)) return null;
  const pv = pickValue(t, mode) || pickValue(t, 'default'); if (!pv) return null;
  return resolveStr(pv.value, mode, new Set([...seen, name]), t.kind);
}
function resolveStr(str, mode, seen, kind) {
  let s = substVars(str, (n, fb, raw) => { const r = resolve(n, mode, seen); return r ?? (fb ? resolveStr(fb, mode, seen, kind) : raw); });
  if (kind === 'dtcg') s = s.replace(/\{([\w.\-/]+)\}/g, (m, n) => resolve(n, mode, seen) ?? m);
  if (kind === 'scss-var') s = s.replace(/\$[\w-]+/g, (m) => resolve(m, mode, seen) ?? m);
  if (kind === 'less-var') s = s.replace(/@[\w-]+/g, (m) => resolve(m, mode, seen) ?? m);
  if (kind === 'scss-var' || kind === 'less-var' || kind === 'dtcg') s = evalArith(s);
  return s;
}
// Sass/Less arithmetic: "1rem * 2.5" -> "2.5rem", "24px / 2" -> "12px", "8px + 4px" -> "12px"
function evalArith(s) {
  const num = '(-?\\d*\\.?\\d+)([a-z%]*)';
  const re = new RegExp(`^\\(?\\s*${num}\\s*([*/+-])\\s*${num}\\s*\\)?$`);
  const m = String(s).trim().match(re); if (!m) return s;
  const [, a, ua, op, c, uc] = m; const x = +a, y = +c;
  if ((op === '*' && ua && uc) || (op === '/' && uc && uc !== ua) || ((op === '+' || op === '-') && ua !== uc)) return s;
  const r = op === '*' ? x * y : op === '/' ? (uc === ua && ua ? x / y : x / y) : op === '+' ? x + y : x - y;
  const unit = op === '/' && uc === ua ? '' : ua || uc;
  return `${Math.round(r * 10000) / 10000}${unit}`;
}
const globRe = (p) => new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
const resolveAny = (str, mode = 'default') => resolveStr(str, mode, new Set(), 'css-var');
function modesOf(name, seen = new Set()) {
  const t = tokens.get(name); if (!t || seen.has(name)) return new Set();
  seen.add(name);
  const s = new Set(t.values.filter((v) => v.bp == null).map((v) => v.mode));
  for (const v of t.values) for (const r of refsOf(v.value, t.kind)) for (const m of modesOf(r, seen)) s.add(m);
  s.delete('default'); s.delete('light');
  return s;
}

const COMP_NAME_PREFIXES = new Set(comps.map((c) => kebab(c.name.split('~')[0])));
for (const t of tokens.values()) {
  t.display = t.name.replace(/^(--|\$|@)/, '');
  const dotted = ['dtcg', 'tailwind', 'module'].includes(t.kind);
  const def = pickValue(t, 'default');
  t.refs = uniq(t.values.flatMap((v) => refsOf(v.value, t.kind))).filter((r) => tokens.has(r));
  const defRefs = def ? refsOf(def.value, t.kind).filter((r) => tokens.has(r)) : [];
  t.aliasOf = defRefs;
  t.resolved = { default: resolve(t.name, 'default') };
  for (const m of modesOf(t.name)) { const r = resolve(t.name, m); if (r) t.resolved[m] = r; }
  const rv = t.resolved.default ?? def?.value ?? '';
  { // explicit category (tailwind section) is a collection hint: refine by name inside that collection
    const hint = t.category; const why = classifyWhy((t.kind === 'tailwind' ? t.name.split('.').filter((p) => !/^(theme|module)$/.test(p) && !TW_SECTION[p]).join('-') : t.display) || t.display, rv, hint && collectionOf(hint) === 'color' ? 'color' : t.type);
    const guess = why.category;
    t.category = hint ? (collectionOf(guess) === collectionOf(hint) ? guess : hint) : guess;
    t.classifiedBy = hint ? { by: t.kind === 'tailwind' ? 'tailwind-section' : 'source-type', rule: `${hint}${collectionOf(guess) === collectionOf(hint) ? ` refined by ${why.by}` : ''}` } : why;
  }
  // literal-valued tokens are primitives; alias tokens are semantic; scoped/component-prefixed are component tokens
  const literal = t.values.every((v) => refsOf(v.value, t.kind).length === 0);
  const scoped = t.values.some((v) => v.scope !== 'global');
  const compPrefixed = [...COMP_NAME_PREFIXES].some((p) => p.length > 2 && (t.display.toLowerCase().startsWith(p + '-') || t.display.toLowerCase().startsWith(p + '.')));
  t.tier = scoped || compPrefixed ? 'component' : literal ? 'primitive' : 'semantic';
  // a literal with a role name (color.text, radius.role…) is a semantic token holding a raw value
  t.rawSemantic = t.tier === 'primitive' && ((collectionOf(t.category) === 'color' && !['color.palette', 'color.gradient'].includes(t.category)) || ['radius.role', 'sizing.control', 'spacing.section'].includes(t.category));
  if (t.rawSemantic) t.tier = 'semantic';
  for (const [pat, cat] of Object.entries(cfg.overrides?.category || {})) if (globRe(pat).test(t.name)) { t.category = cat; t.classifiedBy = { by: 'override', rule: pat }; }
  for (const [pat, tr] of Object.entries(cfg.overrides?.tier || {})) if (globRe(pat).test(t.name)) t.tier = tr;
  t.surfaces = uniq(t.values.map((v) => v.surface));
  t.brands = uniq(t.values.map((v) => v.mode).filter((m) => !COLOR_MODES.has(m) && !m.startsWith('kit:')));
  t.group = groupPathFor(t.kind === 'tailwind' ? t.display.split('.').filter((p) => !/^(theme|module)$/.test(p) && !TW_SECTION[p]).join('.') : t.display, t.category, dotted);
  t.collection = collectionOf(t.category);
  t.valueType = valueTypeOf(def?.value, t.resolved.default, t.category);
  t.resolvedType = valueTypeOf(t.resolved.default, t.resolved.default, t.category);
  t.fallbacks = uniq(t.values.flatMap((v) => [...String(v.value).matchAll(/var\(\s*(--[\w-]+)\s*,\s*([^)]+)\)/g)].map((m) => `${m[1]} → ${m[2].trim()}`)));
  t.responsive = t.values.filter((v) => v.bp).map((v) => ({ query: v.bp, buckets: bucketsOfMedia(v.bp, BP), value: v.value }));
  // alias chain
  const chain = [t.name]; let cur = t;
  const seenC = new Set([t.name]);
  while (cur.aliasOf?.length && !seenC.has(cur.aliasOf[0])) { cur = tokens.get(cur.aliasOf[0]); chain.push(cur.name); seenC.add(cur.name); }
  t.chain = chain;
}
// tailwind tokens that alias CSS vars (shadcn pattern) are semantic roles
for (const t of tokens.values()) if (t.kind === 'tailwind' && t.tier === 'primitive' && t.aliasOf.length === 0) t.tier = 'primitive';

/* ---- tailwind class lookup ---- */
const twLookup = { animate: new Map(), blur: new Map(), aspect: new Map(), container: new Map(), breakpoint: new Map(), insetShadow: new Map(), dropShadow: new Map(), colors: new Map(), fontSize: new Map(), fontWeight: new Map(), fontFamily: new Map(), lineHeight: new Map(), letterSpacing: new Map(), radius: new Map(), shadow: new Map(), duration: new Map(), easing: new Map(), zIndex: new Map(), opacity: new Map(), spacing: new Map() };
const V4 = [[/^--color-(.+)$/, 'colors'], [/^--animate-(.+)$/, 'animate'], [/^--blur-(.+)$/, 'blur'], [/^--aspect-(.+)$/, 'aspect'], [/^--container-(.+)$/, 'container'], [/^--breakpoint-(.+)$/, 'breakpoint'], [/^--inset-shadow-(.+)$/, 'insetShadow'], [/^--drop-shadow-(.+)$/, 'dropShadow'], [/^--text-([^-]+(?:-[^-]+)*?)$/, 'fontSize'], [/^--font-weight-(.+)$/, 'fontWeight'], [/^--font-(.+)$/, 'fontFamily'], [/^--leading-(.+)$/, 'lineHeight'], [/^--tracking-(.+)$/, 'letterSpacing'], [/^--radius-(.+)$/, 'radius'], [/^--shadow-(.+)$/, 'shadow'], [/^--ease-(.+)$/, 'easing'], [/^--spacing-(.+)$/, 'spacing']];
const SEC2LOOK = { animation: 'animate', blur: 'blur', aspectRatio: 'aspect', maxWidth: 'container', screens: 'breakpoint', dropShadow: 'dropShadow', colors: 'colors', fontSize: 'fontSize', fontWeight: 'fontWeight', fontFamily: 'fontFamily', lineHeight: 'lineHeight', letterSpacing: 'letterSpacing', borderRadius: 'radius', boxShadow: 'shadow', transitionDuration: 'duration', transitionTimingFunction: 'easing', zIndex: 'zIndex', opacity: 'opacity', spacing: 'spacing' };
for (const t of tokens.values()) {
  if (t.tw && SEC2LOOK[t.tw.section]) twLookup[SEC2LOOK[t.tw.section]].set(t.tw.key || 'DEFAULT', t.name);
  if (t.kind === 'css-var') for (const [re, k] of V4) { const m = t.name.match(re); if (m) { twLookup[k].set(m[1], t.name); break; } }
}
const TW_VARIANT_STATE = /^(hover|focus|focus-visible|focus-within|active|disabled|enabled|checked|indeterminate|invalid|valid|required|optional|placeholder-shown|read-only|open|empty|first|last|odd|even|visited|target|selection|placeholder|file|marker|before|after|group-.+|peer-.+|aria-.+|data-.+|has-.+|user-invalid|autofill|first-letter|first-line)$/;
const TW_UTIL_RE = /^!?-?(bg|text|border|ring|p[xytrbl]?|m[xytrbl]?|gap|space|w|h|min|max|size|flex|grid|col|row|items|justify|self|place|content|order|rounded|shadow|font|leading|tracking|opacity|z|inset|top|left|right|bottom|overflow|transition|duration|delay|ease|animate|cursor|select|pointer|outline|fill|stroke|object|aspect|block|inline|hidden|absolute|relative|fixed|sticky|static|truncate|underline|uppercase|lowercase|capitalize|sr-only|translate|scale|rotate|origin|blur|backdrop|divide|accent|caret|decoration|line|whitespace|break|list|appearance|resize|transform|filter|isolate|container|sm|md|lg|italic|antialiased|no-underline)(-|$|\/)/;
function splitTwVariants(tok) {
  const out = []; let depth = 0, cur = '';
  for (const ch of tok) { if (ch === '[') depth++; if (ch === ']') depth--; if (ch === ':' && depth === 0) { out.push(cur); cur = ''; } else cur += ch; }
  return { variants: out, util: cur };
}
const isTwClass = (tok) => { const { util } = splitTwVariants(tok); return TW_UTIL_RE.test(util); };
// Tailwind's built-in scale, used when the project does not define the token itself (shown as framework default)
const TW_DEFAULTS = {
  fontSize: { xs: '0.75rem', sm: '0.875rem', base: '1rem', lg: '1.125rem', xl: '1.25rem', '2xl': '1.5rem', '3xl': '1.875rem', '4xl': '2.25rem', '5xl': '3rem', '6xl': '3.75rem', '7xl': '4.5rem', '8xl': '6rem', '9xl': '8rem' },
  fontWeight: { thin: '100', extralight: '200', light: '300', normal: '400', medium: '500', semibold: '600', bold: '700', extrabold: '800', black: '900' },
  tracking: { tighter: '-0.05em', tight: '-0.025em', normal: '0em', wide: '0.025em', wider: '0.05em', widest: '0.1em' },
  leading: { none: '1', tight: '1.25', snug: '1.375', normal: '1.5', relaxed: '1.625', loose: '2' },
  radius: { none: '0', xs: '0.125rem', sm: '0.25rem', DEFAULT: '0.25rem', md: '0.375rem', lg: '0.5rem', xl: '0.75rem', '2xl': '1rem', '3xl': '1.5rem', '4xl': '2rem', full: '9999px' },
  shadow: { '2xs': '0 1px rgb(0 0 0 / 0.05)', xs: '0 1px 2px 0 rgb(0 0 0 / 0.05)', sm: '0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)', DEFAULT: '0 1px 3px 0 rgb(0 0 0 / 0.1)', md: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)', lg: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)', xl: '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)', '2xl': '0 25px 50px -12px rgb(0 0 0 / 0.25)', none: 'none' },
  duration: { 75: '75ms', 100: '100ms', 150: '150ms', 200: '200ms', 300: '300ms', 500: '500ms', 700: '700ms', 1000: '1000ms' },
  ease: { linear: 'linear', in: 'cubic-bezier(0.4, 0, 1, 1)', out: 'cubic-bezier(0, 0, 0.2, 1)', 'in-out': 'cubic-bezier(0.4, 0, 0.2, 1)' },
  z: { 0: '0', 10: '10', 20: '20', 30: '30', 40: '40', 50: '50' },
};
const TW_DEFAULT_RULES = [
  [/^text-(xs|sm|base|lg|[2-9]?xl)$/, 'fontSize', 'font-size', 'typography.fontSize'], [/^font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black)$/, 'fontWeight', 'font-weight', 'typography.fontWeight'],
  [/^tracking-(\w+)$/, 'tracking', 'letter-spacing', 'typography.letterSpacing'], [/^leading-(\w+)$/, 'leading', 'line-height', 'typography.lineHeight'],
  [/^rounded(?:-(?:[trbl]{1,2}|[se]{1,2}))?(?:-(\w+))?$/, 'radius', 'border-radius', 'radius.scale'], [/^shadow(?:-([\w]+))?$/, 'shadow', 'box-shadow', 'elevation.shadow'],
  [/^duration-(\d+)$/, 'duration', 'transition-duration', 'motion.duration'], [/^ease-([\w-]+)$/, 'ease', 'transition-timing-function', 'motion.easing'], [/^z-(\d+)$/, 'z', 'z-index', 'layout.zIndex'],
];
const SPACING_UTIL = /^(p[xytrbse]?|m[xytrbse]?|gap(?:-[xy])?|space-[xy]|inset(?:-[xy])?|top|left|right|bottom|w|h|size|min-w|min-h|max-w|max-h|scroll-[mp][xytrbl]?)-(\d+(?:\.\d+)?|px)$/;
const SPACING_PROP = (p) => ({ p: 'padding', px: 'padding-inline', py: 'padding-block', pt: 'padding-top', pb: 'padding-bottom', pl: 'padding-left', pr: 'padding-right', ps: 'padding-inline-start', pe: 'padding-inline-end', m: 'margin', mx: 'margin-inline', my: 'margin-block', mt: 'margin-top', mb: 'margin-bottom', ml: 'margin-left', mr: 'margin-right', gap: 'gap', 'gap-x': 'column-gap', 'gap-y': 'row-gap', 'space-x': 'column-gap', 'space-y': 'row-gap', w: 'width', h: 'height', size: 'size', 'min-w': 'min-width', 'min-h': 'min-height', 'max-w': 'max-width', 'max-h': 'max-height' }[p] || p);
function resolveTwUtil(u) {
  const own = resolveTwUtilProject(u); if (own) return own;
  const clean = u.replace(/^!/, '').replace(/^-/, '');
  let m;
  if ((m = clean.match(SPACING_UTIL))) { // v4 multiplier of --spacing, or v3 default 0.25rem scale
    const n = m[2] === 'px' ? null : +m[2]; const prop = SPACING_PROP(m[1]);
    if (tokens.has('--spacing') && n != null) { const base = resolve('--spacing', 'default'); const bm = String(base).match(/^([\d.]+)(\w+)$/); return { kind: 'spacing', prop, token: '--spacing', value: bm ? `${Math.round(+bm[1] * n * 1000) / 1000}${bm[2]}` : `calc(${base} * ${n})`, multiplier: n }; }
    return { kind: 'spacing', prop, token: null, value: n == null ? '1px' : `${n * 0.25}rem`, framework: 'tailwind', category: 'spacing.scale' };
  }
  for (const [re, table, prop, cat] of TW_DEFAULT_RULES) if ((m = clean.match(re))) { const v = TW_DEFAULTS[table][m[1] || 'DEFAULT']; if (v != null) return { kind: table, prop, token: null, value: v, framework: 'tailwind', category: cat }; }
  return null;
}
function resolveTwUtilProject(u) {
  u = u.replace(/^!/, '').replace(/^-/, ''); const noOp = u.split('/')[0]; let m, t;
  if ((m = noOp.match(/^(bg|text|border|ring|ring-offset|outline|fill|stroke|from|via|to|divide|accent|caret|decoration|placeholder|shadow)-(.+)$/)) && (t = twLookup.colors.get(m[2]))) return { kind: 'color', prop: m[1], token: t };
  if ((m = u.match(/^text-(.+)$/)) && (t = twLookup.fontSize.get(m[1]))) return { kind: 'fontSize', prop: 'font-size', token: t };
  if ((m = u.match(/^font-(.+)$/)) && (t = twLookup.fontWeight.get(m[1]) || twLookup.fontFamily.get(m[1]))) return { kind: 'font', prop: 'font', token: t };
  if ((m = u.match(/^leading-(.+)$/)) && (t = twLookup.lineHeight.get(m[1]))) return { kind: 'lineHeight', prop: 'line-height', token: t };
  if ((m = u.match(/^tracking-(.+)$/)) && (t = twLookup.letterSpacing.get(m[1]))) return { kind: 'letterSpacing', prop: 'letter-spacing', token: t };
  if ((m = u.match(/^rounded(?:-[trbl]{1,2}|-[se]{1,2})?(?:-(.+))?$/)) && (t = twLookup.radius.get(m[1] || 'DEFAULT'))) return { kind: 'radius', prop: 'border-radius', token: t };
  if ((m = u.match(/^shadow(?:-(.+))?$/)) && (t = twLookup.shadow.get(m[1] || 'DEFAULT'))) return { kind: 'shadow', prop: 'box-shadow', token: t };
  if ((m = u.match(/^duration-(.+)$/)) && (t = twLookup.duration.get(m[1]))) return { kind: 'duration', prop: 'transition-duration', token: t };
  if ((m = u.match(/^ease-(.+)$/)) && (t = twLookup.easing.get(m[1]))) return { kind: 'easing', prop: 'transition-timing-function', token: t };
  if ((m = u.match(/^z-(.+)$/)) && (t = twLookup.zIndex.get(m[1]))) return { kind: 'zIndex', prop: 'z-index', token: t };
  if ((m = u.match(/^animate-(.+)$/)) && (t = twLookup.animate.get(m[1]))) return { kind: 'animation', prop: 'animation', token: t };
  if ((m = u.match(/^(?:backdrop-)?blur(?:-(.+))?$/)) && (t = twLookup.blur.get(m[1] || 'DEFAULT'))) return { kind: 'blur', prop: u.startsWith('backdrop') ? 'backdrop-filter' : 'filter', token: t };
  if ((m = u.match(/^aspect-(.+)$/)) && (t = twLookup.aspect.get(m[1]))) return { kind: 'aspect', prop: 'aspect-ratio', token: t };
  if ((m = u.match(/^max-w-(.+)$/)) && (t = twLookup.container.get(m[1]))) return { kind: 'container', prop: 'max-width', token: t };
  if ((m = u.match(/^inset-shadow-(.+)$/)) && (t = twLookup.insetShadow.get(m[1]))) return { kind: 'insetShadow', prop: 'box-shadow', token: t };
  if ((m = u.match(/^drop-shadow(?:-(.+))?$/)) && (t = twLookup.dropShadow.get(m[1] || 'DEFAULT'))) return { kind: 'dropShadow', prop: 'filter', token: t };
  if ((m = u.match(/^opacity-(.+)$/)) && (t = twLookup.opacity.get(m[1]))) return { kind: 'opacity', prop: 'opacity', token: t };
  if ((m = u.match(/^(p[xytrbl]?|m[xytrbl]?|gap(?:-[xy])?|space-[xy]|inset(?:-[xy])?|w|h|size)-(.+)$/)) && (t = twLookup.spacing.get(m[2]))) return { kind: 'spacing', prop: m[1], token: t };
  return null;
}
// Token coverage of Tailwind classes, so repos styled with classes aren't judged on their few CSS lines only.
// A class on a project token or on Tailwind's own scale uses the system; an arbitrary value (p-[13px], bg-[#fff]) doesn't.
const twCov = { tokenized: 0, framework: 0, arbitrary: 0, byCollection: {} };
const TW_ARB_COL = [[/^(bg|text|border|ring|outline|fill|stroke|from|via|to|divide|accent|caret|decoration|shadow)-\[(#|rgb|hsl|oklch|color)/, 'color'], [/^(p[xytrbse]?|m[xytrbse]?|gap(-[xy])?|space-[xy]|inset(-[xy])?|top|left|right|bottom)-\[/, 'spacing'], [/^(w|h|size|min-w|min-h|max-w|max-h)-\[/, 'sizing'], [/^rounded(-\w+)?-\[/, 'radius'], [/^text-\[/, 'typography'], [/^(leading|tracking|font)-\[/, 'typography'], [/^(shadow|drop-shadow)-\[/, 'elevation'], [/^(duration|ease|delay)-\[/, 'motion'], [/^z-\[/, 'layout']];
function twCoverage(util, res) {
  const u = util.replace(/^!|^-/, ''); let col = null, kind = null;
  const arb = u.match(/-\[([^\]]+)\]$/);
  if (arb && !/^(var\(|--)/.test(arb[1])) { kind = 'arbitrary'; col = (TW_ARB_COL.find(([re]) => re.test(u)) || [, null])[1]; if (!col) return; }
  else if (res?.token) { kind = 'tokenized'; col = collectionOf(tokens.get(res.token)?.category || res.category || '') || null; }
  else if (res?.framework) { kind = 'framework'; col = collectionOf(res.category || '') || null; }
  else return;
  twCov[kind]++; const b = (twCov.byCollection[col || 'other'] ??= { tokenized: 0, framework: 0, arbitrary: 0 }); b[kind]++;
}
function classifyVariants(vs) {
  const r = { states: [], bp: null, dark: false, motion: null, other: [] };
  for (const v of vs) {
    if (v === 'dark') r.dark = true;
    else if (/^(motion-reduce|motion-safe)$/.test(v)) r.motion = v;
    else if (/^(sm|md|lg|xl|2xl)$/.test(v)) r.bp = v;
    else if (/^max-(sm|md|lg|xl|2xl)$/.test(v)) r.bp = v;
    else if (/^(min|max)-\[/.test(v) || /^@/.test(v)) r.bp = v;
    else if (TW_VARIANT_STATE.test(v)) r.states.push(v);
    else r.other.push(v);
  }
  return r;
}

/* ====================================================================== 7. CLASS EXTRACTION + COMPONENT CSS ASSOCIATION */
function extractClassLists(text) {
  const lists = [];
  const attr = /\b(?:className|class)\s*=\s*(?:"([^"]*)"|'([^']*)'|\{\s*`([^`]*)`\s*\}|\{\s*"([^"]*)"\s*\}|\{\s*'([^']*)'\s*\})/g;
  for (const m of text.matchAll(attr)) lists.push({ s: m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5], strict: false });
  for (const m of text.matchAll(/\b(?:cn|clsx|classNames|classnames|cx|twMerge|twJoin|cva|tv)\s*\(/g)) {
    const span = extractBalanced(text, m.index + m[0].length - 1, '(', ')'); if (!span) continue;
    for (const s of span.matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*?)\1/g)) lists.push({ s: s[2], strict: true });
  }
  for (const m of text.matchAll(/\bclass:([\w-]+)/g)) lists.push({ s: m[1], strict: false });
  return lists;
}
const knownClasses = new Set();
for (const r of rules) for (const s of r.selectors) for (const m of s.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) knownClasses.add(m[1]);
for (const c of comps) {
  const toks = new Set();
  for (const { s, strict } of extractClassLists(c.text)) {
    const clean = s.replace(/\$\{[^}]*\}/g, ' ');
    const parts = clean.split(/\s+/).filter((x) => x && x.length < 80);
    if (strict && !(parts.length >= 2 || parts.some((p) => /[:\-[]/.test(p)))) continue;
    for (const p of parts) toks.add(p);
  }
  for (const m of c.text.matchAll(/\bstyles?\.([A-Za-z_]\w*)|styles?\[['"]([\w-]+)['"]\]/g)) toks.add(m[1] || m[2]);
  c.tokensRaw = [...toks];
  c.twClasses = c.tokensRaw.filter(isTwClass);
  c.cssClasses = c.tokensRaw.filter((x) => knownClasses.has(x));
}

// owned css files: imports + same basename + SFC <style>
const compCssFiles = (c) => {
  const owned = new Set([c.file]);
  const dir = path.posix.dirname(c.file);
  for (const m of c.text.matchAll(/import\s+(?:[\w*{}\s,]+\s+from\s+)?["'](\.{1,2}\/[^"']+\.(?:css|scss|less|pcss))["']/g)) owned.add(path.posix.normalize(path.posix.join(dir, m[1])));
  const b = c.f.base.replace(/\.[^.]+$/, '');
  for (const e of ['.css', '.scss', '.less', '.module.css', '.module.scss']) { const p = `${dir}/${b}${e}`; if (byRel.has(p)) owned.add(p); }
  return owned;
};

const STATE_PSEUDO = new Set(['hover', 'focus', 'focus-visible', 'focus-within', 'active', 'disabled', 'enabled', 'checked', 'indeterminate', 'invalid', 'valid', 'required', 'optional', 'placeholder-shown', 'read-only', 'read-write', 'target', 'visited', 'empty', 'selected', 'open', 'user-invalid', 'user-valid', 'autofill']);
function selectorStates(sel) {
  const s = sel.replace(/:not\([^)]*\)/g, '');
  const st = [];
  for (const m of s.matchAll(/(?<!:):([a-z-]+)/g)) if (STATE_PSEUDO.has(m[1])) st.push(m[1]);
  for (const m of s.matchAll(/\[(disabled|readonly|checked|hidden|open|aria-[\w-]+|data-(?:state|active|selected|open|disabled|checked|loading|invalid|status|expanded|pressed|highlighted)[^\]]*)\]/g)) st.push('[' + m[1].replace(/["']/g, '') + ']');
  for (const m of s.matchAll(/\.((?:is|has)-)?(active|selected|open|opened|disabled|loading|error|invalid|checked|current|expanded|collapsed|pressed|busy|valid|success|warning|readonly|dragging|empty|focused|hovered|highlighted)\b/g)) st.push('.' + (m[1] || '') + m[2]);
  for (const m of s.matchAll(/::([a-z-]+)/g)) st.push('::' + m[1]);
  return uniq(st);
}
const PLATFORM_PROP = [
  [/env\(\s*safe-area/, 'pwa', 'safe-area insets'], [/\b[sld]?dvh\b|\b[sl]vh\b/, 'pwa', 'dynamic viewport units'],
  [/overscroll-behavior/, 'pwa', 'overscroll-behavior'], [/-webkit-tap-highlight|touch-action|-webkit-touch-callout/, 'touch', 'touch tuning'],
  [/min-height\s*:\s*(4[4-9]|[5-9]\d)px|min-width\s*:\s*(4[4-9]|[5-9]\d)px/, 'touch', 'touch-target size'],
];

// Index rules by the classes in their selectors and by file, once; components then look up candidates instead of scanning every rule.
const ruleClasses = rules.map((r) => r.selectors.map((s) => [...s.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1])));
const rulesByClass = new Map(); const rulesByFile = new Map();
rules.forEach((r, i) => { if (!rulesByFile.has(r.file)) rulesByFile.set(r.file, []); rulesByFile.get(r.file).push(i); for (const cl of new Set(ruleClasses[i].flat())) { if (!rulesByClass.has(cl)) rulesByClass.set(cl, []); rulesByClass.get(cl).push(i); } });
for (const c of comps) {
  const owned = compCssFiles(c);
  const base = kebab(c.name.split('~')[0]);
  const bases = uniq([base, ...c.cssClasses]);
  const matched = [];
  const want = new Set([...c.cssClasses, base]);
  const cand = new Set([...[...owned].flatMap((f) => rulesByFile.get(f) || []), ...[...want].flatMap((cl) => rulesByClass.get(cl) || [])]);
  for (const i of [...cand].sort((a, b) => a - b)) {
    const r = rules[i]; const own = owned.has(r.file);
    const hit = own ? r.selectors : r.selectors.filter((s, si) => ruleClasses[i][si].some((cl) => want.has(cl)));
    if (hit.length) matched.push({ r, selectors: hit });
  }
  c.matched = matched.length;
  // modifiers -> variants
  const mods = {};
  for (const { selectors } of matched) for (const s of selectors) {
    for (const m of s.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) {
      const cl = m[1];
      for (const b of bases) {
        if (cl.startsWith(b + '--')) { const v = cl.slice(b.length + 2); (mods.modifier ??= new Set()).add(v); }
        else if (cl.startsWith(b + '-') && b === base && !cl.includes('__')) { const v = cl.slice(b.length + 1); const g = /^(xs|sm|md|lg|xl|2xl|small|medium|large)$/.test(v) ? 'size' : 'variant'; (mods[g] ??= new Set()).add(v); }
      }
    }
    for (const m of s.matchAll(/\[(?:data-)?(variant|size|intent|tone|kind|shape|color)\s*=\s*["']?([\w-]+)/g)) (mods[m[1]] ??= new Set()).add(m[2]);
  }
  for (const [g, set] of Object.entries(mods)) if (!c.variants[g]) c.variants[g] = { options: [...set], source: 'css' };
  // states + responsive + tokens from CSS
  c.states = {}; c.tokenUse = {}; c.responsive = []; const plat = { mobile: [], tablet: [], desktop: [], pwa: [], touch: [], pointer: [], js: [] };
  const addState = (st, item) => { (c.states[st] ??= []).push(item); };
  const addTok = (tk, ctxItem) => { (c.tokenUse[tk] ??= []).push(ctxItem); };
  for (const { r, selectors } of matched) {
    const feats = mediaFeatures(r.media);
    const w = widthQuery(r.media); const buckets = w ? bucketsOfMedia(w, BP) : [];
    const sts = uniq(selectors.flatMap(selectorStates));
    const stateKey = sts.length ? sts.join('+') : 'default';
    const ctxLabel = [feats.dark ? 'dark' : null, w ? `@media ${w}` : null, r.container.length ? `@container ${r.container.join(' ')}` : null].filter(Boolean).join(' ');
    for (const d of r.decls) {
      if (d.prop.startsWith('--')) continue;
      const toks = refsOf(d.value, 'css-var').filter((x) => tokens.has(x));
      const item = { prop: d.prop, value: d.value, tokens: toks, resolved: toks.length ? resolveAny(d.value) : undefined, context: ctxLabel || undefined, selector: selectors[0], file: r.file, line: d.line, source: 'css' };
      addState(stateKey, item);
      for (const tk of toks) addTok(tk, { state: stateKey, prop: d.prop, context: ctxLabel || undefined, source: 'css' });
      for (const [re, key, label] of PLATFORM_PROP) if (re.test(d.prop + ':' + d.value)) plat[key].push(`css: ${label}`);
    }
    if (buckets.length) { c.responsive.push({ query: w, buckets, props: r.decls.filter((d) => !d.prop.startsWith('--')).map((d) => d.prop), selector: selectors[0], file: r.file, line: r.line }); for (const b of buckets) plat[b].push(`css: @media ${w}`); }
    if (feats.pwa) plat.pwa.push(`css: @media ${r.media.find((m) => /display-mode/.test(m))}`);
    if (feats.touch) plat.touch.push('css: touch media query'); if (feats.pointer) plat.pointer.push('css: pointer/hover media query');
    if (r.container.length) plat.desktop.push('css: @container (component-level responsive)');
    if (r.selectors.some((s) => /\.pwa|standalone|\[data-display-mode/.test(s))) plat.pwa.push('css: standalone selector');
  }
  // tailwind
  c.tw = { base: [], states: {}, responsive: {}, dark: [], motion: {}, other: {} };
  for (const tok of c.twClasses) {
    const { variants, util } = splitTwVariants(tok);
    const cv = classifyVariants(variants);
    const res = resolveTwUtil(util);
    twCoverage(util, res);
    const entry = { class: tok, token: res?.token || null, prop: res?.prop || util.replace(/-.*/, '') };
    if (cv.bp) (c.tw.responsive[cv.bp] ??= []).push(entry);
    else if (cv.dark) c.tw.dark.push(entry);
    else if (cv.motion) (c.tw.motion[cv.motion] ??= []).push(entry);
    else if (cv.states.length) (c.tw.states[cv.states.join('+')] ??= []).push(entry);
    else if (cv.other.length) (c.tw.other[cv.other.join('+')] ??= []).push(entry);
    else c.tw.base.push(entry);
    const stateKey = cv.states.length ? cv.states.join('+') : 'default';
    for (const vlabel of c.classVariant?.get(tok) || [null])
    if (res || cv.states.length) addState(stateKey, { variant: vlabel || undefined, prop: entry.prop, value: tok, tokens: res?.token ? [res.token] : [], resolved: res ? (res.value ?? resolve(res.token, 'default')) : undefined, framework: res?.framework, frameworkCategory: res?.category, context: [cv.dark ? 'dark' : null, cv.bp ? `@${cv.bp}` : null].filter(Boolean).join(' ') || undefined, source: 'tailwind' });
    if (res?.token) addTok(res.token, { state: stateKey, prop: entry.prop, context: cv.bp ? `@${cv.bp}` : cv.dark ? 'dark' : undefined, source: 'tailwind' });
    if (cv.bp) { const px = /^(max-)?(sm|md|lg|xl|2xl)$/.test(cv.bp) ? cfg.tailwindScreens[cv.bp.replace('max-', '')] : null; const bk = px != null ? (cv.bp.startsWith('max-') ? bucketsOfMedia(`(max-width:${px - 1}px)`, BP) : bucketsOfMedia(`(min-width:${px}px)`, BP)) : ['desktop']; for (const b of bk) plat[b].push(`tw: ${tok}`); }
    if (variants.some((v) => /^pointer-coarse|^touch|^coarse/.test(v))) plat.touch.push(`tw: ${tok}`);
    if (variants.some((v) => /^standalone|^pwa|display-mode/.test(v))) plat.pwa.push(`tw: ${tok}`);
    if (/safe-area|env\(safe|dvh|svh/.test(util)) plat.pwa.push(`tw: ${tok}`);
  }
  // inline var() and runtime hints
  for (const m of c.text.matchAll(/var\(\s*(--[\w-]+)/g)) if (tokens.has(m[1])) addTok(m[1], { state: 'default', prop: 'inline', source: 'inline' });
  if (/matchMedia|useMediaQuery|useIsMobile|isMobile|useBreakpoint|useWindowSize|navigator\.standalone|display-mode|beforeinstallprompt/.test(c.text)) plat.js.push('js: runtime media/device detection');
  c.platform = Object.fromEntries(Object.entries(plat).map(([k, v]) => [k, uniq(v)]));
  c.tokens = Object.keys(c.tokenUse);
  if (c.states.default === undefined && Object.keys(c.states).length) c.states.default = [];
  c.icons = safe(`icons ${c.file}`, () => cache.memo('icons', hash(c.text), () => iconUsage(c.text)), { libs: [], uses: [], buttons: [], slotProps: [] });
  for (const bt of c.icons.buttons) if (bt.iconOnly && !bt.named) report('warning', 'a11y-icon-button-label', `${c.name}: an icon-only ${bt.tag} has no accessible name.`, { file: c.file, line: bt.line });
  delete c.text; delete c.f; delete c.tokensRaw; delete c.classVariant;
}
const textFor = new Map(); // keep nothing large

/* ====================================================================== 8. USAGE, STYLE MANAGER, HARDCODED */
const usage = new Map(); // token -> [{selector,prop,file,line,media,mode}]
const pushUse = (tk, u) => { if (!usage.has(tk)) usage.set(tk, []); usage.get(tk).push(u); };
const refIndex = new Set(); // token names referenced anywhere
for (const r of rules) for (const d of r.decls) {
  const refs = refsOf(d.value, 'css-var').filter((x) => tokens.has(x));
  if (d.prop.startsWith('--')) { for (const x of refs) refIndex.add(x); continue; }
  for (const x of refs) { refIndex.add(x); pushUse(x, { selector: r.selector, prop: d.prop, file: r.file, line: d.line, media: widthQuery(r.media) || undefined, mode: modeOf(r.selector, r.media) }); }
}
for (const t of tokens.values()) for (const x of t.refs) refIndex.add(x);
for (const c of comps) for (const x of c.tokens) refIndex.add(x);
for (const f of files.filter((x) => ['.js', '.ts', '.tsx', '.jsx', '.vue', '.svelte', '.astro', '.html', '.mdx'].includes(x.ext))) {
  const t = txt(f); if (!t.includes('--')) continue;
  for (const m of t.matchAll(/var\(\s*(--[\w-]+)/g)) refIndex.add(m[1]);
}

const TEXT_PROPS = new Set(['font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-transform', 'text-decoration', 'color', 'margin', 'margin-top', 'margin-bottom', 'margin-block', 'font', 'font-variation-settings', 'text-wrap', 'max-width', 'text-align']);
const TEXT_SEL = /^(html|body|h[1-6]|p|a|small|strong|em|b|i|blockquote|code|pre|label|button|input|textarea|select|li|ul|ol|figcaption|caption|th|td|\.(?:h[1-6]|display[\w-]*|heading[\w-]*|title[\w-]*|subtitle[\w-]*|lead|body[\w-]*|caption|eyebrow|overline|label[\w-]*|text-(?:xs|sm|base|md|lg|xl|\dxl)|type-[\w-]+|font-[\w-]+|prose))((?::[a-z-]+|\[[^\]]+\])*)$/;
const styles = new Map();
for (const r of rules) {
  const feats = mediaFeatures(r.media);
  for (const sel of r.selectors) {
    const m = sel.trim().match(TEXT_SEL); if (!m) continue;
    const key = m[1]; const state = m[2] ? m[2].replace(/^:/, '') : null;
    const props = r.decls.filter((d) => TEXT_PROPS.has(d.prop) && !d.prop.startsWith('--'));
    if (!props.length && !r.applies.length) continue;
    let s = styles.get(key); if (!s) { s = { selector: key, kind: key.startsWith('.') ? 'class' : 'element', base: {}, states: {}, responsive: {}, modes: {}, applies: [], file: r.file, line: r.line }; styles.set(key, s); }
    s.surfaces = uniq([...(s.surfaces || []), surfaceOfSelector(sel) || surfaceOf(r.file)]);
    const w = widthQuery(r.media); const buckets = w ? bucketsOfMedia(w, BP) : [];
    const target = feats.dark ? (s.modes.dark ??= {}) : w ? ((s.responsive[w] ??= { query: w, buckets, props: {} }).props) : state ? (s.states[state] ??= {}) : s.base;
    for (const d of props) {
      const toks = refsOf(d.value, 'css-var').filter((x) => tokens.has(x));
      target[d.prop] = { value: d.value, tokens: toks, resolved: resolveAny(d.value), file: r.file, line: d.line };
    }
    for (const a of r.applies) for (const cl of a.split(/\s+/)) { const { variants, util } = splitTwVariants(cl); const res = resolveTwUtil(util); s.applies.push({ class: cl, token: res?.token || null, value: res?.value ?? (res?.token ? resolve(res.token, 'default') : null), framework: res?.framework, prop: res?.prop, variants }); if (res?.token) { const tk = res.token; if (!usage.has(tk)) usage.set(tk, []); pushUse(tk, { selector: key, prop: res.prop, file: r.file, line: r.line, via: '@apply' }); refIndex.add(tk); } }
  }
}
const styleList = [...styles.values()].sort((a, b) => ['html', 'body', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p'].indexOf(a.selector) - ['html', 'body', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p'].indexOf(b.selector) || a.selector.localeCompare(b.selector));
const hd = (s) => { const i = ['html', 'body', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p'].indexOf(s.selector); return i < 0 ? 99 : i; };
styleList.sort((a, b) => hd(a) - hd(b) || a.selector.localeCompare(b.selector));

/* ---- colour roles ---- */
const colorRoles = {}; // taxonomy group title -> token names
for (const t of tokens.values()) if (collectionOf(t.category) === 'color') (colorRoles[GROUP_BY_CAT.get(t.category)?.title || 'Other'] ??= []).push(t.name);

/* ---- hardcoded values & coverage ---- */
const normColor = (c) => {
  c = c.trim().toLowerCase();
  let m = c.match(/^#([0-9a-f]{3,4})$/); if (m) return '#' + [...m[1]].slice(0, 3).map((x) => x + x).join('');
  m = c.match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/); if (m) return m[2] && m[2] !== 'ff' ? c : '#' + m[1];
  m = c.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*\)$/); if (m) return '#' + [m[1], m[2], m[3]].map((x) => (+x).toString(16).padStart(2, '0')).join('');
  return c.replace(/\s+/g, '');
};
const normDim = (d) => { const m = String(d).trim().match(/^(-?[\d.]+)(px|rem)$/); return m ? `${+(m[2] === 'rem' ? m[1] * 16 : m[1])}px` : String(d).trim(); };
const valueIndex = new Map();
for (const t of tokens.values()) {
  const v = t.resolved.default; if (!v || t.tier === 'component') continue;
  const k = collectionOf(t.category) === 'color' ? normColor(v) : normDim(v);
  for (const key of [k, collectionOf(t.category) + '|' + k, t.category + '|' + k]) { if (!valueIndex.has(key)) valueIndex.set(key, []); valueIndex.get(key).push(t); }
}
const COMPAT = { spacing: ['spacing', 'sizing'], sizing: ['sizing', 'spacing', 'layout'], layout: ['layout', 'sizing'], typography: ['typography'], radius: ['radius'], border: ['border'], color: ['color'], elevation: ['elevation'], motion: ['motion'], opacity: ['opacity'], effects: ['effects'], interaction: ['interaction', 'border'] };
const bestFor = (k, cat) => {
  let l = null;
  if (cat) { l = valueIndex.get(cat + '|' + k); for (const c of COMPAT[collectionOf(cat)] || [collectionOf(cat)]) if (!l) l = valueIndex.get(c + '|' + k); }
  else l = valueIndex.get(k);
  if (!l) return null; return (l.find((t) => t.tier === 'semantic') || l[0]).name; };
// which category a CSS property should draw from (taxonomy props + prefixes)
const expectedCat = (prop) => PROP_TO_CAT.get(prop) || (/^padding/.test(prop) ? 'spacing.padding' : /^margin/.test(prop) ? 'spacing.margin' : /radius$/.test(prop) ? 'radius.scale' : /^border(-\w+)?-width$/.test(prop) ? 'border.width' : /^(min-|max-)?(width|inline-size)$/.test(prop) ? 'sizing.width' : /^(min-|max-)?(height|block-size)$/.test(prop) ? 'sizing.height' : /^inset/.test(prop) ? 'spacing.position' : null);
const LIT = {
  dim: /(?<![\w.#-])-?\d*\.?\d+(?:px|rem|em)\b/g, time: /(?<![\w.])\d*\.?\d+m?s\b/g, ease: /cubic-bezier\([^)]*\)/g,
};
const hardcoded = [];
const coverageBy = {}; // collection -> {tokenized, hardcoded}
let tokenizedDecls = 0, literalDecls = 0;
for (const r of rules) {
  for (const d of r.decls) {
    if (d.prop.startsWith('--') || d.prop.startsWith('$') || d.prop.startsWith('@')) continue;
    const stripped = substVars(d.value, () => '').replace(/\{[^}]*\}/g, '');
    const hasVar = stripped !== d.value || /\$[\w-]+|@[\w-]+|theme\(/.test(d.value);
    const exp = expectedCat(d.prop);
    const lits = [...(stripped.match(COLOR_LITERAL_RE) || [])].map((x) => ({ type: 'color', v: x, k: normColor(x), cat: exp || 'color.palette', lookup: exp && collectionOf(exp) === 'color' ? exp : 'color.palette' }));
    const col = exp ? collectionOf(exp) : null;
    if (col && ['spacing', 'sizing', 'radius', 'border', 'layout', 'effects'].includes(col) || exp === 'typography.fontSize' || exp === 'typography.letterSpacing')
      for (const m of stripped.matchAll(LIT.dim)) if (!/^-?0?\.?0*(px|rem|em)$/.test(m[0]) && !(normDim(m[0]) === '1px' && col !== 'radius')) lits.push({ type: 'dimension', v: m[0], k: normDim(m[0]), cat: exp });
    if (/^(transition|animation)(-duration|-delay)?$/.test(d.prop)) for (const m of stripped.matchAll(LIT.time)) lits.push({ type: 'duration', v: m[0], k: m[0], cat: /delay/.test(d.prop) ? 'motion.delay' : 'motion.duration' });
    if (/^(transition|animation)(-timing-function)?$/.test(d.prop)) for (const m of stripped.matchAll(LIT.ease)) lits.push({ type: 'easing', v: m[0], k: m[0].replace(/\s+/g, ''), cat: 'motion.easing' });
    if (d.prop === 'font-weight' && /^\d{3}$|^(bold|bolder|lighter)$/.test(stripped.trim())) lits.push({ type: 'number', v: stripped.trim(), k: stripped.trim(), cat: 'typography.fontWeight' });
    if (d.prop === 'line-height' && /^\d*\.?\d+$/.test(stripped.trim()) && stripped.trim() !== '1') lits.push({ type: 'number', v: stripped.trim(), k: stripped.trim(), cat: 'typography.lineHeight' });
    if (d.prop === 'z-index' && /^-?\d+$/.test(stripped.trim()) && Math.abs(+stripped.trim()) > 1) lits.push({ type: 'number', v: stripped.trim(), k: stripped.trim(), cat: 'layout.zIndex' });
    if (d.prop === 'opacity' && /^0?\.\d+$/.test(stripped.trim())) lits.push({ type: 'number', v: stripped.trim(), k: stripped.trim(), cat: 'opacity.scale' });
    if (d.prop === 'box-shadow' && !hasVar && !/^(none|inherit|initial|unset)$/.test(stripped.trim()) && !lits.some((l) => l.type === 'color')) lits.push({ type: 'shadow', v: stripped.trim(), k: stripped.trim(), cat: 'elevation.shadow' });
    const bucket = (coverageBy[exp ? collectionOf(exp) : lits[0] ? collectionOf(lits[0].cat) : 'other'] ??= { tokenized: 0, hardcoded: 0 });
    if (hasVar) { tokenizedDecls++; bucket.tokenized++; }
    for (const l of lits) { literalDecls++; bucket.hardcoded++; if (hardcoded.length < cfg.maxHardcoded) hardcoded.push({ file: r.file, line: d.line, selector: r.selector, prop: d.prop, value: l.v, type: l.type, expected: l.cat, suggest: bestFor(l.k, l.lookup || l.cat) }); }
  }
}
// CSS declarations plus Tailwind classes: a class on a token or on Tailwind's scale counts as using tokens, an arbitrary value as hardcoded.
for (const [k, v] of Object.entries(twCov.byCollection)) { const b = (coverageBy[k] ??= { tokenized: 0, hardcoded: 0 }); b.tokenized += v.tokenized + v.framework; b.hardcoded += v.arbitrary; }
const covT = tokenizedDecls + twCov.tokenized + twCov.framework, covH = literalDecls + twCov.arbitrary;
const coverage = { byCollection: Object.fromEntries(Object.entries(coverageBy).filter(([, v]) => v.tokenized + v.hardcoded).map(([k, v]) => [k, { ...v, percent: v.tokenized + v.hardcoded ? Math.round((v.tokenized / (v.tokenized + v.hardcoded)) * 1000) / 10 : 100 }])), tokenized: covT, hardcoded: covH, percent: covT + covH ? Math.round((covT / (covT + covH)) * 1000) / 10 : 100,
  css: { tokenized: tokenizedDecls, hardcoded: literalDecls }, classes: { tokenized: twCov.tokenized, framework: twCov.framework, arbitrary: twCov.arbitrary } };
const compHard = [];
for (const c of comps) {
  const f = byRel.get(c.file); const t = f ? txt(f) : '';
  const lines = t.split('\n');
  lines.forEach((ln, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(ln)) return;
    for (const m of ln.matchAll(COLOR_LITERAL_RE)) if (compHard.length < cfg.maxHardcoded) compHard.push({ file: c.file, line: i + 1, component: c.name, value: m[0], suggest: bestFor(normColor(m[0])) });
  });
}

/* ====================================================================== 9. MOTION */
const transitions = [], animations = [], reducedMotion = [];
const kfNames = new Set(keyframes.map((k) => k.name));
for (const r of rules) {
  const feats = mediaFeatures(r.media);
  for (const d of r.decls) {
    if (/^transition(-|$)/.test(d.prop) || /^animation(-|$)/.test(d.prop)) {
      const toks = refsOf(d.value, 'css-var').filter((x) => tokens.has(x));
      const item = { selector: r.selector, prop: d.prop, value: d.value, tokens: toks, resolved: toks.length ? resolveAny(d.value) : undefined, file: r.file, line: d.line, reduced: feats.reducedMotion || undefined };
      if (d.prop === 'transition') item.parsed = parseTransition(resolveAny(d.value));
      if (d.prop.startsWith('animation')) { item.keyframes = [...kfNames].filter((n) => new RegExp(`(^|[\\s,])${n.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}($|[\\s,])`).test(d.value)); animations.push(item); } else transitions.push(item);
      if (feats.reducedMotion) reducedMotion.push(item);
      for (const x of toks) pushUse(x, { selector: r.selector, prop: d.prop, file: r.file, line: d.line });
    }
  }
}
const runtime = { libs: stack.motion, usages: [] };
for (const f of files.filter((x) => ['.js', '.ts', '.tsx', '.jsx', '.vue', '.svelte', '.astro', '.mjs'].includes(x.ext) && !isTest(x))) {
  const t = txt(f); if (!/gsap|framer-motion|from ['"]motion|ScrollTrigger|animate\(|useSpring|useAnimation/.test(t)) continue;
  for (const m of t.matchAll(/\b(gsap\.(?:to|from|fromTo|set|timeline)|ScrollTrigger\.create|animate|useSpring|useAnimation|motion\.[a-z]+)\s*\(|<motion\.[a-z]+/g)) {
    if (runtime.usages.length >= 300) break;
    const ln = lineOf(t, m.index); const seg = t.slice(m.index, m.index + 400);
    const dur = [...seg.matchAll(/duration\s*:\s*([\d.]+)/g)].map((x) => x[1]); const ease = [...seg.matchAll(/ease\s*:\s*(["'])([^"']+)\1|ease\s*:\s*\[([^\]]+)\]/g)].map((x) => x[2] || `[${x[3]}]`);
    runtime.usages.push({ file: f.rel, line: ln, call: m[1] || m[0], duration: dur[0] ? +dur[0] : undefined, ease: ease[0] });
  }
}
const motionTokens = [...tokens.values()].filter((t) => t.category.startsWith('motion')).map((t) => t.name);

/* ====================================================================== 10. RESPONSIVE / PWA */
const mediaCount = new Map(); const approach = { min: 0, max: 0 }; const modalities = { touch: 0, pointer: 0, dark: 0, reducedMotion: 0, pwa: 0, print: 0, highContrast: 0 };
for (const r of rules) {
  const feats = mediaFeatures(r.media);
  for (const k of Object.keys(modalities)) if (feats[k]) modalities[k]++;
  const w = widthQuery(r.media); if (!w) continue;
  const { min, max } = widthsFromMedia(w);
  if (min != null) approach.min++; if (max != null) approach.max++;
  const e = mediaCount.get(w) || { query: w, rules: 0, buckets: bucketsOfMedia(w, BP) }; e.rules++; mediaCount.set(w, e);
}
const breakpoints = {
  detected: [...mediaCount.values()].sort((a, b) => b.rules - a.rules).slice(0, 40),
  tokens: [...tokens.values()].filter((t) => t.category === 'layout.breakpoint').map((t) => ({ name: t.name, value: t.resolved.default })),
  tailwind: twConfigLoaded || Object.keys(userCfg.tailwindScreens || {}).length ? cfg.tailwindScreens : null,
  buckets: { mobile: `< ${BP.tablet}px`, tablet: `${BP.tablet}-${BP.desktop - 1}px`, desktop: `>= ${BP.desktop}px` },
  approach: approach.min >= approach.max ? 'mobile-first (min-width)' : 'desktop-first (max-width)',
  containerQueries: rules.filter((r) => r.container.length).length,
};
const pwa = { manifest: null, serviceWorker: [], viewport: null, themeColor: null, appleMeta: false, installPrompt: false };
for (const f of files) {
  if (/(^|\/)(manifest\.json|manifest\.webmanifest|site\.webmanifest)$/.test(f.rel)) {
    try { const j = JSON.parse(txt(f)); if (j.start_url || j.display || j.icons) pwa.manifest = { file: f.rel, name: j.name, short_name: j.short_name, display: j.display, orientation: j.orientation, theme_color: j.theme_color, background_color: j.background_color, start_url: j.start_url, icons: (j.icons || []).map((i) => i.sizes).filter(Boolean), maskable: (j.icons || []).some((i) => /maskable/.test(i.purpose || '')), shortcuts: (j.shortcuts || []).length, screenshots: (j.screenshots || []).length }; } catch { /* ignore */ }
  }
  if (/(^|\/)(sw|service-?worker|serviceWorker)\.(js|ts|mjs)$/.test(f.rel) || /sw-?[\w]*\.js$/.test(f.base) && /self\.addEventListener\(['"]fetch/.test(f.ext === '.js' ? txt(f) : '')) pwa.serviceWorker.push(f.rel);
  if (f.ext === '.html' || /(^|\/)(layout|_document|_app|root)\.(tsx|jsx)$/.test(f.rel) || f.base === 'app.html') {
    const t = txt(f);
    const v = t.match(/name=["']viewport["']\s+content=["']([^"']+)/) || t.match(/content=["']([^"']+)["']\s+name=["']viewport/); if (v && !pwa.viewport) pwa.viewport = v[1];
    const tc = t.match(/name=["']theme-color["']\s+content=["']([^"']+)/); if (tc && !pwa.themeColor) pwa.themeColor = tc[1];
    if (/apple-mobile-web-app|apple-touch-icon/.test(t)) pwa.appleMeta = true;
  }
}
if (stack.tooling.some((x) => /pwa|Serwist|Workbox/i.test(x))) pwa.serviceWorker = uniq([...pwa.serviceWorker, '(generated by ' + stack.tooling.filter((x) => /pwa|Serwist|Workbox/i.test(x)).join(', ') + ')']);
for (const c of comps) if (c.platform.js.length && /beforeinstallprompt/.test(c.platform.js.join(' '))) pwa.installPrompt = true;
const matrix = comps.map((c) => ({ component: c.name, layer: c.layer, mobile: c.platform.mobile.length, tablet: c.platform.tablet.length, desktop: c.platform.desktop.length, pwa: c.platform.pwa.length, touch: c.platform.touch.length, adaptive: Object.values(c.platform).some((v) => v.length) }));
const responsive = { ...breakpoints, modalities, pwa, matrix };

/* ====================================================================== 11. MAPPING + ISSUES */
const aliasEdges = [];
for (const t of tokens.values()) for (const r of t.aliasOf) aliasEdges.push({ from: t.name, to: r });
const dependents = new Map();
for (const e of aliasEdges) { if (!dependents.has(e.to)) dependents.set(e.to, []); dependents.get(e.to).push(e.from); }
const tokenUsage = {};
const textUse = new Map();
for (const s of styleList) for (const [scope, props] of [['base', s.base], ...Object.entries(s.states).map(([k, v]) => [`:${k}`, v]), ...Object.entries(s.responsive).map(([k, v]) => [`@media ${k}`, v.props]), ...Object.entries(s.modes).map(([k, v]) => [k, v])])
  for (const [prop, o] of Object.entries(props)) for (const tk of o.tokens) { if (!textUse.has(tk)) textUse.set(tk, []); textUse.get(tk).push({ style: s.selector, prop, scope }); }
const compsByToken = new Map(); for (const c of comps) for (const tk of Object.keys(c.tokenUse)) { if (!compsByToken.has(tk)) compsByToken.set(tk, []); compsByToken.get(tk).push(c); }
for (const t of tokens.values()) {
  const compUse = (compsByToken.get(t.name) || []).map((c) => ({ component: c.name, uses: c.tokenUse[t.name].slice(0, 12) }));
  const u = usage.get(t.name) || [];
  tokenUsage[t.name] = { aliasedBy: dependents.get(t.name) || [], styleCount: u.length, styles: u.slice(0, 25), textStyles: textUse.get(t.name) || [], components: compUse };
}
// issues
const issues = { undefinedRefs: [], unused: [], duplicates: [], aliasChains: [], layerSkips: [], missingModes: [], hardcoded, hardcodedInComponents: compHard, nearDuplicateColors: [], coverage };
const defined = new Set(tokens.keys());
for (const r of rules) for (const d of r.decls) for (const m of d.value.matchAll(/var\(\s*(--[\w-]+)\s*(,)?/g)) if (!defined.has(m[1]) && !m[2] && !m[1].startsWith('--tw-') && issues.undefinedRefs.length < 100) issues.undefinedRefs.push({ token: m[1], file: r.file, line: d.line, selector: r.selector });
for (const t of tokens.values()) if (t.tier !== 'component' && t.kind !== 'tailwind' && !refIndex.has(t.name) && !(usage.get(t.name) || []).length && !t.name.startsWith('--tw-')) issues.unused.push({ token: t.name, tier: t.tier, file: t.values[0].file, line: t.values[0].line });
/* ---- duplicates: same value defined independently; share of usage decides the canonical one ---- */
{
  const directUse = (n) => (tokenUsage[n]?.styleCount || 0) + (tokenUsage[n]?.components.length || 0) + (tokenUsage[n]?.textStyles.length || 0);
  const dependentsOf = (n, seen = new Set()) => { for (const d of dependents.get(n) || []) if (!seen.has(d)) { seen.add(d); dependentsOf(d, seen); } return seen; };
  const score = (n) => directUse(n) + [...dependentsOf(n)].reduce((a, d) => a + directUse(d), 0);
  const ROLE_CATS = (c) => (collectionOf(c) === 'color' && !['color.palette', 'color.gradient'].includes(c)) || ['radius.role', 'sizing.control', 'spacing.section'].includes(c);
  // what each literal token is used as, through the semantic tokens that alias it
  for (const t of tokens.values()) {
    t.score = score(t.name);
    t.usedAs = [...dependentsOf(t.name)].map((d) => tokens.get(d)).filter((d) => d && ROLE_CATS(d.category)).map((d) => ({ category: d.category, via: d.name })).slice(0, 6);
  }
  const brandValues = new Map(); // normalised value -> brand names
  for (const t of tokens.values()) for (const [m, v] of Object.entries(t.resolved)) if (t.brands.includes(m) || /brand/.test(t.name)) { const k = normColor(String(v)); if (!brandValues.has(k)) brandValues.set(k, new Set()); brandValues.get(k).add(t.brands.includes(m) ? m : 'brand'); }
  const byVal = new Map();
  for (const t of tokens.values()) {
    if (!t.resolved.default || t.aliasOf.length || t.category === 'config.flag' || t.kind === 'tailwind' && tokens.has('--' + t.display)) continue;
    const norm = collectionOf(t.category) === 'color' ? normColor(t.resolved.default) : normDim(t.resolved.default);
    const k = collectionOf(t.category) + '|' + norm; if (!byVal.has(k)) byVal.set(k, []); byVal.get(k).push(t);
  }
  for (const [k, l] of byVal) {
    if (l.length < 2) continue;
    const total = l.reduce((a, t) => a + t.score, 0);
    const ranked = [...l].sort((a, b) => b.score - a.score || (b.tier === 'semantic') - (a.tier === 'semantic') || a.name.localeCompare(b.name));
    const canonical = ranked[0];
    const role = ranked.find((t) => ROLE_CATS(t.category)) || ranked.find((t) => t.usedAs.length);
    const norm = k.split('|')[1];
    for (const t of ranked) {
      const pct = total ? Math.round((t.score / total) * 1000) / 10 : Math.round(1000 / l.length) / 10;
      const unlabelled = !ROLE_CATS(t.category) && !t.usedAs.length;
      t.dup = { value: t.resolved.default, peers: ranked.filter((x) => x !== t).map((x) => x.name), percent: pct, uses: t.score, canonical: t === canonical, canonicalName: canonical.name,
        ...(unlabelled && role && role !== t ? { inferred: { category: ROLE_CATS(role.category) ? role.category : role.usedAs[0].category, from: ROLE_CATS(role.category) ? role.name : role.usedAs[0].via } } : {}),
        ...(brandValues.has(norm) ? { brand: [...brandValues.get(norm)] } : {}) };
    }
    if (issues.duplicates.length < 120) issues.duplicates.push({ category: canonical.category, value: canonical.resolved.default, canonical: canonical.name, tokens: ranked.map((t) => ({ name: t.name, percent: t.dup.percent, uses: t.score, tier: t.tier, inferred: t.dup.inferred, brand: t.dup.brand })) });
  }
}
/* ---- validation ---- */
let guardrailResult = { settings: {}, findings: [] };
safe('token validation', () => {
  findCycles(tokens);
  for (const t of tokens.values()) {
    validateToken(t, valueTypeOf);
    const acc = ACCEPTS[t.collection];
    if (acc && t.resolvedType && !['reference', 'empty'].includes(t.resolvedType) && !acc.includes(t.resolvedType))
      report(t.resolvedType === 'color' || t.collection === 'color' ? 'error' : 'warning', 'category-mismatch', `${t.name} is filed under ${GROUP_BY_CAT.get(t.category)?.title || t.category} (${t.classifiedBy?.by}) but holds a ${t.resolvedType} value: ${String(t.resolved.default).slice(0, 40)}`, { token: t.name, file: t.values[0].file, line: t.values[0].line });
    const g = guideNotes.get(t.name);
    if (g) { t.guide = g; const a = collectionOf(t.category) === 'color' ? normColor(String(g.value)) : normDim(String(g.value)); const c = collectionOf(t.category) === 'color' ? normColor(String(t.resolved.default)) : normDim(String(t.resolved.default)); if (a !== c) report('warning', 'guide-mismatch', `${t.name}: the design guide says ${g.value} (${g.file}:${g.line}), the code says ${t.resolved.default}.`, { token: t.name, file: g.file, line: g.line }); }
    if (t.fallbacks.length) report('info', 'uses-fallback', `${t.name} has a fallback: ${t.fallbacks.join('; ')}`, { token: t.name, file: t.values[0].file, line: t.values[0].line });
  }
  guardrailResult = checkGuardrails([...tokens.values()], guardrailsFrom(cfg.guardrails, 'design-library.config.json'));
  /* ---- setup hints: things a person decides once per repo; each carries the config to paste ---- */
  const hint = (code, message, config) => report('info', code, message, { hint: true, config });
  const mirrored = new Set();
  { // #13a a top-level folder that mirrors the rest of the repo (.design-sync/src/... next to src/...)
    const paths = comps.map((c) => c.file);
    const tops = [...new Set(paths.map((f) => f.split('/')[0]).filter((t, _, a) => paths.some((f) => f.startsWith(t + '/'))))];
    for (const top of tops) {
      const inside = paths.filter((f) => f.startsWith(top + '/')).map((f) => f.slice(top.length + 1));
      const outside = new Set(paths.filter((f) => !f.startsWith(top + '/')));
      const both = inside.filter((f) => outside.has(f)).length;
      if (inside.length >= 3 && both / inside.length >= 0.6) { mirrored.add(top); hint('hint-duplicate-folder', `${top}/ repeats ${both} of ${inside.length} component files found elsewhere in the repo, at the same paths. If it is a copy, exclude it so nothing is counted twice.`, { ignoreDirs: [top] }); }
    }
  }
  { // #13b folders that repeat another folder's components (sync copies, previews)
    const byDir = new Map(); for (const c of comps) { const d = path.posix.dirname(c.file); if (!byDir.has(d)) byDir.set(d, new Set()); byDir.get(d).add(c.name.split('~')[0]); }
    const dirs = [...byDir].filter(([, s]) => s.size >= 3); const done = new Set();
    for (const [a, sa] of dirs) for (const [b2, sb] of dirs) {
      if (a >= b2 || done.has(a + b2)) continue; done.add(a + b2);
      const both = [...sa].filter((x) => sb.has(x)).length; if (both / Math.min(sa.size, sb.size) < 0.6) continue;
      const copy = /sync|preview|copy|backup|dist|build|storybook|\.\w/.test(b2) ? b2 : /sync|preview|copy|backup|dist|build|storybook|\.\w/.test(a) ? a : (sa.size >= sb.size ? b2 : a);
      const top = copy.split('/')[0]; if (mirrored.has(top)) continue;
      hint('hint-duplicate-folder', `${copy} repeats ${both} of the components in ${copy === a ? b2 : a}. If it is a copy, exclude it so nothing is counted twice.`, { ignoreDirs: [top] });
    }
  }
  { // #14 native shells that hold only platform defaults
    for (const [prefix, dir] of [['android.', 'android'], ['ios.', 'ios']]) { const l = [...tokens.values()].filter((t) => t.name.startsWith(prefix)); if (l.length && l.length <= 5 && files.some((f) => f.rel.startsWith(dir + '/'))) hint('hint-native-shell', `${dir}/ has only ${l.length} token${l.length > 1 ? 's' : ''} (${l.map((t) => t.name).join(', ')}). If it is a native shell with default values, exclude it.`, { ignoreDirs: [dir] }); }
  }
  { // #18 folders whose components got no layer from their folder name
    const by = new Map(); for (const c of comps.filter((x) => x.layerSource !== 'path')) { const d = path.posix.basename(path.posix.dirname(c.file)); if (!by.has(d)) by.set(d, []); by.get(d).push(c); }
    for (const [d, l] of by) if (l.length >= 2 && d !== '.' && !/^(src|app)$/.test(d)) { const guess = l.filter((c) => c.layer === 'blocks').length > l.length / 2 ? 'patterns' : 'components'; hint('hint-unplaced-folder', `${l.length} components in "${d}/" got their layer from what they contain (${[...new Set(l.map((c) => c.layer))].join(', ')}), not from the folder name. Decide which layer "${d}" is.`, { layers: { [guess]: [d] } }); }
  }
  { // #19 colours filed as actions or brand but used only as backgrounds
    const BG = /^(background|background-color|bg)$/;
    for (const t of tokens.values()) {
      if (t.category !== 'color.action') continue;
      const props = [...(usage.get(t.name) || []).map((u) => u.prop), ...comps.flatMap((c) => (c.tokenUse[t.name] || []).map((u) => u.prop)), ...(textUse.get(t.name) || []).map((u) => u.prop)];
      if (props.length >= 2 && props.every((p) => BG.test(p))) hint('hint-role-by-usage', `${t.name} is filed as an action colour, but all ${props.length} uses are backgrounds. If it is a surface colour, file it under background.`, { overrides: { category: { [t.name]: 'color.background' } } });
    }
  }
  if ((keyframes.length || transitions.length) && !reducedMotion.length) report('warning', 'a11y-reduced-motion', `${keyframes.length} keyframes and ${transitions.length} transitions, no prefers-reduced-motion override.`);
});
/* ---- icons ---- */
const iconModel = safe('icons', () => {
  const svgs = scanSvgFiles(files, txt, (f, fn) => cache.memo('svg', hash(f.rel, txt(f)), fn));
  const libs = {};
  for (const c of comps) for (const u of c.icons?.uses || []) { const L = (libs[u.lib] ??= { lib: u.lib, icons: {}, components: new Set() }); const e = (L.icons[u.icon] ??= { icon: u.icon, uses: 0, components: new Set(), sizes: new Set(), strokes: new Set() }); e.uses++; e.components.add(c.name); if (u.size) e.sizes.add(u.size); if (u.strokeWidth) e.strokes.add(u.strokeWidth); L.components.add(c.name); }
  for (const [k, v] of Object.entries(deps)) if (Object.keys({ 'lucide-react': 1, '@heroicons/react': 1, '@phosphor-icons/react': 1, '@tabler/icons-react': 1, '@radix-ui/react-icons': 1, 'react-icons': 1, '@mui/icons-material': 1, '@fortawesome/react-fontawesome': 1, '@iconify/react': 1, 'react-feather': 1 }).includes(k)) libs[k] ??= { lib: k, icons: {}, components: new Set(), installedOnly: true, version: v };
  const iconFonts = fontFaces.filter((f) => /icon|symbol|awesome|glyph|material/i.test(String(f['font-family']))).map((f) => ({ family: f['font-family'], file: f.file }));
  const glyphClasses = rules.filter((r) => r.selectors.some((s) => /::?before/.test(s)) && r.decls.some((d) => d.prop === 'content' && /\\[ef][0-9a-f]{3}/i.test(d.value))).slice(0, 300).map((r) => ({ selector: r.selector, content: r.decls.find((d) => d.prop === 'content').value, file: r.file, line: r.line }));
  const css = iconCss(rules, refsOf, tokens, resolveAny);
  const twMotion = comps.flatMap((c) => (c.icons?.uses || []).filter((u) => u.motion.length || u.effects.length).map((u) => ({ component: c.name, icon: u.icon, lib: u.lib, motion: u.motion, effects: u.effects, line: u.line, file: c.file })));
  const buttons = comps.filter((c) => c.icons?.buttons.length || c.icons?.slotProps.length || Object.values(c.variants).some((v) => v.options.some((o) => /icon/.test(o)))).map((c) => {
    const ct = (c.icons?.uses || []);
    return { component: c.name, file: c.file, slots: c.icons?.slotProps || [], iconOnlyVariant: Object.entries(c.variants).flatMap(([k, v]) => v.options.filter((o) => /icon/.test(o)).map((o) => `${k}=${o}`)), buttons: c.icons?.buttons || [], iconSizes: [...new Set(ct.map((u) => u.size).filter(Boolean))], unnamedIconOnly: (c.icons?.buttons || []).filter((b) => b.iconOnly && !b.named).length };
  });
  if (css.some((x) => x.kind === 'motion') && !css.some((x) => x.reduced) && !reducedMotion.length) report('warning', 'a11y-icon-motion', `${css.filter((x) => x.kind === 'motion').length} icon motion rules and no reduced-motion override.`);
  return { svgs, libraries: Object.values(libs).map((L) => ({ lib: L.lib, installedOnly: L.installedOnly, version: L.version, components: [...L.components], icons: Object.values(L.icons).map((e) => ({ icon: e.icon, uses: e.uses, components: [...e.components], sizes: [...e.sizes], strokes: [...e.strokes] })).sort((a, b) => b.uses - a.uses) })), iconFonts, glyphClasses, css, tailwind: twMotion, buttons,
    summary: { svgFiles: svgs.length, libraries: Object.keys(libs).length, iconsUsed: Object.values(libs).reduce((a, L) => a + Object.keys(L.icons).length, 0), iconButtons: buttons.length, unnamedIconOnly: buttons.reduce((a, b) => a + b.unnamedIconOnly, 0), motion: css.filter((x) => x.kind === 'motion').length + twMotion.filter((x) => x.motion.length).length, effects: css.filter((x) => x.kind === 'effect').length + twMotion.filter((x) => x.effects.length).length } };
}, { svgs: [], libraries: [], iconFonts: [], glyphClasses: [], css: [], tailwind: [], buttons: [], summary: {} });

/* ---- colour metrics, ramps, numeric scales ---- */
const ramps = [], scales = {};
safe('colour metrics', () => {
  for (const t of tokens.values()) if (collectionOf(t.category) === 'color') { t.color = colorMetrics(t.resolved.default); if (t.resolved.dark) { const d = colorMetrics(t.resolved.dark); if (d) t.colorDark = { hex: d.hex, oklch: d.oklch, contrast: d.contrast }; } }
  const fam = new Map();
  for (const t of tokens.values()) { if (!t.color || t.aliasOf.length) continue; const last = t.group[t.group.length - 1]; if (!/^\d+(\.\d+)?$/.test(last)) continue; const k = t.group.slice(0, -1).join('/') + '|' + t.kind; if (!fam.has(k)) fam.set(k, []); fam.get(k).push({ name: t.name, step: +last, metrics: t.color }); }
  for (const [k, steps] of fam) { const r = analyseRamp(steps); if (!r) continue; r.family = k.split('|')[0]; ramps.push(r); for (const s of r.steps) { const t = tokens.get(s.name); if (t) t.ramp = { family: r.family, index: r.steps.indexOf(s) + 1, of: r.steps.length }; }
    if (!r.monotonic) report('warning', 'ramp-not-monotonic', `${r.family}: lightness goes the wrong way at ${r.breaks.join(', ')}.`, { token: r.breaks[0] }); }
});
safe('scale analysis', () => {
  const UNIT = (c) => (/^motion\.(duration|delay)|^time\./.test(c) ? 'ms' : /^(opacity|layout\.zIndex|transform\.scale|typography\.lineHeight|typography\.fontWeight)/.test(c) ? 'num' : 'px');
  const byCat = new Map();
  for (const t of tokens.values()) { if (t.aliasOf.length || t.collection === 'color' || t.collection === 'other' || t.collection === 'config') continue; if (!byCat.has(t.category)) byCat.set(t.category, []); byCat.get(t.category).push({ name: t.name, value: t.resolved.default }); }
  for (const [cat, items] of byCat) { const a = analyseScale(items, UNIT(cat)); if (!a) continue; scales[cat] = a;
    if (collectionOf(cat) === 'spacing' && a.offGrid.length && a.grid4 < 100) report('info', 'off-grid', `${GROUP_BY_CAT.get(cat)?.title || cat}: ${a.offGrid.slice(0, 6).join(', ')} are not multiples of 4px (${a.grid4}% are).`);
    if (a.duplicates) report('info', 'scale-duplicate', `${GROUP_BY_CAT.get(cat)?.title || cat} has ${a.duplicates} step(s) with the same value as another step.`); }
});
issues.rawSemantic = [...tokens.values()].filter((t) => t.rawSemantic).map((t) => ({ token: t.name, category: t.category, value: t.resolved.default }));
for (const t of tokens.values()) if (t.chain.length > 3) issues.aliasChains.push({ token: t.name, chain: t.chain });
{
  const hasSemantic = [...tokens.values()].some((t) => t.tier === 'semantic');
  const semCats = new Set([...tokens.values()].filter((t) => t.tier === 'semantic').map((t) => t.category));
  if (hasSemantic) for (const c of comps) { const prim = c.tokens.filter((n) => tokens.get(n)?.tier === 'primitive' && semCats.has(tokens.get(n).category)); if (prim.length) issues.layerSkips.push({ component: c.name, file: c.file, tokens: prim.slice(0, 12) }); }
}
{
  const colorTok = [...tokens.values()].filter((t) => collectionOf(t.category) === 'color' && t.tier !== 'component');
  const withDark = colorTok.filter((t) => t.resolved.dark);
  if (withDark.length && withDark.length / colorTok.length >= 0.3) for (const t of colorTok) if (t.tier === 'semantic' && !t.resolved.dark) issues.missingModes.push({ token: t.name, missing: 'dark' });
}
{ // near-duplicate colours (RGB distance <= 3 but not equal)
  const cols = [...tokens.values()].filter((t) => t.tier === 'primitive' && collectionOf(t.category) === 'color' && /^#[0-9a-f]{6}$/.test(normColor(t.resolved.default || '')));
  for (let i = 0; i < cols.length && issues.nearDuplicateColors.length < 40; i++) for (let j = i + 1; j < cols.length; j++) {
    const a = normColor(cols[i].resolved.default), b = normColor(cols[j].resolved.default); if (a === b) continue;
    const d = [1, 3, 5].reduce((s, k) => s + Math.abs(parseInt(a.slice(k, k + 2), 16) - parseInt(b.slice(k, k + 2), 16)), 0);
    if (d <= 6) issues.nearDuplicateColors.push({ a: cols[i].name, b: cols[j].name, distance: d });
  }
}
for (const c of comps) { c.missingStates = []; const hasInteractive = /button|link|input|select|checkbox|switch|tab|menu|toggle|chip|field|card/i.test(c.name); if (hasInteractive && Object.keys(c.states).length) { const keys = Object.keys(c.states).join(' '); for (const s of ['hover', 'focus', 'disabled']) if (!new RegExp(s).test(keys)) c.missingStates.push(s); } }

/* ====================================================================== 12. ASSEMBLE */
function treeOf(list) {
  const root = { children: {}, tokens: [] };
  for (const t of list) { let n = root; for (const p of t.group) n = (n.children[p] ??= { children: {}, tokens: [] }); n.tokens.push(t.name); }
  const strip = (n) => ({ ...(n.tokens.length ? { tokens: n.tokens } : {}), ...(Object.keys(n.children).length ? { children: Object.fromEntries(Object.entries(n.children).map(([k, v]) => [k, strip(v)])) } : {}) });
  return strip(root).children || {};
}
/* ---- style catalogues beyond text: colour, effect, layout, motion, scroll ---- */
const STYLE_KINDS = {
  color: /^(background|background-color|color|border-color|fill|stroke|accent-color|caret-color|outline-color)$/,
  effect: /^(box-shadow|text-shadow|filter|backdrop-filter|opacity|mix-blend-mode|background-blend-mode|isolation|clip-path|mask)$/,
  layout: /^(grid-template-columns|grid-template-rows|grid-template-areas|gap|row-gap|column-gap|max-width|padding-inline|margin-inline|container-type|aspect-ratio|columns|flex-direction|justify-content|align-items)$/,
  motion: /^(transition|transition-[\w-]+|animation|animation-[\w-]+|transform|translate|scale|rotate|will-change)$/,
  scroll: /^(scroll-[\w-]+|overscroll-behavior[\w-]*|scrollbar-[\w-]+)$/,
};
const styleKinds = safe('style catalogue', () => {
  const out = Object.fromEntries(Object.keys(STYLE_KINDS).map((k) => [k, []]));
  for (const r of rules) for (const sel of r.selectors) {
    if (!/^(\.[a-zA-Z][\w-]*|[a-z][\w-]*)(:[a-z-]+)?$/.test(sel.trim())) continue;
    for (const [kind, re] of Object.entries(STYLE_KINDS)) {
      const ds = r.decls.filter((d) => re.test(d.prop)); if (!ds.length || out[kind].length >= 200) continue;
      out[kind].push({ selector: sel.trim(), file: r.file, line: r.line, media: widthQuery(r.media) || undefined, mode: modeOf(r.selector, r.media), props: Object.fromEntries(ds.map((d) => { const tk = refsOf(d.value, 'css-var').filter((x) => tokens.has(x)); return [d.prop, { value: d.value, tokens: tk, resolved: resolveAny(d.value) }]; })) });
    }
  }
  return out;
}, {});
const docs = safe('docs', () => loadDocs(ROOT, cfg), { intro: '', tokens: [], collections: {}, components: {}, pages: [], files: [] });
docs.pages.push(...importedPages); docs.pages.sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || String(a.title).localeCompare(String(b.title)));
for (const t of tokens.values()) { const d = docForToken(docs, t.name) || docForToken(docs, t.group.join('.')); if (d) t.description = d; }
for (const c of comps) { c.docs = docs.components[c.name] || docs.components[c.name.split('~')[0]] || null; if (!c.docs?.description && c.storyDescription) c.docs = { ...(c.docs || {}), description: c.storyDescription, source: 'storybook' }; }
const tokenList = [...tokens.values()].map((t) => ({
  name: t.name, display: t.display, kind: t.kind, collection: t.collection, category: t.category, tier: t.tier, rawSemantic: t.rawSemantic || undefined, group: t.group, surfaces: t.surfaces, brands: t.brands.length ? t.brands : undefined, type: t.type || undefined, description: t.description || undefined,
  values: t.values, resolved: t.resolved, aliasOf: t.aliasOf, chain: t.chain, responsive: t.responsive.length ? t.responsive : undefined,
  classifiedBy: t.classifiedBy, valueType: t.valueType, resolvedType: t.resolvedType, fallbacks: t.fallbacks.length ? t.fallbacks : undefined, dup: t.dup, usedAs: t.usedAs?.length ? t.usedAs : undefined, guide: t.guide ? { value: t.guide.value, file: t.guide.file, line: t.guide.line } : undefined, score: t.score, color: t.color || undefined, colorDark: t.colorDark, ramp: t.ramp,
  usage: { styles: tokenUsage[t.name].styleCount, components: tokenUsage[t.name].components.map((c) => c.component), aliasedBy: tokenUsage[t.name].aliasedBy.length },
})).sort((a, b) => a.group.join('.').localeCompare(b.group.join('.'), undefined, { numeric: true }));
const byCategory = {}; for (const t of tokenList) (byCategory[t.category] ??= []).push(t.name);
const layerGroups = {}; for (const L of LAYER_ORDER) layerGroups[L] = comps.filter((c) => c.layer === L).map((c) => c.name);
/* ---- kits: surfaces x brands ---- */
const surfaceNames = uniq([...comps.map((c) => c.surface), ...tokenList.flatMap((t) => t.surfaces), ...styleList.flatMap((s) => s.surfaces || [])]).sort((a, b) => (a === 'shared') - (b === 'shared') || a.localeCompare(b));
const brands = uniq(tokenList.flatMap((t) => t.brands || []));
const colorModes = uniq(tokenList.flatMap((t) => Object.keys(t.resolved))).filter((m) => COLOR_MODES.has(m));
const kitModes = uniq(tokenList.flatMap((t) => Object.keys(t.resolved))).filter((m) => m.startsWith('kit:'));
const kits = {
  surfaces: Object.fromEntries(surfaceNames.map((s) => [s, {
    components: Object.fromEntries(LAYER_ORDER.map((L) => [L, comps.filter((c) => c.surface === s && c.layer === L).map((c) => c.name)]).filter(([, v]) => v.length)),
    tokensDefined: tokenList.filter((t) => t.surfaces.includes(s)).map((t) => t.name),
    tokensConsumed: uniq(comps.filter((c) => c.surface === s).flatMap((c) => c.tokens)),
    textStyles: styleList.filter((x) => (x.surfaces || []).includes(s)).map((x) => x.selector),
    brandTokensConsumed: uniq(comps.filter((c) => c.surface === s).flatMap((c) => c.tokens)).filter((n) => Object.keys(tokens.get(n)?.resolved || {}).some((m) => brands.includes(m))),
  }])),
  brands, colorModes, kitModes,
  brandMatrix: tokenList.filter((t) => Object.keys(t.resolved).some((m) => brands.includes(m))).map((t) => ({ token: t.name, category: t.category, tier: t.tier, values: Object.fromEntries(['default', ...brands].map((b) => [b, b === 'default' ? (tokens.get(t.name).values.some((v) => v.mode === 'default' || v.mode === 'light') ? t.resolved.default : null) : t.resolved[b] ?? null])) })),
  crossSurfaceDuplicates: Object.values(comps.reduce((a, c) => { const k = c.name.split('~')[0]; (a[k] ??= []).push(c); return a; }, {})).filter((l) => uniq(l.map((c) => c.surface)).length > 1).map((l) => ({ component: l[0].name.split('~')[0], copies: l.map((c) => ({ surface: c.surface, file: c.file })) })),
};
issues.crossSurfaceDuplicates = kits.crossSurfaceDuplicates;
{ // values hardcoded >= 3 times with no matching token: candidates for new tokens
  const g = new Map();
  for (const h of [...hardcoded, ...compHard.map((x) => ({ ...x, type: 'color', prop: 'inline' }))]) {
    if (h.suggest) continue;
    const k = (h.expected || h.type) + '|' + (h.type === 'color' ? normColor(h.value) : normDim(h.value));
    const e = g.get(k) || { type: h.type, value: h.value, cat: h.expected, count: 0, props: new Set(), files: new Set() };
    e.count++; e.props.add(h.prop); e.files.add(h.file); g.set(k, e);
  }
  issues.tokenCandidates = [...g.values()].filter((e) => e.count >= 3).sort((a, b) => b.count - a.count).slice(0, 60)
    .map((e) => ({ ...e, props: [...e.props], files: [...e.files], category: e.cat || (e.type === 'color' ? 'color.palette' : 'spacing.scale') }));
}

let git = {};
try { const sh = (c) => execSync(c, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); git = { sha: process.env.GITHUB_SHA || sh('git rev-parse HEAD'), branch: process.env.GITHUB_REF_NAME || sh('git rev-parse --abbrev-ref HEAD'), repo: process.env.GITHUB_REPOSITORY || sh('git config --get remote.origin.url').replace(/\/\/[^@/]*@/, '//') }; } catch { git = { sha: process.env.GITHUB_SHA, branch: process.env.GITHUB_REF_NAME, repo: process.env.GITHUB_REPOSITORY }; }

/* ---- data map: every source the scan read in this repo, with how many tokens and components came from it ---- */
const sources = safe('data map', () => {
  const docsDir = (cfg.docsDir || 'docs/design-library') + '/';
  const js = (f) => ['.js', '.ts', '.tsx', '.jsx', '.mjs', '.cjs'].includes(f.ext) && !isTest(f);
  const SOURCES = [
    ['css', 'CSS, SCSS, Less, PostCSS', (f) => CSS_EXT.has(f.ext)],
    ['tailwind-v4', 'Tailwind v4 (@theme, @utility, @variant)', (f) => CSS_EXT.has(f.ext) && /@(theme|utility|variant)\b/.test(txt(f) || '')],
    ['tailwind-config', 'Tailwind config', (f) => f === twConfigFile],
    ['sfc', 'Vue, Svelte, Astro, HTML', (f) => SFC_EXT.has(f.ext)],
    ['json-tokens', 'Token JSON (DTCG, Tokens Studio, Figma variables, Style Dictionary)', (f) => f.ext === '.json' && tokenFiles.has(f.rel)],
    ['yaml', 'YAML tokens', (f) => /\.(ya?ml)$/.test(f.ext) && tokenFiles.has(f.rel)],
    ['android', 'Android resources', (f) => f.ext === '.xml' && /(^|\/)res\/values[\w-]*\/(colors?|dimens?|integers?)\.xml$/.test(f.rel)],
    ['ios', 'iOS colour sets', (f) => /\.colorset\/Contents\.json$/.test(f.rel)],
    ['js-tokens', 'JS token modules', (f) => js(f) && tokenFiles.has(f.rel)],
    ['components', 'Components (React, Vue, Svelte, Astro)', (f) => compFiles.has(f.rel)],
    ['stories', 'Storybook stories', (f) => isStory(f)],
    ['mdx', 'MDX docs', (f) => f.ext === '.mdx' && !isStory(f)],
    ['guide', 'Design guide markdown', (f) => (f.ext === '.md' || f.ext === '.mdx') && isDesignGuide(f.rel) && !f.rel.startsWith(docsDir)],
    ['svg', 'SVG files', (f) => f.ext === '.svg'],
    ['motion', 'Animation code (GSAP, Motion, Framer)', (f) => js(f) && /gsap|framer-motion|from ['"]motion|ScrollTrigger|useSpring/.test(txt(f) || '')],
    ['package', 'package.json (stack)', (f) => f.base === 'package.json'],
    ['docs', 'Library docs', (f) => f.rel.startsWith(docsDir) || f.base === 'design-library.docs.json'],
  ];
  const tokFile = new Map(); for (const t of tokens.values()) for (const v of t.values || []) if (v.file) tokFile.set(v.file, (tokFile.get(v.file) || 0) + 1);
  const tokenFiles = new Set(tokFile.keys());
  const compFile = new Map(); for (const c of comps) compFile.set(c.file, (compFile.get(c.file) || 0) + 1);
  const compFiles = new Set(compFile.keys());
  return SOURCES.map(([id, title, test]) => {
    const fs_ = files.filter((f) => { if (f.rel.startsWith('scripts/design-library/')) return false; try { return test(f); } catch { return false; } }).map((f) => f.rel);
    return { id, title, files: fs_.length, sample: fs_.slice(0, 6), tokens: fs_.reduce((a, r) => a + (tokFile.get(r) || 0), 0), components: fs_.reduce((a, r) => a + (compFile.get(r) || 0), 0) };
  });
}, []);

const model = {
  meta: { generator: `design-library@${VERSION}`, root: path.basename(ROOT), filesScanned: files.length, warnings, sources },
  summary: {
    tokens: tokens.size, byTier: Object.fromEntries(['primitive', 'semantic', 'component'].map((k) => [k, tokenList.filter((t) => t.tier === k).length])),
    byCategory: Object.fromEntries(Object.entries(byCategory).map(([k, v]) => [k, v.length])),
    components: comps.length, byLayer: Object.fromEntries(LAYER_ORDER.map((k) => [k, layerGroups[k].length])), surfaces: Object.fromEntries(surfaceNames.map((s) => [s, comps.filter((c) => c.surface === s).length])), brands, textStyles: styleList.length,
    keyframes: keyframes.length, transitions: transitions.length, breakpoints: breakpoints.detected.length, coverage: coverage.percent,
    issues: { undefinedRefs: issues.undefinedRefs.length, unused: issues.unused.length, duplicates: issues.duplicates.length, hardcoded: hardcoded.length, hardcodedInComponents: compHard.length, layerSkips: issues.layerSkips.length, aliasChains: issues.aliasChains.length, missingModes: issues.missingModes.length, rawSemantic: issues.rawSemantic.length, crossSurfaceDuplicates: kits.crossSurfaceDuplicates.length, tokenCandidates: issues.tokenCandidates.length },
  },
  stack,
  tokens: { list: tokenList, tree: treeOf([...tokens.values()]), byCategory, modes: uniq(tokenList.flatMap((t) => Object.keys(t.resolved))), fontFaces: fontFaces.slice(0, 40), atProperties: atProps.slice(0, 40) },
  taxonomy: COLLECTIONS.map((c) => ({ id: c.id, title: c.title, doc: docs.collections[c.id] || c.doc, groups: c.groups.map((g) => ({ id: g.id, title: g.title, category: `${c.id}.${g.id}`, doc: docs.collections[`${c.id}.${g.id}`] || g.doc || null, props: g.props || [] })) })),
  docs: { intro: docs.intro, pages: docs.pages, files: docs.files },
  styles: { text: styleList, colorRoles, kinds: styleKinds },
  colour: { ramps }, scales, icons: iconModel,
  guardrails: guardrailResult.settings,
  valueTypes: VALUE_TYPES.map(([id, title]) => ({ id, title, count: tokenList.filter((t) => t.resolvedType === id || t.valueType === id).length })).filter((x) => x.count),
  kits,
  motion: { tokens: motionTokens, keyframes, transitions: transitions.slice(0, 400), animations: animations.slice(0, 200), reducedMotion, runtime },
  components: { layers: layerGroups, layerOrder: LAYER_ORDER, list: comps.map(({ matched, ...c }) => c) },
  responsive,
  mapping: { aliasEdges, tokenUsage },
  issues,
};

/* ---- foundry: component tokens, contrast, exports ---- */
const suggestFor = (v) => { const lit = (String(v).match(COLOR_LITERAL_RE) || [])[0]; if (lit) return bestFor(normColor(lit)); const d = String(v).match(/-?[\d.]+(px|rem)\b/); return d ? bestFor(normDim(d[0])) : null; };
const { componentTokens, contrastChecks, contrastSkipped = [] } = safe('component tokens', () => tokenizeComponents(model, { bestFor: suggestFor }), { componentTokens: [], contrastChecks: [], contrastSkipped: [] });
model.foundry = {
  componentTokens, contrastChecks, contrastSkipped,
  summary: { componentTokens: componentTokens.length, aliased: componentTokens.filter((r) => r.status === 'aliased').length, composite: componentTokens.filter((r) => r.status === 'composite').length, hardcoded: componentTokens.filter((r) => r.status === 'hardcoded').length },
};
model.issues.contrastFailures = contrastChecks.filter((x) => !x.AA);
model.issues.contrastSkipped = contrastSkipped;
model.summary.componentTokens = componentTokens.length;
model.summary.issues.contrastFailures = model.issues.contrastFailures.length;
model.summary.issues.hardcodedComponentTokens = model.foundry.summary.hardcoded;

/* ====================================================================== 13. OUTPUTS */
// Everything is written to OUT (the staging folder when run through build-model.mjs).
// Each file is written to a temp name and renamed, so a crash never leaves a half-written file.
fs.mkdirSync(OUT, { recursive: true });
const writeAtomic = (file, content) => safe(`write ${path.basename(file)}`, () => { fs.mkdirSync(path.dirname(file), { recursive: true }); const tmp = `${file}.${process.pid}.tmp`; fs.writeFileSync(tmp, content); fs.renameSync(tmp, file); return true; }, false);
let prev = null; const prevPath = path.resolve(ROOT, arg('prev', path.join(OUT, 'design-library.json')));
try { prev = JSON.parse(fs.readFileSync(prevPath, 'utf8')); } catch { /* first run */ }

// DTCG export
const dtcg = {};
safe('DTCG export', () => {
const pathOf = new Map(tokenList.map((t) => [t.name, t.group.join('.')]));
const DTYPE_BY_COLLECTION = { color: 'color', spacing: 'dimension', radius: 'dimension', sizing: 'dimension', opacity: 'number' };
const DTYPE_BY_CAT = { 'color.gradient': 'gradient', 'border.width': 'dimension', 'border.style': 'strokeStyle', 'border.composite': 'border', 'layout.breakpoint': 'dimension', 'layout.container': 'dimension', 'layout.zIndex': 'number', 'layout.grid': 'number', 'typography.fontFamily': 'fontFamily', 'typography.fontWeight': 'fontWeight', 'typography.fontSize': 'dimension', 'typography.letterSpacing': 'dimension', 'typography.lineHeight': 'number', 'typography.paragraphSpacing': 'dimension', 'typography.composite': 'typography', 'elevation.shadow': 'shadow', 'elevation.insetShadow': 'shadow', 'motion.duration': 'duration', 'motion.delay': 'duration', 'motion.easing': 'cubicBezier', 'motion.transition': 'transition', 'effects.blur': 'dimension', 'effects.backdropBlur': 'dimension', 'interaction.focusRing': 'dimension' };
const DTYPE = new Proxy({}, { get: (_, cat) => DTYPE_BY_CAT[cat] || DTYPE_BY_COLLECTION[collectionOf(cat)] });
for (const t of tokenList) {
  // every token is exported; DTCG $type only where the spec has one, everything else lives in $extensions
  const scoped = t.values.some((v) => v.scope !== 'global');
  let n = dtcg; for (const p of (scoped ? ['component', ...t.group] : t.group).slice(0, -1)) n = (n[p] ??= {});
  const def = t.values.find((v) => v.mode === 'default' && !v.bp) || t.values[0];
  const toRef = (s) => substVars(s, (nm, fb, raw) => (pathOf.has(nm) ? `{${pathOf.get(nm)}}` : raw));
  const modes = Object.fromEntries(t.values.filter((v) => v.mode !== 'default' && !v.bp).map((v) => [v.mode, toRef(v.value)]));
  const leaf = { $value: toRef(def.value), ...(DTYPE[t.category] ? { $type: DTYPE[t.category] } : {}), ...(t.description ? { $description: t.description } : {}),
    $extensions: { 'design-library': { source: t.name, kind: t.kind, category: t.category, tier: t.tier, surfaces: t.surfaces,
      ...(t.brands ? { brands: t.brands } : {}), ...(Object.keys(modes).length ? { modes } : {}), ...(scoped ? { scope: uniq(t.values.map((v) => v.scope)) } : {}),
      ...(t.responsive ? { responsive: t.responsive.map((r) => ({ query: r.query, buckets: r.buckets, value: toRef(r.value) })) } : {}),
      resolved: t.resolved } } };
  const last = (scoped ? ['component', ...t.group] : t.group).slice(-1)[0];
  if (n[last] && !n[last].$value) n[last].DEFAULT = leaf; else if (n[last]?.$value) n[last + '_'] = leaf; else n[last] = leaf;
}
});
writeAtomic(path.join(OUT, 'tokens.dtcg.json'), JSON.stringify(dtcg, null, tokenList.length > 2000 ? 0 : 2) + '\n');
{ const ts = safe('Tokens Studio export', () => buildTokensStudio(model), null); if (ts) writeAtomic(path.join(OUT, 'tokens.studio.json'), JSON.stringify(ts, null, tokenList.length > 2000 ? 0 : 2) + '\n'); }
for (const [f, content] of Object.entries(safe('format exports', () => buildExports(model, { fallbacks: cfg.exportFallbacks }), {}))) writeAtomic(path.join(OUT, 'exports', f), content);
{ const ct = safe('component token export', () => componentTokenFiles(componentTokens), null); if (ct) { writeAtomic(path.join(OUT, 'component-tokens.json'), ct.json); writeAtomic(path.join(OUT, 'exports', 'component-tokens.css'), ct.css); } }

// diff vs previous run
const changes = [];
if (prev?.tokens?.list) safe('change diff', () => {
  const pm = new Map(prev.tokens.list.map((t) => [t.name, t])); const cm = new Map(model.tokens.list.map((t) => [t.name, t]));
  const added = [...cm.keys()].filter((k) => !pm.has(k)), removed = [...pm.keys()].filter((k) => !cm.has(k));
  const changed = [...cm.keys()].filter((k) => pm.has(k) && JSON.stringify(pm.get(k).resolved) !== JSON.stringify(cm.get(k).resolved));
  const pc = new Set((prev.components?.list || []).map((c) => c.name)), cc = new Set(model.components.list.map((c) => c.name));
  const cAdded = [...cc].filter((x) => !pc.has(x)), cRemoved = [...pc].filter((x) => !cc.has(x));
  const impact = (n) => { const seen = new Set(); const q = [n]; while (q.length) { const x = q.pop(); for (const d of dependents.get(x) || []) if (!seen.has(d)) { seen.add(d); q.push(d); } } return seen; };
  changes.push('# Design library changes', '', `Tokens: **+${added.length}** / **-${removed.length}** / **~${changed.length}** changed · Components: **+${cAdded.length}** / **-${cRemoved.length}** · Token coverage: ${prev.summary?.coverage ?? '?'}% → ${model.summary.coverage}%`, '');
  const sect = (title, arr, f = (x) => '`' + x + '`') => { if (arr.length) changes.push(`## ${title}`, ...arr.slice(0, 80).map((x) => '- ' + f(x)), arr.length > 80 ? `- … ${arr.length - 80} more` : '', ''); };
  sect('Tokens added', added); sect('Tokens removed', removed, (x) => `\`${x}\` — was used by ${(prev.tokens.list.find((t) => t.name === x)?.usage.components || []).join(', ') || 'no component'}`);
  sect('Token values changed', changed, (x) => { const a = pm.get(x).resolved, b = cm.get(x).resolved; const im = impact(x); return `\`${x}\`: ${a.default ?? '∅'} → ${b.default ?? '∅'}${im.size ? ` (moves ${im.size} aliased token${im.size > 1 ? 's' : ''}, ${cm.get(x).usage.components.length} component${cm.get(x).usage.components.length === 1 ? '' : 's'} directly)` : ''}`; });
  sect('Components added', cAdded); sect('Components removed', cRemoved);
});
writeAtomic(path.join(OUT, 'CHANGES.md'), (changes.length ? changes.join('\n') : '# Design library changes\n\nFirst run: no previous design-library.json to compare with.\n') + '\n');
model.meta.fileSource = fileSource;
model.meta.git = git; model.meta.generated = new Date().toISOString();
cache.save(); model.meta.cache = cache.stats;
// diagnostics last, so the report and JSON include problems found while writing
const sanity = () => { if (prev?.summary && prev.summary.tokens > 0 && model.summary.tokens === 0) report('error', 'output-empty', `Last run had ${prev.summary.tokens} tokens, this run found none.`); };
sanity();
const diagSummary = () => ({ error: diagnostics.filter((d) => d.severity === 'error').length, warning: diagnostics.filter((d) => d.severity === 'warning').length, info: diagnostics.filter((d) => d.severity === 'info').length, structural: diagnostics.filter((d) => d.structural).length });
const baselineFile = path.resolve(ROOT, cfg.baseline?.file || 'design-library.baseline.json');
const baselineInfo = safe('baseline', () => applyBaseline(diagnostics, loadBaseline(fs, baselineFile, path.join(path.dirname(prevPath), 'diagnostics.json'))), { source: null, newCount: {}, fixed: 0 });
model.diagnostics = { list: diagnostics, summary: { ...diagSummary(), new: baselineInfo.newCount, fixed: baselineInfo.fixed }, policy: cfg.onError, baseline: { file: path.relative(ROOT, baselineFile), source: baselineInfo.source, created: baselineInfo.created, failOn: cfg.baseline?.failOn || 'new-errors' } };
model.summary.diagnostics = model.diagnostics.summary;
const LARGE = model.summary.tokens > 2000;
model.meta.largeRepo = LARGE;
writeAtomic(path.join(OUT, 'design-library.json'), JSON.stringify(model, null, LARGE ? 0 : 2) + '\n');
writeAtomic(path.join(OUT, 'diagnostics.json'), JSON.stringify({ generated: model.meta.generated, summary: model.diagnostics.summary, baseline: model.diagnostics.baseline, diagnostics }, null, 2) + '\n');
const html = safe('render report', () => renderHTML(model), () => `<!doctype html><html lang="en"><meta charset="utf-8"><title>Design library</title><body style="font-family:Arial,sans-serif;padding:2rem"><h1>The report could not be drawn</h1><p>The data was saved to design-library.json. Problems:</p><ul>${diagnostics.filter((d) => d.severity === 'error').map((d) => `<li>${String(d.message).replace(/[<&]/g, '')}</li>`).join('')}</ul></body></html>`);
writeAtomic(path.join(OUT, 'index.html'), html);

/* ---- CLI: summary / impact ---- */
const S = model.summary;
const lines = [
  `### Design library — ${model.meta.root}`, '',
  `| Tokens | Primitive | Semantic | Component | Components | Text styles | Keyframes | Coverage |`, `|---|---|---|---|---|---|---|---|`,
  `| ${S.tokens} | ${S.byTier.primitive} | ${S.byTier.semantic} | ${S.byTier.component} | ${S.components} | ${S.textStyles} | ${S.keyframes} | ${S.coverage}% |`, '',
  `Validation: ${S.diagnostics.error} errors (${S.diagnostics.structural} structural) · ${S.diagnostics.warning} warnings · new since baseline: ${S.diagnostics.new?.error ?? 0} errors, ${S.diagnostics.new?.warning ?? 0} warnings · fixed: ${S.diagnostics.fixed ?? 0}`, '',
  `Issues: ${S.issues.hardcoded} hardcoded values · ${S.issues.hardcodedInComponents} in component source · ${S.issues.unused} unused tokens · ${S.issues.undefinedRefs} undefined var() refs · ${S.issues.layerSkips} layer skips · ${S.issues.duplicates} duplicate-value groups`, '',
  ...(diagnostics.some((d) => d.hint) ? ['', `Setup hints (${diagnostics.filter((d) => d.hint).length}), each with config to paste into design-library.config.json:`, ...diagnostics.filter((d) => d.hint).slice(0, 12).map((d) => `- ${d.message}\n  ${JSON.stringify(d.config)}`)] : []),
  ...(changes.length ? ['<details><summary>Changes since last run</summary>', '', ...changes.slice(2), '</details>'] : []),
];
if (!argv.includes('--quiet')) console.log(lines.join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');

const ix = argv.indexOf('--impact');
if (ix >= 0) {
  const name = argv[ix + 1] && tokens.has(argv[ix + 1]) ? argv[ix + 1] : [...tokens.keys()].find((k) => k === '--' + argv[ix + 1] || k.endsWith(argv[ix + 1] || '\0'));
  if (!name) { console.error('token not found'); globalThis.__dlExit = 2; }
  else {
  const seen = new Set(); const q = [name]; while (q.length) { const x = q.pop(); for (const d of dependents.get(x) || []) if (!seen.has(d)) { seen.add(d); q.push(d); } }
  const all = [name, ...seen];
  console.log(`\nImpact of ${name}:\n  aliased tokens: ${[...seen].join(', ') || '—'}`);
  console.log(`  styles: ${uniq(all.flatMap((n) => (usage.get(n) || []).map((u) => u.selector))).join(', ') || '—'}`);
  console.log(`  components: ${comps.filter((c) => all.some((n) => c.tokenUse[n])).map((c) => c.name).join(', ') || '—'}`);
  }
}
if (argv.includes('--fail-on-undefined') && issues.undefinedRefs.length) globalThis.__dlExit = 1;
if (cfg.minCoverage && coverage.percent < cfg.minCoverage) { console.error(`token coverage ${coverage.percent}% < minCoverage ${cfg.minCoverage}%`); globalThis.__dlExit = 1; }
globalThis.__dlResult = { out: OUT, config: cfg, summary: model.summary };
