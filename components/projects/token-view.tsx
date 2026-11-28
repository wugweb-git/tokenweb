'use client'

import type * as React from 'react'
import {
  ColorContrast,
  ColorContrastBadge,
  ColorContrastRatio,
} from '@/registry/components/color-contrast'
import { ColorSwatch, ColorSwatchLabel, ColorSwatchPart } from '@/registry/components/color-palette'
import { ColorToken } from '@/registry/components/color-token'
import { DurationToken } from '@/registry/components/duration-token'
import { ElevationToken } from '@/registry/components/elevation-token'
import { FontFamilyToken } from '@/registry/components/font-family-token'
import { FontWeightToken } from '@/registry/components/font-weight-token'
import { NumberToken } from '@/registry/components/number-token'
import { OrderToken } from '@/registry/components/order-token'
import { RadiusToken } from '@/registry/components/radius-token'
import { SpacingToken } from '@/registry/components/spacing-token'
import { SizeToken } from '@/registry/components/size-token'
import { BorderWidthToken } from '@/registry/components/border-width-token'
import { BorderToken } from '@/registry/components/border-token'
import { StrokeStyleToken } from '@/registry/components/stroke-style-token'
import { GradientToken } from '@/registry/components/gradient-token'
import { TransitionToken } from '@/registry/components/transition-token'
import { OpacityToken } from '@/registry/components/opacity-token'
import { LetterSpacingToken } from '@/registry/components/letter-spacing-token'
import { LineHeightToken } from '@/registry/components/line-height-token'
import { BreakpointToken } from '@/registry/components/breakpoint-token'
import { AnimationToken } from '@/registry/components/animation-token'
import { CubicBezierToken } from '@/registry/components/cubic-bezier-token'
import { DimensionToken } from '@/registry/components/dimension-token'
import { StyleToken } from '@/registry/components/style-token'
import { GapToken } from '@/registry/components/gap-token'
import { PaddingToken } from '@/registry/components/padding-token'
import { MarginToken } from '@/registry/components/margin-token'
import { GutterToken } from '@/registry/components/gutter-token'
import { GridToken } from '@/registry/components/grid-token'
import { BasicToken } from '@/registry/components/token'
import { TypographyToken } from '@/registry/components/typography-token'
import { Preview } from '@/components/preview'
import { KIND_LABELS, TOKEN_KINDS, type ProjectToken, type TokenKind } from '@/lib/projects/tokens'

const COMPONENT: Record<TokenKind, [name: string, file: string]> = {
  color: ['ColorToken', 'color-token'],
  spacing: ['SpacingToken', 'spacing-token'],
  radius: ['RadiusToken', 'radius-token'],
  typography: ['TypographyToken', 'typography-token'],
  fontFamily: ['FontFamilyToken', 'font-family-token'],
  fontWeight: ['FontWeightToken', 'font-weight-token'],
  duration: ['DurationToken', 'duration-token'],
  cubicBezier: ['CubicBezierToken', 'cubic-bezier-token'],
  shadow: ['ElevationToken', 'elevation-token'],
  number: ['NumberToken', 'number-token'],
  order: ['OrderToken', 'order-token'],
  size: ['SizeToken', 'size-token'],
  borderWidth: ['BorderWidthToken', 'border-width-token'],
  border: ['BorderToken', 'border-token'],
  strokeStyle: ['StrokeStyleToken', 'stroke-style-token'],
  gradient: ['GradientToken', 'gradient-token'],
  transition: ['TransitionToken', 'transition-token'],
  opacity: ['OpacityToken', 'opacity-token'],
  letterSpacing: ['LetterSpacingToken', 'letter-spacing-token'],
  lineHeight: ['LineHeightToken', 'line-height-token'],
  breakpoint: ['BreakpointToken', 'breakpoint-token'],
  dimension: ['DimensionToken', 'dimension-token'],
  animation: ['AnimationToken', 'animation-token'],
  style: ['StyleToken', 'style-token'],
  gap: ['GapToken', 'gap-token'],
  padding: ['PaddingToken', 'padding-token'],
  margin: ['MarginToken', 'margin-token'],
  gutter: ['GutterToken', 'gutter-token'],
  grid: ['GridToken', 'grid-token'],
  other: ['BasicToken', 'token'],
}

