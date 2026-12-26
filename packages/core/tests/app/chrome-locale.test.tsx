// The SDK's chrome speaks the widget's language: the first of the person's
// languages that the widget declares and the SDK speaks.
import { fireEvent, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { defineGristWidget, gristCellText, gristErrorText, GristWriteError } from "../../src/sdk"
import { chromeLocale, CHROME_MESSAGES } from "../../src/sdk/chrome-messages"
import { boundaryScreen } from "../../src/sdk/components/grist-boundary"
import { getGristSdkAlerts } from "../../src/sdk/helpers/grist-sdk-alerts"
import { initialRuntimeState } from "../../src/sdk/runtime/runtime"
import { renderWithGrist } from "../../src/emulator/testing"

describe("chromeLocale", () => {
  it("takes the person's first language the widget ships and the SDK speaks", () => {
    expect(chromeLocale(["en", "fr"], ["fr-FR", "en"])).toBe("fr")
    expect(chromeLocale(["en", "fr"], ["de", "en-GB", "fr"])).toBe("en")
    expect(chromeLocale(["en", "fr"], ["de"])).toBe("en")
  })

  it("never speaks a language the widget doesn't: an English widget keeps English chrome", () => {
    expect(chromeLocale(undefined, ["fr"])).toBe("en")
    expect(chromeLocale(["en"], ["fr"])).toBe("en")
  })

  it("takes only strings from an untyped declaration, and underscores in tags", () => {
    expect(chromeLocale("fr" as unknown as string[], ["fr"])).toBe("en")
    expect(chromeLocale(["en", 3, "fr_FR"] as unknown as string[], ["fr-CA"])).toBe("fr")
  })

  it("falls back to the widget's first language the SDK speaks", () => {
    expect(chromeLocale(["fr", "en"], ["de"])).toBe("fr")
    expect(chromeLocale(["de"], ["de"])).toBe("en")
  })

  it("has every message in every language", () => {
    expect(Object.keys(CHROME_MESSAGES.fr).sort()).toEqual(Object.keys(CHROME_MESSAGES.en).sort())
    for (const value of Object.values(CHROME_MESSAGES.fr)) expect(value.trim()).not.toBe("")
  })
})

describe("the chrome in French", () => {
  it("names the screens, the access level as Grist's French panel does, and the alerts", () => {
    const state = { ...initialRuntimeState(), connection: "ready" as const, declaredAccess: "full" as const, grantedAccess: "read table" as const }
    const screen = boundaryScreen(state, undefined, "fr")
    expect(screen?.title).toBe("Il faut plus d'accès")
    expect(screen?.message).toContain("«\u202fAccès complet au document\u202f»")

    const ready = { ...initialRuntimeState(), connection: "ready" as const, grantedAccess: "full" as const, declaredAccess: "full" as const, mappings: {} }
    const [alert] = getGristSdkAlerts({ ...ready, readOnly: true }, {}, { locale: "fr" })
    expect(alert?.title).toBe("Document en lecture seule")
  })
})

describe("mountGristWidget's chrome follows the declaration", () => {
  afterEach(() => vi.restoreAllMocks())

  const frenchBrowser = () => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["fr-FR", "fr"])
  }

  it("speaks French for a French person when the widget ships French", async () => {
    frenchBrowser()
    const widget = defineGristWidget({ requiredAccess: "read table", languages: ["en", "fr"], columns: [{ name: "Title", type: "Text" }] })
    function Crash(): never {
      throw new Error("boom")
    }
    vi.spyOn(console, "error").mockImplementation(() => {})
    const onError = (event: ErrorEvent) => event.preventDefault()
    window.addEventListener("error", onError)
    try {
      renderWithGrist(<Crash />, { widget, rows: [{ Title: "A" }] })
      expect(await screen.findByText("Le widget ne fonctionne plus")).toBeTruthy()
      expect(screen.getByRole("button", { name: "Recharger le widget" })).toBeTruthy()
    } finally {
      window.removeEventListener("error", onError)
    }
  })

  it("keeps English for a widget that declares no French", async () => {
    frenchBrowser()
    const widget = defineGristWidget({ requiredAccess: "read table", columns: [{ name: "Title", type: "Text" }] })
    function Crash(): never {
      throw new Error("boom")
    }
    vi.spyOn(console, "error").mockImplementation(() => {})
    const onError = (event: ErrorEvent) => event.preventDefault()
    window.addEventListener("error", onError)
    try {
      renderWithGrist(<Crash />, { widget, rows: [{ Title: "A" }] })
      expect(await screen.findByText("The widget stopped working")).toBeTruthy()
    } finally {
      window.removeEventListener("error", onError)
    }
  })

  it("names the boundary's screen and the alerts in French, with lang for screen readers", async () => {
    frenchBrowser()
    const widget = defineGristWidget({ requiredAccess: "full", languages: ["en", "fr"], columns: [{ name: "Title", type: "Text" }] })
    renderWithGrist(<p>Widget</p>, { widget, rows: [{ Title: "A" }], emulator: { widgetInteraction: { access_level: "read table" } } })
    const title = await screen.findByText("Il faut plus d'accès")
    expect(title.closest("[lang]")?.getAttribute("lang")).toBe("fr")
  })

  it("says a number of files, and why a write is refused, in French, while the error keeps Grist's own words", async () => {
    frenchBrowser()
    const widget = defineGristWidget({ requiredAccess: "full", languages: ["en", "fr"], columns: [{ name: "Files", type: "Attachments" }] })
    const failed = vi.fn()
    function Files() {
      const w = widget.useGrist()
      return (
        <button title={w.actionError ?? ""} onClick={() => void w.applyActions([]).catch(failed)}>
          {w.mappedRecords?.map((row) => gristCellText(row.cells.Files))}
        </button>
      )
    }
    renderWithGrist(<Files />, { widget, rows: [{ Files: [1, 2] }] })
    const add = await screen.findByText("2 fichiers")
    grist.docApi.applyUserActions = () => Promise.reject(Object.assign(new Error("Blocked by table create access rules"), { code: "ACL_DENY" }))
    fireEvent.click(add)
    const said = "Les règles d'accès du document ne le permettent pas (Blocked by table create access rules)."
    expect(await screen.findByText(said)).toBeTruthy()
    const [[error]] = failed.mock.calls as [[Error]]
    expect([add.title, error.message, gristErrorText(error)]).toEqual(["Blocked by table create access rules", "Blocked by table create access rules", said])
    // What the SDK itself refuses.
    const cell = { rowId: 9, column: "Files", message: "" }
    const gone = ["Invalid row id 9", "[Sandbox] AssertionError docactions.[Bulk]UpdateRecord for non-existent record #9", "Row 9 isn't in the table any more."].map((said) => new Error(said))
    expect([new Error("No write access"), ...gone, new GristWriteError("conflict", [cell, cell]), new GristWriteError("hidden", [cell])].map(gristErrorText)).toEqual([
      "Ce document est ouvert en lecture seule.",
      "La ligne n'est plus dans la table.",
      "La ligne n'est plus dans la table.",
      "La ligne n'est plus dans la table.",
      "Quelqu'un l'a modifié entre-temps (Files).",
      "Les règles d'accès du document vous le cachent (Files).",
    ])
  })

  it("says what is wrong with a cell in French, and the types its column can have", async () => {
    frenchBrowser()
    const widget = defineGristWidget({ requiredAccess: "full", languages: ["en", "fr"], columns: [{ name: "Due", type: "Date,DateTime" }] })
    function Tasks() {
      return <p>{widget.useGrist().records?.length}</p>
    }
    renderWithGrist(<Tasks />, { widget, rows: [{ Due: "bientôt" }] })
    expect(await screen.findByText("Due, ligne 1 : « bientôt » ne convient pas à une colonne de type Date ou DateTime. Vérifiez le type de la colonne, ou la cellule, dans Grist.")).toBeTruthy()
  })

  it("names an alert above the widget in French", async () => {
    frenchBrowser()
    const widget = defineGristWidget({ requiredAccess: "full", languages: ["en", "fr"], columns: [{ name: "Title", type: "Text" }] })
    renderWithGrist(<p>Widget</p>, { widget, rows: [{ Title: "A" }], readOnly: true })
    const title = await screen.findByText("Document en lecture seule")
    expect(title.closest("[lang]")?.getAttribute("lang")).toBe("fr")
    expect(screen.getByText("Widget")).toBeTruthy()
  })
})
