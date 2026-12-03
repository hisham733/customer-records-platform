---

description: "Task list for Phase 1 infrastructure bootstrap"
---

# Tasks: Bootstrap LAN Infrastructure & Local HTTPS

**Input**: Design documents from `/specs/001-bootstrap-lan-infrastructure/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included because `plan.md` defines a mandatory test strategy (unit, contract, and
acceptance) and the project constitution requires predictable verification. Contract tests are written
first and must fail before implementation.

**Organization**: Tasks are grouped by user story so each story can be implemented and tested
independently. Setup and Foundational phases carry no story label.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US5)
- Include exact file paths in descriptions

## Path Conventions

- Backend: `backend/app/`, `backend/tests/`, `backend/alembic/`
- Frontend: `frontend/src/`, `frontend/tests/`
- Infrastructure: `docker-compose.yml`, `Caddyfile`, `caddy/`, `scripts/`, `docs/`
- Acceptance tests: `tests/acceptance/`
- Host data (not committed): `data/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Repository skeleton and tool configuration

- [X] T001 Create the repository directory skeleton (`backend/app/{api,models,services}`, `backend/alembic/versions`, `backend/tests/{unit,contract,integration}`, `frontend/src/{pages,components,lib}`, `frontend/tests`, `caddy`, `scripts`, `docs`, `tests/acceptance`, `data/{attachments,legacy-import,backups}`) with `.gitkeep` in the four `data/` subfolders per plan.md
- [X] T002 [P] Create `.gitignore` excluding `.env`, `data/**` except `.gitkeep`, `__pycache__/`, `.venv/`, `node_modules/`, `frontend/dist/`, `scripts/logs/`
- [X] T003 [P] Create `.env.example` with every key and default from data-model.md `Configuration (`.env`)` (`SITE_ADDRESS`, `SITE_IP`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `BACKUP_DIR`, `BACKUP_RETENTION_DAYS`, `BACKUP_TIME`, `APP_VERSION`)
- [X] T004 [P] Create `backend/pyproject.toml` with Python 3.12, FastAPI, uvicorn, SQLAlchemy 2, Alembic, psycopg 3, pytest, pytest-asyncio, httpx, ruff
- [X] T005 [P] Create `frontend/package.json` plus `frontend/vite.config.ts`, `frontend/tsconfig.json`, `frontend/tailwind.config.ts`, `frontend/postcss.config.js` with React 18, TypeScript, Vite, Tailwind, Vitest
- [X] T006 [P] Create the initial `Caddyfile` with `skip_install_trust`, `admin off`, `tls internal`, site addresses `${SITE_ADDRESS}` and optional `${SITE_IP}`, routes `/api/*` and `/healthz`, `/readyz` to `backend:8000`, everything else to `frontend:80` per contracts/compose-stack.md
- [X] T007 [P] Create `docs/RUNBOOK.md` and `docs/DEVICE-TRUST.md` skeletons with the section headings referenced by quickstart.md
- [X] T008 [P] Add lint/format configuration: `backend/ruff.toml` and `frontend/.eslintrc.cjs` plus `frontend/.prettierrc`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The runnable platform (config, data access, diagnostics, containers) that every user story
depends on

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T009 Implement environment configuration in `backend/app/config.py` reading the data-model.md `Configuration (`.env`)` keys, including `SITE_ADDRESS` (required), `SITE_IP` (optional IPv4), `POSTGRES_PASSWORD`, `BACKUP_RETENTION_DAYS`, and `PROBE_MAX_PAYLOAD_BYTES` (default 4096)
- [X] T010 [P] Implement structured JSON logging in `backend/app/logging_config.py` with startup, shutdown, and failure events per FR-013
- [X] T011 [P] Implement the engine/session factory in `backend/app/database.py` from `DATABASE_URL`, with a `SELECT 1` readiness helper
- [X] T012 Initialize Alembic in `backend/alembic.ini` and `backend/alembic/env.py` reading the URL from `backend/app/config.py`
- [X] T013 Create the `system_probe` migration in `backend/alembic/versions/0001_system_probe.py` with the exact columns from data-model.md `system_probe.id`, `system_probe.label`, `system_probe.payload`, `system_probe.created_at`
- [X] T014 [P] Create the SQLAlchemy model in `backend/app/models/system_probe.py` mirroring data-model.md `system_probe` (UUID primary key, `VARCHAR(100)` label, JSONB payload default `{}`, server-default `created_at`)
- [X] T015 [P] Implement storage validation in `backend/app/services/storage.py` enforcing data-model.md invariants: attachment area writable, legacy-import area readable, both must exist; report the failing area name; expose free disk bytes for the attachment volume
- [X] T016 [P] Implement part aggregation in `backend/app/services/status.py` producing `running`/`failed`/`unknown` per data-model.md and contracts/http-api.md `GET /api/status`, including `server_time` and `disk_free_bytes`
- [X] T017 [P] Implement `GET /healthz` and `GET /readyz` in `backend/app/api/health.py` exactly as contracts/http-api.md defines them
- [X] T018 [P] Implement `POST /api/probe`, `GET /api/probe/{id}`, and `GET /api/probe/latest` in `backend/app/api/probe.py` with data-model.md `system_probe.label` (trimmed, 1–100) and `system_probe.payload` (≤4 KB) validation and the status codes in contracts/http-api.md
- [X] T019 Wire the FastAPI app and routers in `backend/app/main.py`, including `/api/status` from `backend/app/api/status.py` and startup/shutdown logging (depends on T016–T018)
- [X] T020 Create `backend/Dockerfile` and `backend/entrypoint.sh`; the entrypoint runs the preflight storage validation and Alembic upgrade, exits non-zero naming the failing area, and only then starts uvicorn (FR-006, SC-007)
- [X] T021 [P] Create `frontend/Dockerfile` and `frontend/nginx.conf` to build the Vite bundle and serve it, per contracts/compose-stack.md
- [X] T022 [P] Create the frontend shell `frontend/src/main.tsx`, `frontend/src/App.tsx`, `frontend/src/lib/api.ts` (typed `fetchStatus`, `writeProbe`, `readProbe`, `readLatestProbe`), and `frontend/index.html`
- [X] T023 Create `docker-compose.yml` with `preflight`, `db`, `backend`, `frontend`, `caddy`; named volumes `pgdata`, `caddy_data`, `caddy_config`; bind mounts for attachments/legacy-import; only caddy publishing 80/443; healthchecks, restart policies, and startup ordering per contracts/compose-stack.md
- [X] T024 Create `scripts/start.ps1`, `scripts/stop.ps1`, and `scripts/status.ps1` implementing the exit-code contract in contracts/operator-scripts.md
- [X] T025 [P] Write foundational contract tests in `backend/tests/contract/test_health_status_probe.py` asserting every response shape and status code in contracts/http-api.md, plus `backend/tests/unit/test_storage_validation.py` and `backend/tests/unit/test_probe_validation.py` (must fail before T017–T019 are complete)

