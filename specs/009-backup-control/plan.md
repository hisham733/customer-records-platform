# Implementation Plan: Backup Control & Status

**Branch**: `009-backup-control` | **Date**: 2026-11-26 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/009-backup-control/spec.md`

## Summary

Add an administrator-only Arabic Backup screen and a hybrid host scheduler that applies its saved
policy. A new singleton backup policy stores the enabled state, daily HH:MM time and a 1–365 count of
successful sets. The existing Windows backup engine remains the executor; a 15-minute host task reads
the policy through a local backend CLI, checks the newest success and a lock, runs only when due, and
writes a scheduler heartbeat. The backend mounts the backup directory read-only and exposes the policy
and a six-state health summary. There is no in-app run-now, restore, offsite action or file browsing.

## Technical Context

**Language/Version**: Python 3.12 (backend); TypeScript 5.5 with React 18.3 (frontend); PowerShell 7
(host backup scripts).

**Primary Dependencies**: Existing FastAPI, SQLAlchemy 2, Alembic, PostgreSQL 16, React 18, React
Router 6, Vite 5, Tailwind CSS 3, Playwright. Existing Windows Task Scheduler and Docker Desktop.
No new runtime or dev dependency.

**Storage**: Existing PostgreSQL plus one singleton `backup_settings` table. The existing host backup
folder remains on the separate backup drive and is mounted read-only at `/data/backups` for status.
Backup files never enter PostgreSQL or the browser.

**Testing**: pytest unit/contract/integration; Vitest + Testing Library; Playwright; the existing
PowerShell script test suite extended for due decisions, retention and heartbeat.

**Target Platform**: Windows 10/11 Pro reference server via Docker Desktop; LAN administrators on
desktop and phone browsers.

**Project Type**: Web application plus host PowerShell scripts.

**Performance Goals**: The Backup status page returns in under 2 seconds; a scheduler check completes
without blocking the app; a policy change applies by the next 15-minute tick; retention and due checks
are cheap over a local backup folder.

**Constraints**: Retention is a count of successful sets, default 30, 1–365. Stale means newest success
older than 26 hours; scheduler heartbeat is stale after 30 minutes. At most one backup runs at a time.
The backup directory is read-only from the app. The 005 backup/restore behaviour, 30 MB limit,
house-number identity, permissions and Arabic UI remain unchanged.

**Scale/Scope**: One office; daily backup sets; 15-minute checks; six status states; one new admin page,
one new policy and one status endpoint; one migration.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Standard | Gate | Status |
|---|---|---|
| I. Local-First LAN & Docker Operation | LAN/Docker, persistent data, local HTTPS | PASS — backup runs on the host; the app only reads a mounted folder; no internet dependency |
| II. House Number Identity & Normalization | Unique canonical house number; raw preserved | PASS — no customer identity or data change |
| III. Multi-Attachment Integrity & 30 MB Limit | Multiple attachments; exact 30 MB; scan to PDF | PASS — unchanged; backup does not alter attachments |
| IV. Non-Destructive Excel Sync & Resilient File Ingestion | Export links; no silent deletion; issue reporting | PASS — backup covers existing data; no import change |
| V. Explicit Role & Granular Permission Enforcement | Backend-enforced permissions; scoped links | PASS — Backup is administrator-only with explicit flags; status never exposes file contents |
| Quality, Performance & Reliability | 8,000+ responsive; predictable errors | PASS — indexed singleton status, bounded JSON reads, Arabic errors |
| Backup Discipline | Documented automated backup before handover | PASS — strengthens the existing 005 engine; restore scripts remain authoritative |

**Gate result**: PASS. No violations, no exceptions, no constitution change.

**Post-design re-check (after Phase 1)**: PASS. The design adds one settings table and a read-only
status view; it does not change customer identity, attachment limits, permissions, 005 restore
semantics or backup file handling.

## Project Structure

### Documentation (this feature)

```text
specs/009-backup-control/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── backup-api.md
│   ├── backup-scheduler.md
│   └── ui-backup.md
└── tasks.md              # Phase 2 output (/speckit.tasks, not created here)
```

### Source Code (repository root)

```text
backend/
├── alembic/versions/0009_backup_settings.py       # backup_settings singleton
├── app/
│   ├── models/backup_settings.py
│   ├── schemas/backup.py                         # settings/status/state payloads
│   ├── services/
│   │   ├── backup_settings.py                    # defaults, validation, audit
│   │   └── backup_status.py                      # manifest/status/heartbeat parser
│   ├── tools/backup_config.py                    # JSON for the host tick
│   ├── api/backup.py                             # settings + status endpoints
│   ├── services/permissions.py                   # backup.manage, backup.view
│   ├── services/audit.py                         # backup.settings_updated
│   └── main.py                                   # router
└── tests/                                        # settings/status/API/audit tests

