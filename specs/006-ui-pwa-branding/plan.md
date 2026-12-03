# Implementation Plan: Classic Warm UI, Installable PWA & Custom Branding

**Branch**: `006-ui-pwa-branding` | **Date**: 2026-11-25 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/006-ui-pwa-branding/spec.md`

## Summary

Restyle the whole web application in a Classic Warm visual language, make it installable on iPhone and Android as a standalone app, and add an admin-managed Branding/Appearance setting for the accent color and logo. Phones become the primary shape: fixed bottom navigation, safe-area handling, large touch targets, in-app sheets instead of browser dialogs. Desktop keeps a responsive layout. Branding changes reach already-open sessions within five seconds, and the uploaded logo becomes the home-screen icon after the user removes and re-adds the installed app.

The work is presentation and administration only. Customer, attachment, scan, Excel, permission, and backup behaviour are unchanged. Branding is one central record in PostgreSQL — including the logo and generated icon sizes — so the existing database backup and restore already cover it. The installed app caches only the interface shell; customer data is never cached on the device.

## Technical Context

**Language/Version**: Python 3.12 (backend); TypeScript 5.5 with React 18.3 (frontend); PowerShell 7 (operator scripts)

**Primary Dependencies**: Existing FastAPI, SQLAlchemy 2, Alembic, Pydantic 2, PostgreSQL 16; React 18, React Router 6, Vite 5, Tailwind CSS 3, Vitest. New frontend dependencies: `@radix-ui/react-dialog` (accessible sheets), `lucide-react` (icon set, tree-shaken), `vite-plugin-pwa` (build-time service worker; its static manifest is disabled because the backend serves the dynamic manifest). No new backend runtime dependency: PNG header validation and WCAG contrast maths are implemented in-house.

**Storage**: PostgreSQL singleton `branding` row holding the accent color, normalized logo PNG, four generated icon PNGs, a version counter, and the updating administrator. No file-store change; the existing `pg_dump`/`restore.ps1` path covers branding. Existing attachment and import staging directories are untouched.

**Testing**: pytest unit and API-integration tests for branding validation, authorization, ETag/304, reset, and icon serving; Vitest + Testing Library for navigation, sheets, branding polling, and the admin branding page; existing acceptance suite for regressions; manual install and accessibility checks on an iPhone and an Android phone.

**Target Platform**: Windows 10/11 Pro reference server running Docker Compose; LAN clients on iOS Safari 15+, Android Chrome, and Windows Chrome/Edge. HTTPS is already provided by Caddy on the LAN.

**Project Type**: Web application (existing `backend/` and `frontend/`).

**Performance Goals**: Core screens interactive within 2 seconds on the office network; branding poll every 3 seconds with ETag (mostly 304s) so a change is visible within the 5-second requirement; no regression to the 8,000-customer search and listing targets; installed shell loads from cached static assets.

**Constraints**: LAN-only, no internet for normal use or installation; HTTPS required for the installable app and camera; no customer data cached on the device; branding writes are administrator-only and backend-enforced; public branding reads expose appearance only; the 30 MB, attachment, Excel, house-number, and permission rules are unchanged; the 5-second live update carries appearance data only.

**Scale/Scope**: One office, one branding record, roughly 10–50 sessions/devices; five mobile destinations plus More; all existing pages restyled; one new admin Branding/Appearance page.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Standard | Gate | Status |
|---|---|---|
| I. Local-First LAN & Docker Operation | Operate and verify on the LAN without internet; persistent data; local HTTPS for camera | PASS — service worker caches only the shell; `/api` is network-only; no external services; existing local HTTPS is used for install and camera |
| II. House Number Identity & Normalization | Canonical identity and natural order unchanged | PASS — no customer-model or normalisation change |
| III. Multi-Attachment Integrity & 30 MB Limit | Exact boundary and one-PDF scan behaviour preserved | PASS — scanner is restyled only; upload/scan limits and PDF assembly are untouched |
| IV. Non-Destructive Excel Sync & Resilient File Ingestion | Export/import and issue reporting unchanged | PASS — no Excel service or contract change |
| V. Explicit Role & Granular Permission Enforcement | Backend-enforced permissions; public file links scoped | PASS — branding writes reuse `require_admin`; public branding read returns appearance only; existing permission checks untouched |
| Quality, Performance & Reliability | 8,000+ records responsive; predictable errors; backup discipline | PASS — core screens within 2 s; lightweight 3 s poll; branding row and blobs are in PostgreSQL and therefore in the existing DB backup/restore |
| Backup Discipline | Database and attachment backups documented and supported | PASS — logo and icon blobs live in the branding table, covered by `pg_dump`; no new mount to back up |

**Gate result**: PASS. No violations and no exceptions.

**Post-design re-check (after Phase 1 artifacts)**: PASS, unchanged. The design adds presentation, installation metadata, and one admin-managed table; it does not alter customer, attachment, authentication, import, or backup behaviour.

## Project Structure

### Documentation (this feature)

```text
specs/006-ui-pwa-branding/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── branding-api.md
│   ├── pwa-manifest.md
│   └── ui-shell.md
└── tasks.md              # Phase 2 output (/speckit.tasks, not created here)
```

### Source Code (repository root)

```text
backend/
├── alembic/versions/0006_branding.py
├── app/
│   ├── assets/branding/            # committed default PNG icons (180/192/512/maskable)
│   ├── api/branding.py             # public read + manifest/icons; admin write/reset
│   ├── models/branding.py
│   ├── schemas/branding.py
│   ├── services/branding.py        # validation, contrast, version, defaults
│   └── main.py                     # register the branding router
└── tests/
    ├── unit/test_branding_validation.py
    └── integration/test_branding_api.py

