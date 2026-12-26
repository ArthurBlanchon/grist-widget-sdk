import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { cleanup, fireEvent, installJsdomStubs, renderWithGrist, screen, waitFor } from "grist-widget-sdk/emulator/testing"
import { defineGristWidget } from "grist-widget-sdk"

import { choice, colour, defineSettings, list, number, onOff, text } from "./grist/settings"
import { settingsView } from "./grist/settings-view"

beforeAll(installJsdomStubs)
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const messages = { en: { size: "Size", subject: "Subject", columns: "Columns", limit: "Limit", colour: "Colour", closed: "Closed" } }
const items = [{ id: "a", name: "Ana" }, { id: "b", name: "Bea" }, { id: "c", name: "Cid" }]
const settings = defineSettings(messages, {
  size: number({ label: "size", whole: true, min: 1, max: 500, default: 25 }),
  subject: text({ label: "subject" }),
  board: list({ label: "columns", items: () => items, order: "order", hidden: "hidden", each: { limits: number({ label: "limit", whole: true, min: 1 }), colours: colour({ label: "colour" }), closed: onOff({ label: "closed", default: false }) } }),
})
const widget = defineGristWidget({ name: "settings-test", requiredAccess: "full", optionsVersion: 1 })
const Settings = settingsView(settings)

// @ts-expect-error -- a word the widget's messages don't have
defineSettings(messages, { size: number({ label: "sise" }) })

/** What the options of a document may hold: what this version saved, and what it doesn't know. */
const SAVED = { size: 40, hidden: ["gone"], limits: { a: 3, gone: 2, b: "many" }, colours: { a: "category-9" }, closed: ["gone", 3], newer: { kept: true } }

function open(widgetOptions: Record<string, unknown> = SAVED, readOnly = false) {
  const { emulator } = renderWithGrist(<Settings />, { widget, readOnly, emulator: { widgetInteraction: { access_level: "full" }, widgetOptions } })
  const type = async (name: string, value: string) => {
    const box = await screen.findByLabelText(name)
    fireEvent.change(box, { target: { value } })
    fireEvent.blur(box)
  }
  return { type, options: () => emulator.state.widgetOptions as Record<string, unknown> }
}

describe("a widget's settings", () => {
  it("are read as values they take, whatever the document holds", () => {
    expect(settings.read(SAVED)).toEqual({ size: 40, subject: "", board: { order: [], hidden: ["gone"], limits: { a: 3, gone: 2 }, colours: {}, closed: ["gone"] } })
    expect(settings.read({ size: 0.5, subject: 3, order: "a", limits: ["a"] })).toEqual(settings.read(null))
  })

  it("say their words as they are given, in a widget that has no messages", async () => {
    const own = defineSettings({ show: choice({ label: "Rows to show", of: ["Late", "All"], default: "All" }) })
    const Settings = settingsView(own)
    const { emulator } = renderWithGrist(<Settings />, { widget, emulator: { widgetInteraction: { access_level: "full" } } })
    fireEvent.change(await screen.findByLabelText("Rows to show"), { target: { value: "Late" } })
    await waitFor(() => expect(own.read(emulator.state.widgetOptions as Record<string, unknown>)).toEqual({ show: "Late" }))
  })

  it("save what was changed only: two quick changes both land, and what this version doesn't know stays", async () => {
    const { type, options } = open()
    fireEvent.click(await screen.findByRole("switch", { name: "Ana: Shown" }))
    fireEvent.click(screen.getByRole("switch", { name: "Cid: Shown" }))
    fireEvent.click(screen.getByRole("switch", { name: "Bea: Closed" }))
    fireEvent.click(screen.getByRole("button", { name: "Move Bea up" }))
    await type("Cid: Limit", "5")
    await waitFor(() => expect(options()).toMatchObject({ limits: { c: 5 } }))
    expect(options()).toMatchObject({ ...SAVED, hidden: ["gone", "a", "c"], order: ["b", "a", "c"], closed: ["gone", "b"], limits: { ...SAVED.limits, c: 5 } })
    // Back to its default, an option leaves the document.
    fireEvent.click(screen.getByRole("button", { name: "Size: back to the default" }))
    await waitFor(() => expect(options().size).toBeUndefined())
    expect(options()).toMatchObject({ newer: { kept: true } })
  })

  it("save what is typed when the pointer leaves the widget, and keep it in the box: a click on another page of the document takes the widget away", async () => {
    const { options } = open()
    const box = await screen.findByLabelText<HTMLInputElement>("Subject")
    const type = (value: string) => fireEvent.change(box, { target: { value } })
    type("Hello ")
    fireEvent.pointerLeave(document.documentElement)
    await waitFor(() => expect(options()).toMatchObject({ subject: "Hello" }))
    expect(box.value).toBe("Hello ")
    type("Hello you")
    fireEvent.keyDown(box, { key: "Escape" })
    await waitFor(() => expect(options().subject).toBeUndefined())
    expect(box.value).toBe("")
  })

  it("refuse what they don't take, and say what they expect", async () => {
    const { type, options } = open()
    // Said while typing: closing the settings leaves no time to.
    fireEvent.change(await screen.findByLabelText("Size"), { target: { value: "2.5" } })
    expect(screen.getByRole("alert").textContent).toBe("Enter a whole number from 1 to 500.")
    await type("Size", "2.5")
    await type("Ana: Limit", "0")
    expect((await screen.findAllByRole("alert")).map((el) => el.textContent)).toEqual(["Enter a whole number from 1 to 500.", "Ana: Enter a whole number, 1 or more."])
    expect(options()).toEqual(SAVED)
    // Back to its default, what was typed goes too.
    fireEvent.click(screen.getByRole("button", { name: "Size: back to the default" }))
    await waitFor(() => expect(screen.getByLabelText("Size")).toHaveProperty("value", "25"))
    expect(screen.getAllByRole("alert")).toHaveLength(1)
    // One Grist refuses goes back as it was, and says why.
    vi.spyOn((window as unknown as { grist: { setOptions: () => Promise<void> } }).grist, "setOptions").mockRejectedValue(new Error("Access denied"))
    await type("Subject", "Hello")
    expect(await screen.findByText("Grist did not save the settings: Access denied")).toBeTruthy()
    expect(screen.getByLabelText("Subject")).toHaveProperty("value", "")
  })

  it("offer no way back to the defaults before a list's items are there: the view would open on it", async () => {
    const Early = settingsView(defineSettings(messages, { board: list({ label: "columns", items: () => [], order: "order", hidden: "hidden", each: {} }) }))
    renderWithGrist(<Early />, { widget, emulator: { widgetInteraction: { access_level: "full" }, widgetOptions: SAVED } })
    await screen.findByText("Columns")
    expect(screen.queryByRole("button")).toBeNull()
  })

  it("can't be changed in a document open read-only", async () => {
    open(SAVED, true)
    await screen.findByLabelText("Size")
    const enabled = [...document.querySelectorAll("button, input, [role=switch]")].filter((el) => !el.matches(":disabled, [aria-disabled=true], [aria-hidden=true]"))
    expect(enabled).toEqual([])
  })
})
