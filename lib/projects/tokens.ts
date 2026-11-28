/**
 * Token projects: the token model, validation, and W3C Design Tokens (DTCG
 * 2025.10) import/export.
 *
 * A project stores a flat list of tokens. Each token has a dot path
 * ("color.brand.teal"), a kind (which tokenweb component draws it) and a value
 * kept as the CSS-ready string the components display.
 */

export const TOKEN_KINDS = [
  'color',
  'spacing',
  'gap',
  'padding',
  'margin',
  'gutter',
  'radius',
  'typography',
  'fontFamily',
  'fontWeight',
  'duration',
  'cubicBezier',
  'shadow',
  'number',
  'order',
  'size',
  'borderWidth',
  'border',
  'strokeStyle',
  'gradient',
  'transition',
  'opacity',
  'letterSpacing',
  'lineHeight',
  'breakpoint',
  'dimension',
  'animation',
  'style',
  'grid',
  'other',
] as const

export type TokenKind = (typeof TOKEN_KINDS)[number]

export const KIND_LABELS: Record<TokenKind, string> = {
  color: 'Colour',
  spacing: 'Spacing',
  gap: 'Gap',
  padding: 'Padding',
  margin: 'Margin',
  gutter: 'Gutter',
  radius: 'Radius',
  typography: 'Typography',
  fontFamily: 'Font family',
  fontWeight: 'Font weight',
  duration: 'Duration',
  cubicBezier: 'Easing',
  shadow: 'Shadow',
  number: 'Number',
  order: 'Z-index',
  size: 'Size',
  borderWidth: 'Border width',
  border: 'Border',
  strokeStyle: 'Stroke style',
  gradient: 'Gradient',
  transition: 'Transition',
  opacity: 'Opacity',
  letterSpacing: 'Letter spacing',
  lineHeight: 'Line height',
  breakpoint: 'Breakpoint',
  dimension: 'Dimension',
  animation: 'Animation',
  style: 'Style',
  grid: 'Grid',
  other: 'Other',
}

export type ProjectToken = {
  path: string
  kind: TokenKind
  value: string
  description?: string
}

export type Project = {
  id: string
  name: string
  description: string
  tokens: ProjectToken[]
  createdAt: string
  updatedAt: string
}

export type ProjectSummary = Omit<Project, 'tokens'> & { tokenCount: number }

export const LIMITS = {
  name: 100,
  description: 500,
  path: 200,
  value: 1000,
  tokens: 2000,
} as const

export class ValidationError extends Error {}

function text(input: unknown, field: string, max: number, required: boolean): string {
  if (input === undefined || input === null) input = ''
  if (typeof input !== 'string') throw new ValidationError(`${field} must be text.`)
  const value = input.trim()
  if (required && !value) throw new ValidationError(`${field} is required.`)
  if (value.length > max) throw new ValidationError(`${field} must be ${max} characters or fewer.`)
  return value
}

export function parseName(input: unknown) {
  return text(input, 'Name', LIMITS.name, true)
}

export function parseDescription(input: unknown) {
  return text(input, 'Description', LIMITS.description, false)
}

export function parseTokens(input: unknown): ProjectToken[] {
  if (!Array.isArray(input)) throw new ValidationError('Tokens must be a list.')
  if (input.length > LIMITS.tokens)
    throw new ValidationError(`A project can hold at most ${LIMITS.tokens} tokens.`)
  const seen = new Set<string>()
  return input.map((raw, i) => {
    if (!raw || typeof raw !== 'object') throw new ValidationError(`Token ${i + 1} is not valid.`)
    const t = raw as Record<string, unknown>
    const path = text(t.path, `Token ${i + 1} name`, LIMITS.path, true)
    if (seen.has(path)) throw new ValidationError(`Two tokens are named "${path}".`)
    seen.add(path)
    const kind = TOKEN_KINDS.includes(t.kind as TokenKind) ? (t.kind as TokenKind) : 'other'
    const value = text(t.value, `"${path}" value`, LIMITS.value, true)
    const description = text(t.description, `"${path}" description`, LIMITS.description, false)
    return description ? { path, kind, value, description } : { path, kind, value }
  })
}

// ---------- DTCG export ----------

