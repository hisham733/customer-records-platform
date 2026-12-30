# Part 2 — Customer Registry & House-Number Identity

> **Project:** Customer Records & Document Attachment System (`my-project`)
> **Based on:** the actual repository (backend, frontend, migrations, tests, docs).
> **Status of this document:** investigation and teaching material only. No application code,
> configuration, database record, migration or deployment was modified while producing it.
> **File:** `PART_2_ARCHITECTURE.md`
>
> **Amendment 2026-12-03 (three):** import issues now carry a specific `issue_code`; the UI and Excel report group them by reason (e.g. missing name: rows 2, 45, 55, 98).
>
> **Amendment 2026-12-03 (two):** blocks are now a plain number or A/B only (uppercase, never `1A`);
> block search is a typeable list on customers/table/owners; attachment merge deletes the source
> files and requires `attachments.delete`.
>
> **Amendment 2026-12-03:** phone and location are now first-class columns; customer search is
> field-specific (name, house, block, location, phone) and OR-ed when several fields are filled; the
> global search is hidden; `extra_fields` is merged (not replaced) on update and holds only other
> imported columns. Sections that describe four fields, global search, or replace semantics are
> superseded.

---

## Learning Roadmap

### Part 2 title

**Customer Registry & House-Number Identity** — the core business area that turns the authenticated
user from Part 1 into someone who can find, create, edit and remove customer records.

### Why this part comes after Part 1

Part 1 stopped at the dashboard: you learned how a person signs in, how a server-side session becomes
a `User`, how `must_change_password` is enforced, and how `require_permission` guards an endpoint.
All of that is plumbing. The product exists to manage **customer records and their documents**. The
first thing a signed-in clerk does is look up a customer by house number or name. Part 2 explains the
data model, the identity rule (one canonical house number per block), the Arabic search index, the
CRUD service, the HTTP API, and the screens that use them. Without this part, the rest of the system
(attachments, scanning, Excel, merge, data quality) has no anchor.

### Number of lessons

**10 lessons.** Estimated study time: 4–6 hours, plus hands-on exploration.

| # | Lesson | Main question |
|---|---|---|
| 1 | The customer domain and its fields | What is a customer record? |
| 2 | House-number identity | Why `43 -- 6` and `43-6` are the same customer |
| 3 | Arabic search text | Why `احمد` finds `أحمد` |
| 4 | Create, update and delete service | How does a write really happen? |
| 5 | The HTTP API surface | Which endpoint does what, and who may call it? |
| 6 | The frontend list and table | How does the UI fetch and page data? |
| 7 | Detail, form, owner change and merge UI | What can a user do from one record? |
| 8 | Owner history and the owner register | How are ownership changes remembered? |
| 9 | Integrity, concurrency, cascade and merge | What protects the data under load? |
| 10 | Tests, security review and operations | How do we know it works, and where is it weak? |

### Learning objectives

By the end you should be able to:

1. Explain the customer fields and which one is the identity.
2. Trace a raw house number through `normalize_house_number`, validation and `house_number_sort_key`.
3. Explain how Arabic search normalization and `customers.search_text` work together.
4. Read `create_customer`, `update_customer` and `delete_customer` and explain every transaction
   boundary and rollback path.
5. Map each `/api/customers...` endpoint to its required permission and error codes.
6. Explain why `/table`, `/owner-history` and `/owners` are declared before `/{customer_id}`.
7. Read the React list, table, detail and form and explain debounce, abort, pagination and filters.
8. Explain owner history (`initial`, `changed`, `restored`) and the owner register.
9. Identify the real integrity guards (application pre-check, database unique constraint, row locks)
   and the real gaps (no optimistic locking, merge disabled in the UI, raw value not preserved).
10. Run the relevant backend and frontend tests and interpret their results.

### Prerequisites from Part 1

You should already understand:

- Server-side sessions and the `records_session` cookie.
- `get_current_user` and the difference between authentication and authorization.
- `require_permission`, `require_admin_permission`, `has_permission`, and the "admin holds all
  permissions" rule.
- The error envelope `{detail, code, context}` and the frontend `ApiError`.
- The React auth context (`AuthProvider`, `useAuth`, `useCan`) and `ProtectedRoute`.
- CSRF origin checking (it applies to the write endpoints in this part too).

### Scope of Part 2

**In scope:** customer model, house-number normalization and sorting, Arabic search text, customer
CRUD, list/table/detail/form screens, owner change and owner history, merge backend (and its disabled
UI), permissions on customer endpoints, delete cascade interaction with attachments, tests.

**Out of scope (later parts):** attachment upload/download/preview, phone scanning to PDF, public
`/f/<token>` links, Excel export/import, backup/restore, audit screens, data-quality dashboard,
branding/PWA, admin settings. Attachments appear here only where customer deletion or merge touches
them.

### How to use this document

Read one lesson at a time. Open the files named in "Where it lives" beside the lesson. Run the small
test command at the end of a lesson if you want immediate feedback. The "Suggested questions" are for
self-checking; try answering before reading the next lesson.

---

## System Map

### Component architecture (actual implementation)

```mermaid
flowchart LR
    subgraph Browser["Browser / installed PWA"]
        CP["CustomersPage<br/>CustomersTablePage<br/>CustomerDetailPage"]
        CF["CustomerForm<br/>CustomerTable<br/>CustomerMergeDialog"]
        API["frontend/src/lib/customers.ts<br/>apiRequest"]
    end

    subgraph Backend["FastAPI backend"]
        R["app/api/customers.py<br/>/api/customers*"]
        DEP["auth.dependencies<br/>require_permission"]
        SVC["services/customers.py<br/>services/owners.py<br/>services/customer_merge.py"]
        HN["services/house_number.py"]
        AR["services/arabic.py"]
        AUD["services/audit.py"]
        MOD["models/customer.py<br/>models/owner_history.py<br/>models/attachment.py"]
    end

    subgraph DB["PostgreSQL"]
        T1[("customers")]
        T2[("customer_owner_history")]
        T3[("attachments")]
        T4[("audit_events")]
        T5[("users")]
    end

    CP --> API
    CF --> API
    API -->|"GET/POST/PATCH/DELETE<br/>/api/customers..."| R
    R --> DEP
    R --> SVC
    SVC --> HN
    SVC --> AR
    SVC --> AUD
    SVC --> MOD
    MOD --> T1
    MOD --> T2
    MOD --> T3
    AUD --> T4
    DEP --> T5
```

### Entity relationship diagram (customer area)

```mermaid
erDiagram
    USERS ||--o{ CUSTOMERS : "created_by"
    USERS ||--o{ CUSTOMER_OWNER_HISTORY : "changed_by"
    USERS ||--o{ ATTACHMENTS : "uploaded_by"
    USERS ||--o{ AUDIT_EVENTS : "actor (nullable)"
    CUSTOMERS ||--o{ ATTACHMENTS : "has many"
    CUSTOMERS ||--o{ CUSTOMER_OWNER_HISTORY : "has history"

    CUSTOMERS {
        uuid id PK
        varchar canonical_house_number UK
        varchar raw_house_number
        varchar house_number_sort_key
        varchar full_name
        varchar block
        text notes
        text search_text
        jsonb extra_fields
        uuid created_by FK
        timestamptz created_at
        timestamptz updated_at
    }
    CUSTOMER_OWNER_HISTORY {
        uuid id PK
        uuid customer_id FK
        varchar owner_name
        varchar previous_name
        varchar action
        uuid changed_by FK
        timestamptz changed_at
    }
    ATTACHMENTS {
        uuid id PK
        uuid customer_id FK
        varchar original_filename
        text stored_path UK
        varchar mime_type
        bigint file_size_bytes
        varchar public_token UK
        varchar source_type
    }
    AUDIT_EVENTS {
        uuid id PK
        uuid actor_user_id FK
        varchar action
        jsonb metadata
        timestamptz occurred_at
    }
```

### Key terminology

- **Customer** — one office record, identified by a **canonical house number**.
- **Housing / رقم المنزل** — the UI name for the house number. It is the identity.
- **Block / البلوك** — a required location classification. It is searchable, displayed, and **part of**
  identity.
- **Canonical house number** — the normalized form stored in `customers.canonical_house_number`
  (e.g. `43-6`). The pair (block, canonical house number) has a database `UNIQUE` constraint.
- **Raw house number** — the "as entered" value column. **Important:** current code stores the
  canonical form here too (see Lesson 2 and Lesson 10); it does not preserve the original spelling.
- **Sort key** — a padded string that makes PostgreSQL order `40, 41, 41-1, 41-2, 43-6, 44, 44-6, 100`
  naturally instead of lexically.
- **Search text** — an internal lowercased, Arabic-normalized concatenation of name, block, housing,
  raw housing and notes, stored on the row and queried with `LIKE`.
- **Owner history** — append-style rows recording the initial owner and every later change.
- **Merge** — combining a source customer into a target customer. Backend implemented; frontend
  disabled by a feature flag.

---

## Lesson 1 — The customer domain and the four fields

### 1. What this component does

A customer record holds exactly the four daily fields the office uses:

| UI label | Field on the API | Database column | Required |
|---|---|---|---|
| المالك (owner) | `full_name` | `full_name` | yes |
| البلوك (block) | `block` | `block` | no |
| رقم المنزل (housing) | `raw_house_number` in requests | `canonical_house_number` + `raw_house_number` | yes |
| ملاحظات (notes) | `notes` | `notes` | no |

Plus system fields: `id`, `house_number_sort_key`, `search_text`, `extra_fields`, `created_by`,
`created_at`, `updated_at`.

### 2. Why the system needs it

This is the product's primary entity. Every attachment, Excel row, owner change and merge ultimately
points at a customer. The four-field shape is deliberate (feature 007) because the office works in
Arabic and does not want a wider form. The house number is the only reliable common key across the
legacy data, which is why identity lives there and not in the name.

### 3. Where it lives

- `backend/app/models/customer.py` — SQLAlchemy model and the `before_insert`/`before_update` event.
- `backend/app/schemas/customers.py` — `CustomerPublic`, `CustomerCreate`, `CustomerUpdate`,
  `OwnerChangeRequest`, `customer_to_public`.
- `backend/alembic/versions/0002_users_sessions_customers.py` — creates `customers`.
- `backend/alembic/versions/0007_customer_block_search.py` — adds `block` and `search_text`.
- `backend/alembic/versions/0013_normalize_raw_house_number.py` — sets `raw_house_number` equal to
  `canonical_house_number` for existing rows.
- `frontend/src/lib/customers.ts` — TypeScript `Customer` type and API helpers.
- `frontend/src/lib/strings.ts` — `FIELDS` labels (المالك، البلوك، رقم المنزل، ملاحظات).

### 4. Important functions and classes

| Symbol | File | Role |
|---|---|---|
| `Customer` | `backend/app/models/customer.py` | ORM mapping; unique canonical column; sort/search columns |
| `_set_customer_search_text` | same | ORM event that recomputes `search_text` on insert/update |
| `CustomerPublic` / `customer_to_public` | `backend/app/schemas/customers.py` | Safe API projection |
| `CustomerCreate` / `CustomerUpdate` | same | Input validation (lengths, optional fields) |
| `Customer` (TS) | `frontend/src/lib/customers.ts` | Client-side shape |

### 5. Step-by-step execution flow for one record

