/** What Grist did of a value written: the cell it stored and what the widget then reads if that differs, or why it refused; or that it changes with the day. */
type Outcome = { stored?: unknown; read?: unknown; refused?: string; changesWithTheDay?: true }
/** A value written, through `applyUserActions`, and through another door where that does something else. */
export type Written = Outcome & { write: unknown; update?: Outcome; parsed?: Outcome }

export function askingWidget(
  grist: object,
  told: { ready: Record<string, unknown>; listens?: boolean }
): {
  fetchTable(tableId: string): Promise<Record<string, unknown[]>>
  mappings(): Promise<{ mappings: Record<string, unknown> | null; received: string[] }>
  readSection(tableId: string, rowIds: number[]): Promise<Record<string, Record<number, Record<string, unknown>>>>
  newRow(tableId: string, cols: string[]): Promise<Record<string, unknown>>
  write(tableId: string, values: Record<string, unknown[]>, doors?: string[]): Promise<Record<string, Written[]>>
  token(): Promise<{ readOnly?: unknown; unreadable?: true }>
  call(name: string, ...args: unknown[]): Promise<{ gives?: unknown; refused?: string }>
}
