# Data Model: Bootstrap LAN Infrastructure & Local HTTPS

**Feature**: `001-bootstrap-lan-infrastructure` | **Date**: 2026-11-23

Phase 1 introduces no customer, attachment, or user tables. The only database table is a diagnostic
probe; everything else is configuration, filesystem layout, or backup metadata.

## Database table: `system_probe`

Stores persistence markers written through the running application. Exists to prove that a write
committed before a restart is still readable afterwards.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | PK, default generated | Returned to the client and used for read-back |
| `label` | `VARCHAR(100)` | NOT NULL | Human label supplied with the write (e.g. `pre-restart`) |
| `payload` | `JSONB` | NOT NULL, default `{}` | Arbitrary small marker content; for diagnostics only |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` | Set by the database |

**Validation rules**

- `label` is trimmed, 1–100 characters; empty labels are rejected with a validation message.
- `payload` is limited to 4 KB serialized; larger payloads are rejected (the probe is not a data store).
- No update or delete endpoint exists in Phase 1; probes are append-only at the API level.
- Created through an Alembic migration so the migration path is exercised from day one.

**Lifecycle**: created on write → readable by id on read → retained until an operator or a later-phase
retention task removes it. Phase 1 never deletes probe rows automatically.

**Volume in acceptance**: the 8,000-record-scale synthetic dataset is generated into this table
(and into the attachment directory as placeholder files) **only** for backup and scale validation, then
removed. It is test data, not a customer model.

## Filesystem layout

| Area | Host location | Container path | Type | Purpose |
|---|---|---|---|---|
| `pgdata` | Docker-managed | `/var/lib/postgresql/data` | Named volume | PostgreSQL 16 data directory |
| Attachments | `D:\CustomerRecords\attachments` | `/data/attachments` | Bind mount | Managed document storage (empty in Phase 1) |
| Legacy import | `D:\CustomerRecords\legacy-import` | `/data/legacy-import` | Bind mount | Read-only staging for legacy files (empty in Phase 1) |
| Backups | `D:\CustomerRecords\backups` | not mounted | Bind mount (host only) | Dated backup sets |
| Caddy state | Docker-managed | `/data` | Named volume | Internal CA root/intermediate and certificates |

**Invariants**

- The attachment and legacy-import directories MUST exist and be non-empty-capable before startup; the
  preflight check fails otherwise (FR-006, SC-007).
- The attachment directory MUST be writable from the backend container; the legacy-import directory
  MUST be readable. The preflight reports which invariant failed.
- Attachment filenames are unique and never overwritten (append-only) so concurrent backup copies are
  consistent. This invariant is established now and relied on in Phase 3.
- The PostgreSQL data directory MUST NOT be bind-mounted from Windows (research D3).

## Configuration (`.env`)

| Key | Type / default | Validation |
|---|---|---|
| `SITE_ADDRESS` | string, default `records.office.lan` | Non-empty; used as the Caddy site name |
| `SITE_IP` | IPv4, optional | Valid IPv4 when set; added as an alternate site name |
| `POSTGRES_DB` | string, default `records` | Non-empty |
| `POSTGRES_USER` | string, default `records` | Non-empty |
| `POSTGRES_PASSWORD` | generated at install | ≥ 20 characters; never committed |
| `BACKUP_DIR` | path, default `D:\CustomerRecords\backups` | Exists and writable by the backup task |
| `BACKUP_RETENTION_DAYS` | integer, default `30` | ≥ 1 |
| `BACKUP_TIME` | `HH:MM`, default `02:00` | Registered in the Task Scheduler by `register-tasks.ps1` |
| `APP_VERSION` | string, set at build | Reported by the status view |

## Backup set (on disk)

A directory named `YYYY-MM-DD_HHMMSS` containing:

| File | Description |
|---|---|
| `database.dump` | `pg_dump` custom-format dump of the application database |
| `attachments.tar` (or copied tree) | Snapshot of the attachment storage area |
| `legacy-import.tar` (or copied tree) | Snapshot of the legacy staging area |
| `manifest.json` | Metadata and result per the schema in `contracts/backup-manifest.schema.json` |
| `README.txt` | Restore pointer to `docs/RUNBOOK.md` |

**State transitions**: `partial` (being written, directory suffixed `.partial`) → `complete` (renamed
into place, manifest `status: "success"`) or `failed` (manifest `status: "failed"`, retained for
diagnosis and excluded from retention counting). Retention deletes the oldest `complete` sets beyond
`BACKUP_RETENTION_DAYS`, never a `failed` or `.partial` set.

## Conceptual entities mapped to artifacts

| Spec entity | Phase 1 realization |
|---|---|
| Deployment Host | The Windows server; recorded in `docs/RUNBOOK.md` (hostname, fixed address, operator) |
| System Part | Compose service; state aggregated by `/api/status` and `docker compose ps` |
| Persistent Store Area | `pgdata` named volume; attachments and legacy-import bind mounts; backups directory |
| Secure System Address | `SITE_ADDRESS` (+ optional `SITE_IP`), Caddy internal CA, per-device trust recorded in `docs/DEVICE-TRUST.md` |
| Backup Set | Dated directory + `manifest.json` described above |
| Deployment Record | `docs/RUNBOOK.md` and `docs/DEVICE-TRUST.md` |

## Relationships

```mermaid
erDiagram
    SYSTEM_PROBE {
        uuid id PK
        varchar label
        jsonb payload
        timestamptz created_at
    }
    BACKUP_SET ||--|| MANIFEST : "describes"
    BACKUP_SET ||--|| DATABASE_DUMP : "contains"
    BACKUP_SET ||--|| ATTACHMENT_SNAPSHOT : "contains"
    BACKUP_SET ||--|| LEGACY_SNAPSHOT : "contains"
    PERSISTENT_STORE_AREA ||--o{ BACKUP_SET : "is captured by"
```
