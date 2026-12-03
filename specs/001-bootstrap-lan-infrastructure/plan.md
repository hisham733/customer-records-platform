# Implementation Plan: Bootstrap LAN Infrastructure & Local HTTPS

**Branch**: `001-bootstrap-lan-infrastructure` | **Date**: 2026-11-23 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/001-bootstrap-lan-infrastructure/spec.md`

## Summary

Deliver the Phase 1 platform for the Customer Records & Document Attachment System: a Docker Compose
stack on a Windows 10/11 Pro office server that runs a PostgreSQL data store, a FastAPI application
service, a React web interface, and a Caddy reverse proxy with a locally trusted HTTPS certificate so
phones on the LAN can use the camera. The stack starts automatically on boot, persists all data
outside replaceable containers, exposes a status view plus a persistence probe, and ships nightly and
on-demand backups with 30-day retention. No customer, attachment, Excel, or permission features are
implemented in this phase; those arrive in Phases 2–4.

## Technical Context

**Language/Version**: Python 3.12 (backend); TypeScript 5.x with React 18 (frontend)

**Primary Dependencies**: FastAPI + Uvicorn, SQLAlchemy 2 + Alembic, psycopg 3; React, Vite, Tailwind
CSS; Caddy 2 (reverse proxy, internal CA); nginx (static frontend serving); PostgreSQL 16

**Storage**: PostgreSQL 16 data on a Docker **named volume** (bind mounts from Windows cannot satisfy
PostgreSQL ownership/`fsync` requirements); attachments and legacy-import staging on Windows bind
mounts under `D:\CustomerRecords\`; backups on the same or an attached backup location

**Testing**: pytest + httpx for backend and contract tests; Vitest for frontend unit smoke tests;
pytest-based acceptance suite that drives `docker compose` for restart, power-loss simulation, offline
operation, and backup/restore; PowerShell scripts for operator-facing acceptance

**Target Platform**: Windows 10/11 Pro host running Docker Desktop (WSL2 engine); LAN clients on
desktop browsers and Android/iOS mobile browsers

**Project Type**: Web application (frontend + backend + database + reverse proxy)

**Performance Goals**: 100% of parts healthy within 3 minutes of boot; status view renders within 2
seconds from a LAN device; nightly backup of an 8,000-record-scale test dataset completes without
interrupting the status/probe workload

**Constraints**: One-time internet access allowed at install only; fully offline afterwards;
locally issued TLS certificate trusted per device; 30-day backup retention; no business endpoints or
customer data model in this phase; worker processes must never be published directly to the LAN

**Scale/Scope**: 4 services (`caddy`, `frontend`, `backend`, `db`); one named volume; three bind-mount
directories; ~8,000-record-scale synthetic dataset used only for backup/scale validation

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Standard | Gate | Status |
|---|---|---|
| I. Local-First LAN & Docker Operation | Deployable via Docker Compose; all persistent data in named volumes/bind mounts; local HTTPS/TLS enabled | PASS — Compose stack, named volume for PostgreSQL, bind mounts for attachments/legacy/backups, Caddy internal CA |
| II. House Number Identity & Normalization | No change to identity rules | N/A — no customer model in Phase 1; schema is limited to a `system_probe` table |
| III. Multi-Attachment Integrity & 30 MB Limit | No upload path introduced | N/A — uploads/scans are Phase 3; the 30 MB constant is not implemented early |
| IV. Non-Destructive Excel Sync & Resilient File Ingestion | No Excel path introduced | N/A — Phase 4 |
| V. Explicit Role & Granular Permission Enforcement | Every protected action enforced on the backend | **JUSTIFIED EXCEPTION** — Phase 1 has no authentication; the status view and probe are unauthenticated. Mitigations: LAN-bound ports, Windows Firewall restriction, no business data touched, documented as temporary and removed/replaced in Phase 2. See Complexity Tracking. |
| Scale Readiness (8,000+) | Scale validated for the phase's scope | PASS — backup/restore validated on an 8,000-record-scale synthetic dataset |
| Predictable Error Handling | Clear, actionable failures | PASS — preflight storage/permission checks, health/status view, structured failure logs |
| Backup Discipline | Automated DB + attachment backup documented and supported | PASS — nightly and on-demand backup with manifest, 30-day retention, documented restore |

**Gate result**: PASS with one documented, time-boxed exception (Principle V, Phase 1 only).

**Post-design re-check (after Phase 1 artifacts)**: PASS, unchanged. The design keeps all persistent
data in a named volume or bind mounts, terminates TLS locally with an internal CA, introduces no
customer/house-number/attachment/Excel code, and confines the unauthenticated surface to the two
diagnostic endpoints recorded above. No new violations were introduced by `research.md`,
`data-model.md`, `contracts/`, or `quickstart.md`.

## Project Structure

### Documentation (this feature)

```text
specs/001-bootstrap-lan-infrastructure/
├── plan.md              # This file (/speckit.plan command output)
├── research.md          # Phase 0 output (/speckit.plan command)
├── data-model.md        # Phase 1 output (/speckit.plan command)
├── quickstart.md        # Phase 1 output (/speckit.plan command)
├── contracts/           # Phase 1 output (/speckit.plan command)
│   ├── http-api.md
│   ├── compose-stack.md
│   ├── operator-scripts.md
│   └── backup-manifest.schema.json
└── tasks.md             # Phase 2 output (/speckit.tasks command - NOT created by /speckit.plan)
```

### Source Code (repository root)

```text
docker-compose.yml
.env.example
.gitignore
Caddyfile
caddy/
└── Dockerfile

