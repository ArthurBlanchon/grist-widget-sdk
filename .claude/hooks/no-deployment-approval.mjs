#!/usr/bin/env node
// ADR 0027, decision 8, ADR 0031 and ADR 0034: an agent never approves,
// rejects or cancels a deployment waiting on an environment's reviewer (the
// publication's, `npm`'s): that approval is the maintainer's. The agent
// launches release.yml and publish.yml (ADR 0034, amended), so this hook
// lets those dispatches through; it refuses reviewing a deployment,
// cancelling a run (which cancels the deployment it waits on), and
// changing a repository variable, MAINTAINER and RELEASE_AGENT among them,
// which say who may launch. Agents act as their own identity, not the
// maintainer's (maintainer-setup.md), so the environments' reviewer and,
// on a personal account's repository, GitHub itself already refuse them;
// this hook keeps an agent from trying. A PreToolUse hook
// (.claude/settings.json): it refuses such a tool call through GitHub's
// REST API or gh, and lets reading them through. It guards against
// accidents only: a request built in a variable, a browser with the
// maintainer's login, or a session that doesn't load this repository's
// settings goes past it. Node's built-ins.

import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

/** The REST paths that review a deployment: approve or reject one waiting, or answer a custom protection rule. */
const REVIEWS = /pending_deployments|deployment_protection_rule/

/** The REST paths of Actions variables: a repository's, an environment's or an organization's. */
const VARIABLES = /actions\/variables\b|environments\/[^\s/'"]+\/variables\b/

/** The command without its heredocs' bodies (text written to a file is not run); the line that opens one stays. */
function withoutHeredocs(command) {
  return command.replace(/(<<-?\s*(['"]?)(\w+)\2[^\n]*)\n[\s\S]*?\n\s*\3[ \t]*(?=\n|$)/g, "$1")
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
    "An agent never approves, rejects or cancels a deployment waiting on an environment's reviewer: the maintainer does, in GitHub (AGENTS.md; ADR 0027, decision 8). Tell them it waits, give them the run's link and the brief, and stop there."
  const variable =
    "An agent never changes a repository variable: MAINTAINER and RELEASE_AGENT say who launches a release, and only the maintainer sets them (maintainer-setup.md; ADR 0034). Tell them what to set, and stop there."
  if (tool === "Bash") {
    const command = String(args.command ?? "")
    if (REVIEWS.test(command) && writes(command)) return why
    if (VARIABLES.test(command) && writes(command)) return variable
    if (/\bgh\s+(?:(?:-R|--repo)(?:\s+|=)\S+\s+)?variable\s+(set|delete)\b/.test(withoutHeredocs(command))) return variable
    // Cancelling a run cancels the deployment it waits on.
    if (/\bgh\s+run\s+cancel\b/.test(command) || /\bactions\/runs\/[^\s/'"]+\/(force-)?cancel\b/.test(command)) return why
    return null
  }
  if (tool.startsWith("mcp__")) {
    const text = JSON.stringify(args)
    if (REVIEWS.test(text) || /cancel.*run/i.test(tool)) return why
    const writesVariable = /variable/i.test(tool) && /set|create|update|delete|write/i.test(tool)
    if (writesVariable || (VARIABLES.test(text) && /"(POST|PUT|PATCH|DELETE)"/i.test(text))) return variable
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
