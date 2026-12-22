import { describe, expect, it } from "vitest"

import { defineMessages } from "./i18n"

describe("defineMessages", () => {
  it("refuses a French dictionary without every English key, or without French", () => {
    // @ts-expect-error: "b" is missing from fr
    defineMessages({ en: { a: "A", b: "B" }, fr: { a: "À" } })
    // @ts-expect-error: the catalog ships French
    defineMessages({ en: { a: "A" } })
    expect(defineMessages({ en: { a: "A" }, fr: { a: "À" } }).fr.a).toBe("À")
  })
})
