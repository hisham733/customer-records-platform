# Installation Guide: Customer Records Platform on a Customer PC

**Audience**: the installer (you), standing at the customer's Windows reference server.
**Goal**: a working, trusted, backed-up system on the office LAN, ready for data import and handover.
**Time**: about 60–90 minutes, plus the first Docker build (5–15 minutes with internet).

This guide is self-contained. It repeats the essentials from `docs/RUNBOOK.md` so you do not need to
switch documents during the install. Use `docs/DEVICE-TRUST.md` for the per-device certificate steps.

---

## 0. What you are installing

```
Office LAN
  ├─ Windows desktop (Chrome/Edge + Excel)
  ├─ Android phone (Chrome)          ──►  https://records.office.lan
  └─ iPhone (Safari)                      │
                                          ▼
                        Windows reference server (fixed LAN IP)
                        ┌──────────────────────────────────────────┐
                        │ Docker Desktop                           │
                        │  caddy :80/:443  (HTTPS + local CA)      │
                        │    ├─ /api, /f, /healthz → backend:8000  │
                        │    └─ everything else    → frontend:80   │
                        │  backend → PostgreSQL 16 (not published) │
                        └──────────────────────────────────────────┘
                          D:\CustomerRecords      E:\RecordsBackup
                          (live data)             (separate disk)
```

Everything runs in Docker. The host needs only Docker Desktop and PowerShell 7. Python and Node are
**not** installed on the host for normal operation.

---

## 1. Before you start: collect these values

Fill this in before touching the PC. You will paste these into `.env`.

| Item | Your value | Notes |
|---|---|---|
| Server fixed LAN IP | `192.168.___.___` | Reserve it on the router (DHCP reservation) |
| Site name | `records.office.lan` | Must resolve on every device — see §6 |
| Data drive | `D:` | Live data, attachments, imports |
| Backup drive | `E:` | **Separate physical disk** from the data drive |
| Off-site drive | `F:` | Removable USB drive, kept off-site |
| Database password | _generate_ | 20+ chars, letters and digits only — see §6 |
| Initial admin password | _generate_ | 12+ chars, one-time; changed at first sign-in |
| Old legacy document path | `C:\LegacyDocs\` | Used by `LEGACY_PATH_MAP` if documents are imported |
| App version | `0.2.0` | Keep the value from `.env.example` unless told otherwise |

**Checklist of what you need physically**

- Windows 10/11 **Pro** 64-bit, 4 GB RAM minimum (8 GB recommended), 2+ cores.
- 20 GB free on `C:` for Docker images, plus the data/backup disks.
- Docker Desktop installed and running.
- PowerShell 7 (`pwsh`) installed.
- Internet access **once**, for the first image build.
- A USB stick to carry `caddy-root.crt` to the phones (never carry the private key).

---

## 2. Prepare Windows

Run these in an **elevated PowerShell 7** window (`pwsh`).

### 2.1 Set a fixed IP and a Private network profile

Reserve the IP on the router. On the PC, confirm the profile is **Private** (Docker and the firewall
rules depend on it):

```powershell
Get-NetConnectionProfile
# If NetworkCategory is Public:
Set-NetConnectionProfile -InterfaceAlias "Ethernet" -NetworkCategory Private
```

### 2.2 Keep the server awake

```powershell
powercfg /change standby-timeout-ac 0
powercfg /change hibernate-timeout-ac 0
powercfg /change monitor-timeout-ac 15
```

Set **Windows Update** to install outside office hours and notify before restarting. A reboot stops the
stack until Docker Desktop starts again (see §10).

### 2.3 Open only the two web ports

```powershell
New-NetFirewallRule -DisplayName "Records HTTPS" -Direction Inbound -Protocol TCP `
  -LocalPort 443 -Action Allow -Profile Private
New-NetFirewallRule -DisplayName "Records HTTP" -Direction Inbound -Protocol TCP `
  -LocalPort 80 -Action Allow -Profile Private
