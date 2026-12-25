import type { GristDocApi } from "../types"
import { fetchWithGristAuth } from "./grist-fetch-with-auth"

/** The attachments an upload created, by id: what an Attachments cell holds. */
export type GristAttachmentUploadResult = {
  /** Every id Grist gave, in the order of the files. */
  ids: number[]
  /** The first, for a single file. */
  firstId: number
}

const UPLOAD_HEADERS = {
  "X-Requested-With": "XMLHttpRequest",
  Accept: "application/json",
} as const

/**
 * Upload a file to the current document via `POST /attachments`.
 *
 * Uses `getAccessToken({ readOnly: false })` and `?auth=` (see Grist widget docs).
 * Requires document **full** access in the widget.
 */
export async function uploadGristAttachment(
  docApi: GristDocApi,
  file: Blob | File,
  options?: { fileName?: string }
): Promise<GristAttachmentUploadResult> {
  const form = new FormData()
  const fileName =
    options?.fileName ?? (file instanceof File && file.name ? file.name : "upload")
  form.append("upload", file, fileName)

  // The page's own policy and Grist's CORS fail a request the same way: only this event tells them apart.
  let ownPolicy = false
  const onRefusal = ({ disposition, effectiveDirective, blockedURI }: SecurityPolicyViolationEvent) => {
    ownPolicy ||= disposition === "enforce" && effectiveDirective === "connect-src" && blockedURI.includes("/attachments")
  }
  document.addEventListener("securitypolicyviolation", onRefusal)

  let response: Response
  try {
    response = await fetchWithGristAuth(docApi, "/attachments", {
      method: "POST",
      body: form,
      readOnly: false,
      headers: UPLOAD_HEADERS,
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (/failed to fetch/i.test(msg)) {
      // The event comes just after the failure.
      await new Promise((resolve) => setTimeout(resolve))
      if (ownPolicy) {
        throw new Error(
          "Attachment upload was blocked by the widget's own Content Security Policy, which doesn't allow Grist. A widget built with create-grist-widget allows it in the front matter of its SPEC.md: `csp: connect-src grist`.",
          { cause: err }
        )
      }
      const widgetOrigin =
        typeof globalThis.location !== "undefined"
          ? globalThis.location.origin
          : "this widget origin"
      throw new Error(
        `Attachment upload was blocked by the Grist host (CORS). The browser could not POST from ${widgetOrigin} to the document API. If upload worked from a dev URL (e.g. ngrok) but fails after deploy, add the new widget URL to your Grist server CORS allowlist (see grist-core#2040).`,
        { cause: err }
      )
    }
    throw err
  } finally {
    document.removeEventListener("securitypolicyviolation", onRefusal)
  }

  const raw = await response.text()
  if (!response.ok) {
    throw new Error(
      raw.trim()
        ? `Attachment upload failed (${response.status}): ${raw.slice(0, 200)}`
        : `Attachment upload failed (${response.status})`
    )
  }

  // Grist answers with the ids alone: `[42]`.
  const ids = JSON.parse(raw) as number[]
  return { ids, firstId: ids[0]! }
}
