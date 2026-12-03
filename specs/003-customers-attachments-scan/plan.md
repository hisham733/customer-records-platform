# Implementation Plan: Customer Records, Attachments & Mobile Scanning

**Branch**: `003-customers-attachments-scan` | **Date**: 2026-11-23 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/003-customers-attachments-scan/spec.md`

## Summary

Expose the Phase 2 customer identity as a working list, search, detail, and edit surface with natural
house-number ordering and pagination over 8,000+ records. Add one-to-many attachments with a strict
30 MB per-file cap, a supported-type allowlist, per-file batch results, safe generated storage names,
and two-phase deletion that leaves no orphaned files. Attachments get unguessable direct-link tokens
served without a session at `/f/{token}` behind the existing TLS front door, and phones get an
on-device multi-page scanner that crops, enhances, reorders, compiles one PDF, and uploads it only when
it fits the cap. Every action reuses the Phase 2 backend permission checks.

## Technical Context

**Language/Version**: Python 3.12 (backend); TypeScript 5.x with React 18 (frontend)

**Primary Dependencies**: Existing stack (FastAPI, SQLAlchemy 2, Alembic, psycopg 3, pydantic, React,
Vite, Tailwind, react-router-dom), plus `python-multipart` for multipart uploads and `pdf-lib` for
client-side PDF assembly. No new service; file validation is local (extension + magic bytes).

**Storage**: PostgreSQL 16 `attachments` table (migration `0004`); files under
`ATTACHMENT_ROOT/<customer_id>/<uuid>.<ext>` on the existing bind mount; the Phase 1 backup already
covers this directory and `pg_dump` covers the table.

**Testing**: pytest unit/contract/integration with real Postgres and the real attachment directory
(multipart upload, 31,457,280/31,457,281 boundary, partial batch, cascade file cleanup, public token,
permission matrix, 8,000-record search timing); Vitest for list/detail/crop-geometry/PDF assembly;
HTTP acceptance against the Compose stack. Real camera capture is verified manually on a phone.

**Target Platform**: Windows 10/11 Pro server on the LAN; desktop and mobile browsers over local HTTPS

**Project Type**: Web application (existing backend + frontend)

**Performance Goals**: First page of search results under 1 s for 95% of queries at 8,000 customers;
stable offset pagination; attachment lists without loading file contents; uploads streamed, never
buffered whole in memory beyond a bounded chunk

**Constraints**: 30 MB (31,457,280 bytes) per file inclusive; allowlist PDF/JPEG/PNG/WebP/TIFF/DOC/
DOCX/XLS/XLSX; `attachments.view` gates metadata and opening; public links expose only one file;
Caddy must route `/f/*` to the backend; disk-full and DB-failure paths must not leave partial records
or orphaned files

**Scale/Scope**: ~8,000 customers, tens of thousands of attachments, no per-customer attachment limit;
3 new backend endpoint groups (customers, attachments, public files), 2 new frontend pages plus the
scanner, 1 migration

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Standard | Gate | Status |
|---|---|---|
| I. Local-First LAN & Docker Operation | Files on the existing persistent bind mount; LAN HTTPS; no internet at runtime | PASS — new storage stays under `ATTACHMENT_ROOT`; public links use the existing TLS front door |
| II. House Number Identity & Normalization | Canonical uniqueness, raw preserved, natural ordering | PASS — Phase 2 services are reused for create/edit/search ordering; no new identity rules |
| III. Multi-Attachment Integrity & 30 MB Limit | Multiple attachments, per-file 30 MB cap, mobile multi-page scan to one PDF | PASS — enforced on upload and on the compiled PDF, in both client and server |
| IV. Non-Destructive Excel Sync & Resilient File Ingestion | Attachments have stable direct links for export; no silent deletion | PASS — links are stable and scoped; Excel itself remains Phase 4; document deletion is explicit and permissioned |
| V. Explicit Role & Granular Permission Enforcement | Backend checks on every read/write/upload/delete; public links scoped | PASS — `customers.*` and `attachments.*` dependencies on every route; `/f/{token}` returns one file only |
| Scale Readiness (8,000+) | Responsive search, sort, pagination | PASS — indexed sort key from Phase 2, measured search target; offsets bounded |
| Predictable Error Handling | Clear, actionable failures | PASS — per-file upload results, typed errors, no partial writes |
| Backup Discipline | New files and rows covered before handover | PASS — existing backup covers `ATTACHMENTS` and the database dump |

**Gate result**: PASS. No violations and no exceptions.

**Post-design re-check (after Phase 1 artifacts)**: PASS, unchanged. The designs keep files under the
existing persistent mount, enforce the cap and allowlist server-side, gate metadata and downloads on
`attachments.view`, require both delete permissions for a non-empty customer, and expose only one file
per public token.

## Project Structure

### Documentation (this feature)

```text
specs/003-customers-attachments-scan/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── http-customers.md
│   ├── http-attachments.md
│   ├── http-public-links.md
│   └── error-codes.md
└── tasks.md
```

### Source Code (repository root)

```text
backend/
├── app/
│   ├── api/
│   │   ├── customers.py        # list/search/detail/create/update/delete
│   │   ├── attachments.py      # list/upload/download/delete
│   │   └── public_files.py     # GET /f/{token}
│   ├── models/attachment.py
│   ├── schemas/
│   │   ├── customers.py
│   │   └── attachments.py
│   ├── services/
│   │   ├── customers.py        # extended: list/search/delete with attachments
│   │   ├── attachments.py      # validation, storage, batch results, deletion
│   │   └── file_types.py       # allowlist + magic-byte checks
│   └── config.py               # public base URL, upload chunk size
├── alembic/versions/0004_attachments.py
└── tests/
    ├── unit/
    │   ├── test_file_types.py
    │   └── test_attachment_paths.py
    ├── contract/
    │   ├── test_customers_api.py
    │   └── test_attachments_api.py
    └── integration/
        ├── test_customer_delete_cascade.py
        ├── test_upload_limits.py
        ├── test_public_links.py
        └── test_customer_search_scale.py

frontend/
├── src/
│   ├── pages/
│   │   ├── CustomersPage.tsx
│   │   └── CustomerDetailPage.tsx
│   ├── components/
│   │   ├── CustomerTable.tsx
│   │   ├── CustomerForm.tsx
│   │   ├── AttachmentList.tsx
│   │   ├── UploadDropzone.tsx
│   │   ├── ScannerModal.tsx
│   │   └── CropEditor.tsx
│   └── lib/
│       ├── customers.ts
│       ├── attachments.ts
│       ├── crop.ts             # crop geometry (pure, testable)
│       └── pdf.ts              # page assembly with pdf-lib
└── tests/
    ├── CustomersPage.test.tsx
    ├── crop.test.ts
    └── pdf.test.ts

Caddyfile                        # add /f/* route to the backend
```

**Structure Decision**: Extend the existing web application. Customer and attachment rules live in
services so the HTTP layer only performs permission checks and serialization. The scanner is a
frontend-only feature with pure, testable crop and PDF helpers; the server treats its output as one
ordinary PDF upload.

## Complexity Tracking

No constitution violations. Design choices worth recording:

| Choice | Why | Simpler alternative rejected because |
|---|---|---|
| Two-phase file deletion (stage rename → commit row deletion → unlink) | Prevent a DB failure from leaving dangling rows or an uncommitted delete from losing files | Deleting files first risks a failed commit with rows pointing at missing files; deleting rows first risks orphan files on disk |
| Server-side magic-byte validation in addition to extension | Prevents a renamed executable or HTML file from being stored and served | Extension-only checks are trivially bypassed and would allow unsafe content |
| Search with case-insensitive pattern matching plus the existing sort index | 8,000 rows scan quickly, avoids a new database extension and deploy risk | Trigram indexes add an extension and migration risk for a dataset this size |
| Shared label per upload request | Keeps multipart handling simple while the UI uploads separately when labels differ | Per-file label fields over one multipart request complicate validation and error mapping |
| Customer detail excludes attachments; a separate gated endpoint lists them | `customers.view` alone must not leak document metadata (FR-016) | Embedding attachments in the detail response risks accidental disclosure |
