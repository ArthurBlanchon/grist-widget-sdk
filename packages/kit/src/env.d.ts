/** Lucide's icons, cut in sheets by the build (vite.config.ts). */
declare module "virtual:icons" {
  /** Which sheet an icon is in, by its name. */
  export function sheetOf(name: string): number
  export const sheets: (() => Promise<{ default: Record<string, unknown> }>)[]
}
