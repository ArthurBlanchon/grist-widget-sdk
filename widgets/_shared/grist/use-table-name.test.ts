import { expect, it } from "vitest"

import { tableName } from "./use-table-name"

it("names a table as Grist shows it: its raw data section's title, its id without one", () => {
  const tables = { id: [1, 2], tableId: ["Taches", "Clients"], rawViewSectionRef: [7, 9] }
  const sections = { id: [3, 7, 9], title: ["A page's section", "Tâches du trimestre", ""] }
  expect(tableName("Taches", tables, sections)).toBe("Tâches du trimestre")
  expect(tableName("Clients", tables, sections)).toBe("Clients")
  expect(tableName("Gone", tables, sections)).toBe("Gone")
  // An older Grist, or a test's document, without these columns.
  expect(tableName("Taches", { id: [1], tableId: ["Taches"] }, {})).toBe("Taches")
})
