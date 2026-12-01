---
name: design-library
description: Run, read and extend this repo's design-library scanner (scripts/design-library). Use when asked to rebuild the design library, check tokens, explain a validation error, add a token type, document a token or component, change guardrails, or restore the last good output.
---

# Design library

The scanner in `scripts/design-library/` reads the repo (CSS, SCSS, Less, Tailwind, DTCG, Tokens Studio, Figma variables, YAML, Android, iOS, Storybook, design-guide markdown, components, SVG icons) and writes `design-library/`: `index.html`, `design-library.json`, `tokens.dtcg.json`, `tokens.studio.json`, `component-tokens.json`, `exports/`, `diagnostics.json`, `status.json`, `CHANGES.md`.

## Run it

```bash
node scripts/design-library/test.mjs                    # self-test; must pass before trusting output
node scripts/design-library/build-model.mjs             # scan; add --strict to fail on errors
node scripts/design-library/build-model.mjs --impact --color-primary   # what moves if a token changes
node scripts/design-library/build-model.mjs --restore   # put back the last clean output
node scripts/design-library/build-model.mjs --update-baseline   # accept current problems (only when the user asks)
npx github:wugweb-git/tokenweb#design-library-kit . --update   # upgrade the kit, keeping config, docs and baseline
node scripts/design-library/tune.mjs --dry-run                  # setup hints: which are safe, which need the user's decision
node scripts/design-library/doctor.mjs                          # health check with a fix for each problem
```

Exit codes: 0 ok · 1 new errors with `--strict` (compared with `design-library.baseline.json`), coverage below `minCoverage`, or `onError: fail` · 2 crash.

## Read the result

1. Read `design-library/status.json` first. `ok` means the output is new and clean. `kept-last-good` means structural errors were found: the main output is the previous good run and the new result is in `design-library/partial/`. `partial` means errors were found and written anyway (`onError: write-partial`). `crashed` means nothing was replaced.
2. Read the diagnostics for the run that matters: `partial/diagnostics.json` when the status is `kept-last-good`, otherwise `diagnostics.json`. Each entry has `severity`, `code`, `message`, `file`, `line`, `fix`. Fix `structural: true` entries first; they stop the output being replaced.
3. Diagnostics carry `new: true` when they are not in the baseline. Lead with new problems; old ones are accepted debt.
4. Report numbers, not impressions: "3 errors (2 structural), 14 warnings; css-unclosed-block in src/styles/a.css:40".

## Fix common problems

| Code | What to do |
|---|---|
| `css-unclosed-block`, `css-stray-brace`, `json-syntax`, `yaml-syntax` | Fix the file at the line shown, then rerun |
| `alias-cycle` | Point one token in the loop at a raw value |
| `category-mismatch` | Rename the token, or add `overrides.category` in `design-library.config.json` |
| `guard-*` | Rename to meet the guardrail, or change the limit under `guardrails` in the config |
| `a11y-icon-button-label` | Add `aria-label` or visually hidden text to the icon-only button |
| `guide-mismatch` | Ask which is right, the design guide or the code; do not guess |

Never edit files in `design-library/` by hand; they are regenerated.

## Extend it

- **New token type:** add a group to `COLLECTIONS` in `scripts/design-library/taxonomy.mjs` (id, title, `name` regex, optional `value` regex, `props`, `strip`). Add a row to `CASES` in `test.mjs` with a name, value and expected category, then run the test.
- **Document a token:** a comment on the line above the declaration, or `"tokens": { "--name": "…" }` in `design-library.docs.json` (wildcards allowed).
- **Document a component:** `"components": { "Button": { "status", "description", "do", "dont", "a11y" } }` in `design-library.docs.json`.
- **New page:** a markdown file in `docs/design-library/` with optional front matter `title`, `group`, `order`.
- **New audit rule:** add a `report(...)` call in `core.mjs` (validation section) and its explanation in `RULES` in `validate.mjs`.
- **Guardrails:** `guardrails` in `design-library.config.json`: `maxModesPerCollection` (40), `maxVariablesPerCollection` (5000), `maxModeNameLength` (40), `forbiddenNameChars` (`.{}`), `nameStyle`, `modeNameStyle`, `maxAliasDepth`, `maxGroupDepth`, `requireDescription`, `severity`.

## Rules

- Run `test.mjs` after any change to `taxonomy.mjs`, `color.mjs`, `scales.mjs`, `icons.mjs` or `validate.mjs`.
- Do not loosen a guardrail or add an override just to silence a finding; fix the token unless the user says otherwise.
- Do not delete `design-library/.last-good/`; it is the restore point.
- Do not update the baseline to make a check pass. Updating it is the user's decision, in its own commit.
