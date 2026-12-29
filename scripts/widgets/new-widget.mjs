#!/usr/bin/env node
// pnpm new-widget <slug> [--title "Title"] [--category <category>]
//
// Starts a catalog widget in widgets/<slug>/: its package, configuration
// (one line each onto widgets/_shared/), a SPEC.md to fill in first, an App
// with its declaration and a page that works (the shared frame around a list
// with its search and filter, each row opened in its form), English and French messages, a smoke test and
// a first acceptance test. Then: write the spec, then the code, then
// `node scripts/widgets/check-widgets.mjs <slug>` (widgets/AGENTS.md).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

import { CATEGORIES, WIDGETS_DIR } from "./check-widgets.mjs"

export const SLUG = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

const titleFromSlug = (slug) => slug.split("-").map((w, i) => (i === 0 ? w[0].toUpperCase() + w.slice(1) : w)).join(" ")

/** `{ relative path: content }` for a new widget. */
export function widgetFiles({ slug, title = titleFromSlug(slug), category = "visualisation" }) {
  const pilot = JSON.parse(readFileSync(join(WIDGETS_DIR, "kanban-board", "package.json"), "utf8"))
  const pkg = {
    name: `@grist-widgets/${slug}`,
    private: true,
    version: "0.0.0",
    type: "module",
    description: "TODO: what it does, in one sentence (the spec's Job).",
    license: "MIT",
    scripts: pilot.scripts,
    dependencies: pilot.dependencies,
    devDependencies: pilot.devDependencies,
  }
  const json = (v) => `${JSON.stringify(v, null, 2)}\n`
  return {
    "package.json": json(pkg),
    "vite.config.ts": readFileSync(join(WIDGETS_DIR, "kanban-board", "vite.config.ts"), "utf8"),
    "tsconfig.json": readFileSync(join(WIDGETS_DIR, "kanban-board", "tsconfig.json"), "utf8"),
    "index.html": readFileSync(join(WIDGETS_DIR, "kanban-board", "index.html"), "utf8").replace(
      "<title>Kanban board</title>",
      `<title>${title}</title>`,
    ),
    "src/main.tsx": readFileSync(join(WIDGETS_DIR, "kanban-board", "src", "main.tsx"), "utf8"),
    "src/vite-env.d.ts": readFileSync(join(WIDGETS_DIR, "kanban-board", "src", "vite-env.d.ts"), "utf8"),
    "CHANGELOG.md": "# Changelog\n",
    [`../../.changeset/${slug}.md`]: `---\n"@grist-widgets/${slug}": patch\n---\n\nFirst release.\n`,
    "SPEC.md": `---
slug: ${slug}
title: ${title}
category: ${category}
status: draft
access: full
csp: connect-src grist; object-src blob:
bundle-kb: 185
---

# ${title}

## Job

TODO: who uses it, for what, and what Grist does without it.

## Columns

| Column | Type | Required | Use |
| --- | --- | --- | --- |
| Title | Text | yes | TODO |

## Access

\`full\`: the form writes the row, and its files are on the document's own
server, which \`csp\` allows. TODO: \`read table\`, without the frame, if the
widget only reads.

## Acceptance criteria

- **AC-1** Given rows, each is shown by its title, and a click opens it in its
  form.
- **AC-2** Given a search, only the rows that hold the text in any column are
  shown, whatever its case and accents; given a Choice or Choice List column,
  "Filter by" offers its values. Both are the person's own, kept in their
  browser.

## Standard criteria

The same in every catalog widget ([ADR 0018](../../docs/decisions/0018-standard-criteria.md)).

- **AC-volume** Given 5,000 rows, the widget renders them with at most 3,000 DOM nodes.
- **AC-keyboard** Tab reaches the widget's controls without getting stuck, and the page passes axe after it.
- **AC-narrow** The widget fits a 320 px side panel and a 1,280 px page, without scrolling sideways.
- **AC-readonly** On a document open read-only, the widget shows its data, and if it writes, it says why it can't.

## Out of scope

- TODO

## Demo data

TODO: a few realistic rows.
`,
    "src/app/demo.ts": `import type { GristWidgetDemo } from "grist-widget-sdk"

/** The demo document: the spec's Demo data, as tables and rows. */
export const demo: GristWidgetDemo = {
  tables: {
    Data: {
      columns: { Title: "Text" },
      rows: [{ Title: "TODO: realistic rows, from the spec's Demo data" }],
    },
  },
}
`,
    "src/app/messages.ts": `import { defineMessages } from "@shared/i18n"

export const messages = defineMessages({
  en: {
    title: ${JSON.stringify(title)},
  },
  fr: {
    title: ${JSON.stringify(title)},
  },
})
`,
    "src/app/App.tsx": `import { useState } from "react"

import { defineGristWidget, useMessages } from "grist-widget-sdk"

import { FilterBar, SearchAndFilter, useRowFind } from "@shared/grist/find"
import { findMessages } from "@shared/grist/find-messages"
import { Tools, WidgetFrame, type Heart } from "@shared/grist/frame"
import { frameMessages } from "@shared/grist/frame-messages"
import { RecordSheet } from "@shared/grist/record-sheet"
import { defineSettings, formFields } from "@shared/grist/settings"
import { settingsView } from "@shared/grist/settings-view"
import { LOCALES } from "@shared/i18n"
import { reportUrl } from "@shared/report-url"
import { Button } from "@shared/ui/button"
import { RowButton } from "@shared/ui/row-button"

import { messages } from "./messages"

export const widget = defineGristWidget({
  title: ${JSON.stringify(title)},
  description: "TODO: what it does, in one sentence.",
  reportUrl: reportUrl(),
  languages: LOCALES,
  requiredAccess: "full",
  columns: [{ name: "Title", type: "Text" }],
})

export const settings = defineSettings(messages, { form: formFields() })
export const Settings = settingsView(settings)

export default function App() {
  return <WidgetFrame title={useMessages(messages)("title")} settings={settings} form={RecordSheet} heart={List} />
}

/** The heart: here a list, under the person's search and filter. Write the spec's in its place; what it is given is at the top of widgets/_shared/grist/frame.tsx. */
function List({ rows, columns, text, open }: Heart<typeof settings.all>) {
  const t = useMessages(frameMessages)
  const f = useMessages(findMessages)
  const found = useRowFind({ rows, columns, text })
  const [shown, setShown] = useState(100)
  return (
    <>
      <Tools>
        <SearchAndFilter {...found} />
      </Tools>
      <FilterBar {...found} />
      {found.rows.slice(0, shown).map((row) => (
        <RowButton key={row.id} onClick={() => open(row)} className="rounded-lg border p-3">
          {text(row, "Title") || t("untitled")}
        </RowButton>
      ))}
      {found.rows.length ? null : <p className="text-center text-muted-foreground">{f("noMatch")}</p>}
      {found.rows.length > shown ? (
        <Button variant="outline" onClick={() => setShown(shown + 100)}>
          {t("more")}
        </Button>
      ) : null}
    </>
  )
}
`,
    "src/app/App.test.tsx": `import "@testing-library/jest-dom/vitest"
import { afterEach, expect, it } from "vitest"
import { cleanup, expectVolume, fireEvent, renderWithGrist, screen, VOLUME_TIMEOUT_MS } from "grist-widget-sdk/emulator/testing"

import App, { widget } from "./App"
import { demo } from "./demo"

afterEach(() => cleanup())

it("AC-1 shows each row by its title, and opens it in its form", async () => {
  renderWithGrist(<App />, { widget, rows: [{ Title: "First" }] })
  fireEvent.click(await screen.findByRole("button", { name: "First" }))
  expect(await screen.findByLabelText("Title")).toHaveValue("First")
})

it("AC-2 narrows the rows to those that hold the search", async () => {
  renderWithGrist(<App />, { widget, rows: [{ Title: "First" }, { Title: "Écho" }] })
  fireEvent.change(await screen.findByRole("searchbox", { name: "Search" }), { target: { value: "echo" } })
  expect(screen.getByRole("button", { name: "Écho" })).toBeInTheDocument()
  expect(screen.queryByRole("button", { name: "First" })).not.toBeInTheDocument()
})

// AC-keyboard, AC-narrow and AC-readonly are checked in a real Grist (e2e-grist --standard).
it("AC-volume renders 5,000 rows within the DOM budget", () => expectVolume(<App />, widget, demo), VOLUME_TIMEOUT_MS)
`,
    "src/app/App.smoke.test.tsx": readFileSync(join(WIDGETS_DIR, "kanban-board", "src", "app", "App.smoke.test.tsx"), "utf8"),
  }
}