1. A user submits the "عميل جديد" form (`CustomerForm`).
2. The frontend posts `{raw_house_number, full_name, block, notes}` to `POST /api/customers`.
3. FastAPI validates the body with `CustomerCreate` (house number 1–100, name 1–255, block ≤ 100).
4. `customer_service.create_customer` normalizes/validates the house number, trims the name, resolves
   the block, checks for duplicates, builds the model, computes `search_text`, records the initial
   owner history and an audit event, commits.
5. The API returns `CustomerPublic` as JSON.
6. The frontend navigates to `/customers/{id}` and `CustomerDetailPage` fetches it again with
   `GET /api/customers/{id}`.

### 6. How it communicates with other components

- **Auth:** every endpoint depends on `require_permission(...)` from Part 1.
- **Audit:** `services/customers.py` calls `services/audit.record(...)` for create/update/delete/owner
  changes.
- **Owner history:** create/update/owner-change write `customer_owner_history` rows.
- **Attachments:** the `attachments.customer_id` foreign key cascades on customer delete; delete also
  checks `attachments.delete` permission when documents exist. Attachment details are Part 3.
- **Search:** `search_text` is written on every customer write and read by the list endpoint.

### 7. Database interactions

`customers` (key parts):

| Column | Type | Constraint / note |
|---|---|---|
| `id` | UUID | PK, `gen_random_uuid()` |
| `canonical_house_number` | varchar(100) | unique **with block** — the identity |
| `raw_house_number` | varchar(100) | stored as canonical in current code |
| `house_number_sort_key` | varchar(200) | indexed: `ix_customers_house_number_sort_key` |
| `full_name` | varchar(255) | not null |
| `block` | varchar(100) | required (migration 0015) |
| `notes` | text | nullable |
| `search_text` | text | not null, default `''` (migration 0007) |
| `extra_fields` | jsonb | default `{}` — dynamic Excel columns |
| `created_by` | UUID FK → `users.id` | `ON DELETE SET NULL` |
| `created_at`, `updated_at` | timestamptz | defaults, `onupdate` |

There is **no** unique constraint on `full_name`, `block` or `raw_house_number`. Only the canonical
house number is unique.

### 8. Security considerations

- Permission is checked **before** the handler body (`require_permission("customers.view")` etc.), so
  a user without `customers.view` cannot read records even if they know a UUID.
- `CustomerPublic` does not expose anything sensitive from `users`; it includes `created_by` UUID.
- `extra_fields` and `notes` are free-form and are rendered as text by React (no `dangerouslySetInnerHTML`),
  so stored XSS is unlikely, but unbounded size is a data-quality risk (see Lesson 10).
- The database is the final duplicate guard; the application check is a friendly first line.

### 9. Error handling and edge cases

| Situation | Result |
|---|---|
| Empty/whitespace/hyphen-only house number | `422 validation_error` (service raises `ValidationFailure`) |
| House number > 100 chars (raw or canonical) | `422 validation_error` |
| Blank name | `422 validation_error` |
| Duplicate canonical house number | `409 duplicate_house_number` with `context.existing_customer_id` and `existing_customer_name` |
| Unknown customer id | `404 not_found` |
| Page < 1 or page_size out of range | `422 validation_error` |
| Block > 100 chars | `422 validation_error` |
| Missing `customers.view` | `403 forbidden` with `missing_permission` |

### 10. Actual implementation limitations

- The four-field rule is enforced by the schemas, but `extra_fields` still exists and is shown in the
  detail screen and table; it is not part of the normal form.
- `notes` has no maximum length in `CustomerCreate`/`CustomerUpdate` (only house number, name and block
  are length-limited).
- `raw_house_number` is not preserved (see Lesson 2).
- There is no "phone" field, by design.

### 11. Practical example

A clerk creates a record with housing `43 -- 6`, owner `أحمد علي`, block `البلوك 4`, note `ملاحظة`.
The API returns (abridged, real shape):

```json
{
  "id": "…uuid…",
  "canonical_house_number": "43-6",
  "raw_house_number": "43-6",
  "house_number_sort_key": "A000000000043-000006|43-6",
  "full_name": "أحمد علي",
  "block": "البلوك 4",
  "notes": "ملاحظة",
  "extra_fields": {},
  "created_by": "…uuid…",
  "created_at": "…",
  "updated_at": "…"
}
```

### 12. Suggested questions

1. Which customer field is the identity, and which one is only a classification?
2. Why is `full_name` not unique?
3. What is the difference between `raw_house_number` and `canonical_house_number` in the **current
   code**?
4. Which permission is needed to read a customer, and where is it checked?

---

## Lesson 2 — House-number identity (normalization, validation, natural sort)

### 1. What this component does

It converts any accepted spelling of a house number into one canonical value, rejects impossible
values, and produces a sort key that makes lists read naturally.

### 2. Why the system needs it

Legacy data contains `43 -- 6`, `43-6`, `43 - 6`, `43 6`, `44--6`, `44---6`. If these were treated as
different customers, the same house could be entered twice and documents would split across records.
The house number is the only reliable common key, so it must be normalized before uniqueness is
checked. Natural sorting matters because house numbers are not plain integers: `41-1` must follow
`41`, and `100` must follow `44`.

### 3. Where it lives

- `backend/app/services/house_number.py` — the whole rule set.
- `backend/tests/unit/test_house_number.py` — normalization/validation/sort tests.
- `backend/tests/unit/test_house_number_sort_key.py` — stability and grouping tests.
- `backend/tests/integration/test_customer_identity.py` — database uniqueness and duplicate variants.
- `backend/alembic/versions/0013_normalize_raw_house_number.py` — data normalization for existing rows.

### 4. Important functions and classes

| Symbol | Role |
|---|---|
| `InvalidHouseNumber` | Raised for non-text, too long, empty or hyphen-only values |
| `normalize_house_number(raw)` | The normalization rules only |
| `validate_house_number(raw)` | Normalizes, then applies length and content validation |
| `house_number_sort_key(canonical)` | Builds the padded natural-sort string |

### 5. Execution flow

```mermaid
flowchart TD
    A["raw string from form / Excel"] --> B["trim whitespace"]
    B --> C["collapse runs of hyphens with surrounding spaces into one hyphen"]
    C --> D["replace whitespace between two digits with a hyphen"]
    D --> E["trim ends"]
    E --> F{"empty or only hyphens?"}
    F -->|yes| G["InvalidHouseNumber -> 422"]
    F -->|no| H{"length > 100?"}
    H -->|yes| G
    H -->|no| I["canonical value"]
    I --> J["house_number_sort_key(canonical)"]
```

### 6. How it communicates with other components

`services/customers.py` calls `validate_house_number` on create and update, then stores the returned
canonical value and `house_number_sort_key(canonical)`. The list/table order by
`house_number_sort_key`. The Excel import and data-quality code reuse the same helpers (later parts).

### 7. Database interactions

- `(block, canonical_house_number)` is unique; the database is the final guard even if two requests race.
- `house_number_sort_key` is indexed for ordering.
- Migration `0013` rewrites `raw_house_number = canonical_house_number` for rows where they differ.
  This is why the current UI shows normalized values, not the original input.

### 8. Security considerations

Normalization is an integrity control, not a security control, but it prevents "duplicate by
spelling" data confusion. Length validation prevents oversized values reaching the database. The code
accepts digits and hyphens only; letters and other symbols are rejected with `422`.

### 9. Error handling and edge cases

| Input | Result |
|---|---|
| `43 -- 6` | `43-6` |
| `43 - 6`, `43- 6`, `43 -6` | `43-6` |
| `43 6` | `43-6` (space between digits becomes a hyphen) |
| `44--6`, `44---6` | `44-6` |
| `  41  ` | `41` |
| `41\t-\t2` | `41-2` |
| `A-1` | rejected (`422`, numeric-only) |
| `""`, `"   "`, `"---"`, `"-"` | rejected (`InvalidHouseNumber` → `422`) |
| 101 characters | rejected |
| `43-06` vs `43-6` | **same** identity (`43-6`) |
| `043-06` vs `43-6` | **same** identity (`43-6`) |
| `A-06`, `A-6` | rejected (numeric-only) |
| `04A`, `4A`, `41A` | rejected (numeric-only) |
| `41` | valid |

### 10. Actual implementation limitations

- **The original entered spelling is not preserved.** Although the spec (007 FR-004) and the original
  plan say the raw value is kept for display, migration `0013` and `create_customer`/`update_customer`
  set `raw_house_number` to the canonical value. The current tests assert `raw == canonical`
  (`test_create_stores_the_normalized_house_number`). The Arabic Admin/Staff guides also say the value
  is stored and displayed normalized, so the implementation and operational docs agree with each
  other, but not with the older spec/plan. Decide which behaviour is wanted before "fixing" it.
- Leading zeros are folded in each all-numeric hyphen segment (`041` = `41`, `43-06` = `43-6`).
  Letters and symbols are rejected, and `43-0` remains different from `43`.
- Only the first sub-unit is used for sorting (`43-1-2` sorts on `43-1` with a lexical tie-break).

### 11. Practical example (actual code, line by line)

`backend/app/services/house_number.py`:

```python
_HYPHEN_RUN = re.compile(r"\s*-+\s*")
_SPACE_BETWEEN_DIGITS = re.compile(r"(?<=\d)\s+(?=\d)")
_NUMERIC_SEGMENT = re.compile(r"^[0-9]+$")
_MAX_LENGTH = 100


def strip_numeric_segment_zeros(value: str) -> str:
    segments = []
    for segment in value.split("-"):
        if _NUMERIC_SEGMENT.fullmatch(segment):
            segments.append(segment.lstrip("0") or "0")
        else:
            segments.append(segment)
    return "-".join(segments)


def normalize_house_number(raw: str) -> str:
    if not isinstance(raw, str):
        raise InvalidHouseNumber("house number must be text")
    trimmed = raw.strip()
    collapsed = _HYPHEN_RUN.sub("-", trimmed)
    collapsed = _SPACE_BETWEEN_DIGITS.sub("-", collapsed)
    return strip_numeric_segment_zeros(collapsed.strip())
```

- `_HYPHEN_RUN` matches any run of hyphens optionally surrounded by whitespace.
- `_SPACE_BETWEEN_DIGITS` matches whitespace that has a digit on both sides.
- `_NUMERIC_SEGMENT` recognises a segment made only of ASCII digits.
- Non-text input is rejected immediately.
- `strip()` removes leading/trailing whitespace.
- The first substitution turns `43 -- 6` into `43-6` and `44---6` into `44-6`.
- The second turns `43 6` into `43-6`.
- `strip_numeric_segment_zeros` folds `043-06` to `43-6`; validation then rejects any
  non-numeric result such as `A-1` or `04A`.

```python
def validate_house_number(raw: str) -> str:
    canonical = normalize_house_number(raw)
    if len(raw) > _MAX_LENGTH or len(canonical) > _MAX_LENGTH:
        raise InvalidHouseNumber(f"house number must be at most {_MAX_LENGTH} characters")
    if not canonical:
        raise InvalidHouseNumber("house number must not be empty")
    if set(canonical) <= {"-"}:
        raise InvalidHouseNumber("house number must contain a digit or letter")
    return canonical
```

- Normalize first, then validate both the raw and canonical length.
- Reject empty and hyphen-only values.
- Accept mixed letters/digits; no semantic range check.

