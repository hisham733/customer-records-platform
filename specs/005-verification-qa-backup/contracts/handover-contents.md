# Contract: Handover Contents

The handover package is accepted when every item below exists, is current for the handed-over version,
and is referenced from `docs/HANDOVER-RECORD.md`.

## Required documents

| Document | Must contain |
|---|---|
| `docs/RUNBOOK.md` | Startup, stop, status, first-run trust, accounts, customers, documents, scan, public links, Excel export/import/legacy, backup, restore, upgrade, common failures, and the verification evidence tables |
| `docs/ADMIN-GUIDE.md` | Creating users, roles, the nine permissions, lockout recovery, password resets, last-admin rule, import jobs, backup/restore operations |
| `docs/STAFF-GUIDE.md` | Sign-in, forced password change, finding/editing customers, uploading, scanning with a phone, opening links, exporting/importing at a user level |
| `docs/KNOWN-ISSUES.md` | Every open defect with ID, severity, impact, workaround, owner, status |
| `docs/ACCEPTANCE-EVIDENCE.md` | One row per criterion with device, date, operator, result, evidence pointer, sign-off block |
| `docs/TRAINING-RECORD.md` | Date, attendees, topics, trainer, and confirmation that at least one administrator and two staff performed their core tasks |
| `docs/HANDOVER-RECORD.md` | Date, participants, software version, server address, backup drive, off-site location, evidence reference, accepted defects, signatures |

## Required operational readiness

- The root CA is trusted on the acceptance devices.
- The nightly backup task is registered and the backup status JSON reports `ok`.
- The weekly off-site copy has at least one verified record.
- The retention proof (30 generated sets) is recorded.
- The restore drill record shows a successful restore within 2 hours.
- The acceptance sheet has zero open critical/high defects.

## Sign-off fields

| Field | Rule |
|---|---|
| Handover date | ISO date |
| Participants | Names and roles |
| Software version | The reported app version |
| Server address | The stable system address |
| Backup drive | The attached backup destination |
| Off-site location | Where the removable drive is kept |
| Evidence reference | Path to the signed evidence sheet |
| Accepted defects | IDs of medium/low defects with workarounds |
| Signatures | Office manager and builder |
