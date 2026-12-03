# Research: Backup Control & Status

**Feature**: `009-backup-control` | **Date**: 2026-11-26

All unknowns are resolved from the spec, 005 backup engine, 008 settings/audit and the existing host
scripts. No external research dependency is required.

## 1. Policy ownership and storage

**Decision**: Add a separate singleton `backup_settings` table (`id = 1`) with `enabled`,
`schedule_time`, `retention_sets`, `version`, `updated_by` and `updated_at`. Create the default lazily
from the existing environment values; the database is authoritative once the row exists.

**Rationale**: Backup control is operationally distinct from the app-name/file policy. A separate row
keeps the 008 Settings API and page independent, and lets backup policy change without touching file
limits. The lazy default preserves existing installs whose environment already has `BACKUP_TIME` and a
retention value.

**Alternatives considered**:
- Add columns to `app_settings` — mixes two admin concerns and changes the 008 settings contract.
- Environment only — requires an edit/restart and cannot be controlled in the app.
- A host JSON file — another source of truth, harder to audit and validate.

## 2. Scheduler architecture

**Decision**: Keep the existing PowerShell backup engine and drive it from a 15-minute
`RecordsStack-Backup-Tick` task. `scripts/backup-due.ps1` reads the saved policy through
`docker compose exec -T backend python -m app.tools.backup_config --json`, checks the last success and
a lock, and runs `backup.ps1 -RetentionSets N` only when due. A daily `RecordsStack-Backup` task is
removed during registration.

**Rationale**: The backend container cannot safely control Windows Task Scheduler or the host backup
drive. The host runner keeps the proven 005 backup/verify/prune path, applies app changes within 15
minutes and handles a missed check on the next tick. Replacing the daily task prevents duplicate runs.

**Alternatives considered**:
- Container cron/APScheduler — cannot reliably invoke host Docker/backup paths and would run inside
  the web attack surface.
- Keep the daily task and add a second task — duplicate backups and conflicting retention.
- In-app run-now via Docker socket — security risk; host control is not needed for the agreed scope.

## 3. Due rule and schedule semantics

**Decision**: A backup is due when automatic backup is enabled and any of these is true:
1. no successful set exists;
2. the newest successful set is before today’s scheduled local time and now is at/after that time;
3. the newest successful set is more than 26 hours old.

If the newest success is after today’s scheduled time, no backup is due until the next day. The
schedule is daily, office-local `HH:MM`; the 26-hour threshold covers a missed tick/DST.

**Rationale**: The rule is deterministic, testable and catches both “today’s backup did not run” and
“the scheduler has not run for a day”. It does not run a second backup just because the app polls.

**Alternatives considered**:
- Strict “run at exactly HH:MM” — misses if the host was asleep and creates duplicate ticks.
- Run every 15 minutes — unacceptable volume and overlap.
- Only “older than 24h” — can run at the wrong time and ignores the office schedule.

## 4. Locking and overlapping runs

**Decision**: Use a lock file in the backup root, held by `backup.ps1` for the whole run. `backup-due.ps1`
checks the lock and any `.partial` set before starting; a fresh lock means skip. A lock older than a
documented stale threshold (3 hours) is treated as crashed, surfaced as a warning, and cleared only by
the documented recovery path. A second tick cannot start while the lock exists.

**Rationale**: Any manual or automatic backup must be single-instance. The lock also protects against
two ticks firing close together. The stale threshold prevents a permanent deadlock after a power loss
while staying visible to the administrator.

**Alternatives considered**:
- Rely only on `.partial` directories — manual/automatic races and cleanup are less explicit.
- OS mutex only — invisible to the status page and harder to diagnose across scripts.
- No lock — duplicate/overlapping pg_dump and file copies risk inconsistent sets.

## 5. Retention semantics and compatibility

**Decision**: `retention_sets` is a count of successful sets, default 30, range 1–365. `prune-backups.ps1`
keeps the newest N successful sets; failed and partial sets stay untouched. `backup.ps1` passes the
count. Preferred environment key is `BACKUP_RETENTION_SETS`; the old `BACKUP_RETENTION_DAYS` remains a
fallback and is interpreted as the same count, not calendar days.

**Rationale**: The existing script already keeps N successful sets; the old name was misleading. A
count is deterministic and disk-bounded; a true day-based retention would need date logic and can keep
unbounded sets if backups are frequent.

**Alternatives considered**:
- Calendar-day retention — more complex, can delete/keep surprising sets.
- Keep all successful sets — unbounded disk growth.
- Rename without fallback — breaks existing `.env` installs.

## 6. Status states and precedence

**Decision**: Return exactly `ok`, `stale`, `failed`, `missing`, `running` and `disabled`. Precedence:
`running` (lock/partial) → `disabled` (policy off) → `failed` (latest attempt failed and newer than
last success) → `missing` (no success) → `stale` (newest success > 26h) → `ok`.
Scheduler heartbeat missing/stale adds a warning without changing the backup-set state.

**Rationale**: One state answers the primary question while warnings preserve the scheduler signal.
The precedence avoids a disabled policy hiding a currently running backup or a recent failure.

**Alternatives considered**:
- Composite states (e.g. `ok_with_scheduler_warning`) — harder to test and translate.
- Only `ok/failed` — hides stale/missing/running/disabled.
- Scheduler state as the primary state — would hide the actual backup age.

## 7. Backup mount and path safety

