# Research: Bootstrap LAN Infrastructure & Local HTTPS

**Feature**: `001-bootstrap-lan-infrastructure` | **Date**: 2026-11-23

All spec clarifications were resolved before planning. The items below record the design decisions
taken for Phase 1, with the alternatives considered. Sources are noted where the claim is external.

## D1. Container runtime and platform

**Decision**: Docker Desktop with the WSL2 engine on Windows 10/11 Pro (all-users install), orchestrated
by Docker Compose v2.

**Rationale**: The operator is Windows-based, the legacy file paths in the project plan are Windows
paths, and Compose gives one documented startup path. Linux containers keep the stack portable.

**Alternatives considered**: Native Docker Engine on Windows Server (does not run Linux containers);
a dedicated Linux server (would change the agreed host OS and the runbook).

## D2. Automatic start after boot / power loss

**Decision**: Containers use `restart: unless-stopped`; Docker Desktop is launched at boot by a Windows
Task Scheduler task (`Docker Desktop.exe --headless`, "run with highest privileges", 30 s delay), with
a documented fallback of automatic sign-in plus "start Docker Desktop when you sign in".

**Rationale**: Docker Desktop's own auto-start option triggers at **user sign-in**, and with the WSL2
engine no Windows service starts the engine at boot. A startup-triggered scheduled task is the only
practical mechanism on the agreed host. The fallback exists because this path is not vendor-supported
and must be proven during acceptance.

**Alternatives considered**: Rely on "start at sign-in" only (fails the no-operator-action criterion);
run Docker Engine in a WSL distro as a boot service (more moving parts, still needs a boot trigger);
a Hyper-V Linux VM that starts at boot (heavier, outside the agreed platform).

**Risk**: Docker Desktop is a desktop product, not a server runtime; a vendor update could change
behaviour. Mitigation: acceptance test SC-009, pinned Docker Desktop version, runbook fallback.

## D3. PostgreSQL storage location

**Decision**: PostgreSQL 16 data lives on a Docker **named volume** (`pgdata`). Attachments,
legacy-import staging, and backups live on host bind mounts.

**Rationale**: Docker Desktop shares Windows folders into the Linux VM with a filesystem bridge that
cannot apply the ownership and `fsync` semantics PostgreSQL requires; initialisation fails with
permission/`fsync` errors. A named volume keeps the database inside the Linux VM and avoids this
class of failure. The constitution allows volumes or bind mounts.

**Alternatives considered**: Bind mount for `PGDATA` (documented `chown`/`fsync` failures on Windows);
raw file copy of `PGDATA` for backups (unsafe across versions and while running).

## D4. TLS / certificate model

**Decision**: Caddy 2 with its internal CA (`tls internal`, `skip_install_trust` in the container).
The root certificate is exported from the container
(`/data/caddy/pki/authorities/local/root.crt`) and installed on each device; Windows devices use
`certutil -addstore -f "ROOT"`, Android uses Settings → Security → Install certificate, iOS uses the
downloaded profile plus "Certificate Trust Settings".

**Rationale**: No public CA, domain, or internet access is available at runtime. Caddy's internal CA is
built in, rotates leaf certificates automatically, and gives mobile browsers a secure origin for
camera access once the root is trusted. A Caddy container cannot install trust into client devices,
so per-device trust is an explicit, documented step.

**Alternatives considered**: `mkcert` (extra tooling, still a local CA to distribute); public
certificate via DNS-01 (needs a domain and internet); self-signed certificate without a CA (every leaf
must be trusted manually and breaks on renewal).

## D5. LAN address scheme

**Decision**: Caddy serves both a stable hostname (default `records.office.lan`, configurable via
`SITE_ADDRESS`) and, when configured, the server's fixed IPv4 address. The runbook documents reserving
a fixed address in the router and adding a DNS/hosts entry for the hostname. The certificate covers
both names.

**Rationale**: Hostname-based URLs survive address changes less painfully and read well in bookmarks;
serving the fixed IP as an alternate name means a device can still connect if name resolution is not
yet set up. mDNS `.local` was avoided because Windows and Android resolution is inconsistent.

**Alternatives considered**: mDNS `.local` only; IP-only (breaks if the address changes and produces
hostname-less bookmarks); a full internal DNS server (out of scope).

## D6. Status view and persistence probe

**Decision**: The backend exposes `/healthz` (liveness), `/readyz` (database readiness), `GET /api/status`
(aggregated part states, server time, disk free, version), and `POST/GET /api/probe` backed by a single
`system_probe` table. The React status page displays these and offers probe write/read.

