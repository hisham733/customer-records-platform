# Data Model: Users, Permissions & House-Number Identity

**Feature**: `002-users-permissions-house-numbers` | **Date**: 2026-11-23

Phase 2 adds three tables and drops one. Customer data is stored but not exposed through HTTP in this
phase; attachments, import jobs, and Excel metadata remain Phases 3–4.

## Migrations `0002_users_sessions_customers` and `0003_drop_system_probe`

`0002` creates `users`, `sessions`, and `customers` with their indexes. `0003` (delivered in US4 with
the probe removal) drops `system_probe`; the diagnostic markers are deleted as clarified. The `0003`
downgrade recreates `system_probe` empty; the `0002` downgrade drops the three new tables. Data loss is
documented in the runbook.

## Table: `users`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | PK, default `gen_random_uuid()` | |
| `username` | `VARCHAR(50)` | NOT NULL, check length 3–50, allowed characters | Stored as typed for display |
| `full_name` | `VARCHAR(255)` | NOT NULL, non-blank | |
| `password_hash` | `TEXT` | NOT NULL | Argon2id encoded hash |
| `role` | `VARCHAR(20)` | NOT NULL, check in (`admin`,`user`) | |
| `permissions` | `JSONB` | NOT NULL, default `[]`, check `jsonb_typeof = 'array'` | Validated set; administrators always `[]` |
| `is_active` | `BOOLEAN` | NOT NULL, default true | |
| `must_change_password` | `BOOLEAN` | NOT NULL, default true | Bootstrap and admin resets set true |
| `failed_login_count` | `INTEGER` | NOT NULL, default 0, check ≥ 0 | Reset on success |
| `locked_until` | `TIMESTAMPTZ` | NULL | Set on the fifth consecutive failure |
| `password_changed_at` | `TIMESTAMPTZ` | NULL | NULL until the first forced change |
| `created_by` | `UUID` | FK `users.id` ON DELETE SET NULL | NULL for the bootstrap administrator |
| `updated_by` | `UUID` | FK `users.id` ON DELETE SET NULL | |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` | |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` | Updated on every change |

Indexes and rules:

- Unique functional index `ux_users_username_lower` on `lower(username)` (case-insensitive identity).
- Index `ix_users_role_active` on `(role, is_active)` for the last-admin check.
- Index `ix_users_created_at` for the administrator list.
- `permissions` MUST contain only values from the nine-flag enum and in canonical order; enforced by
  the user service on write (the database check is the shape, not the enum list).
- At least one row with `role='admin' AND is_active=true` MUST exist after every committed change
  (FR-014).

## Table: `sessions`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | PK, default `gen_random_uuid()` | |
| `user_id` | `UUID` | NOT NULL, FK `users.id` ON DELETE CASCADE, index | |
| `token_hash` | `CHAR(64)` | NOT NULL, UNIQUE, index | SHA-256 hex of the cookie token |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` | |
| `last_seen_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` | Updated on authenticated requests |
| `expires_at` | `TIMESTAMPTZ` | NOT NULL | `created_at + 12 h` |

Rules:

- The raw token exists only in the browser cookie; the database never stores it.
- A session is valid when `expires_at > now()` and `last_seen_at + idle_timeout > now()`.
- All rows for a user are deleted on deactivation and on an administrator password reset.
- A self password change deletes every row for that user except the session making the change.

## Table: `customers`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | PK, default `gen_random_uuid()` | |
| `canonical_house_number` | `VARCHAR(100)` | NOT NULL, unique **with block**, check length > 0 | Normalized identity |
| `raw_house_number` | `VARCHAR(100)` | NOT NULL | Kept equal to the canonical value in the current implementation |
| `house_number_sort_key` | `VARCHAR(200)` | NOT NULL, index | Precomputed natural-order key |
| `block` | `VARCHAR(100)` | NOT NULL, non-blank | Required location; part of identity |
| `block_sort_key` | `VARCHAR(200)` | NOT NULL, index | Precomputed block ordering key |
| `full_name` | `VARCHAR(255)` | NOT NULL, non-blank | |
| `notes` | `TEXT` | NULL | |
| `extra_fields` | `JSONB` | NOT NULL, default `{}` | Dynamic columns for Phase 4 |
| `created_by` | `UUID` | FK `users.id` ON DELETE SET NULL | |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` | |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` | |

Indexes and rules:

- `ux_customers_block_canonical` (unique on `lower(btrim(block)), canonical_house_number`) and the
  block/house ordering indexes are created by migration `0015`.
- Normalization is applied before insert; the database constraint is the final duplicate guard.
- House numbers are digits and hyphens only; leading zeros are folded (`043-06` → `43-6`). Letters are
  rejected.
- `raw_house_number` is kept equal to the canonical value in the current implementation (migration
  `0013`).
- Updating the house or block recomputes the sort keys and re-checks uniqueness within the block.

## Enumerations

**Role**: `admin`, `user`.

**Permission flags** (canonical order):

| Flag | Meaning | Auto-adds |
|---|---|---|
| `customers.view` | Open the customer list and a customer record | — |
| `customers.create` | Add a customer | `customers.view` |
| `customers.edit` | Change a customer record | `customers.view` |
| `customers.delete` | Delete a customer record | `customers.view` |
| `attachments.view` | Open and download attachments | — |
| `attachments.upload` | Upload or scan a document | `attachments.view` |
| `attachments.delete` | Remove an attachment | `attachments.view` |
| `excel.export` | Export customer data | `customers.view` |
| `excel.import` | Import customer data | (none in this phase; decided with Phase 4) |

## State transitions

**User account**:

```text
created (must_change_password=true)
   └─ forced change ─→ active
active ── 5 failed sign-ins ──→ locked (until locked_until)
locked ── lockout ends or success ──→ active
active ── admin deactivates ──→ inactive (all sessions deleted)
inactive ── admin reactivates ──→ active (must change password again)
active ── admin resets password ──→ active (must_change_password=true, all sessions deleted)
```

**Session**:

```text
issued ── request ──→ active (last_seen_at updated)
active ── idle timeout / absolute expiry / sign-out / deactivation / reset ──→ revoked
```

**Customer identity**:

```text
raw input + block ── validate ──→ canonical + sort keys
(block, canonical) exists? ── yes ──→ duplicate error naming the existing customer (no write)
                            └─ no  ──→ insert
```

## Relationships

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : "owns"
    USERS ||--o{ CUSTOMERS : "creates"
    USERS ||--o{ USERS : "created_by / updated_by"
    CUSTOMERS {
        uuid id PK
        varchar canonical_house_number
        varchar raw_house_number
        varchar house_number_sort_key
        varchar block
        varchar block_sort_key
        varchar full_name
        jsonb extra_fields
        uuid created_by FK
    }
    USERS {
        uuid id PK
        varchar username
        varchar role
        jsonb permissions
        boolean is_active
        boolean must_change_password
        integer failed_login_count
        timestamptz locked_until
    }
    SESSIONS {
        uuid id PK
        uuid user_id FK
        char token_hash UK
        timestamptz last_seen_at
        timestamptz expires_at
    }
```

## Mapping from spec entities

| Spec entity | Realization |
|---|---|
| User Account | `users` row plus derived session/lockout state |
| Role | `users.role` enum |
| Permission Grant | Canonical `users.permissions` array with auto-view expansion |
| Session | `sessions` row with idle/absolute rules |
| Customer Identity | `customers` (block, canonical) pair |
| Administrative Change | `created_by`, `created_at`, `updated_by`, `updated_at` on `users`, plus structured logs |
