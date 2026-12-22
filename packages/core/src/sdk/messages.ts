/**
 * A widget's own words, in each language it ships:
 *
 * ```tsx
 * const messages = defineMessages({
 *   en: { empty: "No rows", files: { one: "{n} file", other: "{n} files" } },
 *   fr: { empty: "Aucune ligne", files: { one: "{n} fichier", other: "{n} fichiers" } },
 * })
 *
 * const t = useMessages(messages)
 * t("files", { n: rows.length })
 * ```
 *
 * Every language has the same keys: a missing or an extra one fails the
 * widget's typecheck. The language is the one the declaration's `languages`
 * and the person's browser give (`useWidgetLanguage()`), which the SDK's own
 * screens follow too. Plurals are the browser's (`Intl.PluralRules`): no
 * library, nothing to load.
 */

import { useMemo } from "react"

import { formatChrome, matchLanguage, useWidgetLanguage } from "./chrome-messages"

/**
 * A message with a form per plural category of its language, chosen by the
 * `n` it is given: English and French use `one` and `other` (French says
 * `one` for 0 too), other languages `zero`, `two`, `few` and `many` as well.
 */
export type GristPluralMessage = Readonly<{ other: string } & Partial<Record<"zero" | "one" | "two" | "few" | "many", string>>>

/** A message: a string, or its plural forms. `{name}` stands for a value given at the call. */
export type GristMessage = string | GristPluralMessage

/** One language's messages. */
export type GristMessages<K extends string = string> = Readonly<Record<K, GristMessage>>

/** `t(key, vars?)`: the message in the person's language, `{name}` replaced by `vars.name`. */
export type GristTranslate<K extends string = string> = (key: K, vars?: Readonly<Record<string, string | number>>) => string

/**
 * A widget's messages, keyed by language tag (`en`, `fr`, `pt-BR`). Every
 * language must have exactly the same keys.
 */
export function defineMessages<L extends string, K extends string>(messages: {
  readonly [P in L]: { readonly [Q in K]: GristMessage }
}): Readonly<Record<L, GristMessages<K>>> {
  return messages
}

function pluralRules(language: string): Intl.PluralRules {
  try {
    return new Intl.PluralRules(language)
  } catch {
    // A key that is no language tag: English's two forms.
    return new Intl.PluralRules("en")
  }
}

/**
 * `t(key, vars?)` for the widget's language (`useWidgetLanguage()`), or for
 * `language` when given. A language the messages don't have falls back to
 * one that shares its base (`fr` for `fr-CA`), then to the first.
 */
export function useMessages<K extends string>(messages: Readonly<Record<string, GristMessages<K>>>, language?: string): GristTranslate<K> {
  const widget = useWidgetLanguage()
  const wanted = language ?? widget
  return useMemo(() => {
    const languages = Object.keys(messages)
    const spoken = matchLanguage(languages, wanted) ?? languages[0]
    const dict: Partial<GristMessages<K>> = spoken === undefined ? {} : (messages[spoken] ?? {})
    let rules: Intl.PluralRules | undefined
    return (key, vars) => {
      const message: GristMessage | undefined = dict[key]
      // From untyped code: the key, rather than a crash.
      if (message === undefined) return key
      if (typeof message === "string") return formatChrome(message, vars)
      rules ??= pluralRules(spoken ?? "en")
      return formatChrome(message[rules.select(Number(vars?.n))] ?? message.other, vars)
    }
  }, [messages, wanted])
}
