# Runbook: Customer Records Platform (Phase 1)

> **الواجهة العربية (الميزة 007، 2026-11-25):** واجهة المكتب عربية بالكامل واتجاهها من اليمين إلى اليسار.
> التبويبات: **العملاء · إضافة · مسح · إكسل · المزيد**؛ صفحة **الحالة** داخل **المزيد**؛ الجذر `/` يفتح
> `/customers`، وإضافة العميل على `/customers/new`. أوراق إكسل هي **العملاء** و**المستندات**، والتطبيق
> المثبّت اسمه **سجل العملاء**. يبقى هذا الدليل بالإنجليزية للمثبّت.

> Fill in the handover evidence table in section 12 before sign-off. See
> `specs/001-bootstrap-lan-infrastructure/quickstart.md` for the acceptance steps.

## 1. System overview

| Part | What it does | Where it runs |
|---|---|---|
| caddy | HTTPS front door, local certificate authority | Compose service `caddy`, ports 80/443 |
| frontend | Status page | Compose service `frontend` |
| backend | Health, status, probe API | Compose service `backend` |
| db | PostgreSQL 16 data store | Compose service `db` (not published) |
| preflight | Storage validation before startup | One-shot Compose service |

## 2. Prerequisites

Windows 10/11 Pro, Docker Desktop (WSL2), PowerShell 7+, a reserved fixed IP, and one-time internet
access for the initial build.

## 3. Install

The full customer-PC walkthrough is in [`docs/INSTALL.md`](INSTALL.md). The short form:

1. Create `D:\CustomerRecords\attachments`, `D:\CustomerRecords\legacy-import`,
   `D:\CustomerRecords\imports`, and `D:\CustomerRecords\backups`. The `imports` folder is required by
   the startup preflight.
2. Copy `.env.example` to `.env` and set `SITE_ADDRESS`, `SITE_IP`, and a generated
   `POSTGRES_PASSWORD` (20+ characters; letters and digits only).
3. Run `.\scripts\start.ps1`.

Expected: every part reports healthy within 3 minutes and the URL is printed.

## 4. Start, stop, and status

```
.\scripts\start.ps1
.\scripts\stop.ps1
.\scripts\status.ps1
```

`stop.ps1` keeps all data. Never use `docker compose down -v` except in a documented reset.

## 5. First-run check

Open `https://<SITE_ADDRESS>/` from a second LAN machine. The system requires sign-in; use the
bootstrap administrator and set a new password when prompted. All parts must show `running`. Check
the server time and free disk space are present.

## 6. TLS and device trust

1. Run `.\scripts\export-ca.ps1 -Install` on the server to export the root certificate.
2. Install `D:\CustomerRecords\caddy-root.crt` on each device as described in
   `docs/DEVICE-TRUST.md`.
3. Open the site: it must load with no security warning.

The camera is available only when the page is served over HTTPS. `CameraCheck` refuses to request
the camera on an insecure origin and shows a clear message instead.

## 7. Persistence across restart and rebuild

```
docker compose restart
docker compose up -d --build
```

Write a probe in the Probe panel before restarting and read it back afterwards. Place a test file in
the managed attachment folder and confirm it is still there. Staged files in `legacy-import` must
also survive a restart.

## 8. Offline operation

Disable the server's internet link, keep the LAN up, and repeat the status/probe session. All parts
must stay `running` and the probe write/read must succeed. The page makes no external requests.

Windows Firewall: allow inbound TCP 80 and 443 on the private LAN profile only; block all other
inbound Docker ports (the backend and database must never be published).

## 9. Backup and retention

```
.\scripts\backup.ps1 -Label "manual-check"
```

Backups are checked every 15 minutes by `RecordsStack-Backup-Tick` and run when the saved policy is due (default 02:00). Each set contains `database.dump`, attachment and legacy copies, and `manifest.json`. Exactly the newest `BACKUP_RETENTION_SETS` successful sets are kept; failed and partial sets are kept for diagnosis and are not counted. The legacy `BACKUP_RETENTION_DAYS` name is a count fallback, not calendar days.

A failed destination must exit non-zero and leave a `failed` manifest — never a set that looks valid.

