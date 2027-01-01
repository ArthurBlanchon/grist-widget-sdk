import "@testing-library/jest-dom/vitest"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { act, actionsOf, cleanup, fireEvent, installJsdomStubs, renderWithGrist, screen, waitFor, within, expectVolume, VOLUME_NODES, VOLUME_TIMEOUT_MS } from "grist-widget-sdk/emulator/testing"
import type { GristReplicaDocument, GristReplicaRow } from "grist-widget-sdk"

import { GristWidgetApp } from "grist-widget-sdk/app"

import App, { FirstScreen, Settings, settings, widget } from "./App"
import { demo } from "./demo"

beforeAll(installJsdomStubs)

afterEach(() => {
  cleanup()
  // A person's own menus are kept in their browser.
  localStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const day = (m: number, d: number) => Date.UTC(2026, m - 1, d) / 1000

const ROWS: GristReplicaRow[] = [
  { id: 1, Title: "Survey", Start: day(3, 2), End: day(3, 6), Group: "Design", Sequence: "Team A", Status: "Done" },
  { id: 2, Title: "Plans", Start: day(3, 9), End: day(3, 20), Group: "Design", Sequence: "Team A", Status: "Late" },
  { id: 3, Title: "Sketches", Start: day(3, 4), End: day(3, 12), Group: "Design", Sequence: "Team A", Status: null },
  { id: 4, Title: "Permit", Start: day(3, 16), End: day(4, 10), Group: "Permits", Sequence: "Office", Status: "Planned" },
  { id: 5, Title: "No dates", Start: null, End: null, Group: "Permits", Sequence: "Office", Status: null },
]

const doc = (rows: GristReplicaRow[] = ROWS): GristReplicaDocument => ({
  generatedAt: "1970-01-01T00:00:00.000Z",
  docName: "Renovation",
  mode: "schema+data",
  tables: {
    Table1: {
      columns: {
        Title: { type: "Text" },
        Start: { type: "Date" },
        End: { type: "Date" },
        Group: { type: "Text" },
        Sequence: { type: "Text" },
        Status: {
          type: "Choice",
          widgetOptions: {
            choices: ["Planned", "Done", "Late"],
            choiceOptions: { Done: { fillColor: "#16A34A", textColor: "#FFFFFF" }, Late: { fillColor: "#FDE68A" } },
          },
        },
      },
      rows,
    },
  },
})

const ALL = { Title: "Title", Start: "Start", End: "End", Group: "Group", Sequence: "Sequence", Status: "Status" }

function setup(mappings: Record<string, string> = ALL, rows?: GristReplicaRow[], widgetOptions?: Record<string, unknown>) {
  const result = renderWithGrist(<App />, {
    widget,
    emulator: { document: doc(rows), widgetInteraction: { access_level: "full" }, ...(widgetOptions ? { widgetOptions } : {}) },
  })
  result.emulator.setColumnMappings(mappings)
  return result
}

/** A task's bar on the timeline: a control named by its title, its dates and its status. */
const named = (title: string) => ({ name: new RegExp(`^${title}, `) })
const bar = (title: string) => screen.getByRole("button", named(title))
const findBar = (title: string) => screen.findByRole("button", named(title))
/** Where a bar is on the timeline, in pixels. */
const place = (title: string) => bar(title).closest<HTMLElement>("[style*=left]")!
/** The line of its row a bar is on, in pixels from the row's top. */
const line = (title: string) => place(title).parentElement!.style.top

const rowOf = (emulator: { state: { tables: Map<string, { rows: Record<string, unknown>[] }> } }, id: number) =>
  emulator.state.tables.get("Table1")!.rows.find((r) => r.id === id)
/** Where Survey's bar is on the timeline, in pixels. */
const left = () => parseInt(place("Survey").style.left)
/** Takes a bar, or its end, along: a week is 100 px on the Weeks scale. */
function hold(target: Element, from: number, to: number) {
  const move = (clientX: number) => fireEvent.mouseMove(document, { clientX, clientY: 10 })
  move(from)
  fireEvent.mouseDown(target, { button: 0, clientX: from, clientY: 10 })
  move(from + Math.sign(to - from) * 11)
  move(to)
  move(to)
}
const letGo = (at: number) => fireEvent.mouseUp(document, { clientX: at, clientY: 10 })
function drag(target: Element, from: number, to: number) {
  hold(target, from, to)
  letGo(to)
}

describe("Gantt chart", () => {
  it("AC-1 shows each dated row as a bar, under its group, on its sequence's row", async () => {
    setup(ALL, [...ROWS, { ...ROWS[3]!, id: 6, Title: "Visit", Status: ["C"] }])
    expect(await screen.findByText("Survey")).toBeInTheDocument()
    expect(screen.getByText("Design")).toBeInTheDocument()
    expect(screen.getByText("Permits")).toBeInTheDocument()
    expect(screen.getByText("Team A")).toBeInTheDocument()
    expect(screen.getByText("Office")).toBeInTheDocument()
    for (const name of ["Survey", "Plans", "Sketches", "Permit"]) expect(bar(name)).toBeInTheDocument()
    expect(bar("Survey")).toHaveAccessibleName("Survey, Mar 2, 2026 – Mar 6, 2026, Done")
    expect(bar("Visit")).toHaveAccessibleName("Visit, Mar 16, 2026 – Apr 10, 2026, CENSORED")
  })

  it("AC-2 gives each task a row of its own without a Sequence column", async () => {
    const noSequence: Record<string, string> = { ...ALL }
    delete noSequence.Sequence
    setup(noSequence)
    await screen.findAllByText("Survey")
    // The sidebar lists each task's row by the task's title.
    for (const name of ["Survey", "Plans", "Sketches", "Permit"]) expect(screen.getAllByText(name).length).toBeGreaterThanOrEqual(2)
  })

  it("AC-3 puts a sequence's tasks on one row, stacking those that overlap", async () => {
    // Sketches starts on Survey's last day: they share that day.
    setup(ALL, ROWS.map((row) => (row.id === 3 ? { ...row, Start: day(3, 6), End: day(3, 7) } : row)))
    await findBar("Survey")
    expect(screen.getAllByText("Team A")).toHaveLength(1)
    expect(line("Sketches")).not.toBe(line("Survey"))
    expect(line("Plans")).toBe(line("Survey"))
  })

  it("AC-5 writes the days a moved or resized bar covers to the row's Start and End, and the bar follows its row", async () => {
    const { emulator } = setup()
    await findBar("Survey")
    const row = () => rowOf(emulator, 1)!
    const before = left()
    // Moved a week's width to the right, on the Weeks scale.
    drag(bar("Survey"), 450, 550)
    await waitFor(() => expect(row()).toMatchObject({ Start: day(3, 9), End: day(3, 13) }))
    expect(left() - before).toBe(100)
    // An end dragged past the other stops there.
    drag(place("Survey").querySelector("[data-end=right]")!, 0, -1e6)
    await waitFor(() => expect(row()).toMatchObject({ Start: day(3, 9), End: day(3, 9) }))
    // Changed elsewhere: the bar goes there.
    act(() => void emulator.mutate.updateRow("Table1", 1, { Start: day(3, 2), End: day(3, 6) }))
    await waitFor(() => expect(left()).toBe(before))
  })

  it("AC-6 leaves out rows without dates, or that end before they start, and says how many", async () => {
    setup(ALL, [...ROWS, { ...ROWS[0]!, id: 6, Title: "Backwards", Start: day(3, 6), End: day(3, 2) }])
    expect(await screen.findByText("2 without usable dates")).toBeInTheDocument()
    expect(screen.queryByText("No dates")).not.toBeInTheDocument()
    expect(screen.queryByText("Backwards")).not.toBeInTheDocument()
  })

  it("AC-7 switches the timeline between days, weeks and months", async () => {
    setup()
    await screen.findByText("Survey")
    const pressed = () => ["Days", "Weeks", "Months"].filter((name) => screen.getByRole("button", { name }).getAttribute("aria-pressed") === "true")
    expect(pressed()).toEqual(["Weeks"])
    fireEvent.click(screen.getByRole("button", { name: "Months" }))
    expect(pressed()).toEqual(["Months"])
    fireEvent.click(screen.getByRole("button", { name: "Days" }))
    expect(pressed()).toEqual(["Days"])
    // One column a day, headed by the day's number and its weekday.
    expect(screen.getAllByText("15").length).toBeGreaterThan(0)
  })

  it("AC-16 opens on the task nearest to today, in a panel shown once mounted too", async () => {
    // Grist mounts a page's panels with no width on a phone, and nothing scrolls until they are shown.
    let width = 0
    const resized: ResizeObserverCallback[] = []
    vi.stubGlobal("ResizeObserver", class { constructor(callback: ResizeObserverCallback) { resized.push(callback) } observe() {} unobserve() {} disconnect() {} })
    vi.spyOn(Element.prototype, "clientWidth", "get").mockImplementation(() => width)
    const scroll = Object.getOwnPropertyDescriptor(Element.prototype, "scrollLeft")!.set!
    vi.spyOn(Element.prototype, "scrollLeft", "set").mockImplementation(function (this: Element, x) { if (width) scroll.call(this, x) })
    // No task today: the last one ended 20 days ago, the next starts in 60.
    const from = (days: number) => (Math.floor(Date.now() / 86_400_000) + days) * 86_400
    setup(ALL, [{ ...ROWS[0]!, Start: from(-30), End: from(-20) }, { ...ROWS[1]!, Start: from(60), End: from(70) }])
    await findBar("Survey")
    width = 900
    act(() => resized.forEach((callback) => callback([], {} as ResizeObserver)))
    // In view: past the list (300 px), before the right edge.
    const scrolled = document.querySelector(".gantt")!.scrollLeft
    expect(left()).toBeGreaterThan(scrolled)
    expect(left()).toBeLessThan(scrolled + 600)
  })

  it("AC-8 shows the error when Grist refuses the new dates, and the bar goes back", async () => {
    const { emulator } = setup()
    await findBar("Survey")
    const before = left()
    emulator.state.readOnly = true
    drag(bar("Survey"), 450, 550)
    expect(left() - before).toBe(100)
    expect(await screen.findByRole("alert")).toHaveTextContent(/did not save the new dates/)
    expect(left()).toBe(before)
    // Said until the person moves on. A click in the 50 ms after a drop is the drop's.
    await waitFor(() => {
      fireEvent.click(bar("Plans"))
      expect(screen.queryByRole("alert", { hidden: true })).toBeNull()
    })
  })

  it("AC-8 says nothing of a refused move once the same bar has been moved again, and saved", async () => {
    const { emulator } = setup()
    await findBar("Survey")
    // What a rule of the document does: not from March 9.
    const refuse = () => {
      throw new Error("Blocked by table update access rules")
    }
    Object.defineProperty(rowOf(emulator, 1)!, "Start", { enumerable: true, get: () => day(3, 2), set: refuse })
    drag(bar("Survey"), 450, 550)
    drag(bar("Survey"), 550, 650)
    await waitFor(() => expect(rowOf(emulator, 1)!.Start).toBe(day(3, 16)))
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("AC-8 follows the mouse alone while it holds a bar, and writes nothing over dates that someone changes meanwhile", async () => {
    const { emulator } = setup()
    await findBar("Survey")
    const before = left()
    hold(bar("Survey"), 450, 550)
    const theirs = { Start: day(3, 16), End: day(3, 20) }
    act(() => void emulator.mutate.updateRow("Table1", 1, { ...theirs, Title: "Survey, again" }))
    await findBar("Survey, again")
    expect(left() - before).toBe(100)
    letGo(550)
    await screen.findByRole("button", { name: "Keep mine" })
    expect(rowOf(emulator, 1)).toMatchObject(theirs)
    expect(left() - before).toBe(200)
  })

  it("AC-5 puts the bar back when a formula of the document puts its dates back", async () => {
    const { emulator } = setup()
    await findBar("Survey")
    const before = left()
    // What a trigger formula on each date does.
    const written = vi.fn()
    for (const name of ["Start", "End"]) {
      const kept = rowOf(emulator, 1)![name]
      Object.defineProperty(rowOf(emulator, 1)!, name, { enumerable: true, get: () => kept, set: written })
    }
    drag(bar("Survey"), 450, 550)
    expect(left() - before).toBe(100)
    await waitFor(() => expect(left()).toBe(before))
    expect(written.mock.calls).toEqual([[day(3, 9)], [day(3, 13)]])
  })

  it("AC-9 speaks French, timeline dates included", async () => {
    vi.stubGlobal("navigator", { ...navigator, languages: ["fr-FR"], language: "fr-FR" })
    setup()
    expect(await screen.findByRole("button", { name: "Ajouter à Table1" })).toBeInTheDocument()
    expect(screen.getByText("Durée")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Aujourd'hui" })).toBeInTheDocument()
    expect(bar("Survey")).toHaveAccessibleName("Survey, 2 mars 2026 – 6 mars 2026, Done")
    expect(screen.getAllByText("S15")).not.toHaveLength(0)
    const html = document.body.innerHTML
    expect(html).toMatch(/janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre/)
    expect(html).not.toMatch(/January|February|March|April|June|July|August|September|October|November|December/)
    expect(html).toMatch(/jours/)
  })

  it("AC-10 shows an HTML title as text", async () => {
    setup(ALL, [{ id: 1, Title: "<img src=x onerror=alert(1)>", Start: day(3, 2), End: day(3, 6), Group: "G", Sequence: "S", Status: null }])
    expect((await screen.findAllByText("<img src=x onerror=alert(1)>")).length).toBeGreaterThan(0)
    expect(document.querySelector("img")).toBeNull()
  })

  it("AC-22 names the table in its header, with the number of rows on the chart, and adds to it by its name", async () => {
    setup()
    await findBar("Survey")
    const header = within(document.querySelector("header")!)
    expect(header.getByRole("heading", { name: "Table1" })).toBeInTheDocument()
    expect(await header.findByText("4")).toBeInTheDocument()
    expect(screen.queryByText("Gantt chart")).not.toBeInTheDocument()
    // "Today" is the header's, right after the title.
    expect(header.getByRole("button", { name: "Today" })).toBeInTheDocument()
    fireEvent.click(header.getByRole("button", { name: "Add to Table1" }))
    expect(await screen.findByRole("dialog", { name: "New row" })).toBeInTheDocument()
  })

  it("AC-23 starts its two menus on the mapped columns, and regroups for the person who picks another, any column of the table", async () => {
    setup()
    await findBar("Survey")
    const [groupBy, rowBy] = [screen.getByRole("combobox", { name: "Group by" }), screen.getByRole("combobox", { name: "One row per" })]
    await waitFor(() => expect(groupBy).toHaveValue("Group"))
    expect(rowBy).toHaveValue("Sequence")
    // Its "none" is the title's column: a row for each.
    expect(within(rowBy).getByRole("option", { name: "Title" })).toHaveValue("")
    expect(within(rowBy).queryByRole("option", { name: "Start" })).not.toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Design" })).toBeInTheDocument()
    // A column the widget doesn't map to its groups: read from the table.
    fireEvent.change(groupBy, { target: { value: "Status" } })
    expect(await screen.findByRole("heading", { name: "Late" })).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Design" })).not.toBeInTheDocument()
    fireEvent.change(rowBy, { target: { value: "" } })
    await waitFor(() => expect(screen.getAllByText("Plans").length).toBeGreaterThanOrEqual(2))
    expect(screen.queryByText("Team A")).not.toBeInTheDocument()
    fireEvent.change(groupBy, { target: { value: "" } })
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Late" })).not.toBeInTheDocument())
    for (const name of ["Survey", "Plans", "Sketches", "Permit"]) expect(bar(name)).toBeInTheDocument()
  })

  it("AC-23 starts on the columns set in the widget's options, before those mapped", async () => {
    setup(ALL, ROWS, { groupBy: "Sequence", rowBy: "" })
    await findBar("Survey")
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Group by" })).toHaveValue("Sequence"))
    expect(await screen.findByRole("heading", { name: "Team A" })).toBeInTheDocument()
    expect(screen.getByRole("combobox", { name: "One row per" })).toHaveValue("")
  })

  it("AC-24 writes each bar's first and last day where the settings say: under its name in a taller bar, after the bar, or nowhere", async () => {
    const height = () => bar("Survey").parentElement!.style.height
    const first = setup()
    await findBar("Survey")
    expect(screen.queryByText("Mar 2 → Mar 6")).not.toBeInTheDocument()
    const flat = height()
    first.unmount()
    const below = setup(ALL, ROWS, { dates: "below" })
    // Under the name, with it: in the bar, or after it where the bar is too short for either.
    expect((await screen.findByText("Mar 2 → Mar 6")).previousElementSibling).toHaveTextContent("Survey")
    expect(Number.parseInt(height())).toBeGreaterThan(Number.parseInt(flat))
    below.unmount()
    setup(ALL, ROWS, { dates: "after" })
    const days = await screen.findByText("Mar 2 → Mar 6")
    // After the bar, on the name's line when it is there too; the rows are as tall as without dates.
    expect(days.closest("div")).toHaveClass("left-full")
    expect(height()).toBe(flat)
    expect(settings.read({ dates: "inside" }).dates).toBe("none")
  })

  it("AC-20 searches and filters on the table's columns the widget doesn't map, read from the table", async () => {
    const document = doc(ROWS.map((row, i) => ({ ...row, Owner: i % 2 ? "Ben" : "Ana" })))
    document.tables.Table1!.columns!.Owner = { type: "Choice", widgetOptions: { choices: ["Ana", "Ben"] } }
    const { emulator } = renderWithGrist(<App />, { widget, emulator: { document, widgetInteraction: { access_level: "full" } } })
    emulator.setColumnMappings(ALL)
    await findBar("Survey")
    const filterBy = screen.getByRole("combobox", { name: "Filter by" })
    await waitFor(() => expect(within(filterBy).getByRole("option", { name: "Owner" })).toBeInTheDocument())
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "ben" } })
    await waitFor(() => expect(screen.queryByRole("button", named("Survey"))).not.toBeInTheDocument())
    expect(bar("Plans")).toBeInTheDocument()
    expect(bar("Permit")).toBeInTheDocument()
  })

  it("AC-25 closes the list of rows from the header's first button: the groups' names stay, on the timeline, and the person finds it closed again", async () => {
    const first = setup()
    await findBar("Survey")
    // A bar says under the mouse that it opens.
    expect(bar("Survey")).toHaveClass("cursor-pointer")
    const close = within(document.querySelector("header")!).getByRole("button", { name: "Close the list of rows" })
    expect(close).toHaveAttribute("aria-expanded", "true")
    fireEvent.click(close)
    expect(screen.queryByRole("group", { name: "Group by" })).not.toBeInTheDocument()
    expect(document.querySelector('[data-roadmap-ui="gantt-sidebar"]')).toBeNull()
    expect(screen.getByText("Design")).toBeInTheDocument()
    expect(screen.queryByText("Team A")).not.toBeInTheDocument()
    for (const name of ["Survey", "Plans", "Sketches", "Permit"]) expect(bar(name)).toBeInTheDocument()
    first.unmount()
    setup()
    await findBar("Survey")
    const open = screen.getByRole("button", { name: "Open the list of rows" })
    expect(document.querySelector('[data-roadmap-ui="gantt-sidebar"]')).toBeNull()
    fireEvent.click(open)
    expect(screen.getByRole("group", { name: "Group by" })).toBeInTheDocument()
    expect(screen.getByText("Team A")).toBeInTheDocument()
  })

  it("AC-11 says when no task has dates", async () => {
    setup(ALL, [{ id: 1, Title: "Undated", Start: null, End: null, Group: "G", Sequence: "S", Status: null }])
    expect(await screen.findByText(/Nothing to show from Table1/)).toBeInTheDocument()
  })

  it("AC-12 puts every task on the chart, and draws only the rows in view", async () => {
    const many = Array.from({ length: 200 }, (_, i) => ({ id: i + 1, Title: `Task ${i + 1}`, Start: day(3, 2), End: day(3, 6), Group: "G", Sequence: `S${i + 1}`, Status: null }))
    setup(ALL, many)
    expect(await screen.findByText("200")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /more/ })).not.toBeInTheDocument()
    // The first rows are drawn, the last ones aren't until the chart is scrolled to them.
    expect(screen.getAllByText("S1")).not.toHaveLength(0)
    expect(screen.queryByText("S200")).not.toBeInTheDocument()
    const chart = document.querySelector<HTMLElement>(".gantt")!
    Object.defineProperty(chart, "clientHeight", { configurable: true, value: 600 })
    chart.scrollTop = 200 * 36
    fireEvent.scroll(chart)
    expect(await screen.findAllByText("S200")).not.toHaveLength(0)
    expect(screen.queryByText("S1")).not.toBeInTheDocument()
    // The sidebar and the timeline draw the same rows, so they stay side by side.
    const sidebar = document.querySelector('[data-roadmap-ui="gantt-sidebar"]')!
    const keys = (inSidebar: boolean) =>
      [...document.querySelectorAll("[data-gantt-row]")].filter((e) => sidebar.contains(e) === inSidebar).map((e) => e.getAttribute("data-gantt-row"))
    expect(keys(true)).toEqual(keys(false))
    expect(keys(true).at(-1)).toMatch(/:S200$/)
  })

  it("AC-12 sizes the chart's row to its content, at least, so Firefox draws the timeline below the view", async () => {
    setup(ALL)
    await screen.findByText("Survey")
    // An implicit `auto` row stops at the view's height in Firefox: the timeline below stayed grey.
    expect(document.querySelector<HTMLElement>(".gantt")!.style.gridTemplateRows).toBe("minmax(max-content, auto)")
  })
})

