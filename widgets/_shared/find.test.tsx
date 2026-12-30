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
