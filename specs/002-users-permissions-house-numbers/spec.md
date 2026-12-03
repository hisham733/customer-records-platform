# Feature Specification: Users, Permissions & House-Number Identity

**Feature Branch**: `002-users-permissions-house-numbers`

**Created**: 2026-11-23

**Status**: Draft

**Input**: User description: "phase 2" - Phase 2 (Backend Core, Normalization & Permissions) of
`customer_records_document_attachment_system_plan.md`.

## Clarifications

### Session 2026-11-23

- Q: When a user changes their own password, should their current session stay signed in or end immediately? → A: Keep the current session, end the user's other sessions; an administrator resetting another user ends all of that user's sessions.
- Q: If an administrator grants an action such as "edit customers" without its matching "view customers", what should the system do? → A: Automatically include the matching view permission whenever a related action is granted.
- Q: Should Phase 2 prove the house-number rules against the real 8,000-record legacy dataset, or against a representative generated dataset while the real import stays in Phase 4? → A: Generated 8,000-record dataset in Phase 2; the real import remains Phase 4.
- Q: What should happen to the Phase 1 persistence-probe table and its stored markers when the probe feature is retired? → A: Drop the probe table and its rows in the upgrade migration; remove the endpoints.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Staff Sign In Securely (Priority: P1)

An office staff member signs in with their assigned username and password. The system recognizes who
they are, keeps them signed in while they work, and refuses access when their account is inactive or
their password is wrong.

**Why this priority**: Every permission check and every protected action depends on knowing who is
making the request. Without sign-in there is no accountable access to customer data.

**Independent Test**: Create an active account, sign in from a LAN device, confirm protected content
loads; sign out, confirm it no longer does; try wrong credentials and an inactive account and confirm
both are refused.

**Acceptance Scenarios**:

1. **Given** an active account with a valid password, **When** the user signs in, **Then** they reach
   the system and their identity is shown for the session.
2. **Given** a user is signed in, **When** they sign out, **Then** the session ends and protected
   actions require signing in again.
3. **Given** an account is inactive, **When** that person tries to sign in, **Then** access is refused
   with a clear message that does not reveal whether the username exists.
4. **Given** five consecutive wrong passwords, **When** the sixth attempt is made within 15 minutes,
   **Then** the attempt is refused even with the correct password until the lockout period ends.
5. **Given** a signed-in session left idle beyond the configured limit, **When** the user acts again,
   **Then** they must sign in again and are returned to where they were.
6. **Given** a signed-in user changes their own password, **When** the change completes, **Then** their
   current session continues and their other sessions are signed out.

---

### User Story 2 - Admin Controls Who Can Do What (Priority: P1)

An administrator creates accounts, sets each person's role (administrator or standard user), and
decides which specific actions each standard user may perform. The chosen limits are enforced by the
system itself, not just hidden in the screen.

**Why this priority**: Customer records and documents are sensitive; the office needs least-privilege
access controlled by one responsible person without developer involvement.

**Independent Test**: As administrator, create a standard user with only "view customers" granted;
sign in as that user and confirm viewing works while create/edit/delete/export are refused; change the
grant and confirm the new limits apply on the next action.

**Acceptance Scenarios**:

1. **Given** an administrator is signed in, **When** they create a user with a role and a set of
   permissions, **Then** the account is usable immediately and its limits are active.
2. **Given** a standard user has "view customers" but not "edit customers", **When** they attempt an
   edit, **Then** the system refuses the action and explains the missing permission.
3. **Given** a standard user has an action granted, **When** they perform it, **Then** it succeeds.
4. **Given** an administrator changes a user's permissions, **When** that user next acts, **Then** the
   new limits already apply without requiring a sign-out.
5. **Given** a standard user, **When** they attempt any user-management action, **Then** it is refused
   regardless of their other permissions.
6. **Given** an administrator deactivates a user or resets their password, **When** that user next
   acts, **Then** their existing session no longer works.
7. **Given** an administrator grants "edit customers" to a user who cannot view customers, **When**
   the grant is saved, **Then** "view customers" is included automatically and the account view shows
   both permissions.

---

### User Story 3 - House Numbers Identify Customers Uniquely (Priority: P1)

When customer data is recorded, the entered house number is stored exactly as typed for display, while
a normalized form is used to decide whether the customer already exists. Variants such as `43 -- 6`
and `44--6` are recognized as the clean forms `43-6` and `44-6`. The house number is unique **within a
block**: the same house may exist in a different block.

