/** A widget's first screen (src/app/first-screen.tsx): what reaches the document before the person agrees, and once they do. */
import { act, cleanup, screen, waitFor } from "@testing-library/react"
import { useEffect, type ComponentType } from "react"
import { afterEach, expect, it, vi } from "vitest"

import { defineFirstScreen, GristWidgetApp, type FirstScreenProps } from "../../src/app"
import { eventsOf, renderWithGrist } from "../../src/emulator/testing"
import { useGrist, type GristWidgetColumnMap } from "../../src/sdk"

const PICKED = { Title: "Name", Tags: ["Kind"] }

/** The widget on its first screen, which shows the preview alone. */
function open(App: ComponentType) {
  let last: FirstScreenProps
  const FirstScreen = defineFirstScreen(function Screen(props) {
    useEffect(() => void (last = props))
    return <>{props.preview(PICKED)}</>
  })
  const columns = [{ name: "Title", type: "Text" }, { name: "Tags", allowMultiple: true }]
  const { emulator } = renderWithGrist(<GristWidgetApp App={App} FirstScreen={FirstScreen} options={{ requiredAccess: "full", columns }} />, {
    emulator: {
      document: {
        generatedAt: "1970-01-01T00:00:00.000Z",
        docName: "Test",
        mode: "schema+data",
        tables: { Tasks: { columns: { Name: { type: "Text" }, Kind: { type: "Text" } }, rows: [{ id: 1, Name: "Paint", Kind: "home" }] } },
      },
    },
  })
  return { emulator, choose: (columns: GristWidgetColumnMap = PICKED) => act(() => last.choose(columns)) }
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it("lets nothing out of the preview, whatever the widget does by itself", async () => {
  const outcomes: string[] = []
  function Busy() {
    const w = useGrist<{ Title: string }>()
    const title = w.mappedRecords?.[0]?.Title
    useEffect(() => {
      if (!title) return
      const writes = [
        w.updateRecord(1, { Title: "x" }),
        w.addRecord({ Title: "x" }),
        w.table.create({ fields: { Name: "x" } }),
        w.getTable("Tasks").destroy(1),
        w.write((writes) => writes.remove("Tasks", 1)),
        w.applyActions([["RemoveRecord", "Tasks", 1]]),
        w.uploadAttachment(new Blob(["x"])),
        w.setWidgetOptions({ x: 1 }),
        w.patchWidgetOptions({ x: 1 }),
      ]
      const others = [w.setCursorPosition({ rowId: 1 }), w.setLinkedRowSelection([1]), w.fetchWithAuth("/apply", { method: "POST" })]
      void Promise.allSettled(writes).then((all) => Promise.allSettled(others).then(() => outcomes.push(...all.map(({ status }) => status))))
      // oxlint-disable-next-line react/exhaustive-deps -- once, with the rows there
    }, [title])
    return <p>{title}</p>
  }
  vi.stubGlobal("fetch", async () => new Response("{}"))
  const { emulator } = open(Busy)
  const token = vi.spyOn(grist.docApi, "getAccessToken")
  const linked = vi.spyOn(grist, "setSelectedRows")
  expect(await screen.findByText("Paint")).toBeInTheDocument()
  await waitFor(() => expect(outcomes).toEqual(Array(9).fill("rejected")))
  expect(eventsOf(emulator).map(({ type }) => type).filter((type) => ["user-action", "options-change", "cursor-change", "data-change"].includes(type))).toEqual([])
  expect(linked).not.toHaveBeenCalled()
  expect(token.mock.calls).toEqual([[{ readOnly: true }]])
})

it("keeps the columns chosen in the widget's own place, by their row in Grist, and in none when two could be it", async () => {
  const { emulator, choose } = open(() => null)
  await waitFor(() => expect(eventsOf(emulator).some(({ type }) => type === "ready")).toBe(true))
  const place = (more = {}) => JSON.stringify({ chartType: "bar", customView: JSON.stringify({ url: window.location.href, access: "full", columnsMapping: null, widgetOptions: { by: 1 }, ...more }) })
  const sections = (options: string[], tables = options.map(() => 2)) => ({ id: options.map((_, i) => i + 1), tableRef: tables, parentKey: options.map(() => "custom"), options })
  const tables: Record<string, Record<string, unknown[]>> = {
    _grist_Tables: { id: [1, 2], tableId: ["Other", "Tasks"] },
    _grist_Tables_column: { id: [4, 5, 6, 7, 8], parentId: [1, 2, 2, 1, 2], colId: ["Name", "Name", "Kind", "Kind", "Count"], type: ["Text", "Text", "Text", "Text", "Int"] },
  }
  vi.spyOn(grist.docApi, "fetchTable").mockImplementation(async (id: string) => tables[id] as never)
  const apply = vi.spyOn(grist.docApi, "applyUserActions").mockResolvedValue({} as never)

  tables._grist_Views_section = sections([place(), place()])
  expect(await choose()).toBe(false)
  expect(apply).not.toHaveBeenCalled()

  // Grist would take it for no column at all.
  await expect(choose({ ...PICKED, Title: "Count" })).rejects.toThrow("Count")
  expect(apply).not.toHaveBeenCalled()

  // Of another table, with columns already (hidden from this person, maybe), and without its access: none is this one.
  tables._grist_Views_section = sections([place(), place(), place({ columnsMapping: { Title: 6 } }), place({ access: "none" })], [1, 2, 2, 2])
  expect(await choose()).toBe(true)
  expect(apply.mock.calls.map(([actions]) => actions)).toEqual([[["UpdateRecord", "_grist_Views_section", 2, { options: place({ columnsMapping: { Title: 5, Tags: [6] } }) }]]])
})
