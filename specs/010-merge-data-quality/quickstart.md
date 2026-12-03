# Quickstart & Validation: Merge & Data Quality

**Feature**: `010-merge-data-quality` | **Date**: 2026-11-26

Run-and-verify guide for customer merge and attachment PDF merge. Exact field/audit rules are in
`data-model.md`; API/format/UI details are in `contracts/`.

## Prerequisites

- Existing stack with 003 attachments, 008 audit/permissions and 009 backup.
- Administrator account plus a user with `attachments.view`, `attachments.upload` and
  `attachments.merge`.
- Two test customers with notes, extra fields, attachments and public links.
- Valid PDF, JPG and PNG test files; one corrupt/encrypted PDF for negative checks.
- The 30 MB/file policy and PDF-enabled setting known.

## Build and test

```bash
# backend (installs pypdf/Pillow)
cd backend
python -m pip install -e '.[dev]'
python -m pytest -q
ruff check .

# frontend
cd ../frontend
npm run lint
npm run test
npm run build
npm run test:e2e
```

Apply the migration/rebuild:

```bash
cd ..
docker compose up -d --build backend frontend
docker compose exec -T backend alembic upgrade head
```

## 1. Customer merge preview

1. Sign in as an administrator; open the target customer.
2. Choose **دمج عميل** and search/select a source.
3. Confirm the preview shows both house numbers, names, blocks, note presence and attachment counts.
4. Type the source house number; test a wrong value → Arabic confirmation error, no changes.
5. Confirm the warning says the source will be deleted and cannot be undone.

## 2. Customer merge result

1. Complete a valid merge.
2. Confirm target house number/name/block are unchanged.
3. Confirm target notes remain first and source notes are appended with the source-house/date label.
4. Confirm source-only extra fields appear; conflicting fields keep the target value.
5. Confirm every source document now appears under the target; open each copied public link.
6. Confirm the source is gone from list/search; its attachment links still work.
7. Open **النشاط**; confirm `customer.merged` has actor, source/target house numbers and moved count,
   and no notes.

## 3. Customer merge safety

- Try source = target → Arabic rejection.
- Remove the source from another session then retry → conflict/not-found, no partial move.
- Simulate a failed audit/move in automated tests → source, target and attachments unchanged.
- Try as a non-administrator → control hidden and backend 403.
- Confirm one source can be merged only once.

## 4. Attachment merge

1. Open a customer with at least two supported documents.
2. Select two PDFs and one JPG/PNG; use up/down to set a known order; keep/change the label.
3. Merge.
4. Confirm the new attachment:
   - is PDF;
   - has `source_type=merge`;
   - follows the chosen page order and page count;
   - uses the label and has a new public link.
5. Confirm the originals and their links remain unchanged.
6. Open Activity; confirm `attachment.merged` shows source IDs, output ID, page count and label, no
   document contents.

## 5. Attachment merge boundaries

1. Select 1 or 21 documents → rejected.
2. Select a document belonging to another customer → rejected.
3. Try a corrupt/encrypted PDF or an unreadable image → whole merge rejected, no partial output.
4. Disable PDF in Settings; confirm merge is unavailable/rejected.
5. Set a small active size; merge a set whose output exceeds it → rejected with the active limit; no
   partial file; originals remain.
6. Use a user with merge but without view/upload → backend refuses.

## 6. Regression

Run the existing suites and spot-check:

- Arabic list/detail/search, customer create/edit/delete and public links;
- attachment upload/download/scan and the 30 MB boundary;
- Excel export/import/reconciliation;
- 008 settings/audit and 009 backup status;
- permission matrix and no-English UI.

Expected: no identity, file, link, limit or audit regressions; the only schema change is the attachment
`source_type=merge` check.

## Validation results (2026-11-26)

| Check | Result |
|---|---|
| Backend `pytest -q` | 288 passed |
| Backend `ruff check .` | clean |
| Frontend `npm run lint` | clean |
| Frontend `npm run test` | 72 passed |
| Frontend `npm run build` | built |
| Playwright `npm run test:e2e` | 28 passed, 2 mobile-only skips |
| Migration 0010 on live stack | applied |
| Live attachment merge smoke | 3-page PDF, `source_type=merge`, original files retained |
| Live source-type constraint | includes `merge` |

Automated coverage includes customer target/notes/extras, attachment moves/public links, source deletion,
rollback/conflict, PDF/image order, encrypted/corrupt/unsupported rejection, size/PDF policy, permissions,
audit privacy and both Arabic merge journeys.

## Troubleshooting

| Symptom | Check |
|---|---|
| Merge button missing | Administrator/`customers.merge` or `attachments.merge` permission |
| Source still appears after merge | Check the transaction/audit result and refresh the list |
| Moved document link fails | Confirm the attachment token/ID was preserved |
| Notes appear duplicated | Confirm the source-note label/append rule and retry on a test record |
| Output PDF too large | Lower the number of pages/files or increase the active limit (max 30 MB) |
| PDF merge disabled | Enable PDF in the 008 Settings policy |
| Encrypted PDF rejected | Remove protection or upload a readable copy; no partial output is kept |
| Merge says source gone | A concurrent merge already consumed it; refresh and choose another source |

## Close

Record the customer merge, attachment merge, link preservation, rollback and permission evidence in
`docs/ACCEPTANCE-EVIDENCE.md`, then close feature 010.
