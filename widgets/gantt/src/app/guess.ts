import { best, list, named, readTable, titleOf, type Read, type Table } from "@shared/grist/guess"

const START = list("debut start begin from depart sortie entree arrivee ouverture lancement signature effet commence")
const NOT_START = list("naissance birth birthday dob")
const END = list("fin end finish echeance due deadline limite butoir retour sortie depart arrivee until cloture terme expiration")

/** The title, and two dates: the second named as an end, and after the first on nearly every row; the first named as a beginning, or there wherever the end is. */
export function guess(table: Table) {
  const columns = readTable(table)
  const title = titleOf(columns)
  const dates = columns.filter((c) => c.type === "Date" && c.filled >= 0.3)
  const pairs = dates.flatMap((start) => dates.filter((end) => end !== start && named(end, END) && !named(start, NOT_START)).map((end) => [start, end] as const))
  const pair = best(pairs, ([start, end]) => {
    const day = (row: Table["rows"][number], { id }: Read) => {
      const cell = row.cells[id]
      return cell?.kind === "date" ? cell.value : null
    }
    const both = table.rows.flatMap((row) => {
      const [from, to] = [day(row, start), day(row, end)]
      return from && to ? [from <= to] : []
    })
    const called = named(start, START)
    if (both.length < table.rows.length * (called ? 0.3 : 0.8) || both.filter(Boolean).length < both.length * 0.9) return 0
    return 1 + (called ? 1 : 0) + both.length / table.rows.length - (start.formula || end.formula ? 0.5 : 0) - start.at / 50
  })
  return title && pair ? { Title: title.id, Start: pair[0].id, End: pair[1].id } : null
}
