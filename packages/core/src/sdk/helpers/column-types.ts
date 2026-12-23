const bases = new Map<string, readonly string[]>()

/**
 * @internal The base types a declared type accepts: `"Text,Ref:People"` → `["Text", "Ref"]`; none declared reads as `["Any"]`.
 * Each type is split once: this is read for every cell of every row.
 */
export function basesOf(type: string | undefined): readonly string[] {
  const key = type ?? "Any"
  let out = bases.get(key)
  if (!out) {
    out = key
      .split(",")
      .map((t) => t.trim().split(":")[0]!)
      .filter(Boolean)
    bases.set(key, out)
  }
  return out
}

/**
 * @internal Seconds since the epoch as a `Date`. In a DateTime column
 * (`"DateTime:Europe/Paris"`) it carries the column's `timezone`, as the
 * plugin API's own dates do: the clock it is read on, UTC when the type names none.
 * A type that accepts others too (`"DateTime,Date"`) doesn't say which the column has: no clock.
 */
export function dateOf(seconds: number, type: string | undefined): Date & { timezone?: string } {
  const date = new Date(seconds * 1000)
  const dateTime = /^DateTime(?::([^,]*))?$/.exec(type ?? "")
  return dateTime ? Object.assign(date, { timezone: dateTime[1] || "UTC" }) : date
}
