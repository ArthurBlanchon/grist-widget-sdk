import type { GristDocApi } from "../types"

/** An attachment's bytes, their content type, and its address. */
export type GristFetchedAttachmentBlob = {
  blob: Blob
  contentType: string
  /**
   * The file's address, without a token: it downloads in the browser of a
   * person signed in to Grist who may read the document. For a link's
   * `data-address`, copied where the frame saves no file.
   */
  address: string
}

/**
 * Signed Grist download URL for a single attachment id (`getAccessToken` + query auth).
 */
export async function getAttachmentDownloadUrl(
  docApi: GristDocApi,
  attachmentId: number | string,
  options?: { readOnly?: boolean }
): Promise<string> {
  const getAccessToken = docApi.getAccessToken
  if (!getAccessToken) {
    throw new Error("getAccessToken is not available on docApi")
  }
  // The id usually comes from a cell, and the URL carries the document's access
  // token: anything but a row id (e.g. "1/../tables") could aim it at another route.
  const id = String(attachmentId).trim()
  if (!/^[1-9]\d*$/.test(id)) {
    throw new Error(`getAttachmentDownloadUrl: "${attachmentId}" is not an attachment id (a positive integer).`)
  }
  const { token, baseUrl } = await getAccessToken({ readOnly: options?.readOnly ?? false })
  return `${baseUrl}/attachments/${id}/download?auth=${encodeURIComponent(token)}`
}

/** Download attachment bytes as a `Blob` (preferred for large files). */
export async function fetchAttachmentBlob(
  docApi: GristDocApi,
  attachmentId: number | string,
  options?: { readOnly?: boolean }
): Promise<GristFetchedAttachmentBlob> {
  const url = await getAttachmentDownloadUrl(docApi, attachmentId, options)
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Attachment download failed (${response.status})`)
  const contentType = response.headers.get("content-type")?.trim() || "application/octet-stream"
  return { blob: new Blob([await response.arrayBuffer()], { type: contentType }), contentType, address: url.split("?")[0]! }
}
