# Data Model: Data Quality Dashboard

**Feature**: `011-data-quality-dashboard` | **Date**: 2026-11-26
**Source**: `spec.md` and `research.md`; implementation is in `plan.md`.

All entities below are **computed read-only views**; no table, column or migration is added.

## Data Quality Summary

| Attribute | Rule |
|---|---|
| total_customers | Count of all customers |
| duplicate_groups | Number of groups with at least two members under the duplicate rule |
| duplicate_customers | Sum of members in duplicate groups |
| missing_block_customers | Count of customers with null/empty/whitespace block |

The summary must be computed from the same customer snapshot as the lists so totals agree.

## Duplicate Candidate Group

| Attribute | Rule |
|---|---|
| group_key | Deterministic key from normalized name + normalized block |
| normalized_name | `normalize_arabic(full_name)` |
| normalized_block | `normalize_arabic(block)`; must be non-empty |
| display_name | Original name from a deterministic representative member |
| display_block | Original block from the representative |
| member_count | Number of members; >=2 |
| members | Ordered member list |

**Membership rule**
- Two or more customers.
- Same normalized name **and** same normalized block.
- Different canonical house numbers.
- Each customer's block must be non-blank.
- Same-house members cannot occur because house number is unique.

**Member fields**
- `customer_id`, `canonical_house_number`, `raw_house_number`, `full_name`, `block`
- `attachment_count` (all attachments, including merge outputs)
- `updated_at`

**Ordering**
- Groups: normalized name, normalized block, then the first member's house sort key.
- Members: house sort key, then name.
- Deterministic for pagination.

**Display**
- Original names/blocks are shown; normalization is only for matching.
- The page labels these as possible candidates, not confirmed duplicates.
- No confidence score.

## Missing Block Record

A customer whose `block` is null, empty or whitespace only.

| Attribute | Rule |
|---|---|
| customer_id | Existing customer |
| canonical_house_number / raw_house_number | Existing values |
| full_name | Existing value |
| block | Always null/blank for inclusion |
| attachment_count | Read-only attachment count |
| updated_at | Existing value |

Ordering: house sort key, then name. Missing block is advisory, not an invalid customer.

## Existing Customer and Attachment

- The dashboard reads existing customers and attachment counts; it never changes them.
- House-number identity/normalization is unchanged.
- 30 MB/file rules, stored paths, public links and audit behavior are untouched.
- No document contents are read.

## Pagination

- Duplicate groups: default page size 25, max 100.
- Missing-block list: default page size 50, max 200.
- Response includes page, page_size, total, pages.
- Group/member ordering is deterministic; a page may change after data edits, but each request is a
  consistent snapshot.
- Page must be >=1; invalid values return a validation error.

## Permission and audit

- `data_quality.view`: explicit backend flag; administrator role + flag required.
- Not shown in the standard-user permission picker.
- Viewing/filtering/paging writes no audit entry and no data.
- The only mutation is the 010 merge triggered from the hand-off; it keeps its own
  `customers.merge`, confirmation and `customer.merged` audit.

## Hand-off contract

For a duplicate member chosen as target:
- Navigate to `/customers/{target_id}?mergeSource={source_id}`.
- The customer detail opens the 010 merge dialog with `source_id` preselected when it differs from target.
- The admin can change the source, must type the source house number, and only then can merge.
- The dashboard itself never calls a merge endpoint.

## Consistency and failure states

- Summary and lists derive from one fetch; counts match.
- Blank-block records are never in duplicate groups.
- Cross-block/name-only groups are never created.
- A group with one member after a merge disappears on refresh.
- If a member disappears between summary and hand-off, the 010 dialog shows its normal not-found/conflict.
- Empty data returns zero summary and Arabic empty states.
- No schema changes; no backfill; no migration.

## Read-only operations

The dashboard reads:
- customers (identity/name/block/updated_at)
- attachment counts per customer

It does not write, delete, merge, audit or change settings.
