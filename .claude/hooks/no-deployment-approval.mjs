#!/usr/bin/env node
// ADR 0027, decision 8, and ADR 0031: an agent never approves, rejects or
// cancels a deployment waiting on an environment's reviewer (the
// publication's, `widgets-dist`'s, `npm`'s): that approval is the
// maintainer's, and agents act through their account, so GitHub can't tell
// the two apart. Nor does an agent launch a release or a publication
// (release.yml, publish.yml): the maintainer does (ADR 0034), and the
// workflows' own guard fails a run anyone else launches. A PreToolUse hook
// (.claude/settings.json): it refuses a tool call that would review a
// deployment or launch those workflows through GitHub's REST API or gh,
// and lets reading them through. It guards against accidents only: a request built
// in a variable, a browser with the maintainer's login, or a session that
// doesn't load this repository's settings goes past it. Node's built-ins.

import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

/** The REST paths that review a deployment: approve or reject one waiting, or answer a custom protection rule. */
const REVIEWS = /pending_deployments|deployment_protection_rule/

/** The workflows only the maintainer launches. */
const RELEASES = /\b(release|publish)\.ya?ml\b/i

/** Whether a shell command writes to such a path: `gh api` with a method or fields, curl or wget with one or a body. */
function writes(command) {
  if (/\bgh\s+api\b/.test(command)) {
    const method = /(?:^|\s)(?:-X|--method)(?:\s+|=)['"]?([A-Za-z]+)/.exec(command)?.[1]
    if (method) return method.toUpperCase() !== "GET"
    // gh api sends a POST once a field or an input is given.
    return /(?:^|\s)(?:-[fF]|--field|--raw-field|--input)(?:\s|=)/.test(command)
  }
  if (/\b(curl|wget|http|xh|httpie)\b/.test(command)) {
    const method = /(?:^|\s)(?:-X|--request|--method)(?:\s+|=)['"]?([A-Za-z]+)/.exec(command)?.[1]
    if (method) return method.toUpperCase() !== "GET"
    return /(?:^|\s)(?:-d|--data[\w-]*|--json|-F|--form|--post-data|--post-file)(?:\s|=)/.test(command)
  }
  // Another program that makes a request (node, python, a script reaching
  // the API): it names the path, so refuse. Reading files that name it
  // (grep, cat) is fine.
  return /api\.github\.com|\bfetch\s*\(|\brequests\.|\burllib\b|\bhttps?\.request\b|\boctokit\b/i.test(command)
}

/**
 * Why a tool call is refused, or null. `input` is the hook's JSON:
 * `{ tool_name, tool_input }`.
 */
export function refusal(input) {
  const tool = String(input?.tool_name ?? "")
  const args = input?.tool_input ?? {}
  const why =
    "An agent never approves, rejects or cancels a deployment waiting on an environment's reviewer: the maintainer does, in GitHub (AGENTS.md; ADR 0027, decision 8). Tell them it waits, and stop there."
  const launch =
    "An agent never launches release.yml or publish.yml: the maintainer does, at the commit the release review read (AGENTS.md; ADR 0034). Give them the command, and stop there."
  if (tool === "Bash") {
    const command = String(args.command ?? "")
    if (REVIEWS.test(command) && writes(command)) return why
    // Where a command starts, so a file written with that text in it (a doc, a heredoc) goes through.
    if (/(?:^|[;&|]|\$\()\s*gh\s+workflow\s+run\s+['"]?(release|publish)(\.ya?ml)?\b/i.test(command)) return launch
    if (/\/dispatches\b/.test(command) && RELEASES.test(command) && writes(command)) return launch
    // Cancelling a run cancels the deployment it waits on.
    if (/\bgh\s+run\s+cancel\b/.test(command) || /\bactions\/runs\/[^\s/'"]+\/(force-)?cancel\b/.test(command)) return why
    return null
  }
  if (tool.startsWith("mcp__")) {
    const text = JSON.stringify(args)
    if (REVIEWS.test(text) || /cancel.*run/i.test(tool)) return why
    if (/dispatch|run_trigger|trigger_workflow/i.test(tool + text) && RELEASES.test(text)) return launch
  }
  return null
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let input = null
  try {
    input = JSON.parse(readFileSync(0, "utf8"))
  } catch {
    process.exit(0)
  }
  const why = refusal(input)
  if (why) {
    process.stderr.write(`${why}\n`)
    process.exit(2)
  }
}
