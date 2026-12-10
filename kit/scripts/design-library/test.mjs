#!/usr/bin/env node
// Self-test: classification, value types, colour maths, scale analysis, parser and save-policy helpers.
// Run: node scripts/design-library/test.mjs   (exit 1 on any failure). Add a row when you add a taxonomy rule.
import { classifyWhy, valueTypeOf, ACCEPTS, collectionOf } from './taxonomy.mjs';
import { colorMetrics, analyseRamp } from './color.mjs';
import { analyseScale } from './scales.mjs';
import { parseCSS } from './parse-css.mjs';
import { parseJsonSafe, diagnostics, fingerprint, applyBaseline, makeBaseline } from './validate.mjs';
import { openCache } from './cache.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sanitizeSvg, iconUsage } from './icons.mjs';
import { mdToHtml } from './docs.mjs';

let fail = 0, pass = 0;
const eq = (label, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) pass++; else { fail++; console.error(`FAIL ${label}\n  got:  ${JSON.stringify(got)}\n  want: ${JSON.stringify(want)}`); } };

// [name, value, expected category]
const CASES = [
  ['--blue-500', '#3b82f6', 'color.palette'], ['--color-primary', 'var(--blue-600)', 'color.action'], ['--color-text-muted', '#71717a', 'color.text'], ['--bg-surface', '#fff', 'color.background'],
  ['--border-subtle', '#e4e4e7', 'color.border'], ['--ring', '#2563eb', 'color.focus'], ['--danger', '#dc2626', 'color.status'], ['--chart-1', '#f97316', 'color.chart'], ['--shadow-color', '#0003', 'color.shadow'],
  ['--gradient-hero', 'linear-gradient(red, blue)', 'color.gradient'], ['--overlay', 'rgb(0 0 0 / .5)', 'color.overlay'],
  // "timing-function" is an easing curve, not a duration
  ['--default-transition-timing-function', 'cubic-bezier(.4, 0, .2, 1)', 'motion.easing'], ['--transition-timing-function', 'ease-in-out', 'motion.easing'], ['--default-transition-duration', '150ms', 'motion.duration'],
  // colour values must never land outside the colour collection, whatever the name says
  ['--motion-accent', '#ff0066', 'color.action'], ['--transition-color', '#123456', 'color.palette'], ['--duration-highlight', '#ffcc00', 'color.action'], ['--spacing-brand', '#e11d48', 'color.action'],
  ['--space-4', '16px', 'spacing.scale'], ['--card-padding', '24px', 'spacing.padding'], ['--padding-x-md', '12px', 'spacing.padding-x'], ['--padding-y-sm', '4px', 'spacing.padding-y'], ['--margin-top-lg', '32px', 'spacing.margin'],
  ['--gap-sm', '8px', 'spacing.gap'], ['--stack-lg', '24px', 'spacing.gap-row'], ['--grid-gutter-width', '1.5rem', 'spacing.gutter'], ['--space-section', '5rem', 'spacing.section'],
  ['--radius-md', '8px', 'radius.scale'], ['--radius-top-left-lg', '12px', 'radius.corner-top-left'], ['--radius-pill', '9999px', 'radius.shape'], ['--radius-card', '12px', 'radius.role'],
  ['--border-width-thin', '1px', 'border.width'], ['--border-style', 'dashed', 'border.style'], ['--icon-md', '20px', 'icon.size'], ['--icon-stroke', '1.5', 'icon.strokeWidth'], ['--icon-style', 'outline', 'icon.style'], ['--icon-gap', '6px', 'icon.gap'], ['--icon-button-size', '36px', 'icon.button'], ['--icon-rotate-duration', '200ms', 'icon.motion'], ['--icon-opacity', '.7', 'icon.effect'], ['--avatar-lg', '48px', 'sizing.avatar'], ['--button-height-md', '40px', 'sizing.control'],
  ['--breakpoint-md', '768px', 'layout.breakpoint'], ['--container-max', '1280px', 'layout.container'], ['--z-modal', '1000', 'layout.zIndex'], ['--aspect-video', '16/9', 'layout.aspect'], ['--grid-columns', '12', 'layout.grid'],
  ['--font-sans', 'Inter, sans-serif', 'typography.fontFamily'], ['--font-size-base', '16px', 'typography.fontSize'], ['--text-display', '3.5rem', 'typography.fontSize'], ['--font-weight-bold', '700', 'typography.fontWeight'],
  ['--leading-tight', '1.2', 'typography.lineHeight'], ['--letter-spacing-tight', '-.01em', 'typography.letterSpacing'], ['--text-transform-label', 'uppercase', 'typography.textCase'],
  ['--shadow-md', '0 4px 6px #0002', 'elevation.shadow'], ['--inset-shadow-sm', 'inset 0 1px #0001', 'elevation.insetShadow'], ['--text-shadow-sm', '0 1px #000', 'elevation.textShadow'],
  ['--opacity-50', '.5', 'opacity.scale'], ['--hover-opacity', '.08', 'opacity.stateLayer'], ['--disabled-opacity', '.38', 'opacity.disabled'], ['--scrim-opacity', '.5', 'opacity.overlay'],
  ['--duration-fast', '150ms', 'motion.duration'], ['--delay-short', '50ms', 'motion.delay'], ['--stagger', '40ms', 'motion.stagger'], ['--ease-out', 'cubic-bezier(0,0,.2,1)', 'motion.easing'], ['--spring-stiffness', '300', 'motion.spring'],
  ['--animation-iteration', 'infinite', 'motion.iteration'], ['--animation-timeline', 'view()', 'motion.timeline'], ['--animate-spin', 'spin 1s linear infinite', 'motion.animation'],
  ['--blur-sm', 'blur(4px)', 'effects.blur'], ['--backdrop-blur-md', '12px', 'effects.backdropBlur'],
  ['--blend-overlay', 'multiply', 'blend.mixBlend'], ['--bg-blend', 'screen', 'blend.backgroundBlend'], ['--isolation', 'isolate', 'blend.isolation'],
  ['--scale-hover', '1.02', 'transform.scale'], ['--type-scale-ratio', '1.25', 'transform.scaleRatio'], ['--rotate-icon', '180deg', 'icon.motion'], ['--rotate-half', '180deg', 'transform.rotate'], ['--lift', '-2px', 'transform.translate'], ['--skew-x', '-6deg', 'transform.skew'],
  ['--scroll-padding-top', '72px', 'scroll.padding'], ['--snap-type', 'x mandatory', 'scroll.snap'], ['--scroll-behavior', 'smooth', 'scroll.behavior'], ['--scrollbar-width', 'thin', 'scroll.scrollbar'], ['--overscroll', 'contain', 'scroll.overscroll'],
  ['--toast-duration', '5000ms', 'time.dismiss'], ['--tooltip-delay', '300ms', 'time.showDelay'], ['--debounce-search', '250ms', 'time.debounce'], ['--session-timeout', '30m', 'time.timeout'], ['--poll-interval', '10s', 'time.interval'],
  ['--focus-ring-width', '3px', 'accessibility.focusRing'], ['--touch-target', '44px', 'accessibility.targetSize'], ['--min-contrast', '4.5', 'accessibility.contrast'], ['--min-font-size', '12px', 'accessibility.textScaling'],
  ['--measure', '65ch', 'accessibility.readability'], ['--reduced-motion-duration', '0ms', 'accessibility.reducedMotion'], ['--color-scheme', 'light dark', 'accessibility.colorScheme'],
  ['--cursor-pointer', 'pointer', 'interaction.cursor'], ['--density-compact', '.75', 'interaction.density'],
  ['--content-separator', '"·"', 'content.string'], ['--icon-chevron', '"›"', 'content.icon'], ['--icon-color', '#333', 'color.icon'], ['--bg-noise', 'url(noise.png)', 'content.asset'], ['--font-features', '"tnum" 1', 'content.fontFeatures'],
  ['$enable-shadows', 'false', 'config.flag'],
];
for (const [n, v, want] of CASES) eq(`classify ${n}: ${v}`, classifyWhy(n, v).category, want);