describe("AC-13 the default scale, set in the Settings view", () => {
  const pressed = () => ["Days", "Weeks", "Months"].filter((name) => screen.getByRole("button", { name }).getAttribute("aria-pressed") === "true")
  const reminder = () => screen.queryByText(/click Save at the top of this section/)
  // As Grist mounts it: the SDK draws the Settings view around the widget's fields.
  function mount(widgetOptions?: Record<string, unknown>, readOnly = false) {
    const result = renderWithGrist(<GristWidgetApp App={App} options={widget.options} Settings={Settings} />, {
      readOnly,
      emulator: { document: doc(), widgetInteraction: { access_level: "full" }, ...(widgetOptions ? { widgetOptions } : {}) },
    })
    result.emulator.setColumnMappings(ALL)
    return result
  }

  it("AC-13 opens on the scale the widget options hold, weeks when unset or unknown", async () => {
    setup(ALL, undefined, { defaultScale: "monthly" })
    await screen.findByText("Survey")
    await waitFor(() => expect(pressed()).toEqual(["Months"]))
    expect(settings.read(null).defaultScale).toBe("weekly")
    expect(settings.read({ defaultScale: "hourly" }).defaultScale).toBe("weekly")
    expect(settings.read({ defaultScale: "daily" }).defaultScale).toBe("daily")
  })

  it("AC-23 the Settings view sets the columns the menus start on: the mapped ones until then, any text, choice or reference, or none", async () => {
    const { emulator } = mount()
    await screen.findByText("Survey")
    fireEvent.click(screen.getByRole("button", { name: "Settings" }))
    const view = within(await screen.findByRole("dialog", { name: "Settings" }))
    const groupBy = view.getByLabelText("Group by")
    await waitFor(() => expect(groupBy).toHaveValue("Group"))
    expect(within(groupBy).getAllByRole("option").map((one) => one.textContent).sort()).toEqual(["Group", "None", "Sequence", "Status", "Title"])
    fireEvent.change(groupBy, { target: { value: "Status" } })
    await waitFor(() => expect(emulator.state.widgetOptions).toMatchObject({ groupBy: "Status" }))
    fireEvent.change(view.getByLabelText("One row per"), { target: { value: "" } })
    await waitFor(() => expect(emulator.state.widgetOptions).toMatchObject({ groupBy: "Status", rowBy: "" }))
  })

  /** Each task has an owner, a reference that shows a person's name in Grist; a person also has a day they began, written the French way. */
  const owned = () => {
    // With what Grist keeps of the row a reference points to, for its column to show.
    const document = doc(ROWS.map((row) => ({ ...row, Owner: row.id < 4 ? 1 : 2, gristHelper_Display: row.id < 4 ? "Ana" : "Bea" })))
    Object.assign(document.tables.Table1!.columns!, {
      Owner: { type: "Ref:People", label: "Owner", visibleColRef: 90, displayColRef: 95 },
      gristHelper_Display: { type: "Any", colRef: 95, isFormula: true, formula: "$Owner.Name" },
    })
    document.tables.People = {
      columns: { Name: { type: "Text", label: "Name", colRef: 90 }, Since: { type: "Date", label: "Since", colRef: 91, widgetOptions: { dateFormat: "DD/MM/YYYY" } } },
      rows: [
        { id: 1, Name: "Ana", Since: day(1, 5) },
        { id: 2, Name: "Bea", Since: day(2, 9) },
      ],
    }
    return document
  }
  const mountOwned = (widgetOptions: Record<string, unknown>) => {
    const result = renderWithGrist(<GristWidgetApp App={App} options={widget.options} Settings={Settings} />, { emulator: { document: owned(), widgetInteraction: { access_level: "full" }, widgetOptions } })
    result.emulator.setColumnMappings(ALL)
    return result
  }

  it("AC-25 a reference shows what its column shows in Grist, until the settings name another column of its table, written as that column writes it", async () => {
    const first = mountOwned({ groupBy: "Owner" })
    expect(await screen.findByRole("heading", { name: "Ana" })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Bea" })).toBeInTheDocument()
    first.unmount()
    mountOwned({ groupBy: "Owner", refShows: { Owner: "Since" } })
    expect(await screen.findByRole("heading", { name: "05/01/2026" })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "09/02/2026" })).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Ana" })).not.toBeInTheDocument()
  })

  it("AC-25 the Settings view has a line per reference of the table, on its column's choice in Grist until another is picked", async () => {
    const { emulator } = mountOwned({ groupBy: "Owner" })
    await screen.findByRole("heading", { name: "Ana" })
    fireEvent.click(screen.getByRole("button", { name: "Settings" }))
    const view = within(await screen.findByRole("dialog", { name: "Settings" }))
    const owner = await view.findByLabelText("Owner")
    await waitFor(() => expect(within(owner).getAllByRole("option").map((one) => one.textContent)).toEqual(["As in Grist (Name)", "Since"]))
    expect(owner).toHaveValue("")
    fireEvent.change(owner, { target: { value: "Since" } })
    await waitFor(() => expect(emulator.state.widgetOptions).toMatchObject({ refShows: { Owner: "Since" } }))
    fireEvent.click(await view.findByRole("button", { name: "Owner: back to the default" }))
    await waitFor(() => expect(emulator.state.widgetOptions?.refShows).toBeUndefined())
  })

  it("AC-13 the settings icon opens the Settings view; a choice applies at once, and it says to click Save", async () => {
    const { emulator } = mount()
    await screen.findByText("Survey")
    fireEvent.click(screen.getByRole("button", { name: "Settings" }))
    await screen.findByRole("dialog", { name: "Settings" })
    expect(screen.queryByRole("button", { name: /apply|^save$|cancel/i })).not.toBeInTheDocument()
    expect(reminder()).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText("Default scale"), { target: { value: "daily" } })
    await waitFor(() => expect(emulator.state.widgetOptions).toMatchObject({ defaultScale: "daily" }))
    expect(await screen.findByText(/click Save at the top of this section/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: /Back to widget/ }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    await waitFor(() => expect(pressed()).toEqual(["Days"]))
  })

  it("AC-13 Grist's \"Open configuration\" opens the same view", async () => {
    const { emulator } = mount()
    await screen.findByText("Survey")
    expect(emulator.state.configuration?.hasCustomOptions).toBe(true)
    await emulator.openConfiguration()
    expect(await screen.findByRole("dialog", { name: "Settings" })).toBeInTheDocument()
  })

  it("AC-13 the reminder goes with Grist's Revert, and with the view", async () => {
    const { emulator } = mount({ defaultScale: "weekly", __version: 1 })
    await screen.findByText("Survey")
    fireEvent.click(screen.getByRole("button", { name: "Settings" }))
    fireEvent.change(await screen.findByLabelText("Default scale"), { target: { value: "monthly" } })
    await screen.findByText(/click Save at the top of this section/)
    await emulator.setOptions({ defaultScale: "weekly", __version: 1 })
    await waitFor(() => expect(reminder()).not.toBeInTheDocument())
    fireEvent.change(screen.getByLabelText("Default scale"), { target: { value: "daily" } })
    await screen.findByText(/click Save at the top of this section/)
    fireEvent.keyDown(screen.getByLabelText("Default scale"), { key: "Escape" })
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    fireEvent.click(screen.getByRole("button", { name: "Settings" }))
    await screen.findByRole("dialog", { name: "Settings" })
    expect(reminder()).not.toBeInTheDocument()
  })

  it("AC-13 the scale buttons change the view only: nothing is saved", async () => {
    const { emulator } = setup()
    await screen.findByText("Survey")
    fireEvent.click(screen.getByRole("button", { name: "Days" }))
    expect(emulator.state.widgetOptions?.defaultScale).toBeUndefined()
  })

  it("AC-13 a read-only document shows no settings icon", async () => {
    renderWithGrist(<App />, { widget, readOnly: true, emulator: { document: doc(), widgetInteraction: { access_level: "full" } } }).emulator.setColumnMappings(ALL)
    await screen.findByText("Survey")
    expect(screen.queryByRole("button", { name: "Settings" })).not.toBeInTheDocument()
  })
})

