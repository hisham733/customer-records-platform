# Quickstart & Validation: Admin Settings & Audit

**Feature**: `008-admin-settings-audit` | **Date**: 2026-11-26

Run-and-verify guide for the administrator settings and append-only audit trail. The exact field
rules are in `data-model.md`; the API/UI contracts are in `contracts/`.

## Prerequisites

- The existing stack runs on the office LAN over HTTPS with the root CA trusted.
- An administrator account and a standard user account.
- A phone and a desktop browser.
- The existing Python 3.12 backend environment, Node 20+ frontend environment and Playwright browsers.
- A test workbook with legacy file references for the file-policy check.
- Use a test database or clearly named test records; delete them after the run.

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

Apply the migration (the default settings row is created lazily on first read):

```bash
cd ..
docker compose exec -T backend alembic upgrade head
```

For the local demo stack: `https://records.office.lan/`.

## 1. Settings screen and app name

1. Sign in as an administrator, open **المزيد ← الإعدادات**.
2. Confirm the current Arabic app name/short name, all 11 attachment types enabled, and 30 MB.
3. Change the app name and short name; save.
4. Confirm:
   - the in-app title and logo area show the new Arabic name;
   - `GET /api/settings/public` and `/api/branding/manifest.webmanifest` show the new name;
   - the installed-app warning explains remove/re-add;
   - the change appears in **النشاط**.
5. Sign in as a standard user; confirm Settings is not offered and `/settings` is refused.

Expected: the name updates in open screens within 5 seconds; no redeploy is needed.

## 2. File-size policy

1. As administrator, set the maximum to **5 MB**; save.
2. As a staff user, upload a valid **5 MB** file; confirm it is stored.
3. Upload a **6 MB** file; confirm it is rejected with an Arabic message naming 5 MB and no partial
   file remains.
4. Open the scanner and create a PDF above 5 MB; confirm it is rejected with the same active limit.
5. Import a workbook whose legacy reference is 6 MB; confirm the row/file becomes an Arabic
   `file_too_large` issue and valid rows continue.
6. Set the limit to **1 MB**; confirm a 1 MB valid file is accepted and 1 MB + 1 byte is rejected.
7. Set the limit to **30 MB**; confirm a 30 MB valid file is accepted and 30 MB + 1 byte is rejected.
8. Try 0.5 MB and 31 MB; confirm both settings are rejected and the previous value remains.
9. Lower the limit below an existing attachment's size; confirm that attachment still opens.

Expected: all upload surfaces use the same active policy; existing files are never removed.

## 3. Allowed attachment types

1. Disable `.doc` in Settings; save.
2. Try a new `.doc` upload; confirm an Arabic type error.
3. Open an existing `.doc` attachment; confirm it still opens.
4. Disable `.pdf`; try a new scan; confirm the scan is rejected because PDF is disabled.
5. Re-enable the types; confirm new uploads/scans work.

Expected: at least one type must stay enabled; disabled types only affect new writes.

## 4. Audit coverage

Perform these as the administrator or a permitted user, then open **المزيد ← النشاط**:

1. A failed sign-in and a successful sign-in.
2. Create, update and delete a test customer.
3. Upload and delete a test attachment.
4. Start an import and let it complete; optionally force a failure.
5. Create/update/deactivate/delete a test user; reset a password.
6. Change branding (accent or logo).
7. Save a setting.

For each, confirm the actor, action, target, time and minimal details. Confirm:
- a failed sign-in records the attempted username and no password;
- a customer delete records the attachment count, not the note;
- an import records job-level counts, not each row;
- user/settings/branding entries record changed field names, never passwords or image bytes;
- no notes, document contents, passwords, hashes or session tokens appear;
- no customer/read/search/public-link events appear.

## 5. Activity filters and pagination

1. Filter by **from/to** dates; confirm only in-range events appear and boundaries are inclusive.
2. Filter by action; confirm only that action appears.
3. Filter by actor substring; confirm case-insensitive matches on username/full name.
4. Clear filters; confirm reset to page 1.
5. Page through results; confirm newest first and stable pages.
6. With 10,000 test events, confirm a 50-row page returns in under 2 seconds.

Expected: Arabic labels, empty/loading/error states, no read auditing, no purge/delete control.

## 6. Append-only and permissions

1. As a standard user, call `GET /api/settings`, `PUT /api/settings` and `GET /api/audit/events`;
   confirm `403`.
2. Grant `settings.manage`/`audit.view` to a standard user by direct API request; confirm the admin
   guard still refuses.
3. Attempt an application or direct SQL `UPDATE`/`DELETE` on `audit_events`; confirm it is rejected.
4. Confirm no write route exists for audit events.

## 7. Regression and rollback

Run the existing suites and spot-check:

- Arabic/RTL registry, live search and four fields;
- direct upload, multi-file upload, scanner PDF and 30 MB boundary;
- public link open, permissions, Excel export/import, issue report and reconciliation;
- PWA install/standalone and Arabic unreachable state;
- backup scripts and status unchanged.

Migration rollback check on a test database:

```bash
alembic downgrade -1
alembic upgrade head
```

Expected: zero critical/high regressions; the only intentional change is the shared file policy and
the new admin screens.

## Validation results (2026-11-26)

| Check | Result |
|---|---|
| Backend `pytest -q` | 259 passed |
| Backend `ruff check .` | clean |
| Frontend `npm run lint` | clean |
| Frontend `npm run test` | 67 passed |
| Frontend `npm run build` | built |
| Playwright `npm run test:e2e` | 20 passed, 2 mobile-only skips |
| Migration 0008 on live stack | applied |
| Live public settings | Arabic name, 11 types, 30 MB |
| Live manifest | `lang=ar`, `dir=rtl`, «سجل العملاء» |

Automated coverage includes settings validation/permissions/rollback, file-policy boundaries and
existing-file access, audit coverage/no-secrets/append-only/filters/10k page, Activity UI, dynamic app
name, settings/Activity browser journeys and the staff policy journey.

**Manual follow-up:** `SITE_ADDRESS` must match the host LAN address; the smoke used
`--resolve <site-address>:443:127.0.0.1`. Update `SITE_ADDRESS`/DNS or the phone bookmark before the
next physical-device acceptance run.

## Troubleshooting

| Symptom | Check |
|---|---|
| Settings returns 403 | Sign in as administrator; confirm the role and `settings.manage` guard |
| A disabled type still uploads | Confirm the request uses the shared policy and the backend restart/build includes it |
| Existing file disappeared | Settings must never delete attachments; check the file was not manually removed |
| A 30 MB file is rejected at a 5 MB setting | That is correct; the active limit is lower than the constitutional ceiling |
| A 31 MB setting is saved | It must be rejected; the 30 MB ceiling is hard |
| Activity shows an old/new mismatch | Confirm the event was written in the same transaction as the change |
| Sign-in blocked by audit | Sign-in audit is best effort; check the backend log for the audit error |
| Activity filters return nothing | Dates are office-local inclusive; clear both; check the action code |
| Audit row can be edited | The migration trigger is missing; re-run migrations and test direct SQL |
| Installed app keeps the old name | Remove and re-add the installed app; the manifest is updated |
| Workbook import size rejected | The 50 MB workbook limit is separate from the attachment limit |

## Cleanup

Delete the test customers, attachments, users and import jobs created for this run; the audit entries
remain by design. Use the existing delete flows and confirm the audit records the cleanup.