const KIND_TO_TYPE: Record<TokenKind, string | undefined> = {
  color: 'color',
  spacing: 'dimension',
  gap: 'dimension',
  padding: 'dimension',
  margin: 'dimension',
  gutter: 'dimension',
  radius: 'dimension',
  typography: 'typography',
  fontFamily: 'fontFamily',
  fontWeight: 'fontWeight',
  duration: 'duration',
  cubicBezier: 'cubicBezier',
  shadow: 'shadow',
  number: 'number',
  order: 'number',
  size: 'dimension',
  borderWidth: 'dimension',
  border: 'border',
  strokeStyle: 'strokeStyle',
  gradient: 'gradient',
  transition: 'transition',
  opacity: 'number',
  letterSpacing: 'dimension',
  lineHeight: 'number',
  breakpoint: 'dimension',
  dimension: 'dimension',
  animation: undefined,
  style: undefined,
  grid: undefined,
  other: undefined,
}

/** Builds a DTCG tokens document. Values are exported as the stored strings. */
export function toDtcg(project: Pick<Project, 'name' | 'description' | 'tokens'>) {
  const root: Record<string, unknown> = {}
  if (project.description) root.$description = project.description
  for (const token of project.tokens) {
    const segments = token.path.split('.').filter(Boolean)
    let group = root
    for (const segment of segments.slice(0, -1)) {
      const next = group[segment]
      group[segment] = next && typeof next === 'object' && !('$value' in next) ? next : {}
      group = group[segment] as Record<string, unknown>
    }
    const leaf: Record<string, unknown> = { $value: token.value }
    const type = KIND_TO_TYPE[token.kind]
    if (type) leaf.$type = type
    if (token.description) leaf.$description = token.description
    leaf.$extensions = { 'dev.tokenweb': { kind: token.kind } }
    group[segments.at(-1) ?? token.path] = leaf
  }
  return root
}

// ---------- DTCG import ----------

function withUnit(v: unknown): string {
  if (v && typeof v === 'object' && 'value' in v) {
    const o = v as { value: unknown; unit?: unknown }
    return `${o.value}${typeof o.unit === 'string' ? o.unit : ''}`
  }
  return String(v)
}

function colorString(v: unknown): string {
  if (typeof v === 'string') return v
  if (v && typeof v === 'object') {
    const o = v as { hex?: unknown; colorSpace?: unknown; components?: unknown; alpha?: unknown }
    if (typeof o.hex === 'string') return o.hex
    if (Array.isArray(o.components)) {
      const space = String(o.colorSpace ?? 'srgb')
      const parts = o.components.join(' ')
      const alpha = typeof o.alpha === 'number' && o.alpha < 1 ? ` / ${o.alpha}` : ''
      return space === 'oklch' || space === 'oklab' || space === 'lab' || space === 'lch'
        ? `${space}(${parts}${alpha})`
        : `color(${space} ${parts}${alpha})`
    }
  }
  return JSON.stringify(v)
}

function shadowString(v: unknown): string {
  const one = (s: unknown) => {
    if (!s || typeof s !== 'object') return String(s)
    const o = s as Record<string, unknown>
    return [
      o.inset ? 'inset' : '',
      withUnit(o.offsetX ?? 0),
      withUnit(o.offsetY ?? 0),
      withUnit(o.blur ?? 0),
      withUnit(o.spread ?? 0),
      colorString(o.color ?? 'transparent'),
    ]
      .filter(Boolean)
      .join(' ')
  }
  if (typeof v === 'string') return v
  return Array.isArray(v) ? v.map(one).join(', ') : one(v)
}

function typographyString(v: unknown): string {
  if (typeof v === 'string' || !v || typeof v !== 'object') return String(v)
  const o = v as Record<string, unknown>
  const family = Array.isArray(o.fontFamily) ? o.fontFamily.join(', ') : o.fontFamily
  const size = o.fontSize !== undefined ? withUnit(o.fontSize) : ''
  const line = o.lineHeight !== undefined ? `/${withUnit(o.lineHeight)}` : ''
  const weight = o.fontWeight !== undefined ? ` · ${o.fontWeight}` : ''
  const tracking = o.letterSpacing !== undefined ? ` · ${withUnit(o.letterSpacing)}` : ''
  return `${family ?? ''} ${size}${line}${weight}${tracking}`.trim()
}

