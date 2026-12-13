#!/usr/bin/env node
// ADR 0027, decision 8, and ADR 0031: an agent never approves, rejects or
// cancels a deployment waiting on an environment's reviewer (the
// publication's, `widgets-dist`'s, `npm`'s): that approval is the
// maintainer's. Nor does an agent launch a release or a publication
// (release.yml, publish.yml), or change who may (the MAINTAINER variable):
// the maintainer does (ADR 0034). Agents act as their own identity, not the
// maintainer's (maintainer-setup.md), so the workflows' guard and the
// environments' reviewer already refuse them; this hook keeps an agent
// from trying. A PreToolUse hook
// (.claude/settings.json): it refuses a tool call that would review a
// deployment or launch those workflows through GitHub's REST API or gh,
// and lets reading them through. It guards against accidents only: a request built
// in a variable, a browser with the maintainer's login, or a session that
// doesn't load this repository's settings goes past it. Node's built-ins.

import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

/** The REST paths that review a deployment: approve or reject one waiting, or answer a custom protection rule. */
const REVIEWS = /pending_deployments|deployment_protection_rule/

/** The workflows only the maintainer launches: their file names and display names. */
const RELEASE_NAMES = new Set(["release", "release.yml", "release.yaml", "publish", "publish.yml", "publish.yaml"])

/** Whether `name` names one of them, or a workflow by its numeric id (which can't be told apart). */
function isRelease(name) {
  const n = String(name).replace(/^['"]|['"]$/g, "").toLowerCase()
  return RELEASE_NAMES.has(n) || /^\d+$/.test(n)
}

/** The command without its heredocs' bodies (text written to a file is not run); the line that opens one stays. */
function withoutHeredocs(command) {
  return command.replace(/(<<-?\s*(['"]?)(\w+)\2[^\n]*)\n[\s\S]*?\n\s*\3[ \t]*(?=\n|$)/g, "$1")
}

/** Whether a shell command launches one: `gh workflow run <it>`, or a POST to its `dispatches`. */
function launches(command) {
  const text = withoutHeredocs(command)
  for (const segment of text.split(/[;&|\n()`]|\$\(/)) {
    // Leading variable assignments (GH_REPO=o/r gh …) don't change the command.
    const words = segment.trim().split(/\s+/).filter(Boolean)
    while (words.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[0])) words.shift()
    // gh's own flags before the subcommand (gh -R o/r workflow run …).
    while (words[0] === "gh" && /^(-R|--repo)(=|$)/.test(words[1] ?? "")) words.splice(1, words[1].includes("=") ? 1 : 2)
    if (words[0] !== "gh" || words[1] !== "workflow" || words[2] !== "run") continue
    // The workflow is the first word that isn't a flag or a flag's value.
    const rest = words.slice(3)
    for (let i = 0; i < rest.length; i++) {
      const w = rest[i]
      if (/^-/.test(w)) {
        if (!w.includes("=") && /^(-R|--repo|-r|--ref|-f|--raw-field|-F|--field)$/.test(w)) i++
        continue
      }
      if (isRelease(w)) return true
      break
    }
  }
  for (const m of text.matchAll(/actions\/workflows\/([^\s/'"]+)\/dispatches\b/g)) if (isRelease(m[1]) && writes(text)) return true
  return false
}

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
    "An agent never launches release.yml or publish.yml, nor changes the MAINTAINER variable: the maintainer does, at the commit the release review read (AGENTS.md; ADR 0034). Give them the command, and stop there."
  if (tool === "Bash") {
    const command = String(args.command ?? "")
    if (REVIEWS.test(command) && writes(command)) return why
    if (launches(command)) return launch
    if (/actions\/variables|\/variables\b/.test(command) && /MAINTAINER/.test(command) && writes(command)) return launch
    if (/\bgh\s+variable\s+(set|delete)\b/.test(withoutHeredocs(command)) && /MAINTAINER/.test(command)) return launch
    // Cancelling a run cancels the deployment it waits on.
    if (/\bgh\s+run\s+cancel\b/.test(command) || /\bactions\/runs\/[^\s/'"]+\/(force-)?cancel\b/.test(command)) return why
    return null
  }
  if (tool.startsWith("mcp__")) {
    const text = JSON.stringify(args)
    if (REVIEWS.test(text) || /cancel.*run/i.test(tool)) return why
    if (/dispatch|run_trigger|trigger_workflow|run_workflow/i.test(tool + text)) {
      const ids = [args.workflow_id, args.workflow, args.workflow_file, args.name].filter((v) => v !== undefined)
      if (ids.some(isRelease) || /(release|publish)\.ya?ml/i.test(text)) return launch
    }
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
