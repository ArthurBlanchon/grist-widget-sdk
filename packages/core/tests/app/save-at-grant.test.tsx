/** The save at the grant (src/app/save-at-grant.tsx): when a widget saved by itself is, by whether it has a first screen. */
import { act, cleanup, screen, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { defineFirstScreen, GristWidgetApp } from "../../src/app"
import { save } from "../../src/app/saved"
import { renderWithGrist } from "../../src/emulator/testing"

// The page of a widget built with `saved: by itself`, just given its access. No catalog widget's build has the line yet.
vi.mock("../../src/app/saved", async (actual) => ({ ...(await actual<object>()), BY_ITSELF: true, justGranted: () => true, save: vi.fn(async () => {}) }))

const options = { requiredAccess: "full" as const, columns: [{ name: "Title" }, { name: "Kind" }] }
const emulator = {
  widgetInteraction: { access_level: "full" },
  document: {
    generatedAt: "1970-01-01T00:00:00.000Z",
    docName: "Test",
    mode: "schema+data" as const,
    tables: { Tasks: { columns: { Name: { type: "Text" }, Sort: { type: "Text" } }, rows: [{ id: 1, Name: "Paint", Sort: "home" }] } },
  },
}

afterEach(() => {
  cleanup()
  vi.mocked(save).mockClear()
})

it("saves a widget without a first screen at once, its columns mapped or not: Grist opens its page again when they are", async () => {
  renderWithGrist(<GristWidgetApp App={() => null} options={options} />, { emulator })
  await waitFor(() => expect(save).toHaveBeenCalledOnce())
})

it("waits for the last column of one with a first screen, which the save would take from under the person", async () => {
  const FirstScreen = defineFirstScreen(() => <p>Which columns?</p>)
  const { emulator: grist } = renderWithGrist(<GristWidgetApp App={() => <p>Widget</p>} FirstScreen={FirstScreen} options={options} />, { emulator })
  expect(await screen.findByText("Which columns?")).toBeInTheDocument()
  act(() => grist.setColumnMappings({ Title: "Name" }))
  await waitFor(() => expect(screen.queryByText("Which columns?")).toBeNull())
  expect(save).not.toHaveBeenCalled()
  act(() => grist.setColumnMappings({ Title: "Name", Kind: "Sort" }))
  expect(await screen.findByText("Widget")).toBeInTheDocument()
  await waitFor(() => expect(save).toHaveBeenCalledOnce())
})
