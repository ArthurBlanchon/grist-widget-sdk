// The table's columns are read again as a form opens, and when its rows say
// that one was renamed or given another type. A read Grist refuses
// keeps the columns already read (the chart's colours, the panel's fields),
// and another table's columns never show. With none to show, it says so.
import { useState } from "react"
import { afterEach, expect, it } from "vitest"
import { act, cleanup, renderWithGrist, screen, waitFor } from "grist-widget-sdk/emulator/testing"

import { defineGristWidget, useGrist, type GristColumnInfo } from "grist-widget-sdk"

import { useTableColumns } from "@shared/grist/form-settings"

afterEach(cleanup)

const title: GristColumnInfo = { colId: "Title", type: "Text" }

it("AC-14 keeps a table's columns when reading them again fails, and shows none of another table's", async () => {
  let fail = false
  const listColumns = (tableId: string) => (fail ? Promise.reject(new Error("refused")) : Promise.resolve(tableId === "Tasks" ? [title] : []))
  let show!: (at: { tableId: string; version: number }) => void
  function Columns() {
    const [{ tableId, version }, setAt] = useState({ tableId: "Tasks", version: 0 })
    show = setAt
    const { columns, reading, error } = useTableColumns(listColumns, tableId, version)
    return <output>{[...columns.keys(), reading ? "reading" : (error ?? "read")].join(", ")}</output>
  }
  const shown = () => screen.getByRole("status").textContent
  renderWithGrist(<Columns />, { widget: defineGristWidget({ title: "Columns" }) })
  await waitFor(() => expect(shown()).toBe("Title, read"))
  fail = true
  act(() => show({ tableId: "Tasks", version: 1 }))
  expect(shown()).toBe("Title, reading")
  await waitFor(() => expect(shown()).toBe("Title, read"))
  act(() => show({ tableId: "People", version: 1 }))
  expect(shown()).toBe("reading")
  await waitFor(() => expect(shown()).toMatch(/^No column of this table could be read/))
})

it("AC-14 reads them again when one is renamed or given another type in Grist, and not when a cell is emptied", async () => {
  const shown: string[] = []
  function Columns() {
    const { records, currentTableId, listColumns } = useGrist()
    const { columns, reading } = useTableColumns(listColumns, currentTableId)
    const cell = Object.entries(records?.[0]?.cells ?? {}).map(([id, { kind }]) => `${id} ${kind}`)
    const now = `${cell}: ${reading ? "reading" : [...columns.values()].map(({ colId, type }) => `${colId} ${type}`)}`
    if (records && now !== shown.at(-1)) shown.push(now)
    return null
  }
  const { emulator } = renderWithGrist(<Columns />, {
    widget: defineGristWidget({ title: "Columns", requiredAccess: "full" }),
    emulator: {
      document: { generatedAt: "2027-01-01T00:00:00.000Z", docName: "Tasks", mode: "schema+data", tables: { Tasks: { columns: { Days: { type: "Text" } }, rows: [{ id: 1, Days: "3" }, { id: 2, Days: "5" }] } } },
      widgetInteraction: { access_level: "full" },
    },
  })
  const does = (action: unknown[]) => act(() => emulator.grist!.docApi.applyUserActions([action]))
  await waitFor(() => expect(shown.at(-1)).toBe("Days text: Days Text"))
  shown.length = 0
  await does(["UpdateRecord", "Tasks", 1, { Days: null }])
  await waitFor(() => expect(shown).toEqual(["Days empty: Days Text"]))
  await does(["RenameColumn", "Tasks", "Days", "Length"])
  await waitFor(() => expect(shown.slice(1)).toEqual(["Length empty: reading", "Length empty: Length Text"]))
  // As Grist gives a column another type: the emulator can't.
  emulator.state.tables.get("Tasks")!.columns.Length!.type = "Numeric"
  await does(["UpdateRecord", "Tasks", 2, { Length: 5 }])
  await waitFor(() => expect(shown.slice(3)).toEqual(["Length empty: reading", "Length empty: Length Numeric"]))
})