```python
def house_number_sort_key(canonical: str) -> str:
    base, separator, remainder = canonical.partition("-")
    sub_unit = remainder.split("-", 1)[0] if separator else ""

    if base.isdigit():
        base_part = f"A{int(base):012d}"
    else:
        base_part = f"B{base.lower()}"

    if not sub_unit:
        sub_part = "-000000"
    elif sub_unit.isdigit():
        sub_part = f"-{int(sub_unit):06d}"
    else:
        sub_part = f"-Z{sub_unit.lower()}"

    return f"{base_part}{sub_part}|{canonical.lower()}"
```

- Split at the first hyphen into base and remainder; the first sub-unit is used.
- Numeric bases are padded to 12 digits with an `A` prefix, so `9` (`A000000000009`) sorts before `10`
  (`A000000000010`), and all numeric bases sort before letter bases (`B…`).
- Missing sub-unit uses `-000000`, which sorts before any positive sub-unit.
- Numeric sub-units are padded to 6 digits.
- A lexical tie-break (`|canonical.lower()`) keeps the order stable for equivalent keys.

### 12. Suggested questions

1. Why does `43 6` become `43-6` even though the original plan only mentioned hyphens?
2. Why is `raw_house_number` currently equal to `canonical_house_number`?
3. What does the `A`/`B` prefix in the sort key guarantee?
4. Why are `43-06` and `43-6` now the same customer, and which segment types are left unchanged?

---

## Lesson 3 — Arabic search text and normalization

### 1. What this component does

It makes substring search tolerant of common Arabic spelling differences and punctuation. A user typing
`احمد`, `أحمد` or `أَحْمَد` finds the same record. It also lets one query search name, block, housing,
raw housing and notes at once.

### 2. Why the system needs it

The office is Arabic-first. Without normalization, `أحمد` and `احمد` are different strings and a
clerk would miss records. A single precomputed `search_text` column keeps the query simple and fast
enough for 8,000 records, and avoids duplicating normalization rules across four `OR` conditions.

### 3. Where it lives

- `backend/app/services/arabic.py` — `normalize_arabic`, `normalize_query`,
  `build_customer_search_text`.
- `backend/app/models/customer.py` — `search_text` column and the ORM event that fills it.
- `backend/app/services/customers.py` — builds `search_text` explicitly on create/update/set_owner.
- `backend/app/tools/backfill_search_text.py` — idempotent CLI for existing rows.
- `backend/alembic/versions/0007_customer_block_search.py` — adds `search_text` with default `''`.
- `backend/tests/unit/test_arabic_normalization.py` — letter variants and all four fields.
- `backend/tests/integration/test_customer_search_arabic.py` — HTTP search and 8,000-record case.
- `backend/tests/integration/test_backfill_search_text.py` — idempotent backfill.

### 4. Important functions and classes

| Symbol | Role |
|---|---|
| `normalize_arabic(value)` | Remove diacritics/tatweel, map letter variants, casefold, collapse whitespace |
| `normalize_query(value)` | `normalize_arabic` plus hyphen/space-between-digit rules for housing queries |
| `build_customer_search_text(...)` | Join name, block, canonical, raw, notes and normalize |
| `backfill(db)` | Recompute `search_text` for every customer; returns how many changed |

### 5. Execution flow

```mermaid
flowchart LR
    W["Write: create / update / owner change"] --> B["build_customer_search_text"]
    B --> N["normalize_arabic"]
    N --> S[("customers.search_text")]
    Q["Read: GET /api/customers?q=..."] --> NQ["normalize_query"]
    NQ --> P["LIKE %normalized% (escaped)"]
    S --> P
    P --> R["matching rows, ordered by house sort key"]
```

### 6. How it communicates with other components

- Writes: `services/customers.py` explicitly calls `build_customer_search_text`; the ORM event
  `_set_customer_search_text` also recomputes it on `before_insert`/`before_update`, so direct ORM
  writes are covered too.
- Reads: `list_customers` and `customers_table` normalize `q` and query `Customer.search_text`.
- Excel import and data quality reuse `normalize_arabic`/`normalize_query` (later parts).
- The merge dialog uses `listCustomers({q})`, so it benefits from this index.

### 7. Database interactions

- `search_text` is a `TEXT NOT NULL DEFAULT ''` column on `customers`.
- It is **not indexed**; the query is a sequential `LIKE '%…%'`. At 8,000 rows the test asserts p95
  under 1 second, which passes on the test environment, but this is not a scalable full-text design.
- Migration `0007` adds the column but does **not** backfill; existing rows start with `''` until the
  CLI runs. `docs/RUNBOOK.md` instructs running `python -m app.tools.backfill_search_text` after
  restoring an older database.

### 8. Security considerations

- `_escape_like` escapes `\`, `%` and `_`, and the query passes `escape="\\"`, so a user cannot inject
  SQL wildcards to force a full scan of an unexpected shape (they can still search with wildcards only
  if literal characters match).
- All SQL is parameterized by SQLAlchemy; no string-built SQL.
- Search results obey the permission check on the endpoint; there is no row-level per-user filtering.

### 9. Error handling and edge cases

- Empty/whitespace `q` is ignored (no filter).
- Queries that normalize to empty (e.g. only diacritics) are ignored.
- Arabic variants: `أ/إ/آ/ٱ → ا`, `ى → ي`, `ة → ه`, `ؤ → و`, `ئ → ي`; diacritics and tatweel removed.
- Latin is casefolded (`Ali` → `ali`).
- Housing queries are normalized with the same hyphen rules, so `43 -- 6` matches `43-6`.
- No pagination error for `q`; pagination errors are the standard page/page_size checks.

### 10. Actual implementation limitations

- **No index** on `search_text`; performance relies on small data size.
- **Backfill is manual** after restore/migration; forgetting it makes older rows unsearchable by
  Arabic variants.
- The customer **list page does not send `q`** (it sends `block`, `house`, `owner`); the top-bar
  global search navigates to `/customers?q=…` but `CustomersPage` ignores `q`. So the documented
  "live search across all four fields" is **partially implemented**: the backend supports it, the
  merge dialog uses it, but the main list UI uses three separate filters and cannot search notes.
- `search_text` is recomputed twice on service writes (explicit call plus ORM event); harmless but
  redundant.
- `normalize_arabic` is aggressive (e.g. `ة → ه`); that is intentional for search but means the stored
  `full_name` itself is unchanged — only the search copy is normalized.

### 11. Practical example (actual code)

`backend/app/services/arabic.py`:

```python
_TRANSLATION = str.maketrans({
    "\u0623": "\u0627",  # أ -> ا
    "\u0625": "\u0627",  # إ -> ا
    "\u0622": "\u0627",  # آ -> ا
    "\u0671": "\u0627",  # ٱ -> ا
    "\u0649": "\u064a",  # ى -> ي
    "\u0629": "\u0647",  # ة -> ه
    "\u0624": "\u0648",  # ؤ -> و
    "\u0626": "\u064a",  # ئ -> ي
})
_DIACRITICS = re.compile(r"[\u064B-\u0652\u0670\u0640]")
_WHITESPACE = re.compile(r"\s+")

def normalize_arabic(value: str) -> str:
    text = str(value or "")
    text = _DIACRITICS.sub("", text)
    text = text.translate(_TRANSLATION)
    text = text.casefold()
    return _WHITESPACE.sub(" ", text).strip()
```

- `_TRANSLATION` maps common Arabic variants to one form.
- `_DIACRITICS` removes combining marks and tatweel (`\u0640`).
- `casefold()` handles Latin case.
- Whitespace is collapsed and trimmed.
- The original field values are not changed; this is only for matching.

```python
def build_customer_search_text(*, full_name, block, canonical_house_number,
                               raw_house_number, notes) -> str:
    parts = [full_name or "", block or "", canonical_house_number or "",
             raw_house_number or "", notes or ""]
    return normalize_arabic(" ".join(parts))
```

- Concatenates the five searchable values with spaces.
- Normalizes once. Because the canonical and raw columns are currently identical, the raw part is
  effectively a duplicate, but the design keeps it for future fidelity.

### 12. Suggested questions

1. Where is `search_text` written, and why are there two write paths?
2. Why is `search_text` not indexed, and what would you change at 100,000 rows?
3. Why does `احمد` match `أحمد`?
4. Which UI path currently does **not** use the backend `q` search?

---

## Lesson 4 — Create, update and delete service

### 1. What this component does

`backend/app/services/customers.py` is the single place where customer writes happen. It owns
normalization, duplicate checks, transaction boundaries, owner history, audit events, and file staging
for delete.

### 2. Why the system needs it

Putting write rules in the API handlers would duplicate them across create/update/owner/merge and make
the database inconsistent. The service layer lets the HTTP layer stay thin and lets tests call the
same logic directly (`test_customer_identity.py` calls `create_customer` without HTTP).

### 3. Where it lives

- `backend/app/services/customers.py` — `create_customer`, `update_customer`, `set_owner`,
  `list_customers`, `customers_table`, `get_customer`, `delete_customer`, helpers.
- `backend/app/services/owners.py` — owner history/register reads.
- `backend/app/services/customer_merge.py` — merge.
- `backend/app/services/audit.py` — audit writes.
- `backend/app/services/attachment_storage.py` — `stage_file`, `restore_file`, `unlink_file` (used by
  delete).
- `backend/app/services/attachment_paths.py` — `resolve_stored_path`.

### 4. Important functions and classes

| Function | Purpose |
|---|---|
| `create_customer(...)` | Validate, duplicate-check, insert, owner history, audit, commit |
| `update_customer(...)` | Partial update with `_UNSET` sentinel, duplicate check, history, audit |
| `set_owner(...)` | Change `full_name`, classify `changed` vs `restored`, history, audit |
| `delete_customer(...)` | Stage files, delete row (cascade), audit, commit, then unlink |
| `record_owner_history(...)` | Insert a `customer_owner_history` row |
| `_existing_by_block_and_house(...)` | Duplicate lookup |
| `_duplicate(...)` | Build the `409` error with the existing customer's id/name |

### 5. Step-by-step flow — create

```mermaid
sequenceDiagram
    participant UI as CustomerForm
    participant API as POST /api/customers
    participant SVC as create_customer
    participant DB as PostgreSQL
    UI->>API: {raw_house_number, full_name, block, notes}
    API->>API: require_permission("customers.create")
    API->>SVC: create_customer(...)
    SVC->>SVC: validate_house_number(raw)
    SVC->>DB: SELECT customer WHERE canonical = ?
    alt duplicate exists
        SVC-->>API: DuplicateHouseNumber (409)
    else new
        SVC->>SVC: build search_text + sort key
        SVC->>DB: INSERT customer + owner_history + audit
        SVC->>DB: COMMIT
        SVC-->>API: Customer
        API-->>UI: 201 CustomerPublic
    end
```

### 6. How it communicates with other components

- **API:** `app/api/customers.py` passes payload values and the authenticated `user` as
  `created_by`/`audit_actor`.
- **Audit:** actions `customer.created`, `customer.updated`, `customer.deleted`,
  `customer.owner_changed`.
- **Owner history:** every create writes `initial`; a name edit writes `changed`; `set_owner` writes
  `changed` or `restored`.
- **Attachments:** delete counts attachments and stages their files; cascade removes the rows.
- **Search:** every write refreshes `search_text`.

### 7. Database interactions and transaction boundaries

**Create** (simplified from the real function):

```python
existing = _existing_by_block_and_house(db, canonical, block)
if existing is not None:
    raise _duplicate(existing)

