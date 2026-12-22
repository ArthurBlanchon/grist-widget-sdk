// A field that can't be edited reads as its column shows it. The table's own
// rows hold a date as seconds and a reference as a row id; the section's rows
// hold a Date and the text the reference shows.
import { describe, expect, it } from "vitest"

import { fieldOf, toForm } from "./grist-fields"

const formula = { isFormula: true, formula: "1" }
const shown = { locale: "en-US", label: (id: number) => ({ 1: "Ada", 2: "Linus" })[id] }

describe("a read-only cell", () => {
  it("writes a stored date as a day, and a date and time on its column's clock", () => {
    const day = Date.UTC(2026, 2, 2) / 1000
    expect(toForm(fieldOf({ colId: "Ends", type: "Date", ...formula }), day, shown)).toBe("Mar 2, 2026")
    expect(toForm(fieldOf({ colId: "Ends", type: "Date", ...formula }), new Date(day * 1000), shown)).toBe("Mar 2, 2026")
    const seen = Date.UTC(2026, 2, 29, 12, 30) / 1000
    expect(toForm(fieldOf({ colId: "Seen", type: "DateTime:Europe/Paris", ...formula }), seen, shown)).toBe("Mar 29, 2026, 2:30 PM")
    // A zone the browser doesn't know: the clock of UTC, not an error.
    expect(toForm(fieldOf({ colId: "Seen", type: "DateTime:Mars/Olympus", ...formula }), seen, shown)).toBe("Mar 29, 2026, 12:30 PM")
  })

  it("keeps what isn't a date as Grist holds it: text in a date column, a number elsewhere", () => {
    expect(toForm(fieldOf({ colId: "Ends", type: "Date", ...formula }), "n/a", shown)).toBe("n/a")
    expect(toForm(fieldOf({ colId: "Total", type: "Numeric", ...formula }), 1772409600, shown)).toBe("1772409600")
  })

  it("names the rows a reference or a list points to, a row it can't name by its number, an empty one by nothing", () => {
    const lead = fieldOf({ colId: "Lead", type: "Ref:People", ...formula })
    expect(toForm(lead, 2, shown)).toBe("Linus")
    expect(toForm(lead, 9, shown)).toBe("#9")
    expect(toForm(lead, 0, shown)).toBe("")
    // The section's rows give the text already.
    expect(toForm(lead, "Linus", shown)).toBe("Linus")
    const team = fieldOf({ colId: "Team", type: "RefList:People" })
    expect(toForm(team, [1, 2], shown)).toBe("Ada, Linus")
    expect(toForm(team, ["Ada", "Linus"], shown)).toBe("Ada, Linus")
    expect(toForm(team, null, shown)).toBe("")
    expect(toForm(fieldOf({ colId: "Files", type: "Attachments" }), [1], shown)).toBe("Ada")
  })
})