## 10. Restore

```
.\scripts\restore.ps1 -Set <timestamp> -Force
```

The procedure pauses the application, restores the database and file trees, restarts, and verifies
health. It refuses to run on a manifest whose status is not `success`.

## 11. Scheduled tasks

```
.\scripts\register-tasks.ps1
```

Registers `RecordsStack-Boot` (starts Docker Desktop headless at boot) and
`RecordsStack-Backup-Tick` (every 15 minutes, `StartWhenAvailable`). It removes the old daily
`RecordsStack-Backup` task. If the boot task does not fire after a reboot, use the documented fallback:
enable automatic sign-in and Docker Desktop's "Start Docker Desktop when you sign in" option.

## 12. Handover evidence

| Item | Value |
|---|---|
| Host name / fixed IP | TODO |
| Docker Desktop version | TODO |
| Certificate fingerprint | TODO |
| Backup schedule / last success | TODO |
| Restore drill date | TODO |

| Criterion | Result | Date |
|---|---|---|
| SC-001 start under 30 min | TODO | |
| SC-002 all parts healthy in 3 min | TODO | |
| SC-003 phone trust + camera prompt | TODO | |
| SC-004 10 restart/rebuild cycles, zero loss | TODO | |
| SC-005 offline session | TODO | |
| SC-006 backup/restore at scale | TODO | |
| SC-007 missing storage refuses start | TODO | |
| SC-008 failures identifiable in 2 min | TODO | |
| SC-009 power-loss auto-start | TODO | |
| SC-010 30 nightly sets retained | TODO | |

## 13. Accounts, permissions, and sign-in (Phase 2)

The system now requires sign-in. The status page, accounts page, and every future customer action
require an authenticated session; the Phase 1 diagnostic probe is retired and its table is dropped.

**First administrator.** Set `INITIAL_ADMIN_USERNAME`, `INITIAL_ADMIN_PASSWORD`, and
`INITIAL_ADMIN_FULL_NAME` in `.env` before starting. The bootstrap creates the account once, with a
forced password change. If no active administrator exists and those values are missing, startup fails
with a clear message.

**Upgrade from Phase 1.** Take a backup first (`scripts/backup.ps1`): migration `0003` deletes the
diagnostic probe rows. No customer or attachment data is affected.

**Accounts and permissions.** Administrators create accounts on the Users page, choose the role
(`admin` or `user`), and grant the nine permissions. Granting an action such as edit automatically
adds the matching view permission. Administrators hold every permission.

**Lockout.** Five consecutive wrong passwords lock the account for `LOCKOUT_MINUTES` (default 15).
The lockout clears by itself; an administrator can also reset the password to clear it.

**Password reset.** A reset forces a new password at the next sign-in and signs the user out
everywhere. A user changing their own password stays signed in on that device; other devices are
signed out.

**Last administrator.** The system refuses to deactivate, demote, or delete the final active
administrator.

**Sessions.** Idle timeout is 30 minutes and maximum session age is 12 hours (configurable). Signing
out ends the session. Deactivating an account ends all of its sessions immediately.

## 14. Customers, documents, scanning, and public links (Phase 3)

**Customer list.** Search is field-specific: name, house number, block, location and phone. When more than one field is filled the conditions are OR-ed. Results are ordered by block
(natural numeric order) then house number, and paged (default 500, maximum 1000). The unique identity is
(block, canonical house number): the same house may exist in different blocks, but not twice in the same
block. House numbers are digits and hyphens only; leading zeros in numeric segments are folded
(`43-06` = `43-6`). A block is required. Phone is digits only: 9 for mobile, 6–8 for a house
phone, and must not start with 0. Location is free text. `extra_fields` holds other imported
columns only. Migration `0015` enforces this and aborts if an existing record
has no block or if a block+house pair is duplicated.

**Documents.** A customer can hold many documents. Allowed types are PDF, JPEG, PNG, WebP, TIFF, DOC,
DOCX, XLS, and XLSX. Each file is limited to 30 MB (31,457,280 bytes). A batch reports each file as
stored or rejected; valid files are kept.

