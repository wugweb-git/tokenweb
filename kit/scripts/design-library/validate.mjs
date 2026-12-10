// Validation and diagnostics. Every problem becomes one diagnostic:
//   { severity: 'error' | 'warning' | 'info', code, message, file?, line?, token?, fix?, structural? }
// Structural errors mean the input could not be read as intended (broken CSS, invalid JSON, alias cycles).
// The save policy in build-model.mjs uses them to decide whether to replace the last good output.

export const diagnostics = [];
export const STRUCTURAL = new Set(['yaml-syntax', 'css-unclosed-block', 'css-stray-brace', 'css-unclosed-comment', 'json-syntax', 'config-syntax', 'docs-syntax', 'alias-cycle', 'dtcg-structure', 'phase-failed', 'fatal', 'output-empty']);

export const RULES = {
  'css-unclosed-block': 'A { has no matching }. Everything after it is read as nested inside it. Close the block at the line shown.',
  'css-stray-brace': 'A } closes nothing. Remove it, or add the { it was meant to close.',
  'css-unclosed-comment': 'A /* comment is never closed with */. The rest of the file is ignored until it is.',
  'json-syntax': 'The file is not valid JSON, so its tokens were skipped. Fix the character at the line and column shown.',
  'json-tolerant': 'The file has comments or trailing commas. It was read anyway; remove them to make it standard JSON.',
  'config-syntax': 'design-library.config.json is not valid JSON. Defaults were used for every setting.',
  'config-invalid': 'A config setting has the wrong type or value. The default was used for that setting.',
  'config-unknown-key': 'A config setting is not recognised and was ignored. Check the spelling.',
  'docs-syntax': 'design-library.docs.json is not valid JSON. No documentation from it was used.',
  'docs-invalid': 'A docs entry has the wrong shape and was ignored.',
  'alias-cycle': 'Tokens reference each other in a loop, so none of them has a value. Point one of them at a raw value.',
  'missing-reference': 'An alias points at a token that does not exist.',
  'dtcg-structure': 'A DTCG node has both $value and child tokens. Move the children into their own group.',
  'dtcg-unknown-type': '$type is not one of the DTCG types. It was kept, but tools that read DTCG may reject it.',
  'empty-value': 'The token has no value.',
  'invalid-color': 'The value is not a valid colour.',
  'invalid-dimension': 'A size token holds something that is not a length.',
  'negative-value': 'This kind of token cannot be negative.',
  'invalid-duration': 'A time token holds something that is not a time (ms or s).',
  'long-duration': 'An animation longer than 5s is usually a mistake, and is hard on people sensitive to motion.',
  'invalid-easing': 'cubic-bezier() x values must be between 0 and 1.',
  'invalid-opacity': 'Opacity must be a number from 0 to 1, or a percentage from 0% to 100%.',
  'invalid-zindex': 'z-index must be a whole number.',
  'invalid-weight': 'Font weight must be from 1 to 1000, or normal / bold / bolder / lighter.',
  'line-height-unit': 'A unitless line height scales with the font size; px and rem values do not.',
  'invalid-blend': 'Not a CSS blend mode.',
  'a11y-target-size': 'Targets smaller than 24 × 24 px fail WCAG 2.2 target size (2.5.8). 44 px is the comfortable minimum.',
  'a11y-contrast-floor': 'A minimum contrast below 4.5:1 fails WCAG AA for normal text.',
  'a11y-min-font': 'Text smaller than 12px is hard to read for many people.',
  'a11y-focus-width': 'A focus ring thinner than 2px is easy to miss.',
  'a11y-reduced-motion': 'No prefers-reduced-motion override was found, but the project animates.',
  'conflicting-definition': 'The same token is set twice for the same mode with different values. The last one read wins.',
  'name-grammar': 'The token name has characters other than lowercase letters, digits, dots and hyphens.',
  'unresolved': 'The value still contains a reference after resolving. One of the tokens it uses is missing.',
  'import-failed': 'A config file could not be imported, so its tokens were skipped.',
  'config-packages-skipped': 'A config file requires packages that are not installed. They were read as empty; the theme itself was read.',
  'compiled-css-skipped': 'A committed Tailwind build was skipped because its source is in the repo; reading both would count every token twice.',
  'phase-failed': 'Part of the scan failed. That part of the report is missing; the rest is complete.',
  'output-empty': 'This run found no tokens or components, but the last run did. That usually means the scan broke.',
  'category-mismatch': 'The value does not fit the category the token was filed under (for example a colour under Motion). Rename the token, or move it with overrides.category in the config.',
  'guide-mismatch': 'The design guide and the code disagree on this value. Update whichever is out of date.',
  'guide-only': 'The token is documented in the design guide but not defined in code.',
  'uses-fallback': 'A var() has a fallback value. It is used when the variable is missing.',
  'yaml-syntax': 'The YAML token file could not be read. Fix the line shown.',
  'figma-structure': 'The Figma variables export is missing a collection for a variable.',
  'scan-warning': 'The scanner skipped something it could not read.',
  'ramp-not-monotonic': 'Steps in a colour ramp should get steadily lighter or darker. One step breaks the order.',
  'off-grid': 'Spacing values off the 4px grid make layouts harder to align.',
  'scale-duplicate': 'Two steps of a scale have the same value. One of them is probably not needed.',
  'a11y-icon-button-label': 'A button with only an icon has no name for screen readers. Add aria-label, or visually hidden text.',
  'a11y-icon-motion': 'Icons animate but there is no prefers-reduced-motion override.',
  'icon-unsafe': 'The SVG contains content that cannot be shown safely (or is too large), so it is not drawn in the report.',
  'skipped-non-ui': 'Providers, hooks and logic files are not UI components. If this one is, render an element in it or move it out of lib/.',
  'hint-duplicate-folder': 'Two folders hold mostly the same components. Exclude the copy so nothing is counted twice.',
  'hint-native-shell': 'A native app folder holds only platform defaults. Exclude it unless it carries real brand values.',
  'hint-unplaced-folder': 'A folder name did not match any layer, so its layer was guessed from content. Decide it once in the config.',
  'hint-role-by-usage': 'The token name says action or brand, but it is only used as a background.',
  'fatal': 'The scan stopped. No new output was written; the last good output was kept.',
};

