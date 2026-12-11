# design-library kit

Reads your repo and builds a complete design-library site and data set: every token grouped into sets, every style, component, state, icon, mode, brand and kit, with validation and guardrails. No dependencies; Node 18 or later (22.18 or later to read a TypeScript `tailwind.config`).

## Install

The kit lives inside your repo and runs as a GitHub Action there. Install or update it with one command from your repo root:

```bash
npx github:wugweb-git/tokenweb#design-library-kit .            # install (add --dry-run to see the plan)
npx github:wugweb-git/tokenweb#design-library-kit . --update   # upgrade, keeping your config, docs and baseline
npx github:wugweb-git/tokenweb#design-library-kit . --auto     # whole first setup on a new branch, committed locally, never pushed
```

Setup copies the kit's files without overwriting yours. It reads your default branch from GitHub and writes it into the workflow (or pass `--branches main,dev`). It checks the base branch exists on GitHub and that the pinned Action versions exist. It adds the npm scripts and `.gitignore` lines, plus the pre-commit hook with `--hook`, and warns if `.claude/` is gitignored. Then:

1. Run `npm run design-library`, then `npm run design-library:tune`: it applies the safe setup hints to `design-library.config.json` and lists the ones that need your decision (apply them with `npm run design-library:tune -- --accept <code>`). Open `design-library/index.html` and decide the rest (which folders count as which layer or kit) until the categories, layers and kits look right.
2. Run `npm run design-library:baseline` once and commit `design-library.baseline.json`. From then on, only new problems fail.
3. Commit the kit files and push, by pull request or a direct merge, whichever your repo uses. Don't commit the `design-library/` outputs from local runs; the workflow commits them after clean runs on the default branch.
4. When the repo is clean enough, turn on strict mode (repo variable `DESIGN_LIBRARY_STRICT=true`).

If the repo deploys from Vercel, Netlify or Cloudflare, run `npm run design-library:hosts` to see whether the kit's own commits would start app builds, and `npm run design-library:hosts -- --apply` to set each host's skip rule.

To publish the library at `https://<owner>.github.io/<repo>/`, run setup with `--pages`, or once by hand: `gh api -X POST repos/<owner>/<repo>/pages -f build_type=workflow` and `gh variable set DESIGN_LIBRARY_PAGES --body true`. Only the default branch publishes.

A weekly workflow (`design-library-update.yml`) opens a pull request when a newer kit is released; see the kit's README for the one Actions setting it needs.

Run `npm run design-library:doctor` whenever something seems off: it checks Node, the kit files, the workflow's branches on GitHub, the config, the hook, the last run and open hints, and prints the fix for each problem.

You don't need to change the repo-wide Actions setting to "Read and write": the workflow asks for its own write access in its `permissions:` block. Only if your organisation restricts workflow permissions does an admin need to allow it.

### npm scripts (added by the installer)

| Script | Does |
|---|---|
| `npm run design-library` | Scan and build the report |
| `npm run design-library:strict` | Same, and fail on new errors |
| `npm run design-library:test` | Self-test of the scanner |
| `npm run design-library:baseline` | Accept the current problems as the baseline |
| `npm run design-library:restore` | Put back the last clean output |

The pre-commit hook runs the self-test when scanner files are staged, and a quick strict scan (new errors only) when design files are staged. It uses Husky if `.husky/` exists, otherwise `.git/hooks/pre-commit`. Skip it once with `git commit --no-verify`. A hook left by a copy-mode install that still runs `scripts/design-library/build-model.mjs` after the move to action mode is replaced the next time setup runs with `--hook` (only its design-library lines; the rest of the hook stays), and `doctor` points it out.

## Baseline: fail only on new problems

Existing repos usually start with hundreds of findings. Blocking every pull request on old ones gets the check switched off, so the run compares against an accepted baseline:

- `design-library.baseline.json` lists the accepted problems as fingerprints. A fingerprint ignores line numbers and counts, so moving code or adding tokens does not make an old problem look new.
- With `--strict`, only problems missing from the baseline fail the run. `baseline.failOn` in the config chooses what counts: `new-errors` (default), `new-warnings`, or `errors` (any error, ignoring the baseline).
- Accepted structural errors no longer hold the output back; new ones still do.
- The report's Validation page shows how many problems are new and how many were fixed since the baseline (filter with `status:new`). The PR comment lists new problems first.
- With no baseline file, the previous run's `diagnostics.json` is used. With neither, every problem counts as new.
- Update the baseline deliberately, in its own commit: `npm run design-library:baseline`.

