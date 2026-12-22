/**
 * The catalog's languages (ADR 0008): every widget ships in English and
 * French, declares `languages: LOCALES`, and defines its messages once:
 *
 *   export const messages = defineMessages({
 *     en: { empty: "No rows", cards: { one: "{n} card", other: "{n} cards" } },
 *     fr: { empty: "Aucune ligne", cards: { one: "{n} carte", other: "{n} cartes" } },
 *   })
 *
 * It reads them with grist-widget-sdk's `useMessages(messages)`, in the
 * language the SDK's own screens speak (`useWidgetLanguage()`). The French
 * dictionary must have exactly the English keys: a missing or an extra key
 * fails the widget's typecheck.
 */
import type { GristMessages } from "grist-widget-sdk"

export const LOCALES = ["en", "fr"] as const

/** Both dictionaries, French typed against the English keys. */
export function defineMessages<K extends string>(messages: {
  en: GristMessages<K>
  fr: NoInfer<GristMessages<K>>
}): Readonly<Record<(typeof LOCALES)[number], GristMessages<K>>> {
  return messages
}
