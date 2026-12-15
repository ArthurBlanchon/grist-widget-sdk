# `pnpm preview`

A catalog widget's preview while its look is worked on: the widget in its
demo document (its last release's, from `widgets-dist`), in grist-static,
rebuilt from its source on each save. Never a proof: a release is checked
in a real Grist (`pnpm e2e:grist`, ADR 0002).

```sh
pnpm preview <widget> [--target <name>] [the target's options]
pnpm preview:shots [url]   # light and dark, laptop and phone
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
| `static` | Keeps the folder for any host; `--publish "<command>"` runs after each build, `{dir}` standing for the folder; `--once` builds once. |
| `claude-artifact` | One claude.ai artifact for every widget, fed through its database, built apart (`.preview/claude-artifact/`) with its code and assets inlined; the workflow is the `widget-preview` skill. |

A new platform is a new file in `targets/`; nothing in the core changes.
Often `static --publish` is enough: the host's own CLI, with its own
credentials, as the command.
