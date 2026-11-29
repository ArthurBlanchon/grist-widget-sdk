import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { ageExceptions, chooseVersion, handWork, rangeVersion, runUpdate, updateArgs, withVersions } from "../src/update.mjs"

const NOW = new Date("2026-12-10T00:00:00Z")
const daysAgo = (n) => new Date(NOW.getTime() - n * 86_400_000).toISOString()

/** Both packages' registry documents, with the same versions published `ages` days ago. */
function packuments(ages, sdkAges = ages) {
  const doc = (a) => ({ versions: Object.fromEntries(Object.keys(a).map((v) => [v, {}])), time: Object.fromEntries(Object.entries(a).map(([v, d]) => [v, daysAgo(d)])) })
  return { "create-grist-widget": doc(ages), "grist-widget-sdk": doc(sdkAges) }
}

describe("update: which version", () => {
  it("takes the newest release at least the wait old, above the widget's", () => {
    const p = packuments({ "0.8.0": 30, "0.9.0": 10, "0.9.1": 3, "1.0.0-rc.1": 20 })
    expect(chooseVersion({ packuments: p, current: "0.8.0", minAgeDays: 7, now: NOW })).toBe("0.9.0")
    expect(chooseVersion({ packuments: p, current: "0.9.0", minAgeDays: 7, now: NOW })).toBeNull()
    expect(chooseVersion({ packuments: p, current: "0.8.0", minAgeDays: 2, now: NOW })).toBe("0.9.1")
  })

  it("needs grist-widget-sdk at the same number, just as old", () => {
    const p = packuments({ "0.8.0": 30, "0.9.0": 10 }, { "0.8.0": 30, "0.9.0": 1 })
    expect(chooseVersion({ packuments: p, current: "0.8.0", minAgeDays: 7, now: NOW })).toBeNull()
  })

  it("reads its options, and refuses a wait under pnpm's day", () => {
    expect(updateArgs([])).toMatchObject({ dryRun: false, pr: true, minAgeDays: 7 })
    expect(updateArgs(["--dry-run", "--json", "--no-pr", "--min-age-days", "3"])).toMatchObject({ dryRun: true, json: true, pr: false, minAgeDays: 3 })
    expect(() => updateArgs(["--min-age-days", "0"])).toThrow(/1 or more/)
    expect(() => updateArgs(["--registry", "http://evil.example"])).toThrow(/https/)
    expect(() => updateArgs(["--force"])).toThrow(/unknown/)
  })
})

