# Your first widget (/docs/quickstart)

The scaffold is a working widget: it lists the rows of a Grist table and
opens each in a form. This page publishes it, then turns the list into a
board and releases that. You need Node 22.22.2 or later (or 24.15 or later),
[pnpm](https://pnpm.io/installation), git with your name and email set
(`git config --global user.name` and `user.email`: the scaffold commits
with them), and a GitHub account. Docker is optional, for one step.

## 1. Scaffold it [#1-scaffold-it]

```bash
npm create grist-widget my-widget
cd my-widget
pnpm dev
```

The command writes the widget, installs its dependencies with pnpm, and
commits it on `main`, with a `dev` branch next to it.

Open `http://localhost:5173/demo/index.html`: Grist itself, running in
your browser, with a document and the widget in it. Your data stays in
the browser; the page loads Grist from the network. Stop the server
(Ctrl-C) when you're done looking.

## 2. Publish the first version [#2-publish-the-first-version]

Create an empty, public GitHub repository named `my-widget`, then push
`main`:

```bash
git remote add origin https://github.com/<you>/my-widget.git
git push -u origin main
```

That push runs the widget's deploy workflow, which publishes version
`0.0.1`: it creates the `gh-pages` branch, commits the widget's install
URL to the README on `main`, and sets `dev` to `main`. Point GitHub Pages
at it once: **Settings → Pages → Deploy from a branch → `gh-pages`,
`/ (root)`**. If the workflow failed to push, allow it (**Settings →
Actions → General → Read and write permissions**) and run it again.

Once the workflow is green, bring both branches up to date and work on
`dev` from now on:

```bash
git pull
git switch dev
git pull origin dev
git push -u origin dev
```

## 3. Read the widget [#3-read-the-widget]

The widget is `src/app/App.tsx`:

- **`widget`**, its declaration, says what it asks Grist for.
  `requiredAccess` is `"full"`: the widget writes, and its page reads the
  columns' types and choices. It declares no
  column: it reads the ones its section shows, by their id. A widget for
  other people's tables [declares its columns](/docs/sdk/guide/column-mapping),
  and each person maps theirs to them.
- **`settings`** are what a person can change in the widget: here, compact
  rows, and which fields its form has, in which order.
- **`App`** is one `<WidgetFrame>`, the page every widget has. It does the
  header, the settings, the form, saving, what Grist refuses, a colleague's
  change, a document open read-only and both themes.
- **`List`** is the widget's **heart**, the part you write. It gets the rows
  and what it can do with them: `text()` writes a cell as Grist does,
  `open()` opens a row in its form. All it gets is listed under the imports
  of `src/components/grist/frame.tsx`.

## 4. Write its heart [#4-write-its-heart]

`SPEC.md` is the widget's contract: what it does, written before the code
does it. Start there. Its `## Acceptance criteria` get one more:

```md
- **AC-3** Given a task dropped in another column, its status is that column's.
```

Then put this in `src/app/App.tsx`: the same widget, with a board for a
heart.

```tsx no-check
import { useRef, useState } from "react"

import { defineGristWidget } from "grist-widget-sdk"
import { PlusIcon } from "lucide-react"

import { WidgetFrame, type Heart, type Row } from "@/components/grist/frame"
import { RecordSheet } from "@/components/grist/record-sheet"
import { defineSettings, formFields, onOff } from "@/components/grist/settings"
import { settingsView } from "@/components/grist/settings-view"
import { Button } from "@/components/ui/button"

export const widget = defineGristWidget({
  title: "My Widget",
  description: "The tasks, a column for each status.",
  requiredAccess: "full",
})
export const settings = defineSettings({
  hours: onOff({ label: "Show the hours", default: true }),
  form: formFields(),
})
export const Settings = settingsView(settings)

export default function App() {
  return (
    <WidgetFrame
      title={widget.metadata.title}
      settings={settings}
      form={RecordSheet}
      heart={Board}
    />
  )
}

function Board({
  rows,
  columns,
  text,
  style,
  options,
  open,
  add,
  write,
  readOnly,
}: Heart<typeof settings.all>) {
  const choices = (columns.get("Status")?.widgetOptions?.choices as string[] | undefined) ?? []
  // A task without a status, or with one that isn't a choice, has a column too: none disappears.
  const statuses = [...new Set([...choices, ...rows.map((row) => text(row, "Status"))])]
  const [shown, setShown] = useState(50)
  // As it was when the drag began: a colleague's change since is never written over.
  const dragged = useRef<Row | null>(null)
  return (
    <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto">
      {statuses.map((status) => {
        const tasks = rows.filter((row) => text(row, "Status") === status)
        return (
          <section
            key={status}
            aria-label={status || "No status"}
            className="flex w-56 shrink-0 flex-col gap-2 rounded-lg bg-muted/50 p-2"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault()
              const row = dragged.current
              if (row && choices.includes(status)) void write(row, { Status: status })
            }}
          >
            <h2 style={style(status, "Status")} className="self-start rounded px-1.5 font-medium">
              {status || "No status"}
            </h2>
            <div className="flex flex-col gap-2 overflow-y-auto">
              {tasks.slice(0, shown).map((row) => (
                // Without a mouse, the form it opens changes the status.
                <button
                  key={row.id}
                  draggable={!readOnly}
                  onDragStart={(event) => {
                    dragged.current = row
                    // Without data, no phone starts a drag.
                    event.dataTransfer.setData("text/plain", text(row, "Title"))
                  }}
                  onDragEnd={() => (dragged.current = null)}
                  onClick={() => open(row)}
                  className="flex justify-between gap-2 rounded-lg border bg-card p-2 text-left hover:bg-muted"
                >
                  <span>{text(row, "Title") || "Untitled"}</span>
                  {options.hours ? (
                    <span className="text-muted-foreground">{text(row, "Hours")}</span>
                  ) : null}
                </button>
              ))}
              {tasks.length > shown ? (
                <Button variant="outline" size="sm" onClick={() => setShown(shown + 50)}>
                  Show more
                </Button>
              ) : null}
            </div>
            {readOnly || !choices.includes(status) ? null : (
              <Button variant="ghost" size="sm" onClick={() => add({ Status: status })}>
                <PlusIcon /> Add
              </Button>
            )}
          </section>
        )
      })}
    </div>
  )
}
```

Run `pnpm dev` and open `http://localhost:5173/demo/index.html`: the
document's tasks are on the board. Drag one, open one, add one, and look at
the settings. Your changes to the code show at once.

## 5. Test it [#5-test-it]

`src/app/App.test.tsx` runs the widget against an emulated Grist, on the
tables of `src/app/document.ts`. Add a test next to the ones already there,
named for the criterion it proves:

```tsx no-check
it("AC-3 moves a dropped task to its new status", async () => {
  const { emulator } = setup()
  const task = await screen.findByText("Buy milk")
  const dataTransfer = { setData: () => {} }
  fireEvent.dragStart(task, { dataTransfer })
  fireEvent.drop(screen.getByRole("region", { name: "Done" }), { dataTransfer })
  await waitFor(() =>
    expect(emulator.state.tables.get("Tasks")!.rows[0]).toMatchObject({ Status: "Done" })
  )
})
```

```bash
pnpm test
pnpm spec
```

`pnpm spec` checks that `SPEC.md`, the tests and the declaration still
agree: every criterion has its test, and the title, the access and the
columns are the ones declared ([`spec`](/docs/cli#spec--the-widgets-contract-checked)). The pull request's
checks run both.

## 6. See it in your own Grist [#6-see-it-in-your-own-grist]

Commit the change on `dev` and push it:

```bash
git add -A
git commit -m "Show the tasks on a board"
git push
```

The workflow serves `dev` at `https://<you>.github.io/my-widget/dev/`. In
a Grist document, add a **Custom widget** section to a table that has
`Title`, `Status` and `Hours` columns, and paste that URL. A column with
another name isn't lost: the widget asks which one to use instead. Each push
to `dev` reloads it there.

## 7. Release it [#7-release-it]

Once it works on `/dev/`:

```bash
pnpm release minor
```

That raises the version to `0.1.0` and writes the changelog entry, on a
branch with its pull request into `dev`. Merge it, then open the pull
request from `dev` into `main` (the command prints its link), and merge
that one once its checks are green. The workflow publishes
`…/my-widget/v0.1.0/`, which never changes, and moves
`…/my-widget/latest/` to it: paste one of those into the documents that
use the widget.

## 8. Protect the repository [#8-protect-the-repository]

Any time after the first version is out (the workflow opened an issue to
remind you):

```bash
pnpm exec create-grist-widget protect
```

It needs the GitHub CLI (`gh auth login` first) and admin rights on the
repository. From then on, `main` changes only through a pull request with
green checks, neither branch can be force-pushed or deleted, and release
tags can't be moved.

## Next [#next]

- [The catalog's components](/docs/cli#the-catalogs-components): what a
  heart can use, and a chart for a heart.
- [Declare and map columns](/docs/sdk/guide/column-mapping): types,
  optional columns, several columns under one name.
- [Test a widget](/docs/emulator/testing): rows, writes, options and
  errors in tests.
- [Releasing a widget](/docs/cli/releasing) and
  [the CLI](/docs/cli): every command.