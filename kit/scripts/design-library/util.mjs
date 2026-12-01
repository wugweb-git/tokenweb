import { splitTop } from './parse-css.mjs';

export const uniq = (a) => [...new Set(a)];
export const kebab = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/[_\s]+/g, '-').toLowerCase();
export const pascal = (s) => s.replace(/(^|[-_\s.]+)([a-zA-Z0-9])/g, (_, __, c) => c.toUpperCase());
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- colour ---------- */
const NAMED = new Set('transparent currentcolor white black red green blue gray grey orange yellow purple pink silver navy teal maroon olive lime aqua fuchsia'.split(' '));
const COLOR_FN = /^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\(.*\))$/i;
export const isRawHsl = (v) => /^\d+(\.\d+)?(deg)?\s+\d+(\.\d+)?%\s+\d+(\.\d+)?%(\s*\/\s*[\d.%]+)?$/.test(String(v).trim());
export function isColor(v) {
  v = String(v ?? '').trim();
  return COLOR_FN.test(v) || NAMED.has(v.toLowerCase());
}
export function toCssColor(v) {
  v = String(v ?? '').trim();
  if (isColor(v)) return v;
  if (isRawHsl(v)) return `hsl(${v})`;
  return null;
}
export const COLOR_LITERAL_RE = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\([^)]*\)/gi;

