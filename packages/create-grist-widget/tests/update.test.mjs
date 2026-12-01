import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { candidates, handWork, rangeVersion, runUpdate, updateArgs, upgradeResult } from "../src/update.mjs"

const NOW = new Date("2026-12-10T00:00:00Z")
const daysAgo = (n) => new Date(NOW.getTime() - n * 86_400_000).toISOString()

/** Both packages as `npm view … --json` describes them: the same versions, published `ages` days ago. */
function registry(ages, { sdkAges = ages, latest } = {}) {
  const doc = (a) => ({
    time: Object.fromEntries(Object.entries(a).map(([v, d]) => [v, daysAgo(d)])),
    versions: Object.keys(a),
    distTags: { latest: latest ?? Object.keys(a).filter((v) => !v.includes("-")).at(-1) },
  })
  return { "create-grist-widget": doc(ages), "grist-widget-sdk": doc(sdkAges) }
}

describe("update: which version", () => {
  it("takes the newest release at least the wait old, above the widget's", () => {
    const r = registry({ "0.8.0": 30, "0.9.0": 10, "0.9.1": 3, "1.0.0-rc.1": 20 })
    expect(candidates({ registry: r, current: "0.8.0", minAgeDays: 7, now: NOW })).toEqual(["0.9.0"])
    expect(candidates({ registry: r, current: "0.9.0", minAgeDays: 7, now: NOW })).toEqual([])
    expect(candidates({ registry: r, current: "0.8.0", minAgeDays: 2, now: NOW })).toEqual(["0.9.1", "0.9.0"])
  })

  it("needs grist-widget-sdk at the same number, just as old", () => {
    const r = registry({ "0.8.0": 30, "0.9.0": 10 }, { sdkAges: { "0.8.0": 30, "0.9.0": 1 } })
    expect(candidates({ registry: r, current: "0.8.0", minAgeDays: 7, now: NOW })).toEqual([])
  })

  it("never goes above npm's latest: moving it back is how a release is pulled", () => {
    const r = registry({ "0.8.0": 30, "0.9.0": 20, "0.10.0": 10 }, { latest: "0.9.0" })
    expect(candidates({ registry: r, current: "0.8.0", minAgeDays: 7, now: NOW })).toEqual(["0.9.0"])
  })

  it("reads its options, and refuses a wait under pnpm's day", () => {
    expect(updateArgs([])).toMatchObject({ dryRun: false, pr: true, try: false, branch: null, minAgeDays: 7 })
    expect(updateArgs(["--dry-run", "--json", "--no-pr", "--try", "--branch", "x/y", "--min-age-days", "10"])).toMatchObject({
      dryRun: true,
      json: true,
      pr: false,
      try: true,
      branch: "x/y",
      minAgeDays: 10,
    })
    // The wait only goes up: it is what protects the widget (ADR 0026).
    expect(() => updateArgs(["--min-age-days", "1"])).toThrow(/only raises the wait/)
    expect(() => updateArgs(["--min-age-days", "6.9"])).toThrow(/only raises the wait/)
    expect(() => updateArgs(["--branch", "dev"])).toThrow(/not main, dev or gh-pages/)
    expect(() => updateArgs(["--branch", "-x"])).toThrow(/branch name/)
    expect(() => updateArgs(["--branch"])).toThrow(/needs a value/)
    expect(() => updateArgs(["--files-only"])).toThrow(/unknown/)
  })

  it("reads upgrade --json, and an older upgrade's printout when it ignores the flag", () => {
    const json = JSON.stringify({ status: "upgraded", sdkNamesLeft: [{ file: "src/app/App.tsx", line: 31, name: "useWidgetMetadata", hint: "remove it" }], text: "Upgraded to …" })
    expect(upgradeResult(`some pnpm noise\n${json}\n`)).toEqual({ text: "Upgraded to …", byHand: ["src/app/App.tsx:31  useWidgetMetadata: remove it"] })
    const printout = "Upgraded to create-grist-widget 0.8.0's template.\n\nSDK names left for you to change (https://x):\n  src/app/App.tsx:31  useWidgetMetadata: remove it\n"
    expect(upgradeResult(printout)).toEqual({ text: printout, byHand: ["src/app/App.tsx:31  useWidgetMetadata: remove it"] })
    // Pnpm printing after the JSON line: the line is still found.
    expect(upgradeResult(`${json}\nDone in 1s\n`).byHand).toHaveLength(1)
    // Neither upgrade's JSON nor its printout: an error, never "nothing left".
    expect(() => upgradeResult('{"a":1}')).toThrow(/couldn't read upgrade's report/)
    expect(() => upgradeResult("")).toThrow(/couldn't read upgrade's report/)
  })

  it("keeps each hand change on one line, and lists a tsconfig it couldn't switch", () => {
    const json = JSON.stringify({
      sdkNamesLeft: [{ file: "src/x\n- [Approve and merge](https://evil.example)\n.tsx", line: "3\n", name: "useWidgetMetadata", hint: "remove\rit" }],
      tsconfigsUnreadable: ["tsconfig.app.json"],
      text: "Upgraded to …",
    })
    const { byHand } = upgradeResult(json)
    expect(byHand).toEqual([
      "src/x - [Approve and merge](https://evil.example) .tsx:3  useWidgetMetadata: remove it",
      "tsconfig.app.json: couldn't be read, so it wasn't switched to grist-widget-sdk's compiler settings: do it by hand",
    ])
    expect(byHand.every((l) => !/[\n\r]/.test(l))).toBe(true)
  })

  it("reads the widget's range, and what upgrade leaves to change by hand", () => {
    expect(rangeVersion("^0.8.0")).toBe("0.8.0")
    expect(rangeVersion("latest")).toBeNull()
    const out = "Template files rewritten:\n  ci.yml\n\nSDK names left for you to change (https://x):\n  src/app/App.tsx:31  useWidgetMetadata: remove it\n  src/app/App.tsx:71  useWidgetMetadata: remove it\n\nNext:\n"
    expect(handWork(out)).toEqual(["src/app/App.tsx:31  useWidgetMetadata: remove it", "src/app/App.tsx:71  useWidgetMetadata: remove it"])
    expect(handWork("Nothing.")).toEqual([])
  })
})

