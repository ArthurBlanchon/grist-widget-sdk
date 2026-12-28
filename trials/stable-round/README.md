# The "stable" round

The long trials of the Kanban, the Gantt and the Chart builder, as they were
run before 0.19.0: about 30 minutes, then 5 of timed reloads. Kept on this
branch, not on `main`: whether they earn a place there is not decided. They
were run from another folder, and not again since they were moved here.

What it tries: each widget from its address and saved in the document, in
Grist 1.7.23 and 1.7.10; updates and returns; documents of older releases; a
difficult table, line by line; a mouse, a finger and the keyboard in Chromium,
Firefox and WebKit; the reloads.

1. The SDK built, `docker` running, and three browsers served by Playwright on
   `ws://127.0.0.1:9777/` (see `lib.mjs`). `rel/`: `widgets-dist` unpacked at
   `818cb244`, for the older releases.
2. `node site.mjs` (what a publication serves, and a next version of it), then
   `sh up.sh new` (the site on 8632 to 8634, Grist 1.7.23 on 8631 and 1.7.10
   on 8641, empty).
3. `sh round.sh > round.log`: everything, four parts at a time, then the
   reloads alone. `sh round.sh <part…>` runs some again (`part.sh` names them);
   `sh gantt.sh`, the Gantt alone.
4. `node verdict.mjs`: what isn't right, beside `ref/`. `node beside.mjs` and
   `node shows.mjs`: a log, or what a document shows, beside the last round.
5. `sh down.sh`: its containers and its server, nothing else.

One pass at a time in a document: two at once say "WRITTEN" for each other.
