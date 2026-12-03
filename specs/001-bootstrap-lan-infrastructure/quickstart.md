# Quickstart & Acceptance Guide: Bootstrap LAN Infrastructure

**Feature**: `001-bootstrap-lan-infrastructure` | **Date**: 2026-11-23

This guide proves the phase end-to-end on the reference Windows server. It is a run/validation guide,
not an implementation tutorial. Shapes and endpoint details live in
[`contracts/`](contracts/) and [`data-model.md`](data-model.md).

## Prerequisites

- Windows 10/11 Pro, 4+ cores, 8 GB+ RAM, 100 GB+ free on the data drive.
- Docker Desktop (WSL2 engine) installed and pinned to a tested version.
- PowerShell 7+ and an elevated shell for certificate and Task Scheduler steps.
- A reserved fixed IPv4 address for the server and (optionally) a DNS entry for `SITE_ADDRESS`.
- Internet access **once**, for the initial image download and build.

## 1. Prepare the host and data areas

```powershell
New-Item -ItemType Directory -Force D:\CustomerRecords\attachments
New-Item -ItemType Directory -Force D:\CustomerRecords\legacy-import
New-Item -ItemType Directory -Force D:\CustomerRecords\backups
Copy-Item .env.example .env
# Edit .env: SITE_ADDRESS, SITE_IP, generated POSTGRES_PASSWORD, BACKUP_*
```

Expected: all three directories exist; `.env` contains a password of at least 20 characters.

## 2. Start the stack

```powershell
.\scripts\start.ps1
```

Expected (SC-001, SC-002): the command exits 0 and prints the system URL; `docker compose ps` shows
`caddy`, `frontend`, `backend`, `db` healthy within 180 s. No per-service configuration is edited.

## 3. Establish device trust (SC-003)

```powershell
.\scripts\export-ca.ps1 -Install
```

Then, per [`docs/DEVICE-TRUST.md`](../../docs/DEVICE-TRUST.md), install `D:\CustomerRecords\caddy-root.crt`:

- **Windows**: `certutil -addstore -f "ROOT" D:\CustomerRecords\caddy-root.crt` (elevated)
- **Android**: Settings → Security → Encryption & credentials → Install a certificate → CA certificate
- **iOS**: AirDrop/download the file → Settings → Profile Downloaded → Install → Settings → General →
  About → Certificate Trust Settings → enable full trust

Expected: from a phone on the office network, `https://<SITE_ADDRESS>/` opens with **no** security
warning; the status page loads. A camera permission prompt appears when a camera-requiring action is
first attempted (the probe page includes a camera-access check).

## 4. Verify the status view (FR-009, SC-008)

Open `https://<SITE_ADDRESS>/` and confirm each part shows `running`: backend, database,
attachment store, legacy import. Confirm server time and free disk space are shown.

Expected failure view: stop one service (`docker compose stop backend`) and confirm the page reports it
as `failed` within the refresh interval.

## 5. Verify persistence across restart and rebuild (SC-004)

```powershell
# Write and read a probe from a LAN client
Invoke-RestMethod -Method Post -Uri https://<SITE_ADDRESS>/api/probe `
  -ContentType 'application/json' -Body '{"label":"pre-restart","payload":{"run":1}}'
```

Then restart and rebuild:

```powershell
docker compose restart
docker compose up -d --build
```

Expected: `GET /api/probe/latest` still returns the marker after each step; 10 repeats lose zero
markers and zero managed test files.

## 6. Verify offline operation (SC-005)

Disable the server's internet access while keeping the LAN up (e.g. disable the WAN NIC). Then, from a
LAN device: open the status page, write a probe, read it back, and confirm the status view reports the
attachment area as running.

Expected: 100% success with no outbound internet. Restart the stack while still offline and confirm it
reaches healthy.

## 7. Verify automatic start after reboot (SC-009)

```powershell
Restart-Computer -Force
# after boot, from a LAN device:
curl.exe -k https://<SITE_ADDRESS>/api/status
```

Expected: all parts healthy within 3 minutes with zero operator actions. (During acceptance, watch for
the Docker Desktop boot task; if it does not fire, use the documented fallback and record it.)

## 8. Verify backup, retention, and restore (SC-006, SC-010)

Generate a scale dataset (synthetic, not customer data) with the test helper, then:

```powershell
.\scripts\backup.ps1 -Label "scale-check"
```

Expected: exit 0; a new timestamped set with a `success` manifest whose `database.table_rows` reflects
the loaded rows and whose attachment count matches the placed files. Run `backup.ps1` 30 times (or
simulate older sets) and confirm exactly the 30 newest `success` sets remain.

Restore drill:

```powershell
# note a probe id, add another probe, then:
.\scripts\restore.ps1 -Set <timestamp> -Force
```

Expected: the added probe is gone, the earlier probe is readable, all parts healthy, and sampled
attachment files open.

Failure drill: point `BACKUP_DIR` at a full or removed path and run `backup.ps1`.
Expected: exit 1, a `failed` manifest with a reason, no directory that looks like a valid set.

## 9. Failure-path checks (SC-007, SC-008)

| Scenario | Action | Expected |
|---|---|---|
| Missing storage | Rename `D:\CustomerRecords\attachments`, run `start.ps1` | `preflight` exits non-zero naming `attachments`; backend does not start; no empty store created |
| Read-only storage | Remove write permission on the attachments folder, start | Preflight fails naming the area |
| Port occupied | Start a listener on 443, run `start.ps1` | `caddy` fails; `status.ps1` names it and shows the last error line |
| Interrupted install | Disconnect internet during `start.ps1 --build` | Clear failure naming the missing image/build step; no half-running stack reported healthy |

Restore the renamed directory and re-run `start.ps1` after each drill.

## 10. Handover evidence

Record in `docs/RUNBOOK.md`: host, fixed address, Docker Desktop version, certificate fingerprint,
backup schedule and last successful set, restore drill date, and sign-off for SC-001 through SC-010.

## Not in this phase

Customer records, attachment uploads, camera scan-to-PDF, Excel import/export, users, roles, and
permissions are Phases 2–4. The probe and the "camera-access check" are diagnostic only.
