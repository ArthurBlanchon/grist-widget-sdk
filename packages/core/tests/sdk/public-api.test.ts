/**
 * Pins the public runtime surface of every entry point. Adding or removing a
 * name is a public API change: update this list, the matching docs page
 * (apps/www/content/docs/sdk/api/), and write a changeset that says what
 * replaces a removed name.
 */

import { describe, expect, it } from "vitest"

import * as sdk from "../../src/sdk"
import * as actions from "../../src/actions"
import * as app from "../../src/app"
import * as emulator from "../../src/emulator"
import * as emulatorTesting from "../../src/emulator/testing"

const ROOT = [
  // Connection, data, writes
  "GristBoundary",
  "GristWidgetProvider",
  "defineGristWidget",
  "useGrist",
  "useGristOptional",
  "useGristSchema",
  "useWidgetMetadata",
  // A write that failed
  "GristWriteError",
  // Cells
  "decodeGristValue",
  "encodeGristValue",
  "isGristCellError",
  "normalizeGristChoiceListEntries",
  "resolveGristFormulaKind",
  "tableDataToRows",
  // Attachments
  "extractGristAttachmentId",
  "extractGristAttachmentIdsFromCell",
  "gristAttachmentCellValue",
  "gristAttachmentCellValues",
  "mergeGristAttachmentCellValue",
  // Links and sources from data
  "httpUrl",
  // A cell read as text
  "cellText",
  // The widget's own words
  "defineMessages",
  "useMessages",
  "useWidgetLanguage",
  // A cell, and its text
  "gristCellText",
  "gristCellValue",
  "readGristCell",
  // Typed reads
  "checkGristCell",
  "encodeGristCell",
  // Text typed for a cell
  "gristInputText",
  "parseGristInput",
]

const ACTIONS = [
  "gristAddColumnAction",
  "gristAddRecordAction",
  "gristAddTableAction",
  "gristAddVisibleColumnAction",
  "gristBulkAddRecordAction",
  "gristBulkRemoveRecordAction",
  "gristBulkUpdateRecordAction",
  "gristModifyColumnAction",
  "gristRemoveColumnAction",
  "gristRemoveRecordAction",
  "gristRenameColumnAction",
  "gristUpdateRecordAction",
]

const APP = ["mountGristWidget", "GristWidgetApp", "useTheme", "parseDeployPath", "deployChannelLabel", "useReleasedVersions"]

const EMULATOR = [
  "createGristEmulator",
  "parseDocument",
  "safeParseDocument",
  "presets",
  "EmulatorActionError",
]

const EMULATOR_TESTING = [
  "renderWithGrist",
  "smokeTestWidget",
  "installJsdomStubs",
  "expectVolume",
  "VOLUME_NODES",
  "VOLUME_TIMEOUT_MS",
  "actionsOf",
  "eventsOf",
  "waitForEvent",
  "presets",
  // @testing-library/react, re-exported
  "act",
  "cleanup",
  "fireEvent",
  "render",
  "screen",
  "waitFor",
  "within",
]

const keys = (mod: Record<string, unknown>) => Object.keys(mod).filter((k) => mod[k] !== undefined).sort()

describe("public API surface", () => {
  it("grist-widget-sdk exports exactly the documented names", () => {
    expect(keys(sdk)).toEqual([...ROOT].sort())
  })
  it("grist-widget-sdk/actions exports exactly the documented names", () => {
    expect(keys(actions)).toEqual([...ACTIONS].sort())
  })
  it("grist-widget-sdk/app exports exactly the documented names", () => {
    expect(keys(app)).toEqual([...APP].sort())
  })
  it("grist-widget-sdk/emulator exports exactly the documented names", () => {
    expect(keys(emulator)).toEqual([...EMULATOR].sort())
  })
  it("grist-widget-sdk/emulator/testing exports exactly the documented names", () => {
    expect(keys(emulatorTesting)).toEqual([...EMULATOR_TESTING].sort())
  })
})
