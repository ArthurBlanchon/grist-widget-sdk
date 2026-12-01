import "@testing-library/jest-dom/vitest"
import { afterEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, renderWithGrist, screen, waitFor, within } from "grist-widget-sdk/emulator/testing"
import type { GristReplicaDocument, GristReplicaRow } from "grist-widget-sdk"

import App, { widget } from "./App"
import { expectVolume, VOLUME_TIMEOUT_MS } from "@shared/testing"
import { demo } from "./demo"

afterEach(() => {
  cleanup()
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
function setupPlaced(rows: GristReplicaRow[] = placedRows, readOnly = false) {
  const doc = choiceDoc(rows)
  doc.tables.Table1!.columns!.Position = { type: "Numeric" }
  const result = renderWithGrist(<App />, { widget, readOnly, emulator: { document: doc, widgetInteraction: { access_level: "full" } } })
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

describe("Kanban board", () => {
  it("AC-1 takes a Choice column's choices as the columns, in their order, an unused one included (#165)", async () => {
    setupChoice(choiceRows)
    await screen.findByRole("region", { name: "Review" })
    expect(columnNames()).toEqual(["No status", "To do", "Doing", "Review", "Done", "Someday"])
    expect(within(column("Review")).getByText("No cards")).toBeInTheDocument()
    expect(within(column("Doing")).getByRole("button", { name: /Write the spec/ })).toBeInTheDocument()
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

  it("AC-11 shows each column's name in its choice's colours, readable on its fill (#165)", async () => {
    setupChoice(choiceRows)
    const doing = within(await screen.findByRole("region", { name: "Doing" })).getByText("Doing")
    expect(doing).toHaveStyle({ backgroundColor: "#2563EB", color: "#FFFFFF" })
    // No text colour set: black or white, whichever reads on the fill.
    expect(within(column("Done")).getByText("Done")).toHaveStyle({ backgroundColor: "#FDE68A", color: "rgb(0, 0, 0)" })
    expect(within(column("To do")).getByText("To do").getAttribute("style")).toBeNull()
  })

  it("AC-4 adds a new column to the Choice column's choices, so its cards hold a valid value (#165)", async () => {
    const { emulator } = setupChoice(choiceRows)
    fireEvent.change(await screen.findByLabelText("New column name"), { target: { value: "Blocked" } })
    fireEvent.click(screen.getByRole("button", { name: "Add column" }))
    await waitFor(() => {
      const options = emulator.state.tables.get("Table1")!.columns.Status!.widgetOptions
      const parsed = typeof options === "string" ? JSON.parse(options) : options
      expect(parsed.choices).toEqual(["To do", "Doing", "Review", "Done", "Blocked"])
      // The colours already set stay.
      expect(parsed.choiceOptions.Doing).toEqual({ fillColor: "#2563EB", textColor: "#FFFFFF" })
    })
    expect(await screen.findByRole("region", { name: "Blocked" })).toBeInTheDocument()
    expect(emulator.state.widgetOptions.columns).toContain("Blocked")
  })

  it("AC-12 says when two fields are mapped to the same column, whose writes Grist would drop (#165)", async () => {
    setupChoice(choiceRows, { Title: "Title", Status: "Status", Notes: "Title" })
    expect(await screen.findByText(/Title, Notes are mapped to the same column, Title/)).toBeInTheDocument()
  })

  it("AC-13 orders each column's cards by the Position column (#166)", async () => {
    setupPlaced()
    await screen.findByRole("button", { name: /First/ })
    expect(titlesIn("To do")).toEqual(["First", "Second", "Third"])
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

  it("AC-14 moves a card up or down its column with Alt and the arrow keys, and says so (#166)", async () => {
    const { emulator } = setupPlaced()
    const third = await screen.findByRole("button", { name: /Third/ })
    third.focus()
    fireEvent.keyDown(third, { key: "ArrowUp", altKey: true })
    await waitFor(() => expect(row(emulator, 3).Position).toBe(1.5))
    expect(screen.getByText("Third moved up")).toBeInTheDocument()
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

  it("AC-15 offers no Move to menu on a read-only document", async () => {
    setupPlaced(placedRows, true)
    fireEvent.click(await screen.findByRole("button", { name: /Third/ }))
    expect(screen.queryByRole("combobox", { name: "Move Third to" })).not.toBeInTheDocument()
  })

  it("AC-16 shows a move at once, and puts the card back with a message when Grist refuses it (#166)", async () => {
    const { emulator } = setupPlaced(placedRows, true)
    const second = await screen.findByRole("button", { name: /Second/ })
    fireEvent.keyDown(second, { key: "ArrowRight" })
    // Refused on a read-only document: back in its column, and said.
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not be saved/)
    await waitFor(() => expect(titlesIn("To do")).toContain("Second"))
    expect(row(emulator, 1).Status).toBe("To do")
  })

  it("AC-2 a drag carries data, so Chrome on Android starts it (#166)", async () => {
    setupPlaced()
    const data = new Map<string, string>()
    const dataTransfer = { setData: (k: string, v: string) => data.set(k, v), effectAllowed: "", dropEffect: "" }
    fireEvent.dragStart(await screen.findByRole("button", { name: /First/ }), { dataTransfer })
    expect(data.get("text/plain")).toBe("First")
  })

  it("AC-1 puts each row in its status's column, saved order first", async () => {
    const { emulator } = renderWithGrist(<App />, { widget, rows })
    await act(() => emulator.setOptions({ columns: ["To do", "Doing"] }))
    await screen.findByRole("region", { name: "Done" })
    const names = screen.getAllByRole("region").map((r) => r.getAttribute("aria-label"))
    expect(names).toEqual(["To do", "Doing", "Done"])
    expect(within(column("Doing")).getByRole("button", { name: /Write the spec/ })).toBeInTheDocument()
    expect(within(column("Doing")).getByText("Ask Léa")).toBeInTheDocument()
  })

  it("AC-2 moves a card to the next column with the right arrow key", async () => {
    const { emulator } = renderWithGrist(<App />, { widget, rows })
    await act(() => emulator.setOptions({ columns: ["To do", "Doing", "Done"] }))
    fireEvent.keyDown(await screen.findByRole("button", { name: /Ship it/ }), { key: "ArrowRight" })
    await waitFor(() => expect(rowsOf(emulator)[1]).toMatchObject({ Status: "Doing" }))
  })

  it("AC-10 keeps the keyboard on the moved card, and announces the move (#94)", async () => {
    const { emulator } = renderWithGrist(<App />, { widget, rows })
    await act(() => emulator.setOptions({ columns: ["To do", "Doing", "Done"] }))
    const card = await screen.findByRole("button", { name: /Ship it/ })
    card.focus()
    fireEvent.keyDown(card, { key: "ArrowRight" })
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Ship it, in Doing" })))
    expect(screen.getByText("Ship it moved to Doing")).toBeInTheDocument()
  })

  it("AC-10 names a card with its notes, as it shows them (#94)", async () => {
    renderWithGrist(<App />, { widget, rows })
    expect(await screen.findByRole("button", { name: "Write the spec, Ask Léa, in Doing" })).toBeInTheDocument()
  })

  it("AC-2 moves a dragged card to the column it is dropped on", async () => {
    const { emulator } = renderWithGrist(<App />, { widget, rows })
    fireEvent.dragStart(await screen.findByRole("button", { name: /Plan/ }))
    fireEvent.drop(column("To do"))
    await waitFor(() => expect(rowsOf(emulator)[2]).toMatchObject({ Status: "To do" }))
  })

  it("AC-3 selects the card's row when it is clicked", async () => {
    const { emulator } = renderWithGrist(<App />, { widget, rows })
    fireEvent.click(await screen.findByRole("button", { name: /Plan/ }))
    const planId = rowsOf(emulator)[2].id
    await waitFor(() => expect(emulator.state.selection.rowId).toBe(planId))
  })

  it("AC-4 adds an empty column and saves the order", async () => {
    const { emulator } = renderWithGrist(<App />, { widget, rows })
    fireEvent.change(await screen.findByRole("textbox", { name: "New column name" }), { target: { value: "Review" } })
    fireEvent.click(screen.getByRole("button", { name: "Add column" }))
    expect(await screen.findByRole("region", { name: "Review" })).toBeInTheDocument()
    expect(emulator.state.widgetOptions.columns).toEqual(["Doing", "To do", "Done", "Review"])
  })

  it("AC-5 moves a column right", async () => {
    const { emulator } = renderWithGrist(<App />, { widget, rows })
    fireEvent.click(await screen.findByRole("button", { name: "Move column Doing right" }))
    await waitFor(() => expect(emulator.state.widgetOptions.columns).toEqual(["To do", "Doing", "Done"]))
    await waitFor(() =>
      expect(screen.getAllByRole("region").map((r) => r.getAttribute("aria-label"))).toEqual(["To do", "Doing", "Done"]),
    )
  })

  it("AC-6 speaks French to a browser that prefers it", async () => {
    vi.stubGlobal("navigator", { ...navigator, languages: ["fr-FR"], language: "fr-FR" })
    renderWithGrist(<App />, { widget, rows })
    expect(await screen.findByRole("button", { name: "Ajouter une colonne" })).toBeInTheDocument()
    expect(screen.getByText("3 cartes")).toBeInTheDocument()
  })

  it("AC-7 shows an HTML title as text", async () => {
    renderWithGrist(<App />, { widget, rows: [{ Title: "<img src=x onerror=alert(1)>", Status: "To do", Notes: null }] })
    expect(await screen.findByText("<img src=x onerror=alert(1)>")).toBeInTheDocument()
    expect(document.querySelector("img")).toBeNull()
  })

  it("AC-8 says rows will appear when the table is empty", async () => {
    renderWithGrist(<App />, { widget, rows: [] })
    expect(await screen.findByText(/No rows yet/)).toBeInTheDocument()
  })

  it("AC-9 shows 50 cards of a column at a time, the selected one always among them", async () => {
    const many = Array.from({ length: 120 }, (_, i) => ({ Title: `Task ${i + 1}`, Status: "To do", Notes: null }))
    const { emulator } = renderWithGrist(<App />, { widget, rows: many })
    await screen.findByRole("button", { name: "Task 1, in To do" })
    expect(within(column("To do")).getAllByRole("button", { name: /^Task \d+, in To do$/ })).toHaveLength(50)
    // The selected card is shown even past the 50 first.
    act(() => emulator.selectRow(100))
    expect(await within(column("To do")).findByRole("button", { name: "Task 100, in To do" })).toBeInTheDocument()
    // 70 past the 50, the selected one already shown.
    fireEvent.click(within(column("To do")).getByRole("button", { name: "Show 50 more (69 not shown)" }))
    expect(within(column("To do")).getAllByRole("button", { name: /^Task \d+, in To do$/ })).toHaveLength(100)
  })

  it("AC-9 keeps a moved card in view, past the 50 of its new column", async () => {
    const many = [
      ...Array.from({ length: 60 }, (_, i) => ({ Title: `Doing ${i + 1}`, Status: "Doing", Notes: null })),
      { Title: "Mover", Status: "To do", Notes: null },
    ]
    renderWithGrist(<App />, { widget, rows: many })
    const mover = await screen.findByRole("button", { name: "Mover, in To do" })
    // The columns come in the rows' order: Doing, then To do.
    fireEvent.keyDown(mover, { key: "ArrowLeft" })
    expect(await within(column("Doing")).findByRole("button", { name: "Mover, in Doing" })).toBeInTheDocument()
  })
})

it("AC-volume renders 5,000 rows within the DOM budget", () => expectVolume(<App />, widget, demo), VOLUME_TIMEOUT_MS)

it("AC-volume holds with a distinct status for every card", () => expectVolume(<App />, widget, demo, { unique: ["Status"] }), VOLUME_TIMEOUT_MS)
