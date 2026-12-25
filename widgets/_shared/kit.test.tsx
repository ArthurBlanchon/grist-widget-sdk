// The kit's parts (kit.ts) on a table as a widget meets it: a cell hidden, an
// error, a colleague at work, a document in French that no address says.
import { useRef, type ReactNode } from "react"

import { act, cleanup, fireEvent, renderWithGrist, screen, waitFor } from "grist-widget-sdk/emulator/testing"
import { defineGristWidget, type GristReplicaDocument } from "grist-widget-sdk"
import { afterEach, describe, expect, it, vi } from "vitest"

import { add, GristButton, GristFilter, GristList, GristPage, GristValue, remove, shown, useTable, type GristTableRow } from "./kit"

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
    _grist_DocInfo: { columns: { documentSettings: { type: "Text" } }, rows: [{ id: 1, documentSettings: '{"locale":"fr-FR"}' }] },
  },
  selection: { tableId: "Tasks", rowId: 1 },
} as unknown as GristReplicaDocument

const widget = defineGristWidget({ requiredAccess: "full", cells: true })

function open(App: () => ReactNode) {
  const { emulator } = renderWithGrist(<App />, { widget, emulator: { document: tasks, widgetInteraction: { access_level: "full" } } })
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
    expect(await screen.findByText(/the access rules hide it/)).toBeTruthy()
  })
})
