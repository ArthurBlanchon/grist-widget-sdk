import { useState } from "react"

import { afterEach, beforeAll, expect, it } from "vitest"

import { cleanup, fireEvent, installJsdomStubs, renderWithGrist, screen } from "grist-widget-sdk/emulator/testing"
import { defineGristWidget, useGrist, type GristRow } from "grist-widget-sdk"

import { useFirstOfSeveral } from "./grist/several"

beforeAll(installJsdomStubs)
afterEach(cleanup)

const widget = defineGristWidget({ name: "several-test", requiredAccess: "full" })
const rowsOf = (ids: number[]): GristRow[] => ids.map((id) => ({ id, cells: {} }))
const [ALL, LEFT] = [rowsOf([1, 2, 3, 4]), rowsOf([3, 4])]

/** The section on its empty line: it has the four rows, then the two left. */
function One() {
  const w = useGrist()
  const [records, setRecords] = useState(ALL)
  const shown = useFirstOfSeveral({ ...w, mode: "new-row", record: null as GristRow | null, records, mappedRecords: null })
  return w.currentTableId ? <button onClick={() => setRecords(LEFT)}>row {shown.record?.id ?? "none"}</button> : null
}

async function narrow(inTable: number[]) {
  const rows = inTable.map((id) => ({ id, A: "" }))
  const tables = { T: { columns: { A: { type: "Text" } }, rows } }
  renderWithGrist(<One />, { widget, emulator: { widgetInteraction: { access_level: "full" }, document: { generatedAt: "", docName: "D", mode: "schema+data", tables } } })
  fireEvent.click(await screen.findByText("row none"))
}

it("shows the first of the rows that a chart's bar selects", async () => {
  await narrow([1, 2, 3, 4])
  expect(await screen.findByText("row 3")).toBeTruthy()
})

it("shows no row on the empty line of a section that lost rows deleted from the table", async () => {
  await narrow([3, 4])
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(screen.getByText("row none")).toBeTruthy()
})
