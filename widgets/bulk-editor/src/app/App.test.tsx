import "@testing-library/jest-dom/vitest"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { act, actionsOf, cleanup, fireEvent, installJsdomStubs, renderWithGrist, screen, waitFor, within, expectVolume, VOLUME_TIMEOUT_MS } from "grist-widget-sdk/emulator/testing"
import type { GristReplicaDocument, GristReplicaRow } from "grist-widget-sdk"

import App, { widget } from "./App"
import { demo } from "./demo"

beforeAll(installJsdomStubs)

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const day = (m: number, d: number) => Date.UTC(2026, m - 1, d) / 1000
const ROWS: GristReplicaRow[] = [
  { id: 1, Title: "Plan", Status: "To do", Done: false, Hours: 2, Due: day(3, 1), Total: 4 },
  { id: 2, Title: "Build", Status: "Doing", Done: false, Hours: 5, Due: day(3, 9), Total: 10 },
  { id: 3, Title: "Ship", Status: "Done", Done: true, Hours: 1, Due: null, Total: 2 },
]

const doc = (rows = ROWS): GristReplicaDocument => ({
  generatedAt: "1970-01-01T00:00:00.000Z",
  docName: "Tasks",
  mode: "schema+data",
  tables: {
    Table1: {
      columns: {
        Title: { type: "Text", label: "Title", colRef: 1 },
        Status: { type: "Choice", label: "Status", colRef: 2, widgetOptions: { choices: ["To do", "Doing", "Done"] } },
        Done: { type: "Bool", label: "Done", colRef: 3 },
        Hours: { type: "Numeric", label: "Hours", colRef: 4 },
        Due: { type: "Date", label: "Due", colRef: 5 },
        Total: { type: "Numeric", label: "Total", colRef: 6, isFormula: true, formula: "$Hours * 2" },
        Owner: { type: "Ref:People", label: "Owner", colRef: 7, visibleColRef: 20 },
        Start: { type: "DateTime:UTC", label: "Start", colRef: 8 },
        New: { type: "Any", label: "New", colRef: 9, isFormula: true, formula: "" },
      },
      rows,
    },
    People: {
      columns: { Name: { type: "Text", label: "Name", colRef: 20 } },
      rows: [
        { id: 1, Name: "Ada" },
        { id: 2, Name: "Linus" },
      ],
    },
  },
})

function setup(target: string, rows?: GristReplicaRow[]) {
  const result = renderWithGrist(<App />, { widget, emulator: { document: doc(rows), widgetInteraction: { access_level: "full" } } })
  result.emulator.setColumnMappings({ Target: target })
  return result
}

const cells = (emulator: ReturnType<typeof setup>["emulator"], col: string) =>
  emulator.state.tables.get("Table1")!.rows.map((r) => (r as Record<string, unknown>)[col])
const updates = (emulator: ReturnType<typeof setup>["emulator"]) => actionsOf(emulator).filter((a) => String(a[0]).includes("Update"))

