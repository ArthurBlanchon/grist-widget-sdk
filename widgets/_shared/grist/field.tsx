/**
 * The control a Grist column takes, by its type: the catalog's one way to
 * enter a cell. `GristField` picks the control from the field's kind, and
 * each control is exported for a widget that draws one type only. A control
 * has no label and no error text: the form around it owns those.
 *
 * The value is the form's (`FormValue`, grist-fields.ts): `toForm()` reads
 * it from a cell and `fromForm()` writes it back.
 */
import type { ReactNode } from "react"

import type { Field, FieldKind, FormValue } from "@shared/grist/fields"
import { Button } from "@shared/ui/button"
import { Input } from "@shared/ui/input"
import { NativeSelect, NativeSelectOption } from "@shared/ui/native-select"
import { Switch } from "@shared/ui/switch"
import { Textarea } from "@shared/ui/textarea"

/** A row a reference can point to, labelled by the column it shows. */
export type RefOption = { id: number; label: string }

export type GristFieldProps = {
  field: Field
  value: FormValue
  onChange: (value: FormValue) => void
  /** The control's id, for its label. */
  id: string
  /** Ref: the rows it can point to. */
  options?: readonly RefOption[]
  /** "None" in a list, and the hint on a field that can't be edited. */
  labels: { none: string; readOnly: string }
  /** Shown but not edited: a document open read-only. */
  disabled?: boolean
  /** The value can't be written as it is; `describedBy` is the id of the text that says why. */
  invalid?: boolean
  describedBy?: string
  /** The id of the text naming the field, for a control made of several (a list of choices). */
  labelledBy?: string
}

const text = (value: FormValue) => (typeof value === "string" ? value : "")

/** What every single control takes: its id, its state, and how it says it is wrong. */
const common = ({ id, disabled, invalid, describedBy }: GristFieldProps) => ({
  id,
  disabled,
  "aria-invalid": invalid ? true : undefined,
  "aria-describedby": invalid ? describedBy : undefined,
})

/** Text, and any type with no control of its own. */
export function TextField(props: GristFieldProps) {
  return <Input {...common(props)} value={text(props.value)} onChange={(e) => props.onChange(e.target.value)} />
}

/** Text whose column wraps. */
export function LongTextField(props: GristFieldProps) {
  return <Textarea {...common(props)} value={text(props.value)} onChange={(e) => props.onChange(e.target.value)} />
}

/** Numeric and Int: text, read when it is written (`fromForm`) as Grist reads what is typed in its cell. */
export function NumberField(props: GristFieldProps) {
  return (
    <Input
      {...common(props)}
      inputMode={props.field.kind === "int" ? "numeric" : "decimal"}
      value={text(props.value)}
      onChange={(e) => props.onChange(e.target.value)}
    />
  )
}

/** Bool (Toggle). */
export function BoolField({ id, disabled, value, onChange, invalid, describedBy }: GristFieldProps) {
  return <Switch id={id} disabled={disabled} aria-describedby={invalid ? describedBy : undefined} checked={value === true} onCheckedChange={(checked) => onChange(checked === true)} />
}

/** Date: the browser's own date box. */
export function DateField(props: GristFieldProps) {
  return <Input {...common(props)} type="date" value={text(props.value)} onChange={(e) => props.onChange(e.target.value)} />
}

/** DateTime: the browser's own box, on the column's clock (`toForm` and `fromForm` convert). */
export function DateTimeField(props: GristFieldProps) {
  return <Input {...common(props)} type="datetime-local" value={text(props.value)} onChange={(e) => props.onChange(e.target.value)} />
}

/** Choice: the column's choices, and the cell's own value when it is none of them. */
export function ChoiceField(props: GristFieldProps) {
  const { field, labels } = props
  const value = text(props.value)
  const choices = value && !field.choices.includes(value) ? [...field.choices, value] : field.choices
  return (
    <NativeSelect {...common(props)} value={value} onChange={(e) => props.onChange(e.target.value)}>
      <NativeSelectOption value="">{labels.none}</NativeSelectOption>
      {choices.map((choice) => (
        <NativeSelectOption key={choice} value={choice}>
          {choice}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  )
}

/** ChoiceList: a button to press per choice, the cell's own values included. */
export function ChoiceListField({ field, value, onChange, disabled, labelledBy, invalid, describedBy }: GristFieldProps) {
  const chosen = Array.isArray(value) ? value : []
  const choices = [...field.choices, ...chosen.filter((choice) => !field.choices.includes(choice))]
  return (
    <div role="group" aria-labelledby={labelledBy} aria-describedby={invalid ? describedBy : undefined} className="flex flex-wrap gap-1">
      {choices.map((choice) => {
        const on = chosen.includes(choice)
        return (
          <Button
            key={choice}
            type="button"
            size="sm"
            variant={on ? "secondary" : "outline"}
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onChange(on ? chosen.filter((other) => other !== choice) : [...chosen, choice])}
          >
            {choice}
          </Button>
        )
      })}
    </div>
  )
}

/** Ref: the rows of the table it points to; before they are read, the row the cell holds. */
export function RefField(props: GristFieldProps) {
  const value = text(props.value)
  const rows = props.options ?? (value ? [{ id: Number(value), label: `#${value}` }] : [])
  return (
    <NativeSelect {...common(props)} value={value} onChange={(e) => props.onChange(e.target.value)}>
      <NativeSelectOption value="">{props.labels.none}</NativeSelectOption>
      {rows.map((row) => (
        <NativeSelectOption key={row.id} value={String(row.id)}>
          {row.label}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  )
}

/** A cell that can't be edited (a formula, a list of references, attachments): its text, as its column shows it. */
export function ReadOnlyField({ id, value, labels }: GristFieldProps) {
  return <Input id={id} readOnly value={text(value)} title={labels.readOnly} className="bg-muted" />
}

/**
 * A control per kind: a kind added to `FieldKind` doesn't compile without
 * one. A row's files are a form's (`FilesField`, drawn by `FieldRow`): they
 * bring the file viewer, which a widget that sets one value doesn't carry.
 */
const CONTROLS: Record<Exclude<FieldKind, "files">, (props: GristFieldProps) => ReactNode> = {
  text: TextField,
  longText: LongTextField,
  number: NumberField,
  int: NumberField,
  bool: BoolField,
  date: DateField,
  datetime: DateTimeField,
  choice: ChoiceField,
  choiceList: ChoiceListField,
  ref: RefField,
  readonly: ReadOnlyField,
}

/** The control of a field, by its column's type. */
export function GristField(props: GristFieldProps) {
  const { kind } = props.field
  const Control = CONTROLS[kind === "files" ? "readonly" : kind]
  return <Control {...props} />
}
