// Typed text is read as Grist reads it. Every expected value is what Grist
// 1.7.22's own ValueParser gives, but for the refusals marked "Grist stores".
import { afterEach, describe, expect, it } from "vitest"

import { gristDocumentSettings, gristInputText, parseGristInput, type GristDocumentSettings } from "../../src/sdk"
import { readDocumentSettings } from "../../src/sdk/helpers/grist-input"
import type { GristDocApi } from "../../src/sdk/types"

const EN = { locale: "en-US" }
const FR = { locale: "fr-FR" }
const at = (iso: string) => new Date(iso)
/** The value read, or the reason there is none. */
const typed = (type: string, text: string, settings: GristDocumentSettings | null = EN, widgetOptions?: Record<string, unknown>) => {
  const read = parseGristInput({ type, widgetOptions }, text, settings)
  return read.ok ? read.value : read.issue
}

describe("a number typed", () => {
  it.each<[text: string, settings: GristDocumentSettings | null, value: number | string | null]>([
    // The same text is a thousand times more in one locale than in another.
    ["1,234", EN, 1234],
    ["1,234", FR, 1.234],
    ["1.234", { locale: "de-DE" }, 1234],
    ["1 234,5", FR, 1234.5],
    ["1 234,5", EN, "notNumber"],
    ["1,5", EN, "notNumber"],
    ["12,34,567", { locale: "en-IN" }, 1234567],
    ["١٬٢٣٤٫٥", { locale: "ar-EG" }, 1234.5],
    ["(1,234.50)", EN, -1234.5],
    ["26%", EN, 0.26],
    ["26\u00a0%", FR, 0.26],
    // The currency is the document's, or its locale's.
    ["$1,234.50", EN, 1234.5],
    ["1 234,50 €", FR, 1234.5],
    ["CHF 5", { locale: "fr-FR", currency: "CHF" }, 5],
    ["€5", EN, "notNumber"],
    ["12abc", EN, "notNumber"],
    ["  ", EN, null],
    // Grist stores an infinity as an empty cell.
    ["1e999", EN, "notNumber"],
    // The document's settings unknown: nothing is guessed.
    ["1234.5", null, 1234.5],
    ["1,234", null, "notNumber"],
  ])("%j in %j is %j", (text, settings, value) => {
    expect(typed("Numeric", text, settings)).toBe(value)
  })

  it("takes the column's currency before the document's", () => {
    expect(typed("Numeric", "£5", EN, { currency: "GBP" })).toBe(5)
    expect(typed("Numeric", "5", EN, { currency: "not a currency" })).toBe(5)
  })

  it("is refused in an Int column where Grist stores another number, or text", () => {
    expect(typed("Int", "1,234")).toBe(1234)
    expect(typed("Int", "1.5")).toBe("notInteger")
    expect([typed("Int", "2147483647"), typed("Int", "2147483648")]).toEqual([2147483647, "integerOutOfRange"])
  })
})

describe("a date typed", () => {
  it("is read in the column's format, then where the day and the month can't be mistaken", () => {
    expect(typed("Date", "3/4/2026", EN, { dateFormat: "DD/MM/YYYY" })).toBe("2026-04-03")
    expect(typed("Date", "3/4/26", EN, { dateFormat: "MM/DD/YYYY" })).toBe("2026-03-04")
    expect(typed("Date", "3/4/2026")).toBe("notDate")
    expect(typed("Date", "March 4th, 2026")).toBe("2026-03-04")
    // What the browser's date box gives, whatever the format.
    expect(typed("Date", "2026-03-04", EN, { dateFormat: "DD/MM/YYYY" })).toBe("2026-03-04")
    expect([typed("Date", "2026-02-30"), typed("Date", "soon"), typed("Date", "")]).toEqual(["notDate", "notDate", null])
  })

  it("is refused where Grist stores it and every formula on the cell fails", () => {
    expect(typed("Date", "202600-03-02")).toBe("dateOutOfRange")
    expect(["0000-12-31", "0001-01-01", "9999-12-31", "10000-01-01"].map((d) => typed("Date", d))).toEqual(["dateOutOfRange", "0001-01-01", "9999-12-31", "dateOutOfRange"])
    // The clock and UTC both have to be in the year 9999.
    expect(typed("DateTime:America/New_York", "9999-12-31T18:59")).toEqual(at("9999-12-31T23:59Z"))
    expect(typed("DateTime:America/New_York", "9999-12-31T19:00")).toBe("dateOutOfRange")
  })

  it("is read with its time on the column's clock, as Grist does where the clock changes", () => {
    const paris = (text: string) => typed("DateTime:Europe/Paris", text)
    expect(paris("2026-03-29T14:30")).toEqual(at("2026-03-29T12:30Z"))
    expect(paris("2026-03-29 2:30 pm")).toEqual(at("2026-03-29T12:30Z"))
    expect(paris("2026-03-29T14:30Z")).toEqual(at("2026-03-29T14:30Z"))
    expect(paris("2026-03-29")).toEqual(at("2026-03-28T23:00Z"))
    // An hour that comes twice is the first; an hour skipped is the next one, east and west of UTC.
    expect(paris("2026-10-25T02:30")).toEqual(at("2026-10-25T00:30Z"))
    expect(paris("2026-03-29T02:30")).toEqual(at("2026-03-29T01:30Z"))
    expect(typed("DateTime:America/New_York", "2026-03-08T02:30")).toEqual(at("2026-03-08T07:30Z"))
    // Grist's clocks have no summer time after 2037.
    expect(paris("2053-06-02T19:06")).toEqual(at("2053-06-02T18:06Z"))
    expect(paris("2026-03-29T25:00")).toBe("notDate")
    expect(typed("DateTime:Mars/Olympus", "2026-03-29T14:30")).toEqual(at("2026-03-29T14:30Z"))
  })
})

