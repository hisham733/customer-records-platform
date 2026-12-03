# Implementation Plan: Users, Permissions & House-Number Identity

**Branch**: `002-users-permissions-house-numbers` | **Date**: 2026-11-23 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/002-users-permissions-house-numbers/spec.md`

## Summary

Replace the Phase 1 open platform with an accountable one: database-backed sign-in sessions, an
Argon2-hashed password store, admin-managed accounts with nine granular permissions enforced by
backend dependencies, and a last-administrator safeguard. In the same phase, introduce the customer
identity foundation — preserved `raw_house_number`, canonical normalization, a unique canonical
constraint, and an indexed natural-sort key — and retire the Phase 1 status/probe exposure by
requiring a session for status data and dropping the probe table. Customer HTTP endpoints remain
Phase 3; identity rules are proven through the domain service and integration tests.

## Technical Context

**Language/Version**: Python 3.12 (backend); TypeScript 5.x with React 18 (frontend)

**Primary Dependencies**: Existing Phase 1 stack (FastAPI, SQLAlchemy 2, Alembic, psycopg 3,
pydantic-settings, React, Vite, Tailwind), plus `argon2-cffi` for password hashing and
`react-router-dom` for the login/status/users routes. No new external service.

**Storage**: PostgreSQL 16. New tables `users`, `sessions`, `customers` in migration `0002`;
`system_probe` dropped in `0003` (US4). Permissions stored as a validated `JSONB` string array on
`users` (as planned in the project plan). Session tokens stored as SHA-256 hashes.

**Testing**: pytest + httpx/TestClient for unit and contract tests; Postgres-backed integration tests
for uniqueness, last-admin, lockout, and the 8,000-record scale check; Vitest for login/guard/user
pages; acceptance scripts for the upgrade path and probe retirement.

**Target Platform**: Windows 10/11 Pro server running the existing Compose stack; LAN browsers

**Project Type**: Web application (existing backend + frontend)

**Performance Goals**: Sign-in under 5 s on the LAN; session validation one indexed lookup per request;
natural house-number ordering from an indexed sort key over 8,000+ records; permission changes visible
on the next request

**Constraints**: Session cookie `HttpOnly`, `Secure`, `SameSite=Lax`; idle 30 min, absolute 12 h;
5-failure/15-minute account lockout; minimum 12-character passwords; no external identity provider;
no customer write endpoints in this phase; all authorization on the backend

**Scale/Scope**: ~8,000 customers, a handful of accounts, sessions bounded by user count and idle
timeout; 3 new tables, 2 new API groups (auth, users), 3 new frontend pages

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Standard | Gate | Status |
|---|---|---|
| I. Local-First LAN & Docker Operation | Compose deployment, persistent data, local HTTPS | PASS — no platform change; cookie `Secure` relies on the existing local TLS |
| II. House Number Identity & Normalization | Canonical unique identity, raw preserved, hyphen/space rules, natural ordering | PASS — implemented in this phase with a database unique constraint and a sort key |
| III. Multi-Attachment Integrity & 30 MB Limit | No upload path added | N/A — Phase 3 |
| IV. Non-Destructive Excel Sync & Resilient File Ingestion | No Excel path added | N/A — Phase 4 |
| V. Explicit Role & Granular Permission Enforcement | Backend-enforced auth on every protected action; admin-managed granular permissions; scoped public surface | PASS — this phase removes the Phase 1 exception; no unauthenticated business or diagnostic write path remains |
| Scale Readiness (8,000+) | Indexed search/sort and pagination at target scale | PASS — identity and ordering validated at 8,000 records; list endpoints arrive in Phase 3 with indexes designed now |
| Predictable Error Handling | Clear, actionable failures | PASS — typed error codes for auth, permission, duplicate, validation, lockout |
| Backup Discipline | Existing backup covers new tables via `pg_dump` | PASS — no change needed; runbook gains a pre-upgrade backup step |

**Gate result**: PASS. The Phase 1 Principle V exception is formally closed by this phase; there are
no new violations.

**Post-design re-check (after Phase 1 artifacts)**: PASS, unchanged. `research.md` selects
revocable DB-backed sessions, Argon2id, origin checks, validated JSONB permissions, and a
database-unique canonical identity with an indexed sort key. `data-model.md` and the contracts enforce
the same rules; no artifact introduces an unauthenticated business write path or bypasses the unique
constraint.

## Project Structure

### Documentation (this feature)

```text
specs/002-users-permissions-house-numbers/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output
│   ├── http-auth.md
│   ├── http-users.md
│   ├── permissions-matrix.md
│   └── error-codes.md
└── tasks.md             # /speckit.tasks output (not created here)
```

### Source Code (repository root)

```text
backend/
├── app/
│   ├── auth/
│   │   ├── __init__.py
│   │   ├── passwords.py      # Argon2 hash/verify
│   │   ├── sessions.py       # token creation, hashing, lookup, revocation
│   │   ├── dependencies.py   # get_current_user, require_permission, require_admin
│   │   └── bootstrap.py      # idempotent initial administrator
│   ├── models/
│   │   ├── user.py
│   │   ├── session.py
│   │   └── customer.py
│   ├── services/
│   │   ├── house_number.py   # normalize, validate, sort key
│   │   ├── users.py          # create/update/reset, last-admin guard, permission normalization
│   │   └── customers.py      # create/update identity, duplicate reporting
│   ├── api/
│   │   ├── auth.py           # login, logout, me, change-password
│   │   ├── users.py          # admin account management
│   │   ├── status.py         # authenticated status (probe removed)
│   │   └── probe.py          # DELETED
│   └── schemas/
│       ├── auth.py
│       ├── users.py
│       └── errors.py
├── alembic/versions/
│   ├── 0001_system_probe.py  # existing
│   ├── 0002_users_sessions_customers.py
│   └── 0003_drop_system_probe.py
├── entrypoint.sh             # migrate → bootstrap admin → serve
└── tests/
    ├── unit/
    │   ├── test_house_number.py
    │   ├── test_passwords.py
    │   └── test_permission_normalization.py
    ├── contract/
    │   ├── test_auth_api.py
    │   └── test_users_api.py
    └── integration/
        ├── test_sessions.py
        ├── test_last_admin.py
        ├── test_customer_identity.py
        └── test_scale_8000.py

