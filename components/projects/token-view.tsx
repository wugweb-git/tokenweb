'use client'

import { ColorContrast, ColorContrastBadge, ColorContrastRatio } from '@/registry/components/color-contrast'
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
            <ColorSwatch key={t.path} value={t.value} name={t.path} className="group flex-1 hover:flex-[1.08]">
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
          <p className="text-xs text-muted-foreground">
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
            <div className="size-16 border-2 border-foreground/30 bg-muted" style={{ borderRadius: t.value }} />
            <span className="font-mono text-xs text-muted-foreground">{t.path}</span>
          </div>
        ))}
      </div>
    )
  if (kind === 'spacing')
    return (
      <div className="space-y-2">
        {tokens.map(t => (
          <div key={t.path} className="flex items-center gap-3">
            <span className="w-40 truncate font-mono text-xs text-muted-foreground">{t.path}</span>
            <div className="h-3 rounded-sm bg-primary/70" style={{ width: t.value, maxWidth: '100%' }} />
          </div>
        ))}
      </div>
    )
  if (kind === 'shadow')
    return (
      <div className="grid gap-4 rounded-md bg-muted p-4 sm:grid-cols-3">
        {tokens.map(t => (
          <div
            key={t.path}
            className="flex h-20 items-center justify-center rounded-lg bg-card font-mono text-xs text-muted-foreground"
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
  return null
}

/** Replaces DTCG aliases like "{color.brand.primary}" with the value they point to. */
function resolveAliases(tokens: ProjectToken[]): ProjectToken[] {
  const byPath = new Map(tokens.map(t => [t.path, t.value]))
  const resolve = (value: string, depth = 0): string =>
    depth > 8 ? value : value.replace(/\{([^{}]+)\}/g, (m, p: string) => {
      const target = byPath.get(p)
      return target === undefined ? m : resolve(target, depth + 1)
    })
  return tokens.map(t => (t.value.includes('{') ? { ...t, value: resolve(t.value) } : t))
}

/** All of a project's tokens, grouped by kind, drawn with tokenweb's components. */
export function TokenBoard({ tokens: stored }: { tokens: ProjectToken[] }) {
  const tokens = resolveAliases(stored)
  const groups = TOKEN_KINDS.map(kind => ({ kind, tokens: tokens.filter(t => t.kind === kind) })).filter(
    g => g.tokens.length > 0,
  )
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
