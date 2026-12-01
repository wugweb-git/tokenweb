// Numeric scale analysis: what series a group of tokens follows (linear, geometric, Fibonacci…),
// its ratio or step, named musical ratios, and how well it fits a 4 px / 8 px grid.

const NAMED_RATIOS = [[1.067, 'minor second'], [1.125, 'major second'], [1.2, 'minor third'], [1.25, 'major third'], [1.333, 'perfect fourth'], [1.414, 'augmented fourth'], [1.5, 'perfect fifth'], [1.6, 'minor sixth'], [1.618, 'golden ratio'], [1.667, 'major sixth'], [2, 'octave']];
export const toPx = (v) => { const m = String(v ?? '').trim().match(/^(-?\d*\.?\d+)(px|rem|em)?$/); return m ? +m[1] * (m[2] === 'rem' || m[2] === 'em' ? 16 : 1) : null; };
export const toMs = (v) => { const m = String(v ?? '').trim().match(/^(-?\d*\.?\d+)(ms|s)$/); return m ? +m[1] * (m[2] === 's' ? 1000 : 1) : null; };

export function analyseScale(items, unit = 'px') { // items: [{ name, value }]
  const conv = unit === 'ms' ? toMs : unit === 'num' ? (v) => (/^-?\d*\.?\d+$/.test(String(v).trim()) ? +v : null) : toPx;
  const pts = items.map((x) => ({ ...x, n: conv(x.value) })).filter((x) => x.n != null && x.n > 0).sort((a, b) => a.n - b.n);
  const uniqVals = [...new Set(pts.map((x) => x.n))];
  if (uniqVals.length < 3) return null;
  const diffs = uniqVals.slice(1).map((v, i) => v - uniqVals[i]); const ratios = uniqVals.slice(1).map((v, i) => v / uniqVals[i]);
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length; const cv = (a) => { const m = mean(a); return m ? Math.sqrt(mean(a.map((x) => (x - m) ** 2))) / m : 0; };
  const fib = uniqVals.slice(2).every((v, i) => Math.abs(v - (uniqVals[i] + uniqVals[i + 1])) <= Math.max(1, v * 0.06));
  let series = 'irregular', detail = '';
  if (cv(diffs) < 0.08) { series = 'linear'; detail = `+${round(mean(diffs))}${unit === 'num' ? '' : unit} per step`; }
  else if (fib) { series = 'fibonacci'; detail = 'each step is the sum of the two before'; }
  else if (cv(ratios) < 0.06) { const r = mean(ratios); const named = NAMED_RATIOS.reduce((a, x) => (Math.abs(x[0] - r) < Math.abs(a[0] - r) ? x : a)); series = 'geometric'; detail = `× ${round(r, 3)}${Math.abs(named[0] - r) < 0.02 ? ` (${named[1]})` : ''}`; }
  else if (cv(ratios.slice(-Math.ceil(ratios.length / 2))) < 0.08 && cv(diffs.slice(0, Math.ceil(diffs.length / 2))) < 0.15) { series = 'hybrid'; detail = 'linear at the small end, geometric at the large end'; }
  const on4 = unit === 'px' ? Math.round((pts.filter((x) => Math.abs(x.n / 4 - Math.round(x.n / 4)) < 0.01).length / pts.length) * 100) : null;
  const on8 = unit === 'px' ? Math.round((pts.filter((x) => Math.abs(x.n / 8 - Math.round(x.n / 8)) < 0.01).length / pts.length) * 100) : null;
  const offGrid = unit === 'px' ? pts.filter((x) => Math.abs(x.n / 4 - Math.round(x.n / 4)) >= 0.01).map((x) => x.name) : [];
  return { series, detail, unit, values: pts.map((x) => ({ name: x.name, value: x.value, n: round(x.n) })), min: uniqVals[0], max: uniqVals[uniqVals.length - 1], steps: uniqVals.length, ratio: round(mean(ratios), 3), step: round(mean(diffs)), grid4: on4, grid8: on8, offGrid, duplicates: pts.length - uniqVals.length };
}
const round = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;
