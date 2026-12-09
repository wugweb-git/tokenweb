# Presets

Starting settings that setup merges into a new repo's `design-library.config.json`, so the same decision is never made twice.

| Preset | Applied | What it sets |
|---|---|---|
| `capacitor` | Automatically, when `@capacitor/core` is a dependency or `capacitor.config.*` exists | Excludes `android/` and `ios/` (generated native shells), only those that exist |
| `design-sync` | Automatically, when `.design-sync/` or `.ds-sync/` exists | Excludes those copy folders |
| `wugweb` | With `--preset wugweb` | Wugweb's shared defaults |

- Add your own: `--preset path/to/settings.json` or `--preset https://…/settings.json`. Several: `--preset wugweb,./team.json`.
- Reuse another repo's decisions: `--preset ../other-repo/design-library.config.json`.
- Skip the automatic ones: `--no-presets`.
- Presets only shape a new config. `--update` never changes a repo's config.

Merging: lists are combined without duplicates, objects are merged key by key, and a later preset wins on a plain value. Keys starting with `$` are ignored.
