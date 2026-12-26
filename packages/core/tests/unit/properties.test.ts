/**
 * Property-based tests (fast-check) of the SDK's pure functions that read
 * what Grist sends: whatever value a cell, an option or a message holds,
 * they return a result and never throw, and what is written reads back.
 *
 * OpenSSF Scorecard counts these as fuzzing (its Fuzzing check).
 */
import fc from "fast-check"
import { describe, expect, it } from "vitest"

import { contrast, shadcnTheme, type ReadColor, type Rgb } from "../../src/app/grist-theme"
import { gristInputText, parseGristInput } from "../../src/sdk/helpers/grist-input"
import { readGristCell, storeGristValue } from "../../src/sdk/helpers/grist-cell"
import { gristCellText } from "../../src/sdk/helpers/grist-cell-text"
import { parseGristWidgetOptionsCell } from "../../src/sdk/helpers/grist-widget-options"
import { parseGristThemePayload } from "../../src/sdk/helpers/grist-theme-payload"
import { gristCellValue } from "../../src/sdk/runtime/rows"
import { stableJson } from "../../src/sdk/runtime/runtime"

const COLUMN_TYPES = ["Text", "Numeric", "Int", "Bool", "Date", "DateTime:Europe/Paris", "Ref:People", "RefList:People", "ChoiceList", "Attachments", "Any"]
const columnType = fc.option(fc.constantFrom(...COLUMN_TYPES), { nil: undefined })
/** A Grist marshalled tuple with any payload: `["L", ...]`, `["D", ...]`, `["E", ...]`... */
const tuple = fc.tuple(fc.constantFrom("E", "L", "D", "d", "R", "r", "P", "O", "C", "U"), fc.array(fc.anything(), { maxLength: 4 })).map(([tag, rest]) => [tag, ...rest])
const cell = fc.oneof(fc.anything(), tuple)
/** Valid dates on whole seconds, within what Grist stores. */
const date = fc.date({ min: new Date("1900-01-01T00:00:00Z"), max: new Date("2200-01-01T00:00:00Z"), noInvalidDate: true }).map((d) => new Date(Math.floor(d.getTime() / 1000) * 1000))
const rowId = fc.integer({ min: 1, max: 2 ** 31 - 1 })

describe("reading what Grist sends never throws", () => {
  it("readGristCell and gristCellText, for any cell and column type", () => {
    fc.assert(fc.property(cell, columnType, (raw, type) => {
      expect(typeof gristCellText(readGristCell(raw, type), { type })).toBe("string")
    }))
  })

  it("parseGristWidgetOptionsCell returns a plain object or undefined, for any value or string", () => {
    fc.assert(fc.property(fc.oneof(fc.anything(), fc.string(), fc.json()), (raw) => {
      const parsed = parseGristWidgetOptionsCell(raw)
      expect(parsed === undefined || (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed))).toBe(true)
    }))
  })

  it("parseGristThemePayload returns light, dark or null", () => {
    const payload = fc.oneof(fc.anything(), fc.record({ theme: fc.oneof(fc.anything(), fc.record({ appearance: fc.anything() })) }))
    fc.assert(fc.property(payload, (p) => {
      expect([null, "light", "dark"]).toContain(parseGristThemePayload(p))
    }))
  })
})

