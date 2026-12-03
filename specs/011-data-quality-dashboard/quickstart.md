# Quickstart & Validation: Data Quality Dashboard

**Feature**: `011-data-quality-dashboard` | **Date**: 2026-11-26

Run-and-verify guide for duplicate discovery, missing-block review and the 010 merge hand-off. Exact
rules are in `data-model.md`; API/UI details are in `contracts/`.

## Prerequisites

- Existing stack with 007 Arabic normalization, 008 audit and 010 customer merge.
- An administrator account and a standard user.
- Test customers with Arabic name variants, same/different blocks and null/blank blocks.
- Existing attachments for document counts.
- 8,000-customer test data or the scale generator for performance.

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

No migration is required; confirm `alembic current` stays at `0010`.

## 1. Duplicate rule

Create test customers:

1. Same normalized name + same block, different houses:
   `أحمد علي` / block `4` at `43-6`
   `احمد علي` / block `4` at `43-8` (Arabic variant/diacritic case)
2. Same name + different block: `أحمد علي` / block `5` at `43-10` → not grouped.
3. Blank block: `أحمد علي` / no block at `43-12` → missing-block only.
4. Name-only: different names with same block → not grouped.
5. Add zero-document and multi-document members; confirm counts.

As administrator, open **المزيد ← جودة البيانات**.

Expected:
- Group 1 appears as **مرشحو التكرار** with both houses and document counts.
- Groups 2–4 do not appear as duplicate groups.
- Blank-block record appears in **عملاء بلا بلوك**.
- Same house cannot appear twice (unique identity).

## 2. Summary and pagination

1. Compare summary cards with the lists:
   - total customers
   - duplicate groups
   - customers in duplicate groups
   - missing-block customers
2. Create enough groups/rows to span multiple pages; page through both sections.
3. Confirm no duplicates/missing rows between pages, stable ordering and accurate page count.
4. With no data, both sections show Arabic empty states and zero summary counts.

## 3. Missing block

1. Confirm null, `""` and whitespace-only blocks are included.
2. Confirm a filled block disappears after editing the customer.
3. Confirm the count decreases after the edit and the list refreshes.
4. Open a missing-block link; confirm normal customer detail/edit.

## 4. Merge hand-off

1. In a duplicate group choose a member as target.
2. Confirm the URL is `/customers/{target}?mergeSource={source}` and the 010 dialog opens with the
   other member preselected.
3. Confirm no merge occurs before typed source-house confirmation.
4. Complete the merge; return to Data Quality; refresh; confirm the source disappears and the group is
   recomputed.
5. Choose another source in the 010 dialog if needed; confirm it is possible.
6. If the source has already gone, confirm the normal 010 conflict/not-found message.

## 5. Read-only and permissions

1. As a standard user, open More and request `/data-quality`/the APIs; confirm the link is absent and
   backend requests return 403.
2. As administrator, page/filter/open customers; confirm no customer, attachment, settings or audit row
   was created or changed.
3. Confirm Activity has no entries for dashboard views.
4. Confirm the only merge audit entry appears after the 010 confirmation.

## 6. 8,000-customer performance

Run the scale fixture (or existing 8k data) and measure:

- summary endpoint
- first duplicate-groups page
- first missing-block page

Expected: each under 2 seconds; no per-customer attachment query/N+1. Record timings in
`docs/ACCEPTANCE-EVIDENCE.md`.

## 7. Regression

Run the existing suites and spot-check:

- Arabic list/detail/search, 30 MB attachments, public links;
- 008 settings/audit;
- 009 backup status;
- 010 customer/attachment merge and permissions;
- Excel export/import.

Expected: no identity, schema, file, link, audit or merge regression.

## Validation results (2026-11-26)

| Check | Result |
|---|---|
| Backend `pytest -q` | 297 passed (including audit-delete fix) |
| Backend `ruff check .` | clean |
| Frontend `npm run lint` | clean |
| Frontend `npm run test` | 75 passed |
| Frontend `npm run build` | built |
| Playwright `npm run test:e2e` | 32 passed, 2 mobile-only skips |
| Acceptance `pytest tests/acceptance` (local Linux) | 22 passed, 3 Windows-only skipped |
| 8k summary/duplicates/missing pages | each under 2 seconds |
| Live data-quality summary | 1 customer, 0 groups, 1 missing-block |
| Migration | 011 added none; audit-delete fix is 0011 |

Automated coverage includes Arabic normalization groups, cross-block/blank exclusion, missing-block
definitions, attachment counts, deterministic pagination, admin-only access, no-write/no-view-audit
behavior and the 010 preselected-source hand-off.

**Manual follow-up:** the physical phone/desktop acceptance matrix and the Windows backup-task registration
from 009 remain on the reference server.

## Troubleshooting

| Symptom | Check |
|---|---|
| A same-name pair is not grouped | Blocks differ or one is blank; only same non-blank normalized block groups |
| A cross-block pair is grouped | Confirm the rule/implementation uses both normalized name and normalized block |
| Blank-block record in duplicate list | Exclude null/empty/whitespace before grouping |
| Summary disagrees with list | Recompute summary/list from one snapshot |
| Page repeats/misses a group | Check deterministic ordering and pagination |
| Dashboard slow | Check one aggregate query, no N+1 attachment count, 8k measurement |
| Non-admin can see the page | Check route/backend `data_quality.view` admin guard |
| Merge started without confirmation | The dashboard must only navigate; 010 typed confirmation must remain |
| Activity gains rows on view | Dashboard reads must not audit |

## Close

Record duplicate/missing-block evidence, permission refusal, read-only checks, 8k timings and hand-off
results, then close feature 011.