describe("AC-14, AC-15 a task's row in the side panel, its fields set in the settings", () => {
  it("AC-14 opens a task's row from its bar, with a click or Enter, every column edited by its type", async () => {
    setup()
    fireEvent.click(await findBar("Survey"))
    const panel = within(await screen.findByRole("dialog", { name: "Survey" }))
    await waitFor(() => expect(panel.getByLabelText("Title")).toHaveValue("Survey"))
    expect(panel.getByLabelText("Start")).toHaveAttribute("type", "date")
    expect(panel.getByLabelText("Start")).toHaveValue("2026-03-02")
    expect(panel.getByLabelText("Status")).toHaveValue("Done")
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" })
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    fireEvent.keyDown(bar("Plans"), { key: "Enter" })
    expect(await screen.findByRole("dialog", { name: "Plans" })).toBeInTheDocument()
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" })
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    fireEvent.keyDown(bar("Permit"), { key: " " })
    expect(await screen.findByRole("dialog", { name: "Permit" })).toBeInTheDocument()
  })

  it("AC-14 shows a column added in Grist, and keeps what is typed when its task leaves the chart", async () => {
    const { emulator } = setup()
    await findBar("Survey")
    // A column added in Grist after the chart opened: the next panel opened has it.
    act(() => {
      emulator.apply([["AddColumn", "Table1", "Notes", { type: "Text" }]])
    })
    fireEvent.click(bar("Survey"))
    const panel = within(await screen.findByRole("dialog", { name: "Survey" }))
    await waitFor(() => expect(panel.getByLabelText("Notes")).toBeInTheDocument())
    fireEvent.change(panel.getByLabelText("Notes"), { target: { value: "With the surveyor" } })
    act(() => emulator.mutate.updateRow("Table1", 1, { Start: null }))
    await waitFor(() => expect(screen.queryByRole("button", { ...named("Survey"), hidden: true })).toBeNull())
    expect(screen.getByRole("dialog", { name: "Survey" })).toBeInTheDocument()
    fireEvent.click(panel.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(emulator.state.tables.get("Table1")!.rows.find((r) => r.id === 1)!.Notes).toBe("With the surveyor"))
  })

  it("AC-14 saves the cells changed, and only them; a drag doesn't open the panel", async () => {
    const { emulator } = setup()
    const handle = await findBar("Survey")
    // A drag (past dnd-kit's 10 px), then the click its release makes: no panel.
    fireEvent.mouseDown(handle, { button: 0, clientX: 10, clientY: 10 })
    fireEvent.mouseMove(document, { clientX: 40, clientY: 10 })
    await waitFor(() => expect(handle).toHaveAttribute("aria-pressed", "true"))
    fireEvent.mouseUp(document, { clientX: 40, clientY: 10 })
    fireEvent.click(handle)
    expect(screen.queryByRole("dialog")).toBeNull()
    // Nor when Escape ended the drag, and the release comes a moment later.
    fireEvent.mouseDown(handle, { button: 0, clientX: 10, clientY: 10 })
    fireEvent.mouseMove(document, { clientX: 40, clientY: 10 })
    await waitFor(() => expect(handle).toHaveAttribute("aria-pressed", "true"))
    fireEvent.keyDown(document, { code: "Escape" })
    await new Promise((resolve) => setTimeout(resolve, 150))
    fireEvent.click(handle)
    expect(screen.queryByRole("dialog")).toBeNull()
    // A click opens it, a press that moved a little too.
    fireEvent.mouseDown(handle, { button: 0, clientX: 10, clientY: 10 })
    fireEvent.mouseMove(document, { clientX: 17, clientY: 10 })
    fireEvent.mouseUp(document, { clientX: 17, clientY: 10 })
    fireEvent.click(handle)
    const panel = within(await screen.findByRole("dialog", { name: "Survey" }))
    await waitFor(() => expect(panel.getByLabelText("Sequence")).toHaveValue("Team A"))
    fireEvent.change(panel.getByLabelText("Sequence"), { target: { value: "Team B" } })
    fireEvent.click(panel.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(rowOf(emulator, 1)!.Sequence).toBe("Team B"))
    expect(rowOf(emulator, 1)).toMatchObject({ Title: "Survey", Start: day(3, 2), End: day(3, 6), Group: "Design", Status: "Done" })
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  })

  it("AC-14 asks before deleting a task, then removes its row", async () => {
    const { emulator } = setup()
    fireEvent.click(await findBar("Plans"))
    const panel = within(await screen.findByRole("dialog", { name: "Plans" }))
    fireEvent.click(panel.getByRole("button", { name: "Delete" }))
    expect(rowOf(emulator, 2)).toBeDefined()
    fireEvent.click(panel.getByRole("button", { name: "Delete the row" }))
    await waitFor(() => expect(rowOf(emulator, 2)).toBeUndefined())
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(await screen.findByText(/^Deleted: Plans\./)).toBeInTheDocument()
  })

  it("AC-14 shows the panel without letting a read-only document change", async () => {
    renderWithGrist(<App />, { widget, readOnly: true, emulator: { document: doc(), widgetInteraction: { access_level: "full" } } }).emulator.setColumnMappings(ALL)
    fireEvent.click(await findBar("Survey"))
    const panel = within(await screen.findByRole("dialog", { name: "Survey" }))
    await waitFor(() => expect(panel.getByLabelText("Title")).toBeDisabled())
    expect(panel.queryByRole("button", { name: "Save" })).toBeNull()
    expect(panel.queryByRole("button", { name: "Delete" })).toBeNull()
  })

  it("AC-15 shows the task form's fields in the settings' order, without the hidden ones", async () => {
    const { emulator } = setup()
    await act(() => emulator.setOptions({ formOrder: ["Status", "Title", "Start", "End"], formHidden: ["Group", "Sequence"] }))
    fireEvent.click(await findBar("Survey"))
    const panel = within(await screen.findByRole("dialog", { name: "Survey" }))
    await waitFor(() => expect(panel.getByLabelText("Title")).toHaveValue("Survey"))
    const labels = [...panel.getAllByText(/^(Title|Start|End|Group|Sequence|Status)$/)].map((el) => el.textContent)
    expect(labels).toEqual(["Status", "Title", "Start", "End"])
  })
})

