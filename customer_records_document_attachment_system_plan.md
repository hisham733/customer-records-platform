# Implementation Plan: Customer Records & Document Attachment System

## 1. Summary & Technical Context

A local-network (LAN) web application deployed via Docker that replaces manual phone-to-PC photo transfers and manual Excel hyperlink management for ~8,000+ customer records. The system enables multi-device access (desktop and mobile), mobile camera multi-page document scanning into a single PDF, multiple attachments per customer (up to 30 MB per file), strict house-number deduplication with automatic normalization, granular role-based permissions managed by an Admin, and bidirectional Excel export/import with automated ingestion of legacy local file links.

* **Deployment Environment:** Docker Compose on Local Area Network (LAN) with local HTTPS (required for mobile browser camera `getUserMedia` access).
* **Backend:** Python 3.12 + FastAPI (async REST API, Excel parsing/generation via `openpyxl`/`pandas`, background file ingestion).
* **Frontend:** React + TypeScript + Tailwind CSS (responsive desktop & mobile UI, client-side multi-page document scan, perspective crop/contrast enhancement, and PDF compilation via `pdf-lib`).
* **Database:** PostgreSQL 16 (relational integrity, JSONB for dynamic extra customer columns and granular user permissions, indexed search across 8,000+ records).
* **Reverse Proxy:** Caddy (automatic local HTTPS/TLS termination and routing).
* **Storage:** Persistent Docker bind mounts/volumes for PostgreSQL data, structured attachment storage, and a mounted legacy import folder.

---

## 2. Core Domain Rules & Architecture Decisions

### 2.1 House Number Uniqueness & Normalization

* **Deduplication Key:** `canonical_house_number` is enforced as `UNIQUE` across all customer records to prevent duplicate entries.
* **Normalization Rule:**
  * Collapse consecutive hyphens (`--`, `---`) into a single hyphen (`-`).
  * Strip whitespace around hyphens and trim leading/trailing spaces (e.g., `43 -- 6`, `44--6`, and `44 - 6` normalize to `43-6` and `44-6`).
  * Preserve `raw_house_number` for display/reference while enforcing uniqueness and matching on `canonical_house_number`.
* **Natural Sorting:** Sort house numbers numerically by base and sub-unit segments (`40`, `41`, `41-1`, `42`, `43`, `43-1`, ..., `43-6`, `44`, `44-6`).

### 2.2 Attachments & Mobile Scan-to-PDF

* **Multi-Attachment Support:** One-to-many relationship (`customers` 1 -> N `attachments`), supporting multiple document types (images, PDFs, office files) up to **30 MB** (`31,457,280` bytes) per file.
* **Scan-to-PDF Flow:** Mobile browser captures 1..N pages via camera -> applies crop & document contrast enhancement -> compiles pages into a single PDF -> validates `<= 30 MB` -> uploads directly to the selected customer record.
* **Direct Links for Excel Export:** Each attachment receives a unique `public_token` routed via `/f/{public_token}` so hyperlinks inside exported `.xlsx` files open directly in a browser on the LAN without login friction, while all management UI/API routes remain authenticated.

### 2.3 Bidirectional Excel Sync & Legacy File Ingestion

* **Export (**`.xlsx`**):** Exports all customer fields, `canonical_house_number`, dynamic `extra_fields`, and clickable HTTP hyperlinks to customer attachments.
* **Import & Sync (**`.xlsx`**):**
  * Matches existing customers via `canonical_house_number` (updates existing records or inserts new ones without losing previously linked attachments).
  * **Legacy Local File Ingestion:** Detects local file paths or `file://` hyperlinks in attachment columns, maps host paths to the mounted `/app/legacy-import` Docker volume, copies valid files (`<= 30 MB`) into managed storage, generates permanent system links, and outputs an import audit report listing imported counts and any broken/missing file paths.

### 2.4 Users & Granular Permissions

* **Roles:** `admin` (full system control + user/permission management) and `user` (restricted by explicit permission flags).
* **Permission Flags:**
  * `customers.view`, `customers.create`, `customers.edit`, `customers.delete`
  * `attachments.view`, `attachments.upload`, `attachments.delete`
  * `excel.export`, `excel.import`
  * `users.manage` (Admin only)

---

## 3. Project & Repository Structure

```text
project-root/
├── specs/
│   ├── spec.md                  # Functional & non-functional requirements
│   ├── plan.md                  # This architectural & implementation plan
│   └── tasks.md                 # Granular execution checklist
├── docker-compose.yml           # Caddy, Frontend, Backend, PostgreSQL services
├── caddy/
│   └── Caddyfile                # Local HTTPS reverse proxy config
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── models/              # SQLAlchemy models (User, Customer, Attachment, ImportJob)
│   │   ├── schemas/             # Pydantic request/response schemas
│   │   ├── services/
│   │   │   ├── house_number.py  # Normalization & natural sorting logic
│   │   │   ├── storage.py       # 30MB validation & filesystem storage manager
│   │   │   └── excel_sync.py    # Export, import, & legacy local file ingestion
│   │   └── api/                 # Auth, Users, Customers, Attachments, Excel, Public Files
│   ├── alembic/                 # Database migrations
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── ScannerModal.tsx # Multi-page camera capture, crop, & PDF builder
│   │   │   ├── AttachmentDropzone.tsx
│   │   │   └── CustomerTable.tsx
│   │   ├── pages/               # Login, Customers, CustomerDetail, ExcelSync, UserAdmin
│   │   └── lib/                 # API client & house number helpers
│   └── Dockerfile
└── data/                        # Host-mounted persistent directories (gitignored)
    ├── postgres/
    ├── attachments/
    └── legacy-import/
```