frontend/
├── src/
│   ├── lib/backup.ts                             # settings/status client + Arabic labels
│   ├── pages/BackupPage.tsx                      # policy + health screen
│   ├── components/MoreSheet.tsx / MorePage.tsx   # admin link
│   ├── App.tsx                                   # /backup route
│   └── lib/strings.ts                            # Arabic Backup labels
├── tests/                                        # BackupPage tests
└── e2e/                                          # admin backup, status and refusal journeys

scripts/
├── backup.ps1                                    # lock + -RetentionSets
├── backup-due.ps1                                # 15-minute tick + heartbeat
├── prune-backups.ps1                             # -RetentionSets alias
├── register-tasks.ps1                            # tick task; remove old daily task
├── status.ps1                                    # backup/scheduler status
└── tests/                                        # due/retention/heartbeat tests

docker-compose.yml                                # ${BACKUP_DIR}:/data/backups:ro
docs/                                             # admin/runbook/install/quickstart updates
```

**Structure Decision**: Keep the existing FastAPI + React + host-script split. Policy/audit/status
summary live in the backend; actual backup execution and backup files stay on the Windows host. The
backend only reads the mounted status/manifest summaries. This preserves the proven 005 engine and
avoids giving the web container control of the host scheduler or restore path.

## Complexity Tracking

No constitution violations. Design choices worth recording:

| Choice | Why | Simpler alternative rejected because |
|---|---|---|
| Hybrid host tick + app policy | Keeps the proven host backup engine; app changes apply without redeploy | Container cron cannot safely control Windows Task Scheduler or the backup drive |
| Separate `backup_settings` singleton | Backup policy is operationally distinct from app name/file policy; independent version/audit | Mixing fields into app settings couples two unrelated admin screens |
| Read-only backup mount | Status needs local manifests; the app must never write/delete backups | Writing from the web container widens the attack surface and risks corrupting sets |
| Startup/15-minute task replaces daily task | One task applies the saved time and handles missed runs; avoids double backups | Keeping the old daily task as well would create duplicate sets |
| Host writes heartbeat | The app can prove the scheduler is alive even when no backup was due | Inferring scheduler health from the last backup alone cannot distinguish “not due” from “dead” |
| Fixed 26h/30m thresholds | Honest stale warnings with a simple, testable rule | Configuring thresholds adds another admin setting without a real need |
| State precedence `running → disabled → failed → missing → stale → ok` | An active run must stay visible even after disable; failure/missing/age follow | A disabled policy must not hide an active backup or a failed one |
| No in-app run/restore | Restore is destructive and must remain an operator/runbook action | A web button could take the office offline or overwrite data accidentally |

## Phase 0 and Phase 1 outputs

- `research.md` records the policy, scheduler, lock, due-rule, status-state, permissions, mount and
  testing decisions.
- `data-model.md` defines Backup Policy, Backup Set summary, Scheduler Heartbeat, state precedence,
  validation and migration.
- `contracts/backup-api.md`, `backup-scheduler.md` and `ui-backup.md` define the API, host runner and
  Arabic screen contracts.
- `quickstart.md` defines the policy, scheduler, state, retention, permission and regression checks.

## Post-Design Constitution Re-check

PASS. The feature adds one singleton policy, a read-only view of existing backup summaries and a host
runner. House-number identity, 30 MB attachment limits, Excel non-destructive behavior, permissions,
public links, 005 restore scripts and customer data are unchanged.