```

Do **not** open 8000 (backend) or 5432 (database). They are not published by Compose; the rules above
are the only inbound access the system needs.

### 2.4 Confirm time is correct

Wrong clock time breaks sign-in sessions and backup timestamps.

```powershell
w32tm /resync
Get-Date
```

---

## 3. Install the prerequisites

### 3.1 WSL2 and Docker Desktop

```powershell
wsl --install          # reboot if prompted
winget install -e --id Docker.DockerDesktop
```

If `winget` is unavailable, install Docker Desktop from docker.com manually. Hardware virtualization
must be enabled in the BIOS.

In **Docker Desktop → Settings**:

- **General**: *Use the WSL 2 based engine* — ON.
- **General**: *Start Docker Desktop when you sign in* — ON (needed for the boot fallback).
- **Resources**: give Docker at least 4 GB RAM if the PC has 8 GB or more.

### 3.2 PowerShell 7

The nightly backup scheduled task runs `pwsh`, not Windows PowerShell 5.1.

```powershell
winget install -e --id Microsoft.PowerShell
```

### 3.3 Verify

```powershell
docker version
docker compose version
pwsh -v
```

Both Docker commands must answer, and `pwsh` must report version 7 or newer.

---

## 4. Put the application on the server

Copy the project folder to `C:\RecordsPlatform`.

Rules:

- **Do not** put it under OneDrive, Desktop sync, or a path with spaces.
- Do not copy `data\backups` from another machine.
- The folder must contain `docker-compose.yml`, `Caddyfile`, `backend\`, `frontend\`, `scripts\`, `docs\`.

Example from a USB stick:

```powershell
New-Item -ItemType Directory -Force C:\RecordsPlatform | Out-Null
robocopy "D:\installer\my-project" C:\RecordsPlatform /E /XD node_modules .venv __pycache__ data /XF .env docker-compose.override.yml
Set-Location C:\RecordsPlatform
Get-ChildItem
```

---

## 5. Create the data folders

`start.ps1` refuses to run if the storage areas are missing, and the startup preflight additionally
requires an `imports` folder. Create all of them:

```powershell
$data = 'D:\CustomerRecords'
foreach ($area in @('attachments','legacy-import','imports','backups')) {
    New-Item -ItemType Directory -Force (Join-Path $data $area) | Out-Null
}
New-Item -ItemType Directory -Force 'E:\RecordsBackup' | Out-Null
```

- `attachments` — uploaded and scanned documents (written by the app).
- `legacy-import` — read-only source folder for the customer's existing files.
- `imports` — staging for Excel import jobs and reconciliation reports.
- `backups` — only used if `BACKUP_DIR` points here; keep the real backups on `E:`.
- `E:\RecordsBackup` — nightly backup sets on a **different physical disk** from `D:`.

Restrict permissions to the Windows account running Docker and local Administrators. Do not share these
folders on the network — the app serves them over HTTPS.

---

## 6. Write the `.env` file

```powershell
Set-Location C:\RecordsPlatform
Copy-Item .env.example .env
notepad .env
```

### 6.1 Generate the two passwords

```powershell
function New-AlnumPassword([int]$n) {
    $chars = ([char[]](48..57 + 65..90 + 97..122))
    -join (1..$n | ForEach-Object { $chars | Get-Random })
}
"DB:    $(New-AlnumPassword 28)"
"Admin: $(New-AlnumPassword 16)"
```

Use **letters and digits only** for `POSTGRES_PASSWORD`: it is embedded in the database URL, and
symbols such as `@`, `:`, `/`, or `#` break the connection string. `INITIAL_ADMIN_PASSWORD` must be at
least 12 characters and is changed at the first sign-in.

### 6.2 Set these values

