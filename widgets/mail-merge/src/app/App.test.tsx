import "@testing-library/jest-dom/vitest"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, installJsdomStubs, renderWithGrist, screen, waitFor, within, expectVolume, VOLUME_TIMEOUT_MS } from "grist-widget-sdk/emulator/testing"
import type { GristReplicaDocument, GristReplicaRow } from "grist-widget-sdk"

import App, { Settings, widget } from "./App"
import { link, recipients } from "./mail"
import { demo } from "./demo"

beforeAll(installJsdomStubs)

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const day = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / 1000
const MEMBERS: GristReplicaRow[] = [
  // Sizes L and M, as Grist stores them: the tag, then the choices.
  { id: 1, Name: "Zoé", Email: "zoe@example.org", Ends: day(2027, 3, 1), Fee: 1200.5, SentAt: null, SentDay: null, Done: false, Club: 2, gristHelper_Display: "Chess", Sizes: ["L", "L", "M"], Form: "Booking form https://example.org/book" },
  { id: 2, Name: "Ana", Email: "ana@example.org; bo@example.org", Ends: day(2027, 6, 9), Fee: 40, SentAt: null, SentDay: null, Done: false, Club: 1, gristHelper_Display: "Rowing" },
  { id: 3, Name: "Nobody", Email: "not an address", Ends: null, Fee: 0, SentAt: null, SentDay: null, Done: false, Club: 0, gristHelper_Display: "" },
]

const doc = (rows = MEMBERS, widgetOptions?: Record<string, unknown>): GristReplicaDocument => ({
  generatedAt: "1970-01-01T00:00:00.000Z",
  docName: "Members",
  mode: "schema+data",
  widgetOptions,
  tables: {
    Table1: {
      columns: {
        Name: { type: "Text", label: "Name", parentPos: 1 },
        Email: { type: "Text", label: "Email", parentPos: 2 },
        Ends: { type: "Date", label: "Ends", parentPos: 3, widgetOptions: { dateFormat: "DD/MM/YYYY" } },
        Fee: { type: "Numeric", label: "Fee", parentPos: 4, widgetOptions: { numMode: "currency", currency: "EUR" } },
        SentAt: { type: "DateTime:UTC", label: "SentAt", parentPos: 5 },
        SentDay: { type: "Date", label: "SentDay", parentPos: 6 },
        Done: { type: "Bool", label: "Done", parentPos: 7 },
        Club: { type: "Ref:Clubs", label: "Club", parentPos: 8, visibleColRef: 30, displayColRef: 31 },
        Sizes: { type: "ChoiceList", label: "Sizes", parentPos: 9 },
        Visit: { type: "DateTime:America/New_York", label: "Visit", parentPos: 10 },
        Renewed: { type: "Any", label: "Renewed", parentPos: 11, isFormula: true, formula: "$Ends" },
        gristHelper_Display: { type: "Any", colRef: 31, isFormula: true, formula: "$Club.Name" },
        Rate: { type: "Any", label: "Rate", parentPos: 12, isFormula: true, formula: "1 / 0" },
        Form: { type: "Text", label: "Form", parentPos: 13, widgetOptions: { widget: "HyperLink" } },
      },
      rows,
    },
    Clubs: { columns: { Name: { type: "Text", label: "Name", colRef: 30 } }, rows: [{ id: 1, Name: "Rowing" }, { id: 2, Name: "Chess" }] },
  },
})

const TEMPLATE = { subject: "Renewal for {{Name}}", body: "Dear {{Name}},\nyour membership ends on {{Ends}}; the fee is {{Fee}}.", client: "mailto" }

function setup(options: Record<string, unknown> | null = TEMPLATE, sent?: string, rows?: GristReplicaRow[]) {
  const result = renderWithGrist(<><App /><Settings /></>, { widget, emulator: { document: doc(rows, options ?? undefined), widgetInteraction: { access_level: "full" } } })
  result.emulator.setColumnMappings(sent ? { Email: "Email", Sent: sent } : { Email: "Email" })
  return result
}