customer = Customer(...)
db.add(customer)
try:
    db.flush()                       # INSERT customer
    record_owner_history(...)        # INSERT history
    audit.record(...)                # INSERT audit
    db.commit()                      # atomic
except IntegrityError as exc:
    db.rollback()
    existing = _existing_by_block_and_house(db, canonical, block)
    if existing is not None:
        raise _duplicate(existing) from exc
    raise
db.refresh(customer)
```

- The pre-check is friendly; `IntegrityError` catches a race where two requests pass the pre-check.
- `flush()` sends SQL without committing; `record`/`record_owner_history` add more pending rows;
  `commit()` makes the whole set atomic.
- On any `IntegrityError`, roll back and re-check: if the canonical value now exists, convert the
  database error into the same `409 duplicate_house_number`.

**Update** uses the same pattern, with `existing.id != customer.id` so a record can keep its own house
number. It records only changed fields in the audit metadata and writes owner history when the name
changes. `extra_fields` is merged on update; phone/location are separate columns.

**Delete** is the most careful write:

```python
attachments = list(db.execute(select(Attachment).where(
    Attachment.customer_id == customer.id)).scalars())

staged = []
try:
    for attachment in attachments:
        path = resolve_stored_path(settings.attachment_root, attachment.stored_path)
        if path.exists():
            staged.append((stage_file(path), path))   # move file aside
    db.delete(customer)                                # rows cascade
    db.flush()
    audit.record(... "customer.deleted" ...)
    db.commit()
except Exception:
    db.rollback()
    for staged_path, original in staged:
        restore_file(staged_path, original)            # put files back
    raise

for staged_path, _original in staged:
    unlink_file(staged_path)                           # delete after commit
```

- Files are moved to a staging area **before** the database commit, so a failed commit can restore
  them.
- The database delete cascades attachment rows (FK `ON DELETE CASCADE`) and owner-history rows.
- After a successful commit, the staged files are unlinked.
- Crash window: if the process dies after commit but before `unlink_file`, staged files remain on disk
  (orphans). They are not referenced by the database. This is a known trade-off, not a data-loss bug.

### 8. Security considerations

- Permission is enforced at the API layer; the service assumes an authorized caller. Direct service
  calls in tests bypass HTTP but not business rules.
- The duplicate error names the existing customer (`existing_customer_name`). That is intentional for
  the office workflow, but it reveals that a house number exists to any user with
  `customers.create`.
- Update cannot change `created_by`; there is no mass-assignment path for system fields.
- Delete requires `customers.delete`; if the record has attachments, the API additionally requires
  `attachments.delete` (`has_permission` check in `app/api/customers.py`).
- Audit metadata for create includes house number and name; update includes changed field names; owner
  change includes previous/new names. Do not add notes/passwords to metadata (the merge test explicitly
  asserts notes are not written to audit metadata).

### 9. Error handling and edge cases

| Case | Result |
|---|---|
| Duplicate on create/update | `409 duplicate_house_number`, existing id/name in `context` |
| Invalid house number | `422 validation_error` |
| Blank name on create | `422 validation_error` |
| Update with no supplied fields | No changes; returns the record; no audit event |
| Update clears notes/block with `null` | Supported; `exclude_unset` + `_UNSET` distinguish "not sent" from "set null" |
| Delete with attachments but without `attachments.delete` | `403 forbidden`, records/files untouched |
| Delete missing customer | `404 not_found` before the handler body (dependency permission passes first) |
| Concurrent duplicate create | Database unique constraint; service converts to `409` |

### 10. Actual implementation limitations

- No optimistic concurrency/version column: two edits to the same customer are last-write-wins (merge
  uses row locks, normal update does not).
- `extra_fields` holds other imported columns and is merged on update; phone/location are now columns, so
  main writers.
- `notes` is unbounded text.
- Delete's post-commit unlink is not transactional; orphan staged files are possible on a crash.
- The service imports attachment/storage helpers, so customer deletion is coupled to the attachment
  subsystem even though attachments are Part 3.

### 11. Practical example

`update_customer` (abridged) shows the "sent vs not sent" sentinel:

```python
_UNSET = object()

def update_customer(db, customer, *, raw_house_number=None, full_name=None,
                    block=_UNSET, notes=_UNSET, extra_fields=_UNSET, ...):
    ...
    if block is not _UNSET:
        customer.block = _clean_block(block)
        changed.append("block")
    if notes is not _UNSET:
        customer.notes = notes
        changed.append("notes")
```

- A caller that omits `block` leaves it unchanged.
- A caller that sends `block: null` clears it (because `None is not _UNSET`).
- This is why the Pydantic schema uses optional fields and the API uses `model_dump(exclude_unset=True)`.

### 12. Suggested questions

1. Why is there both a pre-check and a database unique constraint?
2. What exactly is committed inside the create transaction?
3. How does the delete code avoid losing files if the database commit fails?
4. What is the difference between "block not sent" and "block set to null"?

---

## Lesson 5 — The HTTP API surface

### 1. What this component does

`backend/app/api/customers.py` exposes the customer registry over HTTP. It validates input with
Pydantic schemas, enforces permissions, calls services, and serializes with `customer_to_public`.

### 2. Why the system needs it

The React SPA and any automation need a stable contract. Keeping HTTP concerns here (status codes,
query parameters, response shape) lets the service layer stay framework-agnostic.

### 3. Where it lives

- `backend/app/api/customers.py` — all routes.
- `backend/app/schemas/customers.py` — input/output models.
- `backend/app/schemas/errors.py` — error types.
- `backend/app/main.py` — registers the router and the `AppError` handler.
- `frontend/src/lib/customers.ts` — the only client caller.

### 4. Important functions and classes

| Symbol | Role |
|---|---|
| `list_customers` | `GET /api/customers` with q/block/house/owner/page/page_size |
| `customers_table` | `GET /api/customers/table` with attachment counts and `extra_keys` |
| `owner_history` | `GET /api/customers/owner-history` |
| `owner_register` | `GET /api/customers/owners` |
| `get_customer` | `GET /api/customers/{id}` |
| `create_customer` | `POST /api/customers` (201) |
| `update_customer` | `PATCH /api/customers/{id}` |
| `change_owner` | `POST /api/customers/{id}/owner` |
| `delete_customer` | `DELETE /api/customers/{id}` (204) |
| `merge_customer` | `POST /api/customers/{target_id}/merge` |

### 5. Route table, parameters and permissions

| Method | Path | Permission dependency | Notes |
|---|---|---|---|
| GET | `/api/customers` | `customers.view` | `q`, `block`, `house`, `owner`, `page`, `page_size` |
| GET | `/api/customers/table` | `customers.view` | Adds `attachment_count`, `extra_keys`; ordered by block then house |
| GET | `/api/customers/owner-history` | `customers.view` | `q`, `customer_id`, `page`, `page_size` |
| GET | `/api/customers/owners` | `customers.view` | Owner register per customer |
| GET | `/api/customers/{customer_id}` | `customers.view` | UUID path |
| POST | `/api/customers` | `customers.create` | 201; duplicate → 409 |
| PATCH | `/api/customers/{customer_id}` | `customers.edit` | Partial update |
| POST | `/api/customers/{customer_id}/owner` | `customers.edit` | Owner change + history |
| DELETE | `/api/customers/{customer_id}` | `customers.delete` (+ `attachments.delete` if documents exist) | 204 |
| POST | `/api/customers/{target_id}/merge` | `require_admin_permission("customers.merge")` | Admin and permission; UI disabled |

### 6. Why the literal routes come first

`/table`, `/owner-history` and `/owners` are declared **before** `/{customer_id}`. FastAPI matches in
declaration order. If `/{customer_id}` came first, the strings `table`, `owner-history` and `owners`
would be parsed as a UUID path and fail with `422` instead of reaching their handlers. This is a real
routing dependency, not a style choice.

### 7. Request/response flow (create)

```mermaid
sequenceDiagram
    participant C as Client
    participant M as CsrfOriginMiddleware
    participant D as require_permission
    participant H as create_customer handler
    participant S as customer service
    participant DB as PostgreSQL
    C->>M: POST /api/customers (JSON, cookie, Origin)
    M->>M: unsafe method + Origin check
    M->>D: allow
    D->>D: session -> User; must_change_password; customers.create
    D->>H: User
    H->>H: Pydantic CustomerCreate
    H->>S: create_customer(...)
    S->>DB: duplicate check + INSERT + history + audit + COMMIT
    S-->>H: Customer
    H-->>C: 201 CustomerPublic
```

### 8. Pagination and ordering details

- `list_customers`: default `page_size=500`, max `1000`; order by `house_number_sort_key, id`.
- `customers_table`: default `page_size=500`, max `1000`; order by `block ASC NULLS LAST,
  house_number_sort_key, id`.
- Both reject `page < 1` and out-of-range page sizes with `422`.
- `total` and `pages` are returned; `pages = ceil(total / page_size)` (0 when empty).
- This is a real drift from `docs/RUNBOOK.md`, which says "default 50, maximum 200". The code and the
  frontend use 500/1000.

### 9. Error handling

All errors use the shared envelope from Part 1:

```json
{ "detail": "...", "code": "duplicate_house_number",
  "context": { "existing_customer_id": "...", "existing_customer_name": "..." } }
```

- `422 validation_error` — Pydantic/semantic validation.
- `409 duplicate_house_number` — duplicate canonical house number.
- `404 not_found` — unknown customer or user.
- `403 forbidden` — missing permission, `context.missing_permission`.
- `403 origin_mismatch` — CSRF middleware (inherited).
- `401 not_authenticated` — no/expired session (inherited).
- `503 maintenance` — restore in progress (global middleware, not customer-specific).

### 10. Actual implementation limitations

- `page_size` maximum is 1000, so a client can request large result sets; the table view is the
  intended bulk reader.
- `list_customers` does not return attachment counts; only `/table` does.
- The table endpoint scans all `extra_fields` keys to build `extra_keys`; with many distinct keys this
  grows.
- The merge endpoint is live even though the UI hides it (`MERGING_ENABLED = false`); a feature flag
  in the SPA is not an authorization control, but the endpoint is still protected by admin +
  `customers.merge`.

### 11. Practical example

Create request and response (real shape, no secrets):

```http
POST /api/customers
Content-Type: application/json
Cookie: records_session=…

{ "raw_house_number": "43 -- 6", "full_name": "أحمد علي",
  "block": "البلوك 4", "notes": "ملاحظة" }
```

```http
HTTP/1.1 201 Created
{ "id": "…", "canonical_house_number": "43-6", "raw_house_number": "43-6", … }
```

Duplicate:

```http
HTTP/1.1 409 Conflict
{ "detail": "House number already belongs to أحمد علي",
  "code": "duplicate_house_number",
  "context": { "existing_customer_id": "…", "existing_customer_name": "أحمد علي" } }