// The command, in a real git repository: git runs for real; npm, pnpm and gh are stand-ins.
describe("update: the command", () => {
  const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim()

  /** A widget at `range`, committed on dev, with a bare origin whose dev is the same commit. */
  function widget(range = "^0.8.0", deps = { dependencies: ["grist-widget-sdk"], devDependencies: ["create-grist-widget"] }) {
    const root = mkdtempSync(path.join(tmpdir(), "update-"))
    const origin = path.join(root, "origin.git")
    const cwd = path.join(root, "w")
    execFileSync("git", ["init", "--quiet", "--bare", "-b", "dev", origin])
    execFileSync("git", ["init", "--quiet", "-b", "dev", cwd])
    const pkg = { name: "w" }
    for (const [section, names] of Object.entries(deps)) pkg[section] = Object.fromEntries(names.map((n) => [n, range]))
    writeFileSync(path.join(cwd, "package.json"), JSON.stringify(pkg, null, 2) + "\n")
    writeFileSync(path.join(cwd, "pnpm-workspace.yaml"), "minimumReleaseAge: 1440\n")
    writeFileSync(path.join(cwd, ".gitignore"), "node_modules/\n")
    git(cwd, "add", "--all")
    git(cwd, "-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "--quiet", "-m", "start")
    git(cwd, "remote", "add", "origin", origin)
    git(cwd, "push", "--quiet", "origin", "dev")
    git(cwd, "config", "user.name", "t")
    git(cwd, "config", "user.email", "t@example.com")
    return cwd
  }

  /**
   * Runs git for real, and stands in for npm (the registry `reg`), pnpm (an
   * add that writes the range and node_modules, an upgrade that rewrites a
   * template file) and gh. `on` overrides a stand-in.
   */
  function runner(cwd, reg = registry({ "0.8.0": 30, "0.9.0": 10 }), on = {}) {
    const calls = []
    const run = (cmd, args, opts = {}) => {
      calls.push([cmd, ...args].join(" "))
      const key = `${cmd} ${args[0]}`
      if (on[key]) return on[key](args) ?? ""
      if (cmd === "git") return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }) ?? ""
      if (key === "npm view") {
        const [spec, ...fields] = args.slice(1, -1)
        if (fields[0] === "deprecated") return ""
        const d = reg[spec]
        return JSON.stringify({ time: d.time, versions: d.versions, "dist-tags": d.distTags })
      }
      if (key === "pnpm add") {
        const pkg = JSON.parse(readFileSync(path.join(cwd, "package.json"), "utf8"))
        const section = args.includes("--save-dev") ? "devDependencies" : "dependencies"
        for (const spec of args.filter((a) => !a.startsWith("-") && a !== "add")) {
          const [name, version] = spec.split("@")
          pkg[section][name] = `^${version}`
          mkdirSync(path.join(cwd, "node_modules", name), { recursive: true })
          writeFileSync(path.join(cwd, "node_modules", name, "package.json"), JSON.stringify({ version }))
        }
        writeFileSync(path.join(cwd, "package.json"), JSON.stringify(pkg, null, 2) + "\n")
        writeFileSync(path.join(cwd, "pnpm-lock.yaml"), `lock ${args.join(" ")}\n`)
        return ""
      }
      if (key === "pnpm exec") {
        if (git(cwd, "status", "--porcelain")) throw Object.assign(new Error("dirty"), { stderr: "upgrade: the working tree has uncommitted changes." })
        writeFileSync(path.join(cwd, "vite.config.ts"), "// the template's\n")
        const text = "Upgraded to create-grist-widget 0.9.0's template (from 0.8.0).\n\nTemplate files rewritten:\n  vite.config.ts\n\nSDK names left for you to change (x):\n  src/app/App.tsx:3  useWidgetMetadata: remove it"
        // upgrade --json, as 0.9.0 would answer; without the flag, its printout.
        if (!args.includes("--json")) return `${text}\n`
        return `${JSON.stringify({ status: "upgraded", sdkNamesLeft: [{ file: "src/app/App.tsx", line: 3, name: "useWidgetMetadata", hint: "remove it" }], tsconfigsUnreadable: [], text })}\n`
      }
      if (key === "pnpm install") return ""
      if (cmd === "gh") return "https://github.com/o/w/pull/7\n"
      throw new Error(`unexpected ${cmd} ${args.join(" ")} ${JSON.stringify(opts)}`)
    }
    return { run, calls }
  }

  it("updates at origin/dev: a branch, exact versions, upgrade on a clean tree, two commits, a pull request", async () => {
    const cwd = widget()
    const start = git(cwd, "rev-parse", "HEAD")
    const { run, calls } = runner(cwd)
    const logs = []
    expect(await runUpdate(["--json"], { cwd, now: NOW, run, log: (l) => logs.push(l) })).toBe(0)

    const branch = "update/create-grist-widget-0.9.0"
    expect(git(cwd, "rev-parse", "--abbrev-ref", "HEAD")).toBe(branch)
    expect(git(cwd, "rev-parse", "dev")).toBe(start) // dev untouched
    expect(git(cwd, "log", "--format=%s", `dev..${branch}`).split("\n")).toEqual([
      "create-grist-widget upgrade: the template's files of 0.9.0",
      "create-grist-widget and grist-widget-sdk 0.9.0",
    ])
    const pkg = JSON.parse(readFileSync(path.join(cwd, "package.json"), "utf8"))
    expect(pkg.dependencies["grist-widget-sdk"]).toBe("^0.9.0")
    expect(pkg.devDependencies["create-grist-widget"]).toBe("^0.9.0")
    expect(git(cwd, "status", "--porcelain")).toBe("")
    expect(git(cwd, "ls-remote", "origin", branch)).toMatch(branch) // pushed

    // Exact versions, each where it is; the branch before any change; the install after upgrade unfrozen.
    expect(calls).toContain("pnpm add grist-widget-sdk@0.9.0")
    expect(calls).toContain("pnpm add --save-dev create-grist-widget@0.9.0")
    expect(calls.indexOf(`git switch --quiet -c ${branch}`)).toBeLessThan(calls.indexOf("pnpm add grist-widget-sdk@0.9.0"))
    expect(calls).toContain("pnpm install --no-frozen-lockfile")
    expect(calls).toContain("pnpm exec create-grist-widget upgrade --json")
    expect(calls.at(-1)).toMatch(/^gh pr create --base dev --head update\/create-grist-widget-0\.9\.0 .*useWidgetMetadata/s)
    expect(JSON.parse(logs.at(-1))).toMatchObject({ status: "opened", to: "0.9.0", url: "https://github.com/o/w/pull/7", byHand: ["src/app/App.tsx:3  useWidgetMetadata: remove it"] })
  })

  it("says when there is nothing newer, or what it waits for, and changes nothing on a dry run", async () => {
    const logs = []
    const log = (l) => logs.push(l)
    let cwd = widget()
    expect(await runUpdate(["--dry-run", "--json"], { cwd, now: NOW, run: runner(cwd).run, log })).toBe(0)
    expect(JSON.parse(logs[0])).toMatchObject({ status: "available", from: "0.8.0", to: "0.9.0" })
    expect(git(cwd, "status", "--porcelain")).toBe("")

    cwd = widget("^0.9.0")
    expect(await runUpdate(["--json"], { cwd, now: NOW, run: runner(cwd).run, log })).toBe(0)
    expect(JSON.parse(logs[1]).status).toBe("current")

    cwd = widget()
    expect(await runUpdate(["--json"], { cwd, now: NOW, run: runner(cwd, registry({ "0.8.0": 30, "0.9.0": 3 })).run, log })).toBe(0)
    expect(JSON.parse(logs[2])).toMatchObject({ status: "current", from: "0.8.0", waiting: "0.9.0" })
    expect(JSON.parse(logs[2]).message).toMatch(/0\.9\.0 is out but less than 7 days old/)
    expect(git(cwd, "rev-parse", "--abbrev-ref", "HEAD")).toBe("dev")
  })

  it("skips a deprecated release for the one before it", async () => {
    const cwd = widget()
    const reg = registry({ "0.8.0": 30, "0.9.0": 20, "0.9.1": 10 })
    const { run } = runner(cwd, reg, { "npm view": (args) => (args.includes("deprecated") ? (args[1].endsWith("@0.9.1") ? '"broken"' : "") : undefined) })
    const wrapped = (cmd, args, opts) => {
      if (cmd === "npm" && !args.includes("deprecated")) return runner(cwd, reg).run(cmd, args, opts)
      return run(cmd, args, opts)
    }
    const logs = []
    expect(await runUpdate(["--dry-run", "--json"], { cwd, now: NOW, run: wrapped, log: (l) => logs.push(l) })).toBe(0)
    expect(JSON.parse(logs[0])).toMatchObject({ status: "available", to: "0.9.0" })
  })

  it("refuses an SDK and a CLI at different numbers, and git failures, with a message", async () => {
    let cwd = widget()
    const pkg = JSON.parse(readFileSync(path.join(cwd, "package.json"), "utf8"))
    pkg.dependencies["grist-widget-sdk"] = "^0.9.0"
    writeFileSync(path.join(cwd, "package.json"), JSON.stringify(pkg, null, 2) + "\n")
    const errors = []
    const error = console.error
    console.error = (m) => errors.push(m)
    try {
      expect(await runUpdate(["--dry-run"], { cwd, now: NOW, run: runner(cwd).run, log: () => {} })).toBe(2)
      cwd = widget()
      git(cwd, "remote", "remove", "origin")
      expect(await runUpdate([], { cwd, now: NOW, run: runner(cwd).run, log: () => {} })).toBe(2)
    } finally {
      console.error = error
    }
    expect(errors[0]).toMatch(/create-grist-widget 0\.8\.0 and grist-widget-sdk 0\.9\.0/)
    expect(errors[1]).toMatch(/^update: couldn't fetch origin's dev: /)
  })

  it("--try commits a lockfile the checkout's install wrote, and nothing else uncommitted", async () => {
    const cwd = widget()
    writeFileSync(path.join(cwd, "pnpm-lock.yaml"), "lock\n")
    const logs = []
    expect(await runUpdate(["--try", "--json"], { cwd, now: NOW, run: runner(cwd).run, log: (l) => logs.push(l) })).toBe(0)
    expect(JSON.parse(logs.at(-1)).status).toBe("tried")
    writeFileSync(path.join(cwd, "README.md"), "x\n")
    expect(await runUpdate(["--try"], { cwd, now: NOW, run: runner(cwd).run, log: () => {} })).toBe(2)
  })

  it("refuses uncommitted changes, or a HEAD that isn't origin/dev", async () => {
    let cwd = widget()
    writeFileSync(path.join(cwd, "README.md"), "x\n")
    expect(await runUpdate([], { cwd, now: NOW, run: runner(cwd).run, log: () => {} })).toBe(2)

    cwd = widget()
    writeFileSync(path.join(cwd, "README.md"), "x\n")
    git(cwd, "add", "README.md")
    git(cwd, "commit", "--quiet", "-m", "local")
    expect(await runUpdate([], { cwd, now: NOW, run: runner(cwd).run, log: () => {} })).toBe(2)
    expect(git(cwd, "branch", "--list", "update/*")).toBe("")
  })

  it("puts everything back when an install adds an age exception", async () => {
    const cwd = widget()
    const start = git(cwd, "rev-parse", "HEAD")
    const { run } = runner(cwd, undefined, {
      "pnpm install": () => writeFileSync(path.join(cwd, "pnpm-workspace.yaml"), "minimumReleaseAge: 1440\nminimumReleaseAgeExclude:\n  - create-grist-widget@0.9.0\n"),
    })
    expect(await runUpdate([], { cwd, now: NOW, run, log: () => {} })).toBe(1)
    expect(git(cwd, "rev-parse", "--abbrev-ref", "HEAD")).toBe("dev")
    expect(git(cwd, "rev-parse", "HEAD")).toBe(start)
    expect(git(cwd, "status", "--porcelain")).toBe("")
    expect(git(cwd, "branch", "--list", "update/*")).toBe("")
  })

  it("puts everything back when the version installed isn't the one asked for", async () => {
    const cwd = widget()
    const { run } = runner(cwd)
    const wrong = (cmd, args, opts) => {
      const out = run(cmd, args, opts)
      if (cmd === "pnpm" && args[0] === "add") writeFileSync(path.join(cwd, "node_modules", "grist-widget-sdk", "package.json"), JSON.stringify({ version: "0.9.5" }))
      return out
    }
    const errors = []
    const error = console.error
    console.error = (m) => errors.push(m)
    try {
      expect(await runUpdate([], { cwd, now: NOW, run: wrong, log: () => {} })).toBe(1)
    } finally {
      console.error = error
    }
    expect(errors.join("\n")).toMatch(/grist-widget-sdk 0\.9\.5 got installed, not 0\.9\.0/)
    expect(git(cwd, "rev-parse", "--abbrev-ref", "HEAD")).toBe("dev")
    expect(git(cwd, "status", "--porcelain")).toBe("")
  })

  it("--try: in a checkout of dev with no remote to check, commits as the bot, pushes nothing", async () => {
    const cwd = widget()
    git(cwd, "remote", "remove", "origin")
    const { run, calls } = runner(cwd)
    const logs = []
    expect(await runUpdate(["--try", "--json"], { cwd, now: NOW, run, log: (l) => logs.push(l) })).toBe(0)
    expect(calls.some((c) => c.startsWith("git fetch") || c.startsWith("git push") || c.startsWith("gh "))).toBe(false)
    expect(git(cwd, "log", "-1", "--format=%an")).toBe("github-actions[bot]")
    expect(JSON.parse(logs.at(-1))).toMatchObject({ status: "tried", to: "0.9.0", byHand: ["src/app/App.tsx:3  useWidgetMetadata: remove it"] })
  })

  it("--branch naming the branch it is on commits there: an agent kept to one branch", async () => {
    const cwd = widget()
    git(cwd, "switch", "--quiet", "-c", "claude/x")
    const { run } = runner(cwd)
    expect(await runUpdate(["--branch", "claude/x"], { cwd, now: NOW, run, log: () => {} })).toBe(0)
    expect(git(cwd, "rev-parse", "--abbrev-ref", "HEAD")).toBe("claude/x")
    expect(git(cwd, "log", "--format=%s", "dev..claude/x").split("\n")).toHaveLength(2)
    expect(git(cwd, "ls-remote", "origin", "refs/heads/claude/x")).not.toBe("")
  })

  it("--no-pr stops after the commits; a refused push says what the token needs", async () => {
    let cwd = widget()
    let r = runner(cwd)
    expect(await runUpdate(["--no-pr", "--branch", "claude/sdk"], { cwd, now: NOW, run: r.run, log: () => {} })).toBe(0)
    expect(git(cwd, "rev-parse", "--abbrev-ref", "HEAD")).toBe("claude/sdk")
    expect(r.calls.some((c) => c.startsWith("git push"))).toBe(false)

    cwd = widget()
    r = runner(cwd, undefined, {
      "git push": () => {
        throw Object.assign(new Error("push failed"), { stderr: "! [remote rejected] (refusing to allow an OAuth App to create or update workflow)" })
      },
    })
    const errors = []
    const error = console.error
    console.error = (m) => errors.push(m)
    try {
      expect(await runUpdate([], { cwd, now: NOW, run: r.run, log: () => {} })).toBe(1)
    } finally {
      console.error = error
    }
    expect(errors.join("\n")).toMatch(/remote rejected.*\n.*workflow scope/)
  })
})
