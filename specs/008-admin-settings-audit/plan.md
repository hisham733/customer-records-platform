# Implementation Plan: Admin Console — In-App Settings & Audit Log

**Branch**: `008-admin-settings-audit` | **Date**: 2026-11-26 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/008-admin-settings-audit/spec.md`

## Summary

Add an administrator-only Arabic Settings screen and an append-only audit trail. The settings hold the
Arabic app name/short name, the enabled subset of the existing 11 attachment extensions, and a
lower-only maximum upload size from 1–30 MB. The policy is enforced by every attachment path: direct
upload, scanner PDF, and legacy ingestion; existing files remain readable even when their type is
disabled or their size exceeds a newly lowered limit. The audit records successful data changes and
sign-in success/failure, with actor snapshots, minimal metadata, source and timestamp, and never
passwords, notes or document contents. An Arabic Activity screen gives administrators date/action/actor
filters and pagination. Settings/Activity are admin-only; backup control is 009 and merge is 010.

## Technical Context

**Language/Version**: Python 3.12 (backend); TypeScript 5.5 with React 18.3 (frontend); PowerShell 7
(operator scripts, unchanged)

**Primary Dependencies**: Existing FastAPI, SQLAlchemy 2, Alembic, PostgreSQL 16, React 18, React Router
6, Vite 5, Tailwind CSS 3, Radix Dialog, Playwright. No new runtime or dev dependency is required; the
audit and settings layers use the existing stack.

**Storage**: Existing PostgreSQL. Add singleton `app_settings` and append-only `audit_events`; no new
store. Existing attachments, imports, branding and customer storage are unchanged. Existing
attachments above a lowered limit stay on disk and remain readable.

**Testing**: pytest unit/contract/integration; Vitest + Testing Library; Playwright browser acceptance;
existing acceptance/regression suites updated for the shared file policy and audit hooks.

**Target Platform**: Windows 10/11 Pro reference server via Docker Compose; LAN clients on iOS Safari,
Android Chrome, Windows Chrome/Edge.

**Project Type**: Web application (existing `backend/`, `frontend/`).

**Performance Goals**: Activity returns a page of up to 50 events in under 2 seconds at 10,000 stored
events; settings saves take effect in open screens within 5 seconds; file-policy checks add no
measurable regression to the existing upload, scanner and 8,000-row import paths.

**Constraints**: 30 MB remains the hard per-file ceiling; the administrator may only lower it to a whole
number of MB from 1–30. Settings/Activity are administrator-only and backend-enforced. No customer,
search, attachment-read or public-link auditing; no audit purge/delete. Arabic/RTL, house-number
identity, permissions, attachments, scanning, public links, workbook limits and backup scripts stay
unchanged except for the explicit file policy.

**Scale/Scope**: One office; ~8,000 customers; at least 10,000 audit events; 11 attachment extensions;
two new admin screens and two new settings/audit API groups; one migration.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Standard | Gate | Status |
|---|---|---|
| I. Local-First LAN & Docker Operation | Operate on the LAN without internet; local HTTPS; persistent data | PASS — settings/audit live in PostgreSQL; no external service; existing LAN/HTTPS behavior unchanged |
| II. House Number Identity & Normalization | Canonical house number unique; normalization; raw preserved | PASS — no customer identity/normalization change |
| III. Multi-Attachment Integrity & 30 MB Limit | Multiple attachments; exact 30 MB; scan to one PDF | PASS — 30 MB stays the hard ceiling; the admin setting is lower-only and shared by all upload paths; no constitutional amendment |
| IV. Non-Destructive Excel Sync & Resilient File Ingestion | Export links; no silent deletion; issue reporting | PASS — legacy files use the shared policy and become import issues; existing attachments are never deleted by a settings change |
| V. Explicit Role & Granular Permission Enforcement | Backend-enforced permissions; scoped links | PASS — settings/audit are admin-only and backend-enforced; explicit flags exist; no new public access path |
| Quality, Performance & Reliability | 8,000+ responsive; predictable errors | PASS — indexed audit pagination; Arabic policy errors; consistent policy across surfaces |
| Backup Discipline | Documented automated backup before handover | PASS — backup scripts/status unchanged; backup control is 009 |

**Gate result**: PASS. No violations, no exceptions, no constitution change.

**Post-design re-check (after Phase 1)**: PASS. The design adds two tables, admin-only APIs/screens and
shared file-policy validation. It does not change house-number identity, the 30 MB ceiling, attachment
storage, permissions, public links, backup behavior or the import row/workbook limits.

## Project Structure

### Documentation (this feature)

```text
specs/008-admin-settings-audit/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── settings-api.md
│   ├── audit-api.md
│   ├── file-policy.md
│   └── ui-settings-activity.md
└── tasks.md              # Phase 2 output (/speckit.tasks, not created here)
```

### Source Code (repository root)

```text
backend/
├── alembic/versions/0008_app_settings_audit.py    # settings, audit, append-only trigger
├── app/
│   ├── models/
│   │   ├── app_settings.py                        # singleton settings
│   │   └── audit_event.py                         # immutable audit record
│   ├── schemas/
│   │   ├── app_settings.py                        # public/admin/update payloads
│   │   └── audit.py                               # event/filter/page payloads
│   ├── services/
│   │   ├── app_settings.py                        # defaults, validation, policy
│   │   ├── audit.py                               # record, login events, query
│   │   ├── file_types.py                          # FilePolicy-aware validation
│   │   ├── attachments.py                         # policy-aware store/delete + audit
│   │   ├── customers.py                           # audit customer changes
│   │   ├── users.py                               # audit user changes
│   │   ├── branding.py                            # audit branding changes
│   │   ├── excel_import.py                        # policy + import audit
│   │   └── import_jobs.py                         # job-level audit
│   ├── excel/legacy_ingestion.py                  # policy-aware legacy files
│   ├── api/
│   │   ├── settings.py                            # GET/PUT + public
│   │   ├── audit.py                               # activity list
│   │   ├── auth.py                                # sign-in audit
│   │   ├── customers.py, attachments.py, users.py, branding.py, excel.py  # audit hooks
│   │   └── __init__.py / main.py                  # routers
│   ├── services/permissions.py                    # settings.manage, audit.view
│   └── auth/dependencies.py                       # admin+permission guard
└── tests/                                         # unit/contract/integration

