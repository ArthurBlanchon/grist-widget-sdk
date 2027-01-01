import "@testing-library/jest-dom/vitest"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { act, actionsOf, cleanup, fireEvent, installJsdomStubs, renderWithGrist, screen, waitFor, within, expectVolume, VOLUME_TIMEOUT_MS } from "grist-widget-sdk/emulator/testing"
import type { GristReplicaDocument, GristReplicaRow } from "grist-widget-sdk"
import { GristWidgetApp } from "grist-widget-sdk/app"

import App, { FirstScreen, widget } from "./App"
import { demo } from "./demo"

// Radix measures with ResizeObserver, which jsdom lacks.
beforeAll(() => installJsdomStubs())

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  localStorage.clear()
  vi.unstubAllGlobals()
})

const rows = [
  { Title: "Write the spec", Status: "Doing", Notes: "Ask Léa" },
  { Title: "Ship it", Status: "To do", Notes: null },
  { Title: "Plan", Status: "Done", Notes: null },
]

const column = (name: string) => screen.getByRole("region", { name })
const rowsOf = (emulator: { state: { tables: Map<string, { rows: Record<string, unknown>[] }> } }) =>
  emulator.state.tables.get("Table1")!.rows

/** A document whose Status is a Choice column with its own order and colours (#165). */
const choiceDoc = (rows: GristReplicaRow[]): GristReplicaDocument => ({
  generatedAt: "1970-01-01T00:00:00.000Z",
  docName: "Tasks",
  mode: "schema+data",
  tables: {
    Table1: {
      columns: {
        Title: { type: "Text" },
        Status: {
          type: "Choice",
          widgetOptions: {
            choices: ["To do", "Doing", "Review", "Done"],
            choiceOptions: { Doing: { fillColor: "#2563EB", textColor: "#FFFFFF" }, Done: { fillColor: "#FDE68A" } },
          },
        },
        Notes: { type: "Text" },
      },
      rows,
    },
  },
})

function setupChoice(rows: GristReplicaRow[], mappings: Record<string, string> = { Title: "Title", Status: "Status", Notes: "Notes" }) {
  const result = renderWithGrist(<App />, { widget, emulator: { document: choiceDoc(rows), widgetInteraction: { access_level: "full" } } })
  result.emulator.setColumnMappings(mappings)
  return result
}

const choiceRows: GristReplicaRow[] = [
  { id: 1, Title: "Write the spec", Status: "Doing", Notes: null },
  { id: 2, Title: "Ship it", Status: "Done", Notes: null },
  { id: 3, Title: "Loose end", Status: "", Notes: null },
  { id: 4, Title: "Odd one", Status: "Someday", Notes: null },
]
const columnNames = () => screen.getAllByRole("region").map((r) => r.getAttribute("aria-label"))

/** Rows with a Position column: the order within a column (#166). */
const placedRows: GristReplicaRow[] = [
  { id: 1, Title: "Second", Status: "To do", Notes: null, Position: 2 },
  { id: 2, Title: "First", Status: "To do", Notes: null, Position: 1 },
  { id: 3, Title: "Third", Status: "To do", Notes: null, Position: 3 },
  { id: 4, Title: "Elsewhere", Status: "Doing", Notes: null, Position: 1 },
]
function setupPlaced(rows: GristReplicaRow[] = placedRows, readOnly = false, widgetOptions?: Record<string, unknown>) {
  const doc = choiceDoc(rows)
  doc.tables.Table1!.columns!.Position = { type: "Numeric" }
  const result = renderWithGrist(<App />, { widget, readOnly, emulator: { document: doc, widgetOptions, widgetInteraction: { access_level: "full" } } })
  result.emulator.setColumnMappings({ Title: "Title", Status: "Status", Notes: "Notes", Position: "Position" })
  return result
}
const titlesIn = (name: string) =>
  within(column(name))
    .queryAllByRole("button", { name: /, in / })
    .map((b) => b.getAttribute("aria-label")!.split(",")[0])
/** A dragover at a height on the page (jsdom's DragEvent leaves clientY out). */
function dragOverAt(el: HTMLElement, clientY: number) {
  const event = new Event("dragover", { bubbles: true, cancelable: true })
  Object.defineProperty(event, "clientY", { value: clientY })
  fireEvent(el, event)
}
const row = (emulator: { state: { tables: Map<string, { rows: Record<string, unknown>[] }> } }, id: number) =>
  emulator.state.tables.get("Table1")!.rows.find((r) => r.id === id)!

const day = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / 1000
/** A document with more of the row to show on the cards (#167): typed fields, a due date, a colour. */
function setupFields(mappings: Record<string, string | string[]> = {}, readOnly = false, tweak?: (doc: GristReplicaDocument) => void) {
  const doc = choiceDoc([
    { id: 1, Title: "Book the room", Status: "To do", Notes: null, Owner: "Léa", Estimate: 1.5, Tags: ["L", "venue", "urgent"], Blocked: true, Tech: 1, Due: day(2026, 11, 20), Priority: "High" },
    { id: 2, Title: "Send the invitations", Status: "Doing", Notes: null, Owner: null, Estimate: null, Tags: null, Blocked: false, Tech: 0, Due: day(2026, 12, 15), Priority: "Low" },
    { id: 3, Title: "Pay the caterer", Status: "Done", Notes: null, Owner: "Sam", Estimate: 2, Tags: null, Blocked: false, Tech: 0, Due: day(2026, 11, 2), Priority: null },
  ])
  const t = doc.tables.Table1!
  Object.assign(t.columns!, {
    Owner: { type: "Choice", label: "Owner", widgetOptions: { choices: ["Léa", "Sam"], choiceOptions: { Léa: { fillColor: "#DCFCE7", textColor: "#14532D" } } } },
    Estimate: { type: "Numeric", label: "Estimate" },
    Tags: { type: "ChoiceList", label: "Tags", widgetOptions: { choices: ["venue", "urgent"], choiceOptions: { urgent: { fillColor: "#FEE2E2" } } } },
    Blocked: { type: "Bool", label: "Blocked" },
    Tech: { type: "Ref:People", label: "Helper", visibleColRef: 90 },
    Due: { type: "Date", label: "Due" },
    Priority: { type: "Choice", label: "Priority", widgetOptions: { choices: ["High", "Low"], choiceOptions: { High: { fillColor: "#DC2626" }, Low: { fillColor: "#A3E635" } } } },
    Total: { type: "Numeric", label: "Total", isFormula: true, formula: "$Estimate * 2" },
  })
  doc.tables.People = { columns: { Name: { type: "Text", label: "Name", colRef: 90 } }, rows: [{ id: 1, Name: "Ana" }] }
  tweak?.(doc)
  const result = renderWithGrist(<App />, { widget, readOnly, emulator: { document: doc, widgetInteraction: { access_level: "full" } } })
  result.emulator.setColumnMappings({ Title: "Title", Status: "Status", Notes: "Notes", ...mappings })
  return result
}
const card = (title: RegExp) => screen.findByRole("button", { name: title })
/** jsdom lays nothing out: a long column's scroll box gets a height, so only the cards in view render. */
function layOut(height = 400) {
  const sized = (el: HTMLElement, size: number) => (el.hasAttribute("data-virtual-scroll") ? size : 0)
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (this: HTMLElement) {
    return sized(this, height)
  })
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
    return sized(this, 288)
  })
  // Its content's height, the list's computed one: how far it can scroll.
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(function (this: HTMLElement) {
    return sized(this, Number.parseFloat((this.firstElementChild as HTMLElement | null)?.style.height ?? "") || 0)
  })
}
const tasks = (n: number) => Array.from({ length: n }, (_, i) => ({ Title: `Task ${i + 1}`, Status: "To do", Notes: null }))
/** Cards in two lanes, Ops and Sales, and one in none (#169). */
function setupLanes() {
  const doc = choiceDoc([
    { id: 1, Title: "Fix the printer", Status: "To do", Notes: null, Lane: "Ops" },
    { id: 2, Title: "Call Acme", Status: "To do", Notes: null, Lane: "Sales" },
    { id: 3, Title: "Order paper", Status: "Doing", Notes: null, Lane: "Ops" },
    { id: 4, Title: "Unassigned", Status: "Doing", Notes: null, Lane: null },
  ])
  doc.tables.Table1!.columns!.Lane = { type: "Choice", label: "Team", widgetOptions: { choices: ["Ops", "Sales"] } }
  const result = renderWithGrist(<App />, { widget, emulator: { document: doc, widgetInteraction: { access_level: "full" } } })
  result.emulator.setColumnMappings({ Title: "Title", Status: "Status", Notes: "Notes", Lane: "Lane" })
  return result
}
const cell = (name: string) => screen.getByRole("region", { name })
/** A Status that is a Reference to a table of stages (#184). */
function setupRef(shows = true, widgetOptions?: Record<string, unknown>) {
  const doc: GristReplicaDocument = {
    generatedAt: "1970-01-01T00:00:00.000Z",
    docName: "Tasks",
    mode: "schema+data",
    tables: {
      Table1: {
        columns: { Title: { type: "Text" }, Status: { type: "Ref:Stages", label: "Stage", visibleColRef: shows ? 90 : undefined }, Notes: { type: "Text" } },
        rows: [
          { id: 1, Title: "Sketch the logo", Status: 2, Notes: null },
          { id: 2, Title: "Unsorted", Status: 0, Notes: null },
          { id: 3, Title: "Print the flyers", Status: 3, Notes: null },
        ],
      },
      Stages: {
        columns: { Name: { type: "Text", label: "Name", colRef: 90 }, Team: { type: "Text", colRef: 91 } },
        rows: [
          { id: 1, Name: "Backlog", Team: "Plan" },
          { id: 2, Name: "Building", Team: "Make" },
          { id: 3, Name: "Shipped", Team: "Sell" },
        ],
      },
    },
  }
  const result = renderWithGrist(<App />, { widget, emulator: { document: doc, widgetInteraction: { access_level: "full" }, ...(widgetOptions ? { widgetOptions } : {}) } })
  result.emulator.setColumnMappings({ Title: "Title", Status: "Status", Notes: "Notes" })
  return result
}
const searchBox = () => screen.getByRole("searchbox", { name: "Search" })
const filterBy = () => screen.getByRole("combobox", { name: "Filter by" })
/** The titles of the cards the board shows, in every column. */
const shownTitles = () =>
  screen
    .queryAllByRole("button", { name: /, in / })
    .map((b) => b.getAttribute("aria-label")!.split(",")[0])
    .sort()