**Decision**: Mount `${BACKUP_DIR}:/data/backups:ro` into the backend. `backup_status_root` defaults to
`/data/backups`. The parser reads only known summary files inside that root (`backup-status.json`,
`backup-scheduler.json` and the newest matching set's `manifest.json`); it does not list or serve
arbitrary files. The host path remains an installer setting and is not editable in the app.

**Rationale**: Status needs the existing JSON summaries. Read-only avoids the web tier writing or
deleting backups. Restricting to known files prevents path traversal/file browsing.

**Alternatives considered**:
- Mount writable — unnecessary and risky.
- Copy status into PostgreSQL — more moving parts and possible stale/duplicate state.
- Serve the backup directory — violates the no-file-browsing requirement.

## 8. Scheduler heartbeat

**Decision**: `backup-due.ps1` writes `backup-scheduler.json` in the backup root on every check with
`checked_at`, `state` (`idle`, `due`, `running`, `backed_up`, `disabled`, `error`), `next_due_at`,
`reason`, `error` and the selected policy. The backend warns if it is missing or older than 30 minutes.

**Rationale**: The last backup alone cannot prove the scheduler is alive; the heartbeat distinguishes
“not due” from “the task is not running”. It is a small, non-sensitive JSON file.

**Alternatives considered**:
- Rely on Task Scheduler query — not available from the container and host-specific.
- Infer from backup age — misses long “not due” periods and does not show a dead tick.

## 9. Permissions and audit

**Decision**: Add `backup.manage` and `backup.view`, administrator-only via the existing
`require_admin_permission` guard. Backup policy saves write a `backup.settings_updated` audit event in
the same transaction using the 008 audit service; status reads are not audited. Permissions stay out of
the standard-user picker.

**Rationale**: Backup control can expose operational data and change protection; it remains admin-only.
Auditing policy changes gives the office accountability; status reads are high-frequency and not a data
change.

**Alternatives considered**:
- Reuse `settings.manage` — weaker separation between file policy and backup control.
- Grant to standard users — contradicts the spec and increases risk.
- Audit every status poll — noise with no data change.

## 10. No in-app run/restore/offsite

**Decision**: Keep manual run, restore, restore drill and offsite copy as documented scripts. The app
shows the policy, last result and warnings only.

**Rationale**: Restore is destructive and takes the office offline; a mistaken click is a business
risk. The approved scope explicitly excludes run-now, restore and offsite actions.

**Alternatives considered**:
- Run-now via host watcher — extra host/agent complexity and still a destructive-adjacent action.
- Restore UI — requires confirmation/offline orchestration and is outside 009.

## 11. Frontend placement and Arabic UX

**Decision**: Add `/backup` under More for administrators only. The page has an enable toggle, time
input, retention number, read-only location note, save, and a status card with six states, last set,
age, verification, next due, scheduler heartbeat and warnings. No English labels or file list.

**Rationale**: More is the established home for admin destinations after 007/008. A single page gives
one place to answer “is the office protected and when will it run again?”.

**Alternatives considered**:
- Put backup controls in the 008 Settings page — mixes unrelated policies.
- Put status only on the all-user Status page — exposes operational details beyond admin-only scope.
- Add a live log/file browser — violates the scope and adds risk.

## 12. Upgrade and task registration

**Decision**: `register-tasks.ps1` unregisters `RecordsStack-Backup` and registers
`RecordsStack-Backup-Tick` every 15 minutes with `StartWhenAvailable`. Installer/runbook steps are
updated. The Backup page warns if the heartbeat is missing.

**Rationale**: A single 15-minute task is required for app-controlled scheduling; leaving the old daily
task would double-run. `StartWhenAvailable` catches a missed tick after boot/sleep.

**Alternatives considered**:
- Keep both tasks — duplicate backups.
- Require a full reinstall — unnecessary; registration is a scripted upgrade step.

## 13. Status parsing and malformed input

**Decision**: The backend treats missing files as `missing`, malformed JSON/unreadable files as a
warning/error state, and never fabricates `ok`. It validates schema versions and summary fields before
using them. Status responses expose summaries only, never file contents.

**Rationale**: A corrupt status file must not reassure the office. The parser is read-only and safe for
partial writes/races.

**Alternatives considered**:
- Fail the whole endpoint — hides the page exactly when help is needed.
- Treat unknown data as ok — dangerous false assurance.

## 14. Testing strategy

**Decision**:
- Backend unit/contract/integration for settings validation, permissions, audit, status states,
  malformed inputs and state precedence.
- PowerShell tests for due rules, lock behavior, retention, heartbeat and old task removal.
- Frontend Vitest for the policy form/status/warnings; Playwright for admin save, all status states
  (fixtures/intercepts), scheduler warning and non-admin refusal.
- Regression suite for 005 backup/restore and 008 settings/audit.

**Rationale**: The feature spans DB, host scripts and UI; the most dangerous failures are duplicate
runs and false “ok” states, so each layer needs a direct test.

**Alternatives considered**:
- UI-only tests — cannot prove due/lock/retention.
- Host-only tests — cannot prove permissions/status rendering.
- Manual-only backup checks — too slow and not repeatable for the 26h/30m boundaries.

## Resolved unknowns

| Technical Context item | Resolution |
|---|---|
| Policy storage | Separate PostgreSQL singleton; lazy env default |
| Scheduler | 15-minute host tick over existing backup engine |
| Due rule | No success; past today’s time; older than 26h |
| Lock | Backup-root lock; stale threshold 3h |
| Retention | Count of successful sets, default 30, 1–365 |
| States | running → disabled → failed → missing → stale → ok |
| Mount | Read-only `/data/backups`; known summary files only |
| Permissions | `backup.manage` / `backup.view`, admin-only |
| Actions | No run-now, restore, offsite or file browsing |
| UI | Arabic `/backup` under More |
