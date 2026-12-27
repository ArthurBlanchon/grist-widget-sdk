#!/usr/bin/env bash
# Fails if what a release ships (the SDK, the CLI, the template it embeds, a
# catalog widget) changed against $BASE_REF without a .changeset/*.md file, if
# a component a new widget starts with, or registry.mjs, which copies them,
# changed and none names create-grist-widget, whose release alone gives them to
# npm, or if one names a package that no release versions. Single source of truth for
# this check -- run from two places that must never
# drift apart:
#   - the `changeset` job of .github/workflows/ci.yml (the actual PR gate)
#   - .githooks/pre-push (a local, best-effort early warning -- CI is what
#     actually blocks a merge; this just means you find out before you
#     push instead of after, and a pre-push hook only fires if it's wired
#     up, see the `prepare` script in the root package.json)
#
# Usage: scripts/check-changeset.sh [base-ref]  (default: main)
#
set -euo pipefail

BASE_REF="${1:-main}"

git fetch origin "$BASE_REF" --quiet
# CHANGELOG.md is changesets' own output, not source -- excluded so a bare
# changelog-file addition/edit (e.g. seeding a missing one) never
# spuriously demands a changeset for itself.
changed="$(git diff --name-only "origin/${BASE_REF}...HEAD" | grep -v '/CHANGELOG\.md$' || true)"
# A widget's own source, and what the widgets share: not their specs nor tests.
widgets="$(echo "$changed" | grep -E '^widgets/(_shared|[^/]+/(src|public))/' | grep -vE '(\.md|\.test\.tsx?)$' || true)"
echo "Changed files (vs origin/${BASE_REF}):"
echo "$changed"

# .changeset/config.json's `ignore`: a changeset naming one reaches no changelog,
# or stops the release (alone, it stays pending; beside another, it can't be mixed).
ignored="$(awk 'FNR == 1 { dashes = 0 } /^---$/ { dashes++ } dashes == 1 && /^["\047]?(@grist-widgets\/shared|grist-widget-template-vite)["\047]?[ \t]*:/ { print FILENAME }' .changeset/*.md)"
if [ -n "$ignored" ]; then
  echo "::error::$(echo "$ignored" | tr '\n' ' ')names a package that no release versions. For @grist-widgets/shared, name each widget whose users would notice; for grist-widget-template-vite, name create-grist-widget, which ships it."
  exit 1
fi

if [ -z "$widgets" ] && ! echo "$changed" | grep -qE '^(packages/core/src/|packages/create-grist-widget/(src|bin|scripts)/|templates/grist-widget-template-vite/|scripts/widgets/registry\.mjs$)'; then
  echo "Nothing a release ships changed -- no changeset required."
  exit 0
fi

new_changesets="$(echo "$changed" | grep -E '^\.changeset/.+\.md$' | grep -v '^\.changeset/README\.md$' || true)"
if [ -z "$new_changesets" ]; then
  echo "::error::This change touches what a release ships (packages/core, packages/create-grist-widget, the template it embeds, or a catalog widget) but adds no .changeset/*.md file. Run 'pnpm changeset' and commit the result, written for the people who use it -- otherwise it publishes nothing, or ships without its changelog entry. Nothing they would notice: a changeset with an empty front matter that says why."
  exit 1
fi

# The components a new widget starts with, among what the widgets share, and what copies them.
components="$(node scripts/widgets/registry.mjs --sources)"
components="$(echo "$changed" | grep -Fx -e "$components" -e scripts/widgets/registry.mjs || true)"
if [ -n "$components" ] && ! grep -qsE "^[\"']?create-grist-widget[\"']?[[:blank:]]*:" $new_changesets; then
  echo "::error::What a new widget starts with changed ($(echo $components)), and npm gets it only when create-grist-widget does: name it in a changeset too, for who starts a widget. Nothing they would notice: \"create-grist-widget\": none, and why."
  exit 1
fi

echo "Found changeset(s):"
echo "$new_changesets"
