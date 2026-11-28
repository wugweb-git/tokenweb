'use client'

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
  cubicBezier: ['BasicToken', 'token'],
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
    default:
      return <BasicToken {...props} />
  }
}

const isHex = (v: string) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)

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
