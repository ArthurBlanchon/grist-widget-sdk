# Attachments & REST (/docs/sdk/guide/attachments-and-rest)

When you need data the plugin API doesn't expose directly — attachment bytes, SQL queries, the document's REST endpoints — the SDK gives you a signed `fetch` that handles authentication for you.

## Access tokens [#access-tokens]

Grist's short-lived access tokens authorize REST calls against the current
document. The SDK gets them for you: `w.fetchWithAuth(...)`,
`w.getAttachmentUrl(...)`, `w.fetchAttachmentBlob(...)` and
`w.uploadAttachment(...)` each attach one. Tokens are cached briefly (~45 s)
per `readOnly` flag; on a 401 the cache clears and the call is retried once.
A token only ever goes to the document's own Grist instance: an absolute URL
on another origin throws instead of leaking it.

### Widget tokens vs API keys [#widget-tokens-vs-api-keys]

Grist documents two REST credentials:

| Credential | Use case | How to send it |
| --- | --- | --- |
| **Widget access token** | Custom widgets (what the SDK's REST members use) | Query parameter `?auth=<token>` on URLs under `baseUrl` — [Grist `AccessTokenResult`](https://support.getgrist.com/code/interfaces/grist_plugin_api.AccessTokenResult/) |
| **API key** | Server scripts, curl, integrations | `Authorization: Bearer <API-KEY>` — [REST API usage](https://support.getgrist.com/rest-api/) |

Never put an API key in widget code. The SDK attaches widget tokens as `?auth=` for all browser REST calls (downloads and uploads).

## REST `fetch` [#rest-fetch]

```ts
const response = await w.fetchWithAuth("/sql", {
  method: "POST",
  body: JSON.stringify({ sql: "SELECT * FROM Tasks LIMIT 10" }),
  headers: { "Content-Type": "application/json" },
})
const data = await response.json()
```

`path` may be:

- An absolute URL (`https://...`) on the document's own Grist instance —
  used as-is. Any other origin is refused: the token travels in the URL, and
  must never reach another host. Use plain `fetch()` for those.
- A path with leading `/` — resolved against the token's `baseUrl`, the document's API root (`…/api/docs/<docId>`).
- A relative path — treated as `/${path}`.

For all methods (including `POST` uploads), the widget access token is appended as `?auth=` (Grist’s documented widget pattern). The SDK does **not** send `Authorization: Bearer` with access tokens from the browser; use API keys only outside widgets.

Pass `readOnly: true` when calling read-only endpoints; the token is scoped lower and stays valid longer.

```ts
await w.fetchWithAuth("/tables/Tasks/records", { readOnly: true })
```

## Attachments [#attachments]

A column of type `Attachments` holds its files' ids: `w.mappedRecord.Photos`
is a list of numbers, `[12, 13]`.

### Upload [#upload]

With `requiredAccess: "full"`. Uploading stores the file in the document;
its id then goes in a cell:

```tsx
import { defineGristWidget } from "grist-widget-sdk"

const widget = defineGristWidget({
  requiredAccess: "full",
  columns: [{ name: "Photos", type: "Attachments" }],
})

export function AddPhoto() {
  const w = widget.useGrist()
  const row = w.mappedRecord
  if (!row) return <p>Select a row.</p>

  const add = async (file: File) => {
    const { firstId } = await w.uploadAttachment(file)
    await w.updateRecord(row.id, { Photos: [...(row.Photos ?? []), firstId] })
  }

  return <input type="file" disabled={w.actionStatus === "running"} onChange={(e) => e.target.files?.[0] && add(e.target.files[0])} />
}
```

Name the row, `row.id`: by the time the file is uploaded, the person may have
selected another. Take no other file meanwhile: it would be added to the list
as it was before the first.

#### A built widget's policy [#a-built-widgets-policy]

A built widget may call Grist's REST API only once its `SPEC.md` says so, with
`csp: connect-src grist` ([The build](/docs/cli#the-build)). `pnpm dev` works
without it.

#### Cross-origin widgets (CORS) [#cross-origin-widgets-cors]

If the widget is hosted on a different origin than Grist (e.g. `localhost:5173`, ngrok), the browser blocks REST unless the Grist server allows your widget origin and headers such as `X-Requested-With`. A failed preflight often shows as `TypeError: Failed to fetch` with no HTTP status. See [grist-core#2040](https://github.com/gristlabs/grist-core/issues/2040) for operator notes.

### Signed URL only [#signed-url-only]

```ts
const url = await w.getAttachmentUrl(12, { readOnly: true })
// Use the URL directly in <img src={url} />, <a download href={url} />, etc.
```

### Blob (preferred for large files) [#blob-preferred-for-large-files]

```ts
const { blob, contentType } = await w.fetchAttachmentBlob(12)
const objectUrl = URL.createObjectURL(blob)
// remember to URL.revokeObjectURL(objectUrl) when unmounting
```

## Required access level [#required-access-level]

You need at least `requiredAccess: "read table"` for read-only tokens, and `requiredAccess: "full"` for read-write REST. Set it in the widget's declaration (`defineGristWidget`).

## Error handling [#error-handling]

Both `fetchWithAuth` and attachment helpers throw on non-2xx responses with a generic message. For richer handling, inspect the `Response` yourself:

```ts
const response = await w.fetchWithAuth("/tables/Tasks/records", { readOnly: true })
if (!response.ok) {
  const body = await response.text()
  throw new Error(`Grist REST failed (${response.status}): ${body}`)
}
```

For the 401 retry path, the SDK's internal token cache is cleared automatically — your code keeps working after a brief renewal.