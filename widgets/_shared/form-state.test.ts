import { describe, expect, it } from "vitest"

import { fieldOf, isHidden, toForm } from "./grist/fields"
import { formState } from "./grist/form-state"

const fields = [fieldOf({ colId: "Name", type: "Text" }), fieldOf({ colId: "Age", type: "Int" }), fieldOf({ colId: "Total", type: "Numeric", isFormula: true, formula: "1" })]

describe("formState", () => {
  it("writes the fields changed, blocks on a wrong edit only, and writes every drafted field of a row being added", () => {
    // Text that Grist holds in a number column, left as it is, is not an edit: nothing to write, nothing wrong.
    const original = { Name: "Ana", Age: "about ten", Total: "1" }
    expect(formState(fields, original, {})).toMatchObject({ cells: {}, dirty: false, invalid: false })
    // A field put back as it was is not changed; a formula is never written.
    expect(formState(fields, original, { Name: "Ana", Total: "2" })).toMatchObject({ cells: {}, dirty: false })
    const edited = formState(fields, original, { Name: "Bea", Age: "1.5" })
    expect(edited.cells).toEqual({ Name: "Bea" })
    expect([...edited.wrong]).toEqual([["Age", "notInteger"]])
    expect(edited).toMatchObject({ dirty: true, invalid: true })
    expect(edited.value("Name")).toBe("Bea")
    // A new row has no value of its own: a drafted field is written even when it equals the empty form.
    expect(formState(fields, { Name: "", Age: "", Total: "" }, { Name: "" }, true)).toMatchObject({ cells: { Name: "" }, dirty: true })
    expect(formState(fields, { Name: "", Age: "", Total: "" }, {}, true).dirty).toBe(false)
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

  it("is never written, even drafted, and its field is not one to edit", () => {
    const [name, age] = kinds as [(typeof kinds)[0], (typeof kinds)[0]]
    const original = { Name: "CENSORED", Age: "3" }
    const state = formState([name, age], original, { Name: "mine", Age: "4" }, false, new Set(["Name"]))
    expect(state.cells).toEqual({ Age: 4 })
    expect(state.hidden.has("Name")).toBe(true)
    expect(state.value("Name")).toBe("CENSORED")
    expect(formState([name, age], original, { Name: "mine" }, false, new Set(["Name"]))).toMatchObject({ cells: {}, dirty: false })
  })
})