frontend/
├── src/
│   ├── pages/
│   │   ├── LoginPage.tsx
│   │   ├── StatusPage.tsx    # guarded
│   │   └── UsersPage.tsx     # admin only
│   ├── components/
│   │   ├── ProtectedRoute.tsx
│   │   ├── UserTable.tsx
│   │   └── UserForm.tsx
│   ├── lib/
│   │   ├── api.ts            # 401/403 handling
│   │   └── auth.tsx          # session context
│   └── App.tsx               # router
└── tests/
    ├── LoginPage.test.tsx
    ├── ProtectedRoute.test.tsx
    └── UsersPage.test.tsx

tests/acceptance/
├── test_auth_permissions.py
├── test_upgrade_from_phase1.py
└── helpers.py                # extended
```

**Structure Decision**: Extend the existing web application layout. Authorization lives in a dedicated
`backend/app/auth/` package so every router imports the same dependencies; no route implements its own
check. New frontend pages reuse the existing API client and Tailwind styling. The probe router and page
elements are removed rather than left dormant.

## Complexity Tracking

No constitution violations. Design choices that warrant a note (not violations):

| Choice | Why | Simpler alternative rejected because |
|---|---|---|
| Database-backed sessions with hashed tokens | Deactivation and admin password resets must end live sessions immediately (FR-012) | Signed stateless cookies cannot be revoked without a server-side list, which is the same table with more failure modes |
| Precomputed `house_number_sort_key` text column | Enables one indexed `ORDER BY` for natural ordering at 8,000+ rows | Sorting by SQL expressions per query is slower, harder to index, and duplicates parsing logic in the database |
| Permissions as validated `JSONB` array | Matches the project plan's schema and keeps permission changes atomic with the user row | A join table adds a second write and migration surface for a fixed nine-flag set |
