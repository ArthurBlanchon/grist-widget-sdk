// The kit's parts (kit.ts) on a table as a widget meets it: a cell hidden, an
// error, a colleague at work, a document in French that no address says.
import { Component, useRef, useState, type ReactNode } from "react"

import { act, cleanup, fireEvent, renderWithGrist, screen, waitFor } from "grist-widget-sdk/emulator/testing"
import { defineGristWidget, type GristReplicaDocument } from "grist-widget-sdk"
import { afterEach, describe, expect, it, vi } from "vitest"

// GristChart loads it on demand: read here, its first load isn't in a test's wait.
import "./grist/chart-view"
import { add, GristButton, GristChart, GristFilter, GristForm, GristList, GristPage, GristPanel, GristTable, GristValue, remove, shown, useTable, type GristTableRow } from "./kit"

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const tasks = {
  generatedAt: "1970-01-01T00:00:00.000Z",
  docName: "Tasks",
  mode: "schema+data",
  tables: {
    Tasks: {
      columns: { Title: { type: "Text" }, Due: { type: "Date" }, Cost: { type: "Numeric" }, Tags: { type: "ChoiceList" } },
      rows: [
        { id: 1, Title: "Ship", Due: 1767571200, Cost: 12.5, Tags: ["L", "Home"] },
        { id: 2, Title: ["C"], Due: "soon", Cost: ["E", "ZeroDivisionError"], Tags: null },
      ],
    },
    Shown: {
      columns: { Column: { type: "Text" }, On: { type: "Bool" } },
      rows: [
        { id: 1, Column: "Cost", On: true },
        { id: 2, Column: "Title", On: false },
      ],
    },
    _grist_DocInfo: { columns: { documentSettings: { type: "Text" } }, rows: [{ id: 1, documentSettings: '{"locale":"fr-FR"}' }] },
  },
  selection: { tableId: "Tasks", rowId: 1 },
} as unknown as GristReplicaDocument

const widget = defineGristWidget({ requiredAccess: "full" })

function open(App: () => ReactNode, document = tasks) {
  const { emulator } = renderWithGrist(<App />, { widget, emulator: { document, widgetInteraction: { access_level: "full" } } })
  return { emulator, stored: (id: number) => emulator.state.tables.get("Tasks")!.rows.find((row) => row.id === id) }
}

// First: the SDK reads the document's language once for all.
it("GristValue writes a number as the document does, and never shows a hidden cell or an error as an empty one", async () => {
  const written = new Set<string>()
  open(() => (
    <GristPage>
      <GristList rows={useTable().rows}>
        {(row) => (
          <>
            {void written.add(shown(row, "Cost"))}
            <GristValue row={row} column="Title" />|<GristValue row={row} column="Due" />|<GristValue row={row} column="Cost" />
          </>
        )}
      </GristList>
    </GristPage>
  ))
  const [first, second] = await screen.findAllByRole("listitem")
  expect(first!.textContent).toContain("Ship|2026-01-05|12,5")
  expect(second!.textContent).toContain("Hidden from you by the document's access rules.|soon|#DIV/0!")
  // Nor "12.5" first: the document's language comes with its columns.
  expect([...written]).toEqual(["12,5", "#DIV/0!"])
})

/** The rows, once read. */
async function rows(): Promise<readonly GristTableRow[]> {
  let last: readonly GristTableRow[] = []
  open(() => {
    last = useTable().rows
    return null
  })
  await waitFor(() => expect(last).toHaveLength(2))
  return last
}

describe("a row of useTable()", () => {
  it("gives plain values, kept by a copy, and none for what isn't one", async () => {
    const [ship, broken] = await rows()
    expect({ ...ship, late: true }).toMatchObject({ id: 1, Title: "Ship", Due: "2026-01-05", Cost: 12.5, Tags: ["Home"], late: true })
    expect([broken!.Title, broken!.Due, broken!.Cost, broken!.Tags]).toEqual([null, null, null, []])
    expect(broken!.cells).toMatchObject({ Title: { kind: "hidden" }, Due: { kind: "misfit" }, Cost: { kind: "error" } })
  })

  it("says that a column isn't there, instead of an empty value", async () => {
    const [ship] = await rows()
    expect(() => ship!.Price).toThrow('There is no column "Price" in this widget\'s table. It has: Cost, Due, Tags, Title.')
    expect(() => shown({ ...ship! }, "Price")).toThrow("Price")
  })

  it("follows its column changed in Grist: a type with the rows sent again, a choice when the pointer comes back", async () => {
    const { emulator } = open(() => (
      <>
        <GristFilter column="Tags" value={null} onChange={() => {}} />
        {useTable().rows.map((row) => (
          <p key={row.id}>{String(row.Title)}</p>
        ))}
      </>
    ))
    await screen.findByText("Ship")
    // The emulator changes no column: this is what Grist would then say of them.
    const { columns } = emulator.state.tables.get("Tasks")!
    columns.Title = { ...columns.Title!, type: "Date" }
    await act(async () => void (await emulator.grist!.docApi.applyUserActions([["UpdateRecord", "Tasks", 1, { Title: 1767571200 }]])))
    expect(await screen.findByText("2026-01-05")).toBeTruthy()

    columns.Tags = { ...columns.Tags!, widgetOptions: { choices: ["Blocked"] } }
    fireEvent(document.documentElement, new Event("pointerenter"))
    expect(await screen.findByRole("button", { name: "Blocked" })).toBeTruthy()
  })
})

