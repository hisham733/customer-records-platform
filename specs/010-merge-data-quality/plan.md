# Implementation Plan: Merge & Data Quality

**Branch**: `010-merge-data-quality` | **Date**: 2026-11-26 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/010-merge-data-quality/spec.md`

## Summary

Add two explicit merge operations. An administrator can merge one source customer into a target with a
typed confirmation; the target keeps its identity, source notes are appended, extras merge target-wins,
all source attachments move with their IDs/public links, and the source is hard-deleted in a locked
transaction. A permitted user can select 2–20 PDF/JPG/PNG attachments on one customer, order them, and
create one new PDF while keeping the originals. Both operations enforce the active file policy and write
immutable audit events. Migration 0010 adds the `merge` attachment source type; there is no automatic or
bulk merge and no duplicate dashboard.

## Technical Context

**Language/Version**: Python 3.12 (backend); TypeScript 5.5 with React 18.3 (frontend); PowerShell 7
unchanged.

**Primary Dependencies**: Existing FastAPI, SQLAlchemy 2, Alembic, PostgreSQL 16, React 18, React Router
6, Vite 5, Tailwind CSS 3, pdf-lib (client scanner), Playwright. New backend runtime dependencies for
server-side merge: `pypdf` (PDF page copying) and `Pillow` (JPG/PNG page rendering). No new frontend
dependency.

**Storage**: Existing PostgreSQL and attachment storage. Source attachment rows move to the target and
keep their `stored_path`/public token; files are not moved. The attachment merge creates one new PDF row
and file. No customer merge table; the audit event is the merge history.

**Testing**: pytest unit/contract/integration; Vitest + Testing Library; Playwright; generated PDF/image
fixtures; existing 008/009 regressions.

**Target Platform**: Windows 10/11 Pro reference server via Docker Compose; LAN desktop and phone
browsers; Arabic/RTL UI.

**Project Type**: Web application (existing `backend/`, `frontend/`).

**Performance Goals**: A customer merge of typical records completes in under 2 seconds; an attachment
merge of up to 20 supported files completes without blocking the app and fails cleanly on the 30 MB
output boundary; no regression to list/search/upload.

**Constraints**: Customer merge is administrator-only and hard-deletes the source after a typed
confirmation; target house number/name/block remain; source notes appended; extras target-wins; source
attachments keep identity/public links. Attachment merge is server-side, keeps originals, supports PDF/
JPG/PNG only, 2–20 files, order controlled by the user, new PDF with `source_type=merge`, and obeys the
active file policy/30 MB ceiling. No auto/bulk merge, undo UI, duplicate dashboard, or house-number rule
change.

**Scale/Scope**: One office; ~8,000 customers; merge one source at a time; up to 20 documents per
attachment merge; existing Arabic/RTL and audit patterns.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Standard | Gate | Status |
|---|---|---|
| I. Local-First LAN & Docker Operation | LAN/Docker, persistent data, local HTTPS | PASS — merge runs in the existing backend; no internet; files stay on the LAN store |
| II. House Number Identity & Normalization | Canonical house number unique; normalization; raw preserved | PASS — target identity is unchanged; source is explicitly removed by an admin decision; no normalization change |
| III. Multi-Attachment Integrity & 30 MB Limit | Multiple attachments; exact 30 MB; scan to one PDF | PASS — attachment merge enforces the active/30 MB ceiling; originals remain; no limit change |
| IV. Non-Destructive Excel Sync & Resilient File Ingestion | Export links; no silent deletion; issue reporting | PASS — no import/export change; merge is an explicit UI action, not an import |
| V. Explicit Role & Granular Permission Enforcement | Backend-enforced permissions; scoped links | PASS — customer merge admin-only; attachment merge explicit + view/upload; public links preserved/scoped |
| Quality, Performance & Reliability | 8,000+ responsive; predictable errors | PASS — row locks/transaction rollback; Arabic errors; merge bounded to one/20 |
| Backup Discipline | Documented automated backup before handover | PASS — 009 backup status remains; merge is auditable and backup-restorable |

**Gate result**: PASS. No violations, no exceptions, no constitution amendment.

**Post-design re-check (after Phase 1)**: PASS. Target identity, 30 MB, permissions, public links,
import behavior and backup remain; the only schema change extends the attachment source-type check.

## Project Structure

### Documentation (this feature)

```text
specs/010-merge-data-quality/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── merge-api.md
│   ├── pdf-merge.md
│   └── ui-merge.md
└── tasks.md              # Phase 2 output (/speckit.tasks, not created here)
```

### Source Code (repository root)

```text
backend/
├── alembic/versions/0010_attachment_merge_type.py  # source_type check
├── pyproject.toml                                  # pypdf + Pillow
├── app/
│   ├── models/attachment.py                        # merge source type
│   ├── schemas/merge.py                            # merge request/result payloads
│   ├── services/
│   │   ├── customer_merge.py                       # lock, notes/extras, move, audit
│   │   ├── pdf_merge.py                            # pypdf/Pillow merge + errors
│   │   └── attachments.py                          # store merged PDF
│   ├── api/customers.py                            # POST merge
│   ├── api/attachments.py                          # POST attachment merge
│   ├── services/permissions.py                     # customers.merge, attachments.merge
│   ├── services/audit.py                           # merge actions
│   └── main.py
└── tests/                                          # unit/contract/integration

