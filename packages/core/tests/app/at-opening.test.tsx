/**
 * What a widget saved in the document asks as it opens (src/app/at-opening.tsx):
 * Grist, whether the person can only read, and its site, whether a newer version is out.
 */
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { presets } from "../../src/emulator"
import recording from "../recording/recording.json"

const BASE = "https://widgets.example/widgets/board/"
const UPDATE = [{ version: "0.3.0", path: "v0/" }]

/** A token as Grist makes it (recorded): `holds` is in its second part. */
const token = (holds: unknown) => {
  const part = (value: unknown) => btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
  return `${part({ alg: "HS256", typ: "JWT" })}.${part(holds)}.signature`
}
const EDITOR = token({ ...recording.token["as an editor"], userId: 5, docId: "élève" })
const VIEWER = token({ ...recording.token["as a viewer"], userId: 5, docId: "élève" })

/** The widget as Grist opens it from the document, for the person this token is of. `versions`: what its site answers. */
async function opened({ access = "full", token = EDITOR, versions = UPDATE as unknown, options = {} as Record<string, unknown> }) {
  document.body.innerHTML = `<script data-saved="${BASE}v0/ 1"></script>`
  vi.stubGlobal("__WIDGET_SAVED__", "on a click")
  vi.stubGlobal("__WIDGET_VERSION__", "0.2.0")
  const asked = vi.fn(async (_url: string, _init?: RequestInit) => {
    if (!versions) throw new TypeError("Failed to fetch")
    return { ok: true, json: async () => versions }
  })
  vi.stubGlobal("fetch", asked)
  vi.useFakeTimers({ shouldAdvanceTime: true })
  vi.resetModules()
  const { GristWidgetApp } = await import("../../src/app")
  const { useGrist } = await import("../../src/sdk")
  const { renderWithGrist } = await import("../../src/emulator/testing")
  let w!: ReturnType<typeof useGrist>
  function Widget() {
    w = useGrist()
    return <p>drawn</p>
  }
  const { emulator } = renderWithGrist(<GristWidgetApp App={Widget} options={{ requiredAccess: access as "full" }} />, {
    emulator: { document: { ...presets.todoList(), accessToken: { token, baseUrl: "https://grist.example/api/docs/x", ttlMsecs: 1000 } }, widgetOptions: options },
  })
  await screen.findByText("drawn")
  await act(() => vi.advanceTimersByTimeAsync(1000))
  expect(asked).not.toHaveBeenCalled()
  await act(() => vi.advanceTimersByTimeAsync(2000))
  return { w: () => w, asked, emulator }
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it("tells who can install a newer version, once, from one request that says nothing of the document", async () => {
  const { w, asked } = await opened({})
  expect(asked.mock.calls).toEqual([[`${BASE}versions.json`, { cache: "no-store", signal: undefined }]])
  expect(w().updateAvailable).toBe(true)
  act(() => w().openConfiguration())
  const settings = within(await screen.findByRole("dialog"))
  // A widget that crashed under its settings shows the same part, before them.
  document.body.insertAdjacentHTML("afterbegin", `<div class="gws-settings-offers" tabindex="-1"></div>`)
  fireEvent.click(settings.getByRole("button", { name: "See the update" }))
  expect(document.activeElement).toHaveTextContent("Version 0.3.0 is out.")
  expect(within(document.activeElement as HTMLElement).getByRole("button", { name: "Install 0.3.0" })).toBeEnabled()
  expect(settings.queryByText(/Someone who can edit/)).toBeNull()
})

it("says nothing once turned off, in a setting the widget doesn't see, and looks again once turned on", async () => {
  const { w, asked, emulator } = await opened({ options: { a: 1 } })
  act(() => w().openConfiguration())
  const tell = await screen.findByRole("switch", { name: "Say when a newer version is out" })
  expect(tell).toBeChecked()
  fireEvent.click(tell)
  await waitFor(() => expect(tell).not.toBeChecked())
  expect(w().updateAvailable).toBe(false)
  expect([w().widgetOptions, w().optionsDraft]).toEqual([{ a: 1 }, true])
  expect(emulator.state.widgetOptions).toEqual({ a: 1, __updates: false })
  fireEvent.click(tell)
  await waitFor(() => expect(tell).toBeChecked())
  await act(() => vi.advanceTimersByTimeAsync(3000))
  expect(asked).toHaveBeenCalledTimes(2)
})

it("asks nothing where it is turned off", async () => {
  expect((await opened({ options: { __updates: false } })).asked).not.toHaveBeenCalled()
})

it("asks nothing for someone whose token only reads, and lets them write: a template's visitor has the same, and a copy of their own", async () => {
  const { w, asked } = await opened({ token: VIEWER })
  expect([w().readOnly, w().updateAvailable]).toEqual([false, false])
  expect(asked).not.toHaveBeenCalled()
})

it("works as before with a token it can't read", async () => {
  for (const unread of ["", "t", "a.b.c", token(null), token({}), token({ readOnly: "yes" })]) {
    const { w } = await opened({ token: unread })
    expect([unread, w().readOnly, w().updateAvailable]).toEqual([unread, false, true])
    cleanup()
    vi.useRealTimers()
  }
})

it("tells everyone in a widget that only reads, and who can install it", async () => {
  const { w } = await opened({ access: "read table" })
  expect(w().updateAvailable).toBe(true)
  act(() => w().openConfiguration())
  expect(await screen.findByText("Someone who can edit the document can install it.")).toBeInTheDocument()
  expect(screen.getByRole("button", { name: "Install 0.3.0" })).toBeDisabled()
})

it("says nothing when its site doesn't answer, answers something else, or has nothing newer", async () => {
  for (const versions of [null, { error: 1 }, [{ version: "0.2.0", path: "v0/" }]]) {
    const { w, asked } = await opened({ versions })
    expect(w().updateAvailable).toBe(false)
    expect(asked).toHaveBeenCalledTimes(1)
    cleanup()
    vi.useRealTimers()
  }
})