**Checkpoint**: Foundation ready — the stack can run, report health, and prove writes; user stories can proceed in parallel.

---

## Phase 3: User Story 1 - Bring the Whole System Online on the Office Network (Priority: P1) 🎯 MVP

**Goal**: One documented startup brings every part up healthy and the web interface responds from
another machine on the LAN.

**Independent Test**: From a clean host follow `docs/RUNBOOK.md`, then open the system address from a
second LAN machine and see all parts healthy.

### Tests for User Story 1

- [X] T026 [P] [US1] Write `tests/acceptance/test_startup_and_health.py` that runs `scripts/start.ps1` equivalents, waits for health, and asserts SC-001/SC-002 (all parts healthy within 180 s, no per-service edits)

### Implementation for User Story 1

- [X] T027 [P] [US1] Build the status page in `frontend/src/pages/StatusPage.tsx` rendering every part state, `server_time`, `disk_free_bytes`, and the `failed` state with the area name
- [X] T028 [US1] Wire `StatusPage` into `frontend/src/App.tsx` with a 10-second refresh and a visible "system reachable" indicator
- [X] T029 [P] [US1] Document startup, stop, status, and the first-run check in `docs/RUNBOOK.md` per quickstart.md steps 1–4
- [X] T030 [US1] Add failure surfacing so `scripts/status.ps1` prints the failing service and last error line, matching quickstart.md step 9 (port occupied, stopped part)

