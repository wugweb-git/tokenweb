# Design-library kit

A drop-in kit that runs as a GitHub Action in **your** repo. On every push it scans the code and rebuilds the design library: tokens grouped by category and layer, components with their variants and states, mobile, desktop and PWA differences, a readable report and DTCG, Tokens Studio, CSS, SCSS, TS and Tailwind exports.

**This is not TokenWeb.** TokenWeb is a separate Cloudflare project. The kit only shares its GitHub repo, on its own branch, `design-library-kit`, which has no history in common with TokenWeb and can never be merged into it (see [Partition](#partition)).

## Install in a repo

```bash
cd path/to/your-repo
npx github:wugweb-git/tokenweb#design-library-kit .            # or: node setup.mjs .
npx github:wugweb-git/tokenweb#design-library-kit . --dry-run  # see the plan first
npx github:wugweb-git/tokenweb#design-library-kit . --auto     # the whole first setup, committed locally
```

Add `--hosts` so the kit's own commits never start app builds or deploys: it sets the skip rule for Vercel, Netlify or Cloudflare Workers (Workers by API with `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, otherwise it prints the dashboard steps). Without the flag, setup still reports what each host needs.

Add `--pages` to publish the library at `https://<owner>.github.io/<repo>/` (the report, its data and exports, rebuilt on every push to the default branch).

With `--auto` it also creates a `design-library/setup` branch, scans, applies the safe setup hints, saves the baseline and commits the kit files. It never pushes; it prints the push command and the few decisions left for you (which layer a folder is, what role a colour has).

Options: `--base <branch>` (where the setup branch starts), `--branches main,dev` (which branches the workflow runs on), `--hook` (pre-commit hook), `--force` (overwrite files that differ), `--no-verify-pins`.

Without `--auto`, follow the "Next" lines it prints: create a branch, run `npm run design-library`, then `npm run design-library:tune` to apply the setup hints, save a baseline, commit and push. `npm run design-library:doctor` checks the install at any time and gives the fix for each problem. Don't commit the `design-library/` output folder yourself; the workflow commits it after each clean run on the default branch.

The repo is public, so `npx github:` needs no sign-in. You can also download the zip from the [Releases](https://github.com/wugweb-git/tokenweb/releases) page and run `node setup.mjs <repo>`.

## Update a repo that already has it

```bash
npx github:wugweb-git/tokenweb#design-library-kit . --update          # or --update --auto: own branch, scan, commit
```

Each repo also gets a weekly check (`.github/workflows/design-library-update.yml`) that opens this update as a pull request when a new kit is released. Allow it in Settings → Actions → General → "Allow GitHub Actions to create and approve pull requests". GitHub's built-in token can't change workflow files, so when a release changes them the pull request leaves them out and says so, unless you add a `DESIGN_LIBRARY_UPDATE_TOKEN` secret (fine-grained, this repo only: Contents, Pull requests and Workflows, read and write).

The update replaces the scanner, workflows, Dependabot file and skill. It keeps the repo's `design-library.config.json`, `design-library.docs.json`, baseline and the workflow's branch list.

## Previews

- Empty template (the kit on an empty repo): https://wugweb-git.github.io/tokenweb/
- Sample template (the kit on a small made-up app, with the example config and docs): https://wugweb-git.github.io/tokenweb/sample/

Both are rebuilt from this branch whenever `kit/` or `examples/` change, so they always show the current template. Build them locally with `.github/build-previews.sh`.

## What is in this branch

| Path | What it is |
|---|---|
| `setup.mjs` | Installer and updater |
| `kit/` | Exactly what lands in a target repo |
| `examples/` | Sample config (overrides), sample docs, contributing guide, and `sample-project/`, the made-up app the sample preview is built from |
| `partition/` | Guard script, pre-push hook, the TokenWeb-side guard files |
| `.github/workflows/` | This branch's own CI, release, partition guard and the template previews |
| `.github/build-previews.sh` | Builds the two previews from the kit's current code |
| `.github/rulesets/` | Branch and tag rules to import on GitHub |

## Releases

Bump `VERSION`, `package.json` and `kit/scripts/design-library/VERSION`, add a section to `CHANGELOG.md`, then push a tag `dlk-vX.Y.Z` from this branch. The release workflow tests the kit and publishes a GitHub Release with the zip.

## Partition

The kit and TokenWeb share one GitHub repo but are separate projects. Three layers stop them from ever mixing:

1. **No shared history.** `design-library-kit` is an orphan branch. GitHub won't open a pull request between branches with unrelated histories.
2. **Partition guard** (`partition/guard.sh`, workflow job `partition-guard`). It fails when a branch holds both marker files (`.partition-design-library-kit` and `.partition-tokenweb`), has neither, has more root commits than its marker allows (any merge of the two histories adds one, even if a marker is deleted), or when a pull request's base and head belong to different partitions. Rulesets make `partition-guard` a required check and block deleting or force-pushing the branch.
3. **Local pre-push hook** (`partition/pre-push`), so a mixed branch is refused before it leaves your machine.

TokenWeb's side of the guard (`partition/tokenweb/`) adds its marker and the same workflow to TokenWeb's own branches. It is added there only by a pull request the TokenWeb owner approves.
