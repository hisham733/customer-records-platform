# Part 1 — Sign-in & First Use

> **Audience:** a developer who has just joined the Customer Records project.
> **Purpose:** teach how authentication actually works today, by tracing the real code.
> **Scope:** everything between opening the application and reaching the dashboard, plus the
> supporting database, configuration, tests and deployment pieces that make it work.
>
> **Status of this document:** investigation only. No application code, configuration, database
> record or deployment was modified while producing it.

---

## A. Introduction

### What this part of the system does

The Customer Records platform stores customer records and their scanned documents for an office.
Before anyone can see a customer name, a document, a report or the status page, the system must know
**who** is making the request and **what** they are allowed to do. "Part 1 — Sign-in & First Use"
covers that front door:

- the login screen;
- checking a username and password;
- creating and validating a server-side session;
- the session cookie;
- locking an account after repeated failures;
- forcing a first-time password change;
- logging out;
- the middleware that rejects unsafe cross-site requests;
- the role/permission checks applied after sign-in;
- how the browser/PWA behaves on refresh, offline, and across tabs.

### Why authentication is important here

Customer records and scanned documents are sensitive personal data. The application is deployed on a
private office LAN (or through a private tunnel), not on the public internet, but that does **not** make
authentication optional. Every action is accountable: the audit log records who signed in, who failed,
who changed a password, etc. Without authentication there is no way to enforce least-privilege access,
and a single shared PC could expose every customer record to anyone who walks past it.

### Which users interact with it

- **Office staff (`role = "user"`)** — sign in with an account an administrator created, then work with
  customers, documents and exports according to granted permissions.
- **Administrators (`role = "admin"`)** — sign in the same way, but hold every permission implicitly and
  can manage users, settings, backups, audit and data quality.
- **The first administrator** — created by a bootstrap command on first start, must change the one-time
  password before doing anything else.
- **Health checks / automation** — hit `/healthz`, `/readyz` and public file links without a session.

### What happens from opening the application to reaching the dashboard

1. The browser loads the static frontend (React SPA) and the service worker.
2. React starts `AuthProvider`, which asks `GET /api/auth/me`. The browser automatically attaches the
   `records_session` cookie if it has one.
3. If `/me` returns a user, the app considers the person signed in.
4. If `/me` returns `401`, the app shows the login page (`/login`).
5. On submit, the login page calls `POST /api/auth/login`.
6. On success the backend inserts a row in the `sessions` table, sets an `HttpOnly` cookie, and returns
   the public user object.
7. The frontend stores that user in memory and routes to `/` (or `/change-password` when the account is
   marked `must_change_password`).
8. Every protected route is wrapped in `ProtectedRoute`; every protected API endpoint depends on a
   FastAPI dependency that validates the cookie against the database and checks permissions.

### Main components involved

| Layer | Component | Responsibility |
|---|---|---|
| Browser | React SPA (`frontend/`) | Login form, auth context, route guards, error messages |
| Browser | Service worker (PWA) | Cache the app shell; never cache API responses |
| Edge | Caddy | TLS termination and reverse proxy (`/api/*` → backend) |
| API | FastAPI (`backend/app/`) | Login/logout/me/change-password endpoints |
| Auth service | `backend/app/auth/` | Password hashing, authentication, sessions, CSRF, dependencies |
| Database | PostgreSQL | `users`, `sessions`, `audit_events` tables |
| Middleware | Starlette middleware | Origin check for unsafe methods; restore maintenance gate |

---

## B. Architecture overview

```mermaid
flowchart LR
    subgraph Device["Browser / installed PWA"]
        UI["React SPA<br/>LoginPage · AuthProvider · ProtectedRoute"]
        SW["Service worker<br/>caches app shell only"]
        CK["Cookie jar<br/>records_session (HttpOnly)"]
    end

    subgraph Edge["Docker network"]
        CADDY["Caddy<br/>TLS (local CA) + reverse proxy"]
        FE["nginx<br/>static SPA files"]
        API["FastAPI backend<br/>app.main:app"]
    end

    subgraph Auth["Backend auth layer"]
        MW["CsrfOriginMiddleware<br/>Origin/Referer check"]
        DEP["Dependencies<br/>get_current_user · require_permission"]
        AUTH["authenticate_user<br/>Argon2 verify · lockout"]
        SESS["sessions service<br/>create · validate · revoke"]
        BOOT["bootstrap<br/>first administrator"]
    end

    subgraph DB["PostgreSQL"]
        U[("users")]
        S[("sessions")]
        A[("audit_events")]
    end

    UI -->|"GET /api/auth/me<br/>POST /api/auth/login"| CADDY
    CADDY -->|"/api/*"| MW
    CADDY -->|"everything else"| FE
    MW --> API
    API --> AUTH
    API --> SESS
    AUTH --> U
    SESS --> S
    API --> A
    UI --> CK
    SW -. "offline shell" .-> UI
    BOOT --> U
```

### Component responsibilities

- **Browser / PWA.** Runs the React app. It never stores the session token in JavaScript; the browser
  keeps it in an `HttpOnly` cookie it cannot read. The app only knows the *current user object* returned
  by the API.
- **Service worker.** Built by `vite-plugin-pwa`. It caches static assets (JS/CSS/HTML/icons) so the
  shell opens offline. `/api/*` and `/f/*` are explicitly `NetworkOnly`, so authentication is **never**
  served from cache.
- **Caddy.** Terminates TLS with a locally issued certificate and routes `/api/*`, `/f/*`, `/healthz`,
  `/readyz` to the backend, everything else to the frontend nginx container.
- **FastAPI backend.** Owns all authentication logic. It is the only component that can read the
  database.
- **Authentication service.** Split into small modules: `passwords.py` (Argon2), `authentication.py`
  (account lookup, lockout, timing equalisation), `sessions.py` (token creation/validation/revocation),
  `dependencies.py` (FastAPI guards), `csrf.py` (origin check), `bootstrap.py` (first admin).
- **Database.** Stores one row per user, one row per live session (token hash only), and append-only
  audit events.
- **Authorization middleware (dependencies).** FastAPI dependency functions run before the endpoint
  body; they turn a cookie into a `User`, reject unauthenticated requests, enforce the forced password
  change, and check role/permission.
- **Session storage.** A database table, not a signed cookie; this is what makes immediate revocation
  possible.

---

## C. Project file map

Only files that exist in this repository are listed.

### Backend — authentication core

| File path | Responsibility | Important functions/classes |
|---|---|---|
| `backend/app/api/auth.py` | HTTP endpoints for login, logout, `/me`, change password | `login`, `logout`, `me`, `change_password` |
| `backend/app/auth/authentication.py` | Find the user, check lockout/active state, verify password, increment failures | `authenticate_user`, `_dummy_hash` |
| `backend/app/auth/passwords.py` | Argon2 hashing, verification, rehash check, minimum length | `PasswordHasher(...)`, `hash_password`, `verify_password`, `needs_rehash`, `validate_password_length` |
| `backend/app/auth/sessions.py` | Create/validate/revoke server-side sessions; token hashing; idle/absolute expiry | `create_session`, `validate_session`, `revoke_session`, `revoke_user_sessions`, `is_session_valid`, `hash_token` |
| `backend/app/auth/dependencies.py` | FastAPI guards that resolve the cookie into a user and enforce role/permission | `get_current_user`, `require_authenticated`, `require_password_changed`, `require_permission`, `require_admin`, `require_admin_permission`, `require_permissions` |
| `backend/app/auth/csrf.py` | Middleware rejecting unsafe requests with a foreign Origin/Referer | `CsrfOriginMiddleware.dispatch` |
| `backend/app/auth/bootstrap.py` | Create the first administrator once, with forced password change | `ensure_initial_admin`, `BootstrapError` |
| `backend/app/schemas/auth.py` | Request/response models; public user projection | `LoginRequest`, `ChangePasswordRequest`, `UserPublic`, `user_to_public` |
| `backend/app/schemas/errors.py` | Typed application errors and error codes | `InvalidCredentials`, `NotAuthenticated`, `Forbidden`, `PasswordChangeRequired`, `ValidationFailure`, `AccountLocked` |
| `backend/app/services/permissions.py` | Permission catalogue, normalisation, admin bypass | `ALL_PERMISSIONS`, `normalize_permissions`, `has_permission`, `VIEW_GRANTS` |
| `backend/app/services/usernames.py` | Username format rules | `validate_username`, `USERNAME_PATTERN` |
| `backend/app/services/users.py` | Admin user management; reset password; revoke on deactivate | `create_user`, `update_user`, `reset_password`, `delete_user` |
| `backend/app/services/audit.py` | Append-only audit events; login success/failure | `record`, `record_login`, `source_from_request` |
| `backend/app/config.py` | Environment-driven settings (session, lockout, cookie, bootstrap) | `Settings`, `get_settings` |
| `backend/app/database.py` | SQLAlchemy engine/session factory | `get_engine`, `get_session_factory`, `get_session` |
| `backend/app/main.py` | FastAPI app, middleware, exception handlers, router registration | `create_app`, `RestoreGateMiddleware` |
| `backend/app/logging_config.py` | JSON logs and redaction of public file tokens | `SensitiveLogFilter`, `JsonFormatter`, `configure_logging` |
| `backend/app/preflight.py` | Storage preflight run before the API starts | `main` |

### Backend — models, migrations, entrypoint

| File path | Responsibility | Important functions/classes |
|---|---|---|
| `backend/app/models/user.py` | `users` table mapping and constraints | `User`, `permission_list` |
| `backend/app/models/session.py` | `sessions` table mapping | `UserSession` |
| `backend/app/models/audit_event.py` | `audit_events` table mapping | `AuditEvent` |
| `backend/alembic/versions/0002_users_sessions_customers.py` | Creates `users`, `sessions`, `customers` | `upgrade`, `downgrade` |
| `backend/alembic/versions/0008_app_settings_audit.py` | Adds `audit_events` and app settings | `upgrade`, `downgrade` |
| `backend/alembic/versions/0011_audit_actor_null.py` | Lets audit rows keep history when a user is deleted | `upgrade` |
| `backend/entrypoint.sh` | Preflight → migrations → bootstrap admin → uvicorn | shell |
| `backend/app/api/users.py` | Admin endpoints for accounts, reset password | `list_users`, `create_user`, `update_user`, `delete_user`, `reset_password` |
| `backend/app/api/health.py` | Public liveness/readiness | `healthz`, `readyz` |
| `backend/app/api/status.py` | Protected system status | `get_status` |

