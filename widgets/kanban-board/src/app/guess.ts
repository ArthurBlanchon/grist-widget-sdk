import { best, cut, list, named, readTable, STATUS, titleOf, type Table } from "@shared/grist/guess"

/** "Suivi par", "Situation familiale": something else. */
const NOT_STATUS = list("par by date familiale civil marital matrimoniale")
/** How a row stands, in the words people use, without accents. */
const STANDS = new RegExp(
  "^(a [a-z]|(" +
    "en (cours|attente|instruction|preparation|projet|retard|pause|service|validation)|hors service|in (progress|review)|to do|not started|on hold|" +
    "todo|doing|done|fait|fini|termine|realise|valide|refuse|rejete|accepte|annule|planifie|prevu|propose|confirme|demande|depose|recu|envoye|signe|traite|" +
    "resolu|livre|ouvert|ferme|clos|cloture|brouillon|publie|archive|nouveau|nouvelle|abandonne|suspendu|bloque|rendu|solde|paye|actif|inactif|" +
    "active|inactive|open|closed|pending|review|approved|rejected|draft|planned|cancelled|canceled|completed?|paid|sent|new|won|lost|blocked|backlog|idee" +
    ")(e?s?)$|(en cours|en attente|in progress)\\b)"
)

/** The title, and the column that says where a row stands: named so, or holding such words. A formula's can't be changed. */
export function guess(table: Table) {
  const columns = readTable(table)
  const title = titleOf(columns)
  const status = best(
    columns.filter((c) => c !== title),
    (c) => {
      const kinds = c.choices ?? c.kinds
      const called = named(c, STATUS) && !named(c, NOT_STATUS)
      if (!["Choice", "Text", "Ref", "Any"].includes(c.type) || c.formula || kinds.length < 2 || kinds.length > 15 || (c.cells.length && !c.text)) return 0
      if (c.type !== "Choice" && !c.repeats && !(called && kinds.length <= 8)) return 0
      const stands = kinds.filter((kind) => STANDS.test(cut(kind).join(" "))).length >= 2
      return called || stands ? (called ? 3 : 0) + (stands ? 2 : 0) + (c.type === "Choice" ? 1 : 0) + c.filled : 0
    }
  )
  return title && status ? { Title: title.id, Status: status.id } : null
}
