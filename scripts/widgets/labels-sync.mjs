#!/usr/bin/env node
// node scripts/widgets/labels-sync.mjs < labels.json
//
// Creates or updates each label of the list `node scripts/widgets/labels.mjs`
// prints, with `gh label create --force`. The labels workflow runs the two
// in separate jobs (ADR 0028, decision 2): the list is made from the
// catalog, whose code is merged by agents, with no credential; this one
// holds the token that writes the labels, so it imports nothing but Node's
// built-ins (labels-sync.test.mjs holds it to that) and checks each label
// before writing it.

import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

/** The labels in `text`, each checked; throws on anything else. */
export function parseLabels(text) {
  const labels = JSON.parse(text)
  if (!Array.isArray(labels) || labels.length === 0 || labels.length > 500) throw new Error("not a list of 1 to 500 labels")
  const names = new Set()
  for (const l of labels) {
    if (!l || typeof l !== "object" || Object.keys(l).sort().join() !== "color,description,name") {
      throw new Error(`a label has exactly a name, a color and a description: ${JSON.stringify(l)?.slice(0, 200)}`)
    }
    if (typeof l.name !== "string" || !/^[a-z0-9][a-z0-9:-]{0,49}$/.test(l.name)) throw new Error(`label name ${JSON.stringify(l.name)}`)
    if (typeof l.color !== "string" || !/^[0-9a-f]{6}$/.test(l.color)) throw new Error(`${l.name}: color ${JSON.stringify(l.color)}`)
    if (typeof l.description !== "string" || l.description.length > 100 || /[\u0000-\u001f\u007f]/.test(l.description)) {
      throw new Error(`${l.name}: description`)
    }
    if (names.has(l.name)) throw new Error(`${l.name}: twice`)
    names.add(l.name)
  }
  return labels
}

function main() {
  const labels = parseLabels(readFileSync(0, "utf8"))
  for (const l of labels) {
    execFileSync("gh", ["label", "create", l.name, "--color", l.color, "--description", l.description, "--force"], { stdio: "inherit" })
  }
  console.log(`labels: ${labels.length} created or updated`)
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main()
