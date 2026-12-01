// Colour science for colour tokens: parse any CSS colour to sRGB, then OKLCH, cusp, warmth and contrast.
// All maths is plain; no dependencies.

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function hslToRgb(h, s, l) { h = ((h % 360) + 360) % 360 / 360; const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; const f = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }; return [f(h + 1 / 3), f(h), f(h - 1 / 3)]; }
export function oklabToLinear(L, a, b) {
  const l_ = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m_ = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s_ = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_, -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_, -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_];
}
function linearToOklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const num = (x, pct = 1) => (String(x).endsWith('%') ? parseFloat(x) / 100 * pct : parseFloat(x));

/** Parse a CSS colour. Returns { r, g, b, a } with r/g/b in 0..1 (sRGB, gamma), or null. */
export function parseColor(input) {
  let s = String(input ?? '').trim().toLowerCase();
  if (!s) return null;
  if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  if (s === 'white') return { r: 1, g: 1, b: 1, a: 1 }; if (s === 'black') return { r: 0, g: 0, b: 0, a: 1 };
  let m = s.match(/^#([0-9a-f]{3,8})$/);
  if (m) { let h = m[1]; if (h.length <= 4) h = [...h].map((c) => c + c).join(''); if (![6, 8].includes(h.length)) return null; const v = (i) => parseInt(h.slice(i, i + 2), 16) / 255; return { r: v(0), g: v(2), b: v(4), a: h.length === 8 ? v(6) : 1 }; }
  if (/^\d+(\.\d+)?(deg)?\s+\d+(\.\d+)?%\s+\d+(\.\d+)?%/.test(s)) s = `hsl(${s})`; // shadcn raw HSL
  m = s.match(/^(rgba?|hsla?|oklch|oklab|hwb|lab|lch)\((.*)\)$/); if (!m) return null;
  const fn = m[1]; const parts = m[2].replace(/,/g, ' ').replace(/\//g, ' / ').split(/\s+/).filter(Boolean);
  const slash = parts.indexOf('/'); const alpha = slash >= 0 ? num(parts[slash + 1]) : parts.length === 4 ? num(parts[3]) : 1; const p = slash >= 0 ? parts.slice(0, slash) : parts.slice(0, 3);
  if (p.some((x) => x === 'none' || /var\(|calc\(/.test(x))) return null;
  if (fn.startsWith('rgb')) return { r: num(p[0], 255) / 255, g: num(p[1], 255) / 255, b: num(p[2], 255) / 255, a: alpha };
  if (fn.startsWith('hsl')) { const [r, g, b] = hslToRgb(parseFloat(p[0]), num(p[1]) / (String(p[1]).endsWith('%') ? 1 : 100), num(p[2]) / (String(p[2]).endsWith('%') ? 1 : 100)); return { r, g, b, a: alpha }; }
  if (fn === 'oklch' || fn === 'oklab') {
    const L = String(p[0]).endsWith('%') ? parseFloat(p[0]) / 100 : +p[0];
    let a, b; if (fn === 'oklch') { const C = num(p[1], 0.4), H = (parseFloat(p[2]) * Math.PI) / 180; a = C * Math.cos(H); b = C * Math.sin(H); } else { a = num(p[1], 0.4); b = num(p[2], 0.4); }
    const [r, g, bl] = oklabToLinear(L, a, b).map((v) => clamp01(toGam(v))); return { r, g, b: bl, a: alpha };
  }
  return null; // hwb / lab / lch: not converted
}

export function toOklch({ r, g, b }) { const [L, a, bb] = linearToOklab([toLin(r), toLin(g), toLin(b)]); const C = Math.sqrt(a * a + bb * bb); let H = (Math.atan2(bb, a) * 180) / Math.PI; if (H < 0) H += 360; return { L, C, H }; }
const inGamut = (L, C, H) => { const h = (H * Math.PI) / 180; return oklabToLinear(L, C * Math.cos(h), C * Math.sin(h)).every((v) => v >= -0.0001 && v <= 1.0001); };
/** The cusp: the lightness and chroma where this hue reaches its maximum chroma inside sRGB. */
const cuspMemo = new Map();
export function cuspOf(H) { const k = Math.round(H * 2) / 2; if (!cuspMemo.has(k)) cuspMemo.set(k, cuspAt(k)); return cuspMemo.get(k); }
function cuspAt(H) {
  let best = { L: 0, C: 0 };
  for (let L = 0.02; L <= 0.99; L += 0.01) { let lo = 0, hi = 0.4; for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (inGamut(L, mid, H)) lo = mid; else hi = mid; } if (lo > best.C) best = { L, C: lo }; }
  return { L: Math.round(best.L * 1000) / 1000, C: Math.round(best.C * 10000) / 10000 };
}
const relLum = ({ r, g, b }) => 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
export const contrastRatio = (x, y) => { const a = relLum(x), b = relLum(y); return Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100; };
export const toHex = ({ r, g, b }) => '#' + [r, g, b].map((v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0')).join('');

const HUE_NAMES = [[0, 'pink'], [15, 'red'], [45, 'orange'], [75, 'amber'], [95, 'yellow'], [120, 'lime'], [145, 'green'], [175, 'teal'], [210, 'cyan'], [240, 'blue'], [270, 'indigo'], [300, 'violet'], [330, 'magenta'], [360, 'pink']];
const hueName = (H) => { for (let i = HUE_NAMES.length - 1; i >= 0; i--) if (H >= HUE_NAMES[i][0]) return HUE_NAMES[i][1]; return 'red'; };

/** Everything the report shows about one colour. */
export function colorMetrics(value) {
  const c = parseColor(value); if (!c) return null;
  const { L, C, H } = toOklch(c);
  const neutral = C < 0.02;
  const cusp = neutral ? null : cuspOf(H);
  // warmth: +1 at orange (~55°), -1 at blue-cyan (~235°); neutral greys are 0
  const warmthScore = neutral ? 0 : Math.round(Math.cos(((H - 55) * Math.PI) / 180) * Math.min(1, C / 0.1) * 100) / 100;
  return {
    hex: toHex(c), alpha: Math.round(c.a * 1000) / 1000,
    oklch: { l: Math.round(L * 1000) / 1000, c: Math.round(C * 10000) / 10000, h: neutral ? null : Math.round(H * 10) / 10 },
    hueName: neutral ? 'neutral' : hueName(H),
    cusp, chromaOfCusp: cusp && cusp.C ? Math.round((C / cusp.C) * 100) : null,
    warmth: { score: warmthScore, label: neutral ? 'neutral' : warmthScore > 0.25 ? 'warm' : warmthScore < -0.25 ? 'cool' : 'balanced' },
    contrast: { white: contrastRatio(c, { r: 1, g: 1, b: 1 }), black: contrastRatio(c, { r: 0, g: 0, b: 0 }) },
    luminance: Math.round(relLum(c) * 1000) / 1000,
  };
}

/** A ramp is a family of colour tokens with numeric steps (blue-50 … blue-950). */
export function analyseRamp(steps) { // steps: [{ name, step, metrics }]
  const s = steps.filter((x) => x.metrics).sort((a, b) => a.step - b.step); if (s.length < 3) return null;
  const Ls = s.map((x) => x.metrics.oklch.l); const dir = Ls[Ls.length - 1] < Ls[0] ? -1 : 1;
  const breaks = []; for (let i = 1; i < s.length; i++) if ((Ls[i] - Ls[i - 1]) * dir < -0.005) breaks.push(s[i].name);
  const hues = s.map((x) => x.metrics.oklch.h).filter((h) => h != null);
  let skew = null; if (hues.length >= 2) { let d = hues[hues.length - 1] - hues[0]; if (d > 180) d -= 360; if (d < -180) d += 360; skew = Math.round(d * 10) / 10; }
  const peak = s.reduce((a, x) => (x.metrics.oklch.c > a.metrics.oklch.c ? x : a), s[0]);
  const lSteps = Ls.slice(1).map((l, i) => Math.abs(l - Ls[i])); const avg = lSteps.reduce((a, b) => a + b, 0) / lSteps.length; const evenness = Math.round((1 - Math.sqrt(lSteps.reduce((a, b) => a + (b - avg) ** 2, 0) / lSteps.length) / (avg || 1)) * 100);
  return { steps: s.map((x) => ({ name: x.name, step: x.step, l: x.metrics.oklch.l, c: x.metrics.oklch.c, h: x.metrics.oklch.h, hex: x.metrics.hex })), monotonic: !breaks.length, breaks, hueSkew: skew, peakChroma: { name: peak.name, c: peak.metrics.oklch.c }, lightnessEvenness: Math.max(0, evenness) };
}
