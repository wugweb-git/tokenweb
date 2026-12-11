# Changelog

## Unreleased

Fixes from scanning five Tailwind v4 / shadcn repos (ikan2, hr_web, Docweb, Stayweb, thinkweb). Errors across them: 28 → 0.

- `@theme inline { --x: var(--x) }` (and the same line in a compiled `@layer theme`) passes a variable through to Tailwind; it is no longer reported as an alias cycle and an unresolved value (Stayweb 17 + 17, Docweb 4 + 4, hr_web 4 + 4 → 0).
- CSS reader: `/*` inside a quoted string (`@source './**/*.{ts,tsx}'`) is not a comment, and backslash escapes in selectors (`.\@container\/card`, `.content-\[\'\'\]`) no longer open a string. hr_web's stylesheet was read only to line 379 of 3,330; it is now read to the end.
- `tailwind.config.ts` files that call `require()` inside an ES module load: the scan supplies `require`, and a plugin that isn't installed is read as empty and named in a `config-packages-skipped` note (thinkweb: theme now read, 43 → 83 tokens). Settings such as `container.center: true` are not read as tokens.
- `--*-timing-function` is an easing, not a duration (no more `invalid-duration` on `cubic-bezier(...)`).
- A committed Tailwind build (it starts with `/*! tailwindcss v`) is skipped when its source is in the repo, with a `compiled-css-skipped` note. hr_web: 10 conflicting definitions → 0, and 28 Tailwind defaults no longer listed as project tokens.
- Contrast: opacity is applied (`bg-accent/10` is painted at 10% over the page colour). A solid colour on itself, and a see-through background that comes out at 1:1, are listed as not checked instead of failing at 1:1 (52 such rows across the five repos → 0).
- Coverage counts Tailwind classes as well as CSS declarations: a class on a project token or on Tailwind's own scale uses tokens, an arbitrary value (`p-[13px]`) doesn't. The validation page says what was counted. ikan2 25.2% → 80.2%, Docweb 31.4% → 96.2%, Stayweb 36.9% → 93.5%, thinkweb 0% → 94.2%.
- Every component keeps its own name and page: one `Route` per route file in one folder used to share a name, so 43 of ikan2's 44 `Route` components shared one name and one page.
- Menu labels never repeat within a folder: tokens show their full name when the short one would clash (`color-ring` and `ring`, not `ring` twice) or would drop the token's own last word; same-named components show their file. Repeated labels: ikan2 158/394, Docweb 124/417, Stayweb 140/491, hr_web 68/302, thinkweb 2/171 → 0.
- Pre-commit hook: a hook written by a copy-mode install kept calling `node scripts/design-library/build-model.mjs` after the repo moved to action mode (3.0.0 removed that folder), so commits touching design files failed (ikan2). `setup --hook` now replaces that block with the action-mode one and keeps the rest of the hook; `doctor` flags such a hook instead of reporting it installed. Kit CI checks both, and that a second run changes nothing.
- Kit CI scans a Tailwind v4 + shadcn fixture holding each of these patterns (`.github/check-tailwind-fixture.mjs`, 23 checks); the self-test has 274 checks.

## 3.1.2

Fixes from the template audit of both previews (sample: 103 pages, 998 links).

- "On this page" links work: 277 of 326 pointed at a hidden copy on another page, because section ids repeat across pages and the page script looked them up in the whole document. It now looks inside the shown page (327 of 327 reach their section).
- Links that landed on Overview now go where they say: colour ramp links used `#` instead of `/` (12 in the sample), and links to token sets with no tokens (4 in the sample, 2 in the empty template) are plain text now.
- Phones: the search box was 4 px wide; it now has its own row. The menu took 447 of 812 px above every page; it is now behind a Menu button, closes when you pick a page and opens while you search.
- With no styles scanned, the overview no longer says "100% of styles use tokens"; it says no styles were scanned yet.
- Headings no longer skip a level: Markdown headings start at h2 on doc pages (h3 inside a section), and Do/Don't sit under a Usage heading.
- Kit CI checks every built report for links to missing pages or anchors, ids repeated within a page, skipped heading levels and a coverage figure with nothing scanned (`.github/check-report.mjs`).

## 3.1.1

- Fix: in action mode the "Commit outputs" step failed with a shell syntax error on the default branch (a comment swallowed the end of the line), so clean outputs weren't committed and Pages wasn't published. The scan itself ran. Kit CI now syntax-checks every shell step of the action and workflows, including steps that only run on a target repo's default branch.
- npx caches a package by its URL, so the fixed "latest" install URL could keep serving an old copy (seen: 3.0.0 after 3.1.0 was out). Setup and the `scan`/`tune`/`doctor`/`test`/`hosts` commands now check the newest release and, if they are older, run it from its own URL. The commands stay within their major version; pinned repos (`--pin`) and offline runs are left alone. Copies cached before 3.1.1 can't do this; clear them once with `rm -rf ~/.npm/_npx` (it's only npx's cache).
- Run from a folder that holds repos (not a repo itself), setup now lists them and prints the command with a real path, instead of only saying it isn't a git repository.

## 3.1.0

