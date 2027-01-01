import "@testing-library/jest-dom/vitest"
import { afterEach, beforeAll, describe, expect, it, vi, onTestFinished } from "vitest"
import { act, actionsOf, cleanup, fireEvent, installJsdomStubs, renderWithGrist, screen, waitFor, within, expectVolume, VOLUME_TIMEOUT_MS } from "grist-widget-sdk/emulator/testing"
import type { GristReplicaDocument } from "grist-widget-sdk"

import App, { Settings, widget } from "./App"
import { demo } from "./demo"

beforeAll(installJsdomStubs)

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const FIELDS = ["Title", "Status", "Tags", "Done", "Hours", "Visits", "Due", "Start", "Tech", "Total", "Notes"]
const day = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / 1000

const document = (): GristReplicaDocument => ({
  generatedAt: "1970-01-01T00:00:00.000Z",
  docName: "Interventions",
  mode: "schema+data",
  tables: {
    Interventions: {
      columns: {
        Title: { type: "Text", label: "Title", colRef: 1 },
        Status: { type: "Choice", label: "Status", colRef: 2, widgetOptions: { choices: ["Open", "Done"] } },
        Tags: { type: "ChoiceList", label: "Tags", colRef: 3, widgetOptions: { choices: ["urgent", "client"] } },
        Done: { type: "Bool", label: "Done", colRef: 4 },
        Hours: { type: "Numeric", label: "Hours", colRef: 5 },
        Visits: { type: "Int", label: "Visits", colRef: 6 },
        Due: { type: "Date", label: "Due", colRef: 7 },
        Start: { type: "DateTime:Europe/Paris", label: "Start", colRef: 8 },
        Tech: { type: "Ref:Technicians", label: "Technician", colRef: 9, visibleColRef: 20 },
        Total: { type: "Numeric", label: "Total", colRef: 10, isFormula: true, formula: "$Hours * 2" },
        Notes: { type: "Text", label: "Notes", colRef: 11, widgetOptions: { wrap: true } },
      },
      rows: [
        {
          id: 1,
          Title: "Fix the boiler",
          Status: "Open",
          Tags: ["L", "urgent"],
          Done: false,
          Hours: 3,
          Visits: 1,
          Due: day(2026, 3, 2),
          // 12:30 UTC on the day Paris moves to summer time: 14:30 in Paris.
          Start: Date.UTC(2026, 2, 29, 12, 30) / 1000,
          Tech: 2,
          Total: 6,
          Notes: "Bring the <b>spare</b> valve",
        },
        { id: 2, Title: "Paint the hall", Status: "Done", Tags: null, Done: true, Hours: 8, Visits: 2, Due: null, Start: null, Tech: 0, Total: 16, Notes: "" },
      ],
    },
    Technicians: {
      columns: { Name: { type: "Text", label: "Name", colRef: 20 } },
      rows: [
        { id: 1, Name: "Léa" },
        { id: 2, Name: "Marc" },
      ],
    },
  },
})

function setup(fields: string[] = FIELDS) {
  const result = renderWithGrist(<App />, { widget, emulator: { document: document(), widgetInteraction: { access_level: "full" } } })
  result.emulator.setColumnMappings({ Fields: fields })
  result.emulator.selectRow(1)
  return result
}

/** The files a files field shows, by their names. */
const fileNames = () =>
  within(screen.getByRole("group", { name: "Files" }))
    .queryAllByRole("button", { name: /^Open / })
    .map((b) => b.getAttribute("aria-label")!.slice("Open ".length))

const row = (emulator: ReturnType<typeof setup>["emulator"], id: number) =>
  emulator.state.tables.get("Interventions")!.rows.find((r) => r.id === id) as Record<string, unknown> | undefined
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save" }))
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

