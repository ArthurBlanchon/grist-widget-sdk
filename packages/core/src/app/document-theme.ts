/** The theme pasted for the document's widgets, in the options of each (runtime/options-version.ts). */
import { THEME_KEY } from "../sdk/runtime/options-version"
import type { GristContextValue } from "../sdk/use-grist"
import { stableJson } from "../sdk/runtime/runtime"
import { SECTIONS, widgetPlaces, type Place } from "./places"
import { PAGE } from "./saved"

const themeOf = ({ view }: Place) => view.widgetOptions?.[THEME_KEY] ?? null

/** This page's site: its widgets take the theme, and no one else's. */
export const siteOrigin = () => new URL(PAGE.address || location.href).origin

const ours = async () => (await widgetPlaces()).filter((place) => new URL(place.address).origin === siteOrigin())

/** The theme of each of the site's widgets in the document, and what writing it adds to the history: three times the page it holds, as asked, as done and as it was. */
export async function documentThemes() {
  return (await ours()).map((place) => ({ theme: themeOf(place), weight: place.kind === "creator" ? 3 * JSON.stringify(place.options).length : 0 }))
}

/** Gives this theme to the site's widgets that don't have it, or takes theirs away (null), in one write. */
export async function applyTheme({ runtime, api }: GristContextValue, theme: string | null): Promise<void> {
  const withTheme = (options: Record<string, unknown> | null | undefined) => {
    const { [THEME_KEY]: _before, ...own } = options ?? {}
    return theme ? { ...own, [THEME_KEY]: theme } : own
  }
  const actions = (await ours())
    .filter((place) => themeOf(place) !== theme)
    .map(({ id, options, view }) => {
      const customView = JSON.stringify({ ...view, widgetOptions: withTheme(view.widgetOptions) })
      return ["UpdateRecord", SECTIONS, id, { options: JSON.stringify({ ...options, customView }) }]
    })
  if (actions.length) await api.applyActions(actions, { alert: false })
  // Options not saved yet hide what was just written from this widget, and saving them would take it away. Grist alone knows of them.
  const held = (await grist.getOptions()) as Record<string, unknown> | null
  if ((held?.[THEME_KEY] ?? null) !== theme) {
    const draft = withTheme(held)
    runtime.update({ optionsWritten: stableJson(draft) })
    await grist.setOptions(draft)
  }
}
