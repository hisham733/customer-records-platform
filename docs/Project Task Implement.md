# Project Task: Implement Strong Offline Device-Based Access Control Using mTLS

You are a senior security architect and full-stack engineer. Your task is to inspect, design, and implement a strong device-based access control system for an existing LAN-only web application.

The goal is to ensure that only **five approved devices** can access the protected application, even if someone knows the application URL, has a valid user login, or connects to the same local network.

The system must work completely offline, without cloud services, external authentication providers, or internet connectivity.

## 1. Project Context

The existing application has the following characteristics:

- It runs locally on a server using Docker.
- Caddy is used as the HTTPS reverse proxy and the main entry point.
- The application is accessible through the local network.
- The application already has its own authentication and authorization system.
- Some public file URLs, such as `/f/<token>`, may be accessible without normal application login.
- The network uses a TP-Link router.
- DHCP addresses may change.
- Target devices include:
  - Windows 10/11
  - Android
  - iPhone/iOS
  - Linux
- Users access the system through ordinary browsers:
  - Chrome
  - Edge
  - Safari
  - Firefox
- Maximum number of active devices: **5**.
- The customer must manage their own registered devices through the application.
- The system must not depend on internet connectivity.

Important: Do not assume any framework, database, container name, directory structure, or existing implementation. Inspect the actual project first.

## 2. Primary Security Objective

Implement mutual TLS (mTLS) device authentication.

Every approved device must have its own unique client certificate.

The application must require BOTH:

1. A valid existing application user login.
2. A valid client certificate belonging to an approved and active device.

Possessing only a username and password must not be sufficient to access protected resources.

Possessing only a valid device certificate must not be sufficient to access user-specific data.

The maximum number of active devices must be five per customer.

A sixth device must not be approved while five devices are active.

## 3. Mandatory Architecture

Implement the following logical components.

### A. Local Certificate Authority (CA)

Create a local certificate authority that operates entirely on the server.

Requirements:

- Root CA.
- Preferably an Intermediate CA for issuing client certificates.
- Secure private key storage.
- Client certificate issuance.
- Certificate expiration management.
- Certificate revocation management.
- Certificate serial number and fingerprint tracking.

Suggested validity periods:

- Root CA: 10 years.
- Intermediate CA: 5 years.
- Client certificates: 1 year initially.
- Renewal notification: 30 days before expiration.

These are initial recommendations and may be adjusted based on the existing infrastructure.

The CA private keys must never be exposed through the web application or downloadable by users.

### B. Device Enrollment Portal

Create a separate LAN-only device enrollment portal.

This portal must be accessible to new devices that do not yet have client certificates.

It must NOT expose the protected application or its data.

Features:

- Existing application user login.
- Request registration of a new device.
- Device name.
- Operating system.
- Browser information where available.
- CSR submission.
- Enrollment request status.
- Instructions for installing the issued certificate.

A new device must remain in `Pending` status until approved by an authorized administrator.

Do not allow the enrollment portal to become a bypass into protected application routes.

### C. Device Approval Workflow

An administrator must be able to:

- View pending device requests.
- Approve a device.
- Reject a device.
- Revoke an active device.
- View device details.
- View certificate expiration.
- View last-seen information.
- View device registration history.

Before approval, check the active-device limit.

If five devices are already active, reject further approvals unless an existing device is revoked first.

Pending devices must not count toward the active-device limit.

### D. Protected Application

The main application must require mTLS.

Use Caddy as the TLS enforcement layer where possible.

The intended behavior is:

- No client certificate: deny access.
- Invalid certificate: deny access.
- Untrusted certificate: deny access.
- Expired certificate: deny access.
- Revoked device: deny access.
- Device not marked Active: deny access.
- Valid certificate but no application login: require login.
- Valid certificate and valid application login: allow access according to existing permissions.

Every sensitive route must be protected, including:

- Main application pages.
- APIs.
- File downloads.
- Public token-based file URLs such as `/f/<token>`.
- Any alternative route that could expose protected data.

Do not assume protecting the homepage is sufficient.

## 4. Certificate Generation and Private Key Security

Preferred enrollment method:

1. The client device generates its own private key locally.
2. The private key must remain on that device.
3. The device generates a Certificate Signing Request (CSR).
4. The CSR is submitted to the enrollment portal.
5. An administrator approves the enrollment.
6. The local CA signs the CSR.
7. The issued certificate is returned to the device.
8. The device installs the certificate.

The server must never receive or store the client's private key.

Do not implement server-generated P12/PFX certificates as the default approach unless there is a documented technical limitation and an explicit security trade-off.

If a platform cannot conveniently generate a CSR, document the alternative and its security implications.

## 5. Certificate Revocation

