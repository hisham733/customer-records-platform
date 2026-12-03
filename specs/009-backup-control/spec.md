# Feature Specification: Backup Control & Status

**Feature Branch**: `009-backup-control`

**Created**: 2026-11-26

**Status**: Draft

**Input**: User description: "Feature 009 — Backup Control. Add an admin-only Arabic Backup page and backup scheduling/status, building on 008. Use a hybrid design: new singleton backup_settings (enabled, HH:MM schedule, retention as a number of successful sets default 30, range 1–365, version/updater); read-only BACKUP_DIR mounted at /data/backups; backend GET/PUT /api/backup/settings and GET /api/backup/status; admin-only backup.manage and backup.view permissions; audit backup settings changes. Add a 15-minute RecordsStack-Backup-Tick host task and scripts/backup-due.ps1 that reads settings from the backend CLI, checks the last success and a lock, runs backup.ps1 -RetentionSets, and writes a scheduler heartbeat. Update backup.ps1, prune-backups.ps1, register-tasks.ps1 and status.ps1. Status shows last set, age, verification, next due, scheduler state, and warnings; states ok/stale/failed/missing/running/disabled. Keep backup directory read-only from .env, no in-app run-now, no restore, no offsite actions, no backup-file browsing. Migration 0009. Add backend/script/frontend/Playwright tests, docs and quickstart."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Administrator controls the automatic backup policy (Priority: P1)

An office administrator opens an Arabic Backup screen under More, turns automatic backups on or off, sets the daily time and chooses how many successful backup sets to keep. The office no longer edits an environment file or waits for a redeploy to change the routine.

**Why this priority**: The backup engine exists, but its schedule and retention are installer-owned. The administrator needs safe control of the routine without touching the server scripts.

**Independent Test**: Sign in as an administrator, open Backup, change the enabled state, time and retention, save, and confirm the new policy is stored, shown, audited and applied by the next scheduler check.

**Acceptance Scenarios**:

1. **Given** a fresh installation, **When** the administrator opens Backup, **Then** automatic backup is on, the schedule is 02:00, retention is 30 successful sets and the read-only backup location is shown.
2. **Given** the administrator changes the time and retention, **When** they save, **Then** the values are stored centrally, survive a restart and are used by the next scheduler check.
3. **Given** the administrator disables automatic backup, **When** the scheduler next checks, **Then** no automatic backup starts; manual backup scripts remain available.
4. **Given** the administrator enters an invalid time or a retention outside 1–365, **When** they save, **Then** an Arabic validation message appears and the previous values remain.
5. **Given** a non-administrator, **When** they open More or request the Backup screen, **Then** the screen and data are refused.
6. **Given** a successful settings save, **When** the administrator opens Activity, **Then** the change is recorded with the administrator, time and changed fields.

---

### User Story 2 - Administrator sees whether the office is actually protected (Priority: P1)

An administrator opens the Arabic Backup screen and immediately sees the last successful set, its age, verification result, next due time and whether the automatic scheduler is alive. A stale, failed or missing backup is obvious instead of hidden in a server folder.

**Why this priority**: A backup policy is only trustworthy if the office can see whether it ran and whether it verified. This is the main daily value of the feature.

**Independent Test**: With fixtures for ok, stale, failed, missing, running and disabled states, open Backup as an administrator; confirm each state, last set, age, verification, next due, scheduler heartbeat and warnings; repeat as a non-administrator and confirm refusal.

**Acceptance Scenarios**:

1. **Given** a verified recent set, **When** the administrator opens Backup, **Then** the state is **ok** and the last set, finish time, age, verification checks and next due are shown.
2. **Given** the last success is older than 26 hours, **When** the administrator opens Backup, **Then** the state is **stale** with a warning.
3. **Given** the latest attempt failed, **When** the administrator opens Backup, **Then** the state is **failed** and the failure is visible without exposing backup file contents.
4. **Given** no successful set exists, **When** the administrator opens Backup, **Then** the state is **missing** with a clear instruction to run the documented manual backup/restore procedure.
5. **Given** a backup is currently running or a partial set/lock exists, **When** the administrator opens Backup, **Then** the state is **running** and no second automatic backup is started.
6. **Given** automatic backup is disabled, **When** the administrator opens Backup, **Then** the state is **disabled** and the last known result is still visible.
7. **Given** the scheduler heartbeat is missing or older than 30 minutes, **When** the administrator opens Backup, **Then** a warning says the automatic scheduler is not reporting.
8. **Given** a non-administrator, **When** they request backup status, **Then** the backend refuses with the missing permission; the UI hiding alone is not sufficient.

---

