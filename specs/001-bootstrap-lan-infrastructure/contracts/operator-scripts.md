# Contract: Operator Scripts

All scripts live in `scripts/` and run on the Windows host with Docker Desktop available. Each exits
`0` on success and non-zero on failure, prints a short human summary, and writes detail to
`scripts/logs/<script>-<timestamp>.log`.

## `start.ps1`

- Preconditions: `.env` present; `${DATA_ROOT}\attachments` and `${DATA_ROOT}\legacy-import` exist.
- Action: `docker compose up -d --build`, then wait up to 180 s for `caddy` and `backend` health.
- Success: exit 0 and print the system URL (`https://<SITE_ADDRESS>/`).
- Failure: exit 1, print the failing part and the last 20 log lines.
- Idempotent: safe to run when already up.

## `stop.ps1`

- Action: `docker compose down` (keeps volumes and bind mounts).
- Never removes volumes or data directories.

## `status.ps1`

- Prints a table: service, state, health, last error line (if any).
- Prints server time and free disk space on the data drive.
- Exit 0 when all required parts are healthy; exit 1 otherwise.

## `export-ca.ps1`

- Copies `root.crt` out of the `caddy` container to `${DATA_ROOT}\caddy-root.crt`.
- Optionally installs it on the local machine when `-Install` is passed (elevated `certutil`).
- Prints the path and the per-device install reminders.

## `backup.ps1 [-Label <text>]`

- Preconditions: stack running; `BACKUP_DIR` writable.
- Steps:
  1. Create `<BACKUP_DIR>\<timestamp>.partial`.
  2. `pg_dump -Fc` into `database.dump`.
  3. Copy attachments and legacy-import trees.
  4. Write `manifest.json` (see schema) with counts, sizes, duration, status.
  5. Rename `.partial` → `<timestamp>` on success only.
  6. Prune `complete` sets older than `BACKUP_RETENTION_DAYS`; never prune `failed` sets.
- Failure: leave the `.partial` directory, write a `failed` manifest inside it, exit 1 with the cause.
- Concurrent-use safe: does not stop or pause services.

## `restore.ps1 -Set <timestamp> [-Force]`

- Preconditions: named set exists with `manifest.json` `status: "success"`.
- Steps: stop `caddy`, `frontend`, `backend`; restore `database.dump` with `pg_restore --clean
  --if-exists`; replace the attachment and legacy-import trees; start the stack; verify health.
- Destructive: requires `-Force` or an interactive confirmation; refuses to run when the manifest is
  not `success`.
- Exit 0 only after all parts are healthy again.

## `register-tasks.ps1`

- Registers two Windows Task Scheduler tasks:
  - `RecordsStack-Boot`: at startup, 30 s delay, launch `Docker Desktop.exe --headless` with highest
    privileges; report failure to the event log.
  - `RecordsStack-Backup`: daily at `BACKUP_TIME`, run `backup.ps1`.
- Idempotent: replaces an existing task with the same name.
- Prints `schtasks /query` confirmation for both tasks.

## Exit-code contract

| Code | Meaning |
|---|---|
| 0 | Success |
| 1 | Expected operational failure (part unhealthy, storage missing, backup failed) |
| 2 | Misconfiguration (missing `.env`, missing required variable, unknown backup set) |