frontend/
├── src/
│   ├── lib/merge.ts                                # merge API clients/types
│   ├── lib/attachments.ts                          # merge source type
│   ├── components/
│   │   ├── CustomerMergeDialog.tsx                 # source select/preview/confirm
│   │   └── AttachmentList.tsx                      # selection/reorder/merge
│   ├── pages/CustomerDetailPage.tsx                # merge entry
│   ├── lib/audit.ts / strings.ts                   # Arabic labels and merge actions
│   └── App.tsx
├── tests/                                          # dialog/attachment tests
└── e2e/                                            # merge journeys

docs/                                               # Admin/Staff guide updates and quickstart
```

**Structure Decision**: Keep merge server-side so one transaction can lock customers, move attachment
rows and enforce the active file policy. The browser is the confirmation/preview surface; it never
assembles the output PDF or deletes a source row itself. Existing 008 audit, 009 backup and 007 Arabic
patterns are reused.

## Complexity Tracking

No constitution violations. Design choices worth recording:

| Choice | Why | Simpler alternative rejected because |
|---|---|---|
| Hard-delete source after typed confirmation | Matches the 005 “remove duplicate” decision; keeps one active record per house number; backup is the recovery path | Soft-delete/hidden alias requires filter changes, a blocked unique house number and more schema |
| Server-side PDF merge with pypdf/Pillow | One consistent policy/audit path; no large browser memory; supports PDF/JPG/PNG | Browser `pdf-lib` merge is less robust for large files and has no backend audit |
| Move attachment rows, leave files in place | Preserves attachment IDs, public tokens and existing paths; avoids risky file moves | Copying files would change identity/tokens or duplicate storage |
| Target-wins extras, append source notes | Keeps target identity stable without losing source notes | Target-only would silently discard source notes; per-field dialogs expand scope |
| Explicit `customers.merge` / `attachments.merge` | Merge is more sensitive than normal edit/upload; granular backend control | Reusing edit/upload hides the destructive action and prevents fine-grained grants |
| New `merge` source type | Activity/UI can distinguish a generated PDF and the source is auditable | Reusing `upload` mislabels the output |

## Phase 0 and Phase 1 outputs

- `research.md` records lock/transaction, note/extra rules, attachment move/link, PDF merge library,
  supported types/order, policy/size, permissions, audit, migration and testing decisions.
- `data-model.md` defines merge operations, target/source field rules, attachment source type and audit
  fields.
- `contracts/merge-api.md`, `pdf-merge.md` and `ui-merge.md` define the API, merge format and Arabic UI.
- `quickstart.md` defines customer-merge, attachment-merge, rollback, permission, public-link and
  regression checks.

## Post-Design Constitution Re-check

PASS. Target house-number identity is unchanged; source removal is an explicit admin action. The active
30 MB/type policy and attachment originals are preserved. Permissions are backend-enforced; public links,
Excel and backup behavior are untouched.
