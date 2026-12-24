/** Text for matching: lower case, without accents. */
export function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
}

/** Whether `query` (already normalized) occurs in any of `fields`, each as the widget shows it. */
export const matches = (query: string, fields: readonly string[]): boolean =>
  query === "" || fields.some((f) => normalize(f).includes(query))