### User Story 3 - The routine runs reliably without duplicate or silent work (Priority: P2)

The office host checks the saved policy every 15 minutes, runs a backup only when one is due, prevents two backups from overlapping, applies the retention count and records a scheduler heartbeat. Missed checks are caught on the next tick.

**Why this priority**: The app setting is only useful if the host applies it consistently and does not create duplicate or overlapping sets.

**Independent Test**: With generated backup sets and a simulated clock, confirm due/not-due decisions, disabled mode, stale last success, existing lock, backend-unavailable fallback and retention; confirm manual backup/restore scripts still work.

**Acceptance Scenarios**:

1. **Given** no successful set, **When** the scheduler checks, **Then** a backup is due.
2. **Given** today's scheduled time has passed and the newest success is older than that time, **When** the scheduler checks, **Then** a backup is due; **Given** the newest success is after that time, **Then** it is not due.
3. **Given** the newest success is older than 26 hours, **When** the scheduler checks, **Then** a backup is due even if the daily time comparison would say otherwise.
4. **Given** a backup is already running, **When** another tick fires, **Then** it skips and records that reason in the heartbeat.
5. **Given** automatic backup is disabled, **When** ticks fire, **Then** no backup starts.
6. **Given** the backend cannot be reached during a tick, **When** the tick ends, **Then** no backup starts, the heartbeat records the failure and the scheduled task does not crash-loop.
7. **Given** 35 successful sets and a retention of 30, **When** pruning runs, **Then** exactly the newest 30 successful sets remain; failed and partial sets are untouched.
8. **Given** the existing daily backup task on an upgraded server, **When** the installer registers the new 15-minute check, **Then** the old daily task is removed so backups do not run twice.

---

### Edge Cases

- No backup status file exists yet; the screen shows **missing** and offers the documented manual procedure.
- The status file is malformed or unreadable; the screen shows an error/warning rather than a false **ok**.
- The backup directory is not mounted or missing; the screen shows **unavailable/missing** and never exposes arbitrary host paths or files.
- A backup set is partial or a lock remains after a crash; the state is **running** or **failed** with a recovery warning; no second run starts until the lock is cleared by the documented procedure.
- The scheduler heartbeat is missing or stale (>30 minutes); the state shows a scheduler warning even if the last set is recent.
- The scheduled time is midnight or crosses a daylight-saving change; the office-local time is used and the next-due display remains consistent.
- Two ticks fire close together; only one backup starts.
- The retention value is exactly 1 or 365; both are accepted; 0 and 366 are rejected.
- An older installation has the previous retention setting name; it is interpreted as a count of successful sets, not days, and the new setting takes precedence once saved.
- A manual backup is running when a tick fires; the tick skips.
- The latest attempt failed but an older success exists; the state is **failed** while the last successful set remains visible.
- The administrator disables automatic backup while a backup is running; the running set is allowed to finish, future ticks do not start.
- The administrator changes the schedule while a backup is running; the current set finishes and the new schedule applies next.
- A non-administrator tries to read status; the backend refuses.
- The backup status must never include document contents, customer notes or credentials.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST persist one central backup policy that survives restarts and rebuilds.
- **FR-002**: System MUST store whether automatic backup is enabled, one daily schedule time, and a retention count of successful sets.
- **FR-003**: The default policy MUST be enabled, daily at 02:00, keeping 30 successful sets.
- **FR-004**: The schedule MUST use a 24-hour `HH:MM` value; invalid times MUST be rejected with an Arabic message.
- **FR-005**: Retention MUST be a whole number from 1 to 365 inclusive; invalid values MUST be rejected and leave the previous setting.
- **FR-006**: An administrator MUST be able to read and change the policy from an Arabic Backup screen under More.
- **FR-007**: Backup policy read/write MUST require an administrator and an explicit backup-management permission, enforced by the backend.
- **FR-008**: Every effective policy change MUST be recorded in the 008 audit trail with the actor, time and changed fields.
- **FR-009**: Changing the policy MUST take effect within 15 minutes without a redeploy or container rebuild.
- **FR-010**: The host MUST check the policy every 15 minutes and run a backup only when enabled and due.
- **FR-011**: A backup MUST be due when no successful set exists, when the newest success predates today's scheduled time and the time has passed, or when the newest success is more than 26 hours old.
- **FR-012**: At most one backup may run at a time; a second check MUST skip and record why.
- **FR-013**: The automatic routine MUST use the existing backup engine and the configured retention count.
- **FR-014**: The automatic routine MUST never remove the last good successful set; failed and partial sets remain for diagnosis.
- **FR-015**: The host MUST write a scheduler heartbeat on every check, including skipped, disabled and backend-unavailable checks.
- **FR-016**: System MUST show the last successful set, last attempt, finish time, age, verification result, next due, scheduler heartbeat and warnings.
- **FR-017**: Backend status MUST use exactly these states: **ok**, **stale**, **failed**, **missing**, **running** and **disabled**.
- **FR-018**: The status MUST be **stale** when the newest success is older than 26 hours and **failed** when the latest attempt failed without a newer success.
- **FR-019**: The status MUST warn when the scheduler heartbeat is missing or older than 30 minutes.
- **FR-020**: Backup status MUST be available to administrators only; non-administrators MUST be refused by the backend.
- **FR-021**: The backup location MUST remain a read-only installer setting; the app MUST NOT edit it and MUST NOT expose backup files or their contents.
- **FR-022**: The feature MUST NOT provide in-app run-now, restore, offsite-copy actions or backup-file browsing.
- **FR-023**: The existing manual backup, verify, prune, offsite-copy, restore and restore-drill scripts MUST remain usable.
- **FR-024**: The retention setting MUST mean a number of successful sets, not days; the previous setting name MUST be accepted only as a compatibility fallback.
- **FR-025**: An upgraded installation MUST stop the old daily backup task and register the 15-minute check so backups do not run twice.
- **FR-026**: The Backup screen and its errors/empty/loading states MUST be Arabic and RTL, with no English interface text.
- **FR-027**: The existing 005 backup scope, restore behaviour, 30 MB limit, house-number identity, permissions and customer data MUST remain unchanged.