describe("update: what it writes", () => {
  it("moves both packages where they are, keeping the file's indent", () => {
    const pkg = `{\n    "dependencies": { "grist-widget-sdk": "^0.8.0" },\n    "devDependencies": { "create-grist-widget": "^0.8.0" }\n}\n`
    const out = JSON.parse(withVersions(pkg, "0.9.0"))
    expect(out.dependencies["grist-widget-sdk"]).toBe("^0.9.0")
    expect(out.devDependencies["create-grist-widget"]).toBe("^0.9.0")
    expect(withVersions(pkg, "0.9.0")).toMatch(/^\{\n {4}"/)
    expect(() => withVersions('{ "dependencies": {} }', "0.9.0")).toThrow(/no create-grist-widget/)
    expect(rangeVersion("^0.8.0")).toBe("0.8.0")
    expect(rangeVersion("latest")).toBeNull()
  })

  it("reads pnpm-workspace.yaml's age exceptions, to hold them still", () => {
    const yaml = "minimumReleaseAge: 1440\nminimumReleaseAgeExclude:\n  - grist-widget-sdk@0.9.0\n  - create-grist-widget@0.9.0\nonlyBuiltDependencies:\n  - esbuild\n"
    expect(ageExceptions(yaml)).toBe("minimumReleaseAgeExclude:\n  - grist-widget-sdk@0.9.0\n  - create-grist-widget@0.9.0")
    expect(ageExceptions("minimumReleaseAge: 1440\n")).toBe("")
  })

  it("lists what upgrade leaves to change by hand", () => {
    const out = "Template files rewritten:\n  ci.yml\n\nSDK names left for you to change (https://x):\n  src/app/App.tsx:31  useWidgetMetadata: remove it\n  src/app/App.tsx:71  useWidgetMetadata: remove it\n\nNext:\n"
    expect(handWork(out)).toEqual(["src/app/App.tsx:31  useWidgetMetadata: remove it", "src/app/App.tsx:71  useWidgetMetadata: remove it"])
    expect(handWork("Nothing.")).toEqual([])
  })
})

describe("update: the command", () => {
  function widget(range = "^0.8.0") {
    const dir = mkdtempSync(path.join(tmpdir(), "update-"))
    writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "w", dependencies: { "grist-widget-sdk": range }, devDependencies: { "create-grist-widget": range } }, null, 2) + "\n")
    writeFileSync(path.join(dir, "pnpm-workspace.yaml"), "minimumReleaseAge: 1440\n")
    return dir
  }
  const fetchPackument = async (_r, name) => packuments({ "0.8.0": 30, "0.9.0": 10 })[name]

  it("updates at origin/dev: versions, install, upgrade, a commit on a branch, a pull request", async () => {
    const cwd = widget()
    const calls = []
    const run = (cmd, args) => {
      calls.push([cmd, ...args].join(" "))
      if (cmd === "git" && args[0] === "status") return ""
      if (cmd === "git" && args[0] === "rev-parse") return "abc\n"
      if (cmd === "pnpm" && args[0] === "exec") return "SDK names left for you to change (x):\n  src/app/App.tsx:3  useWidgetMetadata: remove it\n"
      if (cmd === "gh") return "https://github.com/o/w/pull/7\n"
      return ""
    }
    const logs = []
    expect(await runUpdate(["--json"], { cwd, now: NOW, run, fetchPackument, log: (l) => logs.push(l) })).toBe(0)
    expect(JSON.parse(readFileSync(path.join(cwd, "package.json"), "utf8")).devDependencies["create-grist-widget"]).toBe("^0.9.0")
    expect(calls).toEqual([
      "git status --porcelain",
      "git fetch --quiet origin dev",
      "git rev-parse HEAD",
      "git rev-parse FETCH_HEAD",
      "pnpm install",
      "pnpm exec create-grist-widget upgrade",
      "pnpm install",
      "git switch --quiet -c update/create-grist-widget-0.9.0",
      "git add --all",
      expect.stringMatching(/^git commit --quiet -m create-grist-widget and grist-widget-sdk 0\.9\.0/),
      "git push --quiet -u origin update/create-grist-widget-0.9.0",
      expect.stringMatching(/^gh pr create --base dev --head update\/create-grist-widget-0\.9\.0 .*useWidgetMetadata/s),
    ])
    expect(JSON.parse(logs.at(-1))).toMatchObject({ status: "opened", to: "0.9.0", url: "https://github.com/o/w/pull/7", byHand: ["src/app/App.tsx:3  useWidgetMetadata: remove it"] })
  })

  it("says when there is nothing newer, and changes nothing on a dry run", async () => {
    const run = (cmd, args) => (cmd === "git" && args[0] === "rev-parse" ? "abc\n" : "")
    const logs = []
    expect(await runUpdate(["--dry-run", "--json"], { cwd: widget(), now: NOW, run, fetchPackument, log: (l) => logs.push(l) })).toBe(0)
    expect(JSON.parse(logs[0])).toEqual(expect.objectContaining({ status: "available", from: "0.8.0", to: "0.9.0" }))
    expect(await runUpdate(["--json"], { cwd: widget("^0.9.0"), now: NOW, run, fetchPackument, log: (l) => logs.push(l) })).toBe(0)
    expect(JSON.parse(logs[1]).status).toBe("current")
    // Out, but not old enough: it says which, and waits.
    const young = async (_r, name) => packuments({ "0.8.0": 30, "0.9.0": 3 })[name]
    expect(await runUpdate(["--json"], { cwd: widget(), now: NOW, run, fetchPackument: young, log: (l) => logs.push(l) })).toBe(0)
    expect(JSON.parse(logs[2])).toMatchObject({ status: "current", from: "0.8.0", waiting: "0.9.0" })
    expect(JSON.parse(logs[2]).message).toMatch(/0\.9\.0 is out but less than 7 days old/)
  })

  it("refuses uncommitted changes, or a HEAD that isn't origin/dev", async () => {
    const dirty = (cmd, args) => (args[0] === "status" ? " M x\n" : "")
    expect(await runUpdate([], { cwd: widget(), now: NOW, run: dirty, fetchPackument, log: () => {} })).toBe(2)
    const elsewhere = (cmd, args) => (args[0] === "rev-parse" ? (args[1] === "HEAD" ? "a\n" : "b\n") : "")
    expect(await runUpdate([], { cwd: widget(), now: NOW, run: elsewhere, fetchPackument, log: () => {} })).toBe(2)
  })

  it("stops, and puts package.json back, when the install changes the age exceptions", async () => {
    const cwd = widget()
    const before = readFileSync(path.join(cwd, "package.json"), "utf8")
    const run = (cmd, args) => {
      if (cmd === "pnpm" && args[0] === "install") writeFileSync(path.join(cwd, "pnpm-workspace.yaml"), "minimumReleaseAge: 1440\nminimumReleaseAgeExclude:\n  - create-grist-widget@0.9.0\n")
      return cmd === "git" && args[0] === "rev-parse" ? "abc\n" : ""
    }
    expect(await runUpdate(["--files-only"], { cwd, now: NOW, run, fetchPackument, log: () => {} })).toBe(1)
    expect(readFileSync(path.join(cwd, "package.json"), "utf8")).toBe(before)
  })
})
