---
"create-grist-widget": minor
---

`create-grist-widget upgrade` lists, by file and line, each name that this release of `grist-widget-sdk` removes, and what takes its place. 0.13.4's doesn't: begin with `pnpm exec create-grist-widget update`, which installs a release once it is 7 days old and runs its `upgrade`. This release changes how a widget reads a cell and writes a record: read [its notes](https://github.com/ArthurBlanchon/grist-widget-sdk/blob/main/packages/core/CHANGELOG.md) first.
