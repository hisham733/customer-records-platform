# Feature Specification: Bootstrap LAN Infrastructure & Local HTTPS

**Feature Branch**: `001-bootstrap-lan-infrastructure`

**Created**: 2026-11-23

**Status**: Draft

**Input**: User description: "read customer_records_document_attachment_system_plan.md and create a specification for Phase 1: Infrastructure, Docker & Local HTTPS"

## Clarifications

### Session 2026-11-23

- Q: Which operating system will the office server that runs the deployment be based on? → A: Windows 10/11 Pro PC with container support enabled.
- Q: Should the whole system start by itself when the server powers on, or is it acceptable for the operator to run the startup procedure after every reboot? → A: Automatic on boot, no operator action.
- Q: Should backups run automatically on a fixed schedule in addition to the operator-triggered backup? → A: Nightly automatic plus on-demand manual, 30-day retention.
- Q: May the initial installation download what it needs from the internet, with offline operation required only afterwards? → A: One-time install access, then fully offline.
- Q: For Phase 1 acceptance, is it enough to prove the platform with a health/status view and a persistence probe, or must real customer records and file uploads already work? → A: Infrastructure probe only; no customer features in Phase 1.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Bring the Whole System Online on the Office Network (Priority: P1)

An on-site operator runs one documented startup procedure on the office server, after which every
part of the customer records system (data store, application services, and the web interface) is
running and reachable from other computers on the same network.

**Why this priority**: Nothing else in the project can be demonstrated, tested, or handed over until
the complete system starts together on the real network. This is the foundation of Phase 1.

**Independent Test**: On a clean or previously stopped server, follow the startup procedure once and
confirm every required part reports healthy and the web interface responds from a second machine on
the same network.

**Acceptance Scenarios**:

1. **Given** a server with the deployment package and the persistent data folders present, **When**
   the operator runs the documented startup procedure, **Then** all system parts start and are
   reported as running, with no manual configuration edits required.
2. **Given** the system is running, **When** a second computer on the same office network opens the
   system's address, **Then** the web interface loads and responds.
3. **Given** one server service stops unexpectedly, **When** the operator restarts it using the
   documented procedure, **Then** the system returns to a fully running state without data loss.

---

### User Story 2 - Use the System from a Phone Camera over a Secure Connection (Priority: P1)

A staff member opens the system on a phone connected to the office network. The browser treats the
connection as secure, so when a camera-based feature is used the browser allows the camera to turn on
instead of blocking it.

**Why this priority**: The core business value (scanning documents with a phone) is impossible on an
insecure connection. The plan explicitly requires local HTTPS for this reason.

**Independent Test**: From a phone on the office network, open the system address, confirm there is no
security warning, and confirm a camera permission prompt appears when camera access is requested.

**Acceptance Scenarios**:

1. **Given** a phone connected to the office network, **When** the user opens the system address, **Then**
   the page loads over a secure connection without a certificate warning.
2. **Given** the system page is open on the phone, **When** the user triggers a camera-based action,
   **Then** the browser asks for camera permission or grants it and the camera preview appears.
3. **Given** the phone has never visited the system before, **When** the user follows the documented
   first-visit setup for the system address, **Then** the system becomes trusted on that device.

---

### User Story 3 - Keep All Persisted Data Through Restarts and Upgrades (Priority: P2)

The operator restarts the server, rebuilds the application, or applies an update. A probe marker
written through the running system, files placed in the managed attachment area, and staged legacy
import files are all still present afterwards.

**Why this priority**: Losing documents during maintenance would be unacceptable in daily operation;
this behaviour is required by the project constitution and shapes how the deployment is organised.

**Independent Test**: Use the persistence probe to write a marker, place a test file in the managed
storage area, restart or rebuild the system, then confirm the marker and the file are still there.

**Acceptance Scenarios**:

1. **Given** the probe has written a marker and a test file exists in managed storage, **When** the
   server is rebooted and the system restarted, **Then** the marker and the file are still present and
   readable, and the system starts automatically without operator action.
2. **Given** the probe marker and managed test file exist, **When** the application is rebuilt or
   updated, **Then** the marker and the file remain intact and accessible.
3. **Given** files have been placed in the legacy import staging location, **When** the system is
   restarted, **Then** those staged files are still available for import.

---

### User Story 4 - Operate Normally Without Internet Access (Priority: P2)

The office internet link goes down for the day. Staff can still open the system, see its status, and
use the persistence probe with no change in behaviour.

**Why this priority**: The constitution requires local-first operation. If the system depends on the
internet it cannot be trusted as the daily record system.