```dotenv
# --- required for this install -------------------------------------------------
SITE_ADDRESS=records.office.lan
SITE_IP=192.168.1.50

DATA_ROOT=D:/CustomerRecords
BACKUP_DIR=E:/RecordsBackup

POSTGRES_DB=records
POSTGRES_USER=records
POSTGRES_PASSWORD=<your 28-char alphanumeric password>

BACKUP_ENABLED=true
BACKUP_RETENTION_SETS=30
BACKUP_TIME=02:00
# Legacy fallback, interpreted as a count of successful sets:
BACKUP_RETENTION_DAYS=30

APP_VERSION=0.2.0

INITIAL_ADMIN_USERNAME=admin
INITIAL_ADMIN_FULL_NAME=Office Administrator
INITIAL_ADMIN_PASSWORD=<your 16-char one-time password>

# Only if legacy documents are imported; keep the double backslashes.
LEGACY_PATH_MAP={"C:\\LegacyDocs\\": ""}
```

Leave the remaining values from `.env.example` unchanged:

- `IMPORT_STAGING_ROOT=/data/imports` — a container path, not a Windows path.
- `MAX_WORKBOOK_BYTES=52428800`, `MAX_IMPORT_ROWS=50000`.
- `SESSION_*`, `PASSWORD_MIN_LENGTH=12`, `LOCKOUT_*`, `COOKIE_SECURE=true`.
- `UPLOAD_CHUNK_BYTES=1048576`.

### 6.3 How devices will reach the site

`SITE_ADDRESS` is the name in the certificate. Every device must resolve it, or the browser shows a
security warning and the phone camera will not work.

**Option A — name + address (recommended).** Keep `SITE_ADDRESS=records.office.lan` and set
`SITE_IP` to the fixed IP. Add a DNS record on the office router/DNS server:
`records.office.lan → 192.168.1.50`. On the server itself you can also add to
`C:\Windows\System32\drivers\etc\hosts`:

```
192.168.1.50  records.office.lan
```

**Option B — IP only (no DNS).** Set `SITE_ADDRESS=192.168.1.50` and leave `SITE_IP` empty. Devices
open `https://192.168.1.50/`. Do not set `SITE_IP` equal to `SITE_ADDRESS`; Caddy would define the
same site twice.

---

## 7. First start

Make sure Docker Desktop is running, then:

```powershell
Set-Location C:\RecordsPlatform
.\scripts\start.ps1
```

What happens on the first run:

1. Images build (needs internet). This is the slow step.
2. `preflight` checks `attachments`, `legacy-import` and `imports`; missing folders fail the start.
3. `backend` applies database migrations automatically and creates the initial administrator.
4. `frontend` and `caddy` start.
5. The script waits until every part is healthy and prints `System is running: https://...`.

Check it:

```powershell
.\scripts\status.ps1
```

Expected: `db`, `backend`, `frontend`, `caddy` all `healthy`; server time; free space on `D:`;
four mount paths; and `Backup status: not recorded yet` (until §10).

Start from scratch if the first build failed: read the troubleshooting section (§16), fix the cause,
then run `start.ps1` again. Never use `docker compose down -v` on a system with data.

---

## 8. Certificate and device trust

Do this before browsing from any device, so you never train users to click through warnings.

```powershell
Set-Location C:\RecordsPlatform
.\scripts\export-ca.ps1 -Install
```

- Writes `D:\CustomerRecords\caddy-root.crt`.
- Prints the SHA-256 fingerprint — **record it in `docs/RUNBOOK.md` §12**.
- `-Install` adds it to the server's Trusted Root store.

Install the certificate on each device exactly as in `docs/DEVICE-TRUST.md`:

- Windows: `certutil -addstore -f "ROOT" D:\CustomerRecords\caddy-root.crt` (elevated).
- Android: Settings → Security → Encryption & credentials → Install a certificate → CA certificate.
- iPhone: install the profile, then Settings → General → About → Certificate Trust Settings → enable.

Verify: `https://records.office.lan/` must load with **no** security warning on each device. Never
copy the CA **private** key off the server.

---

## 9. First sign-in and accounts