/* ---------- refs ---------- */
export function refsOf(value, kind) {
  const v = String(value);
  const out = [];
  for (const m of v.matchAll(/var\(\s*(--[\w-]+)/g)) out.push(m[1]);
  if (kind === 'dtcg') for (const m of v.matchAll(/\{([\w.\-/]+)\}/g)) out.push(m[1]);
  if (kind === 'scss-var') for (const m of v.matchAll(/(\$[\w-]+)/g)) out.push(m[1]);
  if (kind === 'less-var') for (const m of v.matchAll(/(@[\w-]+)/g)) out.push(m[1]);
  return uniq(out);
}

/* ---------- media ---------- */
export function widthsFromMedia(m) {
  const px = (num, unit) => (unit === 'px' ? +num : +num * 16);
  let min = null, max = null, mm;
  const re = /(min|max)-width\s*:\s*([\d.]+)(px|em|rem)/gi;
  while ((mm = re.exec(m))) { const v = px(mm[2], mm[3]); if (mm[1].toLowerCase() === 'min') min = Math.max(min ?? 0, v); else max = Math.min(max ?? Infinity, v); }
  const r1 = /width\s*(>=|>)\s*([\d.]+)(px|em|rem)/gi;
  while ((mm = r1.exec(m))) min = Math.max(min ?? 0, px(mm[2], mm[3]));
  const r2 = /width\s*(<=|<)\s*([\d.]+)(px|em|rem)/gi;
  while ((mm = r2.exec(m))) max = Math.min(max ?? Infinity, px(mm[2], mm[3]));
  return { min, max: max === Infinity ? null : max };
}
export function bucketFor(px, bp) {
  if (px == null) return null;
  if (px < bp.tablet) return 'mobile';
  if (px < bp.desktop) return 'tablet';
  return 'desktop';
}
export function bucketsOfMedia(m, bp) {
  const { min, max } = widthsFromMedia(m);
  const out = [];
  if (min != null && max != null) {
    for (const [name, lo, hi] of [['mobile', 0, bp.tablet - 1], ['tablet', bp.tablet, bp.desktop - 1], ['desktop', bp.desktop, 1e9]])
      if (min <= hi && max >= lo) out.push(name);
  } else if (min != null) {
    out.push(bucketFor(min, bp));
    if (min < bp.tablet) out.push('tablet', 'desktop'); else if (min < bp.desktop) out.push('desktop');
  } else if (max != null) {
    out.push(bucketFor(max, bp));
    if (max >= bp.desktop) out.push('tablet', 'mobile'); else if (max >= bp.tablet) out.push('mobile');
  }
  return uniq(out);
}
export function mediaFeatures(media = []) {
  const s = media.join(' ').toLowerCase();
  return {
    dark: /prefers-color-scheme\s*:\s*dark/.test(s),
    reducedMotion: /prefers-reduced-motion\s*:\s*reduce/.test(s),
    highContrast: /prefers-contrast\s*:\s*(more|high)|forced-colors\s*:\s*active/.test(s),
    touch: /(hover\s*:\s*none|pointer\s*:\s*coarse|any-pointer\s*:\s*coarse)/.test(s),
    pointer: /(hover\s*:\s*hover|pointer\s*:\s*fine)/.test(s),
    pwa: /display-mode\s*:\s*(standalone|fullscreen|minimal-ui|window-controls-overlay)/.test(s),
    print: /\bprint\b/.test(s),
    landscape: /orientation\s*:\s*landscape/.test(s),
    portrait: /orientation\s*:\s*portrait/.test(s),
  };
}

/* ---------- scope / mode ---------- */
export function isGlobalScope(sel) {
  const rest = sel
    .replace(/:root|:host|\bhtml\b|\bbody\b|\*/g, '')
    .replace(/\[data-(theme|mode|color-scheme|density|brand|contrast|surface|app|kit|area|portal)[^\]]*\]/g, '')
    .replace(/\.(dark|light|theme-[\w-]+|brand-[\w-]+|dark-mode|light-mode|(?:admin|user|customer|dashboard)(?:-(?:theme|ui|app|kit))?)\b/g, '')
    .replace(/[\s>+~,]/g, '');
  return rest === '';
}
export function modeOf(sel, media = []) {
  let m = sel.match(/data-(?:theme|mode|color-scheme|brand)\s*=\s*["']?([\w-]+)/);
  if (m) return m[1];
  m = sel.match(/\.(?:theme|brand)-([\w-]+)/);
  if (m) return m[1];
  if (/\.(dark|dark-mode)\b/.test(sel)) return 'dark';
  if (/\.(light|light-mode)\b/.test(sel)) return 'light';
  const f = mediaFeatures(media);
  if (f.dark) return 'dark';
  if (f.highContrast) return 'high-contrast';
  return 'default';
}

/* ---------- categorisation ---------- */
const NAME_RULES = [
  ['shadow', /shadow|elevation/],
  ['radius', /radius|rounded|corner/],
  ['zIndex', /(^|-)z(-?index)?(-|$)/],
  ['opacity', /opacity|alpha/],
  ['motion.duration', /duration|delay|(^|-)speed(-|$)/],
  ['motion.easing', /(^|-)ease|easing|curve|bezier/],
  ['motion.transition', /transition/],
  ['motion.animation', /animation|keyframe|motion/],
  ['typography.fontSize', /font-?size|text-size|(^|-)fs(-|$)|^text-(xs|sm|base|md|lg|xl|[2-9]xl|\d)|^(h[1-6]|display|heading|title|body|caption)(-(size|\d|xs|sm|md|lg|xl))?$/],
  ['typography.fontWeight', /weight/],
  ['typography.lineHeight', /line-?height|leading/],
  ['typography.letterSpacing', /letter-?spacing|tracking/],
  ['typography.fontFamily', /font-?family|^font(-|$)|typeface|(^|-)family/],
  ['breakpoint', /breakpoint|(^|-)screens?(-|$)|^bp-/],
  ['layout.grid', /(^|-)(grid|columns?|cols|gutter)(-|$)/],
  ['layout.container', /container|content-width|max-width|measure/],
  ['aspectRatio', /aspect|ratio/],
  ['effect.blur', /blur|backdrop/],
  ['effect.gradient', /gradient/],
  ['focusRing', /focus|(^|-)ring(-|$)|outline/],
  ['iconSize', /(^|-)icon(-|$)/],
  ['density', /density/],
  ['cursor', /cursor/],
  ['border', /^border|-border(-width|-style)?$|stroke/],
  ['spacing', /space|spacing|gap|padding|margin|gutter|inset/],
  ['size', /size|width|height|container|sizing/],
];
const ROLE_RE = /(^|-)(primary|secondary|tertiary|accent|neutral|gr[ae]y|success|warning|danger|error|destructive|info|background|foreground|surface|muted|card|popover|border|ring|input|overlay|brand|fg|bg|text|link|focus)(-|$)/;

export function categorize(display, value) {
  const name = display.toLowerCase();
  const v = String(value ?? '').trim();
  if (isColor(v)) return 'color';
  for (const [cat, re] of NAME_RULES) if (re.test(name)) return cat;
  if (/color|colour|palette|fill/.test(name)) return 'color';
  if (isRawHsl(v) && ROLE_RE.test(name)) return 'color';
  if (/^(repeating-)?(linear|radial|conic)-gradient\(/.test(v)) return 'effect.gradient';
  if (/^\d+(\.\d+)?\s*\/\s*\d+(\.\d+)?$/.test(v)) return 'aspectRatio';
  if (/^blur\(/.test(v)) return 'effect.blur';
  if (/^[\d.]+m?s$/.test(v)) return 'motion.duration';
  if (/cubic-bezier|steps\(|^(ease|linear)/.test(v)) return 'motion.easing';
  if (/^-?[\d.]+(px|rem|em|%|vh|vw|dvh|ch)$|^(clamp|calc|min|max)\(/.test(v)) return 'size';
  if (ROLE_RE.test(name) && /var\(/.test(v)) return 'color';
  return 'other';
}
const CAT_PREFIXES = new Set(['grid', 'icon', 'aspect', 'blur', 'gradient', 'focus', 'density', 'cursor', 'container', 'color', 'colour', 'colors', 'colours', 'font', 'fonts', 'text', 'space', 'spacing', 'radius', 'rounded', 'shadow', 'duration', 'ease', 'easing', 'z', 'zindex', 'motion', 'breakpoint', 'screen', 'screens', 'border', 'size', 'leading', 'tracking', 'weight', 'family', 'opacity', 'transition', 'animation']);
const SECTION_WORDS = new Set(['colors', 'borderradius', 'boxshadow', 'fontsize', 'fontfamily', 'fontweight', 'lineheight', 'letterspacing', 'transitionduration', 'transitiontimingfunction', 'zindex', 'opacity', 'spacing', 'screens', 'animation', 'bordewidth', 'maxwidth', 'width', 'height']);
export function groupPath(display, category, dotted) {
  let parts = display.split(dotted ? /[./]/ : /[-./_]/).filter(Boolean).map((p) => p.trim());
  if (parts.length > 1 && /^(theme|tokens|module)$/i.test(parts[0])) parts = parts.slice(1);
  if (parts.length > 1 && SECTION_WORDS.has(parts[0].toLowerCase())) parts = parts.slice(1);
  else if (parts.length > 1 && CAT_PREFIXES.has(parts[0].toLowerCase())) parts = parts.slice(1);
  if (category.startsWith('typography') && parts.length > 1 && /^(size|weight|family|height|spacing)$/i.test(parts[0])) parts = parts.slice(1);
  if (!parts.length) parts = ['default'];
  return [...category.split('.'), ...parts];
}

export function parseTransition(value) {
  return splitTop(value).map((seg) => {
    const parts = seg.split(/\s+(?![^(]*\))/);
    const o = { property: null, duration: null, easing: null, delay: null };
    for (const p of parts) {
      if (/^-?[\d.]+m?s$/.test(p)) { if (!o.duration) o.duration = p; else o.delay = p; }
      else if (/^(ease|ease-in|ease-out|ease-in-out|linear|step-start|step-end)$|^cubic-bezier|^steps|^var\(/.test(p)) o.easing = o.easing ?? p;
      else if (!o.property) o.property = p;
    }
    return o;
  });
}

export function extractBalanced(src, openIdx, open = '{', close = '}') {
  let d = 0, quote = null;
  for (let i = openIdx; i < src.length; i++) {
    const c = src[i];
    if (quote) { if (c === quote && src[i - 1] !== '\\') quote = null; continue; }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === open) d++;
    if (c === close) { d--; if (d === 0) return src.slice(openIdx, i + 1); }
  }
  return null;
}
export const lineOf = (src, idx) => src.slice(0, idx).split('\n').length;