// a colour value is accepted only by collections that list 'color'
for (const [n, v] of CASES) { const c = classifyWhy(n, v).category; const t = valueTypeOf(v, v, c); if (t === 'color' && !(ACCEPTS[collectionOf(c)] || []).includes('color')) { fail++; console.error(`FAIL colour value in ${c}: ${n}`); } else pass++; }

for (const [v, want] of [['var(--x)', 'reference'], ['{color.blue}', 'reference'], ['#fff', 'color'], ['16px', 'dimension'], ['100dvh', 'viewport'], ['50%', 'percentage'], ['clamp(1rem, 2vw, 2rem)', 'fluid'], ['150ms', 'duration'], ['2s', 'duration'], ['cubic-bezier(0,0,1,1)', 'easing'], ['45deg', 'angle'], ['16/9', 'ratio'], ['12', 'integer'], ['.5', 'number'], ['"x"', 'string'], ['url(a.png)', 'url'], ['smooth', 'keyword'], ['true', 'boolean']])
  eq(`valueType ${v}`, valueTypeOf(v, v, ''), want);

const m = colorMetrics('#2563eb'); eq('oklch L', m.oklch.l, 0.546); eq('hue name', m.hueName, 'blue'); eq('warmth', m.warmth.label, 'cool'); eq('contrast white', m.contrast.white, 5.17);
eq('warm orange', colorMetrics('#f97316').warmth.label, 'warm'); eq('neutral grey', colorMetrics('#71717a').warmth.label, 'neutral'); eq('alpha', colorMetrics('rgb(0 0 0 / .5)').alpha, 0.5);
eq('shadcn raw hsl parses', colorMetrics('222.2 47.4% 11.2%').hex, '#0f172a'); eq('oklch parses', colorMetrics('oklch(1 0 0)').hex, '#ffffff');
const ramp = analyseRamp([50, 100, 200, 300].map((s, i) => ({ name: `b-${s}`, step: s, metrics: colorMetrics(['#eff6ff', '#dbeafe', '#bfdbfe', '#93c5fd'][i]) }))); eq('ramp monotonic', ramp.monotonic, true);
const bad = analyseRamp([50, 100, 200].map((s, i) => ({ name: `b-${s}`, step: s, metrics: colorMetrics(['#eff6ff', '#93c5fd', '#dbeafe'][i]) }))); eq('ramp break', bad.breaks, ['b-200']);