1. Open `https://records.office.lan/` on the server.
2. Sign in with `INITIAL_ADMIN_USERNAME` / `INITIAL_ADMIN_PASSWORD`.
3. You are forced to set a new password. Give that new password to the office administrator, not to
   staff.
4. Create the office users and assign the nine permissions as described in `docs/ADMIN-GUIDE.md`:
   at least **one administrator** and **two staff**.
5. Confirm the last-administrator rule: you cannot remove or demote the final administrator.

---

## 10. Scheduled backups

```powershell
Set-Location C:\RecordsPlatform
.\scripts\register-tasks.ps1
```

This registers:

| Task | What it does |
|---|---|
| `RecordsStack-Boot` | Starts Docker Desktop headless at boot (best effort) |
| `RecordsStack-Backup-Tick` | Runs `scripts\backup-due.ps1` every 15 minutes; applies the app policy and heartbeat |

Prove it immediately:

```powershell
schtasks /Run /TN "RecordsStack-Backup-Tick"
Start-Sleep -Seconds 30
.\scripts\status.ps1
```

Expected: a new set under `E:\RecordsBackup\<yyyy-MM-dd_HHmmss>`; `verify-backup.ps1` prints
`Backup status: ok`; `status.ps1` shows the same status. The JSON is
`E:\RecordsBackup\backup-status.json`.

Check retention without deleting anything:

```powershell
.\scripts\prune-backups.ps1 -DryRun
```

**If the boot task does not fire after a reboot** (Docker Desktop is not a true server runtime), use
the documented fallback:

- enable automatic sign-in for the Windows account, and
- enable *Start Docker Desktop when you sign in* in Docker Desktop.

After a reboot, verify with `.\scripts\status.ps1` before the office starts work.

---

## 11. Off-site copy

The nightly backup stays in the office. Each week, copy a verified set to the removable drive:

```powershell
Set-Location C:\RecordsPlatform
.\scripts\offsite-copy.ps1 -Destination F:\RecordsBackup
```

Check `offsite-copy.json` on the drive (set name, date, counts, hashes), then take the drive off-site.
Record the date and storage location in `docs/ACCEPTANCE-EVIDENCE.md` and
`docs/HANDOVER-RECORD.md`.

If a destination already contains a copy with the same set, add `-Replace` only after confirming the
existing copy is not the only one.

---

## 12. Restore drill

Do this once before handover, and again after any major change. It replaces live data, so run it in a
quiet window.

```powershell
.\scripts\restore.ps1 -Set <yyyy-MM-dd_HHmmss> -Force      # print the set names first
.\scripts\restore-drill.ps1 -Set <yyyy-MM-dd_HHmmss> -Force
```

`restore-drill.ps1` measures time to healthy, compares customer and attachment counts, hashes sampled
documents, and writes `docs/RESTORE-DRILL-RECORD.md`. Target: healthy within **2 hours**, and the set
used no more than **24 hours** old.

`restore.ps1` refuses a backup whose manifest is not `success` and refuses a set with no recorded
database revision — that is intentional.

---

## 13. Load the customer data

Only the operator handles the customer's workbook. The system reads it programmatically; evidence that
contains real customer data stays in the office.

1. Place the source workbook in the read-only legacy folder, for example:
   `D:\CustomerRecords\legacy-import\reconciliation\source.xlsx`.
2. Run the reconciliation (container paths are on the left of each `-`):

```powershell
docker compose run --rm --no-deps --entrypoint python backend -m app.tools.reconcile_import `
  --source /data/legacy-import/reconciliation/source.xlsx `
  --output /data/imports/reconciliation/report.xlsx `
  --base-url http://backend:8000 `
  --username <admin> --password <password>
