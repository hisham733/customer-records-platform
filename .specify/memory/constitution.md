<!--
Sync Impact Report
==================
Version change: unversioned scaffold (template placeholders) -> 1.0.0
Rationale: First ratification of project-specific governance. MAJOR is not applicable
  because no prior ratified principles exist; 1.0.0 marks the initial adoption.

Modified principles:
  - [PRINCIPLE_1_NAME] -> I. Local-First LAN & Docker Operation
  - [PRINCIPLE_2_NAME] -> II. House Number Identity & Normalization
  - [PRINCIPLE_3_NAME] -> III. Multi-Attachment Integrity & 30 MB Limit
  - [PRINCIPLE_4_NAME] -> IV. Non-Destructive Excel Sync & Resilient File Ingestion
  - [PRINCIPLE_5_NAME] -> V. Explicit Role & Granular Permission Enforcement

Added sections:
  - Quality, Performance & Reliability Standards
  - Amendment Process

Removed sections:
  - None (template placeholder sections were populated, not removed)

Deferred TODOs:
  - None. All placeholders resolved; ratification date supplied as the adoption date.

Deferred non-governance intents:
  - None. All user input was governance content.
-->

# Customer Records & Document Attachment System Constitution

## Core Principles

### I. Local-First LAN & Docker Operation

The system MUST be deployable and operable on a Local Area Network (LAN) via Docker Compose
without requiring external internet access for normal day-to-day usage.

All persistent data (database files, uploaded/scanned attachments, and legacy import staging
directories) MUST reside in persistent Docker volumes or bind mounts so that data survives
container restarts, upgrades, and rebuilds.

Local HTTPS/TLS MUST be enabled in the LAN environment so that mobile browsers can access device
cameras (`getUserMedia`) reliably.

**Rationale**: The system replaces manual phone-to-PC workflows inside a single site. Internet
outages and container rebuilds must never interrupt daily operation or lose documents, and camera
capture in browsers is blocked on insecure origins.

### II. House Number Identity & Normalization

A customer record's deduplication identity MUST be governed by `canonical_house_number`, enforced
with a `UNIQUE` constraint in the database.

House numbers MUST support numeric base values and sub-unit segments (for example `40`, `41`,
`41 - 1`, `43 -- 6`, and `44--6`).

Normalization MUST collapse consecutive hyphens (`--`, `---`) into a single hyphen (`-`), strip
whitespace around hyphens, and trim leading and trailing spaces (for example `43 -- 6` and `44--6`
normalize to `43-6` and `44-6`).

The system MUST preserve the original input as `raw_house_number` for reference and display, while
using `canonical_house_number` for uniqueness checks, deduplication, and synchronization matching.

**Rationale**: House number is the only stable key across ~8,000 legacy records; inconsistent
hyphen/space entry would otherwise create duplicates that fragment attachments and history.

### III. Multi-Attachment Integrity & 30 MB Limit

Each customer record MUST support multiple attachments over time, including housing rent receipts,
contracts, PDFs, images, and other supported document types.

Every individual file uploaded, scanned into PDF, or ingested during Excel import MUST NOT exceed
30 MB (31,457,280 bytes). Files exceeding 30 MB MUST be rejected with a clear error message.

Mobile camera scanning MUST support capturing one or multiple pages, cropping and enhancing
readability, and compiling the captured pages into a single PDF before upload.

**Rationale**: The 30 MB cap is the agreed storage and transfer ceiling per file; a single canonical
limit keeps upload, import, and validation paths consistent and predictable.

### IV. Non-Destructive Excel Sync & Resilient File Ingestion

Exported Excel (`.xlsx`) files MUST include customer data and direct HTTP links that open
attachments cleanly in a browser on the LAN.

Importing or synchronizing Excel data MUST NOT silently delete existing customer attachments.

When an imported Excel file references legacy local files or hyperlinks, the system MUST attempt to
copy valid files (at or below 30 MB) into managed system storage and assign permanent system links.

Missing files, broken paths, oversized files, or invalid rows during Excel import MUST be recorded in
an import issue report rather than aborting valid rows across the dataset (~8,000+ records).

**Rationale**: Excel is the bridge from the legacy workflow; a single bad row or missing path must
never cost a whole import or destroy documents already attached.

### V. Explicit Role & Granular Permission Enforcement

The system MUST support an `admin` role with full administrative control, including creating and
managing users, assigning admin or standard user roles, and configuring granular permissions (what
each user can and cannot do).

Every protected read, write, upload, delete, export, import, and user-management action MUST enforce
authentication and explicit permission checks on the backend, never relying solely on frontend UI
hiding.

Direct attachment links intended for Excel usage MUST remain scoped appropriately without exposing
administrative or user-management endpoints.

**Rationale**: Hiding controls in the UI is not access control. Only backend enforcement can be
verified, and public file links must not become a path to administrative surfaces.

## Quality, Performance & Reliability Standards

**Scale Readiness**: Search, filtering, natural house-number sorting, and pagination MUST remain
responsive across at least 8,000+ customer records and tens of thousands of attachments.

**Predictable Error Handling**: Validation failures, duplicate house numbers, oversized files
(over 30 MB), and missing legacy files during import MUST return clear, actionable feedback.

**Backup Discipline**: Automated backup procedures for both the database and the attachments storage
directory MUST be documented and supported before production handover.

## Amendment Process

Changes to core limits (such as the 30 MB file cap), house-number normalization rules,
authentication/permission behavior, or storage architecture MUST be documented in `spec.md` and
`plan.md` first, and reflected in `tasks.md` prior to implementation.

Any exception to this constitution requires explicit approval and an updated specification.

## Governance

This constitution supersedes all other practices for this project. When guidance elsewhere conflicts
with this document, this document wins.

Amendments MUST follow the Amendment Process above and MUST update this file, including an increment
to `CONSTITUTION_VERSION` under semantic versioning:

- **MAJOR**: backward-incompatible governance changes, or removal/redefinition of a principle.
- **MINOR**: a new principle or section, or materially expanded guidance.
- **PATCH**: clarifications, wording fixes, and non-semantic refinements.

All specifications, plans, task lists, code reviews, and pull requests MUST verify compliance with
these principles. Complexity that conflicts with a principle must be justified against it or
rejected. `spec.md`, `plan.md`, and `tasks.md` are the runtime guidance documents and MUST stay
consistent with this constitution.

**Version**: 1.0.0 | **Ratified**: 2026-11-23 | **Last Amended**: 2026-11-23
