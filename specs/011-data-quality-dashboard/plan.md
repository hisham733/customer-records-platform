# Implementation Plan: Data Quality Dashboard

**Branch**: `011-data-quality-dashboard` | **Date**: 2026-11-26 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/011-data-quality-dashboard/spec.md`

## Summary

Add an administrator-only, read-only Arabic Data Quality page under More. It shows summary totals,
possible duplicate groups matching **same normalized full name + same normalized block at different
houses**, and customers with a null/blank block. Groups show members, houses, document counts and links;
an administrator can choose a target member and hand off to the existing 010 merge dialog with another
member preselected as source. There is no automatic or bulk merge and no data write. The feature is
derived from existing customer data; no table or migration is added.

## Technical Context

**Language/Version**: Python 3.12 (backend); TypeScript 5.5 with React 18.3 (frontend).

**Primary Dependencies**: Existing FastAPI, SQLAlchemy 2, PostgreSQL 16, React 18, React Router 6, Vite
5, Tailwind CSS 3, Playwright. No new runtime or dev dependency.

**Storage**: Existing PostgreSQL customer/attachment data only. No schema change, no new table, no cache
or migration; duplicate groups are computed per request.

**Testing**: pytest unit/contract/integration; Vitest + Testing Library; Playwright; existing 010 merge
tests and 008/009 regressions.

**Target Platform**: Windows 10/11 Pro reference server via Docker Compose; LAN desktop and phone
browsers; Arabic/RTL.

**Project Type**: Web application (existing `backend/`, `frontend/`).

**Performance Goals**: At 8,000 customers, summary + first duplicate/missing-block page returns in under
2 seconds; grouping is one pass over customers with a small attachment aggregate.

**Constraints**: Admin-only; read-only; exact same-name + same-block rule; blank block excluded from
duplicate groups; missing block is advisory; no name-only/cross-block/fuzzy/ML/confidence matching; no
schema change; no view audit; no automatic/bulk merge; 010 merge handoff preserves typed confirmation.

**Scale/Scope**: One office; ~8,000 customers; duplicate groups and missing-block list paginated; one
new page and read-only API group; existing 010 merge dialog reused.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Standard | Gate | Status |
|---|---|---|
| I. Local-First LAN & Docker Operation | LAN/Docker, persistent data, HTTPS | PASS — read-only page on the existing stack; no external service |
| II. House Number Identity & Normalization | Canonical house number unique; normalization; raw preserved | PASS — house number remains unique; grouping never changes identity |
| III. Multi-Attachment Integrity & 30 MB Limit | Multiple attachments; exact 30 MB; scan to one PDF | PASS — dashboard counts attachments only; no file changes |
| IV. Non-Destructive Excel Sync & Resilient File Ingestion | Export links; no silent deletion; issue reporting | PASS — no import/export path is touched |
| V. Explicit Role & Granular Permission Enforcement | Backend-enforced permissions; scoped links | PASS — admin-only view permission; links remain normal customer links |
| Quality, Performance & Reliability | 8,000+ responsive; predictable errors | PASS — deterministic one-pass grouping, pagination and Arabic states |
| Backup Discipline | Documented automated backup before handover | PASS — 009 backup unchanged; no data writes |

**Gate result**: PASS. No violations, no exceptions, no constitution amendment.

**Post-design re-check (after Phase 1)**: PASS. The design is read-only, adds no schema, changes no
customer identity, file limit, permission model, import behavior or backup; it reuses the confirmed 010
merge flow.

## Project Structure

### Documentation (this feature)

```text
specs/011-data-quality-dashboard/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── data-quality-api.md
│   ├── duplicate-grouping.md
│   └── ui-data-quality.md
└── tasks.md              # Phase 2 output (/speckit.tasks, not created here)
```

### Source Code (repository root)

```text
backend/
├── app/
│   ├── schemas/data_quality.py                  # summary/group/member/missing-block payloads
│   ├── services/data_quality.py                # one-pass grouping/summary
│   ├── api/data_quality.py                     # read-only endpoints
│   ├── services/permissions.py                 # data_quality.view
│   └── main.py
└── tests/                                       # grouping/API/permission/8k tests

frontend/
├── src/
│   ├── lib/dataQuality.ts                      # API client + Arabic labels
│   ├── pages/DataQualityPage.tsx               # summary, duplicate groups, missing block
│   ├── components/
│   │   ├── CustomerMergeDialog.tsx             # optional preselected source
│   │   ├── MoreSheet.tsx / MorePage.tsx        # admin link
│   │   └── App.tsx / strings.ts
│   ├── pages/CustomerDetailPage.tsx            # ?mergeSource hand-off
└── tests/ + e2e/                                # unit/Playwright

docs/                                            # Admin/Staff guide, runbook, evidence
```

**Structure Decision**: Keep the dashboard read-only and derive groups from existing customer rows; do
not add stored keys or a materialized view for 8,000 records. The backend enforces admin access; the
frontend reuses the 010 merge dialog for the only mutation path.

## Complexity Tracking

No constitution violations. Design choices worth recording:

| Choice | Why | Simpler alternative rejected because |
|---|---|---|
| Compute groups per request | 8k is small; no migration/index/cache invalidation | Materializing `name_key`/`block_key` adds schema and migration for little gain |
| Exact same normalized name + block | Matches the approved rule; avoids noisy name-only groups | Name-only/fuzzy matching creates many false positives |
| Exclude blank block from duplicates | Blank block is a separate quality flag; blank groups would be unreliable | Grouping blanks by name after stripping spaces creates false duplicates |
| Admin-only `data_quality.view` | Dashboard exposes names/houses across the office | `customers.view` would expose this to every standard user |
| Handoff to 010 | One confirmed merge path with audit/confirmation/permissions | A dashboard merge button would duplicate destructive logic |
| No view audit | Reads are high-frequency and 008 excludes read auditing | Auditing every page would create noise and contradict 008 |
| No schema change | Feature is derived and read-only | New tables/columns add risk without a stored workflow |

## Phase 0 and Phase 1 outputs

- `research.md` records grouping/normalization, blank-block, pagination, permission, hand-off, performance
  and no-schema decisions.
- `data-model.md` defines computed Duplicate Candidate Group/Member, Missing Block Record, Summary and
  the existing customer/attachment relationships.
- `contracts/data-quality-api.md`, `duplicate-grouping.md` and `ui-data-quality.md` define the API,
  grouping and Arabic UI.
- `quickstart.md` defines duplicate/missing-block/permission/hand-off/8k validation.

## Post-Design Constitution Re-check

PASS. The page is read-only and admin-gated, adds no schema, preserves house-number uniqueness, file
limits, public links, import behavior, audit and backup; merge remains the 010 confirmed action.
