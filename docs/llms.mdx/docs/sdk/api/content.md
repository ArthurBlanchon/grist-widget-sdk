# API reference (/docs/sdk/api)

The complete public surface. Anything not listed here is internal. The list
is pinned by the reports in `packages/core/api/`: a name can't be added or
removed without changing them.

## Entry points [#entry-points]

| Import path | Use for |
| --- | --- |
| `grist-widget-sdk` | The hooks, the provider and boundary, cell helpers, types. |
| `grist-widget-sdk/actions` | [User actions](/docs/sdk/api/helpers#user-actions) for `applyActions()`: schema changes and batches. |
| `grist-widget-sdk/app` | [`mountGristWidget()`](/docs/sdk/api/app): what `src/main.tsx` wires (inside- and outside-Grist pages, theme), plus `useTheme()` and the deploy channel helpers. |
| `grist-widget-sdk/emulator` | The emulator, the engine of the testing helpers. |
| `grist-widget-sdk/emulator/testing` | `renderWithGrist`, `smokeTestWidget`, `presets` and Testing Library. |
| `grist-widget-sdk/tsconfig/app.json`, `grist-widget-sdk/tsconfig/node.json` | TypeScript settings for a widget's `tsconfig.app.json` and `tsconfig.node.json` to `extends` (TypeScript 5.8 or later). A stricter check only ships in a minor release. |

## By entry point [#by-entry-point]

Each table is generated from the SDK's own documentation comments, the
ones your editor shows on hover, so it lists every public name and nothing
else. The pages linked from each section explain them.

### `grist-widget-sdk` [#grist-widget-sdk]

The hooks ([useGrist](/docs/sdk/api/use-grist),
[useGristSchema](/docs/sdk/api/use-grist-schema)), the
[provider and boundary](/docs/sdk/api/provider-boundary), the cell and
attachment [helpers](/docs/sdk/api/helpers), and the [types](/docs/sdk/api/types).
`defineGristWidget()` is explained in [Typed reads](/docs/sdk/guide/typing).

| Name | Kind | What it is |
| --- | --- | --- |
| `defineGristWidget` | function | Declares a widget. The `const` type parameter keeps the column names and types literal, so the mapped record is typed with no annotation, no `as const` and no generics.<br/>`defineGristWidget<const D extends GristWidgetDefinition>(definition: D): GristWidget<D>` |
| `defineMessages` | function | A widget's messages, keyed by language tag (`en`, `fr`, `pt-BR`). Every language must have exactly the same keys.<br/>`defineMessages<L extends string, K extends string>(messages: { readonly [P in L]: { readonly [Q in K]: GristMessage; }; }): Readonly<Record<L, GristMessages<K>>>` |
| `FetchRows` | type | A table's rows, `{ id, cells }`, its cells under their real column ids. Without a table id, the widget's own table as its section shows it (its filters and sort applied); with one, any table (full access), in Grist's row order. |
| `GristApi` | type | The methods `useGrist()` returns next to its state: reads, writes, attachments and the cursor. |
| `GristApplyUserActionsOptions` | type | Optional second argument to `docApi.applyUserActions`. |
| `GristAttachmentUploadResult` | type | The attachments an upload created, by id: what an Attachments cell holds. |
| `GristBoundary` | function | Renders the widget once Grist is connected, has granted the access it declares, and every required declared column is mapped; until then, a screen that says what is missing (with a retry where one can help). Requires `<GristWidgetProvider>`; `mountGristWidget()` renders both.<br/>`GristBoundary(input: GristBoundaryProps): react.JSX.Element` |
| `GristBoundaryProps` | type | The widget, shown once it is connected, has its access and its required columns mapped. |
| `GristCell` | type | A cell. `kind` says what it holds, and only a value has a `value`: |
| `GristCellIssue` | type | A mapped cell that holds no value of its declared type, or breaks a rule of the widget's schema. |
| `gristCellText` | function | A cell as Grist's grid writes it, for a card, a list, a search, a letter.<br/>`gristCellText(cell: GristCell, column?: GristTextColumn, settings?: GristDocumentSettings \| null): string` |
| `gristCellValue` | function | A cell's plain value, as `mappedRecord` gives it: a text, a number, a day (`"2026-01-05"`), a `Date`, a list, a reference's row id. An empty cell is its column's empty value (`""`, `false`, `[]`), or null. So is a cell that holds no value: hidden, in error, or not of its column's type. The cell itself says which.<br/>`gristCellValue(cell: GristCell, type?: string): unknown` |
| `GristChoiceListEntry` | type | One selectable choice for UI (value stored in the cell is `value`). |
| `GristColumnarTable` | type | A table as a list per column, `{ id: [...], Name: [...] }`: what `fetchRows(tableId, { columnar: true })` gives. |
| `GristColumnExcludeContext` | type | What `extraExcludeColumn` is given for each column. |
| `GristColumnInfo` | type | One column of a table, as `listColumns()` gives it. |
| `GristColumnsToMap` | type | Argument shape for `grist.ready({ columns })`. |
| `GristColumnToMap` | type | Single-column declaration in `grist.ready({ columns })`. Mirrors Grist `ColumnToMap`. See https://support.getgrist.com/code/interfaces/grist_plugin_api.ColumnToMap/ |
| `GristCursorPos` | type | Argument to `grist.setCursorPos` (subset of Grist `CursorPos`). |
| `GristDocumentMode` | type | How row bodies were populated when the replica document was built (hint only). Loaders should still treat omitted `rows` like `[]` via `normalizeReplicaTableInput`. |
| `gristDocumentSettings` | function | How the document writes numbers and on what clock it lives, for a widget that writes its own: its language and region, its currency, its time zone. Grist's formulas have that day, which may not be this computer's. Null outside Grist, and in a widget saved in the document until its first `listColumns()`, or if it hasn't full access.<br/>`gristDocumentSettings(): Required<GristDocumentSettings> \| null` |
| `GristDocumentSettings` | type | How the document writes numbers: its locale (`"fr-FR"`), and its currency when it names one. `timezone` is its clock, `"Europe/Paris"`. |
| `gristErrorText` | function | Why a call to Grist failed, for a person to read, in the widget's language: the document is open read-only, someone changed the cell meanwhile, the row is gone, or the access rules refuse it. Anything else is in Grist's own words, which are in English, as `error.message` always is.<br/>`gristErrorText(error: unknown): string` |
| `GristFetchedAttachmentBlob` | type | An attachment's bytes, their content type, and its address. |
| `GristFetchSelectedOptions` | type | Options for Grist's own `grist.fetchSelectedTable` / `grist.fetchSelectedRecord` (GristView). |
| `GristFormulaKind` | type | How Grist treats the column (from `_grist_Tables_column` `isFormula` + `formula`). `empty_slot` is Grist's "empty column" state: `isFormula` true with no formula text. |
| `GristInputColumn` | type | The column text is typed for, as `listColumns()` gives it: its type, and the currency and date format of its settings. |
| `GristInputIssue` | type | Why typed text isn't a value of its column. `unsupported`: a reference or a list, which isn't typed. |
| `GristInputResult` | type | What `parseGristInput` returns: the value (a Date column's is its day, `"2026-03-16"`; a DateTime's a `Date`), or why there is none. |
| `gristInputText` | function | A cell's value as the text to put in a box, which `parseGristInput` reads back as the same value: a number in the document's locale, without thousands separators, a percentage or a currency, as Grist's own cell opens it; a date as the browser's date boxes take it (`2026-03-16`, `2026-03-16T14:30` on the column's clock). `value` is a cell's `value`, or one `parseGristInput` read. A list isn't for a box. For a cell without a value, `gristCellText` says what it shows.<br/>`gristInputText(column: GristInputColumn, value: unknown, settings?: GristDocumentSettings \| null): string` |
| `GristMappedRow` | type | The mapped record a declaration's columns give: `{ id }`, each declared column's plain value, typed from its Grist type, and the `cells` behind them. `widget.useGrist()` uses it, and `GristWidgetRow<typeof widget>` names it for a component's props. |
| `GristMessage` | type | A message: a string, or its plural forms. `{name}` stands for a value given at the call. |
| `GristMessages` | type | One language's messages. |
| `GristMinimalRecord` | type | The least a record has: its row id. |
| `GristNoiseColumnsOptions` | type | Which of Grist's bookkeeping columns to leave out: the row id, helper columns, logging columns, `manualSort`. |
| `GristPluralMessage` | type | A message with a form per plural category of its language, chosen by the number `n` it is given: English and French use `one` and `other` (French says `one` for 0 too), other languages `zero`, `two`, `few` and `many` as well. `{n}` is written as the language writes numbers (`1,234`, `1 234`). |
| `GristReadyOptions` | type | Arguments accepted by `grist.ready` for custom widgets. |
| `GristRecordPatch` | type | A write under declared names: any of the mapped record's fields, but not the row's own `id` and `cells`. |
| `GristReplicaColumn` | type | Column metadata in replica JSON: Grist-native fields only (no samples / scan stats). `formulaKind` is optional UI convenience; use `resolveGristFormulaKind` when missing. |
| `GristReplicaDocument` | type | Canonical Grist replica document: one JSON type for `getDocumentJson`, fixtures, and `createGristEmulator({ document })`. |
| `GristReplicaRow` | type | A row of a replica document: its id, and its cells' plain values (`gristCellValue`). |
| `GristReplicaSelection` | type | Selection slice persisted on replica fixtures (emulator / widget). |
| `GristReplicaTable` | type | One table of a replica document: its columns and, optionally, its rows. |
| `GristRequiredAccess` | type | Access level passed to `grist.ready({ requiredAccess })`. |
| `GristRow` | type | A row: its id, and its cells under their real column ids. |
| `GristSchemaTableView` | type | Selected table slice with `tableId` for consumers that expect it on the object. |
| `GristSdkAlertKind` | type | The alerts `mountGristWidget()` shows above a running widget: what needs the user's attention in Grist (column mapping, access, a failed write, an unlinked section). The blocking states (not connected, access refused, required columns unmapped) are `<GristBoundary>`'s, not alerts. |
| `GristSeenRow` | type | A row as a widget read it: `w.record`, `w.mappedRecord`, one of `w.records`, `w.mappedRecords` or `fetchRows()`. |
| `GristTableNewRecord` | type | Record for `create` (no id needed). |
| `GristTableOperations` | type | Wraps `grist.getTable(...)` / `grist.selectedTable`. |
| `GristTableOpOptions` | type | Options accepted by `TableOperations.create / update`. |
| `GristTableUpdateRecord` | type | `TableOperations`-style record for `update`. Must include `id`; other fields are partial. |
| `GristTableUpsertOptions` | type | Options accepted by `TableOperations.upsert`. |
| `GristTableUpsertRecord` | type | Record for `upsert`: `require` is the match key set, `fields` is what to write. |
| `GristTextColumn` | type | How a column writes its cells, as `listColumns()` gives it: its type and settings and, for a reference, those of the column it shows. |
| `GristTheme` | type | The widget's connection to Grist: one store, one `connect()`. |
| `GristTranslate` | type | `t(key, vars?)`: the message in the person's language, `{name}` replaced by `vars.name`. |
| `GristUpdateOptions` | type | What the person had on screen when they made the change, for `table.update` and `updateRecord`. |
| `GristUserActionTuple` | type | Grist `docApi.applyUserActions` payloads are arrays of user-action tuples. |
| `GristWidget` | type | A declared widget. Pass it to `mountGristWidget()` (as `widget`, exported from `src/app/App.tsx`). |
| `GristWidgetActionStatus` | type | A write's status: none running, one running, or the last one failed (`actionError` says why). |
| `GristWidgetColumnMap` | type | Mapping returned by Grist between logical widget column names and real table column ids. Single mappings are `string`; `allowMultiple` columns are `string[]`. Grist sends `null` for a declared single column left unmapped. |
| `GristWidgetConfiguration` | type | Last `grist.ready` options mirrored with the emulator (optional on fixtures). |
| `GristWidgetDefinition` | type | What a widget declares: `UseGristOptions`, plus its title, description and where to report a problem. |
| `GristWidgetDemo` | type | A widget's demo data (`src/app/demo.ts`, exported as `demo`): the document its demo page, its real-Grist check and `create-grist-widget demo` open, in place of generated sample rows. The demo page is public: invented data only, and never a key in its options. |
| `GristWidgetDemoColumnType` | type | The column types demo data takes. |
| `GristWidgetInteraction` | type | Second argument to `grist.onOptions` — document ↔ widget relationship (subset of Grist `InteractionOptions`). |
| `GristWidgetLinkingInfo` | type | Linking state reported by Grist in `onOptions` settings (`InteractionOptions.linking`). |
| `GristWidgetMetadata` | type | What describes a widget rather than configures it: its title, description, report URL and languages. |
| `GristWidgetMode` | type | Derived from the selection: no row, a row, or the add-row placeholder. |
| `GristWidgetProvider` | function | Connects to Grist for the widgets below it: `useGrist()` under it reads this connection. `mountGristWidget()` renders it; render it yourself only for a page that manages its own React root.<br/>`GristWidgetProvider(input: GristWidgetProviderProps): react.JSX.Element` |
| `GristWidgetProviderProps` | type | What the provider connects with, and the widgets below it. |
| `GristWidgetRow` | type | The widget's mapped record type, from its declaration. |
| `GristWidgetStatus` | type | The widget's connection to Grist, as `useGrist().status` reports it. |
| `GristWriteCell` | type | A cell that a write was refused for. |
| `GristWriteError` | class | A write that didn't happen: nothing was written, not even the part that could be. `reason` says why: |
| `GristWrites` | type | What `w.write()` gives its function: each names a table by its id, and its columns by theirs. |
| `httpUrl` | function | `value` as a URL a widget may link to or load from: an absolute `http:` or `https:` URL, normalised, or `undefined`. Use it on every link or source that comes from a document's data, before it reaches an `href` or a `src`.<br/>`httpUrl(value: unknown): string \| undefined` |
| `ListColumnsOptions` | type | `listColumns()`'s options: which columns to leave out. By default the row id, `manualSort` and Grist's helper columns. |
| `ListTablesOptions` | type | `useGrist()`'s methods, created once per runtime: every one is referentially stable for the widget's lifetime, and reads `grist` when called (the emulator installs and removes it in tests). |
| `MigrateWidgetOptions` | type | Brings options written under `fromVersion` (lower than the widget's `optionsVersion`) to the current version. Return a new plain object; options it can't migrate: throw, and they are left as they are. Check the options' shape rather than trust `fromVersion` alone: options without a version count as version 1, and may already be in a later shape. |
| `normalizeGristChoiceListEntries` | function | Normalizes Grist Choice / ChoiceList widgetOptions into a flat list for dropdowns. `choices` entries are string labels (the stored cell value). Per-choice styling lives in `choiceOptions[label]`.<br/>`normalizeGristChoiceListEntries(widgetOptions: Record<string, unknown> \| undefined): GristChoiceListEntry[]` |
| `parseGristInput` | function | Text a person typed for a column, read as Grist's own cell would read it: the value to write, or why it isn't one. In an English document `"1,234"` is 1234, in a French one 1.234; `"$1,234"`, `"26%"` and `"(12)"` are numbers; a date is read in the column's format and is its day (`"2026-03-16"`), a date and time on its time zone's clock and is a `Date`.<br/>`parseGristInput(column: GristInputColumn, text: string, settings?: GristDocumentSettings \| null): GristInputResult` |
| `readGristCell` | function | The cell that a raw value is, in a column of this type.<br/>`readGristCell(raw: unknown, type?: string): GristCell` |
| `ReplicaDocumentJsonOptions` | type | Options for `getDocumentJson` / `buildDocumentJson` on the return value of `useGristSchema`. |
| `resolveGristFormulaKind` | function | Use when `formulaKind` may be missing (e.g. older document builds).<br/>`resolveGristFormulaKind(col: GristReplicaColumn): GristFormulaKind` |
| `StandardSchema` | type | Minimal Standard Schema (https://standardschema.dev): zod 4, valibot, arktype implement it. |
| `useGrist` | function | The widget's Grist state and API, from the nearest `<GristWidgetProvider>`: `mountGristWidget()` renders one inside Grist, and `renderWithGrist(<App />, { widget })` in a test. Throws outside one; a component that also runs outside Grist calls `useGristOptional()`.<br/>`useGrist<TMapped = Record<string, unknown>>(): UseGristResult<TMapped>` |
| `useGristOptional` | function | `useGrist()` inside a provider, or null outside one: for components that also work without Grist.<br/>`useGristOptional<TMapped = Record<string, unknown>>(): UseGristResult<TMapped> \| null` |
| `UseGristOptions` | type | What the widget asks Grist for: access, columns to map, and the alerts it doesn't want. |
| `UseGristResult` | type | The widget's Grist state and API. Every method is referentially stable for the widget's lifetime: safe in effect dependencies. The object itself is new whenever a value changes; depend on the members you use, not on it. |
| `useGristSchema` | function | Grist replica-document hook: metadata + optional decoded `rows` per table.<br/>`useGristSchema(options?: UseGristSchemaOptions): UseGristSchemaResult` |
| `UseGristSchemaOptions` | type | What `useGristSchema` reads. The connection (access level, columns) is the widget's declaration, from `defineGristWidget()`: the hook reads it through the provider `mountGristWidget()` renders. |
| `UseGristSchemaResult` | type | What `useGristSchema()` returns: the document as a replica, and its JSON. |
| `useMessages` | function | `t(key, vars?)` for the widget's language (`useWidgetLanguage()`), or for `language` when given. A language the messages don't have falls back to one that shares its base (`fr` for `fr-CA`), then to the first.<br/>`useMessages<K extends string>(messages: Readonly<Record<string, GristMessages<K>>>, language?: string): GristTranslate<K>` |
| `useWidgetLanguage` | function | The language the widget speaks to this person: the first of their browser's languages that the declaration lists in `languages`, else the first one it lists (English without `languages`). The SDK's own screens and alerts follow the same choice, so a widget that reads its words with `useMessages()` and formats with `Intl` in this language matches them.<br/>`useWidgetLanguage(): string` |
| `useWidgetMetadata` | function | Deprecated: `mountGristWidget()` sets the page's title and meta tags from the declaration. Sets the page's title and its description meta tags.<br/>`useWidgetMetadata(input?: UseWidgetMetadataInput \| null): void` |
| `UseWidgetMetadataInput` | type | The page's title and description. |
| `ValidateColumnMappingsResult` | type | Whether the declared columns are mapped: what is missing, and whether Grist has sent the mappings yet. |

### `grist-widget-sdk/app` [#grist-widget-sdkapp]

[Mounting a widget](/docs/sdk/api/app): `mountGristWidget()`, the theme and
the deploy channels.

| Name | Kind | What it is |
| --- | --- | --- |
| `defineFirstScreen` | function | The screen a widget shows in its place until it has a first column, and where it proposes them: `App.tsx` exports it as `FirstScreen`. What it takes comes with this function, so a widget without one is no larger.<br/>`defineFirstScreen(Screen: ComponentType<FirstScreenProps>): GristFirstScreen` |
| `DeployChannel` | type | Where a deployed build is being served from. |
| `deployChannelLabel` | function | `"latest"`, `"dev"`, `"v1"` (a major's channel) or `"v1.2.0"`.<br/>`deployChannelLabel(channel: DeployChannel): string` |
| `DeployPath` | type | A served URL's channel, and the base path its channels share: what `parseDeployPath` returns. |
| `FirstScreenProps` | type | What a widget's first screen gets, beside `useGrist()`. |
| `GristFirstScreen` | type | What a widget exports as `FirstScreen`: `defineFirstScreen()` makes it. |
| `GristWidgetApp` | function | The tree `mountGristWidget` renders, as a component: for a test, or for a page that manages its own React root.<br/>`GristWidgetApp(input: GristWidgetAppProps): react.JSX.Element` |
| `GristWidgetAppProps` | type | What renders a widget: the component, what it asks Grist for, and the pages and alerts around it. |
| `GristWidgetEntry` | type | A widget's entry module, `src/app/App.tsx`, as `import * as entry` gives it: the widget as its default export, its declaration as `widget`, and optionally its `Settings`, its `FirstScreen`, and its own `Alerts`, `LocalDevPage` and `ReleasePage`. |
| `MountedGristWidget` | type | A mounted widget: `unmount()` removes it and its React root. |
| `mountGristWidget` | function | Render a widget into the page: everything `src/main.tsx` used to wire by hand.<br/>`mountGristWidget(entry: GristWidgetEntry, options?: { dev?: boolean; root?: Element \| string; }): MountedGristWidget`<br/>`mountGristWidget(config: MountGristWidgetConfig): MountedGristWidget` |
| `MountGristWidgetConfig` | type | `mountGristWidget()`'s older form: the widget's props, and where to render. |
| `parseDeployPath` | function | Parse a pathname into its deploy channel and base path. A path without a channel segment (the deployed root, or a local dev server) is `latest`: the deploy places the latest release at the root too.<br/>`parseDeployPath(pathname: string): DeployPath` |
| `ReleasedVersion` | type | One entry of the `versions.json` a widget's deploy pipeline maintains. |
| `ResolvedWidgetTheme` | type | The theme applied: `"system"` resolved to light or dark. |
| `useReleasedVersions` | function | The widget's released versions, read from the `versions.json` next to its channels (see `parseDeployPath`). For a page shown outside Grist, such as a release page linking to each version.<br/>`useReleasedVersions(pathname?: string): UseReleasedVersionsResult` |
| `UseReleasedVersionsResult` | type | What `useReleasedVersions()` returns. |
| `useTheme` | function | The widget's current theme, for components that need it in JavaScript (a toaster, a chart). Same shape as shadcn's `useTheme()`. Styles should rely on the `dark` class that `mountGristWidget` keeps on `<html>`. Outside a mounted widget (a unit test, for instance) it reports the system theme and `setTheme` does nothing.<br/>`useTheme(): UseThemeResult` |
| `UseThemeResult` | type | What `useTheme()` returns. |
| `WidgetTheme` | type | A theme choice: light, dark, or the system's. |

### `grist-widget-sdk/actions` [#grist-widget-sdkactions]

[User actions](/docs/sdk/api/helpers#user-actions) for `applyActions()`.

| Name | Kind | What it is |
| --- | --- | --- |
| `gristAddColumnAction` | function | `["AddColumn", tableId, colId, colInfo]` — `colInfo` shape depends on Grist version / column type.<br/>`gristAddColumnAction(tableId: string, colId: string, colInfo: Record<string, unknown>): GristUserActionTuple` |
| `gristAddRecordAction` | function | `["AddRecord", tableId, null, { col: value, ... }]`<br/>`gristAddRecordAction(tableId: string, values: Record<string, unknown>): GristUserActionTuple` |
| `gristAddTableAction` | function | `["AddTable", tableId, columns]`: a new table and its columns, each `{ id, type?, isFormula?, formula?, … }`, as Grist's AddTable takes them.<br/>`gristAddTableAction(tableId: string, columns: ReadonlyArray<{ id: string; } & Record<string, unknown>>): GristUserActionTuple` |
| `gristAddVisibleColumnAction` | function | `["AddVisibleColumn", tableId, colId, colInfo]` — like `AddColumn` but also adds the column to the current view section.<br/>`gristAddVisibleColumnAction(tableId: string, colId: string, colInfo: Record<string, unknown>): GristUserActionTuple` |
| `gristBulkAddRecordAction` | function | `["BulkAddRecord", tableId, rowIds \| nullArray, { col: value[], ... }]`. Pass `null` (or omit) for `rowIds` to let Grist allocate ids; in user-action format Grist expects an array of nulls of the same length as the value arrays.<br/>`gristBulkAddRecordAction(tableId: string, values: Record<string, unknown[]>, rowIds?: Array<number \| null>): GristUserActionTuple` |
| `gristBulkRemoveRecordAction` | function | `["BulkRemoveRecord", tableId, rowIds]`<br/>`gristBulkRemoveRecordAction(tableId: string, rowIds: number[]): GristUserActionTuple` |
| `gristBulkUpdateRecordAction` | function | `["BulkUpdateRecord", tableId, rowIds, { col: value[], ... }]`<br/>`gristBulkUpdateRecordAction(tableId: string, rowIds: number[], columnarPatch: Record<string, unknown[]>): GristUserActionTuple` |
| `gristModifyColumnAction` | function | `["ModifyColumn", tableId, colId, colInfo]`<br/>`gristModifyColumnAction(tableId: string, colId: string, colInfo: Record<string, unknown>): GristUserActionTuple` |
| `gristRemoveColumnAction` | function | `["RemoveColumn", tableId, colId]`<br/>`gristRemoveColumnAction(tableId: string, colId: string): GristUserActionTuple` |
| `gristRemoveRecordAction` | function | `["RemoveRecord", tableId, rowId]`<br/>`gristRemoveRecordAction(tableId: string, rowId: number): GristUserActionTuple` |
| `gristRenameColumnAction` | function | `["RenameColumn", tableId, colId, newColId]`<br/>`gristRenameColumnAction(tableId: string, colId: string, newColId: string): GristUserActionTuple` |
| `gristUpdateRecordAction` | function | `["UpdateRecord", tableId, rowId, { col: value, ... }]`<br/>`gristUpdateRecordAction(tableId: string, rowId: number, patch: Record<string, unknown>): GristUserActionTuple` |
| `GristUserActionTuple` | type | Grist `docApi.applyUserActions` payloads are arrays of user-action tuples. |

### `grist-widget-sdk/emulator` [#grist-widget-sdkemulator]

The [emulator](/docs/emulator/api), the engine of the testing helpers.

| Name | Kind | What it is |
| --- | --- | --- |
| `CreateDocumentInput` | type | Replica document for `createDocument`; widens table columns to `EmulatorColumn`. |
| `CreateDocumentTableInput` | type | Replica table for `createDocument`; columns may include `formulaFn` / `inferredFormula` (emulator-only). |
| `createGristEmulator` | function | Creates an emulator for a replica document: it checks the document, installs the `grist` global (inline transport) and answers the widget as Grist does. Tests usually go through `renderWithGrist()`.<br/>`createGristEmulator(options: CreateGristEmulatorOptions): GristEmulator` |
| `CreateGristEmulatorOptions` | type | Top-level emulator factory. Produces a fully-wired emulator instance: |
| `EmulatorActionError` | class | A user action the emulator refused: as Grist does, in its words, or because it doesn't model it. |
| `EmulatorApiBundle` | type | Bundles the six host-side Grist API implementations into one record so inline transport can wire them up. |
| `EmulatorColumn` | type | Column metadata for the emulator: `GristReplicaColumn` plus in-process `formulaFn` (never serialized in replica JSON). |
| `EmulatorDocumentState` | type | The emulator's document: its tables, the widget's selection and options. |
| `EmulatorEvent` | type | Tiny pub-sub used to broadcast every emulator state change to: - the transports (which translate events into protocol messages), - the React DevTools inspector (timeline view), - the testing harness (assertions on emitted events). |
| `EmulatorRowId` | type | Core types for the in-memory Grist emulator document model. |
| `EmulatorTable` | type | One table of the emulator's document: its columns and rows. |
| `EmulatorTransport` | type | How the emulator reaches the widget: pushes Grist's events to it. |
| `GristEmulator` | type | An in-memory Grist document and the `grist` global a widget reads it through. |
| `GristReplicaDocument` | type | Canonical Grist replica document: one JSON type for `getDocumentJson`, fixtures, and `createGristEmulator({ document })`. |
| `InlineGristGlobal` | type | Shape of the synthesised global. Matches `globalThis.grist` from `grist-global.d.ts`. |
| `parseDocument` | function | Checks a replica document and returns it, or throws naming each problem's path.<br/>`parseDocument(input: unknown): GristReplicaDocument` |
| `presets` | const | Useful templates for quick demos and tests. |
| `safeParseDocument` | function | Checks a replica document, returning zod's result instead of throwing.<br/>`safeParseDocument(input: unknown): z.ZodSafeParseResult<{ generatedAt: string; tables: Record<string, { label?: string \| undefined; columns?: Record<string, { colRef?: number \| undefined; type?: string \| undefined; label?: string \| undefined; parentPos?: number \| undefined; isFormula?: boolean \| undefined; formulaKind?: "computed" \| "trigger" \| "none" \| "empty_slot" \| undefined; formula?: string \| undefined; description?: string \| undefined; widgetOptions?: Record<string, unknown> \| undefined; displayColRef?: number \| undefined; visibleColRef?: number \| undefined; }> \| undefined; rows?: { [x: string]: unknown; id: number; }[] \| undefined; rowCount?: number \| undefined; dataOmitted?: boolean \| undefined; dataOmittedReason?: string \| undefined; error?: string \| undefined; }>; source?: string \| undefined; docName?: string \| undefined; mode?: "schema-only" \| "schema+samples" \| "schema+data" \| undefined; selection?: { tableId?: string \| undefined; rowId?: number \| "new" \| null \| undefined; mappings?: unknown; cursor?: unknown; } \| undefined; widgetOptions?: Record<string, unknown> \| undefined; widgetInteraction?: unknown; configuration?: { requiredAccess?: string \| undefined; columns?: unknown; allowSelectBy?: boolean \| undefined; hasCustomOptions?: boolean \| undefined; } \| undefined; accessToken?: { token: string; baseUrl: string; ttlMsecs: number; } \| null \| undefined; }>` |

### `grist-widget-sdk/emulator/testing` [#grist-widget-sdkemulatortesting]

[Testing](/docs/emulator/testing) a widget without a Grist document.

| Name | Kind | What it is |
| --- | --- | --- |
| `act` | re-export | Re-exported from `@testing-library/react`, unchanged. |
| `actionsOf` | function | The user actions applied to the emulator, oldest first: the widget's, and the test's own `apply` and `mutate`. Read from the bus's history, which keeps the last 200 events and is cleared by `dispose()`.<br/>`actionsOf(emulator: GristEmulator): unknown[][]` |
| `cleanup` | re-export | Re-exported from `@testing-library/react`, unchanged. |
| `eventsOf` | function | The last 200 events on the emulator's bus, oldest first (cleared by `dispose()`): ready, cursor, data, options, mappings, theme and user actions.<br/>`eventsOf(emulator: GristEmulator): readonly EmulatorEvent[]` |
| `expectVolume` | function | `ui` (the widget) on its demo data's widget table repeated to 5,000 rows renders with at most VOLUME_NODES DOM nodes, or this throws and says by how much. Resolves to the count. Give the test VOLUME_TIMEOUT_MS: `it("renders 5,000 rows", () => expectVolume(<App />, widget, demo), VOLUME_TIMEOUT_MS)`.<br/>`expectVolume(ui: ReactElement, widget: GristWidget, demo: GristWidgetDemo, options?: VolumeOptions): Promise<number>` |
| `fireEvent` | re-export | Re-exported from `@testing-library/react`, unchanged. |
| `installJsdomStubs` | function | Browser APIs jsdom lacks but widget UI commonly uses, as inert stand-ins: `ResizeObserver` (charts, virtualized lists, popovers) and `window.matchMedia` (the theme, responsive hooks; it reports a light, wide screen). Only installs what's missing, so a test's own mock wins.<br/>`installJsdomStubs(): void` |
| `presets` | const | Useful templates for quick demos and tests. |
| `render` | re-export | Re-exported from `@testing-library/react`, unchanged. |
| `RenderOptions` | re-export | Re-exported from `@testing-library/react`, unchanged. |
| `RenderResult` | re-export | Re-exported from `@testing-library/react`, unchanged. |
| `renderWithGrist` | function | Renders a component against an in-memory Grist (the emulator), behind the same `grist` global a widget reads in Grist. With `widget`, it renders the widget in its provider, boundary and alerts, every declared column mapped to a table of `rows`: `renderWithGrist(<App />, { widget, rows })`.<br/>`renderWithGrist(ui: ReactElement, options?: RenderWithGristOptions): RenderWithGristResult` |
| `RenderWithGristOptions` | type | `renderWithGrist(ui, options)` — drop-in replacement for `@testing-library/react`'s `render(ui)` that boots a Grist emulator (inline transport) and exposes it to the test. |
| `RenderWithGristResult` | type | Testing Library's render result, with the emulator the widget runs against. |
| `screen` | re-export | Re-exported from `@testing-library/react`, unchanged. |
| `smokeTestWidget` | function | Mounts the widget the way `mountGristWidget()` does inside Grist, against an emulated Grist document with every column it declares mapped and the access it requests granted, and waits until it renders past `GristBoundary`. Resolves once it has, rejects with the widget's own error if it throws, or with what the page showed instead if it never gets there. Then unmounts.<br/>`smokeTestWidget(input: SmokeTestWidgetOptions \| GristWidgetEntry, extra?: Pick<SmokeTestWidgetOptions, "document" \| "timeout">): Promise<void>` |
| `SmokeTestWidgetOptions` | type | What `smokeTestWidget()` renders, and against which document. |
| `VOLUME_NODES` | const | The most DOM nodes a widget may make for VOLUME_ROWS rows. |
| `VOLUME_TIMEOUT_MS` | const | A volume test's own timeout: a widget over budget takes long to render, and the count says by how much. |
| `VolumeOptions` | type | What expectVolume() takes beside the widget and its demo data. |
| `waitFor` | re-export | Re-exported from `@testing-library/react`, unchanged. |
| `waitForEvent` | function | Resolves with the next event of a kind on the emulator's bus, or rejects after the timeout, naming the last events seen.<br/>`waitForEvent(emulator: GristEmulator, kind: WaitForEventKind, options?: WaitForEventOptions): Promise<EmulatorEvent>`<br/>`waitForEvent(emulator: GristEmulator, predicate: (event: EmulatorEvent) => boolean, timeoutMs?: number): Promise<EmulatorEvent>` |
| `WaitForEventKind` | type | Bus event kinds aligned with grist host callbacks (see inline transport). |
| `WaitForEventOptions` | type | `waitForEvent()`'s options: how long to wait, in ms (default 1000). |
| `within` | re-export | Re-exported from `@testing-library/react`, unchanged. |

How names are retired, and what each version promises: [Versioning policy](/docs/sdk/api/versioning).