// pnpm preview <widget> --target static [--once] [--publish "<command>"]
//
// The preview as a folder of static files, .preview/<widget>/, for any
// host: its demo page loads grist-static from gristwidgets.com, and the
// open widget reloads itself when the folder's widget/build.json changes.
// Rebuilt on each save; with --publish, the command runs after each build,
// "{dir}" standing for the folder (one run at a time, the latest build
// last). For example, with a host's own CLI and credentials:
//   --publish "wrangler pages deploy {dir} --project-name my-previews"
//   --publish "rsync -a --delete {dir}/ host:/srv/preview/"

import { spawn } from "node:child_process"
import { parseArgs } from "node:util"

import { previewSite } from "../preview.mjs"

export async function run(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { once: { type: "boolean", default: false }, publish: { type: "string" } },
  })
  let wanted = null
  let running = false
  const publish = async (dir) => {
    wanted = dir
    if (running) return
    running = true
    while (wanted) {
      const target = wanted
      wanted = null
      const started = Date.now()
      const code = await new Promise((done) => {
        const child = spawn(values.publish.replaceAll("{dir}", JSON.stringify(target)), { shell: true, stdio: "inherit" })
        child.on("close", done)
      })
      console.log(code === 0 ? `published in ${((Date.now() - started) / 1000).toFixed(1)} s` : `publish failed (exit ${code})`)
    }
    running = false
  }
  const { out } = await previewSite(positionals[0], {
    watch: !values.once,
    onBuild: ({ out }) => (values.publish ? publish(out) : undefined),
  })
  console.log(`${positionals[0]}: ${out}` + (values.once ? "" : "  (rebuilt on each save; Ctrl-C stops)"))
}