**Deleting.** Deleting a document removes its file and its public link. Deleting a customer warns that
its documents will go too; when documents exist, the user needs both the customer-delete and
document-delete permissions.

**Phone scanning.** Open a customer, choose **Scan with phone**, capture one or more pages, crop and
enhance as needed, reorder or remove pages, then save. One PDF is attached with source `camera_scan`.
A scan that would exceed 30 MB is refused before upload.

**Public links.** Each document has a direct link (`/f/<token>`) that opens without sign-in for use in
spreadsheets. It exposes only that file; PDFs and images open inline, office files download. Deleting
the document makes the link return not-found. Tokens are never written to logs.

**Backup.** The existing backup copies the whole attachment directory and dumps the database, so the
new attachment rows and files are included. Confirm a restore drill opens a sampled document.

**Phase 3 evidence** (record results in section 12):

| Criterion | Result |
|---|---|
| SC-001 search first page under 1 s at 8,000 | |
| SC-002 paging returns every record once | |
| SC-003 create under 2 min; duplicates refused | |
| SC-004 30 MB boundary (31,457,280 / +1) | |
| SC-005 mixed batch per-file results | |
| SC-006 three-page scan to one PDF | |
| SC-007 public link opens without a session | |
| SC-008 deleted link returns not-found | |
| SC-009 unauthorised actions refused | |
| SC-010 customer deletion leaves no files | |
| SC-011 links survive restart | |
| SC-012 oversized scan refused | |
| SC-013 dual delete permission enforced | |
| SC-014 attachment metadata hidden without permission | |

## 15. Excel export, import, and legacy documents (Phase 4)

**Export.** Excel Sync offers two downloads:

- **تصدير إلى إكسل** produces `customers-YYYY-MM-DD_HHMM.xlsx` with an `العملاء` sheet (block, canonical
  house number, owner, phone, location, notes, document count, additional columns) and a `المستندات`
  sheet (one row per document with a clickable `/f/` link). Links open without sign-in from a device on
  the office network.
- **السجل العام** produces `register-YYYY-MM-DD_HHMM.xlsx` with one sheet named `البلوكات ` in the
  office register format (sequence number, name, block, house number, phone, location, notes). Column
  checkboxes choose what is included; all seven are selected by default. Re-importing this file ignores
  the `الرقم` sequence column.

**Import.** Excel Sync → choose an `.xlsx` (maximum 50 MB, 50,000 data rows). On the first import into an empty registry, a row with no name is stored as «غير معروف»; edit the name before using change owner. The upload returns a
queued job; the page polls it. Existing customers are matched by canonical house number and only
non-blank cells update fields. A new customer needs a name. Duplicate house numbers within one workbook
are reported and skipped. Existing documents are never deleted.

**Legacy paths.** `LEGACY_PATH_MAP` translates old prefixes to subfolders under the legacy mount, for
example `{"C:\\\\LegacyDocs\\\\": "", "D:\\\\Old\\\\": "archive"}`. Supported cells are mapped
absolute paths, `file://` links, or relative paths under the mount. Columns whose headers start with
`Attachment` or `Document` are treated as document columns. Valid files are copied (not moved) into
managed storage with the 30 MB and type rules; paths outside the mount are refused.

**Job results.** Every run records counts, row-level issues (row, house number, type, specific code, value, message), and a grouped summary by specific reason with row numbers; the Excel report has a `ملخص المشكلات` summary sheet plus the detailed sheet.
and a downloadable `.xlsx` report. Users with `excel.import` and administrators can see jobs. One
import runs at a time; a restart marks an interrupted job failed without removing saved rows or
documents.

**Staging.** Uploaded workbooks live under the persistent `IMPORT_STAGING_ROOT` (`/data/imports`). The
database and document backup remain the restore source; the staging folder is transient and is not
required to restore customer records or documents.

**Phase 4 evidence** (record results in section 12):