```

3. The report appears at
   `D:\CustomerRecords\imports\reconciliation\report.xlsx` with `Summary`, `Customers`, and
   `Decisions` sheets.
4. The office fills `Decisions` (`merge`, `rename`, `keep`, `remove`) for conflicts; apply them through
   the normal UI/import, rerun, and repeat until **Unexplained differences = 0**. See
   `docs/RECONCILIATION-WORKFLOW.md`.
5. Record the freeze window, final import, and delta edits in `docs/HANDOVER-RECORD.md`.

The normal Excel import/export screens and the legacy document ingestion are described in
`docs/RUNBOOK.md` §15.

---

## 14. Post-install verification and evidence

Run the automated acceptance suite on the reference server. The host needs Python 3.12 with `pytest`
and `openpyxl`, or a prepared `backend\.venv`. The script reads the site, CA, database, and backup
values from `.env`, so normally only the administrator password is supplied:

```powershell
py -3.12 -m venv backend\.venv
backend\.venv\Scripts\python -m pip install pytest openpyxl

# quiet window: the suite restarts the stack and runs a restore drill
.\scripts\run-acceptance.ps1 -AdminPassword '<current administrator password>'
```

It uses `https://SITE_ADDRESS` and `DATA_ROOT\caddy-root.crt` by default, writes
`docs/evidence/automated-summary.txt`, and inserts the result into `docs/ACCEPTANCE-EVIDENCE.md`. On a
fresh administrator the first run changes the password to `<password>-changed`; set `-AdminNewPassword`
to choose that value, and pass the new value as `-AdminPassword` on later runs if you set one.

Then complete the manual rows in `docs/ACCEPTANCE-EVIDENCE.md` for the devices you have:

- first-visit trust on Android and iPhone;
- multi-page scan on Android Chrome and iOS Safari;
- 30 MB exact upload accepted, 30 MB + 1 byte refused;
- spreadsheet link opens in Excel without sign-in;
- permission matrix per role;
- offline session on the reference LAN.

One screenshot per row in `docs/evidence/`, named `<row-id>-<short-description>-<YYYY-MM-DD>.<ext>`.
A pass without an evidence pointer is invalid.

Record in `docs/RUNBOOK.md` §12: host name / fixed IP, Docker Desktop version, certificate fingerprint,
backup schedule and last success, restore drill date.

### Installable app and branding

1. On each phone, open `https://<SITE_ADDRESS>/` in Safari or Chrome and use **Add to Home Screen**.
   The app opens standalone; the local root CA must already be trusted.
2. Sign in and set a new password. As the administrator, open **More → Branding**, choose the accent,
   upload the office logo, save, and confirm a second device updates after the app is focused or reloaded.
3. The uploaded logo becomes the home-screen icon. After a later logo change, remove and re-add the app
   on each phone; the in-app logo updates immediately.
4. The branding row, logo, and generated icons are stored in PostgreSQL and are covered by the normal
   backup and restore; no extra folder is needed.
5. The installed shell caches only the interface. When the server is unreachable it shows an offline
   state and never displays cached customer records.

The PWA manifest is served at `/api/branding/manifest.webmanifest`; the service worker is `/sw.js`.

---

## 15. Daily operation cheat sheet

```powershell
Set-Location C:\RecordsPlatform

.\scripts\start.ps1                 # start (safe to run when already running)
.\scripts\stop.ps1                  # stop, keeps all data
.\scripts\status.ps1                # health, time, free space, backup status
.\scripts\backup.ps1 -Label "manual"   # on-demand backup
.\scripts\verify-backup.ps1         # check the newest set
.\scripts\offsite-copy.ps1 -Destination F:\RecordsBackup
.\scripts\restore.ps1 -Set <timestamp> -Force
```

