import { describe, expect, it } from "vitest"

import { cellText } from "../../src/sdk"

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

  it("writes any other object as JSON", () => {
    expect(cellText({ a: 1 }, "en")).toBe('{"a":1}')
  })
})