**Independent Test**: Disconnect the server from the internet, leave the internal network running,
and complete a representative session (open the status view, run the probe write and read) from
another device.

**Acceptance Scenarios**:

1. **Given** the server has no outbound internet access, **When** staff use the system on the office
   network, **Then** the status view loads and the probe write and read complete normally.
2. **Given** the server restarts while the internet is unavailable, **When** the system starts, **Then**
   it reaches a running state without needing internet access.

---

### User Story 5 - Back Up and Restore the System Before Handover (Priority: P3)

The operator takes a backup of the persistent data (probe marker, managed attachment storage, and
legacy import staging) and can restore that backup onto the same server so the system returns to its
backed-up state.

**Why this priority**: Backups are required before production handover, but they depend on the running
system and persistent storage existing first.

**Independent Test**: Take a backup, change the probe marker and add a managed file, restore the
backup, and confirm the probe marker and managed files match the backed-up state.

**Acceptance Scenarios**:

1. **Given** the system is running with a probe marker and files in managed storage, **When** the
   operator runs the documented backup procedure, **Then** a restorable copy covering both persistent
   store areas is produced in the documented location.
2. **Given** a backup exists, **When** the operator runs the documented restore procedure, **Then** the
   system returns to the backed-up state with managed files still readable.
3. **Given** a backup starts while staff are using the system, **When** the backup completes, **Then**
   normal usage is not interrupted and the backup is internally consistent.
4. **Given** the system is running and unattended, **When** the nightly backup time is reached, **Then**
   a backup completes automatically without operator action and its result is recorded.

---

### Edge Cases

- **Host address changes**: The server receives a new network address and existing bookmarks or device
  trust no longer apply. The system MUST fail in a way the operator can diagnose, and the documented
  procedure MUST explain how to point devices at the new address.
- **Port already in use**: Another program on the server occupies a required port. Startup MUST report
  which part failed to start rather than appearing to succeed.
- **Data folders missing or read-only**: The documented startup MUST refuse to start cleanly over
  missing or non-writable persistent storage rather than silently creating a new empty data store and
  appearing to work.
- **Server power loss**: A power cut occurs mid-operation. On restart, the system MUST come back
  automatically with the most recently confirmed persisted data intact.
- **Certificate not trusted on a device**: A new phone browser shows a security warning. The documented
  first-visit setup MUST explain how to establish trust, and the system MUST still refuse to grant
  camera access until the connection is actually secure.
- **Backup destination full or unavailable**: The backup procedure MUST report failure clearly instead
  of producing a partial backup that looks successful.
- **Installation interrupted or offline**: If the one-time installation download cannot complete, the
  installation MUST report what is missing and MUST NOT leave a half-installed system that appears to
  be operational.
- **No internet and no time source**: Server clocks drift while offline. The system MUST still start and
  function, with the operator able to check the server time from the documented status view.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST be deployable as a single documented startup procedure on one office
  server, bringing up every required part together (data store, application services, and web
  interface) with no manual per-service configuration.
- **FR-002**: The system MUST be reachable from other devices on the same office network through one
  stable system address.
- **FR-003**: The system MUST present a secure connection at that address, so that browsers on the
  office network accept it as a secure origin and permit camera access.
- **FR-004**: The system MUST provide a documented first-visit procedure by which a new device
  establishes trust in the system's secure connection.
- **FR-005**: All persistent data — customer records, uploaded and scanned attachments, and staged
  legacy import files — MUST be stored outside the replaceable application parts, so that it survives
  restarts, service recreation, and upgrades.
- **FR-006**: The documented startup MUST stop with a clear, actionable error when required persistent
  storage is missing or not writable, instead of starting with empty data.
- **FR-007**: The system MUST complete normal day-to-day operations with no outbound internet access.
- **FR-008**: The system MUST start automatically when the server boots and reach a running state with
  no operator action, including after an unplanned power loss.
- **FR-009**: The system MUST expose a health/status view that reports each required part as running or
  failed, so the operator can diagnose a partial startup.
- **FR-010**: The system MUST run a nightly automatic backup and MUST also allow an on-demand backup
  started by the operator, both covering customer records and the attachment/import storage and
  producing a restorable copy.
- **FR-011**: The system MUST support a documented restore procedure that returns the system to the
  state captured in a backup.
- **FR-012**: A backup MUST NOT interrupt normal usage and MUST produce an internally consistent copy
  (no half-saved record or orphaned attachment reference).
- **FR-013**: The system MUST log startup, shutdown, and failure events with enough detail for the
  operator to identify which part failed.
- **FR-014**: The system MUST be operable without the internet for normal usage; any optional
  internet-dependent capability MUST fail gracefully and MUST NOT block local operation.