eq('linear scale', analyseScale([4, 8, 12, 16].map((v) => ({ name: 's' + v, value: v + 'px' }))).series, 'linear');
eq('geometric scale', analyseScale([16, 20, 25, 31.25].map((v) => ({ name: 's' + v, value: v + 'px' }))).detail, '× 1.25 (major third)');
eq('fibonacci scale', analyseScale([2, 3, 5, 8, 13].map((v) => ({ name: 's' + v, value: v + 'px' }))).series, 'fibonacci');
eq('grid fit', analyseScale(['4px', '8px', '10px', '16px'].map((v) => ({ name: v, value: v }))).grid4, 75);

eq('css unclosed', parseCSS('.a{color:red').diagnostics.map((d) => d.code), ['css-unclosed-block']);
eq('css stray', parseCSS('.a{}}').diagnostics.map((d) => d.code), ['css-stray-brace']);
eq('json tolerant', parseJsonSafe('{"a": 1, /* c */ }', 't.json'), { a: 1 });
eq('json broken', parseJsonSafe('{"a": }', 't.json'), undefined);
eq('json broken has line', diagnostics.some((d) => d.code === 'json-syntax' && d.line === 1), true);

eq('svg keeps shapes', sanitizeSvg('<svg viewBox="0 0 24 24"><path d="M0 0h24"/></svg>'), '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M0 0h24"/></svg>');
eq('svg drops script', /script|onload|javascript/.test(sanitizeSvg('<svg onload="alert(1)"><script>alert(1)</script><a href="javascript:x"><path d="M0"/></a><use href="https://x/y.svg#a"/></svg>')), false);
eq('svg drops external url', /evil/.test(sanitizeSvg('<svg><rect fill="url(https://evil/x)"/></svg>')), false);
const iu = iconUsage(`import { Plus, ChevronDown as Chev } from 'lucide-react';\nexport function A(){return <><button aria-label="Add"><Plus size={16}/></button><button><Chev className="h-4 w-4 transition-transform group-data-[state=open]:rotate-180"/></button><Button>Save <Plus/></Button></>}`);
eq('icon libs', iu.libs, ['Lucide']); eq('icon sizes', iu.uses.map((u) => u.size), [16, 16, null]); eq('icon motion', iu.uses[1].motion, ['transition-transform', 'group-data-[state=open]:rotate-180']);
eq('icon-only unnamed', iu.buttons.map((b) => [b.iconOnly, b.named]), [[true, true], [true, false], [false, true]]);
// baseline: line numbers and counts do not change a fingerprint; a different token does
eq('fingerprint ignores lines', fingerprint({ code: 'x', file: 'a.css', message: 'a.css:10 has 47 modes' }), fingerprint({ code: 'x', file: 'a.css', message: 'a.css:99 has 52 modes' }));
eq('fingerprint keeps token', fingerprint({ code: 'x', token: '--a', message: 'm' }) === fingerprint({ code: 'x', token: '--b', message: 'm' }), false);
{ const old = [{ code: 'a', severity: 'error', message: 'one' }]; const base = makeBaseline(old); const now = [{ code: 'a', severity: 'error', message: 'one' }, { code: 'b', severity: 'error', message: 'two' }];
  const r = applyBaseline(now, { ...base, source: 'test' }); eq('baseline new count', r.newCount.error, 1); eq('baseline marks', now.map((d) => d.new), [false, true]);
  const r2 = applyBaseline([{ code: 'b', severity: 'error', message: 'two' }], { fingerprints: makeBaseline(now).fingerprints }); eq('baseline fixed', r2.fixed, 1); }
