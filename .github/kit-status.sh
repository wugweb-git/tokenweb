#!/usr/bin/env bash
# Prints the kit's live state from GitHub, for the status section of the product doc. Needs gh, signed in.
set -uo pipefail
R=wugweb-git/tokenweb
tip=$(gh api repos/$R/branches/design-library-kit -q .commit.sha | cut -c1-7)
echo "Kit branch tip: $tip ($(gh api repos/$R/contents/VERSION?ref=design-library-kit -q .content | base64 -d))"
gh release list -R $R -L 1 --json tagName,publishedAt -q '.[] | "Latest release: \(.tagName) (\(.publishedAt[:10]))"'
tag=$(gh release list -R $R -L 1 --json tagName -q '.[0].tagName')
gh release view "$tag" -R $R --json assets -q '.assets[] | "  asset: \(.name) \(.size) bytes"'
for b in $(git ls-remote --heads https://github.com/$R 'dlk/v*' | awk '{print $2}' | sed 's|refs/heads/||'); do echo "Floating branch $b: $(gh api repos/$R/branches/$b -q .commit.sha | cut -c1-7)"; done
echo "Runs on the tip:"; gh run list -R $R --branch design-library-kit -L 6 --json workflowName,conclusion,headSha -q '.[] | "  \(.workflowName): \(.conclusion) (\(.headSha[:7]))"'
for u in https://wugweb-git.github.io/tokenweb/ https://wugweb-git.github.io/tokenweb/sample/; do echo "Preview $u: $(curl -s -o /dev/null -w '%{http_code}' "$u")"; done
echo "Open pull requests into design-library-kit:"; gh pr list -R $R --base design-library-kit --json number,title -q '.[] | "  #\(.number) \(.title)"'