### Key Entities

- **Backup Policy**: The office-wide automatic-backup configuration; holds enabled state, daily time, retention count, version and who/when last changed it.
- **Backup Set**: An existing backup result with a name, status, finish time, manifest counts and verification result; this feature reads it but does not change its contents.
- **Scheduler Heartbeat**: The latest automatic-check result; holds check time, next due, state, due/skipped reason and any error.
- **Administrator**: The only role that can read or change backup control in this feature.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of administrators can change the schedule, retention and enabled state in under 2 minutes, and the new policy is applied by the next 15-minute check.
- **SC-002**: 100% of due/not-due boundary cases in automated tests match the documented rule, including no success, before/after the scheduled time, older than 26 hours and disabled.
- **SC-003**: 0 duplicate or overlapping backups occur when two scheduler checks fire close together or a manual backup is running.
- **SC-004**: A retention of 30 leaves exactly the newest 30 successful sets; failed and partial sets are untouched.
- **SC-005**: 100% of fixture cases for **ok**, **stale**, **failed**, **missing**, **running** and **disabled** display the correct state, last-set facts, next due and warning.
- **SC-006**: The Backup screen loads its status in under 2 seconds on the office network.
- **SC-007**: 100% of missing/stale heartbeat cases show a scheduler warning within the page.
- **SC-008**: 100% of non-administrator attempts to read or change backup settings/status are refused by the backend.
- **SC-009**: 100% of effective backup-policy saves appear in Activity with the administrator and changed fields.
- **SC-010**: 0 document contents, customer notes or credentials appear in the backup status or logs shown to the administrator.
- **SC-011**: The existing backup, verify, prune, manual restore and restore-drill tests continue to pass.
- **SC-012**: Browser acceptance covers the admin Backup screen, all six states, a policy save, a scheduler warning and the non-admin refusal; the screen is Arabic/RTL.

## Assumptions

- The reference server is Windows 10/11 Pro running Docker Desktop; backups are produced by the existing 005 host scripts.
- The backup folder is a separate attached drive configured by the installer; the app receives it read-only and never edits the path.
- The automatic check runs every 15 minutes through the host task scheduler; a daily schedule time selects when within that cadence the backup should run.
- The office uses local time for the schedule and display; daylight-saving changes follow the host clock.
- Retention means a count of successful sets, default 30, range 1–365; the old environment setting name is a compatibility fallback and is also interpreted as a count.
- Manual backup, restore, offsite copy and restore drills remain operator scripts; this feature does not add in-app actions for them.
- The existing backup status and successful-set summary are the source of truth; a scheduler heartbeat is added alongside them.
- A missing or malformed status file is never treated as a successful backup.
- Backup file contents are never sent to the browser; only summary facts and checks are shown.
- The Backup screen is administrator-only and uses the 008 permission/audit pattern.
- The old daily task is replaced during upgrade; if the new task is not registered, the screen shows a scheduler warning.
- The live host address mismatch recorded during 008 is an environment issue and does not change this backup feature.
- The 30 MB attachment limit, house-number identity, customer data, permissions, Arabic UI and offline behavior are unchanged.