- **FR-015**: The system MUST retain at least 30 daily backup sets and prune older sets automatically,
  reporting each backup's date, scope, and result status.
- **FR-016**: A one-time download at installation time is permitted; after installation the system MUST
  NOT require outbound internet access to operate, including after restarts.
- **FR-017**: The system MUST provide a persistence probe that writes a marker through the running
  system, reports the stored marker on read, and is available from a device on the office network.

### Key Entities *(include if feature involves data)*

- **Deployment Host**: The single office server that runs the system; identified by its network address
  or hostname and by who operates it.
- **System Part**: One runnable component the startup procedure brings up (data store, application
  service, web interface, and secure-connection front door). Each has a running/failed health state.
- **Persistent Store Area**: A named, durable location holding one category of data: customer records,
  managed attachments, or staged legacy import files. Each has a location, a retained history, and an
  owner responsible for backup.
- **Secure System Address**: The single stable address devices use to reach the system, together with
  the trust state of that address on each client device.
- **Backup Set**: A dated, restorable copy covering the persistent store areas, with a recorded scope,
  result status, and restore instructions.
- **Deployment Record**: The documented operator runbook: startup, shutdown, health check, backup,
  restore, and first-visit device trust steps.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A new operator can bring the complete system online on a prepared office server in under
  30 minutes by following the documented runbook, with zero manual per-service configuration edits.
- **SC-002**: 100% of required system parts report healthy within 3 minutes of starting the documented
  procedure on the reference server.
- **SC-003**: A phone on the office network loads the system address with no security warning and shows
  a camera permission prompt on the first camera request, in 100% of attempts after first-visit setup.
- **SC-004**: Across 10 consecutive restart/rebuild cycles in acceptance testing, zero probe markers
  and zero managed test files are lost.
- **SC-005**: A full representative session (open the status view, write and read the probe, reach the
  managed storage area) completes with no internet connection available, in 100% of attempts.
- **SC-006**: A backup of a test dataset sized for the target scale (at least 8,000 record-sized entries
  and an equivalent attachment volume) completes without interrupting users and restores successfully
  to a state where 100% of sampled files are readable.
- **SC-007**: When a required persistent store area is missing or read-only, 100% of attempted startups
  stop with an error naming the affected area, and 0% start with an empty data set.
- **SC-008**: 100% of simulated failures (occupied port, stopped part, unavailable backup destination)
  are identifiable from the system status/log output within 2 minutes by an operator following the
  runbook.
- **SC-009**: After a simulated power loss and reboot, 100% of required system parts report healthy
  within 3 minutes with zero operator actions.
- **SC-010**: Over 30 consecutive nights, 30 automatic backups are produced with zero operator actions,
  the 30 most recent sets are retained, and older sets are pruned without manual cleanup.

## Assumptions

- **Single site, single server**: One always-on office server hosts the system for one office network;
  multi-site or cloud deployment is out of scope for this phase.
- **Fixed deployment platform**: The project constitution fixes container-based deployment with
  declared persistent storage; this specification treats that as an environmental constraint, not a
  design choice.
- **Reference server operating system**: The reference deployment server runs Windows 10/11 Pro with
  container support enabled; the runbook, auto-start configuration, and acceptance tests target
  Windows. A Linux server, if ever substituted, requires its own runbook revision.
- **Stable internal naming**: The office network can provide a stable internal hostname or fixed
  address for the server; the runbook documents how to set it.
- **Locally issued secure connection**: The secure connection is established using certificates issued
  and trusted locally within the office, with a documented per-device trust step. No public certificate
  authority is assumed to be available.
- **Working hours usage**: Normal usage happens during office hours on the office network; staff devices
  are company-managed or can follow the documented trust steps.
- **Business features are out of scope here**: Customer entry, scanning, Excel import/export, and
  permissions are specified in later phases. Phase 1 delivers the platform, a status view, a
  persistence probe, and the operator runbook; persistence is proven with probe data and placed test
  files rather than real customer records or attachment uploads.
- **Operator skill**: The operator can follow a written runbook, run commands on the server, and access
  the server's filesystem; no deep developer expertise is assumed.
- **Install-time internet**: The installation may download what it needs once, on install day; after
  installation, normal operation, restarts, and backups must all work with no internet access.
- **Backup destination**: A documented local or attached backup destination with room for at least 30
  daily backup sets is available; off-site replication is out of scope for this phase.
- **Restart tolerance**: Occasional brief downtime during operator-initiated restarts and restores is
  acceptable; continuous high-availability clustering is out of scope.