frontend/
├── src/
│   ├── lib/
│   │   ├── settings.ts                            # settings client + file policy
│   │   ├── settings.tsx                           # provider + useSettings
│   │   ├── audit.ts                               # activity client
│   │   ├── fileTypes.ts                           # extension labels/accept list
│   │   └── strings.ts                             # Arabic Settings/Activity labels
│   ├── pages/
│   │   ├── SettingsPage.tsx                       # admin form
│   │   └── ActivityPage.tsx                       # admin log + filters
│   ├── components/
│   │   ├── MoreSheet.tsx / MorePage.tsx           # Settings + Activity links
│   │   ├── UploadDropzone.tsx                     # policy-aware picker
│   │   ├── ScannerModal.tsx                       # dynamic max
│   │   ├── Logo.tsx                               # dynamic Arabic name
│   │   └── ui/                                     # existing
│   ├── App.tsx                                    # provider + routes
│   └── index.html                                 # default Arabic title
├── tests/                                         # unit/component tests
├── e2e/                                           # admin settings/activity journeys
└── playwright.config.ts

docs/                                              # Admin/Staff guide updates; runbook note
scripts/                                           # backup scripts unchanged
tests/acceptance/                                  # regression updates
```

**Structure Decision**: Keep the existing FastAPI + React split. Settings and audit are backend-owned
because every client must see the same file policy and every write must create the same audit record.
The frontend gets a small public settings provider for the app name and file rules, plus two
administrator-only Arabic screens. The audit log is queried by the backend with indexed filters and is
never exposed as a writable resource.

## Complexity Tracking

No constitution violations. Design choices worth recording:

| Choice | Why | Simpler alternative rejected because |
|---|---|---|
| Singleton `app_settings` row in PostgreSQL | One office-wide policy, survives rebuilds, readable by every container; no env edit | Env-only settings need a restart and cannot be edited in-app; local files add another persistent store |
| Shared `FilePolicy` object | One policy for upload, scanner and legacy import; no divergent limits | Separate checks per surface drift and produce inconsistent Arabic errors |
| Explicit transactional audit service | Audit must roll back with the change; services know the entity id and changed fields | Middleware/generic SQLAlchemy events cannot reliably capture before/after values or roll back with the action |
| Append-only trigger + no write endpoint | Enforces “cannot edit or delete” even through SQL/bugs | Application-only discipline is weaker and unverifiable |
| Best-effort sign-in audit | A failed audit write must not lock everyone out of the office | Failing sign-in on audit outage creates an availability incident |
| Job-level import auditing | Avoids thousands of events for one workbook; keeps Activity usable | Per-row/per-file audit volume obscures real changes and slows imports |
| Public settings read for app name/file rules | Login and upload pickers need the policy before admin-only screens; the data is not sensitive | Authenticated-only settings make the login logo and first upload picker stale/incorrect |
| Separate Activity API with indexed filters | Admin can answer “who changed what” without scanning a generic log table | Reusing import/status feeds cannot express actor/action/date filters |

## Phase 0 and Phase 1 outputs

- `research.md` records the settings storage, shared file-policy, audit/transactions, append-only,
  login audit, Activity query, access control, dynamic app name and testing decisions.
- `data-model.md` defines Application Settings and Audit Event fields, constraints, indexes,
  default/migration behavior, and the policy validation rules.
- `contracts/settings-api.md`, `audit-api.md`, `file-policy.md` and `ui-settings-activity.md` define the
  API, policy and UI contracts.
- `quickstart.md` defines the runnable admin-settings, file-policy, audit, Activity and regression
  validation scenarios.

## Post-Design Constitution Re-check

PASS. House-number identity and normalization are untouched. The 30 MB limit remains the hard ceiling;
the administrator can only lower it. Existing attachments are never removed by a settings change.
Excel/legacy ingestion keeps the non-destructive issue-reporting rule. Settings/Activity are
administrator-only and backend-enforced. Backup behavior remains feature 009.
