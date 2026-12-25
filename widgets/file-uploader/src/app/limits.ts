/** The files the widget takes, as its settings say: types (as an `accept` list) and a size limit. */
export type Limits = { accept: string; maxSizeMB: number }

/** Whether `file` matches an `accept` list such as `image/*, .pdf, application/zip`. */
export function accepts(file: { name: string; type: string }, accept: string): boolean {
  const rules = accept
    .split(",")
    .map((r) => r.trim().toLowerCase())
    .filter(Boolean)
  if (rules.length === 0) return true
  const name = file.name.toLowerCase()
  const type = file.type.toLowerCase()
  return rules.some((r) => (r.startsWith(".") ? name.endsWith(r) : r.endsWith("/*") ? type.startsWith(r.slice(0, -1)) : type === r))
}

export type Refusal = { name: string; reason: "size" | "type" }

/** Why `file` is refused under `limits`, or null when it is taken. */
export function refusal(file: { name: string; type: string; size: number }, limits: Limits): Refusal | null {
  if (!accepts(file, limits.accept)) return { name: file.name, reason: "type" }
  if (file.size > limits.maxSizeMB * 1024 * 1024) return { name: file.name, reason: "size" }
  return null
}
