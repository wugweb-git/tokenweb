// Foundry layer: tokenises components (variant x state x property -> component token),
// checks contrast per state, and emits multi-format token exports.
import { kebab, uniq, toCssColor } from './util.mjs';

const PROP_ALIAS = {
  background: 'bg', 'background-color': 'bg', color: 'fg', 'border-color': 'border', border: 'border', 'border-width': 'border-width',
  'border-radius': 'radius', padding: 'padding', 'padding-inline': 'padding-x', 'padding-block': 'padding-y', gap: 'gap',
  'box-shadow': 'shadow', outline: 'focus-ring', 'outline-color': 'focus-ring', 'outline-offset': 'focus-ring-offset',
  'font-size': 'font-size', 'font-weight': 'font-weight', 'font-family': 'font-family', 'line-height': 'line-height', 'letter-spacing': 'letter-spacing',
  height: 'height', 'min-height': 'min-height', width: 'width', 'min-width': 'min-width', opacity: 'opacity', transition: 'transition',
  'transition-duration': 'duration', 'transition-timing-function': 'easing', 'z-index': 'z-index', fill: 'icon', stroke: 'icon-stroke',
  // tailwind utility prefixes
  bg: 'bg', text: 'fg', ring: 'focus-ring', 'ring-offset': 'focus-ring-offset', p: 'padding', px: 'padding-x', py: 'padding-y', shadow: 'shadow', font: 'font',
};
const STATE_ALIAS = (s) => {
  const x = s.replace(/^\[|\]$/g, '').replace(/^\./, '').replace(/^(is|has)-/, '');
  if (/^(disabled|aria-disabled(=true)?)$/.test(x)) return 'disabled';
  if (/^(checked|aria-checked(=true)?|data-state=checked)$/.test(x)) return 'checked';
  if (/^(aria-selected(=true)?|selected|data-state=active|active-tab)$/.test(x)) return 'selected';
  if (/^(aria-expanded(=true)?|open|data-state=open)$/.test(x)) return 'open';
  if (/^(aria-invalid(=true)?|invalid|error|user-invalid)$/.test(x)) return 'invalid';
  if (/^(aria-busy(=true)?|loading|busy)$/.test(x)) return 'loading';
  if (/^(aria-pressed(=true)?|pressed)$/.test(x)) return 'pressed';
  if (/^(aria-current.*|current)$/.test(x)) return 'current';
  return x.replace(/^has-\[[>+~\s]*/, 'has-').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').replace(/-+/g, '-');
};
export const stateName = (key) => (key === 'default' ? 'default' : uniq(key.split('+').map(STATE_ALIAS)).join('-'));

/* ---- WCAG contrast ---- */
function rgbOf(c) {
  if (!c) return null; c = String(c).trim().toLowerCase();
  let m = c.match(/^#([0-9a-f]{3})$/); if (m) return [...m[1]].map((x) => parseInt(x + x, 16));
  m = c.match(/^#([0-9a-f]{6})/); if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  m = c.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/); if (m) return [m[1], m[2], m[3]].map(Number);
  m = c.match(/^(?:hsla?\()?\s*(-?[\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%/); if (m) { const h = (+m[1] % 360 + 360) % 360 / 360, s = m[2] / 100, l = m[3] / 100; const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; const f = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }; return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map((v) => Math.round(v * 255)); }
  m = c.match(/^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)/); if (m) { const L = m[2] ? m[1] / 100 : +m[1], C = +m[3], H = (+m[4] * Math.PI) / 180; const a = C * Math.cos(H), b = C * Math.sin(H);
    const l_ = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m_ = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s_ = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const lin = [4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_, -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_, -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_];
    return lin.map((v) => Math.round(Math.max(0, Math.min(1, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)) * 255)); }
  if (c === 'white') return [255, 255, 255]; if (c === 'black') return [0, 0, 0];
  return null;
}
const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
// Alpha of a colour: rgba()/hsla()/oklch(... / a)/#rrggbbaa, or a Tailwind opacity modifier on the class (bg-accent/10).
function alphaOf(c, cls) {
  const m = String(cls || '').match(/\/(\d{1,3})(?=$|\])|\/\[(0?\.\d+|1|\d{1,3}%)\]$/);
  if (m) return m[1] != null ? +m[1] / 100 : /%$/.test(m[2]) ? parseFloat(m[2]) / 100 : +m[2];
  c = String(c || '').trim().toLowerCase(); let k;
  if ((k = c.match(/^#[0-9a-f]{6}([0-9a-f]{2})$/))) return parseInt(k[1], 16) / 255;
  if ((k = c.match(/^(?:rgb|hsl)a?\(([^)]*)\)$/))) { const p = k[1].split(/[\s,/]+/).filter(Boolean); if (p.length === 4) return /%$/.test(p[3]) ? parseFloat(p[3]) / 100 : +p[3]; return 1; }
  if ((k = c.match(/\/\s*([\d.]+)(%?)\s*\)$/))) return k[2] ? +k[1] / 100 : +k[1];
  return 1;
}
// Paint fg (with alpha) over bg; returns an rgb() string, or null when a colour can't be read.
function over(top, a, under) { const x = rgbOf(top), y = rgbOf(under); if (!x || !y) return null; if (a >= 1) return top; return `rgb(${x.map((v, i) => Math.round(v * a + y[i] * (1 - a))).join(', ')})`; }
export function contrast(a, b) { const x = rgbOf(a), y = rgbOf(b); if (!x || !y) return null; const [l1, l2] = [lum(x), lum(y)].sort((p, q) => q - p); return Math.round(((l1 + 0.05) / (l2 + 0.05)) * 100) / 100; }

/* ---- component tokenisation ---- */
export function tokenizeComponents(model, { bestFor }) {
  const out = []; const contrastChecks = []; const contrastSkipped = [];
  // The page colour see-through backgrounds sit on: the project's background token, else white.
  const pageTok = model.tokens.list.find((t) => /^(--)?(color-)?background$/.test(t.name) && rgbOf(toCssColor(t.resolved?.default)));
  const page = pageTok ? toCssColor(pageTok.resolved.default) : '#ffffff';
  const chainOf = new Map(model.tokens.list.map((t) => [t.name, t.chain]));
  const cssRefOf = (n) => (chainOf.get(n) || [n]).find((x) => x.startsWith('--')) || null;
  for (const c of model.components.list) {
    const base = kebab(c.name.split('~')[0]);
    const opts = new Set(Object.values(c.variants).flatMap((v) => v.options));
    const firstVariant = Object.values(c.variants)[0]?.options?.[0];
    const seen = new Map();
    const byState = {};
    for (const [stKey, items] of Object.entries(c.states)) {
      const st = stateName(stKey);
      for (const it of items) {
        const alias = PROP_ALIAS[it.prop]; if (!alias) continue;
        let variant = it.variant || null;
        if (it.selector && !variant) for (const m of it.selector.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) { const v = m[1].split(/--|-(?=[^-]+$)/).pop(); if (opts.has(v) && m[1] !== base) variant = v; }
        const mode = /dark/.test(it.context || '') ? 'dark' : null;
        const bp = (it.context || '').match(/@media ([^@]+)|@(sm|md|lg|xl|2xl|max-\w+)/);
        const name = [base, variant, st !== 'default' ? st : null, alias].filter(Boolean).join('.');
        const refs = it.tokens || [];
        const status = it.framework && !refs.length ? 'framework' : refs.length === 1 && (it.source === 'tailwind' || it.value.replace(/var\([^)]*\)|hsl\(|\)/g, '').trim() === '') ? 'aliased' : refs.length ? 'composite' : it.source === 'tailwind' ? 'utility' : 'hardcoded';
        if (status === 'utility') continue;
        const rec = {
          component: c.name, kit: c.surface, layer: c.layer, token: name, variant: variant || 'base', state: st, prop: it.prop, alias,
          ...(mode ? { mode } : {}), ...(bp ? { breakpoint: (bp[1] || bp[2]).trim() } : {}),
          ref: refs[0] || null, cssRef: refs[0] ? cssRefOf(refs[0]) : null, refs, value: it.value, resolved: it.resolved ?? it.value, status,
          suggest: status === 'hardcoded' ? bestFor(it.value) : undefined, source: it.source, file: it.file, line: it.line,
        };
        const key = name + '|' + (mode || '') + '|' + (rec.breakpoint || '');
        if (seen.has(key) && seen.get(key).status !== 'framework') continue; // CSS declarations win over Tailwind classes for the same slot
        seen.set(key, rec);
        if (!mode && !rec.breakpoint) { const bs = (byState[`${variant || 'base'}|${st}`] ??= {}); if (bs[alias] == null) { bs[alias] = rec.resolved; bs[alias + 'Alpha'] = alphaOf(rec.resolved, rec.source === 'tailwind' ? rec.value : ''); } }
      }
    }
    out.push(...seen.values());
    // contrast per variant/state, inheriting fg/bg from that variant's default, then base default
    for (const [k, v] of Object.entries(byState)) {
      const [variant] = k.split('|');
      const d = byState[`${variant}|default`] || {}, bd = byState['base|default'] || {};
      const pick = (a) => (v[a] != null ? [v[a], v[a + 'Alpha']] : d[a] != null ? [d[a], d[a + 'Alpha']] : [bd[a], bd[a + 'Alpha']]);
      const [fgRaw, fgA = 1] = pick('fg'), [bgRaw, bgA = 1] = pick('bg');
      const fg = toCssColor(fgRaw), bg = toCssColor(bgRaw); if (!fg || !bg) continue;
      // A see-through background shows the page behind it; a see-through text colour shows the background.
      const bgSeen = bgA < 1 ? over(bg, bgA, page) : bg, fgSeen = bgSeen && fgA < 1 ? over(fg, fgA, bgSeen) : fg;
      const state = k.split('|')[1];
      // The same solid colour for text and background is almost always two different elements (an icon on a tinted
      // circle); checking them as a pair would report 1:1. Say it was not checked instead of failing it.
      if (fgA >= 1 && bgA >= 1 && rgbOf(fg) && String(rgbOf(fg)) === String(rgbOf(bg))) { contrastSkipped.push({ component: c.name, variant, state, fg, bg, reason: 'same colour for text and background; they are likely on different elements' }); continue; }
      const ratio = contrast(fgSeen, bgSeen);
      // A see-through background is painted over the page colour. When that gives about 1:1 (white text on a 10% white
      // hover), the real surface under it is something else the scan can't see, such as a dark header: not checked.
      if (ratio != null && bgA < 1 && ratio < 1.1) { contrastSkipped.push({ component: c.name, variant, state, fg, bg, bgAlpha: bgA, reason: 'see-through background; the surface under it is not known' }); continue; }
      if (ratio != null) contrastChecks.push({ component: c.name, variant, state, fg, bg, ...(bgA < 1 ? { bgAlpha: bgA, bgSeen } : {}), ...(fgA < 1 ? { fgAlpha: fgA } : {}), ratio, AA: ratio >= 4.5, AAlarge: ratio >= 3 });
    }
    void firstVariant;
  }
  // how many components share each component-token's semantic ref (one-use layer-3 tokens are pruning candidates)
  const refUse = new Map(); for (const r of out) if (r.ref) refUse.set(r.ref, (refUse.get(r.ref) || 0) + 1);
  for (const r of out) if (r.ref) r.refUses = refUse.get(r.ref);
  return { componentTokens: out, contrastChecks, contrastSkipped };
}

/* ---- exports ---- */
const cssNameOf = (t) => (t.kind === 'css-var' ? t.name : '--' + t.group.join('-').replace(/[^\w-]/g, '-').toLowerCase());
// fallbacks: every var(--x) reference also carries x's resolved value, so the CSS still works if --x is missing.
export function buildExports(model, { fallbacks = true } = {}) {
  const list = model.tokens.list.filter((t) => !t.values.some((v) => v.scope !== 'global'));
  const nameMap = new Map(list.map((t) => [t.name, cssNameOf(t)]));
  const isTwAlias = (t) => t.kind === 'tailwind' && t.aliasOf.length;
  const resolvedOf = new Map(model.tokens.list.map((t) => [t.name, t.resolved?.default]));
  const withFallback = (s) => (fallbacks ? String(s).replace(/var\((--[\w-]+)\)/g, (m, n) => { const tk = [...nameMap.entries()].find(([, css]) => css === n); const r = tk ? resolvedOf.get(tk[0]) : resolvedOf.get(n); return r && !/var\(/.test(r) && r.length < 120 ? `var(${n}, ${r})` : m; }) : s);
  const toCss = (t, v) => withFallback(toCssRaw(t, v));
  const toCssRaw = (t, v) => {
    let s = String(v);
    s = s.replace(/\{([\w.\-/]+)\}/g, (m, n) => (nameMap.has(n) ? `var(${nameMap.get(n)})` : m));
    if (t.kind === 'scss-var') s = s.replace(/\$[\w-]+/g, (m) => (nameMap.has(m) ? `var(${nameMap.get(m)})` : m));
    if (t.kind === 'less-var') s = s.replace(/@[\w-]+/g, (m) => (nameMap.has(m) ? `var(${nameMap.get(m)})` : m));
    if (/^\{|\[/.test(s.trim()) && t.category === 'typography.composite') return null;
    if (t.category === 'config.flag') return null;
    return s;
  };
  const blocks = new Map(); // selector -> lines
  const push = (sel, line) => { if (!blocks.has(sel)) blocks.set(sel, []); blocks.get(sel).push(line); };
  for (const t of list) {
    if (isTwAlias(t)) continue;
    const nm = nameMap.get(t.name);
    for (const v of t.values) {
      const val = toCss(t, v.value); if (val == null) continue;
      let sel = ':root';
      if (v.mode === 'dark') sel = '[data-theme="dark"]';
      else if (v.mode.startsWith('kit:')) sel = `[data-surface="${v.mode.slice(4)}"]`;
      else if (!['default', 'light'].includes(v.mode)) sel = v.mode === 'high-contrast' ? '[data-contrast="more"]' : `[data-brand="${v.mode}"]`;
      if (v.bp) sel = `@media ${v.bp}|${sel}`;
      push(sel, `  ${nm}: ${val};`);
    }
  }
  const order = [...blocks.keys()].sort((a, b) => (a.startsWith('@') - b.startsWith('@')) || (a !== ':root') - (b !== ':root'));
  const css = ['/* Generated by design-library. Do not edit by hand. */',
    ...order.map((k) => { const body = uniq(blocks.get(k)).join('\n'); if (k.startsWith('@media')) { const [q, s] = k.split('|'); return `${q} {\n  ${s} {\n${body.replace(/^/gm, '  ')}\n  }\n}`; } return `${k} {\n${body}\n}`; }),
    blocks.has('[data-theme="dark"]') ? `@media (prefers-color-scheme: dark) {\n  :root:not([data-theme="light"]) {\n${uniq(blocks.get('[data-theme="dark"]')).join('\n').replace(/^/gm, '  ')}\n  }\n}` : '',
  ].join('\n\n') + '\n';

  const scss = ['// Generated by design-library', ...list.filter((t) => !isTwAlias(t)).map((t) => `$${nameMap.get(t.name).slice(2)}: var(${nameMap.get(t.name)});`)].join('\n') + '\n';

  const tsObj = {};
  for (const t of list) tsObj[t.group.join('.')] = { css: `var(${nameMap.get(t.name)})`, value: t.resolved.default ?? null, ...(Object.keys(t.resolved).length > 1 ? { modes: Object.fromEntries(Object.entries(t.resolved).filter(([k]) => k !== 'default')) } : {}), category: t.category, tier: t.tier, source: t.name };
  const ts = `// Generated by design-library\nexport const tokens = ${JSON.stringify(tsObj, null, 2)} as const;\n\nexport type TokenName = keyof typeof tokens;\nexport const cssVar = (name: TokenName) => tokens[name].css;\n`;

  const TW = { 'spacing.scale': 'spacing', 'spacing.padding': 'padding', 'spacing.margin': 'margin', 'spacing.gap': 'gap', 'spacing.gutter': 'gap', 'sizing.width': 'width', 'sizing.height': 'height', 'sizing.icon': 'size', 'sizing.control': 'height', 'border.width': 'borderWidth', 'elevation.shadow': 'boxShadow', 'elevation.dropShadow': 'dropShadow', 'effects.blur': 'blur', 'effects.backdropBlur': 'backdropBlur', 'motion.delay': 'transitionDelay', 'layout.zIndex': 'zIndex', 'layout.aspect': 'aspectRatio', 'layout.breakpoint': 'screens', 'opacity.scale': 'opacity', 'typography.fontSize': 'fontSize', 'typography.fontFamily': 'fontFamily', 'typography.fontWeight': 'fontWeight', 'typography.lineHeight': 'lineHeight', 'typography.letterSpacing': 'letterSpacing', 'motion.duration': 'transitionDuration', 'motion.easing': 'transitionTimingFunction', zIndex: 'zIndex', opacity: 'opacity', aspectRatio: 'aspectRatio', 'layout.container': 'maxWidth', breakpoint: 'screens' };
  const extend = {};
  for (const t of list) {
    const sec = TW[t.category] || (t.collection === 'color' ? 'colors' : t.collection === 'radius' ? 'borderRadius' : null); if (!sec || t.kind === 'tailwind') continue;
    const key = t.group.slice(t.category.split('.').length).join('-') || 'DEFAULT';
    (extend[sec] ??= {})[key] = sec === 'screens' ? t.resolved.default : `var(${nameMap.get(t.name)})`;
  }
  const tw = `// Generated by design-library. Use: presets: [require('./design-library/exports/tailwind.preset.js')]\nmodule.exports = { theme: { extend: ${JSON.stringify(extend, null, 2)} } };\n`;
  return { 'tokens.css': css, 'tokens.scss': scss, 'tokens.ts': ts, 'tailwind.preset.js': tw };
}

export function componentTokenFiles(componentTokens) {
  const tree = {};
  const css = new Map();
  for (const r of componentTokens) {
    let n = tree; const parts = r.token.split('.');
    for (const p of parts.slice(0, -1)) n = (n[p] ??= {});
    const leafKey = parts[parts.length - 1] + (r.mode ? `@${r.mode}` : '') + (r.breakpoint ? `@${r.breakpoint}` : '');
    n[leafKey] = { $value: r.ref && (r.status === 'aliased' || r.status === 'composite') ? (r.status === 'aliased' ? `{${r.ref}}` : r.value) : r.value, $extensions: { 'design-library': { component: r.component, kit: r.kit, variant: r.variant, state: r.state, prop: r.prop, status: r.status, resolved: r.resolved, ...(r.suggest ? { suggest: r.suggest } : {}), source: `${r.file}:${r.line}` } } };
    if (!r.mode && !r.breakpoint) {
      const nm = '--' + r.token.replace(/\./g, '-');
      const val = r.status === 'aliased' && r.cssRef ? `var(${r.cssRef})` : r.status === 'hardcoded' && r.suggest ? `var(${r.suggest}) /* was ${r.value} */` : r.value;
      css.set(nm, `  ${nm}: ${val};${r.status === 'hardcoded' && !r.suggest ? ' /* hardcoded: needs a semantic token */' : ''}`);
    }
  }
  return {
    json: JSON.stringify(tree, null, 2) + '\n',
    css: `/* Generated by design-library: proposed component tokens (layer 3).\n   Review before adopting: a component token used by one component only is usually unnecessary. */\n:root {\n${[...css.values()].join('\n')}\n}\n`,
  };
}

/* ---- Tokens Studio export: token sets by layer, component, mode and brand, with $themes ---- */
const TS_TYPE = (t) => {
  const c = t.category, col = t.collection;
  if (col === 'color') return 'color';
  return ({ 'typography.fontFamily': 'fontFamilies', 'typography.fontWeight': 'fontWeights', 'typography.fontSize': 'fontSizes', 'typography.lineHeight': 'lineHeights', 'typography.letterSpacing': 'letterSpacing', 'typography.paragraphSpacing': 'paragraphSpacing', 'typography.textCase': 'textCase', 'typography.textDecoration': 'textDecoration', 'typography.composite': 'typography', 'elevation.shadow': 'boxShadow', 'elevation.insetShadow': 'boxShadow', 'border.width': 'borderWidth', 'border.composite': 'border', 'content.asset': 'asset', 'motion.duration': 'duration', 'motion.delay': 'duration' })[c]
    || ({ spacing: 'spacing', sizing: 'sizing', radius: 'borderRadius', opacity: 'opacity' })[col]
    || (['dimension', 'viewport', 'fluid'].includes(t.resolvedType) ? 'dimension' : ['number', 'integer'].includes(t.resolvedType) ? 'number' : 'other');
};
export function buildTokensStudio(model) {
  const list = model.tokens.list.filter((t) => t.category !== 'config.flag');
  const pathOf = new Map(); const used = new Set();
  for (const t of list) { let p = t.group.join('.'); let i = 2; while (used.has(p)) p = `${t.group.join('.')}_${i++}`; used.add(p); pathOf.set(t.name, p); }
  const ref = (s) => String(s).replace(/var\(\s*(--[\w-]+)\s*(?:,[^)]*)?\)/g, (m, n) => (pathOf.has(n) ? `{${pathOf.get(n)}}` : m)).replace(/\{([\w.\-/]+)\}/g, (m, n) => (pathOf.has(n) ? `{${pathOf.get(n)}}` : m)).replace(/\$[\w-]+/g, (m) => (pathOf.has(m) ? `{${pathOf.get(m)}}` : m));
  const sets = {};
  const put = (set, t, value) => { const parts = pathOf.get(t.name).split('.'); let n = (sets[set] ??= {}); for (const p of parts.slice(0, -1)) n = (n[p] && !('value' in n[p]) ? n[p] : (n[p] = {})); n[parts[parts.length - 1]] = { value: ref(value), type: TS_TYPE(t), ...(t.description ? { description: t.description } : {}) }; };
  for (const t of list) {
    const scoped = t.values.some((v) => v.scope !== 'global');
    const base = t.values.find((v) => (v.mode === 'default' || v.mode === 'light') && !v.bp) || (t.resolved.default != null ? { value: t.resolved.default } : null);
    const layer = t.tier === 'component' || scoped ? 'component' : t.tier === 'semantic' ? 'semantic' : 'primitives';
    if (base) put(layer === 'component' ? `component/${(t.group[2] || t.collection)}` : `${layer}/${t.collection}`, t, base.value);
    for (const v of t.values.filter((x) => !x.bp && !['default', 'light'].includes(x.mode))) {
      const set = v.mode.startsWith('kit:') ? `kit/${v.mode.slice(4)}` : (t.brands || []).includes(v.mode) ? `brand/${v.mode}` : `mode/${v.mode}`;
      put(set, t, v.value);
    }
  }
  for (const r of model.foundry?.componentTokens || []) {
    if (r.mode || r.breakpoint) continue;
    const parts = r.token.split('.'); let n = (sets[`component/${parts[0]}`] ??= {});
    for (const p of parts.slice(0, -1)) n = (n[p] && !('value' in n[p]) ? n[p] : (n[p] = {}));
    const v = r.status === 'aliased' && r.ref && pathOf.has(r.ref) ? `{${pathOf.get(r.ref)}}` : ref(r.value);
    n[parts[parts.length - 1]] = { value: v, type: /bg|fg|border|focus-ring|icon/.test(r.alias) ? 'color' : /radius/.test(r.alias) ? 'borderRadius' : /padding|gap|margin/.test(r.alias) ? 'spacing' : /height|width|size/.test(r.alias) ? 'sizing' : /shadow/.test(r.alias) ? 'boxShadow' : /opacity/.test(r.alias) ? 'opacity' : 'other', description: `${r.component} · ${r.variant} · ${r.state} · ${r.prop}` };
  }
  const names = Object.keys(sets);
  const order = ['primitives/', 'semantic/', 'component/', 'mode/', 'brand/', 'kit/'];
  const ordered = names.sort((a, b) => order.findIndex((p) => a.startsWith(p)) - order.findIndex((p) => b.startsWith(p)) || a.localeCompare(b));
  const base = Object.fromEntries(ordered.filter((s) => /^(primitives|semantic|component)\//.test(s)).map((s) => [s, s.startsWith('primitives/') ? 'source' : 'enabled']));
  const theme = (id, name, extra) => ({ id, name, selectedTokenSets: { ...base, ...Object.fromEntries(extra.map((s) => [s, 'enabled'])) } });
  const themes = [theme('default', 'Default', [])];
  for (const s of ordered.filter((x) => /^(mode|brand|kit)\//.test(x))) themes.push(theme(s.replace('/', '-'), s.split('/')[1].replace(/^\w/, (c) => c.toUpperCase()) + (s.startsWith('kit/') ? ' (kit)' : s.startsWith('brand/') ? ' (brand)' : ''), [s]));
  return { ...Object.fromEntries(ordered.map((s) => [s, sets[s]])), $themes: themes, $metadata: { tokenSetOrder: ordered } };
}
