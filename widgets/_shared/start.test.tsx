import type { ReactNode } from "react"

import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest"

import { act, cleanup, fireEvent, installJsdomStubs, renderWithGrist, screen, waitFor } from "grist-widget-sdk/emulator/testing"
import { defineGristWidget } from "grist-widget-sdk"

import { Box, NotCounted, useTable, WidgetFrame, type Heart } from "./grist/frame"
import { RecordSheet } from "./grist/record-sheet"
import { defineSettings, formFields } from "./grist/settings"

beforeAll(installJsdomStubs)
beforeEach(() => void vi.useFakeTimers({ shouldAdvanceTime: true }))
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})
/** What comes `ms` later has come. */
const later = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

const widget = defineGristWidget({ name: "frame-test", requiredAccess: "full" })
const settings = defineSettings({})
const forms = defineSettings({ form: formFields({ label: "Form", without: ["Kind"] }) })
const document = () => ({
  generatedAt: "",
  docName: "D",
  mode: "schema+data" as const,
  tables: {
    Presences: {
      columns: { Person: { type: "Text" }, State: { type: "Choice" }, Hours: { type: "Numeric" } },
      rows: [
        { id: 1, Person: "Ana", State: "Present", Hours: 8 },
        { id: 2, Person: "Bea", State: ["C"], Hours: 7 },
      ],
    },
  },
})

function framed(heart: (props: Heart) => ReactNode) {
  const { emulator } = renderWithGrist(<WidgetFrame title="Presences" settings={settings} rowName="Person" heart={heart} />, { widget, emulator: { document: document(), widgetInteraction: { access_level: "full" } } })
  /** The document's own: the page isn't told when a test changes them. */
  const rows = () => emulator.state.tables.get("Presences")!.rows
  return { emulator, rows }
}

const Cid = ({ rowFor, write }: Heart) => {
  const row = rowFor({ Person: "Cid" })
  return <button onClick={() => void write(row, { State: row.State === "Present" ? "Absent" : "Present" })}>Cid {row.State ?? "none"}</button>
}

it("makes one row for a person, however fast the clicks, and shows each at once", async () => {
  const { rows } = framed(Cid)
  const button = await screen.findByText("Cid none")
  for (const next of ["Present", "Absent", "Present"]) {
    fireEvent.click(button)
    expect(button.textContent).toBe(`Cid ${next}`)
  }
  await waitFor(() => expect(rows().slice(2)).toEqual([expect.objectContaining({ Person: "Cid", State: "Present" })]))
  // Nothing more comes after it.
  await later(300)
  expect(rows()).toHaveLength(3)
})

it("changes the row someone else made for that person meanwhile", async () => {
  const { rows } = framed(Cid)
  const button = await screen.findByText("Cid none")
  // The page doesn't know of it yet when it is clicked.
  rows().push({ id: 9, Person: "Cid", State: "", Hours: 3 })
  fireEvent.click(button)
  await waitFor(() => expect(rows().slice(2)).toEqual([{ id: 9, Person: "Cid", State: "Present", Hours: 3 }]))
})

/** Types `value` over the first row's hours, and leaves the box; `meanwhile` comes between the two. */
async function typed(value: string, meanwhile?: () => void) {
  const box = await screen.findByLabelText(/^Hours/)
  fireEvent.focus(box)
  fireEvent.change(box, { target: { value } })
  act(() => meanwhile?.())
  fireEvent.blur(box)
  return box as HTMLInputElement
}

it("saves what was typed for a row that someone takes out of the view meanwhile, and never gives it to the next one", async () => {
  const { emulator, rows } = framed(({ rows }) => <Box row={rows.find((row) => row.State !== "Absent")!} column="Hours" />)
  fireEvent.change(await screen.findByLabelText("Hours, Ana"), { target: { value: "5" } })
  act(() => emulator.mutate.updateRow("Presences", 1, { State: "Absent" }))
  const next = await screen.findByLabelText("Hours, Bea")
  expect(next).toHaveProperty("value", "7")
  fireEvent.blur(next)
  await waitFor(() => expect(rows()).toMatchObject([{ Hours: 5 }, { Hours: 7 }]))
})

it("drops a date half typed when someone takes its row out of the view: the year 2 is 2026's first figure", async () => {
  const doc = document()
  const day = Date.UTC(2026, 1, 17) / 1000
  Object.assign(doc.tables.Presences.columns, { Day: { type: "Date" } })
  doc.tables.Presences.rows.forEach((row) => Object.assign(row, { Day: day }))
  const { emulator } = renderWithGrist(<WidgetFrame title="Presences" settings={settings} rowName="Person" heart={({ rows }) => <Box row={rows.find((row) => row.State !== "Absent")!} column="Day" />} />, { widget, emulator: { document: doc, widgetInteraction: { access_level: "full" } } })
  fireEvent.change(await screen.findByLabelText("Day, Ana"), { target: { value: "0002-02-17" } })
  act(() => emulator.mutate.updateRow("Presences", 1, { State: "Absent" }))
  await screen.findByLabelText("Day, Bea")
  await later(300)
  expect(emulator.state.tables.get("Presences")!.rows).toMatchObject([{ Day: day }, { Day: day }])
})

