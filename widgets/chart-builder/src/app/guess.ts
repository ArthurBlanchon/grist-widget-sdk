import { best, CODES, list, named, NOT_NAMES, readTable, STATUS, titleOf, type Table } from "@shared/grist/guess"

const MEASURE = list("montant amount total prix price cout cost budget nombre nb count quantite quantity qty heure hour temps duree duration estimation score surface area population vente sale revenue recette depense effectif inscrit present valeur value tarif note rating rate satisfaction taux")
const NOT_MEASURE = list("id fid num numero annee year mois month jour day semaine week ordre order rang rank position code zip postal insee siret siren lat latitude lon lng long longitude x y phone telephone version type categorie category class classe niveau level age")

/** Numbers worth adding up, and what to add them up by. */
export function guess(table: Table) {
  const columns = readTable(table)
  const title = titleOf(columns)
  const value = best(columns, (c) => {
    if (!["Numeric", "Int", "Any"].includes(c.type) || c.cells.length < 2 || c.filled < 0.4 || !c.cells.every((cell) => typeof cell === "number") || c.kinds.length < 2) return 0
    if (named(c, NOT_MEASURE) || (c.words.includes("number") && !c.words.includes("of"))) return 0
    const measure = named(c, MEASURE)
    // Whole numbers that are all different are a number given to each row; only a few, a code.
    const given = c.cells.every(Number.isInteger) && (c.kinds.length <= 10 || c.kinds.length === c.cells.length)
    return measure || c.formula || !given ? 1 + (measure ? 2 : 0) - c.at / 50 : 0
  })
  const label =
    value &&
    best(columns, (c) => {
      if (!["Choice", "Text", "Ref", "Date", "Any"].includes(c.type) || c === value || c.filled < 0.5 || c.kinds.length < 2 || c.cells.some((cell) => typeof cell !== "string")) return 0
      const groups = c.repeats && c.kinds.length <= 30
      if (!groups && c.kinds.length > 100) return 0
      return (
        (groups ? 3 : 0.5) +
        (groups && c.kinds.length > 2 ? 1 : 0) +
        (["Choice", "Ref"].includes(c.type) ? 1 : 0) +
        (c === title ? 2 : 0) +
        (c.type === "Date" ? 1 : 0) -
        ((named(c, NOT_NAMES) && !named(c, STATUS)) || named(c, CODES) ? 2 : 0) -
        c.at / 50
      )
    })
  return label ? { Label: label.id, Values: [value.id] } : null
}
