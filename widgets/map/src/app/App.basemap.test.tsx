import "@testing-library/jest-dom/vitest"
import { act } from "react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { cleanup, installJsdomStubs, renderWithGrist, screen, waitFor } from "grist-widget-sdk/emulator/testing"

import App, { widget } from "./App"

/** MapLibre needs WebGL, which jsdom lacks: a map that records what it is asked, and fires what the test fires. */
const { maps, FakeMap } = vi.hoisted(() => {
  const maps: InstanceType<typeof FakeMap>[] = []
  class FakeMap {
    handlers = new Map<string, Set<(e?: unknown) => void>>()
    styles: unknown[] = []
    layers: string[] = []
    countColor: unknown
    constructor(options: { style: unknown }) {
      this.styles.push(options.style)
      maps.push(this)
    }
    on(type: string, a: unknown, b?: unknown) {
      const handler = (b ?? a) as (e?: unknown) => void
      const key = b ? `${type}:layer` : type
      this.handlers.set(key, (this.handlers.get(key) ?? new Set()).add(handler))
    }
    off(type: string, a: unknown, b?: unknown) {
      this.handlers.get(b ? `${type}:layer` : type)?.delete((b ?? a) as () => void)
    }
    fire(type: string) {
      for (const handler of [...(this.handlers.get(type) ?? [])]) handler({ error: new Error("Failed to fetch") })
    }
    setStyle(style: unknown) {
      this.styles.push(style)
    }
    addSource() {}
    getSource() {}
    removeSource() {}
    addLayer({ id, paint }: { id: string; paint?: Record<string, unknown> }) {
      this.layers.push(id)
      if (id.startsWith("cluster-count-")) this.countColor = paint?.["text-color"]
    }
    getLayer() {}
    removeLayer() {}
    remove() {}
  }
  return { maps, FakeMap }
})
vi.mock("maplibre-gl", () => ({ Map: FakeMap, setWorkerUrl() {} }))

beforeAll(async () => {
  installJsdomStubs()
  // Loaded before the first test: App loads it on demand, which takes longer than waitFor on a busy machine.
  await import("./MapView")
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  maps.length = 0
})

let emulator: ReturnType<typeof renderWithGrist>["emulator"]
const MAPPING = { Latitude: "Latitude", Longitude: "Longitude", Label: "Label", Category: "Category" }

async function setup() {
  emulator = renderWithGrist(<App />, { widget, rows: [{ Latitude: 45.76, Longitude: 4.84, Label: "Lyon", Category: "Shop" }] }).emulator
  emulator.setColumnMappings(MAPPING)
  await waitFor(() => expect(maps).toHaveLength(1))
  return maps[0]!
}

const notice = () => screen.queryByText(/The base map can't be reached/)

describe("Map on a stand-in for MapLibre", () => {
  it("AC-12 draws the points without the base map, and says so, when its host is blocked", async () => {
    const map = await setup()
    expect(map.styles).toEqual([expect.stringContaining("basemaps.cartocdn.com")])
    act(() => map.fire("error"))
    expect(map.styles.at(-1)).toEqual({ version: 8, sources: {}, layers: [] })
    expect(notice()).toBeInTheDocument()
    act(() => {
      map.fire("styledata")
      map.fire("load")
    })
    await waitFor(() => expect(map.layers.some((id) => id.startsWith("unclustered-point-"))).toBe(true))

    // Mapped again later: another map, which may reach its base map.
    act(() => emulator.setColumnMappings({}))
    expect(await screen.findByText(/Map a Latitude/)).toBeInTheDocument()
    act(() => emulator.setColumnMappings(MAPPING))
    await waitFor(() => expect(maps).toHaveLength(2))
    expect(notice()).toBeNull()
  })

  it.each([
    ["black", "orange", [228, 98, 18, 255]],
    ["white", "blue", [17, 72, 179, 255]],
  ])("AC-3 writes a cluster's number in %s on %s", async (text, _, fill) => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      clearRect() {},
      fillRect() {},
      getImageData: () => ({ data: fill }),
    } as unknown as CanvasRenderingContext2D)
    const map = await setup()
    act(() => {
      map.fire("styledata")
      map.fire("load")
    })
    await waitFor(() => expect(map.countColor).toBe(text))
  })

  it("AC-12 does the same when the host never answers, but not for a tile that fails later", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"], shouldAdvanceTime: true })
    const silent = await setup()
    act(() => void vi.advanceTimersByTime(10_000))
    expect(silent.styles).toHaveLength(2)
    expect(notice()).toBeInTheDocument()

    cleanup()
    maps.length = 0
    const reached = await setup()
    act(() => {
      reached.fire("style.load")
      reached.fire("error")
      vi.advanceTimersByTime(10_000)
    })
    expect(reached.styles).toHaveLength(1)
    expect(notice()).toBeNull()
  })
})
