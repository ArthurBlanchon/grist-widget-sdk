import { useState } from "react"

import { afterEach, beforeAll, expect, it } from "vitest"

import { cleanup, fireEvent, installJsdomStubs, render, screen } from "grist-widget-sdk/emulator/testing"

import { FilterBar, findIn, parseFind, type Find } from "./grist/find"

beforeAll(installJsdomStubs)
afterEach(cleanup)

type Item = { name: string; city: string }
const ITEMS: Item[] = Array.from({ length: 120 }, (_, i) => ({ name: `Item ${i + 1}`, city: `City ${String(i + 1).padStart(3, "0")}` }))
const FIELDS = [{ colId: "city", label: "City", column: { colId: "city", type: "Ref:Cities" } as never }]

function Bar({ start }: { start: Find }) {
  const [find, setFind] = useState(start)
  const { matches, ...found } = findIn(find, ITEMS, { fields: FIELDS, valuesOf: (item) => [item.city], textOf: (item) => item.name })
  return (
    <>
      <FilterBar found={found} find={find} onChange={setFind} />
      <output>{ITEMS.filter(matches).map((item) => item.name).join(", ")}</output>
    </>
  )
}

it("a filter with many values is a list to search, where several are kept", async () => {
  render(<Bar start={{ search: "", filters: [{ colId: "city", values: [] }] }} />)
  fireEvent.click(screen.getByRole("button", { name: "City: All values" }))
  const search = await screen.findByRole("searchbox", { name: "Search the values of City" })
  // The first fifty, and how many are left to search for.
  expect(screen.getAllByRole("button", { name: /^City \d+$/ })).toHaveLength(50)
  expect(screen.getByText("70 more: search to find them.")).toBeTruthy()
  fireEvent.change(search, { target: { value: "city 11" } })
  expect(screen.getAllByRole("button", { name: /^City \d+$/ }).map((b) => b.textContent)).toEqual(["City 110", "City 111", "City 112", "City 113", "City 114", "City 115", "City 116", "City 117", "City 118", "City 119"])
  fireEvent.click(screen.getByRole("button", { name: "City 112" }))
  fireEvent.click(screen.getByRole("button", { name: "City 117" }))
  expect(document.querySelector("output")!.textContent).toBe("Item 112, Item 117")
  expect(screen.getByRole("button", { name: "City: City 112, City 117", hidden: true }).textContent).toBe("2 values")
})

it("a find kept before there were several filters still applies", () => {
  expect(parseFind({ search: "a", filter: { colId: "city", values: ["City 001"] } })).toEqual({ search: "a", filters: [{ colId: "city", values: ["City 001"] }] })
})

type Task = { name: string; day: string | null; owner: string | null }
const TASKS: Task[] = [
  { name: "a", day: "2026-03-01", owner: "Ana" },
  { name: "b", day: "2026-03-11", owner: null },
  { name: "c", day: "2026-03-12", owner: "Ana" },
  { name: "d", day: "2026-03-15", owner: "Bo" },
  { name: "e", day: "2026-04-02", owner: null },
  { name: "f", day: null, owner: "Bo" },
]
const TASK_FIELDS = [
  { colId: "day", label: "Day", column: { colId: "day", type: "Date" } as never },
  { colId: "owner", label: "Owner", column: { colId: "owner", type: "Ref:People" } as never },
]

/** Thursday 12 March 2026 is today. */
function Tasks({ start }: { start: Find }) {
  const [find, setFind] = useState(start)
  const { matches, ...found } = findIn(find, TASKS, { fields: TASK_FIELDS, valuesOf: (task, colId) => [task[colId as "day" | "owner"]].filter((v) => v !== null), textOf: (task) => task.name, on: "2026-03-12" })
  return (
    <>
      <FilterBar found={found} find={find} onChange={setFind} />
      <output>{TASKS.filter(matches).map((task) => task.name).join("")}</output>
    </>
  )
}
const shown = () => document.querySelector("output")!.textContent

it("a date keeps a ready period, or the days from one to another, and never a row without a date", () => {
  render(<Tasks start={{ search: "", filters: [{ colId: "day", values: [] }] }} />)
  expect(shown()).toBe("abcdef")
  fireEvent.click(screen.getByRole("button", { name: "This week" }))
  expect(shown()).toBe("bcd")
  fireEvent.click(screen.getByRole("button", { name: "This month" }))
  expect(shown()).toBe("abcd")
  fireEvent.click(screen.getByRole("button", { name: "Before today" }))
  expect(shown()).toBe("ab")
  fireEvent.click(screen.getByRole("button", { name: "After today" }))
  expect(shown()).toBe("de")
  fireEvent.click(screen.getByRole("button", { name: "Today" }))
  expect(shown()).toBe("c")
  // A day typed takes the period's place; an end left empty is open.
  fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-03-12" } })
  expect(screen.getByRole("button", { name: "Today" }).getAttribute("aria-pressed")).toBe("false")
  expect(shown()).toBe("cde")
  fireEvent.change(screen.getByLabelText("to"), { target: { value: "2026-03-15" } })
  expect(shown()).toBe("cd")
})

it("a filter offers the rows without a value, with those of another filter", () => {
  render(<Tasks start={{ search: "", filters: [{ colId: "owner", values: [] }, { colId: "day", values: [], dates: { period: "month" } }] }} />)
  expect(shown()).toBe("abcd")
  fireEvent.click(screen.getByRole("button", { name: "(empty)" }))
  expect(shown()).toBe("b")
  fireEvent.click(screen.getByRole("button", { name: "Bo" }))
  expect(shown()).toBe("bd")
})
