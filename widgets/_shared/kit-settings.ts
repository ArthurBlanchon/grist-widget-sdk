/**
 * `grist-widget-sdk/kit/settings`: a widget's settings, listed, and the view
 * that draws and saves them. A list to put in order and a colour, which take
 * more than a line to use, are in the shadcn registry's files only.
 */
export { choice, defineSettings, number, onOff, text } from "./grist/settings"
export { settingsView } from "./grist/settings-view"
