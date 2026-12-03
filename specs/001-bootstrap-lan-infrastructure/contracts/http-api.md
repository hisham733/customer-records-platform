# Contract: Phase 1 HTTP API

**Base URL**: `https://<SITE_ADDRESS>` (Caddy terminates TLS)
**Scope**: Diagnostic and persistence only. No customer, attachment, Excel, or user endpoints exist in
Phase 1.

All responses are JSON unless stated. All timestamps are ISO 8601 with an offset.

## GET `/healthz`

Liveness of the backend process. Does not touch the database.

- **200** `{"status":"ok","version":"<APP_VERSION>"}`
- No other status codes.

## GET `/readyz`

Readiness: the database answers a trivial query.

- **200** `{"status":"ready","database":"ok"}`
- **503** `{"status":"not_ready","database":"unavailable","detail":"<short reason>"}`

## GET `/api/status`

Aggregated view for the operator status page.

- **200**

```json
{
  "version": "0.1.0",
  "server_time": "2026-11-23T18:12:04+08:00",
  "parts": {
    "backend":  {"state": "running", "detail": null},
    "database": {"state": "running", "detail": null},
    "attach_store": {"state": "running", "detail": null, "path": "/data/attachments"},
    "legacy_import": {"state": "running", "detail": null, "path": "/data/legacy-import"}
  },
  "disk_free_bytes": 187654321000,
  "offline_ok": true
}
```

- **503** when any part is `failed`; the body keeps the same shape so the page can still render.

Rules:
- `parts.*.state` is one of `running`, `failed`, `unknown`.
- `detail` is a short, non-sensitive sentence naming the failed area (never a stack trace or path
  outside the mounted areas).
- `disk_free_bytes` is the free space on the volume that holds the attachment area.
- `server_time` reflects the server clock, not the client's.

## POST `/api/probe`

Writes a persistence marker.

Request body:

```json
{ "label": "pre-restart", "payload": {"note": "acceptance run 1"} }
```

- `label`: required, trimmed, 1–100 chars.
- `payload`: optional object, ≤ 4 KB serialized.

Responses:
- **201** `{"id":"<uuid>","label":"pre-restart","created_at":"2026-11-23T18:13:11+08:00"}`
- **422** `{"detail":[{"loc":["body","label"],"msg":"...","type":"..."}]}` for validation failure
  (empty label, oversized payload, wrong types).
- **503** `{"detail":"database unavailable"}` when the write cannot be committed.

## GET `/api/probe/{id}`

Reads a marker back.

- **200** `{"id":"<uuid>","label":"pre-restart","payload":{...},"created_at":"..."}`
- **404** `{"detail":"probe not found"}`
- **503** `{"detail":"database unavailable"}`

## GET `/api/probe/latest`

Returns the most recent marker, or **404** when none exists. Same item shape as above.

## Security note (Phase 1 exception)

These endpoints are unauthenticated by design for Phase 1 (see plan Complexity Tracking). They expose
no customer data, publish nothing but the probe's own content, and are reachable only through the LAN
TLS front door. Phase 2 MUST place `/api/probe` behind authentication and remove or restrict public
`/api/status` detail.
