# 0037. One door for every write of a record

- **Status:** accepted; completes [0036](./0036-one-cell.md)
- **Date:** 2026-12-25

## Context

Grist takes almost any value: a date out of range, or a number typed "1,234",
is kept as text in its column, a bare list becomes an error, and nobody is
told. It also writes over a cell that a colleague changed a minute ago, or
that the access rules hide from the person writing. The catalog's widgets
each guarded against some of this, in their own way, and lost the rest.

## Decision

- **Every write of a record goes through `write-door.ts`:** `updateRecord`,
  `addRecord`, `create`, `update` and `upsert` on any table, and `write`. The
  builder has nothing to call: `w.updateRecord({ Due: "2026-01-05" })` is still one
  line.
- **A value is what a cell reads as,** and the door stores it by the column's
  real type, asked at each write. A value the column doesn't take is refused.
  So is one for a column a formula computes, or that doesn't exist.
- **An update doesn't write over a hidden cell.** Nobody can want to replace
  what they can't see.
- **A record can be written back whole,** and loses nothing. A value left as
  it was stands for its cell: over that same cell nothing is written, and
  anywhere else, a new row, another one, the same one since changed, it is
  written as any value. A text that its column doesn't take ("soon" in a date),
  `null` in the record, is written as that text. A hidden cell or an error,
  `null` too, stays as it is there, and is refused elsewhere, where it would
  be lost.
- **`seen` is optional.** With it, a cell that changed since is a conflict,
  and the error gives its value now, enough to offer "keep mine" or "take
  theirs". Keeping mine is the same call with `seen` brought up to date, never
  a write without comparing. Without it, nothing is compared.
- **One way to fail: the promise rejects,** with a `GristWriteError` whose
  `reason` is closed, and nothing is written. An outcome to read would be
  lost by whoever doesn't read it. A rejection isn't: the SDK shows it in an
  alert even when nobody awaits the write. A caller that shows the failure
  itself, such as a field offering "keep mine", says so: `alert: false`.
- **The SDK compares, just before it writes.** Grist has one conditional
  write, `AddOrUpdateRecord` with the old value in `require`, but refuses it
  ("Blocked by table read access rules") to a person from whom a rule hides
  any cell of the table. One way that works for everyone beats two.
- **`write` makes several changes as one,** in one table or more: an invoice
  and its lines. All of them are written, or none, and one Undo takes them
  back. Without it, a widget made a write for each row, or went around the
  door. A row it adds has no id yet: `add` gives a stand-in, which the door
  takes in a Ref column to that table, in the same write. Grist would keep its
  number, `-1`, anywhere else, and 1.7.10 in a RefList too.
- **`applyActions` is the way around the door,** for the schema and for what
  the door doesn't do.

## Consequences

- **A window is left,** of about one round trip to the server. In a real
  Grist 1.7.22, a change was written over when it landed in the 60 ms around
  the write, 100 ms with a round trip of 50 ms, 120 ms with one of 100 ms.
  The docs say "about a tenth of a second", never "atomic".
- A write costs one more round trip, for the columns' types. The section's
  mapped columns are compared from the browser's memory. Any other column or
  table is read whole, and only when `seen` is given: without it, a hidden
  cell there isn't noticed, nor is one in a row that `upsert` finds.
- **A table or a column hidden whole** isn't in what Grist says of the
  document. A new row goes through, for a form that people fill without seeing
  the answers: each value is sent as it says it is, and Grist, which knows the
  column, reads it right or refuses a name that doesn't exist. An update is
  refused, since nothing can be compared; `applyActions` makes it.
