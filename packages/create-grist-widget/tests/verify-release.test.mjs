import { describe, expect, it, vi } from "vitest"

import { folder, referencedFiles, releaseProblems, runVerifyRelease, verifyArgs } from "../src/verify-release.mjs"

const PAGE = '<html><head><link rel="icon" href="./favicon.svg"><script type="module" src="./assets/index-abc.js"></script><link rel="stylesheet" href="/w/0.2.1/assets/index-def.css"><link href="https://fonts.example/x.css"><a href="#top"></a><img src="data:image/png;base64,x"></head></html>'

/** A site: `{ url: body }`, every other URL a 404. */
function site(files) {
  return vi.fn(async (url, init = {}) => {
    const body = files[url]
    if (body === undefined) return { ok: false, status: 404, text: async () => "" }
    return { ok: true, status: 200, text: async () => (init.method === "HEAD" ? "" : body) }
  })
}

const SERVED = {
  "https://site.example/w/0.2.1/index.html": PAGE,
  "https://site.example/w/0.2.1/favicon.svg": "",
  "https://site.example/w/0.2.1/assets/index-abc.js": "",
  "https://site.example/w/0.2.1/assets/index-def.css": "",
  "https://site.example/w/0.2.1/release.json": JSON.stringify({ version: "0.2.1" }),
  "https://site.example/w/latest/index.html": PAGE,
  "https://site.example/w/latest/favicon.svg": "",
  "https://site.example/w/latest/assets/index-abc.js": "",
  "https://site.example/w/v0/index.html": PAGE,
  "https://site.example/w/v0/favicon.svg": "",
  "https://site.example/w/v0/assets/index-abc.js": "",
}
const ARGS = { release: "https://site.example/w/0.2.1", channels: ["https://site.example/w/latest/", "https://site.example/w/v0"], version: "0.2.1" }

describe("verify-release", () => {
  it("reads its arguments, and refuses what isn't a URL or a version", () => {
    expect(verifyArgs(["https://a.example/v1/", "--channel", "https://a.example/latest/", "--version", "1.0.0", "--wait", "0"])).toEqual({
      release: "https://a.example/v1/",
      channels: ["https://a.example/latest/"],
      version: "1.0.0",
      wait: 0,
    })
    expect(() => verifyArgs(["file:///etc/passwd"])).toThrow(/http\(s\)/)
    expect(() => verifyArgs(["nope"])).toThrow(/not a URL/)
    expect(() => verifyArgs(["https://a.example/", "--version", "1.0"])).toThrow(/x\.y\.z/)
    expect(() => verifyArgs(["https://a.example/", "--bogus"])).toThrow(/unknown option/)
    expect(verifyArgs(["--pages", "Owner/my-widget", "--version", "0.2.1"])).toMatchObject({
      release: "https://owner.github.io/my-widget/v0.2.1/",
      channels: ["https://owner.github.io/my-widget/latest/"],
    })
    expect(() => verifyArgs(["--pages", "o/w"])).toThrow(/needs --version/)
    expect(() => verifyArgs(["--pages", "../x", "--version", "1.0.0"])).toThrow(/owner\/repo/)
  })

  it("lists the same-site files a page references", () => {
    expect(folder("https://a.example/x")).toBe("https://a.example/x/")
    expect(referencedFiles(PAGE, "https://site.example/w/0.2.1/")).toEqual([
      "https://site.example/w/0.2.1/assets/index-abc.js",
      "https://site.example/w/0.2.1/assets/index-def.css",
      "https://site.example/w/0.2.1/favicon.svg",
    ])
  })

  it("passes a release served as it should be", async () => {
    expect(await releaseProblems(ARGS, site(SERVED))).toEqual([])
  })

  it("names a missing file, a channel on another build, and the wrong version", async () => {
    const broken = { ...SERVED, "https://site.example/w/v0/index.html": PAGE.replace("abc", "old") }
    delete broken["https://site.example/w/0.2.1/assets/index-abc.js"]
    const problems = await releaseProblems({ ...ARGS, version: "0.2.2" }, site(broken))
    expect(problems).toEqual([
      "https://site.example/w/0.2.1/assets/index-abc.js: HTTP 404",
      "https://site.example/w/v0/: serves another build than https://site.example/w/0.2.1/",
      "https://site.example/w/0.2.1/: its release metadata names 0.2.1, not 0.2.2",
    ])
    expect(await releaseProblems({ ...ARGS, release: "https://site.example/w/0.3.0/" }, site(SERVED))).toEqual(["https://site.example/w/0.3.0/index.html: HTTP 404"])
  })

  it("checks a channel's own copies of its files, and bounds every request", async () => {
    const partial = { ...SERVED }
    delete partial["https://site.example/w/v0/assets/index-abc.js"]
    const fetchImpl = site(partial)
    expect(await releaseProblems(ARGS, fetchImpl)).toEqual(["https://site.example/w/v0/assets/index-abc.js: HTTP 404"])
    for (const [, init] of fetchImpl.mock.calls) expect(init.signal).toBeInstanceOf(AbortSignal)
    // Past the deadline, a round stops and says what it didn't check.
    let t = 0
    const slow = vi.fn(async (url, init) => {
      t += 10_000
      return site(SERVED)(url, init)
    })
    const problems = await releaseProblems(ARGS, slow, { deadline: 25_000, now: () => t })
    expect(problems.some((p) => /before the deadline/.test(p))).toBe(true)
  })

  it("tries again until the deploy is served, and gives up after --wait", async () => {
    let t = 0
    const files = { ...SERVED }
    delete files["https://site.example/w/latest/index.html"]
    const fetchImpl = site(files)
    const sleep = vi.fn(async (ms) => {
      t += ms
      files["https://site.example/w/latest/index.html"] = PAGE // served by the next try
    })
    const argv = ["https://site.example/w/0.2.1/", "--channel", "https://site.example/w/latest/", "--wait", "60"]
    expect(await runVerifyRelease(argv, { fetchImpl, sleep, now: () => t })).toBe(0)
    expect(sleep).toHaveBeenCalledTimes(1)

    t = 0
    const never = site({ ...SERVED, "https://site.example/w/latest/index.html": "<html>old</html>" })
    expect(await runVerifyRelease(argv, { fetchImpl: never, sleep: async (ms) => void (t += ms), now: () => t })).toBe(1)
    expect(await runVerifyRelease([], { fetchImpl: never })).toBe(2)
  })
})
