// Types of vite.mjs (plain JavaScript: a widget's Vite configuration loads it from node_modules).
import type { Plugin, UserConfig } from "vite"

export type ThirdParty = { name: string; version: string; license: string; notice: string }

/** A widget's configuration: Vite's, with its aliases as an object (to add to) and Vitest's settings. */
export type WidgetViteConfig = Omit<UserConfig, "resolve"> & {
  resolve: { alias: Record<string, string>; dedupe: string[] }
  test: Record<string, unknown>
}

export declare function licencesPlugin(added?: () => ThirdParty[]): Plugin
export declare function cspPlugin(widgetDir: string): Plugin
export declare function pluginApiPlugin(widgetDir: string): Plugin & { thirdParty: () => ThirdParty[] }
export declare function kitComponentsPlugin(widgetDir: string): Plugin
export declare function widgetViteConfig(widgetDir: string): WidgetViteConfig