const openLink = (to: string) => screen.findByRole("link", { name: `Open the e-mail to ${to}` })
const params = (href: string) => new URLSearchParams(href.slice(href.indexOf("?") + 1))
const cell = (emulator: ReturnType<typeof setup>["emulator"], id: number, col: string) =>
  (emulator.state.tables.get("Table1")!.rows.find((r) => r.id === id) as Record<string, unknown>)[col]

describe("Mail merge", () => {
  it("AC-1 puts each row's cells in its e-mail, as text", async () => {
    setup()
    const href = (await openLink("zoe@example.org")).getAttribute("href")!
    expect(params(href).get("subject")).toBe("Renewal for Zoé")
    expect(params(href).get("body")).toBe("Dear Zoé,\r\nyour membership ends on 01/03/2027; the fee is €1,200.50.")
    expect(screen.getByTestId("preview-subject")).toHaveTextContent("Renewal for Zoé")
  })

  it("AC-1 fills columns that aren't mapped, a reference as the text its column shows, a link with its address", async () => {
    // Grist sends a mapped widget only Email: Name and Club come from the table.
    const { emulator } = setup({ ...TEMPLATE, subject: "{{Name}}, {{Club}} club: {{Form}}" })
    const subject = async () => params((await openLink("zoe@example.org")).getAttribute("href")!).get("subject")
    await waitFor(async () => expect(await subject()).toBe("Zoé, Chess club: Booking form https://example.org/book"))
    // And as they are now, though what the section sends hasn't changed.
    act(() => emulator.mutate.updateRow("Table1", 1, { Name: "Zoé Roy" }))
    await waitFor(async () => expect(await subject()).toBe("Zoé Roy, Chess club: Booking form https://example.org/book"))
  })

  it("AC-1 writes a date and time on its column's clock, a formula's date as a date, and its error as Grist shows it", async () => {
    // Still the evening of November 30 in New York; a formula's cells carry their own type, as Grist stores them.
    const rows = [{ ...MEMBERS[0]!, Visit: Date.UTC(2026, 11, 1, 2, 30) / 1000, Renewed: ["d", day(2027, 3, 1)], Rate: ["E", "ZeroDivisionError"] }]
    setup({ ...TEMPLATE, subject: "{{Visit}} | {{Renewed}} | {{Rate}}" }, undefined, rows)
    const subject = async () => params((await openLink("zoe@example.org")).getAttribute("href")!).get("subject")!.replace(/\s/g, " ")
    await waitFor(async () => expect(await subject()).toBe("2026-11-30 9:30pm | 2027-03-01 | #DIV/0!"))
  })

  it("AC-1 keeps a list's first choice \"L\", from the table as from the section (#133)", async () => {
    setup({ ...TEMPLATE, subject: "{{Name}}: {{Sizes}}" })
    await waitFor(async () => expect(params((await openLink("zoe@example.org")).getAttribute("href")!).get("subject")).toBe("Zoé: L, M"))
  })

  it("AC-1 keeps reading a list whose first choice is \"E\" as its choices (#135)", async () => {
    // Grades E and M, as Grist stores them: the tag, then the choices.
    const rows = MEMBERS.map((r) => (r.id === 1 ? { ...r, Sizes: ["L", "E", "M"] } : r))
    setup({ ...TEMPLATE, subject: "{{Name}}: {{Sizes}}" }, undefined, rows)
    await waitFor(async () => expect(params((await openLink("zoe@example.org")).getAttribute("href")!).get("subject")).toBe("Zoé: E, M"))
  })

  it.each(["mailto", "gmail", "outlook"])("AC-1 previews the e-mail as it is sent, to the character (%s)", async (client) => {
    const rows = [{ ...MEMBERS[0]!, Name: "Zoé & Cie\nligne 2  \"fin\"" }]
    setup({ client, subject: "Reçu {{Fee}} & 100% + «{{Name}}» #1", body: "Bonjour {{Name}},\n\n  {{Ends}}\t? a=b&c=d 👋🏽 {{Nope}}\n" }, undefined, rows)
    const sent = params((await openLink("zoe@example.org")).getAttribute("href")!)
    expect(screen.getByTestId("preview-subject").textContent).toBe(sent.get("su") ?? sent.get("subject"))
    expect(screen.getByTestId("preview-body").textContent).toBe(sent.get("body")!.replace(/\r\n/g, "\n"))
    expect(sent.get("body")).toContain("Zoé & Cie")
  })

  it("AC-2 says when a placeholder names no column, and keeps it as written", async () => {
    setup({ ...TEMPLATE, subject: "Hi {{Nickname}}" })
    expect(await screen.findByText("Not a column of this table, or one hidden from you: Nickname. It is sent as written.")).toBeInTheDocument()
    expect(params((await openLink("zoe@example.org")).getAttribute("href")!).get("subject")).toBe("Hi {{Nickname}}")
  })

  it("AC-2 names a hidden cell or an error before its e-mail is opened, for the row previewed and the next one", async () => {
    setup({ ...TEMPLATE, subject: "{{Name}} {{Rate}}" }, "Done", [{ ...MEMBERS[0]!, Done: true, Rate: ["E", "ZeroDivisionError"] }, { ...MEMBERS[1]!, Name: ["C"] }, MEMBERS[2]!])
    expect(await screen.findByText(/^In the e-mail to zoe@example.org, no value to read in: Rate\./)).toBeInTheDocument()
    expect(screen.getByText(/^In the e-mail to ana@example.org, bo@example.org, no value to read in: Name\./)).toBeInTheDocument()
  })

  it("AC-3 opens the e-mail in the chosen client", async () => {
    setup()
    expect((await openLink("zoe@example.org")).getAttribute("href")).toMatch(/^mailto:zoe@example\.org\?subject=Renewal%20for%20Zo%C3%A9&body=/)
    fireEvent.change(screen.getByLabelText("Open e-mails in"), { target: { value: "gmail" } })
    const gmail = (await openLink("zoe@example.org")).getAttribute("href")!
    expect(gmail.startsWith("https://mail.google.com/mail/?view=cm&fs=1&to=zoe%40example.org&su=Renewal%20for%20Zo%C3%A9&body=")).toBe(true)
    fireEvent.change(screen.getByLabelText("Open e-mails in"), { target: { value: "outlook" } })
    const outlook = (await openLink("zoe@example.org")).getAttribute("href")!
    expect(outlook.startsWith("https://outlook.office.com/mail/deeplink/compose?to=zoe%40example.org&subject=")).toBe(true)
    expect((await openLink("zoe@example.org")).getAttribute("target")).toBe("_blank")
  })

  it("AC-4 sends to every address of a cell, and leaves out a row without one", async () => {
    setup()
    expect((await openLink("ana@example.org, bo@example.org")).getAttribute("href")).toMatch(/^mailto:ana@example\.org,bo@example\.org\?/)
    expect(screen.getByText("2 of the 3 rows this section shows have an address.")).toBeInTheDocument()
    const row = document.querySelector('[data-row="3"]') as HTMLElement
    expect(within(row).queryByRole("link")).not.toBeInTheDocument()
    expect(row).toHaveTextContent("no valid address")
  })

  it("AC-5 keeps a value that tries to add a recipient or a header inside the text", async () => {
    expect(recipients("eve@example.org?bcc=all@example.org, x@y.z&cc=w@v.u")).toEqual([])
    const rows = [{ ...MEMBERS[0]!, Name: "Zoé&bcc=spy@example.org\nBcc: spy@example.org" }]
    setup(TEMPLATE, undefined, rows)
    const href = (await openLink("zoe@example.org")).getAttribute("href")!
    const p = params(href)
    expect([...p.keys()]).toEqual(["subject", "body"])
    expect(p.get("subject")).toBe("Renewal for Zoé&bcc=spy@example.org\nBcc: spy@example.org")
    expect(href.split("?")[0]).toBe("mailto:zoe@example.org")
    expect(link("gmail", ["a@b.co"], "s&to=x@y.z", "b").split("&").filter((x) => x.startsWith("to="))).toEqual(["to=a%40b.co"])
  })

  it("AC-6 saves the subject, message and client in the widget's options", async () => {
    const { emulator } = setup(null)
    fireEvent.change(await screen.findByLabelText("Subject"), { target: { value: "News for {{Name}}" } })
    fireEvent.change(screen.getByLabelText("Open e-mails in"), { target: { value: "gmail" } })
    fireEvent.click(screen.getByRole("button", { name: "Save the template" }))
    await waitFor(() => expect(emulator.state.widgetOptions).toMatchObject({ subject: "News for {{Name}}", client: "gmail", body: "Hello,\n\n\n\nBest regards" }))
    expect(await screen.findByRole("button", { name: "Template saved" })).toBeDisabled()
  })

  it("AC-7 logs the opening in the Sent column, as its type says", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-15T10:30:00Z") })
    try {
      let r = setup(TEMPLATE, "SentAt")
      fireEvent.click(await openLink("zoe@example.org"))
      await waitFor(() => expect(cell(r.emulator, 1, "SentAt")).toBe(Date.UTC(2026, 10, 15, 10, 30) / 1000))
      cleanup()
      r = setup(TEMPLATE, "SentDay")
      await waitFor(() => expect(document.querySelector('[data-row="1"]')).toBeInTheDocument())
      await new Promise((resolve) => setTimeout(resolve, 0))
      fireEvent.click(await openLink("zoe@example.org"))
      await waitFor(() => expect(cell(r.emulator, 1, "SentDay")).toBe(Date.UTC(2026, 10, 15) / 1000))
      cleanup()
      r = setup(TEMPLATE, "Done")
      await waitFor(() => expect(document.querySelector('[data-row="1"]')).toBeInTheDocument())
      await new Promise((resolve) => setTimeout(resolve, 0))
      fireEvent.click(await openLink("zoe@example.org"))
      await waitFor(() => expect(cell(r.emulator, 1, "Done")).toBe(true))
      expect(within(document.querySelector('[data-row="1"]') as HTMLElement).getByText("sent")).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it("AC-7 logs the person's own day in a Date column", async () => {
    // Half past midnight on the 15th where the person is; still the 14th in UTC.
    vi.stubEnv("TZ", "Asia/Tokyo")
    vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2026, 10, 14, 15, 30) })
    try {
      const { emulator } = setup(TEMPLATE, "SentDay")
      fireEvent.click(await openLink("zoe@example.org"))
      await waitFor(() => expect(cell(emulator, 1, "SentDay")).toBe(Date.UTC(2026, 10, 15) / 1000))
    } finally {
      vi.useRealTimers()
      vi.unstubAllEnvs()
    }
  })

  it("AC-7 logs an e-mail opened again when Grist refused the first time, once", async () => {
    const { emulator } = setup(TEMPLATE, "SentAt")
    const link = await openLink("zoe@example.org")
    vi.spyOn(emulator.grist!, "selectedTable", "get").mockImplementationOnce(() => {
      throw new Error("Connection lost")
    })
    fireEvent.click(link)
    expect(await screen.findByText(/Connection lost/)).toBeInTheDocument()
    expect(cell(emulator, 1, "SentAt")).toBeNull()
    // It was opened: the next one is someone else.
    expect(screen.getByRole("link", { name: /^Open the next one/ })).toHaveTextContent("ana@example.org")
    fireEvent.click(link)
    await waitFor(() => expect(cell(emulator, 1, "SentAt")).toBeGreaterThan(0))
    const logged = cell(emulator, 1, "SentAt")
    fireEvent.click(link)
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(cell(emulator, 1, "SentAt")).toBe(logged)
  })

  it("AC-8 opens the next row not yet opened or sent", async () => {
    setup(TEMPLATE, "Done", [{ ...MEMBERS[0]!, Done: true }, ...MEMBERS.slice(1), { ...MEMBERS[0]!, id: 4 }])
    const next = await screen.findByRole("link", { name: "Open the next one (ana@example.org, bo@example.org)" })
    fireEvent.click(next)
    // The browser follows the link once its click is heard: it must still be Ana's.
    expect(next.getAttribute("href")).toMatch(/^mailto:ana@example\.org,/)
    fireEvent.click(await screen.findByRole("link", { name: "Open the next one (zoe@example.org)" }))
    expect(await screen.findByRole("status")).toHaveTextContent("Every e-mail with an address is opened or sent.")
  })

  it("AC-9 warns when an e-mail's link is too long for some mail apps", async () => {
    setup({ ...TEMPLATE, body: "word ".repeat(500) })
    expect(await screen.findByText(/This e-mail is long/)).toBeInTheDocument()
  })

  it("AC-11 lists 100 rows at a time, and shows the next ones on demand", async () => {
    const many = Array.from({ length: 250 }, (_, i) => ({ ...MEMBERS[0]!, id: i + 1, Name: `Member ${i + 1}`, Email: `m${i + 1}@example.org` }))
    setup(TEMPLATE, undefined, many)
    await openLink("m1@example.org")
    expect(screen.getAllByRole("link", { name: /^Open the e-mail to / })).toHaveLength(100)
    fireEvent.click(screen.getByRole("button", { name: "Show 100 more (150 not shown)" }))
    expect(screen.getAllByRole("link", { name: /^Open the e-mail to / })).toHaveLength(200)
    fireEvent.click(screen.getByRole("button", { name: "Show 50 more (50 not shown)" }))
    expect(screen.getAllByRole("link", { name: /^Open the e-mail to / })).toHaveLength(250)
    expect(screen.queryByRole("button", { name: /^Show \d+ more/ })).not.toBeInTheDocument()
  })

  it("AC-12 says when a hidden cell keeps an address or the log from the person, and never opens it as the next one", async () => {
    setup(TEMPLATE, "SentAt", [{ ...MEMBERS[0]!, SentAt: ["C"] }, { ...MEMBERS[1]!, Email: ["C"] }])
    await openLink("zoe@example.org")
    const [zoe, ana] = [1, 2].map((id) => document.querySelector(`[data-row="${id}"]`) as HTMLElement)
    expect(zoe).toHaveTextContent("you can't see if it was sent")
    expect(ana).toHaveTextContent("Hidden from you by the document's access rules.")
    expect(screen.queryByRole("link", { name: /^Open the next one/ })).not.toBeInTheDocument()
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
    fireEvent.click(await openLink("zoe@example.org"))
    await waitFor(() => expect(zoe).toHaveTextContent("opened"))
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("AC-13 keeps the log of someone who opened the e-mail meanwhile, and says so", async () => {
    const { emulator } = setup(TEMPLATE, "SentAt")
    const link = await openLink("zoe@example.org")
    // Theirs is written before the section hears of it.
    emulator.mutate.updateRow("Table1", 1, { SentAt: 1770000000 })
    fireEvent.click(link)
    expect(await screen.findByText(/Someone else opened the e-mail to zoe@example.org meanwhile/)).toBeInTheDocument()
    expect(cell(emulator, 1, "SentAt")).toBe(1770000000)
  })
})

it("AC-volume renders 5,000 rows within the DOM budget", () => expectVolume(<App />, widget, demo), VOLUME_TIMEOUT_MS)
