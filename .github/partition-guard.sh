#!/usr/bin/env bash
# Partition guard: the design-library-kit branch and TokenWeb's branches share one repo but must never merge.
# A ref passes when it carries exactly one partition marker and its history has no extra root commits
# (merging unrelated histories always adds a root). For pull requests, base and head must be the same partition.
#
#   partition/guard.sh [ref]                     check one ref (default HEAD)
#   BASE_REF=main partition/guard.sh <head-ref>  also check a pull request's base
#
# A marker file may contain "allowed-roots: N" when a partition legitimately has N roots (default 1).
set -euo pipefail
KIT=.partition-design-library-kit
TW=.partition-tokenweb
ref="${1:-HEAD}"

fail() { echo "::error title=Partition guard::$1"; echo "Partition guard failed: $1" >&2; exit 1; }
has() { git cat-file -e "$1:$2" 2>/dev/null; }
partition_of() {
  local r="$1" p=""
  if has "$r" "$KIT"; then p=design-library-kit; fi
  if has "$r" "$TW"; then
    [ -n "$p" ] && fail "$r contains both $KIT and $TW: it mixes design-library-kit and TokenWeb. Undo the merge."
    p=tokenweb
  fi
  [ -n "$p" ] || fail "$r has no partition marker ($KIT or $TW). Every branch in this repo must carry one."
  echo "$p"
}
allowed_roots() {
  local r="$1" f="$2" n
  n=$(git show "$r:$f" 2>/dev/null | sed -n 's/^allowed-roots:[[:space:]]*\([0-9][0-9]*\).*/\1/p' | head -1)
  echo "${n:-1}"
}

# Pull requests: every root commit of the head must also be a root of the base. Unrelated histories
# (design-library-kit into TokenWeb, or the reverse) always fail this, marker or not.
if [ -n "${BASE_REF:-}" ]; then
  base="origin/$BASE_REF"
  git rev-parse --verify -q "$base" >/dev/null || git fetch --no-tags -q origin "$BASE_REF:refs/remotes/origin/$BASE_REF"
  extra=$(comm -23 <(git rev-list --max-parents=0 "$ref" | sort -u) <(git rev-list --max-parents=0 "$base" | sort -u))
  [ -z "$extra" ] || fail "This pull request brings in history that $BASE_REF does not share (root $(echo "$extra" | head -1 | cut -c1-12)). design-library-kit and TokenWeb branches must never merge."
  if ! has "$ref" "$KIT" && ! has "$ref" "$TW"; then
    echo "Partition guard passed: $ref has no marker yet but shares $BASE_REF's history. Merge $BASE_REF into it to pick up the marker."
    exit 0
  fi
fi

part=$(partition_of "$ref")
marker=$([ "$part" = design-library-kit ] && echo "$KIT" || echo "$TW")
roots=$(git rev-list --max-parents=0 "$ref" | sort -u | wc -l | tr -d ' ')
allowed=$(allowed_roots "$ref" "$marker")
[ "$roots" -le "$allowed" ] || fail "$ref has $roots root commits (allowed: $allowed). Its history was merged with an unrelated branch, which is how design-library-kit and TokenWeb would mix."

if [ -n "${BASE_REF:-}" ] && { has "$base" "$KIT" || has "$base" "$TW"; }; then
  # (A base without a marker yet, such as main before its guard PR merges, is covered by the root check above.)
  bpart=$(partition_of "$base")
  [ "$bpart" = "$part" ] || fail "This pull request goes from $part into $bpart. design-library-kit and TokenWeb branches must never merge."
fi
echo "Partition guard passed: $ref is $part (roots: $roots of $allowed allowed)."
