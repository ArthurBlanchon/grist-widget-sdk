import "@testing-library/jest-dom/vitest"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, renderWithGrist, screen, waitFor, within, expectVolume, VOLUME_TIMEOUT_MS } from "grist-widget-sdk/emulator/testing"

import type { GristReplicaRow } from "grist-widget-sdk"

import App, { MAX_RESULTS, widget } from "./App"
import { demo } from "./demo"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const rows = [
  { Title: "Acme", Subtitle: "Lyon", Search: ["Léa Martin"] },
  { Title: "Brindille", Subtitle: "Nantes", Search: ["Jean Dupont"] },
  { Title: "Éclair Studio", Subtitle: "Paris", Search: ["Zoé Petit"] },
]

const search = () => screen.getByRole("combobox", { name: "Search" })
const options = () => within(screen.getByRole("listbox")).queryAllByRole("option")
const type = (text: string) => fireEvent.change(search(), { target: { value: text } })
const tableRows = (emulator: { state: { tables: Map<string, { rows: { id: number }[] }> } }) =>
  emulator.state.tables.get("Table1")!.rows

describe("Record selector", () => {
  it("AC-1 lists every row with its title and subtitle when the search is empty", async () => {
    renderWithGrist(<App />, { widget, rows })
    await screen.findByRole("listbox")
    expect(options().map((o) => o.textContent)).toEqual(["AcmeLyon", "BrindilleNantes", "Éclair StudioParis"])
  })

  it("AC-1, AC-2 writes a value that isn't text as Grist does, and searches that: a date, an error, a hidden cell, a number without thousands; a toggle by its name", async () => {
    const at = Date.UTC(2026, 10, 4, 15, 30)
    const { emulator } = renderWithGrist(<App />, {
      widget,
      emulator: {
        document: {
          generatedAt: "1970-01-01T00:00:00.000Z",
          docName: "Visits",
          mode: "schema+data",
          tables: {
            Visits: {
              columns: { When: { type: "Date" }, Done: { type: "Bool" }, Cost: { type: "Numeric" }, Days: { type: "ChoiceList" }, At: { type: "DateTime:UTC" } },
              rows: [
                { id: 1, When: Date.UTC(2026, 10, 4) / 1000, Done: true, Cost: 12345.5, Days: ["L", "Mon", "L"], At: at / 1000 },
                { id: 2, When: null, Done: false, Cost: 1999, Days: null, At: null },
                { id: 3, When: ["E", "ZeroDivisionError"], Done: ["C"], Cost: 1, Days: null, At: null },
              ] as unknown as GristReplicaRow[],
            },
          },
        },
      },
    })
    emulator.setColumnMappings({ Title: "When", Subtitle: "Done", Search: ["Cost", "Days", "At"] })
    await screen.findByRole("listbox")
    expect(options().map((o) => o.textContent)).toEqual(["2026-11-04Yes", "UntitledNo", "#DIV/0!CENSORED"])
    type("yes")
    expect(options().map((o) => o.textContent)).toEqual(["2026-11-04Yes"])
    type("#div")
    expect(options().map((o) => o.textContent)).toEqual(["#DIV/0!CENSORED"])
    // A search column is searched as it would be written: a number without a thousands separator,
    // a list's every item (a choice named "L" too), a date and time with its time.
    type("12345.5")
    expect(options()).toHaveLength(1)
    type("mon, l")
    expect(options()).toHaveLength(1)
    type("2026-11-04 3:30pm")
    expect(options()).toHaveLength(1)
  })

  it("AC-2 keeps the rows whose title, subtitle or search column contains the text, ignoring case and accents", async () => {
    renderWithGrist(<App />, { widget, rows })
    await screen.findByRole("listbox")
    type("eclair")
    expect(options().map((o) => o.textContent)).toEqual(["Éclair StudioParis"])
    type("NANTES")
    expect(options().map((o) => o.textContent)).toEqual(["BrindilleNantes"])
    type("lea")
    expect(options().map((o) => o.textContent)).toEqual(["AcmeLyon"])
  })

  it("AC-3 selects a row when its result is clicked, or chosen with Enter", async () => {
    const { emulator } = renderWithGrist(<App />, { widget, rows })
    fireEvent.click(await screen.findByRole("option", { name: /Brindille/ }))
    await waitFor(() => expect(emulator.state.selection.rowId).toBe(tableRows(emulator)[1].id))
    type("paris")
    fireEvent.keyDown(search(), { key: "Enter" })
    await waitFor(() => expect(emulator.state.selection.rowId).toBe(tableRows(emulator)[2].id))
  })

  it("AC-4 marks the selected row's result as the current one", async () => {
    renderWithGrist(<App />, { widget, rows })
    fireEvent.click(await screen.findByRole("option", { name: /Acme/ }))
    await waitFor(() => expect(screen.getByRole("option", { name: /Acme/ })).toHaveAttribute("aria-current", "true"))
    expect(screen.getByRole("option", { name: /Brindille/ })).not.toHaveAttribute("aria-current")
  })

  it("AC-5 moves through the results with the arrow keys", async () => {
    renderWithGrist(<App />, { widget, rows })
    await screen.findByRole("listbox")
    expect(options()[0]).toHaveAttribute("aria-selected", "true")
    fireEvent.keyDown(search(), { key: "ArrowDown" })
    fireEvent.keyDown(search(), { key: "ArrowDown" })
    expect(options()[2]).toHaveAttribute("aria-selected", "true")
    fireEvent.keyDown(search(), { key: "ArrowDown" })
    expect(options()[2]).toHaveAttribute("aria-selected", "true")
    fireEvent.keyDown(search(), { key: "ArrowUp" })
    expect(options()[1]).toHaveAttribute("aria-selected", "true")
    expect(search()).toHaveAttribute("aria-activedescendant", options()[1].id)
  })

  it("AC-7 shows an HTML title as text", async () => {
    renderWithGrist(<App />, { widget, rows: [{ Title: "<img src=x onerror=alert(1)>", Subtitle: null, Search: [] }] })
    expect(await screen.findByText("<img src=x onerror=alert(1)>")).toBeInTheDocument()
    expect(document.querySelector("img")).toBeNull()
  })

  it("AC-8 says when nothing matches", async () => {
    renderWithGrist(<App />, { widget, rows })
    await screen.findByRole("listbox")
    type("zzz")
    expect(screen.getByText("No row matches “zzz”.")).toBeInTheDocument()
  })

  it("AC-9 lists the first 200 of more matching rows, and says how many matched", async () => {
    const many = Array.from({ length: MAX_RESULTS + 50 }, (_, i) => ({ Title: `Client ${i}`, Subtitle: null, Search: [] }))
    renderWithGrist(<App />, { widget, rows: many })
    await screen.findByRole("listbox")
    expect(options()).toHaveLength(MAX_RESULTS)
    expect(screen.getByText(`Showing the first ${MAX_RESULTS} of ${MAX_RESULTS + 50} matching rows. Type more to narrow the search.`)).toBeInTheDocument()
  })
})

it("AC-volume renders 5,000 rows within the DOM budget", () => expectVolume(<App />, widget, demo), VOLUME_TIMEOUT_MS)
