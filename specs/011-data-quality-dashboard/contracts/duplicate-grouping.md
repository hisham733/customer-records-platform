# Contract: Duplicate Grouping

**Feature**: `011-data-quality-dashboard` | **Date**: 2026-11-26

## Rule

A duplicate candidate group is a set of **at least two** customers where:

1. `normalize_arabic(full_name)` is equal;
2. `normalize_arabic(block)` is equal;
3. `block` is not null/empty/whitespace;
4. canonical house numbers differ.

Use the existing 007 `normalize_arabic` exactly. Do not add a second normalization, fuzzy matching,
name-only cross-block matching, ML or a confidence score.

## Exclusions

- Blank block → missing-block list only; never duplicate group.
- Different blocks → not grouped even when names match.
- Same canonical house → impossible under the unique identity rule; excluded defensively.
- Name-only matches → not grouped.
- Missing/deleted customer → disappears on the next snapshot.

## Counts

- `member_count` = number of customers in the group.
- `attachment_count` per member = count of all attachment rows (including `merge` outputs).
- Summary duplicate counts aggregate groups/members from the same snapshot.
- No content/notes are read for counts.

## Ordering

- Groups: normalized name, normalized block, then first member's house sort key.
- Members: house sort key, then name.
- Pagination after deterministic ordering.

## Performance

One customer fetch with attachment-count aggregate, then one normalization/grouping pass. No N+1
queries. Target: under 2 seconds for 8k customers for summary/first duplicate page.

## Read-only

Grouping never writes or audits. The only merge action is the 010 hand-off.
