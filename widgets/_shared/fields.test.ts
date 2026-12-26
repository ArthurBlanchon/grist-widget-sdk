import { afterEach, describe, expect, it, vi } from "vitest"

import { fieldOf, fromForm, isHidden, toForm } from "./grist/fields"

describe("a number typed", () => {
  afterEach(() => void vi.unstubAllGlobals())

  it("is read, and shown in its box, as the document's locale writes it, which Grist gives in the widget's address", () => {
    const price = fieldOf({ colId: "Price", type: "Numeric", widgetOptions: { currency: "GBP" } })
    const saved = (text: string) => fromForm(price, text)
    vi.stubGlobal("location", { search: "?culture=en-US" })
    expect([saved("1,234"), saved("£1,234.50"), toForm(price, 1234.5)]).toEqual([{ ok: true, value: 1234 }, { ok: true, value: 1234.5 }, "1234.5"])
    vi.stubGlobal("location", { search: "?culture=fr-FR" })
    expect([saved("1,234"), saved("1 234,5"), toForm(price, 1234.5)]).toEqual([{ ok: true, value: 1.234 }, { ok: true, value: 1234.5 }, "1234,5"])
  })
})

describe("a cell the document's access rules hide", () => {
  // Grist's stored form in the table's own rows, and what the plugin API and decodeGristValue() make of it in the section's.
  class Censored {
    toString() {
      return "CENSORED"
    }
  }
  const kinds = [
    fieldOf({ colId: "Name", type: "Text" }),
    fieldOf({ colId: "Age", type: "Int" }),
    fieldOf({ colId: "Day", type: "Date" }),
    fieldOf({ colId: "Done", type: "Bool" }),
    fieldOf({ colId: "Tags", type: "ChoiceList" }),
    fieldOf({ colId: "Who", type: "Ref:People" }),
    fieldOf({ colId: "Files", type: "Attachments" }),
    fieldOf({ colId: "Total", type: "Numeric", isFormula: true, formula: "1" }),
  ]

  it("reads as Grist shows it whatever its column's type, and a choice named C stays a choice", () => {
    for (const field of kinds) {
      expect(toForm(field, ["C"], { stored: true }), field.type).toBe("CENSORED")
      expect(toForm(field, new Censored()), field.type).toBe("CENSORED")
      expect(toForm(field, { __censored: true }), field.type).toBe("CENSORED")
    }
    expect(isHidden(["C"], true)).toBe(true)
    // The section's rows give a list as its items: one choice, named "C".
    expect(isHidden(["C"])).toBe(false)
    expect(toForm(kinds[4]!, ["C"])).toEqual(["C"])
    expect(toForm(kinds[4]!, ["L", "C"], { stored: true })).toEqual(["C"])
    // A formula's dict is data, whatever it holds.
    expect(isHidden({ a: "CENSORED" })).toBe(false)
    expect(isHidden("CENSORED")).toBe(false)
  })
})