**Checkpoint**: US1 is independently demonstrable; the platform is the MVP.

---

## Phase 4: User Story 2 - Use the System from a Phone Camera over a Secure Connection (Priority: P1)

**Goal**: A phone on the LAN opens the system with no security warning and camera permission prompts on
demand.

**Independent Test**: Install the exported root certificate on a phone, open the address, and confirm no
warning plus a camera prompt.

### Tests for User Story 2

- [X] T031 [P] [US2] Write `tests/acceptance/test_tls_trust.py` asserting the served chain validates against the exported `root.crt`, covers `SITE_ADDRESS` and optional `SITE_IP`, and that `GET /` over HTTPS returns 200

### Implementation for User Story 2

- [X] T032 [US2] Finalize `Caddyfile` TLS settings (explicit `tls internal`, HSTS off for LAN, no admin endpoint) and verify `docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt` succeeds as documented in research D4
- [X] T033 [P] [US2] Implement `scripts/export-ca.ps1` copying the root certificate to `${DATA_ROOT}\caddy-root.crt` and optionally installing it locally with `-Install`
- [X] T034 [P] [US2] Write `docs/DEVICE-TRUST.md` with Windows (`certutil -addstore -f "ROOT"`), Android, and iOS steps plus the certificate fingerprint recorded from `export-ca.ps1`
- [X] T035 [P] [US2] Add `frontend/src/components/CameraCheck.tsx` that requests camera permission only after the page is served over HTTPS and shows a clear message when the origin is insecure
- [X] T036 [US2] Document the TLS/trust workflow and the "no camera until secure" rule in `docs/RUNBOOK.md` per quickstart.md step 3

**Checkpoint**: US1 and US2 both work; a phone can be trusted and camera-eligible.

---

## Phase 5: User Story 3 - Keep All Persisted Data Through Restarts and Upgrades (Priority: P2)

**Goal**: Probe markers and files survive restart, rebuild, and staged legacy files survive restart.

**Independent Test**: Write a probe, place a managed test file, restart and rebuild, then read both back.

### Tests for User Story 3

- [X] T037 [P] [US3] Write `tests/acceptance/test_persistence_restart.py` that writes a probe and a test file, runs `docker compose restart` and `docker compose up -d --build`, and asserts SC-004 (10 cycles, zero loss, legacy staging intact)

### Implementation for User Story 3

- [X] T038 [P] [US3] Build `frontend/src/components/ProbePanel.tsx` to write a labelled probe and read the latest probe back, showing id and `created_at`
- [X] T039 [US3] Render `ProbePanel` on `frontend/src/pages/StatusPage.tsx` and ensure the page still loads when the probe store is empty
- [X] T040 [US3] Add a restart/rebuild verification section to `docs/RUNBOOK.md` including the managed-file check for the attachment and legacy-import areas (quickstart.md step 5)
- [X] T041 [US3] Confirm in `docker-compose.yml` that `pgdata`, attachment, and legacy mount targets are exactly as contracts/compose-stack.md specifies, and add a `scripts/status.ps1` line showing the mount paths

**Checkpoint**: US3 is independently verifiable with stable data across maintenance.

---

