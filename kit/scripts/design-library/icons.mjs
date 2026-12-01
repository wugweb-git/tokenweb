// Icons: libraries in use, SVG files and sprites (sanitised for display), icon usage in components,
// icon buttons (slots, icon-only variants, accessible names) and icon motion / effects in CSS and Tailwind.
import { report } from './validate.mjs';

export const ICON_LIBS = {
  'lucide-react': 'Lucide', 'lucide-vue-next': 'Lucide', 'lucide-svelte': 'Lucide', '@lucide/svelte': 'Lucide', 'lucide': 'Lucide',
  '@heroicons/react': 'Heroicons', '@heroicons/vue': 'Heroicons', '@phosphor-icons/react': 'Phosphor', 'phosphor-react': 'Phosphor', '@phosphor-icons/vue': 'Phosphor',
  '@tabler/icons-react': 'Tabler', '@tabler/icons-vue': 'Tabler', '@radix-ui/react-icons': 'Radix Icons', 'react-icons': 'react-icons', '@mui/icons-material': 'Material Icons',
  '@fortawesome/react-fontawesome': 'Font Awesome', '@fortawesome/free-solid-svg-icons': 'Font Awesome', '@fortawesome/free-regular-svg-icons': 'Font Awesome', '@iconify/react': 'Iconify', '@iconify/vue': 'Iconify',
  'react-feather': 'Feather', 'feather-icons': 'Feather', 'bootstrap-icons': 'Bootstrap Icons', 'react-bootstrap-icons': 'Bootstrap Icons', 'remixicon': 'Remix Icon', '@remixicon/react': 'Remix Icon',
  'material-symbols': 'Material Symbols', '@material-symbols/svg-400': 'Material Symbols', 'iconoir-react': 'Iconoir', '@carbon/icons-react': 'Carbon', 'ionicons': 'Ionicons', '@primer/octicons-react': 'Octicons', 'unplugin-icons': 'Iconify', '~icons': 'Iconify',
};
const libOf = (src) => { if (ICON_LIBS[src]) return ICON_LIBS[src]; for (const k of Object.keys(ICON_LIBS)) if (src.startsWith(k + '/')) return ICON_LIBS[k]; if (/(^|\/)icons?(\/|$)|\.svg(\?react|\?component)?$/.test(src)) return 'Local icons'; return null; };

