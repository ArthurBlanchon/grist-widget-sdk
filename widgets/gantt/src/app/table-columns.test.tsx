// The table's columns are read again as a form opens. A read Grist refuses
// keeps the columns already read (the chart's colours, the panel's fields),
// and another table's columns never show. With none to show, it says so.
import { useState } from "react"
import { afterEach, expect, it } from "vitest"
import { act, cleanup, renderWithGrist, screen, waitFor } from "grist-widget-sdk/emulator/testing"

import { defineGristWidget, type GristColumnInfo } from "grist-widget-sdk"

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