### Frontend

| File path | Responsibility | Important functions/classes |
|---|---|---|
| `frontend/src/pages/LoginPage.tsx` | Sign-in form, validation, error display, redirect | `LoginPage`, `handleSubmit` |
| `frontend/src/pages/ChangePasswordPage.tsx` | Forced/voluntary password change | `ChangePasswordPage`, `handleSubmit` |
| `frontend/src/lib/auth.tsx` | Auth context: user, loading, login, logout, refresh; `useCan` | `AuthProvider`, `useAuth`, `useCan`, `refresh`, `login`, `logout` |
| `frontend/src/lib/api.ts` | Fetch wrapper, cookie credentials, typed API calls, `ApiError` | `apiRequest`, `fetchMe`, `login`, `logout`, `changePassword`, `ApiError` |
| `frontend/src/lib/errorMessages.ts` | Maps error codes to Arabic user messages | `errorMessage` |
| `frontend/src/components/ProtectedRoute.tsx` | Client-side route guard; forced password change; admin-only | `ProtectedRoute` |
| `frontend/src/App.tsx` | Route table and providers | `App` |
| `frontend/src/main.tsx` | React root | `createRoot` |
| `frontend/src/components/AppShell.tsx` | Authenticated layout | `AppShell` |
| `frontend/src/components/MoreSheet.tsx` | Mobile menu including sign-out | `MoreSheet.signOut` |
| `frontend/src/components/Sidebar.tsx`, `MorePage.tsx` | Desktop sign-out | `logout` wiring |
| `frontend/src/components/PwaUpdateBanner.tsx` | Prompts reload when a new service worker takes over | `PwaUpdateBanner` |
| `frontend/vite.config.ts` | PWA/service-worker config (auto update, NetworkOnly for API) | `VitePWA`, `workbox` |
| `frontend/nginx.conf` | Static hosting, cache headers, SPA fallback, security headers | nginx config |
| `frontend/index.html` | RTL Arabic shell, manifest link, theme bootstrap | HTML |
| `frontend/package.json` | Scripts and dependencies | `build`, `test`, `test:e2e` |

### Configuration / deployment

| File path | Responsibility | Important functions/classes |
|---|---|---|
| `docker-compose.yml` | Services `db`, `preflight`, `backend`, `frontend`, `caddy`; auth env defaults | service definitions |
| `Caddyfile` | TLS with local CA; routes `/api/*` to backend | site blocks |
| `.env.example` | Documented environment variables (no real secrets) | — |
| `docs/DEVICE-TRUST.md` | Why devices must trust the local root CA (needed for Secure cookies/camera) | — |
| `docs/RUNBOOK.md` §13 | Operationally documented auth behaviour | — |
| `specs/002-users-permissions-house-numbers/contracts/http-auth.md` | The intended auth HTTP contract | — |
| `specs/002-users-permissions-house-numbers/research.md` | Design decisions D1–D9 | — |

### Tests

| File path | Responsibility |
|---|---|
| `backend/tests/conftest.py` | DB fixtures, truncation, `login`, `make_user`, `admin` |
| `backend/tests/contract/test_auth_api.py` | HTTP contract for login/logout/me/change-password/lockout/origin |
| `backend/tests/integration/test_forced_password_change.py` | Forced-change enforcement across endpoints |
| `backend/tests/integration/test_session_revocation.py` | Deactivation, admin reset, self-change session rules |
| `backend/tests/integration/test_permission_enforcement.py` | Permission changes apply on the next request |
| `backend/tests/integration/test_last_admin.py` | Last active administrator cannot be removed |
| `backend/tests/contract/test_status_auth.py` | Protected status; public health |
| `backend/tests/contract/test_users_api.py` | Admin account management and reset |
| `backend/tests/unit/test_passwords.py` | Argon2 hashing/verification/length |
| `backend/tests/unit/test_session_expiry.py` | Idle and absolute expiry maths |
| `backend/tests/unit/test_permission_normalization.py` | Permission catalogue and admin bypass |
| `backend/tests/unit/test_log_redaction.py` | Login never logs passwords/hashes/tokens |
| `backend/tests/unit/test_access_log_redaction.py` | Public file tokens redacted from access logs |
| `backend/tests/integration/test_migrations.py` | Head schema includes users/sessions/audit |
| `frontend/tests/LoginPage.test.tsx` | Login messages, lockout message, forced-change redirect |
| `frontend/tests/ProtectedRoute.test.tsx` | Unauthenticated, forced-change, admin-only guards |
| `frontend/tests/AppShell.test.tsx` | Mobile navigation and sign-out entry |
| `frontend/tests/UsersPage.test.tsx` | User administration screen rendering |
| `frontend/tests/MoreSheet.test.tsx` | Mobile "More" menu contents |
| `tests/acceptance/test_auth_permissions.py` | Live-stack sign-in, lockout, permissions (requires Compose) |
| `tests/acceptance/test_offline_operation.py` | Live-stack session works without internet (requires Compose) |

---

## D. Login flow — step by step

This traces one real submit from the browser to the database and back.
Files and functions are named; short excerpts are copied from the repository.

### 1. The browser submits the form

`frontend/src/pages/LoginPage.tsx` renders two inputs and a submit button. The form is a normal HTML
form with `required` on both fields, `autoComplete="username"` and `autoComplete="current-password"` so
password managers work on desktop and mobile.

```tsx
async function handleSubmit(event: FormEvent) {
  event.preventDefault()
  setBusy(true)
  setMessage(null)
  try {
    const next = await login(username, password)
    navigate(next.must_change_password ? '/change-password' : destination, { replace: true })
  } catch (error) {
    setMessage(errorMessage(error, 'تعذر تسجيل الدخول. تحقق من الاتصال وحاول مرة أخرى.'))
  } finally {
    setBusy(false)
  }
}
```

`login` comes from the auth context (`frontend/src/lib/auth.tsx`), which calls the API and stores the
returned user in React state:

```tsx
const login = useCallback(async (username: string, password: string) => {
  const next = await api.login(username, password)
  setUser(next)
  return next
}, [])
```

`api.login` (`frontend/src/lib/api.ts`) posts JSON to `/api/auth/login` with
`credentials: 'same-origin'`, so the browser sends and receives cookies for this origin.

```ts
export async function login(username: string, password: string): Promise<User> {
  const body = await apiRequest<{ user: User }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })
  return body.user
}
```

### 2. Which API endpoint receives the request

Caddy forwards `/api/*` to `backend:8000` (`Caddyfile`). FastAPI dispatches to
`backend/app/api/auth.py::login`, mounted under the `/api/auth` prefix.

### 3. How the backend validates the input

Before the function body runs, middleware and Pydantic validation happen:

1. **Origin check** — `backend/app/auth/csrf.py::CsrfOriginMiddleware.dispatch` runs for every
   `POST/PUT/PATCH/DELETE`. If the browser sent an `Origin` (or `Referer`) header and its hostname is not
   the request host, `settings.site_address`, or `settings.site_ip`, it returns `403 origin_mismatch`
   before touching the login logic. Requests with **no** Origin/Referer (CLI, health checks, tests) are
   allowed.
2. **Shape validation** — `LoginRequest` (`backend/app/schemas/auth.py`) requires `username` length 1–50
   and `password` length 1–256. A missing/oversized field produces the standard `422 validation_error`
   envelope (`backend/app/main.py::validation_error_handler`).

```python
class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=50)
    password: str = Field(min_length=1, max_length=256)
```

### 4. How the password is verified

`backend/app/auth/authentication.py::authenticate_user`:

```python
cleaned = (username or "").strip().lower()

user = db.execute(
    select(User).where(func.lower(User.username) == cleaned)
).scalar_one_or_none()

if user is None:
    verify_password(_dummy_hash(), password)   # timing equalisation
    raise InvalidCredentials("Invalid username or password")
```

- The username is trimmed and lower-cased. The database compares `lower(username)`; a unique functional
  index (`ux_users_username_lower`) makes this fast and prevents case-only duplicate accounts.
- If no user exists, the code still performs an Argon2 verification against a cached dummy hash. This
  makes an unknown-username attempt cost roughly the same as a wrong-password attempt, reducing a simple
  timing oracle that would reveal whether a username exists.
- For an existing user, `verify_password` (`backend/app/auth/passwords.py`) uses Argon2id:

```python
def verify_password(password_hash: str, password: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False
```

### 5. How failed attempts are counted

Still in `authenticate_user`, after the account is found and not locked/disabled:

```python
if not verify_password(user.password_hash, password):
    user.failed_login_count += 1
    if user.failed_login_count >= settings.lockout_threshold:
        user.locked_until = now + timedelta(minutes=settings.lockout_minutes)
    db.commit()
    raise InvalidCredentials("Invalid username or password")
```

The counter and the lock timestamp live on the `users` row. Defaults: threshold **5**, lockout
**15 minutes** (`backend/app/config.py`; Compose defaults `LOCKOUT_THRESHOLD=5`, `LOCKOUT_MINUTES=15`).
A **successful** sign-in resets both `failed_login_count` and `locked_until` to zero/null.

### 6. How lockout works

At the top of `authenticate_user`:

```python
now = datetime.now(UTC)
if user.locked_until is not None:
    if user.locked_until > now:
        verify_password(user.password_hash, password)   # keep timing similar
        raise InvalidCredentials("Invalid username or password")
    user.locked_until = None
    user.failed_login_count = 0
```

- While locked, **even the correct password is refused**.
- When the lock time passes, the next attempt clears the lock and counter in memory and proceeds.
- In the current implementation a locked attempt raises `InvalidCredentials`, so the HTTP response is
  `401 invalid_credentials`, not `423 account_locked`. (`AccountLocked` exists in
  `backend/app/schemas/errors.py`, and the frontend has an `account_locked` message, but nothing raises
  that error — see §K.)
- **Note:** lockout is per account, not per IP. A known username can be deliberately locked by an
  attacker for 15 minutes. This is a deliberate trade-off documented in
  `specs/002-users-permissions-house-numbers/research.md` (D8).