/* ---- SVG sanitiser: allowlist of shape elements and presentation attributes only ---- */
const TAGS = new Set(['svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon', 'defs', 'clippath', 'mask', 'lineargradient', 'radialgradient', 'stop', 'symbol', 'use', 'title']);
const ATTRS = new Set(['viewbox', 'width', 'height', 'd', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'points', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray', 'fill-rule', 'clip-rule', 'transform', 'opacity', 'fill-opacity', 'stroke-opacity', 'id', 'offset', 'stop-color', 'stop-opacity', 'gradientunits', 'gradienttransform', 'clip-path', 'mask', 'href', 'xlink:href', 'vector-effect']);
export function sanitizeSvg(src, maxLen = 20000) {
  const s = String(src).replace(/<!--[\s\S]*?-->/g, '').replace(/<\?xml[^>]*>|<!DOCTYPE[^>]*>/gi, '').replace(/<(script|style|foreignObject)[\s\S]*?<\/\1>/gi, '');
  let out = ''; const stack = [];
  for (const m of s.matchAll(/<(\/?)([a-zA-Z][\w:-]*)([^>]*?)(\/?)>/g)) {
    const [, close, rawTag, attrs, self] = m; const tag = rawTag.toLowerCase(); if (!TAGS.has(tag)) continue;
    if (close) { if (stack[stack.length - 1] === tag) { stack.pop(); out += `</${rawTag}>`; } continue; }
    const keep = [];
    for (const a of attrs.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) {
      const name = a[1].toLowerCase(); const val = a[3] ?? a[4] ?? '';
      if (!ATTRS.has(name) || /^on/i.test(name)) continue;
      if (/javascript:|data:|expression\(|<|>/i.test(val)) continue;
      if (/url\(/i.test(val) && !/^url\(#[\w-]+\)$/.test(val.trim())) continue;
      if ((name === 'href' || name === 'xlink:href') && !/^#[\w-]+$/.test(val)) continue;
      keep.push(`${a[1]}="${val.replace(/"/g, '&quot;')}"`);
    }
    if (tag === 'svg') keep.push('aria-hidden="true"', 'focusable="false"');
    out += `<${rawTag}${keep.length ? ' ' + keep.join(' ') : ''}${self ? '/' : ''}>`;
    if (!self) stack.push(tag);
    if (out.length > maxLen) return null;
  }
  while (stack.length) out += `</${stack.pop()}>`;
  return /^<svg/i.test(out) ? out : null;
}
const attr = (s, n) => (s.match(new RegExp(`\\b${n}\\s*=\\s*["']([^"']*)["']`, 'i')) || [])[1];

/* ---- SVG files and sprites ---- */
export function scanSvgFiles(files, txt, memo = (f, fn) => fn()) {
  const out = [];
  for (const f of files.filter((x) => x.ext === '.svg')) {
    if (out.length >= 800) break;
    const t = txt(f); if (t.length > 60000) continue;
    const cached = memo(f, () => { const before = out.length; scanOne(f, t, out); return out.splice(before); });
    out.push(...cached);
  }
  return out;
}
function scanOne(f, t, out) {
  {
    const symbols = [...t.matchAll(/<symbol\b([^>]*)>([\s\S]*?)<\/symbol>/g)];
    const add = (name, body, root) => {
      const vb = attr(root, 'viewBox') || (attr(root, 'width') && attr(root, 'height') ? `0 0 ${attr(root, 'width')} ${attr(root, 'height')}` : null);
      const svg = sanitizeSvg(body.startsWith('<svg') ? body : `<svg viewBox="${vb || '0 0 24 24'}" xmlns="http://www.w3.org/2000/svg"${/stroke=/.test(root) ? ` stroke="${attr(root, 'stroke')}"` : ''}${/fill=/.test(root) ? ` fill="${attr(root, 'fill')}"` : ''}${attr(root, 'stroke-width') ? ` stroke-width="${attr(root, 'stroke-width')}"` : ''}>${body}</svg>`);
      const sw = attr(body, 'stroke-width') || attr(root, 'stroke-width');
      const stroke = /stroke="(?!none)/.test(body) || /stroke="(?!none)/.test(root);
      const fills = [...body.matchAll(/(?:fill|stroke)="(#[0-9a-f]{3,8}|rgb[^"]*)"/gi)].map((x) => x[1].toLowerCase());
      out.push({ name, file: f.rel, viewBox: vb, size: vb ? vb.split(/\s+/).slice(2).join('×') : null, style: stroke && !/fill="(?!none)/.test(body.replace(/fill="currentColor"/g, '')) ? 'outline' : fills.length > 1 ? 'multicolour' : 'filled', strokeWidth: sw || null,
        themeable: /currentColor/i.test(body + root) || !fills.length, hardcodedColours: [...new Set(fills)].slice(0, 4), elements: (body.match(/<(path|circle|rect|line|polyline|polygon|ellipse)\b/g) || []).length, svg, sprite: !!symbols.length, bytes: body.length });
      if (!svg) report('warning', 'icon-unsafe', `${f.rel}${name ? ' #' + name : ''} could not be shown safely and was skipped.`, { file: f.rel });
    };
    if (symbols.length) for (const s of symbols) add(attr(s[1], 'id') || 'symbol', s[2], s[1]);
    else { const root = (t.match(/<svg\b[^>]*>/) || [''])[0]; if (root) add(f.base.replace(/\.svg$/, ''), t.slice(t.indexOf(root)), root); }
  }
}

/* ---- icon usage inside one component source ---- */
const TW_PX = (c) => { const m = c.match(/^(?:size|h|w)-(\d+(?:\.\d+)?)$/); return m ? +m[1] * 4 : (c.match(/^(?:size|h|w)-\[(\d+)px\]$/) || [])[1] ? +c.match(/\[(\d+)px\]/)[1] : null; };
export function iconUsage(text) {
  const imports = new Map(); // local name -> library
  for (const m of text.matchAll(/import\s+(?:(\w+)\s*,?\s*)?(?:\{([^}]*)\})?\s*from\s*["']([^"']+)["']/g)) {
    const lib = libOf(m[3]); if (!lib) continue;
    if (m[1]) imports.set(m[1], { lib, icon: m[1], src: m[3] });
    for (const p of (m[2] || '').split(',')) { const [a, b] = p.trim().split(/\s+as\s+/); if (/^[A-Z]/.test(b || a)) imports.set((b || a).trim(), { lib, icon: a.trim(), src: m[3] }); }
  }
  const uses = [];
  const tagRe = /<([A-Z][\w.]*|svg)\b([^>]*?)\/?>/g;
  for (const m of text.matchAll(tagRe)) {
    const name = m[1]; const props = m[2];
    const imp = imports.get(name.split('.')[0]) || (/Icon$|^Icon/.test(name) && name !== 'Icon' ? { lib: 'Local icons', icon: name } : name === 'Icon' ? { lib: 'Icon component', icon: (props.match(/name=\{?["']([\w-]+)/) || [])[1] || 'icon' } : name === 'svg' ? { lib: 'Inline SVG', icon: 'svg' } : null);
    if (!imp) continue;
    const cls = (props.match(/class(?:Name)?=\{?["'`]([^"'`]*)["'`]/) || [])[1] || '';
    const classes = cls.split(/\s+/).filter(Boolean);
    const sizeAttr = (props.match(/\bsize=\{?["']?(\d+)/) || [])[1];
    const twSize = classes.map((c) => TW_PX(c.split(':').pop())).find((x) => x != null);
    uses.push({
      lib: imp.lib, icon: imp.icon, line: text.slice(0, m.index).split('\n').length,
      size: sizeAttr ? +sizeAttr : twSize ?? null, strokeWidth: (props.match(/strokeWidth=\{?["']?([\d.]+)/) || [])[1] || null,
      colour: classes.filter((c) => /(^|:)(text|fill|stroke)-/.test(c)).slice(0, 3),
      motion: classes.filter((c) => /(^|:)(animate-|transition|duration-|ease-|rotate-|-?rotate-|translate-|-?translate-|scale-|group-hover:|group-data-|peer-|motion-)/.test(c)).slice(0, 6),
      effects: classes.filter((c) => /(^|:)(opacity-|drop-shadow|blur|brightness|hover:)/.test(c)).slice(0, 4),
      ariaHidden: /aria-hidden/.test(props), label: /aria-label|<title|title=/.test(props),
    });
  }
  // icon buttons: a button whose only content is an icon needs an accessible name
  const buttons = [];
  for (const m of text.matchAll(/<(button|Button|IconButton|[A-Z]\w*Button)\b([^>]*)>([\s\S]*?)<\/\1>/g)) {
    const inner = m[3]; const hasIcon = [...imports.keys()].some((n) => new RegExp(`<${n}\\b`).test(inner)) || /<svg\b|<\w*Icon\b|<Icon\b/.test(inner);
    if (!hasIcon) continue;
    const text_ = inner.replace(/<[^>]+>/g, ' ').replace(/\{[^}]*\}/g, (x) => (/children|label|title|text|t\(/.test(x) ? ' x ' : ' ')).trim();
    const named = /aria-label|aria-labelledby|title=/.test(m[2]) || /sr-only|visually-hidden|VisuallyHidden/.test(inner) || !!text_;
    const iconOnly = !text_;
    buttons.push({ tag: m[1], line: text.slice(0, m.index).split('\n').length, iconOnly, named, position: /^\s*<(svg|\w*Icon|[A-Z]\w*)\b/.test(inner) ? (iconOnly ? 'only' : 'leading') : 'trailing' });
  }
  const slotProps = [...new Set([...text.matchAll(/\b(icon|leftIcon|rightIcon|startIcon|endIcon|leadingIcon|trailingIcon|prefixIcon|suffixIcon|iconLeft|iconRight|iconOnly|loadingIcon)\??\s*[:=]/g)].map((x) => x[1]))];
  return { libs: [...new Set([...imports.values()].map((v) => v.lib))], uses, buttons, slotProps };
}

/* ---- icon motion and effects in CSS ---- */
const ICON_SEL = /(^|[\s>+~(,.#[])(svg|icon|lucide|chevron|caret|arrow|spinner|loader|glyph|\[data-icon|\[data-slot=["']?icon)/i;
const MOTION_PROP = /^(transform|rotate|scale|translate|transition[\w-]*|animation[\w-]*)$/;
const EFFECT_PROP = /^(opacity|filter|color|fill|stroke|stroke-width|drop-shadow)$/;
export function iconCss(rules, refsOf, tokens, resolveAny) {
  const out = [];
  for (const r of rules) {
    const sel = r.selector; if (!ICON_SEL.test(sel)) continue;
    for (const d of r.decls) {
      const kind = MOTION_PROP.test(d.prop) ? 'motion' : EFFECT_PROP.test(d.prop) ? 'effect' : d.prop === 'width' || d.prop === 'height' || d.prop === 'inline-size' ? 'size' : null; if (!kind) continue;
      const tk = refsOf(d.value, 'css-var').filter((x) => tokens.has(x));
      const trigger = (sel.match(/:(hover|focus-visible|active|disabled)|\[data-state=["']?(open|closed|checked)["']?\]|\[aria-expanded=["']?true["']?\]|\.(is-)?(open|active|loading)/) || [])[0] || null;
      out.push({ selector: sel, prop: d.prop, value: d.value, kind, trigger, tokens: tk, resolved: tk.length ? resolveAny(d.value) : undefined, file: r.file, line: d.line, reduced: r.media.some((m) => /reduced-motion/.test(m)) || undefined });
      if (out.length >= 400) return out;
    }
  }
  return out;
}
