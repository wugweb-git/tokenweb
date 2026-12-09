---
name: design-library
description: Run, read and extend this repo's design library, built by the design-library kit in action mode (wugweb-git/tokenweb). Use when asked to rebuild the design library, check tokens, explain a validation error, document a token or component, change guardrails, or restore the last good output.
---

# Design library

This repo runs the design-library kit as a GitHub Action (`.github/workflows/design-library.yml` calls `wugweb-git/tokenweb@dlk/v3`). No scanner code lives here; the npm scripts fetch the released kit with `npx`. The scan reads the repo (CSS, SCSS, Less, Tailwind, DTCG, Tokens Studio, Figma variables, YAML, Android, iOS, Storybook, design-guide markdown, components, SVG icons) and writes `design-library/`: `index.html`, `design-library.json`, `tokens.dtcg.json`, `tokens.studio.json`, `component-tokens.json`, `exports/`, `diagnostics.json`, `status.json`, `CHANGES.md`.

This repo's own choices: `design-library.config.json` (folders, layers, kits, overrides, guardrails), `design-library.docs.json` (text for tokens, components and pages), `design-library.baseline.json` (accepted problems).

## Run it

```bash
npm run design-library              # scan
npm run design-library:strict       # scan, fail on new errors
npm run design-library:restore      # put back the last clean output
npm run design-library:baseline     # accept current problems (only when the user asks)
npm run design-library:tune -- --dry-run   # setup hints: which are safe, which need the user's decision
npm run design-library:doctor       # health check with a fix for each problem
```

Exit codes: 0 ok · 1 new errors with strict (compared with `design-library.baseline.json`), coverage below `minCoverage`, or `onError: fail` · 2 crash.

## Read the result

1. Read `design-library/status.json` first. `ok` means the output is new and clean. `kept-last-good` means structural errors were found: the main output is the previous good run and the new result is in `design-library/partial/`. `partial` means errors were found and written anyway. `crashed` means nothing was replaced.
2. Read the diagnostics for the run that matters: `partial/diagnostics.json` when the status is `kept-last-good`, otherwise `diagnostics.json`. Each entry has `severity`, `code`, `message`, `file`, `line`, `fix`. Fix `structural: true` entries first.
3. Diagnostics carry `new: true` when they are not in the baseline. Lead with new problems; old ones are accepted debt.
4. Report numbers, not impressions: "3 errors (2 structural), 14 warnings; css-unclosed-block in src/styles/a.css:40".

## Rules

- Never edit `design-library/` by hand; it is generated. CI commits it on the default branch.
- Change the scan's behaviour through `design-library.config.json`, not by copying the kit into the repo.
- Kit changes belong in the kit (wugweb-git/tokenweb, branch design-library-kit), never in this repo.