frontend/
├── index.html                      # viewport-fit, manifest, Apple meta, theme colors
├── vite.config.ts                  # VitePWA configuration
├── tailwind.config.ts              # Classic Warm tokens via CSS variables
├── src/
│   ├── index.css                   # tokens, base styles, safe areas, dark variant
│   ├── App.tsx                     # providers, app shell, routes
│   ├── components/
│   │   ├── AppShell.tsx
│   │   ├── TopBar.tsx
│   │   ├── BottomNav.tsx
│   │   ├── MoreSheet.tsx
│   │   ├── Logo.tsx
│   │   ├── ui/                     # Button, Card, Field, Chip, Sheet, Toast, EmptyState, Skeleton
│   │   └── (existing components restyled: tables as cards on phones, forms, scanner)
│   ├── lib/
│   │   ├── branding.tsx            # provider, 3 s poll, CSS variables, live updates
│   │   ├── brandingApi.ts
│   │   ├── brandingIcons.ts        # canvas generation of 180/192/512/maskable PNGs
│   │   ├── color.ts                # WCAG contrast and dark-accent derivation
│   │   ├── dialog.tsx              # accessible confirm/prompt/toast provider
│   │   └── useMediaQuery.ts
│   └── pages/
│       ├── BrandingPage.tsx        # new admin appearance settings
│       └── (existing pages restyled: Login, Change Password, Customers, Customer Detail,
│            Excel Sync, Users, Status)
└── tests/                          # updated and new component tests

scripts/                            # no backup change required: branding is in PostgreSQL
Caddyfile                           # no change: /api/branding/* already matches /api/*
frontend/nginx.conf                 # cache headers for the shell and static assets
```

**Structure Decision**: Keep the existing frontend/backend split. Branding data and validation live in the backend so authorization, contrast, and versioning are enforced server-side and covered by the existing database backup. The frontend owns presentation, the 3-second poll, CSS-variable application, and client-side rasterization of the uploaded logo into installable icon sizes. Dynamic manifest and icon endpoints sit under `/api/branding`, which Caddy already proxies, so no proxy change is needed.

## Complexity Tracking

No constitution violations. Design choices worth recording:

| Choice | Why | Simpler alternative rejected because |
|---|---|---|
| Branding row (including logo/icons) in PostgreSQL | Existing backup/restore already covers it; one central record; atomic updates | A new bind-mounted folder would require backup and restore script changes and risks losing the logo |
| Client-side canvas rasterization of the logo | Supports PNG, JPEG, and SVG without server image libraries or system packages; generates exact icon sizes | Adding Pillow/cairosvg to the backend for SVG adds system dependencies and a larger container |
| 3-second poll with ETag/304 for live branding | Meets the 5-second requirement on a LAN with minimal infrastructure; appearance payload is tiny | SSE/WebSocket adds connection lifecycle, reconnection, and proxy considerations for little gain at this scale |
| Dynamic manifest and icon endpoints under `/api/branding` | The uploaded logo can become the home-screen icon after a re-add; one source of truth | A static manifest would freeze the packaged icon and break the clarified icon requirement |
| Radix Dialog styled as a bottom sheet/centred dialog | Accessible focus trap, escape, and ARIA out of the box; small dependency | A hand-written focus trap is easy to get wrong and would need its own accessibility tests |
| One admin accent with a derived dark variant | Keeps the single-color admin choice while meeting dark-mode contrast | Requiring two colors doubles the admin input and the validation surface |
| Keep React/Tailwind/Vite | No migration risk; tokens can express Classic Warm | A new UI framework or native app is out of scope and would break the existing test suite |

## Phase 0 and Phase 1 outputs

- `research.md` records the chosen tokens, PWA and icon strategy, branding storage, live-update mechanism, contrast rules, and dialog approach.
- `data-model.md` defines the singleton Branding Profile and its validation.
- `contracts/branding-api.md`, `contracts/pwa-manifest.md`, and `contracts/ui-shell.md` define the external and UI contracts.
- `quickstart.md` defines runnable validation scenarios for design, dialogs, branding, installation, accessibility, and regressions.

## Post-Design Constitution Re-check

PASS. The design keeps the LAN-first and offline model, does not touch house-number, attachment, Excel, or permission rules, enforces branding writes with the existing administrator role, and stores branding in the database so the existing backup and restore remain complete.