/** The JSX shown on the Code tab, written the way the docs write it. */
function codeFor(kind: TokenKind, tokens: ProjectToken[]) {
  const [name, file] = COMPONENT[kind]
  const q = (v: string) => JSON.stringify(v)
  return `import { ${name} } from '@/components/${file}'

<div className="flex gap-2 flex-wrap">
${tokens.map(t => `  <${name} name=${q(t.path)} value=${q(t.value)} />`).join('\n')}
</div>`
}

/** The tokenweb component that draws a token of this kind. */
export function TokenChip({ token }: { token: ProjectToken }) {
  const props = { name: token.path, value: token.value }
  switch (token.kind) {
    case 'color':
      return <ColorToken {...props} />
    case 'spacing':
      return <SpacingToken {...props} />
    case 'radius':
      return <RadiusToken {...props} />
    case 'typography':
      return <TypographyToken {...props} />
    case 'fontFamily':
      return <FontFamilyToken {...props} />
    case 'fontWeight':
      return <FontWeightToken {...props} />
    case 'duration':
      return <DurationToken {...props} />
    case 'shadow':
      return <ElevationToken {...props} />
    case 'number':
      return <NumberToken {...props} />
    case 'order':
      return <OrderToken {...props} />
    case 'size':
      return <SizeToken {...props} />
    case 'borderWidth':
      return <BorderWidthToken {...props} />
    case 'border':
      return <BorderToken {...props} />
    case 'strokeStyle':
      return <StrokeStyleToken {...props} />
    case 'gradient':
      return <GradientToken {...props} />
    case 'transition':
      return <TransitionToken {...props} />
    case 'opacity':
      return <OpacityToken {...props} />
    case 'letterSpacing':
      return <LetterSpacingToken {...props} />
    case 'lineHeight':
      return <LineHeightToken {...props} />
    case 'breakpoint':
      return <BreakpointToken {...props} />
    case 'cubicBezier':
      return <CubicBezierToken {...props} />
    case 'dimension':
      return <DimensionToken {...props} />
    case 'animation':
      return <AnimationToken {...props} />
    case 'style':
      return <StyleToken {...props} />
    case 'gap':
      return <GapToken {...props} />
    case 'padding':
      return <PaddingToken {...props} />
    case 'margin':
      return <MarginToken {...props} />
    case 'gutter':
      return <GutterToken {...props} />
    case 'grid':
      return <GridToken {...props} />
    default:
      return <BasicToken {...props} />
  }
}

const isHex = (v: string) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)

/** Keyframes the animation preview knows, under names a project is likely to use. */
const PREVIEW_KEYFRAMES = `
@keyframes tw-fade { from { opacity: 0 } to { opacity: 1 } }
@keyframes tw-slide-up { from { transform: translateY(12px); opacity: 0 } to { transform: none; opacity: 1 } }
@keyframes tw-slide-down { from { transform: translateY(-12px); opacity: 0 } to { transform: none; opacity: 1 } }
@keyframes tw-scale { from { transform: scale(0.8); opacity: 0 } to { transform: none; opacity: 1 } }
@keyframes tw-spin { to { transform: rotate(360deg) } }
@keyframes tw-pulse { 50% { opacity: 0.4 } }
@keyframes tw-bounce { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(-25%) } }
@keyframes tw-shake { 0%, 100% { transform: none } 25% { transform: translateX(-4px) } 75% { transform: translateX(4px) } }
`
const KEYFRAME_ALIASES: Record<string, string> = {
  fade: 'tw-fade',
  'fade-in': 'tw-fade',
  'slide-up': 'tw-slide-up',
  'slide-in': 'tw-slide-up',
  'slide-down': 'tw-slide-down',
  scale: 'tw-scale',
  'scale-in': 'tw-scale',
  zoom: 'tw-scale',
  spin: 'tw-spin',
  rotate: 'tw-spin',
  pulse: 'tw-pulse',
  bounce: 'tw-bounce',
  shake: 'tw-shake',
}
const previewAnimation = (value: string) => {
  const name = value.trim().split(/\s+/)[0] ?? ''
  const alias = KEYFRAME_ALIASES[name]
  return { animation: alias ? value.replace(name, alias) : value, known: Boolean(alias) }
}