it("reads a yes or a no as Grist does, leaves text as typed, and refuses what isn't typed", () => {
  expect(["TRUE", "yes", "1", "no", "0", "", "oui"].map((text) => typed("Bool", text))).toEqual([true, true, true, false, false, false, "notBool"])
  for (const type of ["Text", "Choice", "Any"]) expect(typed(type, " 1,234 ")).toBe(" 1,234 ")
  for (const type of ["ChoiceList", "Ref:People", "Attachments"]) expect(typed(type, "1")).toBe("unsupported")
})

describe("the document's settings", () => {
  afterEach(() => window.history.replaceState(null, "", "/"))

  it("are those Grist writes in the widget's address, where USD also says that the document names no currency", () => {
    window.history.replaceState(null, "", "/?culture=en-US&culture=fr-FR&currency=USD")
    expect(parseGristInput({ type: "Numeric" }, "1 234,50 €")).toEqual({ ok: true, value: 1234.5 })
    expect(gristInputText({ type: "Numeric" }, 1234.5)).toBe("1234,5")
    window.history.replaceState(null, "", "/?culture=fr-FR&currency=CHF")
    expect(parseGristInput({ type: "Numeric" }, "5 CHF")).toEqual({ ok: true, value: 5 })
    window.history.replaceState(null, "", "/")
    expect(parseGristInput({ type: "Numeric" }, "1,234")).toEqual({ ok: false, issue: "notNumber" })
  })

  it("are given to a widget that writes its own numbers and days, the currency its region's when it names none", () => {
    window.history.replaceState(null, "", "/?culture=th-TH&currency=USD&timeZone=Asia/Bangkok")
    expect(gristDocumentSettings()).toEqual({ locale: "th-TH", currency: "THB", timezone: "Asia/Bangkok" })
    // A document whose time zone is empty.
    window.history.replaceState(null, "", "/?culture=th-TH&currency=USD&timeZone=")
    expect(gristDocumentSettings()?.timezone).toBe("UTC")
    window.history.replaceState(null, "", "/")
    expect(gristDocumentSettings()).toBeNull()
  })

  // The last: what is read of the document is kept.
  it("are the document's where the address says USD, once a widget with full access has read it", async () => {
    window.history.replaceState(null, "", "/?culture=fr-FR&currency=USD")
    const reads = (fetchTable: () => Promise<unknown>) => readDocumentSettings({ fetchTable } as unknown as GristDocApi)
    await reads(async () => Promise.reject(new Error("Access denied")))
    expect(gristDocumentSettings()?.currency).toBe("EUR")
    await reads(async () => ({ documentSettings: ['{"locale":"fr-FR","currency":"USD"}'] }))
    expect(gristDocumentSettings()?.currency).toBe("USD")
    expect(parseGristInput({ type: "Numeric" }, "5 $")).toEqual({ ok: true, value: 5 })
    window.history.replaceState(null, "", "/?culture=fr-FR&currency=CHF")
    expect(gristDocumentSettings()?.currency).toBe("CHF")
  })
})

describe("a box's text", () => {
  it("is what the browser's date boxes take, and the text a cell holds when it isn't of its column's type", () => {
    expect(gristInputText({ type: "Date" }, new Date("2026-03-02T00:00Z"))).toBe("2026-03-02")
    expect(gristInputText({ type: "Date" }, Date.UTC(12026, 0, 1) / 1000)).toBe("12026-01-01")
    const t = Date.parse("2026-03-29T12:30Z") / 1000
    expect([t, t + 45, t + 45.5].map((s) => gristInputText({ type: "DateTime:Europe/Paris" }, s))).toEqual(["2026-03-29T14:30", "2026-03-29T14:30:45", "2026-03-29T14:30:45.500"])
    expect(gristInputText({ type: "Date" }, "soon")).toBe("soon")
    expect(gristInputText({ type: "Numeric" }, null)).toBe("")
  })
})
