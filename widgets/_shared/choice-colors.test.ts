import { describe, expect, it } from "vitest"

import { tint } from "./choice-colors"

describe("tint", () => {
  it("adds an alpha channel to a Grist colour", () => {
    expect(tint("#DBEAFE", 0.5)).toBe("#DBEAFE80")
    expect(tint("#abc", 1)).toBe("#aabbccff")
    // An alpha already there is replaced; the opacity is kept within 0 and 1.
    expect(tint("#11223344", 2)).toBe("#112233ff")
    expect(tint("#112233", -1)).toBe("#11223300")
  })
})