```

### 12. Suggested questions

1. Why would moving `/{customer_id}` above `/table` break the table endpoint?
2. Which endpoint returns attachment counts, and why is it separate?
3. Which permission does merge require, and how does that differ from `customers.edit`?
4. What page size does the code actually use, and how does that compare with the runbook?

---

## Lesson 6 — The frontend list and table

### 1. What this component does

It shows customers in a phone-friendly card list and a desktop/table view, with live filters,
pagination, loading/empty/error states, and links to the detail page.

### 2. Why the system needs it

Finding a customer is the most frequent daily task. On a phone the list must be touch-friendly; on a
desktop a dense table with document counts and extra columns mirrors the old Excel workflow.

### 3. Where it lives

- `frontend/src/pages/CustomersPage.tsx` — main list (cards on phone, `CustomerTable` on desktop).
- `frontend/src/pages/CustomersTablePage.tsx` — read-only dense table.
- `frontend/src/components/CustomerTable.tsx` — desktop table.
- `frontend/src/lib/customers.ts` — `listCustomers`, `fetchCustomersTable`.
- `frontend/src/lib/useDebouncedValue.ts` — 250 ms debounce.
- `frontend/src/lib/strings.ts` — Arabic labels.
- `frontend/tests/CustomersPage.test.tsx`, `CustomersPage.live-search.test.tsx`,
  `CustomerTable.test.tsx`.

### 4. Important functions and classes

| Symbol | Role |
|---|---|
| `CustomersPage` | Fetch list, filters, pagination, mobile/desktop switch |
| `CustomersTablePage` | Fetch table, prev/next pagination, extra columns |
| `CustomerTable` | Render rows, row click navigation, scan flag |
| `listCustomers` | Build query string and call `GET /api/customers` |
| `fetchCustomersTable` | Call `GET /api/customers/table` |
| `useDebouncedValue` | Delay filter changes |

### 5. Execution flow

```mermaid
flowchart TD
    U["User types owner/block/house"] --> D["useDebouncedValue 250ms"]
    D --> E["useEffect runs"]
    E --> A["AbortController created"]
    A --> F["listCustomers({block, house, owner, page, pageSize, signal})"]
    F --> G{"response"}
    G -->|ok| H["setData + append or replace items"]
    G -->|error| I["errorMessage(caught)"]
    G -->|aborted| J["ignore"]
    H --> K{"page === 1?"}
    K -->|yes| L["replace items"]
    K -->|no| M["append items"]
```

### 6. How it communicates with other components

- `useCan()` hides the "new customer" button when `customers.create` is missing (UX only; backend
  still enforces).
- `apiRequest` (Part 1) attaches the cookie and throws `ApiError` with `code`.
- `errorMessage` maps codes to Arabic; `AbortError` is ignored.
- `CustomerTable`/cards link to `/customers/{id}`; the scan mode adds `?scan=1`.
- `TopBar` navigates to `/customers?q=…` for global search — but this page does not read `q` (gap).

### 7. Database interactions

None directly; all reads go through the API and the service layer.

### 8. Security considerations

- The UI hides create/edit actions based on `permissions`, but that is not authorization; every API
  call is re-checked.
- House numbers are rendered with `dir="ltr"` and `font-mono` so mixed digits/hyphens read correctly
  in an RTL page.
- Names/notes are rendered as text; React escapes them.
- The list endpoint is paged; the UI requests 500 by default, which is a large but bounded payload.

### 9. Error handling and edge cases

| Case | UI behaviour |
|---|---|
| Loading first page | Skeleton |
| Loading next page | Existing items remain; "التالي" disabled while loading |
| No matches | Arabic empty state "لا يوجد عملاء مطابقون." |
| API error | `role="alert"` with the mapped message |
| Request aborted (filter changed/unmount) | Ignored; no stale results |
| Mobile | Card list, not table |
| Desktop | `CustomerTable` |
| Scan mode | Banner "اختر عميلاً للمسح"; links keep `?scan=1` |
| Page size | 250/500/1000 selector; table page fixed at 500 per page |

### 10. Actual implementation limitations

- **No single live search box** on `CustomersPage`; it uses three separate filters (owner, block,
  house). Notes are not searchable from this screen. The backend `q` exists but is not wired here.
- **Global top-bar search is effectively broken**: `TopBar` navigates to `/customers?q=…`, and
  `CustomersPage` only reads `scan` from the query string.
- `CustomersTablePage` also ignores `q`.
- The table page has no page-size selector (fixed `PAGE_SIZE = 500`).
- `TABLE_VIEW.capped` still says "first 2000 records" but there is no cap; it is stale text.
- There is no sort control; ordering is fixed (natural house order, or block-then-house for the table).
- The list uses `updated_at` from the row for the "آخر تحديث" label.

### 11. Practical example (actual code)

`CustomersPage` effect (abridged):

```tsx
useEffect(() => {
  const controller = new AbortController()
  setLoading(true)
  listCustomers({
    block: debouncedBlock, house: debouncedHouse, owner: debouncedOwner,
    page, pageSize, signal: controller.signal,
  })
    .then((result) => {
      setData(result)
      setItems((current) => (page === 1 ? result.items : [...current, ...result.items]))
      setError(null)
    })
    .catch((caught) => {
      if (caught instanceof DOMException && caught.name === 'AbortError') return
      setError(errorMessage(caught))
    })
    .finally(() => { if (!controller.signal.aborted) setLoading(false) })
  return () => controller.abort()
}, [debouncedBlock, debouncedHouse, debouncedOwner, page, pageSize])
```

- One `AbortController` per effect run.
- Page 1 replaces the list (new filter); later pages append (infinite list).
- Aborts on dependency change/unmount, preventing an older response from overwriting a newer one.
- `finally` avoids clearing the loading flag for an aborted request.

`frontend/src/lib/customers.ts`:

```ts
export async function listCustomers(params: { q?; block?; house?; owner?; page?; pageSize?; signal? }) {
  const search = new URLSearchParams()
  if (params.q) search.set('q', params.q)
  if (params.block) search.set('block', params.block)
  if (params.house) search.set('house', params.house)
  if (params.owner) search.set('owner', params.owner)
  search.set('page', String(params.page ?? 1))
  search.set('page_size', String(params.pageSize ?? 500))
  return apiRequest<CustomerList>(`/api/customers?${search.toString()}`, { signal: params.signal })
}
```

- Supports `q`, but `CustomersPage` never passes it.
- Sends the cookie through `apiRequest` (Part 1).
- Defaults to page 1 / 500 rows.

### 12. Suggested questions

1. Why does the page keep previous results while loading the next page?
2. What would happen if two filter changes raced without `AbortController`?
3. Where is the global `q` search dropped on the way from `TopBar` to the API?
4. Why does the table endpoint return `extra_keys`?

---

## Lesson 7 — Detail, form, owner change and merge UI

### 1. What this component does

The detail page is the record workspace: header, edit form, owner change, delete, merge (when
enabled), and tabs for overview, documents and activity.

### 2. Why the system needs it

The list is for finding; the detail page is for acting. It also shows the four fields, notes, extra
fields, owner history summary and permission-gated actions in one place.

### 3. Where it lives

- `frontend/src/pages/CustomerDetailPage.tsx` — the page.
- `frontend/src/components/CustomerForm.tsx` — create/edit form.
- `frontend/src/components/CustomerMergeDialog.tsx` — merge UI (disabled by flag).
- `frontend/src/pages/NewCustomerPage.tsx` — create route.
- `frontend/src/lib/features.ts` — `MERGING_ENABLED = false`.
- `frontend/src/lib/merge.ts` — `mergeCustomer` API call.
- `frontend/src/lib/dialog.tsx` — `confirm`/`toast`.
- `frontend/tests/NewCustomerPage.test.tsx`, `CustomerMergeDialog.test.tsx`.

### 4. Important functions and classes

| Symbol | Role |
|---|---|
| `CustomerDetailPage` | Load record, edit, owner change, delete, tabs, merge |
| `handleUpdate` | `updateCustomer` then refresh local state |
| `handleOwnerChange` | `changeOwner` then update state + toast |
| `handleDelete` | Confirm, `deleteCustomer`, navigate to list |
| `closeEditing` | Dirty-form confirmation |
| `CustomerForm` | Controlled inputs; submits `raw_house_number`, `full_name`, `block`, `notes` |
| `CustomerMergeDialog` | Search source, preview counts, confirmation, `mergeCustomer` |

### 5. Execution flow — edit

```mermaid
sequenceDiagram
    participant U as User
    participant P as CustomerDetailPage
    participant F as CustomerForm
    participant API as PATCH /api/customers/{id}
    U->>P: click تعديل
    P->>F: render with initial=customer
    U->>F: change fields + submit
    F->>P: onSubmit(payload)
    P->>API: updateCustomer(id, payload)
    API-->>P: updated Customer
    P->>P: setCustomer(updated), close form