| Criterion | Result |
|---|---|
| SC-001 export 8,000 under 2 minutes, opens cleanly | |
| SC-002 exported links open without sign-in | |
| SC-003 8,000-row import saves every valid row | |
| SC-004 existing documents unchanged | |
| SC-005 30 MB file boundary | |
| SC-006 invalid paths/files reported correctly | |
| SC-007 copied + file issues equals references | |
| SC-008 screen and downloaded report match | |
| SC-009 export/import permission refused | |
| SC-010 duplicate reference copied once per job | |
| SC-011 interrupted job marked failed safely | |
| SC-012 mixed 8,000-row counts exact | |
| SC-013 blank-name existing rows keep fields | |
| SC-014 later import copies again | |
| SC-015 job/report access scoped | |
| SC-016 imported label rule | |

## 16. Verification, backup operations, and handover (Phase 5)

**Acceptance.** `scripts/run-acceptance.ps1` runs the automated suite against the running stack, writes
`docs/evidence/automated-summary.txt`, and inserts the result into `docs/ACCEPTANCE-EVIDENCE.md`. It reads
the site, CA (`DATA_ROOT\caddy-root.crt` by default), database, and backup values from `.env`; pass
`-AdminPassword` (or set `ACCEPTANCE_ADMIN_PASSWORD`) when the administrator password has already
changed. Complete the manual rows (device trust, phone scan, 30 MB, spreadsheet links, permission matrix,
offline) with screenshots and exact device versions. Record any failure with `scripts/record-defect.ps1`;
only critical/high defects block handover.

**Backup night run.** The registered `RecordsStack-Backup-Tick` task applies the admin policy through
`scripts/backup-due.ps1`; it writes a set, prunes to `BACKUP_RETENTION_SETS` with
`scripts/prune-backups.ps1`, then runs `scripts/verify-backup.ps1`, which writes `backup-status.json` next
to the sets. It also writes `backup-scheduler.json`. `scripts/status.ps1` shows the backup result and
heartbeat. A failed backup writes a failed status and never removes the last good set.

**Retention proof.** Create 35 synthetic sets with `scripts/tests/fixtures.ps1` in a test folder, run
`scripts/prune-backups.ps1 -Root <test> -RetentionDays 30`, and record that 30 successful sets remain
while failed and partial sets are untouched. This replaces a 30-night wait.

**Scale check.** Generate 8,000 synthetic customers with
`python tests/acceptance/generate_scale_data.py --count 8000 --files 0` (the rows are marked and removed
by `--cleanup`), then run `python tests/acceptance/measure_scale_performance.py --output
docs/evidence/performance.txt` with `ACCEPTANCE_BASE_URL`, `ACCEPTANCE_CA_FILE`, and the administrator
credentials set. Target: 95% of first-page searches under 1 second.

**Off-site copy.** Each week run `scripts/offsite-copy.ps1 -Destination <removable drive>`; it copies the
newest successful set, verifies counts and sizes, and writes `offsite-copy.json` with SHA-256 hashes.
Take the drive off-site and record the date and location in `docs/ACCEPTANCE-EVIDENCE.md`.

**Restore drill.** Run `scripts/restore-drill.ps1 -Set <timestamp> -Force`. It refuses a backup from a
newer/unknown database revision, restores, measures time to healthy, compares customer and attachment
counts, hashes up to ten sampled documents, checks the set is no more than 24 hours old, and appends a
record to `docs/RESTORE-DRILL-RECORD.md`. Target: within 2 hours, all samples matching.

**Evidence and handover.** Archive evidence under `docs/evidence/`; complete
`docs/ACCEPTANCE-EVIDENCE.md`, `docs/KNOWN-ISSUES.md`, `docs/TRAINING-RECORD.md`, and
`docs/HANDOVER-RECORD.md`. The handover package checklist is in
`specs/005-verification-qa-backup/contracts/handover-contents.md`.

## 17. Branding and the installable app

**Install on a phone.** iPhone: Safari → Share → Add to Home Screen. Android: Chrome menu → Install app /
Add to Home screen. The app opens standalone with its own icon and without the browser bar. HTTPS and
the trusted root CA are required. The service worker caches only the interface shell; every `/api` call
stays live, so customer records are never stored on the device.

**Branding (administrator).** Open More → Branding. Choose a warm preset or enter a six-digit color,
then optionally upload a PNG, JPEG, or SVG logo (up to 2 MB). The server rejects a color that fails
contrast and generates the 180, 192, 512, and maskable icons from the logo. Save; already-open sessions update on their next focus or reload (no background polling). Reset restores the default accent `#A84A26`
and the default mark. Standard users cannot open the page or call the write endpoint.

