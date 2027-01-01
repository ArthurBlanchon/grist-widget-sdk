# Changelog

What changed in each version, for the people using the widget. Newest first.

## 0.20.0 (2027-01-01)

### Minor Changes

- 1ce6ca8: Chart builder: with full access, a Choice column can be the measure, "Minimum of" or "Maximum of": the vertical axis then names the column's choices, in their order. For a widget made with `create-grist-widget`: `ChartView` takes the `ticks` its numbers' axis names.
- 136f6c8: Chart builder: the measure that charts every mapped number at once is named after them ("Days, Budget and Load") instead of "All numbers", and stays in the menu to come back to. The settings also say where the series, the measure, the small charts and the horizontal axis start for everyone; your own picks in the menus stay yours.
- bb70f73: Chart builder: a menu beside the title picks the chart's format for yourself, and a new format, "Pivot table", writes the chart's numbers in a table: a row for each series, a column for each category. For a widget made with `create-grist-widget`: `ChartView` takes the kind `"table"`.
- 7d0444b: Chart builder: with full access, the menus above the chart offer every column of the table, numbers as measures and the others as series or categories. The chart never asks for it by itself: its settings say how to give it in Grist's panel, and the chart keeps working on its mapped columns without it.
- 4c6eef0: Chart builder: menus above the chart pick the series and the number charted, with its calculation (worded "Group Y [series] / [measure]" in this release). Map the columns to split by as **Series** in Grist's panel, then pick one: the chart shows one number, a series for each of that column's values. The calculation adds minimum and maximum to the sum, the average and the count. Each is the person's own choice, kept in their browser.
- 99e23da: Chart builder: "Group Y [series] / [measure]" and "Group X [categories]" above the chart. The measure joins the calculation and the number in one menu ("Count", "Sum of Budget", "Average of Budget"…), and the categories can be any column mapped as Label or Series. They are your own choices, kept in your browser.
- de7dcfc: Chart builder: a new format, "Scatter": points by two measures, the one of "Group Y" up and one picked after "Group X" across. A point for each value of the series, or for each row without one. For a widget made with `create-grist-widget`: `chart-view` exports `ScatterView`, `series` exports `totalOf` and `roundDomain`.
- 5827fb4: Chart builder: "Group X" now starts with a menu that splits the chart into small charts, one for each value of a column, side by side with the same scale and one legend; its second menu is the horizontal axis. For a widget made with `create-grist-widget`: `ChartView` takes a `domain` and `legend={false}`, and `series` exports `sharedDomain`.

### Patch Changes