describe("Record editor", () => {
  it("AC-1 shows a field per mapped column, in order, labelled, with the row's values", async () => {
    const { container } = setup()
    expect(await screen.findByLabelText("Title")).toHaveValue("Fix the boiler")
    const labels = [...container.querySelectorAll("label, span[id$='-label']")].map((l) => l.textContent)
    expect(labels).toEqual(["Title", "Status", "Tags", "Done", "Hours", "Visits", "Due", "Start", "Technician", "Total", "Notes"])
    expect(screen.getByLabelText("Hours")).toHaveValue("3")
    expect(screen.getByLabelText("Notes")).toHaveValue("Bring the <b>spare</b> valve")
  })

  it("AC-2 types each field by its column: choices, toggles, a switch, a date, the referenced rows", async () => {
    setup()
    const status = await screen.findByLabelText("Status")
    expect(within(status).getAllByRole("option").map((o) => o.textContent)).toEqual(["—", "Open", "Done"])
    expect(status).toHaveValue("Open")
    const tags = screen.getByRole("group", { name: "Tags" })
    expect(within(tags).getByRole("button", { name: "urgent" })).toHaveAttribute("aria-pressed", "true")
    expect(within(tags).getByRole("button", { name: "client" })).toHaveAttribute("aria-pressed", "false")
    expect(screen.getByRole("switch", { name: "Done" })).not.toBeChecked()
    expect(screen.getByLabelText("Due")).toHaveAttribute("type", "date")
    expect(screen.getByLabelText("Due")).toHaveValue("2026-03-02")
    const tech = screen.getByLabelText("Technician")
    await waitFor(() => expect(within(tech).getAllByRole("option").map((o) => o.textContent)).toEqual(["—", "Léa", "Marc"]))
    expect(tech).toHaveValue("2")
  })

  it("AC-2 reads a list whose first choice is \"E\" as its choices, not a formula error (#135)", async () => {
    const { emulator } = setup()
    // A choice "E", then "urgent", as Grist stores them: the tag, then the choices.
    emulator.mutate.updateRow("Interventions", 1, { Tags: ["L", "E", "urgent"] })
    await waitFor(() =>
      expect(within(screen.getByRole("group", { name: "Tags" })).getByRole("button", { name: "urgent" })).toHaveAttribute("aria-pressed", "true")
    )
  })

  it("AC-3 shows a formula column's value without letting it be edited", async () => {
    setup()
    const total = await screen.findByLabelText("Total")
    expect(total).toHaveValue("6")
    expect(total).toHaveAttribute("readonly")
  })

  it("AC-4 saves only the changed fields, encoded, in one action", async () => {
    const { emulator } = setup()
    await screen.findByLabelText("Title")
    // Put back as it was, a field isn't changed.
    type("Notes", "Bring nothing")
    type("Notes", "Bring the <b>spare</b> valve")
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
    type("Title", "Fix the boiler today")
    type("Due", "2026-04-01")
    fireEvent.click(within(screen.getByRole("group", { name: "Tags" })).getByRole("button", { name: "client" }))
    fireEvent.click(screen.getByRole("switch", { name: "Done" }))
    await waitFor(() => expect(screen.getByLabelText("Technician")).toHaveDisplayValue("Marc"))
    type("Technician", "1")
    const before = actionsOf(emulator).length
    save()
    await waitFor(() => expect(row(emulator, 1)?.Title).toBe("Fix the boiler today"))
    const written = actionsOf(emulator).slice(before)
    expect(written).toHaveLength(1)
    const fields = written[0]!.at(-1) as Record<string, unknown>
    expect(Object.keys(fields).sort()).toEqual(["Done", "Due", "Tags", "Tech", "Title"])
    expect(row(emulator, 1)).toMatchObject({ Due: day(2026, 4, 1), Tags: ["L", "urgent", "client"], Done: true, Tech: 1, Status: "Open" })
  })

  it("AC-4 keeps a text's line breaks when it is edited, in a column that doesn't wrap", async () => {
    const { emulator } = setup()
    act(() => emulator.mutate.updateRow("Interventions", 1, { Title: "12 rue X\n75001 Paris" }))
    await waitFor(() => expect(screen.getByLabelText("Title")).toHaveValue("12 rue X\n75001 Paris"))
    type("Title", `${(screen.getByLabelText("Title") as HTMLTextAreaElement).value}!`)
    // Someone else makes it one line meanwhile: the person's own lines stay.
    act(() => emulator.mutate.updateRow("Interventions", 1, { Title: "Paris", Notes: "Moved" }))
    await waitFor(() => expect(screen.getByLabelText("Notes")).toHaveValue("Moved"))
    type("Title", `${(screen.getByLabelText("Title") as HTMLTextAreaElement).value}!`)
    save()
    fireEvent.click(await screen.findByRole("button", { name: "Keep mine" }))
    save()
    await waitFor(() => expect(row(emulator, 1)).toMatchObject({ Title: "12 rue X\n75001 Paris!!" }))
  })

  it("AC-5 puts the row's values back on Cancel", async () => {
    setup()
    await screen.findByLabelText("Title")
    type("Title", "Something else")
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(screen.getByLabelText("Title")).toHaveValue("Fix the boiler")
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
  })

  it("AC-6 says when a number field holds no number, or no whole number, and disables Save", async () => {
    setup()
    await screen.findByLabelText("Hours")
    type("Hours", "three")
    expect(screen.getByText("Enter a number.")).toBeInTheDocument()
    expect(screen.getByLabelText("Hours")).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
    type("Hours", "3.5")
    type("Visits", "1.5")
    expect(screen.queryByText("Enter a number.")).not.toBeInTheDocument()
    expect(screen.getByText("Enter a whole number.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
  })

  it("AC-6 never takes a date half typed, or a day that doesn't exist, for an emptied field: it says so and writes nothing", async () => {
    // A browser's date box then gives the page an empty text, as an empty one does, and says so only here.
    const holds = (label: string, badInput: boolean) => Object.defineProperty(screen.getByLabelText(label), "validity", { configurable: true, value: { badInput } })
    const { emulator } = setup()
    await screen.findByLabelText("Due")
    const before = actionsOf(emulator).length
    holds("Due", true)
    type("Due", "")
    expect(screen.getByLabelText("Due")).toHaveAccessibleDescription("This date is incomplete, or doesn't exist.")
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
    // Erased to the end, it is empty: no event says so but the key's.
    holds("Due", false)
    fireEvent.keyUp(screen.getByLabelText("Due"), { key: "Backspace" })
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled()

    // An empty box half filled tells the page nothing, and Enter saves without leaving it.
    act(() => emulator.selectRow(2))
    await waitFor(() => expect(screen.getByLabelText("Title")).toHaveValue("Paint the hall"))
    type("Title", "Paint it")
    holds("Start", true)
    fireEvent.keyDown(screen.getByLabelText("Start"), { key: "Enter" })
    expect(screen.getByLabelText("Start")).toHaveAccessibleDescription("This date is incomplete, or doesn't exist.")
    save()
    expect(actionsOf(emulator)).toHaveLength(before)
    // What is half typed is the row's: Cancel, or another row, starts with another box.
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect((screen.getByLabelText("Start") as HTMLInputElement).validity.badInput).toBe(false)
  })

  it("AC-6 reads a number in the document's locale, which Grist writes in the widget's address", async () => {
    window.history.replaceState(null, "", "/?culture=en-US")
    onTestFinished(() => window.history.replaceState(null, "", "/"))
    const { emulator } = setup()
    await screen.findByLabelText("Hours")
    type("Hours", "3,5")
    expect(screen.getByText("Enter a number.")).toBeInTheDocument()
    type("Hours", "1,234")
    save()
    await waitFor(() => expect(row(emulator, 1)?.Hours).toBe(1234))
  })

  it("AC-6 saves a row whose number field, left as it was, holds text", async () => {
    const { emulator } = setup()
    act(() => emulator.mutate.updateRow("Interventions", 1, { Hours: "n/a" }))
    await waitFor(() => expect(screen.getByLabelText("Hours")).toHaveValue("n/a"))
    expect(screen.queryByText("Enter a number.")).not.toBeInTheDocument()
    type("Title", "Fix the boiler today")
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled()
    save()
    await waitFor(() => expect(row(emulator, 1)?.Title).toBe("Fix the boiler today"))
    expect(row(emulator, 1)?.Hours).toBe("n/a")
  })

  it("AC-6 keeps the form, and saves the row, when a date and time field left as it was holds text", async () => {
    const { emulator } = setup()
    act(() => emulator.mutate.updateRow("Interventions", 1, { Start: "soon", Due: "later" }))
    await waitFor(() => expect(screen.getByLabelText("Title")).toHaveValue("Fix the boiler"))
    type("Title", "Fix the boiler today")
    save()
    await waitFor(() => expect(row(emulator, 1)?.Title).toBe("Fix the boiler today"))
    expect(row(emulator, 1)).toMatchObject({ Start: "soon", Due: "later" })
  })

  it("AC-7 keeps a row's unsaved edits when another row is selected and back", async () => {
    const { emulator } = setup()
    await screen.findByLabelText("Title")
    type("Title", "Half-typed")
    emulator.selectRow(2)
    await waitFor(() => expect(screen.getByLabelText("Title")).toHaveValue("Paint the hall"))
    expect(screen.queryByText("Not saved")).not.toBeInTheDocument()
    emulator.selectRow(1)
    await waitFor(() => expect(screen.getByLabelText("Title")).toHaveValue("Half-typed"))
    expect(screen.getByText("Not saved")).toBeInTheDocument()
  })

  it("AC-7 saves a row while another one's save is on its way", async () => {
    const { emulator } = setup()
    await screen.findByLabelText("Title")
    const slow = { ...emulator.grist!.selectedTable, update: vi.fn(() => new Promise<void>(() => {})) }
    vi.spyOn(emulator.grist!, "selectedTable", "get").mockReturnValue(slow)
    type("Title", "Slow")
    save()
    expect(await screen.findByRole("button", { name: "Saving…" })).toBeDisabled()
    await waitFor(() => expect(slow.update).toHaveBeenCalled())
    vi.restoreAllMocks()
    emulator.selectRow(2)
    await waitFor(() => expect(screen.getByLabelText("Title")).toHaveValue("Paint the hall"))
    type("Title", "Quick")
    save()
    await waitFor(() => expect(row(emulator, 2)).toMatchObject({ Title: "Quick" }))
  })

  it("AC-7 keeps what is typed in a field while its save is on its way, then saves it", async () => {
    const { emulator } = setup()
    await screen.findByLabelText("Title")
    const table = emulator.grist!.selectedTable
    let release!: () => void
    const held = new Promise<void>((resolve) => (release = resolve))
    const update = vi.fn(async (...given: Parameters<typeof table.update>) => {
      await held
      return table.update(...given)
    })
    vi.spyOn(emulator.grist!, "selectedTable", "get").mockReturnValue({ ...table, update })
    type("Title", "First")
    save()
    await waitFor(() => expect(update).toHaveBeenCalled())
    type("Title", "Second")
    release()
    await waitFor(() => expect(row(emulator, 1)?.Title).toBe("First"))
    await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeEnabled())
    expect(screen.getByLabelText("Title")).toHaveValue("Second")
    save()
    await waitFor(() => expect(row(emulator, 1)?.Title).toBe("Second"))
  })

  it("AC-8 adds a row from an empty form, and selects it", async () => {
    const { emulator } = setup()
    await screen.findByLabelText("Title")
    fireEvent.click(screen.getByRole("button", { name: "New" }))
    expect(screen.getByRole("heading", { name: "New row" })).toBeInTheDocument()
    expect(screen.getByLabelText("Title")).toHaveValue("")
    type("Title", "Check the roof")
    type("Status", "Open")
    // Emptied by the person, it is written empty: its column may fill in what a new row leaves out.
    type("Notes", "Later")
    type("Notes", "")
    save()
    await waitFor(() => expect(emulator.state.tables.get("Interventions")!.rows).toHaveLength(3))
    const added = emulator.state.tables.get("Interventions")!.rows.at(-1) as Record<string, unknown>
    expect(added).toMatchObject({ Title: "Check the roof", Status: "Open" })
    expect(Object.keys(actionsOf(emulator).at(-1)!.at(-1) as Record<string, unknown>).sort()).toEqual(["Notes", "Status", "Title"])
    await waitFor(() => expect(emulator.state.selection.rowId).toBe(added.id))
  })

  it("AC-20 keeps a row it added open when the selection beside it doesn't show it, says so, and selects it once it does", async () => {
    const { emulator } = setup()
    // The section shows Marc's rows, as a list of technicians beside it filters them.
    const view = emulator.api.GristView
    const all = view.fetchSelectedTable.bind(view)
    vi.spyOn(view, "fetchSelectedTable").mockImplementation(async (options) => {
      const sent = (await all(options)) as Record<string, unknown[]>
      const kept = sent.id!.map((id) => row(emulator, id as number)?.Tech === 2)
      return Object.fromEntries(Object.entries(sent).map(([column, values]) => [column, values.filter((_, i) => kept[i])])) as never
    })
    await screen.findByLabelText("Title")
    fireEvent.click(screen.getByRole("button", { name: "New" }))
    type("Title", "Check the roof")
    save()
    expect(await screen.findByText(/The row is added, but it isn't among the rows of this page/)).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Row 3" })).toBeInTheDocument()
    expect(await screen.findByLabelText("Title")).toHaveValue("Check the roof")
    expect(emulator.state.selection.rowId).toBe(1)

    type("Technician", "2")
    save()
    await waitFor(() => expect(emulator.state.selection.rowId).toBe(3))
    expect(row(emulator, 3)).toMatchObject({ Title: "Check the roof", Tech: 2 })
    await waitFor(() => expect(screen.queryByText(/The row is added/)).not.toBeInTheDocument())
  })

  it("AC-9 says why a save fails, once: under the field at fault, or by Save when Grist refuses the row; the edits stay", async () => {
    const withGhost = document()
    const table = withGhost.tables.Interventions!
    table.columns = { ...table.columns, Ghost: { type: "Text", label: "Ghost" } }
    const { emulator } = renderWithGrist(<App />, { widget, emulator: { document: withGhost, widgetInteraction: { access_level: "full" } } })
    emulator.setColumnMappings({ Fields: ["Title", "Ghost"] })
    emulator.selectRow(1)
    await screen.findByLabelText("Ghost")
    // Someone else removes the column, and the save goes out before Grist says so.
    type("Ghost", "boo")
    const { Ghost } = emulator.state.tables.get("Interventions")!.columns
    delete emulator.state.tables.get("Interventions")!.columns.Ghost
    save()
    await waitFor(() => expect(screen.getByLabelText("Ghost")).toHaveAccessibleDescription(expect.stringContaining("Grist did not save it: no such column")))
    expect(screen.getAllByText(/did not save/)).toHaveLength(1)
    expect(screen.getByLabelText("Ghost")).toHaveFocus()
    // A document's rule refuses the whole row, and names no cell.
    emulator.state.tables.get("Interventions")!.columns.Ghost = Ghost!
    const refuses = { ...emulator.grist!.selectedTable, update: () => Promise.reject(new Error("Blocked by row update access rules")) }
    vi.spyOn(emulator.grist!, "selectedTable", "get").mockReturnValue(refuses)
    save()
    expect(await screen.findByText("Grist did not save it: Blocked by row update access rules")).toBeInTheDocument()
    expect(screen.getAllByText(/Blocked by/)).toHaveLength(1)
    expect(screen.getByLabelText("Ghost")).toHaveValue("boo")
    expect(screen.getByLabelText("Ghost")).not.toHaveAttribute("aria-invalid")
    expect(screen.getByText("Not saved")).toBeInTheDocument()
  })

  it("AC-19 says what a cell holds that its column doesn't take, and leaves it so until its field is changed", async () => {
    const { emulator } = setup()
    act(() => emulator.mutate.updateRow("Interventions", 1, { Due: "soon", Done: "maybe", Tech: "Bob" }))
    const said = (held: string) => `The cell holds “${held}”, which its column doesn't take.`
    await waitFor(() => expect(screen.getByLabelText("Due")).toHaveAccessibleDescription(said("soon")))
    expect(screen.getByRole("switch", { name: "Done" })).toHaveAccessibleDescription(said("maybe"))
    expect(screen.getByLabelText("Technician")).toHaveAccessibleDescription(said("Bob"))
    type("Title", "Boiler, again")
    save()
    await waitFor(() => expect(row(emulator, 1)).toMatchObject({ Title: "Boiler, again", Due: "soon", Done: "maybe", Tech: "Bob" }))
    type("Due", "2026-03-09")
    expect(screen.queryByText(said("soon"))).toBeNull()
    save()
    await waitFor(() => expect(row(emulator, 1)).toMatchObject({ Due: day(2026, 3, 9) }))
  })

  it("AC-19 empties a switch, a reference or a list that holds what its column doesn't take", async () => {
    const { emulator } = setup()
    act(() => emulator.mutate.updateRow("Interventions", 1, { Done: "maybe", Tech: "Bob", Tags: "loose" }))
    expect(await screen.findByText("The cell holds “maybe”, which its column doesn't take.")).toBeInTheDocument()
    await waitFor(() => expect(within(screen.getByLabelText("Technician")).getAllByRole("option")).toHaveLength(3))
    for (let i = 0; i < 2; i++) {
      fireEvent.click(screen.getByRole("switch", { name: "Done" }))
      fireEvent.click(screen.getByRole("button", { name: "client" }))
      type("Technician", i ? "" : "1")
    }
    save()
    await waitFor(() => expect(row(emulator, 1)).toMatchObject({ Done: false, Tech: 0, Tags: null }))
  })

  it("AC-11 shows and writes a DateTime in the column's time zone", async () => {
    const { emulator } = setup()
    expect(await screen.findByLabelText("Start")).toHaveValue("2026-03-29T14:30")
    type("Start", "2026-10-25T09:00")
    save()
    // 25 October 2026, the day Paris goes back to winter time: 09:00 there is 08:00 UTC.
    await waitFor(() => expect(row(emulator, 1)?.Start).toBe(Date.UTC(2026, 9, 25, 8, 0) / 1000))
  })

  it("AC-12 says when no row is selected, and offers New and the settings", async () => {
    const { emulator } = setup()
    await screen.findByLabelText("Title")
    emulator.selectRow(null)
    expect(await screen.findByText(/No row is selected/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Settings" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "New" }))
    expect(screen.getByRole("heading", { name: "New row" })).toBeInTheDocument()
  })
})

/** The rows a list of references holds, as the field names them, in its order. */
const listed = (label: string) =>
  within(screen.getByLabelText(label).closest<HTMLElement>("[id$='-field']")!)
    .queryAllByRole("button", { name: /^Remove / })
    .map((button) => button.getAttribute("aria-label")!.replace("Remove ", ""))

describe("AC-3 a field that can't be edited reads as its column shows it", () => {
  function computed(): GristReplicaDocument {
    const doc = document()
    const table = doc.tables.Interventions!
    Object.assign(table.columns!, {
      Ends: { type: "Date", label: "Ends", colRef: 12, isFormula: true, formula: "$Due", widgetOptions: { dateFormat: "DD/MM/YYYY" } },
      Seen: { type: "DateTime:Europe/Paris", label: "Seen", colRef: 13, isFormula: true, formula: "$Start" },
      Lead: { type: "Ref:Technicians", label: "Lead", colRef: 14, visibleColRef: 20, displayColRef: 18, isFormula: true, formula: "$Tech" },
      Team: { type: "RefList:Technicians", label: "Team", colRef: 15, visibleColRef: 20, displayColRef: 19 },
      Files: { type: "Attachments", label: "Files", colRef: 16 },
      // Where Grist keeps what a reference shows.
      gristHelper_Display: { type: "Any", colRef: 18, isFormula: true, formula: "$Lead.Name" },
      gristHelper_Display2: { type: "Any", colRef: 19, isFormula: true, formula: "$Team.Name" },
    })
    Object.assign(table.rows![0]!, { Ends: day(2026, 3, 2), Seen: Date.UTC(2026, 2, 29, 12, 30) / 1000, Lead: 2, Team: ["L", 1, 2], Files: ["L", 11, 12], gristHelper_Display: "Marc", gristHelper_Display2: ["L", "Léa", "Marc"] })
    Object.assign(table.rows![1]!, { Ends: null, Seen: null, Lead: 0, Team: null, Files: null, gristHelper_Display: "", gristHelper_Display2: null })
    doc.tables._grist_Attachments = {
      columns: { fileName: { type: "Text" } },
      rows: [
        { id: 11, fileName: "quote.pdf" },
        { id: 12, fileName: "boiler.jpg" },
      ],
    }
    return doc
  }

  it("AC-3, AC-15 shows a date, a reference's row and a file's name, not what Grist stores, with no field mapped", async () => {
    const { emulator } = renderWithGrist(<App />, { widget, emulator: { document: computed(), widgetInteraction: { access_level: "full" } } })
    emulator.setColumnMappings({ Fields: [] })
    emulator.selectRow(1)
    await waitFor(() => expect(screen.getByLabelText("Lead")).toHaveValue("Marc"))
    expect(screen.getByLabelText("Ends")).toHaveValue("02/03/2026")
    // 12:30 UTC, read on the column's clock: 14:30 in Paris.
    expect(screen.getByLabelText("Seen")).toHaveValue("2026-03-29 2:30pm")
    expect(listed("Team")).toEqual(["Léa", "Marc"])
    await waitFor(() => expect(fileNames()).toEqual(["quote.pdf", "boiler.jpg"]))
    for (const label of ["Ends", "Seen", "Lead"]) expect(screen.getByLabelText(label)).toHaveAttribute("readonly")
    // An empty cell stays empty: no row 0, no date of 1970, no file.
    act(() => emulator.selectRow(2))
    await waitFor(() => expect(screen.getByLabelText("Title")).toHaveValue("Paint the hall"))
    for (const label of ["Ends", "Seen", "Lead"]) expect(screen.getByLabelText(label)).toHaveValue("")
    expect(listed("Team")).toEqual([])
    expect(fileNames()).toEqual([])
  })

  it("AC-3 shows the rows a mapped list of references points to, a number its rows show never taken for a row", async () => {
    const doc = computed()
    // Orders shows each job's number: job 1 is No 2, and job 2 exists.
    Object.assign(doc.tables.Interventions!.columns!, {
      Orders: { type: "RefList:Jobs", label: "Orders", colRef: 17, visibleColRef: 30, displayColRef: 31 },
      gristHelper_Display3: { type: "Any", isFormula: true, formula: "$Orders.No", colRef: 31 },
    })
    Object.assign(doc.tables.Interventions!.rows![0]!, { Orders: ["L", 1, 2], gristHelper_Display3: ["L", 2, 1001] })
    doc.tables.Jobs = {
      columns: { No: { type: "Int", label: "No", colRef: 30 } },
      rows: [
        { id: 1, No: 2 },
        { id: 2, No: 1001 },
      ],
    }
    const { emulator } = renderWithGrist(<App />, { widget, emulator: { document: doc, widgetInteraction: { access_level: "full" } } })
    emulator.setColumnMappings({ Fields: ["Title", "Orders", "Lead", "Team", "Files", "Ends"] })
    emulator.selectRow(1)
    await waitFor(() => expect(listed("Orders")).toEqual(["2", "1001"]))
    await waitFor(() => expect(screen.getByLabelText("Lead")).toHaveValue("Marc"))
    expect(listed("Team")).toEqual(["Léa", "Marc"])
    expect(screen.getByLabelText("Ends")).toHaveValue("02/03/2026")
    await waitFor(() => expect(fileNames()).toEqual(["quote.pdf", "boiler.jpg"]))
  })

  it.each(["whole", "row by row"])("AC-2 names a reference's own row as its cell does when the access rules hide the names in their table, %s", async (hidden) => {
    const doc = computed()
    doc.tables.Interventions!.columns!.Tech!.displayColRef = 18
    doc.tables.Technicians!.columns!.Town = { type: "Text", colRef: 21 }
    if (hidden === "row by row") for (const technician of doc.tables.Technicians!.rows!) technician.Name = ["C"]
    const { emulator } = renderWithGrist(<App />, { widget, emulator: { document: doc, widgetInteraction: { access_level: "full" } } })
    // As Grist does it for a whole column: the table comes without the column, and the column without its table.
    const docApi = emulator.grist!.docApi
    const { fetchTable } = docApi
    if (hidden === "whole")
      vi.spyOn(docApi, "fetchTable").mockImplementation(async (id: string) => {
        const table = await fetchTable(id)
        if (id === "_grist_Tables_column") return { ...table, parentId: table.parentId!.map((parent, i) => (table.id![i] === 20 ? 0 : parent)) }
        return id === "Technicians" ? { id: table.id!, Town: table.id!.map(() => "") } : table
      })
    emulator.setColumnMappings({ Fields: ["Tech"] })
    emulator.selectRow(1)
    await waitFor(() => expect(within(screen.getByLabelText("Technician")).getAllByRole("option").map((o) => o.textContent)).toEqual(["—", "#1", "Marc"]))
  })

  it("AC-15 names a file attached while the form is open", async () => {
    const { emulator } = renderWithGrist(<App />, { widget, emulator: { document: computed(), widgetInteraction: { access_level: "full" } } })
    emulator.setColumnMappings({ Fields: [] })
    emulator.selectRow(1)
    await waitFor(() => expect(fileNames()).toEqual(["quote.pdf", "boiler.jpg"]))
    act(() => {
      // The next row of the files' table: 13.
      emulator.mutate.addRow("_grist_Attachments", { fileName: "invoice.pdf" })
      emulator.mutate.updateRow("Interventions", 1, { Files: ["L", 11, 12, 13] })
    })
    await waitFor(() => expect(fileNames()).toEqual(["quote.pdf", "boiler.jpg", "invoice.pdf"]))
  })

  /** Grist's attachment endpoints: a file's bytes by its id, and an upload answered with the next ids. */
  function attachments(...uploads: (number[] | Error)[]) {
    const types: Record<number, string> = { 11: "application/pdf", 12: "image/jpeg", 13: "image/png" }
    URL.createObjectURL = vi.fn((blob: Blob) => `blob:${blob.type}`)
    URL.revokeObjectURL = vi.fn()
    return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const id = Number(/\/attachments\/(\d+)\/download/.exec(String(input))?.[1])
      const type = types[id] ?? (id > 100 ? "image/jpeg" : undefined)
      if (id) return type ? new Response("bytes", { headers: { "content-type": type } }) : new Response("gone", { status: 404 })
      const next = uploads.shift() ?? []
      return next instanceof Error ? new Response(next.message, { status: 500, statusText: "Server error" }) : new Response(JSON.stringify(next))
    })
  }
  function setupFiles(readOnly = false, change: (doc: ReturnType<typeof computed>) => void = () => {}) {
    const doc = { ...computed(), accessToken: { token: "tok", baseUrl: "https://grist.example/api/docs/doc1", ttlMsecs: 60_000 } }
    change(doc)
    const result = renderWithGrist(<App />, { widget, readOnly, emulator: { document: doc, widgetInteraction: { access_level: "full" } } })
    result.emulator.setColumnMappings({ Fields: [] })
    result.emulator.selectRow(1)
    return result
  }
  const picture = (name: string) => new File(["x"], name, { type: "image/png" })
  /** Uploads answer only when the test lets them. */
  function holdUploads(fetched: ReturnType<typeof attachments>) {
    const answer = fetched.getMockImplementation()!
    let release!: () => void
    const held = new Promise<void>((resolve) => (release = resolve))
    fetched.mockImplementation(async (...args) => {
      if (!String(args[0]).includes("/download")) await held
      return answer(...args)
    })
    return () => act(async () => (release(), await held))
  }
  const dropOnFiles = (name: string) =>
    fireEvent.drop(screen.getByRole("group", { name: "Files" }), { dataTransfer: { types: ["Files"], files: [picture(name)] } })

  it("AC-15 shows a row's files, opens one large, and writes one removed on Save", async () => {
    attachments()
    const { emulator } = setupFiles()
    await waitFor(() => expect(fileNames()).toEqual(["quote.pdf", "boiler.jpg"]))
    // An image is its own thumbnail, and opens large; the next file is a key away.
    fireEvent.click(await screen.findByRole("button", { name: "Open boiler.jpg" }))
    const large = within(await screen.findByRole("dialog", { name: "boiler.jpg" }))
    expect(await large.findByRole("img", { name: "boiler.jpg" })).toHaveAttribute("src", "blob:image/jpeg")
    expect(large.getByText("File 2 of 2")).toBeInTheDocument()
    expect(large.getByRole("link", { name: "Download" })).toHaveAttribute("download", "boiler.jpg")
    fireEvent.click(large.getByRole("button", { name: "Next" }))
    expect(await screen.findByRole("dialog", { name: "quote.pdf" })).toBeInTheDocument()
    fireEvent.keyDown(screen.getByRole("dialog", { name: "quote.pdf" }), { key: "Escape" })
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    // Removed from the form; the cell changes with Save, in the one action.
    fireEvent.click(screen.getByRole("button", { name: "Remove quote.pdf" }))
    expect(fileNames()).toEqual(["boiler.jpg"])
    expect(row(emulator, 1)!.Files).toEqual(["L", 11, 12])
    save()
    await waitFor(() => expect(row(emulator, 1)!.Files).toEqual(["L", 12]))
    expect(actionsOf(emulator).filter((a) => String(a[0]).includes("Update"))).toHaveLength(1)
  })

  it("AC-15 shows a row's first twelve files and the rest when asked; the previous of the first is the last, fetched then", async () => {
    const fetched = attachments()
    setupFiles(false, (doc) => {
      // Fourteen files on the row: twelve pictures, the PDF, and a last picture.
      doc.tables.Interventions!.rows![0]!.Files = ["L", ...Array.from({ length: 12 }, (_, i) => 101 + i), 11, 13]
      doc.tables._grist_Attachments!.rows = [
        ...Array.from({ length: 12 }, (_, i) => ({ id: 101 + i, fileName: `photo-${i + 1}.jpg` })),
        { id: 11, fileName: "quote.pdf" },
        { id: 13, fileName: "last.png" },
      ]
    })
    await waitFor(() => expect(fileNames()).toHaveLength(12))
    expect(fileNames()).not.toContain("last.png")
    const downloads = () => fetched.mock.calls.filter(([url]) => String(url).includes("/download")).length
    await waitFor(() => expect(downloads()).toBe(12))
    // The file before the first is the last one, which the field hadn't shown: it is fetched to be seen.
    fireEvent.click(screen.getByRole("button", { name: "Open photo-1.jpg" }))
    fireEvent.click(within(await screen.findByRole("dialog", { name: "photo-1.jpg" })).getByRole("button", { name: "Previous" }))
    const last = within(await screen.findByRole("dialog", { name: "last.png" }))
    expect(last.getByText("File 14 of 14")).toBeInTheDocument()
    expect(await last.findByRole("img", { name: "last.png" })).toHaveAttribute("src", "blob:image/png")
    fireEvent.keyDown(screen.getByRole("dialog", { name: "last.png" }), { key: "Escape" })
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    fireEvent.click(screen.getByRole("button", { name: "Show all 14 files" }))
    await waitFor(() => expect(fileNames()).toHaveLength(14))
    expect(screen.queryByRole("button", { name: /Show all/ })).toBeNull()
  })

  it("AC-15 adds files chosen, dropped or pasted: uploaded at once, in the cell on Save", async () => {
    const fetchMock = attachments([13], new Error("disk full"))
    const { emulator } = setupFiles()
    await waitFor(() => expect(fileNames()).toEqual(["quote.pdf", "boiler.jpg"]))
    act(() => void emulator.mutate.addRow("_grist_Attachments", { fileName: "plan.png" }))
    fireEvent.drop(screen.getByRole("group", { name: "Files" }), { dataTransfer: { types: ["Files"], files: [picture("plan.png")] } })
    await waitFor(() => expect(fileNames()).toEqual(["quote.pdf", "boiler.jpg", "plan.png"]))
    expect(fetchMock.mock.calls.some(([url]) => /\/attachments\?auth=tok/.test(String(url)))).toBe(true)
    // Not in the document's cell before Save.
    expect(row(emulator, 1)!.Files).toEqual(["L", 11, 12])
    // An upload Grist refuses names its file, and adds nothing.
    fireEvent.change(screen.getByLabelText("Add files", { selector: "input" }), { target: { files: [picture("huge.png")] } })
    expect(await screen.findByText(/huge\.png could not be added/)).toBeInTheDocument()
    expect(fileNames()).toEqual(["quote.pdf", "boiler.jpg", "plan.png"])
    // Save is there again once no file is on its way.
    await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeEnabled())
    save()
    await waitFor(() => expect(row(emulator, 1)!.Files).toEqual(["L", 11, 12, 13]))
  })

  it("AC-15 keeps a row's files its own when another row is shown before its upload ends", async () => {
    const release = holdUploads(attachments([14]))
    const { emulator } = setupFiles(false, (doc) => {
      doc.tables.Interventions!.rows![1]!.Files = ["L", 13]
      // Not the file sent: with access rules, Grist names it to no one but the owner until a cell holds it.
      doc.tables._grist_Attachments!.rows!.push({ id: 13, fileName: "site.png" })
    })
    await waitFor(() => expect(fileNames()).toEqual(["quote.pdf", "boiler.jpg"]))
    dropOnFiles("plan.png")
    act(() => emulator.selectRow(2))
    await waitFor(() => expect(fileNames()).toEqual(["site.png"]))
    await release()
    // The other row got nothing, and the first has its two files and the new one.
    expect(fileNames()).toEqual(["site.png"])
    act(() => emulator.selectRow(1))
    await waitFor(() => expect(fileNames()).toEqual(["quote.pdf", "boiler.jpg", "plan.png"]))
    await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeEnabled())
    save()
    await waitFor(() => expect(row(emulator, 1)!.Files).toEqual(["L", 11, 12, 14]))
    expect(row(emulator, 2)!.Files).toEqual(["L", 13])
  })

  it("AC-15 adds a file that arrives to its row's files as they are then: the row left, come back to, a file removed and another added meanwhile", async () => {
    const fetched = attachments([15], [14])
    const answer = fetched.getMockImplementation()!
    const release = holdUploads(fetched)
    const { emulator } = setupFiles(false, (doc) => {
      doc.tables.Interventions!.rows![1]!.Files = ["L", 13]
      doc.tables._grist_Attachments!.rows!.push({ id: 13, fileName: "site.png" }, { id: 14, fileName: "plan.png" }, { id: 15, fileName: "photo.png" })
    })
    await waitFor(() => expect(fileNames()).toEqual(["quote.pdf", "boiler.jpg"]))
    dropOnFiles("plan.png")
    act(() => emulator.selectRow(2))
    await waitFor(() => expect(fileNames()).toEqual(["site.png"]))
    act(() => emulator.selectRow(1))
    await waitFor(() => expect(fileNames()).toEqual(["quote.pdf", "boiler.jpg"]))
    fireEvent.click(screen.getByRole("button", { name: "Remove quote.pdf" }))
    // A lighter one, sent after it, lands first.
    fetched.mockImplementation(answer)
    dropOnFiles("photo.png")
    await waitFor(() => expect(fileNames()).toEqual(["boiler.jpg", "photo.png"]))
    // The first is still on its way: said, and Save waits for it.
    expect(screen.getByRole("status")).toHaveTextContent("1 file")
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
    await release()
    await waitFor(() => expect(fileNames()).toEqual(["boiler.jpg", "photo.png", "plan.png"]))
    await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeEnabled())
    save()
    await waitFor(() => expect(row(emulator, 1)!.Files).toEqual(["L", 12, 15, 14]))
  })

  it("AC-15 Cancel drops the files on their way with the rest: they join neither the row nor the next new one", async () => {
    const release = holdUploads(attachments([14], [15]))
    setupFiles()
    await waitFor(() => expect(fileNames()).toEqual(["quote.pdf", "boiler.jpg"]))
    dropOnFiles("plan.png")
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Changed" } })
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    fireEvent.click(screen.getByRole("button", { name: "New" }))
    dropOnFiles("plan.png")
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    await release()
    await waitFor(() => expect(fileNames()).toEqual(["quote.pdf", "boiler.jpg"]))
    expect(screen.queryByText("Not saved")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "New" }))
    expect(fileNames()).toEqual([])
    // A cancelled file holds back nothing: the new row saves.
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Added" } })
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled()
  })

  it("AC-15 saves once a file on its way has arrived, and offers none to add before the row's files are read", async () => {
    const release = holdUploads(attachments([13]))
    const { emulator } = setupFiles(false, (doc) => void doc.tables._grist_Attachments!.rows!.push({ id: 13, fileName: "plan.png" }))
    await waitFor(() => expect(fileNames()).toEqual(["quote.pdf", "boiler.jpg"]))
    // Another edit is ready to save: Save waits for the file, which it would leave out.
    type("Title", "Boiler, with its plan")
    dropOnFiles("plan.png")
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
    await release()
    await waitFor(() => expect(fileNames()).toEqual(["quote.pdf", "boiler.jpg", "plan.png"]))
    await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeEnabled())
    save()
    await waitFor(() => expect(row(emulator, 1)).toMatchObject({ Title: "Boiler, with its plan", Files: ["L", 11, 12, 13] }))

    // A row the table's read hasn't reached: a file added now would replace its files.
    const docApi = (window as unknown as { grist: { docApi: { fetchTable: (id: string) => Promise<unknown> } } }).grist.docApi
    const readTable = docApi.fetchTable.bind(docApi)
    let let_ = () => {}
    const reading = new Promise<void>((resolve) => (let_ = resolve))
    vi.spyOn(docApi, "fetchTable").mockImplementation(async (id) => (await reading, readTable(id)))
    let added = 0
    act(() => void (added = emulator.mutate.addRow("Interventions", { Title: "New leak", Files: ["L", 11] }) as number))
    act(() => emulator.selectRow(added))
    await screen.findByRole("heading", { name: `Row ${added}` })
    expect(screen.queryByRole("button", { name: "Add files" })).toBeNull()
    await act(async () => (let_(), await reading))
    expect(await screen.findByRole("button", { name: "Add files" })).toBeInTheDocument()
    expect(fileNames()).toEqual(["quote.pdf"])
  })

  it("AC-15 shows the files of a document open read-only, with nothing to add or remove", async () => {
    attachments()
    setupFiles(true)
    await waitFor(() => expect(fileNames()).toEqual(["quote.pdf", "boiler.jpg"]))
    expect(screen.queryByRole("button", { name: "Add files" })).toBeNull()
    expect(screen.queryByRole("button", { name: /^Remove / })).toBeNull()
  })
})

