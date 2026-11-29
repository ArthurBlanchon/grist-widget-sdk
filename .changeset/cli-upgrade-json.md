---
"create-grist-widget": minor
---

`create-grist-widget upgrade --json` prints its report as one line of JSON. The line holds the files written and deleted, the `package.json` changes, the age exceptions, the codemods, the tsconfigs switched and those it couldn't read (`tsconfigsUnreadable`), the SDK names left to change by hand (`sdkNamesLeft`), and the usual printout as `text`. A refusal prints `{ "status": "refused", "reason", "message" }` and exits 1. A failure prints `{ "status": "failed", "message" }`, with the stack on stderr, and also exits 1. Without `--json`, the printout is the same as before.

`create-grist-widget update` now runs the new release's `upgrade --json`, and takes the pull request's "left to change by hand" list from `sdkNamesLeft` and `tsconfigsUnreadable` rather than from the printed text. Each entry is kept to one line. Output that is neither the JSON line nor an older printout stops the update, instead of reporting nothing left. A release whose `upgrade` predates `--json` ignores the flag and prints its text, and `update` reads that text as before.

Existing widgets have nothing to do: both commands come with `create-grist-widget` itself.