it("asks before it writes over someone else's value, and one click takes theirs", async () => {
  const { emulator, rows } = framed(({ rows }) => <Box row={rows[0]!} column="Hours" />)
  const box = await typed("5", () => emulator.mutate.updateRow("Presences", 1, { Hours: 6 }))
  const theirs = await screen.findByRole("button", { name: /theirs/ })
  // The mouse going down on the button leaves the box, once more.
  fireEvent.blur(box)
  await Promise.resolve()
  fireEvent.click(theirs)
  await waitFor(() => expect(box.value).toBe("6"))
  await later(300)
  expect(screen.queryByRole("button", { name: /theirs/ })).toBeNull()
  expect(rows()[0]!.Hours).toBe(6)
})

it("shows someone else's change in place of the heart's, and one click writes the heart's over that one, never over a newer", async () => {
  const { rows } = framed(({ rows, write }) => <button onClick={() => void write(rows[0]!, { Hours: 5 })}>{`${rows[0]!.Hours} hours`}</button>)
  const theirs = (Hours: number) => (rows()[0]!.Hours = Hours)
  const button = await screen.findByText("8 hours")
  // The page isn't told: their change is on its way.
  theirs(6)
  fireEvent.click(button)
  const keep = () => screen.findByRole("button", { name: "Keep mine" })
  await keep()
  screen.getByText("Someone else has just changed “Ana”: this is their version.")
  theirs(7)
  fireEvent.click(await keep())
  expect(screen.queryByRole("alert")).toBeNull()
  await keep()
  expect(rows()[0]!.Hours).toBe(7)
  fireEvent.click(await keep())
  await waitFor(() => expect(rows()[0]!.Hours).toBe(5))
  expect(screen.queryByRole("alert")).toBeNull()
})

it("writes one quick change after another, never taking the person's own for someone else's", async () => {
  const { emulator, rows } = framed(({ rows, write }) => <button onClick={() => void write(rows[0]!, { Hours: rows[0]!.Hours + 1 })}>{`${rows[0]!.Hours} hours`}</button>)
  // The first is changed by the column's own formula, the second refused by a rule.
  emulator.state.tables.get("Presences")!.columns.Hours!.formula = "20 if value == 9 else value"
  let hours = 8
  const write = (value: number) => {
    if (value === 10) throw new Error("Blocked by table update access rules")
    hours = value === 9 ? 20 : value
  }
  Object.defineProperty(rows()[0]!, "Hours", { enumerable: true, get: () => hours, set: write })
  const button = await screen.findByText("8 hours")
  for (let click = 0; click < 3; click++) fireEvent.click(button)
  await later(2000)
  expect(rows()[0]!.Hours).toBe(11)
  expect(screen.queryByRole("button", { name: "Keep mine" })).toBeNull()
})

it("writes nothing before the answer to the heart's question", async () => {
  const { rows } = framed(({ rows }) => <Box row={rows[0]!} column="Hours" ask={(hours) => Number(hours) > 12 && "More than twelve?"} />)
  const box = await typed("13")
  await screen.findByText("More than twelve?")
  fireEvent.blur(box)
  await later(300)
  expect(rows()[0]!.Hours).toBe(8)
  fireEvent.click(screen.getByRole("button", { name: "Save" }))
  await waitFor(() => expect(rows()[0]!.Hours).toBe(13))
})

it("selects no row when the one selected goes, and Grist another in its place", async () => {
  const { emulator } = framed(({ rows, current }) => <p>{`${rows.length} rows, ${current?.id ?? "none"}`}</p>)
  await screen.findByText("2 rows, 1")
  act(() => emulator.selectRow(2))
  await screen.findByText("2 rows, 2")
  // As Grist does: its cursor first, the rows a moment later.
  act(() => emulator.selectRow(1))
  act(() => void emulator.apply([["RemoveRecord", "Presences", 2]]))
  await screen.findByText("1 rows, none")
  await later(400)
  screen.getByText("1 rows, none")
})

it("names the rows a total leaves out: a hidden cell, and one empty beside another", async () => {
  const { emulator } = framed(({ rows }) => <NotCounted rows={rows} columns={["State", "Hours"]} />)
  await screen.findByText("Not counted: Bea (Hidden)")
  act(() => emulator.mutate.updateRow("Presences", 1, { Hours: null }))
  await screen.findByText("Not counted: Ana (no Hours), Bea (Hidden)")
})

