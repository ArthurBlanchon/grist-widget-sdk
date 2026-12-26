import "@testing-library/jest-dom/vitest"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { act, actionsOf, cleanup, fireEvent, installJsdomStubs, renderWithGrist, screen, waitFor, within, expectVolume, VOLUME_TIMEOUT_MS } from "grist-widget-sdk/emulator/testing"
import { readGristCell, type GristReplicaDocument, type GristReplicaRow } from "grist-widget-sdk"

import App, { widget } from "./App"
import { findGroups } from "./match"
import { demo } from "./demo"
import { columnReport, planMerge } from "./merge"

beforeAll(installJsdomStubs)

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const PEOPLE: GristReplicaRow[] = [
  { id: 1, Name: "Zoé Martin", Email: "zoe@example.org", City: "", Manager: 0, Score: 3, Initial: "Z" },
  { id: 2, Name: "zoe  martin.", Email: "", City: "Lyon", Manager: 0, Score: 4, Initial: "z" },
  { id: 3, Name: "Ana Lopez", Email: "ana@example.org", City: "Lille", Manager: 2, Score: 1, Initial: "A" },
  { id: 4, Name: "", Email: "", City: "Nantes", Manager: 0, Score: 2, Initial: "" },
  { id: 5, Name: "", Email: "", City: "Brest", Manager: 0, Score: 2, Initial: "" },
  { id: 6, Name: "Ana Lopes", Email: "", City: "", Manager: 0, Score: 1, Initial: "A" },
]

const doc = (people = PEOPLE, orders?: GristReplicaRow[]): GristReplicaDocument => ({
  generatedAt: "1970-01-01T00:00:00.000Z",
  docName: "Contacts",
  mode: "schema+data",
  selection: { tableId: "People" },
  tables: {
    People: {
      columns: {
        Name: { type: "Text", label: "Name" },
        Email: { type: "Text", label: "Email" },
        City: { type: "Text", label: "City" },
        Manager: { type: "Ref:People", label: "Manager" },
        Score: { type: "Numeric", label: "Score" },
        Initial: { type: "Text", label: "Initial", isFormula: true, formula: "$Name[:1]" },
      },
      rows: people,
    },
    Orders: {
      columns: {
        Buyer: { type: "Ref:People", label: "Buyer" },
        Team: { type: "RefList:People", label: "Team" },
      },
      rows: orders ?? [
        { id: 1, Buyer: 2, Team: ["L", 1, 2] },
        { id: 2, Buyer: 3, Team: ["L", 2, 3] },
        { id: 3, Buyer: 1, Team: null },
      ],
    },
  },
})

/** The alert the SDK shows above the widget. */
const Alert = () => <p>{widget.useGrist().actionError}</p>

function setup(keys: string[] = ["Name"], people?: GristReplicaRow[], orders?: GristReplicaRow[]) {
  const result = renderWithGrist(<><Alert /><App /></>, { widget, emulator: { document: doc(people, orders), widgetInteraction: { access_level: "full" } } })
  result.emulator.setColumnMappings({ Keys: keys })
  return result
}

const table = (emulator: ReturnType<typeof setup>["emulator"], id: string) => emulator.state.tables.get(id)!.rows as Record<string, unknown>[]
const groupOf = (n: number) => screen.getByRole("group", { name: `Group ${n}` }).closest("li") as HTMLElement

