# Quickstart & Acceptance Guide: Customer Records, Attachments & Mobile Scanning

**Feature**: `003-customers-attachments-scan` | **Date**: 2026-11-23

A run/validation guide. Field rules live in [`data-model.md`](data-model.md); API shapes in
[`contracts/`](contracts/).

## Prerequisites

- Phase 2 stack running with an administrator signed in, and the Phase 2 tests green.
- At least one standard account with `customers.view/create/edit/delete` and another with only
  `customers.view` plus no attachment permission.
- A phone on the office network with the Phase 1 root certificate trusted (camera needs HTTPS).
- About 500 MB free on the data drive for boundary and scan tests.

## 1. Permissions to prepare

| Account | Permissions | Purpose |
|---|---|---|
| `staff.full` | customers.view/create/edit/delete; attachments.view/upload/delete | Full customer and document flow |
| `staff.customers` | customers.view/create/edit/delete only | Proves attachment metadata is hidden |
| `staff.viewer` | customers.view | Read-only checks |

## 2. Customer list, search, and paging (SC-001, SC-002)

1. Open **Customers**. Confirm natural order (`40`, `41`, `41-1`, ..., `43-6`, `44`, `44-6`) and a
   total count.
2. Search a house number (`43`), a name fragment, and a note fragment; confirm only matches appear.
3. Move through pages and confirm no record is missing or duplicated.

Scale check:

```powershell
docker compose run --rm --no-deps -e TEST_DATABASE_URL=... backend python -m pytest tests/integration/test_customer_search_scale.py -q
```

Expected: 8,000 records and 95th-percentile first-page search under 1 second.

## 3. Create, edit, delete (SC-003)

1. Create a customer with `43 -- 6`; confirm the list shows it once and the raw value is preserved.
2. Create another with `43-6`, `43 - 6`, or `43 -- 6`; expect a clear duplicate message naming the
   first customer, with no new row.
3. Edit the name and notes; confirm the change persists.
4. Edit the house number to an existing one; expect refusal and an unchanged record.
5. Delete the customer; confirm the warning explains documents will also be removed.

## 4. Attachment upload and the 30 MB boundary (SC-004, SC-005)

On a customer record:

1. Upload a PDF and a JPEG; confirm both are listed with name, size, type, source, and uploader.
2. Upload an unsupported file (for example `.exe`) and an empty file; confirm each is rejected with
   its reason and nothing is stored.
3. Batch test: select a valid PDF, an oversized PDF, and a `.txt`; confirm the valid file is stored and
   the other two are reported individually.

Boundary test:

```powershell
# exactly 30 MB — must be accepted
fsutil file createnew exactly-30mb.pdf 31457280
# one byte over — must be rejected
fsutil file createnew over-30mb.pdf 31457281
```

Upload each as a PDF-named file; expected: the first is stored, the second is rejected as
`file_too_large`.

## 5. Open, download, and delete attachments (SC-010)

1. Open a PDF/image attachment: it renders in the browser.
2. Open a DOCX/XLSX attachment: it downloads with the original file name.
3. Delete an attachment after confirmation; confirm the list refreshes and the file is gone from
   `D:\CustomerRecords\attachments\<customer-id>\`.
4. Delete a customer with documents as `staff.full`; confirm the customer and files are gone with no
   leftovers in the customer directory.
5. Repeat as a user with `customers.delete` but not `attachments.delete`; expect 403 naming
   `attachments.delete` and no change.

## 6. Phone scan to one PDF (SC-006, SC-012)

On a phone:

1. Open a customer, choose **Scan**; allow camera access.
2. Capture three pages. Crop one to the paper edges and enable enhancement on another.
3. Reorder pages and remove then re-add one.
4. Save. Confirm one PDF is attached with source `camera_scan` and the page count matches the review.
5. Open the PDF and confirm the cropped/enhanced pages look right and the order is correct.
6. In a test environment, force a very large scan (many pages); confirm guidance appears and nothing
   is uploaded.

Camera-denied check: refuse camera permission; expected: a clear message and no upload attempt.

## 7. Public direct links (SC-007, SC-008, SC-011)

1. Copy an attachment's direct link from its row.
2. Open it in a private browser window with no session; confirm the document opens without sign-in and
   only that file is shown.
3. Try a guessed or truncated token; expect a plain not-found page with no other data.
4. Delete the attachment; reopen the old link; expect not-found.
5. Restart the stack (`docker compose restart`), then reopen a remaining link; expect the same file.

## 8. Permissions (SC-009, SC-014)

Sign in as `staff.customers` (no attachment permissions) and open a customer:

- The customer fields render; no attachment names, sizes, labels, or links are visible, and a message
  explains the missing permission.
- Attempt an upload; expect a refusal naming `attachments.upload`.
- Attempt a customer delete where documents exist; expect a refusal naming `attachments.delete`.

Sign in as `staff.viewer` and attempt create/edit/delete; each must be refused with the missing
permission and change nothing.

## 9. Test commands

```powershell
# Backend
docker compose run --rm --no-deps -e TEST_DATABASE_URL=... backend python -m pytest -q
# Frontend
cd frontend; npm run test; npm run lint; npm run build
# Acceptance (stack running)
TEST_DATABASE_URL=... pytest tests/acceptance -q
```

## 10. Handover evidence

Record in `docs/RUNBOOK.md` section 12: customer count, attachment count, 30 MB boundary result,
search timing, scan test date and device, public-link check, permission matrix check, and results for
SC-001 through SC-014. Update the backup evidence to confirm the attachment directory is included.