## Phase 6: User Story 4 - Operate Normally Without Internet Access (Priority: P2)

**Goal**: The status page and probe work with the server's internet link down, including after a
restart.

**Independent Test**: Disable outbound internet, keep the LAN up, and complete the status/probe session.

### Tests for User Story 4

- [X] T042 [P] [US4] Write `tests/acceptance/test_offline_operation.py` that blocks outbound traffic (host firewall rule or network isolation), restarts the stack, and asserts SC-005 (status view, probe write, probe read all succeed)

### Implementation for User Story 4

- [X] T043 [P] [US4] Implement the `offline_ok` signal in `backend/app/services/status.py` and expose it in `GET /api/status` per contracts/http-api.md, without making any outbound call
- [X] T044 [US4] Ensure `frontend/src` loads no external fonts, CDNs, or analytics, and display an "offline-capable" badge on `frontend/src/pages/StatusPage.tsx` driven by `offline_ok`
- [X] T045 [US4] Document the offline verification procedure and Windows Firewall guidance in `docs/RUNBOOK.md` (quickstart.md step 6)

**Checkpoint**: US4 proves local-first operation.

---

## Phase 7: User Story 5 - Back Up and Restore the System Before Handover (Priority: P3)

**Goal**: Nightly and on-demand backups produce restorable sets with 30-day retention, and a restore
returns the system to a backed-up state.

**Independent Test**: Run a backup, add a probe, restore, and confirm the probe is gone and the earlier
state is back with files readable.

### Tests for User Story 5

- [X] T046 [P] [US5] Write `tests/acceptance/test_backup_restore.py` covering SC-006/SC-010: manifest matches contracts/backup-manifest.schema.json, 30 sets retained, restore returns to the backed-up state, and a failed destination yields a `failed` manifest with no valid-looking set

### Implementation for User Story 5

- [X] T047 [US5] Implement the backup core in `scripts/backup.ps1`: create `<timestamp>.partial`, run `pg_dump -Fc`, copy attachment and legacy trees, rename on success only (contracts/operator-scripts.md)
- [X] T048 [US5] Implement manifest writing and retention in `scripts/backup.ps1` using every required field of contracts/backup-manifest.schema.json (`schema_version`, `set_name`, `status`, `started_at`, `finished_at`, counts), and prune `complete` sets beyond data-model.md `Configuration (`.env`)` `BACKUP_RETENTION_DAYS`, never pruning `failed` or `.partial` sets
- [X] T049 [US5] Implement `scripts/restore.ps1` with the pause → `pg_restore --clean --if-exists` → file restore → start → verify sequence, `-Force` confirmation, and refusal on a non-`success` manifest
- [X] T050 [US5] Implement `scripts/register-tasks.ps1` registering the boot task (`Docker Desktop.exe --headless`, highest privileges, 30 s delay) and the nightly backup task at `.env` `BACKUP_TIME`
- [X] T051 [P] [US5] Create `tests/acceptance/generate_scale_data.py` generating an 8,000-record-scale synthetic dataset into the probe table and placeholder attachment files, with a cleanup flag
- [X] T052 [US5] Document backup, retention, restore, and the drill checklist in `docs/RUNBOOK.md`, and record last successful set plus restore-drill date (quickstart.md steps 8 and 10)

**Checkpoint**: All five user stories are independently functional.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Hardening, evidence, and cross-cutting verification

