// A widget's own words: defineMessages() and useMessages(), in the language
// the declaration and the person's browser give, the one the chrome follows.
import { act, renderHook, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { defineGristWidget, defineMessages, setWidgetLanguage, useMessages, useWidgetLanguage } from "../../src/sdk"
import { chromeLocale, widgetLanguage } from "../../src/sdk/chrome-messages"
import { renderWithGrist } from "../../src/emulator/testing"

const messages = defineMessages({
  en: { empty: "No rows", greet: "Hello {name}", files: { one: "{n} file", other: "{n} files" } },
  fr: { empty: "Aucune ligne", greet: "Bonjour {name}", files: { one: "{n} fichier", other: "{n} fichiers" } },
})

describe("widgetLanguage", () => {
  it("takes the person's first language the widget declares, as the declaration writes it", () => {
    expect(widgetLanguage(["en", "fr"], ["fr-FR", "en"])).toBe("fr")
    expect(widgetLanguage(["en", "pt-BR"], ["pt-PT", "en"])).toBe("pt-BR")
    expect(widgetLanguage(["pt-PT", "pt-BR"], ["pt-BR"])).toBe("pt-BR")
  })

  it("falls back to the widget's first language, English without a declaration", () => {
    expect(widgetLanguage(["fr", "en"], ["de"])).toBe("fr")
    expect(widgetLanguage(undefined, ["fr"])).toBe("en")
    expect(widgetLanguage("fr" as unknown as string[], ["fr"])).toBe("en")
  })

  it("is the chrome's language wherever the SDK speaks it", () => {
    for (const browser of [["fr-FR", "en"], ["en-GB", "fr"], ["de"], []]) {
      for (const declared of [["en", "fr"], ["fr", "en"], ["en"], undefined]) {
        expect(widgetLanguage(declared, browser), `${declared} / ${browser}`).toBe(chromeLocale(declared, browser))
      }
    }
  })
})

describe("useMessages", () => {
  afterEach(() => vi.restoreAllMocks())

  const t = (language: string) => renderHook(() => useMessages(messages, language)).result.current

  it("fills {name}, and leaves a placeholder it wasn't given", () => {
    expect(t("fr")("greet", { name: "Ada" })).toBe("Bonjour Ada")
    expect(t("en")("greet")).toBe("Hello {name}")
  })

  it("picks the plural form of its language: French says one for 0, English doesn't", () => {
    expect([0, 1, 2].map((n) => t("en")("files", { n }))).toEqual(["0 files", "1 file", "2 files"])
    expect([0, 1, 2].map((n) => t("fr")("files", { n }))).toEqual(["0 fichier", "1 fichier", "2 fichiers"])
  })

  it("writes the count as its language writes numbers", () => {
    expect(t("en")("files", { n: 1234 })).toBe("1,234 files")
    expect(t("fr")("files", { n: 1234 })).toBe("1\u202f234 fichiers")
    // Only a plural message's n: an id stays as given.
    expect(t("en")("greet", { name: 1234 })).toBe("Hello 1234")
  })

  it("takes the form `other` when n is no number, or the language has no form for it", () => {
    expect(t("en")("files")).toBe("{n} files")
    expect(t("en")("files", { n: "1" })).toBe("1 files")
    const few = renderHook(() => useMessages({ pl: { files: { one: "{n} plik", other: "{n} pliku" } } }, "pl")).result.current
    // Polish says `few` for 3: the message has none.
    expect(few("files", { n: 3 })).toBe("3 pliku")
  })

  it("falls back to a language of the same base, then to the first", () => {
    expect(t("fr-CA")("empty")).toBe("Aucune ligne")
    expect(t("de")("empty")).toBe("No rows")
  })

  it("gives the key for one the messages don't have, from untyped code", () => {
    expect(t("en")("missing" as "empty")).toBe("missing")
  })

  it("speaks the language the declaration and the browser give, with the chrome", async () => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["fr-FR", "fr"])
    const widget = defineGristWidget({ requiredAccess: "full", languages: ["en", "fr"], columns: [{ name: "Title", type: "Text" }] })
    function App() {
      const t = useMessages(messages)
      return (
        <p>
          {t("empty")} ({useWidgetLanguage()})
        </p>
      )
    }
    renderWithGrist(<App />, { widget, rows: [{ Title: "A" }], readOnly: true })
    expect(await screen.findByText("Aucune ligne (fr)")).toBeTruthy()
    expect(screen.getByText("Document en lecture seule")).toBeTruthy()
  })

  it("stays English for a widget that declares no French, like the chrome", async () => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["fr-FR", "fr"])
    const widget = defineGristWidget({ requiredAccess: "read table", columns: [{ name: "Title", type: "Text" }] })
    function App() {
      return <p>{useMessages(messages)("empty")}</p>
    }
    renderWithGrist(<App />, { widget, rows: [{ Title: "A" }] })
    expect(await screen.findByText("No rows")).toBeTruthy()
  })

  it("speaks what the widget says once it runs, with the SDK's screens: in its words, in English without", async () => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["en"])
    const widget = defineGristWidget({ requiredAccess: "full", languages: ["en", "fr"], columns: [{ name: "Title", type: "Text" }] })
    function App() {
      return <p>{`${useMessages(messages)("empty")} (${useWidgetLanguage()})`}</p>
    }
    const { unmount } = renderWithGrist(<App />, { widget, rows: [{ Title: "A" }], readOnly: true })
    expect(await screen.findByText("No rows (en)")).toBeTruthy()

    act(() => setWidgetLanguage("fr-CA"))
    expect(screen.getByText("Aucune ligne (fr-CA)")).toBeTruthy()
    expect(screen.getByText("Document en lecture seule").closest("[lang]")?.getAttribute("lang")).toBe("fr")

    act(() => setWidgetLanguage("es", { alertReadOnly: "Documento de solo lectura" }))
    expect(screen.getByText("Documento de solo lectura").closest("[lang]")?.getAttribute("lang")).toBe("es")
    act(() => setWidgetLanguage("es"))
    expect(screen.getByText("Read-only document").closest("[lang]")?.getAttribute("lang")).toBe("en")

    // A language fetched since is heard when it is said again.
    expect(screen.getByText("No rows (es)")).toBeTruthy()
    Object.assign(messages, { es: { ...messages.en, empty: "Ninguna fila" } })
    act(() => setWidgetLanguage("es"))
    expect(screen.getByText("Ninguna fila (es)")).toBeTruthy()

    // Said for this widget: the next one speaks as it declares.
    unmount()
    renderWithGrist(<App />, { widget, rows: [{ Title: "A" }] })
    expect(await screen.findByText("No rows (en)")).toBeTruthy()
  })
})

describe("defineMessages, at compile time", () => {
  it("refuses a language that misses a key, has one more, or a plural without `other`", () => {
    // @ts-expect-error fr has no `empty`
    defineMessages({ en: { empty: "No rows" }, fr: {} })
    // @ts-expect-error en has no `extra`
    defineMessages({ en: { empty: "No rows" }, fr: { empty: "Aucune ligne", extra: "De trop" } })
    // @ts-expect-error a plural message needs `other`
    defineMessages({ en: { files: { one: "{n} file" } } })
    const t: ReturnType<typeof useMessages<"empty">> = () => ""
    // @ts-expect-error not a key of the messages
    t("nope")
    expect(true).toBe(true)
  })
})
