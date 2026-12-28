# `pnpm preview`

A catalog widget's preview while it is worked on, rebuilt from its source on
each save: in a document of a real Grist (`--target grist`), or in its demo
document (its last release's, from `widgets-dist`), in grist-static. Never a
proof: a release is checked in a real Grist (`pnpm e2e:grist`, ADR 0002).

```sh
pnpm preview <widget> [--target <name>] [the target's options]
pnpm preview:shots [url]   # light and dark, laptop and phone; also a page of a Grist document
```

## How it fits

- **The core** (`preview.mjs`, `previewSite`) knows no platform. It makes
  `.preview/<widget>/` a folder of static files: the demo page, the demo
  document, and the widget built into `widget/` (watched: about 0.4 s a
  rebuild; a failed build changes nothing). `widget/build.json` names
  each build, and a small script makes the open widget reload when it
  changes.
- **A target** (`targets/<name>.mjs`) shows that folder somewhere. It
  exports `run(argv)` and calls `previewSite(slug, options)`: `out` (its
  own folder, so targets run side by side), `gristStatic` (where the page
  loads grist-static from), `watch`, `reload`, `vite` (build options
  added), `onBuild({ out, build, title })`.

## The targets

| Target | What it does |
| --- | --- |
| `local` (the default) | Serves the folder at `http://127.0.0.1:4173/`, grist-static included. |
| `grist` | Writes each build in a document of a real Grist, wherever the widget is on a page; every open tab shows it, 2 to 4 s after the save on a hosted Grist. |
| `static` | Keeps the folder for any host; `--publish "<command>"` runs after each build, `{dir}` standing for the folder; `--once` builds once. |
| `claude-artifact` | One claude.ai artifact for every widget, fed through its database, built apart (`.preview/claude-artifact/`) with its code and assets inlined; the workflow is the `widget-preview` skill. |

`grist` takes `--doc <the document's URL>`, by default `GRIST_PREVIEW_DOC`,
and `--once` to build once. The key is `GRIST_API_KEY`, of an owner of the
document; without one, the requests go with none, for an environment whose
proxy adds it (`preview:shots` signs in that way only). The widget has to be
on a page already, from its address. From the first build the document holds
it, as if someone had saved it there: its mapping, its settings and its access
stay. It needs Grist 1.7.22 or later. Use a document made for previews, as its
history is cut to the last ten actions. A widget without `saved:` in its
`SPEC.md` needs another target.

A new platform is a new file in `targets/`; nothing in the core changes.
Often `static --publish` is enough: the host's own CLI, with its own
credentials, as the command.
