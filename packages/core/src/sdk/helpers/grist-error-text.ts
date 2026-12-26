import { chromeWords, formatChrome, type GristChromeMessages } from "../chrome-messages"

/**
 * Why a call to Grist failed, for a person to read: a sentence in the widget's
 * language when the document's access rules refuse it, then Grist's own words,
 * which are in English. `error.message` and `w.actionError` are those words alone.
 *
 * ```ts
 * w.updateRecord({ Done: true }, { alert: false }).catch((error) => setProblem(gristErrorText(error)))
 * ```
 */
export function gristErrorText(error: unknown): string {
  return errorText(error, chromeWords())
}

/** @internal The same, in these words. */
export function errorText(error: unknown, words: GristChromeMessages): string {
  const message = error instanceof Error ? error.message : String(error)
  const { code, cause } = Object(error) as { code?: unknown; cause?: unknown }
  return [code, (Object(cause) as { code?: unknown }).code].includes("ACL_DENY") ? formatChrome(words.accessRules, { message }) : message
}
