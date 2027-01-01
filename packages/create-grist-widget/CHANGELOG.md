# create-grist-widget

## 0.20.0

### Patch Changes

- dc2ce8d: The search and the filters are the page's own. A widget made with `create-grist-widget` has them in its header without a line in its heart, which is given `rows` (what they let through), `all` and `filtering`; the header says "3 of 12", and an empty page "Nothing matches". The template's list adds a row with the header's "New row" button. An existing widget that takes the components again (`pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`) and already calls `useRowFind` in its heart removes that call, its `<SearchAndFilter>` and its `<FilterBar>`, or passes `find={false}` to `<WidgetFrame>` to keep its own. The Gantt chart behaves as before.
- 7325c49: Several filters at once, on more columns. "Filter by" now adds a filter each time, and each is removed with its cross; a card or a task is kept when it has one of the values pressed in every filter. Reference and Reference List columns can be filtered too, by the name of the rows they point at. A column with more than eight values opens a list to search, where several values are kept. On the Gantt chart, a filter you had before is still there. A widget made with `create-grist-widget` gets this with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`; its own code changes only if it read `find.filter`, now the list `find.filters`.
- 1ce6ca8: Chart builder: with full access, a Choice column can be the measure, "Minimum of" or "Maximum of": the vertical axis then names the column's choices, in their order. For a widget made with `create-grist-widget`: `ChartView` takes the `ticks` its numbers' axis names.
- bb70f73: Chart builder: a menu beside the title picks the chart's format for yourself, and a new format, "Pivot table", writes the chart's numbers in a table: a row for each series, a column for each category. For a widget made with `create-grist-widget`: `ChartView` takes the kind `"table"`.
- 4c6eef0: Chart builder: menus above the chart pick the series and the number charted, with its calculation (worded "Group Y [series] / [measure]" in this release). Map the columns to split by as **Series** in Grist's panel, then pick one: the chart shows one number, a series for each of that column's values. The calculation adds minimum and maximum to the sum, the average and the count. Each is the person's own choice, kept in their browser.
- f9d9494: The widgets share one header. The chart has the same as the Gantt chart and the Kanban board: its title on the left, the Image button and the settings on the right, no longer over the chart's bottom right corner. The Gantt chart and the board have a button there that adds a row ("Add to" and the table's name on the Gantt chart, "New card" on the board): it opens the row's form on a new row, the card's in the first open column. A new widget's components hold `WidgetHeader` and `NewButton` in `components/grist/shell`, and `<WidgetFrame newRow="New order">` draws the button. Nothing to do in an existing widget.
- 600afc1: Chart builder: categories, series and small charts follow their column's own order: dates by day, numbers by size, a Choice column's choices as Grist lists them. A text keeps the rows' order. For a widget made with `create-grist-widget`: `groupRows`, `buildData` and `seriesBy` take the column's `choices` as a last argument.
- de7dcfc: Chart builder: a new format, "Scatter": points by two measures, the one of "Group Y" up and one picked after "Group X" across. A point for each value of the series, or for each row without one. For a widget made with `create-grist-widget`: `chart-view` exports `ScatterView`, `series` exports `totalOf` and `roundDomain`.
- 5c71b92: The chart has the search and the filters of the Kanban board and the Gantt chart, in its header: type a text to chart only the categories that hold it, or choose "Filter by" to keep some categories, or a period when they are dates. With full access, the section's other choice, reference and date columns filter too. They are your own, kept in your browser: nobody else's chart changes. For a widget made with `create-grist-widget`: `components/grist/find` also exports `noFind`, for a page that keeps a find with `useRemembered` itself.
- 5827fb4: Chart builder: "Group X" now starts with a menu that splits the chart into small charts, one for each value of a column, side by side with the same scale and one legend; its second menu is the horizontal axis. For a widget made with `create-grist-widget`: `ChartView` takes a `domain` and `legend={false}`, and `series` exports `sharedDomain`.
- c4ac594: A choice added to a column in Grist, or a row added to the table a reference points to, shows as soon as the person comes back to the widget: on the Kanban board, the new column is there without a reload. A widget made with `create-grist-widget` gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to change.
- e8b5bfa: Filters on dates, and on what is empty. "Filter by" now offers the date columns: keep the rows before today, of today, of this week, of this month or after today, or from a day to a day, leaving either end open. A filter on a choice or a reference offers "(empty)" when a row has no value. A widget made with `create-grist-widget` gets both with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to change.
- 8b85dff: The search and "Filter by" of the Gantt chart and of the Kanban board take every column of your table, not only those mapped to the widget: you can filter a chart by who a task is assigned to without mapping that column. In a widget made from the template that maps its columns, `<WidgetFrame>` does the same; an existing widget has nothing to do.
- ba69dbe: The Gantt chart can write each bar's start and end dates: under its name, in the bar, or after the bar, as its configuration says ("Start and end dates on the bars"). The image's dialog starts on the same choice. "Today" is now in the header, right after the title. In a widget made from the template, `<Beside>` (`@/components/grist/frame`) puts a button of the heart's there; an existing widget has nothing to do.
- 59ef9e4: The Gantt chart has two menus over the rows' names: "Group by" chooses the column that makes its sections, and "One row per" the column whose values share a row (a person, a team), among the table's Text, Choice and Reference columns, mapped to the widget or not. A choice is your own, kept in your browser; the widget's configuration sets what everyone starts on, and a chart that maps Group and Sequence columns starts on them as before. In a widget made from the template, `column()` is a new kind of setting, and `useColumnPick` and `<ColumnPick>` (`@/components/grist/column-pick`) make such a menu; an existing widget has nothing to do.
- 3f62dc7: The Gantt chart's header is your table's name after the number of its rows on the chart ("20 Works"), in place of "Gantt chart", and the widget no longer calls your rows "tasks": the header's button is "Add to Works", and the form and the messages say "row". In a widget made from the template, `<WidgetFrame>` without a `title` shows the table's name the same way, `newRow` alone words its button "Add to <table>" (`newRow="New order"` still gives your words), and the heart is given `tableName`. An existing widget has nothing to do.
- 4243a39: The Gantt chart and the Kanban board word their two menus the same way: "Group by", then the two choices after it, separated by a stroke (the sections then the rows on the chart, the lanes then the columns on the board). On the Gantt chart, the header's first button closes the list of rows, leaving the groups' names on the timeline, and a bar under the mouse shows that it opens. In a widget made from the template, `<ColumnPicks>` groups such menus, `<Lead>` puts a button before the header's title and `SideButton` is that button; an existing widget has nothing to do.
- c37d183: The board has two menus above it, as the Gantt chart: "One column per" picks the column whose values make the board's columns, and "Group by" the one that groups the cards in rows, or none. Each person's pick is their own, kept in their browser; the settings hold everyone's start, and the mapped Status and Lane columns stay the start of a board made before. Moving a card, or adding one, writes the column picked. In the shared frame, `add()` takes a value for a column the widget doesn't map, named by its own id.
- c19230f: The Kanban board keeps the columns of a Status column that a formula fills: the "One column per" menu always offers the mapped Status, so a board made before the menu opens as it did. In a widget made from the template, `useColumnPick` always offers the column its setting's `mapped` names.
- 4cde94f: The Kanban board opens a card, and adds one from "New card", in the shared frame's form. After a card is deleted, the page says so at its foot, and that Grist's Undo brings it back. For a widget made with `create-grist-widget`: the heart's `open()` also takes `{ id, name }`, a row that the section doesn't show (its link or its filter leaves it out), to open it in the form.
- ec2d276: `<WidgetFrame skeleton="board">` (or `"chart"`) draws, while Grist is read, the shapes of what the widget shows; lines without it, as before. The Kanban board's page is drawn by the frame, as the Gantt chart's: nothing a person sees changes there.
- 95cc51c: The Kanban board shows its header (its title and the settings' button) while it loads, over the skeleton, as the widgets made from the template do. A new widget's `AGENTS.md` says how a widget waits: its header, then `<WidgetSkeleton />`, and its content drawn once. `WidgetSkeleton` no longer takes `bar`. Nothing to do in an existing widget.
- 5ff4b0a: A Reference List column is edited in a row's form, on the Kanban board, the Gantt chart and the Record editor: each row it points to is named as the column shows it, with a button that takes it out, and a list of the table's other rows adds one. Until now it was shown as text. In a Choice List field, a chosen choice is filled and ticked, so it no longer looks like the others. Nothing to do in a document. A widget made with `create-grist-widget` gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`; one that gives `FieldControl` its `labels` may add `add` and `remove` to name the list and its buttons.
- ec2962c: A reference shows what its column shows in Grist, written as that column writes it: a group named by a referenced date or amount reads as in the grid. The Gantt chart's and the Kanban board's settings have a new section, "References", with a line per Reference column: "As in Grist" until another column of the referenced table is chosen, for this widget alone. On a Kanban board whose columns come from a Reference column that shows a date or a number, the columns take the names Grist writes: an order, a colour, a limit or a hidden column set by the old name in the settings is set again. A new widget has the section from the template. Existing widgets can take it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, then `refs: shownRefs()` in their `defineSettings()`; nothing else changes.
- 6355ca7: A new widget's components now hold a search and a filter of the person's own, kept in their browser: `useRowFind`, `<SearchAndFilter>` and `<FilterBar>` in `components/grist/find`. A widget made earlier gets them with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`. The Kanban board uses them, and behaves as before.
- 7e57cdd: The "Image" button of the Kanban board, the Gantt chart and the Chart builder is now a camera icon that opens a dialog: it shows the slide's image as it will be saved, lets you change its title, the line beside it and whether the date shows, then download it or copy it. The Gantt chart's dialog also chooses where the tasks' names go (beside the rows, after the bars or in the bars) and whether each bar shows its first and last day. A new widget's `SlideButton` (`components/grist/slide`) does the same; a widget made earlier gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to do.
- 6fd74e7: The Kanban board, the Gantt chart and the Chart builder have an "Image" button: it makes what the widget shows into a 16:9 image (PNG) for one slide, with a title and the day, to download or to copy and paste in a presentation. The board gives its open columns with their counts and cards, the Gantt its tasks' days, the chart its series and legend; what one slide can't hold is counted ("+ 12 more"), never cut. A new widget's components hold `SlideButton` and `SlideMore` in `components/grist/slide`; a widget made earlier gets them with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to do.
- d831089: The image dialog of the Kanban board, the Gantt chart and the Chart builder now shows the slide itself, to scale: a change of its title or of a setting shows at once, and the image is made only when you download or copy it. A new switch adds a legend of the colours: the statuses of the Gantt chart's bars, and the Color choices of the Kanban board's cards. A new widget's `SlideButton` (`components/grist/slide`) does the same, with `SlideLegend` for the legend; a widget made earlier gets them with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to do.
- 16458b4: The Kanban board's image for a slide now draws the board's own cards, with their notes, fields and due date: what a card shows on the board, it shows on the slide. Each column holds the cards that fit whole, and a switch of the dialog keeps the titles only. A new widget's `SlideFit` (`components/grist/slide`) does this for any list of a widget's own components; a widget made earlier gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to do.
- b465675: The image for a slide now shows everything in the slide's width, drawn smaller when it takes it. The Gantt chart's covers all the days of its tasks, not only those in view, and holds more rows. The Kanban board's holds every open column. A new widget's `SlideScale` (`components/grist/slide`) does it for any content; a widget made earlier gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to do.
- dfdfe28: A new widget's list starts with a search and a filter of the person's own, with a criterion (AC-3) and its test. An existing widget has nothing to do; to add them, take the components with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`: `<WidgetFrame>` then draws them in the header, and the heart is given the `rows` they let through.
- 5b1ade8: A widget waits with a skeleton, the grey shapes of what comes, instead of "Loading…" or a first draft of its content. The Kanban board no longer draws its cards twice when its page opens: once from the rows alone (columns in the rows' order, default colours, raw dates), then with the table's columns read; it now waits for them. `<WidgetSkeleton shape="rows" | "board" | "chart" />` is in `components/grist/shell`, and the frame (`components/grist/frame`) uses it. A widget made earlier gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`.

## 0.19.1

No changes in this release.

## 0.19.0

### Minor Changes

- 37950f2: `create-grist-widget check` also renames each column in Grist while the widget is open, then names it back: a widget that stops working when someone does that now fails the check, which says so.
- 7ef54d0: A new widget starts with its page, its settings and a form whose fields are chosen and ordered in the settings, drawn with the catalog's components: you, or your agent, write only its heart, a board, a chart or a calendar of the table's rows. The start lists the rows of any table and opens each in its form. [Your first widget](https://gristwidgets.com/docs/quickstart) turns it into a board. Its `SPEC.md` has a `csp:` line, which lets the form show and add attachments, kept on the document's Grist server: remove it if your widget has no form, or no attachments.
  
  Existing widgets can take the same page with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json`, after `pnpm add date-fns`, which the new components use, and [two checks](https://gristwidgets.com/docs/cli#the-catalogs-components). None has to: `upgrade` leaves your page as it is, and only adds `date-fns` to `package.json`.

### Patch Changes

- 5e859d0: A column renamed in Grist, or given another type, while a widget is open is followed at once: its field in a form no longer turns empty, and the first screen no longer refuses it.

## 0.18.0

### Minor Changes

- d75f818: `create-grist-widget upgrade` lists, by file and line, each name that this release of `grist-widget-sdk` removes, and what takes its place. 0.13.4's doesn't: begin with `pnpm exec create-grist-widget update`, which installs a release once it is 7 days old and runs its `upgrade`. This release changes how a widget reads a cell and writes a record: read [its notes](https://github.com/ArthurBlanchon/grist-widget-sdk/blob/main/packages/core/CHANGELOG.md) first.
- 68df2bc: A widget is linted by Oxlint and type-checked by TypeScript 7, both many times faster. `create-grist-widget/oxlint` replaces `create-grist-widget/eslint`, which is gone. It refuses the same things, and React's rules find a few places more.
  
  In an existing widget, `pnpm exec create-grist-widget update` writes `oxlint.config.ts`, deletes `eslint.config.js`, changes the `lint` script and moves TypeScript to 7. Then, by hand:
  
  - `pnpm remove eslint @eslint/js eslint-plugin-react-hooks globals typescript-eslint`;
  - in each line `pnpm lint` names, `eslint-disable-next-line no-restricted-syntax` becomes `oxlint-disable-next-line grist/http-url` (`grist/no-html` for `srcDoc` and `dangerouslySetInnerHTML`);
  - a line a `react/…` rule names is fixed, or exempted with its reason: `// oxlint-disable-next-line react/<rule> -- <why>`.
- d75f818: A widget that holds [the catalog's components](https://gristwidgets.com/docs/cli#the-catalogs-components) takes them again with this release: the copies made before it use names that `grist-widget-sdk` no longer has. After `pnpm exec create-grist-widget update`, which adds `recharts` for the chart they now have, run `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, which also undoes the widget's own changes to them. Then:
  
  - delete the five files they no longer have, which would break the type check: `form.tsx`, `form-state.ts`, `number.ts` and `settings.tsx` in `src/components/grist/`, and `stored.ts` in `src/lib/grist/`. `useGristForm()` draws a form, `defineSettings()` the settings, and the SDK reads and writes a cell;
  - `useTableColumns()` gives `{ columns, reading, error }`: the columns are in `columns`, and `RecordSheet` takes that whole answer as its `columns`. They are read again after each write of the widget, since Grist gives a new column its type with its first value.
- b030caf: A widget's lint refuses a cell converted by hand (`grist/no-hand-parsing`): `Number(row.Price)`, `new Date(row.Due)`, `new Date(seconds * 1000)`, `cell[0] === "L"`. The SDK has read the cell already, and `Number(null)` turns an amount that is hidden or in error into 0.
- d75f818: A new widget looks like a part of Grist: its colours and its font, no white or black page before them, and the density of its panels. With a mouse, a field is 28 px high and its text 13 px. On a touch screen, shadcn's sizes stay, with 16 px in a field, below which iOS zooms.
  
  An existing widget gets Grist's colours from `grist-widget-sdk` alone. The rest is in files that are yours, to change as in the template:
  
  - `index.html`: remove the two `@media (prefers-color-scheme: …)` blocks, and the `font-family` line, which hides Grist's font.
  - `src/index.css`, the font: `--font-sans: var(--font-sans);` in `@theme inline`, and its name in `:root` (`--font-sans: 'Geist Variable', sans-serif;`).
  - `src/index.css`, the first paint: `:root` has `color-scheme: light dark;`, a `.light { color-scheme: light; }` block goes before `.dark`, and `html { @apply font-sans; }` and `:is(.light, .dark), :is(.light, .dark) body { @apply bg-background text-foreground; }` replace the base layer's `html`, `body` and `#root` rules.
  - `src/index.css`, the density: add `@media (pointer: fine) { --spacing: 0.21875rem; --text-sm: 0.8125rem; --text-base: 0.875rem; }` to that `html` rule.
  - `src/index.css`, a button in the colour of the document's theme: in `@theme inline`, `--color-primary-foreground: var(--primary-foreground);` becomes `--color-primary-foreground: var(--primary-surface-foreground, var(--primary-foreground));`, and the line after it is `--background-color-primary: var(--primary-surface, var(--primary));`. Without them, a button takes the colour adjusted for links when the theme is made readable.
  - `src/components/ui/button.tsx`: `min-h-[24px] min-w-[24px]` among the button's first classes, `hover:bg-primary/80` becomes `hover:bg-[color-mix(in_oklch,var(--background-color-primary,var(--primary)),var(--foreground)_15%)]`, and `dark:bg-destructive/20 dark:hover:bg-destructive/30` goes.
  - `src/components/ui/tabs.tsx`: `min-h-[24px]` after the trigger's `h-[calc(100%-1px)]`, and `text-foreground/60` becomes `text-muted-foreground`.
  - `src/components/ui/input.tsx`: `text-base` becomes `text-sm`, and `md:text-sm` becomes `pointer-coarse:text-base`: a narrow panel isn't a phone.

### Patch Changes

- 66b9df8: Demo data can say how a number or a date is written: `formats: { Price: { numMode: "currency", currency: "EUR" }, Due: { dateFormat: "MMMM D, YYYY" } }` on a table of `GristWidgetDemo` gives those columns that cell format in the document `pnpm demo` and the demo page open. A column it names that isn't a number or a date stops `demo` with the reason.
- 21777db: `create-grist-widget demo` and `create-grist-widget check` run Grist 1.7.23 (1.7.22 before).
- 25bf96d: `create-grist-widget check --standard` no longer says now and then that "Tab is stuck in a loop" in a widget where it isn't. It pressed Tab again before a busy Grist had taken the focus from the widget; it now waits for it.
- 219a37b: A widget's build is 0.3 KB lighter (gzipped): it leaves out Vite's polyfill for `modulepreload`, a hint to load files early. A browser from before autumn 2023 loads the same files without it, at most a little later.
- 2a4ce66: A widget that a Grist document can hold, instead of its address, declares it in its `SPEC.md`: `saved: on a click` or `saved: by itself` (what each does is in `grist-widget-sdk`'s notes). Its build then also writes `dist/saved.json`, the whole widget in one page, and `create-grist-widget check` opens the widget from a document that holds it as well. That page can't fetch a file: a script loaded later (`lazy()`) or an image stops the build. It keeps the widget's Content Security Policy, without `'self'`: it reaches its site, to ask for a newer version, and what the `SPEC.md` adds. A widget that declares nothing builds as before.
  
  Quotes around a `csp:` value in `SPEC.md` are now read as YAML reads them.
- 5d3b457: A widget's build lists `grist-widget-sdk` in `licenses.json` and `THIRD-PARTY-NOTICES.txt` wherever the SDK comes from, a workspace included: its notice says whose code it adapts.

## 0.13.4

### Patch Changes

- 11083b1: The template's shadcn components are on Base UI, as the catalog's are: `components.json` has the `base-nova` style, `src/components/ui/button.tsx` and `tabs.tsx` are that style's, and `@base-ui/react` replaces `radix-ui` in `package.json`. A new widget's `shadcn add` writes Base UI components, which compose with `render` where Radix's took `asChild`.
  
  Existing widgets have nothing to do: `components.json` and `src/components/ui/` are the widget's own, and `upgrade` leaves them and `radix-ui` as they are, and adds `@base-ui/react` to `package.json` only when `components.json` already has a Base UI style. To move one, set `"style": "base-nova"` in `components.json`, run `shadcn add --overwrite` for each component in `src/components/ui/`, and then:
  
  - replace each `asChild` with `render`;
  - give `type="submit"` to each `Button` that submits a form: Base UI's is `type="button"` unless told, where the Radix one was a plain `<button>`, and nothing but the form no longer saving says so;
  - put `activateOnFocus` back on `TabsList` in `tabs.tsx` if an arrow key should still show the tab it reaches: shadcn's version leaves it out;
  - pass `orientation={orientation}` to `TabsPrimitive.Root` in `tabs.tsx` if the widget has vertical tabs: shadcn's version only writes it as a data attribute, and the arrow keys then follow the horizontal order.
- 3c4b2bd: The template's `AGENTS.md` has a rule for the interface: a widget is drawn with the catalog's Grist components (a field and a cell per column type, a row's files, the form, the settings, the page frame), installed by `pnpm exec shadcn add https://gristwidgets.com/r/grist.json`, never with a second field, form or settings panel of its own; a component that is missing is built in the widget and reported in an issue, so it can join the library.
  
  Existing widgets get the rule with `upgrade`. It applies to what they build from then on: nothing has to be rewritten. The command needs a widget on the template's Base UI components, so one made on Radix moves first (the Upgrading page says how).

## 0.13.3

No changes in this release.

## 0.13.2

### Patch Changes

- 5601af8: A widget's build ships Grist's plugin API minified: 157 KB instead of 842 KB (52 KB instead of 165 KB compressed), so a widget opens with about 113 KB less to download. It is the same pinned file, minified by Vite as the widget's own code is, with its libraries' copyright notices kept. Existing widgets have nothing to do: their next build with this version ships it. A widget still on Vite 7 ships the file as before.

## 0.13.1

### Patch Changes

- 76b6316: `create-grist-widget spec` checks a widget's `SPEC.md` against its tests and its declaration: every acceptance criterion (`- **AC-1** …`) is named by a test (`it("AC-1 …")`) or says `(no test: <why>; proof: <where>)`; the `## Columns` table, the `title:` and the `access:` are the ones `defineGristWidget()` declares (a column's Grist type: the table a reference points to, `Ref:People`, may be written or left out); and `**AC-volume**`, when the spec lists it under `## Standard criteria`, has a test that calls `expectVolume()`. It is the check the catalog's widgets pass, without the catalog's own rules. Existing widgets have nothing to do: a widget without a `SPEC.md` doesn't run it.
- f208d28: A scaffolded widget starts with a `SPEC.md`: its job, its columns, its access and its acceptance criteria, each named by a test of `src/app/App.test.tsx` (`it("AC-1 …")`), and the standard criteria it answers for (5,000 rows within 3,000 DOM nodes, the keyboard, a narrow panel, a read-only document), to keep or remove. `pnpm spec` checks them, and so does `ci.yml` on every pull request. Existing widgets can run `create-grist-widget upgrade`: it adds the `spec` script and the CI step (and the widget's `AGENTS.md`, a template file, now says changes start in `SPEC.md`), which do nothing until the widget's `SPEC.md` names a criterion (`**AC-1**`): a widget without a `SPEC.md`, or with one that only declares its `csp:`, is left alone (copy the template's sections as a start).

## 0.13.0

### Minor Changes

- e67fb0e: Demo data can show a Text column as links: `hyperlinks: ["Website"]` on a table of `GristWidgetDemo` gives those columns Grist's HyperLink cell format in the document `pnpm demo` and the demo page open, a cell being its label then its URL (`"Venue https://example.com/venue"`) or the URL alone. A column it names that isn't a Text column stops `demo` with the reason.

## 0.12.1

### Patch Changes

- b6fcad2: `defineMessages()`, `useMessages()` and `useWidgetLanguage()`: a widget's own texts in each language it ships, in the language the SDK's screens and alerts already follow (the first of the person's browser languages that the declaration lists in `languages`). Every language has the same keys, checked by TypeScript; `{name}` placeholders; plural forms by the browser's `Intl.PluralRules` (`{ one: "{n} file", other: "{n} files" }`, chosen from the number `n`, which is written as the language writes numbers). No dependency. `useWidgetLanguage()` gives the language tag, for `Intl` formats or a translation library the widget brings itself.
  
  The template's `AGENTS.md` says so. Existing widgets have nothing to change.

## 0.12.0

### Minor Changes

- 7bf4ee2: The template builds with `create-grist-widget/vite`, the build the catalog's widgets use: its `vite.config.ts` is one line, `export default widgetViteConfig(import.meta.dirname)`. Besides what the template's own configuration did (React, Tailwind, the `@` alias, Vitest on jsdom), `pnpm build` now writes a Content Security Policy into the built page (its own scripts, styles, fonts and requests only; no inline script, no eval), ships a pinned copy of Grist's plugin API next to the page in place of the `docs.getgrist.com` script, and writes `dist/licenses.json` and `dist/THIRD-PARTY-NOTICES.txt`. Assets are referenced by relative URLs. `vite`, `@vitejs/plugin-react` and `@tailwindcss/vite`, which the template already installs, are optional peer dependencies of `create-grist-widget`.
  
  Existing widgets get it with `pnpm exec create-grist-widget upgrade` once they are on this release, which rewrites `vite.config.ts` and the `test` script (`vitest run --passWithNoTests`). After it:
  
  - A widget that calls another host (an API, images or fonts from elsewhere) must declare it, or the built widget's policy refuses the request: add a `SPEC.md` at the root whose front matter says so, e.g. `csp: connect-src https://api.example.com`. `connect-src grist` is the document's own Grist server, which `fetchWithAuth()` needs. `create-grist-widget check` prints each refusal; the dev server sets no policy.
  - `index.html` must keep its `<meta charset>` and the `<script src="https://docs.getgrist.com/grist-plugin-api.js"></script>` tag as the template wrote them: the build stops, naming the one it misses.
  - `vite.config.ts` stays the template's file: `upgrade` replaces an edit made to it (a plugin, an alias), as before.
- 5e91d20: The template lints with `create-grist-widget/eslint`, the rules the catalog's widgets pass: its `eslint.config.js` is one line, `export { default } from "create-grist-widget/eslint"`. Besides what the template's own configuration checked (ESLint's, typescript-eslint's and React Hooks' recommended rules, and no `grist` global), `pnpm lint` now refuses `dangerouslySetInnerHTML`, `srcDoc`, `eval`, a computed `href` or `src` on an HTML element that doesn't go through `httpUrl()` from `grist-widget-sdk`, and a local function named `httpUrl`. `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks` and `globals`, which the template already installs, are optional peer dependencies of `create-grist-widget`. The template no longer installs `eslint-plugin-react-refresh`, whose one rule it had turned off.
  
  Existing widgets get it with `pnpm exec create-grist-widget upgrade` once they are on this release, which rewrites `eslint.config.js`. After it:
  
  - `pnpm lint` can fail on code that passed before. A link or source from data goes through `httpUrl()` (`<a href={httpUrl(row.Website)}>`), which keeps `http(s)` only. A URL the widget made itself (a `blob:` it fetched, a `mailto:`) disables the line with its reason: `// eslint-disable-next-line no-restricted-syntax -- <why this URL is safe>`. Data rendered as HTML has to go: render it as text.
  - A component `shadcn add` wrote into `src/components/ui/` is checked too. shadcn's `chart` sets a `<style>` through `dangerouslySetInnerHTML`: pass the CSS as the element's children instead.
  - `eslint-plugin-react-refresh` stays in `package.json` (`upgrade` removes no dependency) and nothing uses it: `pnpm remove eslint-plugin-react-refresh`.
  - `eslint.config.js` stays the template's file: `upgrade` replaces an edit made to it, as before.

### Patch Changes

- 9affd98: The dev channel's reload is a script file the deployed page loads (`dev/dev-reload.js`), where `grist-widget-deploy` wrote an inline script into `dev/index.html`. A page whose Content Security Policy refuses inline scripts keeps reloading on each push to `dev`. Existing widgets get it with the dependency update; there is nothing to change.
- 61641ab: The template's theme darkens muted text in the light theme (`--muted-foreground: oklch(0.53 0 0)`, where shadcn's default is `0.556`): 4.8:1 on `--muted` and `--accent` backgrounds, where the default's 4.3:1 is under WCAG AA. It is the catalog's value. A new scaffold gets it. Existing widgets can change that line in `:root` of `src/index.css`, which is theirs: `upgrade` doesn't touch it.
- d3bc2ce: The package now holds the build the catalog's widgets use (`src/vite.mjs`, `src/csp.mjs`, `src/plugin-api.mjs` and the pinned copy of Grist's plugin API): the Vite configuration, the Content Security Policy written into the built page, the plugin API shipped next to it, and the inventory of third-party licences. The package is about 850 kB larger unpacked, the plugin API's file.

## 0.11.0

### Minor Changes

- 4e2ab79: `check --browser firefox` opens Grist and the widget in Firefox instead of Chromium, with every option but `--baseline` (whose comparison is Chromium's pixels); `--standard` and `--themes` are proven in Chromium only, and a widget drawing with WebGL (a map) needs Firefox headed (`CHECK_HEADED=1 xvfb-run -a …`, see the Checking page). Chromium stays the default: existing widgets and their CI are unchanged. Run `pnpm exec playwright install firefox` before the first Firefox check.

### Patch Changes

- 23a2679: `check` and `demo` pull Grist's image again when the registry refuses it (Docker Hub's "toomanyrequests"), after 10, 30 and 60 seconds, instead of failing at once. Nothing to change in an existing widget.
- 15fc380: The template's `grist` CI job removes the runner's Microsoft apt source (packages.microsoft.com, none of the widget's) before `playwright install --with-deps chromium`: when that source answers 403, `apt-get update` failed and the check with it. A new scaffold gets it. Existing widgets can take it with `pnpm exec create-grist-widget upgrade` once they are on this release, which rewrites `.github/workflows/ci.yml`; until then, a failed `grist` job showing `packages.microsoft.com … 403 Forbidden` is the runner's, and a re-run passes.

## 0.10.0

No changes in this release.

## 0.9.1

### Patch Changes

- f7d2a9d: `check` and `demo` start their Grist with its automatic version check off. The pinned image checked for a newer Grist 20 seconds after it started. Once one was out, every page loaded after the answer showed an "outdated" banner, which shortened the widget's frame, so `check --baseline` could report a frame "resized" on a build that hadn't changed. It also means one outbound request fewer from your machine. Existing widgets get it with this release; nothing to do by hand.
- f7d2a9d: The template's development dependencies move up (Dependabot #182): `@types/node` 26.6.11, `@types/react` 19.3.3, `typescript-eslint` 8.74.0 and `vitest` 5.1.2. A new scaffold gets them. Existing widgets get the same updates from their own Dependabot pull requests, or with `pnpm exec create-grist-widget upgrade` once they are on this release; nothing to do by hand.
- f7d2a9d: The template's `grist` CI job (the check a pull request into `main` runs in a real Grist) runs on `ubuntu-24.04` instead of `ubuntu-latest`: some GitHub `ubuntu-26.04` runners come with an empty `ubuntu.sources` (actions/runner-images#15501), so `playwright install --with-deps` fails there before the check runs. A new scaffold gets it. Existing widgets can take it with `pnpm exec create-grist-widget upgrade` once they are on this release, which rewrites `.github/workflows/ci.yml`; until then a failed `grist` job showing `Unable to locate package` is that runner's, and a re-run on another runner passes.
- f7d2a9d: The template's `radix-ui` moves to 1.8.2, `lucide-react` to 1.88.0 and `shadcn` to 4.24.1. A new scaffold gets them. Existing widgets can take them through their own Dependabot pull requests, or with `pnpm exec create-grist-widget upgrade` once they are on this release.
- f7d2a9d: The template's dependencies move to their latest patch and minor releases: `@vitejs/plugin-react` 6.3.1, `vite` 8.4.1, `globals` 17.15.0, `lucide-react` 1.87.0, `tailwind-merge` 3.7.3, `shadcn` 4.24.0, `playwright` 1.65.2, `prettier` 3.10.2. A new scaffold gets them. Existing widgets can take them through their own Dependabot pull requests, or with `pnpm exec create-grist-widget upgrade` once they are on this release.
- f7d2a9d: The template's workflows (`ci.yml`, `deploy.yml`, `sdk-update.yml`) use `actions/setup-node` 7.2.0, pinned to its commit as before. A new scaffold gets it. Existing widgets can take it with `pnpm exec create-grist-widget upgrade` once they are on this release; their own Dependabot may also open the same update.

## 0.9.0

### Minor Changes

- a1d5fe3: Two commands check a widget the way the catalog checks its own (ADR 0026):
  
  - `create-grist-widget check [<widget dir>...]` runs the widget's build in a real Grist (Docker, a pinned image), on a document made from its declaration. It passes when the widget renders, with no uncaught error. `--axe`, `--themes`, `--strict-console` and `--standard` add the catalog's criteria. `--baseline <gh-pages checkout>` compares the build with its last release, pixel by pixel, and reports the result without failing on it. Playwright and axe-core are optional peer dependencies: install them in the widget (`pnpm add -D playwright axe-core`, then `pnpm exec playwright install chromium`).
  - `create-grist-widget verify-release <version url> [--channel <url>]... [--version <x.y.z>]` checks a deployed release. The version's folder and the files its page references must answer, each channel must serve the same build, and its metadata must name the version. It tries again for up to `--wait` seconds while GitHub Pages catches up.
  
  Existing widgets can run both as they are. The template doesn't call them yet.
- 06e559a: `create-grist-widget release` opens a pull request into `dev` instead of committing on `dev` (ADR 0026, decision 4). The deploy's first-release reset no longer loses work.
  
  - **`pnpm release <patch|minor|major>`**
    - It runs at `origin/dev`, on `dev` or on a branch made from it, with nothing uncommitted.
    - It writes the version and the `CHANGELOG.md` entry as before, then commits on a new branch `release/v<version>`.
    - It pushes that branch and opens its pull request into `dev` with the `gh` CLI. Without `gh`, it prints the link.
    - Once that pull request is merged, the `dev` → `main` pull request is the release, as before.
    - Options:
      - `--branch <name>` names the branch, for an agent kept to branches of its own;
      - `--no-pr` stops after the commit.
    - If the push is refused, the commit stays on its branch and git's message is shown.
    - The changelog takes a pull request merged with a merge commit under its title, as it does a squashed one.
    - The entry notes, as a comment, the commit the release was made from. `release-check` then fails when a commit reached `dev` after it and isn't in the changelog, which a squash merge of the release's pull request would otherwise hide.
  - **The first release's reset** (`grist-widget-deploy reset-branches`)
    - It deletes only what a "Use this template" copy inherits: a branch whose history is unrelated to `main`'s and is a single parentless commit.
    - A branch made from `main` stays.
    - `dev` is fast-forwarded to `main`. It is force-reset only when it is such an inherited commit, and is otherwise left as it is.
    - A `dev` with work on top of an inherited commit, or an orphan branch with a history of its own, is kept too.
    - It no longer deletes, or force-pushes over, the widget's own work. Its deletes and its reset go out with a lease, so a push made while it runs is never lost.
    - When `dev` is kept, the deploy's summary says why, and says to bring `main` into it with a pull request.
  - **`update`** shares the push and pull request code with `release`:
    - the branch is pushed by its full name;
    - `--branch` refuses `gh-pages` and names starting with `refs/`, `heads/`, `remotes/` or `origin/`;
    - the pull request is opened on `origin`'s repository, with `gh pr create --repo`.
  
  Existing widgets get the new `pnpm release` as soon as they depend on this version, since the command comes with `create-grist-widget` itself. `pnpm exec create-grist-widget upgrade` brings the template's AGENTS.md up to date. The README is the widget's own: its "Release" steps are worth updating by hand (`pnpm release` now opens a pull request into `dev`, to merge before the `dev` → `main` one).
- cb35d32: `create-grist-widget update`: one command and one pull request for an SDK update (ADR 0026).
  
  - **What it does.** At `origin/dev` and with nothing uncommitted, it:
    - takes the newest `create-grist-widget` release that is at least 7 days old, with the `grist-widget-sdk` of the same number, neither deprecated, and no higher than npm's `latest`;
    - on a branch `update/create-grist-widget-<version>`, installs exactly that version of both (`pnpm add`), checks what got installed, and commits;
    - runs that release's `upgrade` on the clean tree, installs again, and commits;
    - pushes the branch and opens one pull request into `dev` with the `gh` CLI, listing what is left to change by hand.
  - **Its options.** `--dry-run` says what it would take; `--no-pr` stops after the commits; `--branch` names the branch; `--min-age-days` makes the wait longer, never shorter than 7 days; `--json` prints one result line.
  - **On a failure** it puts `dev` back as it was and drops the branch. It never adds a `minimumReleaseAgeExclude` entry: an install that does stops it.
  - **The template's new `.github/workflows/sdk-update.yml`** checks each day whether a release is available. In a read-only job, it runs `update --try` on `dev`'s code (the same commits, kept local), then `typecheck`, `lint` and `test`. A second job, which runs no package code, opens or updates one issue with the result, shown as text, and closes it once `dev` is on that release.
  - **The template's Dependabot** no longer updates the two packages; its security alerts still come.
  
  Existing widgets can run `pnpm exec create-grist-widget upgrade`. It writes `sdk-update.yml` and the new `dependabot.yml`. Once that change is released to `main` (GitHub runs scheduled workflows, and Dependabot reads its configuration, from the default branch), `pnpm exec create-grist-widget update` replaces the Dependabot pull request and the follow-up `upgrade`. A Dependabot pull request for the two packages that is still open can then be closed.
- 0abce03: `create-grist-widget upgrade --json` prints its report as one line of JSON. The line holds the files written and deleted, the `package.json` changes, the age exceptions, the codemods, the tsconfigs switched and those it couldn't read (`tsconfigsUnreadable`), the SDK names left to change by hand (`sdkNamesLeft`), and the usual printout as `text`. A refusal prints `{ "status": "refused", "reason", "message" }` and exits 1. A failure prints `{ "status": "failed", "message" }`, with the stack on stderr, and also exits 1. Without `--json`, the printout is the same as before.
  
  `create-grist-widget update` now runs the new release's `upgrade --json`, and takes the pull request's "left to change by hand" list from `sdkNamesLeft` and `tsconfigsUnreadable` rather than from the printed text. Each entry is kept to one line. Output that is neither the JSON line nor an older printout stops the update, instead of reporting nothing left. A release whose `upgrade` predates `--json` ignores the flag and prints its text, and `update` reads that text as before.
  
  Existing widgets have nothing to do: both commands come with `create-grist-widget` itself.
- 80d6a09: The template checks a release before and after it (ADR 0026):
  
  - **`create-grist-widget release-check`**, a new command, runs on a widget repository's pull request into `main`. It builds the widget as the release does and compares it with the published `v<version>/`. It fails when the build changed and the version didn't, since the merge would publish nothing with every check green. It also fails when commits come after the one that set a new version, since they would be released without their changelog line.
  - **The template's `ci.yml`** runs it in a new `release` job on pull requests into `main`. The same job runs `create-grist-widget check`, comparing the widget in a real Grist with its last release from `gh-pages`, reported and not failed on.
  - **The template's `deploy.yml`** has a new read-only `verify` job. It runs `create-grist-widget verify-release --pages <owner/repo> --version <version>` after each release but the first.
  - **`verify-release`** takes `--pages <owner/repo>` for a repository's GitHub Pages.
  - **The Grist image** of `check` and `demo` is pinned by digest as well as by version.
  - **The template** has `playwright` and `axe-core` in its devDependencies, and ignores `grist-check-output/`.
  - **The deploy's build** now clones `gh-pages` beside the widget, not inside it. Inside, Tailwind read it and took class names from whatever was published, so a release's CSS depended on `gh-pages`. `release-check` refuses a `--site` inside the widget's folder, and defaults to `../site`.
  - **A new version** must be higher than the newest published one, or `latest/` would move back.
  - **The `main` ruleset** requires the `release` status as well as `check`.
  
  Existing widgets can run `pnpm exec create-grist-widget upgrade`. It rewrites `ci.yml` and `deploy.yml` and adds the two devDependencies. Then, by hand:
  
  - add `grist-check-output` to `.gitignore`, which is the widget's file;
  - in a repository already protected, add `release` to the `main` ruleset's required status checks (Settings → Rules → main), since `protect` doesn't rewrite an existing ruleset.
  
  The first release after the upgrade changes the widget's CSS once, since it no longer carries classes from `gh-pages`. So the first pull request into `main` needs a new version, even for a docs change. A Dependabot pull request opened on `main` now fails the release check when it changes the build: close it, and take the update through `dev`.

### Patch Changes

- cb0429e: The deploy refuses a repository named `<owner>.github.io`. That repository is the account's own GitHub Pages site, served at the domain's root. The deploy builds under `/<repo>/…` and writes a root page, which would replace the account's home page. `grist-widget-deploy` now stops before it writes anything (`plan`, `place`, `remove`, `finalize` and `reset-branches`). Its message says to move the widget to a new repository, and to rename this one only if it holds nothing but the widget. `release-check` and `verify-release --pages` refuse such a repository too. Any other name, `someone.github.io` under another account included, works as before.
  
  Existing widgets have nothing to do: the check comes with `create-grist-widget` itself.
- 7104243: The template's dependencies, from the week's routine Dependabot update: `lucide-react` 1.77, `tailwind-merge` 3.7.1, and, among the dev tools, `vitest` 5.1.1, `jsdom` 31.0.1, `typescript-eslint` 8.73, `eslint-plugin-react-refresh` 0.5.8, `axe-core` 4.14.1 and `playwright` 1.65.1. A new scaffold gets them. An existing widget gets them through its own Dependabot pull requests, or `pnpm exec create-grist-widget upgrade` once it is on this release.
- 03fd517: The template's `@testing-library/jest-dom` moves to 8.0.0, a dev tool its tests use (Dependabot #144). A new scaffold gets it. An existing widget gets it through its own Dependabot pull request, or `pnpm exec create-grist-widget update` once it is on this release; its tests need no change.

## 0.8.0

### Minor Changes

- 940858b: Demo data (`GristWidgetDemo`) takes an `Attachments` column, its cells lists of file names in `src/app/demo/` that the demo document gets as attachments; a `RefList:<table>` column, its cells lists of row positions; and `choiceColors`: each choice's `fillColor` and `textColor`, as Grist shows them. `demo` and `demo --save` no longer leave the new document's empty `Table1` next to the widget's tables, and a reference whose table comes later in the demo works.
- 538dc6c: The linking alerts show only for a widget that says it needs the link. `defineGristWidget({ requiredLinking: "target" })` is a widget that shows the row selected in another section: `section-not-linked` shows while its section follows none. `requiredLinking: "source"`, with `allowSelectBy: true`, is a widget that is there to drive other sections: `source-not-wired` shows while none follows it. Without `requiredLinking`, neither shows. Until now they showed for every widget in a Grist that reports linking, so a widget that works on the whole table (a chart, a board) warned in any section added without "Select by", and every `allowSelectBy` widget warned until a section followed it. Both messages now say where to set the link in Grist: SELECT BY, in the panel's Data tab.
  
  The template's widget, which shows the selected row, declares `requiredLinking: "target"`.
  
  Existing widgets that show the selected row, and relied on the alert, can add `requiredLinking: "target"` to their declaration; those that drive other sections and want the alert, `requiredLinking: "source"`. Others need nothing: the alert just stops. A `suppressAlerts: ["section-not-linked"]` or `["source-not-wired"]` is no longer needed, and can go.
- c584d73: Every widget starts from the template. `create-grist-widget list`, `use` and `create --example` are retired: they exit with a pointer to the catalog, https://gristwidgets.com/widgets/ (`--example blank` still means the template). Options also read the `--name=value` form. Read a catalog widget's spec, code and tests there for a pattern close to yours, and adapt it in `src/app/`. The package no longer embeds the example widgets. The template's `AGENTS.md` gains a "Patterns to start from" section naming catalog widgets for common patterns. Existing widgets can get it with `pnpm exec create-grist-widget upgrade`.
- 3ffe890: A widget's demo data: export `demo` (a `GristWidgetDemo`, from `grist-widget-sdk`) from `src/app/demo.ts`, and `create-grist-widget demo` and `demo --save` open it in place of sample rows: its tables with typed columns (`Ref:<Table>` included), the rows, which column each declared column maps to (several for `allowMultiple`), and the widget's options. Existing widgets can add `src/app/demo.ts`, then run `pnpm demo --save` to regenerate their demo page.

### Patch Changes

- 9938187: `create-grist-widget --help` prints the same text as before, now from one module that the docs' CLI reference also shows, so the two can't disagree. No behaviour changes.
- a791f8b: A column declared with a table or a zone (`"Ref:People"`, `"RefList:Tags"`, `"DateTime:Europe/Paris"`) can be mapped in Grist. Grist offers a column for mapping when its base type (`Ref`, `RefList`, `DateTime`) is declared, so it offered none for such a declaration, and dropped a mapping made before. The SDK now hands Grist each type's base, and keeps the full type for its own reads and checks; `create-grist-widget manifest` lists the columns the same way in `grist-widget.json`, which Grist reads until the widget is ready. The emulator's mappings follow Grist's: every declared column, `null` when unmapped, and a column the table lacks or whose base type the declaration doesn't accept left out. A test that mapped such a column now fails as the widget would in Grist. Existing widgets can map such a test to a column of the table whose type the declaration accepts (an `Any` column takes a value of any type).
- 232a3bf: The demo page shows the widget again. A demo document can hold the widget URL more than once: in its action history, and in the section Grist loads. The page used to point only the first copy at the widget, so a document whose history came first showed an error frame where the widget should be. The page now points every whole copy at the widget, and leaves alone a copy cut short in the history, which Grist never loads. Existing widgets can copy the template's new `public/demo/index.html`, keeping their own `<title>` and its title in the page's `config`, with no Docker. `pnpm demo --save` writes the same page but also regenerates `public/demo/demo.grist`, replacing a demo document edited by hand.
- e1c119d: `pnpm demo` and `demo --save`: a widget that maps no column gets no saved mapping, as in Grist, rather than an empty one. Grist sends a widget with a saved mapping only its mapped columns, so a widget that declares none (a document template, say) saw no cell in its demo document. Existing widgets that declare no columns can run `pnpm demo --save` again to regenerate `public/demo/`.
- b381dfd: A new widget's demo page names the widget's section after the widget, not "Grist Widget Template". `demo --save` now gives the section a placeholder title that the demo page replaces with the widget's title, as it already did for the widget's URL; the template's demo document is regenerated that way, and a scaffold sets the title in `public/demo/index.html`. A document made before keeps its title. Existing widgets can rerun `pnpm demo --save` to get it (Docker): it regenerates `public/demo/` from the declaration, replacing a demo document edited by hand.
- 3a7403e: Routine dependency updates. The template, so every new widget: `vite` 8.3.8, `@vitejs/plugin-react` 6.3.0, `typescript-eslint` 8.72.2, `prettier` 3.10.1, `lucide-react` 1.72.0. The CLI: `@clack/prompts` 1.9.0. Existing widgets can take them from their weekly Dependabot pull request, or `pnpm exec create-grist-widget upgrade` raises them to the template's ranges.
- 1d4823d: A fresh scaffold names itself and starts without a warning. Its README no longer carries the template's maintainer notes ("How this template is distributed", "Monorepo dev", "Live preview"), and its `CHANGELOG.md` is headed with the widget's name. `vite.config.ts` uses `import.meta.dirname`, so `pnpm dev` and `pnpm test` no longer warn about `__dirname`. Existing widgets get the new `vite.config.ts` from `pnpm exec create-grist-widget upgrade`. They can delete those three README sections and rename their `CHANGELOG.md` heading by hand: both files are the widget's own.
- 7556810: `grist-widget-sdk` declares `@testing-library/react` (14 or newer) as an optional peer dependency: `grist-widget-sdk/emulator/testing` imports it, which worked only because a widget installs it for its own tests. A widget made from the template already has it; nothing to do. `create-grist-widget`'s package now carries its `CHANGELOG.md`.
- 77b2fe6: The template's `AGENTS.md` names the `Settings` export: a widget with settings exports its fields from `src/app/App.tsx`, and Grist's "Open configuration" (or `w.openConfiguration()` from the widget's own button) opens the SDK's Settings view. Existing widgets get it with `pnpm exec create-grist-widget upgrade`, which rewrites `AGENTS.md`.
- 38f89bf: The first release of a widget made with GitHub's "Use this template" from the grist-widget-template repository now commits its renaming after its own repository to `main`, as it did for a copy of the template source: package.json's name, the README and CHANGELOG headings, the page titles and the demo page's title read the repository's name instead of `grist-widget-template`. The README's link to the template repository stays. That release is built before the rename and keeps the template's name; the next one carries the widget's. Existing widgets: a copy already released keeps the name it has; rename it in those files by hand if it still reads `grist-widget-template`.
- aae4e14: The public API loses three internals no widget needs: `entryProps` (`grist-widget-sdk/app`), and `resolveMappings` and `enrichEmulatorColumnMetadata` (`grist-widget-sdk/emulator`). Pass the entry module to `mountGristWidget(entry)` or `smokeTestWidget(entry)`, and read mappings with `w.mappings`. `useWidgetMetadata` is deprecated: `mountGristWidget()` already sets the page's title and meta tags from the declaration's `title` and `description`, so remove the call. It still works, and warns once in development. `create-grist-widget upgrade` lists each use of these four names by file and line, with what to do.

## 0.7.0

### Minor Changes

- abe3003: 0.7 removes the names 0.6 deprecated, and the page-wide connection. Before 1.0 a minor can break a widget; from 1.0 a name is deprecated for at least one minor first (the new [versioning policy](https://gristwidgets.com/docs/sdk/api/versioning)).
  
  - `useGrist()` needs `<GristWidgetProvider>`, and throws outside one. Inside Grist, `mountGristWidget()` renders the provider; in a test, pass the declaration, `renderWithGrist(<App />, { widget })`; a component that also runs outside Grist calls `useGristOptional()`, which returns `null` there.
  - `useGrist()` takes no options: declare them with `defineGristWidget()` and call `widget.useGrist()`.
  - `useGristSchema()` takes its schema options only: `requiredAccess`, `columns`, `allowSelectBy`, `hasCustomOptions` and `onEditOptions` go in `defineGristWidget()`. Its `isAvailable` is gone: read `useGrist().status`.
  - `useGristContext()` is gone: call `widget.useGrist()` or `useGrist()`.
  - `useGrist().isReady`, `isAvailable`, `fetchSelectedTable`, `fetchTable` and `fetchTableRows` are gone: `status === "ready"`, `status`, and `fetchRows()` (`{ columnar: true }` for columns).
  - The user-action builders (`gristAddRecordAction`, …) are only in `grist-widget-sdk/actions`.
  
  The types public signatures use are now exported from `grist-widget-sdk`: `GristApi`, `GristCellCheck` (what `checkGristCell` returns), `GristColumnExcludeContext`, `GristDecodedValue`, `GristEncodedError`, `GristEncodedAttachmentList`, `GristMinimalRecord`, `GristReplicaSelection`, `GristTableNewRecord`, `GristTableOpOptions`, `GristTableUpdateRecord`, `GristTableUpsertOptions`, `GristTableUpsertRecord`, `GristWidgetConfiguration` and `GristWidgetLinkingInfo`.
  
  Existing widgets run `pnpm exec create-grist-widget upgrade` after moving to this release: it rewrites the renamed names in `src/` and lists by file and line, test files included, what to change by hand (each `useGrist(options)`, each `useGristSchema()` given connection options, each `renderWithGrist(ui)` without `widget`). `pnpm typecheck` then shows anything left.
- d17a58c: `create-grist-widget protect` applies, with the owner's `gh` CLI, the repository settings "Use this template" doesn't copy: the rulesets the template now ships in `.github/rulesets/` (`main`: a pull request and the `check` status, no force push or deletion; `dev`: no force push or deletion; `tags`: no tag moved or deleted), private vulnerability reporting, and GitHub Pages from `gh-pages` when it is off. It only adds what is missing, leaves a ruleset of the same name as it is, refuses before the widget's first release, and `--dry-run` shows what it would change.
  
  The template's deploy workflow checks the rulesets on each release (`grist-widget-deploy check-protection`, with the workflow's read-only view of them; creating one takes an admin): a release without them warns in its summary, and the first release opens one issue, "Protect this repository", with the command. The check never fails a deploy.
  
  Existing widgets can run `pnpm exec create-grist-widget upgrade` after moving to this release (it adds `.github/rulesets/`), then `pnpm exec create-grist-widget protect --dry-run` and `protect`. A widget whose `main` and `dev` already have rulesets under other names keeps them; delete those after `protect` creates its own, or skip it.
- ef7710f: `create-grist-widget release <patch|minor|major>`, `pnpm release` in a widget: on `dev`, it bumps `package.json`'s version, writes the `CHANGELOG.md` entry from the pull requests `dev` has that `main` doesn't, and commits, then prints the push and the link to the `dev` → `main` pull request whose merge publishes ([Releasing a widget](https://gristwidgets.com/docs/cli/releasing)). It refuses off `dev`, with uncommitted changes, out of step with `origin/dev`, or with nothing to release. The template's Dependabot config now moves `grist-widget-sdk` and `create-grist-widget` in one pull request.
  
  Existing widgets can run `pnpm exec create-grist-widget upgrade` after moving to this release: it adds the `release` script, the Dependabot group and the updated `AGENTS.md`.

### Patch Changes

- e3e6d86: The template's README links to the release notes at their new place, `docs/operations/releasing.md` in the grist-widget-sdk repository: the maintainer pages left the docs site. Existing widgets need nothing.
- abc9df3: The template's deploy workflow says why its publish and cleanup jobs keep the checkout's credentials (they push the `gh-pages` branch), in the form zizmor, the GitHub Actions security linter, reads. Nothing changes in how a widget deploys.
  
  Existing widgets can run `pnpm exec create-grist-widget upgrade` after moving to this release to get the same comments; nothing else to do.

## 0.6.2

### Patch Changes

- aa85ea6: The template's tests run on jsdom 31 (was 30), which needs Node.js 22.22.2 or later on the 22 line, or 24.15 or later; `create-grist-widget` now asks for the same.
  
  Existing widgets can stay on jsdom 30. To move to 31, run `pnpm add -D jsdom@^31` once it is a day old; if tests then fail at startup with `flushCharacters is not a function`, run `pnpm dedupe` so that parse5 resolves to one 8.1 copy.
- 3bf0bfb: The template's routine dependencies move up a minor or patch: Vite 8.3.6, Tailwind CSS 4.3.5, lucide-react 1.70.
  
  Existing widgets get the same updates from their own Dependabot pull requests; nothing to do by hand.

## 0.6.1

### Patch Changes

- 71785f8: **Hardened workflows and commands.** The template's workflows pin every GitHub Action to a commit SHA (with the version in a comment, which Dependabot keeps up to date) instead of a movable tag, and the pull request check no longer leaves the repository token in `.git/config`. On Windows, where package managers start through a shell, the CLI now refuses to pass anything but a plain word (a package name, a flag) as an argument, and `upgrade` only looks up `minimumReleaseAgeExclude` entries that are npm package names.
  
  Existing widgets can run `pnpm exec create-grist-widget upgrade` (after updating `create-grist-widget`) to get the pinned workflows.

## 0.6.0

### Minor Changes

- a66b203: **`upgrade` rewrites the deprecated `grist-widget-sdk` names in a widget's code.** Once the template depends on `grist-widget-sdk` 0.6, `pnpm exec create-grist-widget upgrade` also migrates the widget's own files under `src/` (not the template's, not comments), where the replacement means the same:
  
  - `useGristContext()` → `useGrist()`;
  - `w.isReady` → `w.status === "ready"` (and `!w.isReady` → `w.status !== "ready"`);
  - `fetchTableRows(…)` → `fetchRows(…)`, `fetchSelectedTable()` → `fetchRows({ columnar: true })`, `fetchTable(id)` → `fetchRows(id, { columnar: true })`;
  - the user-action builders' imports → `grist-widget-sdk/actions`.
  
  What it can't rewrite safely (`isAvailable`, a destructured flag, a reader called with options) it lists by file and line. Every rewrite is idempotent, and only runs in a file that imports `grist-widget-sdk`. https://gristwidgets.com/docs/cli/upgrading#deprecated-sdk-names
  
  Existing widgets can run `upgrade` as usual after updating `create-grist-widget`, then `pnpm typecheck`.

### Patch Changes

- 04fcfe6: **One way to do each thing: `fetchRows()`, `grist-widget-sdk/actions`, and soft deprecations.**
  
  ```ts
  const rows = await w.fetchRows()                       // the section's rows, in its order
  const people = await w.fetchRows("People")             // any table's rows (full access)
  const columns = await w.fetchRows({ columnar: true })  // Grist's own column-oriented payload
  
  import { gristAddColumnAction } from "grist-widget-sdk/actions"
  ```
  
  - `useGrist().fetchRows(tableId?, options?)` replaces three readers. Without a table id it reads the widget's own section (filters and sort applied); with one, any table, in Grist's order (`order`, `columns` as before). Rows by default, `{ columnar: true }` for columns.
  - `grist-widget-sdk/actions` is the user actions' own entry point, with the bulk record builders (`gristBulkAddRecordAction`, `gristBulkUpdateRecordAction`, `gristBulkRemoveRecordAction`) the root entry never exported.
  - Deprecated, removed in 1.0: `useGristContext()` (use `widget.useGrist()` or `useGrist()`); `useGrist().isReady` and `isAvailable`, and `useGristSchema().isAvailable` (use `status`); `fetchSelectedTable`, `fetchTable` and `fetchTableRows` (use `fetchRows`); the nine user-action builders in the root entry (import them from `grist-widget-sdk/actions`). Each still works, is struck through in the editor (`@deprecated`), and warns once in development with what replaces it; a production build stays silent. https://gristwidgets.com/docs/sdk/api/deprecated lists them.
  - The examples (`create-grist-widget --example`) are declared with `defineGristWidget()` and use none of the deprecated names.
  
  Existing widgets keep working unchanged. To clear the warnings, replace each name as the deprecations page says.

## 0.5.0

### Minor Changes

- 734d307: **`pnpm dev` opens the widget in real Grist, in the browser, with no Docker.** The template ships its demo page (`public/demo/`, a document for its widget and the page that opens it in grist-static), and on the dev server `http://localhost:5173/demo/index.html` runs that Grist on the dev server's own widget: edits reload in place, writes land in the document. The SDK's local-dev page links to it (or says how to get it, `pnpm demo --save`, when the widget has no demo page yet). The scaffold puts the widget's title in the page.
  
  Existing widgets can do nothing: those with a demo page (`pnpm demo --save`) already get it on `pnpm dev` at `/demo/index.html`; the others get it once they run `pnpm demo --save` (Docker, once).
- d08727f: **The template declares the widget with `defineGristWidget()`, and nothing a widget customises lives in `src/main.tsx` any more.**
  
  - `src/app/App.tsx` exports `widget` (access, columns, title, description) and the widget, about 40 lines: a typed read, a typed write (`w.updateRecord({ Done: !Done })`), no generics, no hand-written row types (`grist-types.example.ts` is gone).
  - `src/main.tsx` is `mountGristWidget(entry, { dev })`, with `entry` the module `src/app/App.tsx`. It reads `widget` or `GRIST_OPTIONS`, and `Alerts`, `LocalDevPage` and `ReleasePage` when the widget exports them, so it is the same in every widget.
  - `src/app/App.test.tsx` uses `renderWithGrist(<App />, { widget, rows })`; the smoke test is `smokeTestWidget(entry)`, valid for a widget declared either way.
  - `upgrade` refuses to overwrite something of the widget's own: a `src/main.tsx` that is none of the ones the template has shipped (formatting aside), or a file at a path a newer template starts using. `upgrade --force` overwrites them anyway.
  - The manifest, `demo` and `demo --save` read the `widget` declaration (also from `src/app/widget.ts`), or `GRIST_OPTIONS` and `WIDGET_METADATA` as before.
  
  Existing widgets can run `pnpm exec create-grist-widget upgrade` (after updating `grist-widget-sdk` and `create-grist-widget` to 0.5.0): it rewrites `src/main.tsx` and keeps the widget working with its `GRIST_OPTIONS`. A widget that customised its `src/main.tsx` (its own `Alerts`, a provider) moves that into `src/app/App.tsx` first, as exports or inside `App`; `upgrade` says so. Switching to `defineGristWidget` is optional: see [Upgrading a widget](https://gristwidgets.com/docs/cli/upgrading#widgets-declared-with-grist_options).

### Patch Changes

- ca3f010: The template's README matches 0.4.0: `GristBoundary` shows a "Map your columns" screen until the required columns are mapped (it named the removed `canRender` capability), a mapped cell is its declared type or `null`, and it no longer says that no manifest is generated (every channel serves `grist-widget.json`). Existing widgets can do nothing: `README.md` is the widget's own, and `upgrade` leaves it as it is.

## 0.4.0

### Minor Changes

- a257767: `create-grist-widget demo --save` (`pnpm demo --save` in a widget) writes the widget's demo page into `public/demo/`: its `demo.grist` document, generated in the same Docker Grist as `pnpm demo`, and an `index.html` that opens it in Grist running in the browser from static files (grist-static, the pinned version gristwidgets.com serves). Vite copies `public/` into every build, so each deployed channel serves its own demo next to the widget (`…/latest/demo/`, `…/v1.2.0/demo/`, `…/dev/demo/`): the document holds a placeholder widget URL the page points at the build beside it. The widget's `grist-widget.json` gains `gristWidgetSdk.demo` when it has one, and the registry's "Try it" opens it.
  
  Existing widgets can run `pnpm demo --save` once they depend on this version, then commit `public/demo/`; nothing else changes.

### Patch Changes

- f4a467a: Routine dependency updates via Dependabot (PR #241). See the PR diff for the exact version bumps.

## 0.3.32

### Patch Changes

- 60620db: Every deployed widget now serves `grist-widget.json`, its Grist manifest, next to `index.html` on each channel (`/v<version>/`, `/latest/`, `/dev/`). The deploy workflow's build job writes it with the new `create-grist-widget manifest --base <path>`, from the widget's own `WIDGET_METADATA` and `GRIST_OPTIONS`. It is a Grist custom widget entry, the format of the widget list a self-hosted Grist reads through `GRIST_WIDGET_LIST_URL` (`name`, `widgetId`, `url`, `accessLevel`, `columns`, `description`, `authors`, `lastUpdatedAt`), plus a `gristWidgetSdk` key with the widget's version and license and the SDK and CLI versions it was built with. A `/dev/` build is marked `"published": false`. The awesome-grist-widgets registry reads it to show what each widget declares, without running its code.
  
  Existing widgets get it with their next `pnpm exec create-grist-widget upgrade`, which brings the new `deploy.yml`; the manifest appears with the next deploy.

## 0.3.31

### Patch Changes

- 68685db: New `create-grist-widget demo`, `pnpm demo` in a widget: the widget in a real Grist on your machine, with no account. It starts the widget's Vite dev server and a Grist from a pinned Docker image, creates a document from the widget's `GRIST_OPTIONS` (a typed column per declared column, sample rows, every column mapped, the access it requests), and prints the URL that opens it. Edits reload in place, Ctrl-C stops both, and the widget gets the plugin API from that Grist, so it works offline. Docker is needed for this command only. `--port <n>` moves Grist off port 8484.
  
  Existing widgets get the `demo` script with their next `pnpm exec create-grist-widget upgrade`, since the template's scripts are merged into `package.json`. Until then, `pnpm exec create-grist-widget demo` runs it.

## 0.3.30

### Patch Changes

- 9cf8367: `create-grist-widget upgrade` no longer rewrites `components.json`. It is shadcn's configuration, and a widget adds to it the registries `shadcn add` installs from (`"@kibo-ui": "https://www.kibo-ui.com/r/{name}.json"`, say). Since 0.3.28, `upgrade` replaced it with the template's copy, which has none, so `shadcn add @kibo-ui/...` stopped working. `components.json` now belongs to the widget, like `src/index.css`. The template's `AGENTS.md` and the Upgrading a widget page say so.
  
  Existing widgets that ran `upgrade` with 0.3.28 or 0.3.29 can check `git diff` on `components.json` in that upgrade's commit, and put back any `registries` entry it dropped. The next `upgrade` brings the corrected `AGENTS.md`.

## 0.3.29

### Patch Changes

- 85b34d4: The scaffold's docs now cover two routines. The README's one-time setup recommends branch rulesets, to set after the first release (which itself commits to `main` and resets `dev`): `main` requires a pull request and the `check` status from `ci.yml`, and blocks force pushes and deletion; `dev` blocks force pushes and deletion. `AGENTS.md` tells an agent that template updates arrive with Dependabot's `create-grist-widget` pull request, followed by `pnpm exec create-grist-widget upgrade` on `dev`.
  
  Existing widgets can:
  
  1. Add the rulesets: Settings → Rules → Rulesets, as above.
  2. Get the new `AGENTS.md` with their next `pnpm exec create-grist-widget upgrade`, since it is one of the template's files. `README.md` is the widget's own, so copy the ruleset section from the template's README if you want it there.

## 0.3.28

### Patch Changes

- a49367f: New `upgrade` command. Run inside a widget, on `dev`, `pnpm exec create-grist-widget upgrade` brings the template's files up to the template of the `create-grist-widget` version the widget depends on, so template changes no longer have to be applied by hand from these notes.
  
  - **The template's files** (listed on [Upgrading a widget](https://gristwidgets.com/docs/cli/upgrading#the-templates-files)) are rewritten, or added if missing.
  - **`tsconfig.app.json` and `tsconfig.node.json`**, if one extends nothing yet (it predates the compiler settings `grist-widget-sdk` ships), are switched to the template's, keeping the `types` the widget listed. Once they extend a base, they're left alone.
  - **Files earlier templates wrote** that the current one doesn't (`scripts/deploy.mjs`, the old landing-page and status-chip components…) are deleted, unless a file of the widget's still refers to one: then `upgrade` keeps it and says which file does.
  - **`package.json`**: the template's scripts replace the widget's of the same name. Each template dependency is added if missing, or raised where the widget's range allows older versions; nothing is lowered or removed. `createGristWidgetVersion` records the version.
  - **`pnpm-workspace.yaml`**: `minimumReleaseAgeExclude` entries for versions now old enough for pnpm's age check are removed. `upgrade` looks up their publish time on the npm registry and keeps an entry it can't check.
  - **The widget's own files are never touched**: `src/app/` (its smoke test included), `src/components/ui/`, `src/index.css`, `README.md`, `index.html` and everything the widget added.
  - It refuses to run outside a git repository, on `main`, with uncommitted changes, on a widget still in `src/App.tsx`, or on one already on a newer template.
  
  Existing widgets can use it on `dev`:
  
  1. Update `create-grist-widget` to this release or later: merge Dependabot's pull request, or `pnpm update create-grist-widget`. A widget scaffolded before it was a dependency adds it, `pnpm add -D create-grist-widget`. pnpm picks the newest version that is at least a day old; if this release is younger than that, wait a day rather than adding an age exception.
  2. If the widget is still in `src/App.tsx`, [move it into `src/app/`](https://gristwidgets.com/docs/cli/upgrading#widgets-scaffolded-before-srcapp), its tests with it, and commit.
  3. `pnpm exec create-grist-widget upgrade`, then `pnpm install`, `pnpm typecheck`, `pnpm lint` and `pnpm test`. Review `git diff`, commit, and check the `/dev/` preview before releasing.
- 239e793: A new scaffold keeps its widget in `src/app/`: `App.tsx`, its tests (the smoke test included) and `grist-types.example.ts` are there, and `src/main.tsx` imports `./app/App`. `src/app/` is the widget's own, and is where its other files go; the smoke test is the widget's to extend, say with a `vi.mock` for a browser API jsdom lacks. The files the template writes around it (`src/main.tsx`, the workflows, the build configuration) stay identical in every widget, so a template change no longer has to be merged into widget code. `tsconfig.app.json` and `tsconfig.node.json` are the widget's: their compiler settings come from `grist-widget-sdk`, and they keep the widget's own paths and types. The template's `AGENTS.md` and the [Upgrading a widget](https://gristwidgets.com/docs/cli/upgrading#the-templates-files) page list them.
  
  `create --example` and `use` write the example into `src/app/`, with the template's smoke test, and `use` replaces that folder whole. It refuses a project whose widget is still in `src/App.tsx`. On a repository copied with "Use this template", the deploy command's first release sets the title in `src/app/App.tsx`, or in `src/App.tsx` in a copy of an older template repository.
  
  Existing widgets keep working as they are. They can move on `dev` ([steps](https://gristwidgets.com/docs/cli/upgrading#widgets-scaffolded-before-srcapp)):
  
  1. `mkdir -p src/app && git mv src/App*.tsx src/app/`: `App.tsx`, and `App.test.tsx` and `App.smoke.test.tsx` if there are.
  2. In those files, turn imports of `./…` into `@/…`, except the tests' imports of `./App`.
  3. If `GRIST_OPTIONS` lives in a file of its own, re-export it from `src/app/App.tsx`.
  4. In `src/main.tsx`, import from `./app/App`.
  5. Run `pnpm typecheck`, `pnpm lint` and `pnpm test`, then commit.

## 0.3.27

### Patch Changes

- 7fd1119: The GitHub Pages deploy logic now ships in this package, as a `grist-widget-deploy` command, instead of being copied into every widget as `scripts/deploy.mjs`. Scaffolds depend on `create-grist-widget` at the version that made them, and `.github/workflows/deploy.yml` runs `node_modules/.bin/grist-widget-deploy plan|place|finalize|reset-branches|remove`. Deploy fixes now arrive as a Dependabot update, in a pull request of their own (`dependabot.yml` keeps `create-grist-widget` out of the routine group) and after the 7-day cooldown, instead of a file to copy by hand.
  
  The publish job still runs no dependency code next to its `contents: write` token: it installs with `--ignore-scripts` and calls the bin directly, at the version and integrity hash the lockfile pins. The command imports Node built-ins only, which a test enforces. A widget scaffolded on a CLI release day also gets pnpm's own `minimumReleaseAgeExclude` entry for that CLI version, as it already did for the SDK; it's moot once the version is a day old.
  
  Existing widgets can switch on `dev`:
  
  1. `pnpm add -D create-grist-widget`, and commit `package.json` and `pnpm-lock.yaml`. pnpm picks the newest version that is at least a day old, which has to be this release or later: if this release is younger than that, wait a day rather than adding an age exception.
  2. Copy the new workflow and Dependabot config from the template repository: `git fetch https://github.com/ArthurBlanchon/grist-widget-template main && git checkout FETCH_HEAD -- .github/workflows/deploy.yml .github/dependabot.yml`.
  3. `git rm scripts/deploy.mjs`.
  
  The next push to `dev` deploys with the new command; check that run before releasing.
- c5ea5c8: Scaffolded widgets now ship a smoke test, `src/App.smoke.test.tsx`: one call to the SDK's `smokeTestWidget()`, which mounts the widget inside an emulated Grist with every declared column mapped and checks it renders. `ci.yml` runs it on every pull request, so an SDK update that breaks the widget turns its Dependabot pull request red before the merge. The file stays when `create --example` or `use` swaps in an example. Running it on every example found two, `reads-demo` and `safe-parse`, that called full-access APIs while requesting only `read table` access; they now request `full`.
  
  Existing widgets can add the test on `dev`, once `grist-widget-sdk` is at this release or later: copy `src/App.smoke.test.tsx` from the template repository (`git fetch https://github.com/ArthurBlanchon/grist-widget-template main && git checkout FETCH_HEAD -- src/App.smoke.test.tsx`), then run `pnpm test`. A widget that already has a hand-written smoke test can replace it the same way, keeping any module mock it needs (a `vi.mock()` for a WebGL map library, for instance) at the top of the file.

## 0.3.26

### Patch Changes

- 7d7236d: Scaffolded widgets' `src/main.tsx` is now one call to `mountGristWidget()` from `grist-widget-sdk/app`, which renders what the template's own files did: the alerts above the widget inside Grist, and the local-dev and release pages outside it. Two changes come with it:
  
  - Inside Grist, widgets now follow **Grist's light/dark theme** instead of the OS setting, and the `d` shortcut only works outside Grist.
  - The release and local-dev pages show the widget's own name (they said "grist-widget-template"), and the local-dev page names the right CLI, `npx create-grist-widget list`.
  
  The template drops `src/components/grist-sdk-alerts.tsx`, `local-dev-notice.tsx` and `release-info.tsx`, and `src/lib/showcase-routing.ts` and `showcase-versions.ts`. `src/components/theme-provider.tsx` now re-exports the SDK's `useTheme()`.
  
  Existing widgets can switch on `dev`, once `grist-widget-sdk` is at this release or later:
  
  1. Replace `src/main.tsx` with:
  
     ```tsx
     import { mountGristWidget } from "grist-widget-sdk/app"
  
     import "./index.css"
     import App, { GRIST_OPTIONS } from "./App.tsx"
  
     mountGristWidget({ App, options: GRIST_OPTIONS, dev: import.meta.env.DEV })
     ```
  
     If your `main.tsx` did more, keep it: wrap `App` in your own providers in a small component and pass that, pass a `React.lazy()` component to load the widget only inside Grist, or pass your alert component as `Alerts`.
  2. Delete `src/components/grist-sdk-alerts.tsx`, `local-dev-notice.tsx`, `release-info.tsx`, `src/lib/showcase-routing.ts` and `src/lib/showcase-versions.ts`, plus `TemplateLanding` or `ScaffoldFooter` files if an older scaffold left them.
  3. Replace `src/components/theme-provider.tsx` with `export { useTheme } from "grist-widget-sdk/app"`, so components that import `useTheme` from it keep working.
  4. Run `pnpm typecheck` and `pnpm test` to confirm nothing else used the removed files.

## 0.3.25

### Patch Changes

- bbcca4d: Scaffolded widgets' `tsconfig.app.json` and `tsconfig.node.json` now extend the TypeScript settings that `grist-widget-sdk` ships (`grist-widget-sdk/tsconfig/app.json` and `/tsconfig/node.json`), so compiler-setting changes arrive with SDK updates instead of a hand edit in each widget. Each file keeps only what is specific to the widget: `tsBuildInfoFile`, `paths`, `include` and `types`, plus `noEmit`, which is repeated so that a missing base fails the typecheck without writing `.js` files next to the sources. The resolved settings are unchanged.
  
  Existing widgets can do the same on `dev`, once `grist-widget-sdk` is at a version that ships the base (this release or later) and TypeScript is 5.8 or later: copy both files from the template repository (`git fetch https://github.com/ArthurBlanchon/grist-widget-template main && git checkout FETCH_HEAD -- tsconfig.app.json tsconfig.node.json`), then add back any compiler option of your own; an option set in the widget's file overrides the base. `pnpm typecheck` confirms the result.

## 0.3.24

### Patch Changes

- 1ffe855: New widgets are now installed with pnpm, whichever package manager runs the CLI. Since 0.3.23 the first commit includes the lockfile, but `npm create grist-widget` runs the CLI under npm, so that lockfile was a `package-lock.json`. The widget's workflows install with pnpm and never read it, so CI and deploys still resolved dependencies afresh, and npm skipped the 24-hour release-age check that `pnpm-workspace.yaml` sets for pnpm. The first commit now holds `pnpm-lock.yaml` however the CLI is run. Without pnpm installed, the CLI installs nothing and says how to get it; `--pm <name>` still installs with another package manager.
  
  Existing widgets scaffolded with `npm create grist-widget` (a committed `package-lock.json`, no `pnpm-lock.yaml`) can switch on `dev`: run `git rm package-lock.json`, then `pnpm install`, and commit `pnpm-lock.yaml`. If pnpm adds a `minimumReleaseAgeExclude` entry (only for a version less than a day old), commit it too; otherwise wait a day.

## 0.3.23

### Patch Changes

- 6a3288b: New widgets are now locked from their first commit. `create` and `init` install dependencies **before** making the first commit, so `pnpm-lock.yaml` is in it: versions are pinned with their integrity hashes, pnpm freezes the install in CI by itself, and Dependabot updates the lockfile. Before, the CLI committed first and installed after, so a widget had no lockfile unless its author committed one later, and every CI and deploy run resolved dependencies afresh. `--no-install` still works as before, with no lockfile.
  
  pnpm 11 won't install a version published less than 24 hours ago. A widget scaffolded on the day of an SDK release therefore also gets one `minimumReleaseAgeExclude` entry in `pnpm-workspace.yaml`, written by pnpm, for that SDK version only. The CLI explains it when it happens, and the entry stays in the commit: without it, every later install would reject the lockfile until the version is a day old.
  
  Existing widgets can do the same on `dev`: run `pnpm install`, then commit `pnpm-lock.yaml`. If pnpm adds a `minimumReleaseAgeExclude` entry (only for a version less than a day old), commit it too; otherwise wait a day.
- f0ca7a0: Scaffolded widgets' deploy workflow (`.github/workflows/deploy.yml`) now builds and publishes in two jobs. `build` installs and builds with a read-only token, then hands `dist/` over as an artifact. `publish` holds `contents: write` but installs nothing: it only runs `scripts/deploy.mjs`, which uses Node built-ins only. Before, `pnpm install` and the Vite build ran in the same job as a token that could push to the repo and rewrite `gh-pages`, the build served inside Grist documents, so a compromised dependency could have done the same. Event values also reach the shell through `env:` instead of `${{ }}` inside `run:`. What gets deployed, and where, is unchanged.
  
  Existing widgets can take the new workflow together with the deploy script it calls, on `dev`, from the template repository: `git fetch https://github.com/ArthurBlanchon/grist-widget-template main && git checkout FETCH_HEAD -- .github/workflows/deploy.yml scripts/deploy.mjs`. Copy both: an older `deploy.mjs` may not support every subcommand the workflow uses.
- c87f20c: Scaffolded widgets no longer render `GristStatusChip`, the connection-status pill pinned over the widget: it covered the widget's own content, and it only repeated what is already shown when it matters. Until Grist is connected, or when the connection is lost or fails, `GristBoundary` replaces the widget with a connecting / unavailable / error screen (with a retry button on errors); once the widget is showing, `GristSdkAlerts` reports what needs attention. The template drops `src/components/grist-status-chip.tsx` and `src/lib/grist-handshake-status.ts`, which only the chip used.
  
  Existing widgets can do the same: delete those two files, then remove the `GristStatusChip` import and the `<GristStatusChip />` element wherever the widget renders it (the template put it in `src/main.tsx`, just inside `<GristWidgetProvider>`). `pnpm typecheck` then confirms nothing else referenced them.
- c474216: A widget's README now states its install URL. On the widget's first release, `scripts/deploy.mjs` writes its GitHub Pages `/latest/` URL into a marked block at the top of `README.md` (it's in the same commit as the rest of the first-release reset). That makes the widget eligible for the [awesome-grist-widgets](https://github.com/ArthurBlanchon/awesome-grist-widgets) registry, which only lists widgets whose own repo documents the URL. A custom Pages domain isn't detected, so edit the line if the widget uses one.
  
  Existing widgets can add the block by hand, under the README's first paragraph:
  
  ```md
  <!-- install-url:start -->
  **Install URL**, to paste into a Grist custom widget's URL field: <https://OWNER.github.io/REPO/latest/>
  <!-- install-url:end -->
  ```

## 0.3.22

### Patch Changes

- 8f2015e: Scaffolded widgets' `.github/dependabot.yml` no longer proposes TypeScript 7. `typescript-eslint` doesn't support it yet, so every such pull request failed `pnpm lint` in the new `ci.yml` (seen on the template repository's first Dependabot run). Existing widgets that copied the file can re-copy it from the template repository, or add under the `npm` entry: `ignore: [{ dependency-name: "typescript", versions: [">=7"] }]`.

## 0.3.21

### Patch Changes

- 1d0d1ad: Scaffolded widgets now keep themselves current. A new `.github/dependabot.yml` opens weekly pull requests against `dev` for the widget's npm dependencies and its workflows' GitHub Actions: minor and patch bumps grouped into one PR, `grist-widget-sdk` updates in a PR of their own, and only versions at least a week old. A new `.github/workflows/ci.yml` runs `pnpm lint`, `pnpm test` and `pnpm build` on every pull request; until now a widget's pull requests had no checks at all, since `deploy.yml` only builds, and only after a push. A new docs page, [Upgrading a widget](https://gristwidgets.com/docs/cli/upgrading), covers the update loop and how to pick up template changes.
  
  Existing widgets can copy both files from the template repository, on `dev`: `git fetch https://github.com/ArthurBlanchon/grist-widget-template main && git checkout FETCH_HEAD -- .github/dependabot.yml .github/workflows/ci.yml`. Run `pnpm lint`, `pnpm test` and `pnpm build` once first, since the new checks run all three.

## 0.3.19

### Patch Changes

- 42b41fe: Scaffolded widgets now use TypeScript 6 and vitest 5. Their `tsconfig.json` / `tsconfig.app.json` drop `"baseUrl": "."`, which TypeScript 6 deprecates (error TS5101): `paths` already resolves relative to the tsconfig, so `@/…` imports and shadcn's alias resolution are unchanged. Existing widgets moving to TypeScript 6 can delete that line the same way.

## 0.3.18

### Patch Changes

- 2baf211: Scaffolded widgets' deploy workflow (`.github/workflows/deploy.yml`) now uses `actions/checkout` v7, `actions/setup-node` v7 and `pnpm/action-setup` v6 — the v4s ran on GitHub's deprecated Node 20 action runtime. Existing widgets can copy those three `uses:` lines (and `package-manager-cache: false` under `setup-node`) from a fresh scaffold. The CLI's `engines` now declares Node `^22.22.0 || >=24.15.0`, the range a scaffolded widget actually needs to run its tests (jsdom 30); it still said `>=18`.

## 0.3.17

### Patch Changes

- f7d9e54: Routine dependency updates via Dependabot (PR #172). See the PR diff for the exact version bumps.

## 0.3.16

### Patch Changes

- 91c1ca6: Scaffolded widgets now ship with vite 8, @vitejs/plugin-react 6, eslint 10 (+ @eslint/js 10, globals 17), jsdom 30, @testing-library/jest-dom 7, @types/node 26 and the latest React 19.3, radix-ui, lucide-react, shadcn and typescript-eslint minors. Running a scaffolded widget's tests now needs Node.js 22.22+ or 24.15+ (jsdom 30's engine range).

## 0.3.15

### Patch Changes

- 80b2ed1: Routine dependency updates via Dependabot (PR #141). See the PR diff for the exact version bumps.

## 0.3.14

### Patch Changes

- ed810fd: Scaffolded widgets now get a real favicon instead of the default Vite logo, and no longer carry an unused `react.svg` asset.

## 0.3.13

### Patch Changes

- d367363: Fixed two doc links in the scaffolded template's README and the CLI package's own README that pointed at pages moved during a docs restructure (`getting-started` → `/docs/sdk` and `/docs/quickstart`, `testing` → `/docs/emulator/testing`).

## 0.3.12

### Patch Changes

- a253bc7: Fixed two doc links in the scaffolded template's README and the CLI package's own README that pointed at pages moved during a docs restructure (`getting-started` → `/docs/sdk` and `/docs/quickstart`, `testing` → `/docs/emulator/testing`).

## 0.3.11

### Patch Changes

- 0f63fb3: The scaffolded template no longer ships ~326 lines of dead onboarding UI (`TemplateLanding`, `ScaffoldFooter`) that every real widget repo inherited and had to find and manually delete. Opened outside Grist, `pnpm dev` now renders a minimal `LocalDevNotice` — states plainly that a local dev server proves nothing about real Grist behavior, and points at the actual verification loop (push to `dev`, open `/dev/` in a real Grist document). Any deployed build (root, `/latest/`, `/dev/`, `/v<version>/`) renders `ReleaseInfo` (renamed from `ChannelNotice`) — unchanged behavior, except each version chip now shows its publish date on hover and the now-target-less "back to hub" link is gone.

  No breaking changes: the widget contract (three exports from `src/App.tsx`, wired by `src/main.tsx`) and the deploy pipeline are unchanged.

## 0.3.10

### Patch Changes

- ba0b25f: Fixed `pnpm test` failing outright ("No test files found", exit 1) in any scaffold that ends up with zero test files — which is every `create --example <id>`, `init --example <id>`, and `use <id>` today, since none of the SDK's example widgets ship their own `WidgetApp.test.tsx` yet and swapping one in correctly removes the template's own test (which would otherwise assert against content that's no longer there). The template's `vitest` config now sets `passWithNoTests: true`, so a scaffold with no tests reports green (0 tests) instead of failing. Found live testing the real published `create-grist-widget@0.3.9`.

## 0.3.9

### Patch Changes

- 31dfc9b: Fixed the root cause of `create-grist-widget@0.3.8`'s failed npm publish: this package's own build step (run by `prepack` on every `npm publish`, and by `pnpm --filter create-grist-widget build`) now generates the widget examples manifest itself if it isn't already present, instead of throwing and requiring a separate `pnpm build:widgets-manifest` step to have been run first by whoever's building it. This had already caused two CI failures before hitting the real release pipeline; it can no longer recur for this package regardless of what invokes its build.

  No behavior change for consumers — `list`/`use`/`create --example` are unaffected either way.

## 0.3.8

### Patch Changes

- eec20b5: `create-grist-widget` is now a four-verb engine, all fully offline:
  - `create <name> [--example <id>]` — the existing scaffold command, now also able to start from any of the SDK's example widgets instead of the blank template. Bare `npm create grist-widget <name>` still works exactly as before.
  - `init [--example <id>]` — scaffolds into the **current** directory instead of a new one, for an already-cloned or agent-initialized repo. Fixes the CLI previously refusing any non-empty target directory.
  - `use <example-id>` — swaps the current project's widget for a different example, gated on a clean git working tree so the swap is always a single reviewable, revertible diff.
  - `list [--json]` — prints the available starting examples.

  `create` also gained `--help`/`--version`, an interactive prompt (name + starting example) when run with no arguments, and automatic dependency installation after scaffolding (detecting the invoking package manager; opt out with `--no-install`).

  Every example, and the logic that composes one onto the template, now ships embedded in the published package — nothing beyond the initial `pnpm/npm/yarn install` is ever fetched over the network.

  Also: a scaffolded repo's bundled deploy pipeline now fails loudly, instead of silently publishing nothing, when a push to `main` would be a no-op release because `package.json`'s version wasn't bumped since the previous commit.

  No breaking changes: the default `create <name>` scaffold, its file layout, and the bundled deploy pipeline's two-channel model are all unchanged.

## 0.3.7

### Patch Changes

- 2d2bfca: A repo created via GitHub's "Use this template" button (rather than `npm create grist-widget`) now gets fully personalized on its first genuine release, with no manual steps: `scripts/deploy.mjs`'s existing first-release guard now also rewrites the same four placeholder-identity spots the CLI's own scaffold rename touches — `package.json`'s `name`, `README.md`'s heading, `index.html`'s `<title>`, and `App.tsx`'s `WIDGET_METADATA.title` — alongside its existing version reset and stray-branch cleanup. A CLI-scaffolded repo is unaffected: the rename only ever touches files that still carry the template's own placeholder text.

  No breaking changes: the deploy pipeline's two-channel model and `gh-pages` layout are unchanged.

## 0.3.6

### Patch Changes

- ab2e162: The scaffolded widget is no longer a debug dump. `src/App.tsx` now ships with `GRIST_OPTIONS.columns` declared (`title`, `done`) and a small editable form that reads and writes the selected row via `w.mappedRecord`/`w.mapBack`/`w.table.update` — the smallest real starting point instead of a placeholder. It also now ships a real `App.test.tsx` (using `renderWithGrist` + `presets` from `grist-widget-sdk/emulator/testing`), a `test` script, and the `vitest`/`jsdom`/`@testing-library/*` devDependencies it needs — `pnpm test` works in every new scaffold.

  No breaking changes: the widget contract (three exports from `src/App.tsx`, wired by `src/main.tsx`) is unchanged.

## 0.3.5

### Patch Changes

- 3cd425c: Every scaffolded widget now ships an `AGENTS.md` (the widget contract, the operating rules, the one-time GitHub Pages settings, and the "merging without a version bump publishes nothing" footgun) and a `CLAUDE.md` that imports it. Neither existed before — an agent opening a fresh scaffold had no repo-specific guidance at all.

  No runtime behavior changes.

## 0.3.4

### Patch Changes

- 64db3c3: Fixed a dead `grist-widgets.com` link in the scaffolded template's `README.md` (repointed at the live `gristwidgets.com` docs site), and moved `shadcn` from a runtime `dependency` to a `devDependency` in the template — it's a CLI used to add UI components, never imported by application code, and it was shipping in every scaffolded widget's production dependency tree.

  No runtime behavior changes.

## 0.3.3

### Patch Changes

- bb1f20a: Point package metadata and documentation links at the live docs site.

  Both packages' `homepage` fields pointed at `grist-widgets.com`, a domain with
  no DNS record, so the Homepage link on both npm pages was dead. They now point
  at `https://gristwidgets.com`.

  The README links that resolved into `apps/docs/` — a directory that has been
  removed from the repo — now point at the equivalent pages on the docs site, so
  they keep working for anyone reading the package on npm. The same fix applies
  to the template README that ships inside every scaffolded widget.

  No runtime behavior changes.

## 0.3.2

### Patch Changes

- def69ab: Update the embedded template's README: the "Live preview inside the monorepo" section describing a `/template/` showcase deploy inside `grist-widget-sdk` itself has been removed, since that pipeline (`deploy-template-showcase.yml`) no longer exists — the template's live preview now lives only on the external `grist-widget-template` reference repo via `template-canary.yml`. No functional change to the scaffolded widget itself, only to the shipped README's "Live preview" section.

## 0.3.1

### Patch Changes

- d51fb38: Fix a fresh scaffold potentially inheriting the wrong starting `version`. `build-template.mjs` now force-sets the embedded template's `package.json` `version` to `0.0.1` at build time, regardless of what `templates/grist-widget-template-vite/package.json` says in the source repo — that file's own version had drifted to `0.0.2` as a side effect of Changesets bumping every workspace package with a `workspace:^` dependency on `grist-widget-sdk`, private or not. (That source is now excluded from version bumps entirely via `.changeset/config.json`'s `ignore`, so this is belt-and-suspenders against any other future drift.) A fresh `npm create grist-widget` scaffold's own `version` is meant to start at `0.0.1` unconditionally — it's the widget author's version to own from that point on, unrelated to this repo's release cadence.

## 0.2.25

### Patch Changes

- e78360f: "Use this template" now publishes a clean `v0.0.1` + `/latest/` + root the moment the repo is created, instead of publishing nothing until the first real release. Reverts the earlier ref-created-push skip (which left a fresh copy with no usable widget URL, only a landing page): a repo's first genuine release always resolves to `v0.0.1` regardless of the inherited `package.json` version, and the first-release reset step now also rewrites `package.json`'s version back to `0.0.1` in the repo so the _next_ release bumps cleanly to `0.0.2` rather than the inherited canary number. Removes the now-unused `--created`/`cleanup-foreign`/`place-root` subcommands; the broadened foreign-content cleanup (root/`latest/`, not just `v<version>/` dirs) is kept via the normal release path.

## 0.2.24

### Patch Changes

- 35deecd: Fix a fresh "Use this template" copy's repo-root URL 404ing until its first real release. The ref-created-push skip (previous release) stopped publishing anything on repo creation, which also removed the initial deploy that used to place the showcase-hub landing page at the site root. The ref-created push now still builds (with a repo-root base) and places the landing hub at root via a new `place-root` subcommand — without creating a `v<version>/` or `latest/`, so the first-release version override is still preserved and `/latest/`/`/v<version>/` correctly stay absent until a real release exists.

## 0.2.23

### Patch Changes

- 9a3b7f2: Fix a fresh "Use this template" copy rendering root/`latest/` blank until its real first release. The ref-created-push skip (previous release) never ran the deploy pipeline's foreign-content cleanup, since that used to only happen as a side effect of an actual release build. The cleanup is now broadened to clear every foreign top-level entry (not just `v<version>/` dirs) and runs standalone via a new `cleanup-foreign` subcommand on the skipped ref-created push. Also tightened the skip condition itself: gating on `github.event.created` alone would wrongly skip a CLI scaffold's own genuine first release too (its first `git push -u origin main` also creates that ref); it now additionally requires the push be authored by GitHub's web-flow bot, unique to server-side template generation.

## 0.2.22

### Patch Changes

- d995f96: Fix the bundled deploy workflow publishing a widget's real first release under an inherited placeholder version instead of `v0.0.1`. GitHub's "Use this template" fires the workflow once on repo creation, before any real work happens; that run is now recognized (the push that created the `main` ref) and skipped entirely, so it no longer spends the first-release version override.

## 0.2.21

### Patch Changes

- bdb3a52: The bundled dev-channel self-reload snippet now runs its first freshness check immediately on page load instead of waiting a full 5-second poll interval. Found live: a plain (non-cache-busted) request for `/dev/` can hit a stale CDN-cached `index.html` referencing JS assets a newer deploy already replaced, producing a blank/black screen — that screen now clears in well under a second (as soon as the fetch to `version.json` resolves) instead of up to ~5s.

## 0.2.20

### Patch Changes

- 133dfae: On a repo's first genuine release, `templates/grist-widget-template-vite`'s bundled deploy workflow now also prunes every branch except `main`, `dev`, and `gh-pages`, and force-resets `dev` to match `main`'s current tip — establishing the schema every widget should start from (`main == dev`, `gh-pages` managed by CI only) regardless of whether the repo came from `npm create grist-widget` (already true trivially) or GitHub's "Use this template" (may have inherited a stray branch, or a `dev` full of the source template's own unrelated preview history). Gated on the same first-release signal as the existing version-reset and foreign-content cleanup — runs once, permanently a no-op afterward.

## 0.2.19

### Patch Changes

- 8bbf2a8: A repo's first genuine release now always resolves to `v0.0.1`, regardless of whatever version is checked into `package.json` — found live: a repo copied via GitHub's "Use this template" inherited `0.2.18` from the source template repo's own `main` branch (itself a canary-verification scaffold that had been promoted there), instead of starting fresh. `templates/grist-widget-template-vite/scripts/deploy.mjs`'s `plan()` now ignores `package.json`'s `version` for a repo's first release only; once a genuine release exists, normal versioning resumes. Also, every scaffold (via the CLI or inherited through a template copy) now records which `create-grist-widget` version produced it in a new `createGristWidgetVersion` package.json field — purely informational, shown in a small footer ("Scaffolded from `create-grist-widget@X.Y.Z`") on the landing page and channel pages, never read by the deploy pipeline's own version logic.

## 0.2.18

### Patch Changes

- e07f8db: The bundled template's landing page now leads with a **Quickstart**: copy [`grist-widget-template`](https://github.com/arthurblanchon/grist-widget-template) via GitHub's "Use this template" button with "Include all branches" checked — live-verified to bring `gh-pages`/Pages fully configured with the `/dev/` and `/latest/` URLs already live, no manual Settings step. The CLI-based flow (`npm create grist-widget`) moves to a "Prefer the CLI?" section below it. Also adds a warning pointing at the Claude, Codex, and Cursor GitHub App install pages in case an AI coding agent can't see the newly copied repo.

## 0.2.17

### Patch Changes

- 5e5d56e: The bundled `scripts/deploy.mjs` now clears every foreign `v<version>/` directory before placing a repo's _first_ genuine release — but only when that repo has never genuinely published before (its `repo`-filtered `versions.json` is empty), so there's no ambiguity between "inherited noise" and "this repo's own history." This makes GitHub's "Use this template" → "Include all branches" (a legitimate way to get `gh-pages`/Pages already configured, no manual Settings step) safe to use: the copied template's own past releases get cleared automatically on your first real push to `main`, leaving just your `v0.0.1` + `latest` (+ `dev`).

## 0.2.16

### Patch Changes

- 0c884af: Fix the bundled `scripts/deploy.mjs`'s release "already-published" check and `versions.json` builder to verify a `v<version>/` directory was genuinely built by _this_ repo's own pipeline (matching `repo` in `showcase-meta.json`), not just that the path exists. A `gh-pages` branch manually seeded from another repo's export — or one inherited via GitHub's "Use this template" button along with copied `gh-pages` content — could otherwise permanently squat on a version path: the release step would silently skip it forever (reporting success while doing nothing), and its `publishedAt`/`version` could leak into the widget's own version index. Foreign content is now correctly treated as unpublished and safely rebuilt over.

## 0.2.14

### Patch Changes

- b0382a8: Fixed the showcase hub/channel-notice version index and its "dev"/preview links always pointing at the grist-widget-sdk monorepo's own showcase instead of the scaffolded widget's own site — found live on a real scaffold's landing page. `src/lib/showcase-versions.ts`'s `versionsUrl`/`devUrl`/`versionUrl` are now derived from the current deploy's own URL (via `parseShowcasePath`'s `hubPath`), not a hardcoded absolute URL. The bundled `deploy.mjs` now also generates the widget's own `versions.json` on every release (mirroring the monorepo showcase's `template-showcase.mjs`), which the standalone pipeline never did before. `scripts/smoke/template-deploy.sh` asserts both.

## 0.2.13

### Patch Changes

- 29fd012: Fixed the bundled deploy workflow's very first step failing on a real scaffolded widget's first deploy: `Error: Dependencies lock file is not found`. The CLI's auto-commit runs before anyone's first `pnpm install`, so a freshly scaffolded repo never has a committed `pnpm-lock.yaml` unless the user commits again — nothing prompts them to. `actions/setup-node`'s `cache: pnpm` and `pnpm install --frozen-lockfile` both hard-require one to exist; removed both, so the workflow installs fresh every run regardless of whether a lockfile was ever committed. `scripts/smoke/create-widget.sh` now asserts the bundled `deploy.yml` never reintroduces either.
- 29fd012: Fixed the bundled deploy workflow never placing a build at a scaffolded widget's own site root (`https://owner.github.io/repo/`), so it 404'd instead of showing the template's built-in showcase hub. `deploy.mjs`'s release step now also copies the release build to the site root, in addition to `v<version>/` and `latest/` — mirroring the monorepo's own `scripts/deploy/template-showcase.mjs`, which already did this for `/template/`. `scripts/smoke/template-deploy.sh` now asserts the root `index.html` is placed.
- 29fd012: Two showcase fixups found live on `template-widget`'s first real deploy:
  - Docs/warnings: the manual "enable GitHub Pages" step (template README, the CLI's own README, the showcase hub's onboarding instructions, `deploy.yml`'s header comment, and the `run-grist-widget-template-deploy` skill) now explicitly warns against pointing Pages at `main` instead of `gh-pages` — doing so serves the raw unbuilt source (a blank page with a `/src/main.tsx` 404) even though the deploy workflow itself reports success.
  - Removed the cosmetic, looping "Grist connected" demo chip from the showcase hub page (`TemplateLanding`) — it never reflected a real connection there and was more confusing than informative. The real, live status chip shown while actually embedded in Grist is unchanged.

## 0.2.12

### Patch Changes

- 4630d15: Reverted the scaffolded template's hub hero back to "Build a Grist custom widget in minutes". Replaced the "Using Claude Code?" box's collapsible "prefer to run it yourself?" fallback with a proper "Manual setup" tab alongside it, now an explicit step-by-step: scaffold and try it locally (`npm create grist-widget my-widget && cd my-widget && pnpm install && pnpm dev`), create the GitHub repo, push `main`/`dev`, then enable GitHub Pages. Also added a small, centered demo status chip at the top of the hub page — a cosmetic, looping cycle through the same visual states a real widget's `GristStatusChip` shows (connecting / retrying / connected), since the hub page itself never actually connects to Grist.

## 0.2.11

### Patch Changes

- a5e7533: Reworded the scaffolded template's hub hero from "Build a Grist custom widget in minutes" to "Build your own Grist custom widget".
- a5e7533: Polished the scaffolded template's "Using Claude Code?" onboarding box: the "Create a new repository" button now sits right after step 1 instead of at the bottom; the "Claude GitHub App" link opens in a new tab; and step 3 now includes an explicit, copyable prompt for pasting directly into a Claude Code session (points to https://www.npmjs.com/package/create-grist-widget and explains why the CLI needs a fresh subdirectory rather than scaffolding in place). The raw git commands moved into a collapsible "prefer to run it yourself?" section.

## 0.2.10

### Patch Changes

- 93ea7a3: The scaffolded template's hub and channel showcase pages now have distinct heroes instead of sharing the same headline. The channel notice shows chips to jump directly to any other released version or the dev channel. When actually embedded in Grist, a small pill now shows live handshake status (connecting, retrying with a countdown, connected) using `useGristHandshakeContext()` from `grist-widget-sdk/advanced` in its own `<GristHandshakeProvider>` — safe to coexist with `<GristWidgetProvider>`, purely observational.

## 0.2.9

### Patch Changes

- 24c472d: The scaffolded template now shows a minimal notice (which build this is, a link back to the template's own hub page, and a copy-this-URL helper for Grist's custom widget field) when a specific `/latest/`, `/dev/`, or `/v<version>/` build is opened outside Grist, instead of the full onboarding content — that now lives on a separate hub page shown for any URL without a recognized channel suffix. Chosen purely by URL shape at runtime (`src/lib/showcase-routing.ts`), no router involved. The landing page also now links to the `/dev/` channel, which it previously never mentioned.

## 0.2.8

### Patch Changes

- 069dcc0: Documents the monorepo's own `dev/template-showcase` live-preview branch in the scaffolded template's README ("Live preview inside the monorepo" section) — no functional change for scaffolded widgets, just an internal-development note that ships along with the rest of the README.

## 0.2.7

### Patch Changes

- 80b4cd0: Fixed the scaffolded template's landing page (`src/components/template-landing.tsx`) fetching `versions.json` and linking release previews at the wrong path — the monorepo's own template showcase moved from `gh-pages` root to `/template/` (a GitHub Pages project site needs the repo name in every absolute path; deploying to root produced a blank page). Both hardcoded URLs now point at `https://arthurblanchon.github.io/grist-widget-sdk/template/...`.

## 0.2.6

### Patch Changes

- b7db3ca: The scaffolded template now shows a "Grist isn't loaded here" landing page (`src/components/template-landing.tsx`) whenever it's opened outside a Grist iframe, instead of getting stuck on the SDK's "Connecting to Grist" placeholder forever. It walks through the Claude Code / `npm create grist-widget` onboarding flow and, when deployed, lists every released template version. Detected via `window.self === window.top` in `src/main.tsx`; the normal widget tree still mounts unchanged when actually embedded in Grist.

## 0.2.5

### Patch Changes

- 7b6e6ca: Show the immutable `/v<version>/` URL alongside `/latest/` in the "Using Claude Code?" section — it was only mentioning `/latest/`, even though the deploy pipeline (and the scaffolded template's own README) always publishes both.

## 0.2.4

### Patch Changes

- a9c0e4c: The CLI now initializes git itself: the scaffold is committed directly on `main` (the branch the deploy workflow releases from) with a `dev` branch ready alongside it, instead of leaving `git init`/`git commit`/branch setup to whoever runs next. Found via a live Claude Code test that committed the scaffold to its own working branch instead of `main` — since the deploy workflow only ever releases from `main`, that silently never deployed. Degrades gracefully (still initializes `main`, just without a commit) if no git identity is configured. Also corrects the README's Actions-permissions claim: it's a fallback fix for a permissions error, not a required first step — most repos don't need it.
- a9c0e4c: Make the recommended workflow explicit in both the scaffolded template's README and this package's own README: always develop on `dev`, and release by bumping `package.json`'s version and merging a PR from `dev` into `main`. Calls out clearly that merging without a version bump publishes nothing — the release build is idempotent and silently skips when the version already has a published directory.

## 0.2.3

### Patch Changes

- 60a5847: Fix two gaps found via a live scaffold + deploy test: the scaffolded project had no `.gitignore` (npm always strips a literal `.gitignore` from published packages, regardless of the `files` field — it now ships as `_gitignore` and is renamed back at scaffold time) and no `packageManager` field (the bundled deploy workflow's `pnpm/action-setup` step failed on a fresh repo's first CI run with "No pnpm version is specified" — now stamped from the monorepo's own pin at build time).

## 0.2.2

### Patch Changes

- 1539998: Bundle a two-channel GitHub Pages deploy workflow into the embedded template (`templates/grist-widget-template-vite/scripts/deploy.mjs` + `.github/workflows/deploy.yml`). A newly scaffolded widget now ships working release (`/v<version>/` + `/latest/`) and dev (`/dev/`, self-reload) channels out of the box, with no manual CI setup.