describe("Duplicate finder", () => {
  it("AC-1 groups rows equal once case, accents, spaces and punctuation are set aside; blank keys never", async () => {
    setup()
    expect(await screen.findByText("1 group of duplicates among the 6 rows this section shows.")).toBeInTheDocument()
    const rows = within(groupOf(1)).getAllByRole("radio")
    expect(rows.map((r) => r.getAttribute("aria-label"))).toEqual(["Keep Row 1", "Keep Row 2"])
  })

  it("AC-1 takes two cells for the same by what they say: a hidden one, or an error, is the same as no other", () => {
    const same = (a: unknown, b: unknown, type: string) =>
      findGroups([a, b].map((raw, i) => ({ id: i + 1, cells: { Key: readGristCell(raw, type) } })), ["Key"], "exact").length === 1
    expect(same(["L", "L", "M"], ["L", "L", "m."], "ChoiceList")).toBe(true)
    expect(same(["L", "L", "M"], ["L", "M"], "ChoiceList")).toBe(false)
    expect(same("n/a", "N/A", "Numeric")).toBe(true)
    expect(same(50, -50, "Numeric")).toBe(false)
    expect(same(1770000000.1, 1770000000.2, "DateTime:UTC")).toBe(false)
    expect(same(["C"], ["C"], "Text")).toBe(false)
    expect(same(["E", "KeyError"], ["E", "KeyError"], "Any")).toBe(false)
    // Two rows of People, before Grist says what their column shows.
    const reads = [3, 4].map((value, i) => ({ id: i + 1, cells: { Key: { kind: "ref", value, table: "People", shown: { kind: "pending" } } as const } }))
    expect(findGroups(reads, ["Key"], "exact")).toEqual([])
  })

  it("AC-2 groups keys that differ by a typo in approximate mode", async () => {
    setup()
    await screen.findByText(/1 group of duplicates/)
    fireEvent.change(screen.getByLabelText("Matching"), { target: { value: "close" } })
    expect(await screen.findByText(/2 groups/)).toBeInTheDocument()
    expect(within(groupOf(2)).getAllByRole("radio").map((r) => r.getAttribute("aria-label"))).toEqual(["Keep Row 3", "Keep Row 6"])
    // A typo at the start is found too, through the reversed key.
    const rows = ["Kristina Olsen", "Cristina Olsen", "Someone Else"].map((name, i) => ({ id: i + 1, cells: { Name: readGristCell(name) } }))
    expect(findGroups(rows, ["Name"], "close").map((g) => g.map((r) => r.id))).toEqual([[1, 2]])
    expect(findGroups(rows, ["Name"], "exact")).toEqual([])
  })

  it.each([
    ["an invoice and its credit note", "Numeric", 1000, -1000],
    ["two days", "Date", 1770076800, 1770163200],
    ["two people whose names aren't read", "Ref:People", 4, 5],
  ])("AC-2 allows typos in words only, not in %s", (_, type, a, b) => {
    const row = (id: number, name: string, value: number) => ({ id, cells: { Client: readGristCell(name), Other: readGristCell(value, type) } })
    const rows = [row(1, "Acme Industries", a), row(2, "ACME Industrie", b), row(3, "Acme Industry", a)]
    expect(findGroups(rows, ["Client", "Other"], "close").map((g) => g.map((r) => r.id))).toEqual([[1, 3]])
  })

  it("AC-3 keeps the row with the most filled cells, and another can be chosen", async () => {
    setup()
    await screen.findByText(/1 group of duplicates/)
    // Row 1 and row 2 fill as many cells; row 3 of the close group has more than row 6.
    fireEvent.change(screen.getByLabelText("Matching"), { target: { value: "close" } })
    await screen.findByText(/2 groups/)
    expect(within(groupOf(2)).getByRole("radio", { name: "Keep Row 3" })).toBeChecked()
    fireEvent.click(within(groupOf(2)).getByRole("radio", { name: "Keep Row 6" }))
    expect(within(groupOf(2)).getByRole("radio", { name: "Keep Row 6" })).toBeChecked()
    cleanup()

    // The cells that count are the whole row's, not only the keys Grist sends a mapped widget; a reference to no row is blank.
    setup(["Name"], [
      { id: 1, Name: "Ana", Email: "", City: "", Manager: 0, Score: 2, Initial: "A" },
      { id: 2, Name: "Ana", Email: "", City: "", Manager: 3, Score: 2, Initial: "A" },
    ])
    await screen.findByText(/1 group of duplicates/)
    await waitFor(() => expect(within(groupOf(1)).getByRole("radio", { name: "Keep Row 2" })).toBeChecked())
  })

  it("AC-4 says what a merge does before making it; Cancel changes nothing", async () => {
    const { emulator } = setup()
    await screen.findByText(/1 group of duplicates/)
    fireEvent.click(within(groupOf(1)).getByRole("button", { name: "Merge…" }))
    const dialog = await screen.findByRole("alertdialog")
    expect(dialog).toHaveTextContent("Keep row 1 and delete row 2?")
    expect(dialog).toHaveTextContent("1 blank cell of row 1 is filled from them.")
    expect(dialog).toHaveTextContent("1 reference in People moves to row 1.")
    expect(dialog).toHaveTextContent("3 references in Orders move to row 1.")
    const before = actionsOf(emulator).length
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }))
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    expect(actionsOf(emulator).length).toBe(before)
    expect(table(emulator, "People")).toHaveLength(6)
  })

  it("AC-5 deletes the others and fills the kept row's blank cells, a reference to no row included, formulas aside, in one action", async () => {
    // A formula's error is computed again: it stops nothing.
    const { emulator } = setup(["Name"], PEOPLE.map((r) => (r.id === 2 ? { ...r, Manager: 3, Initial: ["E", "IndexError"] } : r)))
    await screen.findByText(/1 group of duplicates/)
    fireEvent.click(within(groupOf(1)).getByRole("radio", { name: "Keep Row 1" }))
    fireEvent.click(within(groupOf(1)).getByRole("button", { name: "Merge…" }))
    const before = actionsOf(emulator).length
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Yes, merge" }))
    expect(await screen.findByText("Merged: 1 row deleted. Grist's Undo puts it back.")).toBeInTheDocument()
    const people = table(emulator, "People")
    expect(people.map((r) => r.id)).toEqual([1, 3, 4, 5, 6])
    expect(people[0]).toMatchObject({ Name: "Zoé Martin", Email: "zoe@example.org", City: "Lyon", Manager: 3, Initial: "Z" })
    // One applyActions call: the fill, the moved references and the removal together.
    const sent = actionsOf(emulator).slice(before)
    expect(sent.map((a) => a[0])).toEqual(["BulkUpdateRecord", "BulkUpdateRecord", "BulkUpdateRecord", "BulkUpdateRecord", "BulkRemoveRecord"])
    expect(sent[0]).toEqual(["BulkUpdateRecord", "People", [1], { City: ["Lyon"], Manager: [3] }])
  })

  it("AC-6 points references to a deleted row, Ref and RefList, in any table, at the kept row", async () => {
    const { emulator } = setup()
    await screen.findByText(/1 group of duplicates/)
    fireEvent.click(within(groupOf(1)).getByRole("button", { name: "Merge…" }))
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Yes, merge" }))
    await screen.findByText(/Merged/)
    expect(table(emulator, "People").find((r) => r.id === 3)!.Manager).toBe(1)
    const orders = table(emulator, "Orders")
    expect(orders.map((r) => r.Buyer)).toEqual([1, 3, 1])
    const team = (v: unknown) => (Array.isArray(v) ? v.filter((x) => x !== "L") : v)
    expect(orders.map((r) => team(r.Team))).toEqual([[1], [1, 3], null])
  })

  it("AC-14, AC-15 refuses a merge that could lose what a hidden cell or an error holds, before anything is written, and says where it is", async () => {
    const hide = (rows: GristReplicaRow[], cells: Record<number, object>) => rows.map((r) => ({ ...r, ...cells[r.id] }))
    const orders = doc().tables.Orders!.rows as GristReplicaRow[]
    const cases: [said: string, people: GristReplicaRow[], orders?: GristReplicaRow[]][] = [
      // A row it deletes, in a column that isn't a key.
      ["hide cells from you in Email: the merge could lose what they hold.", hide(PEOPLE, { 2: { Email: ["C"] } })],
      // The kept row, whose cell may be blank, where a row it deletes has a value.
      ["hide cells from you in City:", hide(PEOPLE, { 1: { City: ["C"] } })],
      // References that may be to a row it deletes.
      ["hide cells from you in Buyer (Orders), Team (Orders):", PEOPLE, hide(orders, { 2: { Buyer: ["C"] }, 3: { Team: ["C"] } })],
      // An error a trigger formula left in a row it deletes, with the value it replaced.
      ["an error in Email", hide(PEOPLE, { 2: { Email: ["E", "ZeroDivisionError", "division by zero", null, { u: "zoe@example.org" }] } })],
    ]
    for (const [said, people, others] of cases) {
      const { emulator } = setup(["Name"], people, others)
      await screen.findByText(/1 group of duplicates/)
      const before = actionsOf(emulator).length
      fireEvent.click(within(groupOf(1)).getByRole("radio", { name: "Keep Row 1" }))
      fireEvent.click(within(groupOf(1)).getByRole("button", { name: "Merge…" }))
      expect(await screen.findByRole("alert")).toHaveTextContent(said)
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
      expect(actionsOf(emulator).length).toBe(before)
      cleanup()
    }
  })

  it("AC-16 writes nothing when a row or a reference changed since the confirmation opened, and shows the merge as it is now", async () => {
    const { emulator } = setup()
    await screen.findByText(/1 group of duplicates/)
    fireEvent.click(within(groupOf(1)).getByRole("button", { name: "Merge…" }))
    const dialog = await screen.findByRole("alertdialog")
    const yes = () => fireEvent.click(within(dialog).getByRole("button", { name: "Yes, merge" }))
    // A value the merge would write as it was, then a reference it would leave behind.
    act(() => emulator.mutate.updateRow("People", 2, { City: "Nice" }))
    act(() => emulator.mutate.updateRow("Orders", 3, { Team: ["L", 2] }))
    const before = actionsOf(emulator).length
    yes()
    expect(await screen.findByText(/changed since/)).toBeInTheDocument()
    expect(dialog).toHaveTextContent("4 references in Orders move to row 1.")
    expect(actionsOf(emulator).length).toBe(before)
    yes()
    expect(await screen.findByText(/Merged: 1 row deleted/)).toBeInTheDocument()
    expect(table(emulator, "People")[0]).toMatchObject({ id: 1, City: "Nice" })
  })

  it("AC-16 refuses a merge whose row to keep is gone, rather than delete the others", async () => {
    const reader = { listTables: async () => ["People"], listColumns: async () => [{ colId: "Name", type: "Text" }], fetchTable: async () => ({ id: [2, 3], Name: ["Zoé", "Ana"] }) }
    expect(await planMerge(reader, "People", 1, [2])).toEqual({ refused: "gone", where: ["1"] })
  })

  it.each([
    ["with the references it moves", undefined, "3 references in Orders move to row 1."],
    ["in place of 'no reference to move'", [], null],
  ])("AC-14 says before the merge what a hidden table or column may lose, %s, and nothing to a person who sees them all", async (_, orders, moved) => {
    const { emulator } = setup(["Name"], PEOPLE.map((r) => ({ ...r, City: "", Manager: 0 })), orders)
    const ask = async () => {
      fireEvent.click(await screen.findByRole("radio", { name: "Keep Row 1" }))
      fireEvent.click(within(groupOf(1)).getByRole("button", { name: "Merge…" }))
      return screen.findByRole("alertdialog")
    }
    const none = "No blank cell to fill and no reference to move."
    const hidden = "Part of this document is hidden from you"
    expect(await ask()).toHaveTextContent(moved ?? none)
    expect(screen.getByRole("alertdialog")).not.toHaveTextContent(hidden)
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))

    // As Grist sends a hidden column, and each one of a hidden table: without its name nor its table.
    const docApi = emulator.grist!.docApi
    const fetchTable = docApi.fetchTable.bind(docApi)
    const blank: Record<string, unknown> = { id: 99, parentId: 0, type: "Any" }
    vi.spyOn(docApi, "fetchTable").mockImplementation(async (id: string) => {
      const sent = (await fetchTable(id)) as Record<string, unknown[]>
      return id === "_grist_Tables_column" ? Object.fromEntries(Object.entries(sent).map(([key, values]) => [key, [...values, blank[key] ?? ""]])) : sent
    })
    expect(await ask()).toHaveTextContent(hidden)
    if (moved) expect(screen.getByRole("alertdialog")).toHaveTextContent(moved)
    expect(screen.getByRole("alertdialog")).not.toHaveTextContent(none)
  })

  it("AC-7 reports each column's blank cells, wrong-typed cells and formula errors, a hidden cell as none of them", async () => {
    const people = PEOPLE.map((r) => (r.id === 4 ? { ...r, Score: "n/a" } : r.id === 5 ? { ...r, Initial: ["E", "IndexError"], Score: ["C"] } : r))
    setup(["Name"], people)
    fireEvent.mouseDown(await screen.findByRole("tab", { name: "Column report" }))
    fireEvent.click(screen.getByRole("tab", { name: "Column report" }))
    const row = async (col: string) => within((await screen.findByRole("table")).querySelector(`[data-col="${col}"]`) as HTMLElement).getAllByRole("cell").map((c) => c.textContent)
    expect(await row("Email")).toEqual(["4", "0", "0", "—"])
    expect(await row("Score")).toEqual(["0", "1", "0", "—"])
    expect(await row("Initial")).toEqual(["1", "0", "1", "—"])
  })

  it("AC-8 counts references to rows that don't exist, or that are hidden", async () => {
    setup(["Name"], PEOPLE.map((r) => (r.id === 6 ? { ...r, Manager: 42 } : r)))
    fireEvent.mouseDown(await screen.findByRole("tab", { name: "Column report" }))
    fireEvent.click(screen.getByRole("tab", { name: "Column report" }))
    const table = await screen.findByRole("table")
    await waitFor(() => expect(within(table.querySelector('[data-col="Manager"]') as HTMLElement).getAllByRole("cell").map((c) => c.textContent)).toEqual(["4", "0", "0", "1"]))
    expect(within(table).getByRole("columnheader", { name: "References to a missing or hidden row" })).toBeInTheDocument()
  })

  it("AC-8 reports the other columns when the access rules hide the table a reference points to", async () => {
    const fetchTable = async (id: string) => (id === "People" ? { id: [1], Name: [""], Team: [4] } : Promise.reject(new Error("Blocked by table read access rules")))
    const report = await columnReport({ listTables: async () => [], listColumns: async () => [{ colId: "Name", type: "Text" }, { colId: "Team", type: "Ref:Teams" }], fetchTable }, "People")
    expect(report).toMatchObject([{ colId: "Name", blank: 1 }, { colId: "Team", blank: 0, broken: null }])
  })

  it("AC-9 shows the error, once, when Grist refuses the merge", async () => {
    const { emulator } = setup()
    await screen.findByText(/1 group of duplicates/)
    vi.spyOn(emulator.grist!.docApi, "applyUserActions").mockRejectedValue(new Error("Access denied"))
    fireEvent.click(within(groupOf(1)).getByRole("button", { name: "Merge…" }))
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Yes, merge" }))
    expect(await screen.findByText("Grist did not apply the merge: Access denied")).toBeInTheDocument()
    expect(screen.getAllByText(/Access denied/)).toHaveLength(1)
    expect(table(emulator, "People")).toHaveLength(6)
  })

  it("AC-10 says when there are no duplicates", async () => {
    setup(["Email"])
    expect(await screen.findByText("No duplicates among the 6 rows this section shows.")).toBeInTheDocument()
  })

  it("AC-13 shows a row's keys as the table does: a date in its column's format, a toggle by its name, a list's every item, a blank one said", async () => {
    const member = { Born: Date.UTC(2026, 10, 4) / 1000, Member: true, Tags: ["L", "L", "Gold"], Email: "" }
    const { emulator } = renderWithGrist(<App />, {
      widget,
      emulator: {
        widgetInteraction: { access_level: "full" },
        document: {
          generatedAt: "1970-01-01T00:00:00.000Z",
          docName: "Members",
          mode: "schema+data",
          tables: {
            Members: {
              columns: { Born: { type: "Date", widgetOptions: { dateFormat: "D MMM YYYY" } }, Member: { type: "Bool" }, Tags: { type: "ChoiceList" }, Email: { type: "Text" } },
              rows: [{ id: 1, ...member }, { id: 2, ...member }],
            },
          },
        },
      },
    })
    emulator.setColumnMappings({ Keys: ["Born", "Member", "Tags", "Email"] })
    await screen.findByText(/1 group of duplicates/)
    // A choice named "L" is a choice here: the section's rows come decoded (#133).
    await waitFor(() => expect(within(groupOf(1)).getAllByText("4 Nov 2026 · Yes · L, Gold · (blank)")).toHaveLength(2))
  })

  it("AC-12 lists 20 groups at a time, and 10 rows in a group", async () => {
    // 25 names, each written 12 times: 25 groups of 12.
    const people = Array.from({ length: 300 }, (_, i) => ({ id: i + 1, Name: `Person ${i % 25}`, Email: "", City: "", Manager: 0, Score: 1, Initial: "P" }))
    setup(["Name"], people)
    await screen.findByText(/25 groups/)
    expect(screen.getAllByRole("group", { name: /^Group \d+$/ })).toHaveLength(20)
    expect(within(groupOf(1)).getAllByRole("radio")).toHaveLength(10)
    // The merge says how many of the rows it deletes aren't shown.
    fireEvent.click(within(groupOf(1)).getByRole("button", { name: "Merge…" }))
    expect(await within(groupOf(1)).findByText("2 of the rows it deletes aren't shown above: show all the group's rows to see them.")).toBeInTheDocument()
    fireEvent.click(within(groupOf(1)).getByRole("button", { name: "Cancel" }))
    // All of one group's rows, to read and to choose from.
    fireEvent.click(within(groupOf(1)).getByRole("button", { name: "Show all 12 rows" }))
    expect(within(groupOf(1)).getAllByRole("radio")).toHaveLength(12)
    fireEvent.click(screen.getByRole("button", { name: "Show 5 more groups (5 not shown)" }))
    expect(screen.getAllByRole("group", { name: /^Group \d+$/ })).toHaveLength(25)
  })

})

it("AC-volume renders 5,000 rows within the DOM budget", () => expectVolume(<App />, widget, demo), VOLUME_TIMEOUT_MS)
