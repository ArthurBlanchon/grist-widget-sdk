/** @internal The base types a declared type accepts: `"Text,Ref:People"` → `["Text", "Ref"]`; none declared reads as `["Any"]`. */
export function basesOf(type: string | undefined): string[] {
  return (type ?? "Any")
    .split(",")
    .map((t) => t.trim().split(":")[0]!)
    .filter(Boolean)
}
