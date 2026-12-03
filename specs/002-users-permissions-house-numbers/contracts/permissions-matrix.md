# Contract: Permission Matrix

## Flags and canonical order

| # | Flag | Protects | Auto-view |
|---|---|---|---|
| 1 | `customers.view` | Reading the customer list and a customer record | — |
| 2 | `customers.create` | Creating a customer | adds `customers.view` |
| 3 | `customers.edit` | Changing a customer | adds `customers.view` |
| 4 | `customers.delete` | Deleting a customer | adds `customers.view` |
| 5 | `attachments.view` | Opening and downloading attachments | — |
| 6 | `attachments.upload` | Uploading or scanning a document | adds `attachments.view` |
| 7 | `attachments.delete` | Deleting an attachment | adds `attachments.view` |
| 8 | `excel.export` | Exporting customer data | adds `customers.view` |
| 9 | `excel.import` | Importing customer data | none in this phase |

`excel.import` has no view dependency in this phase; the dependency is decided with the Phase 4 import
design.

## Endpoint map

| Endpoint | Requirement | Notes |
|---|---|---|
| `GET /healthz` | public | Liveness only; version string |
| `GET /readyz` | public | Database readiness only |
| `GET /api/status` | any authenticated user | Part states, server time, disk free; no probe |
| `GET /api/auth/me` | any authenticated user | Allowed during forced password change |
| `POST /api/auth/logout` | any authenticated user (or none) | Idempotent |
| `POST /api/auth/change-password` | any authenticated user | Allowed during forced password change |
| `GET/POST/PATCH/DELETE /api/users*` | administrator | Standard users always 403 |
| Probe endpoints | removed | Any request returns 404 |

Phase 3 endpoints will use these requirements:

| Future endpoint | Requirement |
|---|---|
| Customer list / detail | `customers.view` |
| Create customer | `customers.create` (and view by auto-grant) |
| Edit customer | `customers.edit` |
| Delete customer | `customers.delete` |
| Attachment download | `attachments.view` |
| Attachment upload / scan | `attachments.upload` |
| Attachment delete | `attachments.delete` |
| Excel export | `excel.export` |
| Excel import | `excel.import` |

## Enforcement rules

1. The backend is the only authority. Screen hiding is cosmetic.
2. Administrator role bypasses permission checks but still requires a session.
3. A standard user's effective set is exactly the stored, normalized array; no implicit permissions.
4. A refused action names the missing permission in `context.missing_permission` and performs no part
   of the operation.
5. Permission changes take effect on the next request because every request re-reads the user row.
6. A user with `must_change_password = true` may only call `GET /api/auth/me`,
   `POST /api/auth/logout`, and `POST /api/auth/change-password`; everything else returns
   `password_change_required`.

## Status endpoint shape (unchanged from Phase 1, now protected)

```json
{
  "version": "0.2.0",
  "server_time": "2026-11-23T18:12:04+08:00",
  "parts": {
    "backend": {"state": "running", "detail": null},
    "database": {"state": "running", "detail": null},
    "attach_store": {"state": "running", "detail": null, "path": "/data/attachments"},
    "legacy_import": {"state": "running", "detail": null, "path": "/data/legacy-import"}
  },
  "disk_free_bytes": 187654321000,
  "offline_ok": true
}
```

Unauthenticated requests receive **401** `not_authenticated` with no part details.