describe("AC-13, AC-14 no field mapped: every column, set in the settings", () => {
  function setupAll(options?: Record<string, unknown>) {
    const result = renderWithGrist(<App />, {
      widget,
      emulator: { document: document(), widgetInteraction: { access_level: "full" }, ...(options ? { widgetOptions: options } : {}) },
    })
    result.emulator.setColumnMappings({ Fields: [] })
    result.emulator.selectRow(1)
    return result
  }

  it("AC-13 shows every column of the table, read from the table, in the settings' order without the hidden ones", async () => {
    const { container } = setupAll({ formOrder: ["Notes", "Title"], formHidden: ["Tags", "Start", "Total"] })
    expect(await screen.findByLabelText("Notes")).toHaveValue("Bring the <b>spare</b> valve")
    const labels = [...container.querySelectorAll("label, span[id$='-label']")].map((l) => l.textContent)
    expect(labels.slice(0, 2)).toEqual(["Notes", "Title"])
    expect([...labels].sort()).toEqual(["Done", "Due", "Hours", "Notes", "Status", "Technician", "Title", "Visits"])
    expect(screen.getByLabelText("Title")).toHaveValue("Fix the boiler")
    expect(screen.getByLabelText("Due")).toHaveValue("2026-03-02")
    await waitFor(() => expect(screen.getByLabelText("Technician")).toHaveValue("2"))
  })

  it("AC-13 saves only the changed fields of a column no mapping names", async () => {
    const { emulator } = setupAll()
    await waitFor(() => expect(screen.getByLabelText("Notes")).toHaveValue("Bring the <b>spare</b> valve"))
    type("Notes", "Spare valve in the van")
    const before = actionsOf(emulator).length
    save()
    await waitFor(() => expect(row(emulator, 1)?.Notes).toBe("Spare valve in the van"))
    const fields = actionsOf(emulator).slice(before)[0]!.at(-1) as Record<string, unknown>
    expect(Object.keys(fields)).toEqual(["Notes"])
    expect(row(emulator, 1)).toMatchObject({ Title: "Fix the boiler", Tags: ["L", "urgent"], Hours: 3 })
  })

  it("AC-13 says, in a new row's form and in the settings, that the table's columns can't be read", async () => {
    const empty = document()
    empty.tables.Interventions!.rows = []
    for (const View of [App, Settings]) {
      const { emulator } = renderWithGrist(<View />, { widget, emulator: { document: empty, widgetInteraction: { access_level: "full" } } })
      const docApi = emulator.grist!.docApi
      const { fetchTable } = docApi
      vi.spyOn(docApi, "fetchTable").mockImplementation((id: string) => (id === "_grist_Tables_column" ? Promise.reject(new Error("connection lost")) : fetchTable(id)))
      if (View === App) fireEvent.click(await screen.findByRole("button", { name: "New" }))
      expect(await screen.findByText(/No column of this table could be read/)).toBeInTheDocument()
      cleanup()
    }
  })

  it("AC-13 fills in a new column twice, whose type Grist guessed from the first value", async () => {
    const doc = document()
    doc.tables.Interventions!.columns!.Cost = { type: "Any", label: "Cost", colRef: 12, isFormula: true, formula: "" }
    const { emulator } = renderWithGrist(<App />, { widget, emulator: { document: doc, widgetInteraction: { access_level: "full" } } })
    emulator.selectRow(1)
    await screen.findByLabelText("Cost")
    // The emulator doesn't model the guess.
    const table = emulator.grist!.selectedTable
    const update = vi.fn(table.update).mockImplementationOnce(async () => {
      Object.assign(emulator.state.tables.get("Interventions")!.columns.Cost!, { type: "Numeric", isFormula: false })
      emulator.mutate.updateRow("Interventions", 1, { Cost: 12.5 })
    })
    vi.spyOn(emulator.grist!, "selectedTable", "get").mockReturnValue({ ...table, update })
    type("Cost", "12.50")
    save()
    await waitFor(() => expect(screen.getByLabelText("Cost")).toHaveAttribute("inputmode", "decimal"))
    type("Cost", "13.50")
    save()
    await waitFor(() => expect(row(emulator, 1)).toMatchObject({ Cost: 13.5 }))
  })

  it("AC-16 says that the access rules hide a cell, with nothing to edit, and Save leaves it alone", async () => {
    // ["C"] is how Grist stores a cell it hides from this person, whatever its column's type.
    const doc = document()
    Object.assign(doc.tables.Interventions!.rows![0]!, { Status: ["C"], Hours: ["C"], Due: ["C"], Done: ["C"] })
    const { emulator } = renderWithGrist(<App />, { widget, emulator: { document: doc, widgetInteraction: { access_level: "full" } } })
    emulator.setColumnMappings({ Fields: [] })
    emulator.selectRow(1)
    await waitFor(() => expect(screen.getAllByText("Hidden from you by the document's access rules.")).toHaveLength(4))
    for (const label of ["Status", "Hours", "Due", "Done"]) {
      expect(screen.getByText(label), label).toBeInTheDocument()
      expect(screen.queryByLabelText(label), label).toBeNull()
    }
    type("Notes", "Spare valve in the van")
    // One hidden once it was being edited isn't written either.
    type("Title", "Mine")
    row(emulator, 1)!.Title = ["C"]
    act(() => emulator.mutate.updateRow("Interventions", 1, { Visits: 2 }))
    await waitFor(() => expect(screen.queryByLabelText("Title")).toBeNull())
    const before = actionsOf(emulator).length
    save()
    await waitFor(() => expect(row(emulator, 1)?.Notes).toBe("Spare valve in the van"))
    expect(Object.keys(actionsOf(emulator).slice(before)[0]!.at(-1) as Record<string, unknown>)).toEqual(["Notes"])
    expect(row(emulator, 1)).toMatchObject({ Status: ["C"], Hours: ["C"], Due: ["C"], Done: ["C"] })
  })

  it("AC-17 asks for a field set as required before it saves, and never edits one set as read-only", async () => {
    // Hours is both: read-only wins. Notes is hidden, which wins over required.
    const { emulator } = setupAll({ formRequired: ["Title", "Status", "Hours", "Notes", "Gone"], formReadOnly: ["Hours", "Tech"], formHidden: ["Notes"] })
    const title = await screen.findByLabelText("Title (required)")
    expect(screen.getByLabelText("Hours")).toHaveAttribute("readonly")
    await waitFor(() => expect(screen.getByLabelText("Technician")).toHaveAttribute("readonly"))
    // Emptied, it says so at once; a save writes nothing, and goes to it.
    fireEvent.change(title, { target: { value: "  " } })
    expect(title).toHaveAccessibleDescription("Fill in this field.")
    const before = actionsOf(emulator).length
    save()
    expect(title).toHaveFocus()
    // A new row: only what was asked for and is still empty holds it back.
    fireEvent.click(screen.getByRole("button", { name: "New" }))
    expect(screen.queryByText("Fill in this field.")).toBeNull()
    type("Title (required)", "Check the roof")
    save()
    expect(screen.getByLabelText("Status (required)")).toHaveAccessibleDescription("Fill in this field.")
    expect(actionsOf(emulator)).toHaveLength(before)
    type("Status (required)", "Open")
    save()
    await waitFor(() => expect(emulator.state.tables.get("Interventions")!.rows.at(-1)).toMatchObject({ Title: "Check the roof", Status: "Open" }))
  })

  it("AC-18 never writes over a change someone else made meanwhile: both values, and the person's choice", async () => {
    const { emulator } = setupAll()
    await waitFor(() => expect(within(screen.getByLabelText("Technician")).getAllByRole("option")).toHaveLength(3))
    type("Title", "Mine")
    type("Technician", "1")
    type("Visits", "7")
    act(() => emulator.mutate.updateRow("Interventions", 1, { Title: "Theirs", Tech: 0, Notes: "New notes" }))
    // A field nobody touched follows the row.
    await waitFor(() => expect(screen.getByLabelText("Notes")).toHaveValue("New notes"))
    expect(screen.getByLabelText("Title")).toHaveValue("Mine")
    const before = actionsOf(emulator).length
    save()
    await screen.findByText("Yours: Mine")
    const [title, tech] = ["Yours: Mine", "Yours: Léa"].map((mine) => within(screen.getByText(mine).closest<HTMLElement>("[role=alert]")!))
    expect(title!.getByText("Their value: Theirs")).toBeInTheDocument()
    expect(tech!.getByText("Their value: —")).toBeInTheDocument()
    expect(actionsOf(emulator)).toHaveLength(before)
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
    // They change it again before the person chooses.
    act(() => emulator.mutate.updateRow("Interventions", 1, { Title: "Theirs again" }))
    expect(await title!.findByText("Their value: Theirs again")).toBeInTheDocument()
    fireEvent.click(title!.getByRole("button", { name: "Take theirs" }))
    expect(screen.getByLabelText("Title")).toHaveValue("Theirs again")
    fireEvent.click(tech!.getByRole("button", { name: "Keep mine" }))
    expect(screen.queryByRole("alert")).toBeNull()
    save()
    await waitFor(() => expect(row(emulator, 1)).toMatchObject({ Title: "Theirs again", Tech: 1, Visits: 7, Notes: "New notes" }))
    expect(Object.keys(actionsOf(emulator).at(-1)!.at(-1) as Record<string, unknown>).sort()).toEqual(["Tech", "Visits"])
  })

  it("AC-17 sets a field as required or read-only from the settings, with Fields mapped too, and offers neither where it would do nothing", async () => {
    const { emulator } = renderWithGrist(<Settings />, { widget, emulator: { document: document(), widgetInteraction: { access_level: "full" }, widgetOptions: { formOrder: ["Title"], formHidden: ["Notes"], formRequired: ["Gone"] } } })
    emulator.setColumnMappings({ Fields: [] })
    const offered = (what: string) => screen.queryAllByRole("switch", { name: new RegExp(`: ${what}$`) }).map((el) => el.getAttribute("aria-label")!.split(":")[0])
    fireEvent.click(await screen.findByRole("switch", { name: "Title: Required" }))
    fireEvent.click(screen.getByRole("switch", { name: "Hours: Required" }))
    fireEvent.click(screen.getByRole("switch", { name: "Hours: Read-only" }))
    await waitFor(() => expect(emulator.state.widgetOptions).toMatchObject({ formRequired: ["Gone", "Title", "Hours"], formReadOnly: ["Hours"] }))
    // Notes is hidden, Hours read-only, Total a formula, and Done a switch, never empty.
    for (const name of ["Notes", "Hours", "Total", "Done"]) expect(offered("Required")).not.toContain(name)
    expect(offered("Read-only")).not.toContain("Notes")
    expect(screen.getByRole("switch", { name: "Total: Read-only" })).toBeChecked()
    expect(screen.getByRole("switch", { name: "Total: Read-only" })).toHaveAttribute("aria-disabled", "true")
    // What was saved for it is there again once it can be edited.
    fireEvent.click(screen.getByRole("switch", { name: "Hours: Read-only" }))
    expect(await screen.findByRole("switch", { name: "Hours: Required" })).toBeChecked()
    act(() => emulator.setColumnMappings({ Fields: ["Notes", "Title"] }))
    await waitFor(() => expect(offered("Required")).toEqual(["Notes", "Title"]))
    fireEvent.click(screen.getByRole("switch", { name: "Notes: Read-only" }))
    await waitFor(() => expect(emulator.state.widgetOptions.formReadOnly).toEqual(["Notes"]))
    fireEvent.click(screen.getByRole("button", { name: "Back to the defaults" }))
    await waitFor(() => expect(emulator.state.widgetOptions).toEqual({ formOrder: ["Title"], formHidden: ["Notes"] }))
  })

  it("AC-14 hides a field and moves another from the settings; with Fields mapped, says the mapping decides", async () => {
    const { emulator } = renderWithGrist(<Settings />, { widget, emulator: { document: document(), widgetInteraction: { access_level: "full" } } })
    emulator.setColumnMappings({ Fields: [] })
    fireEvent.click(await screen.findByRole("switch", { name: "Notes: Shown" }))
    await waitFor(() => expect(emulator.state.widgetOptions.formHidden).toEqual(["Notes"]))
    const shown = () => screen.getAllByRole("button", { name: /^Move .+ up$/ }).map((el) => el.getAttribute("aria-label")!.slice("Move ".length, -" up".length))
    const moved = shown()
    moved.splice(0, 2, moved[1]!, moved[0]!)
    fireEvent.click(screen.getByRole("button", { name: `Move ${moved[0]!} up` }))
    await waitFor(() => expect(emulator.state.widgetOptions.formOrder).toEqual(moved.map((label) => labelToId[label] ?? label)))
    expect(shown()).toEqual(moved)
    act(() => emulator.setColumnMappings({ Fields: ["Title"] }))
    expect(await screen.findByText(/The form shows the columns mapped to Fields/)).toBeInTheDocument()
    expect(screen.queryByRole("switch", { name: /: Shown$/ })).toBeNull()
  })
})

const labelToId: Record<string, string> = { Technician: "Tech" }

it("AC-volume renders 5,000 rows within the DOM budget", () => expectVolume(<App />, widget, demo), VOLUME_TIMEOUT_MS)
