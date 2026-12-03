# Research: Users, Permissions & House-Number Identity

**Feature**: `002-users-permissions-house-numbers` | **Date**: 2026-11-23

All spec clarifications were resolved before planning. These are the design decisions for Phase 2 and
the alternatives that were rejected.

## D1. Sign-in session model

**Decision**: Server-side sessions stored in a `sessions` table. On login, generate a 256-bit random
token, return it in a `records_session` cookie (`HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`), and
store only its SHA-256 hash in the database. Each authenticated request resolves the hash to a live
session and updates `last_seen_at`.

**Rationale**: FR-012 requires deactivation and administrator password resets to end live sessions
immediately. Server-side rows make revocation a single delete. Hashes mean a database read cannot be
replayed as a valid cookie.

**Alternatives considered**: Signed stateless cookies (cannot revoke without a server-side list);
browser local storage tokens (readable by scripts, worse for this app); OAuth/SSO (out of scope, no
identity provider on the LAN).

## D2. Session lifetimes

**Decision**: Idle timeout 30 minutes, absolute lifetime 12 hours, both configurable. A session is
invalid when either limit passes. Cookie `Max-Age` equals the absolute lifetime; the server enforces
idle time on every request.

**Rationale**: Matches the spec assumption and is safe for a shared office where a browser may be left
open. Server enforcement is required because cookie expiry can be bypassed.

**Alternatives considered**: Very long sessions (unsafe on shared PCs); short 8-hour absolute cap
(inconvenient for a full working day).

## D3. Password storage

**Decision**: Argon2id via `argon2-cffi` with OWASP-style parameters: memory 19,456 KiB, time cost 2,
parallelism 1, 32-byte hash, 16-byte salt. Re-hash on login when parameters change. Minimum password
length 12 characters.

**Rationale**: Argon2id is the current recommendation for new applications and is memory-hard, which
makes offline cracking expensive. A single library keeps hashing and verification in one place.

**Alternatives considered**: bcrypt (fine but 72-byte input limit and no memory hardness); PBKDF2
(weaker against GPU attacks); passlib wrappers (additional dependency layer).

## D4. CSRF protection

**Decision**: `SameSite=Lax` cookies plus an origin check on every unsafe method (`POST`, `PATCH`,
`DELETE`): the request's `Origin` (or `Referer` when `Origin` is absent) must match the site address.
Reject with 403 otherwise.

**Rationale**: Lax cookies are not sent on cross-site form posts, and the origin check closes the
remaining same-site and legacy-browser cases without a token round-trip in the UI.

**Alternatives considered**: Double-submit CSRF token (more moving parts for a same-origin LAN app);
`SameSite=Strict` (breaks normal navigation into the app from bookmarks/Excel links less predictably).

## D5. Permission storage and validation

**Decision**: Store a validated `JSONB` array of permission strings on `users.permissions`, with a
canonical ordering. Unknown values are rejected at the service boundary. Administrators hold every
permission implicitly and may not be given an explicit array.

**Rationale**: The project plan already chose JSONB for granular flags, and a user's permission change
is one atomic row update. The set is fixed at nine values in this phase, so a join table adds writes and
migrations for little benefit.

**Alternatives considered**: Join table `user_permissions` (more normalized but more complex for a
fixed enum); boolean columns (awkward to extend).

## D6. Automatic view grants

**Decision**: When saving permissions, add the matching view grant for the actions listed in FR-025:
`customers.create`, `customers.edit`, `customers.delete`, `attachments.upload`,
`attachments.delete`, and `excel.export` each add `customers.view` or `attachments.view` as
appropriate. `excel.import` does not add a view grant in this phase; its dependency is decided with
the Phase 4 import design.

**Rationale**: Prevents unusable configurations where a user may change records they cannot open,
without silently granting more than the clarification asked for.

**Alternatives considered**: Refuse the save until view is added (more admin friction); store flags
untouched (leaves a broken user state).

## D7. Username identity

**Decision**: Usernames are case-insensitive for uniqueness and sign-in, enforced by a unique
functional index on `lower(username)`. The originally typed capitalization is stored for display.
Allowed characters: letters, digits, `.`, `_`, `-`, 3–50 characters.

**Rationale**: Avoids two accounts that differ only by case, while keeping display friendly. A
functional index avoids requiring the `citext` extension.

**Alternatives considered**: `citext` (extension dependency); lowercasing stored values (loses display
form).

## D8. Account lockout

**Decision**: Lockout is per account: after 5 consecutive failed passwords, the account is locked for
15 minutes. Failures and the lock timestamp are stored on the user row; a successful sign-in or the end
of the lockout resets the counter. Responses do not reveal whether the username exists.

**Rationale**: Satisfies FR-004 without introducing an IP-based rate limiter, which would need shared
state and can block an office behind one NAT address.

**Alternatives considered**: Per-IP throttling (punishes shared office egress); global backoff (simple
but affects all users).

## D9. Initial administrator

**Decision**: A bootstrap command runs after migrations and before the server starts. It reads
`INITIAL_ADMIN_USERNAME`, `INITIAL_ADMIN_PASSWORD`, and `INITIAL_ADMIN_FULL_NAME`. If any active
administrator exists it does nothing and exits 0. Otherwise it validates the password length, creates
the account with `must_change_password = true`, and logs the username (never the password). If the
variables are missing and no administrator exists, startup fails with a clear message.

**Rationale**: Makes upgrades from Phase 1 deterministic and idempotent, and guarantees the system
cannot run without an accountable administrator. Forcing a change removes the one-time password from
long-term use.

