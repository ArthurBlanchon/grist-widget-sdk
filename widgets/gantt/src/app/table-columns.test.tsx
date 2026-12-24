// The table's columns are read again as a form opens. A read Grist refuses
// keeps the columns already read (the chart's colours, the panel's fields),
// and another table's columns never show.
import { afterEach, expect, it } from "vitest"
import { cleanup, render, screen, waitFor } from "grist-widget-sdk/emulator/testing"

import type { GristColumnInfo } from "grist-widget-sdk"

import { useTableColumns } from "@shared/grist/form-settings"

afterEach(cleanup)

const title: GristColumnInfo = { colId: "Title", type: "Text" }

it("AC-14 keeps a table's columns when reading them again fails, and shows none of another table's", async () => {
  let fail = false
  const listColumns = (tableId: string) => (fail ? Promise.reject(new Error("refused")) : Promise.resolve(tableId === "Tasks" ? [title] : []))
  function Columns({ tableId, version }: { tableId: string; version: number }) {
    return <output>{[...useTableColumns(listColumns, tableId, version).keys()].join(",") || "none"}</output>
  }
  const shown = () => screen.getByRole("status").textContent
  const { rerender } = render(<Columns tableId="Tasks" version={0} />)
  await waitFor(() => expect(shown()).toBe("Title"))
  fail = true
  rerender(<Columns tableId="Tasks" version={1} />)
  await new Promise((r) => setTimeout(r, 20))
  expect(shown()).toBe("Title")
  rerender(<Columns tableId="People" version={1} />)
  expect(shown()).toBe("none")
})
