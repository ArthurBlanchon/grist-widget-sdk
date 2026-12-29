/**
 * Regression: selected row must survive the window where `recordEvent` has
 * delivered (or replayed) a payload but `docApi` is still null during handshake.
 *
 * A mount-time effect that cleared selection whenever `docApi` was falsy wiped
 * the BehaviorSubject replay and left `w.mode === "empty"` in the playground
 * iframe path even though Grist had already pushed the cursor row.
 */

import "@testing-library/jest-dom/vitest"
import { describe, expect, it, vi } from "vitest"
import React from "react"
import { act, render, screen, waitFor } from "@testing-library/react"

import {
  GristBoundary,
  GristWidgetProvider,
  gristCellText,
  useGrist,
} from "../../src/sdk"
import { createGristEmulator } from "../../src/emulator"
import { presets } from "../../src/emulator"
import { recordStream, recordsStream } from "../../src/sdk/runtime/host"
import { resetGristForTests } from "../../src/sdk/use-grist"

function fakeIframeContext(): void {
  if (typeof window === "undefined") return
  if (window.self !== window.top) return
  try {
    Object.defineProperty(window, "top", {
      configurable: true,
      get: () => ({}),
    })
  } catch {
    // jsdom may block redefinition
  }
}

function resetGristTestIsolation(): void {
  fakeIframeContext()
  resetGristForTests()
}

function SelectionProbe() {
  const s = useGrist()
  return (
    <div>
      <span data-testid="mode">{s.mode}</span>
      <span data-testid="record-id">{s.record?.id ?? ""}</span>
      <span data-testid="record-title">{gristCellText(s.record?.cells.title ?? { kind: "empty" })}</span>
    </div>
  )
}

function HelloWorldProbe() {
  const w = useGrist()
  if (w.mode === "empty") return <p data-testid="view">empty</p>
  return <p data-testid="view">row:{String(w.record?.id)}</p>
}

describe("selection initial record (regression)", () => {
  it("keeps recordEvent cache replay while docApi is still null", async () => {
    resetGristTestIsolation()
    recordStream.emit({
      record: { id: 42, title: "Cached before ready" },
      mappings: null,
    })

    const emulator = createGristEmulator({ document: presets.blank() })
    try {
      render(
        <GristWidgetProvider options={{ requiredAccess: "read table" }}>
          <SelectionProbe />
        </GristWidgetProvider>
      )

      await waitFor(() => {
        expect(screen.getByTestId("record-id")).toHaveTextContent("42")
        expect(screen.getByTestId("mode")).toHaveTextContent("row")
        expect(screen.getByTestId("record-title")).toHaveTextContent("Cached before ready")
      })
    } finally {
      emulator.dispose()
    }
  })

  it("useGrist() updates record id when the host cursor changes", async () => {
    resetGristTestIsolation()

    const emulator = createGristEmulator({ document: presets.todoList() })
    try {
      render(
        <GristWidgetProvider options={{ requiredAccess: "read table" }}>
          <GristBoundary>
            <HelloWorldProbe />
          </GristBoundary>
        </GristWidgetProvider>
      )

      await waitFor(() => {
        expect(screen.getByTestId("view")).toHaveTextContent("row:1")
      })

      emulator.selectRow(2)
      await waitFor(() => {
        expect(screen.getByTestId("view")).toHaveTextContent("row:2")
      })
    } finally {
      emulator.dispose()
    }
  })

  it("leaves the row before when Grist's cursor is on none, and one that comes late", async () => {
    resetGristTestIsolation()
    const emulator = createGristEmulator({ document: presets.todoList() })
    const listen = vi.spyOn(grist, "on")
    try {
      render(
        <GristWidgetProvider options={{ requiredAccess: "read table" }}>
          <SelectionProbe />
        </GristWidgetProvider>
      )
      await waitFor(() => expect(screen.getByTestId("record-id")).toHaveTextContent("1"))
      const message = (rowId: unknown) =>
        act(async () => {
          for (const [event, told] of listen.mock.calls) if (event === "message") told({ tableId: "Tasks", rowId, dataChange: true })
        })
      await message(2)
      await waitFor(() => expect(screen.getByTestId("record-id")).toHaveTextContent("2"))
      // A summary table has no empty line: no row at all, and Grist's plugin API says nothing.
      await message(undefined)
      expect([screen.getByTestId("mode").textContent, screen.getByTestId("record-id").textContent]).toEqual(["empty", ""])
      await message(1)
      await waitFor(() => expect(screen.getByTestId("record-id")).toHaveTextContent("1"))
      // The answer about row 2, once the cursor is on the empty line.
      await message("new")
      await act(async () => emulator.selectRow("new"))
      await act(async () => emulator.selectRow(2))
      expect([screen.getByTestId("mode").textContent, screen.getByTestId("record-id").textContent]).toEqual(["new-row", ""])
    } finally {
      listen.mockRestore()
      emulator.dispose()
    }
  })

  it("hello-world shell sees the host row after handshake (useGrist)", async () => {
    resetGristTestIsolation()

    const emulator = createGristEmulator({ document: presets.todoList() })
    try {
      render(
        <GristWidgetProvider options={{ requiredAccess: "read table" }}>
          <GristBoundary>
            <HelloWorldProbe />
          </GristBoundary>
        </GristWidgetProvider>
      )

      await waitFor(() => {
        expect(screen.getByTestId("view")).toHaveTextContent("row:1")
      })
    } finally {
      emulator.dispose()
    }
  })

  it("form-edit shell sees mapped row when column mappings are configured", async () => {
    resetGristTestIsolation()

    const emulator = createGristEmulator({ document: presets.todoList() })
    emulator.setColumnMappings({
      Title: "title",
      Description: "title",
      Done: "done",
      Priority: "priority",
    })

    function FormEditProbe() {
      const w = useGrist<{ Title?: string }>()
      if (!w.columnMappingStatus.ok) {
        return <span data-testid="view">mapping</span>
      }
      if (w.mode === "empty") return <span data-testid="view">empty</span>
      return (
        <span data-testid="view">
          row:{String(w.record?.id)}:{String(w.mappedRecord?.Title ?? "")}
        </span>
      )
    }

    try {
      render(
        <GristWidgetProvider
          options={{
            requiredAccess: "full",
            columns: [
              { name: "Title", type: "Text" },
              { name: "Description", type: "Text", optional: true },
              { name: "Done", type: "Bool" },
              { name: "Priority", type: "Text", optional: true },
            ],
          }}
        >
          <GristBoundary>
            <FormEditProbe />
          </GristBoundary>
        </GristWidgetProvider>
      )

      await waitFor(() => {
        expect(screen.getByTestId("view")).toHaveTextContent("row:1:Buy milk")
      })
    } finally {
      emulator.dispose()
    }
  })
  it("takes no row at first for rows still to come: a real Grist answers before its table has loaded", async () => {
    resetGristTestIsolation()
    recordsStream.emit({ records: { id: [] }, mappings: null })
    const emulator = createGristEmulator({ document: presets.todoList() })
    const seen: (number | null)[] = []
    function RowsProbe() {
      const { records } = useGrist()
      seen.push(records && records.length)
      return <p data-testid="rows">{records?.length}</p>
    }
    try {
      render(
        <GristWidgetProvider options={{ requiredAccess: "read table" }}>
          <RowsProbe />
        </GristWidgetProvider>
      )
      await waitFor(() => expect(screen.getByTestId("rows")).not.toBeEmptyDOMElement())
      expect(seen).not.toContain(0)
    } finally {
      emulator.dispose()
    }
  })
})
