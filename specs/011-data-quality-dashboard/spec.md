# Feature Specification: Data Quality Dashboard

**Feature Branch**: `011-data-quality-dashboard`

**Created**: 2026-11-26

**Status**: Draft

**Input**: User description: "Feature 011 — Data Quality Dashboard. Add an admin-only, read-only Arabic dashboard under More that shows possible duplicate customer groups and customers missing a block. Duplicate rule: same normalized full name + same normalized block, with different canonical house numbers; reuse the existing Arabic normalization. Records with blank block are excluded from duplicate groups and appear only in the missing-block list. No name-only cross-block matching, no fuzzy/ML matching, no confidence score. Summary: total customers, duplicate groups/customers, missing-block customers. Duplicate groups show name, block, member house numbers, document counts and links; each member can be opened or chosen as the merge target, with another member preselected as the source in the existing 010 merge dialog. Missing-block list is paginated with house/name/document count and a link. Arabic/RTL, loading/empty/error states, pagination, no data edits, no automatic or bulk merge. Backend: new admin-only data_quality.view permission; GET /api/data-quality/summary, /duplicates and /missing-block; compute from existing customers with normalize_arabic in one pass; no schema change or migration; no audit for viewing. Add 8k performance, normalization, pagination, permission and no-write tests. Add frontend/Playwright tests and docs/quickstart. Do not include OCR, audit retention, reporting, backup/restore or fuzzy matching."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Administrator reviews possible duplicate customers (Priority: P1)

An administrator opens a new Arabic Data Quality page and sees groups of customers that may be the same person entered twice. The system groups only records with the same normalized name and same normalized block, at different house numbers. The administrator opens a member or starts the existing merge flow; nothing changes until the administrator acts.

**Why this priority**: At 8,000 records the office cannot find duplicates by scrolling. 010 gives a safe merge action, but no discovery tool; this dashboard supplies the missing review queue.

**Independent Test**: Create two customers with the same normalized name and block but different houses, plus same-name records in different blocks and blank-block records; open the dashboard as administrator and verify only the intended group is shown, with the right members and counts.

**Acceptance Scenarios**:

1. **Given** two customers have the same normalized name and same normalized block but different canonical house numbers, **When** the administrator opens the dashboard, **Then** they are shown together in one possible-duplicate group.
2. **Given** names differ only by Arabic variants or diacritics, **When** the dashboard runs, **Then** they are treated as the same name using the existing Arabic normalization.
3. **Given** two customers share a name but have different blocks, **When** the dashboard runs, **Then** they are not grouped; cross-block name matching is not part of this feature.
4. **Given** one or both customers have a blank block, **When** the dashboard runs, **Then** neither is placed in a duplicate group; blank-block records appear only in the missing-block list.
5. **Given** a duplicate group, **When** the administrator views it, **Then** it shows the name, block, each member's house number, attachment count and a link to the customer.
6. **Given** a group with three or more members, **When** the administrator views it, **Then** all members are listed and any member can be chosen as the target.
7. **Given** a customer has no attachments, **When** their group is shown, **Then** the document count is zero and the group is still valid.
8. **Given** a summary card, **When** the dashboard loads, **Then** it shows total customers, duplicate groups, duplicate customers and missing-block customers consistently with the lists.

---

### User Story 2 - Administrator finds customers missing a block (Priority: P1)

An administrator opens the same Data Quality page and sees only the customers whose block is null, empty or whitespace. The list is paginated and links to each customer so the block can be completed through the normal edit flow.

**Why this priority**: Block is optional, but missing block weakens search and duplicate review. The office needs a simple list of records to complete before the next data review.

**Independent Test**: Create customers with null, empty, whitespace and filled blocks; open the dashboard and verify only the first three appear in the missing-block list, with accurate summary counts and pagination.

**Acceptance Scenarios**:

1. **Given** customers with null, empty or whitespace-only block, **When** the administrator opens the missing-block list, **Then** all of them appear.
2. **Given** a customer has a filled block, **When** the list is shown, **Then** that customer is not included.
3. **Given** the list is long, **When** the administrator pages, **Then** every matching customer appears once and the page count is correct.
4. **Given** a customer in the list, **When** the administrator clicks the link, **Then** the normal customer detail opens; editing remains the existing customer-edit flow.
5. **Given** the missing-block count is shown in the summary, **When** it is compared with the list total, **Then** the numbers match.
6. **Given** a customer later receives a block, **When** the dashboard refreshes, **Then** they disappear from the missing-block list and the count decreases.