**Alternatives considered**: A first-run web setup page (unauthenticated bootstrap surface, a security
risk); seeding a fixed default password (unacceptable).

## D10. Last-administrator safeguard

**Decision**: Any operation that can reduce the number of active administrators (deactivate, demote,
delete) runs in a transaction that locks all active administrator rows (`SELECT ... FOR UPDATE`) before
counting the post-change set. If the result is zero, the operation is refused. Account deletion is
supported for administrators and cascades sessions; references in `created_by` become null.

**Rationale**: A plain count-then-update check can race two administrators demoting each other. Row
locks serialize the decision. Supporting delete makes the "delete the last admin" acceptance scenario
meaningful rather than relying on the absence of an endpoint.

**Alternatives considered**: Application check without locks (race); a database trigger (harder to
test and to message well).

## D11. House-number normalization

**Decision**: A single domain function implements the constitution plus leading-zero folding:
trim the value, collapse every run of hyphens (with any surrounding spaces) to one hyphen, trim again,
then drop leading zeros from each all-numeric hyphen segment (`43-06` → `43-6`, `043-06` → `43-6`).
The canonical string is stored in `canonical_house_number` with a database `UNIQUE` constraint; the
current implementation keeps `raw_house_number` equal to the canonical value (migration `0013`).
Empty, whitespace-only, and hyphen-only canonical values are rejected before insert.

**Rationale**: Matches Principle II and the spec examples (`43 -- 6` → `43-6`, `44--6` → `44-6`) and
keeps one implementation used by both the domain service and tests. Folding leading zeros prevents
`43-06` and `43-6` from becoming two records for the same house. The database constraint is the final
guard against races.

**Alternatives considered**: Normalizing in the database only (harder to reuse and test); keeping
leading zeros distinct (rejected 2026-12-02 because the office treats them as the same house); merging
letter variants such as `41A` and `41` (still outside the rule and would need a separate decision).

## D12. Natural ordering

**Decision**: On write, compute and store `house_number_sort_key`:
`A` + 12-digit zero-padded base for numeric bases, otherwise `B` + lowercased base; then
`-` + 6-digit zero-padded first numeric sub-segment (`000000` when absent) or `Z` + lowercased
sub-segment; then the canonical value as a tiebreaker. Index the column. Lists order by this key.

**Rationale**: One indexed `ORDER BY` gives correct numeric ordering for `40`, `41`, `41-1`, ...,
`43-6`, `44`, `44-6` without database-side parsing. Non-numeric bases sort after numeric ones
deterministically.

**Alternatives considered**: SQL expression ordering (`split_part`, casts) — slower and unindexable;
natural-sort collations — database-specific and not guaranteed available.

## D13. Customer identity exposure in this phase

**Decision**: Implement `backend/app/services/customers.py` with create/update operations that enforce
normalization, the unique constraint, duplicate reporting (existing id and display name), and sort-key
maintenance. No customer HTTP routes are added; Phase 3 builds them on this service. Identity
acceptance (SC-005, SC-006, SC-013) is proven through integration tests against the service and a
generated 8,000-record dataset.

**Rationale**: Keeps the phase boundary from the project plan while ensuring Phase 3 cannot bypass the
rules. Creating a temporary HTTP API would add a surface that then changes in Phase 3.

**Alternatives considered**: Adding partial customer endpoints now (scope creep, twice-built API);
rules only in the Phase 3 endpoint (risks drift).

## D14. Status and probe retirement

**Decision**: `GET /api/status` requires any authenticated session. `/healthz` and `/readyz` stay
unauthenticated but return only liveness/readiness and version, because Compose healthchecks need them.
The probe router, probe model, probe tests, and the frontend probe panel are deleted. Migration 0002
drops `system_probe`. Migration downgrade recreates the table empty and drops the new tables (data loss
is documented).

**Rationale**: Closes the temporary Phase 1 exception with the smallest surviving diagnostic surface.
Healthchecks are infrastructure, not business, and expose no customer data.

**Alternatives considered**: Authenticating health endpoints (breaks container healthchecks); keeping
probe behind admin auth (no remaining purpose, keeps an unused write path).

## D15. Error envelope

**Decision**: All auth/permission/user errors use a consistent JSON body:
`{"detail": "<human message>", "code": "<machine code>", "context": { ... }}`. Status codes:
401 unauthenticated or invalid credentials, 403 forbidden or password-change-required, 409 conflicts
(duplicate house number), 422 validation, 423 locked (account lockout). Validation errors keep the
framework's standard field list inside `context`.

**Rationale**: The frontend needs stable codes to decide between sign-in, lockout messaging, and
permission messaging; a human message alone is brittle.

**Alternatives considered**: Plain `{"detail": ...}` (cannot distinguish lockout from bad password
without string matching).

## D16. Testing strategy

**Decision**: Unit tests for normalization, sort keys, permission normalization, password hashing, and
session time math. Contract tests for the auth and user endpoints. Postgres-backed integration tests
for uniqueness races, session revocation, lockout, last-admin locking, and the 8,000-record dataset.
Acceptance tests run the Compose stack for sign-in, cross-user permission checks, probe retirement, and
the 0001 → 0002 upgrade with a pre-existing probe row. Frontend Vitest covers the login form, the
protected-route guard, and the users page.

**Rationale**: The phase's risks are authorization and data identity, which only a real database and a
real stack can prove. Mocks would hide the unique constraint and lock behaviour that the requirements
depend on.

**Alternatives considered**: Mock-only tests (cannot prove the database constraint or session
revocation); browser E2E for everything (slow; Vitest plus HTTP acceptance is enough here).
