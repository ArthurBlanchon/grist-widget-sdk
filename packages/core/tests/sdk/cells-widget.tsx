// A widget for cells.test.tsx and write-door.test.tsx, and what its types say.
import { expectTypeOf } from "vitest"

import { defineGristWidget, gristCellText, type GristCell, type GristColumnarTable, type GristReplicaDocument, type GristRow, type GristWidgetDefinition, type GristWidgetRow } from "../../src/sdk"

export const widget = defineGristWidget({
  requiredAccess: "full",
  columns: [
    { name: "Title", type: "Text" },
    { name: "Due", type: "Date" },
    { name: "Cost", type: "Numeric" },
    { name: "Owner", type: "Ref:People" },
    { name: "Team", type: "RefList:People", optional: true },
    { name: "Extra", type: "Any", optional: true, allowMultiple: true },
  ],
})

export type Task = GristWidgetRow<typeof widget>

expectTypeOf<Task["Due"]>().toEqualTypeOf<string | null>()
expectTypeOf<Task["Owner"]>().toEqualTypeOf<number | null>()
expectTypeOf<Task["cells"]["Due"]>().toEqualTypeOf<GristCell>()
expectTypeOf<Task["cells"]["Team"]>().toEqualTypeOf<GristCell | undefined>()
expectTypeOf<Task["cells"]["Extra"]>().toEqualTypeOf<GristCell[] | undefined>()
type W = ReturnType<typeof widget.useGrist>
expectTypeOf<W["records"]>().toEqualTypeOf<{ id: number; cells: Record<string, GristCell> }[] | null>()
expectTypeOf((w: W) => w.fetchRows("People")).returns.resolves.toEqualTypeOf<GristRow[]>()
expectTypeOf((w: W) => w.fetchRows("People", { columnar: true })).returns.resolves.toEqualTypeOf<GristColumnarTable>()
expectTypeOf<Parameters<W["addRecord"]>[0]["Due"]>().toEqualTypeOf<string | null | undefined>()
expectTypeOf<Parameters<W["addRecord"]>[0]>().not.toHaveProperty("cells")
const mixed = defineGristWidget({ columns: [{ name: "Any of", type: "Text,Ref" }, { name: "Lists", type: "ChoiceList", allowMultiple: true }, "Plain"] })
expectTypeOf<GristWidgetRow<typeof mixed>["Any of"]>().toEqualTypeOf<string | number | null>()
expectTypeOf<GristWidgetRow<typeof mixed>["Lists"]>().toEqualTypeOf<(string[] | null)[]>()
expectTypeOf<GristWidgetRow<typeof mixed>["Plain"]>().toEqualTypeOf<unknown>()
export const wrapped = <D extends GristWidgetDefinition>(definition: D) => defineGristWidget(definition)

/** Each row a widget holds can be what `seen` takes. */
export const save = (w: W, row: Task) => [
  w.updateRecord({ Due: null }, { seen: row }),
  w.updateRecord(row.id, { Due: "2026-01-05" }, { seen: row }),
  w.table.update([{ id: row.id, fields: { Due: row.cells.Due } }], { seen: w.records ?? [] }),
]

export function Names({ of }: { of: Task[] | null }) {
  return <p>{of?.map((task) => gristCellText(task.cells.Owner)).join(", ")}</p>
}

/** Rows as Grist stores them, but a day, which may be as a widget reads it; Owner shows People's Name. */
export const tasks: GristReplicaDocument = {
  generatedAt: "1970-01-01T00:00:00.000Z",
  docName: "Tasks",
  mode: "schema+data",
  tables: {
    Tasks: {
      columns: {
        Title: { type: "Text", colRef: 1 },
        Due: { type: "Date", colRef: 2 },
        Cost: { type: "Numeric", colRef: 3 },
        Owner: { type: "Ref:People", colRef: 4, visibleColRef: 20, displayColRef: 6 },
        Team: { type: "RefList:People", colRef: 5, visibleColRef: 20 },
        gristHelper_Display: { type: "Any", colRef: 6, isFormula: true, formula: "$Owner.Name" },
        constructor: { type: "Text", colRef: 7 },
      },
      rows: [
        { id: 1, Title: "Ship", Due: "2026-01-05", Cost: 12.5, Owner: 2, Team: ["L", 1, 2], constructor: "a", gristHelper_Display: "Marc" },
        { id: 2, Title: ["C"], Due: "soon", Cost: ["E", "ZeroDivisionError"], Owner: 0, Team: null, constructor: "b", gristHelper_Display: "" },
      ],
    },
    People: {
      columns: { Name: { type: "Text", colRef: 20 } },
      rows: [
        { id: 1, Name: "Léa" },
        { id: 2, Name: "Marc" },
      ],
    },
  },
  selection: { tableId: "Tasks", rowId: 1 },
} as unknown as GristReplicaDocument