---

### User Story 3 - The dashboard stays read-only and hands off to the safe merge flow (Priority: P2)

An administrator can use a duplicate group to start the existing 010 merge flow with one member preselected as the source and another as the target. The dashboard itself never edits, merges or deletes anything, and non-administrators cannot see it.

**Why this priority**: A discovery page must not become a second, uncontrolled editing path. Reusing the confirmed merge dialog preserves permissions, confirmation and audit.

**Independent Test**: From a group choose a target and open the 010 dialog with the other member preselected; confirm no merge occurs until confirmation; try the page/API as a standard user and confirm refusal.

**Acceptance Scenarios**:

1. **Given** a duplicate group, **When** the administrator chooses a member as target, **Then** the existing merge dialog opens with another member as the preselected source.
2. **Given** the preselected merge, **When** the administrator has not typed the source house confirmation, **Then** no merge occurs.
3. **Given** a non-administrator, **When** they open More or request dashboard data, **Then** the page and data are refused.
4. **Given** the dashboard is open, **When** the administrator only views or pages it, **Then** no customer, attachment or audit record is changed.
5. **Given** a merge completed from the hand-off, **When** the dashboard refreshes, **Then** the merged group is recomputed and the former source is gone.
6. **Given** an automatic or bulk merge expectation, **When** the dashboard is reviewed, **Then** no such control exists.

---

### Edge Cases

- A group has two, three or many members; all are shown and pagination remains stable.
- Normalized names match after Arabic variants/diacritics, but the original spellings differ; the group still forms and displays the original member names.
- Normalized blocks match after case/space changes; the group forms.
- Blocks `null`, `""`, `"   "` are missing; they are not duplicate groups.
- One record in a pair has blank block; they are not grouped and the blank record appears in the missing-block list.
- Same name and block but one member is already gone (deleted/merged) between summary and list; refresh produces a consistent snapshot.
- A group member has zero documents; still shown with zero count.
- Two customers have the same name and block but somehow same house; the unique house rule prevents this, and no duplicate row can exist.
- A customer name is very long or contains mixed Arabic/Latin text; existing normalization applies without truncating the display.
- Pagination reaches the last page; no duplicate/missing member and an accurate page count.
- The total is zero; both lists show Arabic empty states and summary zeros.
- Non-administrator calls any dashboard data endpoint; refused.
- The dashboard is opened while 010 is unavailable; it still lists groups and links, but the hand-off shows the normal error.
- No record is changed by viewing, filtering or paging.
- The dashboard must remain usable with 8,000 customers without blocking the app.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST provide an administrator-only Arabic Data Quality page under More.
- **FR-002**: Data Quality access MUST require an explicit view permission and MUST be refused by the backend for non-administrators.
- **FR-003**: The dashboard MUST show a summary of total customers, possible duplicate groups, customers in duplicate groups and customers with no block.
- **FR-004**: Duplicate groups MUST use exactly: same normalized full name **and** same normalized block, with different canonical house numbers.
- **FR-005**: Duplicate grouping MUST reuse the existing Arabic normalization so variants and diacritics are equivalent.
- **FR-006**: Records with blank/null/whitespace block MUST be excluded from duplicate groups and MUST appear only in the missing-block list.
- **FR-007**: No name-only cross-block matching, fuzzy similarity, ML confidence or confidence score is part of this feature.
- **FR-008**: Each duplicate group MUST show the normalized match context, each member's original name, block, canonical house number, attachment count and a link to the customer.
- **FR-009**: Duplicate groups MUST be paginated, ordered deterministically, and show an accurate total/page count.
- **FR-010**: The missing-block list MUST include customers whose block is null, empty or whitespace only, paginated with house, name, attachment count and a customer link.
- **FR-011**: Summary counts MUST match the underlying filtered lists.
- **FR-012**: A duplicate group MUST offer a hand-off to the existing 010 merge flow: choose a member as target and preselect another member as source.
- **FR-013**: The hand-off MUST NOT merge automatically; the 010 confirmation and permissions MUST still apply.
- **FR-014**: The dashboard MUST be read-only: no customer, attachment, audit or settings writes occur from viewing, filtering or paging.
- **FR-015**: Dashboard views MUST NOT create audit events; only a resulting 010 merge may do so.
- **FR-016**: The dashboard MUST show Arabic/RTL loading, empty, error and pagination states; no English interface text.
- **FR-017**: The dashboard MUST remain responsive at 8,000 customers; summary and first page MUST return within 2 seconds.
- **FR-018**: The feature MUST NOT add a schema change or migration; it derives from existing customer data.
- **FR-019**: Existing 010 merge behavior, permissions, 30 MB limit, public links, customer identity and backup status MUST remain unchanged.
- **FR-020**: No OCR, document content search, audit retention, reporting, backup/restore or other unrelated feature is included.
- **FR-021**: The hand-off MUST work from a group of two or more members without requiring the administrator to re-enter the source customer.
- **FR-022**: If a source is no longer present at hand-off, the 010 flow MUST show its normal conflict/not-found behavior.

