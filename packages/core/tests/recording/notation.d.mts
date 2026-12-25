export type Way = "stored" | "encoded" | "encodedIds" | "typed" | "decoded" | "decodedIds"
export type Door = "applyUserActions" | "update" | "parsed"

export const WAYS: Record<Way, { same: Way | null; options?: Record<string, unknown> }>
export const DOORS: Record<Door, { same: Door | null }>

export function toNotation(value: unknown): unknown
export function fromNotation(written: unknown): unknown
export function everyWay(cell: Record<string, unknown>): Record<Way, unknown>
export function onlyParticular(cell: Record<string, unknown>): Record<string, unknown>
