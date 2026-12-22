import { afterEach, describe, expect, it, vi } from "vitest"
import React from "react"
import { cleanup } from "@testing-library/react"

import { defineGristWidget, type GristWidgetDemo } from "../../src/sdk"
import { expectVolume, VOLUME_NODES, VOLUME_TIMEOUT_MS } from "../../src/emulator/testing"
import { VOLUME_ROWS, volumeDocument } from "../../src/emulator/testing/volume"

afterEach(cleanup)

const widget = defineGristWidget({
  title: "Probe",
  description: "Probe",
  requiredAccess: "read table",
  columns: [
    { name: "Label", type: "Text" },
    { name: "Values", type: "Numeric", allowMultiple: true },
    { name: "Owner", type: "Ref:People", optional: true },
  ],
})

const demo: GristWidgetDemo = {
  tables: {
    Sales: {
      columns: { Month: "Text", Revenue: "Numeric", Costs: "Numeric", Owner: "Ref:People", Day: "Date", Tags: "ChoiceList", Files: "Attachments" },
      choices: { Tags: ["a", "b"] },
      rows: [
        { Month: "Jan", Revenue: 10, Costs: 4, Owner: 2, Day: "2026-12-01", Tags: ["a"], Files: ["x.pdf"] },
        { Month: "Feb", Revenue: 12, Costs: 5, Owner: 1, Day: "2026-12-02", Tags: [], Files: [] },
      ],
    },
    People: { columns: { Name: "Text" }, rows: [{ Name: "Ada" }, { Name: "Linus" }] },
  },
  mapping: { Label: "Month", Values: ["Revenue", "Costs"] },
}

describe("volumeDocument", () => {
  it("repeats the widget's table, keeps the others, and maps as the demo does", () => {
    const { document, mapping } = volumeDocument(widget, demo, 5)
    expect(document.tables.Sales!.rows!.map((r) => r.Month)).toEqual(["Jan", "Feb", "Jan", "Feb", "Jan"])
    expect(document.tables.People!.rows).toHaveLength(2)
    // Several columns under one declared column; a same-named one by name.
    expect(mapping).toEqual({ Label: "Month", Values: ["Revenue", "Costs"], Owner: "Owner" })
  })

  it("stores cells as Grist does, and a reference shows its target's first column", () => {
    const { document } = volumeDocument(widget, demo, 2)
    const [first, second] = document.tables.Sales!.rows!
    expect(first).toMatchObject({ id: 1, Day: Date.UTC(2026, 11, 1) / 1000, Tags: ["L", "a"], Files: null, Owner: 2 })
    expect(second).toMatchObject({ Tags: null, Files: null })
    const owner = document.tables.Sales!.columns!.Owner!
    expect(owner.visibleColRef).toBe(document.tables.People!.columns!.Name!.colRef)
    expect(document.selection).toEqual({ tableId: "Sales", rowId: 1 })
  })

  it("makes a column's value distinct on every row when asked: the worst case for grouping", () => {
    const { document } = volumeDocument(widget, demo, 3, { unique: ["Month"] })
    expect(document.tables.Sales!.rows!.map((r) => r.Month)).toEqual(["Jan 1", "Feb 2", "Jan 3"])
  })

  it("says so when the demo's table is missing or empty", () => {
    expect(() => volumeDocument(widget, { ...demo, table: "Nope" })).toThrow(/no table Nope/)
    expect(() => volumeDocument(widget, { tables: { Sales: { ...demo.tables.Sales!, rows: [] } } })).toThrow(/has no rows/)
  })
})

describe("expectVolume", () => {
  /** A widget that makes `perRow` DOM nodes for each of its first `shown` rows. */
  function Probe({ shown, perRow = 1 }: { shown: number; perRow?: number }) {
    const rows = widget.useGrist().mappedRecords ?? []
    return (
      <ul aria-label={`${rows.length} rows`}>
        {rows.slice(0, shown).map((r) => (
          <li key={r.id}>{Array.from({ length: perRow - 1 }, (_, i) => <i key={i} />)}{String(r.Label)}</li>
        ))}
      </ul>
    )
  }

  it("resolves to the DOM nodes of a widget that shows a window of its 5,000 rows", async () => {
    const nodes = await expectVolume(<Probe shown={100} />, widget, demo)
    expect(document.querySelector("ul")!.getAttribute("aria-label")).toBe(`${VOLUME_ROWS} rows`)
    expect(nodes).toBeGreaterThan(100)
    expect(nodes).toBeLessThanOrEqual(VOLUME_NODES)
  }, VOLUME_TIMEOUT_MS)

  it("counts a widget of one heading, or of a lone canvas: what it draws is its own", async () => {
    function Title() {
      return <h1>{widget.useGrist().mappedRecords?.length}</h1>
    }
    expect(await expectVolume(<Title />, widget, demo)).toBeLessThan(10)
    expect(document.querySelector("h1")!.textContent).toBe(String(VOLUME_ROWS))
    cleanup()
    expect(await expectVolume(<div><canvas /></div>, widget, demo)).toBeLessThan(10)
  }, VOLUME_TIMEOUT_MS)

  it("waits for a widget that returns null before it draws its rows", async () => {
    function Late() {
      const [ready, setReady] = React.useState(false)
      React.useEffect(() => {
        const timer = setTimeout(() => setReady(true), 1500)
        return () => clearTimeout(timer)
      }, [])
      return ready ? <Probe shown={VOLUME_NODES + 1} /> : null
    }
    await expect(expectVolume(<Late />, widget, demo)).rejects.toThrow(/^volume: \d+ DOM nodes for 5000 rows/)
  }, VOLUME_TIMEOUT_MS)

  it("throws, with the count, for a widget over the budget", async () => {
    await expect(expectVolume(<Probe shown={VOLUME_NODES + 1} />, widget, demo)).rejects.toThrow(
      new RegExp(`^volume: \\d+ DOM nodes for ${VOLUME_ROWS} rows; the budget is ${VOLUME_NODES}$`),
    )
  }, VOLUME_TIMEOUT_MS)

  it("throws for a widget that throws: the SDK's crash screen is not the widget", async () => {
    // The SDK throws the widget's error again outside React; taken here, as a test's runner would report it.
    const uncaught: unknown[] = []
    const take = (e: ErrorEvent) => {
      e.preventDefault()
      uncaught.push(e.error)
    }
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    window.addEventListener("error", take)
    function Broken(): never {
      throw new Error("too many rows")
    }
    try {
      await expect(expectVolume(<Broken />, widget, demo)).rejects.toThrow(/^volume: the widget threw with 5000 rows/)
      expect(uncaught.map(String)).toContain("Error: too many rows")
    } finally {
      window.removeEventListener("error", take)
      vi.restoreAllMocks()
    }
  }, VOLUME_TIMEOUT_MS)
})
