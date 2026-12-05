import assert from "node:assert/strict"
import { createVerify, generateKeyPairSync } from "node:crypto"
import { test } from "node:test"

import { appJwt, installationToken, parsePermissions } from "./github-app.mjs"

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } })

test("the App's JWT is signed with its key, and short-lived", () => {
  const now = Date.parse("2026-12-05T00:00:00Z")
  const [head, body, signature] = appJwt("123", privateKey, now).split(".")
  assert.ok(createVerify("RSA-SHA256").update(`${head}.${body}`).verify(publicKey, signature, "base64url"))
  const claims = JSON.parse(Buffer.from(body, "base64url").toString())
  assert.deepEqual(claims, { iat: now / 1000 - 60, exp: now / 1000 + 480, iss: "123" })
  assert.throws(() => appJwt("abc", privateKey), /not a number/)
})

test("permissions are named, each read or write", () => {
  assert.deepEqual(parsePermissions(["checks=write", "contents=read"]), { checks: "write", contents: "read" })
  assert.throws(() => parsePermissions(["checks=admin"]), /not a permission/)
  assert.throws(() => parsePermissions([]), /at least one/)
})

test("the token is for this repository only, with only the permissions asked", async () => {
  const calls = []
  const fetch = async (url, init = {}) => {
    calls.push({ url, init })
    if (url.endsWith("/installation")) return { ok: true, json: async () => ({ id: 42 }) }
    return { ok: true, json: async () => ({ token: "ghs_x" }) }
  }
  assert.equal(await installationToken({ appId: "1", key: privateKey, repo: "o/r", permissions: { checks: "write" }, fetch }), "ghs_x")
  assert.equal(calls[1].url, "https://api.github.com/app/installations/42/access_tokens")
  assert.deepEqual(JSON.parse(calls[1].init.body), { repositories: ["r"], permissions: { checks: "write" } })
  await assert.rejects(installationToken({ appId: "1", key: privateKey, repo: "o/r", permissions: {}, fetch: async () => ({ ok: false, status: 404 }) }), /isn't installed/)
  await assert.rejects(installationToken({ appId: "1", key: privateKey, repo: "bad", permissions: {}, fetch }), /owner\/name/)
})