- 0b81cf6: Chart builder: the grid of small charts fills its rows evenly: four charts are two and two, six are three and three, never a row of three over a row of one.
- f9d9494: The widgets share one header. The chart has the same as the Gantt chart and the Kanban board: its title on the left, the Image button and the settings on the right, no longer over the chart's bottom right corner. The Gantt chart and the board have a button there that adds a row ("Add to" and the table's name on the Gantt chart, "New card" on the board): it opens the row's form on a new row, the card's in the first open column. A new widget's components hold `WidgetHeader` and `NewButton` in `components/grist/shell`, and `<WidgetFrame newRow="New order">` draws the button. Nothing to do in an existing widget.
- 600afc1: Chart builder: categories, series and small charts follow their column's own order: dates by day, numbers by size, a Choice column's choices as Grist lists them. A text keeps the rows' order. For a widget made with `create-grist-widget`: `groupRows`, `buildData` and `seriesBy` take the column's `choices` as a last argument.
- 5c71b92: The chart has the search and the filters of the Kanban board and the Gantt chart, in its header: type a text to chart only the categories that hold it, or choose "Filter by" to keep some categories, or a period when they are dates. With full access, the section's other choice, reference and date columns filter too. They are your own, kept in your browser: nobody else's chart changes. For a widget made with `create-grist-widget`: `components/grist/find` also exports `noFind`, for a page that keeps a find with `useRemembered` itself.
- 35e1476: A widget no longer shows an empty table for an instant when its page opens. A real Grist answers a widget before its table has loaded, with no row, then with the rows: `records` and `mappedRecords` now stay `null` through that first answer, for up to a second, so a widget shows its rows at once (a table that has none shows as empty a second later). The Kanban board and the Gantt chart show a skeleton meanwhile, and the chart draws nothing instead of "Nothing to chart yet". A test of an empty table has to wait for that second: `findByText(…, {}, { timeout: 3000 })`, Testing Library's default being one.
- 7e57cdd: The "Image" button of the Kanban board, the Gantt chart and the Chart builder is now a camera icon that opens a dialog: it shows the slide's image as it will be saved, lets you change its title, the line beside it and whether the date shows, then download it or copy it. The Gantt chart's dialog also chooses where the tasks' names go (beside the rows, after the bars or in the bars) and whether each bar shows its first and last day. A new widget's `SlideButton` (`components/grist/slide`) does the same; a widget made earlier gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to do.
- 6fd74e7: The Kanban board, the Gantt chart and the Chart builder have an "Image" button: it makes what the widget shows into a 16:9 image (PNG) for one slide, with a title and the day, to download or to copy and paste in a presentation. The board gives its open columns with their counts and cards, the Gantt its tasks' days, the chart its series and legend; what one slide can't hold is counted ("+ 12 more"), never cut. A new widget's components hold `SlideButton` and `SlideMore` in `components/grist/slide`; a widget made earlier gets them with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to do.
- d831089: The image dialog of the Kanban board, the Gantt chart and the Chart builder now shows the slide itself, to scale: a change of its title or of a setting shows at once, and the image is made only when you download or copy it. A new switch adds a legend of the colours: the statuses of the Gantt chart's bars, and the Color choices of the Kanban board's cards. A new widget's `SlideButton` (`components/grist/slide`) does the same, with `SlideLegend` for the legend; a widget made earlier gets them with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to do.
- 5b1ade8: A widget waits with a skeleton, the grey shapes of what comes, instead of "Loading…" or a first draft of its content. The Kanban board no longer draws its cards twice when its page opens: once from the rows alone (columns in the rows' order, default colours, raw dates), then with the table's columns read; it now waits for them. `<WidgetSkeleton shape="rows" | "board" | "chart" />` is in `components/grist/shell`, and the frame (`components/grist/frame`) uses it. A widget made earlier gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`.

## 0.19.1 (2026-12-28)

No changes in this release.

## 0.19.0 (2026-12-28)

### Patch Changes

- 2e759cb: One long name under a chart, "Ressources humaines", goes on two lines. It slanted all the others, and took a quarter of the chart's height. Names still slant where even two lines aren't enough, in a narrow panel for example.
- a647e8c: A series has its column's own name, "Dépensé" where it read "Depense", and its numbers their column's format: `18 400 €`, `12 %`, in the legend, the tooltip and the axis. The chart notes both when it keeps the columns it proposes, or is saved in your document. For a chart you already have, once it runs this version: give it full access in Grist's panel, then click "Save in the document" or "Return to its address", whichever its settings end with. Do the same after you rename or format a column. Nothing is noted of a column that an access rule can hide from someone, nor of any while the document publishes a form: others could read it. Do the same after adding either: until the next save, the ids of the table and the column, the label and the number format stay readable, never the values.
- 14743a1: While the chart proposes its columns, a column renamed in Grist, or given another type, is no longer refused.
- bb758fb: A widget that has just been saved in the document says so once, for 8 seconds. It said so at every opening for a minute, on each of its copies, and until a click: the notice hid the bottom of the widget, a chart's legend for example.

## 0.18.0 (2026-12-27)

### Patch Changes

- d75f818: The type of chart and its total are chosen in the settings: the gear at the bottom right of the chart, or "Open configuration" in Grist's panel. The buttons above the chart are gone, and what you had chosen stays. An average or a count is now said after each series' name.
- d75f818: A chart that you add proposes its columns. It finds numbers in your table, and what to group them by, and shows the chart they make, with your own rows. If one is wrong, pick another in its list: the chart follows. "Use these columns" asks for full access, in Grist's panel, to keep them: the widget writes once, then only reads its table again. If you refuse, choose the same columns in that panel. A chart that already has its columns doesn't change.
- d75f818: From Grist 1.7.22 on, the same write saves the chart in your document, and the chart says so. One Undo right after takes back the columns and the save, a second one the access. The chart works without our site, and keeps its version until someone installs a newer one; a dot on its gear says when one changes something in it. Its settings return it to its address. A chart installed before, or whose columns you chose in Grist's panel, stays at its address: to save it, give it full access for a moment, then click "Save in the document" in its settings. [More](https://gristwidgets.com/docs/use#saved-in-your-document).
- d75f818: Click a bar, a slice or a point to show its rows alone in the other views of the page: in Grist's panel, choose the chart in each view's "Select by". The same click again, or Escape, brings every row back; the arrow keys and Enter do it too. A chart of a summary table can't.
- d75f818: A cell that holds no number (hidden from you, in error, a text) no longer counts as 0: a line above the chart says how many the totals leave out. A category without any number has no total, and a line shows where numbers are missing, however long it is.
- d75f818: Two clients of the same name are two bars, "Dupont" and "Dupont (2)": their amounts were added up. By a column of files, a category is a number of files ("2 files"), no longer the files' internal numbers. A date and time counts on the day that its column shows.
- d75f818: A pie can be read: its five largest slices and "Other", each with its name and its number in the legend, and the sum of the negative totals, which a pie can't draw, under them. On every chart, names no longer overlap, numbers have their separators, and a stack puts its negative numbers under the axis.
- 0f4ac2a: The widget takes your Grist's colours, font and corners, and your organisation's style (from Grist 1.7.22), with no white page first. With a mouse, it is as compact as Grist's panels. A document can have its own theme for this site's widgets: paste it under "Theme", in the Kanban board's settings for example.
- d75f818: The widget's settings open from its gear too. Each can go back to its default, says why it refuses a value, and keeps what you type when you click elsewhere. They end with "Report a problem".
- d75f818: A message at the top no longer pushes the widget's bottom out of view.

## 0.5.2 (2026-12-25)

- Its parts are 4 px further apart, the spacing every widget of the catalog now has. Nothing else changes.

## 0.5.1 (2026-12-23)

- Nothing changes on screen.
- An older version's own address now opens the newest one, at `v0`: the site no longer serves the versions it replaced, nor their faults. A document set to `v0` or `latest` sees no difference. To stay on one version, host a copy: https://gristwidgets.com/docs/use/organisations/.

## 0.5.0 (2026-12-23)

- Asks only to read the table, no longer for full access to the document. Where you already gave it full access, nothing changes.
- Without full access, a series is named after its column's ID in Grist, not its label: `Net_revenue` reads "Net revenue", and an accent or a symbol of the label is missing. To show the labels, give the widget full access in its settings in Grist.
- The series are five distinct colours (blue, orange, teal, violet, magenta), in the light theme and in the dark one. Before, they were five greys.
- About 113 KB less to download when the widget opens: the copy of Grist's own code it ships is lighter.

## 0.4.0 (2026-12-22)

- The messages around the widget (alerts, the column mapping's notices, the settings' "Back to widget") are in French too when your browser prefers French.
- The page shown when a pinned version's address is opened outside Grist now says such a version never gets a fix, and which address to use instead.
- Updated libraries, Recharts 3.11 (which draws the charts) among them: no change in how it works.

## 0.3.5 (2026-12-11)

- Updated libraries (icons, styles, the build): no change in how it works.

## 0.3.4 (2026-11-28)

- Built with the latest version of grist-widget-sdk: nothing changes on screen.

## 0.3.3 (2026-11-26)

- A list label that holds the choice "L" (a size, say) keeps it: `L, M` was drawn as `M`.

## 0.3.2 (2026-11-21)

- No more linking alert ("Widget linking") in a section that follows no other, or that no section follows: the widget works either way.

## 0.3.1 (2026-11-21)

- The widget loads again: Grist started serving its plugin script as a development build that this widget's security policy refuses, which left every copy on "The Grist plugin did not load". The widget now ships its own copy of Grist's plugin script, a fixed version without that problem, and runs no script from anywhere else.
- Built with Recharts 3.10: the charts look the same.

## 0.3.0 (2026-11-16)

- "Report a problem": when a change fails to save, or if the widget ever stops working, a link opens this widget's bug form, filled in with its name and version. Nothing is sent from your document: you write what you choose.
- If the widget stops working, it says so, with a button to reload it, instead of showing an empty panel.

## 0.2.0 (2026-11-16)

- Grouped by a column of many values, the chart stays readable and quick with thousands of rows, and every row still counts:
  - dates, numbers, and line, area or combined charts: past 120 points, neighbours are put together, in order, under "first – last";
  - other categories (a customer, a project): past 30, the chart shows the 29 largest, losses as much as gains, and the others as one "Other".

## 0.1.1 (2026-11-15)

- The widget's page carries a Content Security Policy: only its own code and Grist's plugin API run in it, which keeps a document's content from running anything there.
- Its options now carry their version, so a later version can change how it keeps them without losing yours.

## 0.1.0 (2026-11-15)

First release. Bar, line, area, pie, radar or combined charts of a table, grouped by a column, in the theme's colours.