describe("Bulk editor", () => {
  it("AC-1 types the new value's field by the column", async () => {
    setup("Status")
    const select = await screen.findByLabelText("New value for Status")
    expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual(["(blank)", "To do", "Doing", "Done"])
    cleanup()
    setup("Done")
    expect(await screen.findByRole("switch")).toBeInTheDocument()
    cleanup()
    setup("Due")
    expect(await screen.findByLabelText("New value for Due")).toHaveAttribute("type", "date")
  })

  it("AC-2 counts the rows the value would change, leaving out those that have it", async () => {
    setup("Status")
    fireEvent.change(await screen.findByLabelText("New value for Status"), { target: { value: "Done" } })
    expect(screen.getByRole("button", { name: "Set it on 2 rows…" })).toBeEnabled()
    expect(screen.getByText(/3 rows this section shows/)).toBeInTheDocument()
    cleanup()
    // A number is compared, and named in the confirmation, as it is read, not as it is typed.
    setup("Hours")
    fireEvent.change(await screen.findByLabelText("New value for Hours"), { target: { value: "2.0" } })
    fireEvent.click(screen.getByRole("button", { name: "Set it on 2 rows…" }))
    expect(screen.getByText("Set Hours to “2” on 2 of the 3 rows?")).toBeInTheDocument()
  })

  it("AC-3 asks to confirm, naming the column, the value and the count; Cancel changes nothing", async () => {
    const { emulator } = setup("Status")
    fireEvent.change(await screen.findByLabelText("New value for Status"), { target: { value: "Done" } })
    fireEvent.click(screen.getByRole("button", { name: "Set it on 2 rows…" }))
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Set Status to “Done” on 2 of the 3 rows?")
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    expect(updates(emulator)).toHaveLength(0)
    // A toggle's value is named as its two states are.
    cleanup()
    setup("Done")
    fireEvent.click(await screen.findByRole("switch"))
    fireEvent.click(screen.getByRole("button", { name: "Set it on 2 rows…" }))
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Set Done to “Yes” on 2 of the 3 rows?")
    // One row in the section: no "1 of the 1 rows".
    cleanup()
    setup("Status", ROWS.slice(0, 1))
    fireEvent.change(await screen.findByLabelText("New value for Status"), { target: { value: "Done" } })
    fireEvent.click(screen.getByRole("button", { name: "Set it on 1 row…" }))
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Set Status to “Done” on the only row this section shows?")
  })

  it("AC-4 writes every row in one action, encoded for the column", async () => {
    const { emulator } = setup("Due")
    fireEvent.change(await screen.findByLabelText("New value for Due"), { target: { value: "2026-04-01" } })
    fireEvent.click(screen.getByRole("button", { name: "Set it on 3 rows…" }))
    fireEvent.click(screen.getByRole("button", { name: "Yes, set it" }))
    expect(await screen.findByText("3 rows updated.")).toBeInTheDocument()
    expect(cells(emulator, "Due")).toEqual([day(4, 1), day(4, 1), day(4, 1)])
    expect(updates(emulator)).toHaveLength(1)
  })

  it("AC-2 sets a cell that holds what its column doesn't take: a text in a toggle isn't No", async () => {
    const { emulator } = setup("Done", [
      { id: 1, Title: "Plan", Done: "maybe" },
      { id: 2, Title: "Build", Done: false },
    ])
    fireEvent.click(await screen.findByRole("button", { name: "Set it on 1 row…" }))
    fireEvent.click(screen.getByRole("button", { name: "Yes, set it" }))
    await screen.findByText("1 row updated.")
    expect(emulator.state.tables.get("Table1")!.rows[0]).toMatchObject({ Done: false })
    fireEvent.click(screen.getByRole("button", { name: "Undo" }))
    await waitFor(() => expect(emulator.state.tables.get("Table1")!.rows[0]).toMatchObject({ Done: "maybe" }))
  })

  it("AC-2 never writes a cell the access rules hide, and says how many rows are left out", async () => {
    const { emulator } = setup("Status", [
      { id: 1, Title: "Plan", Status: ["C"] },
      { id: 2, Title: "Build", Status: "To do" },
    ])
    fireEvent.change(await screen.findByLabelText("New value for Status"), { target: { value: "Done" } })
    expect(await screen.findByText("1 row is left out: the document's access rules hide its cell from you.")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Set it on 1 row…" }))
    fireEvent.click(screen.getByRole("button", { name: "Yes, set it" }))
    await screen.findByText("1 row updated.")
    expect(cells(emulator, "Status")).toEqual([["C"], "Done"])
    fireEvent.click(screen.getByRole("button", { name: "Undo" }))
    await waitFor(() => expect(cells(emulator, "Status")).toEqual([["C"], "To do"]))
  })

  it("AC-5 puts every previous value back with Undo, in one action", async () => {
    const { emulator } = setup("Status")
    fireEvent.change(await screen.findByLabelText("New value for Status"), { target: { value: "Done" } })
    fireEvent.click(screen.getByRole("button", { name: "Set it on 2 rows…" }))
    fireEvent.click(screen.getByRole("button", { name: "Yes, set it" }))
    await screen.findByText("2 rows updated.")
    expect(cells(emulator, "Status")).toEqual(["Done", "Done", "Done"])
    fireEvent.click(screen.getByRole("button", { name: "Undo" }))
    await waitFor(() => expect(cells(emulator, "Status")).toEqual(["To do", "Doing", "Done"]))
    expect(updates(emulator)).toHaveLength(2)
  })

  it("AC-5 leaves with Undo a cell changed since, says how many, and puts the others back though a row is gone", async () => {
    const { emulator } = setup("Status")
    fireEvent.click(await screen.findByRole("button", { name: "Set it on 3 rows…" }))
    fireEvent.click(screen.getByRole("button", { name: "Yes, set it" }))
    await screen.findByText("3 rows updated.")
    act(() => {
      emulator.mutate.updateRow("Table1", 2, { Status: "Blocked" })
      emulator.mutate.removeRow("Table1", 3)
    })
    fireEvent.click(screen.getByRole("button", { name: "Undo" }))
    expect(await screen.findByText("1 row was left as it is: its cell changed since.")).toBeInTheDocument()
    expect(cells(emulator, "Status")).toEqual(["To do", "Blocked"])
  })

  it("AC-5 empties a new column again, which Grist made a number column when it was set, and sets it as one", async () => {
    const { emulator } = setup("New")
    const table = emulator.grist!.getTable("Table1")
    // What Grist does with the first value of an empty column, which the emulator doesn't model: it guesses a type.
    vi.spyOn(emulator.grist!, "getTable").mockReturnValueOnce({
      ...table,
      update: async () => {
        Object.assign(emulator.state.tables.get("Table1")!.columns.New!, { type: "Numeric", isFormula: false })
        act(() => [1, 2, 3].forEach((id) => emulator.mutate.updateRow("Table1", id, { New: 1234.5 })))
      },
    })
    const set = async (value: string) => {
      fireEvent.change(await screen.findByLabelText("New value for New"), { target: { value } })
      fireEvent.click(screen.getByRole("button", { name: "Set it on 3 rows…" }))
      fireEvent.click(screen.getByRole("button", { name: "Yes, set it" }))
      await screen.findByText("3 rows updated.")
    }
    await set("1,234.50")
    fireEvent.click(screen.getByRole("button", { name: "Undo" }))
    await waitFor(() => expect(cells(emulator, "New")).toEqual([null, null, null]))
    expect(screen.getByLabelText("New value for New")).toHaveValue("")
    await set("7.50")
    expect(cells(emulator, "New")).toEqual([7.5, 7.5, 7.5])
  })

  it("AC-5 says the change is made, with no Undo, when the table can't be read just after it", async () => {
    const { emulator } = setup("Status")
    fireEvent.change(await screen.findByLabelText("New value for Status"), { target: { value: "Done" } })
    const docApi = emulator.grist!.docApi
    const { fetchTable } = docApi
    vi.spyOn(docApi, "fetchTable").mockImplementation(async (id: string) => {
      if (cells(emulator, "Status")[0] === "Done") throw new Error("connection lost")
      return fetchTable(id)
    })
    fireEvent.click(screen.getByRole("button", { name: "Set it on 2 rows…" }))
    fireEvent.click(screen.getByRole("button", { name: "Yes, set it" }))
    expect(await screen.findByText("2 rows updated.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument()
    expect(screen.queryByText(/connection lost/)).not.toBeInTheDocument()
    // Its columns can't be read again either: the field stays.
    expect(screen.getByLabelText("New value for Status")).toBeInTheDocument()
  })

  it("AC-5 puts text held in a date column back as that text", async () => {
    const { emulator } = setup("Due", [
      { id: 1, Title: "Plan", Due: "March 2026" },
      { id: 2, Title: "Build", Due: "soon" },
    ])
    fireEvent.change(await screen.findByLabelText("New value for Due"), { target: { value: "2026-03-09" } })
    fireEvent.click(screen.getByRole("button", { name: "Set it on 2 rows…" }))
    fireEvent.click(screen.getByRole("button", { name: "Yes, set it" }))
    await screen.findByText("2 rows updated.")
    expect(cells(emulator, "Due")).toEqual([day(3, 9), day(3, 9)])
    fireEvent.click(screen.getByRole("button", { name: "Undo" }))
    await waitFor(() => expect(cells(emulator, "Due")).toEqual(["March 2026", "soon"]))
  })

  it("AC-1 offers nothing typed for one column once another is mapped", async () => {
    const { emulator } = setup("Title")
    fireEvent.change(await screen.findByLabelText("New value for Title"), { target: { value: "hello" } })
    emulator.setColumnMappings({ Target: "Due" })
    expect(await screen.findByLabelText("New value for Due")).toHaveValue("")
    fireEvent.click(screen.getByRole("button", { name: "Set it on 2 rows…" }))
    expect(screen.queryByText(/hello/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Yes, set it" }))
    await screen.findByText("2 rows updated.")
    expect(cells(emulator, "Due")).toEqual([null, null, null])
  })

  it("AC-1, AC-5 sets a reference by the row it points to, and Undo puts each row's own back", async () => {
    const { emulator } = setup("Owner", [
      { id: 1, Title: "Plan", Owner: 1 },
      { id: 2, Title: "Build", Owner: 2 },
      { id: 3, Title: "Ship", Owner: 1 },
    ])
    const select = await screen.findByLabelText("New value for Owner")
    // The rows it can point to are read after the form shows.
    await waitFor(() => expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual(["(blank)", "Ada", "Linus"]))
    fireEvent.change(select, { target: { value: "2" } })
    fireEvent.click(screen.getByRole("button", { name: "Set it on 2 rows…" }))
    expect(screen.getByText(/Set Owner to “Linus”/)).toBeInTheDocument()
    // Its row deleted meanwhile, it is named by its number: never as a blank.
    act(() => emulator.mutate.removeRow("People", 2))
    expect(await screen.findByText(/Set Owner to “People\[2\]”/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Yes, set it" }))
    await screen.findByText("2 rows updated.")
    expect(cells(emulator, "Owner")).toEqual([2, 2, 2])
    fireEvent.click(screen.getByRole("button", { name: "Undo" }))
    await waitFor(() => expect(cells(emulator, "Owner")).toEqual([1, 2, 1]))
  })

  it("AC-5 puts back what each cell held, a time with its seconds", async () => {
    const at = Date.UTC(2026, 2, 2, 9, 30, 45) / 1000
    const { emulator } = setup("Start", [
      { id: 1, Title: "Plan", Start: at },
      { id: 2, Title: "Build", Start: null },
    ])
    fireEvent.change(await screen.findByLabelText("New value for Start"), { target: { value: "2026-03-09T10:00" } })
    fireEvent.click(screen.getByRole("button", { name: "Set it on 2 rows…" }))
    fireEvent.click(screen.getByRole("button", { name: "Yes, set it" }))
    await screen.findByText("2 rows updated.")
    fireEvent.click(screen.getByRole("button", { name: "Undo" }))
    await waitFor(() => expect(cells(emulator, "Start")).toEqual([at, null]))
  })

  it("AC-5 offers no Undo for a column once another is mapped, a write still running", async () => {
    const { emulator } = setup("Title")
    fireEvent.change(await screen.findByLabelText("New value for Title"), { target: { value: "hello" } })
    fireEvent.click(screen.getByRole("button", { name: "Set it on 3 rows…" }))
    fireEvent.click(screen.getByRole("button", { name: "Yes, set it" }))
    emulator.setColumnMappings({ Target: "Due" })
    await screen.findByLabelText("New value for Due")
    await waitFor(() => expect(cells(emulator, "Title")).toEqual(["hello", "hello", "hello"]))
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument()
    expect(cells(emulator, "Due")).toEqual([day(3, 1), day(3, 9), null])
    // Nor when its column is mapped again: its rows may have changed since.
    emulator.setColumnMappings({ Target: "Title" })
    await screen.findByLabelText("New value for Title")
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument()
  })

  it("AC-2 counts again when a row changes, and writes nothing over a change it hasn't heard of", async () => {
    const { emulator } = setup("Status")
    fireEvent.change(await screen.findByLabelText("New value for Status"), { target: { value: "Done" } })
    act(() => emulator.mutate.updateRow("Table1", 1, { Status: "Done" }))
    fireEvent.click(await screen.findByRole("button", { name: "Set it on 1 row…" }))
    // Someone sets the cell, and Grist hasn't sent the row yet.
    emulator.state.tables.get("Table1")!.rows[1]!.Status = "To do"
    fireEvent.click(screen.getByRole("button", { name: "Yes, set it" }))
    expect(await screen.findByText(/A row changed at that moment: nothing was written/)).toBeInTheDocument()
    expect(cells(emulator, "Status")).toEqual(["Done", "To do", "Done"])
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument()
  })

  it("AC-1 offers no reference before the rows it can point to are read, and says when they can't be", async () => {
    const { emulator } = setup("Title", [{ id: 1, Title: "Plan", Owner: 1 }])
    await screen.findByLabelText("New value for Title")
    const docApi = (window as unknown as { grist: { docApi: { fetchTable: (id: string) => Promise<unknown> } } }).grist.docApi
    const read = docApi.fetchTable.bind(docApi)
    let refused = true
    vi.spyOn(docApi, "fetchTable").mockImplementation(async (id) => {
      if (id === "People" && refused) throw new Error("no access")
      return read(id)
    })
    emulator.setColumnMappings({ Target: "Owner" })
    await screen.findByLabelText("New value for Owner")
    // Without its rows the list holds "(blank)" alone: setting it would empty the column.
    expect(await screen.findByText(/The table's rows could not be read: no access/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Reading the column…" })).toBeDisabled()
    refused = false
    fireEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(await screen.findByRole("option", { name: "Linus" })).toBeInTheDocument()
    expect(screen.queryByText(/could not be read/)).not.toBeInTheDocument()
  })

  it("AC-6 says when a number field holds no number, and can't apply it", async () => {
    setup("Hours")
    fireEvent.change(await screen.findByLabelText("New value for Hours"), { target: { value: "lots" } })
    expect(screen.getByText("Enter a number.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Set it on|Every row/ })).toBeDisabled()
  })

  it("AC-7 says a formula column can't be set", async () => {
    setup("Total")
    expect(await screen.findByText("Total is calculated by a formula: it can't be set.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Set it on/ })).not.toBeInTheDocument()
  })

  it("AC-8 shows the error when Grist refuses the change", async () => {
    // The mapped column is removed by someone else, and the change goes out before Grist says so:
    // Grist, and the emulator, refuse the write ("Invalid column").
    const withGhost = doc()
    const table = withGhost.tables.Table1!
    table.columns = { ...table.columns, Ghost: { type: "Text", label: "Ghost" } }
    const { emulator } = renderWithGrist(<App />, { widget, emulator: { document: withGhost, widgetInteraction: { access_level: "full" } } })
    emulator.setColumnMappings({ Target: "Ghost" })
    fireEvent.change(await screen.findByLabelText("New value for Ghost"), { target: { value: "boo" } })
    delete emulator.state.tables.get("Table1")!.columns.Ghost
    fireEvent.click(screen.getByRole("button", { name: "Set it on 3 rows…" }))
    fireEvent.click(screen.getByRole("button", { name: "Yes, set it" }))
    expect(await screen.findByText(/Grist did not apply the change/)).toBeInTheDocument()
    expect(cells(emulator, "Title")).toEqual(["Plan", "Build", "Ship"])
    expect(await screen.findByText(/The column “Ghost” was not found in this table/)).toBeInTheDocument()
    expect(screen.getByText(/Grist did not apply the change/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Settings" })).toBeInTheDocument()
  })

  it("AC-10 says when every row has the value already, and writes nothing", async () => {
    const { emulator } = setup("Status", ROWS.map((r) => ({ ...r, Status: "Done" })))
    fireEvent.change(await screen.findByLabelText("New value for Status"), { target: { value: "Done" } })
    expect(screen.getByRole("button", { name: "Every row has this value already" })).toBeDisabled()
    expect(updates(emulator)).toHaveLength(0)
  })
})

it("AC-volume renders 5,000 rows within the DOM budget", () => expectVolume(<App />, widget, demo), VOLUME_TIMEOUT_MS)