describe("Kanban board", () => {
  it("AC-1 takes a Choice column's choices as the columns, in their order, an unused one included (#165)", async () => {
    setupChoice(choiceRows)
    await screen.findByRole("region", { name: "Review" })
    expect(columnNames()).toEqual(["No status", "To do", "Doing", "Review", "Done", "Someday"])
    expect(within(column("Review")).getByText("No cards")).toBeInTheDocument()
    expect(within(column("Doing")).getByRole("button", { name: /Write the spec/ })).toBeInTheDocument()
  })

  it("AC-1 shows a choice added in Grist once the person comes back to the board, without a write (#597)", async () => {
    const { emulator } = setupChoice(choiceRows)
    await screen.findByRole("region", { name: "Review" })
    const status = emulator.state.tables.get("Table1")!.columns.Status!
    const options = typeof status.widgetOptions === "string" ? JSON.parse(status.widgetOptions) : status.widgetOptions
    status.widgetOptions = { ...options, choices: [...options.choices, "Blocked"] }
    fireEvent.pointerEnter(document.documentElement)
    expect(await screen.findByRole("region", { name: "Blocked" })).toBeInTheDocument()
  })

  it("AC-1 marks a status that is not one of the choices, and keeps the saved order first (#165)", async () => {
    const { emulator } = setupChoice(choiceRows)
    await act(() => emulator.setOptions({ columns: ["Done", "Gone"] }))
    await screen.findByRole("region", { name: "Review" })
    // "Gone" is no longer a choice and no row uses it: it has nothing to show.
    expect(columnNames()).toEqual(["Done", "No status", "To do", "Doing", "Review", "Someday"])
    expect(within(column("Someday")).getByText("Not a choice")).toBeInTheDocument()
    expect(within(column("Doing")).queryByText("Not a choice")).not.toBeInTheDocument()
  })

  it("AC-1 keeps a status to the letter, a space at its end included", async () => {
    const { emulator } = setupChoice([...choiceRows, { id: 5, Title: "Settled", Status: "Paid ", Notes: null }])
    fireEvent.click(await card(/Ship it/))
    fireEvent.change(await screen.findByLabelText("Move Ship it to"), { target: { value: "col:Paid " } })
    await waitFor(() => expect(row(emulator, 2).Status).toBe("Paid "))
  })

  it("AC-12 says when two fields are mapped to the same column, whose writes Grist would drop (#165)", async () => {
    setupChoice(choiceRows, { Title: "Title", Status: "Status", Notes: "Title" })
    expect(await screen.findByText(/Title, Notes are mapped to the same column, Title/)).toBeInTheDocument()
  })

  it("AC-17 shows the mapped fields on each card, each by its type, in the order mapped (#167)", async () => {
    setupFields({ Fields: ["Owner", "Estimate", "Tags", "Blocked", "Tech"] })
    const room = within(await card(/Book the room/))
    expect(room.getByText("Léa")).toHaveStyle({ backgroundColor: "#DCFCE7", color: "#14532D" })
    expect(room.getByText("1.5")).toBeInTheDocument()
    expect(room.getByText("venue")).toBeInTheDocument()
    expect(room.getByText("urgent")).toHaveStyle({ backgroundColor: "#FEE2E2" })
    expect(room.getByText("Ana")).toBeInTheDocument()
    // Each value is named by its column, and the toggle says whether it is on.
    expect(room.getByTitle("Owner")).toHaveTextContent("Léa")
    expect(room.getByRole("img", { name: "Blocked: Yes" })).toBeInTheDocument()
    const values = [...room.getAllByTitle(/^(Owner|Estimate|Tags|Blocked|Helper)$/)].map((el) => el.getAttribute("title"))
    expect(values).toEqual(["Owner", "Estimate", "Tags", "Blocked", "Helper"])
  })

  it("AC-17 writes a number as its column's format in Grist does: a currency, decimals, a negative in parentheses", async () => {
    setupFields({ Fields: ["Estimate", "Margin"] }, false, (doc) => {
      const t = doc.tables.Table1!
      Object.assign(t.columns!, {
        Estimate: { type: "Numeric", label: "Estimate", widgetOptions: { numMode: "currency", currency: "EUR" } },
        Margin: { type: "Numeric", label: "Margin", widgetOptions: { numMode: "decimal", decimals: 1, numSign: "parens" } },
      })
      Object.assign(t.rows![0]!, { Estimate: 1234.5, Margin: -1200 })
    })
    const room = within(await card(/Book the room/))
    expect(room.getByTitle("Estimate")).toHaveTextContent("€1,234.50")
    expect(room.getByTitle("Margin")).toHaveTextContent("(1,200.0)")
  })

  it("AC-18 marks a card due before today as overdue, but not in the last column (#167)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-12-01T10:00:00Z"))
    try {
      setupFields({ Due: "Due" }, false, (doc) => Object.assign(doc.tables.Table1!.columns!.Due!, { widgetOptions: { dateFormat: "DD/MM/YYYY" } }))
      const room = within(await card(/Book the room/))
      expect(room.getByTitle("Due")).toHaveTextContent("20/11/2026")
      expect(room.getByText("Overdue")).toBeInTheDocument()
      expect(within(await card(/Send the invitations/)).queryByText("Overdue")).toBeNull()
      // Done is the board's last column: finished work isn't overdue.
      const paid = within(await card(/Pay the caterer/))
      expect(paid.getByTitle("Due")).toBeInTheDocument()
      expect(paid.queryByText("Overdue")).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it("AC-18 takes today from the document's clock, as its formulas do, not the browser's", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    // The 21st in UTC, where the tests run; still the 20th in Chicago.
    vi.setSystemTime(new Date("2026-11-21T03:00:00Z"))
    window.history.replaceState(null, "", "/?culture=en-US&timeZone=America/Chicago")
    try {
      setupFields({ Due: "Due" })
      expect(within(await card(/Book the room/)).getByTitle("Due")).toBeInTheDocument()
      expect(screen.queryByText("Overdue")).toBeNull()
    } finally {
      window.history.replaceState(null, "", "/")
      vi.useRealTimers()
    }
  })

  it("AC-18 shows a date and time on its column's clock, as Grist does, not the browser's", async () => {
    // 20:00 UTC is 05:00 the next day in Tokyo; the tests run on UTC.
    const at = Date.UTC(2026, 11, 15, 20, 0) / 1000
    setupFields({ Due: "Due", Fields: ["Seen"] }, false, (doc) => {
      const t = doc.tables.Table1!
      Object.assign(t.columns!, { Due: { type: "DateTime:Asia/Tokyo", label: "Due" }, Seen: { type: "DateTime:Asia/Tokyo", label: "Seen" } })
      for (const r of t.rows!) Object.assign(r, { Due: at, Seen: at })
    })
    const room = within(await card(/Book the room/))
    expect(room.getByTitle("Due")).toHaveTextContent("2026-12-16 5:00am")
    expect(room.getByText("2026-12-16 5:00am", { selector: "span:not([title])" })).toBeInTheDocument()
  })

  it("AC-20 opens a card's row in a side panel with Enter, every column edited by its type (#167)", async () => {
    setupFields()
    fireEvent.keyDown(await card(/Book the room/), { key: "Enter" })
    const panel = within(await screen.findByRole("dialog", { name: "Book the room" }))
    expect(panel.getByLabelText("Title")).toHaveValue("Book the room")
    expect(panel.getByLabelText("Owner")).toHaveValue("Léa")
    expect(panel.getByLabelText("Due")).toHaveAttribute("type", "date")
    expect(panel.getByLabelText("Due")).toHaveValue("2026-11-20")
    expect(panel.getByRole("switch", { name: "Blocked" })).toBeChecked()
    expect(panel.getByRole("button", { name: "urgent" })).toHaveAttribute("aria-pressed", "true")
    // A reference is edited as the row it points to.
    await waitFor(() => expect(panel.getByLabelText("Helper")).toHaveValue("1"))
    // A formula is shown, not edited.
    expect(panel.getByLabelText("Total")).toHaveAttribute("readonly")
  })

  it("AC-20 follows a column that the board doesn't map, renamed in Grist while the card is open", async () => {
    const { emulator } = setupFields()
    fireEvent.keyDown(await card(/Book the room/), { key: "Enter" })
    const panel = within(await screen.findByRole("dialog", { name: "Book the room" }))
    await waitFor(() => expect(panel.getByLabelText("Estimate")).toHaveValue("1.5"))
    await act(() => emulator.grist!.docApi.applyUserActions([["RenameColumn", "Table1", "Estimate", "Hours"], ["UpdateRecord", "Table1", 1, { Hours: 2 }]]))
    await waitFor(() => expect(panel.getByLabelText("Estimate")).toHaveValue("2"))
  })

  it("AC-20 shows a field as its column shows it: a date that can't be edited, the rows a list of references points to", async () => {
    setupFields({}, false, (doc) => {
      const t = doc.tables.Table1!
      Object.assign(t.columns!, {
        Ends: { type: "Date", label: "Ends", isFormula: true, formula: "$Due" },
        Team: { type: "RefList:People", label: "Team", visibleColRef: 90, displayColRef: 91 },
        // What Grist keeps of the rows a reference points to, for its column to show.
        gristHelper_Display: { type: "Any", colRef: 91, isFormula: true, formula: "$Team.Name" },
      })
      Object.assign(t.rows![0]!, { Ends: day(2026, 11, 20), Team: ["L", 1], gristHelper_Display: ["L", "Ana"] })
    })
    fireEvent.keyDown(await card(/Book the room/), { key: "Enter" })
    const panel = within(await screen.findByRole("dialog", { name: "Book the room" }))
    await waitFor(() => expect(panel.getByLabelText("Ends")).toHaveValue("2026-11-20"))
    // A list of references is edited: the row it holds is named as its column shows it, with a button that takes it out.
    await panel.findByRole("button", { name: "Remove Ana" })
  })

  it("AC-20 says which cells the access rules hide, without a field for them, and Save leaves them alone", async () => {
    // ["C"] is how Grist stores a cell it hides from this person, whatever its column's type.
    const { emulator } = setupFields({}, false, (doc) => Object.assign(doc.tables.Table1!.rows![0]!, { Owner: ["C"], Estimate: ["C"], Blocked: ["C"], Due: ["C"] }))
    fireEvent.keyDown(await card(/Book the room/), { key: "Enter" })
    const panel = within(await screen.findByRole("dialog", { name: "Book the room" }))
    expect(await panel.findAllByText("Hidden from you by the document's access rules.")).toHaveLength(4)
    for (const label of ["Owner", "Estimate", "Blocked", "Due"]) expect(panel.queryByLabelText(label), label).toBeNull()
    fireEvent.change(panel.getByLabelText("Notes"), { target: { value: "Room 4" } })
    fireEvent.click(panel.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(row(emulator, 1).Notes).toBe("Room 4"))
    expect(row(emulator, 1)).toMatchObject({ Owner: ["C"], Estimate: ["C"], Blocked: ["C"], Due: ["C"] })
  })

  it("AC-20 saves the cells changed, and only them (#167)", async () => {
    const { emulator } = setupFields()
    fireEvent.doubleClick(await card(/Book the room/))
    const panel = within(await screen.findByRole("dialog", { name: "Book the room" }))
    await waitFor(() => expect(panel.getByLabelText("Helper")).toHaveValue("1"))
    fireEvent.change(panel.getByLabelText("Notes"), { target: { value: "Room 4, second floor" } })
    fireEvent.click(panel.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(row(emulator, 1).Notes).toBe("Room 4, second floor"))
    // Every other cell as it was: the reference still a row id, the list still a list.
    expect(row(emulator, 1)).toMatchObject({ Owner: "Léa", Tech: 1, Tags: ["L", "venue", "urgent"], Due: day(2026, 11, 20), Blocked: true, Status: "To do" })
  })

  it("AC-20 stays on its card, and keeps what is typed, wherever Grist's cursor goes", async () => {
    const { emulator } = setupFields()
    fireEvent.doubleClick(await card(/Book the room/))
    const panel = within(await screen.findByRole("dialog", { name: "Book the room" }))
    fireEvent.change(await panel.findByLabelText("Notes"), { target: { value: "Room 4" } })
    await act(async () => emulator.selectRow(2))
    await act(async () => emulator.selectRow("new"))
    fireEvent.click(panel.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(row(emulator, 1).Notes).toBe("Room 4"))
  })

  it("AC-20 says that its card is gone, under the title it had", async () => {
    const { emulator } = setupFields()
    fireEvent.doubleClick(await card(/Book the room/))
    const panel = within(await screen.findByRole("dialog", { name: "Book the room" }))
    await panel.findByLabelText("Notes")
    act(() => emulator.apply([["RemoveRecord", "Table1", 1]]))
    expect(await panel.findByText(/This card is gone/)).toBeInTheDocument()
    expect(screen.getByRole("dialog", { name: "Book the room" })).toBeInTheDocument()
    expect(panel.queryByRole("button", { name: "Delete" })).toBeNull()
  })

  it("AC-20 opens the selected card from its Open button, and Escape closes it without writing (#167)", async () => {
    const { emulator } = setupFields()
    fireEvent.click(await card(/Book the room/))
    fireEvent.click(await screen.findByRole("button", { name: "Open the card" }))
    const dialog = await screen.findByRole("dialog", { name: "Book the room" })
    fireEvent.change(within(dialog).getByLabelText("Notes"), { target: { value: "Not saved" } })
    fireEvent.keyDown(dialog, { key: "Escape" })
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(row(emulator, 1).Notes).toBeNull()
    // A double click on the list is the list's own.
    const menu = screen.getByRole("combobox", { name: /Move Book the room/ })
    menu.focus()
    fireEvent.doubleClick(menu)
    expect(screen.queryByRole("dialog")).toBeNull()
    menu.blur()
    // A double click near the card's top: its second press falls on the actions the first one brought.
    expect(fireEvent.mouseDown(menu, { detail: 2 })).toBe(false)
    fireEvent.doubleClick(menu)
    expect(await screen.findByRole("dialog", { name: "Book the room" })).toBeInTheDocument()
  })

  it("AC-21 adds a card at the foot of a column, with its status, at its end, selected (#167)", async () => {
    const { emulator } = setupPlaced()
    await screen.findByRole("button", { name: /Elsewhere/ })
    fireEvent.click(within(column("Doing")).getByRole("button", { name: "Add a card" }))
    const box = within(column("Doing")).getByRole("textbox", { name: "Title of the new card in Doing" })
    fireEvent.change(box, { target: { value: "Call the printer" } })
    fireEvent.submit(box)
    await waitFor(() => expect(rowsOf(emulator).find((r) => r.Title === "Call the printer")).toMatchObject({ Status: "Doing" }))
    expect(rowsOf(emulator).find((r) => r.Title === "Call the printer")!.Position as number).toBeGreaterThan(1)
    expect(await screen.findByRole("button", { name: /Call the printer/ })).toHaveAttribute("aria-pressed", "true")
    expect(titlesIn("Doing")).toEqual(["Elsewhere", "Call the printer"])
    // The box stays open, empty, for the next card, until Escape: its button is back, with the focus.
    const next = within(column("Doing")).getByRole("textbox", { name: "Title of the new card in Doing" })
    expect(next).toHaveValue("")
    fireEvent.keyDown(next, { key: "Escape" })
    expect(within(column("Doing")).getByRole("button", { name: "Add a card" })).toHaveFocus()
  })

  it("AC-21 says that a card it added isn't among those of the selection beside it, and opens it to be linked", async () => {
    const { emulator } = setupFields()
    // The section shows Ana's cards, as a list of people beside it filters them.
    const view = emulator.api.GristView
    const all = view.fetchSelectedTable.bind(view)
    vi.spyOn(view, "fetchSelectedTable").mockImplementation(async (options) => {
      const sent = (await all(options)) as Record<string, unknown[]>
      const kept = sent.id!.map((id) => row(emulator, id as number)?.Tech === 1)
      return Object.fromEntries(Object.entries(sent).map(([name, values]) => [name, values.filter((_, i) => kept[i])])) as never
    })
    await card(/Book the room/)
    fireEvent.click(within(column("Doing")).getByRole("button", { name: "Add a card" }))
    const box = within(column("Doing")).getByRole("textbox", { name: "Title of the new card in Doing" })
    fireEvent.change(box, { target: { value: "Call the printer" } })
    fireEvent.submit(box)
    const said = await screen.findByText(/“Call the printer” is added, but isn't among the cards of this page/)
    fireEvent.click(within(said.closest<HTMLElement>("[role=alert]")!).getByRole("button", { name: "Open the card" }))
    const panel = within(await screen.findByRole("dialog", { name: "Call the printer" }))
    fireEvent.change(await panel.findByLabelText("Helper"), { target: { value: "1" } })
    fireEvent.click(panel.getByRole("button", { name: "Save" }))
    expect(await card(/Call the printer/)).toBeInTheDocument()
    expect(screen.queryByText(/is added, but/)).not.toBeInTheDocument()
  })

  it("AC-22 asks before deleting a card, then removes its row (#167)", async () => {
    const { emulator } = setupFields()
    fireEvent.keyDown(await card(/Pay the caterer/), { key: "Enter" })
    const panel = within(await screen.findByRole("dialog", { name: "Pay the caterer" }))
    fireEvent.click(panel.getByRole("button", { name: "Delete" }))
    expect(rowsOf(emulator).some((r) => r.id === 3)).toBe(true)
    fireEvent.click(panel.getByRole("button", { name: "Keep it" }))
    expect(panel.queryByRole("button", { name: "Delete the card" })).toBeNull()
    fireEvent.click(panel.getByRole("button", { name: "Delete" }))
    fireEvent.click(panel.getByRole("button", { name: "Delete the card" }))
    await waitFor(() => expect(rowsOf(emulator).some((r) => r.id === 3)).toBe(false))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(await screen.findByText("Deleted: Pay the caterer. Grist's Undo brings it back.")).toBeInTheDocument()
  })

  it("AC-23 shows the panel without letting a read-only document change (#167)", async () => {
    setupFields({}, true)
    await card(/Book the room/)
    expect(screen.queryByRole("button", { name: "Add a card" })).toBeNull()
    fireEvent.keyDown(await card(/Book the room/), { key: "Enter" })
    const panel = within(await screen.findByRole("dialog", { name: "Book the room" }))
    expect(panel.getByLabelText("Title")).toBeDisabled()
    // The switch is not a native control: it says it is disabled, and a click leaves it as it was.
    const blocked = panel.getByRole("switch", { name: "Blocked" })
    expect(blocked).toHaveAttribute("aria-disabled", "true")
    const was = blocked.getAttribute("aria-checked")
    fireEvent.click(blocked)
    expect(blocked).toHaveAttribute("aria-checked", was)
    expect(panel.queryByRole("button", { name: "Save" })).toBeNull()
    expect(panel.queryByRole("button", { name: "Delete" })).toBeNull()
  })

  it("AC-20 shows a row's files in the panel, and writes one added with Save", async () => {
    URL.createObjectURL = vi.fn((blob: Blob) => `blob:${blob.type}`)
    URL.revokeObjectURL = vi.fn()
    // Grist's attachment endpoints: a file's bytes, and an upload answered with the new id.
    // The upload is answered when the test lets it.
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      if (/\/download/.test(String(input))) return new Response("bytes", { headers: { "content-type": "image/jpeg" } })
      await held
      // An id of its own: `pnpm test:widgets` keeps a sent file for the next test file, which would show it.
      return new Response(JSON.stringify([120]))
    })
    const { emulator } = setupFields({}, false, (doc) => {
      Object.assign(doc, { accessToken: { token: "tok", baseUrl: "https://grist.example/api/docs/doc1", ttlMsecs: 60_000 } })
      Object.assign(doc.tables.Table1!.columns!, { Files: { type: "Attachments", label: "Files" } })
      Object.assign(doc.tables.Table1!.rows![0]!, { Files: ["L", 11] })
      doc.tables._grist_Attachments = { columns: { fileName: { type: "Text" } }, rows: [{ id: 11, fileName: "room.jpg" }, { id: 120, fileName: "plan.png" }] }
    })
    fireEvent.keyDown(await card(/Book the room/), { key: "Enter" })
    const panel = within(await screen.findByRole("dialog", { name: "Book the room" }))
    const files = within(await panel.findByRole("group", { name: "Files" }))
    expect(await files.findByRole("button", { name: "Open room.jpg" })).toBeInTheDocument()
    fireEvent.change(files.getByLabelText("Add files", { selector: "input" }), { target: { files: [new File(["x"], "plan.png", { type: "image/png" })] } })
    // Saved now, the panel would close and the file never reach the cell: Save waits for it.
    expect(panel.getByRole("button", { name: "Save" })).toBeDisabled()
    await act(async () => (release(), await held))
    expect(await files.findByRole("button", { name: "Open plan.png" })).toBeInTheDocument()
    fireEvent.click(panel.getByRole("button", { name: "Save" }))
    await waitFor(() => expect((emulator.state.tables.get("Table1")!.rows.find((r) => r.id === 1) as Record<string, unknown>).Files).toEqual(["L", 11, 120]))
  })

  it("AC-24 narrows the board to the cards that hold the search, whatever its case and accents (#168)", async () => {
    setupFields({ Fields: ["Owner"] })
    await card(/Book the room/)
    // "Léa" owns Book the room: the search finds her name without its accent.
    fireEvent.change(searchBox(), { target: { value: "LEA" } })
    expect(shownTitles()).toEqual(["Book the room"])
    expect(screen.getByText("1 of 3")).toBeInTheDocument()
    fireEvent.change(searchBox(), { target: { value: "caterer" } })
    expect(shownTitles()).toEqual(["Pay the caterer"])
    fireEvent.click(screen.getByRole("button", { name: "Show all" }))
    expect(shownTitles()).toEqual(["Book the room", "Pay the caterer", "Send the invitations"])
    expect(searchBox()).toHaveValue("")
    expect(screen.queryByText("1 of 3")).toBeNull()
  })

  it("AC-25 filters the cards on the values of several fields at once, a reference's among them, with the search on top (#168)", async () => {
    setupFields({ Fields: ["Owner", "Estimate", "Tags", "Tech"], Color: "Priority" })
    await card(/Book the room/)
    // Only a choice, a list of choices and a reference can filter: the status too, as any column of the board.
    expect([...filterBy().querySelectorAll("option")].map((o) => o.textContent)).toEqual(["Filter by", "Status", "Priority", "Owner", "Tags", "Helper"])
    fireEvent.change(filterBy(), { target: { value: "Owner" } })
    fireEvent.click(screen.getByRole("button", { name: "Sam" }))
    expect(screen.getByRole("button", { name: "Sam" })).toHaveAttribute("aria-pressed", "true")
    expect(shownTitles()).toEqual(["Pay the caterer"])
    fireEvent.click(screen.getByRole("button", { name: "Léa" }))
    expect(shownTitles()).toEqual(["Book the room", "Pay the caterer"])
    expect(screen.getByText("2 of 3")).toBeInTheDocument()
    fireEvent.change(searchBox(), { target: { value: "room" } })
    expect(shownTitles()).toEqual(["Book the room"])
    // A second filter, on a Choice List, narrows the first: a card with any of its values pressed.
    fireEvent.change(searchBox(), { target: { value: "" } })
    expect([...filterBy().querySelectorAll("option")].map((o) => o.textContent)).toEqual(["Add a filter", "Status", "Priority", "Tags", "Helper"])
    fireEvent.change(filterBy(), { target: { value: "Tags" } })
    fireEvent.click(screen.getByRole("button", { name: "urgent" }))
    expect(shownTitles()).toEqual(["Book the room"])
    fireEvent.click(screen.getByRole("button", { name: "Sam" }))
    fireEvent.click(screen.getByRole("button", { name: "Léa" }))
    expect(shownTitles()).toEqual(["Book the room"])
    // Each filter is removed alone.
    fireEvent.click(screen.getByRole("button", { name: "Remove the filter on Tags" }))
    fireEvent.click(screen.getByRole("button", { name: "Sam" }))
    expect(shownTitles()).toEqual(["Pay the caterer"])
    // A reference: by the name of the row it points at.
    fireEvent.click(screen.getByRole("button", { name: "Show all" }))
    fireEvent.change(filterBy(), { target: { value: "Tech" } })
    fireEvent.click(screen.getByRole("button", { name: "Ana" }))
    expect(shownTitles()).toEqual(["Book the room"])
  })

  it("AC-26 remembers a search and a filter in the person's browser, not in the widget's options (#168)", async () => {
    setupFields({ Fields: ["Owner"] })
    await card(/Book the room/)
    fireEvent.change(searchBox(), { target: { value: "o" } })
    fireEvent.change(filterBy(), { target: { value: "Owner" } })
    fireEvent.click(screen.getByRole("button", { name: "Léa" }))
    cleanup()
    const { emulator } = setupFields({ Fields: ["Owner"] })
    await card(/Book the room/)
    expect(searchBox()).toHaveValue("o")
    expect(screen.getByRole("button", { name: "Léa" })).toHaveAttribute("aria-pressed", "true")
    expect(shownTitles()).toEqual(["Book the room"])
    expect(JSON.stringify(emulator.state.widgetOptions ?? {})).not.toMatch(/Léa|search/)
  })

  it("AC-27 moves the focus with the arrow keys, Home and End, without moving a card (#169)", async () => {
    const { emulator } = setupPlaced()
    const first = await screen.findByRole("button", { name: /First/ })
    first.focus()
    const focused = () => document.activeElement!.getAttribute("aria-label")!.split(",")[0]
    fireEvent.keyDown(first, { key: "ArrowDown" })
    expect(focused()).toBe("Second")
    fireEvent.keyDown(document.activeElement!, { key: "End" })
    expect(focused()).toBe("Third")
    fireEvent.keyDown(document.activeElement!, { key: "Home" })
    expect(focused()).toBe("First")
    fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" })
    expect(focused()).toBe("Elsewhere")
    // Review and Done have no cards: the focus stays.
    fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" })
    expect(focused()).toBe("Elsewhere")
    // The card focused is its column's Tab stop.
    expect(screen.getByRole("button", { name: /Elsewhere/ }).tabIndex).toBe(0)
    expect(row(emulator, 2).Status).toBe("To do")
    expect(row(emulator, 4).Status).toBe("Doing")
  })

  it("AC-28 picks a card up with Space, moves it with the arrow keys, and drops it with Space (#169)", async () => {
    const { emulator } = setupPlaced()
    const third = await screen.findByRole("button", { name: /Third/ })
    third.focus()
    fireEvent.keyDown(third, { key: " " })
    expect(screen.getByText(/Third picked up/)).toBeInTheDocument()
    fireEvent.keyDown(document.activeElement!, { key: "ArrowUp" })
    await waitFor(() => expect(titlesIn("To do")).toEqual(["First", "Third", "Second"]))
    fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" })
    await waitFor(() => expect(row(emulator, 3).Status).toBe("Doing"))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: /Third, in Doing/ })))
    fireEvent.keyDown(document.activeElement!, { key: " " })
    expect(screen.getByText("Third dropped in Doing")).toBeInTheDocument()
    // Dropped: the arrow keys move the focus again, not the card.
    fireEvent.keyDown(document.activeElement!, { key: "ArrowLeft" })
    expect(row(emulator, 3).Status).toBe("Doing")
    // Another card's move, not saved yet, holds back no drop.
    fireEvent.keyDown(screen.getByRole("button", { name: /Third/ }), { key: "ArrowLeft", altKey: true })
    const first = screen.getByRole("button", { name: /First/ })
    for (const key of [" ", " "]) fireEvent.keyDown(first, { key })
    expect(screen.getByText("First dropped in To do")).toBeInTheDocument()
  })

  it("AC-28 keeps a card picked up when a formula of the document changes its lane with its status", async () => {
    const { emulator } = setupLanes()
    const printer = row(emulator, 1)
    Object.defineProperty(printer, "Lane", { enumerable: true, get: () => (printer.Status === "To do" ? "Ops" : "Sales"), set: () => {} })
    fireEvent.keyDown(await screen.findByRole("button", { name: /Fix the printer/ }), { key: " " })
    fireEvent.keyDown(screen.getByRole("button", { name: /Fix the printer/ }), { key: "ArrowRight" })
    await waitFor(() => expect(within(cell("Doing, Sales")).getByRole("button", { name: /Fix the printer/ })).toHaveFocus())
    fireEvent.keyDown(document.activeElement!, { key: "Escape" })
    await waitFor(() => expect(within(cell("To do, Ops")).getByRole("button", { name: /Fix the printer/ })).toHaveFocus())
  })

  it("AC-28 puts a picked-up card back where it was with Escape (#169)", async () => {
    const { emulator } = setupPlaced()
    const third = await screen.findByRole("button", { name: /Third/ })
    third.focus()
    fireEvent.keyDown(third, { key: " " })
    fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" })
    await waitFor(() => expect(row(emulator, 3).Status).toBe("Doing"))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: /Third, in Doing/ })))
    fireEvent.keyDown(document.activeElement!, { key: "Escape" })
    await waitFor(() => expect(row(emulator, 3)).toMatchObject({ Status: "To do", Position: 3 }))
    expect(await screen.findByText("Third put back in To do")).toBeInTheDocument()
    // Put back without a move, it doesn't take the focus at the rows' next change.
    const first = screen.getByRole("button", { name: /First/ })
    for (const key of [" ", "Escape"]) fireEvent.keyDown(first, { key })
    act(() => searchBox().focus())
    act(() => emulator.mutate.updateRow("Table1", 2, { Title: "Renamed" }))
    expect(await screen.findByRole("button", { name: /Renamed/ })).toBeInTheDocument()
    expect(searchBox()).toHaveFocus()
  })

  it("AC-29 collapses a column to its name and count, for that person, from what the settings say (#169)", async () => {
    const { emulator, unmount } = setupPlaced()
    await screen.findByRole("button", { name: /First/ })
    const [collapse, expand] = ["Collapse To do", "Expand To do"].map((name) => () => fireEvent.click(screen.getByRole("button", { name })))
    collapse!()
    expect(within(column("To do")).queryByRole("button", { name: /First/ })).toBeNull()
    expect(within(column("To do")).getByText("3")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Expand To do" })).toHaveAttribute("aria-expanded", "false")
    expand!()
    expect(within(column("To do")).getByRole("button", { name: /First/ })).toBeInTheDocument()
    // What everyone's board opens on changes: this one follows, over what the person did.
    collapse!()
    await act(() => emulator.setOptions({ collapsed: ["Doing"] }))
    expect(await screen.findByRole("button", { name: "Expand Doing" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Collapse To do" })).toBeInTheDocument()
    // Opened again, the board is as they left it, and nothing was saved for the others.
    fireEvent.click(screen.getByRole("button", { name: "Expand Doing" }))
    expect(emulator.state.widgetOptions.collapsed).toEqual(["Doing"])
    unmount()
    setupPlaced(placedRows, false, { collapsed: ["Doing"] })
    expect(await screen.findByRole("button", { name: "Collapse Doing" })).toBeInTheDocument()
  })

  it("AC-30 shows a column's count against its limit, flagged once passed, without blocking a move (#169)", async () => {
    const { emulator } = setupPlaced()
    await act(() => emulator.setOptions({ limits: { "To do": 2, Doing: 3 } }))
    expect(within(column("To do")).getByText("3 / 2")).toHaveAttribute("title", "Over its limit of 2")
    expect(within(column("Doing")).getByText("1 / 3")).not.toHaveAttribute("title")
    fireEvent.keyDown(await screen.findByRole("button", { name: /Elsewhere/ }), { key: "ArrowLeft", altKey: true })
    await waitFor(() => expect(row(emulator, 4).Status).toBe("To do"))
    expect(within(column("To do")).getByText("4 / 2")).toBeInTheDocument()
    // What a search leaves out still counts against the limit, and a column says how many of its cards are left.
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "first" } })
    expect(column("To do")).toHaveTextContent("1 of4 / 2")
  })

  it("AC-31 groups the cards in a row per lane across the columns, the column headers once (#169)", async () => {
    setupLanes()
    await card(/Fix the printer/)
    expect(screen.getAllByRole("group", { name: /^(Lane |No lane)/ }).map((g) => g.getAttribute("aria-label"))).toEqual(["No lane", "Lane Ops", "Lane Sales"])
    expect(within(cell("To do, Ops")).getByRole("button", { name: /Fix the printer/ })).toBeInTheDocument()
    expect(within(cell("To do, Sales")).getByRole("button", { name: /Call Acme/ })).toBeInTheDocument()
    expect(within(cell("Doing, No lane")).getByRole("button", { name: /Unassigned/ })).toBeInTheDocument()
    expect(within(cell("Doing, Sales")).queryAllByRole("button", { name: /, in / })).toHaveLength(0)
    // Each column's name and count once, above the lanes.
    expect(screen.getAllByRole("button", { name: "Collapse To do" })).toHaveLength(1)
    expect(within(screen.getByRole("group", { name: "Doing" })).getByText("2")).toBeInTheDocument()
  })

  it("AC-32 moves a card dragged to another column of its lane, and leaves it where it is when dropped on another lane", async () => {
    const { emulator } = setupLanes()
    fireEvent.dragStart(await card(/Call Acme/))
    fireEvent.dragOver(cell("Doing, Ops"))
    fireEvent.drop(cell("Doing, Ops"))
    expect(within(cell("To do, Sales")).getByRole("button", { name: /Call Acme/ })).toBeInTheDocument()
    expect(row(emulator, 2)).toMatchObject({ Status: "To do", Lane: "Sales" })
    fireEvent.dragEnd(await card(/Call Acme/))
    fireEvent.dragStart(await card(/Call Acme/))
    fireEvent.dragOver(cell("Doing, Sales"))
    fireEvent.drop(cell("Doing, Sales"))
    await waitFor(() => expect(row(emulator, 2)).toMatchObject({ Status: "Doing", Lane: "Sales" }))
    expect(await within(cell("Doing, Sales")).findByRole("button", { name: /Call Acme/ })).toBeInTheDocument()
  })

  it("AC-32 offers no other lane in a card's Move to menu", async () => {
    setupLanes()
    fireEvent.click(await card(/Call Acme/))
    const menu = await screen.findByRole("combobox", { name: "Move Call Acme to" })
    expect([...menu.querySelectorAll("option")].map((o) => o.value).filter((value) => value.startsWith("lane:"))).toEqual([])
  })

  it("AC-32 adds a card in a lane's column with that lane and status (#169)", async () => {
    const { emulator } = setupLanes()
    await card(/Call Acme/)
    fireEvent.click(within(cell("Doing, Sales")).getByRole("button", { name: "Add a card" }))
    const box = within(cell("Doing, Sales")).getByRole("textbox", { name: "Title of the new card in Doing, Sales" })
    fireEvent.change(box, { target: { value: "Send the quote" } })
    fireEvent.submit(box)
    await waitFor(() => expect(rowsOf(emulator).find((r) => r.Title === "Send the quote")).toMatchObject({ Status: "Doing", Lane: "Sales" }))
  })

  it("AC-42 has a column for each value of the column a person picks, and a move or a new card writes that one", async () => {
    const { emulator } = setupFields()
    await card(/Book the room/)
    const menu = screen.getByRole("combobox", { name: "One column per" })
    // Those a move can write: a choice, a reference, a text; never a list, a number or a formula's.
    expect([...menu.querySelectorAll("option")].map((o) => o.textContent).sort()).toEqual(["Helper", "Notes", "Owner", "Priority", "Status", "Title"])
    expect(menu).toHaveValue("Status")
    fireEvent.change(menu, { target: { value: "Priority" } })
    await waitFor(() => expect(columnNames()).toEqual(["No status", "High", "Low"]))
    expect(within(column("High")).getByRole("button", { name: /Book the room/ })).toBeInTheDocument()
    // The person's own: nothing is saved in the widget's options.
    expect(emulator.state.widgetOptions ?? {}).not.toHaveProperty("columnBy")
    fireEvent.keyDown(await card(/Book the room/), { key: "ArrowRight", altKey: true })
    await waitFor(() => expect(row(emulator, 1)).toMatchObject({ Priority: "Low", Status: "To do" }))
    fireEvent.click(within(column("High")).getByRole("button", { name: "Add a card" }))
    const box = within(column("High")).getByRole("textbox", { name: "Title of the new card in High" })
    fireEvent.change(box, { target: { value: "Hire the band" } })
    fireEvent.submit(box)
    await waitFor(() => expect(rowsOf(emulator).find((r) => r.Title === "Hire the band")).toMatchObject({ Priority: "High" }))
  })

  it("AC-42 opens on the column saved in the settings, over the mapped Status", async () => {
    const { emulator } = setupFields()
    await act(() => emulator.setOptions({ columnBy: "Priority" }))
    await waitFor(() => expect(columnNames()).toEqual(["No status", "High", "Low"]))
    expect(screen.getByRole("combobox", { name: "One column per" })).toHaveValue("Priority")
  })

  it("AC-42 keeps the columns of a mapped Status that a formula fills, as a board made before has them", async () => {
    setupFields({}, false, (doc) => Object.assign(doc.tables.Table1!.columns!.Status!, { isFormula: true, formula: "$Priority and 'Doing'" }))
    await card(/Book the room/)
    expect(columnNames()).toEqual(["To do", "Doing", "Review", "Done"])
    const menu = screen.getByRole("combobox", { name: "One column per" })
    expect(menu).toHaveValue("Status")
    expect([...menu.querySelectorAll("option")].map((o) => o.textContent)).toContain("Status")
  })

  it("AC-43 groups the cards by the column a person picks, or by none, and a card still moves within its group", async () => {
    const { emulator } = setupLanes()
    await card(/Call Acme/)
    const menu = screen.getByRole("combobox", { name: "Group by" })
    expect(menu).toHaveValue("Lane")
    // Not the column the board has its columns for.
    expect([...menu.querySelectorAll("option")].map((o) => o.textContent).sort()).toEqual(["None", "Notes", "Team", "Title"])
    fireEvent.change(menu, { target: { value: "" } })
    await waitFor(() => expect(columnNames()).toEqual(["To do", "Doing", "Review", "Done"]))
    fireEvent.keyDown(await card(/Call Acme/), { key: "ArrowRight", altKey: true })
    await waitFor(() => expect(row(emulator, 2)).toMatchObject({ Status: "Doing", Lane: "Sales" }))
    fireEvent.change(menu, { target: { value: "Lane" } })
    expect(await within(cell("Doing, Sales")).findByRole("button", { name: /Call Acme/ })).toBeInTheDocument()
  })

  it("AC-33 hides the columns hidden in the settings, with their cards, and skips them (#179)", async () => {
    const { emulator } = setupPlaced()
    await act(() => emulator.setOptions({ hidden: ["Doing"] }))
    await screen.findByRole("button", { name: /First/ })
    expect(screen.queryByRole("region", { name: "Doing" })).toBeNull()
    expect(screen.queryByRole("button", { name: /Elsewhere/ })).toBeNull()
    expect(screen.getByText("3 of 4 cards shown")).toBeInTheDocument()
    // "Move to…" doesn't offer it.
    const menu = await screen.findByRole("combobox", { name: "Move Second to" })
    expect([...menu.querySelectorAll("option")].map((o) => o.value)).not.toContain("col:Doing")
    // Alt and the right arrow key step over it.
    fireEvent.keyDown(screen.getByRole("button", { name: /First/ }), { key: "ArrowRight", altKey: true })
    await waitFor(() => expect(row(emulator, 2).Status).toBe("Review"))
  })

  it("AC-44 names a Reference's columns by the column the settings have it show, in place of its own in Grist, and still writes the row", async () => {
    const { emulator } = setupRef(true, { refShows: { Status: "Team" } })
    await screen.findByRole("region", { name: "Make" })
    expect(columnNames()).toEqual(["No status", "Plan", "Make", "Sell"])
    expect(within(column("Make")).getByRole("button", { name: /Sketch the logo/ })).toBeInTheDocument()
    expect(screen.queryByRole("region", { name: "Building" })).not.toBeInTheDocument()
    fireEvent.click(await card(/Sketch the logo/))
    fireEvent.change(await screen.findByRole("combobox", { name: /Move/ }), { target: { value: "col:Sell" } })
    await waitFor(() => expect(emulator.state.tables.get("Table1")!.rows.find((row) => row.id === 1)!.Status).toBe(3))
  })

  it("AC-34 takes a Reference Status's rows as the columns, in the table's order (#184)", async () => {
    setupRef()
    await screen.findByRole("region", { name: "Backlog" })
    expect(columnNames()).toEqual(["No status", "Backlog", "Building", "Shipped"])
    expect(within(column("Building")).getByRole("button", { name: /Sketch the logo/ })).toBeInTheDocument()
    expect(within(column("No status")).getByRole("button", { name: /Unsorted/ })).toBeInTheDocument()
    // A table has no colours: the theme's, in turn.
    expect(column("Backlog").className).toMatch(/bg-category-\d/)
  })

  it("AC-34 writes the referenced row when a card moves, and none for No status (#184)", async () => {
    const { emulator } = setupRef()
    // The columns come from the referenced table, once read: Backlog has no card.
    await screen.findByRole("region", { name: "Backlog" })
    fireEvent.keyDown(screen.getByRole("button", { name: /Sketch the logo/ }), { key: "ArrowRight", altKey: true })
    await waitFor(() => expect(row(emulator, 1).Status).toBe(3))
    expect(await within(column("Shipped")).findByRole("button", { name: /Sketch the logo/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: /Sketch the logo/ }))
    fireEvent.change(await screen.findByLabelText("Move Sketch the logo to"), { target: { value: "col:" } })
    await waitFor(() => expect(row(emulator, 1).Status).toBe(0))
    expect(within(column("No status")).getByRole("button", { name: /Sketch the logo/ })).toBeInTheDocument()
  })

  it("AC-34 keeps the empty columns, and moves cards, once Status is renamed in Grist with the board open", async () => {
    const { emulator } = setupRef()
    await screen.findByRole("region", { name: "Backlog" })
    await act(async () => {
      const renamed = emulator.grist!.docApi.applyUserActions([["RenameColumn", "Table1", "Status", "Stage"]])
      emulator.setColumnMappings({ Title: "Title", Status: "Stage", Notes: "Notes" })
      await renamed
    })
    act(() => emulator.mutate.updateRow("Table1", 1, { Title: "Draw the logo" }))
    await screen.findByRole("button", { name: /Draw the logo/ })
    await screen.findByRole("region", { name: "Backlog" })
    fireEvent.keyDown(screen.getByRole("button", { name: /Draw the logo/ }), { key: "ArrowRight", altKey: true })
    await waitFor(() => expect(row(emulator, 1).Stage).toBe(3))
  })

  it("AC-34 gives a row whose name is hidden one column: by the name its cards still show, or by its number", async () => {
    const { emulator } = setupRef()
    await screen.findByRole("region", { name: "Backlog" })
    // As Grist does it: hidden in its own table, a name still shows in the rows that refer to it, and its column has no table.
    const docApi = emulator.grist!.docApi
    const { fetchTable } = docApi
    vi.spyOn(docApi, "fetchTable").mockImplementation(async (id: string) => {
      const table = await fetchTable(id)
      if (id === "_grist_Tables_column") return { ...table, parentId: table.parentId!.map((parent, i) => (table.id![i] === 90 ? 0 : parent)) }
      return id === "Stages" ? { id: table.id!, Team: table.Team! } : table
    })
    act(() => emulator.mutate.updateRow("Table1", 2, { Notes: "Later" }))
    await screen.findByRole("region", { name: "#1" })
    expect(columnNames()).toEqual(["No status", "#1", "Building", "Shipped"])
    fireEvent.keyDown(screen.getByRole("button", { name: /Print the flyers/ }), { key: "ArrowLeft", altKey: true })
    await waitFor(() => expect(row(emulator, 3).Status).toBe(2))
    await waitFor(() => expect(columnNames()).toEqual(["No status", "#1", "Building", "#3"]))
  })

  it("AC-34 names the rows by their numbers when the reference shows no column", async () => {
    setupRef(false)
    await screen.findByRole("region", { name: "#1" })
    expect(columnNames()).toEqual(["No status", "#1", "#2", "#3"])
    expect(within(column("#2")).getByRole("button", { name: /Sketch the logo/ })).toBeInTheDocument()
  })

  it("AC-34 says that the referenced table can't be read, so that no card can move, and shows its cards", async () => {
    const { emulator } = setupRef()
    const docApi = emulator.grist!.docApi
    const { fetchTable } = docApi
    vi.spyOn(docApi, "fetchTable").mockImplementation((id: string) => (id === "Stages" ? Promise.reject(new Error("no access")) : fetchTable(id)))
    expect(await screen.findByText("The table the columns come from could not be read, so no card can be added or change column: no access")).toBeInTheDocument()
    fireEvent.keyDown(within(column("Building")).getByRole("button", { name: /Sketch the logo/ }), { key: "ArrowRight", altKey: true })
    expect(screen.queryByText("Sketch the logo moved to Shipped")).not.toBeInTheDocument()
  })

  it("AC-37 shows a hidden status as Grist does, in a column that gives no card and takes none", async () => {
    const { emulator } = setupFields({ Fields: ["Owner"] }, false, (doc) => Object.assign(doc.tables.Table1!.rows![1]!, { Status: ["C"], Owner: ["C"] }))
    const hidden = within(await screen.findByRole("region", { name: "CENSORED" }))
    expect(hidden.getByRole("button", { name: "Send the invitations, in CENSORED; Owner: CENSORED" })).toBeInTheDocument()
    fireEvent.click(hidden.getByRole("button", { name: /Send the invitations/ }))
    fireEvent.change(await screen.findByLabelText("Move Send the invitations to"), { target: { value: "col:Done" } })
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not be saved/)
    fireEvent.click(await card(/Book the room/))
    fireEvent.change(await screen.findByLabelText("Move Book the room to"), { target: { value: "col:CENSORED" } })
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("“CENSORED” isn't a value to give a card."))
    expect(within(column("To do")).getByRole("button", { name: /Book the room/ })).toBeInTheDocument()
    expect([row(emulator, 1).Status, row(emulator, 2).Status]).toEqual(["To do", ["C"]])
  })

  it("AC-37 takes no card into the column of a referenced row that is gone", async () => {
    const { emulator } = setupRef()
    await screen.findByRole("region", { name: "Backlog" })
    act(() => emulator.mutate.updateRow("Table1", 2, { Status: 99 }))
    await screen.findByRole("region", { name: "#99" })
    fireEvent.click(screen.getByRole("button", { name: /Sketch the logo/ }))
    fireEvent.change(await screen.findByLabelText("Move Sketch the logo to"), { target: { value: "col:#99" } })
    expect(await screen.findByRole("alert")).toHaveTextContent("The change could not be saved: “#99” isn't a value to give a card.")
    expect(row(emulator, 1).Status).toBe(2)
  })

  it("AC-35 shows the card form's fields in the settings' order, without the hidden ones", async () => {
    const { emulator } = setupFields()
    await act(() => emulator.setOptions({ formOrder: ["Owner", "Title", "Estimate", "Notes", "Status"], formHidden: ["Notes", "Tags"] }))
    fireEvent.keyDown(await card(/Book the room/), { key: "Enter" })
    const panel = within(await screen.findByRole("dialog", { name: "Book the room" }))
    await waitFor(() => expect(panel.getByLabelText("Owner")).toHaveValue("Léa"))
    const labels = [...panel.getAllByText(/^(Owner|Title|Status|Notes|Tags|Estimate)$/)].map((el) => el.textContent)
    // The saved order first, then the others; Notes and Tags hidden.
    expect(labels).toEqual(["Owner", "Title", "Estimate", "Status"])
  })

  it("AC-36 shows a link field as a link that opens in a new tab, never a link that isn't http(s)", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null)
    try {
      setupFields({ Fields: ["Site", "Doc", "Bad"] }, false, (doc) => {
        const t = doc.tables.Table1!
        Object.assign(t.columns!, {
          Site: { type: "Text", label: "Site", widgetOptions: { widget: "HyperLink" } },
          Doc: { type: "Text", label: "Doc" },
          Bad: { type: "Text", label: "Bad", widgetOptions: { widget: "HyperLink" } },
        })
        Object.assign(t.rows![0]!, { Site: "Grist https://getgrist.com", Doc: "https://example.com/a", Bad: "javascript:alert(1)" })
      })
      const room = within(await card(/; Site: Grist, Doc: /))
      fireEvent.click(room.getByText("Grist"))
      expect(open).toHaveBeenCalledWith("https://getgrist.com/", "_blank", "noopener,noreferrer")
      fireEvent.click(room.getByText("https://example.com/a"))
      expect(open).toHaveBeenLastCalledWith("https://example.com/a", "_blank", "noopener,noreferrer")
      fireEvent.click(room.getByText("javascript:alert(1)"))
      expect(open).toHaveBeenCalledTimes(2)
      // The card stays one button with nothing focusable in it: the panel holds the real link.
      fireEvent.keyDown(await card(/Book the room/), { key: "Enter" })
      const panel = within(await screen.findByRole("dialog", { name: "Book the room" }))
      const link = await panel.findByRole("link", { name: "Open the link: Site" })
      expect(link).toHaveAttribute("href", "https://getgrist.com/")
      expect(link).toHaveAttribute("target", "_blank")
      expect(link).toHaveAttribute("rel", "noopener noreferrer")
      expect(panel.queryByRole("link", { name: "Open the link: Bad" })).toBeNull()
    } finally {
      open.mockRestore()
    }
  })

  it("AC-13 puts a card dropped on the upper half of another just before it, between their positions (#166)", async () => {
    const { emulator } = setupPlaced()
    const third = await screen.findByRole("button", { name: /Third/ })
    fireEvent.dragStart(third)
    // Above the middle of "Second": before it, between First (1) and Second (2).
    dragOverAt(screen.getByRole("button", { name: /Second/ }), -1)
    fireEvent.drop(column("To do"))
    await waitFor(() => expect(row(emulator, 3)).toMatchObject({ Status: "To do", Position: 1.5 }))
    expect(titlesIn("To do")).toEqual(["First", "Third", "Second"])
  })

  it("AC-13 puts a card dropped on the lower half of the card above it where it was, not at the end (#166)", async () => {
    const { emulator } = setupPlaced()
    fireEvent.dragStart(await screen.findByRole("button", { name: /Third/ }))
    // Below the middle of "Second", whose next card is the dragged one: after Second, so nothing moves.
    dragOverAt(screen.getByRole("button", { name: /Second/ }), 1)
    fireEvent.drop(column("To do"))
    await new Promise((r) => setTimeout(r, 50))
    expect(row(emulator, 3)).toMatchObject({ Status: "To do", Position: 3 })
    // After First: between First (1) and Second (2).
    fireEvent.dragStart(screen.getByRole("button", { name: /Third/ }))
    dragOverAt(screen.getByRole("button", { name: /First/ }), 1)
    fireEvent.drop(column("To do"))
    await waitFor(() => expect(row(emulator, 3).Position).toBe(1.5))
  })

  it("AC-13 puts a card dropped on a column's empty space at its end (#166)", async () => {
    const { emulator } = setupPlaced()
    fireEvent.dragStart(await screen.findByRole("button", { name: /First/ }))
    fireEvent.dragOver(column("Doing"))
    fireEvent.drop(column("Doing"))
    await waitFor(() => expect(row(emulator, 2)).toMatchObject({ Status: "Doing", Position: 2 }))
  })

  it("AC-10, AC-14 moves a card up or down its column with Alt and the arrow keys, the keyboard on it, and says so (#166)", async () => {
    const { emulator } = setupPlaced()
    const third = await screen.findByRole("button", { name: /Third/ })
    third.focus()
    fireEvent.keyDown(third, { key: "ArrowUp", altKey: true })
    await waitFor(() => expect(row(emulator, 3).Position).toBe(1.5))
    // Its status isn't written with it: that may be one this person can't write.
    expect(JSON.stringify(actionsOf(emulator))).not.toContain("Status")
    expect(await screen.findByText("Third moved up")).toBeInTheDocument()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: /Third/ })))
    fireEvent.keyDown(screen.getByRole("button", { name: /First/ }), { key: "ArrowDown", altKey: true })
    // After Third (1.5), before Second (2).
    await waitFor(() => expect(row(emulator, 2).Position).toBe(1.75))
  })

  it("AC-15 moves the selected card from its Move to menu, to another column or the top of its own (#166)", async () => {
    const { emulator } = setupPlaced()
    fireEvent.click(await screen.findByRole("button", { name: /Third/ }))
    const menu = await screen.findByRole("combobox", { name: "Move Third to" })
    fireEvent.change(menu, { target: { value: "top" } })
    await waitFor(() => expect(row(emulator, 3).Position).toBe(0))
    fireEvent.change(await screen.findByRole("combobox", { name: "Move Third to" }), { target: { value: "col:Review" } })
    await waitFor(() => expect(row(emulator, 3)).toMatchObject({ Status: "Review" }))
  })

  it("AC-16 shows a move at once, and puts the card back with a message when Grist refuses it (#166)", async () => {
    const { emulator } = setupPlaced(placedRows, true)
    const second = await screen.findByRole("button", { name: /Second/ })
    second.focus()
    // What a screen reader is told, from the key pressed to the refusal.
    const told: string[] = []
    const live = document.querySelector("[aria-live]")!
    new MutationObserver(() => told.push(live.textContent!)).observe(live, { childList: true, characterData: true, subtree: true })
    fireEvent.keyDown(second, { key: "ArrowRight", altKey: true })
    expect(titlesIn("Doing")).toContain("Second")
    // Refused on a read-only document: back in its column with the keyboard on it, and said, never told as made.
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not be saved/)
    await waitFor(() => expect(titlesIn("To do")).toContain("Second"))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: /Second/ })))
    // Dropped before the answer: not told as dropped either.
    for (const key of [" ", "ArrowRight", " "]) fireEvent.keyDown(document.activeElement!, { key })
    expect(titlesIn("Doing")).toContain("Second")
    await waitFor(() => expect(titlesIn("To do")).toContain("Second"))
    // Into a collapsed column, which shows no card to hold the keyboard.
    fireEvent.click(screen.getByRole("button", { name: "Collapse Doing" }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: /Second/ })))
    fireEvent.keyDown(document.activeElement!, { key: "ArrowRight", altKey: true })
    expect(document.activeElement).toBe(document.body)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: /Second/ })))
    expect(told.filter(Boolean)).toEqual([])
    expect(row(emulator, 1).Status).toBe("To do")
    // Said until the person moves on.
    fireEvent.click(screen.getByRole("button", { name: /First/ }))
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull())
  })

  it("AC-39 shows a card where someone else has just put it, and one click makes the person's move over that one, never over a newer", async () => {
    const { emulator } = setupPlaced()
    const keep = () => screen.findByRole("button", { name: "Keep mine" })
    const press = (name: RegExp, key: string, altKey = true) => fireEvent.keyDown(screen.getByRole("button", { name }), { key, altKey })
    // A card tried before its order has a column can still be moved after.
    act(() => emulator.setColumnMappings({ Title: "Title", Status: "Status" }))
    await screen.findByRole("button", { name: /Second/ })
    press(/Second/, "ArrowRight")
    await waitFor(() => expect(row(emulator, 1).Status).toBe("Doing"))
    act(() => emulator.setColumnMappings({ Title: "Title", Status: "Status", Position: "Position" }))
    await waitFor(() => expect(titlesIn("To do")).toEqual(["First", "Third"]))
    press(/Second/, "ArrowRight")
    await waitFor(() => expect(row(emulator, 1).Status).toBe("Review"))
    // The page isn't told: their change is on its way.
    const theirs = (cells: Record<string, unknown>) => Object.assign(row(emulator, 3), cells)
    theirs({ Status: "Done", Position: 7 })
    screen.getByRole("button", { name: /Third/ }).focus()
    press(/Third/, " ")
    press(/Third/, "ArrowRight", false)
    await keep()
    expect(screen.getByRole("alert")).toHaveTextContent("Someone else has just changed “Third”: this is their version.")
    expect(titlesIn("Done")).toEqual(["Third"])
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: /Third/ })))
    // No longer picked up: there is nothing to put back.
    press(/Third/, "Escape", false)
    await keep()
    theirs({ Status: "Review" })
    fireEvent.click(await keep())
    expect(screen.queryByRole("alert")).toBeNull()
    await keep()
    expect(titlesIn("Review")).toContain("Third")
    expect(row(emulator, 3)).toMatchObject({ Status: "Review", Position: 7 })
    // Their order alone is no question.
    theirs({ Position: 9 })
    fireEvent.click(await keep())
    await waitFor(() => expect(row(emulator, 3)).toMatchObject({ Status: "Doing", Position: 2 }))
    // Nor are the person's own moves, one after another.
    for (const _ of [1, 2]) press(/Third/, "ArrowRight")
    await waitFor(() => expect(row(emulator, 3).Status).toBe("Done"))
    expect(screen.queryByRole("alert")).toBeNull()
    // Someone else moves the card, then puts it back where that move had left it: the page has only shown the first.
    act(() => emulator.mutate.updateRow("Table1", 3, { Status: "To do" }))
    await waitFor(() => expect(titlesIn("To do")).toContain("Third"))
    theirs({ Status: "Done" })
    press(/Third/, "ArrowRight")
    await keep()
    expect(row(emulator, 3).Status).toBe("Done")
    // Picked up by the keyboard, it is no longer once the board has shown their move: Escape doesn't undo that.
    press(/Third/, " ")
    act(() => emulator.mutate.updateRow("Table1", 3, { Status: "Review" }))
    await waitFor(() => expect(titlesIn("Review")).toContain("Third"))
    screen.getByRole("button", { name: /Third/ }).focus()
    press(/Third/, "Escape", false)
    // A card held by the mouse is moved from where it was taken, though the board shows their change by now.
    fireEvent.dragStart(screen.getByRole("button", { name: /First/ }))
    act(() => emulator.mutate.updateRow("Table1", 2, { Status: "Review" }))
    await waitFor(() => expect(titlesIn("Review")).toContain("First"))
    fireEvent.dragOver(column("Doing"))
    fireEvent.drop(column("Doing"))
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("“First”"))
    expect(titlesIn("Review")).toContain("First")
    expect(row(emulator, 2).Status).toBe("Review")
    expect(row(emulator, 3).Status).toBe("Review")
    // Dropped in the column it was taken in, it stays where they have put it.
    fireEvent.dragStart(screen.getByRole("button", { name: /First/ }))
    act(() => emulator.mutate.updateRow("Table1", 2, { Status: "Done" }))
    await waitFor(() => expect(titlesIn("Done")).toContain("First"))
    fireEvent.dragOver(column("Review"))
    fireEvent.drop(column("Review"))
    expect(titlesIn("Done")).toContain("First")
  })

  it("AC-16 puts the card back when a formula of the document puts its status back", async () => {
    const { emulator } = setupChoice(choiceRows)
    const written = vi.fn()
    // What a trigger formula on Status does.
    Object.defineProperty(row(emulator, 1), "Status", { enumerable: true, get: () => "Doing", set: written })
    fireEvent.keyDown(await card(/Write the spec/), { key: "ArrowRight", altKey: true })
    await waitFor(() => expect(within(column("Review")).getByRole("button", { name: /Write the spec/ })).toBeInTheDocument())
    await waitFor(() => expect(within(column("Doing")).getByRole("button", { name: /Write the spec/ })).toBeInTheDocument())
    expect(written).toHaveBeenCalledWith("Review")
  })

  it("AC-2 a drag carries data, so Chrome on Android starts it (#166)", async () => {
    setupPlaced()
    const data = new Map<string, string>()
    const dataTransfer = { setData: (k: string, v: string) => data.set(k, v), effectAllowed: "", dropEffect: "" }
    fireEvent.dragStart(await screen.findByRole("button", { name: /First/ }), { dataTransfer })
    expect(data.get("text/plain")).toBe("First")
  })

  it("AC-1, AC-5, AC-10 puts each row in its status's column, saved order first, a card named with its notes", async () => {
    const { emulator } = renderWithGrist(<App />, { widget, rows })
    await act(() => emulator.setOptions({ columns: ["To do", "Doing"] }))
    await screen.findByRole("region", { name: "Done" })
    const names = screen.getAllByRole("region").map((r) => r.getAttribute("aria-label"))
    expect(names).toEqual(["To do", "Doing", "Done"])
    expect(within(column("Doing")).getByRole("button", { name: "Write the spec, Ask Léa, in Doing" })).toBeInTheDocument()
    expect(within(column("Doing")).getByText("Ask Léa")).toBeInTheDocument()
  })

  it("AC-2 moves a card to the next column with Alt and the right arrow key", async () => {
    const { emulator } = renderWithGrist(<App />, { widget, rows })
    await act(() => emulator.setOptions({ columns: ["To do", "Doing", "Done"] }))
    fireEvent.keyDown(await screen.findByRole("button", { name: /Ship it/ }), { key: "ArrowRight", altKey: true })
    await waitFor(() => expect(rowsOf(emulator)[1]).toMatchObject({ Status: "Doing" }))
  })

  it("AC-2 moves a dragged card to the column it is dropped on", async () => {
    const { emulator } = renderWithGrist(<App />, { widget, rows })
    const plan = await screen.findByRole("button", { name: /Plan/ })
    fireEvent.dragStart(plan)
    // Firefox sends the mouse move that started the drag after its start.
    fireEvent.mouseMove(plan, { buttons: 1 })
    fireEvent.drop(column("To do"))
    await waitFor(() => expect(rowsOf(emulator)[2]).toMatchObject({ Status: "To do" }))
  })

  it("AC-3 selects the card's row when it is clicked", async () => {
    const { emulator } = renderWithGrist(<App />, { widget, rows })
    fireEvent.click(await screen.findByRole("button", { name: /Plan/ }))
    const planId = rowsOf(emulator)[2].id
    await waitFor(() => expect(emulator.state.selection.rowId).toBe(planId))
  })

  it("AC-4 keeps a column that the board once added, saved in its options, though no card is in it", async () => {
    // A Text Status has no choices: the column is nowhere but in the options.
    const doc = choiceDoc(choiceRows)
    doc.tables.Table1!.columns!.Status = { type: "Text" }
    renderWithGrist(<App />, { widget, emulator: { document: doc, widgetOptions: { columns: ["Blocked"] }, widgetInteraction: { access_level: "full" } } })
    expect(within(await screen.findByRole("region", { name: "Blocked" })).getByText("No cards")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Add column" })).toBeNull()
  })

  it("AC-7 shows an HTML title as text", async () => {
    renderWithGrist(<App />, { widget, rows: [{ Title: "<img src=x onerror=alert(1)>", Status: "To do", Notes: null }] })
    expect(await screen.findByText("<img src=x onerror=alert(1)>")).toBeInTheDocument()
    expect(document.querySelector("img")).toBeNull()
  })

  it("AC-8 says rows will appear when the table is empty", async () => {
    renderWithGrist(<App />, { widget, rows: [] })
    // No row at first is taken for rows still to come, for a second (the SDK).
    expect(await screen.findByText(/No rows yet/, {}, { timeout: 3000 })).toBeInTheDocument()
  })

  it("AC-9 renders a long column's cards as they scroll into view, without a Show more (#169)", async () => {
    layOut()
    const { emulator } = renderWithGrist(<App />, { widget, rows: tasks(120) })
    await screen.findByRole("button", { name: "Task 1, in To do" })
    const rendered = () => within(column("To do")).getAllByRole("button", { name: /^Task \d+, in To do$/ })
    expect(rendered().length).toBeGreaterThan(3)
    expect(rendered().length).toBeLessThan(20)
    expect(screen.queryByRole("button", { name: /^Show/ })).toBeNull()
    // The selected card is rendered wherever it is.
    act(() => emulator.selectRow(100))
    expect(await within(column("To do")).findByRole("button", { name: "Task 100, in To do" })).toBeInTheDocument()
    // Scrolled down 60 cards, the cards there come in.
    const box = column("To do").querySelector("[data-virtual-scroll]") as HTMLElement
    Object.defineProperty(box, "scrollTop", { configurable: true, value: 60 * 104 })
    fireEvent.scroll(box)
    expect(await within(column("To do")).findByRole("button", { name: "Task 61, in To do" })).toBeInTheDocument()
    // The first cards, out of view and neither selected nor the Tab stop, are gone.
    expect(within(column("To do")).queryByRole("button", { name: "Task 1, in To do" })).toBeNull()
    expect(rendered().length).toBeLessThan(25)
  })

  it("AC-9 scrolls a long column to the card selected in Grist, and gives its full count (#169)", async () => {
    layOut()
    const scrollTo = vi.fn()
    HTMLElement.prototype.scrollTo = scrollTo
    try {
      const { emulator } = renderWithGrist(<App />, { widget, rows: tasks(120) })
      await screen.findByRole("button", { name: "Task 1, in To do" })
      act(() => emulator.selectRow(100))
      await within(column("To do")).findByRole("button", { name: "Task 100, in To do" })
      // Task 100 is the 100th: about 99 cards of 96 px and their gaps down (the virtualizer scrolls on the next frame).
      await waitFor(() => expect(scrollTo.mock.calls.some(([to]) => (to as { top: number }).top > 90 * 104)).toBe(true))
      const item = within(column("To do")).getByRole("button", { name: "Task 100, in To do" }).closest("li")!
      expect(item).toHaveAttribute("aria-setsize", "120")
      expect(item).toHaveAttribute("aria-posinset", "100")
    } finally {
      delete (HTMLElement.prototype as { scrollTo?: unknown }).scrollTo
    }
  })

  it("AC-9 takes the keyboard to any card of a long column (#169)", async () => {
    layOut()
    renderWithGrist(<App />, { widget, rows: tasks(120) })
    const first = await screen.findByRole("button", { name: "Task 1, in To do" })
    first.focus()
    fireEvent.keyDown(first, { key: "End" })
    await waitFor(() => expect(document.activeElement).toHaveAttribute("aria-label", "Task 120, in To do"))
    fireEvent.keyDown(document.activeElement!, { key: "ArrowUp" })
    await waitFor(() => expect(document.activeElement).toHaveAttribute("aria-label", "Task 119, in To do"))
  })

  it("AC-9 keeps a moved card in view, past the 50 of its new column", async () => {
    const many = [
      ...Array.from({ length: 60 }, (_, i) => ({ Title: `Doing ${i + 1}`, Status: "Doing", Notes: null })),
      { Title: "Mover", Status: "To do", Notes: null },
    ]
    renderWithGrist(<App />, { widget, rows: many })
    const mover = await screen.findByRole("button", { name: "Mover, in To do" })
    // The columns come in the rows' order: Doing, then To do.
    fireEvent.keyDown(mover, { key: "ArrowLeft", altKey: true })
    expect(await within(column("Doing")).findByRole("button", { name: "Mover, in Doing" })).toBeInTheDocument()
  })
})