/** Turns "background: #fff; border-radius: 8px" into a React style object. URLs are dropped. */
function cssToStyle(css: string): React.CSSProperties {
  const style: Record<string, string> = {}
  for (const part of css.split(';')) {
    const i = part.indexOf(':')
    if (i < 1) continue
    const prop = part.slice(0, i).trim().toLowerCase()
    const value = part.slice(i + 1).trim()
    if (!/^-?[a-z][a-z-]*$/.test(prop) || !value || /url\(|expression\(/i.test(value)) continue
    style[prop.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())] = value
  }
  return style as React.CSSProperties
}

/** Draws a cubic-bezier(x1, y1, x2, y2) curve. */
function BezierCurve({ value }: { value: string }) {
  const n = value.match(/-?[\d.]+/g)?.map(Number)
  if (!n || n.length !== 4) return <div className="bg-muted size-24 rounded-md" />
  const [x1, y1, x2, y2] = n
  const pad = 0.3
  const y = (v: number) => 1 + pad - v
  return (
    <svg
      viewBox={`0 0 1 ${1 + 2 * pad}`}
      className="bg-muted h-28 w-24 overflow-visible rounded-md"
      aria-hidden
    >
      <line
        x1="0"
        y1={y(0)}
        x2="1"
        y2={y(1)}
        stroke="currentColor"
        strokeOpacity="0.15"
        strokeWidth="0.01"
      />
      <path
        d={`M0 ${y(0)} C${x1} ${y(y1)} ${x2} ${y(y2)} 1 ${y(1)}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="0.03"
        className="text-primary"
      />
    </svg>
  )
}

/** A visual preview under the chips, for the kinds where one helps. */
function KindPreview({ kind, tokens }: { kind: TokenKind; tokens: ProjectToken[] }) {
  if (kind === 'color')
    return (
      <div className="space-y-2">
        <div className="flex h-24 overflow-hidden rounded-md border">
          {tokens.map(t => (
            <ColorSwatch
              key={t.path}
              value={t.value}
              name={t.path}
              className="group flex-1 hover:flex-[1.08]"
            >
              <ColorSwatchLabel>{t.path}</ColorSwatchLabel>
              {isHex(t.value) && (
                <ColorSwatchPart position="top-left" className="flex items-center gap-1 text-white">
                  <ColorContrast against="#ffffff">
                    <ColorContrastBadge />
                    <ColorContrastRatio className="text-xs" />
                  </ColorContrast>
                </ColorSwatchPart>
              )}
            </ColorSwatch>
          ))}
        </div>
        {tokens.some(t => isHex(t.value)) && (
          <p className="text-muted-foreground text-xs">
            Badges show the contrast of white text on each colour (WCAG AA needs 4.5:1).
          </p>
        )}
      </div>
    )
  if (kind === 'radius')
    return (
      <div className="flex flex-wrap gap-4">
        {tokens.map(t => (
          <div key={t.path} className="flex flex-col items-center gap-2">
            <div
              className="border-foreground/30 bg-muted size-16 border-2"
              style={{ borderRadius: t.value }}
            />
            <span className="text-muted-foreground font-mono text-xs">{t.path}</span>
          </div>
        ))}
      </div>
    )
  if (kind === 'spacing')
    return (
      <div className="space-y-2">
        {tokens.map(t => (
          <div key={t.path} className="flex items-center gap-3">
            <span className="text-muted-foreground w-40 truncate font-mono text-xs">{t.path}</span>
            <div
              className="bg-primary/70 h-3 rounded-sm"
              style={{ width: t.value, maxWidth: '100%' }}
            />
          </div>
        ))}
      </div>
    )
  if (kind === 'shadow')
    return (
      <div className="bg-muted grid gap-4 rounded-md p-4 sm:grid-cols-3">
        {tokens.map(t => (
          <div
            key={t.path}
            className="bg-card text-muted-foreground flex h-20 items-center justify-center rounded-lg font-mono text-xs"
            style={{ boxShadow: t.value }}
          >
            {t.path}
          </div>
        ))}
      </div>
    )
  if (kind === 'fontFamily')
    return (
      <div className="space-y-2">
        {tokens.map(t => (
          <p key={t.path} className="text-lg" style={{ fontFamily: t.value }}>
            {t.path} — The quick brown fox jumps over the lazy dog
          </p>
        ))}
      </div>
    )
  if (kind === 'cubicBezier')
    return (
      <div className="flex flex-wrap gap-4">
        {tokens.map(t => (
          <div key={t.path} className="flex flex-col items-center gap-2">
            <BezierCurve value={t.value} />
            <span className="text-muted-foreground font-mono text-xs">{t.path}</span>
          </div>
        ))}
      </div>
    )
  if (kind === 'dimension') {
    const px = (v: string) => parseFloat(v) * (v.endsWith('rem') || v.endsWith('em') ? 16 : 1)
    return (
      <div className="space-y-2">
        {tokens.map(t => (
          <div key={t.path} className="flex items-center gap-3">
            <span className="text-muted-foreground w-40 truncate font-mono text-xs">{t.path}</span>
            <div
              className="bg-primary/70 h-3 rounded-sm"
              style={{ width: Math.min(px(t.value) || 0, 600) }}
            />
          </div>
        ))}
      </div>
    )
  }
  if (kind === 'animation') {
    const shown = tokens.map(t => ({ t, ...previewAnimation(t.value) }))
    return (
      <div className="space-y-3">
        <style>{PREVIEW_KEYFRAMES}</style>
        <div className="flex flex-wrap gap-6">
          {shown.map(({ t, animation }) => (
            <div key={t.path} className="flex flex-col items-center gap-2">
              <div className="bg-muted flex size-20 items-center justify-center rounded-md">
                <div className="bg-primary size-8 rounded-md" style={{ animation }} />
              </div>
              <span className="text-muted-foreground font-mono text-xs">{t.path}</span>
            </div>
          ))}
        </div>
        {shown.some(s => !s.known) && (
          <p className="text-muted-foreground text-xs">
            The preview plays these keyframes: {Object.keys(KEYFRAME_ALIASES).join(', ')}. Others
            show without motion.
          </p>
        )}
      </div>
    )
  }
  if (kind === 'style')
    return (
      <div className="bg-muted/50 flex flex-wrap items-start gap-4 rounded-md p-4">
        {tokens.map(t => (
          <div key={t.path} className="min-w-24 p-3 text-sm" style={cssToStyle(t.value)}>
            {t.path}
          </div>
        ))}
      </div>
    )
  if (kind === 'gap')
    return (
      <div className="space-y-3">
        {tokens.map(t => (
          <div key={t.path} className="flex items-center gap-3">
            <span className="text-muted-foreground w-40 shrink-0 truncate font-mono text-xs">
              {t.path}
            </span>
            <div className="flex" style={{ gap: t.value }}>
              {[0, 1, 2, 3].map(i => (
                <div key={i} className="bg-primary/70 size-8 rounded-sm" />
              ))}
            </div>
          </div>
        ))}
      </div>
    )
  if (kind === 'padding')
    return (
      <div className="flex flex-wrap items-start gap-4">
        {tokens.map(t => (
          <div key={t.path} className="flex flex-col items-center gap-2">
            <div className="bg-primary/25 rounded-md" style={{ padding: t.value }}>
              <div className="bg-primary/70 h-8 w-16 rounded-sm" />
            </div>
            <span className="text-muted-foreground font-mono text-xs">{t.path}</span>
          </div>
        ))}
      </div>
    )
  if (kind === 'margin')
    return (
      <div className="space-y-3">
        {tokens.map(t => (
          <div key={t.path} className="flex items-center gap-3">
            <span className="text-muted-foreground w-40 shrink-0 truncate font-mono text-xs">
              {t.path}
            </span>
            <div className="border-primary/40 flex items-center rounded-sm border border-dashed">
              <div className="bg-primary/70 h-8 w-12 rounded-sm" />
              <div className="bg-primary/70 h-8 w-12 rounded-sm" style={{ marginLeft: t.value }} />
            </div>
          </div>
        ))}
      </div>
    )
  if (kind === 'gutter')
    return (
      <div className="space-y-3">
        {tokens.map(t => (
          <div key={t.path}>
            <span className="text-muted-foreground font-mono text-xs">{t.path}</span>
            <div className="mt-1 grid grid-cols-6" style={{ columnGap: t.value }}>
              {[0, 1, 2, 3, 4, 5].map(i => (
                <div key={i} className="bg-primary/25 h-10 rounded-sm" />
              ))}
            </div>
          </div>
        ))}
      </div>
    )
  if (kind === 'grid') {
    const count = (v: string) => {
      const r = v.match(/repeat\(\s*(\d+)/)
      if (r) return Math.min(Number(r[1]), 24)
      return Math.min(v.trim().split(/\s+(?![^(]*\))/).length, 24)
    }
    return (
      <div className="space-y-3">
        {tokens.map(t => (
          <div key={t.path}>
            <span className="text-muted-foreground font-mono text-xs">{t.path}</span>
            <div className="mt-1 grid gap-2" style={{ gridTemplateColumns: t.value }}>
              {Array.from({ length: count(t.value) }, (_, i) => (
                <div key={i} className="bg-primary/25 h-10 rounded-sm" />
              ))}
            </div>
          </div>
        ))}
      </div>
    )
  }
  if (kind === 'size')
    return (
      <div className="flex flex-wrap items-end gap-4">
        {tokens.map(t => (
          <div key={t.path} className="flex flex-col items-center gap-2">
            <div
              className="bg-primary/70 rounded-sm"
              style={{ width: t.value, height: t.value, maxWidth: '12rem', maxHeight: '12rem' }}
            />
            <span className="text-muted-foreground font-mono text-xs">{t.path}</span>
          </div>
        ))}
      </div>
    )
  if (kind === 'borderWidth' || kind === 'border' || kind === 'strokeStyle')
    return (
      <div className="flex flex-wrap gap-4">
        {tokens.map(t => {
          const border =
            kind === 'border'
              ? t.value
              : kind === 'borderWidth'
                ? `${t.value} solid currentColor`
                : `3px ${t.value} currentColor`
          return (
            <div key={t.path} className="flex flex-col items-center gap-2">
              <div className="bg-muted text-foreground/70 size-16 rounded-md" style={{ border }} />
              <span className="text-muted-foreground font-mono text-xs">{t.path}</span>
            </div>
          )
        })}
      </div>
    )
  if (kind === 'gradient')
    return (
      <div className="space-y-2">
        {tokens.map(t => (
          <div key={t.path} className="flex items-center gap-3">
            <span className="text-muted-foreground w-40 truncate font-mono text-xs">{t.path}</span>
            <div className="h-8 flex-1 rounded-md border" style={{ background: t.value }} />
          </div>
        ))}
      </div>
    )
  if (kind === 'transition')
    return (
      <div className="space-y-2">
        <p className="text-muted-foreground text-xs">Hover a row to play its transition.</p>
        {tokens.map(t => (
          <div key={t.path} className="group flex items-center gap-3">
            <span className="text-muted-foreground w-40 truncate font-mono text-xs">{t.path}</span>
            <div className="bg-muted relative h-6 flex-1 rounded-full">
              <div
                className="bg-primary absolute left-1 top-1 size-4 rounded-full group-hover:left-[calc(100%-1.25rem)]"
                style={{ transition: `left ${t.value}` }}
              />
            </div>
          </div>
        ))}
      </div>
    )
  if (kind === 'opacity')
    return (
      <div className="flex flex-wrap gap-4">
        {tokens.map(t => (
          <div key={t.path} className="flex flex-col items-center gap-2">
            <div className="bg-primary size-16 rounded-md" style={{ opacity: t.value }} />
            <span className="text-muted-foreground font-mono text-xs">{t.path}</span>
          </div>
        ))}
      </div>
    )
  if (kind === 'letterSpacing')
    return (
      <div className="space-y-2">
        {tokens.map(t => (
          <p key={t.path} className="text-lg" style={{ letterSpacing: t.value }}>
            <span className="text-muted-foreground mr-3 font-mono text-xs tracking-normal">
              {t.path}
            </span>
            The quick brown fox jumps over the lazy dog
          </p>
        ))}
      </div>
    )
  if (kind === 'lineHeight')
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        {tokens.map(t => (
          <div key={t.path}>
            <span className="text-muted-foreground font-mono text-xs">{t.path}</span>
            <p className="bg-muted mt-1 rounded-md p-3 text-sm" style={{ lineHeight: t.value }}>
              Design tokens keep a product consistent. Each value is named once and reused
              everywhere it is needed.
            </p>
          </div>
        ))}
      </div>
    )
  if (kind === 'breakpoint') {
    const px = (v: string) => parseFloat(v) * (v.endsWith('rem') || v.endsWith('em') ? 16 : 1)
    const max = Math.max(...tokens.map(t => px(t.value) || 0), 1)
    return (
      <div className="space-y-2">
        {tokens.map(t => (
          <div key={t.path} className="flex items-center gap-3">
            <span className="text-muted-foreground w-40 truncate font-mono text-xs">{t.path}</span>
            <div
              className="bg-primary/70 h-3 rounded-sm"
              style={{ width: `${((px(t.value) || 0) / max) * 100}%` }}
            />
          </div>
        ))}
      </div>
    )
  }
  return null
}

/** Replaces DTCG aliases like "{color.brand.primary}" with the value they point to. */
function resolveAliases(tokens: ProjectToken[]): ProjectToken[] {
  const byPath = new Map(tokens.map(t => [t.path, t.value]))
  const resolve = (value: string, depth = 0): string =>
    depth > 8
      ? value
      : value.replace(/\{([^{}]+)\}/g, (m, p: string) => {
          const target = byPath.get(p)
          return target === undefined ? m : resolve(target, depth + 1)
        })
  return tokens.map(t => (t.value.includes('{') ? { ...t, value: resolve(t.value) } : t))
}

/** All of a project's tokens, grouped by kind, drawn with tokenweb's components. */
export function TokenBoard({ tokens: stored }: { tokens: ProjectToken[] }) {
  const tokens = resolveAliases(stored)
  const groups = TOKEN_KINDS.map(kind => ({
    kind,
    tokens: tokens.filter(t => t.kind === kind),
  })).filter(g => g.tokens.length > 0)
  return (
    <>
      {groups.map(({ kind, tokens }) => (
        <section key={kind}>
          <h2 id={kind}>
            {KIND_LABELS[kind]} ({tokens.length})
          </h2>
          <Preview code={codeFor(kind, tokens)}>
            <div className="w-full space-y-6">
              <div className="flex flex-wrap gap-2">
                {tokens.map(t => (
                  <TokenChip key={t.path} token={t} />
                ))}
              </div>
              <KindPreview kind={kind} tokens={tokens} />
            </div>
          </Preview>
        </section>
      ))}
    </>
  )
}
