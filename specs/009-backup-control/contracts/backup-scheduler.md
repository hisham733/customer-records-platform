# Contract: Backup Scheduler & Host Runner

**Feature**: `009-backup-control` | **Date**: 2026-11-26

The host applies the saved policy; the backend only reads status. The existing 005 backup engine remains
the executor.

## Policy hand-off

`scripts/backup-due.ps1` runs:

```powershell
docker compose exec -T backend python -m app.tools.backup_config --json
```

Expected output:

```json
{"enabled": true, "schedule_time": "02:00", "retention_sets": 30, "version": 1}
```

If the command fails, the tick writes an `error` heartbeat and exits 0 without starting a backup.
The CLI is local Docker exec, not a public API.

## Due rule

A backup is due when `enabled` is true and any is true:

1. no successful set exists;
2. the newest success is before today’s scheduled local time and now is at/after that time;
3. the newest success is more than 26 hours old.

If the newest success is after today’s scheduled time, the backup is not due until the next day.
The check uses the office host’s local clock. Manual backups do not change the rule; the newest
successful set is always the baseline.

## Locking

- `backup.ps1` creates `<BACKUP_DIR>/.backup.lock` for the whole run and removes it in `finally`.
- `backup-due.ps1` checks the lock and any `.partial` directory before starting; if present it skips.
- A lock older than 3 hours is surfaced as `stale_lock`; it is not silently treated as a valid backup.
- Two ticks close together cannot start two runs.

## Heartbeat

`backup-due.ps1` writes `<BACKUP_DIR>/backup-scheduler.json` on every check:

```json
{
  "schema_version": 1,
  "checked_at": "2026-11-26T10:15:00Z",
  "state": "idle",
  "next_due_at": "2026-11-27T02:00:00+08:00",
  "reason": "not_due",
  "error": null,
  "policy_version": 1
}
```

Allowed `state`: `idle`, `due`, `running`, `backed_up`, `disabled`, `error`. The backend warns if the
file is missing or older than 30 minutes.

## Script changes

- `scripts/backup.ps1`: add `-RetentionSets`; default to the environment/preferred value; hold the lock;
  call prune with the count.
- `scripts/prune-backups.ps1`: add `-RetentionSets`; keep `-RetentionDays` as a compatibility alias; it
  is a count of successful sets, not days.
- `scripts/backup-due.ps1`: new 15-minute runner implementing this contract.
- `scripts/register-tasks.ps1`: unregister `RecordsStack-Backup` and register
  `RecordsStack-Backup-Tick` every 15 minutes with `StartWhenAvailable`; keep the boot task.
- `scripts/status.ps1`: show `BACKUP_DIR` (not `DATA_ROOT/backups`), last status and scheduler heartbeat.
- `scripts/verify-backup.ps1`: unchanged verification/status schema; heartbeat is separate.

## Manual operations

Manual backup, verify, prune, restore, restore drill and offsite copy remain host commands. The app
does not invoke them. Restore remains destructive and offline, as documented in the runbook.

## Mount

Backend compose mount:

```yaml
volumes:
  - ${BACKUP_DIR}:/data/backups:ro
environment:
  BACKUP_STATUS_ROOT: /data/backups
```

The parser reads only known summaries under this root. No host path editing or file browsing.