it("AC-volume renders 5,000 rows within the DOM budget", () => expectVolume(<App />, widget, demo), VOLUME_TIMEOUT_MS)

it("AC-volume holds with a distinct status for every card", () => expectVolume(<App />, widget, demo, { unique: ["Status"] }), VOLUME_TIMEOUT_MS)

it(
  "AC-volume holds with a distinct lane for every card (#169)",
  () => expectVolume(<App />, widget, { ...demo, mapping: { ...demo.mapping, Lane: "Owner" } }, { unique: ["Owner"] }),
  VOLUME_TIMEOUT_MS,
)

it("AC-38 proposes its columns, over the board they make on the table's rows, and writes nothing", async () => {
  const document: GristReplicaDocument = {
    generatedAt: "1970-01-01T00:00:00.000Z",
    docName: "Requests",
    mode: "schema+data",
    tables: {
      Demandes: {
        columns: { Suivi_par: { type: "Text" }, Objet: { type: "Text" }, Service: { type: "Text" }, Etat: { type: "Text" } },
        rows: [
          { id: 1, Suivi_par: "Léa", Objet: "Porte bloquée", Service: "Écoles", Etat: "En cours" },
          { id: 2, Suivi_par: "Léa", Objet: "Feu en panne", Service: "Voirie", Etat: "Traité" },
          { id: 3, Suivi_par: "Marc", Objet: "Banc cassé", Service: "Voirie", Etat: "En cours" },
        ],
      },
    },
  }
  const { emulator } = renderWithGrist(<GristWidgetApp App={App} FirstScreen={FirstScreen} {...widget} />, { emulator: { document } })
  expect(await screen.findByLabelText("Card title")).toHaveValue("Objet")
  expect(screen.getByLabelText("Board columns")).toHaveValue("Etat")
  expect(within(column("En cours")).getByText("Banc cassé")).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText("Board columns"), { target: { value: "Service" } })
  expect(within(column("Voirie")).getByText("Banc cassé")).toBeInTheDocument()
  expect(actionsOf(emulator)).toEqual([])
})