Implement immediate application-level device revocation.

When an administrator revokes a device:

- Change its status to `Revoked`.
- Record the revocation timestamp and administrator.
- Prevent future access.
- Invalidate the device's certificate at the application authorization layer.
- Record the action in the audit log.

Important Caddy limitation:

Do not assume standard Caddy automatically checks a dynamically updated CRL or database of revoked certificates.

Investigate the actual Caddy version and available capabilities.

If Caddy does not provide the required dynamic revocation behavior, implement a secure backend verification mechanism or a suitable custom Caddy verifier.

Any certificate identity headers passed from Caddy to the backend must be protected:

- Caddy must overwrite or remove client-supplied versions of those headers.
- The backend must accept trusted certificate identity information only from Caddy.
- Direct access to the backend must be blocked.
- Never trust arbitrary HTTP headers as proof of a client certificate.

Document and test the revocation mechanism.

## 6. Database Design

Adapt the schema to the existing application and database.

Suggested entities:

### Device

- device_id
- customer_id
- user_id
- device_name
- os_type
- browser
- status: Pending / Active / Rejected / Revoked
- certificate_serial
- certificate_fingerprint
- created_at
- approved_at
- approved_by
- last_seen
- revoked_at
- revoked_by

### Device Certificate

- certificate_id
- device_id
- serial_number
- fingerprint
- issued_at
- expires_at
- revoked_at
- status

### Enrollment Request

- request_id
- user_id
- device_name
- os_type
- csr
- public_key_fingerprint
- status
- requested_at
- reviewed_at
- reviewed_by

### Security Audit Log

- event_id
- actor_user_id
- device_id
- action
- result
- timestamp
- metadata

Use appropriate foreign keys, indexes, constraints, and transaction handling.

The five-device limit must be enforced server-side and must be safe against concurrent approval requests.

Do not rely on frontend validation.

## 7. Certificate Installation and Browser Compatibility

Provide clear installation instructions for supported platforms.

### Windows 10/11

- Explain how to install the client certificate into the current user's Personal certificate store.
- Explain how Chrome and Edge use the Windows certificate store.
- Explain how to trust the local Root CA.

### Android

- Document client certificate installation.
- Explain any Android-specific browser limitations.
- Test the supported Chrome version.

### iPhone/iOS

- Investigate `.mobileconfig` profiles and certificate installation.
- Explain the user approval steps.
- Test Safari client-certificate behavior.

### Linux

- Document certificate installation.
- Cover Firefox/NSS and Chrome/Chromium differences.
- Explain how to trust the local Root CA.

Do not claim that all browsers behave identically.

Create a tested browser/OS compatibility matrix.

The initial target matrix should be:

| Platform | Preferred browser |
|---|---|
| Windows | Chrome or Edge |
| Android | Chrome |
| iPhone | Safari |
| Linux | Firefox or Chrome |

The exact supported combinations must be confirmed through testing.

## 8. Certificate Renewal

Implement certificate expiration monitoring.

Requirements:

- Show certificate expiration dates in the device management page.
- Notify users 30 days before expiration.
- Allow renewal requests.
- Issue a replacement certificate after appropriate verification.
- Preserve the device identity and audit history.

Important limitation:

A normal website cannot silently install or renew client certificates inside the operating system's certificate store across Windows, Android, iOS, and Linux.

Do not promise completely automatic renewal without MDM or a native device-management agent.

The expected browser-only workflow may require the user to approve and install a renewed certificate.

## 9. Customer Device Management Interface

Create a page such as:

`Settings → Security → Devices`

It should include:

### Overview

- Active devices: X / 5
- Pending requests.
- Revoked devices.
- Certificates expiring soon.

### Active Devices

Display:

- Device name.
- Operating system.
- Browser.
- Registration date.
- Last seen.
- Certificate expiration.
- Status.

Actions:

- Revoke device.

### Pending Requests

Actions:

- Approve.
- Reject.

### Security History

Display:

- Device registration.
- Approval.
- Rejection.
- Revocation.
- Certificate renewal.
- Failed authentication attempts.

Use the existing application's design system and conventions.

## 10. Network and Infrastructure Security

The deployment is LAN-only.

Requirements:

- No external internet access is required.
- Do not depend on Cloudflare, external APIs, public certificate authorities, or cloud authentication.
- Disable or remove any external tunnel or alternate route that bypasses Caddy.
- Ensure Caddy is the only permitted entry point to the protected application.
- Ensure the backend cannot be accessed directly from the LAN.
- Review Docker networking and port exposure.
- Review firewall rules and Docker DNAT behavior.
- Account for IPv4 and IPv6.
- Do not rely on DHCP IP addresses or MAC addresses as the primary device identity.