- Setup ends with a **Readiness** list: one line per thing the first run needs (self-test, pinned actions, the workflow's branches on GitHub, first scan, baseline, commit, decisions left, Pages, and with `--ship` the first run), each `ok`, `TODO` with its fix, or `--` when it couldn't be checked.
- `--pages` preflight: if the repo's `github-pages` environment limits which branches may deploy, setup adds the default branch (or says what to change), so the first publish doesn't fail.
- Each release installs the packed tarball into a clean repo, in action and copy mode, and checks the scan, the report label and doctor before anything is published.
- `AGENTS.md` for agents working on the kit, and `.github/kit-status.sh`, which prints the kit's live state from GitHub.

## 3.0.0

Faster, hands-off setup. No AI involved: every step is a fixed rule.

- **Action mode (new default).** The kit is now also a GitHub Action (`action.yml`). A new repo's workflow calls `uses: wugweb-git/tokenweb@dlk/v3` instead of copying the scanner in, so a repo gets 5 files (workflow, Dependabot, skill, config, docs) instead of 26, and every 3.x release reaches it on the next run with no pull request. `--pin` pins one release instead. Locally, the npm scripts run the released kit with `npx`. Copy mode is still there (`--mode copy`) and existing copied installs stay copied unless switched with `--update --mode action`.
- **`--ship`.** One command does the whole setup and hand-off: `--auto`, then push, open the pull request, wait for the first Design library run and print its result. Uses your `gh` sign-in. In copy mode it also allows Actions to open the weekly update pull requests. Plain `--auto` still never pushes.
- **Presets.** `capacitor` (excludes `android/`, `ios/`) and `design-sync` (excludes `.design-sync/`, `.ds-sync/`) apply by themselves when detected. `--preset wugweb` adds Wugweb's shared defaults; `--preset` also takes a file, a URL or another repo's config.
- **Install from the release.** The install command is now the latest release's package, `https://github.com/wugweb-git/tokenweb/releases/latest/download/design-library-kit.tgz`, so repos get a tested release, not the branch head. `doctor` recognises action mode and gives action-mode fixes.
- The kit's tools run from the package: `design-library-kit scan | test | tune | doctor`.
- Kit CI runs the action itself on the sample project, and installs in both modes.

## 2.2.0

- Hosting check (`npm run design-library:hosts`, and `setup --hosts`): finds where the repo deploys and keeps the kit's own commits from starting app builds. Vercel gets an `ignoreCommand` in `vercel.json` and Netlify a `build.ignore` in `netlify.toml`, each added only when the repo has none of its own. Cloudflare Workers gets build watch path exclusions by API (`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`), or dashboard steps without them. Cloudflare Pages and GitHub Actions need nothing. Setup runs the check on every install and update, and the doctor reports it.
- The workflow's output commit now starts with `[skip ci]`; Cloudflare Pages only skips a build when the flag comes first.

## 2.1.1

- The report's generator label now comes from the kit's `VERSION` file. Before, every `design-library.json` said `design-library@1.0.0` whatever kit was installed. Kit CI now checks the label matches.
- Two live previews, rebuilt from the kit's code whenever it changes: the empty template at `https://wugweb-git.github.io/tokenweb/` and a sample template at `https://wugweb-git.github.io/tokenweb/sample/`, built from a small made-up app in `examples/sample-project/` with the example config and docs. Kit CI builds both on every pull request.

## 2.1.0

- Data map: a new report page (Quality → Data map) lists every source the scan read in this repo, with how many files, tokens and components came from each, and which kinds of source aren't present. The same list is in `design-library.json` under `meta.sources`.
- Setup keeps the repo's linters and formatters off the kit: it adds `scripts/design-library/` and `design-library/` to `.prettierignore`, `.eslintignore`, `.stylelintignore` or `.biomeignore` when they exist, and to a single `ignores: [` list in `eslint.config.*`. Before, a repo that lints everything (ikan2) failed CI on the kit's own files.
- GitHub Pages: `setup --pages` publishes the library at `https://<owner>.github.io/<repo>/`. It turns Pages on with your `gh` sign-in, or prints the two commands. Only the default branch publishes, and only the report, data and exports go up, not the cache or backups. Before this change, Pages was attempted from any branch, so runs on other branches failed.

## 2.0.0

First release as a reusable kit, separate from any one repo.

- One setup command for any repo: `npx github:wugweb-git/tokenweb#design-library-kit <repo>`. It checks the repo and its branches on GitHub, never overwrites your files, checks the pinned Action versions exist, and runs the self-test.
- `--update` upgrades an installed kit and keeps that repo's config, docs and baseline.
- Neutral starter config and docs. Repo-specific settings are now only examples.
- The scan uses git's file list, so ignored folders such as `dist/` and `.next/` are skipped without config.
- A `public/` folder no longer makes a user kit. Admin and user kits are labelled only when both kinds of folder exist.
- Files that only wrap providers, context or routers are no longer counted as components.
- Setup hints on the Validation page: duplicate folders, near-empty native shells, folders with no layer, and colours used in only one role, each with a config snippet to paste.
- The pre-commit hook also installs in git worktrees.
- `setup --auto` does the whole first setup in one command: new branch, install, scan, apply the safe setup hints, scan again, save the baseline, commit locally. It never pushes, and lists what still needs a person's decision.
- `npm run design-library:tune` applies setup hints to the config instead of pasting them. Folder exclusions for copies and near-empty native shells are applied straight away; a folder's layer or a colour's role only with `--accept`. The config is checked first and the old one kept.
- `npm run design-library:doctor` checks an install end to end (Node, files, branches on GitHub, config, hook, last run, open hints, newer kit) and gives the fix for each problem.
- Weekly update check in each repo (`design-library-update.yml`): when a newer kit is released it opens a pull request, keeping the repo's config, docs and baseline.
- Copies of the whole tree, such as `.design-sync/src/...` beside `src/...`, are now found as duplicates.
- Partition guard: this branch and TokenWeb's branches share one repo and can never merge.