it("AC-40 draws the board for one slide: the open columns, their counts, the board's own cards that fit and how many more", async () => {
  // A slide's column with room for nine cards and the line under them: the browser's measures, which jsdom has not.
  const piece = (el: HTMLElement) => el.parentElement?.hasAttribute("data-slide-fit")
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    return piece(this) ? 50 : 0
  })
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
    return piece(this) ? [...this.parentElement!.children].indexOf(this) * 58 : 0
  })
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.querySelector(":scope > [data-slide-fit]") ? 550 : 0
  })
  const many = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, Title: `Card ${i + 1}`, Status: "To do", Notes: null }))
  const { emulator } = renderWithGrist(<App />, { widget, emulator: { document: choiceDoc([...many, { id: 20, Title: "Alone", Status: "Doing", Notes: "With its notes" }]), widgetInteraction: { access_level: "full" } } })
  emulator.setColumnMappings({ Title: "Title", Status: "Status", Notes: "Notes" })
  fireEvent.click(await screen.findByRole("button", { name: "Image" }))
  const slide = within(document.querySelector<HTMLElement>("[data-slide]")!)
  expect(slide.getByText("13 cards")).toBeInTheDocument()
  const todo = within(slide.getByRole("region", { name: "To do", hidden: true }))
  expect(todo.getByText("12")).toBeInTheDocument()
  const seen = (title: string) => !todo.getByText(title).closest(".invisible")
  expect(seen("Card 9")).toBe(true)
  expect(seen("Card 10")).toBe(false)
  expect(todo.getByText("+ 3 more")).toBeInTheDocument()
  // The card is the board's: its notes are on it, until the dialog takes them off.
  const doing = within(slide.getByRole("region", { name: "Doing", hidden: true }))
  expect(doing.getByText("Alone")).toBeInTheDocument()
  expect(doing.getByText("With its notes")).toBeInTheDocument()
  fireEvent.click(screen.getByRole("switch", { name: "On the cards: Notes" }))
  expect(doing.queryByText("With its notes")).toBeNull()
  // What the dialog changes is on the slide.
  fireEvent.change(screen.getByRole("textbox", { name: "Title" }), { target: { value: "Sprint 12" } })
  expect(slide.getByRole("heading", { name: "Sprint 12", hidden: true })).toBeInTheDocument()
  const dated = () => document.querySelectorAll("[data-slide] > p").length
  expect(dated()).toBe(1)
  fireEvent.click(screen.getByRole("switch", { name: "Show the date" }))
  expect(dated()).toBe(0)
})

