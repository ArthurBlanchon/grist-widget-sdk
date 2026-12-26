/**
 * Whether a table is a summary of another. Below full access, only its name
 * says so. Grist gives it, and lets nobody change it: `Orders_summary_Month`,
 * or `Orders_summary` without a grouping column, then a number where a table
 * already has that name. A table that someone names so is taken for one.
 *
 * A widget on a summary doesn't use `setLinkedRowSelection`: a view of the
 * source would show the rows that have the same ids there, which are others.
 */
export const isSummaryTable = (tableId: string) => /_summary(_|\d*$)/.test(tableId)
