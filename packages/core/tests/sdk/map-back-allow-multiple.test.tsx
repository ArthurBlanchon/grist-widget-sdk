// A name mapped to several columns takes a value for each of them. A patch
// that doesn't say which gets what leaves them alone, and the widget says so.
import { act, waitFor } from "@testing-library/react"
import { expect, it } from "vitest"

import { useGristSdkAlerts } from "../../src/sdk/helpers/grist-sdk-alerts"
import { renderWithGrist } from "../../src/emulator/testing"
import { tasks, widget } from "./cells-widget"

it("says which names a write skipped, until one skips none", async () => {
  let w!: ReturnType<typeof widget.useGrist>
  let skipped: string | undefined
  const Probe = () => {
    w = widget.useGrist()
    skipped = useGristSdkAlerts().find((alert) => alert.kind === "map-back-skip")?.message
    return null
  }
  const { emulator } = renderWithGrist(<Probe />, { widget, emulator: { document: tasks, widgetInteraction: { access_level: "full" } } })
  act(() => emulator.setColumnMappings({ Title: "Title", Due: "Due", Cost: "Cost", Owner: "Owner", Extra: ["Title", "constructor"] }))
  await waitFor(() => expect(w.mappings.Extra).toHaveLength(2))

  let fields: Record<string, unknown> = {}
  act(() => void (fields = w.mapBack({ Cost: 3, Extra: ["a"] })))
  expect(fields).toEqual({ Cost: 3 })
  expect(skipped).toContain("Extra")
  act(() => void w.mapBack({ Cost: 3 }))
  expect(skipped).toBeUndefined()
})
