# Design-library kit

A GitHub Action (and its installer) for **your** repo. On every push it scans the code and rebuilds the design library: tokens grouped by category and layer, components with their variants and states, mobile, desktop and PWA differences, a readable report and DTCG, Tokens Studio, CSS, SCSS, TS and Tailwind exports.

**This is not TokenWeb.** TokenWeb is a separate Cloudflare project. The kit only shares its GitHub repo, on its own branch, `design-library-kit`, which has no history in common with TokenWeb and can never be merged into it (see [Partition](#partition)).

## Install in a repo

```bash
cd path/to/your-repo
npx -y https://github.com/wugweb-git/tokenweb/releases/latest/download/design-library-kit.tgz . --ship
```

That one command, with `gh` signed in: makes a `design-library/setup` branch, adds the kit, scans, applies the safe setup hints, saves the baseline, commits, pushes, opens the pull request, waits for the first Design library run and prints its result. What's left for a person is listed in the pull request (which layer a folder is, what role a colour has).

Add `--hosts` so the kit's own commits never start app builds or deploys: it sets the skip rule for Vercel, Netlify or Cloudflare Workers (Workers by API with `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, otherwise it prints the dashboard steps). Without the flag, setup still reports what each host needs.

`--pages` publishes the library at `https://<owner>.github.io/<repo>/` (the report, its data and exports, rebuilt on every push to the default branch).

The package URL is always the latest release; it installs a tested, released kit, not the branch head. Shorter variants:

```bash
npx -y <package url> . --dry-run   # see the plan first
npx -y <package url> . --auto      # everything up to the commit; you push
npx -y <package url> .             # only add the files; follow the "Next" lines
```

### Action mode (default) and copy mode

New installs use **action mode**: the repo's workflow calls the kit as a GitHub Action, `uses: wugweb-git/tokenweb@dlk/v3`. No scanner files are copied in. The repo keeps only its own choices: `design-library.config.json`, `design-library.docs.json`, `design-library.baseline.json`. `dlk/v3` follows every 3.x release, so updates reach the repo with no pull request. Use `--pin` to pin one release (`@dlk-v3.0.0`) and update by hand instead. Locally, the npm scripts run the released kit with `npx` (`npm run design-library`, `:tune`, `:doctor` and the rest).

**Copy mode** (`--mode copy`) copies the scanner into `scripts/design-library/`, as 2.x did. Use it for a repo that must not run code from outside the repo in CI. Copied installs stay copy mode on `--update` unless you pass `--mode action`, which switches them: it removes `scripts/design-library/` and the weekly update workflow and points the npm scripts at the released kit.

### Presets

Setup starts the repo's config from presets, so the same decision isn't made twice:

- `capacitor` applies by itself when `@capacitor/core` or `capacitor.config.*` is found: it excludes `android/` and `ios/` (generated native shells).
- `design-sync` applies by itself when `.design-sync/` or `.ds-sync/` exists: it excludes those copies.
- `--preset wugweb` adds Wugweb's shared defaults. `--preset ./file.json`, an `https://` URL, or another repo's `design-library.config.json` work too.

`--no-presets` turns the automatic ones off. See [presets/README.md](presets/README.md).

### Options

`--ship`, `--auto`, `--dry-run`, `--mode action|copy`, `--pin`, `--preset a,b`, `--no-presets`, `--hosts` (skip rules so the kit's commits never start app builds), `--pages` (publish the library at `https://<owner>.github.io/<repo>/`), `--base <branch>` (where the setup branch starts), `--branches main,dev` (which branches the workflow runs on), `--hook` (pre-commit hook), `--force` (overwrite files that differ), `--no-verify-pins`.

`npm run design-library:doctor` checks the install at any time and gives the fix for each problem. Don't commit the `design-library/` output folder yourself; the workflow commits it after each clean run on the default branch.

Unreleased kit (the branch head), for testing a change before it's released: `npx github:wugweb-git/tokenweb#design-library-kit <repo>`.

## Update a repo that already has it

**Action mode:** nothing to do for releases of the same major version; the next run uses them. For a new major version (`dlk/v4`), run `npx -y <package url> . --update`.

**Copy mode:**

```bash
npx -y https://github.com/wugweb-git/tokenweb/releases/latest/download/design-library-kit.tgz . --update   # or --update --ship
```

Each copy-mode repo also gets a weekly check (`.github/workflows/design-library-update.yml`) that opens this update as a pull request when a new kit is released. Allow it in Settings → Actions → General → "Allow GitHub Actions to create and approve pull requests" (`--ship` turns this on). GitHub's built-in token can't change workflow files, so when a release changes them the pull request leaves them out and says so, unless you add a `DESIGN_LIBRARY_UPDATE_TOKEN` secret (fine-grained, this repo only: Contents, Pull requests and Workflows, read and write).

The update replaces the scanner, workflows, Dependabot file and skill. It keeps the repo's `design-library.config.json`, `design-library.docs.json`, baseline and the workflow's branch list.

## Previews

- Empty template (the kit on an empty repo): https://wugweb-git.github.io/tokenweb/
- Sample template (the kit on a small made-up app, with the example config and docs): https://wugweb-git.github.io/tokenweb/sample/

Both are rebuilt from this branch whenever `kit/` or `examples/` change, so they always show the current template. Build them locally with `.github/build-previews.sh`.

## What is in this branch

| Path | What it is |
|---|---|
| `setup.mjs` | Installer and updater; also runs the kit's tools (`scan`, `tune`, `doctor`, `test`) for action-mode repos |
| `action.yml` | The kit as a GitHub Action (action mode) |
| `templates/action/` | The workflow and skill an action-mode repo gets |
| `presets/` | Starting settings for new configs |
| `kit/` | The scanner; exactly what lands in a copy-mode repo |
| `examples/` | Sample config (overrides), sample docs, contributing guide, and `sample-project/`, the made-up app the sample preview is built from |
| `partition/` | Guard script, pre-push hook, the TokenWeb-side guard files |
| `.github/workflows/` | This branch's own CI, release, partition guard and the template previews |
| `.github/build-previews.sh` | Builds the two previews from the kit's current code |
| `.github/rulesets/` | Branch and tag rules to import on GitHub |
| `.github/kit-status.sh` | Prints the kit's live state from GitHub |
| `AGENTS.md` | Rules and checks for agents working on this branch |

## Releases

Bump `VERSION`, `package.json` and `kit/scripts/design-library/VERSION`, add a section to `CHANGELOG.md`, then push a tag `dlk-vX.Y.Z` from this branch. The release workflow tests the kit, publishes a GitHub Release with the zip and the npm package (`design-library-kit.tgz`, the install URL above), and moves the `dlk/vX` branch that action-mode repos follow. A release reaches every action-mode repo on its next run, so tag only what has passed Kit CI.

## Partition

The kit and TokenWeb share one GitHub repo but are separate projects. Three layers stop them from ever mixing:

1. **No shared history.** `design-library-kit` is an orphan branch. GitHub won't open a pull request between branches with unrelated histories.
2. **Partition guard** (`partition/guard.sh`, workflow job `partition-guard`). It fails when a branch holds both marker files (`.partition-design-library-kit` and `.partition-tokenweb`), has neither, has more root commits than its marker allows (any merge of the two histories adds one, even if a marker is deleted), or when a pull request's base and head belong to different partitions. Rulesets make `partition-guard` a required check and block deleting or force-pushing the branch.
3. **Local pre-push hook** (`partition/pre-push`), so a mixed branch is refused before it leaves your machine.

TokenWeb's side of the guard (`partition/tokenweb/`) adds its marker and the same workflow to TokenWeb's own branches. It is added there only by a pull request the TokenWeb owner approves.
