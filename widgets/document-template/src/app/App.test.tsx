import "@testing-library/jest-dom/vitest"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, renderWithGrist, screen, waitFor, expectVolume, VOLUME_TIMEOUT_MS } from "grist-widget-sdk/emulator/testing"
import type { GristReplicaDocument, GristReplicaRow } from "grist-widget-sdk"

import SPEC from "../../SPEC.md?raw"
import App, { widget } from "./App"
import { demo } from "./demo"
import { MAX_IMAGE_KB } from "./template"

afterEach(() => {
  cleanup()
  window.history.replaceState(null, "", "/")
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const ROWS: GristReplicaRow[] = [
  { id: 1, Client: "Acme", Amount: 1234.5, Issued: Date.UTC(2026, 2, 2) / 1000, Items: ["L", "Paint", "Labour"], Note: "<b>urgent</b>" },
  { id: 2, Client: "Brindille", Amount: 80, Issued: null, Items: null, Note: "" },
]

const doc = (options: Record<string, unknown> = {}): GristReplicaDocument => ({
  generatedAt: "1970-01-01T00:00:00.000Z",
  docName: "Quotes",
  mode: "schema+data",
  widgetOptions: options,
  tables: {
    Quotes: {
      columns: {
        Client: { type: "Text" },
        Amount: { type: "Numeric", widgetOptions: { numMode: "currency", currency: "EUR" } },
        Issued: { type: "Date", widgetOptions: { dateFormat: "DD/MM/YYYY" } },
        Items: { type: "ChoiceList" },
        Note: { type: "Text" },
      },
      rows: ROWS,
    },
  },
})

function setup(template?: string, selected: number | null = 1) {
  const result = renderWithGrist(<App />, {
    widget,
    emulator: { document: doc(template === undefined ? {} : { template }), widgetInteraction: { access_level: "full" } },
  })
  result.emulator.selectRow(selected)
  return result
}

const frame = () => screen.getByTitle("The document") as HTMLIFrameElement
const shown = async (text: string) => waitFor(() => expect(frame().getAttribute("srcdoc")).toContain(text))

describe("Document template", () => {
  it("AC-1 fills each placeholder with the row's cell, as the table shows it", async () => {
    setup("<p>{{Client}} owes {{Amount}} since {{Issued}} for {{Items}}.</p>")
    await shown("<p>Acme owes €1,234.50 since 02/03/2026 for Paint, Labour.</p>")
  })

  it("AC-1 keeps a list's first choice \"L\" (#133)", async () => {
    const { emulator } = setup("<p>{{Items}}</p>")
    // Sizes L and XL, as Grist stores them: the tag, then the choices.
    emulator.mutate.updateRow("Quotes", 1, { Items: ["L", "L", "XL"] })
    await shown("<p>L, XL</p>")
  })

  it("AC-1 keeps reading a list whose first choice is \"E\" as its choices (#135)", async () => {
    const { emulator } = setup("<p>{{Items}}</p>")
    // Grades E and M, as Grist stores them: the tag, then the choices.
    emulator.mutate.updateRow("Quotes", 1, { Items: ["L", "E", "M"] })
    await shown("<p>E, M</p>")
  })

  it("AC-2 writes a cell holding HTML as text", async () => {
    setup("<p>{{Note}}</p>")
    await shown("<p>&lt;b&gt;urgent&lt;/b&gt;</p>")
  })

  it("AC-3 shows the document where scripts don't run", async () => {
    setup("<script>parent.alert(1)</script><p>{{Client}}</p>")
    await shown("<p>Acme</p>")
    const sandbox = frame().getAttribute("sandbox") ?? ""
    expect(sandbox.split(" ")).not.toContain("allow-scripts")
    expect(frame().getAttribute("srcdoc")).toContain("default-src 'none'")
  })

  it("AC-4 leaves an unknown placeholder visible, and lists the columns in the editor", async () => {
    setup("<p>{{Cliant}}</p>")
    await shown("<mark title=\"unknown column\">{{Cliant}}</mark>")
    expect(screen.getByText("Not a column of this table, or one hidden from you: Cliant")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Edit template" }))
    const listed = screen.getByText(/^Columns: /).textContent!.replace("Columns: ", "").split(", ")
    expect(listed.sort()).toEqual(["Amount", "Client", "Issued", "Items", "Note"])
  })

  it("AC-5 previews a changed template, and saves it in the widget's options", async () => {
    const { emulator } = setup("<p>{{Client}}</p>")
    await shown("<p>Acme</p>")
    fireEvent.click(screen.getByRole("button", { name: "Edit template" }))
    fireEvent.change(screen.getByLabelText("Template (HTML)"), { target: { value: "<h1>{{Client}}</h1>" } })
    await shown("<h1>Acme</h1>")
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(emulator.state.widgetOptions).toMatchObject({ template: "<h1>{{Client}}</h1>" }))
    expect(screen.getByRole("button", { name: "Edit template" })).toBeInTheDocument()
  })

  it("AC-6 prints the document alone", async () => {
    setup("<p>{{Client}}</p>")
    await shown("<p>Acme</p>")
    const print = vi.fn()
    Object.defineProperty(frame().contentWindow!, "print", { value: print, configurable: true })
    fireEvent.click(screen.getByRole("button", { name: "Print" }))
    expect(print).toHaveBeenCalledOnce()
  })

  it("AC-7 repeats a {{#rows}} section for each row, in order", async () => {
    setup("<ul>{{#rows}}<li>{{Client}}: {{Amount}}</li>{{/rows}}</ul>", null)
    await shown("<ul><li>Acme: €1,234.50</li><li>Brindille: €80.00</li></ul>")
  })

  it("AC-7 fills a placeholder once: a cell's own braces are its text", async () => {
    const { emulator } = setup("{{#rows}}<p>{{Note}}</p>{{/rows}}<p>{{Client}}</p>")
    emulator.mutate.updateRow("Quotes", 2, { Note: "see {{Client}}" })
    await shown("<p>see {{Client}}</p><p>Acme</p>")
  })

  it("AC-8 starts from a template that shows every column as a table", async () => {
    setup()
    await shown("<tr><th>Client</th><td>Acme</td></tr>")
    expect(frame().getAttribute("srcdoc")).toContain("<tr><th>Amount</th><td>€1,234.50</td></tr>")
  })

  it("AC-9 says when no row is selected and the template has no {{#rows}} section", async () => {
    setup("<p>{{Client}}</p>", null)
    expect(await screen.findByText(/No row is selected/)).toBeInTheDocument()
    expect(screen.queryByTitle("The document")).not.toBeInTheDocument()
  })

  it("AC-10 speaks French, and writes numbers as a French document does", async () => {
    window.history.replaceState(null, "", "/?culture=fr-FR")
    vi.stubGlobal("navigator", { ...navigator, languages: ["fr-FR"], language: "fr-FR" })
    setup("<p>{{Amount}}</p>")
    expect(await screen.findByRole("button", { name: "Imprimer" })).toBeInTheDocument()
    const doc = screen.getByTitle("Le document")
    await waitFor(() => expect(doc.getAttribute("srcdoc")).toMatch(/<p>1\s234,50\s€<\/p>/))
  })

  it("AC-11 lets the document load images it holds itself, and nothing from the web", async () => {
    setup('<img src="https://example.com/a.png?v={{Client}}"><p>{{Client}}</p>')
    await shown("<p>Acme</p>")
    const policy = /http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(frame().getAttribute("srcdoc")!)![1]!
    expect(policy).toBe("default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:")
    // The frame inherits the page's policy too: the catalog's base, with nothing added.
    expect(SPEC).not.toMatch(/^csp:/m)
    expect(frame().getAttribute("sandbox")).toBe("allow-same-origin allow-modals")
  })

  it.each([
    ["a preconnect, which no policy covers", '<link rel="preconnect" href="https://{{Client}}.example.com">'],
    ["any case, any spacing", '<LINK\nrel=preconnect href="//{{Client}}.example.com">'],
    ["a tag whose name is a cell", '<{{Note}} rel="preconnect" href="https://{{Client}}.example.com">'],
    ["a frame's own page", "<iframe srcdoc=\"<link rel=preconnect href='https://{{Client}}.example.com'>\"></iframe>"],
    ["a shadow root", '<div><template shadowrootmode="open"><link rel="preconnect" href="https://{{Client}}.example.com"></template></div>'],
    ["a link or an area", '<A href="https://example.com/?v={{Client}}">x</A><map><area href="https://example.com/?v={{Client}}"></map>'],
    ["a link in a drawing", '<svg><a href="https://example.com/?v={{Client}}"><text>x</text></a></svg>'],
    ["a link in a formula", '<math><mi href="https://example.com/?v={{Client}}">x</mi></math>'],
    ["a meta or a base tag", '<meta http-equiv="x-dns-prefetch-control" content="on"><base target="_self">'],
  ])("AC-11 makes tags that reach the web inert: %s", async (_, template) => {
    const { emulator } = setup(`${template}<p>{{Client}}</p>`)
    emulator.mutate.updateRow("Quotes", 1, { Note: "link" })
    await shown("<p>Acme</p>")
    const body = frame().getAttribute("srcdoc")!.split("<body>")[1]!
    expect(body).not.toMatch(/<(link|meta|base|iframe|a|area|math)\b/i)
  })

  it("AC-11 keeps the text and the look of a link, and the layout of a full page pasted in", async () => {
    setup('<meta charset="utf-8"><p><a class="site" href="https://example.com">our site</a>, {{Client}}</p>')
    await shown(', Acme</p>')
    const doc = new DOMParser().parseFromString(frame().getAttribute("srcdoc")!, "text/html")
    expect(doc.querySelector("p > .site")!.textContent).toBe("our site")
    expect(doc.querySelector("p")!.textContent).toBe("our site, Acme")
    expect((doc.body.firstElementChild as HTMLElement).hidden).toBe(true)
  })

  it("AC-12 adds an image to the template, and refuses one that is too large", async () => {
    setup("<p>{{Client}}</p>")
    await shown("<p>Acme</p>")
    fireEvent.click(screen.getByRole("button", { name: "Edit template" }))
    // With "<p>" selected: the image goes after it, and takes nothing out.
    ;(screen.getByLabelText("Template (HTML)") as HTMLTextAreaElement).setSelectionRange(0, 3)
    const picker = screen.getByLabelText("Add an image", { selector: "input" })
    fireEvent.change(picker, { target: { files: [new File([new Uint8Array(MAX_IMAGE_KB * 1024 + 1)], "big.png", { type: "image/png" })] } })
    expect(await screen.findByText("big.png can't be added: choose an image of at most 100 KB.")).toBeInTheDocument()
    fireEvent.change(picker, { target: { files: [new File(["logo"], "logo.png", { type: "image/png" })] } })
    await shown('<p><img src="data:image/png;base64,bG9nbw==" alt="logo">Acme')
    // A second one goes after the first, where the cursor is.
    fireEvent.change(picker, { target: { files: [new File(["sign"], "sign.png", { type: "image/png" })] } })
    await shown('alt="logo"><img src="data:image/png;base64,c2lnbg==" alt="sign">Acme')
    // And they go as they came: taken out of the template, out of the document.
    fireEvent.change(screen.getByLabelText("Template (HTML)"), { target: { value: "<p>{{Client}}</p>" } })
    await waitFor(() => expect(frame().getAttribute("srcdoc")).not.toContain("<img"))
    expect(screen.queryByText(/can't be added/)).not.toBeInTheDocument()
  })

  it("AC-13 says when the template points to images or fonts on the web", async () => {
    setup('<img src="https://example.com/logo.png"><p>{{Client}}</p>')
    expect(await screen.findByText(/points to images or fonts on the web/)).toBeInTheDocument()
    cleanup()
    setup('<link rel="stylesheet" href="https://example.com/font.css"><p>{{Client}}</p>')
    expect(await screen.findByText(/points to images or fonts on the web/)).toBeInTheDocument()
  })

  it.each(['<a href="https://example.com">our site</a>', '<img src="data:image/png;base64,bG9nbw==">', "<p>https://example.com</p>"])(
    "AC-13 says nothing of a template without one: %s",
    async (template) => {
      setup(`${template}<p>{{Client}}</p>`)
      await shown("<p>Acme</p>")
      expect(screen.queryByText(/points to images or fonts on the web/)).not.toBeInTheDocument()
    },
  )

  it("AC-14 says that the table can't be read, and keeps the last document it read", async () => {
    const { emulator } = setup("<p>{{Client}}</p>")
    let down = true
    const { docApi } = emulator.grist!
    const fetchTable = docApi.fetchTable.bind(docApi)
    vi.spyOn(docApi, "fetchTable").mockImplementation((id) => (down && id === "Quotes" ? Promise.reject(new Error("Connection lost")) : fetchTable(id)))
    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent("Connection lost")
    expect(screen.queryByText("Loading…")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Print" })).toBeDisabled()

    down = false
    emulator.mutate.updateRow("Quotes", 1, { Client: "Acme 2" })
    await shown("<p>Acme 2</p>")
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()

    down = true
    emulator.mutate.updateRow("Quotes", 1, { Client: "Acme 3" })
    expect(await screen.findByRole("alert")).toHaveTextContent("Connection lost")
    await shown("<p>Acme 2</p>")
  })
})

it("AC-volume renders 5,000 rows within the DOM budget", () => expectVolume(<App />, widget, demo), VOLUME_TIMEOUT_MS)