Inactive accounts follow the same generic path:

```python
if not user.is_active:
    verify_password(user.password_hash, password)
    raise InvalidCredentials("Invalid username or password")
```

### 7. How a successful login creates a session

Back in `backend/app/api/auth.py::login`, after `authenticate_user` returns:

```python
token, _session = create_session(db, user, settings)
```

`backend/app/auth/sessions.py::create_session` generates a 256-bit URL-safe random token, hashes it with
SHA-256, and inserts a row:

```python
raw_token = secrets.token_urlsafe(32)
now = datetime.now(UTC)
session = UserSession(
    user_id=user.id,
    token_hash=hash_token(raw_token),
    created_at=now,
    last_seen_at=now,
    expires_at=now + timedelta(hours=settings.session_max_hours),
)
db.add(session)
db.commit()
```

The raw token is returned to the caller only for the cookie; the database stores **only** the SHA-256
hash. A database copy therefore cannot be replayed as a valid cookie.

### 8. How the session is stored

- **Server side:** one `sessions` row per login: `id`, `user_id`, `token_hash` (unique), `created_at`,
  `last_seen_at`, `expires_at`.
- **Browser side:** the raw token stays in the `records_session` cookie.

### 9. How the browser receives its authentication cookie

`backend/app/api/auth.py::login` sets the cookie on the response:

```python
response.set_cookie(
    key=settings.session_cookie_name,       # records_session
    value=token,
    max_age=settings.session_max_hours * 3600,  # 12 hours by default
    httponly=True,
    secure=settings.cookie_secure,          # true in deployment
    samesite="lax",
    path="/",
)
return {"user": user_to_public(user).model_dump(mode="json")}
```

Because `apiRequest` uses `credentials: 'same-origin'`, the browser accepts and later sends the cookie
automatically. JavaScript cannot read it (`HttpOnly`).

### 10. How the frontend determines the user is authenticated

There are two moments:

- **After login:** the response body contains the user; `AuthProvider.login` stores it in React state.
- **After a reload:** `AuthProvider` calls `GET /api/auth/me` (`frontend/src/lib/auth.tsx`):

```tsx
useEffect(() => {
  api.fetchMe()
    .then((next) => { if (active) setUser(next) })
    .catch(() => { if (active) setUser(null) })
    .finally(() => { if (active) setLoading(false) })
}, [])
```

`GET /api/auth/me` is protected by `get_current_user`, which reads the cookie, validates it against the
database, and returns the public user object. While `loading` is true, `ProtectedRoute` shows
"جارٍ التحقق من جلستك..." rather than flashing the login page.

### 11. How the user is redirected

- On success, `LoginPage` navigates to `destination` (the route the user originally tried, stored in
  `location.state.from`) or `/`.
- If the account has `must_change_password = true`, it navigates to `/change-password` instead.
- `ProtectedRoute` is the client-side guard for every authenticated route. If no user is in memory it
  redirects to `/login` and remembers the attempted path; if `adminOnly` and the role is not `admin`, it
  redirects to `/`.
- The backend independently enforces the same rules; client-side routing is convenience, not security.

### 12. What happens if a password change is required

The bootstrap administrator and every account created/reset by an administrator start with
`must_change_password = true`.

- Login still succeeds and the session is created; `/api/auth/me` is allowed so the UI can see the flag.
- Every other protected endpoint uses a dependency that starts with `require_password_changed`, which
  raises `403 password_change_required`. The error context lists the three allowed actions:
  `GET /api/auth/me`, `POST /api/auth/logout`, `POST /api/auth/change-password`.
- `ChangePasswordPage` collects current password, new password and confirmation, checks the two new
  values match on the client, and posts `POST /api/auth/change-password`.
- The backend verifies the current password, enforces the minimum length (default 12) and that the new
  password differs from the old, updates the Argon2 hash, clears `must_change_password`, sets
  `password_changed_at`, resets lockout counters, writes an audit event, commits, then revokes every
  session **except the current one**:

```python
keep_session_id = getattr(request.state, "session_id", None)
revoke_user_sessions(db, user.id, keep_session_id=keep_session_id)
```

- The frontend calls `refresh()` then navigates to `/customers`.

---

## E. Security architecture

### E.1 Classification table

| Mechanism | Classification | Evidence |
|---|---|---|
| Argon2id password hashing | **Implemented and verified** | `passwords.py`; `tests/unit/test_passwords.py` asserts the `$argon2id$` prefix and correct/wrong verification |
| Password verification | **Implemented and verified** | `verify_password`; contract tests for wrong password |
| Server-side session with hashed token | **Implemented and verified** | `sessions.py`; `test_login_me_and_logout`; DB column `token_hash` (SHA-256, 64 hex) |
| Cookie `HttpOnly` | **Implemented and verified** | `set_cookie(httponly=True)`; browser tests via TestClient cookie jar |
| Cookie `Secure` | **Implemented and verified (config-driven)** | `cookie_secure` default `True`; Compose default `COOKIE_SECURE=true`; tests set `false` to use plain HTTP TestClient |
| Cookie `SameSite=Lax` | **Implemented and verified** | hard-coded `samesite="lax"` |
| CSRF **token** (double-submit/synchroniser) | **Not implemented** | no token issuance/validation in the codebase |
| CSRF **origin check** | **Implemented and verified** | `csrf.py`; `test_origin_mismatch_is_rejected` |
| Login rate limiting (per IP / global) | **Not implemented** | no limiter library or middleware |
| Account lockout | **Implemented and verified, with a contract mismatch** | counters in `users`; `test_five_failures_lock_the_account` expects and gets `401`, while the contract/acceptance test expects `423 account_locked` |
| Session idle expiry | **Implemented and verified** | `is_session_valid`; 4 unit tests |
| Session absolute expiry | **Implemented and verified** | `expires_at`; unit test |
| Logout invalidation | **Implemented and verified** | `revoke_session`; `test_login_me_and_logout` |
| Authentication vs authorization separation | **Implemented and verified** | `get_current_user` vs `require_permission`/`require_admin` |
| Forced password change enforcement | **Implemented and verified** | `require_password_changed`; two integration test files |
| Brute-force resistance beyond lockout | **Partially implemented** | per-account lockout + dummy-hash timing equalisation; no distributed/IP throttle |
| Sensitive information handling | **Implemented and verified** | generic `invalid_credentials`; token hashes only; `test_login_never_logs_secrets`; log redaction |
| Argon2 rehash on login when parameters change | **Not implemented (despite design note)** | `needs_rehash` exists and is tested, but no login path calls it; research D3 says "Re-hash on login" |
| Session-row cleanup for never-presented expired sessions | **Not implemented** | expired rows are deleted only when presented to `validate_session`; no periodic sweeper |

### E.2 Why each mechanism exists

**Argon2id.** Argon2id is memory-hard and is the current recommendation for password storage. The
parameters in `backend/app/auth/passwords.py` are:

```python
_hasher = PasswordHasher(
    time_cost=2,
    memory_cost=19456,   # KiB ≈ 19 MiB
    parallelism=1,
    hash_len=32,
    salt_len=16,
)
```

`argon2-cffi` defaults to the Argon2**id** variant when no `type` is given. A per-password random salt is
generated automatically. Hashing is deliberately expensive, so stealing the database does not make
offline cracking cheap. The unit test proves the stored value is not the password and starts with
`$argon2id$`.

**Password verification.** Verification is centralised so every caller behaves the same. All expected
failures (`VerifyMismatchError`, `VerificationError`, `InvalidHashError`) return `False` rather than
raising, so a malformed hash cannot crash login.

**Server-side sessions.** The spec requires immediate revocation when an account is deactivated or an
administrator resets a password (FR-012). A database row can be deleted instantly; a signed stateless
token cannot be revoked without a server-side list. Storing only the SHA-256 hash means a read-only
database leak does not hand an attacker a usable cookie.

**Cookie flags.**
- `HttpOnly` stops injected JavaScript from reading the token (XSS token theft).
- `Secure` keeps the cookie off plain HTTP; the deployment is HTTPS via Caddy's local CA. Tests disable
  it only because the in-process TestClient speaks HTTP.
- `SameSite=Lax` stops the cookie being sent on cross-site POSTs; it still allows normal top-level
  navigation into the app.
- `Path=/` makes the cookie valid for the whole app; `Max-Age` equals the absolute session lifetime.

**CSRF origin check.** Even with `SameSite=Lax`, the project adds a second layer: for unsafe methods the
`Origin` (or `Referer`) must match the request host / configured site. This blocks classic cross-site
form posts and cross-site `fetch` calls. Requests without either header are allowed, which is safe for
non-browser clients but is a deliberate exception (see §K). The project chose this over a token because
it is a same-origin LAN app and avoids a token round-trip; see `research.md` D4.

**Login rate limiting / lockout.** The project has **no** per-IP or global rate limiter. It relies on a
per-account counter. This stops password guessing against one account and avoids punishing an office
behind a single NAT address, but it also allows an attacker who knows a username to lock that person
out for 15 minutes (a denial-of-service angle) and allows slow guessing across many usernames without
lockout until each reaches five failures.

**Session expiration.** Two independent limits are enforced server-side because a cookie expiry can be
manipulated or ignored by a client:
- **Idle:** `last_seen_at + session_idle_minutes > now`; default 30 minutes.
- **Absolute:** `expires_at > now`; default 12 hours from creation.

Every authenticated request updates `last_seen_at` and commits, so activity extends the idle window but
never the absolute one. When either limit fails, `validate_session` deletes the row and returns `None`.
The cookie itself also has `Max-Age` = 12 hours, so the browser eventually drops it too.

**Logout invalidation.** `POST /api/auth/logout` looks up the cookie's token hash and deletes that one
session row, then deletes the cookie. It is idempotent: without a valid session it still returns `204`.
This is a true server-side revocation, not just a client-side cookie clear.

**Authentication vs authorization.** Authentication answers "who are you?" (`get_current_user`).
Authorization answers "may you do this?" (`require_permission`, `require_admin`,
`require_admin_permission`, `require_permissions`). Keeping them separate means a new endpoint only has
to declare the permission it needs; it does not re-implement session handling. Administrators bypass
permission checks via `has_permission`, while `require_admin` still checks the role.

