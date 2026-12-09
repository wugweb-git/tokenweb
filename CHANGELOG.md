# Changelog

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