**Why this priority**: House number is the only reliable common key across the legacy records.
Duplicates would fragment documents and history before any import or editing begins.

**Independent Test**: Attempt to record customers with `43 -- 6`, `43-6`, and `43 - 6` in the same block
and confirm one customer exists; attempt `44--6` and confirm it stores and displays `44-6`. Attempt the
same house in a different block and confirm it is accepted as a separate customer.

**Acceptance Scenarios**:

1. **Given** no customer with canonical `43-6` in block `1`, **When** a record is created with
   `43 -- 6` in block `1`, **Then** it is accepted and its identity is `43-6`.
2. **Given** a customer already has identity `43-6` in block `1`, **When** another record in block `1`
   uses `43-6`, `43 - 6`, or `43 -- 6`, **Then** the attempt is refused as a duplicate naming the
   existing customer.
3. **Given** input `44--6`, **When** it is normalized, **Then** the identity is `44-6`; the same house in
   another block is a different customer.
4. **Given** input with leading/trailing spaces or spaces around hyphens, **When** normalized, **Then**
   spaces are trimmed and hyphens are collapsed as specified.
5. **Given** records `40`, `41`, `41-1`, `42`, `43`, `43-1`, ..., `43-6`, `44`, `44-6`, **When** the
   list is ordered naturally, **Then** sub-units follow their base in numeric order, not text order.

---

### User Story 4 - Close the Temporary Phase 1 Access Gap (Priority: P2)

The temporary diagnostic page and write probe that were open to anyone on the LAN are removed from
public reach. From now on, system status is visible only after signing in, and the probe write path no
longer exists.

**Why this priority**: The constitution requires backend-enforced access on protected actions, and it
explicitly required this temporary surface to be closed once authentication exists. It is P2 only
because it depends on sign-in working.

**Independent Test**: From a device with no session, request the status page and the old probe write;
confirm both are refused; sign in and confirm status is visible.

**Acceptance Scenarios**:

1. **Given** no signed-in session, **When** the status page or status data is requested, **Then** the
   system requires sign-in instead of returning status details.
2. **Given** no signed-in session, **When** the old probe write or read is attempted, **Then** it is
   refused; the probe write capability is no longer offered in the product.
3. **Given** a signed-in user, **When** they open the status page, **Then** they see part states and
   server time as before.

---

### User Story 5 - Administration Cannot Lock the Office Out (Priority: P2)

The last active administrator cannot be deactivated, deleted, or demoted by mistake, and a new
administrator must always exist before another is removed.

**Why this priority**: Losing all administrators would leave the office unable to manage access,
requiring database intervention on site.

**Independent Test**: With exactly one active administrator, attempt to deactivate, delete, and demote
that account; confirm each attempt is refused with an explanation.

**Acceptance Scenarios**:

1. **Given** exactly one active administrator, **When** anyone tries to deactivate or delete that
   account, **Then** the action is refused and the administrator remains usable.
2. **Given** two active administrators, **When** one is demoted or deactivated, **Then** the action
   succeeds and one active administrator remains.
3. **Given** an administrator was created at installation, **When** they sign in for the first time,
   **Then** they must set a new password before using the system.

---

### Edge Cases

- **Duplicate via another spelling**: Two records differ only by hyphen spacing or repeated hyphens;
  the second MUST be refused as a duplicate, naming the existing customer.
- **Blank or hyphen-only house number**: An empty, whitespace-only, or hyphen-only value MUST be
  rejected with a validation message; it MUST NOT be normalized into an identity.
- **House number with a letter or leading zero**: `41A` and `41` remain different identities. Leading
  zeros in all-numeric hyphen segments are folded, so `041` equals `41`, `43-06` equals `43-6`, and
  `043-06` equals `43-6`. Alphanumeric segments keep their text (`04A` stays `04A`).
- **Case differences in username**: Usernames are compared case-insensitively for sign-in and
  uniqueness, while the original capitalization is kept for display.
- **Password change by the signed-in user**: A self-service password change keeps the session that made
  the change and ends that user's other sessions. An administrator resetting another user's password
  ends all of the target user's sessions.
- **Simultaneous permission change and action**: An action already in progress completes under the
  permissions it started with; the next action uses the new permissions.
- **Deactivating a user mid-session**: The user's next action is refused and they are told the account
  is inactive (without exposing other details).