**Password change enforcement.** A one-time bootstrap/reset password must not live forever. The flag is
enforced on the server (`require_password_changed`), not only hidden in the UI. The three allowed actions
are deliberately narrow: read your own identity, sign out, and set a new password.

**Sensitive information handling.**
- Unknown username, wrong password, inactive account and locked account all surface as
  `invalid_credentials` (generic).
- Passwords are never logged; `test_login_never_logs_secrets` checks passwords, hashes and the token do
  not appear in captured logs.
- Public file tokens are redacted from access logs (`SensitiveLogFilter`).
- `user_to_public` never exposes `password_hash`.
- Audit events record the attempted username on failure for accountability; this is intentional, but it
  means failed usernames are stored (see §K).

---

## F. Database and data flow

### F.1 Tables used by authentication

**`users`** (`backend/app/models/user.py`, created by migration `0002`):

| Column | Type | Auth relevance |
|---|---|---|
| `id` | UUID PK | Session owner |
| `username` | varchar(50) | Case-insensitive login; unique functional index on `lower(username)` |
| `full_name` | varchar(255) | Display name |
| `password_hash` | text | Argon2id string; never returned by the API |
| `role` | varchar(20) | `admin` or `user` (CHECK constraint) |
| `permissions` | jsonb | Granted flags for standard users; must be an array |
| `is_active` | boolean | Inactive accounts cannot sign in and sessions are revoked |
| `must_change_password` | boolean | Forces the change screen |
| `failed_login_count` | integer | Consecutive failures; CHECK `>= 0` |
| `locked_until` | timestamptz | Lockout end; `NULL` when not locked |
| `password_changed_at` | timestamptz | Last self-service change |
| `created_by`, `updated_by` | UUID FK → users | Accountability (nullable, `SET NULL`) |
| `created_at`, `updated_at` | timestamptz | Timestamps |

**`sessions`** (`backend/app/models/session.py`, migration `0002`):

| Column | Type | Auth relevance |
|---|---|---|
| `id` | UUID PK | Kept when the user changes their own password |
| `user_id` | UUID FK → users `ON DELETE CASCADE` | All sessions of a user |
| `token_hash` | varchar(64), unique, indexed | SHA-256 of the cookie token |
| `created_at` | timestamptz | Absolute lifetime start |
| `last_seen_at` | timestamptz | Idle timeout anchor |
| `expires_at` | timestamptz | Absolute expiry |

**`audit_events`** (`backend/app/models/audit_event.py`, migration `0008`, adjusted by `0011`):

| Column | Auth relevance |
|---|---|
| `actor_user_id` | Who acted (nullable, `SET NULL` on delete) |
| `actor_username`, `actor_full_name` | Kept even if the user row disappears |
| `action` | `auth.login_succeeded`, `auth.login_failed`, `auth.password_changed`, `user.password_reset`, … |
| `metadata` | JSON object, e.g. `{"outcome": "success"}` or `{"reason": "invalid_credentials"}` |
| `source_ip`, `user_agent` | Request source (truncated) |
| `occurred_at` | Timestamp |

