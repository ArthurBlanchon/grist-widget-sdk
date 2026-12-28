import { useState } from "react"

import type { DndContextProps } from "@dnd-kit/core"
import { afterEach, beforeAll, expect, it, vi } from "vitest"

import { act, cleanup, fireEvent, installJsdomStubs, render, screen } from "grist-widget-sdk/emulator/testing"

import { GanttFeatureRow, GanttProvider, GanttTimeline } from "."

// dnd-kit tells of a movement once it is drawn, which may be after the drop: here, once the test says so.
const late = vi.hoisted(() => ({ on: false, told: () => {} }))
vi.mock("@dnd-kit/core", async (original) => {
  const { DndContext, ...dnd } = await original<typeof import("@dnd-kit/core")>()
  const Late = ({ onDragMove, ...props }: DndContextProps) => <DndContext {...props} onDragMove={(event) => (late.on ? (late.told = () => onDragMove?.(event)) : onDragMove?.(event))} />
  return { ...dnd, DndContext: Late }
})

beforeAll(installJsdomStubs)
afterEach(cleanup)

const LABELS = { today: "", week: String }
const march = (day: number) => new Date(2026, 2, day)

function Chart({ onMove }: { onMove: (dates: string) => void }) {
  const [[startAt, endAt], setDates] = useState([march(2), march(6)] as const)
  const task = { id: "1", name: "Survey", startAt, endAt, status: { name: "", color: "", textColor: "" } }
  const move = (_: string, start: Date, end: Date) => {
    onMove(`March ${start.getDate()} to ${end.getDate()}`)
    setDates([start, end])
  }
  return (
    <GanttProvider range="daily" from={march(1)} to={march(31)} opensOn={march(1)} labels={LABELS}>
      <GanttTimeline>
        <GanttFeatureRow features={[task]} onTake={() => {}} onMove={move} onOpen={() => {}} visible={{ top: 0, bottom: 100 }} />
      </GanttTimeline>
    </GanttProvider>
  )
}

/** Takes a part of the bar two days further, 50 px each, and lets go: only the first is drawn by then. */
function drag(part: Element, letGo: () => void) {
  const move = (clientX: number) => fireEvent.mouseMove(document, { clientX })
  late.on = false
  fireEvent.mouseDown(part, { button: 0, clientX: 0 })
  for (const x of [11, 50]) move(x)
  late.on = true
  move(100)
  letGo()
  act(() => late.told())
}

it.each([
  ["the bar", "[data-feature]", 4, 8],
  ["its start", "[data-end=left]", 4, 6],
  ["its end", "[data-end=right]", 2, 8],
])("writes the dates where the mouse lets go of %s, and shows no others, after Escape either", (_, part, start, end) => {
  const onMove = vi.fn()
  const { container } = render(<Chart onMove={onMove} />)
  const shown = `Survey, Mar ${start}, 2026 – Mar ${end}, 2026`
  drag(container.querySelector(part)!, () => fireEvent.mouseUp(document))
  expect(onMove.mock.calls).toEqual([[`March ${start} to ${end}`]])
  expect(screen.getByRole("button")).toHaveProperty("title", shown)

  drag(container.querySelector(part)!, () => fireEvent.keyDown(document, { code: "Escape" }))
  expect(onMove).toHaveBeenCalledTimes(1)
  expect(screen.getByRole("button")).toHaveProperty("title", shown)
})