it("writes a choice made by the keyboard once the list is left, not those passed over", async () => {
  const { rows } = framed(({ rows }) => <Box row={rows[0]!} column="State" />)
  const box = await screen.findByLabelText(/^State/)
  fireEvent.keyDown(box, { key: "ArrowDown" })
  fireEvent.change(box, { target: { value: "" } })
  await later(1000)
  expect(rows()[0]!.State).toBe("Present")
  fireEvent.blur(box)
  await waitFor(() => expect(rows()[0]!.State).not.toBe("Present"))
})

it("adds one row for two clicks when what it adds is decided on the rows of that moment", async () => {
  const { rows } = framed(({ add }) => <button onClick={() => void add((now) => !now.some((row) => row.Person === "Cid") && { Person: "Cid" })}>add</button>)
  const button = await screen.findByText("add")
  fireEvent.click(button)
  fireEvent.click(button)
  await waitFor(() => expect(rows()).toHaveLength(3))
  await later(300)
  expect(rows()).toHaveLength(3)
})

it.each<[string, (props: Heart) => ReactNode, theirs?: string]>([
  ["one the heart decides to add", ({ add }) => <button onClick={() => void add((now) => !now.some((row) => row.Person === "Cid") && { Person: "Cid" })}>add</button>],
  ["an empty one, opened", ({ rowFor, open }) => <button onClick={() => open(rowFor({ Person: "Cid" }))}>add</button>, "3"],
])("adds nothing from the form once someone else has made the row meanwhile: %s", async (_, heart, theirs) => {
  const { emulator } = renderWithGrist(<WidgetFrame settings={forms} form={RecordSheet} heart={heart as never} />, { widget, emulator: { document: document(), widgetInteraction: { access_level: "full" } } })
  const { rows } = emulator.state.tables.get("Presences")!
  fireEvent.click(await screen.findByText("add"))
  const save = await screen.findByRole("button", { name: "Save" })
  rows.push({ id: 9, Person: "Cid", State: "", Hours: 3 })
  fireEvent.click(save)
  await screen.findByText(/^Not added/)
  expect(rows).toHaveLength(3)
  if (!theirs) return
  // The section still doesn't show it, as when its filter hides it: opened again, it is in its form.
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
  fireEvent.click(screen.getByText("add"))
  await waitFor(() => expect(screen.getByLabelText("Hours")).toHaveProperty("value", theirs))
})

it("offers in a reference's list the row added since to a table the heart follows", async () => {
  const { emulator } = renderWithGrist(<WidgetFrame settings={settings} heart={({ rows }) => (useTable("People"), (<Box row={rows[0]!} column="Owner" />))} />, {
    widget,
    emulator: {
      document: { ...document(), tables: { Tasks: { columns: { Owner: { type: "Ref:People" } }, rows: [{ id: 1, Owner: 1 }] }, People: { columns: { Name: { type: "Text" } }, rows: [{ id: 1, Name: "Ana" }] } } },
      widgetInteraction: { access_level: "full" },
    },
  })
  await screen.findByRole("option", { name: "#1" })
  // Grist tells the page nothing of another table: it reads it every 3 s, and after its own writes.
  emulator.state.tables.get("People")!.rows.push({ id: 2, Name: "Zoe" })
  await later(3000)
  await screen.findByRole("option", { name: "#2" })
})

// A widget that declares its columns: Kind is optional, nobody mapped it, and the table has a column of that name.
const declared = defineGristWidget({ name: "frame-test", requiredAccess: "full", columns: [{ name: "Title", type: "Text" }, { name: "Kind", type: "Text", optional: true }, { name: "Who", type: "Text", optional: true }] })
async function mapped(heart: (props: Heart) => ReactNode, mappings: Record<string, string> = { Title: "Task" }) {
  const { emulator } = renderWithGrist(<WidgetFrame title="Tasks" settings={forms} form={RecordSheet} heart={heart as never} />, {
    widget: declared,
    emulator: {
      document: { ...document(), tables: { Tasks: { columns: { Kind: { type: "Text" }, Notes: { type: "Text" }, Owner: { type: "Text" }, Task: { type: "Text" } }, rows: [{ id: 1, Kind: "Not it", Notes: "", Owner: "Ana", Task: "Survey" }] } } },
      widgetInteraction: { access_level: "full" },
    },
  })
  emulator.setColumnMappings(mappings)
  return { emulator, rows: () => emulator.state.tables.get("Tasks")!.rows }
}