### F.2 Entity relationship

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : "has many live sessions"
    USERS ||--o{ AUDIT_EVENTS : "acts in (nullable actor)"
    USERS {
        uuid id PK
        varchar username UK
        text password_hash
        varchar role
        jsonb permissions
        boolean is_active
        boolean must_change_password
        int failed_login_count
        timestamptz locked_until
        timestamptz password_changed_at
    }
    SESSIONS {
        uuid id PK
        uuid user_id FK
        varchar token_hash UK
        timestamptz created_at
        timestamptz last_seen_at
        timestamptz expires_at
    }
    AUDIT_EVENTS {
        uuid id PK
        uuid actor_user_id FK
        varchar action
        jsonb metadata
        varchar source_ip
        timestamptz occurred_at
    }
```

### F.3 How data changes in each case

| Event | `users` changes | `sessions` changes | `audit_events` |
|---|---|---|---|
| Successful sign-in | `failed_login_count = 0`, `locked_until = NULL` | one row inserted (`expires_at = now + 12h`) | `auth.login_succeeded` |
| Wrong password | `failed_login_count += 1`; at threshold `locked_until = now + 15m` | none | `auth.login_failed` with `reason` |
| Attempt while locked | none (counter is not incremented) | none | `auth.login_failed` |
| Self password change | new `password_hash`, `must_change_password = false`, `password_changed_at = now`, counters cleared | all rows except the current session deleted | `auth.password_changed` |
| Admin password reset | new hash, `must_change_password = true`, counters cleared, `password_changed_at = NULL` | all rows for that user deleted | `user.password_reset` |
| Logout | none | current row deleted | — |
| Session validation | none | `last_seen_at = now`, or row deleted if idle/absolute-expired | — |
| Account deactivated | `is_active = false` | all rows for that user deleted | `user.updated` |
| Account deleted | row deleted | cascade-deleted | `user.deleted` (actor kept by `0011`) |

> No real password, password hash, session token or other secret is reproduced in this document.

---

## G. Frontend behaviour

### G.1 The login interface

`frontend/src/pages/LoginPage.tsx` is a two-column responsive screen:

- **Left (always visible):** logo on mobile, an Arabic "دخول آمن" badge, the title "تسجيل الدخول",
  username and password fields, a show/hide password button, "نسيت كلمة المرور؟ تواصل مع مدير النظام.",
  a submit button, and a note that the system is available only inside the office network or through the
  secure link.
- **Right (desktop only):** a navy marketing panel with "سجل رسمي. وصول آمن. قرار أسرع." and a
  "اتصال مشفّر" footer.

Inputs use `autoComplete`, `required`, and the password field `type="password"` (toggleable to `text`).
The form is fully Arabic and RTL (`index.html` sets `dir="rtl"`).

### G.2 Input validation

- **Login:** browser `required` only, plus backend min/max lengths. There is no client-side username
  format check on the login screen (the server accepts any non-empty up-to-50-char username and simply
  fails to find it).
- **Change password:** client checks `newPassword === confirmPassword` and sets `minLength={12}`; the
  backend re-checks length and "must differ from current". Client checks are UX only.

### G.3 Loading state

While the request is in flight, `busy` is true and the button text becomes "جارٍ تسجيل الدخول..."; the
button shows a loading state and further submits are blocked by the disabled/loading button.

### G.4 Invalid credentials

The API returns `401 invalid_credentials`. `errorMessage` maps it to:

> اسم المستخدم أو كلمة المرور غير صحيحة.

It is shown in an `role="alert"` box. Unknown username, wrong password and inactive account all show
this same message, by design.

### G.5 Locked account

The frontend **has** a message for `account_locked`:

> تم إيقاف الحساب مؤقتاً بعد محاولات دخول خاطئة. حاول لاحقاً.

However, the current backend never emits `423 account_locked`; a locked attempt returns
`401 invalid_credentials`. In practice the user therefore sees the generic "wrong username or password"
message, not the lockout message. This is a verified contract inconsistency, not a UI bug in isolation
(see §H and §K).

### G.6 Expired session

When a protected API call returns `401 not_authenticated`, `errorMessage` maps it to:

> انتهت الجلسة. سجّل الدخول من جديد.

The frontend has **no global 401 interceptor**. A page that receives 401 shows that message in its own
error area; it does not automatically navigate to `/login`. The next full reload (or a call to
`AuthProvider.refresh`) sets `user = null`, and `ProtectedRoute` then redirects to `/login`. This is a
usability gap for long-lived open tabs (see §K).

### G.7 Forced password change

`ProtectedRoute` sends any authenticated user with `must_change_password` to `/change-password` unless
the route is the change-password route itself. `ChangePasswordPage` shows an amber note
"عيّن كلمة مرور جديدة قبل استخدام النظام." and warns that other devices will be signed out. After a
successful change it calls `refresh()` and navigates to `/customers`.

### G.8 Mobile layout

The login page uses `min-h-dvh`, stacked layout below the `lg` breakpoint, a large logo, 44–48px touch
targets, and `autoComplete` hints so phone keyboards/password managers behave. `ChangePasswordPage` uses
`safe-top`/`safe-bottom` and a centred card. The app shell switches to a bottom navigation bar plus a
"المزيد" sheet on small screens (`BottomNav`, `MoreSheet`).

### G.9 PWA behaviour

- `frontend/vite.config.ts` configures `VitePWA` with `registerType: 'autoUpdate'`, auto-injected
  registration, and Workbox rules:
  - `globPatterns` cache the built JS/CSS/HTML/SVG/PNG/WOFF2 assets;
  - `navigateFallback: '/index.html'` with a denylist for `/api/`, `/f/`, `/healthz`, `/readyz`;
  - runtime caching marks `/api/*` and `/f/*` as `NetworkOnly`.
- The production build contains `registerSW.js` and `sw.js` (verified in `frontend/dist`), so the PWA
  shell is available offline. **Authentication is not cached**: `/api/auth/me` and `/api/auth/login`
  always go to the network.
- `PwaUpdateBanner` listens for `controllerchange`, then offers "تحديث جديد جاهز… إعادة التحميل". It also
  asks the service worker to check for updates every 60 seconds. This is how a phone picks up a new
  bundle.
- The manifest is served from `/api/branding/manifest.webmanifest`, so branding is applied to the
  installed icon/theme.

### G.10 Offline behaviour

With no connection:

- The cached shell may still render.
- `GET /api/auth/me` fails, so `AuthProvider` sets `user = null` and the app shows the login page even
  if the server session is still valid.
- A login attempt fails at the network layer; the login page shows its fallback
  "تعذر تسجيل الدخول. تحقق من الاتصال وحاول مرة أخرى."
- The server session is not destroyed; when connectivity returns and the page is reloaded, `/me` can
  succeed again within the idle/absolute windows.
- No customer/document data is available offline; only the shell is cached.

### G.11 Browser refresh

On refresh, the in-memory user is lost. `AuthProvider` runs `fetchMe()`; the cookie is sent
automatically; `ProtectedRoute` shows "جارٍ التحقق من جلستك..." until the answer arrives. A valid,
non-idle session is restored transparently; otherwise the person lands on `/login` with their attempted
path remembered.

---

## H. Test coverage

### H.1 Tests that exist and were executed

I ran the backend tests against the repository's dedicated test database
(`records-test-db`, port 5433) and the frontend tests with Vitest. Commands are in §H.3.
**All executed tests passed.**

| Test | Test file | What it verifies | Result |
|---|---|---|---|
| `test_hash_is_not_the_password` | `backend/tests/unit/test_passwords.py` | Argon2id output ≠ password and starts `$argon2id$` | PASS |
| `test_verify_accepts_the_right_password` | `backend/tests/unit/test_passwords.py` | Correct password verifies | PASS |
| `test_verify_rejects_the_wrong_password` | `backend/tests/unit/test_passwords.py` | Wrong password rejected | PASS |
| `test_verify_rejects_an_invalid_hash` | `backend/tests/unit/test_passwords.py` | Malformed hash returns false, no crash | PASS |
| `test_new_hash_does_not_need_rehash` | `backend/tests/unit/test_passwords.py` | New hash is current (note: rehash is not wired into login) | PASS |
| `test_password_length_is_enforced` | `backend/tests/unit/test_passwords.py` | Minimum length enforced | PASS |
| `test_valid_inside_both_windows` | `backend/tests/unit/test_session_expiry.py` | Valid session inside idle + absolute | PASS |
| `test_idle_expiry_invalidates` | `backend/tests/unit/test_session_expiry.py` | Idle timeout invalidates | PASS |
| `test_absolute_expiry_invalidates` | `backend/tests/unit/test_session_expiry.py` | Absolute expiry invalidates | PASS |
| `test_boundary_is_still_valid` | `backend/tests/unit/test_session_expiry.py` | Boundary seconds still valid | PASS |
| `test_login_me_and_logout` | `backend/tests/contract/test_auth_api.py` | Login sets cookie, `/me`, logout invalidates | PASS |
| `test_wrong_password_is_generic` | `backend/tests/contract/test_auth_api.py` | Wrong password → 401 generic | PASS |
| `test_unknown_username_is_generic` | `backend/tests/contract/test_auth_api.py` | Unknown username → 401 generic | PASS |
| `test_inactive_account_is_generic` | `backend/tests/contract/test_auth_api.py` | Inactive → 401 generic | PASS |
| `test_five_failures_lock_the_account` | `backend/tests/contract/test_auth_api.py` | 5 failures set lock; correct password still 401 | PASS |
| `test_lockout_expiry_allows_sign_in` | `backend/tests/contract/test_auth_api.py` | Expired lock allows sign-in | PASS |
| `test_change_password_rejects_wrong_current` | `backend/tests/contract/test_auth_api.py` | Wrong current password → 400 | PASS |
| `test_change_password_rejects_short_password` | `backend/tests/contract/test_auth_api.py` | Short new password → 422 | PASS |
| `test_self_change_keeps_current_session_and_ends_others` | `backend/tests/contract/test_auth_api.py` | Self-change keeps current, kills other | PASS |
| `test_forced_password_change_blocks_other_endpoints` | `backend/tests/contract/test_auth_api.py` | Forced change → 403 on `/api/status` | PASS |
| `test_origin_mismatch_is_rejected` | `backend/tests/contract/test_auth_api.py` | Foreign Origin → 403 `origin_mismatch` | PASS |
| `test_forced_change_blocks_everything_but_the_three_allowed_actions` | `backend/tests/integration/test_forced_password_change.py` | Forced change blocks `/status` and `/users` | PASS |
| `test_forced_change_account_can_sign_out` | `backend/tests/integration/test_forced_password_change.py` | Forced-change user can log out | PASS |
| `test_deactivation_ends_sessions` | `backend/tests/integration/test_session_revocation.py` | Admin deactivation kills live session and future login | PASS |
| `test_admin_password_reset_ends_target_sessions` | `backend/tests/integration/test_session_revocation.py` | Reset revokes all target sessions; new login forces change | PASS |
| `test_self_change_keeps_only_the_current_session` | `backend/tests/integration/test_session_revocation.py` | Self-change keeps only current session | PASS |
| `test_permission_change_applies_on_next_request_without_sign_out` | `backend/tests/integration/test_permission_enforcement.py` | New permissions visible immediately | PASS |
| `test_new_standard_user_has_no_permissions` | `backend/tests/integration/test_permission_enforcement.py` | New user starts with no grants | PASS |
| `test_last_active_admin_cannot_be_deactivated_demoted_or_deleted` | `backend/tests/integration/test_last_admin.py` | Last admin protected (409 `last_admin`) | PASS |
| `test_demoting_one_of_two_admins_succeeds` | `backend/tests/integration/test_last_admin.py` | One of two can be demoted | PASS |
| `test_concurrent_demotions_leave_one_active_admin` | `backend/tests/integration/test_last_admin.py` | Concurrency leaves one admin | PASS |
| `test_status_requires_a_session` | `backend/tests/contract/test_status_auth.py` | `/api/status` without cookie → 401 | PASS |
| `test_status_is_visible_after_sign_in` | `backend/tests/contract/test_status_auth.py` | Signed-in status works | PASS |
| `test_probe_endpoints_are_removed` | `backend/tests/contract/test_status_auth.py` | Old probe endpoints 404 | PASS |
| `test_health_endpoints_remain_public` | `backend/tests/contract/test_status_auth.py` | `/healthz`, `/readyz` public | PASS |
| `test_standard_user_cannot_manage_accounts` | `backend/tests/contract/test_users_api.py` | Standard user refused user admin | PASS |
| `test_create_user_auto_adds_view_and_least_privilege` | `backend/tests/contract/test_users_api.py` | Auto view grant; least privilege | PASS |
| `test_duplicate_username_is_case_insensitive` | `backend/tests/contract/test_users_api.py` | Case-only duplicate rejected | PASS |
| `test_admin_permissions_must_be_empty` | `backend/tests/contract/test_users_api.py` | Admins cannot hold explicit permissions | PASS |
| `test_unknown_permission_is_rejected` | `backend/tests/contract/test_users_api.py` | Unknown flags rejected | PASS |
| `test_patch_role_and_permissions` | `backend/tests/contract/test_users_api.py` | Role/permission update | PASS |
| `test_reset_password_revokes_target_sessions` | `backend/tests/contract/test_users_api.py` | Reset kills sessions | PASS |
| `test_delete_user_and_created_by_becomes_null` | `backend/tests/contract/test_users_api.py` | Delete keeps audit history | PASS |
| `test_login_never_logs_secrets` | `backend/tests/unit/test_log_redaction.py` | Passwords/hashes/tokens never logged | PASS |
| `test_public_tokens_are_redacted_from_access_logs` | `backend/tests/unit/test_access_log_redaction.py` | `/f/<token>` redacted | PASS |
| `test_ordinary_paths_are_unchanged` | `backend/tests/unit/test_access_log_redaction.py` | Normal paths untouched | PASS |
| `test_head_schema_has_the_new_tables_and_no_probe` | `backend/tests/integration/test_migrations.py` | Schema includes users/sessions/audit | PASS |
| `LoginPage` — 3 tests | `frontend/tests/LoginPage.test.tsx` | Generic invalid message; lockout message; forced-change redirect | PASS |
| `ProtectedRoute` — 3 tests | `frontend/tests/ProtectedRoute.test.tsx` | Unauthenticated → login; forced change → change page; admin-only block | PASS |
| `AppShell` mobile navigation | `frontend/tests/AppShell.test.tsx` | Primary destinations + admin More sheet incl. sign-out | PASS |
| `UsersPage` rendering | `frontend/tests/UsersPage.test.tsx` | Roles, active state, effective permissions | PASS |
| `MoreSheet` contents | `frontend/tests/MoreSheet.test.tsx` | Mobile More menu / sign-out entry | PASS |

### H.2 Tests that exist but were **not** executed

| Test | Test file | Why not run |
|---|---|---|
| `test_admin_controls_permissions_and_backend_enforces_them` | `tests/acceptance/test_auth_permissions.py` | Requires `ACCEPTANCE_STACK=1`, Docker and the running Compose stack |
| `test_auto_view_grant_is_returned_by_the_server` | `tests/acceptance/test_auth_permissions.py` | Same |
| `test_five_failures_lock_the_account` (acceptance) | `tests/acceptance/test_auth_permissions.py` | Same; **note it expects `423 account_locked`, which the current code does not produce** |
| `test_probe_and_unauthenticated_status_are_gone` | `tests/acceptance/test_auth_permissions.py` | Same |
| `test_status_and_session_work_without_internet` | `tests/acceptance/test_offline_operation.py` | Same |
| `test_frontend_does_not_reference_external_assets` | `tests/acceptance/test_offline_operation.py` | Same |
| Playwright e2e (`frontend/e2e/*`) | `frontend/e2e/` | Requires a running preview/browser; no auth-specific spec exists |

### H.3 Commands used

Backend unit tests (no database):

```bash
cd backend
.venv/bin/python -m pytest tests/unit/test_passwords.py \
  tests/unit/test_session_expiry.py \
  tests/unit/test_permission_normalization.py -q
# 24 passed
```

Backend database-backed tests (dedicated test DB; do not point at production):

```bash
cd backend
TEST_DATABASE_URL='postgresql+psycopg://<user>:<pass>@127.0.0.1:5433/records_test' \
.venv/bin/python -m pytest \
  tests/contract/test_auth_api.py \
  tests/integration/test_forced_password_change.py \
  tests/integration/test_session_revocation.py \
  tests/integration/test_permission_enforcement.py \
  tests/integration/test_last_admin.py \
  tests/contract/test_status_auth.py \
  tests/contract/test_users_api.py \
  tests/unit/test_log_redaction.py \
  tests/unit/test_access_log_redaction.py \
  tests/integration/test_migrations.py -q
# 37 passed (25 + 12 in the two combined runs)
```

Frontend tests:

```bash
cd frontend
npx vitest run tests/LoginPage.test.tsx tests/ProtectedRoute.test.tsx \
  tests/AppShell.test.tsx tests/UsersPage.test.tsx tests/MoreSheet.test.tsx
# 9 passed
```

Acceptance tests (not run here; needs the stack):

```bash
ACCEPTANCE_STACK=1 .venv/bin/python -m pytest tests/acceptance/test_auth_permissions.py -q
```

### H.4 Missing integration and end-to-end tests

- No test asserts the **lockout HTTP contract** end to end (`423 account_locked`) against the real
  router; the contract test asserts the opposite (`401`), so the suite currently disagrees with the
  written contract and with the acceptance test.
- No test for **rehash-on-login** (because it is not implemented).
- No test for **cookie attributes** as actually emitted (`HttpOnly`, `Secure`, `SameSite`, `Max-Age`) on
  a real HTTPS response.
- No test for **idle timeout through the HTTP layer** (only the pure `is_session_valid` helper is
  unit-tested).
- No browser test for **PWA offline login refusal**, **service-worker update banner**, or **multi-tab
  logout/expiry**.
- No test that a **locked account's correct password** produces the documented response (the existing
  contract test asserts 401; decide which is correct).
- No test for **CSRF with a matching allowed Origin** on a real cross-origin browser request; only the
  in-process TestClient case is covered.
- No test for **session row cleanup** of never-presented expired sessions.

---

## I. Real-world scenarios

### 1. User enters the correct password

`authenticate_user` finds the user, verifies Argon2, resets counters, commits; the endpoint creates a
session row, sets `records_session`, writes `auth.login_succeeded`, and returns the user. The SPA stores
the user and routes to `/` (or `/change-password`). Result: dashboard.

### 2. User enters the wrong password five times

Each attempt increments `users.failed_login_count` and returns `401 invalid_credentials`. On the fifth
failure `locked_until = now + 15 minutes`, and the account is locked. The user sees the generic
"wrong username or password" message (the frontend's lockout text is unreachable today).

### 3. User account becomes locked

While `locked_until` is in the future, **every** attempt — even with the correct password — returns
`401 invalid_credentials`; the counter is not incremented again. After 15 minutes the next attempt
clears the lock and counter and proceeds normally. An administrator can also reset the password, which
clears the lock immediately.

### 4. User changes their password

The user opens "تغيير كلمة المرور". The backend verifies the current password, checks minimum length and
that the new password differs, updates the hash, clears `must_change_password`, resets counters, writes
an audit event, and deletes all of that user's sessions **except the current one**. The current tab keeps
working; other devices are signed out on their next request. If this was a forced change, the user is
now allowed into the rest of the app.

### 5. User closes the browser without logging out

The cookie is persistent (`Max-Age` = 12 hours), so it survives a normal browser restart. The server
session also survives until the idle timeout (30 minutes since `last_seen_at`) or the absolute expiry
(12 hours since creation). If the browser reopens within those windows, `/me` succeeds and the person
continues signed in. If the idle window passed, `validate_session` deletes the row and `/me` returns
`401`, so the login page appears.

### 6. User opens the application on another device

A second login creates a **second** `sessions` row; both devices are valid simultaneously. There is no
per-user session limit. Changing the password on one device keeps that device and kills the other;
having an administrator reset the password kills all devices. Signing out on one device deletes only
that device's row.

### 7. Session expires while the user is working

The next API call returns `401 not_authenticated`. There is no global interceptor, so the current page
shows its own error (for example "انتهت الجلسة. سجّل الدخول من جديد."). The UI does not immediately
navigate to `/login`; a reload, or an action that calls `AuthProvider.refresh`, clears the user and then
`ProtectedRoute` redirects. The server side is already correct: the session row is gone.

### 8. User refreshes the page

React state resets; `AuthProvider` calls `GET /api/auth/me` with the cookie. While waiting,
`ProtectedRoute` shows "جارٍ التحقق من جلستك...". A valid session restores the user transparently; an
invalid/expired one lands on `/login`.

### 9. Internet connection disappears

The service worker may still serve the cached shell, but `/api/*` is `NetworkOnly`. `/me` fails, so the
SPA shows the login page; a login attempt fails with the connection fallback message. The server session
is untouched, so reconnecting and reloading restores the session if still within the windows. No customer
data is available offline.

### 10. Administrator disables an account

The admin `PATCH /api/users/{id}` sets `is_active = false`; `update_user` then calls
`revoke_user_sessions`, deleting every session row for that user. The user's next request returns `401`
(even before that, `validate_session` also rejects any user whose `is_active` is false). A new login
attempt returns the generic `401 invalid_credentials`.

### 11. User tries to access an admin-only page

Client side: `ProtectedRoute adminOnly` redirects a standard user to `/`. Server side: every admin
endpoint uses `require_admin` / `require_admin_permission`, which return `403 forbidden` with
`context.missing_permission` if the user is not an admin (and, where relevant, lacks the flag). Client
routing alone is never trusted.

### 12. User tries to access the dashboard without logging in

`ProtectedRoute` sees `user = null` (after `/me` fails) and redirects to `/login`, storing the attempted
path in router state. Direct API calls return `401 not_authenticated` with no data. Public exceptions
are only `/healthz`, `/readyz`, `GET /api/branding*`, and `GET /f/{token}`.

---

## J. Architecture decisions

### Documented decisions (from `specs/002-users-permissions-house-numbers/research.md`)

| ID | Decision | Why |
|---|---|---|
| D1 | Server-side sessions in a `sessions` table; store only the SHA-256 hash | Immediate revocation; a DB leak cannot be replayed |
| D2 | Idle 30 min + absolute 12 h, configurable | Safe for a shared office; server-enforced because cookies can be bypassed |
| D3 | Argon2id, memory 19,456 KiB, time 2, parallelism 1, 32-byte hash, 16-byte salt; min length 12; rehash on login | Memory-hard; current recommendation; single library |
| D4 | `SameSite=Lax` + Origin/Referer check on unsafe methods | Blocks cross-site posts without a token round-trip in a same-origin LAN app |
| D5 | Permissions stored as a validated JSONB array, canonical order; admins hold all | Atomic update, fixed enum, no join-table overhead |
| D6 | Action grants imply their matching view grant | Prevents unusable users who can edit what they cannot view |
| D7 | Case-insensitive usernames via a unique functional index | No case-only duplicate accounts; keeps display capitalisation |
| D8 | Per-account lockout after 5 failures for 15 min; no IP throttle | Avoids punishing an office behind one NAT; satisfies FR-004 |
| D9 | Bootstrap first admin after migrations; force a change | Deterministic, idempotent upgrade; no system without an accountable admin |

Also documented in `docs/RUNBOOK.md` §13: lockout, reset, last-admin rule, idle/absolute sessions,
deactivation ending sessions.

### My architectural interpretation (not a stated design record)

- **Why server-side sessions fit this product.** This is a small, single-office deployment with a
  PostgreSQL database already required for business data. The operational cost of a `sessions` table is
  negligible, while the benefit — "deactivate this user and all their devices stop working *now*" — is a
  hard requirement. A stateless JWT would need a revocation list, which is a session table with extra
  steps.
- **Why Argon2 is used rather than bcrypt.** The threat model includes theft of the database file (the
  deployment is a Windows office PC with backups). Memory-hard hashing raises the cost of offline
  cracking. The chosen parameters are conservative and fit a small server.
- **Why CSRF protection is necessary even on a LAN.** "LAN-only" is not a security boundary: any device
  on the Wi-Fi can reach the server, and a malicious page opened in the same browser can attempt
  cross-site requests. `SameSite=Lax` plus the origin check is a pragmatic, low-friction defence for a
  same-origin app.
- **Why forced password changes exist.** The bootstrap and reset passwords are necessarily known to more
  than one person (the installer, the administrator). Forcing a change immediately after first use
  removes that shared secret from long-term circulation.
- **Why authentication and permissions are separated.** Authentication is a property of the session
  (who is this?), permissions are a property of the user/role (what may they do?). Coupling them would
  make every endpoint re-implement session logic, and would make permission changes harder to apply
  without re-login. Separating them also lets an administrator change permissions and have them take
  effect on the next request, as the tests prove.

---

## K. Problems and improvement opportunities

| Priority | Finding | Current behaviour | Risk | Recommended improvement |
|---|---|---|---|---|
| High | Lockout response contradicts the written contract and the acceptance test | Actual code returns `401 invalid_credentials` when locked; `AccountLocked`/`423` is never raised; frontend lockout message is unreachable | Acceptance test `test_five_failures_lock_the_account` would fail against the real stack; users get a misleading "wrong password" message; docs and code disagree | Decide the contract (generic 401 is arguably safer) and align code + tests + `contracts/http-auth.md`; remove dead `AccountLocked` or use it |
| Medium | No rate limiting beyond per-account lockout | 5 failures lock one account for 15 min; no per-IP/global throttle | Username enumeration at scale and lockout-based denial of service; slow distributed guessing | Add a lightweight per-IP and/or global login throttle (e.g. in-memory/Redis token bucket) or explicitly accept the risk and document it |
| Medium | `needs_rehash` is defined and tested but never called | Old hashes are never upgraded after a parameter change | If Argon2 parameters are raised later, existing users keep weak hashes until they change password | In `authenticate_user`, after a successful verify, call `needs_rehash` and update the hash, then commit |
| Medium | No global 401 handling in the SPA | Expired session shows a page-level error, not a redirect; multiple tabs do not sync | Confusing UX; stale UI can keep issuing failing requests | Add a central response handler that sets `user = null` and navigates to `/login` on `not_authenticated`; optionally use `BroadcastChannel`/storage events for cross-tab logout |
| Medium | Offline/network failure on startup clears the auth UI | Any `/me` failure sets `user = null`, including a transient network error | A valid user sees the login page and may think they were signed out | Distinguish `401` from network errors: only clear the user on `401`; show an offline banner otherwise |
| Low | `account_locked` frontend message and `AccountLocked` class are dead code | Unreachable | Maintenance confusion | Remove or wire them as part of the lockout-contract decision |
| Low | Forced-change redirect ignores the originally requested page | `ChangePasswordPage` navigates to hard-coded `/customers` | Minor navigation annoyance | Read `location.state.from` (or a query param) and return there |
| Low | Expired sessions are only deleted when presented | Abandoned sessions accumulate in the table | Slow table growth over years; no security impact | Add a periodic cleanup (scheduler or startup job) deleting `expires_at < now()` |
| Low | Every authenticated request writes `last_seen_at` | One `UPDATE` + `COMMIT` per call | Extra database write load on a small office DB | Accept for scale; if needed, throttle last-seen updates (e.g. once per minute) |
| Low | Password policy is length-only (≥12) | No complexity, breached-password or username-similarity check | Weak-but-long passwords possible | Consider a breached-password check or a short deny-list; document the policy |
| Informational | `/api/auth/me` returns `failed_login_count` and `locked_until` | User sees their own counters | Not sensitive for self; admin list exposes others' counters | Fine; keep out of any public projection |
| Informational | Failed logins store the attempted username in the audit log | `auth.login_failed` keeps `actor_username` | Helps investigations; stores unverified input | Retain, but document retention/access |
| Informational | CSRF allows requests with no Origin/Referer | Non-browser clients pass | Modern browsers send Origin on unsafe cross-site requests; legacy edge case | Accept for CLI/health checks, or require a matching Origin for browser-like UAs |
| Informational | No maximum number of simultaneous sessions per user | Unlimited rows | Unbounded sessions if credentials leak | Optionally cap or surface "active devices" to users |

---

## L. Recommended test plan

These are **recommendations**, not existing tests.

### L.1 Lockout contract test (decide the contract first)

- **Scenario:** create a user, fail 5 times, then attempt the correct password.
- **Expected:** whichever contract is chosen — either `423 account_locked` with `context.locked_until`,
  or `401 invalid_credentials` — and the same in `frontend/src/lib/errorMessages.ts` and
  `contracts/http-auth.md`.
- **Why it matters:** code, docs and acceptance test currently disagree.
- **Location:** `backend/tests/contract/test_auth_api.py` (already has a test; align it), and fix
  `tests/acceptance/test_auth_permissions.py`.
- **Outline:**

```python
def test_locked_account_returns_documented_code(client, db):
    make_user(db, username="locked2", password="locked-password-1")
    for _ in range(5):
        assert login(client, "locked2", "wrong").status_code == 401
    response = login(client, "locked2", "locked-password-1")
    assert response.status_code == 401          # or 423 — pick one
    assert response.json()["code"] == "invalid_credentials"  # or "account_locked"
```

### L.2 Rehash-on-login test

- **Scenario:** store a hash produced with older/weaker parameters, sign in, inspect the row.
- **Expected:** the hash is upgraded and still verifies.
- **Why:** the design note says rehash on login; the code currently does not.
- **Location:** `backend/tests/integration/test_password_rehash.py`.
- **Outline:** insert a user with a hash created by a `PasswordHasher` with lower `time_cost`, log in,
  then assert `needs_rehash(user.password_hash) is False` and the password still verifies.

### L.3 Cookie attribute test over a real response

- **Scenario:** log in via TestClient/httpx and inspect `Set-Cookie`.
- **Expected:** `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=43200`, and `Secure` when configured true.
- **Why:** cookie flags are security-critical and currently only implied by code.
- **Location:** `backend/tests/contract/test_auth_cookie.py`.
- **Outline:** parse the `set-cookie` header (or use `client.cookies`) and assert each attribute, including
  a separate case with `COOKIE_SECURE=true`.

### L.4 HTTP-level idle expiry test

- **Scenario:** log in, move the session row's `last_seen_at` back 31 minutes, call `/api/auth/me`.
- **Expected:** `401 not_authenticated` and the row is deleted.
- **Why:** only the pure helper is tested today; the wiring could regress.
- **Location:** `backend/tests/integration/test_session_idle_timeout.py`.
- **Outline:** after login, `UPDATE sessions SET last_seen_at = now() - interval '31 minutes'`, then assert
  `/me` 401 and `SELECT count(*) FROM sessions` is 0.

### L.5 Frontend expired-session redirect (after implementing it)

- **Scenario:** mock `apiRequest`/`fetchMe` to return `ApiError(401, 'not_authenticated')` while a page is
  open.
- **Expected:** the app clears the user and shows `/login`.
- **Why:** today there is no global handler.
- **Location:** `frontend/tests/AuthExpiry.test.tsx`.
- **Outline:** render with `AuthProvider`, trigger a 401, assert the login page appears.

### L.6 PWA offline login refusal

- **Scenario:** load the installed app with the network blocked; attempt to sign in.
- **Expected:** the shell renders, `/api/*` is not served from cache, and a clear offline message is
  shown; a valid server session is not destroyed.
- **Why:** offline behaviour is documented but not tested.
- **Location:** `frontend/e2e/pwa-offline.spec.ts` (Playwright with `context.setOffline(true)`).

### L.7 Multi-tab logout / expiry

- **Scenario:** two tabs share the session; log out in tab A, act in tab B.
- **Expected:** tab B's next request 401s and (once implemented) redirects to login.
- **Why:** multiple tabs are a normal office behaviour.
- **Location:** `frontend/e2e/multi-tab.spec.ts`.

### L.8 CSRF positive case

- **Scenario:** POST with the correct `Origin` (request host or `SITE_ADDRESS`) and with `SITE_IP`.
- **Expected:** the request is accepted; only a foreign origin is rejected.
- **Why:** the current test only covers the negative case.
- **Location:** `backend/tests/contract/test_auth_api.py`.

### L.9 Session cleanup

- **Scenario:** insert an expired session row that is never presented; run the cleanup (once added).
- **Expected:** the row is removed.
- **Why:** prevents unbounded table growth.
- **Location:** `backend/tests/integration/test_session_cleanup.py`.

### L.10 Password reset / deactivation regression

- **Scenario:** admin resets password while the target has two devices; both must fail, new login must
  force a change.
- **Expected:** both old cookies 401; new password works with `must_change_password=true`.
- **Why:** already covered partially; add two-device coverage explicitly.
- **Location:** `backend/tests/integration/test_session_revocation.py`.

---

## M. Learning guide for a new developer

### M.1 Which files to read first

Read in this order; each step depends on the previous one.

1. `backend/app/config.py` — the knobs (cookie name, idle/max hours, lockout, min length).
2. `backend/app/models/user.py` and `backend/app/models/session.py` — what is stored.
3. `backend/app/auth/passwords.py` — hashing in one small file.
4. `backend/app/auth/authentication.py` — the account/lockout algorithm.
5. `backend/app/auth/sessions.py` — token creation, validation, revocation.
6. `backend/app/auth/dependencies.py` — how guards compose.
7. `backend/app/api/auth.py` — the HTTP endpoints that tie it together.
8. `backend/app/auth/csrf.py` and `backend/app/main.py` — middleware order and error handlers.
9. `frontend/src/lib/api.ts` → `frontend/src/lib/auth.tsx` → `frontend/src/pages/LoginPage.tsx` →
   `frontend/src/components/ProtectedRoute.tsx` → `frontend/src/App.tsx`.
10. `backend/tests/contract/test_auth_api.py` and `frontend/tests/ProtectedRoute.test.tsx` — executable
    documentation of the expected behaviour.

### M.2 The correct reading order (why)

Start with data (models) → pure logic (passwords, sessions) → orchestration (authentication, endpoints)
→ framework glue (dependencies, middleware) → client (API, context, pages, guards). This order lets you
reason about one layer at a time and avoids chasing imports. Only after that read the deployment files
(`docker-compose.yml`, `Caddyfile`, `entrypoint.sh`) to see how it runs.

### M.3 Most important functions

| Function | Why it matters |
|---|---|
| `authenticate_user` | The whole login decision: lookup, lockout, active check, verify, counters |
| `create_session` / `validate_session` / `revoke_session` | The life cycle of the cookie |
| `get_current_user` | Turns a cookie into a `User`; used by every protected endpoint |
| `require_password_changed` | Enforces the forced-change rule |
| `require_permission` / `require_admin` | Authorization; the difference between authn and authz |
| `CsrfOriginMiddleware.dispatch` | Blocks cross-site unsafe requests |
| `AuthProvider` / `ProtectedRoute` | Client-side session state and routing |
| `errorMessage` | The user-facing translation of every auth error code |

### M.4 How the frontend communicates with the backend

- All calls go through `apiRequest` in `frontend/src/lib/api.ts`.
- It uses `fetch` with `credentials: 'same-origin'`, so the `records_session` cookie is attached
  automatically. The frontend never reads the token.
- It sends `Accept: application/json` and `Content-Type: application/json` when there is a body.
- Non-2xx responses are converted into `ApiError(status, code, detail, context)`. The stable field is
  `code`; the UI branches on it (`errorMessages.ts`), never on the human `detail`.
- In development, Vite proxies `/api` to `http://127.0.0.1:8000`; in production Caddy routes `/api/*`.

### M.5 How the backend communicates with the database

- SQLAlchemy 2.x with a PostgreSQL driver (`psycopg`). `backend/app/database.py` owns one engine and a
  session factory (`autoflush=False`, `expire_on_commit=False`).
- FastAPI dependency `get_session()` yields a `Session` per request and closes it afterwards.
- Models subclass `Base` (`DeclarativeBase`); Alembic migrations under `backend/alembic/versions/` are
  applied by `entrypoint.sh` (`alembic upgrade head`) before the API starts.
- Auth code uses explicit `select(...)` statements and `db.commit()` at the points where state must
  persist (failure counters, session creation, password change).

### M.6 How to debug a login problem

Work from the outside in:

1. **Browser:** open DevTools → Network → `POST /api/auth/login`. Check the request body, the response
   `code` (`invalid_credentials`, `validation_error`, `origin_mismatch`), and whether `Set-Cookie`
   appears on a 200.
2. **Cookie:** DevTools → Application → Cookies → `records_session`: check `HttpOnly`, `Secure`,
   `SameSite`, `Path`, expiry. If `Secure=true` and you are on plain HTTP, the browser will not send it.
3. **Backend logs:** logs are JSON (`logging_config.py`). Look for the request, exceptions, and audit
   events. Passwords/hashes/tokens are never logged.
4. **Database (read-only):** inspect `users.is_active`, `must_change_password`, `failed_login_count`,
   `locked_until`; inspect `sessions` for a live row and `expires_at`/`last_seen_at`. Never print or copy
   hashes/tokens into tickets or docs.
5. **Clock:** wrong server time breaks sessions and backups (`docs/INSTALL.md`). Confirm NTP.
6. **Origin:** if the response is `403 origin_mismatch`, compare the browser's `Origin` with
   `SITE_ADDRESS` / `SITE_IP` in `.env`.
7. **Reverse proxy:** confirm Caddy forwards `/api/*` to the backend and that TLS is trusted on the
   device (`docs/DEVICE-TRUST.md`).
8. **Rate/lockout:** a "sudden" failure after repeated attempts is lockout, not a wrong password.

### M.7 How to safely add a new authentication feature

1. **Write the test first** in the matching layer: unit for pure logic, contract for HTTP shape,
   integration for DB effects, frontend test for UI.
2. **Change the smallest layer.** For example, a new error code: add it to `schemas/errors.py`, raise it
   from the service, add the Arabic message in `frontend/src/lib/errorMessages.ts`, and test both sides.
3. **Never trust the client for authorization.** Add a backend dependency (`require_permission(...)`) to
   every new endpoint, even if the UI hides the button.
4. **Keep secrets out of logs and responses.** Use `user_to_public`, never return `password_hash`; never
   log a password, token or hash.
5. **Think about sessions.** If a change must end sessions, call `revoke_user_sessions` (and decide
   whether to keep the current one, as self-change does).
6. **Update the contract docs** (`specs/.../contracts/http-auth.md`, `docs/RUNBOOK.md` §13) in the same
   change.
7. **Run:** backend unit + contract/integration against a **test** database, frontend Vitest, then the
   acceptance suite on the stack. Never point tests at production data.

### M.8 Files to avoid changing without understanding dependencies

| File | Why |
|---|---|
| `backend/app/auth/sessions.py` | A mistake here can silently weaken or break every session |
| `backend/app/auth/dependencies.py` | Guards are shared by nearly every endpoint; changing the chain affects all routes |
| `backend/app/auth/passwords.py` | Parameter changes invalidate/require migration strategy for existing hashes |
| `backend/app/auth/csrf.py` | A wrong allow-list can block all writes or open CSRF |
| `backend/app/main.py` | Middleware order matters (CSRF and restore gate); router registration |
| `backend/app/config.py` | Defaults are security-relevant; changing them changes deployment behaviour |
| `backend/app/api/auth.py` | Cookie attributes, allowed actions, session revocation have security consequences |
| `frontend/src/lib/auth.tsx` | The single source of truth for the client's idea of "signed in" |
| `frontend/src/lib/api.ts` | Credentials mode and error envelope affect every request |
| `backend/alembic/versions/*` | Migrations are history; never edit an applied one — add a new one |
| `backend/entrypoint.sh` | Runs preflight, migrations and bootstrap; a failure here stops the system |
| `.env` | Contains secrets; never commit or paste it |

### M.9 Glossary

- **Authentication** — proving *who* you are (username + password).
- **Authorization** — deciding *what* you may do (role/permissions).
- **Session** — the server's record that a person signed in; identified by a cookie token.
- **Token** — a long random string in the cookie; the server stores only its hash.
- **Hash** — a one-way transformation; you cannot turn it back into the password.
- **Argon2id** — a deliberately slow, memory-hard password hashing algorithm.
- **Salt** — random data added per password so identical passwords hash differently.
- **Cookie flags** — `HttpOnly` (JS cannot read), `Secure` (HTTPS only), `SameSite` (cross-site sending).
- **CSRF** — Cross-Site Request Forgery: a malicious site making your browser perform an action.
- **Idle timeout** — sign out after a period of no requests.
- **Absolute lifetime** — a hard maximum age regardless of activity.
- **Lockout** — temporarily refusing sign-in after repeated failures.
- **Revocation** — deleting a session so its cookie stops working immediately.
- **Dependency** — a FastAPI function that runs before an endpoint and can reject the request.
- **Middleware** — code that wraps every request (here: CSRF origin check, restore gate).
- **PWA** — Progressive Web App; an installable web app with a service worker and offline shell.
- **Service worker** — a background script that caches assets and handles offline behaviour.

---

## N. Final assessment

### Current architecture summary

A small React SPA (installable PWA) talks to a FastAPI backend behind Caddy over TLS. Authentication is
**classic server-side sessions**: Argon2id hashes in `users`, a `sessions` table keyed by a SHA-256 token
hash, and an `HttpOnly`/`Secure`/`SameSite=Lax` cookie. FastAPI dependencies turn the cookie into a
`User`, enforce the forced password change, and check role/permission flags per endpoint. The client
keeps only the public user object in memory and re-fetches it on load. Logout, deactivation, admin reset
and self password change all perform real server-side revocation. CSRF is handled with a `SameSite=Lax`
cookie plus an Origin/Referer check, not a token.

### Security assessment

**Strong points:** Argon2id with sound parameters; hashed session tokens; immediate revocation; generic
login errors; timing equalisation for unknown users; forced password change enforced on the server;
tested log redaction; audit trail; least-privilege permission model with admin bypass and last-admin
protection; TLS with a trusted local CA; secrets never returned by the API.

**Weak points:** the lockout response contradicts its contract and the frontend/acceptance expectations;
no per-IP/global rate limiting (lockout is also a DoS vector against a known user); `needs_rehash` is not
wired into login; no global 401 handling or cross-tab sync in the SPA; a transient network error on
startup clears the auth UI; expired session rows are not swept. None of these is a remote code-execution
or credential-theft flaw, but the first is a real correctness/consistency defect and the second is a
meaningful hardening gap for a LAN with many devices.

### Test coverage assessment

The **backend auth core is well covered** (unit, contract and integration): hashing, expiry maths,
login/logout, lockout, forced change, revocation, permission enforcement, last admin, log redaction and
schema. The **frontend guards and login messages are covered** by Vitest. What is missing: HTTP-level
cookie-attribute assertions, idle-timeout through the router, the lockout contract end to end, rehash,
PWA offline/login, multi-tab behaviour, and a real-browser CSRF positive case. The acceptance suite that
would exercise the live stack was not run here because it needs Docker/Compose.

### Biggest technical risks

1. **Contract drift** — code, `contracts/http-auth.md`, the frontend and the acceptance test disagree on
   lockout (401 vs 423). This will mislead both users and future developers.
2. **Lockout as denial of service / no IP throttle** — an attacker who knows a username can lock it, and
   can probe many usernames slowly.
3. **Expired-session UX in long-lived tabs** — no global redirect, so users see stale errors and can keep
   retrying.
4. **Offline/transient error handling** — the client treats any `/me` failure as "signed out".
5. **Hash-lifecycle gap** — if Argon2 parameters are raised, existing hashes are not upgraded at login
   despite the helper existing.

### Recommended improvements (in order)

1. Decide and align the lockout contract across code, docs, frontend and acceptance test; delete or use
   `AccountLocked`.
2. Add a per-IP/global login throttle (or explicitly document the accepted risk).
3. Wire `needs_rehash` into successful authentication.
4. Add a central 401 handler and cross-tab logout/expiry sync in the SPA; distinguish network errors
   from `401`.
5. Add the missing tests from §L, starting with cookie attributes, HTTP idle expiry and lockout.
6. Add a periodic cleanup for expired sessions.
7. Return the originally requested route after a forced password change.

### Developer knowledge checklist

- [ ] I can explain the difference between authentication and authorization in this codebase.
- [ ] I can trace a login from `LoginPage` through `apiRequest` to `authenticate_user` and `create_session`.
- [ ] I know the cookie name, its flags, and where they are set.
- [ ] I know that the database stores only a SHA-256 hash of the session token.
- [ ] I can explain idle timeout vs absolute lifetime and where each is enforced.
- [ ] I know how lockout increments, locks, expires, and where the counter lives.
- [ ] I know the three actions allowed while `must_change_password` is true.
- [ ] I know what happens to sessions on logout, deactivation, admin reset, and self change.
- [ ] I can add a protected endpoint with the correct permission dependency.
- [ ] I can run the backend unit/contract/integration tests against a test database.
- [ ] I can run the frontend Vitest suite.
- [ ] I know never to log or return passwords, hashes or tokens, and never to test against production data.
- [ ] I know the CSRF mechanism is an origin check, not a token, and its allow/deny conditions.

---

## Verification log (what was actually done)

**Inspected:** backend auth modules (`api/auth.py`, `auth/*.py`, `schemas/auth.py`,
`schemas/errors.py`, `services/permissions.py`, `services/users.py`, `services/audit.py`,
`services/usernames.py`, `config.py`, `database.py`, `main.py`, `logging_config.py`,
`models/user.py`, `models/session.py`, `models/audit_event.py`, `api/users.py`, `api/health.py`,
`api/status.py`, `api/branding.py`, `api/public_files.py`, `preflight.py`, `entrypoint.sh`,
`Dockerfile`, migrations `0002/0008/0011`); frontend auth/pages/components (`lib/auth.tsx`,
`lib/api.ts`, `lib/errorMessages.ts`, `pages/LoginPage.tsx`, `pages/ChangePasswordPage.tsx`,
`components/ProtectedRoute.tsx`, `components/PwaUpdateBanner.tsx`, `components/AppShell.tsx`,
`components/MoreSheet.tsx`, `App.tsx`, `main.tsx`, `vite.config.ts`, `nginx.conf`, `index.html`);
deployment (`docker-compose.yml`, `Caddyfile`, `.env.example`); docs (`RUNBOOK.md`, `INSTALL.md`,
`DEVICE-TRUST.md`, `KNOWN-ISSUES.md`); specs (`specs/002.../spec.md`, `research.md`,
`contracts/http-auth.md`, `contracts/error-codes.md`); and the tests listed in §C/§H.

**Tests executed:** 24 backend unit + 37 backend DB-backed (contract/integration/unit) = **61 backend
tests, all passed**; **9 frontend Vitest tests, all passed**. The dedicated `records-test-db`
(port 5433) was used for DB-backed tests; no production database was touched.

**Not executed / unverified:** the Compose acceptance suite (`tests/acceptance/test_auth_permissions.py`,
`tests/acceptance/test_offline_operation.py`), all Playwright e2e specs, real-browser cookie/TLS/PWA
behaviour, multi-tab behaviour, and timing-attack measurements. The lockout `423` contradiction was
established by reading the code and by the passing contract test (`401`), not by running the live stack.

**File created:** `docs/architecture/01-sign-in-and-first-use.md` (this file). No other file was
created or modified; no application code, database record, configuration or deployment was changed.