## Speed

- **Content-hash cache.** Parsed CSS, icon usage per component and SVG files are cached in `design-library/.cache/`, keyed by a hash of each file's content. The whole cache resets when any scanner file changes, and unused entries are dropped on save. CI restores it with `actions/cache`. Turn it off with `"cache": false` or `--no-cache`.
- **Large repos** (more than 2,000 tokens): JSON is written compact, detail pages are kept for semantic, component and the most used primitive tokens (up to 1,500), and pages that repeat tokens show compact rows with at most 2,500 tokens each, most used first. The full data is always in the JSON files.
- **Measured** on a generated repo with 600 CSS files, 400 components, 200 SVGs and 24,000 tokens: about 7 s per scan, a 19 MB report that opens in about 1.5 s. A typical repo takes well under a second.

## CI workflow

- Runs only when files the scanner reads change (CSS, tokens, Tailwind config, components, SVG, docs, config). If you make the check required in branch protection, note that GitHub leaves a path-filtered required check pending on PRs that touch none of those files. Keep it optional, or remove the `paths:` blocks.
- `timeout-minutes: 15`. Node is pinned to 22.18.0, and every action is pinned to an exact version. `.github/dependabot.yml` opens a monthly PR to update the pins, so nothing changes without review.
- It runs the self-test, checks the Node version, restores the cache, scans, uploads the artifact even when the run fails, comments on the PR (new problems first), and commits outputs only when the status is `ok`.

## What it reads

