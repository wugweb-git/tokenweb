#!/usr/bin/env bash
# Builds the two GitHub Pages previews from the kit's current code, so they always show today's template:
#   <out>/          the empty template: the kit run on an empty repo with the starter config
#   <out>/sample/   the sample template: the kit run on examples/sample-project with the example config and docs
# Usage: .github/build-previews.sh [out-dir]   (default: _site)
set -euo pipefail
KIT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$(mkdir -p "${1:-$KIT/_site}" && cd "${1:-$KIT/_site}" && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# $1: a folder (its name becomes the report title); $2: where its site goes
build() {
  (cd "$1" && git init -q && git add -A && git -c user.email=preview@example.com -c user.name=preview commit -q --allow-empty -m preview)
  node "$KIT/kit/scripts/design-library/build-model.mjs" --root "$1" --quiet
  mkdir -p "$2"
  (cd "$1/design-library" && cp -r index.html ./*.json ./*.md exports "$2/" 2>/dev/null || true)
  rm -f "$2/status.json.tmp"
  test -s "$2/index.html"
}

E="$TMP/empty-template"; mkdir -p "$E"
cp "$KIT/kit/design-library.config.json" "$KIT/kit/design-library.docs.json" "$E/"
build "$E" "$OUT"

S="$TMP/sample"; mkdir -p "$S"
cp -r "$KIT/examples/sample-project/." "$S/"
cp "$KIT/examples/design-library.config.sample.json" "$S/design-library.config.json"
cp "$KIT/examples/design-library.docs.sample.json" "$S/design-library.docs.json"
cp -r "$KIT/examples/docs" "$S/docs"
build "$S" "$OUT/sample"

touch "$OUT/.nojekyll"
echo "Built $OUT (empty template) and $OUT/sample (sample template) with kit $(cat "$KIT/VERSION")"
