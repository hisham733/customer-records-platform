# Quickstart & Acceptance Guide: Users, Permissions & House-Number Identity

**Feature**: `002-users-permissions-house-numbers` | **Date**: 2026-11-23

This guide upgrades the Phase 1 stack and proves the phase end-to-end. It is a run/validation guide;
field definitions live in [`data-model.md`](data-model.md) and API shapes in [`contracts/`](contracts/).

## Prerequisites

- Phase 1 stack present and its tests passing (or at least the Compose images built).
- Docker Desktop running on the reference Windows host.
- A current backup of the Phase 1 data (required: the upgrade drops the diagnostic probe table).

## 1. Configure and upgrade

Add to `.env`:

```dotenv
INITIAL_ADMIN_USERNAME=admin
INITIAL_ADMIN_FULL_NAME=Office Administrator
INITIAL_ADMIN_PASSWORD=replace-with-a-one-time-password
SESSION_IDLE_MINUTES=30
SESSION_MAX_HOURS=12
PASSWORD_MIN_LENGTH=12
LOCKOUT_THRESHOLD=5
LOCKOUT_MINUTES=15
APP_VERSION=0.2.0
```

Then:

```powershell
.\scripts\backup.ps1 -Label "pre-phase2-upgrade"
.\scripts\start.ps1
```

Expected: migrations `0002` and `0003` apply, the bootstrap administrator is created with a forced
password change, and all parts become healthy. `system_probe` no longer exists.

## 2. Confirm the probe is gone (SC-009)

```powershell
curl.exe -k https://<SITE_ADDRESS>/api/probe/latest     # expect 404
docker compose exec -T db psql -U records -d records -c "\dt"   # no system_probe
```

Expected: 404 for every probe path; the table is absent.

## 3. Forced first password change (FR-013)

1. Open `https://<SITE_ADDRESS>/login` and sign in with the bootstrap credentials.
2. Expect the forced-change screen; no other page is reachable.
3. Set a new password of at least 12 characters.

Expected: the new password works, the one-time password stops working, and `GET /api/auth/me` reports
`must_change_password: false`.

## 4. Create accounts and grant permissions (SC-001, SC-014)

As the administrator, open the Users page (or call the API):

- Create `staff.viewer` with `customers.view` only.
- Create `staff.editor` with `customers.edit` only; confirm the response includes
  `customers.view` automatically.
- Create `staff.excel` with `excel.import` only; confirm no view flag is added.

Expected: `staff.editor` effective permissions are `customers.edit`, `customers.view`; account creation
takes under 2 minutes per user. New accounts must change their password at first sign-in, so set one
before the permission checks in step 5.

## 5. Prove backend enforcement (SC-002, SC-003, SC-014)

Sign in as `staff.viewer` in a separate browser profile:

| Request | Expected |
|---|---|
| `GET /api/status` | 200 |
| `GET /api/users` | 403 `forbidden`, `context.missing_permission` names account management |
| `PATCH /api/users/{any}` | 403, no change |
| `GET /api/auth/me` | 200 |
| No cookie at all on any protected endpoint | 401 `not_authenticated` |

Expected: 100% of refusals name the missing permission and no state changes on refused writes.

## 6. Permission change without sign-out (SC-004)

While `staff.viewer` is signed in, the administrator adds `customers.create`. Without signing out,
`staff.viewer` performs a create-authorized request on the next action (Phase 3 endpoint) or re-reads
`GET /api/auth/me` and sees the new grant. Expected: effective within 5 seconds.

## 7. Lockout drill (SC-010)

1. Enter five wrong passwords for a test account.
2. Try the correct password: expect 423 `account_locked` with `locked_until`.
3. Wait for the lockout to expire (or shorten `LOCKOUT_MINUTES` in a test environment).
4. Sign in successfully.

Expected: lockout triggers exactly on the fifth failure and recovers after expiry.

## 8. Session revocation drill (SC-011)

- Sign in as a test user in two browser profiles.
- As administrator, reset that user's password: both sessions stop working within 5 seconds.
- Sign in once, change the password yourself: the current session continues, any other session ends.
- Deactivate the user: the remaining session stops working.

## 9. Last-administrator drill (SC-007)

With exactly one active administrator, attempt to deactivate, demote, and delete that account.

Expected: all three return 409 `last_admin` and the administrator remains active and usable.

## 10. House-number identity (SC-005, SC-006, SC-013)

Customer HTTP routes are Phase 3; prove the rules with the domain tests:

```powershell
docker compose run --rm --no-deps -e TEST_DATABASE_URL=postgresql+psycopg://records:<password>@db:5432/records `
  backend python -m pytest tests/unit/test_house_number.py tests/integration/test_customer_identity.py -q
```

Expected: the normalization table passes (`43 -- 6`, `43-6`, `43 - 6` → one identity; `44--6` →
`44-6`; `43-06` and `043-06` → `43-6`); letters are rejected; duplicates are refused only within the
same block; the same house in a different block is accepted; order is block first, then `40, 41,
41-1, ..., 43-6, 44, 44-6`.

Scale check:

```powershell
docker compose run --rm --no-deps -e TEST_DATABASE_URL=... backend python -m pytest tests/integration/test_scale_8000.py -q
```

Expected: 8,000 generated records, zero unreported (block, house) duplicates, and
indexed ordering returned in the correct order.

## 11. Frontend checks

| Flow | Expected |
|---|---|
| Visit `/` with no session | Redirected to `/login` |
| Visit `/users` as a standard user | Refused / redirected, no user list rendered |
| Sign in with a forced-change account | Only the change-password screen is reachable |
| Sign out | Cookie cleared; protected routes redirect |
| Status page | Same parts view as Phase 1, no probe panel |

## 12. Test commands

```powershell
# Backend
docker compose run --rm --no-deps -e TEST_DATABASE_URL=... backend python -m pytest -q
# Frontend
cd frontend; npm run test; npm run lint; npm run build
# Acceptance (stack running)
TEST_DATABASE_URL=... pytest tests/acceptance -q
```

## 13. Handover evidence

Record in `docs/RUNBOOK.md` section 12: upgrade date, bootstrap administrator changed, account list
reviewed, permission matrix spot-checked, last-admin drill date, session-revocation drill date, and
results for SC-001 through SC-014.