| Source | Read as |
|---|---|
| CSS, SCSS, Less, PostCSS, `<style>` in Vue / Svelte / Astro / HTML | Custom properties, Sass/Less variables and maps, per-theme, dark, brand, kit and breakpoint overrides, `@keyframes`, `@font-face`, `@property`, Tailwind v4 `@theme`, `@utility`, `@variant` |
| `tailwind.config.*`, `tokens.js`, `theme.js`, `tokenModules` | Theme objects, imported (needs the project's dependencies) |
| DTCG / Style Dictionary JSON | `$value`, `$type`, `$description`, aliases, `$extensions` modes, the 2025 object values (`{value, unit}`, colour objects, shadow lists) |
| Tokens Studio JSON | Token sets, `$themes`, `$metadata.tokenSetOrder`; sets named dark / brand-x become modes |
| Figma variables export (REST `variables/local`) | Collections, modes, aliases, scopes |
| YAML token files | Nested maps |
| Android `res/values*/colors.xml`, `dimens.xml` | Colours and dimensions; `values-night` becomes dark mode |
| iOS `*.colorset/Contents.json` | Colours with dark and high-contrast appearances |
| Storybook | `*.stories.*` (stories, argTypes options as variants, component descriptions) and `*.mdx` (ColorItem, Typeset, prose as pages) |
| Design guides | `DESIGN.md`, `STYLEGUIDE.md`, `docs/design-system/*.md`, `foundations/*.md` …: shown as pages; tables with a token and a value column are checked against the code |
| Components (React, Vue, Svelte, Astro) | Layer by folder, props, cva / tv variants, states, Tailwind classes, icons, icon buttons |
| SVG files and sprites | Icon catalogue (made safe before display), icon fonts and glyph classes |
| `manifest.webmanifest`, service workers, viewport meta | PWA |

## The report

A documentation layout like Tokens Studio's: top bar with search (`/` or ⌘K), a sidebar tree, the page, and an "On this page" outline.

- **Token sets:** by category (Color, Spacing, Corner radius, Border, Sizing, Layout, Typography, Elevation, Opacity, Motion, Effects, Icons, Blending, Transform & scaling, Scroll, Time-bound, Accessibility, Interaction, Content & strings), by layer (primitives, semantic, component, aliases), by component, and by brand and mode. Every set is a grid with one column per mode (default, dark, each brand, each kit). The grid shows alias pills, resolved values, previews, value type, layer, usage, duplicate share and description. Filter with plain text or `tier:semantic`, `type:color`, `mode:dark`, `brand:acme`, `kit:admin`. Sort by name, value, usage, duplicate share, lightness, chroma, hue or warmth.
- **Token pages:** Preview, Signature (declaration → alias chain → type → value), Properties (each mode and breakpoint, layer, the category and why it was filed there, value type, duplicate share and likely role, fallbacks, design-guide value), Colour (alpha, OKLCH lightness / chroma / hue, chroma as a share of the hue's cusp, warmth, contrast on white and black, luminance, ramp position), Description, Used by, and Definitions (every source line).
- **Styles:** text styles (h1–h6, body, a, type classes, @apply) plus colour, effect, layout, motion and scroll styles, each property mapped to its token. Motion in use: keyframes you can play, transitions, animations, reduced motion, GSAP / Framer.
- **Components:** one page per component: docs, do / don't, a property × state grid for each variant, variants, WCAG contrast, accessibility notes, props, uses / used by, devices.
- **Icons:** libraries and the icons used from them, the SVG catalogue, icon fonts, icon buttons (slots, icon-only variants, sizes, accessible names), icon motion and effects.
- **Analysis:** colour science (ramps with lightness order, evenness, hue skew and peak chroma), number scales (linear / geometric with its named ratio / Fibonacci, 4px and 8px grid fit, drawn as bar charts), value types (numbers, times, strings, lengths, aliases …), duplicates, UI kits, responsive and PWA, token → style → component mapping.
- **Quality:** validation (every check with where, what and how to fix, plus the guardrail settings), issues (coverage, hardcoded values with the token to use, token candidates, contrast, layer skips), token types.

The page is keyboard accessible, with a skip link, visible focus, labelled controls and live result counts. Text contrast is WCAG AA in both light and dark themes, and reduced motion is respected. It uses the system font (Arial as fallback). There is no CSS to write.

## Outputs (`design-library/`)

| File | What |
|---|---|
| `index.html` | The report |
| `design-library.json` | Everything in the report, as data |
| `tokens.dtcg.json` | Every token in W3C DTCG format; categories DTCG lacks keep their detail in `$extensions['design-library']` |
| `tokens.studio.json` | Tokens Studio sets `primitives/*`, `semantic/*`, `component/*`, `mode/*`, `brand/*`, `kit/*` with `$themes` and set order |
| `component-tokens.json` | `component.variant.state.property` tokens |
| `exports/tokens.css`, `.scss`, `.ts`, `tailwind.preset.js`, `component-tokens.css` | Ready-to-use formats. In `tokens.css` every `var(--x)` carries its resolved value as a fallback |
| `diagnostics.json` | Every validation result |
| `status.json` | What this run kept or replaced |
| `CHANGES.md` | Changes since the previous run |
| `.last-good/`, `partial/` | Restore point, and the result of a run that was not kept |
| `.cache/` | Scan cache (not committed) |
| `../design-library.baseline.json` | Accepted problems (committed, updated on purpose) |

## Validation and broken input

Every problem becomes a diagnostic with a severity, a code, the file and line, and how to fix it. These are checked:

- **Structure:** unclosed CSS blocks, stray braces, unclosed comments, invalid JSON or YAML (with line and column), alias loops, DTCG nodes with both `$value` and children, unknown `$type`.
- **Values:** invalid colours, lengths, times, easings, opacity, z-index, font weights, blend modes; negative sizes; unitless line heights; colour ramps out of order; off-grid spacing; duplicate scale steps.
- **Consistency:** a value that doesn't fit its category (for example a colour filed under Motion), conflicting definitions of the same token, unresolved references, design guide versus code.
- **Accessibility:** contrast per component state, target size, minimum font size, focus ring width, icon-only buttons without a name, motion without a reduced-motion override.
- **Inputs:** config and docs files. A wrong setting falls back to its default and is reported.

**Save policy** (`onError` in the config):

| Policy | When the run has structural errors |
|---|---|
| `keep-last-good` (default) | The previous output stays, the new result goes to `partial/`, and the report shows a banner |
| `write-partial` | The new output replaces the old one, with the errors listed |
| `fail` | Same as `keep-last-good`, and the exit code is 1 |

Each file is written to a temporary name and then renamed, so a crash never leaves half a file. If the scan crashes, nothing is replaced and `diagnostics.json` explains why. `.last-good/` always holds the latest clean run, and `--restore` brings it back. In CI, outputs are committed only when the status is `ok`, the artifact is uploaded even when the run fails, and the PR comment shows the errors.

**Fallbacks:**

- **Category:** DTCG type, then name prefix, then name rule, then value shape, then peers with the same value, then Unclassified. The Properties table records which step decided.
- **Value:** `var(--x, fallback)` is used when `--x` is missing.
- **Mode:** a missing dark or brand value inherits the default.
- **Export:** every `var()` in `tokens.css` carries the resolved value as its fallback.
- **Report:** a page that fails to draw shows an error box, and the rest of the report still works.

## Guardrails

Set under `guardrails` in `design-library.config.json`. The defaults follow Figma variables and Tokens Studio:

| Setting | Default | Why |
|---|---|---|
| `maxModesPerCollection` | 40 | Figma's limit per collection |
| `maxVariablesPerCollection` | 5000 | Figma's limit per collection |
| `maxModeNameLength` | 40 | Longer names are cut or rejected on export |
| `forbiddenNameChars` | `.{}` | `.` splits a path; `{ }` mark an alias |
| `forbidLeadingDollar` | true | `$` is reserved for `$value`, `$type` … |
| `maxNameLength` | 120 | Readability |
| `nameStyle` | `kebab` | One naming style (`kebab`, `camel`, `snake` or `any`); Tailwind's `--` sub-properties are allowed |
| `modeNameStyle` | `lowercase` | Mode names read the same everywhere |
| `maxAliasDepth` | 3 | primitive ← semantic ← component |
| `maxGroupDepth` | 6 | Keeps the tree navigable |
| `requireDescription` | `[]` | For example `["semantic", "component"]` |
| `severity` | `warning` | Set to `error` to block with `--strict` |

## Duplicates

When several tokens are defined separately with the same value, each shows its share of all uses in that group (counting uses through aliases). The most used one is marked canonical. An unlabelled duplicate, such as a raw `--c1: #2563eb`, gets a likely role from its peers ("likely Action & brand, like --color-primary"). It is also flagged when it matches a brand value.

## Documenting (no code, no CSS)

| To document | Write |
|---|---|
| A token | A comment on the line above it (`/* Main action colour */`), or `"tokens": { "--color-primary": "…", "--space-*": "…" }` in `design-library.docs.json` |
| A set or group | `"collections": { "color": "…", "spacing.padding": "…" }` (markdown) |
| A component | `"components": { "Button": { "status", "description", "do": [], "dont": [], "a11y" } }` |
| A page | A `.md` file in `docs/design-library/` with optional front matter `title`, `group`, `order`. `group: Library` puts it at the top of the menu |

To add a generated page from code, push `{ id, group, title, blocks }` to `EXTRA_PAGES` in `render-html.mjs` (block types `md`, `note`, `h`, `stats`, `chips`, `table`, `html`).

## Extending

- **Token type:** add a group to `COLLECTIONS` in `taxonomy.mjs`, add a row to `CASES` in `test.mjs`, then run `node scripts/design-library/test.mjs`.
- **Audit rule:** add a `report(...)` call in `core.mjs` and its explanation in `RULES` in `validate.mjs`.
- **Move one token:** `overrides.category` / `overrides.tier` in the config.

## Commands

```bash
node scripts/design-library/install.mjs [--hook] [--dry-run]      # one-time setup
node scripts/design-library/test.mjs                              # self-test (also runs in CI)
node scripts/design-library/build-model.mjs [--strict] [--quiet] [--no-cache]
node scripts/design-library/build-model.mjs --update-baseline     # accept current problems
node scripts/design-library/build-model.mjs --impact --color-primary
node scripts/design-library/build-model.mjs --restore
```

Exit codes: 0 ok · 1 new errors with `--strict`, coverage below `minCoverage`, or `onError: fail` · 2 crash or Node older than 18.

## Limits

- Static analysis: CSS-in-JS (styled-components, Emotion) and class names built at runtime are not read. Point `tokenModules` at theme objects instead.
- Layers, roles, kits and icon buttons are inferred from names and folders. Correct them with `layers`, `surfaces` and `overrides` in the config.
- Colour science uses sRGB. `lab()`, `lch()` and `hwb()` values are shown but not measured.
- Library icons (lucide and others) are listed by name and usage, but not drawn: the package is not loaded. Repo SVGs are drawn.
- `autoImportTokenModules` imports files named `tokens.js` / `theme.js`, which runs them. Turn it off in the config if you would rather not.
