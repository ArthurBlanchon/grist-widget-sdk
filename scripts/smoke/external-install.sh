#!/usr/bin/env bash
# External-install smoke test.
#
# Simulates an external developer consuming the SDK from npm: pack the SDK into
# a tarball (what `npm publish` would ship), and the CLI, whose build the
# template's vite.config.ts imports (create-grist-widget/vite); copy the Vite
# template OUTSIDE the workspace, rewrite both dependencies to the tarballs, then
# `pnpm install && pnpm build`. Catches the class of bug where the template or
# SDK works only via workspace linking and breaks for real consumers. Then the
# same project as a widget made of the kit (grist-widget-sdk/kit), whose files,
# types and classes only a packed SDK can miss.
#
# Run from the repo root:  bash scripts/smoke/external-install.sh
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TEMPLATE_DIR="$REPO_ROOT/templates/grist-widget-template-vite"

WORK="$(mktemp -d)"
cleanup() { rm -rf "$WORK"; }
trap cleanup EXIT

echo "== 1/5 build + pack the SDK"
pnpm --filter grist-widget-sdk run build >/dev/null
TARBALL="$(cd "$REPO_ROOT/packages/core" && pnpm pack --pack-destination "$WORK" | tail -1)"
# pnpm prints the path; normalize to an absolute path inside $WORK.
TARBALL="$WORK/$(basename "$TARBALL")"
test -f "$TARBALL" || { echo "::error::pack did not produce a tarball"; exit 1; }
echo "   packed: $(basename "$TARBALL")"
# The CLI too: the template builds with create-grist-widget/vite.
pnpm --filter create-grist-widget run build >/dev/null
CLI_TARBALL="$(cd "$REPO_ROOT/packages/create-grist-widget" && pnpm pack --pack-destination "$WORK" | tail -1)"
CLI_TARBALL="$WORK/$(basename "$CLI_TARBALL")"
test -f "$CLI_TARBALL" || { echo "::error::CLI pack did not produce a tarball"; exit 1; }
echo "   packed: $(basename "$CLI_TARBALL")"

echo "== 2/5 copy the template outside the workspace"
PROJECT="$WORK/consumer"
mkdir -p "$PROJECT"
# Copy template sources only (no node_modules / dist / lockfile).
tar -C "$TEMPLATE_DIR" \
  --exclude node_modules --exclude dist --exclude .turbo \
  -cf - . | tar -C "$PROJECT" -xf -

echo "== 3/5 rewrite the SDK and CLI dependencies to the packed tarballs; drop monorepo-only script"
node -e '
  const fs = require("fs");
  const p = process.argv[1];
  const tarball = process.argv[2];
  const pkg = JSON.parse(fs.readFileSync(p, "utf8"));
  if (!pkg.dependencies || !pkg.dependencies["grist-widget-sdk"]) {
    console.error("template package.json has no grist-widget-sdk dependency");
    process.exit(1);
  }
  pkg.dependencies["grist-widget-sdk"] = "file:" + tarball;
  // prebuild builds the SDK via the workspace filter — meaningless for a consumer.
  if (pkg.scripts) delete pkg.scripts.prebuild;
  // The create-grist-widget devDependency is a workspace link too, and the
  // build comes from it: the packed CLI. (create-widget.sh checks a real
  // scaffold against it, deploy command included.)
  pkg.devDependencies["create-grist-widget"] = "file:" + process.argv[3];
  fs.writeFileSync(p, JSON.stringify(pkg, null, 2) + "\n");
' "$PROJECT/package.json" "$TARBALL" "$CLI_TARBALL"

echo "== 4/5 install + build as a standalone project"
# The consumer lives in a fresh mktemp dir (no parent workspace), and ships its
# own pnpm-workspace.yaml (build-script approvals for pnpm 11) — so DON'T pass
# --ignore-workspace here, or that file would be skipped and install would fail.
( cd "$PROJECT" && pnpm install )
( cd "$PROJECT" && pnpm run build )

echo "== 5/5 build it again as a widget made of the kit"
# The kit's page and list, shadcn's card from the widget's own copy and its
# badge from the kit: the template has the first and not the second.
rm "$PROJECT"/src/app/*.test.tsx
cat > "$PROJECT/src/app/App.tsx" <<'APP'
import { defineGristWidget } from "grist-widget-sdk"
import { GristList, GristPage, GristValue, useTable } from "grist-widget-sdk/kit"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"

export const widget = defineGristWidget({ requiredAccess: "read table", cells: true })

export default function App() {
  return (
    <GristPage title="Orders">
      <GristList rows={useTable().rows}>
        {(row) => (
          <Card>
            <GristValue row={row} column="Client" />
            <Badge>{row.id}</Badge>
          </Card>
        )}
      </GristList>
    </GristPage>
  )
}
APP
( cd "$PROJECT" && node -e '
  const fs = require("fs");
  const edit = (file, from, to) => {
    const text = fs.readFileSync(file, "utf8");
    if (!text.includes(from)) { console.error(`${file} has no ${from}`); process.exit(1); }
    fs.writeFileSync(file, text.replace(from, to));
  };
  edit("src/index.css", `@import "tailwindcss";`, `@import "tailwindcss";\n@import "grist-widget-sdk/kit.css";`);
  const own = `"@/*": ["./src/*"]`;
  edit("tsconfig.app.json", own, `"@/components/ui/*": ["./src/components/ui/*", "./node_modules/grist-widget-sdk/dist/kit/ui/*"], ${own}`);
' )
( cd "$PROJECT" && pnpm run build )
# A class only the kit's parts have, and one only its badge has: they are in different files of the package.
for class in wrap-anywhere rounded-4xl; do
  grep -q "$class" "$PROJECT"/dist/assets/*.css || { echo "::error::the kit's class $class is missing from the build"; exit 1; }
done

echo "== OK: template, and a widget made of the kit, build against the packed SDK and CLI tarballs"
