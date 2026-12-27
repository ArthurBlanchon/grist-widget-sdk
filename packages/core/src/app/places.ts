/** The document's custom widgets: each one's place is a row of `_grist_Views_section`. */
export const SECTIONS = "_grist_Views_section"

type Options = { customView?: string; html?: string }
type CustomView = { url?: string | null; widgetDef?: { url?: string } | null; access?: string; widgetOptions?: Record<string, unknown> | null; columnsMapping?: Record<string, unknown> | null }

/** `table`, `page`: their rows in Grist. `kind`: at its address, or held by the document. `address`: its own, or the one it was saved from. */
export type Place = { id: number; table: unknown; page: unknown; kind: "custom" | "creator"; address: string; options: Options; view: CustomView }

/** The folder a page's address is in: `https://site/widget/v0/`, with or without its last slash, `index.html` or parameters. */
export function folder(url: string): string {
  const at = new URL(url)
  at.search = at.hash = ""
  at.pathname = at.pathname.replace(/(\/index\.html|\/)?$/, "/")
  return at.href
}

/** The place of every widget whose address is known. Needs full access. */
export async function widgetPlaces(): Promise<Place[]> {
  const table = await grist.docApi.fetchTable(SECTIONS)
  return table.id!.flatMap((id, i) => {
    const kind = table.parentKey![i]
    if (kind !== "custom" && kind !== "creator") return []
    try {
      const options = JSON.parse(String(table.options![i])) as Options
      const view = JSON.parse(options.customView!) as CustomView
      const address = folder(kind === "custom" ? view.url || view.widgetDef!.url! : /data-saved="(\S+) \d+"/.exec(options.html!)![1]!)
      return [{ id: id as number, table: table.tableRef?.[i], page: table.parentId?.[i], kind, address, options, view }]
    } catch {
      return [] // No widget chosen yet, or nothing that reads as one.
    }
  })
}
