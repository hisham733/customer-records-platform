# Contract: Operator Scripts Added in Phase 5

All scripts run on the Windows host with PowerShell 7 and Docker Desktop. They exit `0` on success and
non-zero on failure, print a short summary, and write a log under `scripts/logs/`.

## `scripts/verify-backup.ps1 [-Set <timestamp>]`

- Selects the newest successful set unless `-Set` is given.
- Checks the manifest, `pg_restore --list` on the dump, and attachment/legacy counts and sizes.
- Writes `backup-status.json` (contract `backup-status.schema.json`) next to the sets.
- Exit `0` for `ok`; `1` for `failed`/`missing`; `2` for misconfiguration.

## `scripts/prune-backups.ps1 [-Root <dir>] [-RetentionDays 30] [-DryRun]`

- Keeps the newest N successful sets, deletes older successful sets, never deletes failed sets or
  `.partial` directories.
- Used by the backup flow and by the generated-set retention proof.
- Prints the kept/deleted set names; `-DryRun` reports only.

## `scripts/offsite-copy.ps1 -Destination <drive-or-path>`

- Copies the newest successful set, verifies count/size against the manifest, hashes the dump and
  manifest, and writes `offsite-copy.json` in the destination.
- Refuses when the destination is missing, has insufficient space, or already holds a different set
  unless `-Replace` is given.
- Exit `0` on a verified copy.

## `scripts/restore-drill.ps1 -Set <timestamp> [-Force]`

- Runs `restore.ps1`, measures time to all parts healthy, compares customer/attachment counts, hashes a
  sample of documents against the backup, and writes a drill record under `docs/`.
- Fails if the restore exceeds 2 hours or any sampled document differs.
- Exit `0` on a successful drill.

## `scripts/run-acceptance.ps1 [-BaseUrl <url>] [-CaFile <path>] [-AdminUsername <name>] [-AdminPassword <password>] [-AdminNewPassword <password>] [-Cycles <n>] [-ManualOnly] [-AutomatedOnly]`

- Reads `SITE_ADDRESS`, `DATA_ROOT`, database, backup, and app-version values from `.env`; defaults the
  base URL to `https://SITE_ADDRESS` and the CA to `DATA_ROOT/caddy-root.crt`.
- Falls back to `INITIAL_ADMIN_USERNAME` / `INITIAL_ADMIN_PASSWORD`; pass `-AdminPassword` when the
  administrator password has already been changed.
- Runs the automated acceptance suite, writes `docs/evidence/automated-summary.txt`, and updates the
  automated-results block in `docs/ACCEPTANCE-EVIDENCE.md`.
- With `-ManualOnly`, prints the manual checklist and exits without running tests or requiring a password.
- Exit `0` only when the automated tests pass and the evidence sheet is updated.

## `scripts/record-defect.ps1 -Severity <critical|high|medium|low> -Flow <text> -Impact <text> -Owner <text> [-Workaround <text>]`

- Appends a `D-###` row to `docs/KNOWN-ISSUES.md`.
- Refuses to close a defect unless `-Status resolved|accepted` and a workaround is given for accepted
  medium/low defects.
- Exit `0` when the row is written.

## Shared rules

- Scripts never delete a successful backup set except through retention.
- Scripts never print passwords or session tokens.
- Every script writes a timestamped log and prints the path on failure.
