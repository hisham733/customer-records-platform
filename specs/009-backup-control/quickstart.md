# Quickstart & Validation: Backup Control & Status

**Feature**: `009-backup-control` | **Date**: 2026-11-26

Run-and-verify guide for the administrator backup policy, host scheduler and Arabic status screen.
The state/due rules are in `data-model.md`; API/script/UI details are in `contracts/`.

## Prerequisites

- The existing stack runs on the Windows reference server through Docker Desktop.
- `BACKUP_DIR` points to the separate backup drive and exists.
- An administrator account and a standard user account.
- PowerShell 7, the existing `.env`, and the 005 backup scripts.
- For the status page: the backend can read `${BACKUP_DIR}` read-only.

## Build and test

```bash
# backend
cd backend
python -m pytest -q
ruff check .

# frontend
cd ../frontend
npm run lint
npm run test
npm run build
npm run test:e2e
```

```powershell
# host script tests
.\scripts\tests\run-script-tests.ps1
```

Apply migration `0009` and rebuild the backend/frontend:

```bash
cd ..
docker compose up -d --build backend frontend
docker compose exec -T backend alembic upgrade head
```

## 1. Enable the read-only status mount

1. Confirm `BACKUP_DIR` is an absolute host path on the backup drive.
2. Confirm the backend compose service mounts it read-only at `/data/backups`.
3. Open **المزيد ← النسخ الاحتياطي** as administrator.
4. Confirm the page shows the policy and a status; a missing folder/status is shown as **مفقود**, not
   **سليم**.

## 2. Configure the policy

1. Confirm the defaults: enabled, `02:00`, 30 successful sets.
2. Change the time and retention (for example 03:30 and 14); save.
3. Confirm:
   - the values survive a page refresh and a backend restart;
   - **النشاط** records the change with the administrator and changed fields;
   - the next scheduler check uses the new values within 15 minutes.
4. Enter an invalid time and retention 0/366; confirm Arabic errors and unchanged values.
5. Disable automatic backup; confirm the state is **متوقف** and no automatic set starts after the next
   tick. Manual scripts still work.

## 3. Register the host check

```powershell
.\scripts\register-tasks.ps1
schtasks /Query /TN "RecordsStack-Backup-Tick" /FO LIST
```

Expected:
- `RecordsStack-Boot` remains registered;
- `RecordsStack-Backup-Tick` runs every 15 minutes with `StartWhenAvailable`;
- the old `RecordsStack-Backup` daily task is absent.

Confirm `BACKUP_DIR\backup-scheduler.json` changes after a tick.

## 4. Due rule and no duplicates

Use the generated-set fixtures and script tests:

```powershell
.\scripts\tests\run-script-tests.ps1
```

Verify:
1. No successful set → due.
2. Newest success after today’s scheduled time → not due.
3. Newest success before today’s scheduled time and now after it → due.
4. Newest success older than 26 hours → due.
5. Disabled → not due.
6. Existing lock/partial set → skip and record the reason.
7. Two ticks close together → only one backup.
8. Backend unavailable → no backup, error heartbeat, task exits without crash-looping.

## 5. Status states

Use controlled fixture data or the test suite to check all six states:

| State | Condition |
|---|---|
| سليم | Recent successful set, verification ok, optional scheduler warning |
| قديم | Newest success older than 26 hours |
| فاشل | Latest attempt failed and newer than the last success |
| مفقود | No successful set / unreadable summaries |
| قيد التشغيل | Lock or partial set active |
| متوقف | Automatic backup disabled |

Confirm the page shows last set, finish time, age, verification checks, next due and scheduler
heartbeat. Remove `backup-scheduler.json` or make it older than 30 minutes; confirm the scheduler
warning appears while the set state remains truthful.

## 6. Retention

```powershell
.\scripts\prune-backups.ps1 -RetentionSets 30 -DryRun
.\scripts\prune-backups.ps1 -RetentionSets 30
```

With 35 successful, one failed and one partial fixture, confirm exactly the newest 30 successful sets
remain, the failed set remains, and the partial directory remains. Confirm the old `-RetentionDays`
alias behaves as a successful-set count.

## 7. Permissions and privacy

1. As a standard user, call backup settings and status; confirm `403` and no screen link.
2. Confirm the backup page never lists backup files, never opens a dump/document, and never returns a
   host path beyond the read-only mount name.
3. Confirm no credentials, customer notes or document contents appear in status or warnings.

## 8. Manual scripts and regression

Confirm these still work unchanged:

```powershell
.\scripts\backup.ps1 -Label "manual-check"
.\scripts\verify-backup.ps1
.\scripts\restore-drill.ps1 -Set <timestamp>
```

Run the 005 backup/restore tests, 008 settings/audit tests and the Arabic/RTL regression suite.
Expected: no change to restore refusal, retention integrity, the 30 MB attachment limit, customer data
or permissions.

## Validation results (2026-11-26)

| Check | Result |
|---|---|
| Backend `pytest -q` | 277 passed |
| Backend `ruff check .` | clean |
| Frontend `npm run lint` | clean |
| Frontend `npm run test` | 70 passed |
| Frontend `npm run build` | built |
| Playwright `npm run test:e2e` | 24 passed, 2 mobile-only skips |
| PowerShell script tests | 5 passed |
| Migration 0009 on live stack | applied |
| Live backup policy CLI | enabled, 02:00, 30 sets |
| Live read-only `/data/backups` mount | present |
| Live backup | `2026-11-26_133254`, status ok, verified, 1 customer/3 attachments |
| Live scheduler heartbeat | `idle`, next due 2026-11-27 02:00 |

Automated coverage includes policy validation/permissions/audit, six status states and precedence,
malformed/missing summaries, due/lock/retention/heartbeat scripts, the Arabic Backup page and the
admin/non-admin browser journeys.

**Manual follow-up:** register `RecordsStack-Backup-Tick` on the Windows reference host, run
`.\scripts
egister-tasks.ps1`, confirm the old `RecordsStack-Backup` task is gone, and take one live
host backup. The Linux test environment cannot execute Windows Task Scheduler registration.

## Troubleshooting

| Symptom | Check |
|---|---|
| Page shows **مفقود** despite an old backup | `BACKUP_DIR`/read-only mount and manifest discovery |
| Page shows **سليم** but scheduler is dead | heartbeat must be missing/stale warning; never infer ok from heartbeat alone |
| Policy save has no effect | backend CLI read from the tick; task registration; backend reachability |
| Two backups ran | old daily task still registered or lock missing |
| Backup never due | newest success is after today’s schedule; check local time |
| Retention deleted the wrong sets | failed/partial sets are not counted; only successful sets are kept |
| Stale lock warning | inspect the 3-hour-old `.backup.lock`; use the documented recovery, not a blind delete |
| Restore button expected | intentionally absent; use the 005 restore script/runbook |

## Close

Record the policy, scheduler task, status states, retention proof, permissions and regression results in
`docs/ACCEPTANCE-EVIDENCE.md`, then close feature 009.
