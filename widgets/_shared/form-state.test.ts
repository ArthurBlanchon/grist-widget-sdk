import { describe, expect, it } from "vitest"

import { fieldOf } from "./grist/fields"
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
