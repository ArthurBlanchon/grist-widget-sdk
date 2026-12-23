/**
 * The template language: `{{Column}}` for a cell, `{{#rows}} … {{/rows}}`
 * for a section repeated per row. Cells are written as escaped text, so a
 * cell can never add markup; the template's own HTML is kept as written.
 */

import { cellText } from "grist-widget-sdk"

export { cellText }

export type Row = Record<string, unknown> & { id: number }

const PLACEHOLDER = /\{\{\s*([A-Za-z_][\w]*)\s*\}\}/g
const SECTION = /\{\{#rows\}\}([\s\S]*?)\{\{\/rows\}\}/g

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)
}

function fill(part: string, row: Row | null, columns: ReadonlySet<string>, locale: string): string {
  return part.replace(PLACEHOLDER, (whole, name: string) =>
    row && columns.has(name) ? escapeHtml(cellText(row[name], locale)) : `<mark title="unknown column">${escapeHtml(whole)}</mark>`,
  )
}

/** The document's HTML: `row`'s cells in the placeholders, each of `rows` in the sections. */
export function render(template: string, row: Row | null, rows: readonly Row[], columns: ReadonlySet<string>, locale: string): string {
  const withSections = template.replace(SECTION, (_, inner: string) => rows.map((r) => fill(inner, r, columns, locale)).join(""))
  return fill(withSections, row, columns, locale)
}

export const hasSection = (template: string) => /\{\{#rows\}\}/.test(template)

/** The placeholders a template names. */
export function placeholders(template: string): string[] {
  return [...new Set([...template.matchAll(PLACEHOLDER)].map((m) => m[1]!))]
}

/** A template that shows every column as a table: the starting point. */
export function defaultTemplate(columns: readonly string[]): string {
  const lines = columns.map((c) => `    <tr><th>${escapeHtml(c)}</th><td>{{${c}}}</td></tr>`).join("\n")
  return `<style>
  body { font-family: system-ui, sans-serif; margin: 2rem; }
  th { text-align: left; padding-right: 1rem; }
</style>
<table>
${lines}
</table>
`
}

/**
 * The page the frame shows: the document, which reaches nothing outside
 * itself. A template is filled with cells before it loads, so an address in
 * it could hold them.
 *
 * - The policy loads only the images, fonts and styles the document holds.
 *   Scripts don't run: the frame's sandbox has no allow-scripts.
 * - Tags that reach out in ways no policy covers do nothing: a preconnect
 *   names a host, a frame holds a page of its own, a link opens a tab, and
 *   any element of a formula can be a link. A link and a formula become
 *   `g`, which keeps their text (and is a plain group in a drawing).
 *   Done on the filled text, as a cell can complete a tag's name.
 */
export function page(body: string): string {
  const inert = body.replace(/<(?:link|meta|base|iframe|area)\b/gi, "<wbr hidden").replace(/<(\/?)(?:a|math)\b/gi, "<$1g")
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:"></head><body>${inert}</body></html>`
}

/** Whether a document points to images or fonts on the web, which its page doesn't load. */
export const hasWebFile = (html: string) =>
  /<(?:img|image|source|input|video|link)\b[^>]*\b(?:src|srcset|href|poster)\s*=\s*["']?\s*(?:https?:)?\/\/|url\(\s*["']?\s*(?:https?:)?\/\//i.test(html)

/** The largest image file the editor adds: it is kept in the widget's options, as text. */
export const MAX_IMAGE_KB = 100

/** An image file as the tag that shows it, the file inside; null when it isn't an image, or is too large. */
export async function imageTag(file: File): Promise<string | null> {
  if (!file.type.startsWith("image/") || file.size > MAX_IMAGE_KB * 1024) return null
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error ?? new Error("The file can't be read"))
    reader.readAsDataURL(file)
  })
  return `<img src="${escapeHtml(data)}" alt="${escapeHtml(file.name.replace(/\.\w+$/, ""))}">`
}