**Home-screen icon.** The uploaded logo is used as the home-screen icon. Phones take the icon at install
time, so after a logo change remove and re-add the app on each phone to refresh it. The in-app logo
updates immediately.

**Backup.** The branding row, logo, and generated icons live in PostgreSQL, so the existing
`backup.ps1`/`restore.ps1` cover them; there is no new folder to copy.

**Unreachable server.** The installed shell opens and shows the clear unreachable state; it must never
show cached customer data. The manifest is `/api/branding/manifest.webmanifest` and the service worker
is served by the frontend at `/sw.js`.


## 13. Arabic interface (feature 007)

| Item | Value |
|---|---|
| App name | سجل العملاء |
| Navigation | العملاء · إضافة · مسح · إكسل · المزيد |
| Status | `/status`, reached from **المزيد** |
| Start | `/customers` (root `/` redirects) |
| Add customer | `/customers/new` |
| Customer fields | الاسم · البلوك · رقم المنزل · ملاحظات |
| Excel sheets | العملاء · المستندات |
| Install | iPhone Safari / Android Chrome; remove and re-add after a logo change |

The customer API still returns `block` and search still uses the internal `search_text`; run
`python -m app.tools.backfill_search_text` after restoring an older database.

Before upgrading a database that may contain leading-zero house numbers, run the read-only check:

```bash
docker compose exec -T backend python -m app.tools.audit_house_number_collisions
```

It prints the rows that would change and any collisions. If it reports collisions, merge or fix those
customers first; migration `0014` aborts instead of guessing which record should win.


## 18. Admin settings and audit (feature 008)

- Migration `0008_app_settings_audit` creates `app_settings` and append-only `audit_events`.
- The default settings row is created lazily: app name «سجل العملاء», short name «السجل», all 11
  extensions, 30 MB.
- `GET /api/settings/public` is public (app name/file policy); `GET/PUT /api/settings` and
  `GET /api/audit/events` require an administrator and `settings.manage` / `audit.view`.
- The 30 MB per-file ceiling is unchanged; the administrator can only lower it to 1–30 MB. Existing
  attachments are never deleted or hidden by a settings change.
- Audit is append-only: application routes have no write/delete, and a database trigger rejects
  `UPDATE`/`DELETE`. Sign-in audit is best effort; data changes roll back if their audit entry fails.
- Audit records successful changes plus sign-in/import failures; it does not record customer reads,
  searches, attachment opens or public-link views.
- Backup control is still feature 009; these settings do not change `backup.ps1`, retention or the
  scheduled task.


## 19. Merge and data quality (feature 010)

- Customer merge is administrator-only (`customers.merge`), requires typed confirmation of the source
  house number, moves all source attachments with their IDs/public tokens, appends source notes, merges
  extras target-wins, then hard-deletes the source in one locked transaction.
- Attachment merge (`attachments.merge` plus view/upload/delete) accepts 2–20 PDF/JPG/JPEG/PNG documents,
  preserves the chosen order, creates a new PDF with `source_type=merge`, deletes the source rows/files/links,
  and obeys the
  active 30 MB/PDF policy.
- `customer.merged` and `attachment.merged` are append-only Activity entries; neither stores notes or
  document contents.
- Take a backup before a real customer merge. There is no undo button; restore remains the 005 script.
- New backend dependencies `pypdf` and `Pillow` are installed by the backend image build.


## 20. Data quality dashboard (feature 011)

- Admin-only `/data-quality` read-only page; `data_quality.view` permission.
- Duplicate rule: same normalized full name + same normalized block, different canonical houses.
- Block is required. The legacy missing-block list remains in the API but is empty after migration.
- Invalid house numbers are records whose house contains anything other than digits/hyphens (letters
  or symbols); they are listed for correction.
- `customer.merged`/`attachment.merged` are not produced by viewing. The only merge path is 010, opened
  with `?mergeSource=` from a group and still requiring typed confirmation.
- No schema change or migration; 8k summary/first pages must stay under 2 seconds each.