```

### 6. How it communicates with other components

- `getCustomer` on mount; `updateCustomer`, `deleteCustomer`, `changeOwner`, `listOwnerHistory`.
- `useCan` gates edit/owner/delete/merge/document actions in the UI.
- `useDialog` provides confirm/toast.
- `CustomerMergeDialog` calls `listCustomers({q})` and `mergeCustomer`, plus `listAttachments` for
  counts (attachment API is Part 3).
- The activity tab calls the audit API, filters client-side by customer id.

### 7. Database interactions

Indirect through the API. The detail page itself does not talk to PostgreSQL.

### 8. Security considerations

- UI gating is mirrored by backend permissions; hiding a button is not protection.
- Delete warns that documents will also be removed; the backend additionally requires
  `attachments.delete` when documents exist.
- Merge is admin-only on the backend and hidden by `MERGING_ENABLED = false` on the frontend.
- The edit form does not expose `extra_fields`; those are changed by Excel/merge/API.

### 9. Error handling and edge cases

| Case | Behaviour |
|---|---|
| Record not found | Error card + back link |
| Load failure | Error message |
| Unsaved edits + close | Confirmation dialog |
| Duplicate house number on edit | `409`; the existing customer is named |
| Owner unchanged / blank | `422`; the submit button is disabled when unchanged/blank |
| Delete | Confirmation with document warning; on success navigates to list |
| Delete denied (documents, missing permission) | Arabic error message; record stays |
| Merge disabled | No merge button/dialog even for admins |
| Activity without `audit.view` | "عرض سجل النشاط متاح للمدير فقط." |

### 10. Actual implementation limitations

- The merge feature is **backend-complete but frontend-disabled** (`MERGING_ENABLED = false`). The
  Admin Guide describes merge as available; the Staff Guide says it is paused. Decide the product
  state and align docs/flag.
- `customers.merge` is not in the frontend permission catalogue (`frontend/src/lib/api.ts`
  `PERMISSIONS`), so it cannot be granted to a standard user from the Users screen; only admins hold
  it implicitly, and the endpoint also requires admin.
- The activity tab fetches the latest 200 audit events and filters in the browser. Older events for
  the customer may not appear; a per-customer audit endpoint would be better.
- Owner history on the overview card loads only the latest 5 entries (fine for a summary).
- No optimistic locking; two simultaneous edits can overwrite each other.
- The delete confirmation text says documents will be deleted; the UI does not show how many.

### 11. Practical example (actual code)

`CustomerForm` submit:

```tsx
async function handleSubmit(event: FormEvent) {
  event.preventDefault()
  await onSubmit({
    raw_house_number: houseNumber,
    full_name: fullName.trim(),
    block: block.trim() ? block.trim() : null,
    notes: notes.trim() ? notes : null,
  })
}
```

- The form sends the raw housing string; the backend normalizes it.
- Empty block/notes become `null` (explicit clear).
- `onSubmit` is provided by create or detail page, so the same form serves both.

`handleDelete` (abridged):

```tsx
const ok = await confirm({
  title: 'حذف العميل',
  description: `حذف ${customer.full_name} (${customer.raw_house_number})؟ …`,
  confirmLabel: 'حذف العميل',
  destructive: true,
})
if (!ok) return
await deleteCustomer(customer.id)
navigate('/customers')
```

- A real confirmation (not `window.confirm`).
- On success, navigate away; on failure, show the mapped error.

### 12. Suggested questions

1. Why can the same `CustomerForm` be used for create and edit?
2. What happens if a user without `customers.edit` opens the detail page and sends a PATCH manually?
3. Why is merge hidden although the backend endpoint exists?
4. What is inefficient about the activity tab?

---

## Lesson 8 — Owner history and the owner register

### 1. What this component does

It records the initial owner and every later owner change, exposes a per-customer history, and builds a
register of every customer whose owner changed.

### 2. Why the system needs it

House ownership changes over time. The office needs to know who owned a house before, and to restore a
previous owner quickly. The customer's `full_name` is the current owner; the history preserves the
past without renaming the identity (the house number never changes).

### 3. Where it lives

- `backend/app/models/owner_history.py` — `CustomerOwnerHistory`.
- `backend/alembic/versions/0012_customer_owner_history.py` — table + initial backfill.
- `backend/app/services/customers.py` — `record_owner_history`, `set_owner`.
- `backend/app/services/owners.py` — `list_owner_history`, `list_owner_register`.
- `backend/app/api/customers.py` — `/owner-history`, `/owners`, `/{id}/owner`.
- `frontend/src/pages/OwnersPage.tsx` — owner register UI.
- `frontend/src/pages/CustomerDetailPage.tsx` — owner change form + history summary.
- `backend/tests/contract/test_owner_history_api.py` — behaviour tests.

### 4. Important functions and classes

| Symbol | Role |
|---|---|
| `CustomerOwnerHistory` | Table: `owner_name`, `previous_name`, `action`, `changed_by`, `changed_at` |
| `record_owner_history` | Insert one history row |
| `set_owner` | Change name, choose `changed`/`restored`, write history + audit |
| `list_owner_history` | Paged history (excludes `initial`) with search |
| `list_owner_register` | Per-customer owner lists and change counts |
| `_has_previous_owner` | Decides `restored` when the new name appeared before |

### 5. Execution flow — change owner

```mermaid
flowchart TD
    A["POST /api/customers/{id}/owner {owner_name}"] --> B["require customers.edit"]
    B --> C{"blank?"}
    C -->|yes| D["422 validation_error"]
    C -->|no| E{"same as current?"}
    E -->|yes| F["422 validation_error"]
    E -->|no| G{"name seen before?"}
    G -->|yes| H["action = restored"]
    G -->|no| I["action = changed"]
    H --> J["update full_name + search_text"]
    I --> J
    J --> K["insert owner history row"]
    K --> L["audit customer.owner_changed"]
    L --> M["commit; return customer"]
```

### 6. How it communicates with other components

- `update_customer` also writes history when `full_name` changes (so an edit and an owner change are
  both recorded).
- The detail page loads the latest 5 history rows with `listOwnerHistory({customerId, pageSize: 5})`.
- The owner register page uses `listOwnerRegister({q})` and can call `changeOwner` to restore.
- Audit events use action `customer.owner_changed`.

### 7. Database interactions

`customer_owner_history`:

| Column | Note |
|---|---|
| `customer_id` | FK → `customers.id`, `ON DELETE CASCADE`; merge re-points it to the target |
| `owner_name` | The owner after the action |
| `previous_name` | The owner before the action (null for `initial`) |
| `action` | `initial` / `changed` / `restored` (CHECK constraint) |
| `changed_by` | FK → `users.id`, `ON DELETE SET NULL` |
| `changed_at` | timestamp |

Migration `0012` backfills an `initial` row for every existing customer from `full_name`/`created_at`.
`list_owner_history` excludes `initial`, so the history view shows actual changes. The register
includes only customers that have at least one non-initial row.

### 8. Security considerations

- Reads require `customers.view`; changes require `customers.edit`.
- Owner names are personal data; they are already part of the customer record and the audit log.
- The register is global (all customers), not per-user; permissions are role/permission-based, not
  ownership-based.

### 9. Error handling and edge cases

| Case | Result |
|---|---|
| Blank owner | `422` |
| Owner > 255 chars | `422` (service check; schema max is 255) |
| Same as current | `422` ("owner name is unchanged") |
| Unknown customer | `404` |
| Name matches any previous history row | action `restored` |
| Merge source history | rows re-pointed to the target before the source is deleted |
| Name edit via PATCH | also writes `changed` history |

### 10. Actual implementation limitations

- History is append-only in normal use, but a merge re-points rows (not a true immutable ledger).
- The register's `times` count increments only when the name is the `owner_name` of a non-initial
  entry; it is a presentation count, not a full audit.
- `list_owner_history` search uses `ilike` without the Arabic `search_text` column for owner names
  (it normalizes the query but compares against raw `owner_name`/`previous_name`), so diacritic/variant
  matching there is weaker than customer search.
- The detail activity tab limitation (200 events) also affects owner-change visibility.

### 11. Practical example

`set_owner` (abridged, real code):

```python
if cleaned == customer.full_name:
    raise ValidationFailure("owner name is unchanged", ...)

previous_name = customer.full_name
action = "restored" if _has_previous_owner(db, customer.id, cleaned) else "changed"
customer.full_name = cleaned
customer.search_text = build_customer_search_text(...)
record_owner_history(db, customer, owner_name=cleaned,
                     previous_name=previous_name, action=action,
                     changed_by=audit_actor.id if audit_actor else None)
audit.record(db, actor=audit_actor, action="customer.owner_changed", ...)
db.commit()
```

- Rejects no-op changes.
- Classifies restore vs change.
- Updates the searchable text with the new name.
- Writes both the domain history and the audit trail in one commit.

### 12. Suggested questions

1. Why does `full_name` change while `canonical_house_number` does not?
2. What is the difference between `changed` and `restored`?
3. Which two code paths can create owner history?
4. Why is the history table not the same thing as the audit log?

---

## Lesson 9 — Integrity, concurrency, cascade and merge

### 1. What this component does

This lesson ties together the mechanisms that keep data correct when several things happen at once:
the unique constraint, application duplicate checks, transaction boundaries, row locks for merge,
cascade deletes, and file staging.

### 2. Why the system needs it

Two clerks can create the same house number at the same time. An administrator can merge records while
someone edits one of them. A delete can fail halfway. Without database constraints and careful
transaction ordering, the registry would drift.

### 3. Where it lives

- `backend/app/models/customer.py` — `unique=True` on `canonical_house_number`.
- `backend/app/services/customers.py` — pre-check, `IntegrityError`, delete staging.
- `backend/app/services/customer_merge.py` — `_lock_customer` (`SELECT ... FOR UPDATE`), merge.
- `backend/app/models/attachment.py` / `owner_history.py` — `ON DELETE CASCADE`.
- `backend/tests/integration/test_customer_identity.py` — DB unique guard.
- `backend/tests/integration/test_customer_delete_cascade.py` — cascade + dual permission.
- `backend/tests/integration/test_customer_merge.py` — lock/confirmation/rollback.

### 4. Important functions and classes

| Symbol | Role |
|---|---|
| `_existing_by_block_and_house` | Friendly duplicate lookup |
| `IntegrityError` handling | Converts a race into `409` |
| `_lock_customer` | `SELECT ... FOR UPDATE` on target/source for merge |
| `merge_customer` | Confirmation, notes/extra merge, attachment move, history re-point, delete source |
| `delete_customer` | Stage → delete → commit → unlink |

### 5. Integrity flow — duplicate create

```mermaid
flowchart TD
    A["Request A canonical 43-6"] --> B["pre-check: none"]
    C["Request B canonical 43-6"] --> D["pre-check: none"]
    B --> E["INSERT A"]
    D --> F["INSERT B"]
    E --> G["COMMIT A"]
    F --> H{"UNIQUE violation?"}
    H -->|yes| I["rollback B; re-query; 409 duplicate"]
    H -->|no| J["commit B"]
```

The application pre-check is the friendly path; the database constraint is the correctness path.

### 6. Delete flow

```mermaid
flowchart TD
    A["DELETE /api/customers/{id}"] --> B["customers.delete"]
    B --> C{"attachments > 0?"}
    C -->|yes| D{"attachments.delete?"}
    D -->|no| E["403"]
    D -->|yes| F["stage files"]
    C -->|no| F
    F --> G["DELETE customer (cascade rows)"]
    G --> H["insert audit"]
    H --> I{"commit ok?"}
    I -->|no| J["rollback + restore files"]
    I -->|yes| K["unlink staged files"]
```

### 7. Merge flow (backend)

```mermaid
sequenceDiagram
    participant API as POST /{target}/merge
    participant S as merge_customer
    participant DB as PostgreSQL
    API->>API: require admin + customers.merge
    API->>S: merge_customer(target, source, confirmation, actor)
    S->>DB: SELECT target FOR UPDATE
    S->>DB: SELECT source FOR UPDATE
    S->>S: same id? confirmation matches source house?
    S->>DB: move attachments to target
    S->>S: append source notes with date label
    S->>S: merge extra_fields (target wins)
    S->>DB: re-point owner history to target
    S->>DB: delete source
    S->>DB: audit + COMMIT
```

Key merge rules:

- Target and source are locked with `FOR UPDATE` during the transaction.
- `confirmation` must equal the source's `block/house` (for example `1/43-6`).
- Target keeps its house number, name and block.
- Source notes are appended to target notes with a date and source label.
- `extra_fields`: `{**source, **target}` → target wins on conflicts.
- Attachments move to the target; owner history re-points; source row is deleted.
- Any exception rolls back the whole merge (tested by forcing the audit to fail).
- A second merge of the same source returns `404` or `409` (source gone).

### 8. Security considerations

- Merge requires `require_admin_permission("customers.merge")`, i.e. admin **and** the permission flag
  (admins hold all flags implicitly, so effectively admin-only in the current permission model).
- Delete requires the dual permission only when documents exist; this prevents a customer-deleter from
  silently destroying documents they cannot delete.
- The database unique constraint is not bypassable by the UI; it is the final integrity guard.
- Audit metadata avoids notes content (merge test checks this), reducing sensitive data in the log.

### 9. Error handling and edge cases

| Case | Result |
|---|---|
| Concurrent duplicate create | `409` from `IntegrityError` re-check |
| Merge same target/source | `422 same_customer` |
| Merge wrong confirmation | `422 confirmation_mismatch` |
| Merge source already gone | `409` / `404` |
| Merge audit failure | transaction rollback; source still exists |
| Delete commit failure | rollback + staged files restored |
| Delete crash after commit | staged files orphaned (no DB references) |
| Cascade | attachments and owner-history rows removed with the customer |

### 10. Actual implementation limitations

- **No optimistic locking** for normal edits (no version/updated_at check); last write wins.
- Merge is the only path using `FOR UPDATE`.
- Delete's file cleanup is not atomic with the DB commit (orphan window).
- The merge feature is disabled in the UI, so in practice administrators cannot reach it from the app
  even though the endpoint is tested and working.
- `customers.merge` is not grantable from the Users UI (missing from the frontend permission list), so
  "admin + permission" currently means "admin".
- There is no per-customer audit endpoint; activity is filtered client-side.

### 11. Practical example (actual code)

Merge confirmation and notes (abridged):

```python
source_block = (source_customer.block or "").strip()
expected = {
    f"{source_block}/{source_customer.raw_house_number.strip()}",
    f"{source_block}/{source_customer.canonical_house_number.strip()}",
}
if confirmation.strip() not in expected:
    raise ValidationFailure("البلوك أو رقم المنزل المصدر غير مطابق للتأكيد.", ...)