Do not modify firewall rules or Docker networking until the current configuration has been inspected and a rollback plan has been prepared.

## 11. Offline Requirements

The entire system must work without internet connectivity.

The following must work locally:

- Certificate authority.
- Certificate issuance.
- Device registration.
- Device approval.
- Certificate verification.
- Revocation.
- Application login.
- Device management.
- Audit logging.
- File access.

Document local DNS requirements and server/device time synchronization.

Correct time is essential for certificate validation.

## 12. Important Security Rules

Never:

- Store client private keys on the server.
- Trust client-supplied certificate headers.
- Allow access to public file URLs without device authentication.
- Rely only on IP or MAC allowlisting.
- Expose the CA private key through APIs.
- Allow more than five active devices.
- Let a pending device access protected resources.
- Bypass the existing application authentication.
- Depend on internet connectivity.
- Modify Docker volumes or delete data without explicit approval.
- Change firewall or network configuration without a documented rollback plan.

## 13. Implementation Workflow — Follow This Order

Do not start by modifying files.

### Phase 1: Read-Only Project Inspection

First inspect:

- Project directory structure.
- Docker Compose files.
- Caddyfile.
- Dockerfiles.
- Backend framework and authentication.
- Database models and migrations.
- API routes.
- Public file download implementation.
- Current network exposure.
- Existing certificate configuration.

Provide a report containing:

1. Current architecture.
2. Current security weaknesses.
3. Existing authentication flow.
4. Public routes and possible bypasses.
5. Docker and Caddy configuration.
6. Recommended implementation architecture.
7. Files that need modification.
8. Risks and rollback strategy.

Do not modify anything during this phase.

### Phase 2: Architecture Approval

Present the proposed design.

Explain:

- How mTLS will work with the actual Caddy version.
- How the enrollment portal will be isolated.
- How certificates will be issued.
- How revocation will be enforced.
- How the five-device limit will be guaranteed.
- How public file routes will be protected.
- How offline operation will be achieved.

Wait for approval before making infrastructure changes.

### Phase 3: Local CA and Certificate Infrastructure

Implement the CA and certificate issuance components.

Add tests for:

- Valid CSR.
- Invalid CSR.
- Certificate issuance.
- Certificate expiration.
- Invalid certificate.
- Untrusted certificate.
- Revoked certificate.

### Phase 4: Device Enrollment

Implement:

- Enrollment portal.
- CSR submission.
- Pending requests.
- Approval and rejection.
- Five-device enforcement.
- Certificate delivery.

### Phase 5: mTLS Enforcement

Integrate with Caddy.

Protect every sensitive route, including public file downloads.

Ensure the backend cannot be accessed directly.

Test all failure scenarios.

### Phase 6: Device Management UI

Implement the customer-facing device management page and security audit history.

### Phase 7: Renewal and Revocation

Implement renewal workflows, revocation, notifications, and audit events.

### Phase 8: Integration and Security Testing

Test the complete system.

Include:

- No certificate.
- Invalid certificate.
- Expired certificate.
- Revoked certificate.
- Pending device.
- Sixth device.
- Valid certificate but logged-out user.
- Valid user but no certificate.
- Direct backend access.
- Public file URL access.
- API access.
- Concurrent device approvals.
- Server restart.
- Docker restart.
- Offline operation.
- IPv4 and IPv6 access.

## 14. Testing and Documentation

Provide:

- Unit tests.
- Integration tests.
- Security tests.
- Caddy configuration validation.
- Docker deployment instructions.
- Certificate backup and recovery instructions.
- CA key backup procedure.
- Device installation guides.
- Device renewal guide.
- Device revocation guide.
- Troubleshooting guide.
- Rollback instructions.

Never claim a security feature is implemented unless it has been tested.

## 15. Final Acceptance Criteria

The implementation is complete only when all of the following are true:

1. Only five active devices can be registered per customer.
2. Every approved device has an independent client certificate.
3. The private key never leaves the device.
4. New devices require administrator approval.
5. Unregistered devices cannot access the protected application.
6. Revoked devices lose access.
7. Existing application login and permissions remain enforced.
8. Public file URLs are protected by device authentication.
9. The registration portal cannot bypass mTLS protection.
10. The system works without internet connectivity.
11. Device management and audit history work correctly.
12. Supported OS/browser combinations have been tested.
13. Docker data and existing application functionality remain intact.

## 16. Your First Response

Start with Phase 1 only.

Inspect the existing project in read-only mode.

Do not modify any files, containers, databases, Docker volumes, firewall rules, or network settings.

Return a concise but technically detailed inspection report and wait for approval before implementation.

If information is missing, ask for it instead of guessing.

**Priority: Security, data integrity, offline reliability, and compatibility with the existing application.**