export function report(severity, code, message, extra = {}) {
  if (diagnostics.length > 2000) return;
  diagnostics.push({ severity, code, message, fix: RULES[code], structural: STRUCTURAL.has(code) || undefined, ...extra });
}

/* Run one part of the scan; on failure keep going with a fallback value. */
export function safe(phase, fn, fallback) {
  try { return fn(); } catch (e) { report('error', 'phase-failed', `${phase}: ${e.message}`, { phase, stack: String(e.stack || '').split('\n').slice(0, 4).join('\n') }); return typeof fallback === 'function' ? fallback() : fallback; }
}
export async function safeAsync(phase, fn, fallback) {
  try { return await fn(); } catch (e) { report('error', 'phase-failed', `${phase}: ${e.message}`, { phase }); return fallback; }
}

/* ---- JSON: strict first, then tolerant (comments, trailing commas), else a precise error ---- */
// Finds where JSON breaks when the engine's message has no position.
function jsonErrorPos(s) {
  let i = 0; const ws = () => { while (/\s/.test(s[i] || '')) i++; };
  const fail = () => { throw i; };
  const val = () => { ws(); const c = s[i];
    if (c === '{') { i++; ws(); if (s[i] === '}') { i++; return; } for (;;) { ws(); if (s[i] !== '"') fail(); str(); ws(); if (s[i++] !== ':') { i--; fail(); } val(); ws(); if (s[i] === ',') { i++; continue; } if (s[i] === '}') { i++; return; } fail(); } }
    if (c === '[') { i++; ws(); if (s[i] === ']') { i++; return; } for (;;) { val(); ws(); if (s[i] === ',') { i++; continue; } if (s[i] === ']') { i++; return; } fail(); } }
    if (c === '"') return str();
    const m = s.slice(i).match(/^(-?\d+(\.\d+)?([eE][+-]?\d+)?|true|false|null)/); if (m) { i += m[0].length; return; } fail(); };
  const str = () => { i++; while (i < s.length && s[i] !== '"') { if (s[i] === '\\') i++; i++; } if (s[i] !== '"') fail(); i++; };
  try { val(); ws(); if (i < s.length) fail(); return null; } catch (p) { return typeof p === 'number' ? p : null; }
}
function posToLineCol(text, pos) { const before = text.slice(0, pos); return { line: before.split('\n').length, column: pos - before.lastIndexOf('\n') }; }
export function parseJsonSafe(text, file, code = 'json-syntax') {
  try { return JSON.parse(text); } catch (e) {
    const m = String(e.message).match(/position (\d+)/) || String(e.message).match(/line (\d+) column (\d+)/);
    const loose = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:"'\\])\/\/[^\n]*/g, '$1').replace(/,(\s*[}\]])/g, '$1');
    try { const data = JSON.parse(loose); report('warning', 'json-tolerant', `${file} has comments or trailing commas.`, { file }); return data; } catch { /* fall through */ }
    let line, column; if (m && m[2]) { line = +m[1]; column = +m[2]; } else if (m) ({ line, column } = posToLineCol(text, +m[1])); else { const p = jsonErrorPos(text); if (p != null) ({ line, column } = posToLineCol(text, p)); }
    report('error', code, `${file}: ${e.message}`, { file, line, column });
    return undefined;
  }
}

