# Research: Data Quality Dashboard

**Feature**: `011-data-quality-dashboard` | **Date**: 2026-11-26

All decisions are resolved from the approved rule (same normalized name + same normalized block), the
existing Arabic normalization and the existing 010 merge flow.

## 1. Data source and schema

**Decision**: Derive every summary, group and missing-block row from the existing `customers` and
`attachments` tables per request. Add no table, column, cache or migration.

**Rationale**: The office has ~8,000 customers; a single read plus in-memory grouping is cheap and avoids
schema/index maintenance. The dashboard is read-only and does not need a stored workflow.

**Alternatives considered**:
- Add `name_key`/`block_key` columns and indexes — a migration and backfill for little gain at 8k.
- Materialized view/cache — invalidation complexity and stale results after every customer edit.
- A new duplicate table — unnecessary and risks conflicting with the live customer data.

## 2. Duplicate rule

**Decision**: A duplicate candidate group contains two or more customers where the **normalized full
name** and **normalized block** are equal, and canonical house numbers differ. Use the existing
`normalize_arabic` for both name and block.

**Rationale**: This is the approved rule. It catches Arabic spelling variants/diacritics while staying
deterministic and explainable. House number is unique, so same-house members cannot occur; the rule still
checks it for safety.

**Alternatives considered**:
- Name-only across blocks — more false positives and explicitly excluded.
- Fuzzy/ML similarity — unstable, hard to explain and outside scope.
- Confidence scores — no approved scoring rule; the page must not imply certainty.

## 3. Blank block handling

**Decision**: Treat `block IS NULL`, empty string and whitespace-only as missing. Exclude those records
from duplicate groups; show them only in the missing-block list. A record with a non-blank block is never
in the missing-block list.

**Rationale**: Blank block cannot support a trustworthy same-block match. Missing block is a separate
advisory quality signal, not an invalid customer.

**Alternatives considered**:
- Group blank blocks by name — likely false groups of unrelated residents.
- Treat blank block as its own value — hides the quality issue and creates noisy groups.

## 4. Name/block normalization and display

**Decision**: Use `normalize_arabic` exactly as the existing search uses it (diacritics, alef/yaa/taa
variants, tatweel, casefold, whitespace collapse). Group on normalized values, display each member's
original name and block. Do not strip the Arabic definite article or convert Arabic-Indic digits beyond
what `normalize_arabic` already does.

**Rationale**: The dashboard must agree with search. Introducing a second normalization would create
groups the office cannot explain.

**Alternatives considered**:
- A separate duplicate-normalizer — divergence from search and unpredictable groups.
- Fuzzy token matching — outside scope.

## 5. Attachment counts

**Decision**: Compute one aggregate attachment count per customer with an outer join/group-by query;
display it for each member and missing-block row. Do not read document contents.

**Rationale**: Counts help the admin choose a target and assess records without N+1 queries or privacy
risk.

**Alternatives considered**:
- N+1 attachment queries — unnecessary at 8k and slower.
- Excluding zero-document customers — the spec includes them; no-document checks are separate/out of scope.

## 6. Summary and pagination

**Decision**: Compute the summary and sorted groups from one customer snapshot. Summary:
`total_customers`, `duplicate_groups`, `duplicate_customers`, `missing_block_customers`. Groups sorted by
normalized name, normalized block, then house sort key; missing-block rows sorted by house sort key then
name. Paginate after grouping with deterministic totals/pages.

**Rationale**: One snapshot keeps counts consistent with the lists. Deterministic ordering makes
pagination stable and testable.

**Alternatives considered**:
- Separate count queries per endpoint — possible drift between numbers.
- Unordered results — unstable pages and confusing review.

## 7. Access control

**Decision**: Add `data_quality.view` to the backend permission catalog and require administrator role +
this flag for every dashboard endpoint. The frontend route is admin-only and the link appears only for
administrators. The flag is not exposed in the standard-user picker.