it("AC-40 the slide is of the board as it is: its lanes, and the cards the search lets through", async () => {
  localStorage.clear()
  setupLanes()
  await screen.findByRole("button", { name: "Image" })
  fireEvent.change(searchBox(), { target: { value: "a" } })
  fireEvent.click(screen.getByRole("button", { name: "Image" }))
  const slide = within(document.querySelector<HTMLElement>("[data-slide]")!)
  const cards = (name: string) => within(slide.getByRole("region", { name, hidden: true })).queryAllByRole("button", { hidden: true }).map((card) => card.getAttribute("aria-label")!.split(",")[0])
  // "a" is in Call Acme, Order paper and Unassigned, not in Fix the printer; each in its lane's row.
  expect(cards("To do, Ops")).toEqual([])
  expect(cards("To do, Sales")).toEqual(["Call Acme"])
  expect(cards("Doing, Ops")).toEqual(["Order paper"])
  expect(cards("Doing, No lane")).toEqual(["Unassigned"])
  localStorage.clear()
})

it("AC-40 the slide holds every open column in its width, drawn smaller when they are many", async () => {
  localStorage.clear()
  const rows = Array.from({ length: 9 }, (_, i) => ({ id: i + 1, Title: `Card ${i + 1}`, Status: `Stage ${i + 1}`, Notes: null }))
  const { emulator } = renderWithGrist(<App />, { widget, emulator: { document: choiceDoc(rows), widgetInteraction: { access_level: "full" } } })
  emulator.setColumnMappings({ Title: "Title", Status: "Status", Notes: "Notes" })
  fireEvent.click(await screen.findByRole("button", { name: "Image" }))
  const slide = document.querySelector<HTMLElement>("[data-slide]")!
  for (const { Status } of rows) expect(within(slide).getByRole("region", { name: Status, hidden: true })).toBeInTheDocument()
  expect(Number(slide.querySelector("[data-slide-scale]")!.getAttribute("data-slide-scale"))).toBeLessThan(1)
  localStorage.clear()
})