it("AC-volume renders 5,000 rows within the DOM budget", () => expectVolume(<App />, widget, demo), VOLUME_TIMEOUT_MS)

it("AC-volume holds with a distinct group and row for every task", () => expectVolume(<App />, widget, demo, { unique: ["Group", "Team"] }), VOLUME_TIMEOUT_MS)

it("AC-volume holds with 1,000 tasks one after another on one row", async () => {
  // One team's tasks over years, none overlapping: one sub-row, spread along the timeline.
  const rows = Array.from({ length: 1000 }, (_, i) => ({ id: i + 1, Title: `Task ${i + 1}`, Start: day(1, 1) + i * 86_400, End: day(1, 1) + i * 86_400, Group: "G", Sequence: "Team", Status: null }))
  setup(ALL, rows)
  expect(await screen.findByText("1,000")).toBeInTheDocument()
  // As in a browser: the chart is 1,000 px wide, scrolled somewhere along the timeline.
  const chart = document.querySelector<HTMLElement>(".gantt")!
  Object.defineProperty(chart, "clientWidth", { configurable: true, value: 1000 })
  Object.defineProperty(chart, "clientHeight", { configurable: true, value: 600 })
  chart.scrollLeft = 10_000
  fireEvent.scroll(chart)
  await waitFor(() => expect(document.body.getElementsByTagName("*").length).toBeLessThanOrEqual(VOLUME_NODES))
  // Bars are drawn around the view, not along the whole timeline.
  expect(screen.queryByText("Task 1")).not.toBeInTheDocument()
  expect(screen.queryByText("Task 1000")).not.toBeInTheDocument()
}, VOLUME_TIMEOUT_MS)