function main(argv) {
  const opt = (name) => {
    const i = argv.indexOf(name)
    return i >= 0 ? argv[i + 1] : undefined
  }
  const slug = argv.find((a, i) => !a.startsWith("--") && !["--title", "--category"].includes(argv[i - 1]))
  if (!slug || !SLUG.test(slug)) {
    console.error('Usage: pnpm new-widget <slug, like gantt-chart> [--title "Gantt chart"] [--category <category>]')
    process.exit(2)
  }
  const category = opt("--category") ?? "visualisation"
  if (!CATEGORIES.includes(category)) {
    console.error(`--category must be one of ${CATEGORIES.join(", ")}`)
    process.exit(2)
  }
  const dir = join(WIDGETS_DIR, slug)
  if (existsSync(dir)) {
    console.error(`widgets/${slug} already exists`)
    process.exit(1)
  }
  for (const [rel, content] of Object.entries(widgetFiles({ slug, title: opt("--title"), category }))) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true })
    writeFileSync(join(dir, rel), content)
  }
  console.log(`widgets/${slug}/ created. Next:
  1. pnpm install
  2. write widgets/${slug}/SPEC.md (catalog/roadmap.md has its first paragraph)
  3. the code, and the tests that clear the keep bar (docs/operations/testing.md;
     a criterion with no test says "(no test: <why>; proof: <where>)" in the spec), then:
     node scripts/widgets/check-widgets.mjs ${slug}
  .changeset/${slug}.md holds its first changelog entry; the next release gives it its version.`)
}

if (import.meta.url === `file://${process.argv[1]}`) main(process.argv.slice(2))