- [X] T053 [P] Add Windows Firewall restriction steps/script (`docs/RUNBOOK.md` and `scripts/status.ps1` guidance) so only 80/443 are reachable and `backend`/`db` are never published (plan contracts/compose-stack.md)
- [X] T054 [P] Add explicit Phase 2 removal markers in `backend/app/api/probe.py` and `backend/app/api/status.py` comments noting the unauthenticated diagnostic surface must be placed behind authentication (plan Complexity Tracking)
- [X] T055 [P] Complete `docs/RUNBOOK.md` handover evidence: host, fixed address, Docker Desktop version, certificate fingerprint, backup schedule, SC-001–SC-010 sign-off table
- [X] T056 [P] Run all lint and test commands in `backend/` and `frontend/` (`ruff check`, `pytest`, `npm run lint`, `npm run test`) and fix failures
- [ ] T057 Execute every step of `quickstart.md` on the reference Windows host and record actual results against each SC
- [X] T058 Verify constitution gates: no customer/house-number/attachment/Excel tables or endpoints exist (`backend/app/models/`, `backend/app/api/`), and the 30 MB constant is not implemented early

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: Depends on Setup — blocks every user story
- **User Stories (Phases 3–7)**: All depend on Foundational
  - Recommended order: US1 → US2 → US3 → US4 → US5 (by priority)
  - US2, US3 can run in parallel after Foundational if staffed
  - US4 and US5 reuse the probe endpoint from Foundational; no dependency on US3's UI
- **Polish (Phase 8)**: Depends on all delivered stories

### User Story Dependencies

- **US1 (P1)**: Independent after Foundational — delivers the MVP
- **US2 (P1)**: Independent after Foundational — adds TLS trust; does not require US1's UI
- **US3 (P2)**: Independent after Foundational — probe API already exists
- **US4 (P2)**: Independent after Foundational — uses probe API, no US3 dependency
- **US5 (P3)**: Independent after Foundational — backup/restore uses probe API for verification only

### Within Each User Story

- Contract/acceptance tests first (they must fail before implementation)
- Backend service changes before endpoint wiring, endpoints before UI
- Story complete and its checkpoint verified before starting the next priority

### Parallel Opportunities

- Setup tasks T002–T008 run in parallel after T001
- Foundational `[P]` tasks T010, T011, T014, T015, T016, T017, T018, T021, T022, T025 can run in parallel once config (T009) and skeleton exist
- After Foundational: US1 and US2 test tasks (T026, T031) and implementation tasks in different files run in parallel
- Within US2: T033, T034, T035 are independent files
- Within US5: T051 is independent of T047–T050

---

## Parallel Example: User Story 2

```bash
# Once Foundational is complete, run these together:
Task: "Implement scripts/export-ca.ps1"
Task: "Write docs/DEVICE-TRUST.md"
Task: "Add frontend/src/components/CameraCheck.tsx"
```

## Parallel Example: Foundational

```bash
# Independent files after T009 config exists:
Task: "Implement backend/app/services/storage.py"
Task: "Implement backend/app/services/status.py"
Task: "Implement backend/app/api/health.py"
Task: "Implement backend/app/api/probe.py"
Task: "Create frontend/Dockerfile and frontend/nginx.conf"
```

---

## Implementation Strategy

### MVP First (User Story 1 only)

1. Complete Setup (T001–T008)
2. Complete Foundational (T009–T025) — the platform must run
3. Complete US1 (T026–T030)
4. **STOP and VALIDATE**: run quickstart.md steps 1–4; confirm SC-001/SC-002
5. Demo/handover the reachable status page

### Incremental Delivery

1. Platform + US1 → reachable system with health view (MVP)
2. Add US2 → trusted HTTPS and camera eligibility on phones
3. Add US3 → persistence proven across restart/rebuild
4. Add US4 → offline operation proven
5. Add US5 → nightly backup, retention, restore drill
6. Polish → hardening, evidence, full quickstart validation

### Scope Guard

This phase must not create customer, attachment, Excel, user, or permission features. If a task seems
to need them, stop: it belongs to Phase 2–4 of the project, not this task list.

---

## Notes

- `[P]` means different files with no dependency on unfinished tasks
- Tests include the failing path (storage missing, bad manifest, offline) because those are the phase's
  primary risks
- Commit after each task or logical group; carry spec IDs (FR/SC) in commit messages
- Do not use `docker compose down -v` outside the documented reset procedure