/* ---- config schema: wrong values fall back to defaults ---- */
const isStrArr = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string');
const isObjOf = (v, f) => v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(f);
export const CONFIG_SCHEMA = {
  outDir: (v) => typeof v === 'string' && v.length > 0 && !v.includes('..'),
  ignoreDirs: isStrArr, ignorePaths: isStrArr, tokenModules: isStrArr,
  breakpoints: (v) => isObjOf(v, (n) => typeof n === 'number' && n > 0) && (!v.tablet || !v.desktop || v.tablet < v.desktop),
  tailwindScreens: (v) => isObjOf(v, (n) => typeof n === 'number' && n > 0),
  layers: (v) => isObjOf(v, isStrArr), surfaces: (v) => isObjOf(v, isStrArr),
  overrides: (v) => v && typeof v === 'object' && (!v.category || isObjOf(v.category, (x) => typeof x === 'string')) && (!v.tier || isObjOf(v.tier, (x) => ['primitive', 'semantic', 'component'].includes(x))),
  maxHardcoded: (v) => Number.isInteger(v) && v > 0 && v <= 100000,
  minCoverage: (v) => typeof v === 'number' && v >= 0 && v <= 100,
  docsFile: (v) => typeof v === 'string', docsDir: (v) => typeof v === 'string',
  onError: (v) => ['keep-last-good', 'write-partial', 'fail'].includes(v),
  strict: (v) => typeof v === 'boolean', useGit: (v) => typeof v === 'boolean', autoImportTokenModules: (v) => typeof v === 'boolean', exportFallbacks: (v) => typeof v === 'boolean',
  $schema: () => true, $comment: () => true,
};
export function validateConfig(user, file, knownCategories) {
  const clean = {};
  for (const [k, v] of Object.entries(user || {})) {
    if (!(k in CONFIG_SCHEMA)) { report('warning', 'config-unknown-key', `Unknown setting "${k}".`, { file }); continue; }
    if (!CONFIG_SCHEMA[k](v)) { report('warning', 'config-invalid', `Setting "${k}" has an invalid value (${JSON.stringify(v).slice(0, 80)}).`, { file }); continue; }
    clean[k] = v;
  }
  if (clean.overrides?.category) for (const [p, c] of Object.entries(clean.overrides.category)) if (!knownCategories.has(c)) { report('warning', 'config-invalid', `overrides.category "${p}" points at unknown category "${c}". Use an id from the Token types page.`, { file }); delete clean.overrides.category[p]; }
  return clean;
}

