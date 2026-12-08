# Arion Health Portal v3.0.6 — Local UAT Report

## Scope and evidence

This report consolidates the available local-UAT record and automated evidence. It distinguishes owner-reported manual observations, automated tests, source/documentation review, and deferred live integrations. No individual manual result, date, screenshot, or signature is invented. Phase 9 was accepted by the owner's overall confirmation rather than by individually recorded checks. Phase 11 live provider integrations remain deferred.

## Phase summary

| Phase | Area | Evidence and status |
|---|---|---|
| 1 | Environment preparation | Local UAT/E2E separation and synthetic-data controls documented; source/configuration verified. |
| 2 | Public website | Public routes, branding, responsive layout, chatbot, login, registration, recovery and not-found flows covered by Playwright. |
| 3 | Patient authentication and approval | Registration verification, reset, approval states, MFA-safe boundaries, pending/rejected restrictions and duplicate review covered by backend/frontend/E2E tests. |
| 4 | Patient portal and appointments | Booking, rescheduling, cancellation, records, certificates, notifications and ownership covered by automated regression. |
| 5 | Staff operations | Patients, walk-ins, invitations, queue, PWD review, history, analytics and Doctor scheduling covered by automated regression. |
| 6 | Doctor scheduling | Availability is Staff-managed; Doctor reads schedules and assigned Patients. Browser and backend authorization tests pass. |
| 7 | Arrival and queue | Confirm Arrival, priority ordering, no-show handling and persistence covered by E2E/backend tests. |
| 8 | Consultation and records | Medical records, optional prescriptions, certificates, completion rules, document access and Doctor ownership covered. |
| 9 | Admin operations | Account lifecycle, approvals, MFA, audit logs, pagination, analytics and role boundaries covered. Overall owner acceptance is recorded; individual manual checks are not available. |
| 10 | External integrations | Email/SMS adapters and safe failure behavior are tested with fake providers. Live delivery is deferred. |
| 11 | Security and privacy | Cross-role, ownership, input-hardening, audit, session, file-access and MFA rate-limit tests pass. |
| 12 | Responsive UX | Public and role dashboard evidence captured at 320, 390, 768, 1280 and 1920px; no overflow assertion failed. |
| 13 | Final regression | 735 backend, 237 frontend and 116 Playwright tests passed. |
| 14 | Security verification | Dependency audits report zero vulnerabilities; build and diff checks pass. |
| 15 | Documentation/sign-off | This report, release-readiness checklist and unsigned sign-off form complete the local milestone. |

## Adviser revisions

1. **Structured Philippine residential address:** shared Region/City-or-Municipality/Barangay/address-line model, dependent selections, searchable geography and legacy compatibility are implemented across registration, profile and walk-in flows.
2. **Centralized strong password policy:** one backend validator and matching live checklist enforce 12 Unicode characters, upper/lowercase, number, special character, and bcrypt's 72 UTF-8-byte limit for creation/replacement workflows.
3. **Staff Portal Invitations:** Staff-only listing, lifecycle statuses, masking, filtering, pagination, safe resend/retry behavior and claim preservation are implemented and covered by E2E/backend tests.
4. **Scheduled appointment workflow:** new appointments begin as Scheduled; Staff Confirm Arrival drives queue state and preserves ownership/audit behavior.
5. **Conditional approval and duplicate prevention:** pending/rejected accounts are restricted, Admin decisions are atomic/read-only after finalization, duplicate signals trigger review without merging records, and legacy Patients remain compatible.

## Resolved issue register

| ID | Resolution | Verification |
|---|---|---|
| UAT-001 | Pending/rejected banners, read-only profile behavior, booking/PWD restrictions and password access. | Backend/frontend/E2E regression passed. |
| UAT-002 | Restricted registration visibility in ordinary Staff/Doctor workflows and Admin approval filters/history. | Backend/frontend/E2E regression passed. |
| UAT-003 | Derived Doctor Pending Completion reminder and secure manual completion, including prior days. | Backend/frontend/E2E regression passed. |
| REG-001 | Account Approval selector updated to the current search label. | Focused and full Playwright passed. |
| REG-002 | Audit Logs helper now uses configured E2E base URL instead of port 5173. | Focused and full Playwright passed. |
| REG-003 | Admin pagination assertion reads API `patients.page_count` while requiring multiple pages. | Focused and full Playwright passed. |
| REG-004 | Doctor error interception matches the directory query specifically. | Focused and full Playwright passed. |

## Automated baseline

- Backend: 735 passed, 0 failed.
- Frontend: 237 passed, 0 failed.
- Playwright: 116 passed, 0 failed, 0 unexpected skips.
- Production build: passed.
- Frontend/backend dependency audits: zero reported vulnerabilities.
- `git diff --check`: passed.

## Historical and deferred verification

Automated coverage includes historical walk-in reuse, certificate expiration filtering, appointment-scoped document access, legacy Patients without portal accounts, and role-limited projections. Exact historical manual test notes are unavailable. Live Resend delivery, UniSMS delivery, OpenAI external calls, cron-job.org processing, production backups, and production monitoring remain deferred.

## Evidence

Fresh synthetic dashboard screenshots are under `artifacts/v3.0.6-screenshots/{patient,staff,doctor,admin}/`; public screenshots are in the same root. Prior milestone evidence remains in `artifacts/v3.0.2-screenshots/` through `artifacts/v3.0.5-screenshots/`.