Logs: `scripts\logs\` for script runs; `docker compose logs --tail=100 backend` for the application.

Never run `docker compose down -v`. It deletes the database volume.

---

## 16. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `Missing .env file` | `.env` not created | `Copy-Item .env.example .env`, edit §6 |
| `Required storage area 'attachments' is missing` | Folder not created | Run the §5 folder block |
| `PREFLIGHT FAILED: import_staging ... missing` | `imports` folder not created | Create `D:\CustomerRecords\imports` |
| `port is already allocated` on 80/443 | IIS, another web server, or a second stack | `netstat -ano | findstr :443`, stop that PID, then `start.ps1` |
| Containers stay `starting`/`unhealthy` | Slow first build, low RAM, disk full | `docker compose ps`, `docker compose logs --tail=50 backend`, free space, retry |
| `https://...` shows a security warning | CA not installed or not trusted | Reinstall per `docs/DEVICE-TRUST.md`; on iOS enable Certificate Trust Settings |
| Phone camera unavailable | Page not a secure origin | Fix the certificate first; camera never works on an insecure origin |
| Cannot open `records.office.lan` | No DNS/hosts entry | Add the router DNS record or use **Option B** (IP as `SITE_ADDRESS`) |
| `Backup failed: ...` | `BACKUP_DIR` missing, wrong drive letter, or disk full | Check `E:\`, free space, then `.\scripts\backup.ps1`; partial sets are left for diagnosis |
| `Backup status: failed` | `verify-backup.ps1` found a mismatch | Read `E:\RecordsBackup\backup-status.json`; take a fresh backup; check `pg_restore` output |
| Scheduled backup did not run | Task disabled, `pwsh` missing, Docker not running, user signed out, or backend unreachable | Task Scheduler → `RecordsStack-Backup-Tick` → History; confirm `pwsh -v` and `backup-scheduler.json`; use the §10 fallback |
| Docker not running after reboot | Boot task did not fire | Enable auto sign-in + *Start Docker Desktop when you sign in*; run `start.ps1` |
| `restore.ps1` refuses the set | Manifest not `success` or no `db_revision` | Take a new backup with the current version; never restore a failed/partial set |
| Excel import rejects the file | Over 50 MB or 50,000 rows | Split the workbook; limits are in `.env` |
| System slow at large data | Low RAM or slow disk | Give Docker more RAM; exclude `C:\RecordsPlatform` and WSL from real-time antivirus scanning |
| Clock drift after sleep | WSL clock skew | `wsl --shutdown`, then `.\scripts\start.ps1` |

---

## 17. Updating the application later

1. Take a backup: `.\scripts\backup.ps1 -Label "pre-update"`.
2. Replace the project folder contents with the new version, keeping your `.env` and `D:\`.
3. `docker compose up -d --build` — the backend applies migrations at startup.
4. `.\scripts\status.ps1` and `.\scripts\verify-backup.ps1`.
5. Re-run the restore drill for any change that touches the database.

If the update fails, you can restore the `pre-update` set with `restore.ps1`.

---

## 18. Sign-off checklist

- [ ] `.env` filled; `SITE_ADDRESS`/`SITE_IP` reachable from a second device.
- [ ] `status.ps1` shows all four services healthy.
- [ ] Root CA trusted on Windows, Android, and iPhone; fingerprint recorded.
- [ ] First admin password changed; one administrator and two staff created.
- [ ] `RecordsStack-Backup-Tick` registered, run once, `backup-status.json` = `ok` and heartbeat fresh.
- [ ] `prune-backups.ps1 -DryRun` reports retention as expected.
- [ ] Off-site copy verified on the removable drive.
- [ ] Restore drill recorded, within 2 hours.
- [ ] App installed on the iPhone and Android phone; home-screen icon is correct.
- [ ] Accent and logo saved; a second session updated after focus/reload.
- [ ] The administrator knows to remove and re-add the app after a logo change.
- [ ] Branding is included in the backup/restore proof.
- [ ] Acceptance evidence rows filled with pointers.
- [ ] Handover record signed by the office manager.

Related documents: `docs/RUNBOOK.md` (operations), `docs/ADMIN-GUIDE.md`, `docs/STAFF-GUIDE.md`,
`docs/DEVICE-TRUST.md`, `docs/RECONCILIATION-WORKFLOW.md`, `docs/ACCEPTANCE-EVIDENCE.md`.
