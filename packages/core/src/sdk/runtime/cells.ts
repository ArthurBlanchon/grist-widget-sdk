/**
 * What a widget's declaration says of its rows: the type of its mapped
 * record, and its `schema`'s rules. rows.ts reads the cells.
 */

import type { GristCell } from "../helpers/grist-cell"
import type { GristColumnsToMap } from "../types"
import type { GristRow } from "./rows"

/** A mapped cell that holds no value of its declared type, or breaks a rule of the widget's schema. */
export type GristCellIssue = {
  rowId: number
  /** The declared column name, or "" for a schema rule on the whole record. */
  column: string
  message: string
  /** The cell; for a schema rule, the value it refuses. */
  value: unknown
}

export const nameOf = (c: GristColumnsToMap[number]) => (typeof c === "string" ? c : c.name)
export const typeOf = (c: GristColumnsToMap[number]) => (typeof c === "string" ? undefined : c.type)

/** Minimal Standard Schema (https://standardschema.dev): zod 4, valibot, arktype implement it. */
export type StandardSchema<T = unknown> = {
  readonly "~standard": {
    readonly version: 1
    readonly vendor: string
    readonly validate: (
      value: unknown
    ) =>
      | { readonly value: T; readonly issues?: undefined }
      | { readonly issues: ReadonlyArray<{ readonly message: string; readonly path?: ReadonlyArray<PropertyKey | { key: PropertyKey }> }> }
      | Promise<unknown>
  }
}

/** @internal The record as the widget's schema gives it; what the schema refuses goes to `issues`. */
export function checkSchema(schema: StandardSchema, record: Record<string, unknown>, issues: GristCellIssue[]): unknown {
  const rowId = typeof record.id === "number" ? record.id : 0
  const result = schema["~standard"].validate(record)
  if (result instanceof Promise) {
    issues.push({ rowId, column: "", message: "the schema validates asynchronously; useGrist() needs a synchronous one", value: record })
  } else if ("issues" in result && result.issues) {
    for (const issue of result.issues) {
      const key = issue.path?.[0]
      const column = key === undefined ? "" : String(typeof key === "object" ? key.key : key)
      issues.push({ rowId, column, message: issue.message, value: column ? record[column] : record })
    }
  } else if ("value" in result) {
    return result.value
  }
  return record
}

// ---------------------------------------------------------------------------
// Types from a declaration
// ---------------------------------------------------------------------------

type BaseOf<T extends string> = T extends `${infer B}:${string}` ? B : T

type CellOf<T extends string> = T extends `${infer A},${infer Rest}`
  ? CellOf<A> | CellOf<Rest>
  : BaseOf<T> extends "Text"
    ? string
    : BaseOf<T> extends "Numeric" | "Int"
      ? number | null
      : BaseOf<T> extends "Bool"
        ? boolean
        : BaseOf<T> extends "Date" | "DateTime"
          ? (BaseOf<T> extends "Date" ? string : Date) | null
          : BaseOf<T> extends "Choice"
            ? string | null
            : BaseOf<T> extends "ChoiceList"
              ? string[]
              : BaseOf<T> extends "Ref"
                ? number | null
                : BaseOf<T> extends "RefList" | "Attachments"
                  ? number[]
                  : unknown

// Every value is `| null`, whatever the type: a cell that holds none of it is null in mappedRecord.
type ColumnValue<C> = C extends { type: infer T extends string; allowMultiple: true }
  ? (CellOf<T> | null)[]
  : C extends { type: infer T extends string }
    ? CellOf<T> | null
    : C extends { allowMultiple: true }
      ? unknown[]
      : unknown

type RequiredName<C> = C extends { optional: true } ? never : C extends string ? C : C extends { name: infer N extends string } ? N : never
type OptionalName<C> = C extends { optional: true; name: infer N extends string } ? N : never
type ByName<Cs, N> = Extract<Cs, N | { name: N }>

type CellsOf<C> = C extends { allowMultiple: true } ? GristCell[] : GristCell

type Row<C> = { id: number } & { [N in RequiredName<C>]: ColumnValue<ByName<C, N>> } & { [N in OptionalName<C>]?: ColumnValue<ByName<C, N>> } & {
  cells: { [N in RequiredName<C>]: CellsOf<ByName<C, N>> } & { [N in OptionalName<C>]?: CellsOf<ByName<C, N>> }
}

/**
 * The mapped record a declaration's columns give: `{ id }`, each declared
 * column's plain value, typed from its Grist type, and the `cells` behind
 * them. `widget.useGrist()` uses it, and `GristWidgetRow<typeof widget>`
 * names it for a component's props.
 *
 * ```ts
 * export const widget = defineGristWidget({
 *   requiredAccess: "read table",
 *   columns: [{ name: "Title", type: "Text" }, { name: "Due", type: "Date", optional: true }],
 * })
 *
 * const w = widget.useGrist()
 * w.mappedRecord?.Due       // "2026-01-05" | null | undefined
 * w.mappedRecord?.cells.Due // the cell: a date, or empty, hidden, an error…
 * ```
 */
export type GristMappedRow<O extends { columns?: readonly unknown[] }> = O["columns"] extends readonly (infer C)[] ? Row<C> : GristRow
