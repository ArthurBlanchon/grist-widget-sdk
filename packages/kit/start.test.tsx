// The start page (start.html) is all that whoever writes a widget reads, person or AI: it says what the kit has, no more and no less.
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { cleanup, renderWithGrist, screen } from "grist-widget-sdk/emulator/testing"
import { defineGristWidget, type GristReplicaDocument } from "grist-widget-sdk"
import type { ComponentType } from "react"
import { afterEach, expect, it } from "vitest"

import * as kit from "@shared/kit"

import { compileCode, compileStyle } from "./src/compile"
import { partsFor } from "./src/parts"

afterEach(cleanup)

const page = readFileSync(join(import.meta.dirname, "start.html"), "utf8")
const source = /<script type="text\/grist-widget">([^]*)<\/script>/.exec(page)![1]!
const guide = /\/\*([^]*?)\*\//.exec(source)![1]!

it("the guide names every export of the kit, the page imports them all, and nothing else", () => {
  const imported = /import \{([^}]+)\} from "grist-widget-sdk\/kit"/.exec(source)![1]!.split(",").map((name) => name.trim())
  expect(imported.sort()).toEqual(Object.keys(kit).sort())
  expect(imported.filter((name) => !new RegExp(`(<|\\b)${name}\\b`).test(guide))).toEqual([])
  const parts = [...guide.matchAll(/<(Grist\w+)/g)].map(([, name]) => name!)
  expect(parts.filter((name) => !imported.includes(name))).toEqual([])
})

it("the page's own code draws a table's first column", async () => {
  const code = compileCode(source)
  const parts = await partsFor(code)
  const exports: { default?: ComponentType } = {}
  // As run.tsx does with a file, which jsdom doesn't run.
  new Function("require", "exports", code)((name: string) => parts[name], exports)
  const App = exports.default!
  const document = { generatedAt: "1970-01-01T00:00:00.000Z", docName: "Doc", mode: "schema+data", tables: { Table1: { columns: { A: { type: "Text" } }, rows: [{ id: 1, A: "first" }] } }, selection: { tableId: "Table1", rowId: 1 } } as unknown as GristReplicaDocument
  renderWithGrist(<App />, { widget: defineGristWidget({ requiredAccess: "full", cells: true }), emulator: { document, widgetInteraction: { access_level: "full" } } })
  expect((await screen.findByRole("listitem")).textContent).toBe("first")
})

it("puts the widget's classes among the parts', in Tailwind's order: one of them changes no part", async () => {
  const css = await compileStyle('<p className="hidden p-4">', ".hidden{}.md\\:block{}.\\32 xl\\:p-2{}")
  const at = [".hidden", ".p-4", ".md\\:block", ".\\32 xl\\:p-2"].map((name) => css.indexOf(name))
  expect(at).not.toContain(-1)
  expect(at).toEqual([...at].sort((a, b) => a - b))
})

it("is short: it is read, and written again, whole", () => {
  // Its address and its hash take 80 characters more than their places.
  expect(Buffer.byteLength(page) + 80).toBeLessThanOrEqual(3500)
})