it("AC-volume holds on the day scale", () => expectVolume(<App />, widget, demo, { widgetOptions: { defaultScale: "daily" } }), VOLUME_TIMEOUT_MS)

it("AC-19 proposes its columns, over the chart they make on the table's rows, and writes nothing", async () => {
  const date = { type: "Date" }
  const document: GristReplicaDocument = {
    ...doc(),
    tables: {
      Travaux: {
        columns: { Fin_prevue: date, Saisi_le: date, Debut: date, Objet: { type: "Text" }, Group: { type: "Text" } },
        rows: [
          { id: 1, Fin_prevue: day(3, 6), Saisi_le: day(1, 5), Debut: day(3, 2), Objet: "Trottoir rue Pasteur", Group: "Voirie" },
          { id: 2, Fin_prevue: day(3, 20), Saisi_le: day(1, 5), Debut: day(3, 9), Objet: "Fuite au gymnase", Group: "Sports" },
        ],
      },
    },
  }
  const { emulator } = renderWithGrist(<GristWidgetApp App={App} FirstScreen={FirstScreen} {...widget} />, { emulator: { document } })
  expect(await screen.findByLabelText("Title")).toHaveValue("Objet")
  expect(screen.getByLabelText("Start")).toHaveValue("Debut")
  expect(screen.getByLabelText("End")).toHaveValue("Fin_prevue")
  expect(screen.getAllByText("Fuite au gymnase")).not.toHaveLength(0)
  // The table's own "Group" isn't the chart's before someone maps it.
  expect(screen.queryByText("Sports")).not.toBeInTheDocument()
  expect(actionsOf(emulator)).toEqual([])
})