/* ---- docs schema ---- */
export function validateDocs(j, file) {
  const out = { intro: '', tokens: {}, collections: {}, components: {}, pages: [] };
  if (!j || typeof j !== 'object') return out;
  if (j.intro != null) { if (typeof j.intro === 'string') out.intro = j.intro; else report('warning', 'docs-invalid', '"intro" must be a string.', { file }); }
  for (const key of ['tokens', 'collections']) if (j[key] != null) { if (isObjOf(j[key], (x) => typeof x === 'string')) out[key] = j[key]; else report('warning', 'docs-invalid', `"${key}" must map names to strings.`, { file }); }
  if (j.components != null) for (const [name, d] of Object.entries(j.components || {})) {
    if (!d || typeof d !== 'object') { report('warning', 'docs-invalid', `components.${name} must be an object.`, { file }); continue; }
    const c = {}; for (const k of ['status', 'description', 'a11y']) if (typeof d[k] === 'string') c[k] = d[k]; for (const k of ['do', 'dont']) if (isStrArr(d[k])) c[k] = d[k]; else if (d[k] != null) report('warning', 'docs-invalid', `components.${name}.${k} must be a list of strings.`, { file });
    out.components[name] = c;
  }
  if (j.pages != null) { if (Array.isArray(j.pages)) for (const [i, p] of j.pages.entries()) { if (p && (p.title || p.id) && typeof (p.markdown ?? '') === 'string') out.pages.push(p); else report('warning', 'docs-invalid', `pages[${i}] needs a title and markdown text.`, { file }); } else report('warning', 'docs-invalid', '"pages" must be a list.', { file }); }
  return out;
}

/* ---- token values ---- */
const BLEND = /^(normal|multiply|screen|overlay|darken|lighten|color-dodge|color-burn|hard-light|soft-light|difference|exclusion|hue|saturation|color|luminosity|plus-lighter|plus-darker)(\s*,\s*\w[\w-]*)*$/;
const SYS_COLOR = /^(currentcolor|transparent|inherit|initial|unset|canvas|canvastext|highlight|highlighttext|buttonface|buttontext|linktext|graytext|field|fieldtext|mark|marktext|accentcolor|accentcolortext|visitedtext|activetext)$/i;
const px = (v) => { const m = String(v).trim().match(/^(-?[\d.]+)(px|rem|em)?$/); return m ? +m[1] * (m[2] === 'rem' || m[2] === 'em' ? 16 : 1) : null; };
const ms = (v) => { const m = String(v).trim().match(/^(-?[\d.]+)(ms|s|min|h)$/); return m ? +m[1] * { ms: 1, s: 1000, min: 60000, h: 3600000 }[m[2]] : null; };