// cache: second open hits, and a corrupt file is ignored
{ const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dlc-')); let calls = 0; const c1 = openCache(dir); eq('cache miss', c1.memo('k', '1', () => { calls++; return { v: 1 }; }), { v: 1 }); c1.save();
  const c2 = openCache(dir); eq('cache hit', c2.memo('k', '1', () => { calls++; return { v: 2 }; }), { v: 1 }); eq('cache calls', calls, 1);
  fs.writeFileSync(path.join(dir, 'scan-cache.json'), '{broken'); const c3 = openCache(dir); eq('corrupt cache ignored', c3.memo('k', '1', () => ({ v: 3 })), { v: 3 });
  const off = openCache(dir, false); eq('cache off', off.memo('k', '1', () => ({ v: 4 })), { v: 4 }); fs.rmSync(dir, { recursive: true, force: true }); }
// markdown headings follow the page: the biggest heading becomes h2 (or the level asked for), and levels never skip
{ const hs = (h) => [...h.matchAll(/<h(\d)>/g)].map((x) => +x[1]);
  eq('md # -> h2', hs(mdToHtml('# A\n## B')), [2, 3]); eq('md ## first -> h2', hs(mdToHtml('## A\n### B\n## C')), [2, 3, 2]);
  eq('md ### only -> h2', hs(mdToHtml('### Do\ntext')), [2]); eq('md under an h2 -> h3', hs(mdToHtml('# A\n## B', 3)), [3, 4]);
  eq('md fenced # ignored', hs(mdToHtml('```\n# not a heading\n```\n### Real')), [2]); }
// CSS reader: "/*" inside a string is not a comment; backslash escapes outside strings don't open strings or blocks
{ const d = (css) => (parseCSS(css).diagnostics || []).map((x) => x.code);
  eq('css /* in a string', d("@source './**/*.{ts,tsx}';\n:root{--a:1px}"), []);
  eq('css real unclosed comment', d(':root{--a:1px}\n/* open'), ['css-unclosed-comment']);
  eq('css escaped selectors', d(".\\@container\\/card{container:x / inline-size}\n.content-\\[\\'\\'\\]{--tw-content:''}\n.a\\:b\\(\\){c:d}"), []);
  eq('css reads past escapes', parseCSS(".x\\'{a:b}\n:root{--z:2px}").map((r) => r.selector || r.name).filter(Boolean).length >= 2, true); }
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