if source_notes:
    label = f"— من السجل {source_house} (دمج {date}):"
    target.notes = f"{current}\n\n{label}\n{source_notes}" if current else f"{label}\n{source_notes}"
```

- Confirmation prevents accidental merges.
- Notes are appended, not replaced.
- `date` is the local date at merge time.

### 12. Suggested questions

1. Which mechanism actually prevents duplicate house numbers under concurrency?
2. Why does merge need `FOR UPDATE` but a normal edit does not?
3. What happens to attachments and owner history when a customer is deleted?
4. What is the crash window in delete, and why is it acceptable or not?

---

## Lesson 10 — Tests, security review, operations and limitations

### 1. What this component does

This lesson reports what was actually tested, reviews security, lists operational dependencies, and
records the drift between documentation and code.

### 2. Why the system needs it

A new developer must know which claims are verified, which are assumptions, and which parts are
disabled or contradictory. This is the difference between "the code does X" and "the docs say X".

### 3. Where it lives

- `backend/tests/unit/test_house_number.py`, `test_house_number_sort_key.py`,
  `test_arabic_normalization.py`.
- `backend/tests/contract/test_customers_api.py`.
- `backend/tests/integration/test_customer_identity.py`, `test_customer_search_arabic.py`,
  `test_customer_search_scale.py`, `test_customer_delete_cascade.py`, `test_customer_merge.py`,
  `test_backfill_search_text.py`.
- `backend/tests/contract/test_owner_history_api.py`.
- `backend/tests/integration/test_overview_api.py` (touches the customer dashboard).
- `frontend/tests/CustomersPage.test.tsx`, `CustomersPage.live-search.test.tsx`,
  `CustomerTable.test.tsx`, `NewCustomerPage.test.tsx`, `CustomerMergeDialog.test.tsx`.

### 4. Tests actually executed

I ran the following against the repository's dedicated test database
(`records-test-db`, port 5433) and with Vitest:

```bash
cd backend
TEST_DATABASE_URL='postgresql+psycopg://<user>:<pass>@127.0.0.1:5433/records_test' \
.venv/bin/python -m pytest \
  tests/unit/test_house_number.py \
  tests/unit/test_house_number_sort_key.py \
  tests/unit/test_arabic_normalization.py \
  tests/contract/test_customers_api.py \
  tests/integration/test_customer_identity.py \
  tests/integration/test_customer_search_arabic.py \
  tests/integration/test_customer_delete_cascade.py \
  tests/integration/test_customer_merge.py \
  tests/contract/test_owner_history_api.py \
  tests/integration/test_overview_api.py \
  tests/integration/test_customer_search_scale.py -q
# 70 passed

TEST_DATABASE_URL='postgresql+psycopg://<user>:<pass>@127.0.0.1:5433/records_test' \
.venv/bin/python -m pytest tests/integration/test_backfill_search_text.py -q
# 1 passed
```

```bash
cd frontend
npx vitest run tests/CustomersPage.test.tsx tests/CustomersPage.live-search.test.tsx \
  tests/CustomerTable.test.tsx tests/NewCustomerPage.test.tsx \
  tests/CustomerMergeDialog.test.tsx