describe("useTable() of another table", () => {
  const said = (table: unknown) => {
    open(() => {
      try {
        return <p>{useTable(table as string).rows.length}</p>
      } catch (error) {
        return <p role="alert">{String(error)}</p>
      }
    })
    return screen.findByRole("alert").then((alert) => alert.textContent)
  }

  it("gives its rows, and a button on one writes to that table, which is read again", async () => {
    const { emulator } = open(() => {
      const { rows } = useTable()
      const { rows: columns, columns: types } = useTable("Shown")
      return (
        <>
          <i>{types.get("On")?.type}</i>
          <p>{columns.filter((c) => c.On).map((c) => rows[0]?.[c.Column]).join()}</p>
          {columns.map((c) => (
            <GristButton key={c.id} row={c} set={{ On: true }}>
              {c.Column}
            </GristButton>
          ))}
        </>
      )
    })
    await screen.findByText("12.5")
    expect(screen.getByText("Bool")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Title" }))
    expect(await screen.findByText("12.5,Ship")).toBeTruthy()
    expect(emulator.state.tables.get("Shown")!.rows[1]).toMatchObject({ On: true })
  })

  it("is read once for all that show it, and no part says there are no rows meanwhile", async () => {
    const Columns = () => <GristTable rows={useTable("Shown").rows.filter((c) => c.On)} columns={["Column"]} />
    const { emulator } = open(() => {
      const [asked, setAsked] = useState(false)
      return (
        <GristPage aside={<button onClick={() => setAsked(true)}>Columns</button>}>
          {useTable().rows.length} tasks
          {asked ? [1, 2].map((n) => <Columns key={n} />) : null}
        </GristPage>
      )
    })
    await screen.findByText(/2 tasks/)
    const { docApi } = emulator.grist!
    const fetchTable = docApi.fetchTable.bind(docApi)
    let answer = () => {}
    const reads = vi.spyOn(docApi, "fetchTable").mockImplementation(async (table) => {
      if (table === "Shown") await new Promise<void>((resolve) => (answer = resolve))
      return fetchTable(table)
    })
    const read = () => reads.mock.calls.filter(([table]) => table === "Shown").length
    fireEvent.click(screen.getByRole("button", { name: "Columns" }))
    expect(screen.getAllByText("Loading…")).toHaveLength(2)
    await act(async () => answer())
    expect(await screen.findAllByRole("cell", { name: "Cost" })).toHaveLength(2)
    expect(read()).toBe(1)
    fireEvent(document.documentElement, new Event("pointerenter"))
    expect(read()).toBe(2)
  })

  it("names the tables there are, and takes nothing but an id", async () => {
    expect(await said("Nope")).toContain('There is no table "Nope" in this document. It has: Tasks, Shown.')
    for (const none of [{ table: "Shown" }, ""]) {
      cleanup()
      expect(await said(none)).toContain('useTable("Orders")')
    }
  })
})

describe("GristButton", () => {
  it("keeps a list's other items, and doesn't write over what a colleague just changed", async () => {
    const { emulator, stored } = open(() => {
      const { rows } = useTable()
      // The row as it was drawn: a click may come before a colleague's change does.
      const drawn = useRef<GristTableRow>(undefined)
      drawn.current ??= rows[0]
      const row = drawn.current
      return row ? (
        <>
          <GristButton row={rows[0]!} set={{ Tags: add("Urgent") }}>
            Flag
          </GristButton>
          <GristButton row={rows[0]!} set={{ Tags: remove("Home") }}>
            Clear
          </GristButton>
          <GristButton row={row} set={{ Cost: 0 }}>
            Free
          </GristButton>
          <GristButton row={rows[1]!} set={{ Due: "2026-01-09" }}>
            Plan
          </GristButton>
          <GristButton row={rows[1]!} set={{ Title: add("Late") }}>
            Name
          </GristButton>
        </>
      ) : null
    })
    fireEvent.click(await screen.findByRole("button", { name: "Flag" }))
    await waitFor(() => expect(stored(1)).toMatchObject({ Tags: ["L", "Home", "Urgent"] }))
    fireEvent.click(screen.getByRole("button", { name: "Clear" }))
    await waitFor(() => expect(stored(1)).toMatchObject({ Tags: ["L", "Urgent"] }))

    // "soon" in a Date column is what was seen, and nobody changed it.
    fireEvent.click(screen.getByRole("button", { name: "Plan" }))
    await waitFor(() => expect(stored(2)).toMatchObject({ Due: 1767916800 }))

    await act(async () => void (await emulator.grist!.docApi.applyUserActions([["UpdateRecord", "Tasks", 1, { Cost: 99 }]])))
    fireEvent.click(screen.getByRole("button", { name: "Free" }))
    expect((await screen.findByRole("alert")).textContent).toContain("Someone else changed it meanwhile.")
    expect(stored(1)).toMatchObject({ Cost: 99 })

    // Nothing to add to, and that is what it says: not how add() is used.
    fireEvent.click(screen.getByRole("button", { name: "Name" }))
    expect(await screen.findByText(/access rules hide it from you/)).toBeTruthy()
  })
})

it("GristPanel follows the row a line opened, and a button in that line isn't a click on it", async () => {
  const { stored } = open(() => {
    const { rows } = useTable()
    const [opened, setOpened] = useState<GristTableRow | null>(null)
    const cost = (row: GristTableRow, to: number) => (
      <GristButton row={row} set={{ Cost: to }}>
        {`Cost ${to}`}
      </GristButton>
    )
    return (
      <>
        <GristTable rows={rows.slice(0, 1)} columns={["Title", "Cost"]} onOpen={setOpened}>
          {(row) => cost(row, 1)}
        </GristTable>
        <GristPanel row={opened} title="Title" columns={["Cost"]} onClose={() => setOpened(null)}>
          {(row) => cost(row, row.Cost + 1)}
        </GristPanel>
      </>
    )
  })
  const press = await screen.findByRole("button", { name: "Cost 1" })
  fireEvent.click(press)
  // Where the press on a button that is off lands.
  fireEvent.click(press.parentElement!)
  await waitFor(() => expect(stored(1)).toMatchObject({ Cost: 1 }))
  expect(screen.queryByRole("dialog")).toBeNull()

  fireEvent.click(screen.getByRole("cell", { name: "Ship" }))
  // Each press starts from what the one before it left: the row as it was clicked would be a conflict.
  for (const name of ["Cost 2", "Cost 3"]) {
    const button = await screen.findByRole("button", { name })
    // The row it wrote may show before the write has ended.
    await waitFor(() => expect(button).toHaveProperty("disabled", false))
    fireEvent.click(button)
  }
  await waitFor(() => expect(stored(1)).toMatchObject({ Cost: 3 }))
})

it("GristForm adds a row to another table, which is read again, and asks for what it needs", async () => {
  const { emulator } = open(() => (
    <>
      <p>{useTable("Shown").rows.map((row) => row.Column).join()}</p>
      <GristForm table="Shown" columns={["Column", "On"]} required={["Column"]} submit="Add" />
    </>
  ))
  await screen.findByText("Cost,Title")
  fireEvent.click(screen.getByRole("switch", { name: "On" }))
  fireEvent.click(screen.getByRole("button", { name: "Add" }))
  expect(emulator.state.tables.get("Shown")!.rows).toHaveLength(2)

  fireEvent.change(screen.getByRole("textbox", { name: /Column/ }), { target: { value: "Due" } })
  fireEvent.click(screen.getByRole("button", { name: "Add" }))
  expect(await screen.findByText("Cost,Title,Due")).toBeTruthy()
  expect(emulator.state.tables.get("Shown")!.rows[2]).toMatchObject({ Column: "Due", On: true })
})

describe("GristForm keeps what a person typed", () => {
  it("when Grist doesn't answer for the columns, once", async () => {
    const { emulator } = open(() => {
      const row = useTable().rows[0]
      return row ? <GristForm row={row} columns={["Title"]} /> : null
    })
    fireEvent.change(await screen.findByRole("textbox", { name: "Title" }), { target: { value: "typed" } })
    const cut = vi.spyOn(emulator.grist!.docApi, "fetchTable").mockRejectedValue(new Error("interrupted by reconnect"))
    await act(async () => void fireEvent(document.documentElement, new Event("pointerenter")))
    expect(cut).toHaveBeenCalled()
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveProperty("value", "typed")
  })

  it("for the next row, while one is being added", async () => {
    const { emulator } = open(() => <GristForm table="Shown" columns={["Column"]} submit="Add" />)
    const box = await screen.findByRole("textbox", { name: "Column" })
    const { grist } = emulator
    const getTable = grist!.getTable!.bind(grist)
    let answer: (() => void) | undefined
    vi.spyOn(grist!, "getTable").mockImplementation((id) => {
      const table = getTable(id)
      return { ...table, create: (async (...asked) => (await new Promise<void>((resolve) => (answer = resolve)), table.create(...asked))) as typeof table.create }
    })
    box.focus()
    fireEvent.change(box, { target: { value: "Due" } })
    fireEvent.click(screen.getByRole("button", { name: "Add" }))
    await waitFor(() => expect(answer).toBeTruthy())
    fireEvent.change(box, { target: { value: "Tags" } })
    await act(async () => answer!())
    await screen.findByRole("button", { name: "Add" })
    expect(emulator.state.tables.get("Shown")!.rows.map((row) => row.Column)).toEqual(["Cost", "Title", "Due"])
    expect(box).toHaveProperty("value", "Tags")
    expect(document.activeElement).toBe(box)
  })
})

it("GristForm refuses to require what a person can't fill in there", async () => {
  class Said extends Component<{ children: ReactNode }, { error?: Error }> {
    override state: { error?: Error } = {}
    static getDerivedStateFromError = (error: Error) => ({ error })
    override render = () => (this.state.error ? <p role="alert">{this.state.error.message}</p> : this.props.children)
  }
  vi.spyOn(console, "error").mockImplementation(() => {})
  const lists = structuredClone(tasks)
  lists.tables.Tasks!.columns!.Many = { type: "RefList:Shown" }
  for (const columns of [["Cost"], undefined]) {
    open(() => <Said><GristForm columns={columns} required={[columns ? "Title" : "Many"]} /></Said>, lists)
    expect((await screen.findByRole("alert")).textContent).toContain(columns ? '"Title"' : '"Many"')
    cleanup()
  }
})

describe("GristChart", () => {
  const sales = structuredClone(tasks)
  sales.tables.Tasks!.rows = [
    { id: 1, Title: "B", Due: 1772668800, Cost: 1.5, Tags: null },
    { id: 2, Title: "A", Due: 1767571200, Cost: 2, Tags: null },
    { id: 3, Title: "B", Due: null, Cost: "to agree", Tags: null },
    { id: 4, Title: "B", Due: 1767657600, Cost: 3, Tags: null },
  ]
  const lines = async () => (await screen.findAllByRole("row")).slice(1).map((row) => row.textContent)

  it("puts months in order and rows without one last, and says which cells it could not add", async () => {
    open(() => <GristChart rows={useTable().rows} by={(row) => row.Due?.slice(0, 7)} sum="Cost" />, sales)
    expect(await lines()).toEqual(["2026-015", "2026-031,5", "(blank)—"])
    expect(screen.getByText(/to agree/)).toBeTruthy()
  })

  it("draws a pie of six slices at most, and no total as none", async () => {
    const months = structuredClone(sales)
    months.tables.Tasks!.rows = Array.from({ length: 8 }, (_, i) => ({ id: i + 1, Title: "A", Due: Date.UTC(2026, i, 5) / 1000, Cost: i === 7 ? "to agree" : i + 1, Tags: null }))
    open(() => <GristChart type="pie" rows={useTable().rows} by={(row) => row.Due?.slice(0, 7)} sum="Cost" />, months)
    expect(await lines()).toEqual(["2026-033", "2026-044", "2026-055", "2026-066", "2026-077", "Other3"])
    cleanup()
    months.tables.Tasks!.rows.splice(0, 6)
    open(() => <GristChart type="pie" rows={useTable().rows} by={(row) => row.Due?.slice(0, 7)} sum="Cost" />, months)
    expect(await screen.findAllByText("—")).toHaveLength(2)
  })

  it("counts the rows of each group without `sum`, and refuses to add a column of texts", async () => {
    open(() => <GristChart rows={useTable().rows} by="Title" />, sales)
    expect(await lines()).toEqual(["B3", "A1"])
    cleanup()
    open(() => {
      const { rows } = useTable()
      try {
        return GristChart({ rows, by: "Title", sum: "Title" })
      } catch (error) {
        return <p role="alert">{String(error)}</p>
      }
    }, sales)
    expect((await screen.findByRole("alert")).textContent).toContain('"Title" isn\'t a column of numbers')
  })
})
