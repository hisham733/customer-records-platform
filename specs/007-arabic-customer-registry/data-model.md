# Phase 1 Data Model: Arabic Customer Registry

**Feature**: `007-arabic-customer-registry` | **Date**: 2026-11-25

## Customer

The existing customer record remains the core entity. This feature adds one optional business field
(`block`) and one internal search field (`search_text`); it does not change the identity.

| Field | Type | Null | Rules |
|---|---|---|---|
| `id` | UUID | no | Primary key; unchanged |
| `canonical_house_number` | varchar(100) | no | Normalized house number; **UNIQUE**, unchanged; the only customer identity |
| `raw_house_number` | varchar(100) | no | The value entered by the user; preserved for display |
| `house_number_sort_key` | varchar(200) | no | Natural sort key; unchanged |
| `full_name` | varchar(255) | no | Required; trimmed; at most 255 |
| `block` | varchar(100) | **yes** | New; optional; trimmed; at most 100; **not unique and not part of identity** |
| `notes` | text | yes | Optional; preserved as entered |
| `extra_fields` | jsonb | no | Existing imported extras; preserved; not one of the four primary fields |
| `search_text` | text | no | New; internal; normalized concatenation of name, block, canonical house, raw house and notes; never returned by the public API |
| `created_by` | UUID | yes | Existing user reference |
| `created_at` / `updated_at` | timestamptz | no | Existing timestamps; `updated_at` is refreshed on changes and search-text rebuilds |

### Identity and normalization

- The **canonical house number** remains the unique identity. A duplicate is rejected regardless of
  block.
- House-number normalization is unchanged: trim, collapse consecutive hyphens into one, remove spaces
  around hyphens, trim again (`43 -- 6` → `43-6`, `44--6` → `44-6`). The original input is preserved.
- `block` is a free-text optional attribute; it is not required and never participates in duplicate
  checks.
- No unique constraint is added on `block` and no composite unique key is introduced.

### Search text

`search_text` is derived from the customer, not authored directly:

```text
normalize_arabic(full_name) + " " + normalize_arabic(block) + " " +
normalize_arabic(canonical_house_number) + " " + normalize_arabic(raw_house_number) + " " +
normalize_arabic(notes)
```

`normalize_arabic` removes Arabic diacritics (`U+064B–U+0652`, `U+0670`), removes tatweel
(`U+0640`), maps `أ/إ/آ/ٱ`→`ا`, `ى`→`ي`, `ة`→`ه`, `ؤ`→`و`, `ئ`→`ي`, casefolds Latin letters, and
collapses whitespace.

Search matches `search_text` with `%normalized-query%`; a query is normalized with the same function.
The derived field is rebuilt whenever name, block, house number, raw house number or notes change, and
during import.

### Validation rules

- Name is required; an Arabic message is returned when empty.
- Housing/house number is required, normalized and unique; an Arabic duplicate message names the
  existing customer.
- Block is optional; when present it is trimmed and limited to 100 characters.
- Note is optional.
- No other field is required for a normal customer record.
- The public API returns `block`; it does **not** return `search_text` or `extra_fields` beyond the
  existing contract.

### Migration and backfill

`0007_customer_block_search`:

1. Add `block` (`varchar(100)`, nullable).
2. Add `search_text` (`text`, non-null, default empty string).
3. Keep the existing unique constraint on `canonical_house_number` and the sort-key index.
4. A separate idempotent CLI, `python -m app.tools.backfill_search_text`, fills `search_text` for rows
   where it is empty or stale, using the same normalization as the service. It is safe to re-run and
   never changes identity, attachments or notes.

No attachment, import-job, user, permission or branding schema changes. `extra_fields` is preserved;
block is not copied automatically from an old extra column (the real import will populate it through
the new block header).

### Relationships

- Customer → Attachments: existing one-to-many; unchanged.
- Customer → User (created_by): existing; unchanged.
- Block: an attribute of Customer, not a separate entity.

### Volume and scale

- Existing target: ~8,000 customers; block adds at most 100 characters per row; search text adds the
  normalized name/block/notes/house text. No new table or attachment storage.
- Existing search targets remain: 95% of first-page searches under one second; live results update
  within one second of a typing pause.
- No sort order change: the customer list remains ordered by the natural house-number sort key.

## Import Issue

Existing `ImportIssue` rows keep their `issue_type` codes. `message` text becomes Arabic for user
display; the Arabic issue report and UI labels map the codes. No schema change.

## Branding / installed app

The existing Branding Profile keeps the accent, logo and icons. The manifest name/description/dir
become Arabic with the fixed default «سجل العملاء». The editable app name is feature 008.

## Public read model (changed part)

`CustomerPublic` adds:

| Field | Meaning |
|---|---|
| `block` | Optional location block, displayed and searchable; never an identity key |

`search_text` remains internal and is not part of any response.