it("never takes a column of the table for the declared one of that name that nobody mapped", async () => {
  const { rows } = await mapped(({ rows, columns, write }) => {
    const all = useTable("Tasks").rows
    return <button onClick={() => void write(rows[0]!, { Kind: "x" })}>{`${rows[0]!.Title}, ${rows[0]!.Kind ?? "none"}, ${all?.[0]?.Kind ?? "none"}, ${[...columns.keys()]}, ${all ? "read" : ""}`}</button>
  })
  const button = await screen.findByText("Survey, none, none, Title, read")
  await later(100)
  expect(screen.queryByRole("alert")).toBeNull()
  // Written to, it says where to choose one.
  fireEvent.click(button)
  await screen.findByText(/needs the column “Kind”: choose/)
  expect(rows()[0]).toMatchObject({ Kind: "Not it", Task: "Survey" })
})

it("calls a row by the first column the widget declares, and leaves the table's own in its form", async () => {
  await mapped(({ rows, open }) => <button onClick={() => open(rows[0]!)}>open</button>, { Title: "Task", Who: "Owner" })
  fireEvent.click(await screen.findByText("open"))
  await screen.findByRole("dialog", { name: "Survey" })
  expect(await screen.findByLabelText("Kind")).toHaveProperty("value", "Not it")
  // Grist sends a widget the columns it maps alone: the page doesn't ask for the others.
  expect(screen.queryByText(/needs the column/)).toBeNull()
})

it("follows a declared column that is renamed, mapped to another, then deleted, a row kept from before too", async () => {
  const seen: string[] = []
  let kept: Heart["rows"][number]
  const { emulator, rows } = await mapped(
    ({ rows, write }) => {
      const row = rows[0]!
      seen.push(`${row.Who}, ${row.cells.Who!.kind}`)
      return (
        <>
          <button onClick={() => void (kept = row)}>{`take ${row.Who || "nobody"}`}</button>
          <button onClick={() => void write(kept, { Who: `${kept.Who}!` })}>drop</button>
        </>
      )
    },
    { Title: "Task", Who: "Owner" },
  )
  // Grist sends the rows and the new mapping before the page can read the table's columns again.
  const become = (action: unknown[], Who: string | null) =>
    act(() => {
      emulator.apply([action])
      emulator.setColumnMappings({ Title: "Task", Who } as Record<string, string>)
    })
  fireEvent.click(await screen.findByText("take Ana"))
  become(["RenameColumn", "Tasks", "Owner", "Boss"], "Boss")
  await later(300)
  expect(new Set(seen)).toEqual(new Set(["Ana, text"]))
  fireEvent.click(screen.getByText("drop"))
  fireEvent.click(await screen.findByText("take Ana!"))
  expect(rows()[0]).toMatchObject({ Boss: "Ana!" })

  become(["UpdateRecord", "Tasks", 1, { Notes: "" }], "Notes")
  await screen.findByText("take nobody")
  fireEvent.click(screen.getByText("drop"))
  await screen.findByRole("button", { name: "Keep mine" })
  expect(rows()[0]).toMatchObject({ Boss: "Ana!", Notes: "" })

  become(["RemoveColumn", "Tasks", "Notes"], null)
  await later(300)
  expect(seen.at(-1)).toBe("undefined, empty")
})

it("gives a column mapped to two names under both", async () => {
  await mapped(({ rows }) => <p>{`${rows[0]!.Title}, ${rows[0]!.Kind}`}</p>, { Title: "Task", Kind: "Task" })
  await screen.findByText("Survey, Survey")
})

it("asks the widget's rule before a write, and before the form saves", async () => {
  const { emulator } = renderWithGrist(
    <WidgetFrame
      settings={forms}
      form={RecordSheet}
      refuse={(row, to) => to.Hours > row.Hours && `No more than ${row.Hours} for ${row.Person}.`}
      heart={({ rows, open, write }) => (
        <>
          <button onClick={() => void write(rows[0]!, { Hours: 9 })}>write</button>
          <button onClick={() => open(rows[0]!)}>open</button>
        </>
      )}
    />,
    { widget, emulator: { document: document(), widgetInteraction: { access_level: "full" } } },
  )
  const hours = () => emulator.state.tables.get("Presences")!.rows[0]!.Hours
  fireEvent.click(await screen.findByText("write"))
  await screen.findByText("No more than 8 for Ana.")
  fireEvent.click(screen.getByText("open"))
  const box = await screen.findByLabelText("Hours")
  await waitFor(() => expect(screen.queryByText("No more than 8 for Ana.")).toBeNull())
  fireEvent.change(box, { target: { value: "10" } })
  fireEvent.click(screen.getByRole("button", { name: "Save" }))
  await screen.findByText("No more than 8 for Ana.")
  expect(hours()).toBe(8)
  fireEvent.change(box, { target: { value: "7" } })
  fireEvent.click(screen.getByRole("button", { name: "Save" }))
  await waitFor(() => expect(hours()).toBe(7))
})
