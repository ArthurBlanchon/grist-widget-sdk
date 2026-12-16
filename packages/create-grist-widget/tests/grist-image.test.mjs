import { describe, expect, it } from "vitest"

import { pullImage } from "../src/grist-local.mjs"

// Docker Hub refuses a runner now and then ("toomanyrequests") and answers
// a minute later: the check pulls again before it fails.
describe("pullImage", () => {
  const refused = Object.assign(new Error("pull failed"), { stderr: "toomanyrequests: too many failed login attempts" })

  function docker(outcomes) {
    const calls = []
    const run = (args) => {
      calls.push(args.join(" "))
      const next = outcomes.shift()
      if (next) throw next
    }
    return { calls, run }
  }

  it("pulls again after a refusal, waiting longer each time, and fails with the last refusal", async () => {
    const waited = []
    const sleep = async (s) => waited.push(s)

    const once = docker([new Error("no such image"), refused, undefined])
    await pullImage("grist:x", { run: once.run, sleep })
    expect(once.calls).toEqual(["image inspect grist:x", "pull --quiet grist:x", "pull --quiet grist:x"])
    expect(waited).toEqual([10])

    const always = docker([new Error("no such image"), refused, refused, refused, refused])
    await expect(pullImage("grist:x", { run: always.run, sleep })).rejects.toBe(refused)
    expect(always.calls.filter((c) => c.startsWith("pull"))).toHaveLength(4)
    expect(waited).toEqual([10, 10, 30, 60])
  })

  it("doesn't pull an image Docker has", async () => {
    const here = docker([undefined])
    await pullImage("grist:x", { run: here.run })
    expect(here.calls).toEqual(["image inspect grist:x"])
  })
})