backend/
├── app/
│   ├── main.py
│   ├── config.py
│   ├── database.py
│   ├── api/
│   │   ├── health.py          # /healthz, /readyz
│   │   ├── status.py          # /api/status
│   │   └── probe.py           # /api/probe
│   ├── models/
│   │   └── system_probe.py
│   ├── services/
│   │   ├── storage.py         # storage area validation and writability probes
│   │   └── status.py          # part aggregation, server time, disk free
│   └── logging_config.py
├── alembic/
│   ├── env.py
│   └── versions/
├── tests/
│   ├── contract/
│   ├── integration/
│   └── unit/
├── entrypoint.sh              # preflight checks, then run migrations + server
└── Dockerfile

frontend/
├── src/
│   ├── pages/StatusPage.tsx
│   ├── components/ProbePanel.tsx
│   └── lib/api.ts
├── tests/
├── index.html
└── Dockerfile                 # build then serve with nginx

scripts/
├── start.ps1
├── stop.ps1
├── status.ps1
├── export-ca.ps1
├── backup.ps1
├── restore.ps1
└── register-tasks.ps1         # Windows Task Scheduler: boot start + nightly backup

tests/acceptance/
├── conftest.py
├── test_startup_and_health.py
├── test_persistence_restart.py
├── test_offline_operation.py
└── test_backup_restore.py

docs/
├── RUNBOOK.md
└── DEVICE-TRUST.md

data/                          # host-mounted; gitignored except .gitkeep
├── attachments/
├── legacy-import/
└── backups/
```

**Structure Decision**: Web application layout (Option 2) with a Python backend and a React frontend,
plus infrastructure directories for the reverse proxy, operator scripts, documentation, and
acceptance tests. PostgreSQL data is Docker-managed; only attachment, legacy-import, and backup
directories are host bind mounts.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Unauthenticated status/probe endpoints (Principle V) | Phase 1 must prove health and persistence before authentication exists; the probe is the phase's only write path | Adding auth now would pull Phase 2 user and permission work into Phase 1 and require a user model the spec excludes. Instead: ports bound to LAN only via Windows Firewall, no business data, probe removed or placed behind auth when Phase 2 lands. |
| PostgreSQL data on a Docker named volume instead of a host bind mount | Docker Desktop on Windows cannot provide PostgreSQL's required `chown`/`fsync` semantics on a bind mount; the database fails to initialise | A bind mount was rejected after confirming documented Windows permission and `fsync` failures; the constitution permits named volumes, and backups use logical dumps rather than raw data-directory copies. |
| Single-server deployment without HA | The constitution targets one LAN office server; HA clustering is explicitly out of scope | Multi-node orchestration was rejected as unnecessary complexity for the site and outside Phase 1 acceptance. |
