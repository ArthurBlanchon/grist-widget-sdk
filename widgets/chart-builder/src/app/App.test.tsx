import "@testing-library/jest-dom/vitest"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { actionsOf, cleanup, fireEvent, installJsdomStubs, renderWithGrist, screen, waitFor, within, expectVolume, VOLUME_TIMEOUT_MS } from "grist-widget-sdk/emulator/testing"
import { readGristCell, type GristReplicaDocument, type GristReplicaRow } from "grist-widget-sdk"
import { GristWidgetApp } from "grist-widget-sdk/app"

import { buildData, KINDS, MAX_CATEGORIES, MAX_POINTS } from "@shared/grist/series"

import App, { columnsFor, FirstScreen, Settings, widget } from "./App"
import { demo } from "./demo"

beforeAll(installJsdomStubs)

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** jsdom measures nothing, and Recharts draws only in a chart that has a size. */
function withSize() {
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(400)
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(300)
}

const SALES: GristReplicaRow[] = [
  { id: 1, Month: "Jan", Revenue: 100, Costs: 60 },
  { id: 2, Month: "Feb", Revenue: 80, Costs: 70 },
  { id: 3, Month: "Jan", Revenue: 50, Costs: null },
  { id: 4, Month: "", Revenue: 5, Costs: 1 },
]

const doc = (rows: GristReplicaRow[] = SALES, options: Record<string, unknown> = {}): GristReplicaDocument => ({
  generatedAt: "1970-01-01T00:00:00.000Z",
  docName: "Sales",
  mode: "schema+data",
  widgetOptions: options,
  tables: {
    Sales: {
      columns: { Month: { type: "Text", label: "Month" }, Region: { type: "Text", label: "Region" }, Revenue: { type: "Numeric", label: "Revenue" }, Costs: { type: "Numeric", label: "Costs" } },
      rows,
    },
  },
})

function setup({ rows, options, values = ["Revenue", "Costs"], access = "read table" }: { rows?: GristReplicaRow[]; options?: Record<string, unknown>; values?: string[]; access?: string } = {}) {
  const result = renderWithGrist(<><App /><Settings /></>, { widget, emulator: { document: doc(rows, options), widgetInteraction: { access_level: access } } })
  result.emulator.setColumnMappings({ Label: "Month", Values: values })
  return result
}

/** A row as Grist sends it: a label, in a column of this type, and numbers. */
const row = (label: unknown, values: unknown[], type?: string) => ({ label: readGristCell(label, type), values: values.map((value) => readGristCell(value)) })

const words = (key: "blank" | "other" | "negative") => ({ blank: "(blank)", other: "Other", negative: "Negative" })[key]

/** The chart's data, as the screen-reader table gives it: label → cells. */
async function table() {
  const t = await screen.findByRole("table", { name: "The chart's data" })
  return Object.fromEntries(
    within(t)
      .getAllByRole("row")
      .slice(1)
      .map((row) => [within(row).getByRole("rowheader").textContent, within(row).getAllByRole("cell").map((c) => c.textContent)]),
  )
}

const choose = (setting: string, value: string) => fireEvent.change(screen.getByLabelText(setting), { target: { value } })

