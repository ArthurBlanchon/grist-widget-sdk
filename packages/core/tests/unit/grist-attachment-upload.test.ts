import { afterEach, describe, expect, it, vi } from "vitest"

import { clearGristAccessTokenCache } from "../../src/sdk/helpers/grist-fetch-with-auth"
import { uploadGristAttachment } from "../../src/sdk/helpers/grist-attachment-upload"
import type { GristDocApi } from "../../src/sdk/types"

describe("uploadGristAttachment", () => {
  afterEach(() => {
    clearGristAccessTokenCache()
    vi.unstubAllGlobals()
  })

  it("POSTs to /attachments with auth query and X-Requested-With", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response("[99]", { status: 200, headers: { "Content-Type": "application/json" } })
    )
    vi.stubGlobal("fetch", fetchMock)

    const docApi = {
      getAccessToken: vi.fn().mockResolvedValue({
        token: "upload-token",
        baseUrl: "https://grist.example/o/docs/api/docs/doc1",
      }),
    } satisfies Pick<GristDocApi, "getAccessToken"> as unknown as GristDocApi

    const file = new File(["data"], "doc.pdf", { type: "application/pdf" })
    const result = await uploadGristAttachment(docApi, file)

    expect(result).toEqual({ ids: [99], firstId: 99 })
    expect(fetchMock).toHaveBeenCalledOnce()
    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(calledUrl).toContain("/attachments")
    expect(calledUrl).toContain("auth=upload-token")
    const headers = new Headers(init.headers)
    expect(headers.get("X-Requested-With")).toBe("XMLHttpRequest")
    expect(headers.has("Authorization")).toBe(false)
    expect(init.method).toBe("POST")
    expect(init.body).toBeInstanceOf(FormData)
  })
})
