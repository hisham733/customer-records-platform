# Contract: Arabic Search Normalization

**Feature**: `007-arabic-customer-registry` | **Date**: 2026-11-25

## Purpose

Define exactly how Arabic text is compared so the live search and import matching behave
consistently.

## Normalization rules

Applied to both the stored search text and the typed query:

| Rule | Example |
|---|---|
| Trim and collapse whitespace | `  أحمد   علي ` → `أحمد علي` |
| Remove diacritics (`U+064B–U+0652`, `U+0670`) | `أَحْمَد` → `احمد` |
| Remove tatweel (`U+0640`) | `محـــمد` → `محمد` |
| Unify alef forms `أ إ آ ٱ` → `ا` | `أحمد` / `إحمد` / `آحمد` → `احمد` |
| Unify `ى` → `ي` | `مصطفى` → `مصطفي` |
| Unify `ة` → `ه` | `فاطمة` → `فاطمه` |
| Unify `ؤ` → `و`, `ئ` → `ي` | `مؤمن` → `مومن` |
| Casefold Latin | `Ali` → `ali` |
| Keep digits and Latin letters | `43-6`, `A-12` |

The rules apply to matching only; the original name, block, notes and raw house number remain
unchanged for display and export.

## Search document

For each customer the internal text is:

```text
normalize(full_name) + " " + normalize(block) + " " + normalize(canonical_house_number) + " " +
normalize(raw_house_number) + " " + normalize(notes)
```

The query is a substring match (`%normalized query%`) over that text. It therefore matches name,
block, housing and note with one query.

## Behavior

- Empty or whitespace-only query returns the normal list.
- Matching covers Arabic diacritic-free spellings, alef/yaa/taa-marbuta variants and Latin casing.
- The original entered text is not rewritten by search or normalization.
- New, updated and imported customers rebuild the search text; existing rows are filled by the
  idempotent backfill command.
- No result is shown without the latest query; the frontend cancels stale requests.
- No fuzzy/typo correction beyond the listed variants is promised.

## Performance

At 8,000 customers, 95% of first-page searches must return in under one second. A sequential
normalized substring search is expected to meet this; if a later measurement exceeds the target, a
trigram index can be added without changing this contract.
