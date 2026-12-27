import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { test } from "node:test"

import { placeOf, registryItem, sources } from "./registry.mjs"

function tree(files) {
  const dir = mkdtempSync(join(tmpdir(), "registry-"))
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}

const specifiers = (content) => [...content.matchAll(/(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)["']([^"']+)["']/g)].map((m) => m[1])

test("the catalog's item: every import is a package, the widget's cn() or a file of the item", () => {
  const item = registryItem()
  const paths = new Set(item.files.map((file) => file.path.replace(/\.tsx?$/, "")))
  assert.ok(paths.has("registry/grist/components/grist/field"), "the Grist components are in the item")
  const lost = []
  for (const file of item.files) {
    for (const specifier of specifiers(file.content)) {
      if (specifier.startsWith(".") || specifier.startsWith("@shared/")) lost.push(`${file.path}: ${specifier} (not rewritten)`)
      if (!specifier.startsWith("@/")) continue
      if (specifier === placeOf("lib/utils").specifier) continue
      if (!paths.has(specifier.slice(2))) lost.push(`${file.path}: ${specifier} (no such file in the item)`)
    }
  }
  assert.deepEqual(lost, [])
})

test("the catalog's item asks a widget made from the template for no package", () => {
  // A package named here is installed at its latest version by `shadcn add`:
  // decide it (add it to the template, or do without) rather than extend this list.
  assert.deepEqual(registryItem().dependencies, [])
})

test("the template's theme has every token and @utility of the item: nothing adds them to a new widget", () => {
  const css = readFileSync(new URL("../../templates/grist-widget-template-vite/src/index.css", import.meta.url), "utf8")
  const { cssVars, css: utilities } = registryItem()
  const tokens = Object.values(cssVars).flatMap((group) => Object.keys(group).map((name) => `--${name}:`))
  assert.deepEqual([...tokens, ...Object.keys(utilities)].filter((name) => !css.includes(name)), [])
})

test("a file goes where shadcn's layout puts its kind, a test stays out, and an import follows", () => {
  const shared = tree({
    "grist/field.tsx": 'import { Button } from "@shared/ui/button"\nimport { cn } from "@shared/lib/utils"\nimport { words } from "./messages"\nimport { stored } from "../stored"\nimport { Mark } from "lucide-react"\nimport { Primitive } from "@base-ui/react/button"\nexport const lazy = () => import("@shared/grist/messages")\n',
    "grist/field.test.tsx": 'import { expect } from "vitest"\n',
    "grist/messages.ts": "/** The words. */\n\nexport const words = {}\n",
    "ui/button.tsx": 'import { cn } from "@shared/lib/utils"\nexport const Button = cn\n',
    "stored.ts": "export const stored = 1\n",
    "lib/utils.ts": "export const cn = 1\n",
    "unused.ts": "export const unused = 1\n",
    "theme.css": "",
  })
  const templateDir = tree({ "package.json": JSON.stringify({ dependencies: { "lucide-react": "^1.0.0" } }) })
  const item = registryItem({ shared, templateDir })

  assert.deepEqual(
    item.files.map((file) => [file.path, file.type]),
    [
      ["registry/grist/components/grist/field.tsx", "registry:component"],
      ["registry/grist/components/grist/messages.ts", "registry:component"],
      ["registry/grist/lib/grist/stored.ts", "registry:lib"],
      ["registry/grist/ui/button.tsx", "registry:ui"],
    ]
  )
  // By which check-changeset.sh knows a change that npm gives a new widget.
  assert.deepEqual(sources({ shared, templateDir }), ["grist/field.tsx", "grist/messages.ts", "stored.ts", "ui/button.tsx"].map((file) => `widgets/_shared/${file}`))
  assert.deepEqual(specifiers(item.files[0].content), [
    "@/registry/grist/ui/button",
    "@/registry/grist/lib/utils",
    "@/registry/grist/components/grist/messages",
    "@/registry/grist/lib/grist/stored",
    "lucide-react",
    "@base-ui/react/button",
    "@/registry/grist/components/grist/messages",
  ])
  // As `shadcn add` writes it: no comment before the code.
  assert.equal(item.files[1].content, "export const words = {}\n")
  // The template has lucide-react; it lacks @base-ui/react here.
  assert.deepEqual(item.dependencies, ["@base-ui/react"])
})

test("the theme: every token, since a widget made from an older template may lack any of them, and each @utility", () => {
  const shared = tree({
    "grist/shell.tsx": "export const Shell = 1\n",
    "theme.css": `@import "tailwindcss";

@utility bg-data {
    background-color: var(--data);
    &:is(.dark *) {
        background-color: var(--data-dark);
    }
}

@theme inline {
    --color-ring: var(--ring);
    /* A warning's tint. */
    --color-warning: var(--warning);
}

:root {
    --ring: oklch(0.7 0 0);
    --warning: oklch(0.769 0.188 70.08);
}

.dark {
    --ring: oklch(0.5 0 0);
    --warning: oklch(0.6 0.1 70);
}
`,
  })
  const item = registryItem({ shared, templateDir: tree({ "package.json": "{}" }) })
  assert.deepEqual(item.cssVars, {
    theme: { "color-ring": "var(--ring)", "color-warning": "var(--warning)" },
    light: { ring: "oklch(0.7 0 0)", warning: "oklch(0.769 0.188 70.08)" },
    dark: { ring: "oklch(0.5 0 0)", warning: "oklch(0.6 0.1 70)" },
  })
  assert.deepEqual(item.css, {
    "@utility bg-data": { "background-color": "var(--data)", "&:is(.dark *)": { "background-color": "var(--data-dark)" } },
  })
})
