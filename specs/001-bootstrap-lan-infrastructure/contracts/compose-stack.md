# Contract: Compose Stack

**File**: `docker-compose.yml` | **Platform**: Windows 10/11 Pro, Docker Desktop (WSL2 engine)

## Services

| Service | Image / build | Published ports | Purpose | Healthcheck |
|---|---|---|---|---|
| `caddy` | `caddy:2` (custom `caddy/Dockerfile` optional) | `80:80`, `443:443` | TLS termination, routing, internal CA | `wget --no-check-certificate -qO- https://localhost/healthz` |
| `frontend` | built from `frontend/Dockerfile`, served by nginx | none | Static React status page | `wget -qO- http://localhost/` |
| `backend` | built from `backend/Dockerfile` | none | FastAPI; health, status, probe | `python -c` HTTP call to `/healthz` |
| `db` | `postgres:16` | none | Data store | `pg_isready -U $POSTGRES_USER` |
| `preflight` | same image as `backend`, one-shot | none | Validate storage areas, then exit 0 or non-zero | n/a (`restart: "no"`) |

Rules:
- Only `caddy` publishes ports. `backend`, `frontend`, and `db` are reachable only on the internal
  Compose network.
- `backend` and `db` use `restart: unless-stopped`; `caddy` and `frontend` likewise. `preflight` is
  `restart: "no"`.
- Startup order: `db` healthy → `preflight` completed successfully → `backend` healthy → `frontend`
  healthy → `caddy` starts routing.
- If `preflight` exits non-zero, `backend` MUST NOT start; the failing area name is printed to
  `docker compose logs preflight` and surfaced by the runbook.

## Volumes

| Name | Type | Source → target | Notes |
|---|---|---|---|
| `pgdata` | named volume | Docker-managed → `/var/lib/postgresql/data` | Required; bind mount from Windows is not supported (research D3) |
| `caddy_data` | named volume | Docker-managed → `/data` | Persists the internal CA across rebuilds |
| `caddy_config` | named volume | Docker-managed → `/config` | Persists Caddy configuration state |
| attachments | bind | `${DATA_ROOT}/attachments` → `/data/attachments` | Must exist; preflight checks writability |
| legacy | bind | `${DATA_ROOT}/legacy-import` → `/data/legacy-import:ro` | Read-only; preflight checks readability |

`${DATA_ROOT}` defaults to `D:/CustomerRecords`. The backups directory is used only by host scripts and
is not mounted into containers.

## Environment contract

Backend reads: `DATABASE_URL` (composed from `POSTGRES_*`), `APP_VERSION`, `ATTACHMENT_ROOT`,
`LEGACY_IMPORT_ROOT`, `PROBE_MAX_PAYLOAD_BYTES`.

Caddy reads: `SITE_ADDRESS`, optional `SITE_IP` (template-rendered into the `Caddyfile`).

## Required commands (contract used by scripts)

```text
docker compose up -d --build        # start everything
docker compose ps                    # part states
docker compose logs --tail=100 <svc> # diagnostics
docker compose down                  # stop, keep volumes and bind mounts
docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt <dest>
```

`docker compose down -v` is destructive and MUST NOT appear in the runbook except in the documented
reset procedure.

## Caddy routes

| Route | Target |
|---|---|
| `/api/*` | `backend:8000` |
| `/healthz`, `/readyz` | `backend:8000` |
| everything else | `frontend:80` |

Caddy issues certificates for `SITE_ADDRESS` and, when set, `SITE_IP`, using `tls internal`.
