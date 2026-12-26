/**
 * The policy a widget adds as it starts (src/app/lock-network.tsx). It can't
 * be taken back: one naming the wrong address costs a person their files.
 */
import { afterEach, expect, it, vi } from "vitest"

import { lockNetwork } from "../../src/app/lock-network"

const policies = () => [...document.querySelectorAll<HTMLMetaElement>("meta[http-equiv]")].map((meta) => meta.content)

async function locked(connect: string, api: string, page: string) {
  document.head.innerHTML = `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; ${connect}; worker-src 'self'" />`
  vi.stubGlobal("grist", { docApi: { getAccessToken: async () => ({ token: "t", baseUrl: `${api}/api/docs/x` }) } })
  const done = lockNetwork()
  window.dispatchEvent(new MessageEvent("message", { source: window.parent, origin: page }))
  await done
  return policies()[1]
}

afterEach(() => vi.unstubAllGlobals())

it("holds the page to the Grist around it, only where its files surely come from there", async () => {
  const any = "connect-src 'self' https: http: https://tiles.example.com"
  expect(await locked(any, "https://grist.example.com", "https://grist.example.com")).toBe("connect-src 'self' https://grist.example.com https://tiles.example.com")
  expect(await locked(any, "https://api.example.com", "https://grist.example.com")).toBeUndefined()
  // A policy can't name it.
  expect(await locked(any, "http://grist_app:8484", "http://grist_app:8484")).toBeUndefined()
  // Already held to what its spec names.
  expect(await locked("connect-src 'self'", "https://grist.example.com", "https://grist.example.com")).toBeUndefined()
})