---

## 4. Database Schema Design

### `users`

| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK` | |
| `username` | `VARCHAR(100)` | `UNIQUE, NOT NULL` | |
| `full_name` | `VARCHAR(255)` | `NOT NULL` | |
| `password_hash` | `TEXT` | `NOT NULL` | Bcrypt/Argon2 hash |
| `role` | `VARCHAR(20)` | `NOT NULL` | `'admin'` or `'user'` |
| `permissions` | `JSONB` | `NOT NULL` | Granular boolean flags |
| `is_active` | `BOOLEAN` | `DEFAULT TRUE` | |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | |

### `customers`

| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK` | |
| `canonical_house_number` | `VARCHAR(100)` | `UNIQUE, NOT NULL, INDEX` | Normalized (`--` -> `-`, trimmed) |
| `raw_house_number` | `VARCHAR(100)` | `NOT NULL` | Original user/Excel input |
| `full_name` | `VARCHAR(255)` | `NOT NULL, INDEX` | |
| `notes` | `TEXT` | `NULLABLE` | |
| `extra_fields` | `JSONB` | `DEFAULT '{}'` | Additional dynamic Excel columns |
| `created_by` | `UUID` | `FK -> users.id` | |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | |
| `updated_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | |

### `attachments`

| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK` | |
| `customer_id` | `UUID` | `FK -> customers.id (CASCADE), INDEX` | Supports multiple files per customer |
| `label` | `VARCHAR(255)` | `NULLABLE` | e.g., "Housing Rent", "Contract" |
| `original_filename` | `VARCHAR(255)` | `NOT NULL` | |
| `stored_path` | `TEXT` | `NOT NULL` | Relative path in `/data/attachments` |
| `mime_type` | `VARCHAR(100)` | `NOT NULL` | |
| `file_size_bytes` | `BIGINT` | `CHECK (<= 31457280)` | Max 30 MB |
| `public_token` | `VARCHAR(64)` | `UNIQUE, NOT NULL, INDEX` | Direct link token for Excel export |
| `source_type` | `VARCHAR(30)` | `NOT NULL` | `'upload'`, `'camera_scan'`, `'excel_import'` |
| `uploaded_by` | `UUID` | `FK -> users.id` | |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | |

### `import_jobs` & `import_issues`

* `import_jobs`: `id`, `filename`, `status`, `total_rows`, `created_count`, `updated_count`, `files_ingested_count`, `issues_count`, `created_by`, `created_at`.
* `import_issues`: `id`, `job_id (FK)`, `row_number`, `house_number`, `issue_type` (`'missing_file'`, `'file_too_large'`, `'invalid_row'`), `details`.

---

## 5. Phased Implementation Roadmap

### Phase 1: Infrastructure, Docker & Local HTTPS

* Configure `docker-compose.yml` with PostgreSQL, FastAPI, React frontend, and Caddy reverse proxy.
* Configure local TLS/SSL certificates (`tls internal` in Caddy or `mkcert`) so mobile browsers on the LAN permit camera access over HTTPS.
* Configure persistent volumes (`./data/postgres`, `./data/attachments`, `./data/legacy-import`).

###  Phase 2: Backend Core, Normalization & Permissions

* Implement database models and Alembic migrations.
* Implement `normalize_house_number()` (`re.sub(r'\s*-+\s*', '-', value.strip())`) and enforce `UNIQUE` constraint on `canonical_house_number`.
* Implement authentication (JWT/session cookies), initial Admin bootstrap, and permission enforcement middleware/dependencies.
* Build Admin user management endpoints (`POST/PATCH /api/users`) to assign roles and toggle granular permissions.

### Phase 3: Customer CRUD, Attachments & Mobile Scan-to-PDF

* Build paginated, fast search endpoints (`GET /api/customers`) supporting search by house number, name, and notes across 8,000+ rows with natural sorting.
* Build multi-file upload endpoint (`POST /api/customers/{id}/attachments`) enforcing the 30 MB limit and public file serving endpoint (`GET /f/{public_token}`).
* Build React mobile-first `ScannerModal`: multi-page camera capture, edge/crop adjustment, grayscale/high-contrast document enhancement, and client-side PDF assembly (`pdf-lib`).

### Phase 4: Excel Export, Import & Legacy File Ingestion

* Implement `GET /api/excel/export` generating `.xlsx` with customer columns, extra JSONB fields, and clickable `HYPERLINK` cells pointing to `/f/{public_token}`.
* Implement `POST /api/excel/import` with path-prefix mapping (e.g., translating `C:\LegacyDocs\` to `/app/legacy-import/`), house-number deduplication/upsert, automated file copying (`<= 30 MB`), and downloadable/viewable import issue reports.

### Phase 5: Verification, QA & Backup Setup

* Verify multi-page mobile scan -> single PDF -> attachment linkage over LAN HTTPS.
* Verify house number normalization (`43 -- 6` -> `43-6`, `44--6` -> `44-6`) and duplicate rejection.
* Verify 30 MB boundary enforcement (accept `29.9 MB`, reject `30.1 MB`).
* Run full migration test on the 8,000-customer Excel dataset and verify direct hyperlink opening from Excel.
* Configure automated scheduled backup script for `postgres` dump and `attachments` directory.