- **First sign-in after bootstrap**: The bootstrap administrator cannot reach any customer or
  administrative action until the forced password change is completed.
- **User list empty of standard users**: An administrator may use the system alone; no minimum number
  of standard users is required.
- **Permission flags unknown to the system**: An unknown permission name is refused when set and never
  grants access.
- **Upgrade from Phase 1**: Probe markers are diagnostic only and are deleted by the upgrade. The
  operator MUST take a pre-upgrade backup; restore is the only way to recover those markers, and no
  business data is affected.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST require a username and password to sign in and MUST keep the user signed
  in for a bounded session.
- **FR-002**: The system MUST end a session on explicit sign-out, after the configured idle period, and
  after the configured maximum session age.
- **FR-003**: The system MUST refuse sign-in for inactive accounts and MUST NOT reveal whether a
  username exists.
- **FR-004**: The system MUST apply a temporary lockout after five consecutive failed sign-ins and MUST
  record that the lockout occurred.
- **FR-005**: The system MUST store passwords only in a non-reversible form and MUST never write
  passwords, password hashes, or session secrets to logs.
- **FR-006**: The system MUST support two roles, `admin` and `user`, and MUST treat `admin` as holding
  every permission.
- **FR-007**: The system MUST support these granular permissions for standard users: view customers,
  create customers, edit customers, delete customers, view attachments, upload attachments, delete
  attachments, export data, and import data.
- **FR-008**: The system MUST NOT allow a standard user to grant permissions or manage accounts, even
  if other permissions are granted.
- **FR-009**: An administrator MUST be able to create, edit, deactivate, reactivate, and reset the
  password of accounts, and to set each account's role and permissions.
- **FR-010**: The system MUST enforce every permission on the backend for every protected read, write,
  upload, delete, export, import, and administrative action; hiding a control in the screen MUST NOT be
  the only protection.
- **FR-011**: The system MUST reject an unauthorised action with a clear, actionable message that names
  the missing permission, and MUST NOT perform any part of it.
- **FR-012**: Permission, role, and activation changes MUST take effect on the user's next action
  without requiring a sign-out. Deactivation MUST end that user's existing sessions. An administrator
  resetting another user's password MUST end all of that user's sessions. A self-service password
  change MUST keep the current session while ending that user's other sessions.
- **FR-013**: The system MUST establish one initial administrator at installation, supplied with
  install-time credentials, and MUST force that administrator to set a new password at first sign-in.
- **FR-014**: The system MUST refuse any change that would leave zero active administrators.
- **FR-015**: The system MUST derive a canonical house number by trimming spaces, collapsing hyphens,
  folding leading zeros in numeric segments, and keeping digits/hyphens only.
- **FR-016**: The canonical house number MUST be unique **within a block**, not across blocks.
- **FR-017**: The system MUST refuse a customer whose canonical house number already exists in the same
  block, MUST name the existing customer and block, and MUST NOT modify the existing record.
- **FR-018**: The system MUST reject empty/whitespace/hyphen-only and non-numeric house numbers.
- **FR-019**: The system MUST order customer lists by block first, then house number naturally.
- **FR-020**: The status page and status data MUST require an authenticated session and MUST no longer
  return part details to unauthenticated callers.
- **FR-021**: The temporary write/read probe endpoints MUST be removed from the product, and the upgrade
  MUST drop the probe table and its diagnostic rows; no unauthenticated write path may remain.
- **FR-022**: The system MUST record who created and who last changed each account, and when.
- **FR-023**: The system MUST provide an administrator view listing accounts with role, active state,
  and granted permissions.
- **FR-024**: The system MUST apply the least-privilege default to new standard accounts: no permissions
  granted until an administrator grants them.
- **FR-025**: The system MUST automatically include the matching view permission whenever an action on
  customers or attachments is granted (create, edit, delete, upload, export), and MUST show the
  resulting grant set in the administrator's account view.

### Key Entities *(include if feature involves data)*

- **User Account**: A person who can sign in; identified by a case-insensitive unique username; has a
  display name, a role, an active flag, granted permissions, password state (changed-at, forced-change
  flag, lockout state), creator, and last-change metadata.
- **Role**: `admin` (all permissions plus account management) or `user` (limited to explicitly granted
  permissions).
- **Permission Grant**: A named ability attached to a standard user; one of the nine flags in FR-007.
  An action grant always carries its matching view grant (FR-025).