function valueString(type: string | undefined, v: unknown): string {
  if (typeof v === 'string') return v // includes aliases like "{color.brand}"
  switch (type) {
    case 'color':
      return colorString(v)
    case 'dimension':
    case 'duration':
      return withUnit(v)
    case 'fontFamily':
      return Array.isArray(v) ? v.join(', ') : String(v)
    case 'cubicBezier':
      return Array.isArray(v) ? `cubic-bezier(${v.join(', ')})` : String(v)
    case 'shadow':
      return shadowString(v)
    case 'typography':
      return typographyString(v)
    case 'border': {
      const o = (v ?? {}) as Record<string, unknown>
      const style = typeof o.style === 'string' ? o.style : 'solid'
      return `${withUnit(o.width ?? '1px')} ${style} ${colorString(o.color ?? 'currentColor')}`
    }
    case 'strokeStyle':
      return 'solid'
    case 'gradient':
      return Array.isArray(v)
        ? `linear-gradient(90deg, ${v
            .map(s => {
              const o = (s ?? {}) as Record<string, unknown>
              return `${colorString(o.color)} ${Math.round(Number(o.position ?? 0) * 100)}%`
            })
            .join(', ')})`
        : JSON.stringify(v)
    case 'transition': {
      const o = (v ?? {}) as Record<string, unknown>
      const ease = Array.isArray(o.timingFunction)
        ? `cubic-bezier(${o.timingFunction.join(', ')})`
        : 'ease'
      const delay = o.delay !== undefined ? ` ${withUnit(o.delay)}` : ''
      return `${withUnit(o.duration ?? '0ms')} ${ease}${delay}`
    }
    default:
      return typeof v === 'object' ? JSON.stringify(v) : String(v)
  }
}

function kindFor(type: string | undefined, path: string, ext: unknown): TokenKind {
  const declared = (ext as { 'dev.tokenweb'?: { kind?: unknown } } | undefined)?.['dev.tokenweb']
    ?.kind
  if (TOKEN_KINDS.includes(declared as TokenKind)) return declared as TokenKind
  const p = path.toLowerCase()
  switch (type) {
    case 'color':
    case 'typography':
    case 'fontFamily':
    case 'fontWeight':
    case 'duration':
    case 'cubicBezier':
    case 'shadow':
      return type
    case 'border':
    case 'strokeStyle':
    case 'gradient':
    case 'transition':
      return type
    case 'dimension':
      if (/radius|round|corner/.test(p)) return 'radius'
      if (/border.?width|stroke.?width/.test(p)) return 'borderWidth'
      if (/letter.?spacing|tracking/.test(p)) return 'letterSpacing'
      if (/breakpoint|screen|viewport/.test(p)) return 'breakpoint'
      if (/size|width|height|icon|avatar/.test(p)) return 'size'
      if (/gutter/.test(p)) return 'gutter'
      if (/gap/.test(p)) return 'gap'
      if (/padding|inset/.test(p)) return 'padding'
      if (/margin/.test(p)) return 'margin'
      if (/spac/.test(p)) return 'spacing'
      return 'dimension'
    case 'number':
      if (/z-?index|layer|order|elevation/.test(p)) return 'order'
      if (/opacity|alpha/.test(p)) return 'opacity'
      if (/line.?height|leading/.test(p)) return 'lineHeight'
      return 'number'
    default:
      if (/animation|keyframe/.test(p)) return 'animation'
      if (/(^|\.)styles?(\.|$)/.test(p)) return 'style'
      if (/grid|columns/.test(p)) return 'grid'
      return 'other'
  }
}

/** Reads a DTCG tokens document (nested groups, inherited $type, $value leaves). */
export function fromDtcg(doc: unknown): ProjectToken[] {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc))
    throw new ValidationError('The file must be a design tokens JSON object.')
  const out: ProjectToken[] = []
  const walk = (node: Record<string, unknown>, path: string[], inheritedType?: string) => {
    const type = typeof node.$type === 'string' ? node.$type : inheritedType
    if ('$value' in node) {
      const joined = path.join('.')
      out.push({
        path: joined,
        kind: kindFor(type, joined, node.$extensions),
        value: valueString(type, node.$value),
        ...(typeof node.$description === 'string' && node.$description
          ? { description: node.$description }
          : {}),
      })
      return
    }
    for (const [key, child] of Object.entries(node)) {
      if (key.startsWith('$') || !child || typeof child !== 'object' || Array.isArray(child))
        continue
      walk(child as Record<string, unknown>, [...path, key], type)
    }
  }
  walk(doc as Record<string, unknown>, [])
  if (out.length === 0) throw new ValidationError('No tokens found. Each token needs a "$value".')
  return parseTokens(out)
}

/** The kinds a project has, in display order, for the page's table of contents. */
export function kindsOf(tokens: ProjectToken[]) {
  return TOKEN_KINDS.filter(k => tokens.some(t => t.kind === k)).map(k => ({
    kind: k,
    label: KIND_LABELS[k],
  }))
}
