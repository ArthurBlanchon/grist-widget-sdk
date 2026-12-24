// A field that can't be edited reads as its column shows it. The table's own
// rows hold a date as seconds and a reference as a row id; the section's rows
// hold a Date and the text the reference shows.
import { describe, expect, it } from "vitest"

import { fieldOf, fromForm, toForm } from "./grist-fields"

const formula = { isFormula: true, formula: "1" }
const names = (id: number) => ({ 1: "Ada", 2: "Linus" })[id]
/** The table's own rows, and the section's. */
const shown = { stored: true, locale: "en-US", label: names }
const decoded = { locale: "en-US", label: names }

describe("a read-only cell", () => {
  it("writes a stored date as a day, and a date and time on its column's clock", () => {
    const day = Date.UTC(2026, 2, 2) / 1000
    expect(toForm(fieldOf({ colId: "Ends", type: "Date", ...formula }), day, shown)).toBe("Mar 2, 2026")
    expect(toForm(fieldOf({ colId: "Ends", type: "Date", ...formula }), new Date(day * 1000), decoded)).toBe("Mar 2, 2026")
    const seen = Date.UTC(2026, 2, 29, 12, 30) / 1000
    expect(toForm(fieldOf({ colId: "Seen", type: "DateTime:Europe/Paris", ...formula }), seen, shown)).toBe("Mar 29, 2026, 2:30 PM")
    // A zone the browser doesn't know: the clock of UTC, not an error.
    expect(toForm(fieldOf({ colId: "Seen", type: "DateTime:Mars/Olympus", ...formula }), seen, shown)).toBe("Mar 29, 2026, 12:30 PM")
  })

  it("keeps what isn't a date as Grist holds it: text in a date column, a number elsewhere", () => {
    expect(toForm(fieldOf({ colId: "Ends", type: "Date", ...formula }), "n/a", shown)).toBe("n/a")
    expect(toForm(fieldOf({ colId: "Total", type: "Numeric", ...formula }), 1772409600, shown)).toBe("1772409600")
  })

  it("names the rows a stored reference or list points to, a row it can't name by its number, an empty one by nothing", () => {
    const lead = fieldOf({ colId: "Lead", type: "Ref:People", ...formula })
    expect(toForm(lead, 2, shown)).toBe("Linus")
    expect(toForm(lead, 9, shown)).toBe("#9")
    expect(toForm(lead, 0, shown)).toBe("")
    const team = fieldOf({ colId: "Team", type: "RefList:People" })
    expect(toForm(team, ["L", 1, 2], shown)).toBe("Ada, Linus")
    expect(toForm(team, null, shown)).toBe("")
    expect(toForm(fieldOf({ colId: "Files", type: "Attachments", ...formula }), ["L", 1], shown)).toBe("Ada")
  })

  it("holds a row's files as their ids, and writes none as an empty cell", () => {
    const files = fieldOf({ colId: "Files", type: "Attachments" })
    expect(toForm(files, ["L", 11, 12], shown)).toEqual(["11", "12"])
    expect(toForm(files, [11, 12], decoded)).toEqual(["11", "12"])
    expect(toForm(files, null, shown)).toEqual([])
    expect(fromForm(files, ["11", "12"])).toEqual({ ok: true, value: ["L", 11, 12] })
    expect(fromForm(files, [])).toEqual({ ok: true, value: null })
  })

  it("never looks up what the section's rows show: a reference shown as a number is that number, not a row", () => {
    const lead = fieldOf({ colId: "Lead", type: "Ref:People", ...formula })
    expect(toForm(lead, "Linus", decoded)).toBe("Linus")
    expect(toForm(lead, 2, decoded)).toBe("2")
    const orders = fieldOf({ colId: "Orders", type: "RefList:Orders" })
    expect(toForm(orders, [2, 1001], decoded)).toBe("2, 1001")
    expect(toForm(orders, ["Ada", "Linus"], decoded)).toBe("Ada, Linus")
    // Grist sends a single reference that shows a number in an object, the number as its rowId.
    expect(toForm(lead, { tableId: "People", rowId: 1001 }, decoded)).toBe("1001")
  })

  it("reads what Grist tags in a stored cell: a date in an Any column, a record, a formula's error, a list's items", () => {
    const any = fieldOf({ colId: "Calc", type: "Any", ...formula })
    expect(toForm(any, ["d", Date.UTC(2026, 2, 2) / 1000], shown)).toBe("Mar 2, 2026")
    expect(toForm(any, ["D", Date.UTC(2026, 2, 29, 12, 30) / 1000, "Europe/Paris"], shown)).toBe("Mar 29, 2026, 2:30 PM")
    expect(toForm(any, ["R", "People", 2], shown)).toBe("People[2]")
    expect(toForm(any, ["r", "People", [1, 2]], shown)).toBe("People[[1, 2]]")
    expect(toForm(any, ["C"], shown)).toBe("CENSORED")
    expect(toForm(any, ["L", "a", ["d", Date.UTC(2026, 2, 2) / 1000]], shown)).toBe("a, Mar 2, 2026")
    expect(toForm(fieldOf({ colId: "Rate", type: "Numeric", ...formula }), ["E", "ZeroDivisionError"], shown)).toBe("#DIV/0!")
    expect(toForm(fieldOf({ colId: "Rate", type: "Numeric", ...formula }), ["E", "TypeError"], shown)).toBe("#TypeError")
    // A list of choices whose first is "E" or "d" is its choices (#135), stored or not.
    const grades = fieldOf({ colId: "Grades", type: "ChoiceList", ...formula })
    expect(toForm(grades, ["L", "E", "M"], shown)).toBe("E, M")
    expect(toForm(grades, ["E", "M"], decoded)).toBe("E, M")
  })

  it("keeps text held in a date column as that text, shown and written back, without failing", () => {
    for (const type of ["Date", "DateTime:Europe/Paris"]) {
      const when = fieldOf({ colId: "When", type })
      expect(toForm(when, "soon", shown)).toBe("soon")
      expect(fromForm(when, "soon")).toEqual({ ok: true, value: "soon" })
      expect(fromForm(when, "")).toEqual({ ok: true, value: null })
    }
    expect(fromForm(fieldOf({ colId: "When", type: "Date" }), "2026-03-02")).toEqual({ ok: true, value: Date.UTC(2026, 2, 2) / 1000 })
    expect(fromForm(fieldOf({ colId: "When", type: "DateTime:Europe/Paris" }), "2026-03-29T14:30")).toEqual({ ok: true, value: Date.UTC(2026, 2, 29, 12, 30) / 1000 })
  })
})
