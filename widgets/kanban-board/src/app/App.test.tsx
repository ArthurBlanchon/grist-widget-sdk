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
