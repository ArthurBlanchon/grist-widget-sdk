import { describe, expect, it, vi } from "vitest"

import { cellText, checkGristCell, decodeGristValue } from "../../src/sdk"

describe("cellText", () => {
  it("writes a number as the language writes numbers", () => {
    expect(cellText(1234.5, "en")).toBe("1,234.5")
    expect(cellText(1234.5, "fr")).toBe("1\u202f234,5")
    expect(cellText(0.1 + 0.2, "en")).toBe("0.3")
  })

  it("writes a date as the language writes dates, on its UTC day", () => {
    const day = new Date(Date.UTC(2026, 11, 1, 23, 30))
    expect(cellText(day, "en")).toBe("12/1/2026")
    expect(cellText(day, "fr")).toBe("01/12/2026")
    expect(cellText(new Date(Number.NaN), "en")).toBe("")
  })

  it("writes a DateTime with its time, on its column's clock", () => {
    // Still the evening of November 30 in New York.
    const at = Date.UTC(2026, 11, 1, 2, 30) / 1000
    const type = "DateTime:America/New_York"
    const checked = checkGristCell(type, at)
    for (const cell of [checked.ok && checked.value, decodeGristValue(at, { id: "At", type }), decodeGristValue(["D", at, "America/New_York"])]) {
      expect(String(cellText(cell, "en")).replace(/\s/g, " ")).toBe("11/30/2026, 9:30 PM")
      expect(cellText(cell, "fr")).toBe("30/11/2026 21:30")
    }
    expect(cellText(decodeGristValue(["D", at, "Nowhere/None"]), "fr")).toBe("01/12/2026 2:30")
    // Declared with no zone, seconds (the emulator's) keep their time: Grist's own dates carry theirs.
    const declared = checkGristCell("DateTime", at)
    expect(cellText(declared.ok && declared.value, "fr")).toBe("01/12/2026 2:30")
    // Declared to accept a Date too, seconds don't say which they are.
    expect(checkGristCell("DateTime,Date", at)).toEqual({ ok: true, value: expect.not.objectContaining({ timezone: expect.anything() }) })
  })

  it("makes one format for all the cells of a language", () => {
    const number = vi.spyOn(Intl, "NumberFormat")
    const date = vi.spyOn(Intl, "DateTimeFormat")
    for (let i = 0; i < 100; i++) cellText([i, new Date(i)], "de")
    expect([number.mock.calls.length, date.mock.calls.length]).toEqual([1, 1])
    vi.restoreAllMocks()
  })

  it("joins a decoded list, its cells written the same way", () => {
    expect(cellText(["a", "b"], "en")).toBe("a, b")
    expect(cellText([1000, 2000], "fr")).toBe("1\u202f000, 2\u202f000")
    // Decoded, a first "L" is a choice (a size), not the list tag.
    expect(cellText(["L", "M"], "en")).toBe("L, M")
  })

  it("writes an empty cell as nothing, a boolean as a check mark or nothing", () => {
    expect(cellText(null, "en")).toBe("")
    expect(cellText(undefined, "en")).toBe("")
    expect(cellText("", "en")).toBe("")
    expect(cellText(true, "en")).toBe("✓")
    expect(cellText(false, "en")).toBe("")
  })

  it("writes a formula's error and a record as Grist's cell shows them, any other object as JSON", () => {
    expect(cellText(decodeGristValue(["E", "ZeroDivisionError"]), "en")).toBe("#DIV/0!")
    expect(cellText(decodeGristValue(["E", "TypeError", "no"]), "en")).toBe("#TypeError")
    expect(cellText(decodeGristValue(["E", "InvalidTypedValue", "Numeric", "abc"]), "en")).toBe("#Invalid Numeric: abc")
    expect(cellText(decodeGristValue(["R", "People", 2]), "en")).toBe("People[2]")
    expect(cellText(decodeGristValue(["r", "People", [1, 2]]), "en")).toBe("People[1], People[2]")
    // The plugin API's own error object.
    class RaisedException {
      toString() {
        return "#DIV/0!"
      }
    }
    expect(cellText(new RaisedException(), "en")).toBe("#DIV/0!")
    expect(cellText({ a: 1 }, "en")).toBe('{"a":1}')
    expect(cellText({ toString: 1 }, "en")).toBe('{"toString":1}')
  })

  it("writes a stored cell as the plugin API's decoded one: a formula's dict, a value of another kind, a cell the access rules hide", () => {
    const stored = (cell: unknown, type = "Any") => cellText(decodeGristValue(cell, { type }), "en")
    expect(stored(["O", { name: "Ada", n: 3, a: null }])).toBe('{"a":null,"n":3,"name":"Ada"}')
    expect(stored(["L", ["O", { n: 1 }], ["O", { n: 2 }]])).toBe('{"n":1}, {"n":2}')
    expect(stored(["O", { who: ["R", "People", 2], day: ["d", 0], odd: ["U", "{1}"] }])).toBe('{"day":"1970-01-01T00:00:00.000Z","odd":"{1}","who":"People[2]"}')
    // A key is data, "__proto__" too.
    expect(stored(["O", JSON.parse('{"__proto__":"x"}')])).toBe('{"__proto__":"x"}')
    expect(stored(["U", "datetime.timedelta(days=1)"])).toBe("datetime.timedelta(days=1)")
    for (const type of ["Text", "Numeric", "Date", "Ref:People", "ChoiceList"]) expect(stored(["C"], type)).toBe("CENSORED")
    // A choice named like a tag is a choice.
    expect(stored(["L", "C"], "ChoiceList")).toBe("C")
    expect(cellText(decodeGristValue(["C", "O"], { type: "ChoiceList" }), "en")).toBe("C, O")
  })
})