it("AC-20 makes the chart of the rows a search and a filter let through, and remembers them in the person's browser", async () => {
  localStorage.clear()
  const { emulator, unmount } = setup()
  await findBar("Survey")
  // Whatever its case; in any column: "Office" is Permit's sequence.
  fireEvent.change(screen.getByRole("searchbox", { name: "Search" }), { target: { value: "OFFICE" } })
  expect(bar("Permit")).toBeInTheDocument()
  expect(screen.queryByRole("button", named("Survey"))).not.toBeInTheDocument()
  expect(screen.getByText(/^2 of 5/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: "Show all" }))
  expect(bar("Survey")).toBeInTheDocument()

  // Only a Choice can filter; its values are buttons.
  fireEvent.change(screen.getByRole("combobox", { name: "Filter by" }), { target: { value: "Status" } })
  fireEvent.click(screen.getByRole("button", { name: "Late", pressed: false }))
  expect(bar("Plans")).toBeInTheDocument()
  expect(screen.queryByRole("button", named("Survey"))).not.toBeInTheDocument()

  // Kept for this person, not in the widget's options.
  expect(JSON.stringify(emulator.state.widgetOptions ?? {})).not.toMatch(/Late/)
  unmount()
  setup()
  await findBar("Plans")
  expect(screen.getByRole("button", { name: "Late", pressed: true })).toBeInTheDocument()
  expect(screen.queryByRole("button", named("Survey"))).not.toBeInTheDocument()
  localStorage.clear()
})