# 11 passed
```

**Result: 71 backend tests passed, 11 frontend tests passed.** The 8,000-record search/scale tests
were part of the 70 and passed (they assert p95 < 1 s for the first page and that paging returns every
record exactly once).

### 5. Test coverage table

| Test file | What it verifies | Result |
|---|---|---|
| `unit/test_house_number.py` | normalization table, validation, sort key | PASS |
| `unit/test_house_number_sort_key.py` | stable keys, letters after numbers, tie-break | PASS |
| `unit/test_arabic_normalization.py` | Arabic variants/diacritics, all four fields in search text | PASS |
| `contract/test_customers_api.py` | create/list/search/detail/update/delete, paging errors, permissions, filters, table ordering/paging | PASS |
| `integration/test_customer_identity.py` | raw=canonical, duplicate variants, DB unique guard | PASS |
| `integration/test_customer_search_arabic.py` | Arabic search over HTTP, block/house/note, 8,000 rows | PASS |
| `integration/test_customer_search_scale.py` | p95 < 1 s at 8,000, paging completeness | PASS |
| `integration/test_customer_delete_cascade.py` | files/rows removed, dual permission | PASS |
| `integration/test_customer_merge.py` | move docs, notes, extra fields, audit, rollback, non-admin, re-merge | PASS |
| `integration/test_backfill_search_text.py` | idempotent backfill | PASS |
| `contract/test_owner_history_api.py` | changed/restored, PATCH history, search, register, table counts | PASS |
| `integration/test_overview_api.py` | admin vs clerk dashboard sections | PASS |
| `frontend/tests/CustomersPage.test.tsx` | results, count, owner filter debounce, abort, empty state | PASS |
| `frontend/tests/CustomersPage.live-search.test.tsx` | no submit button, abort signal | PASS |
| `frontend/tests/CustomerTable.test.tsx` | links, row click, scan flag | PASS |
| `frontend/tests/NewCustomerPage.test.tsx` | create flow | PASS |
| `frontend/tests/CustomerMergeDialog.test.tsx` | search/preview/confirm/merge | PASS |

### 6. Tests **not** executed

- Playwright browser/e2e specs (`frontend/e2e/*`) — no customer-specific spec; the existing specs
  cover Arabic shell, data quality and merge.
- Live-stack acceptance tests in `tests/acceptance/` — require `ACCEPTANCE_STACK=1` and Docker.
- Real-browser RTL/visual checks at 320–430 px.
- Excel import/export and attachments/scanning (out of Part 2 scope).
- Concurrency at the HTTP level for duplicate creates (only the DB constraint is tested).
- A real merge from the UI (feature flag off).

### 7. Security review

| Area | Finding | Classification |
|---|---|---|
| Authorization | Every customer endpoint has a `require_permission` dependency; delete adds `attachments.delete` when documents exist; merge requires admin + `customers.merge` | Implemented, verified |
| SQL injection | SQLAlchemy parameterized; `_escape_like` escapes `%`, `_`, `\`; `escape="\\"` used | Implemented, verified by code |
| XSS | React renders names/notes/extra values as text; no `dangerouslySetInnerHTML` in customer screens | Implemented |
| CSRF | Inherited from Part 1 middleware for POST/PATCH/DELETE | Implemented (Part 1) |
| Mass assignment | Pydantic schemas whitelist fields; system fields not settable | Implemented |
| Duplicate race | DB unique constraint + `IntegrityError` conversion | Implemented, tested |
| Delete safety | Dual permission; staged files; rollback restores | Implemented, partially tested (rollback path not explicitly forced) |
| Merge safety | Row locks; confirmation; audit; rollback on failure | Implemented, tested |
| PII in audit | Create stores house + name; update stores field names; merge excludes notes | Implemented; accept/review |
| Free-form JSON | `extra_fields` is arbitrary JSONB, unbounded, rendered as strings | Partially controlled |
| Notes length | No max length on create/update | Gap |
| Search DoS | `%…%` over `search_text`, no index; page size capped at 1000 | Partially controlled |
| Feature flag | `MERGING_ENABLED=false` hides UI but does not disable the API | Correctly separated (API still authorized) |
| Raw value | Original spelling discarded; not a security issue, but a data-fidelity/spec issue | Gap |

### 8. Documentation vs implementation (verified contradictions)

| Topic | Documentation says | Code actually does |
|---|---|---|
| Raw house number | Spec 007 FR-004: original entered value preserved for display; original plan says raw kept | Migration `0013` and create/update set `raw_house_number = canonical_house_number`; tests assert equality; Admin/Staff guides say normalized |
| Page size | `docs/RUNBOOK.md` §14: default 50, maximum 200 | `DEFAULT_PAGE_SIZE=500`, `MAX_PAGE_SIZE=1000`; frontend uses 500/1000 |
| Landing page | Spec 007: app opens on Customers | `App.tsx` index is `HomePage` (dashboard); `BottomNav` includes Home |
| Primary nav | Spec 007: Customers, Add, Scan, Excel, More | Current bottom nav: Customers, Home, Scan, Excel, More (Add is a button on Customers) |
| Live search | Spec/docs: one live search across name, block, housing, note | Backend `q` supports it; main list uses three separate filters; notes not searchable; top-bar `q` ignored by list/table |
| Merge availability | Admin Guide: merge available; Staff Guide: merge paused | Backend works and is tested; frontend disabled by `MERGING_ENABLED=false` |
| Table cap | `TABLE_VIEW.capped`: "first 2000 records" | No cap; pages of 500 |
| Merge permission | Permission catalogue has `customers.merge` | Frontend permission list omits it; not grantable via Users UI |

### 9. Operational dependencies

- **`search_text` backfill.** After restoring an older database or applying migration 0007 to existing
  data, run `python -m app.tools.backfill_search_text` (or
  `docker compose exec -T backend python -m app.tools.backfill_search_text`), as `docs/RUNBOOK.md`
  says. Without it, older rows have `search_text = ''` and Arabic/variant search misses them.
- **Leading-zero migration.** Migration `0014` folds leading zeros in all-numeric hyphen segments.
  Before upgrading a database that may contain them, run
  `python -m app.tools.audit_house_number_collisions` (read-only). If it reports collisions, merge or
  fix those records first; the migration aborts instead of choosing a survivor. It does **not** repair
  hyphen-run issues such as `90--1`; those are separate data-quality problems.
- **Restore.** The runbook explicitly notes running the backfill after restoring an older database.
- **Attachments.** Customer delete touches the attachment filesystem; ensure `ATTACHMENT_ROOT` is
  mounted and writable (preflight checks this).
- **Migrations.** `entrypoint.sh` runs `alembic upgrade head` before the API starts; do not edit
  applied migrations; add new ones.

### 10. Recommended improvements

| Priority | Recommendation | Why |
|---|---|---|
| High | Decide and align the raw-house-number behaviour (preserve vs normalized) across spec, code, tests and guides | Current spec contradicts code and operational docs |
| High | Wire a single live search (`q`) into `CustomersPage` and `CustomersTablePage`, or remove/repair the top-bar search | Documented feature is not usable from the main list |
| Medium | Align page sizes and docs (500/1000 vs 50/200), or make them configurable | Operational expectations differ |
| Medium | Add an index suitable for search (e.g. GIN trigram) if records grow beyond ~10k | Sequential `%LIKE%` will degrade |
| Medium | Add optimistic concurrency (version/updated_at check) for edits | Prevents silent last-write-wins |
| Medium | Enable merge in the UI or clearly remove the endpoint/Admin Guide claim; add `customers.merge` to the grantable permissions if standard users should have it | Product state is ambiguous |
| Medium | Add a per-customer audit endpoint instead of fetching 200 events and filtering in the browser | Correctness and efficiency |
| Low | Cap `notes` length and `extra_fields` size/keys | Prevent accidental huge payloads |
| Low | Remove stale `TABLE_VIEW.capped` text; align nav/spec | Avoid confusion |
| Low | Add an HTTP-level concurrent duplicate-create test | Prove the race path |
| Low | Add tests for the delete rollback path and the search UI `q` integration | Cover the real risk areas |

### 11. Part 3 topics (recommended sequence)

Because Part 2 ends at the customer record, the next natural area is the documents that hang off it:

1. **Part 3 — Attachments, Documents & Scan-to-PDF**: upload/download/preview, 30 MB limit, allowed
   types, storage layout, public `/f/<token>` links, phone scanning and PDF assembly, per-file
   permissions, delete cascade details, and the attachment tests.
2. **Part 4 — Excel Export, Import & Legacy Ingestion**: workbook schema, Arabic/English headers,
   matching by canonical house number, import jobs/issues, reconciliation, legacy path mapping.
3. **Part 5 — Home/Overview Dashboard, Audit, Settings & Backup**: `/api/overview`, KPIs/trends,
   permission-gated sections, audit query/UI, app settings, backup/restore control.
4. **Part 6 — Data Quality & Merge**: duplicate candidates, missing block, merge workflows and
   re-enabling decisions.
5. **Part 7 — PWA, Branding, Navigation & Offline Behaviour**: service worker, update banner,
   manifest/branding, install hints, offline states.

### 12. Suggested questions

1. Which customer behaviours are verified by executed tests, and which are only read from code?
2. What are the three worst data-integrity risks in this area?
3. Why is the top-bar search currently ineffective on the customer list?
4. What must an operator do after restoring an older database, and why?

---

## File Map

| File Path | Responsibility | Important Functions / Classes |
|---|---|---|
| `backend/app/models/customer.py` | Customer ORM, unique canonical, sort/search columns, search-text event | `Customer`, `_set_customer_search_text` |
| `backend/app/models/owner_history.py` | Owner history ORM | `CustomerOwnerHistory` |
| `backend/app/models/attachment.py` | Attachment ORM (cascade target; Part 3 detail) | `Attachment` |
| `backend/app/schemas/customers.py` | Customer input/output models | `CustomerPublic`, `CustomerCreate`, `CustomerUpdate`, `OwnerChangeRequest`, `customer_to_public` |
| `backend/app/schemas/merge.py` | Merge request/result models | `CustomerMergeRequest`, `CustomerMergeResult` |
| `backend/app/schemas/errors.py` | Typed errors | `DuplicateHouseNumber`, `NotFound`, `ValidationFailure`, `MergeConflict`, `Forbidden` |
| `backend/app/services/house_number.py` | Normalization, validation, natural sort | `normalize_house_number`, `validate_house_number`, `house_number_sort_key`, `InvalidHouseNumber` |
| `backend/app/services/arabic.py` | Arabic normalization and search text | `normalize_arabic`, `normalize_query`, `build_customer_search_text` |
| `backend/app/services/blocks.py` | Required block cleaning, uniqueness key, natural block order | `clean_block`, `block_key`, `block_sort_key` |
| `backend/app/services/customers.py` | Customer write/read orchestration | `create_customer`, `update_customer`, `set_owner`, `list_customers`, `customers_table`, `delete_customer`, `record_owner_history` |
| `backend/app/services/owners.py` | Owner history/register reads | `list_owner_history`, `list_owner_register` |
| `backend/app/services/customer_merge.py` | Merge transaction and locks | `merge_customer`, `_lock_customer`, `CustomerMergeResult` |
| `backend/app/services/audit.py` | Audit writes | `record`, `source_from_request` |
| `backend/app/services/attachment_storage.py` | File staging for delete | `stage_file`, `restore_file`, `unlink_file` |
| `backend/app/services/attachment_paths.py` | Safe stored-path resolution | `resolve_stored_path` |
| `backend/app/api/customers.py` | HTTP routes and permissions | `list_customers`, `customers_table`, `owner_history`, `owner_register`, `get_customer`, `create_customer`, `update_customer`, `change_owner`, `delete_customer`, `merge_customer` |
| `backend/app/tools/backfill_search_text.py` | Idempotent search-text backfill CLI | `backfill`, `main` |
| `backend/app/tools/audit_house_number_collisions.py` | Read-only report of leading-zero changes/collisions before migration 0014 | `audit`, `main` |
| `backend/alembic/versions/0002_users_sessions_customers.py` | Creates `customers` (and users/sessions) | `upgrade`, `downgrade` |
| `backend/alembic/versions/0007_customer_block_search.py` | Adds `block` and `search_text` | `upgrade`, `downgrade` |
| `backend/alembic/versions/0012_customer_owner_history.py` | Creates owner history + initial backfill | `upgrade`, `downgrade` |
| `backend/alembic/versions/0013_normalize_raw_house_number.py` | Sets raw = canonical for existing rows | `upgrade` |
| `backend/alembic/versions/0014_strip_leading_zero_house_numbers.py` | Folds leading zeros; aborts on collisions | `upgrade` |
| `backend/alembic/versions/0015_block_required_and_block_scoped_uniqueness.py` | Requires block; unique (block, house); block order key | `upgrade` |
| `frontend/src/lib/customers.ts` | Customer types and API helpers | `Customer`, `listCustomers`, `getCustomer`, `createCustomer`, `updateCustomer`, `deleteCustomer`, `changeOwner`, `listOwnerHistory`, `fetchCustomersTable`, `listOwnerRegister` |
| `frontend/src/pages/CustomersPage.tsx` | Main customer list (mobile cards / desktop table) | `CustomersPage`, debounce/abort effect |
| `frontend/src/pages/CustomersTablePage.tsx` | Read-only dense table with extra columns | `CustomersTablePage` |
| `frontend/src/pages/CustomerDetailPage.tsx` | Record workspace: edit/delete/owner/tabs | `CustomerDetailPage`, `handleUpdate`, `handleOwnerChange`, `handleDelete`, `closeEditing` |
| `frontend/src/pages/NewCustomerPage.tsx` | Create route | `NewCustomerPage`, `handleCreate` |
| `frontend/src/pages/OwnersPage.tsx` | Owner register and restore | `OwnersPage`, `activate` |
| `frontend/src/components/CustomerForm.tsx` | Shared create/edit form | `CustomerForm`, `handleSubmit` |
| `frontend/src/components/CustomerTable.tsx` | Desktop table and row navigation | `CustomerTable` |
| `frontend/src/components/CustomerMergeDialog.tsx` | Merge search/preview/confirm dialog | `CustomerMergeDialog` |
| `frontend/src/lib/features.ts` | Merge feature flag | `MERGING_ENABLED` |
| `frontend/src/lib/format.ts` | Arabic date/number/bytes formatting | `formatNumber`, `formatDate`, `formatDateTime`, `formatBytes` |
| `frontend/src/lib/strings.ts` | Arabic labels | `FIELDS`, `COMMON`, `OWNERS`, `TABLE_VIEW`, `NAV` |
| `frontend/src/lib/useDebouncedValue.ts` | Debounce helper | `useDebouncedValue` |
| `backend/tests/unit/test_house_number.py` | Normalization/validation/sort | — |
| `backend/tests/unit/test_house_number_sort_key.py` | Sort-key properties | — |
| `backend/tests/unit/test_arabic_normalization.py` | Arabic normalization | — |
| `backend/tests/contract/test_customers_api.py` | Customer HTTP contract | — |
| `backend/tests/integration/test_customer_identity.py` | Identity and DB unique guard | — |
| `backend/tests/integration/test_customer_search_arabic.py` | Arabic search + scale | — |
| `backend/tests/integration/test_customer_search_scale.py` | 8,000-record performance/paging | — |
| `backend/tests/integration/test_customer_delete_cascade.py` | Delete cascade + permissions | — |
| `backend/tests/integration/test_customer_merge.py` | Merge rules/rollback/permissions | — |
| `backend/tests/integration/test_backfill_search_text.py` | Backfill idempotence | — |
| `backend/tests/contract/test_owner_history_api.py` | Owner history/register | — |
| `backend/tests/integration/test_overview_api.py` | Dashboard aggregation (context) | — |
| `frontend/tests/CustomersPage.test.tsx` | List UI and filters | — |
| `frontend/tests/CustomersPage.live-search.test.tsx` | Live filter/abort | — |
| `frontend/tests/CustomerTable.test.tsx` | Table links/navigation | — |
| `frontend/tests/NewCustomerPage.test.tsx` | Create flow | — |
| `frontend/tests/CustomerMergeDialog.test.tsx` | Merge dialog | — |

---

## Summary of the architecture

The customer registry is a small, well-separated vertical slice:

- **Data:** `customers` with a block-scoped unique canonical house number, required block, notes, arbitrary
  JSONB `extra_fields`, and a precomputed normalized `search_text`; `customer_owner_history` for
  ownership; `attachments` and `audit_events` as related consumers.
- **Rules:** `house_number.py` owns normalization/validation/sort; `arabic.py` owns search
  normalization; `customers.py` owns transactions, duplicate handling, history and audit;
  `customer_merge.py` owns the locked merge.
- **HTTP:** `api/customers.py` is thin, permission-guarded, and uses the shared error envelope.
- **UI:** `CustomersPage` (mobile cards/desktop table), `CustomersTablePage` (dense table),
  `CustomerDetailPage` (workspace), `CustomerForm`, `CustomerMergeDialog`, `OwnersPage`.
- **Ordering:** natural house-number order for the list; block-then-house for the table.
- **Identity:** (block, canonical house number); duplicates are rejected within the same block; the same
  house may exist in different blocks.

## Important security findings

- Authorization is consistently enforced per endpoint; delete has a correct dual-permission rule when
  documents exist.
- SQL is parameterized and `LIKE` wildcards are escaped; XSS risk is low because React renders text.
- The main weaknesses are **data-fidelity/consistency**, not remote compromise: the raw house number is
  not preserved, there is no optimistic locking, `notes`/`extra_fields` are unbounded, and the main UI
  does not use the documented cross-field search.
- The merge feature flag is a UI switch, not a security control; the endpoint remains admin-protected.
- `search_text` is not indexed. It passes at 8,000 rows, but it is a scalability debt.

## Recommended improvements (short list)

1. Decide and align raw-house-number behaviour across spec/code/tests/guides.
2. Wire `q` into the customer list/table (or repair/remove the top-bar search).
3. Align page sizes and docs; expose/limit them deliberately.
4. Add a search index if data grows; add optimistic concurrency for edits.
5. Resolve the merge product state (enable UI + permission, or remove the claim).
6. Add per-customer audit access and tests for the missing UI/search paths.

## Developer checklist for Part 2

- [ ] I can explain why the pair (block, house number) is the identity.
- [ ] I can normalize `43 -- 6` by hand and explain the sort key `A000000000043-000006|43-6`.
- [ ] I know where `search_text` is written and why `احمد` matches `أحمد`.
- [ ] I can trace create/update/delete through the service and name each transaction boundary.
- [ ] I know which permission each endpoint needs and why delete may need two.
- [ ] I can explain why `/table` is declared before `/{customer_id}`.
- [ ] I can explain the difference between the list order and the table order.
- [ ] I know that merge is backend-enabled but UI-disabled.
- [ ] I know the raw-house-number and page-size documentation drifts.
- [ ] I can run the backend and frontend tests listed in Lesson 10.
