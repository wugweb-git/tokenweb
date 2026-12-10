# Notes for agents working on this branch

This branch (`design-library-kit` of `wugweb-git/tokenweb`) is the design-library kit: a GitHub Action and installer that scans a repo's code and builds its design library. It is **not TokenWeb** and shares no history with it.

## Rules

- Never merge this branch into TokenWeb or the reverse. The partition guard (`partition/guard.sh`) and the rulesets enforce it; don't weaken them.
- Changes go in by pull request into `design-library-kit`. Kit CI and the partition guard must pass. Don't force-push.
- Never install the kit in the TokenWeb repo; `setup.mjs` refuses to.
- Don't put the text "skip ci" (in square brackets) anywhere in a commit message you push, not even in the body. GitHub then skips every workflow and the pull request gets no checks.
- `dlk-vX.Y.Z` tags can't be moved or deleted (ruleset). A tag publishes a release, moves `dlk/vX`, and reaches every action-mode repo on its next run. Ask the owner before tagging.
- `design-library/` in a target repo is generated: never edit it by hand, and never delete `design-library/.last-good/`.

## Layout

| Path | What it is |
|---|---|
| `setup.mjs` | Installer, updater, and the `scan`/`test`/`tune`/`doctor`/`hosts` commands for action-mode repos |
| `action.yml` | The kit as a composite action |
| `kit/` | The scanner (`kit/scripts/design-library/`) and what a copy-mode repo gets |
| `templates/action/` | Workflow and skill for action-mode repos |
| `presets/` | Starting settings merged into a new config |
| `examples/` | Example config and docs, and `sample-project/` for the sample preview |
| `.github/build-previews.sh` | Builds the two Pages previews from the code |
| `.github/check-report.mjs` | Checks a built report: links reach real pages and anchors, no id repeated in a page, no skipped heading level |
| `.github/check-tailwind-fixture.mjs` | Scans `.github/fixtures/tailwind-v4` and checks Tailwind v4 + shadcn patterns are read right |
| `.github/kit-status.sh` | Prints the kit's live state from GitHub (release, CI, previews, open pull requests) |

## Check your work

```bash
node kit/scripts/design-library/test.mjs   # self-test, must pass
bash partition/guard.sh HEAD                # partition guard
.github/build-previews.sh /tmp/site         # both previews
node .github/check-report.mjs /tmp/site/index.html /tmp/site/sample/index.html   # after building the previews
node .github/check-tailwind-fixture.mjs     # Tailwind v4 + shadcn fixture, must pass
bash .github/kit-status.sh                  # live state, for the Notion status section
```

## Release

Bump `VERSION`, `kit/scripts/design-library/VERSION` and `package.json` together, add a `CHANGELOG.md` entry, merge, then (with the owner's OK) push the tag `dlk-vX.Y.Z` at the branch tip. `kit-release.yml` tests, installs the packed tarball into a clean repo in both modes, attaches the zip and tarballs, and moves `dlk/vX`.

Product doc: the "Design-library kit" page in Notion (Wugweb HQ).
