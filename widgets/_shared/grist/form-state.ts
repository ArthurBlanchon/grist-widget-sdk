import { fromForm, sameValue, type Field, type FormValue, type Parsed } from "./fields"

/**
 * A row's form, read once for every widget that has one (the side panel,
 * the Record editor): what each field holds, which were changed, which
 * can't be written, and the cells to write.
 */
export type FormState = {
  /** What a field holds: its draft, or the row's value. */
  value: (colId: string) => FormValue
  /** Each field with what its value would write; `null` for a field only shown (a formula, a hidden cell). */
  parsed: readonly { field: Field; parsed: Parsed | null }[]
  /** The cells to write: the changed fields, each as its column stores it. */
  cells: Record<string, unknown>
  /** The changed fields whose value can't be written, each with why. */
  wrong: ReadonlyMap<string, Extract<Parsed, { ok: false }>["error"]>
  /** A field was changed. */
  dirty: boolean
  /** A changed field can't be written: the form doesn't save. */
  invalid: boolean
  /** The fields whose cell the document's access rules hide in this row: shown as Grist shows them, never edited. */
  hidden: ReadonlySet<string>
}

const NONE: ReadonlySet<string> = new Set()

/**
 * `original` is the row's values as the form shows them (`toForm`), `draft`
 * what the person changed. Only an edit can be wrong: text Grist holds in a
 * number column, left as it is, never blocks a save. A row being added
 * (`adding`) has no value of its own: every field of its draft is written.
 * A field of `hidden` (`hiddenFields`) is never written, whatever the draft
 * holds: its value was never this person's to read.
 */
export function formState(
  fields: readonly Field[],
  original: Readonly<Record<string, FormValue>>,
  draft: Readonly<Record<string, FormValue>>,
  adding = false,
  hidden: ReadonlySet<string> = NONE,
): FormState {
  const value = (colId: string) => (colId in draft && !hidden.has(colId) ? draft[colId]! : (original[colId] ?? ""))
  const parsed = fields.map((field) => ({ field, parsed: field.kind === "readonly" || hidden.has(field.colId) ? null : fromForm(field, value(field.colId)) }))
  const cells: Record<string, unknown> = {}
  const wrong = new Map<string, Extract<Parsed, { ok: false }>["error"]>()
  let dirty = false
  for (const { field, parsed: p } of parsed) {
    if (!p || !(field.colId in draft)) continue
    if (!adding && sameValue(value(field.colId), original[field.colId] ?? "")) continue
    dirty = true
    if (p.ok) cells[field.colId] = p.value
    else wrong.set(field.colId, p.error)
  }
  return { value, parsed, cells, wrong, dirty, invalid: wrong.size > 0, hidden }
}