export function validateToken(t, valueTypeOf) {
  const where = { file: t.values[0]?.file, line: t.values[0]?.line, token: t.name };
  const col = String(t.category).split('.')[0];
  if (t.kind === 'css-var' && !/^--[a-z0-9][a-z0-9-]*$/.test(t.name) && !/^--[a-zA-Z0-9_-]+$/.test(t.name)) report('info', 'name-grammar', `${t.name}`, where);
  // conflicting definitions: same mode, breakpoint and scope, different value, different file
  const seen = new Map();
  for (const v of t.values) {
    if (!String(v.value).trim()) report('error', 'empty-value', `${t.name} is empty.`, { ...where, file: v.file, line: v.line });
    const k = `${v.mode}|${v.bp}|${v.scope}`; const prev = seen.get(k);
    if (prev && prev.value !== v.value && prev.file !== v.file) report('warning', 'conflicting-definition', `${t.name}: "${prev.value}" (${prev.file}:${prev.line}) and "${v.value}" (${v.file}:${v.line}).`, { ...where, file: v.file, line: v.line });
    seen.set(k, v);
  }
  const value = t.resolved?.default; if (value == null) return;
  const v = String(value).trim();
  if (/var\(--|\{[\w.]+\}/.test(v)) { report('warning', 'unresolved', `${t.name} = ${v}`, where); return; }
  const type = valueTypeOf(v, v, t.category);
  const bad = (code, msg) => report(code.startsWith('a11y') || code === 'long-duration' || code === 'line-height-unit' ? 'warning' : 'error', code, `${t.name} = ${v}${msg ? ` · ${msg}` : ''}`, where);
  if (col === 'color' && t.category !== 'color.gradient' && !['color', 'gradient', 'keyword', 'function'].includes(type) && !SYS_COLOR.test(v)) bad('invalid-color');
  if (col === 'color' && /^#/.test(v) && !/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v)) bad('invalid-color', 'hex must have 3, 4, 6 or 8 digits');
  if (['spacing', 'radius', 'sizing'].includes(col) || ['border.width', 'typography.fontSize', 'layout.breakpoint', 'layout.container', 'scroll.padding', 'scroll.margin', 'accessibility.targetSize'].includes(t.category)) {
    if (!['dimension', 'viewport', 'percentage', 'fluid', 'list', 'keyword', 'integer', 'number', 'function'].includes(type)) bad('invalid-dimension', `type ${type}`);
    if (/^-/.test(v) && (col === 'radius' || t.category === 'typography.fontSize' || t.category === 'border.width' || col === 'sizing')) bad('negative-value');
  }
  if (['motion.duration', 'motion.delay', 'motion.stagger'].includes(t.category) || col === 'time') {
    const n = ms(v); if (n == null && !['fluid', 'keyword'].includes(type)) bad('invalid-duration', `type ${type}`); else if (n < 0) bad('negative-value'); else if (col === 'motion' && n > 5000) bad('long-duration');
  }
  if (t.category === 'motion.easing') { const m = v.match(/^cubic-bezier\(\s*([-\d.]+)\s*,\s*[-\d.]+\s*,\s*([-\d.]+)/); if (m && (+m[1] < 0 || +m[1] > 1 || +m[2] < 0 || +m[2] > 1)) bad('invalid-easing'); }
  if (col === 'opacity') { const p = v.endsWith('%') ? parseFloat(v) / 100 : parseFloat(v); if (Number.isNaN(p) || p < 0 || p > 1) bad('invalid-opacity'); }
  if (t.category === 'layout.zIndex' && !/^-?\d+$/.test(v) && v !== 'auto') bad('invalid-zindex');
  if (t.category === 'typography.fontWeight') { const n = +v; if (!(/^(normal|bold|bolder|lighter)$/.test(v) || (n >= 1 && n <= 1000))) bad('invalid-weight'); }
  if (t.category === 'typography.lineHeight' && /px|rem$/.test(v)) bad('line-height-unit');
  if (t.category === 'blend.mixBlend' || t.category === 'blend.backgroundBlend') { if (!BLEND.test(v)) bad('invalid-blend'); }
  if (t.category === 'accessibility.targetSize') { const p = px(v); if (p != null && p < 24) bad('a11y-target-size'); }
  if (t.category === 'accessibility.contrast') { const n = parseFloat(v); if (!Number.isNaN(n) && n < 4.5) bad('a11y-contrast-floor'); }
  if (t.category === 'accessibility.textScaling' && /min/.test(t.name)) { const p = px(v); if (p != null && p < 12) bad('a11y-min-font'); }
  if (t.category === 'accessibility.focusRing' && /width|thickness|size/.test(t.name)) { const p = px(v); if (p != null && p < 2) bad('a11y-focus-width'); }
}

/* ---- alias graph: cycles ---- */
export function findCycles(tokens) {
  const color = new Map(); const cycles = [];
  const visit = (n, stack) => {
    color.set(n, 1); stack.push(n);
    for (const r of tokens.get(n)?.refs || []) {
      if (!tokens.has(r)) continue;
      if (color.get(r) === 1) { cycles.push(stack.slice(stack.indexOf(r)).concat(r)); continue; }
      if (!color.get(r)) visit(r, stack);
    }
    stack.pop(); color.set(n, 2);
  };
  for (const n of tokens.keys()) if (!color.get(n)) visit(n, []);
  for (const c of cycles.slice(0, 50)) { const t = tokens.get(c[0]); report('error', 'alias-cycle', c.join(' → '), { token: c[0], file: t?.values[0]?.file, line: t?.values[0]?.line }); }
  return cycles;
}

export const DTCG_TYPES = new Set(['color', 'dimension', 'fontFamily', 'fontWeight', 'duration', 'cubicBezier', 'number', 'strokeStyle', 'border', 'transition', 'shadow', 'gradient', 'typography', 'string', 'boolean', 'fontStyle', 'aspectRatio', 'other']);

/* ---- guardrails: limits and naming rules (defaults follow Figma variables / Tokens Studio) ---- */
export const GUARDRAIL_DEFAULTS = {
  maxModesPerCollection: 40,        // Figma variables: modes per collection
  maxVariablesPerCollection: 5000,  // Figma variables: variables per collection
  maxModeNameLength: 40,            // Figma variables: mode name length
  maxNameLength: 120,               // full token name
  forbiddenNameChars: '.{}',        // '.' is the path separator, '{ }' are alias syntax
  forbidLeadingDollar: true,        // Tokens Studio reserves names starting with $
  nameStyle: 'kebab',               // kebab | camel | snake | any  (checked on each name segment)
  modeNameStyle: 'lowercase',       // lowercase | any
  maxAliasDepth: 3,                 // primitive ← semantic ← component
  maxGroupDepth: 6,                 // collection › group › … › token
  requireDescription: [],           // layers that must have a description, e.g. ["semantic", "component"]
  severity: 'warning',              // severity of guardrail findings: info | warning | error
};
export const GUARDRAIL_RULES = {
  'guard-max-modes': 'Too many modes in one collection. Figma allows 40 per collection; split brands or kits into their own collection.',
  'guard-max-variables': 'Too many variables in one collection. Split the collection by group.',
  'guard-mode-name-length': 'Mode names longer than the limit are cut off or rejected on export.',
  'guard-mode-name-style': 'Mode names should be lowercase words, digits and hyphens, so they read the same everywhere.',
  'guard-name-chars': 'Token names cannot contain the characters listed in forbiddenNameChars. "." splits a path and "{ }" mark aliases, so the name breaks on export.',
  'guard-leading-dollar': 'Names starting with $ are reserved for DTCG properties such as $value and $type.',
  'guard-name-length': 'The token name is longer than maxNameLength.',
  'guard-name-style': 'A name segment does not follow the configured nameStyle.',
  'guard-alias-depth': 'The alias chain is deeper than maxAliasDepth. Long chains are hard to trace; point the token closer to its primitive.',
  'guard-group-depth': 'The token is nested deeper than maxGroupDepth.',
  'guard-description': 'Tokens in this layer must have a description.',
};
Object.assign(RULES, GUARDRAIL_RULES);
CONFIG_SCHEMA.guardrails = (v) => v && typeof v === 'object' && !Array.isArray(v);
export function guardrailsFrom(user, file) {
  const g = { ...GUARDRAIL_DEFAULTS };
  const ok = { maxModesPerCollection: (v) => Number.isInteger(v) && v > 0, maxVariablesPerCollection: (v) => Number.isInteger(v) && v > 0, maxModeNameLength: (v) => Number.isInteger(v) && v > 0, maxNameLength: (v) => Number.isInteger(v) && v > 0, forbiddenNameChars: (v) => typeof v === 'string', forbidLeadingDollar: (v) => typeof v === 'boolean', nameStyle: (v) => ['kebab', 'camel', 'snake', 'any'].includes(v), modeNameStyle: (v) => ['lowercase', 'any'].includes(v), maxAliasDepth: (v) => Number.isInteger(v) && v >= 1, maxGroupDepth: (v) => Number.isInteger(v) && v >= 2, requireDescription: (v) => Array.isArray(v) && v.every((x) => ['primitive', 'semantic', 'component'].includes(x)), severity: (v) => ['info', 'warning', 'error'].includes(v) };
  for (const [k, v] of Object.entries(user || {})) { if (!(k in ok)) { report('warning', 'config-unknown-key', `Unknown guardrail "${k}".`, { file }); continue; } if (!ok[k](v)) { report('warning', 'config-invalid', `Guardrail "${k}" has an invalid value (${JSON.stringify(v)}). The default ${JSON.stringify(g[k])} was used.`, { file }); continue; } g[k] = v; }
  return g;
}
const STYLE_RE = { kebab: /^[a-z0-9]+(-[a-z0-9]+)*$/, camel: /^[a-z0-9]+([A-Z0-9][a-z0-9]*)*$/, snake: /^[a-z0-9]+(_[a-z0-9]+)*$/ };
export function checkGuardrails(tokens, g) {
  const sev = g.severity; const out = (code, msg, t) => report(sev, code, msg, t ? { token: t.name, file: t.values?.[0]?.file, line: t.values?.[0]?.line } : {});
  const byCol = new Map(); for (const t of tokens) { if (!byCol.has(t.collection)) byCol.set(t.collection, []); byCol.get(t.collection).push(t); }
  const findings = [];
  for (const [col, list] of byCol) {
    const modes = new Set(list.flatMap((t) => t.values.filter((v) => !v.bp).map((v) => v.mode)));
    if (modes.size > g.maxModesPerCollection) { out('guard-max-modes', `${col} has ${modes.size} modes; the limit is ${g.maxModesPerCollection}.`); findings.push({ code: 'guard-max-modes', collection: col, count: modes.size }); }
    if (list.length > g.maxVariablesPerCollection) out('guard-max-variables', `${col} has ${list.length} tokens; the limit is ${g.maxVariablesPerCollection}.`);
    for (const md of modes) {
      const name = md.startsWith('kit:') ? md.slice(4) : md;
      if (name.length > g.maxModeNameLength) out('guard-mode-name-length', `Mode "${name}" in ${col} is ${name.length} characters; the limit is ${g.maxModeNameLength}.`);
      if (g.modeNameStyle === 'lowercase' && !/^[a-z0-9]+([ -][a-z0-9]+)*$/.test(name)) out('guard-mode-name-style', `Mode "${name}" in ${col}.`);
    }
  }
  const bad = [...g.forbiddenNameChars];
  for (const t of tokens) {
    const segs = t.kind === 'css-var' || t.kind === 'scss-var' || t.kind === 'less-var' ? [t.name.replace(/^(--|\$|@)/, '')] : t.name.split('.');
    const hit = bad.filter((ch) => segs.some((s) => s.includes(ch)));
    if (hit.length) out('guard-name-chars', `${t.name} contains ${hit.map((c) => `"${c}"`).join(', ')}.`, t);
    if (g.forbidLeadingDollar && t.kind !== 'scss-var' && segs.some((s) => s.startsWith('$'))) out('guard-leading-dollar', t.name, t);
    if (t.name.length > g.maxNameLength) out('guard-name-length', `${t.name} is ${t.name.length} characters; the limit is ${g.maxNameLength}.`, t);
    if (g.nameStyle !== 'any' && t.kind !== 'tailwind') { const parts = t.kind === 'css-var' ? t.name.slice(2).split('--') : t.name.replace(/^[$@]/, '').split('.'); const off = parts.filter((p) => !STYLE_RE[g.nameStyle].test(p) && !/^\d+(\.\d+)?$/.test(p)); if (off.length) out('guard-name-style', `${t.name}: "${off[0]}" is not ${g.nameStyle}-case.`, t); }
    if ((t.chain?.length || 1) - 1 > g.maxAliasDepth) out('guard-alias-depth', `${t.chain.join(' → ')} (${t.chain.length - 1} steps; the limit is ${g.maxAliasDepth}).`, t);
    if ((t.group?.length || 0) > g.maxGroupDepth) out('guard-group-depth', `${t.name} is ${t.group.length} levels deep; the limit is ${g.maxGroupDepth}.`, t);
    if (g.requireDescription.includes(t.tier) && !t.description) out('guard-description', `${t.name} (${t.tier}) has no description.`, t);
  }
  return { settings: g, findings };
}

/* ---- baseline: fail only on problems that are new since the accepted baseline ---- */
// A fingerprint ignores line numbers and counts, so moving code or adding a token does not make an old problem look new.
export const fingerprint = (d) => `${d.code}|${d.token || d.file || ''}|${String(d.message || '').replace(/:\d+(:\d+)?/g, '').replace(/\d+(\.\d+)?/g, '#').trim()}`;
export function applyBaseline(diags, baseline) {
  if (!baseline) { for (const d of diags) d.new = true; return { source: null, newCount: { error: diags.filter((d) => d.severity === 'error').length, warning: diags.filter((d) => d.severity === 'warning').length }, fixed: 0 }; }
  const known = new Set(baseline.fingerprints || []);
  const now = new Set();
  for (const d of diags) { const f = fingerprint(d); now.add(f); d.fingerprint = f; d.new = !known.has(f); }
  return { source: baseline.source, created: baseline.created, newCount: { error: diags.filter((d) => d.new && d.severity === 'error').length, warning: diags.filter((d) => d.new && d.severity === 'warning').length }, fixed: [...known].filter((f) => !now.has(f)).length };
}
export function loadBaseline(fs, file, prevDiagFile) {
  try { if (fs.existsSync(file)) { const j = JSON.parse(fs.readFileSync(file, 'utf8')); if (Array.isArray(j.fingerprints)) return { ...j, source: 'baseline file' }; report('warning', 'baseline-invalid', `${file} has no "fingerprints" list. Comparing with the previous run instead; run with --update-baseline to recreate it.`); } } catch (e) { report('warning', 'baseline-invalid', `${file}: ${e.message}. Comparing with the previous run instead; run with --update-baseline to recreate it.`); }
  try { if (prevDiagFile && fs.existsSync(prevDiagFile)) { const j = JSON.parse(fs.readFileSync(prevDiagFile, 'utf8')); if (Array.isArray(j.diagnostics)) return { fingerprints: j.diagnostics.map((d) => d.fingerprint || fingerprint(d)), source: 'previous run', created: j.generated }; } } catch { /* no previous run */ }
  return null;
}
export const makeBaseline = (diags) => ({ $comment: 'Accepted design-library problems. Only problems not listed here fail the build. Update with: node scripts/design-library/build-model.mjs --update-baseline', created: new Date().toISOString(), count: diags.length, fingerprints: [...new Set(diags.map((d) => d.fingerprint || fingerprint(d)))].sort() });
RULES['baseline-invalid'] = 'The baseline file could not be read. Problems are compared with the previous run instead, or all count as new if there is none.';
CONFIG_SCHEMA.baseline = (v) => v && typeof v === 'object' && (v.file == null || typeof v.file === 'string') && (v.failOn == null || ['new-errors', 'new-warnings', 'errors'].includes(v.failOn));
CONFIG_SCHEMA.cache = (v) => typeof v === 'boolean';