describe("Chart builder", () => {
  it("AC-1 groups rows by label in order, each series summed", async () => {
    setup()
    expect(await table()).toEqual({ Jan: ["150", "60"], Feb: ["80", "70"], "(blank)": ["5", "1"] })
  })

  it("AC-22 charts the rows a person's search and filters let through, without full access", async () => {
    localStorage.clear()
    setup()
    await table()
    fireEvent.change(screen.getByRole("searchbox", { name: "Search" }), { target: { value: "FEB" } })
    expect(await table()).toEqual({ Feb: ["80", "70"] })
    expect(screen.getByText("1 of 4")).toBeInTheDocument()
    // The slide is of the chart as it is: the same rows.
    fireEvent.click(screen.getByRole("button", { name: "Image" }))
    const drawn = within(document.querySelector<HTMLElement>("[data-slide]")!).getByRole("table", { hidden: true })
    expect(within(drawn).getAllByRole("rowheader", { hidden: true }).map((th) => th.textContent)).toEqual(["Feb"])
    fireEvent.click(screen.getByRole("button", { name: "Close" }))
    fireEvent.click(screen.getByRole("button", { name: "Show all" }))
    // The categories' column filters as a choice does, the rows without one too.
    fireEvent.change(screen.getByRole("combobox", { name: "Filter by" }), { target: { value: "Month" } })
    fireEvent.click(screen.getByRole("button", { name: "Jan" }))
    expect(await table()).toEqual({ Jan: ["150", "60"] })
    fireEvent.click(screen.getByRole("button", { name: "(empty)" }))
    expect(await table()).toEqual({ Jan: ["150", "60"], "(blank)": ["5", "1"] })
    localStorage.clear()
  })

  it("AC-2 totals by average or count instead", async () => {
    const { emulator } = setup()
    await table()
    choose("Total", "average")
    await waitFor(async () => expect((await table()).Jan).toEqual(["75", "60"]))
    choose("Total", "count")
    await waitFor(async () => expect((await table()).Jan).toEqual(["2", "1"]))
    expect(emulator.state.widgetOptions).toMatchObject({ aggregate: "count" })
  })

  it("AC-23, AC-24 Group Y picks the series and the measure, Group X the categories, a menu beside the title the format", async () => {
    localStorage.clear()
    const rows = [
      { id: 1, Month: "Jan", Region: "North", Revenue: 100, Costs: 60 },
      { id: 2, Month: "Feb", Region: "South", Revenue: 80, Costs: 70 },
      { id: 3, Month: "Jan", Region: "South", Revenue: 50, Costs: 5 },
      { id: 4, Month: "Jan", Region: "North", Revenue: 7, Costs: 1 },
      { id: 5, Month: "Feb", Region: "", Revenue: 2, Costs: 1 },
    ]
    const { emulator } = setup({ rows })
    emulator.setColumnMappings({ Label: "Month", Values: ["Revenue", "Costs"], Series: ["Region"] })
    await table()
    const pick = (menu: string, value: string) => fireEvent.change(screen.getByRole("combobox", { name: menu }), { target: { value } })
    const headers = () => within(screen.getByRole("table", { name: "The chart's data" })).getAllByRole("columnheader").map((h) => h.textContent)
    // Nothing picked: a series for each mapped number, as before.
    expect(screen.getByRole("combobox", { name: "Measure" })).toHaveValue("")
    expect(within(screen.getByRole("combobox", { name: "Measure" })).getAllByRole("option").map((o) => o.textContent)).toEqual(["Revenue and Costs", "Count", "Sum of Revenue", "Sum of Costs", "Average of Revenue", "Average of Costs", "Minimum of Revenue", "Minimum of Costs", "Maximum of Revenue", "Maximum of Costs"])
    pick("Series", "Region")
    await waitFor(() => expect(headers()).toEqual(["Category", "North", "South", "(blank)"]))
    // The first mapped number, as the settings total it; a series without a row in a category has no total there.
    expect(await table()).toEqual({ Jan: ["107", "50", "—"], Feb: ["—", "80", "2"] })
    expect(screen.getByRole("combobox", { name: "Measure" })).toHaveValue("sum:Revenue")
    pick("Measure", "max:Costs")
    await waitFor(async () => expect(await table()).toEqual({ Jan: ["60", "5", "—"], Feb: ["—", "70", "1"] }))
    expect(headers()).toEqual(["Category", "North, maximum", "South, maximum", "(blank), maximum"])
    // Every mapped number stays in the menu once nothing splits them.
    expect(within(screen.getByRole("combobox", { name: "Measure" })).queryByRole("option", { name: "Revenue and Costs" })).not.toBeInTheDocument()
    // The rows, counted.
    pick("Measure", "count")
    await waitFor(async () => expect(await table()).toEqual({ Jan: ["2", "1", "—"], Feb: ["—", "1", "1"] }))
    // The categories are another mapped column's; the series can't be the same one.
    pick("Series", "")
    pick("Horizontal axis", "Region")
    await waitFor(async () => expect(await table()).toEqual({ North: ["2"], South: ["2"], "(blank)": ["1"] }))
    expect(headers()).toEqual(["Category", "Count"])
    expect(within(screen.getByRole("combobox", { name: "Measure" })).getByRole("option", { name: "Revenue and Costs" })).toBeInTheDocument()
    expect(within(screen.getByRole("combobox", { name: "Series" })).getAllByRole("option").map((o) => o.textContent)).toEqual(["None", "Month"])
    // A pivot table, picked beside the title: a row for each series, a column for each category.
    pick("Series", "Month")
    pick("Format", "table")
    await waitFor(async () => expect(await table()).toEqual({ Jan: ["2", "1", "—"], Feb: ["—", "1", "1"] }))
    expect(within(screen.getByRole("table", { name: "The chart's data" })).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["North", "South", "(blank)"])
    // A pie's colours are its categories: no series to pick.
    pick("Format", "pie")
    await waitFor(() => expect(screen.queryByRole("combobox", { name: "Series" })).not.toBeInTheDocument())
    localStorage.clear()
  })

  it("AC-26 draws a small chart for each value of the column picked first after Group X, with the same categories and series", async () => {
    localStorage.clear()
    const rows = [
      { id: 1, Month: "Jan", Region: "North", Revenue: 100, Costs: 60 },
      { id: 2, Month: "Feb", Region: "South", Revenue: 80, Costs: 70 },
      { id: 3, Month: "Jan", Region: "South", Revenue: 50, Costs: 5 },
    ]
    const { emulator, container } = setup({ rows })
    emulator.setColumnMappings({ Label: "Month", Values: ["Revenue", "Costs"], Series: ["Region"] })
    await table()
    fireEvent.change(screen.getByRole("combobox", { name: "Small charts" }), { target: { value: "Region" } })
    const charts = await screen.findAllByRole("figure")
    expect(charts.map((one) => one.querySelector("figcaption")?.textContent)).toEqual(["North", "South"])
    const read = (chart: HTMLElement) => within(within(chart).getByRole("table")).getAllByRole("row").slice(1).map((row) => row.textContent)
    // Every chart has every category; one without a row there has no total.
    expect(charts.map(read)).toEqual([["Jan10060", "Feb——"], ["Jan505", "Feb8070"]])
    // Rows as full as each other: four charts are two and two where three would fit, six three and three.
    expect([2, 3, 4, 5, 6, 7, 8].map((count) => columnsFor(count, 3))).toEqual([2, 3, 2, 3, 3, 3, 3])
    expect([4, 5, 6, 8, 10].map((count) => columnsFor(count, 4))).toEqual([4, 3, 3, 4, 4])
    // One legend for all.
    expect(container.querySelectorAll("[data-facets] ~ ul")).toHaveLength(1)
    expect(container.querySelectorAll("[data-facets] ul")).toHaveLength(0)
    localStorage.clear()
  })

  it("AC-27 puts categories in the order of their dates, their numbers or their column's choices, a blank last", () => {
    const labels = (rows: ReturnType<typeof row>[], choices?: string[]) => buildData(rows, 1, "sum", words, "bar", choices).map((d) => d.label)
    const day = (iso: string) => Date.parse(iso) / 1000
    expect(labels([row(day("2026-03-01"), [1], "Date"), row(null, [1], "Date"), row(day("2026-01-15"), [1], "Date")])).toEqual(["2026-01-15", "2026-03-01", "(blank)"])
    expect(labels([row(30, [1]), row(4, [1]), row(12, [1])])).toEqual(["4", "12", "30"])
    // A column's choices, as Grist has them; one that isn't among them after, and a blank last.
    expect(labels([row("Done", [1]), row("", [1]), row("Old", [1]), row("To do", [1]), row("Doing", [1])], ["To do", "Doing", "Done"])).toEqual(["To do", "Doing", "Done", "Old", "(blank)"])
    // A text has no order but the rows'.
    expect(labels([row("b", [1]), row("a", [1])])).toEqual(["b", "a"])
  })

  it("AC-28 charts a Choice column by the place of its choices, its lowest or highest alone, with full access", async () => {
    localStorage.clear()
    const rows = [
      { id: 1, Month: "Jan", Stage: "Doing", Revenue: 1 },
      { id: 2, Month: "Jan", Stage: "Done", Revenue: 1 },
      { id: 3, Month: "Feb", Stage: "To do", Revenue: 1 },
      { id: 4, Month: "Feb", Stage: "Gone", Revenue: 1 },
    ]
    const document = doc(rows)
    document.tables.Sales!.columns!.Stage = { type: "Choice", label: "Stage", widgetOptions: { choices: ["To do", "Doing", "Done"] } }
    const { emulator } = renderWithGrist(<App />, { widget, emulator: { document, widgetInteraction: { access_level: "full" } } })
    emulator.setColumnMappings({ Label: "Month", Values: ["Revenue"] })
    const measure = await screen.findByRole("combobox", { name: "Measure" })
    await waitFor(() => expect(within(measure).getAllByRole("option").map((o) => o.textContent).filter((name) => name!.includes("Stage"))).toEqual(["Minimum of Stage", "Maximum of Stage"]))
    fireEvent.change(measure, { target: { value: "max:Stage" } })
    // A value that isn't one of the column's choices has no place.
    await waitFor(async () => expect(await table()).toEqual({ Jan: ["Done"], Feb: ["To do"] }))
    fireEvent.change(measure, { target: { value: "min:Stage" } })
    await waitFor(async () => expect(await table()).toEqual({ Jan: ["Doing"], Feb: ["To do"] }))
    localStorage.clear()
  })

  it("AC-29 draws a scatter: a point for each row by two measures, or for each series", async () => {
    localStorage.clear()
    const rows = [
      { id: 1, Month: "Jan", Region: "North", Revenue: 100, Costs: 60 },
      { id: 2, Month: "Feb", Region: "South", Revenue: 80, Costs: 70 },
      { id: 3, Month: "Mar", Region: "South", Revenue: 50, Costs: 5 },
    ]
    const { emulator } = setup({ rows })
    emulator.setColumnMappings({ Label: "Month", Values: ["Revenue", "Costs"], Series: ["Region"] })
    await table()
    const pick = (menu: string, value: string) => fireEvent.change(screen.getByRole("combobox", { name: menu }), { target: { value } })
    const headers = () => within(screen.getByRole("table", { name: "The chart's data" })).getAllByRole("columnheader").map((h) => h.textContent)
    pick("Format", "scatter")
    // A point for each row: the first mapped number up, the next across.
    await waitFor(() => expect(headers()).toEqual(["Category", "Costs", "Revenue"]))
    expect(await table()).toEqual({ Jan: ["60", "100"], Feb: ["70", "80"], Mar: ["5", "50"] })
    // A point for each series, by a measure on each axis.
    pick("Series", "Region")
    pick("Horizontal measure", "count")
    pick("Measure", "average:Revenue")
    await waitFor(async () => expect(await table()).toEqual({ North: ["1", "100"], South: ["2", "65"] }))
    expect(headers()).toEqual(["Category", "Count", "Revenue, average"])
    localStorage.clear()
  })

  it("AC-30 starts each menu where the settings say, for everyone, a person's own pick over it", async () => {
    localStorage.clear()
    const rows = [
      { id: 1, Month: "Jan", Region: "North", Revenue: 100, Costs: 60 },
      { id: 2, Month: "Feb", Region: "South", Revenue: 80, Costs: 70 },
    ]
    const { emulator } = setup({ rows })
    emulator.setColumnMappings({ Label: "Month", Values: ["Revenue", "Costs"], Series: ["Region"] })
    await table()
    expect(within(screen.getByLabelText("Measure at first")).getAllByRole("option").map((o) => o.textContent).slice(0, 3)).toEqual(["Revenue and Costs", "Count", "Sum of Revenue"])
    choose("Measure at first", "sum:Costs")
    choose("Horizontal axis at first", "Region")
    await waitFor(async () => expect(await table()).toEqual({ North: ["60"], South: ["70"] }))
    expect(emulator.state.widgetOptions).toMatchObject({ measure: "sum:Costs", x: "Region" })
    expect(screen.getByRole("combobox", { name: "Measure" })).toHaveValue("sum:Costs")
    // A person's own pick, in the menu above the chart, comes over it, and changes nothing for the others.
    fireEvent.change(screen.getByRole("combobox", { name: "Measure" }), { target: { value: "count" } })
    await waitFor(async () => expect(await table()).toEqual({ North: ["1"], South: ["1"] }))
    expect(emulator.state.widgetOptions).toMatchObject({ measure: "sum:Costs" })
    // Every mapped number again: the option is taken back.
    choose("Measure at first", "")
    await waitFor(() => expect(emulator.state.widgetOptions?.measure).toBeUndefined())
    localStorage.clear()
  })

  it("AC-25 offers every column of the table with full access, and says in the settings how to give it", async () => {
    localStorage.clear()
    const rows = [
      { id: 1, Month: "Jan", Region: "North", Revenue: 100, Costs: 60 },
      { id: 2, Month: "Feb", Region: "South", Revenue: 80, Costs: 70 },
      { id: 3, Month: "Jan", Region: "South", Revenue: 50, Costs: 5 },
    ]
    const options = (menu: string) => within(screen.getByRole("combobox", { name: menu })).getAllByRole("option").map((o) => o.textContent)
    // Below full access: the mapped columns, and the settings say what more there could be.
    const below = setup({ rows, values: ["Revenue"] })
    await table()
    expect(options("Horizontal axis")).toEqual(["Month"])
    expect(screen.getByRole("note")).toHaveTextContent("give the widget full access")
    below.unmount()
    setup({ rows, values: ["Revenue"], access: "full" })
    await waitFor(() => expect(options("Horizontal axis")).toEqual(["Month", "Region"]))
    expect(options("Measure")).toContain("Sum of Costs")
    expect(screen.getByRole("note")).toHaveTextContent("has full access")
    fireEvent.change(screen.getByRole("combobox", { name: "Horizontal axis" }), { target: { value: "Region" } })
    fireEvent.change(screen.getByRole("combobox", { name: "Measure" }), { target: { value: "sum:Costs" } })
    await waitFor(async () => expect(await table()).toEqual({ North: ["60"], South: ["75"] }))
    localStorage.clear()
  })

  it("AC-3 names each series after its column, in the theme's chart colours", async () => {
    const { container } = setup()
    const t = await screen.findByRole("table", { name: "The chart's data" })
    await waitFor(() => expect(within(t).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Category", "Revenue", "Costs"]))
    const style = container.querySelector("style")?.textContent ?? ""
    expect(style).toContain("--color-s0: var(--chart-1)")
    expect(style).toContain("--color-s1: var(--chart-2)")
  })

  it("AC-3 reads a series' name from its column's id, or from its label where it was given full access", async () => {
    const rows = [{ id: 1, Month: "Jan", Net_revenue: 100 }]
    const names = async (access: string) => {
      const document = doc(rows)
      document.tables.Sales!.columns = { Month: { type: "Text", label: "Month" }, Net_revenue: { type: "Numeric", label: "Net revenue (€)" } }
      renderWithGrist(<App />, { widget, emulator: { document, widgetInteraction: { access_level: access } } }).emulator.setColumnMappings({ Label: "Month", Values: ["Net_revenue"] })
      const t = await screen.findByRole("table", { name: "The chart's data" })
      return () => within(t).getAllByRole("columnheader")[1]!.textContent
    }
    const byId = await names("read table")
    await waitFor(() => expect(byId()).toBe("Net revenue"))
    // The labels Grist refuses are no reason to ask the person for more access.
    expect(screen.queryByRole("alert")).toBeNull()
    cleanup()
    const byLabel = await names("full")
    await waitFor(() => expect(byLabel()).toBe("Net revenue (€)"))
  })

  it("AC-3, AC-15 has its columns' labels and number formats below full access, as they were kept with its settings", async () => {
    const said = async (options: Record<string, unknown>) => {
      cleanup()
      setup({ options })
      const t = await screen.findByRole("table", { name: "The chart's data" })
      return () => [...within(t).getAllByRole("columnheader").slice(1).map((h) => h.textContent), ...within(t).getAllByRole("cell").slice(0, 2).map((c) => c.textContent)]
    }
    const Revenue = { label: "Revenue (net)", type: "Numeric", widgetOptions: { numMode: "currency", currency: "EUR", decimals: 0 } }
    const Costs = { label: "Costs", type: "Numeric", widgetOptions: { numMode: "percent" } }
    const kept = await said({ __columns: { "Sales.Revenue": Revenue, "Sales.Costs": Costs } })
    await waitFor(() => expect(kept()).toEqual(["Revenue (net)", "Costs", "€150", "6,000%"]))
    // A count of its cells is no amount.
    const count = await said({ aggregate: "count", __columns: { "Sales.Revenue": Revenue, "Sales.Costs": Costs } })
    await waitFor(() => expect(count()).toEqual(["Revenue (net), count", "Costs, count", "2", "1"]))
    // Another table's, which Grist gives with the options when a section changes tables, aren't its own.
    const another = await said({ __columns: { "Costs_2025.Revenue": Revenue, "Costs_2025.Costs": Costs } })
    await waitFor(() => expect(another()).toEqual(["Revenue", "Costs", "150", "60"]))
    // One that is damaged, a currency without its name, is as if it had not been kept.
    const damaged = await said({ __columns: { "Sales.Revenue": { ...Revenue, widgetOptions: { numMode: "currency" } }, "Sales.Costs": Costs } })
    await waitFor(() => expect(damaged()).toEqual(["Revenue", "Costs", "150", "6,000%"]))
  })

  it("AC-4 draws bars, stacked bars, lines, areas, bars and lines, a pie or a radar", async () => {
    withSize()
    const { container } = setup()
    await table()
    const drawn = () => ["bar", "line", "area", "pie", "radar", "scatter"].filter((mark) => container.querySelector(`.recharts-${mark}`))
    for (const kind of KINDS) {
      choose("Chart", kind)
      await waitFor(() => expect(drawn()).toEqual({ stacked: ["bar"], combined: ["bar", "line"], table: [] }[kind as string] ?? [kind]))
    }
  })

  it("AC-16, AC-17, AC-18 shows a category's rows alone in the linked views, through edits, until they are given back", async () => {
    withSize()
    const { emulator } = setup()
    const shown = vi.spyOn(emulator.grist!, "setSelectedRows")
    const jan = await screen.findByRole("button", { name: "Jan, Revenue 150, Costs 60" })
    fireEvent.click(jan)
    await waitFor(() => expect(shown).toHaveBeenLastCalledWith([1, 3]))
    expect(jan).toHaveAttribute("aria-pressed", "true")
    // An edit: its rows now; the same rows are not sent again.
    emulator.mutate.updateRow("Sales", 2, { Month: "Jan" })
    await waitFor(() => expect(shown).toHaveBeenLastCalledWith([1, 2, 3]))
    emulator.mutate.updateRow("Sales", 1, { Revenue: 200 })
    await screen.findByRole("button", { name: "Jan, Revenue 330, Costs 130", pressed: true })
    // At load, every row: Grist keeps the last choice while the page changes.
    expect(shown.mock.calls.map(([rows]) => rows)).toEqual([null, [1, 3], [1, 2, 3]])
    fireEvent.keyDown(window, { key: "Escape" })
    await waitFor(() => expect(shown).toHaveBeenLastCalledWith(null))
    // From the keyboard; then no row has its label any more.
    fireEvent.keyDown(screen.getByRole("button", { name: /^Jan/ }), { key: "ArrowRight" })
    expect(document.activeElement).toHaveAccessibleName(/^\(blank\)/)
    fireEvent.keyDown(document.activeElement!, { key: "Enter" })
    await waitFor(() => expect(shown).toHaveBeenLastCalledWith([4]))
    emulator.mutate.updateRow("Sales", 4, { Month: "Jan" })
    await waitFor(() => expect(shown).toHaveBeenLastCalledWith(null))
    emulator.mutate.updateRow("Sales", 4, { Month: "" })
    expect(await screen.findByRole("button", { name: /^\(blank\)/ })).toHaveAttribute("aria-pressed", "false")
  })

  it("AC-19 never sends a summary table's rows: a view of its source would show others under their ids", async () => {
    withSize()
    const document = doc()
    document.tables = { Sales_summary_Month: document.tables.Sales! }
    const { container, emulator } = renderWithGrist(<App />, { widget, emulator: { document, widgetInteraction: { access_level: "read table" } } })
    emulator.setColumnMappings({ Label: "Month", Values: ["Revenue"] })
    await waitFor(() => expect(container.querySelector(".recharts-bar")).not.toBeNull())
    expect(screen.queryByRole("button", { name: /^Jan/ })).toBeNull()
  })

  it("AC-5 saves the chart and the total in the widget's options", async () => {
    const { emulator } = setup()
    await table()
    choose("Chart", "line")
    choose("Total", "average")
    await waitFor(() => expect(emulator.state.widgetOptions).toMatchObject({ chart: "line", aggregate: "average" }))
  })

  it("AC-13 says where the figures are that they are averages or counts, and nothing for sums", async () => {
    const { container } = setup()
    // The table's, which the legend shares: jsdom gives the chart no size, so it isn't drawn.
    const names = async () => within(await screen.findByRole("table", { name: "The chart's data" })).getAllByRole("columnheader").slice(1).map((h) => h.textContent)
    await waitFor(async () => expect(await names()).toEqual(["Revenue", "Costs"]))
    choose("Total", "average")
    await waitFor(async () => expect(await names()).toEqual(["Revenue, average", "Costs, average"]))
    choose("Chart", "pie")
    await waitFor(() => expect(container.querySelector("main > div > p")).toHaveTextContent("Revenue, average"))
  })

  it("AC-6 gives the chart's data as a table for screen readers", async () => {
    setup()
    const t = await screen.findByRole("table", { name: "The chart's data" })
    expect(t.parentElement).toHaveClass("sr-only")
    expect(within(t).getAllByRole("rowheader").map((h) => h.textContent)).toEqual(["Jan", "Feb", "(blank)"])
  })

  it("AC-7 puts rows with a blank label in a (blank) point", async () => {
    setup()
    expect((await table())["(blank)"]).toEqual(["5", "1"])
  })

  it("AC-12 shows a hidden cell, an error or a text as what it is, never as a zero or a blank", async () => {
    setup({
      rows: [
        { id: 1, Month: "Jan", Revenue: 100, Costs: ["C"] },
        { id: 2, Month: "Jan", Revenue: "soon", Costs: ["C"] },
        { id: 3, Month: ["E", "ZeroDivisionError"], Revenue: 5, Costs: 1 },
        { id: 4, Month: "Feb", Revenue: null, Costs: 0 },
      ] as unknown as GristReplicaRow[],
    })
    expect(await table()).toEqual({ Jan: ["100", "—"], "#DIV/0!": ["5", "1"], Feb: ["—", "0"] })
    expect(screen.getByText("Not counted, 3 cells without a number: CENSORED, soon")).toBeInTheDocument()
    expect(screen.getByText("1 row whose category can't be read: #DIV/0!")).toBeInTheDocument()
  })

  it("AC-12 marks each total of a line that has a gap, among many too", async () => {
    withSize()
    const { container } = setup({ rows: Array.from({ length: 40 }, (_, i) => ({ id: i + 1, Month: `M${i}`, Revenue: i === 20 ? null : 5, Costs: 1 })) as unknown as GristReplicaRow[] })
    await table()
    choose("Chart", "line")
    // 39 of Revenue's, and none on Costs, which has no gap.
    await waitFor(() => expect(container.querySelectorAll(".recharts-dot")).toHaveLength(39))
  })

  it("AC-8 says what to map when there is nothing to chart", async () => {
    setup({ rows: [] })
    // No row at first is taken for rows still to come, for a second (the SDK).
    expect(await screen.findByText(/Nothing to chart yet/, {}, { timeout: 3000 })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Settings" })).toBeInTheDocument()
  })

  it("AC-10 shows an HTML label as text", async () => {
    setup({ rows: [{ id: 1, Month: "<img src=x onerror=alert(1)>", Revenue: 1, Costs: 1 }] })
    expect(Object.keys(await table())).toEqual(["<img src=x onerror=alert(1)>"])
    expect(document.querySelector("img")).toBeNull()
  })
})

it("AC-1 groups a date and time by its day on its column's clock", () => {
  // 11:30 pm on January 5 in New York, the 6th in UTC.
  const late = row(Date.UTC(2026, 0, 6, 4, 30) / 1000, [1], "DateTime:America/New_York")
  expect(buildData([late], 1, "sum", words)).toEqual([{ label: "2026-01-05", s0: 1 }])
})

it("AC-1, AC-17 keeps two rows of another table apart under one name, and the choice on the one chosen", async () => {
  withSize()
  const sales = doc([[1, 1, 10], [2, 2, 5], [3, 1, 1], [4, 3, 7]].map(([id, Month, Revenue]) => ({ id: id!, Month, Revenue })))
  sales.tables.Sales!.columns!.Month = { type: "Ref:Clients", label: "Client", visibleColRef: 90 }
  sales.tables.Clients = { columns: { Name: { type: "Text", colRef: 90 } }, rows: ["Dupont", "Dupont", "Dupont (2)"].map((Name, i) => ({ id: i + 1, Name })) }
  const { emulator } = renderWithGrist(<App />, { widget, emulator: { document: sales, widgetInteraction: { access_level: "full" } } })
  emulator.setColumnMappings({ Label: "Month", Values: ["Revenue"] })
  const shown = vi.spyOn(emulator.grist!, "setSelectedRows")
  await waitFor(async () => expect(await table()).toEqual({ Dupont: ["11"], "Dupont (3)": ["5"], "Dupont (2)": ["7"] }))
  fireEvent.click(screen.getByRole("button", { name: "Dupont, Revenue 11" }))
  await waitFor(() => expect(shown).toHaveBeenLastCalledWith([1, 3]))
  // The first Dupont has no row left: the other takes its name, not its choice.
  emulator.mutate.updateRow("Sales", 1, { Month: 3 })
  emulator.mutate.updateRow("Sales", 3, { Month: 3 })
  await waitFor(async () => expect(await table()).toEqual({ "Dupont (2)": ["18"], Dupont: ["5"] }))
  expect(shown).toHaveBeenLastCalledWith(null)
})

it("AC-1 puts rows with as many files in one category: its name says how many, not which", () => {
  expect(buildData([row(["L", 1, 2], [10], "Attachments"), row(["L", 3, 4], [5], "Attachments"), row(["L", 5], [1], "Attachments")], 1, "sum", words)).toEqual([
    { label: "2 files", s0: 15 },
    { label: "1 file", s0: 1 },
  ])
})

it("AC-11 shows the largest 29 categories and the others as one Other", () => {
  // 40 customers, customer i with i + 1 rows of 10.
  const rows = Array.from({ length: 40 }, (_, i) => Array.from({ length: i + 1 }, () => row(`C${i}`, [10]))).flat()
  const sum = buildData(rows, 1, "sum", words)
  expect(sum).toHaveLength(MAX_CATEGORIES)
  expect(sum.at(-1)).toEqual({ label: "Other", s0: [...Array(11).keys()].reduce((a, i) => a + (i + 1) * 10, 0) })
  expect(sum.map((d) => d.label)).toContain("C39")
  expect(sum.map((d) => d.label)).not.toContain("C0")
  // An average stays one of the rows' numbers, not of the totals.
  expect(buildData(rows, 1, "average", words).at(-1)).toMatchObject({ label: "Other", s0: 10 })
})

it("AC-11 ranks by value sign aside, and puts a category named Other in the Other", () => {
  // A large loss stays; a category already named "Other" joins the bucket, one label.
  const rows = [
    row("Loss", [-1000]),
    row("Other", [500]),
    ...Array.from({ length: 40 }, (_, i) => row(`C${i}`, [i + 1])),
  ]
  const data = buildData(rows, 1, "sum", words)
  expect(data.map((d) => d.label)).toContain("Loss")
  expect(data.filter((d) => d.label === "Other")).toHaveLength(1)
  // Other: the 500, and C0 to C11 (1 + … + 12).
  expect(data.at(-1)).toEqual({ label: "Other", s0: 500 + 78 })
  // A pie: the five largest, Other, and the loss apart, which is no part of the whole.
  const pie = buildData(rows, 1, "sum", words, "pie")
  expect(pie.map((d) => d.label)).toEqual(["C35", "C36", "C37", "C38", "C39", "Other", "Negative"])
  expect(pie.slice(-2).map((d) => d.s0)).toEqual([500 + 630, -1000])
})

it("AC-11 puts ordered categories together with their neighbours, in order, every row counted", () => {
  const days = Array.from({ length: 365 }, (_, i) => row(`Day ${String(i + 1).padStart(3, "0")}`, [1]))
  const line = buildData(days, 1, "sum", words, "line")
  expect(line.length).toBeLessThanOrEqual(MAX_POINTS)
  expect(line[0]!.label).toBe("Day 001 – Day 004")
  expect(line.reduce((a, d) => a + Number(d.s0), 0)).toBe(365)
  // Dates as labels are ordered whatever the chart, a hidden one among them.
  const dates = days.map((_, i) => row(Date.UTC(2026, 0, 1 + i) / 1000, [1], "Date"))
  const bar = buildData([...dates, row(["C"], [1])], 1, "sum", words)
  expect(bar[0]!.label).toBe("2026-01-01 – 2026-01-04")
  expect(bar.map((d) => d.label)).not.toContain("Other")
  // Under the limit, nothing changes.
  expect(buildData(days.slice(0, 100), 1, "sum", words, "line")).toHaveLength(100)
})

it("AC-volume renders 5,000 rows within the DOM budget", () => expectVolume(<App />, widget, demo), VOLUME_TIMEOUT_MS)

it("AC-volume holds with a distinct category for every row", () => expectVolume(<App />, widget, demo, { unique: ["Month"] }), VOLUME_TIMEOUT_MS)

it("AC-volume holds with a distinct category for every row, in a line chart", () =>
  expectVolume(<App />, widget, { ...demo, options: { ...demo.options, chart: "line" } }, { unique: ["Month"] }), VOLUME_TIMEOUT_MS)

it("AC-volume holds with a distinct category for every row, in a combined chart", () =>
  expectVolume(<App />, widget, { ...demo, options: { ...demo.options, chart: "combined" } }, { unique: ["Month"] }), VOLUME_TIMEOUT_MS)

describe('a choice "L" (#133)', () => {
  it("AC-1 groups by a list label with its first \"L\"", () => {
    const data = buildData([row(["L", "L", "M"], [1], "ChoiceList")], 1, "sum", words)
    expect(data.map((d) => d.label)).toEqual(["L, M"])
  })
})

it("AC-20 proposes its columns, and asks Grist for full access before it keeps them", async () => {
  const { emulator } = renderWithGrist(<GristWidgetApp App={App} FirstScreen={FirstScreen} {...widget} />, { emulator: { document: doc(), widgetInteraction: { access_level: "read table" } } })
  expect(await screen.findByLabelText("Categories")).toHaveValue("Month")
  expect(screen.getByLabelText("Numbers")).toHaveValue("Costs")
  expect(screen.getByRole("table")).toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: "Use these columns" }))
  expect(await screen.findByText("Click Accept in Grist's panel, on the right")).toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: "Change the columns" }))
  expect(screen.getByLabelText("Categories")).toHaveValue("Month")
  expect(actionsOf(emulator)).toEqual([])
})