**Rationale**: The dashboard exposes names/houses across the office. The explicit flag keeps backend
enforcement auditable, while admin-only matches the approved scope.

**Alternatives considered**:
- Reuse `customers.view` — would expose the dashboard to every standard user.
- Grant to standard users — outside scope and increases privacy exposure.

## 8. Read-only and audit behavior

**Decision**: No dashboard endpoint writes customers, attachments, settings or audit events. Viewing,
filtering and paging create no audit entries. The only mutation is the existing 010 merge after the admin
confirms it from the hand-off.

**Rationale**: 008 explicitly excludes read auditing; duplicating merge logic on the dashboard would be
unsafe. Read-only keeps the page a discovery tool.

**Alternatives considered**:
- Audit every dashboard view — noise; contradicts 008.
- Inline edit/merge from the dashboard — duplicates confirmation/permission/audit paths.

## 9. Merge hand-off

**Decision**: For each member, offer “اجعله الهدف”; navigate to `/customers/{id}?mergeSource={otherId}`.
`CustomerDetailPage` opens the existing 010 `CustomerMergeDialog` with that source preselected; the admin
still chooses/confirms and the existing permissions/audit apply. The dialog can still search for another
source.

**Rationale**: One merge path preserves typed confirmation, row locks and audit. The dashboard needs no
write API.

**Alternatives considered**:
- A dashboard merge endpoint — duplicates the destructive path.
- A separate merge page — more UI without benefit.

## 10. Performance

**Decision**: Fetch 8k customers plus attachment counts in one query, normalize/group in one Python pass,
and measure first summary/duplicate page under 2 seconds. No background job or pagination at the DB for
grouping (groups require normalized names).

**Rationale**: 8k rows are small; one query avoids N+1 and keeps the behavior deterministic. The page can
cache only in memory for a request, not persistently.

**Alternatives considered**:
- SQL-only normalized grouping — difficult with the existing custom Arabic normalization and no stored
  key column.
- A cache — invalidation after every edit; unnecessary at 8k.

## 11. UI placement and Arabic

**Decision**: Add `/data-quality` under More for administrators. Arabic page with summary cards,
duplicate-group section, missing-block section, pagination and clear “مرشح” wording. Empty/loading/error
states; 44×44 actions; RTL logical spacing. No edit controls beyond normal links and the 010 hand-off.

**Rationale**: More is the admin area after 007. Keeping both checks on one page matches the office
workflow.

**Alternatives considered**:
- Separate pages for duplicates/missing block — more navigation for a small review task.
- A dashboard on the customer list — harder to scan groups and counts.

## 12. Testing strategy

**Decision**:
- Backend unit/integration for normalization groups, blank/cross-block exclusion, missing-block
  definitions, counts, pagination, 8k performance, permissions and no-write/no-audit behavior.
- Frontend tests for summary/groups/missing list, hand-off query and permission hiding.
- Playwright for duplicate review, missing pagination, merge hand-off and non-admin refusal.
- Regression for 010 merge, 008 audit, 009 backup and search.

**Rationale**: The most dangerous failures are false duplicate groups, inconsistent counts, accidental
writes and broken hand-off; each needs a direct test.

**Alternatives considered**:
- Unit-only — cannot prove browser hand-off/pagination.
- Manual-only — slow and not repeatable at 8k.

## Resolved unknowns

| Technical Context item | Resolution |
|---|---|
| Storage | Existing customer/attachment data only; no schema |
| Duplicate rule | Same normalized name + block; different houses |
| Blank block | Missing list only; excluded from duplicates |
| Counts | One aggregate per customer |
| Ordering | Name/block/house deterministic |
| Permission | `data_quality.view`, admin-only |
| Hand-off | Target link + 010 dialog preselected source |
| Writes | None; no view audit |
| Performance | One query + one pass under 2s at 8k |
| Testing | pytest, Vitest, Playwright |