### Key Entities

- **Duplicate Candidate Group**: A computed, read-only set of customers sharing a normalized name and normalized block at different houses; members include original name, block, house, attachment count and customer link.
- **Missing Block Record**: An existing customer with a null/empty/whitespace block, shown with house, name, document count and link.
- **Data Quality Summary**: Computed totals for all customers, duplicate groups/customers and missing-block customers.
- **Customer / Attachment**: Existing records; the dashboard reads them and changes nothing.
- **Customer Merge (010)**: Existing confirmed merge flow used from a group hand-off.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of tested same-name+same-block pairs with different houses appear in one group; 0 cross-block or blank-block pairs appear.
- **SC-002**: 100% of Arabic variant/diacritic name cases group as the existing normalization defines.
- **SC-003**: 100% of missing-block cases (null, empty, whitespace) appear only in the missing-block list, and no filled-block customer appears.
- **SC-004**: Summary total, duplicate-group/customer counts and missing-block count match the lists in 100% of test fixtures.
- **SC-005**: At 8,000 customers, the first dashboard summary and duplicate page load in under 2 seconds.
- **SC-006**: 100% of duplicate-member and missing-block links open the correct customer.
- **SC-007**: A group hand-off opens 010 with a preselected source and target; 0 merges occur before typed confirmation.
- **SC-008**: 100% of non-administrator dashboard requests are refused by the backend.
- **SC-009**: Viewing/paging produces 0 customer, attachment, audit or settings changes.
- **SC-010**: The dashboard is Arabic/RTL with correct loading, empty, error and pagination states and no English UI text.
- **SC-011**: Existing 010 merge, 008 audit, 009 backup, search, attachments and permissions regressions continue to pass.
- **SC-012**: Browser acceptance covers duplicate review, missing-block pagination, group hand-off and non-admin refusal.

## Assumptions

- The dashboard is administrator-only; it uses a new `data_quality.view` permission in addition to the admin role, and the flag is not exposed in the standard-user picker.
- Block is optional; a missing block is advisory data-quality information, not an invalid customer.
- Duplicate matching uses the exact existing Arabic normalization for names and blocks; it does not strip Arabic definite articles, normalize Arabic-Indic digits, or perform fuzzy/name-only matching unless the existing normalization already does so.
- Only records with a non-blank block participate in duplicate groups; blank-block records are handled separately.
- The pair (block, house number) is unique; no duplicate group can contain two records with the same block and canonical house number.
- Document counts are read-only counts of all attachments, including merge outputs; no document content is read.
- The page derives from current customer records on each request; no new table, cache or migration is added.
- Group ordering and member ordering are deterministic (for example normalized name/block then house) and pagination is stable.
- The hand-off reuses 010's typed confirmation, permissions and audit; the dashboard never writes.
- No automatic/bulk merge, OCR, audit retention, reporting, backup/restore, or duplicate-confidence scoring is included.
- The reference server remains the LAN Windows/Docker host; the dashboard adds no internet dependency.
- Existing Arabic/RTL, 30 MB, public links, Excel, 008 audit, 009 backup and 010 merge behavior are unchanged.