**Rationale**: This is the smallest set that lets an operator see each part's state and proves that a
write survives a restart. Keeping the probe out of the business schema avoids designing the customer
model prematurely.

**Alternatives considered**: Framework-native health endpoints only (cannot prove persistence);
a filesystem-only probe (would not prove the database volume survives); a full admin health dashboard
(out of scope for Phase 1).

## D7. Startup preflight and fail-fast storage checks

**Decision**: A `preflight` one-shot service (and the backend entrypoint) validates required
directories and write access, then runs migrations. If validation fails, the stack reports the
affected area and stops rather than starting with empty storage.

**Rationale**: FR-006 and SC-007 require refusing to start on missing or read-only storage. Docker
Compose does not express "directory must exist and be writable" natively, so an explicit check is
needed. Running it once and gating the backend on success avoids repeated checks.

**Alternatives considered**: Checks inside every service (duplicated, inconsistent messages);
a missing bind mount auto-created silently by Docker (violates the requirement).

## D8. Backup and restore design

**Decision**: `scripts/backup.ps1` produces a dated backup set containing a logical PostgreSQL dump
(`pg_dump -Fc`), a copy of the attachment and legacy-import directories, and a `manifest.json`. Sets are
written to a `.partial` directory and renamed on success. Nightly runs are registered in Task
Scheduler (default 02:00). `scripts/restore.ps1` pauses the application services, restores the dump and
files, then restarts. Retention keeps the 30 most recent successful sets and prunes older ones.

**Rationale**: A logical dump is version-safe and transactionally consistent; attachments are
append-only with unique names in Phase 1, so copying them while the system runs yields a consistent set
(new files are unreferenced orphans at worst, never a missing reference). Manifest + atomic rename make
failures visible and prevent half-written sets from looking valid.

**Alternatives considered**: Stopping the stack for backups (violates "must not interrupt usage");
filesystem snapshot of `PGDATA` (portability and consistency issues); copying only the database
(loses attachments).

**Note for later phases**: Once attachment deletion exists (Phase 3), the dump-then-copy order can
reference a file deleted mid-backup. Phase 3 must either defer deletes outside the backup window or
use tombstones; this is recorded as a follow-up, not implemented here.

## D9. Service topology and network exposure

**Decision**: Four services. `caddy` publishes 80/443; `frontend` (nginx) and `backend` are reachable
only on the internal Compose network; `db` is never published. Caddy routes `/api/*` to the backend and
everything else to the frontend.

**Rationale**: Only the TLS front door should be reachable from the LAN, which limits the blast radius
of the temporary unauthenticated endpoints and keeps the database unexposed. Matches the plan's four
services.

**Alternatives considered**: Publishing the backend port (bypasses TLS and weakens the Phase 1
exception); serving the frontend from Caddy's filesystem (fewer services but diverges from the plan's
stated topology).

## D10. Logging and diagnostics

**Decision**: Structured JSON logs to stdout, collected by Docker; `scripts/status.ps1` prints service
states and the last error lines; the status view surfaces server time and free disk space.

**Rationale**: Satisfies FR-013 and SC-008 without adding a logging stack. Server time in the status
view addresses clock drift while offline (spec edge case).

**Alternatives considered**: ELK/Loki stack (operational overhead out of proportion to a single
office server).

## D11. Testing strategy

**Decision**: Unit tests for storage checks, status aggregation, and probe logic; contract tests for
the HTTP shapes and manifest schema; an acceptance suite that can start/stop the Compose stack, restart
it, block outbound internet, and run backup/restore against an 8,000-record-scale synthetic dataset.
PowerShell acceptance scripts mirror the operator runbook for handover verification.

**Rationale**: The phase's risks are lifecycle and operational, not algorithmic; tests must exercise
containers, restarts, and offline conditions rather than mocks.

**Alternatives considered**: Browser end-to-end automation (valuable but adds a heavy dependency for a
status page; can be added in Phase 2 with real screens).

## D12. Secrets and configuration

**Decision**: Configuration via `.env` (generated from `.env.example`); the PostgreSQL password is
generated at install and stored only in `.env` and, when used, the Windows Credential Manager for the
backup task. `.env` and `data/` are gitignored.

**Rationale**: Keeps credentials out of the repository while remaining operable by a non-developer.

**Alternatives considered**: Docker secrets (needs Swarm, which is out of scope); hard-coded defaults
(insecure).