describe("what is written reads back", () => {
  it("the text put in a box reads back as the cell's number, in any locale, and as its time, on any clock", () => {
    // en-DK writes amounts in euros with the signs it writes numbers with, swapped.
    const locale = fc.constantFrom("en-US", "fr-FR", "de-DE", "de-CH", "de-AT", "en-IN", "ja-JP", "sv-SE", "ar-EG", "fa-IR", "en-DK")
    fc.assert(fc.property(fc.double({ noDefaultInfinity: true, noNaN: true }), locale, fc.constantFrom(undefined, "EUR"), (n, locale, currency) => {
      const column = { type: "Numeric" }
      const settings = { locale, currency }
      expect(parseGristInput(column, gristInputText(column, n, settings), settings)).toEqual({ ok: true, value: n === 0 ? 0 : n })
    }))
    fc.assert(fc.property(date, fc.constantFrom("UTC", "Asia/Kolkata", "Asia/Tokyo", "America/Bogota"), (d, zone) => {
      const column = { type: `DateTime:${zone}` }
      expect(parseGristInput(column, gristInputText(column, d))).toEqual({ ok: true, value: d })
    }))
  })

  it("a value written to a column is the value read there", () => {
    const text = fc.string({ minLength: 1 })
    const day = date.map((d) => d.toISOString().slice(0, 10))
    // A first choice "L" (#133) or "E" (#135) included.
    const choices = fc.array(fc.oneof(fc.constant("L"), fc.constant("E"), text), { minLength: 1, maxLength: 8 })
    const written = fc.oneof(
      fc.tuple(fc.constantFrom("Text", "Choice"), text),
      fc.tuple(fc.constant("Date"), day),
      fc.tuple(fc.constantFrom("DateTime:UTC", "DateTime:Asia/Kolkata"), date),
      fc.tuple(fc.constant("Ref:People"), rowId),
      fc.tuple(fc.constantFrom("RefList:People", "Attachments"), fc.array(rowId, { minLength: 1, maxLength: 8 })),
      fc.tuple(fc.constant("ChoiceList"), choices)
    )
    fc.assert(fc.property(written, ([type, value]) => {
      const stored = storeGristValue(value, type)
      if (!stored.ok) throw new Error(`${type} refused ${JSON.stringify(value)}`)
      const read = readGristCell(stored.stored, type)
      expect(gristCellValue(read, type)).toEqual(value)
      expect(storeGristValue(read, type)).toEqual(stored)
    }))
  })
})

describe("stableJson", () => {
  it("is the same with an object's keys in reverse order, and parses back to the value", () => {
    fc.assert(fc.property(fc.jsonValue(), (value) => {
      const shuffled = JSON.parse(JSON.stringify(value), (_k, v: unknown) =>
        v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).reverse()) : v
      ) as unknown
      expect(stableJson(shuffled)).toBe(stableJson(value))
      expect(JSON.parse(stableJson(value))).toEqual(JSON.parse(JSON.stringify(value)))
    }))
  })
})

