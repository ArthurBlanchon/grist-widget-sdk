import { defineGristWidget, type GristReplicaDocument } from "grist-widget-sdk"
import { createGristEmulator } from "grist-widget-sdk/emulator"
import { cleanup, fireEvent, installJsdomStubs, renderWithGrist, screen, waitFor } from "grist-widget-sdk/emulator/testing"
import { afterEach, beforeAll, expect, it } from "vitest"

import { useTableColumns } from "@shared/grist/form-settings"
import { GristField, GristSave } from "@shared/grist/grist-field"
import { useGristForm } from "@shared/grist/use-grist-form"

beforeAll(installJsdomStubs)
afterEach(cleanup)

// The Record editor takes its row from the table. Another widget may give the form the section's, whose columns it maps without saying their types.
const widget = defineGristWidget({ title: "Form", requiredAccess: "full", cells: true, columns: [{ name: "Fields", allowMultiple: true }] })
function Form() {
  const w = widget.useGrist()
  const form = useGristForm(w.record, [...useTableColumns(w.listColumns, w.currentTableId).columns.values()])
  return (
    <form>
      {form.columns.map((column) => (
        <GristField key={column.colId} form={form} column={column} />
      ))}
      <GristSave form={form} />
    </form>
  )
}

const document: GristReplicaDocument = {
  generatedAt: "1970-01-01T00:00:00.000Z",
  docName: "Jobs",
  mode: "schema+data",
  tables: {
    Jobs: { columns: { Due: { type: "Date", label: "Due", colRef: 1 }, Files: { type: "Attachments", label: "Files", colRef: 2 } }, rows: [{ id: 1, Due: "soon", Files: ["L", 11, 12] }] },
    _grist_Attachments: { columns: { fileName: { type: "Text" } }, rows: [{ id: 11, fileName: "quote.pdf" }, { id: 12, fileName: "boiler.pdf" }] },
  },
}

it("AC-15, AC-19 reads the section's row as its columns do, in a Grist that sends files as a plain list: it loses none", async () => {
  const emulator = createGristEmulator({ document, widgetInteraction: { access_level: "full" } })
  // Before 1.7.12, Grist has no `cellFormat`: nothing says that a list of numbers is one of files.
  const grist = emulator.grist!
  const { onRecord, fetchSelectedRecord } = grist
  grist.onRecord = (callback, options) => onRecord.call(grist, callback, { ...options, cellFormat: undefined })
  grist.fetchSelectedRecord = (id, options) => fetchSelectedRecord!.call(grist, id, { ...options, cellFormat: undefined })
  renderWithGrist(<Form />, { widget, existing: emulator })
  emulator.setColumnMappings({ Fields: ["Due", "Files"] })
  emulator.selectRow(1)
  await screen.findByText("The cell holds “soon”, which its column doesn't take.")
  fireEvent.click(await screen.findByRole("button", { name: "Remove quote.pdf" }))
  fireEvent.click(screen.getByRole("button", { name: "Save" }))
  await waitFor(() => expect(emulator.state.tables.get("Jobs")!.rows[0]).toMatchObject({ Due: "soon", Files: ["L", 12] }))
  emulator.dispose()
})