- **Session**: A signed-in period belonging to one user; has a start time, last activity, idle limit,
  maximum age, and ends on sign-out, idle timeout, deactivation, or password reset.
- **Customer Identity**: The pair **(block, canonical house number)**; it is unique and is the basis
  for duplicate detection, matching, and block-then-house ordering.
- **Administrative Change**: A record of who changed which account, what changed, and when.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An administrator can create a working account with a role and permissions in under 2
  minutes, with no developer involvement.
- **SC-002**: 100% of protected actions attempted without a session are refused, and 0% complete any
  part of the action.
- **SC-003**: 100% of protected actions attempted without the required permission are refused, and each
  response names the missing permission.
- **SC-004**: A permission change applies on the user's next action within 5 seconds, with no sign-out
  required, in 100% of attempts.
- **SC-005**: All normalization examples pass: `43 -- 6`, `43-6`, `43 - 6` map to one identity `43-6`;
  `44--6` maps to `44-6`; `43-06` and `043-06` map to `43-6`; 100% of duplicate attempts are refused.
- **SC-006**: A list of `40`, `41`, `41-1`, `41-2`, ..., `43-6`, `44`, `44-6` is returned in numeric
  natural order in 100% of checks, independent of text sorting.
- **SC-007**: With exactly one active administrator, 100% of attempts to deactivate, delete, or demote
  that account are refused.
- **SC-008**: 100% of requests to the status page and status data without a session are refused, and 0%
  disclose part details.
- **SC-009**: The probe capability is absent after upgrade: 100% of attempts to use it fail, the probe
  table no longer exists, and no unauthenticated write path remains.
- **SC-010**: Five consecutive wrong passwords cause the sixth attempt within 15 minutes to be refused,
  and recovery works after the lockout period, in 100% of trials.
- **SC-011**: Deactivating a user or an administrator resetting another user's password ends that
  user's active sessions within 5 seconds, in 100% of trials; a self-service password change keeps the
  changing session and ends that user's other sessions within 5 seconds, in 100% of trials.
- **SC-012**: Sign-in completes in under 5 seconds from a device on the office network.
- **SC-013**: A generated dataset of 8,000 records produces zero unreported duplicate
  (block, canonical house number) pairs.
- **SC-014**: 100% of action grants produce an effective permission set that includes the matching view
  permission, and 100% of refused actions name the missing permission.

## Assumptions

- **Session-based sign-in**: Users sign in through the web interface with a username and password on
  the office network; no external identity provider, single sign-on, or multi-factor requirement is in
  scope. Sign-in state is carried in a browser session.
- **Two roles only**: The role model is exactly `admin` and `user`; custom roles are out of scope.
- **Permission set fixed for this phase**: The nine permissions in FR-007 are the complete set; new
  permissions are added only by a future specification.
- **Least privilege default**: A newly created standard user starts with no permissions.
- **Session limits**: Idle timeout is 30 minutes and maximum session age is 12 hours; both are
  configurable by the operator.
- **Password policy**: Minimum 12 characters; complexity rules beyond length are not enforced in this
  phase; lockout applies to the account after 5 failures for 15 minutes.
- **Bootstrap administrator**: Installation supplies an initial administrator username and a one-time
  password through configuration; the first sign-in forces a change.
- **Normalization scope**: House numbers contain digits and hyphens only. Leading zeros in numeric
  segments are folded (`043-06` = `43-6`); letters and other symbols are rejected. The block is
  required and participates in identity.
- **Customer records data layer only**: This phase establishes the customer identity rules and the
  underlying data structures; the customer list, entry screens, and editing workflows are Phase 3.
  The data-layer rules must already be enforced when Phase 3 uses them.
- **Attachment and import features later**: Attachment storage, scanning, Excel export/import, and
  import issue reporting are Phases 3 and 4; their behaviours are not acceptance-tested here.
- **Status and probe change**: The Phase 1 status page remains for signed-in users; the temporary probe
  is retired and its table dropped as clarified above.
- **Single site**: One office installation; cross-site identity federation and multi-tenant roles are
  out of scope.
- **Migration readiness**: Scale and normalization are proven in this phase with a generated
  8,000-record dataset shaped like the legacy data. The real legacy Excel import, including duplicate
  and collision reporting, is Phase 4; this phase does not load or modify production customer data.