describe("Grist's theme stays readable", () => {
  // What Grist 1.7.22 sends, and the catalog's own colours for the names it wouldn't.
  const GRIST = {
    light: { "bg-default": "#ffffff", body: "#262633", secondary: "#929299", "bg-secondary": "#f7f7f7", decoration: "#d9d9d9", "decoration-secondary": "#e8e8e8", error: "#d0021b", "error-light": "#ff6666" },
    dark: { "bg-default": "#32323f", body: "#efefef", secondary: "#a4a4b1", "bg-secondary": "#262633", decoration: "#70707d", "decoration-secondary": "#60606d", error: "#d0021b", "error-light": "#ff6666" },
  }
  const OWN: Record<string, Record<string, string>> = {
    light: { background: "#ffffff", foreground: "#0a0a0a", muted: "#f5f5f5", "muted-foreground": "#737373", primary: "#171717", border: "#e5e5e5", input: "#e5e5e5", destructive: "#e7000b" },
    dark: { background: "#0a0a0a", foreground: "#fafafa", muted: "#262626", "muted-foreground": "#a1a1a1", primary: "#e5e5e5", border: "#282828", input: "#2f2f2f", destructive: "#ff6467" },
  }
  const CHARTS = ["#1148b3", "#e46212", "#04a68e", "#af78f2", "#950259"]
  const hex = (css: string): Rgb => [1, 3, 5].map((i) => parseInt(css.slice(i, i + 2), 16)) as unknown as Rgb
  const TEXT = [
    ["foreground", ["background", "card", "popover", "muted", "accent"]],
    ["muted-foreground", ["background", "card", "popover", "muted", "accent"]],
    ["primary", ["background", "card", "muted"]],
    ["destructive", ["background", "card", "muted"]],
    ["primary-foreground", ["primary"]],
  ] as const
  const CONTROLS = [
    ["input", ["background", "card"]],
    ["ring", ["background", "card"]],
    ...[1, 2, 3, 4, 5].map((n) => [`chart-${n}`, ["background"]] as const),
  ] as const

  it("text reaches 4.5:1 and controls 3:1, whatever main colour an organisation picks and whatever name Grist drops", () => {
    const color = fc.tuple(fc.nat(255), fc.nat(255), fc.nat(255)).map((c) => `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`)
    const dropped = fc.subarray(Object.keys(GRIST.light))
    fc.assert(fc.property(fc.constantFrom("light" as const, "dark" as const), color, dropped, (appearance, primary, names) => {
      const read: ReadColor = (css) => {
        const own = /^var\(--(chart-(\d)|.+)\)$/.exec(css)
        return { rgb: hex(own ? (own[2] ? CHARTS[Number(own[2]) - 1]! : OWN[appearance]![own[1]!]!) : css), alpha: 1 }
      }
      const sent = Object.fromEntries(Object.entries({ ...GRIST[appearance], primary }).filter(([name]) => !names.includes(name)))
      const theme = shadcnTheme(sent, read)
      // An older Grist, whose names it doesn't know: the widget's own theme, whole.
      expect(shadcnTheme({ "page-bg": "#ffffff" }, read)).toEqual({})
      const rgb = (name: string) => theme[`--${name}`]!.match(/\d+/g)!.map(Number) as unknown as Rgb
      for (const [pairs, ratio] of [[TEXT, 4.5], [CONTROLS, 3]] as const) {
        for (const [name, surfaces] of pairs) for (const surface of surfaces) expect(contrast(rgb(name), rgb(surface)), `${name} on ${surface}`).toBeGreaterThanOrEqual(ratio)
      }
      // The button that confirms a deletion: its text on its own tint, over a panel.
      const [card, destructive] = [rgb("card"), rgb("destructive")]
      const tint = card.map((v, i) => Math.round(v + (destructive[i]! - v) * 0.2)) as unknown as Rgb
      expect(contrast(destructive, tint), "destructive on its tint over card").toBeGreaterThanOrEqual(4.5)
    }))
  })

  it("a pasted colour stays; what was left out, and all of it when asked, reads where it is drawn first", () => {
    const color = fc.tuple(fc.nat(255), fc.nat(255), fc.nat(255)).map((c) => `rgb(${c.join(" ")})`)
    const read: ReadColor = (css) => ({ rgb: css.startsWith("#") ? hex(css) : (css.match(/\d+/g)!.map(Number) as unknown as Rgb), alpha: 1 })
    const own = ["card", "popover", "primary", "secondary", "accent"]
    const text = [["foreground", "background"], ["muted-foreground", "background"], ["primary", "background"], ["destructive", "background"], ...own.map((name) => [`${name}-foreground`, name])]
    const names = [...new Set(["input", "ring", "muted", ...text.flat()])].map((name) => `--${name}`)
    fc.assert(fc.property(fc.constantFrom("light" as const, "dark" as const), fc.dictionary(fc.constantFrom(...names), color), fc.boolean(), (appearance, pasted, adjust) => {
      const theme = shadcnTheme({ ...GRIST[appearance], primary: "#16b378" }, (css) => (css.startsWith("var") || css === "on" ? null : read(css)), adjust ? { ...pasted, "--adjust-contrast": "on" } : pasted)
      if (!adjust) expect(theme).toMatchObject(pasted)
      const moves = (name: string) => adjust || !(`--${name}` in pasted)
      for (const [name, on] of text) if (moves(name!)) expect(contrast(read(theme[`--${name}`]!)!.rgb, read(theme[`--${on}`]!)!.rgb), `${name} on ${on}`).toBeGreaterThanOrEqual(4.5)
      for (const name of ["input", "ring"]) if (moves(name)) expect(contrast(read(theme[`--${name}`]!)!.rgb, read(theme["--background"]!)!.rgb), name).toBeGreaterThanOrEqual(3)
      // Adjusted, a button keeps the main colour that was pasted, under a text that reads.
      expect(theme["--primary-surface"]).toBe(adjust ? pasted["--primary"] : undefined)
      if (adjust && pasted["--primary"]) expect(contrast(read(pasted["--primary"])!.rgb, read(theme["--primary-surface-foreground"]!)!.rgb), "a button's text").toBeGreaterThanOrEqual(4.5)
    }))
  })
})
