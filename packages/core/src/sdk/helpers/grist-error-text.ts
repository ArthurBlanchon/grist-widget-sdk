import { chromeWords, formatChrome, type GristChromeMessages } from "../chrome-messages"
import { ROW_GONE, type GristWriteError } from "../runtime/write-door"

/**
 * Why a call to Grist failed, for a person to read, in the widget's language:
 * they may only read the document, someone changed the cell meanwhile, the row
 * is gone, or the access rules refuse it. Anything else is in Grist's own
 * words, which are in English, as `error.message` always is.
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
  const { code, cause, reason, cells } = Object(error) as { code?: unknown; cause?: unknown } & Partial<GristWriteError>
  if (message.startsWith("No write access")) return words.mayOnlyRead
  // As the SDK says it, or as Grist does.
  if (message.endsWith(ROW_GONE) || message.startsWith("Invalid row id")) return words.rowGone
  if (reason === "conflict" || reason === "hidden") {
    return formatChrome(reason === "conflict" ? words.cellChanged : words.cellHidden, { columns: [...new Set(cells!.map((cell) => cell.column))].join(", ") })
  }
  return [code, (Object(cause) as { code?: unknown }).code].includes("ACL_DENY") ? formatChrome(words.accessRules, { message }) : message
}
