// A number reads as its column's settings in Grist write it. The cases are
// Grist's own (app/common/NumberFormat.ts, ValueFormatter.ts), in en-US.
import { describe, expect, it } from "vitest"

import { fieldOf, toForm } from "./grist/fields"
import { numberStyle, numberText } from "./grist/number"

const text = (value: number, type: string, widgetOptions?: Record<string, unknown>, locale = "en-US") => {
  const style = numberStyle(type, widgetOptions)
  return style ? numberText(value, style, locale) : null
}

describe("a number, by its column's format", () => {
  it("writes each of Grist's formats", () => {
    // No format: no thousands separator, up to ten decimals.
    expect(text(-1234.56, "Numeric")).toBe("-1234.56")
    expect(text(1 / 3, "Numeric")).toBe("0.3333333333")
    // An integer column asks for no decimal, and shows the ones a cell has all the same, as Grist does.
    expect(text(1234, "Int")).toBe("1234")
    expect(text(1234.56, "Int")).toBe("1234.56")
    expect(text(-1234.56, "Numeric", { numMode: "decimal" })).toBe("-1,234.56")
    expect(text(0.1234, "Numeric", { numMode: "percent" })).toBe("12%")
    expect(text(0.1234, "Numeric", { numMode: "percent", decimals: 2 })).toBe("12.34%")
    expect(text(1234.56, "Numeric", { numMode: "scientific" })).toBe("1.235E3")
    expect(text(-1234.5, "Numeric", { numMode: "currency", currency: "EUR" })).toBe("-€1,234.50")
    expect(text(1234.5, "Numeric", { numMode: "currency", currency: "EUR" }, "fr-FR")).toBe("1\u202f234,50\u00a0€")
    // Decimals: at least, and at most.
    expect(text(1.5, "Numeric", { decimals: 2 })).toBe("1.50")
    expect(text(1.23456, "Numeric", { maxDecimals: 3 })).toBe("1.235")
    expect(text(1.5, "Numeric", { decimals: 4, maxDecimals: 2 })).toBe("1.5000")
    // A negative in parentheses.
    expect(text(-1234.5, "Numeric", { numMode: "decimal", numSign: "parens" })).toBe("(1,234.5)")
    expect(text(1234.5, "Numeric", { numMode: "decimal", numSign: "parens" })).toBe("1,234.5")
    expect(text(-5, "Numeric", { numMode: "currency", currency: "USD", numSign: "parens" })).toBe("($5.00)")
  })

  it("writes a currency the column doesn't name as an amount without a symbol, and survives what Intl refuses", () => {
    // The document's own currency is not a widget's to read: the amount, its two decimals, no symbol.
    expect(text(1234.5, "Numeric", { numMode: "currency" })).toBe("1,234.50")
    expect(text(1234.5, "Numeric", { numMode: "currency", decimals: 3 })).toBe("1,234.500")
    expect(text(1234.5, "Numeric", { numMode: "currency", currency: "not a currency" })).toBe("1,234.50")
    expect(text(1.5, "Numeric", { decimals: 99, maxDecimals: -3 })).toBe("1.50000000000000000000")
    expect(text(1.5, "Numeric", { decimals: "2", numMode: "nonsense" })).toBe("1.5")
    // Only a number column has a number format.
    expect(numberStyle("Text", { numMode: "currency" })).toBeUndefined()
    expect(numberStyle("Any", undefined)).toBeUndefined()
  })

  it("is how a form's read-only field writes a formula's number", () => {
    const total = fieldOf({ colId: "Total", type: "Numeric", isFormula: true, formula: "1", widgetOptions: { numMode: "currency", currency: "EUR" } })
    expect(toForm(total, 1234.5, { stored: true, locale: "en-US" })).toBe("€1,234.50")
    expect(toForm(total, 1234.5, { locale: "en-US" })).toBe("€1,234.50")
    // Text Grist holds in a number column stays the text it is.
    expect(toForm(total, "soon", { stored: true, locale: "en-US" })).toBe("soon")
    // An editable field holds the number itself, as Grist's editor does.
    expect(toForm(fieldOf({ colId: "Price", type: "Numeric", widgetOptions: { numMode: "currency", currency: "EUR" } }), 1234.5, { locale: "en-US" })).toBe("1234.5")
  })
})