it("AC-21 draws the chart for one slide: the rows with a task in its days, overlapping tasks one under another, and how many more rows", async () => {
  // Team A's three tasks overlap on two lines; then a row a task, past what a slide holds.
  const more = Array.from({ length: 16 }, (_, i) => ({ id: 10 + i, Title: `Task ${i}`, Start: day(3, 2), End: day(3, 6), Group: "Works", Sequence: `Row ${i}`, Status: null }))
  setup(ALL, [...ROWS, ...more])
  fireEvent.click(await screen.findByRole("button", { name: "Image" }))
  const slide = document.querySelector<HTMLElement>("[data-slide]")!
  // The chart's own calendar, still, drawn as small as it stays readable (0.6) to hold more of its 22 lines:
  // 19 here, Design, Team A's two, Permits, Office, Works, then thirteen of its sixteen rows.
  expect(slide.querySelector("[data-slide-scale]")).toHaveAttribute("data-slide-scale", "0.6")
  expect(slide.querySelector("[data-gantt-still]")).not.toBeNull()
  expect(slide.querySelectorAll('[data-roadmap-ui="gantt-sidebar"] [data-gantt-row^="sequence:"]')).toHaveLength(15)
  expect(within(slide).getByText("Row 12")).toBeInTheDocument()
  expect(within(slide).queryByText("Row 13")).toBeNull()
  expect(within(slide).getByText("+ 3 more")).toBeInTheDocument()
  // The dialog's choices: a task's name in its bar, with its days.
  fireEvent.change(screen.getByRole("combobox", { name: "Names" }), { target: { value: "inside" } })
  // The dates start as the chart has them: nowhere. Under the names, a slide holds fewer lines.
  const dates = screen.getByRole("combobox", { name: "Start and end dates on the bars" })
  expect(dates).toHaveValue("none")
  fireEvent.change(dates, { target: { value: "below" } })
  expect(within(slide).getByText("Task 0").parentElement).toHaveTextContent("Task 0Mar 2 → Mar 6")
  expect(within(slide).queryByText("Row 8")).toBeNull()
  // The statuses of the bars drawn, each once, until the legend is taken off.
  const legend = () => [...slide.querySelectorAll("[data-slide-legend] li")].map((li) => li.textContent)
  expect(legend()).toEqual(["Done", "Late", "Planned"])
  fireEvent.click(screen.getByRole("switch", { name: "Show the colours' legend" }))
  expect(legend()).toEqual([])
})

it("AC-21 the slide is of the chart as it is: the rows the search lets through", async () => {
  localStorage.clear()
  setup()
  await findBar("Survey")
  fireEvent.change(screen.getByRole("searchbox", { name: "Search" }), { target: { value: "OFFICE" } })
  fireEvent.click(screen.getByRole("button", { name: "Image" }))
  const sidebar = within(document.querySelector<HTMLElement>('[data-slide] [data-roadmap-ui="gantt-sidebar"]')!)
  expect(sidebar.getByText("Office")).toBeInTheDocument()
  expect(sidebar.queryByText("Team A")).toBeNull()
  localStorage.clear()
})
