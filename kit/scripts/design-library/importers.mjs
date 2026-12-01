// Importers for design data that already exists in a repo, besides CSS / SCSS / Less / Tailwind / DTCG:
//   Tokens Studio (Figma Tokens) JSON · Figma variables REST export · YAML token files ·
//   Android res/values XML · iOS .colorset · Storybook MDX docs and story argTypes · design-guide markdown.
// Each importer returns plain records; core.mjs turns them into tokens / docs. None of them throws:
// a broken file becomes a diagnostic and is skipped.
import { report, parseJsonSafe } from './validate.mjs';

/* ---------- YAML (the subset token files use: nested maps, scalars, comments) ---------- */
export function parseYaml(text, file) {
  const root = {}; const stack = [{ indent: -1, obj: root }];
  const lines = text.replace(/\r/g, '').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]; if (!raw.trim() || /^\s*#/.test(raw) || /^\s*---\s*$/.test(raw)) continue;
    if (/^\s*-\s/.test(raw)) continue; // lists are not used for token values
    if (/\t/.test(raw.match(/^\s*/)[0])) { report('error', 'yaml-syntax', `${file}:${i + 1} uses a tab for indentation.`, { file, line: i + 1 }); return undefined; }
    const m = raw.match(/^(\s*)(["']?)([^:"']+?)\2\s*:\s*(.*?)\s*$/);
    if (!m) { report('error', 'yaml-syntax', `${file}:${i + 1} could not be read: ${raw.trim().slice(0, 60)}`, { file, line: i + 1 }); return undefined; }
    const indent = m[1].length; const key = m[3].trim(); let val = m[4].replace(/\s+#.*$/, '');
    while (stack.length > 1 && stack[stack.length - 1].indent >= indent) stack.pop();
    const parent = stack[stack.length - 1].obj;
    if (val === '' || val === '|' || val === '>') { parent[key] = {}; stack.push({ indent, obj: parent[key] }); continue; }
    if (/^["'].*["']$/.test(val)) val = val.slice(1, -1);
    else if (/^-?\d+(\.\d+)?$/.test(val)) val = +val;
    else if (/^(true|false)$/.test(val)) val = val === 'true';
    parent[key] = val;
  }
  return root;
}

/* ---------- Tokens Studio ---------- */
export const TOKENS_STUDIO_TYPES = {
  color: 'color.palette', spacing: 'spacing.scale', sizing: 'sizing.size', dimension: null, borderRadius: 'radius.scale', borderWidth: 'border.width', border: 'border.composite',
  opacity: 'opacity.scale', fontFamilies: 'typography.fontFamily', fontWeights: 'typography.fontWeight', fontSizes: 'typography.fontSize', lineHeights: 'typography.lineHeight',
  letterSpacing: 'typography.letterSpacing', paragraphSpacing: 'typography.paragraphSpacing', textCase: 'typography.textCase', textDecoration: 'typography.textDecoration',
  boxShadow: 'elevation.shadow', typography: 'typography.composite', asset: 'content.asset', composition: null, other: null,
};
export const isTokensStudio = (j) => j && typeof j === 'object' && ('$themes' in j || '$metadata' in j || Object.values(j).some((set) => set && typeof set === 'object' && Object.values(set).some((g) => g && typeof g === 'object' && 'value' in g && 'type' in g && g.type in TOKENS_STUDIO_TYPES)));
// Set name -> mode: sets named dark / light / brand-x / theme-x become that mode, everything else is the default.
export function tokensStudioSets(j) {
  const order = j.$metadata?.tokenSetOrder || Object.keys(j).filter((k) => !k.startsWith('$'));
  const themes = Array.isArray(j.$themes) ? j.$themes : [];
  return order.filter((k) => j[k] && typeof j[k] === 'object').map((set) => {
    const last = set.split('/').pop().toLowerCase();
    let mode = /^(dark|light|high-contrast|dim)$/.test(last) ? last : /dark/.test(last) ? 'dark' : /^(brand|theme)[-_]?/.test(last) ? last.replace(/^(brand|theme)[-_]?/, '') : null;
    if (!mode) { const only = themes.filter((t) => t.selectedTokenSets?.[set] === 'enabled'); if (only.length === 1 && themes.length > 1 && !themes.every((t) => t.selectedTokenSets?.[set] === 'enabled')) mode = String(only[0].name).toLowerCase(); }
    return { set, mode: mode || 'default', data: j[set] };
  });
}

/* ---------- Figma variables (REST API /v1/files/:key/variables/local) ---------- */
const FIGMA_DIM_SCOPES = new Set(['CORNER_RADIUS', 'WIDTH_HEIGHT', 'GAP', 'STROKE_FLOAT', 'FONT_SIZE', 'LETTER_SPACING', 'PARAGRAPH_SPACING', 'PARAGRAPH_INDENT', 'EFFECT_FLOAT']);
const figmaColor = (c) => { const h = (x) => Math.round(x * 255).toString(16).padStart(2, '0'); return c.a == null || c.a === 1 ? `#${h(c.r)}${h(c.g)}${h(c.b)}` : `rgb(${Math.round(c.r * 255)} ${Math.round(c.g * 255)} ${Math.round(c.b * 255)} / ${Math.round(c.a * 1000) / 1000})`; };
export const isFigmaVariables = (j) => !!(j && (j.meta?.variables || (j.variables && j.variableCollections)));
export function importFigmaVariables(j, file) {
  const vars = j.meta?.variables || j.variables; const cols = j.meta?.variableCollections || j.variableCollections;
  const out = [];
  const nameOf = (v) => { const c = cols[v.variableCollectionId]; return `${(c?.name || 'figma').toLowerCase().replace(/\s+/g, '-')}.${v.name.replace(/\s+/g, '-').replace(/\//g, '.')}`; };
  for (const v of Object.values(vars || {})) {
    const col = cols?.[v.variableCollectionId]; if (!col) { report('warning', 'figma-structure', `${file}: variable ${v.name} has no collection.`, { file }); continue; }
    for (const [modeId, val] of Object.entries(v.valuesByMode || {})) {
      const modeName = modeId === col.defaultModeId ? 'default' : String(col.modes?.find((m) => m.modeId === modeId)?.name || modeId).toLowerCase();
      let value;
      if (val && typeof val === 'object' && val.type === 'VARIABLE_ALIAS') { const target = vars[val.id]; value = target ? `{${nameOf(target)}}` : ''; if (!target) report('error', 'missing-reference', `${file}: ${v.name} aliases a variable that is not in the export.`, { file, token: v.name }); }
      else if (v.resolvedType === 'COLOR') value = figmaColor(val);
      else if (v.resolvedType === 'FLOAT') value = (v.scopes || []).some((s) => FIGMA_DIM_SCOPES.has(s)) ? `${val}px` : String(val);
      else if (v.resolvedType === 'STRING') value = `"${val}"`;
      else value = String(val);
      out.push({ name: nameOf(v), value, mode: modeName, type: v.resolvedType === 'COLOR' ? 'color' : null, description: v.description || null, file });
    }
  }
  return out;
}

/* ---------- Android res/values ---------- */
export function importAndroid(text, file) {
  const out = []; const night = /values-night/.test(file);
  const mode = night ? 'dark' : 'default';
  const dp = (v) => v.replace(/^(-?[\d.]+)(dp|dip|sp)$/, '$1px');
  for (const m of text.matchAll(/<(color|dimen|integer|fraction)\s+name="([\w.]+)"\s*>([^<]+)<\/\1>/g)) {
    const [, kind, name, raw] = m; let value = raw.trim();
    if (value.startsWith('@')) value = `{android.${value.slice(1).replace('/', '.')}}`;
    else if (kind === 'color' && /^#[0-9a-f]{8}$/i.test(value)) value = '#' + value.slice(3) + value.slice(1, 3); // #AARRGGBB -> #RRGGBBAA
    else if (kind === 'dimen') value = dp(value);
    out.push({ name: `android.${kind}.${name}`, value, mode, type: kind === 'color' ? 'color' : null, file, line: text.slice(0, m.index).split('\n').length });
  }
  return out;
}

/* ---------- iOS asset catalog colours ---------- */
export function importColorset(text, file) {
  const j = parseJsonSafe(text, file); if (!j) return [];
  const name = (file.match(/([^/]+)\.colorset\//) || [])[1] || 'color';
  const out = [];
  for (const c of j.colors || []) {
    const comp = c.color?.components; if (!comp) continue;
    const ch = (x) => { const s = String(x); return s.startsWith('0x') ? parseInt(s, 16) : +s <= 1 && s.includes('.') ? Math.round(+s * 255) : +s; };
    const a = comp.alpha != null ? +comp.alpha : 1;
    const value = a === 1 ? '#' + [comp.red, comp.green, comp.blue].map((x) => ch(x).toString(16).padStart(2, '0')).join('') : `rgb(${ch(comp.red)} ${ch(comp.green)} ${ch(comp.blue)} / ${a})`;
    const dark = (c.appearances || []).some((x) => x.value === 'dark'); const hc = (c.appearances || []).some((x) => x.value === 'high');
    out.push({ name: `ios.color.${name.replace(/\s+/g, '-')}`, value, mode: dark ? 'dark' : hc ? 'high-contrast' : 'default', type: 'color', file });
  }
  return out;
}

/* ---------- Storybook MDX: colour palettes, typesets, prose ---------- */
function objLiteralPairs(s) { const out = []; for (const m of s.matchAll(/(?:^|[,{\s])(?:(["'])([^"']+)\1|([\w-]+))\s*:\s*(["'`])([^"'`]+)\4/g)) out.push([m[2] || m[3], m[5]]); return out; }
export function importStorybookMdx(text, file) {
  const tokens = []; let title = (text.match(/<Meta\s+[^>]*title\s*=\s*["']([^"']+)["']/) || [])[1];
  for (const m of text.matchAll(/<ColorItem\b([\s\S]*?)\/>/g)) {
    const t = (m[1].match(/title\s*=\s*["']([^"']+)["']/) || [])[1] || 'color';
    const colors = m[1].match(/colors\s*=\s*\{\{([\s\S]*?)\}\}/) || m[1].match(/colors\s*=\s*\{\[([\s\S]*?)\]\}/);
    if (!colors) continue;
    const pairs = objLiteralPairs('{' + colors[1] + '}');
    const list = pairs.length ? pairs : [...colors[1].matchAll(/(["'])(#[0-9a-f]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\))\1/gi)].map((x, i) => [String(i + 1), x[2]]);
    for (const [k, v] of list) tokens.push({ name: `storybook.color.${slugify(t)}.${slugify(k)}`, value: v, type: 'color', file, line: text.slice(0, m.index).split('\n').length, description: `Storybook ColorItem "${t}"` });
  }
  for (const m of text.matchAll(/<Typeset\b([\s\S]*?)\/>/g)) {
    const fam = (m[1].match(/fontFamily\s*=\s*(?:\{)?["']([^"']+)["']/) || [])[1];
    const w = (m[1].match(/fontWeight\s*=\s*\{?["']?(\d+)/) || [])[1];
    const sizes = (m[1].match(/fontSizes\s*=\s*\{\[([^\]]*)\]\}/) || [])[1];
    const line = text.slice(0, m.index).split('\n').length;
    if (fam) tokens.push({ name: `storybook.font.family.${slugify(fam.split(',')[0])}`, value: fam, file, line });
    if (w) tokens.push({ name: `storybook.font.weight.${w}`, value: w, file, line });
    if (sizes) for (const s of sizes.split(',').map((x) => x.trim().replace(/["']/g, '')).filter(Boolean)) tokens.push({ name: `storybook.font.size.${slugify(s)}`, value: /^\d+$/.test(s) ? s + 'px' : s, file, line });
  }
  const prose = text.replace(/^import .*$/gm, '').replace(/<Meta[^>]*\/>/g, '').replace(/<(ColorPalette|ColorItem|Typeset|IconGallery|IconItem|Canvas|Story|Stories|ArgTypes|Controls|Primary|Source|Unstyled)\b[\s\S]*?(\/>|<\/\1>)/g, '').replace(/<\/?[A-Z][\w.]*[^>]*>/g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').trim();
  if (!title) title = (prose.match(/^#\s+(.+)$/m) || [])[1] || file.split('/').pop().replace(/\.mdx$/, '');
  return { tokens, page: prose.length > 20 ? { id: 'sb-' + slugify(title), title: title.split('/').pop(), group: 'Storybook', order: 50, markdown: prose, file } : null };
}
// Story files: component description and control options (variants) from argTypes
export function storyMeta(text) {
  const desc = (text.match(/component\s*:\s*(["'`])([\s\S]*?)\1/) && text.match(/docs\s*:\s*\{[\s\S]*?description\s*:\s*\{[\s\S]*?component\s*:\s*(["'`])([\s\S]*?)\1/)) || null;
  const variants = {};
  const at = text.match(/argTypes\s*:\s*\{/);
  if (at) {
    const seg = text.slice(at.index, at.index + 4000);
    for (const m of seg.matchAll(/(\w+)\s*:\s*\{[^{}]*?options\s*:\s*\[([^\]]*)\]/g)) { const opts = [...m[2].matchAll(/(["'])([^"']+)\1/g)].map((x) => x[2]); if (opts.length) variants[m[1]] = opts; }
  }
  return { description: desc ? desc[2] : null, variants };
}

/* ---------- design-guide markdown ---------- */
export const isDesignGuide = (rel) => /(^|\/)(DESIGN|STYLEGUIDE|STYLE[-_]GUIDE|BRAND)\.md$|(^|\/)(docs?|guidelines?)\/(design|design-system|styleguide|style-guide|brand|foundations|tokens)\/[^/]+\.mdx?$|(design|style)[-_ ]?(guide|system|tokens)[^/]*\.md$|brand[-_ ]?guide[^/]*\.md$|(^|\/)foundations?\/[^/]+\.md$/i.test(rel);
export function importGuideMarkdown(text, file) {
  const tokens = []; const lines = text.replace(/\r/g, '').split('\n');
  for (let i = 0; i < lines.length - 2; i++) {
    if (!/^\s*\|.*\|\s*$/.test(lines[i]) || !/^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) continue;
    const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim().replace(/^`|`$/g, ''));
    const head = cells(lines[i]).map((h) => h.toLowerCase());
    const ni = head.findIndex((h) => /token|variable|name|css var/.test(h)); const vi = head.findIndex((h) => /value|hex|px|rem|ms|default/.test(h));
    const di = head.findIndex((h) => /description|usage|use|notes?|when/.test(h));
    if (ni < 0 || vi < 0) continue;
    for (let j = i + 2; j < lines.length && /^\s*\|/.test(lines[j]); j++) {
      const r = cells(lines[j]); const name = r[ni]; const value = r[vi];
      if (!name || !value || !/^(--[\w-]+|\$[\w-]+|[a-z][\w-]*([.][\w-]+)+|[a-z]+(-[\w]+)+)$/.test(name)) continue;
      tokens.push({ name, value, description: di >= 0 ? r[di] || null : null, file, line: j + 1 });
    }
  }
  const title = (text.match(/^#\s+(.+)$/m) || [])[1] || file.split('/').pop().replace(/\.mdx?$/, '');
  return { tokens, page: { id: 'guide-' + slugify(file), title, group: 'Design guide', order: 60, markdown: text.replace(/^---\n[\s\S]*?\n---\n/, ''), file } };
}

export const slugify = (s) => String(s).toLowerCase().replace(/[^\w]+/g, '-').replace(/^-|-$/g, '') || 'x';
