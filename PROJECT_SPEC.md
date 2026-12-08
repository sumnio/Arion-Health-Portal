# Arion Health Portal

## v3.0.6 frozen implementation scope

The current system is a React/Vite/JavaScript frontend with Tailwind styling and a Node.js/Express/Mongoose backend using MongoDB Atlas. Patient, Doctor, Staff, and Admin roles are enforced by server-side authorization; Admin access requires password verification followed by mandatory TOTP MFA. The implemented scope includes appointment scheduling and queue/check-in operations, clinical records, optional prescriptions, certificates, PWD verification, walk-in registration and secure portal claiming, notifications, privacy-safe email/SMS adapters, and a session-only chatbot. Historical and current security restrictions are documented in the handoff and UAT report; live provider delivery and production operations remain release prerequisites.

## v1.2.22 Admin Audit Logs UI

The Admin portal now includes **Audit Logs** at `/admin/audit-logs`. The page reuses the existing Admin route guard, so only an active Admin who has completed MFA may open it. Patient, Doctor, Staff, incomplete-MFA, inactive, and unauthenticated sessions receive no audit access.

The read-only page shows 10 newest-first events per server-paginated page: date and time, actor, role, category, readable action, safe target, and result. Date range, role, category, action, and result filters are server-side. One bounded, debounced search matches either the actor snapshot or the safe target identifier/display. Timestamps use the server value and display in `Asia/Manila` time.

The UI allowlists only table fields required by this page. It does not render request IDs, metadata, secrets, authentication material, clinical content, PWD documents, certificate contents, or uploaded-file contents, and it never fetches extra target details. Audit records remain append-only: there are no edit, delete, clear, restore, export, retention, or result-changing controls. Desktop uses a semantic table, tablet allows controlled table scrolling, and mobile converts rows to compact labelled cards. This work remains local and was not deployed.

## v1.2.20 final UI, accessibility, and release-readiness gate

v1.2.20 completes the final frontend consistency and accessibility review without changing any workflow or business behavior. Prescription-attachment previews and supporting-document viewers now trap keyboard focus, close with Escape, prevent background scrolling, and restore focus to the control that opened them. The notification-clear confirmation moves focus to the safe **Keep notifications** action, supports Escape, and restores focus afterward. Public/Auth and representative Patient, Doctor, Staff, and Admin pages remain usable across mobile, tablet, and desktop widths; operational calendars retain intentional internal horizontal scrolling.

No backend, schema, API, authentication, MFA, RBAC, scheduling, clinical, notification, provider, or environment behavior changed. The existing non-blocking frontend bundle-size warning remains a known release consideration; code splitting is outside this verification milestone. This work remains local and was not deployed.

## v1.2.19 role-by-role surgical UI polish

v1.2.19 applies the v1.2.18 visual baseline only to the remaining inconsistent role pages. Clinic Analytics, Doctor Patient lists and medical-record forms, Staff Calendar and walk-in surfaces, Admin account lists, notifications, Patient Profile/PWD forms, and public authentication cards now use tighter spacing, calmer borders and corner radii, smaller routine metrics, clearer rows, and more compact empty states. Tables remain readable, form labels and keyboard focus remain visible, and functional overlays retain appropriate elevation.

Pages that were already consistent were deliberately left unchanged, including the weekly Doctor Schedule, core dashboards, Patient appointments/records/certificates/prescriptions, Doctor certificate/history flows, Staff queue/PWD/Doctor management flows, the landing hero/map/carousel, and the Assistant. Navigation, routes, workflow behavior, backend code, schemas, APIs, permissions, providers, and environment settings are unchanged. This work remains local and has not been deployed.

## v1.2.18 UI audit and surgical cleanup

v1.2.18 standardizes the existing interface without redesigning workflows. Shared surface, border, radius, spacing, focus, control-height, link, card, and status-badge rules now keep public, Patient, Doctor, Staff, and Admin pages visually consistent. Oversized padding, headings, metric text, empty states, gradients, rounding, and decorative shadows were reduced where they made routine pages feel crowded or inconsistent. Functional overlays such as dialogs, notification menus, certificate previews, and the Assistant retain clear elevation.

Dashboard and booking surfaces now use shared card treatment, landing and portal copy is more literal, and core forms have consistent keyboard-visible focus. Responsive behavior remains intact, including 320-pixel Assistant and upload journeys and horizontally scrollable schedule content. No route, API, schema, permission, business rule, provider, environment value, or backend behavior changed. This work is local only and was not deployed.

## v1.2.10 appointment reschedule email link

After an eligible Patient successfully reschedules an appointment, Arion sends one privacy-safe operational email to the email address on that Patient's portal account. The email contains only the updated clinic date and time, the Doctor's display name when available, and a **View Updated Appointment** link built from the trusted `APP_BASE_URL`. It contains no reason for visit, diagnosis, notes, prescription, supporting document, certificate, medical record, Patient identity details, or login token.

The link opens `/patient/appointments/:appointmentId` and uses the existing protected-route behavior. A signed-out user must log in and is returned to that appointment only if the authenticated Patient owns it. The link is not a magic-login link and does not weaken appointment ownership or role checks.

Email is sent only after the guarded reschedule update succeeds. Failed, stale, repeated, unauthorized, or rolled-back attempts send nothing. The atomic stale-state guard ensures concurrent requests produce at most one successful transition and one email. A missing recipient, an unlinked Patient, disabled email, or provider failure never rolls back the appointment. The API reports a small delivery status so the Patient UI can show a safe partial-success message without exposing provider details. Existing in-app notifications and SMS reminder invalidation/versioning continue unchanged.

The current product has no Staff reschedule route or Staff reschedule UI. v1.2.10 does not invent that permission; the email service is reusable if an approved Staff reschedule workflow is added later. No schema, public route, dependency, environment, or deployment change was introduced.

## v1.2.9 returning Patient reuse, duplicate review, and invitation management

Staff Patient search is server-side and matches full name, canonical Philippine mobile number, normalized Patient invitation email, and linked AuthAccount email. Search responses are privacy-minimized to Patient identity, DOB, masked contact/email, Portal Access status, and optional last-visit time; they never include clinical records, diagnoses, prescriptions, certificates, PWD documents, supporting documents, or private audit data. Staff selects a returning Patient and creates the appointment under the existing `Patient.id`, preserving every existing relationship.

New walk-in registration performs an authoritative duplicate review before creation. Canonical contact or normalized email is a strong match; normalized full name plus DOB is a possible match; name alone does not block. Candidates remain separate and are never auto-merged. Staff may explicitly continue after reviewing allowed matches, but an email already attached to a Patient or AuthAccount cannot be assigned to a second portal identity. `Patient.portal_email` is uniquely indexed when present. Search remains bounded to 50 server results and uses the existing five-item client pagination.

Patient Detail now includes Portal Access management for active Staff. No Account may Send, Invitation Sent may Resend, and a failed attempt may Retry. Before claim, Staff may correct the email; issuing the replacement transactionally invalidates every earlier unused invitation and targets only the new normalized email. Active accounts expose no claim action and this workflow cannot change their login email. Invitation rate limits, one-time hashes, OTP verification, claim transactions, privacy-minimized email, and v1.2.8 partial-success behavior remain unchanged. No deployment was performed.

## v1.2.8 walk-in portal invitation foundation

Staff walk-in registration accepts an optional normalized email without creating credentials. After the same-day walk-in appointment is successfully saved, the backend creates a 24-hour one-time invitation and sends a privacy-minimized claim link. Email failure never rolls back the Patient or appointment and Staff may resend safely. Staff sees only No Account, Invitation Sent, or Active.

The public claim flow validates the opaque invitation, sends a protected ten-minute email OTP, verifies ownership with bounded attempts, and then lets the Patient create their own password. Final account creation links the new UserProfile/AuthAccount to the existing Patient in a guarded transaction, preserving all existing appointment and clinical relationships without creating another Patient. Tokens, OTPs, and claim sessions are stored only as keyed hashes; invitation email contains no clinical data. No deployment occurred.

## Backend transition status

The selected backend direction is Node.js, Express, and MongoDB through Mongoose. The backend now includes its foundation, approved models, authentication and authorization foundations, Patient profile and appointment APIs, Doctor scheduling/bookability APIs, clinical record/certificate/Doctor completion APIs, Staff operations APIs, and Admin account-management APIs.

Frontend authentication now uses the backend API through a centralized credentialed HTTP client. Login, Patient registration, logout, session restoration, and protected route guards are real. Patient, Doctor, Staff, and Admin portal feature data use live APIs.

Milestone 22 integration is complete. Production React modules use role-specific API repositories and services over the centralized `apiClient`; they do not import or fall back to legacy mock data. The remaining `src/mocks` and legacy in-memory repositories/services are retained only as deterministic fixtures for pre-integration unit coverage and are excluded from the production module graph.

## HTTP security baseline

The Express API applies Helmet globally before CORS, body parsing, and routes. Helmet's standard protections, including content-type sniffing, frame, referrer, and default Content Security Policy headers, are retained. The API serves JSON rather than frontend HTML, so it does not define a separate complex frontend CSP. `X-Powered-By` remains disabled.

JSON request bodies are limited to `100kb`, which supports the approved authentication, profile, scheduling, appointment, clinical, and account-management payloads without permitting unnecessarily large requests. The API does not consume URL-encoded form bodies, so it does not install an unused URL-encoded parser. Frontend-generated certificate PDFs are downloads derived from authorized JSON responses and are unaffected by the JSON request limit.

Malformed JSON returns `400 INVALID_JSON`, and JSON exceeding the limit returns `413 PAYLOAD_TOO_LARGE`. Both use the centralized safe error envelope, expose no stack trace or internals, and do not terminate the server. Credentialed CORS continues to use the configured frontend origin.

Local and test environments keep HSTS disabled so `localhost` and `127.0.0.1` HTTP development remain usable. Production keeps Helmet's HSTS default. Final HTTPS termination, proxy trust, and HSTS behavior require deployment-level verification before release.

### Targeted abuse protection

The API applies independent IP rate limiters to sensitive write endpoints rather than a global limiter that could disrupt dashboards, schedules, or queue refreshes:

- `POST /api/auth/login`: 10 failed attempts per 15 minutes. Successful logins do not consume this failure budget.
- `POST /api/auth/register`: 5 requests per 60 minutes.
- `POST /api/auth/verify-email`: 10 failed requests per 10 minutes; successful verification does not consume the failure budget.
- `POST /api/auth/resend-verification`: 3 requests per 60 minutes.
- `POST /api/auth/mfa/verify-setup` and `POST /api/auth/mfa/verify`: one shared budget of 5 failed verification attempts per 10 minutes. Successful verification does not consume the failure budget.
- `POST /api/admin/doctors` and `POST /api/admin/staff`: one shared budget of 20 authenticated Admin provisioning requests per 15 minutes.

Thresholds and windows are configurable through the documented `AUTH_LOGIN_RATE_LIMIT_*`, `AUTH_REGISTER_RATE_LIMIT_*`, `MFA_VERIFY_RATE_LIMIT_*`, and `ADMIN_PROVISION_RATE_LIMIT_*` environment variables. Exceeding a limit returns `429 RATE_LIMITED` with the generic message “Too many requests. Please try again later.” and standard rate-limit/`Retry-After` headers. The response does not identify an account, client IP, or internal limiter key. The frontend replaces all 429 details with the friendly message “Too many attempts. Please try again later.”

Admin authentication, active-account, role, and permission checks run before the provisioning limiter. Rate limiting supplements authorization and never replaces it. Unknown-email, wrong-password, and inactive-account login attempts retain the same `401 INVALID_CREDENTIALS` response until the shared client limit is reached.

Production Vercel execution uses MongoDB-backed atomic counters shared across Function instances, with independent namespaces for each policy and TTL cleanup. Failure of the shared store fails closed with safe `503 RATE_LIMIT_STORE_UNAVAILABLE`; it does not silently remove abuse protection. Local and test execution remain deterministic and do not require the deployment store. The limiters do not add permanent account lockout, password-policy change, or password reset, and Admin TOTP MFA remains separate. Production trusts exactly one proxy hop while local and test execution retain Express's default proxy behavior. Preview verified the shared login budget and proxy-aware resolved client IP; the final Production ingress must repeat this validation before unrestricted public launch.

## Notification backend foundation

The backend provides a shared, recipient-private notification inbox for authenticated active Patient, Staff, Doctor, and fully MFA-authenticated Admin accounts. Each Notification belongs to exactly one `UserProfile` and records that profile's role. Admin has no global notification-browsing authority. Inactive accounts, unauthenticated requests, pre-MFA Admin challenges, and attempts to access another recipient's notification are denied.

The authenticated API exposes `GET /api/notifications`, `GET /api/notifications/unread-count`, `PATCH /api/notifications/:notificationId/read`, `PATCH /api/notifications/read-all`, and `PATCH /api/notifications/clear-all`. Listing is newest first, supports validated `unread_only`, `page`, and `limit` parameters, defaults to 20 items, and caps the limit at 50. Mark-read and clear-all operations are recipient-scoped and idempotent. Read state and soft-dismiss timestamps use server time, while responses omit raw recipient identifiers and authentication data.

New workflow notifications may store only three optional server-derived rich-context fields: `patient_display_name`, `doctor_display_name`, and `appointment_at`. Patient notifications omit Patient name and may expose the assigned Doctor name and own schedule; Staff notifications may expose operational Patient/Doctor names and schedule; Doctor notifications may expose the related Patient name and schedule but omit Doctor name; Admin receives no routine Appointment context. The API projects only these approved fields. Existing documents without context need no migration and continue to render safely. Visit reason, urgency reason or explanation, diagnosis, notes, prescriptions, certificates, DOB, contact details, address, actor IDs, and arbitrary metadata remain prohibited.

Notification creation is internal-only through a validated service; there is no `POST /api/notifications` route. Approved workflow triggers run only after the authoritative state transition succeeds. Patient self-booking notifies every active Staff profile and the assigned active Doctor. Staff-created appointments notify the assigned active Doctor. Pending-to-confirmed changes notify a linked active Patient; Confirm Arrival also notifies the assigned active Doctor, and a pending appointment confirmed through arrival produces both approved events. Patient rescheduling and cancellation notify the linked active Patient, every active Staff profile, and the assigned active Doctor. Staff cancellation notifies the linked active Patient and assigned active Doctor, but does not notify Staff or Admin. Normal-to-Urgent notifies the assigned active Doctor, while returning to Normal does not. Doctor completion notifies the linked active Patient. Unlinked walk-ins and inactive or invalid recipient profiles are skipped, unrelated Doctors and Admin are never routine recipients, and one document is created per recipient.

Triggers are sourced only from successful atomic or concurrency-guarded mutations, so failed, stale, repeated, or no-op requests produce no notification. Notification delivery is a post-transition best-effort side effect: a failure is safely logged by event type, recipient role, appointment ID, outcome, and server timestamp, other Staff recipients continue, and the completed business action is not rolled back. Message bodies, names, visit reasons, urgency explanations, and clinical or secret content are never logged. Every workflow notification uses the Appointment as its related resource; no action path is stored.

Every fully authenticated role layout includes a shared notification bell. It fetches the unread count once after the authenticated layout mounts and refreshes only when the user opens the notification panel or performs an inbox action; there is no polling or realtime connection. The badge shows exact counts through 99 and `99+` above that. The panel remains compact with title, short message, event time, unread state, and a link to the role's protected notification page. Patient, Staff, Doctor, and Admin notification pages share the same implementation, with All/Unread filters, five-item previous/next pagination, individually separated cards, a prominent Mark all as read button, an explicit per-item Mark as read action, and a confirmed Clear notifications action. Clearing soft-dismisses only the authenticated recipient's visible inbox, resets that recipient's unread count, and retains the underlying Notification documents for clinic history. Rich cards label Appointment time separately from the type-specific event time derived from `created_at`; old records omit only the unavailable Appointment row. Notification content is informational only and has no invented workflow navigation. Logging out clears the UI state by unmounting the role layout, and Admin UI remains inaccessible before successful MFA.

Appointment reminders, security/account triggers, email/SMS/push delivery, jobs, preferences, hard deletion, restore/unarchive, mark-unread, realtime delivery, and retention/TTL behavior remain unimplemented.

## Clinical API status

The assigned active Doctor may create one MedicalRecord for a confirmed Appointment through `POST /api/doctor/appointments/:appointmentId/medical-record`. Patient and Doctor IDs are resolved from the Appointment and authenticated Doctor; clients cannot choose them. Zero or more validated Prescriptions are created with the MedicalRecord. MongoDB transactions are used when supported, with explicit cleanup fallback for development deployments that do not support transactions.

Doctors may read only records from their own consultations through `GET /api/doctor/patients/:patientId/records` and `GET /api/doctor/records/:recordId`. Patients may read only their own records through `GET /api/patient/records` and `GET /api/patient/records/:recordId`. No MedicalRecord or Prescription edit/delete API exists in the MVP.

`POST /api/doctor/records/:recordId/certificates` directly issues a certificate, matching the approved UI flow. The server generates its unique human-readable certificate number and links the authenticated Doctor, Patient, and MedicalRecord. Patients see only their own issued certificates; Doctors see only certificates they issued. Responses resolve Doctor display name, specialty, license number, PTR number, and signature availability from the Doctor profile, and include shared clinic display configuration without exposing the protected signature path. Issued certificates have no edit/delete API.

`PATCH /api/doctor/appointments/:appointmentId/complete` is restricted to the assigned Doctor. It requires a confirmed, checked-in Appointment and its saved MedicalRecord. Staff, Patient, and Admin roles cannot complete consultations or call clinical creation endpoints.

## Staff operations API status

Staff can search operational Patient information with `GET /api/staff/patients?search=`, open `/staff/patients/:patientId`, review duplicates with `POST /api/staff/patients/walk-in/duplicate-check`, register guest walk-ins with `POST /api/staff/patients/walk-in`, and create same-day walk-in Appointments with `POST /api/staff/patients/:patientId/walk-in-appointments`. Search results are restricted to masked identity/contact data, Portal Access status, and optional last visit. The detail response includes safe Patient demographics and newest-first operational Appointment history: date/time, status, Doctor, visit type and reason, arrival, queue priority, and Patient-versus-Staff origin. The Patient Detail UI shows this history five appointments per page. Walk-in registration creates only a Patient with `user_profile_id = null`; it creates no UserProfile or AuthAccount. Contact, email, and name-plus-DOB matches require review; allowed matches require explicit confirmation, name alone does not block, and records are never auto-merged.

Staff-created walk-in Appointments are immediately `confirmed`, matching the approved Staff UI flow. They use the existing Appointment entity, preserve `Patient.id`, store the authenticated Staff UserProfile in `created_by`, and remain subject to same-Doctor slot uniqueness. `GET /api/staff/doctors/:doctorId/available-slots?date=YYYY-MM-DD` reuses the authoritative published-slot calculation for the Staff walk-in picker: selectable slots must be published, current, and unblocked, while occupied times remain visible without Patient information and are disabled. The server repeats the same availability validation before creating the walk-in Appointment. The walk-in page shows only the five most recent consultation dates and does not duplicate the Appointment Queue preview. Patient self-bookings remain `pending` and visible in the Staff Calendar. The standalone `PATCH /api/staff/appointments/:appointmentId/confirm` transition remains available for compatibility, but routine arrival uses the atomic check-in transition below.

`PATCH /api/staff/appointments/:appointmentId/check-in` is the Staff Confirm Arrival transition. In one conditional database update, it accepts an unchecked `pending` or `confirmed` Appointment on the current clinic day, sets `status = confirmed`, and sets `check_in_at` from trusted server time without overwriting an existing timestamp. `GET /api/staff/queue` returns only confirmed, checked-in Appointments on the current clinic day. Queue order is Urgent, then the shared Senior/PWD tier, then Normal; same-tier ordering uses `check_in_at`. Senior status is derived from DOB and is not stored.

`PATCH /api/staff/appointments/:appointmentId/priority` changes only checked-in confirmed Appointments. Normal to Urgent requires exactly one approved reason: Sudden worsening of condition; Severe pain or discomfort; Breathing difficulty or respiratory concern; Dizziness, weakness, or risk of fainting; Active bleeding or recent injury; Doctor-directed priority; or Other urgent concern. Other requires a bounded explanation. Urgent to Normal requires a bounded correction reason. Each change and its append-only `AppointmentPriorityAudit` event commit in one MongoDB transaction; actor and timestamp are server-derived. Staff may read this history, and only the Doctor assigned to the Appointment may read it through the Doctor route. Patient and Admin receive no urgency-history access.

`PATCH /api/staff/appointments/:appointmentId/no-show` preserves an eligible unchecked pending/confirmed Appointment while changing its status to `no_show`, which removes it from the queue. Staff may perform this explicit action only when trusted server time is at least five minutes after the scheduled start; there is no automatic no-show transition. Doctor completion likewise removes an Appointment from Staff queue results. No Staff completion endpoint exists.

`GET /api/staff/patients/:patientId/record-summary` returns only non-clinical record metadata: Patient name, encounter time, and attending Doctor. It excludes diagnosis, notes, prescriptions, and certificate content.

The live Staff frontend uses `GET /api/staff/appointments?date=YYYY-MM-DD` for operational calendar/day data, `GET /api/staff/doctors` for the active Doctor directory, and `GET /api/staff/patients/:patientId` for Patient demographics plus operational Appointment history. These endpoints expose only the fields needed by approved Staff workflows and no MedicalRecord body. `PATCH /api/staff/appointments/:appointmentId/cancel` preserves the Appointment while allowing Staff to cancel only an unchecked pending or confirmed Appointment.

## Admin account API status

Admin-only `/api/admin/doctors` and `/api/admin/staff` APIs provision linked AuthAccount, UserProfile, and Doctor/Staff records. Roles are assigned server-side, passwords are stored only as bcrypt hashes in AuthAccount, and responses never expose hashes. Doctor and Staff list/detail/update routes return only approved non-clinical administrative fields. Provisioning uses MongoDB transactions when available with rollback cleanup when transactions are unavailable.

Doctor, Staff, and linked Patient portal lifecycle routes explicitly deactivate or reactivate the related UserProfile using only `active` and `inactive`. They preserve the role profile ID, UserProfile ID, AuthAccount, Appointments, created-by references, and clinical history. There are no hard-delete endpoints. Existing active-account authorization immediately denies protected access after deactivation.

`GET /api/admin/patients` and `GET /api/admin/patients/:patientId` return basic Patient/account information only and support name/contact search plus `active`, `inactive`, and `no_account` filters. A Patient with `user_profile_id = null` has no portal lifecycle action; Admin cannot create an account for that walk-in through this milestone. Admin remains unable to read or edit clinical data through account routes.

Current transition:

```text
React -> service layer -> API repositories -> Express API -> MongoDB
                         (authentication, authorization, Patient/appointment, scheduling, clinical, Staff operations, and Admin account APIs implemented)
```

## Patient and appointment backend API

The authenticated Patient API provides:

- `GET /api/patient/profile`
- `PATCH /api/patient/profile`
- `POST /api/patient/appointments`
- `GET /api/patient/appointments`
- `GET /api/patient/appointments/:appointmentId`
- `PATCH /api/patient/appointments/:appointmentId/cancel`
- `PATCH /api/patient/appointments/:appointmentId/reschedule`

Every Patient endpoint requires a valid authenticated session, an active UserProfile with role `patient`, and a Patient linked through `Patient.user_profile_id`. The API never accepts `patient_id` for self-service operations. Profile lookup, appointment list/detail, creation, and cancellation are scoped to that linked Patient. Appointment ownership failures use the same not-found response as missing appointments to avoid exposing another Patient's data.

Patient profile updates support the approved contact and emergency-contact fields, PWD status, and the existing profile workflow's `dob` and `sex` fields. The frontend initially presents these values read-only and requires an explicit Edit Profile action before enabling approved fields; successful saves show visible confirmation near the form actions. Updating `full_name` or `contact_number` also keeps the linked UserProfile's shared display/contact values synchronized. Every editable portal contact-number form—Patient registration, Patient profile contacts, Staff walk-in registration, and Admin Doctor/Staff account management—requires a canonical Philippine mobile number matching `^09\d{9}$`: exactly 11 digits beginning with `09`. Formatting spaces may be removed before validation and storage, but letters, punctuation, other prefixes, shorter/longer values, and `+63` are rejected. The UI accepts digits only, silently ignores input beyond 11 digits so an already valid number remains valid and savable, and presents incomplete or invalid-number feedback on blur or save. Emergency contact numbers remain optional, but a provided value follows the same rule. Identifiers, account status, role, allergies, and clinical data cannot be changed through this endpoint. Emergency-contact fields remain visible only in the Patient self-profile UI. Allergies are visible to the Patient and an assigned/related Doctor but not Staff or Admin; PWD status remains operationally visible to Staff and an assigned/related Doctor.

The Patient appointment list retains the All Appointments, Upcoming, and Past & Cancelled views. Each filtered view is paginated at five appointments per page and resets to the first page when the Patient switches filters. This is display-only and does not remove Appointment history.

The Patient My Records list uses five-item previous/next pagination. My Certificates uses backend-filtered, five-item pagination independently for Active and Archived views. Record search applies before pagination and resets the record list to the first page. Pagination never deletes medical history or issued certificates.

Patient appointment creation accepts only `doctor_id`, `appointment_at`, canonical `visit_type`, and the schema-required `reason`. Patient self-booking uses the approved visit-reason labels; selecting `Other concern` requires details and stores the normalized value as `Other concern: [trimmed text]`. Staff walk-in creation retains its existing free-text reason behavior. The server derives the Patient, sets `created_by` to the authenticated Patient UserProfile ID, sets `status = pending`, `priority = normal`, and `check_in_at = null`, enforces future 30-minute slot boundaries and the approved 14-day Patient booking window, and maps the active same-Doctor/time unique-index collision to HTTP 409. Clients cannot choose or override the creator identity.

Patients may cancel only their own future `pending` or `confirmed` appointments before check-in and before a MedicalRecord has been saved for the consultation. Cancellation changes the status to `cancelled` and preserves the document. Checked-in, recorded, completed, cancelled, and no-show appointments reject cancellation. This prevents a completed clinical encounter from being cancelled even if its shared Appointment status has not yet been updated to `completed`.

Patients may reschedule only an owned Appointment originally created by their authenticated Patient account. The original Appointment must be `pending` or unchecked `confirmed`, have no MedicalRecord, and remain at least 60 minutes away; exactly 60 minutes is allowed. `PATCH /api/patient/appointments/:appointmentId/reschedule` accepts only `appointment_at`, keeps the same Appointment ID, Patient, Doctor, visit type, reason, priority, and `created_by`, and resets status to `pending`. The target is revalidated against the trusted current time, 30-minute boundary, clinic-local 14-day horizon, published availability, blocked time, configured clinic hours, and the existing unique Doctor/time constraint. No dedicated reschedule history is stored.

The Staff lifecycle action `PATCH /api/staff/appointments/:appointmentId/confirm` requires an active Staff account and permits only `pending -> confirmed`. The backend also implements the approved check-in, queue, no-show, priority, and walk-in operations. Consultation completion remains Doctor-owned.

Server-side booking requires date-specific DoctorPublishedAvailability, removes DoctorBlockedTime overlaps and active occupied slots, and applies configured clinic hours when present. The existing MongoDB partial unique index remains the final concurrency guard against same-Doctor active slot collisions. Patient booking, Doctor scheduling, Staff operations, and Admin account management use live APIs.

## Staff-managed Doctor scheduling and bookability backend API

Authenticated Doctors read only their own schedule through the first three routes below. Active Staff manages schedules for active Doctors through the remaining routes:

- `GET /api/doctor/availability`
- `GET /api/doctor/published-availability`
- `GET /api/doctor/blocked-times`
- `GET /api/staff/doctors/:doctorId/schedule`
- `POST /api/staff/doctors/:doctorId/availability`
- `PATCH`, `DELETE /api/staff/doctors/:doctorId/availability/:availabilityId`
- `POST /api/staff/doctors/:doctorId/published-availability`
- `PATCH /api/staff/doctors/:doctorId/published-availability/:publishedId`
- `POST /api/staff/doctors/:doctorId/published-availability/:publishedId/exceptions`
- `DELETE /api/staff/doctors/:doctorId/published-availability/:publishedId`
- `POST /api/staff/doctors/:doctorId/blocked-times`
- `DELETE /api/staff/doctors/:doctorId/blocked-times/:blockedTimeId`

Doctor reads resolve ownership from the authenticated UserProfile. Staff mutations take the target Doctor only from the validated path and reject inactive or missing Doctors; request bodies cannot set Doctor identity or other protected fields. Multiple non-overlapping recurring working-hour ranges on one weekday are supported.

Staff may publish a booking range for one date or repeat it every week from a selected first date. The first date must be today through 30 days ahead. Every published range uses 30-minute boundaries, must stay inside active working hours, and cannot overlap another applicable publication. A weekly publication continues on the same weekday until Staff stops it. Staff may remove one occurrence without stopping later weeks, change the time for one occurrence, or change the base time for the weekly series. One-date changes are stored as date overrides and remain unchanged if the base weekly time is edited later. Active schedule lists hide expired one-date publications and ended blocked periods without deleting stored history. Successful Staff mutations emit redacted structured operational events with actor, target Doctor, action, record, outcome, and timestamp; blocked reasons and request bodies are not logged.

Patients retrieve bookable times through `GET /api/patient/doctors/:doctorId/available-slots?date=YYYY-MM-DD`. Working hours alone never produce Patient slots. Slot generation expands one-date and weekly publications, applies any one-date time override or removed-date exception, removes past times and DoctorBlockedTime overlaps, and returns appointments in the blocking statuses `pending`, `confirmed`, and `completed` only as anonymous occupied slots with `available: false`; Patient booking and rescheduling display those times but disable selection. The Patient date must be within the 14-day horizon. `POST /api/patient/appointments` applies the same availability calculation before persistence, while the MongoDB partial unique index handles concurrent same-Doctor slot attempts.

DoctorBlockedTime accepts timestamp intervals for partial-day or whole-day blocks. A new block that overlaps an active existing Appointment is rejected with HTTP 409; the Appointment is never cancelled, moved, or deleted. Removing recurring, published, or blocked schedule records also leaves Appointment history intact.

Scheduling uses `CLINIC_TIME_ZONE`, currently defaulting to the centralized development assumption `Asia/Manila`. DoctorPublishedAvailability stores a date-only value normalized to UTC midnight plus clinic-local `start_time` and `end_time`. Appointment and DoctorBlockedTime values are absolute timestamps. `CLINIC_OPEN_TIME` and `CLINIC_CLOSE_TIME` form an optional configuration boundary and must be supplied together as ordered 30-minute `HH:MM` values. Their exact production values remain TBD; when blank, no invented clinic-hours restriction is applied.

## Purpose
Arion Health Portal is a clinic management and patient portal system.

## Roles
- Patient
- Doctor
- Staff
- Admin

## Authentication, registration, and authorization

`/login` is the single shared public login route for Patient, Doctor, Staff, and Admin. The final form uses the user's real account credentials and does not ask the user to select a role. After successful authentication, the application reads the trusted linked UserProfile to determine role and account status.

The Express backend owns account email and password hashes in a dedicated AuthAccount model. Passwords and password hashes must not be stored in UserProfile, Patient, Doctor, or Staff. UserProfile stores application identity, the approved role, common contact information, and account status.

Authentication uses a server-signed JWT stored in the `arion_auth` HttpOnly cookie. The cookie uses `SameSite=Lax`, an eight-hour expiration, and `Secure` in production. The JWT is not stored in browser localStorage. `AUTH_SECRET` is required when the API starts and must remain outside source control.

Admin accounts require TOTP MFA. Correct Admin email/password credentials create only a separate ten-minute HttpOnly `arion_mfa_challenge` cookie and return `MFA_SETUP_REQUIRED` or `MFA_REQUIRED`; this pre-authentication state cannot access `/admin/*` or any protected API. First-time enrollment uses `POST /api/auth/mfa/setup` and `POST /api/auth/mfa/verify-setup`. Later logins use `POST /api/auth/mfa/verify`. Only successful MFA verification consumes the challenge and issues `arion_auth`. Patient, Doctor, and Staff login remains password-only.

Admin TOTP secrets are generated and verified through `otplib`, encrypted at rest with AES-256-GCM and a separate `MFA_ENCRYPTION_KEY`, excluded from APIs, and never logged. Verification accepts six-digit codes with one 30-second step of clock tolerance and allows five failed attempts per ten minutes. Consumed, invalid, and expired challenges are rejected. QR and manual enrollment keys appear only during initial setup. Recovery codes and self-service MFA reset are explicitly deferred; a lost authenticator requires controlled offline operator recovery.

The backend authentication endpoints are `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/verification-status`, `POST /api/auth/verify-email`, `POST /api/auth/resend-verification`, the three Admin MFA endpoints, `POST /api/auth/logout`, and `GET /api/auth/me`. Registration is Patient-only, shared login resolves the trusted linked UserProfile, inactive accounts receive the same generic credentials error as other login failures, logout clears authentication/MFA/email-verification cookies, and `/api/auth/me` returns only safe profile fields.

`/register` is Patient self-registration only. Public registration must create only Patient access and must not accept a client-selected Doctor, Staff, or Admin role. Admin provisions Doctor and Staff accounts through approved account-management workflows. The Admin account is provisioned separately and does not use public registration. Patients cannot promote their own role.

Approved UserProfile roles remain only `patient`, `doctor`, `staff`, and `admin`. After successful login, navigation redirects are:

- `patient` -> `/patient/dashboard`
- `doctor` -> `/doctor/dashboard`
- `staff` -> `/staff/dashboard`
- `admin` -> `/admin/dashboard`

Role redirects are navigation only and are not an authorization control. Every protected route must verify that the user is authenticated, the linked UserProfile status is `active`, and the UserProfile role is allowed for the route:

- `/patient/*` -> Patient only
- `/doctor/*` -> Doctor only
- `/staff/*` -> Staff only
- `/admin/*` -> Admin only

Unauthenticated users attempting a protected route are redirected to `/login`. Authenticated users with the wrong role are sent to `/unauthorized` or denied access. An inactive account must not receive normal authenticated portal access. Deactivation continues to preserve historical records and relationships.

Authentication answers who the user is; role-based authorization determines what the user may do. Frontend route guards must later be combined with backend authorization and database-enforced access controls. Supabase RLS may provide part of those controls when Supabase is selected. Hiding routes or buttons is not sufficient security.

The frontend uses these backend authentication endpoints through its service layer. Every request includes credentials so the browser can send the HttpOnly cookie. Application startup calls `/api/auth/me` before protected content renders; a normal initial `401` becomes guest state. Login redirects by the trusted returned UserProfile role, protected route groups enforce the matching active role, and logout clears frontend state even when the server session has already expired. The former mock role selector, preview login, and “Exit mock preview” controls have been removed.

The frontend never reads or stores the JWT, MFA challenge, email-verification session, OTP, or TOTP secret in localStorage or sessionStorage. The login page holds only the current in-memory Admin MFA step, renders the enrollment QR with `qrcode`, and does not treat MFA-pending or email-verification-pending state as authenticated. Password recovery remains later work. Patient, Doctor, Staff, and Admin feature repositories use the live API.

### Backend authorization foundation

Protected backend actions follow this order: validate the JWT cookie, resolve a safe UserProfile, require `status = active`, require an approved role or permission, then apply a resource ownership check when the feature requires it.

- Missing, invalid, or expired authentication returns `401 UNAUTHENTICATED`.
- A valid authenticated account with the wrong role or failed ownership check returns `403 FORBIDDEN`.
- A valid cookie whose UserProfile has since become inactive returns `403 ACCOUNT_INACTIVE`.
- Authorization context contains only `user_profile_id`, `display_name`, `role`, and `status`; it never includes credentials or password hashes.

The approved foundation permissions are:

| Role | Foundation permission scope |
|---|---|
| Patient | Patient self-service; later feature routes must also verify Patient ownership |
| Doctor | Doctor portal, MedicalRecord creation, certificate issuance, and consultation completion subject to assignment/ownership and workflow rules |
| Staff | Operational Staff workflows only; no record creation, certificate issuance, or consultation completion |
| Admin | Account management only; Admin is not a clinical superuser |

Only the Doctor assigned to an Appointment may complete its consultation. The role policy admits Doctors to that future action, while the feature endpoint must also resolve the Appointment and apply the ownership helper against the assigned Doctor. No consultation-completion endpoint is added in this milestone.

Authorization probe routes used by automated and live validation are disabled by default and are not normal feature APIs.

## Core MVP

### Patient
- Register/login
- Book appointment
- View appointments
- View medical records
- View medical certificates
- Manage profile

### Doctor
- View schedule
- View own recurring availability, active publications, and current/future blocked time read-only
- View patient information
- Create medical records
- Mark an assigned eligible consultation completed after its MedicalRecord has been saved
- Issue medical certificates

### Staff
- View the Staff Dashboard
- View and manage the clinic calendar and appointment operations
- View active Doctors and manage each Doctor's schedule through the dedicated Doctors workflow
- Search existing patients and register walk-in patients
- Create same-day walk-in appointments
- Check in patients and manage the queue

## Staff permissions

Staff access follows least-privilege principles and is limited to clinic operations plus the approved limited medical-record summary.

### Operational access

Staff may:

- view the Staff Dashboard;
- view and manage the clinic calendar;
- view active Doctors at `/staff/doctors` and manage one Doctor's working hours, booking dates, and time off at `/staff/doctors/:id/schedule`;
- view operational appointment details;
- confirm eligible appointments;
- cancel eligible appointments when appropriate;
- search existing patients;
- view basic patient information needed for appointment, walk-in, check-in, and queue workflows;
- register walk-in patients and create their same-day Appointments;
- check in eligible patients and manage the queue; and
- mark eligible unattended appointments as no-show.

The Staff Dashboard previews at most five active-queue patients. The Patients directory, Doctors directory, and each Appointment Queue view show five entries per page. Appointment Queue uses separate Active Queue, Scheduled, and Completed / Cancelled / No-show navigation tabs so terminal appointments do not lengthen the main queue view. Staff Notifications likewise show five notifications per page.

These permissions must continue to follow the approved Appointment and queue rules. Staff pages must not be used to edit clinical history or mark a consultation completed. Completion is owned by the Doctor assigned to the Appointment.

### Limited read-only medical-record visibility

When operationally necessary, Staff may view only:

- patient name;
- encounter date;
- attending doctor; and
- short diagnosis summary.

Staff must not view detailed doctor notes, full prescription details, MedicalCertificate contents, or sensitive clinical narrative beyond the approved short diagnosis summary. More detailed clinical information remains Doctor-only.

### Prohibited actions

Staff must not create, edit, or delete MedicalRecords; create or edit Prescriptions; issue, edit, or delete MedicalCertificates; modify Doctor clinical decisions; edit patient clinical history; or manage Doctor, Staff, or Admin accounts.

## Consultation completion

Only the Doctor assigned to an Appointment may mark its consultation `completed`. In the normal scheduled and walk-in flow, the Doctor first saves the linked MedicalRecord and then explicitly confirms completion. A `cancelled`, `no_show`, or already `completed` Appointment cannot be completed again. Saved MedicalRecords remain read-only.

Staff may observe the shared Appointment status but may not set it to `completed`. Completion removes the checked-in patient from the active waiting queue and must appear consistently in Doctor schedule/detail views, Staff dashboard/calendar/queue views, and the Patient's appointment list/detail. The system uses the existing Appointment `status`; it must not create separate Doctor and Staff completion fields.

These restrictions must later be enforced by backend authorization and database access policy. Supabase RLS is one possible enforcement mechanism. Hiding UI controls is not sufficient.

### Admin
- Manage doctors
- Manage staff
- View Patient account information and deactivate/reactivate Patient portal access through `/admin/patients`
- Deactivate/reactivate Doctor accounts, Staff accounts, and Patient portal access; never delete historical clinical data

## Admin Patient account management

`/admin/patients` is the approved Admin route for Patient portal-account administration. It does not grant clinical management access.

Admin may view only the basic information needed for account administration:

- `Patient.full_name`;
- Patient or linked UserProfile contact number as appropriate;
- linked `UserProfile.status` (`active` or `inactive`);
- basic account/profile identifiers needed to preserve the Patient-to-UserProfile link; and
- `UserProfile.created_at` as the account creation date when a portal account exists.

A Patient with `user_profile_id = null` has no portal account. This is not an additional account status; `active` and `inactive` remain the only UserProfile statuses.

Admin may deactivate an active Patient portal account by setting its existing UserProfile status to `inactive`, and may reactivate that same account by returning the status to `active`. Deactivation prevents portal/account access only. It must not unlink or hard-delete the Patient or UserProfile.

The same `Patient.id` must be preserved during deactivation, reactivation, and appropriate relinking of a returning Patient. Do not create a second Patient or medical-history identity. Appointment, MedicalRecord, Prescription, and MedicalCertificate history and relationships must remain intact.

Admin must not create or edit MedicalRecords, diagnoses, doctor notes, Prescriptions, or MedicalCertificates; issue certificates; alter Doctor clinical decisions; or permanently delete Patient clinical history.

Future backend authorization and database access controls must enforce this account-only boundary. Supabase RLS is one possible enforcement mechanism. Hiding clinical controls in `/admin/patients` is not sufficient.

## Doctor profile and clinical document rules

- Doctor contains `id`, `specialty`, `license_number`, `ptr_number`, and `signature_path` only.
- Doctor display name, contact number, and account status come from the linked UserProfile. Do not duplicate them in Doctor or add password/username fields.
- Doctor license and PTR numbers will later be displayed on issued medical certificates.
- `signature_path` references the doctor's signature image, which must be stored in protected object/file storage, such as Supabase Storage when that provider is selected. Do not store image binary in Doctor.
- Saved medical records and issued medical certificates remain read-only.
- Active Staff manages schedules for active Doctors under the scheduling rules below. Doctors retain read-only visibility of their own schedule.

## Medical certificate rules

MedicalCertificate contains `id`, unique `medical_certificate_number`, `patient_id`, `doctor_id`, nullable `medical_record_id`, server-authoritative `date_issued`, backward-compatible `purpose`, nullable structured `purpose_code`, nullable `custom_purpose`, `diagnosis_summary`, nullable legacy-compatible `recommendation`, nullable `valid_until`, `status`, immutable nullable PDF artifact fields (`pdf_storage_file_id`, `pdf_sha256`, `pdf_file_size`, `pdf_render_version`, `pdf_generated_at`), `created_at`, and `updated_at`. New certificate issuance accepts only Sick Leave, School Absence, Fit to Return, Medical Consultation, Follow-up Consultation, Work Clearance, Travel / General Purpose, or Other. Other requires a bounded plain-text custom purpose; standard choices reject custom text. Diagnosis Summary and Recommendation are Doctor-controlled and limited to 500 characters. New certificates require a Doctor-selected `valid_until` on or after the server-generated issue date; there is no automatic fixed validity period. Status is limited to `draft` and `issued`. The exact certificate-number format is not yet finalized.

Certificate validity is derived rather than stored: no `valid_until` is `legacy`, an Asia/Manila current date on or before `valid_until` is `active`, and a later clinic date is `expired`. API responses expose this as `validity_status`. Existing v1.1 certificates keep their nullable value unchanged and display “Legacy — No validity date recorded”; they are not backfilled and their PDFs are not regenerated. This foundation does not archive certificates, restrict expired downloads, add Doctor validity filters, or change Patient access.

Certificate display/generation must show the linked Doctor's license number, PTR number, and signature image, plus the clinic location. License and PTR values come from `Doctor.license_number` and `Doctor.ptr_number`; the signature image comes through `Doctor.signature_path`. Do not duplicate these values in MedicalCertificate for the current MVP.

`Doctor.signature_path` stores only a protected path/reference. The raw image binary is not stored in Doctor. The image must be stored in protected object/file storage and must not be publicly exposed outside the intended certificate flow.

Clinic location is simple application/global configuration used only for certificate display/generation. Do not create a clinic-management system or add clinic location to MedicalCertificate.

Draft certificates may exist only during the approved Doctor creation flow at `/doctor/records/:id/certificate/new`. Once issued, a certificate is read-only: the MVP provides no Edit, Update, Delete, Reissue, or Modify action. Patients and Staff cannot edit certificates, Admin cannot edit certificate clinical content, and Doctors issue certificates only through the approved flow.

When `medical_record_id` is present, it links to the related MedicalRecord. Patient and Doctor relationships must always be preserved.

The formal “This is to certify...” paragraph is generated by centralized server logic from the stored structured purpose and is never accepted as client text. It uses the trusted linked Appointment date as the consultation date, remains neutral for work/travel purposes, and does not include prescriptions, full Doctor notes, full follow-up instructions, supporting documents, allergies, emergency contacts, queue details, or clinical history. Legacy free-text purpose records remain readable through a neutral statement. The Doctor form may prefill Diagnosis Summary from the linked MedicalRecord, but the Doctor must review and may edit the certificate-specific summary before issuance. Recommendation is entered separately and is never AI-generated or copied from full notes.

Issued certificates can be downloaded as PDFs from the authenticated Doctor issuance success state and Patient certificate-detail view. The current frontend generates the PDF from the authorized certificate API response without a public route or external PDF service. QR verification, public certificate verification, external sharing, advanced digital-signature infrastructure, payment integration, and server-side PDF generation remain future scope.

Milestone 1.42 makes only the minimum plain-PDF change needed to include Purpose, generated statement, Diagnosis Summary, Recommendation, and trusted consultation date. Protected Doctor signature upload remains deferred to Milestone 1.43, and the professional certificate/PDF redesign remains deferred to Milestone 1.44. The Production certificate issuance flags remain disabled.

## Doctor scheduling

DoctorAvailability stores `id`, `doctor_id`, `day_of_week`, `start_time`, `end_time`, and `is_active` for recurring weekly hours. A doctor may publish multiple availability ranges on the same day. For example, 9:00 AM-12:00 PM and 1:00 PM-5:00 PM leaves a recurring lunch break between the ranges. This is the preferred representation for a regular lunch break or other recurring break; it does not require DoctorBlockedTime.

DoctorPublishedAvailability stores the specific dates and time ranges the Doctor has actually confirmed for patient booking. It is distinct from the recurring DoctorAvailability template. Its Mongoose fields are `id`, `doctor_id`, `availability_date`, `start_time`, `end_time`, `created_at`, and `updated_at`.

DoctorBlockedTime stores `id`, `doctor_id`, `start_at`, `end_at`, and `reason` for one-time or temporary whole-day and partial-day exceptions. Examples include leave, a meeting, a conference, clinic closure, an emergency absence, a personal break, a temporary lunch-time change, or another one-time unavailable period.

### Scheduling and publication rules

- Appointment slots are fixed at 30 minutes.
- Staff manages recurring availability, date-specific publication, and blocked time through Staff-only APIs. `/doctor/schedule` is read-only.
- A doctor may publish multiple DoctorAvailability ranges for the same day. Gaps between ranges represent regular recurring breaks.
- A doctor may publish availability up to 30 days ahead and is not required to publish all 30 days. Patients may see and book only dates/times actually published by the doctor; a recurring weekly row alone does not publish every matching future date.
- Exact clinic operating hours are TBD and must be configurable. Do not hardcode clinic-hour values. Once configured, DoctorAvailability and every bookable 30-minute slot must remain within those hours.
- DoctorBlockedTime overrides regular DoctorAvailability. Any slot overlapping blocked time is unavailable, including when only part of a day is blocked.
- Already-booked slots are unavailable for new booking. The same doctor must not have two active appointments in the same time slot or overlapping appointment intervals. Different doctors may have appointments at the same time.

Bookable slot logic: Published DoctorAvailability within the patient's next 14 days and configured clinic operating hours - DoctorBlockedTime - already-booked appointment slots = available 30-minute patient booking slots.

### Unresolved implementation details

The approved DoctorAvailability fields describe weekly recurrence and do not record specific published dates. `is_active` enables/disables a weekly period; it must not be treated as proof that all dates in the next 30 days were published. DoctorPublishedAvailability records those date-specific ranges through a required Doctor reference, date, and ordered start/end times.

Clinic operating-hour values remain intentionally TBD. The backend configuration boundary is now `CLINIC_OPEN_TIME` and `CLINIC_CLOSE_TIME`; both are optional and must be configured together. No fixed values or additional scheduling entity are introduced here.

The approved patient booking window is up to 14 days ahead. The doctor publication limit remains 30 days and must not be used as the patient booking limit.

Appointment `created_by` is a nullable reference to `UserProfile.id` and identifies the authenticated account that originally created the Appointment. Patient self-booking records the Patient UserProfile ID. The future Staff walk-in API must record the authenticated Staff UserProfile ID. Imported, system-generated, or legacy Appointments may use null when no authenticated creator is available. The creator is independent of the Patient receiving care (`patient_id`) and Doctor assigned to the consultation (`doctor_id`). Account deactivation preserves this historical reference; it must not null the field or delete the Appointment.

### Patient appointment booking rules

Patient booking is limited to up to 14 days ahead. Doctor publication remains up to 30 days ahead; doctors need not publish all 30 days. Publication beyond the patient window does not make those dates bookable by patients yet.

A patient slot is bookable only when all conditions hold:

1. The date is within the next 14 days.
2. The selected doctor has actually published availability for that date/time.
3. The full 30-minute slot falls within that published availability and, once defined, the configured clinic operating hours.
4. The slot does not overlap DoctorBlockedTime.
5. No other active appointment occupies that doctor's slot.

The same doctor must not have two active appointments in the same 30-minute slot. Different doctors may have appointments at the same time.

### Fixed MVP visit types

- General Consultation
- Follow-up
- Check-up

These are the only approved fixed MVP visit types. Appointment stores them in `visit_type` using canonical values `general_consultation`, `follow_up`, and `check_up`. Do not create a Service or Department table or conflate visit type with the separate reason for visit. Patient self-booking uses the approved reason dropdown (plus detailed `Other concern`); Staff walk-in reason entry remains free text.

### Normal walk-in appointment flow

Staff selects an existing Patient or registers a new walk-in Patient, creates a same-day Appointment, and checks the patient in. The patient enters the queue and the doctor consults through the normal appointment flow. MedicalRecord normally links to that Appointment through appointment_id. A portal account is not required. Nullable appointment_id remains for exceptional/manual records, not the normal walk-in flow.

## Queue and check-in rules

Queue priority is:

1. Urgent
2. Senior / PWD
3. Normal

- Senior and PWD share one tier. A patient who is both Senior and PWD receives no double priority.
- Senior status is derived from `Patient.dob`; do not store or manually assign `is_senior`. PWD status comes from `Patient.is_pwd`.
- Pregnancy does not require a separate queue priority or status. A case that qualifies as urgent under clinic policy uses the existing urgent Appointment priority; otherwise the standard derived tier applies.
- Appointment priority values remain only `normal` and `urgent`. Senior/PWD is derived for queue ordering and is not a new stored Appointment priority.
- Within the same tier, earlier `check_in_at` goes first. If a fallback is needed because `check_in_at` is unavailable, use `appointment_at` consistently. Do not order the queue by Appointment creation time.
- Only eligible current-clinic-day Appointments may confirm arrival. `pending` and `confirmed` may be eligible; `cancelled`, `completed`, and `no_show` are not eligible.
- Confirm Arrival atomically sets `status = confirmed` and `check_in_at` from server time, adding the patient to the waiting queue. A non-null `check_in_at` prevents duplicate arrival confirmation and must not be overwritten.
- Walk-ins use the same logic after staff creates their same-day Appointment and checks them in: Urgent -> Senior/PWD -> Normal, then earlier check-in first within the tier.
- The approved model has no separate queue entity or additional queue priority values.


## Shared profile and account lifecycle

- UserProfile contains `id`, `display_name`, `role`, `contact_number`, `status`, `created_at`, and `updated_at`.
- Roles are limited to `patient`, `doctor`, `staff`, and `admin`. Account statuses are limited to `active` and `inactive`.
- Use deactivation instead of hard deletion. Inactive accounts must not be allowed to log in or retain application access. Admin may later reactivate the same account.
- Deactivation preserves UserProfile and related Patient, Doctor, and Staff records. Historical appointments, medical records, prescriptions, certificates, and their relationships remain intact; account lifecycle must not cascade-delete them.
- Reactivating or relinking account access for a returning Patient must reuse the existing `Patient.id`; do not create a second medical-history identity.
- For account holders, shared display name and contact number belong in UserProfile. Keep `Patient.contact_number` in Patient for walk-ins without accounts.
- Passwords, including password hashes, must not be stored in UserProfile, Patient, Doctor, or Staff. The selected authentication system handles credentials. Do not add username fields to Doctor or Staff.

## Patient identity and portal account linking

- Patient stores `full_name`, `dob`, `sex`, `contact_number`, optional `address`, `allergies`, and `is_pwd` independently of a portal account.
- Emergency contact information uses three optional fields: `emergency_contact_name`, `emergency_contact_number`, and `emergency_contact_relationship`.
- Senior status is derived from `dob`; do not store `is_senior` or allow manual selection.
- Staff may register walk-in patients without portal accounts. These patients have their own `Patient.id` and `user_profile_id = null`.
- If a returning walk-in later receives a portal account, an authorized process verifies their identity and links the new patient-role UserProfile through `Patient.user_profile_id`. Keep the existing `Patient.id` rather than creating a replacement Patient.
- Existing appointments, medical records, and certificates remain linked to the same Patient through `patient_id`.

## Backend portability

The selected backend direction is an Express + Node.js API backed by MongoDB/Mongoose. The React frontend uses service/API repository abstractions so UI components do not contain direct database or transport logic.

Authentication, active-account checks, role authorization, ownership checks, least-privilege access, history preservation, and protected signature access are provider-independent requirements. Supabase RLS may enforce database access when Supabase is selected; an Express implementation must enforce equivalent checks in the API and persistence layers.

The Mongoose models map the approved entities to separate collections and ObjectId references. Backend feature APIs and frontend authentication are active. Patient dashboard, profile, booking, appointment, record, and certificate pages use the authenticated Patient API. Doctor navigation is limited to Dashboard, read-only My Schedule, and Patients. The Doctor Patients page derives a unique list only from the authenticated Doctor's assigned appointments returned by `GET /api/doctor/appointments`; it is not a clinic-wide Patient directory. Patient Detail uses Overview, Consultation, Medical Records, and Certificates tabs while retaining the existing relationship checks, clinical actions, immutable history, and certificate restrictions. Doctor medical-record/prescription creation, certificate issuance/view, and completion continue to use the authenticated Doctor API. `GET /api/doctor/appointments` supplies the minimal ownership-scoped assigned-appointment projection required by the Doctor routes, with optional date and Patient filters. Staff dashboard, calendar, queue, Patient search, walk-in registration/appointment creation, and approved operational actions use authenticated Staff APIs. Admin dashboard and Doctor, Staff, and Patient account-management pages use authenticated Admin APIs.

## Clinic Analytics (v1.1)

Active Staff and MFA-authenticated Admin may open their role-scoped Analytics page. `GET /api/staff/analytics?period=today|week|month` and `GET /api/admin/analytics?period=today|week|month` share one read-only aggregation service while retaining separate route authorization. Patient and Doctor roles have no clinic-wide analytics access.

The backend defines Today, Monday-through-Sunday This Week, and calendar This Month in `Asia/Manila` and returns the authoritative inclusive start date and exclusive end date. Metrics are calculated at request time from existing Appointment, Patient, and Doctor data. No analytics collection, writeback, cache document, monthly counter, schema field, migration, or new index exists.

The response contains appointment totals and exact status counts; Doctor appointment volume, unique Patients, unique Patients served by completed consultations, outcomes, and current Urgent volume; stored visit-type counts; approved standardized visit-reason counts with all other/free-text reasons grouped as `Other / legacy`; unique Senior, PWD, and combined Patients with completed appointments; and busiest clinic-local scheduled weekday and 30-minute time slot. Tied busiest weekdays choose the earliest Monday-through-Sunday clinic week day, while tied time slots choose the earliest scheduled slot. Active Doctors with zero selected-period activity remain visible; a Doctor with historical selected-period activity remains represented even if no longer active. Doctor workload is operational volume and never a performance score.

Analytics responses contain counts, metric definitions, period metadata, and Doctor display names only. They contain no Patient names, raw Patient identifiers, MedicalRecord content, diagnosis, notes, Prescriptions, certificate content, free-text urgency explanations, or raw free-text visit reasons. New-versus-returning Patients and urgency-reason distribution are deferred because neither is required for the initial safe aggregate view.

## Backend input-validation and authorization baseline

Milestone 23.3 completed an audit of every mounted backend route, mutation allowlist, protected field, role boundary, ownership check, list filter, and appointment state-transition endpoint. The approved responsibilities and product behavior remain unchanged.

- Every request body, query value, and route parameter is untrusted. API mutations accept only explicit fields for that operation; unknown fields and server-owned identity, ownership, role, lifecycle, appointment-status, certificate-number, and credential fields are rejected.
- ObjectId route and body values are validated before repository access. Date, time, enum, boolean, and text values are normalized and validated at the API boundary. Object or array values are rejected where a scalar is required, preventing operator-style query input from reaching MongoDB.
- Input sizes are bounded in addition to the global `100kb` JSON-body limit. Search strings are limited to 100 characters, list page size is capped at 50, passwords at 128 characters, prescriptions and allergies at 20 entries, and free-text fields use reasonable field-specific bounds.
- State-transition actions whose meaning is defined by the route accept no client fields. The server alone determines cancellation, confirmation, check-in, no-show, consultation completion, account activation/deactivation, and deletion of owned scheduling ranges.
- Raw HTTP bodies and query objects must never be passed into Mongoose. Services provide validated and normalized fields; repositories use explicit projections and update objects.
- Authentication, active status, role/permission, ownership, and state-transition eligibility are enforced independently. Patients remain limited to their own resources; Doctors remain limited to their own schedules and assigned consultations; Staff retains only approved operational and limited record-summary access; Admin remains limited to account management.
- Saved MedicalRecords and Prescriptions, and issued MedicalCertificates, remain immutable through the public API. No update or delete endpoint is provided for them.
- Validation errors use safe structured responses. Unexpected failures return a generic error and must not reveal stack traces, database internals, credentials, password hashes, authentication secrets, or protected signature paths.

## Secrets, CORS, and authentication-cookie baseline

- Backend credentials and secrets belong only in ignored `server/.env` during local development or in the deployment platform's secret store. `MONGODB_URI`, `AUTH_SECRET`, `MFA_ENCRYPTION_KEY`, Admin bootstrap credentials, password hashes, and private credentials must never be exposed through frontend environment variables, API responses, logs, or documentation examples.
- Non-test runtime requires a non-placeholder `AUTH_SECRET` of at least 32 characters and a base64-encoded 32-byte `MFA_ENCRYPTION_KEY`. Missing or invalid secrets fail startup safely; the API must never generate runtime secrets automatically. `NODE_ENV` is limited to `development`, `test`, and `production`.
- `CORS_ORIGIN` is an explicit comma-separated allowlist of origin-only HTTP(S) URLs. Credentialed wildcard CORS is prohibited. Trusted browser origins are echoed individually; untrusted browser origins receive a safe denial without allowlist details. Requests without an Origin header remain supported for health checks, API tools, and server-to-server clients. Production requires an explicit trusted origin.
- The frontend may expose `VITE_API_BASE_URL` because an API origin is public. No backend secret, MongoDB URI, password, private key, Admin credential, or authentication token may use a `VITE_` variable.
- The `arion_auth` cookie remains HttpOnly, host-only, `SameSite=Lax`, `Path=/`, and expires after eight hours. It uses `Secure=false` for local/test HTTP and `Secure=true` in production. Logout clears the cookie with matching security and scope attributes. The JWT remains unavailable to browser JavaScript and is not stored in localStorage or sessionStorage.
- The short-lived `arion_mfa_challenge` cookie uses the same HttpOnly, host-only, SameSite, path, and environment-aware Secure settings, but expires after ten minutes and has a distinct JWT audience/purpose. It cannot authorize protected routes and is cleared after successful MFA or logout.
- Production requires HTTPS and correctly configured TLS termination. Cookie Domain and Express `trust proxy` remain unset until the actual hosting and proxy topology is known; neither may be guessed or enabled broadly in advance.

## Security-event logging baseline

- The API emits machine-readable server-side JSON security events for login success/failure, Admin MFA setup start/completion, MFA verification success/failure and rate limiting, logout, inactive-account denial, rate-limit triggers, role/permission/ownership denials, Admin Doctor/Staff provisioning, account deactivation/reactivation, and security-relevant protected-field or operator-style input rejection. Normal reads, ordinary form mistakes, expected conflicts, and not-found responses are not security events.
- Events use stable uppercase names and a small `info`, `warning`, and `critical` severity set. The normalized shape may include timestamp, event, outcome, authenticated UserProfile ID and role, safe target type/ID, route, method, direct request IP, and minimal metadata.
- The logger allowlists top-level event fields and recursively redacts dangerous metadata keys. Passwords and hashes, JWTs, cookies, authorization headers, MFA secrets/codes/challenges/QR URIs, authentication secrets, MongoDB URIs, private keys, raw email credentials, full request bodies, signature paths, diagnoses, notes, prescriptions, and certificate content must never be logged.
- Failed login events use one generic reason category and do not distinguish unknown email, wrong password, or inactive account. This preserves the existing generic client behavior and avoids account-enumeration details.
- Logging is best-effort and must never crash or block the observed request. MVP logs go to structured server output; no MongoDB log collection or clinical audit trail is introduced.
- IP values use Express's resolved `request.ip`. Production-mode Vercel execution trusts one proxy hop; Preview verified resolved forwarded IPs in runtime security events. The final Production ingress must repeat that validation. External log transport, retention, access policy, alerting, and SIEM integration remain deployment and operations work.

## Dependency-security baseline

- The 2026-09-27 dependency audit checked the frontend and backend manifests and lockfiles independently with `npm audit`. Both reported zero known vulnerabilities: 0 critical, 0 high, 0 moderate, and 0 low.
- Every direct frontend and backend package has confirmed code, build, test, or development usage. Milestone 23.7 added maintained `otplib` for RFC-compatible TOTP generation/verification and `qrcode` for enrollment QR rendering; neither package reports a deprecation marker.
- Both installed dependency trees pass `npm ls --depth=0`. Direct package metadata reports recognized permissive licenses and no deprecation markers. This is a point-in-time result and must be repeated as advisories and package metadata change.
- Milestone 23 changed the root and server lockfiles only for reviewed MFA dependencies and their transitive packages. Milestone 24.1 subsequently added `@playwright/test` as a root development dependency for browser E2E infrastructure. The post-install frontend and backend audits report zero known vulnerabilities. Unrelated framework upgrades remain deferred to a separately tested maintenance update.
- Keep `package-lock.json` and `server/package-lock.json` committed and synchronized. Prefer necessary compatible patch/minor security fixes, assess runtime reachability and dev-only exposure, and document anything unsafe to upgrade immediately. Never use `npm audit fix --force` or accept breaking major upgrades without explicit review and regression validation.

## Final security regression baseline

Milestone 23 is complete. The final regression pass covers Milestones 23.1–23.7 as one integrated security boundary: Helmet and request limits, targeted abuse throttling, strict allowlist validation, authentication and active-account enforcement, role/permission/ownership isolation, appointment state rules, immutable records and certificates, authenticated PDF access, explicit credentialed CORS, hardened cookies and secrets, safe structured logging, dependency audits, and mandatory Admin TOTP MFA.

The focused `server/test/securityRegression.test.js` matrix exercises concrete cross-role attempts against the mounted Doctor, Staff, and Admin API route groups. Missing, invalid, and pre-MFA Admin sessions remain unauthenticated. Existing feature suites retain cross-Patient, assigned-Doctor, Staff least-privilege, Admin account-only, inactive-user, cancellation, completion, certificate, and input-injection coverage. Live validation scripts use disposable records, complete Admin MFA where required, and remove only their generated records.

Recovery codes remain outside the approved scope. An Admin who loses authenticator access requires controlled offline/operator recovery. Production readiness still depends on deployment-owned HTTPS termination, verified reverse-proxy trust, distributed rate limiting if the API scales beyond one process, durable security-log storage and retention/access policy, optional alerts/SIEM integration, any hosting-required cookie domain, firewall/WAF controls, backups, monitoring, and tested recovery procedures.

## End-to-end test infrastructure baseline

Milestone 24.1 establishes a Playwright Chromium suite in `e2e/` without changing product behavior. Playwright starts the React frontend and Express API, performs a backend health precheck, and exercises the real Browser -> React -> Express -> MongoDB path. The initial scope is limited to the public login smoke test and Patient authentication/session/logout smoke test; complete Patient, Doctor, Staff, and Admin journeys remain later work.

E2E execution uses a dedicated MongoDB database whose name contains `e2e`. When `E2E_MONGODB_URI` is absent, the local runner derives `arion_health_e2e` from the configured development connection without logging credentials. Disposable records use `e2e-` identifiers. General Patient fixtures explicitly seed legacy-compatible verified-access accounts; the dedicated registration-verification journeys use the real registration API. Teardown deletes only exact marked AuthAccount, verification challenge, linked Patient, and UserProfile records. Broad collection deletion and production-like databases are prohibited.

The E2E runtime preserves the Milestone 23 security baseline: Helmet, request limits, targeted rate limiting, allowlist validation, role and ownership authorization, explicit CORS, HttpOnly cookies, security logging, and mandatory Admin MFA remain enabled. Admin browser helpers require a TOTP provider backed by test-only server-side enrollment data; the frontend never receives a stored MFA secret. Test-only secrets belong in ignored environment files, and only the public API origin may be passed through `VITE_API_BASE_URL`.

Local Playwright retries remain zero, CI may retry once, and failure-only screenshots/traces are ignored generated artifacts. Chromium is the only configured browser for this infrastructure milestone.

## Patient end-to-end journey baseline

Milestone 24.2 extends the Playwright Chromium suite with real Patient journeys for authentication/session restoration, approved profile updates, published-slot booking, booking conflict handling, appointment persistence/detail/cancellation, cancellation restrictions, record and Prescription viewing, certificate viewing and PDF download, empty states, cross-Patient ownership denial, and logout/protected-route redirect. The tests exercise Browser -> React -> Express -> MongoDB and retain the Milestone 23 validation, authorization, cookie, CORS, logging, request-limit, and rate-limit controls.

Each test creates independent disposable `e2e-` identities and complete linked data. Patient credentials use the production bcrypt password service and authentication repository; the original smoke test continues to exercise the public registration API. Doctor scheduling data includes active recurring and date-specific published availability. Test dates are derived from the current `Asia/Manila` clinic date, and bookable slots retain the approved 30-minute and 14-day rules.

Cleanup is relationship-scoped to the exact E2E Patient, Doctor, UserProfile, appointment, record, Prescription, certificate, and availability IDs. UI-created appointments are found through their disposable Patient/Doctor links before removal. No broad collection deletion is permitted. The Patient certificate test verifies the browser-generated PDF download filename and `%PDF` file signature; lower-level PDF tests continue to validate detailed document content.

Doctor, Staff, and Admin coverage was subsequently completed in Milestones 24.3–24.5.

## Doctor end-to-end journey baseline

Milestone 24.3 extends the Playwright Chromium suite with real Doctor journeys covering authentication/session restoration, dashboard and schedule projections, recurring and published availability, blocked times, consultation context, MedicalRecord and Prescription persistence, immutable history, certificate issuance and PDF output, Doctor-owned consultation completion, deterministic scheduling/clinical failures, cross-Doctor ownership denial, empty states, and logout/protected-route behavior.

The suite exercises Browser -> React -> Express -> MongoDB without route interception or frontend mocks. Doctor credentials are created through the existing production hashing boundary, test dates are derived from `Asia/Manila`, and database assertions confirm that successful and rejected UI/service actions preserve the expected state. Each test owns unique `e2e-` identities and removes only records linked to those identities.

Staff and Admin coverage was subsequently completed in Milestones 24.4 and 24.5.

## Staff end-to-end journey baseline

Milestone 24.4 extends the Playwright Chromium suite with real Staff journeys for authentication/session restoration, live dashboard and calendar projections, appointment confirmation, Patient search, no-account walk-in registration, duplicate detection, same-day walk-in appointment creation, check-in, queue persistence and ordering, urgent priority updates, the single Senior/PWD tier, no-show transitions, Doctor-owned consultation completion removal, limited record summaries, clinical-action denial, empty states, and logout/protected-route behavior.

The suite exercises Browser -> React -> Express -> MongoDB without route interception or frontend mocks. Staff credentials use complete linked UserProfile, AuthAccount, and Staff records with the production password hashing service. Walk-in Patients retain a null `user_profile_id`, same-day appointments record the authenticated Staff identity in `created_by`, and non-current clinic dates are rejected by the backend. Queue tests use the current `Asia/Manila` clinic date, verify server-derived priority tiers and check-in ordering, and confirm that Senior plus PWD does not receive an extra tier.

Staff record access is verified against the approved limited projection: Patient name, encounter time, and attending Doctor remain visible, while diagnosis, detailed notes, Prescriptions, certificate content, MedicalRecord creation, certificate issuance, and consultation completion remain unavailable. Completion is performed only through an authenticated assigned-Doctor boundary and removes the appointment from the active Staff queue.

Every Staff test creates independent `e2e-` identities and removes only records linked to those exact Staff, Patient, Doctor, appointment, record, Prescription, certificate, and availability identities. Admin browser coverage was subsequently completed in Milestone 24.5.

## Admin and MFA end-to-end journey baseline

Milestone 24.5 extends the Playwright Chromium suite with real Admin journeys for first-time TOTP enrollment, enrolled login, password-only denial, invalid and expired verification, consumed-challenge replay rejection, MFA rate limiting, authenticated dashboard/session/logout behavior, Doctor and Staff provisioning and lifecycle management, Patient portal lifecycle management, no-account walk-ins, and Admin clinical restrictions.

Disposable Admin UserProfiles and AuthAccounts use the production password hashing, MFA encryption, challenge-cookie, TOTP verification, and full-session boundaries. Test-only TOTP secrets exist only in helper memory or encrypted E2E records. Enrollment tests disable trace and screenshot capture because the approved UI displays the one-time setup key. The suite asserts that browser local and session storage remain empty, pre-MFA challenges cannot access Admin APIs or pages, successful challenges are consumed, expired challenges fail, and repeated invalid verification is safely rate limited.

Doctor and Staff lifecycle journeys verify server-forced roles, hashed credentials, approved profile updates, inactive login denial, reactivation, stable role-profile IDs, and rejection of protected-field updates. Patient journeys verify real search, status filtering, pagination, stable Patient identity, inactive login denial, reactivation, preserved MedicalRecord history, and no lifecycle action for a walk-in whose `user_profile_id` is null. Admin remains unable to create MedicalRecords, issue certificates, complete consultations, or open Doctor clinical pages.

Each test owns unique `e2e-` identities. Admin-provisioned accounts are added to the scenario by exact email and role-profile relationship before teardown, and cleanup never deletes broadly or touches permanent Admin accounts. The cross-role security matrix was completed in Milestone 24.6.

Structured security-event payloads remain covered by the backend security-logging regression suite because the Playwright-managed API process does not expose a safe in-process log collector. The E2E journeys exercise the corresponding login, MFA, provisioning, and lifecycle events without capturing console output that could contain operational metadata.

## Cross-role security end-to-end baseline

Milestone 24.6 completes the browser security matrix against the real React -> Express -> MongoDB path. Disposable Patient, Doctor, Staff, and MFA-authenticated Admin sessions prove unauthenticated and inactive-session denial, frontend wrong-role navigation, Patient and Doctor resource ownership, Staff clinical-data minimization, pre-MFA Admin isolation, and Admin's account-management-only scope.

Browser-context API attempts cover protected identity and lifecycle fields, role escalation, creator spoofing, certificate-number spoofing, malformed identifiers, wrong scalar types, operator-shaped queries, and non-empty bodies on server-owned state transitions. Rejected requests must return a safe 4xx response, preserve MongoDB state, expose no credentials or protected signature path, and cause no page error or unexpected 500 response. Patient and Admin sessions continue to use HttpOnly cookies with no token material in local or session storage.

The intentional MFA rate-limit exhaustion remains the final E2E test so it cannot contaminate later Admin journeys. Exact scenario cleanup removes only generated E2E relationships. CORS allowlist behavior, structured security-event contents, detailed cookie attributes, and exhaustive limiter behavior remain deterministic backend-test responsibilities; the browser suite exercises their surrounding authenticated flows without weakening them.

## Milestone 24 final regression and deployment readiness

Milestones 24.1 through 24.7 are complete. The final Milestone 24.7 pass ran the 48-test Chromium suite three consecutive times with zero retries and no failures. A headed-browser smoke also covered Patient login and booking, Doctor schedule and clinical detail, Staff queue and Patient search, and Admin MFA plus account management. Every run used the real React -> Express -> MongoDB path.

All 12 dedicated E2E database collections returned to zero records after each full run. No disposable AuthAccounts, UserProfiles, Patients, Doctors, Staff profiles, Appointments, scheduling records, MedicalRecords, Prescriptions, or MedicalCertificates remained. No orphan identities or clinical children, E2E listeners, browser processes, reports, screenshots, traces, videos, PDF downloads, or temporary MFA artifacts remained after validation. The Admin enrollment test continues to disable screenshots and traces because it displays a one-time setup secret.

The Milestone 25.2 verification suite passes 106 frontend tests, 237 backend tests, and 48 browser E2E tests. The production frontend build succeeds, and both dependency audits report zero vulnerabilities. Production source and bundle scans contain no backend credentials, connection strings, private keys, JWT literals, E2E credentials, or Playwright/E2E imports. Legacy mock modules remain deterministic unit fixtures and are excluded from the production module graph.

Production configuration requires `MONGODB_URI`, a unique `AUTH_SECRET`, a base64 32-byte `MFA_ENCRYPTION_KEY`, explicit `CORS_ORIGIN` values, the public frontend `VITE_API_BASE_URL`, `CLINIC_TIME_ZONE`, and a real `CLINIC_LOCATION`. `CLINIC_OPEN_TIME` and `CLINIC_CLOSE_TIME` remain optional until approved clinic hours are configured. Secrets belong in the deployment secret store and must never use a frontend `VITE_` variable.

Milestone 25 subsequently completed the Vercel Preview and restricted Production deployment work described below. The final environment decisions, verified controls, free-tier limitations, and operational requirements are summarized in `PROJECT_HANDOFF.md` and `OPERATIONS_RUNBOOK.md`.

## Milestone 25.2 Vercel deployment preparation

The repository is prepared for one Vercel Services project. `vercel.json` defines the root Vite service and the `server/` Express service, routes `/api/*` to Express before the frontend catch-all, and applies the Vite `index.html` fallback only inside the frontend service. Direct React Router navigation therefore remains frontend-owned while API paths retain their existing `/api` prefix. Static frontend responses receive `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `X-Frame-Options: DENY`; backend responses continue to use Helmet.

`server/src/vercel.js` is the listener-free deployment handler. It validates runtime configuration, awaits the cached MongoDB connection, constructs the existing Express application once per warm instance, and retries initialization after a failed connection. `server/src/server.js` remains the local long-running entry with `listen()` and shutdown handling. Mongoose connection state and the in-flight connection promise are cached globally for serverless reuse and cleared after connection failure or deliberate disconnect.

Production and preview frontend requests use the same public origin as the API. Because every frontend repository path already begins with `/api`, the production `VITE_API_BASE_URL` is intentionally empty; `/api` must not be used as the base. Local development may explicitly use `http://127.0.0.1:5000`. The Vite and Express packages are pinned to Node.js `24.x`.

Production trusts exactly one Vercel proxy hop so Express can resolve the sanitized forwarded client IP and HTTPS protocol. This setting is disabled outside production. Preview verified it against Vercel ingress; the final Production deployment must repeat the check. The `arion_auth` and MFA challenge cookies remain host-only, HttpOnly, SameSite=Lax, Path `/`, and Secure in production. Same-origin routing requires no `Domain` override or SameSite=None relaxation.

Vercel production and preview environments must remain separate. Production `CORS_ORIGIN` is the exact production site origin. Preview must use a stable trusted preview alias or an explicitly configured exact preview origin; arbitrary `*.vercel.app` origins are not trusted. The frontend service receives only public `VITE_API_BASE_URL`. The backend service receives `MONGODB_URI`, `AUTH_SECRET`, `MFA_ENCRYPTION_KEY`, `NODE_ENV`, `CORS_ORIGIN`, clinic configuration, and optional rate-limit overrides. MongoDB and cryptographic values are secrets; CORS, clinic display/schedule values, runtime mode, and limiter thresholds are non-secret configuration.

The one-time Admin bootstrap remains a manual operator action using `server/scripts/createAdmin.js` from a controlled environment. It is never part of the Vercel build, function initialization, or public registration flow.

At the end of Milestone 25.2, remaining blockers included Atlas Production provisioning and tested backups, Production secret creation/storage, platform-wide rate limiting, real clinic location and timezone confirmation, protected Doctor signature object storage and actual image rendering, confirmation that the target Vercel account can use Services, and live HTTPS/cookie/CORS/proxy validation. `Doctor.signature_path` remains metadata; no application code assumes local persistent file storage and no fake signature is rendered. The following Milestone 25.3 section records which of these items changed.

## Milestone 25.3 controlled Preview status

The Vercel project `sumnio/arion-health-portal` is linked and the account recognizes the Vite frontend and Express backend Services in `vercel.json`. Vercel CLI `60.1.3` was used through an exact `npx` invocation rather than retained as an application dependency. GitHub automatic deployment is not connected because Vercel could not access this private repository.

The free Atlas resource `arion-health-preview` is isolated to Vercel's Preview environment and uses the explicit application database `arion_health_preview`. Preview has separate generated authentication and MFA secrets, the integration-managed MongoDB URI, exact-origin CORS for the reserved Preview alias, production runtime cookie semantics, `Asia/Manila` clinic time, non-sensitive Preview clinic labels, and an empty same-origin frontend API base. Production environment configuration remains empty. Secrets are held only by Vercel/integration configuration and are not committed or documented.

The native Atlas integration requires `0.0.0.0/0` network access for Vercel's dynamic outbound addresses and generates an integration credential with write access across non-system databases on the isolated resource. This exception is approved only for Preview and is compensated by TLS, generated credentials, resource isolation, environment scoping, and the dedicated application database. The free Atlas tier does not provide managed backups; Production backup and recovery require a separate approved configuration.

The process-local rate-limit deployment blocker is addressed in code by a shared MongoDB store used in production-mode local and serverless entrypoints. It preserves the existing endpoint policies, shares atomic counters across instances, separates limiter namespaces, expires counters with a TTL index, and fails closed when unavailable. Live Preview testing confirmed the shared login counter by returning ten expected authentication failures and `429 RATE_LIMITED` on the eleventh request. The live test used one client, while the store implementation and focused tests cover shared atomic behavior.

The retained application is a Vercel **Preview** deployment at the protected stable alias `https://arion-health-preview.vercel.app`; its deployment ID is `dpl_HoNwvbX144mjwZtyRC333jE8aPQ8`. A user-approved non-operational bootstrap was temporarily created to unlock first Preview creation. Vercel assigned it a Production alias despite `--skip-domain`; the alias was removed immediately. The bootstrap had no Production environment variables, secrets, database connection, accounts, or data and was deleted after Preview verification. No Production deployment or alias remains and Production environment configuration is empty.

Deployment Protection requires authenticated Preview access. Live verification passed for health, frontend and React Router deep-link routing, same-origin `/api` routing, exact-origin credentialed CORS and untrusted-origin denial, Helmet/security headers, secure host-only HttpOnly authentication cookies, session restoration, logout, real Admin TOTP MFA, all four role dashboards, proxy-resolved request IPs, structured security events, MongoDB connectivity, and shared rate limiting. Runtime logs showed normal warm reuse with a small number of connection starts and no recurring MongoDB errors. Disposable identities and limiter counters were removed by exact generated identifiers and verified absent; no permanent Preview Admin was created.

Milestone 25.3 is complete. Final regression passes 106 frontend tests, 241 backend tests, 48 Playwright E2E journeys, the production build, and both dependency audits with zero reported vulnerabilities. Remaining Production blockers are protected Doctor signature object storage and image rendering, durable security-log storage/retention/access, a separately approved Production Atlas resource with tested backup and recovery, Production secrets and real clinic configuration, monitoring and alerts, and the final controlled Production deployment.

## Milestone 25.4 restricted Production status

Milestone 25.4 regression passes 107 frontend tests, 242 backend tests, all 48 Playwright E2E journeys, the Production build, and both audits with zero vulnerabilities.

The free-tier Production environment is deployed at `https://arion-health-portal.vercel.app` with an isolated `arion-health-production` Atlas resource and `arion_health_production` database. It is **DEPLOYED + RESTRICTED** for school/demo use and synthetic testing only; real patient and clinical operations are prohibited. Preview remains isolated and healthy.

Atlas Free has no managed backups or point-in-time recovery. Vercel Hobby has one-hour runtime log retention and no Log Drain. Disaster recovery, durable security-log retention, and production alerting remain deferred free-tier limitations. They must be resolved before real clinical use.

Production uses the approved clinic name `Arion Medical Center`, location `20 Indonesia Street, corner France Street, Better Living Subdivision, Paranaque City, 1700 Metro Manila`, and timezone `Asia/Manila`; operating hours are intentionally unset. Runtime validation requires the explicit Production database and clinic values, and the Admin bootstrap connects to the configured database.

Doctor signature storage and authorized rendering remain unresolved. Production certificate issuance is disabled in the backend and Doctor UI and fails closed for direct API calls. Local and Preview behavior remains available for testing. Health, routing, exact-origin CORS, HTTPS/security headers, shared MongoDB rate limiting, and structured security events were validated live.

The permanent Production Admin was bootstrapped once through the approved `createAdmin.js` flow into `arion_health_production`. Temporary hidden Vercel `ADMIN_*` inputs and ignored local bootstrap values were removed immediately, the normal build configuration was restored, a normal Production deployment replaced the bootstrap build, and the inactive bootstrap deployment was deleted. First-time TOTP enrollment, subsequent MFA login, Admin dashboard access, refresh/session restoration, logout, and post-logout protected-route denial were verified. No browser token was stored; localStorage and sessionStorage remained empty, and the HttpOnly cookie was not visible to JavaScript. Production-mode regression verifies host-only, Secure, SameSite=Lax, Path `/` cookie attributes.

## Milestone 25.5 live Production security validation

The active restricted Production deployment passed a dedicated live security validation. The frontend and health route returned 200; HTTP redirected to HTTPS; HSTS, CSP, nosniff, frame, referrer, cross-origin, and related Helmet protections remained present; and `X-Powered-By` remained absent. Production-origin credentialed CORS succeeded, while an untrusted origin and the Preview origin were denied with 403. The deployed frontend made same-origin `/api` requests without a duplicate API prefix, browser token storage, JavaScript-visible cookies, or page errors.

The permanent Admin completed two full password-plus-TOTP logins. A password-only MFA challenge could not access Admin routes, the authenticated session survived reload, logout cleared access across refresh and direct navigation, and the next login required MFA again. The browser was left logged out. Exact cookie flags and lifetime remain covered by Production-mode HTTP regression without recording cookie values.

The Production MongoDB limiter returned 429 after the approved ten failed-login allowance and supplied retry/rate-limit headers. The nonexistent validation identity created no account, and the indexed TTL window for the temporary counter elapsed before completion. A client-supplied reserved forwarded IP was not accepted by Vercel as the resolved client IP. Production still trusts exactly one proxy hop; shared atomic counter behavior and fail-closed store failure remain covered without disrupting the live database.

Runtime logs contained expected structured authentication, logout, and limiter events with resolved client metadata, no error-level entries, and none of the scanned credential, cookie, connection-string, MFA, or clinical markers. Production and protected Preview remain separate Ready deployments and Preview health remains 200. Their environment-variable names and scopes remain separated; secret values were not downloaded. The existing Production database/clinic configuration remains `arion_health_production`, `Arion Medical Center`, the approved Parañaque City location, `Asia/Manila`, and unset operating hours.

Production certificate issuance remains disabled in the backend and Doctor UI. The live Admin dashboard showed zero Doctor, Staff, and Patient records, and this milestone created no disposable Production identity or clinical record. The Production role APIs denied unauthenticated requests. Inactive-account, wrong-role, ownership, protected-field, and direct certificate-issuance cases were reconfirmed through the isolated real-stack E2E and backend suites so Production would not retain account history that the approved API intentionally cannot hard-delete.

Milestone 25.5 passes 107 frontend tests, 242 backend tests, 48 Playwright journeys, the Production build, both zero-vulnerability dependency audits, `git diff --check`, and source/bundle secret scans. Temporary browser-test artifacts and listeners were removed. Production remains **DEPLOYED + RESTRICTED** and is suitable only for school/demo use with synthetic testing. Atlas Free backup/PITR limits, Vercel Hobby log-retention/Log-Drain limits, deferred monitoring and alerts, unresolved protected Doctor signature storage/rendering, disabled certificate issuance, and the ban on real clinical data remain in force.

## Milestone 25.6 free-tier operational hardening

Operations for the restricted Production environment follow `OPERATIONS_RUNBOOK.md`. Operators use Vercel's available Hobby deployment/runtime views and notifications, Atlas Free Connections, Logical Size, Network, and Opcounter metrics/alerts, the `/api/health` endpoint, and the documented incident checklist. Plan-limited advanced observability, longer retention, Log Drains, SIEM, managed backup/PITR, and paid alerting remain deferred and must not be described as implemented.

The only backup mechanism documented for this demo environment is an approved manual `mongodump` from a trusted operator machine to an encrypted destination. The optional helper is guarded, environment-driven, exact-database scoped, and unscheduled. Production restore testing is prohibited; a backup may be restored only to a disposable local/test database and removed after verification. Vercel application rollback does not roll back Atlas data.

Secure recovery custody outside Vercel is required for `AUTH_SECRET`, `MFA_ENCRYPTION_KEY`, Production Atlas credentials, and permanent Admin credentials. Actual values must never enter the repository or logs. Production remains synthetic/demo-only with certificate issuance disabled and unresolved Doctor signature storage/rendering.

Milestone 25.6 validation confirms Ready, separate Production and Preview deployments; Production health/home/login responses of 200; protected Preview ingress; the required Production environment names without temporary `ADMIN_*`; 107 frontend, 242 backend, and 48 E2E passes; a successful Production build; clean dependency audits; and clean whitespace/secret/artifact checks. The current Hobby log window contained only the health request and a safe database-connection message; older security-event visibility is supported by the Milestone 25.5 live review and current deterministic backend logging tests, not by durable Production retention.

## Milestone 25.7 live Production E2E status

The active Production deployment passed a dedicated live smoke using only disposable `prod-smoke-*` identities and non-clinical appointment context. Patient, Doctor, and Staff login, role pages, reload/session restoration, logout, representative lifecycle denial/reactivation, wrong-role guards, and Patient appointment ownership were verified against the deployed frontend, API, and isolated Production database. The permanent Admin completed password-plus-TOTP login, loaded all approved account pages, survived refresh, logged out, and was denied protected navigation afterward without changing credentials or MFA configuration.

Production certificate issuance remained unavailable in the Doctor interface and rejected by the direct API with no certificate creation. Live CORS, HTTPS/security headers, shared login limiting, redacted structured logs, session invalidation, and the absence of browser-stored tokens remained consistent with the approved security model. Production and Preview were reconfirmed as separate Ready deployments using `arion_health_production` and `arion_health_preview`, with the local E2E database separately isolated.

Cleanup deleted every disposable Production AuthAccount, UserProfile, Patient, Doctor, Staff, Appointment, availability/block, related record, certificate, and validation limiter by exact generated identity and verified zero remnants or orphans. The permanent active MFA-enrolled Admin remains. No real diagnosis, Prescription, MedicalRecord, or certificate was created.

Milestone 25.7 completes with 107 frontend tests, 242 backend tests, 48 E2E journeys, a successful Production build, and zero dependency-audit vulnerabilities. Production remains **DEPLOYED + RESTRICTED**; the free-tier recovery/logging/monitoring limits, disabled certificate issuance, unresolved protected signature storage/rendering, and prohibition on real clinical data remain unchanged.

## Milestone 25.8 final documentation and handoff

Milestones 13–23, 24.1–24.7, and 25.1–25.8 are complete. The software MVP and its controlled deployment phase are complete. Production remains **DEPLOYED + RESTRICTED** at `https://arion-health-portal.vercel.app`, Preview remains protected and isolated at `https://arion-health-preview.vercel.app`, and Production `/api/health` returns 200.

`PROJECT_HANDOFF.md` is the concise continuation document for system status, architecture, role boundaries, authentication/security, the 107 frontend / 242 backend / 48 E2E baseline, environment-variable names, deployment and rollback, backup limitations, certificate status, requirements before real clinical use, post-MVP workflow, backlog, and final classification. `OPERATIONS_RUNBOOK.md` remains the detailed operational procedure.

The current Production environment is safe only for school/demo presentation and synthetic testing. It is not authorized for real patient or clinical data, live clinic operations, Production certificate issuance, or claims of managed recovery or durable audit logging. New work is post-MVP feature development and requires a separate approved scope.

## Milestone 1.25 email and account-verification foundation

Milestone 1.25 added backend-only reusable foundations for Patient email verification and self-service password reset. At that milestone it did not add routes, pages, forms, redirects, email-verification enforcement, or password changes. Existing AuthAccount documents behave as `email_verification_required = false`. Milestone 1.26 activated Patient registration verification, and Milestone 1.27 activates Patient-only password recovery. Staff, Doctor, Admin, inactive-account behavior, and Admin TOTP MFA are unchanged.

Transactional delivery uses an internal email service with fixed `sendRegistrationVerificationEmail` and `sendPasswordResetEmail` operations. Resend is the sole production provider integration and is isolated behind an adapter using native server-side `fetch`; no provider SDK or new dependency is installed. Test and credential-free local operation use a silent in-memory fake adapter. There is no arbitrary-email endpoint, and callers cannot supply a subject or body. Templates contain only the fixed Arion identity, code or configured reset action, expiry statement, and ignore-if-unrequested wording.

Configuration names are `EMAIL_PROVIDER`, `RESEND_API_KEY`, `EMAIL_FROM`, `APP_BASE_URL`, and the separate `ACCOUNT_TOKEN_HMAC_SECRET`. Provider credentials and token secrets remain backend-only. Explicit Resend mode fails configuration validation unless the provider key, sender, and trusted origin-only application base URL are present. Production also requires the separate HMAC secret. Reset links are built only from `APP_BASE_URL`, never request Host, Origin, or a return URL.

Six-digit verification codes use Node cryptographic randomness and preserve leading zeroes. Verification codes and 32-byte URL-safe password-reset tokens are keyed with domain-separated HMAC-SHA-256 using `ACCOUNT_TOKEN_HMAC_SECRET`; plaintext values exist only transiently for trusted delivery and are never persisted or logged. Verification challenges expire after ten minutes, allow five attempts, record resend metadata, reject consumed/invalidated/expired/exhausted challenges, and invalidate older active challenges on replacement. Reset tokens expire after thirty minutes, are single-use, and invalidate older outstanding tokens on replacement.

`AuthAccount` now has additive `email_verification_required` (default false), nullable `email_verified_at`, and `auth_session_version` fields. The `email_verification_challenges` and `password_reset_tokens` collections have account/history, expiry, and unique hash indexes described in `SCHEMA.md`; neither uses TTL deletion. Verification attempts are limited to 10 per 10 minutes, verification resend to 3 per hour, forgot-password requests to 5 per hour, and password-reset exchange/submission failures to 5 per 15 minutes. Forgot-password responses are enumeration-resistant and generic.

Normal logs contain no OTP, reset token/link, email body, email address, API key, password, JWT, cookie, or MFA material. Provider failure becomes the controlled internal `EMAIL_DELIVERY_FAILED` error without exposing provider details. Automated tests inject fake providers and never contact Resend. No frontend code, public route, deployed environment, Production database, Vercel configuration, or email domain was changed.

## Milestone 1.26 Patient registration email OTP verification

New Patient self-registration now creates a pending account with `email_verification_required = true` and no authenticated session. A cryptographically random six-digit OTP is delivered through the existing fixed-template email service, stored only as a domain-separated HMAC hash, expires after ten minutes, permits five challenge attempts, and is single-use. The browser receives a separate random opaque value only in the HttpOnly `arion_email_verification` cookie. Full email addresses, account IDs, challenge IDs, raw OTPs, and OTP hashes are not exposed to frontend state, URLs, storage, API response bodies, or logs.

`/verify-email` renders six accessible numeric inputs with auto-advance, backspace navigation, and multi-digit paste handling. Refresh restores only masked destination and challenge state through `GET /api/auth/verification-status`. `POST /api/auth/verify-email` validates the newest active challenge and, on success, consumes it and clears the verification requirement. `POST /api/auth/resend-verification` is rate limited, invalidates the former challenge, sends a new OTP, and rotates the temporary cookie. Successful verification sends the user to normal login and never auto-authenticates.

Correct credentials for an unverified Patient return `EMAIL_VERIFICATION_REQUIRED`, rotate a temporary verification session, and issue no `arion_auth` cookie. Staff, Doctor, Admin, inactive-account, and Admin MFA behavior is unchanged. Existing AuthAccount records remain compatible because `email_verification_required` defaults false. Duplicate registration never creates a second account and guides the user to sign in. Provider failures return controlled errors without leaking sensitive data. Password reset remains outside this milestone.

## Milestone 1.27 Patient forgot password and secure reset link

Patient-only password recovery is available through `/forgot-password` and `/reset-password`. `POST /api/auth/forgot-password` accepts only an email address and always returns the same confirmation for active Patients, unknown addresses, Staff, Doctors, Admins, inactive accounts, unverified Patients, and delivery failures. Only an active Patient receives the fixed-template email. Staff, Doctor, and Admin recovery remains an operator-controlled process, and Admin MFA behavior is unchanged.

Each email contains a cryptographically random 32-byte URL-safe token in a link derived exclusively from trusted `APP_BASE_URL`. Only a domain-separated HMAC hash is stored. Tokens expire after thirty minutes, are single-use, and a newer request invalidates older outstanding tokens for the same account. Opening the link immediately exchanges the raw token for a separate opaque fifteen-minute `arion_password_reset` HttpOnly, SameSite=Lax, Secure-in-production cookie scoped to `/api/auth`; the browser then removes the token query from the visible URL. Raw tokens, links, passwords, email addresses, cookies, and hashes are not logged or placed in localStorage/sessionStorage.

The reset form requires matching passwords under the existing 8–128 character policy. Completion atomically consumes the temporary session, updates only the current Patient's password hash, increments `AuthAccount.auth_session_version`, and invalidates other reset tokens. Existing authenticated JWTs become invalid while older JWTs without an explicit version remain compatible only with accounts still at version zero. Reset does not authenticate the Patient, alter email-verification state, or bypass inactive-account checks; an unverified Patient returns to the normal verification flow after signing in with the new password.

Recovery delivery uses the existing fake provider in automated tests, so no real email is sent. The E2E-only capture route remains available only under the guarded test runtime. No Preview, Production, cloud configuration, or live database was changed.

Local Milestone 1.27 validation passes 386 backend tests, 153 frontend tests using the repository's required sequential per-file Windows method, all 76 Playwright browser journeys, the Production frontend build, whitespace validation, and both dependency audits with zero known vulnerabilities.

## Milestone 1.28 Arion Assistant privacy gateway and internal foundation

Arion Assistant has a backend-only, Patient-only foundation at `POST /api/patient/assistant/message`. It requires an authenticated active Patient and accepts only one trimmed plain-text `message` of at most 800 characters. The response contains only `{ reply }`. Staff, Doctor, Admin, inactive Patient, unauthenticated, and pre-MFA Admin access are denied through the existing authentication and authorization chain.

The assistant is provider-free, stateless, deterministic, and read-only. A local privacy gateway applies conservative precedence: health, clinical, emergency, or other sensitive content overrides account, appointment, and portal-help wording; ambiguous content fails closed. Small Arion-owned responses cover portal navigation, account recovery/verification, and general appointment guidance. Personalized appointment questions direct the Patient to My Appointments and do not query MongoDB or any live Patient data. Health and medication questions receive a fixed limitation and professional-care response, while possible emergencies receive fixed urgent escalation without diagnosis or triage conclusions. Prompt-injection, role override, secret, database, and other-Patient requests receive the supported-scope fallback.

No Gemini, Ollama, hosted model, external AI request, AI SDK, model environment variable, Patient-data tool, chat UI, upload, or conversation persistence exists in 1.28. Raw messages and replies are not logged. A structured event records only the authenticated actor context, safe intent category, route, outcome, and timestamp. The endpoint has a dedicated shared rate limit of 10 requests per 60 seconds per authenticated Patient identity; Production uses the existing MongoDB-backed limiter namespace. `ASSISTANT_MAX_MESSAGE_LENGTH`, `ASSISTANT_RATE_LIMIT_WINDOW_MS`, and `ASSISTANT_RATE_LIMIT_MAX` configure these non-secret boundaries. Later milestones may add curated knowledge, explicitly scoped Patient tools, and separately approved local AI, but none is implemented here.

## Milestone 1.29 curated Patient knowledge base

Arion Assistant now uses one centralized, code-owned knowledge base for approved Patient-facing explanations. It provides concise deterministic guidance for appointment booking and statuses, rescheduling, cancellation, arrival, the clinic queue, no-show, Medical Records, Certificates, Notifications, email verification, Patient password recovery, Profile editing and privacy, Philippine mobile-number format, and the assistant's own scope. An internal suggested-question list is available to later UI work, but 1.29 adds no endpoint or interface for it.

The documented answers reflect existing Arion behavior: Patient booking uses published availability within 14 days and starts Pending; eligible Patient-created appointments can be rescheduled at least 60 minutes before their start while retaining Doctor, appointment type, and reason; eligible future Pending or Confirmed appointments can be cancelled before check-in or record creation; Staff confirms arrival; the queue is Urgent, Senior/PWD, then Normal with check-in time breaking ties; and Staff controls no-show after the five-minute grace period. Patient-specific appointment and notification questions still direct the Patient to My Appointments or Notifications without any live lookup.

Milestone 1.28 safety precedence remains authoritative. Health, symptom, diagnosis, medication, treatment, pregnancy, mental-health, clinical-interpretation, and emergency wording is handled before knowledge matching and never receives a mixed FAQ answer. Unsafe or injection-style requests fail closed. The assistant remains Patient-only, text-only, read-only, stateless, provider-free, and limited to the existing 10 requests per 60 seconds per Patient identity. There is no Gemini, Ollama, external model, outbound AI request, live Patient tool, appointment action, chat UI, persistence, embedding, vector store, or new schema.

## Milestone 1.30 secure read-only Patient tools

Arion Assistant may now answer six deterministic live-data intents for an authenticated active Patient: next appointment, bounded upcoming appointments, appointment status, assigned Doctor, bounded recent notifications, and unread-notification count. The existing `POST /api/patient/assistant/message` request remains strictly `{ message }`; it never accepts a Patient, UserProfile, AuthAccount, appointment-owner, notification-recipient, or role identifier. The backend derives the UserProfile from the authenticated session, resolves its linked Patient through the existing Patient service, and scopes every appointment or notification read to that identity.

The dedicated assistant tool service receives only narrow read services. Appointment reads return appointment time, status, safe visit type, and Doctor display name, with no appointment ID, reason, priority, check-in details, audit data, Doctor contact details, or clinical fields. Upcoming output is limited to the next three items and excludes past, cancelled, completed, and no-show appointments. Notification output is limited to the three newest recipient-owned Patient notifications and uses only title, fixed Patient-safe message, and read state; unread count uses the existing recipient-scoped counter and does not mark anything read.

Appointment status and Doctor questions use deterministic bounded selection. A `today` or `tomorrow` reference is matched using `Asia/Manila`; otherwise one relevant appointment may be answered, while multiple plausible appointments produce a concise ambiguity response or a bounded date-and-Doctor list. All displayed appointment times use the configured clinic timezone rather than the server timezone.

Health, clinical, medication, diagnosis, and emergency classification still runs before any live-data tool. Injection, ownership-bypass, broad-listing, hidden-field, database, role-override, and other-Patient requests fail before a tool query. Tool results are rendered only by fixed server templates and are never sent to a model or external provider. The assistant cannot book, confirm, cancel, reschedule, check in, mark no-show, change priority, mark notifications read, edit profiles, create Medical Records, issue certificates, or change schedules.

Safe assistant telemetry adds only live intent, fixed tool name, result class (`found`, `none`, `multiple`, `ambiguous`, or `failed`), and latency to the existing actor/route event. It excludes prompts, replies, appointment dates, Doctor names, notification text, Patient content, and tool output. The existing 800-character input bound and 10-requests-per-60-seconds per-Patient rate limit remain unchanged. No chat UI, provider, external HTTP call, clinical lookup, persistent conversation, cache, collection, embedding, vector store, environment variable, or deployment is included.

## Milestone 1.31 internal-first GPT integration foundation

Arion Assistant may optionally use the OpenAI Responses API with the backend-configured `gpt-5.6-luna` model for three narrowly approved conversational tasks: explaining the appointment process simply, comparing Pending with Confirmed simply, and introducing the Patient portal. External AI is disabled by default through `AI_EXTERNAL_ENABLED=false`. Enabling it also requires `AI_PROVIDER=openai`, a backend-only `OPENAI_API_KEY`, and the configured model. Missing or unsupported configuration leaves the internal assistant operational and returns a fixed fallback for an otherwise eligible expansion request.

Internal routing remains authoritative. Emergency, health/clinical, injection, protected-data, live appointment/Doctor/notification, curated knowledge, and unsupported-scope handling runs before any external request. GPT eligibility uses a local allowlist rather than sending arbitrary unresolved text. The Patient's raw message is never forwarded: the backend maps eligible wording to a canonical task and sends only a short server-owned instruction plus the minimum approved facts for that task. Live tool results, Patient identity and contact fields, appointment dates, Doctor names, notification content, internal IDs, clinical information, and conversation history are never supplied to OpenAI.

Provider requests are stateless (`store: false`), tool-free, use minimal reasoning, time out after 5 seconds by default, and are capped at 300 output tokens with configuration constrained to 50–500 tokens. There are no retries, hosted tools, function calls, browsing, file access, MCP, or persistent chat. Existing Patient authentication and the 10-request-per-60-seconds assistant limit remain unchanged. Provider failures, timeouts, rate limits, invalid output, disabled configuration, and missing credentials return the same concise internal fallback without exposing provider errors.

Assistant telemetry omits Patient identity, IP address, prompt text, response text, API keys, live-data content, and provider errors. It records only the safe intent, fixed tool label, result class, provider name/outcome class, route, method, timestamp, and latency. OpenAI API data is not used for model training by default unless an organization opts in, but standard API abuse-monitoring retention may apply; this is why clinical/sensitive messages and live Patient data remain categorically outside this integration. Milestone 1.31 adds no frontend UI, database schema, conversation storage, external tool, new package, deployment, or Production configuration.

## Milestone 1.32 floating Patient assistant UI

Authenticated Patients now have a floating Arion Assistant launcher on every Patient portal page. It opens an accessible responsive text-only panel with a local welcome message, the standing non-clinical disclaimer, eight suggested questions, visually distinct Patient and assistant messages, an 800-character composer, loading and safe error states, clear-chat, and close/minimize behavior. The compact desktop panel becomes a viewport-bounded sheet on narrow screens and keeps its message history internally scrollable.

The frontend sends exactly `{ message }` to the existing `POST /api/patient/assistant/message` endpoint through the shared authenticated API client. It never sends conversation history, role, Patient identifiers, model/provider configuration, tools, or safety classifications. Replies render as plain text. Provider names and enablement state remain hidden, and the backend remains authoritative for safety, privacy, live-data ownership, and external-AI eligibility.

Visible conversation history exists only in React component state. It is cleared on reload, logout/unmount, or the local Clear chat action and is never written to localStorage, sessionStorage, IndexedDB, an API, or MongoDB. The launcher is mounted only by the authenticated Patient layout; Public, Staff, Doctor, Admin, and pre-MFA surfaces do not render it. Milestone 1.32 adds no backend behavior, data tool, action, schema, dependency, secret, environment change, or deployment. External AI remains disabled by default.

## Milestone 1.33 public Arion Assistant safe mode

Unauthenticated visitors have a limited Arion Assistant safe mode on the landing, Login, Register, and Forgot Password pages. It uses the existing accessible floating chat presentation with a distinct public welcome and public suggested questions. The public interface is not mounted on Email Verification, Reset Password, Unauthorized, Staff, Doctor, Admin, or pre-MFA surfaces. Once a Patient signs in, the public instance unmounts and the existing authenticated Patient assistant is authoritative; logout creates a fresh public session.

## Milestone 1.34 guided categories and broader aliases

The public and authenticated Patient assistants now open with separate, centrally configured category menus instead of one long flat suggestion list. Choosing a category reveals its approved questions, Back to topics returns to the category menu, and Browse topics makes the guide available again after an answer without crowding the conversation. Question selection submits immediately through the existing endpoint, while free-text entry remains available. Keyboard focus follows category and back navigation, text wraps without horizontal overflow, and the category grid becomes one column on the narrowest supported screens.

The deterministic knowledge layer now recognizes additional natural wording and provides bounded general-help responses for appointments, accounts, Medical Records, Certificates, Notifications, and the queue. Broad requests such as “appointments help me” stay internal and do not invoke live Patient tools or external GPT. Health/emergency and unsafe-request handling still wins first; specific authenticated live-data requests still use only the existing read-only Patient tools; public personal questions still direct the visitor to sign in; and the three existing authenticated GPT task boundaries are not expanded. No provider, database, schema, persistence, package, environment, action capability, deployment, or later-milestone feature is added.

`POST /api/public/assistant/message` is a separate unauthenticated endpoint with the same strict `{ message }` contract and 800-character maximum. Its local, code-owned allowlist covers registration, login, email verification, Patient password recovery, appointment processes and statuses, rescheduling, cancellation, queue rules, Medical Records and Certificates concepts, and public assistant scope. Personal appointment, Doctor, notification, record, certificate, or account questions receive sign-in guidance and never invoke Patient tools or query live data.

The public privacy boundary is deterministic and provider-free. Emergency and health/clinical wording takes precedence over public FAQ matching; prompt injection, impersonation, database, secret, broad-data, and cross-account requests fail closed. The public module has no Patient tool, repository, model, provider, or external HTTP dependency. It cannot book, change, cancel, check in, mark status, access records, perform account actions, diagnose, prescribe, or interpret clinical information.

Public requests have a separate five-requests-per-60-seconds per-IP limit and Production shared-store namespace. Structured events contain only safe category, result class, route, outcome, and latency; raw prompts, replies, account content, actor identity, and IP are excluded. Conversation state remains in the mounted React component only, with no browser or server persistence. No database schema, collection, dependency, external-AI setting, cloud resource, or deployment changes in this milestone.

## Arion Assistant — Final Architecture

### Public Assistant

The Public Assistant provides general clinic and portal guidance on the landing, Login, Register, and Forgot Password pages. It uses a separate deterministic public knowledge base, never reads Patient data, and never calls GPT or another external AI provider. Personal questions direct the visitor to sign in instead of attempting a lookup.

### Patient Assistant

The Patient Assistant is available only to an authenticated active Patient. It answers approved FAQs internally and may use ownership-scoped, read-only tools for that Patient's bounded appointment and notification information. An optional external GPT path exists only for the three canonical tasks `EXPLAIN_APPOINTMENT_PROCESS_SIMPLY`, `COMPARE_PENDING_CONFIRMED_SIMPLY`, and `EXPLAIN_PORTAL_FOR_NEW_PATIENT`; external AI is off by default.

### Privacy model

Safety and privacy classification happens inside Arion before any tool or provider decision. Health, clinical, emergency, unsafe, injection, broad-data, and cross-Patient requests remain internal. Live Patient data, raw Patient messages, contact or account details, and chat history are never sent to GPT. Patient ownership comes from the authenticated session, not from a request-body identifier.

### Cost model

The assistant is internal-first. Guided category questions, aliases, FAQ answers, public help, safety responses, and live Patient tools do not use GPT. GPT is optional and limited to three small canonical prompts, while deterministic fallback keeps the assistant usable when the provider is disabled, unavailable, rate-limited, or misconfigured.

### Safety

Arion Assistant does not diagnose, prescribe, recommend treatment, perform appointment actions, modify clinical records, or access another Patient. Emergency wording receives a fixed escalation response without a diagnosis or triage conclusion. All live capabilities are read-only and return bounded Patient-facing summaries.

### Defense-ready example flows

- **Public FAQ:** Visitor asks “How do appointments work?” → Public Assistant → deterministic public knowledge → answer.
- **Personal appointment:** Patient asks “When is my next appointment?” → authenticated Patient boundary → ownership-scoped internal tool → fixed server response.
- **Broad question:** Patient asks “appointments help me” → internal alias/general-help intent → deterministic answer.
- **GPT-eligible:** Patient asks “Explain Pending and Confirmed in a simpler way.” → privacy check → canonical safe task → optional GPT when enabled → deterministic fallback when unavailable.
- **Sensitive health:** Patient asks “I have chest pain. What medicine should I take?” → health/emergency detection → internal safety response → no GPT.

### Known v1 limitations

- Curated intent matching rather than open-ended language understanding.
- Text only; no voice and no file or image upload.
- No persistent chat history.
- Read-only; no appointment actions or clinical-record modification.
- No clinical advice.
- Only bounded Patient live data is available.
- GPT is limited to three safe canonical tasks.
- Real OpenAI model and account access has not been Production-validated.
- Visitors behind the same public IP may share the Public Assistant rate limit.
- The existing large JavaScript chunk warning remains unrelated and non-blocking.

## Milestone 1.36 secure consultation supporting documents

An authenticated active Patient may attach up to five consultation-supporting documents to an appointment that belongs to that Patient while the appointment is Pending or Confirmed and before its Medical Record exists. The accepted formats are PDF, JPG, JPEG, and PNG. Validation uses the actual file signature together with the filename extension; the browser-provided MIME type is not trusted. Each file is limited to 5 MB and the appointment total is limited to 25 MB. A complete batch is validated before storage, and failed storage or metadata writes are cleaned up without changing the Appointment.

There is no Patient-selected category or free-form document metadata. In the later booking UI, files will be selected as part of booking, the Appointment will be created first, and only then will the selected files upload against that Appointment. A document-upload failure never rolls back or changes a successfully created Appointment.

Files are stored in the private MongoDB GridFS bucket `consultation_supporting_files`; metadata is stored in `consultation_supporting_documents`. Generated storage names are used internally, while sanitized original filenames are returned for display and authenticated download. No public file URL or generic file-serving route exists. Responses use an allowlisted content type, attachment disposition, `nosniff`, and private no-store caching.

The Patient retains read-only access to documents for their own appointment after the consultation record is created. Only the Doctor assigned to that appointment may list or download the documents, and only while the appointment is Pending or Confirmed and before its Medical Record exists. Staff, Admin, unrelated Doctors, inactive accounts, and cross-Patient requests have no document access. Documents are immutable through this milestone: there is no replace, edit, delete, transfer, or appointment-action endpoint.

Supporting documents are not sent to Arion Assistant, GPT, another AI provider, email, or an external file service. Filenames, file content, and raw bytes are excluded from security logs. Milestone 1.36 is backend/storage foundation only; it adds no upload UI, preview UI, Doctor document interface, assistant file feature, cloud configuration, or deployment.

## Milestone 1.37 Patient booking upload and visit display

The Patient Book Appointment flow includes optional supporting-document selection directly in the booking form. Patients may select PDF, JPG, JPEG, or PNG files, remove selected files before submission, and review the selected count in the booking summary. No category, description, global document history, or separate Documents page is added. Frontend validation mirrors the backend boundary: no more than five files, no more than 5 MB per file, and no more than 25 MB combined.

Booking is deliberately appointment-first. The frontend creates the appointment through the existing booking API and uploads selected files only after receiving the new appointment identifier. If appointment creation fails, no upload is attempted. If the appointment succeeds but document upload fails, the appointment remains booked and the Patient receives an explicit partial-success message; the client never tries to roll back or cancel the appointment.

Patient Appointment Details lists only documents for that exact appointment. Medical Record Details uses the record's linked appointment and displays only documents from that visit. Both views use authenticated appointment-scoped list and download requests; stored filenames are rendered as text, file bytes are not placed in browser storage, and no public storage URL is exposed. Empty, loading, error, and downloading states are present, with mobile layouts covered down to 320 px.

Milestone 1.37 does not change the Milestone 1.36 ownership, lifecycle, storage, audit, or route policy. Patient access remains available for the Patient's own visit documents. No Doctor, Staff, or Admin document interface is added. No post-upload delete/replace, OCR, AI file reading, summarization, storage provider, database schema, dependency, environment, or deployment change is included.

## Milestone 1.38 Doctor consultation integration

The assigned Doctor can review an appointment's Patient-uploaded supporting documents inside the existing Consultation tab and the existing Add Medical Record form. Both placements use the consultation's exact appointment identifier and the authenticated Doctor appointment-scoped list/download endpoints. The read-only list shows only the original filename, size, upload time, and a keyboard-operable View action. Authenticated bytes are displayed in a full-screen, scrollable PDF or image viewer with X and Escape close behavior; the UI provides no download action. It also provides safe loading, empty, opening, and failure states without exposing storage identifiers or public URLs.

There is no Doctor Documents tab, cross-visit document history, combined Patient file library, or document mutation control. A Doctor cannot upload, rename, replace, delete, categorize, annotate, or permanently attach a supporting document. The Medical Record request remains the existing clinical-field payload and stores neither file metadata nor binary content.

Doctor access ends as soon as a Medical Record exists for the appointment. The successful save view unmounts the supporting-document component immediately, an existing-record consultation never renders filenames or counts, and the backend continues to deny list/download attempts after the cutoff. The Patient retains appointment-scoped access and can see the same files on the matching Medical Record Details page. Staff, Admin, unrelated Doctors, other Patients, and mismatched appointment/document requests remain blocked.

Supporting documents remain separate from Arion Assistant, GPT, OCR, extraction, summarization, email, and other providers. Milestone 1.38 adds no schema, storage, dependency, environment, or deployment change.

## Milestone 1.39 SMS foundation and scheduler boundary

Appointment SMS delivery is now represented by a backend-only provider abstraction. `createSmsService` converts the stored canonical Philippine mobile format `09XXXXXXXXX` to strict E.164 `+639XXXXXXXXX` only at the delivery boundary. The fake adapter is deterministic and performs no network request. The UniSMS adapter uses server-side Basic authentication against the single-message API, requires both API key and Sender ID at send time, enforces a five-second default timeout, and returns only normalized provider metadata and safe error categories. SMS is disabled by default; disabled execution never calls a provider, and incomplete UniSMS configuration fails the attempted reminder safely without preventing server startup.

The `appointment_sms_reminders` collection stores only an Appointment reference, Patient reference, allowlisted reminder type, scheduled time, bounded status, schedule version, normalized provider result fields, lifecycle timestamps, and a safe failure category. It never stores the SMS body. Reminder types are defined for booking, 24-hour, 1-hour, reschedule, and cancellation use, but Milestone 1.39 does not create those reminders from Appointment workflows. A unique `(appointment_id, reminder_type, schedule_version)` index blocks duplicate logical reminders while retaining prior-version history. Rescheduling behavior and invalidation will be connected in a later approved milestone.

`POST /api/internal/sms-reminders/run` is a machine-to-machine endpoint intended for cron-job.org. The scheduler supplies only `Authorization: Bearer <CRON_REMINDER_SECRET>`; a Patient, Doctor, Staff, or Admin session never substitutes for that secret. A separate 30-requests-per-hour limiter protects the route by default. The response contains only `processed`, `sent`, `failed`, `invalidated`, and `skipped` counts. cron-job.org does not receive Patient data and does not decide reminder eligibility or contact UniSMS.

Due work is claimed through a conditional `scheduled -> processing` database update, so concurrent invocations cannot claim the same record. A successful provider result becomes `sent`; a provider/configuration/recipient failure becomes terminal `failed` and is not automatically retried. Processing records older than ten minutes are conservatively changed to `failed` with `stale_processing` and are not resent, avoiding duplicate delivery when a provider result is ambiguous after an interrupted invocation. Later retry work requires an explicit approved re-queue design.

Centralized templates include only Arion, appointment date/time, a bounded Doctor display name, and a simple arrival instruction. They exclude visit reason, diagnosis, records, prescriptions, documents, priority, demographic classifications, and account data. Messages are capped at 160 characters with a shorter fallback. SMS telemetry contains reminder type, provider, safe result category, latency, status, and an allowed internal Appointment reference only; it excludes secrets, phone numbers, and message content. No frontend UI, real provider activation, cron-job.org job, dependency, or deployment is included.

## Milestone 1.40 appointment SMS reminder logic

Patient-created Pending appointments now receive deterministic, versioned reminder plans when SMS is enabled. Bookings more than 24 hours away receive 24-hour and 1-hour reminders; bookings from exactly 24 hours through a future time at or under one hour also receive an immediate booking update according to the approved boundary table. Rescheduling invalidates all unsent prior-plan work, increments the reminder schedule version, sends an immediate reschedule update for a future appointment, and rebuilds the eligible timed plan. Staff-created Confirmed walk-ins do not create reminders.

Cancellation invalidates unsent work and creates an immediate cancellation update. Staff confirmation or arrival, no-show, and Doctor completion invalidate unsent work without sending another SMS. These side effects run after the authoritative Appointment transition and are non-blocking: reminder or provider failure cannot roll back a successful booking or lifecycle mutation.

Every due reminder is atomically claimed and then revalidated against the current Appointment. Delivery requires the matching Patient, current phone number, Pending/unarrived status for booking/reschedule/reminder messages (or Cancelled for a cancellation message), unchanged appointment time, and the newest schedule version. A 24-hour reminder is discarded once the appointment is within one hour; a 1-hour reminder is discarded at or after the start. This prevents stale plans from sending after rescheduling or terminal workflow changes.

`SMS_ENABLED` remains false by default. Disabled mode creates no new reminder plan and never calls a provider, but lifecycle invalidation still runs so previously scheduled records cannot become eligible after a later activation. No real SMS, scheduler registration, frontend change, environment change, or deployment is part of Milestone 1.40.

## Milestone 1.41 UniSMS and external scheduler readiness

The UniSMS adapter is aligned with the official single-message REST contract documented at `https://unismsapi.com/docs/sms`: `POST https://unismsapi.com/api/sms`, Basic authentication using the API secret as the username with a blank password, and a JSON body containing only `recipient`, `content`, and `sender_id`. Arion converts the current Patient contact to `+63` E.164 only at this boundary. A successful submission requires HTTP `201` plus the documented nested `message.reference_id` and an accepted provider status. The normalized result contains only the provider, reference ID, provider status, latency, outcome, and safe category; the raw response, recipient, content, and credentials are not returned or persisted.

Arion's reminder status `sent` means the message was successfully submitted to UniSMS. It does not guarantee delivery to the Patient's handset. UniSMS exposes message lookup and webhook events, but a webhook is intentionally deferred for SMS v1: adding a public callback, another backend secret, provider payload processing, and delivery-state persistence does not provide enough value for the approved submission-only scope. Timeout and connection outcomes are terminal safe failures and are never automatically retried because the provider may already have accepted the request. Clear authentication, validation, rate-limit, and provider rejections are normalized without exposing provider response bodies.

`SMS_ENABLED=false` remains the default and prevents provider calls. `SMS_PROVIDER=fake` is deterministic and cannot call UniSMS. `SMS_ENABLED=true` with `SMS_PROVIDER=unisms` uses only the real adapter; missing API key or Sender ID produces a safe configuration failure and never falls back to fake. No UniSMS SDK, cron package, database field, frontend feature, or additional environment variable is introduced.

For a separately approved deployment, configure cron-job.org with these placeholder-only settings:

- URL: `https://<YOUR-ARION-DOMAIN>/api/internal/sms-reminders/run`
- Method: `POST`
- Schedule: every five minutes (`00`, `05`, `10`, and so on)
- Header: `Authorization: Bearer <CRON_REMINDER_SECRET>`
- Request body: none
- Recommended scheduler timeout: 60 seconds
- Expected success: HTTP `200` with only `processed`, `sent`, `failed`, `invalidated`, and `skipped` numeric counts

The backend-only `CRON_REMINDER_SECRET` must be unique, at least 32 characters, stored outside Git, and match the scheduler header. Missing, blank, wrong, or malformed Bearer credentials fail with `401`. The scheduler needs no browser cookie and receives no Patient or message data. Arion remains responsible for `scheduled_for <= now`, eligibility/staleness checks, atomic claiming, and duplicate prevention, so the schedule does not depend on exact second-level execution.

Pending Patient bookings retain the approved immediate/24-hour/1-hour rules. Rescheduling invalidates the old version and recalculates the plan; cancellation invalidates future work and sends one immediate cancellation update; confirmation/arrival, no-show, and completion stop future reminders without an SMS. Templates remain concise, non-promotional, ASCII where controlled by Arion, at most 160 characters, and contain no clinical, document, priority, Senior/PWD, or record data. SMS v1 still excludes two-way messaging, replies, preference UI, manual Staff messaging, guaranteed handset-delivery tracking, ambiguous-error retries, and delivery-history UI.

No paid UniSMS send, cron-job.org configuration, deployment, or Production activation is part of Milestone 1.41.

## Milestone 1.43 Doctor signature upload and private storage

An authenticated active Doctor can manage one certificate signature from **My Profile**. The Doctor selects exactly one PNG of no more than 1 MB and between 200×50 and 2000×1000 pixels. The backend validates the extension, declared MIME type, PNG signature bytes, IHDR marker, and dimensions before storage. A transparent PNG is recommended, but transparency is not rewritten or externally processed.

Signature bytes are stored in the dedicated private MongoDB GridFS bucket `doctor_signature_files`. The `doctor_signatures` collection contains one active metadata record per Doctor. There is no public URL, generic file route, filename exposure, delete action, external object store, OCR, AI processing, or new dependency. Only the authenticated active owning Doctor may upload, replace, preview, or stream the signature. Patient, Staff, Admin, inactive accounts, unauthenticated callers, and other Doctors are denied.

Replacement stores the new GridFS object before switching the Doctor's single metadata record, then cleans the old object. A failed metadata replacement keeps the prior signature active and cleans up the new object. Old-file cleanup failure does not invalidate the newly active signature. Raw responses use `image/png`, inline disposition, `private, no-store`, and `nosniff`.

The backend exposes an internal-only `getDoctorSignatureForCertificate(doctorId)` service hook for future certificate rendering. Milestone 1.43 does not embed signature bytes into a certificate or redesign the PDF. Existing issued certificates remain immutable and are not changed by later signature replacement. The legacy `Doctor.signature_path` remains schema-compatible for existing records but is deprecated and is no longer accepted or exposed by Admin account management. Production certificate issuance remains disabled, SMS remains disabled, and no deployment is included.

## Milestone 1.44 professional immutable medical certificate PDF

New local/test certificate issuance requires the assigned Doctor's configured private signature. The backend generates an original A4 Arion certificate from trusted relationships and structured certificate content, embeds the signature with preserved aspect ratio, hashes the final bytes, stores them in the private `medical_certificate_files` GridFS bucket, and persists immutable artifact metadata on MedicalCertificate. Storage failure fails issuance safely; a database conflict cleans the unreferenced artifact. Signature replacement affects future certificates only.

The PDF uses the Arion blue medical-cross mark, formal clinic header without a marketing tagline, certificate number/date, minimal Patient information, centralized purpose statement, Purpose, Diagnosis Summary, Recommendation, bounded signature block, specialty, PRC license, PTR, and a restrained electronic-issuance footer. It excludes prescriptions, full notes, supporting documents, contact details, queue data, and raw signature/storage metadata. Long fields wrap and continue to another A4 page when necessary.

Authenticated owner-scoped Doctor and Patient endpoints stream the exact immutable PDF. Legacy certificates remain readable through a signature-free compatibility renderer and never receive the Doctor's current signature. Staff and Admin gain no certificate content or signature access. Production certificate issuance remains disabled, no deployment occurred, and no external PDF service or new runtime dependency was added.

### Milestone 1.44.1 certificate preview and branding parity

The professional PDF renderer uses the bundled transparent Arion medical-symbol logo from `server/src/assets/arion-medical-logo.png`; the generic cross has been removed. The header remains formal and renders only configured clinic name/contact details, with restrained blue accents, cleaner Patient and certificate sections, and the existing electronic-issuance footer. No marketing tagline, external logo host, raster certificate background, or new PDF dependency is used.

The Doctor certificate form renders its right-side preview through an authenticated owner-scoped `POST /api/doctor/records/:recordId/certificates/preview` request. The endpoint validates the same structured certificate input and trusted MedicalRecord relationship, loads the active signature privately when available, and calls the exact final PDF renderer with `DRAFT PREVIEW` instead of allocating a certificate number. Preview bytes use private no-store response headers and are never written to MedicalCertificate, GridFS, browser storage, or logs. The browser debounces preview requests, aborts stale work, and revokes temporary Blob URLs. Final issuance still rerenders through the immutable 1.44 hash/GridFS flow. Production issuance and preview remain disabled by the existing certificate gate.

## Milestone 1.45 Doctor appointment history

Doctor **My Schedule** now has a read-only History tab beside Appointments and Availability. The backend derives the Doctor from the authenticated session and returns only that Doctor's past terminal Appointments (`completed`, `cancelled`, and `no_show`), newest first. Pending, Confirmed, future, and other-Doctor appointments are excluded even when a client supplies unexpected input.

The default range is Last 30 Days. Today, Last 7 Days, This Month, and validated Custom Range filters use `Asia/Manila` calendar boundaries. Optional status, Patient-name, and approved visit-type filters are server validated and combinable. Pagination is backend-owned at exactly 10 items per page with a stable appointment-time and identifier sort.

History results expose only appointment date/time, Patient display name, visit type/reason, terminal status, optional arrival time, and whether the exact Appointment has a related Medical Record. Existing Doctor Patient Detail access is reused for **View Patient** and, only when the exact record exists, **View Medical Record**. No diagnosis, notes, prescription, certificate content, supporting-document content, allergy, emergency-contact, queue-priority audit, contact details, or broad Patient history is included. The feature adds no mutations, export/download, new collection, environment setting, dependency, notification, SMS behavior, or deployment.

## Milestone 1.46 Staff appointment history

Staff **Appointment Queue** keeps its existing Active Queue and Scheduled views and replaces the current-day terminal tab with a read-only **Appointment History** view. History includes only past completed, cancelled, and no-show Appointments across the clinic. It defaults to Last 30 Days and supports Today, Last 7 Days, This Month, and validated Custom Range filters using Asia/Manila boundaries. Status, active Doctor, Patient-name, and approved visit-type filters are server validated and combinable.

The Staff-only endpoint fixes pagination at 10 rows and sorts by descending Appointment time with descending identifier as a stable tie-breaker. Rows expose only approved operational fields: Appointment date/time, Patient and Doctor display names, visit type and reason, terminal status, optional arrival time, booking origin, and current operational priority. Existing Staff Patient Detail is reused for navigation. No clinical record content, diagnosis, notes, prescriptions, certificates, supporting documents, signatures, contact/account data, Assistant data, notification content, or SMS details are exposed. The feature adds no mutation, export, new collection, dependency, environment setting, notification/SMS behavior, or deployment.

## Milestone v1.2.2 Patient Active and Archived certificate access

Patient **My Certificates** now has accessible Active and Archived tabs backed by a strict allowlisted `view=active|archived` query and fixed five-item server pagination. Active includes certificates whose Asia/Manila clinic date is on or before Valid Until plus Legacy certificates with no validity date. Active and Legacy entries retain owner-scoped detail and authenticated immutable PDF viewing/downloading. Archived contains only expired certificates and returns only certificate ID/number, purpose, Doctor display name, Date Issued, Valid Until, and derived validity status.

An owning Patient requesting an expired certificate detail receives only the same limited metadata. An expired Patient PDF request is rejected with `403 CERTIFICATE_EXPIRED` immediately after ownership and current server validity checks and before any GridFS artifact access. No PDF bytes, storage reference, hash, signature, diagnosis, recommendation, or artifact URL is returned. Doctor access is unchanged; Staff and Admin still receive no certificate content. Expiration does not mutate or delete the MedicalCertificate or its private immutable PDF, and no archive collection, status flag, migration, notification, schema change, deployment, or Patient edit/reissue capability was added.

## Milestone v1.2.3 Doctor certificate history and final certificate regression

Doctor **Patient Details → Certificates** keeps all certificate history in its existing location and adds strict server-side All, Active, Expired, and Legacy filters. The Doctor is derived from the authenticated profile, the Patient identifier remains path-scoped, and results are fixed at five per page, sorted by Date Issued and identifier newest first. Validity is recalculated by the backend from the Asia/Manila clinic date; the browser does not derive it.

The original issuing Doctor may open and download the private immutable PDF for Active, Expired, and Legacy certificates. Expiration does not revoke Doctor access and does not edit, extend, regenerate, delete, resign, or otherwise mutate an issued certificate. The UI offers no edit/extend/reissue operation and directs the Doctor to create a new certificate when another valid document is needed. Patient Active/Archived enforcement remains unchanged, including the expired-Patient PDF denial; Staff and Admin still receive no certificate content. No history/archive collection, mutable validity field, schema migration, notification, dependency change, environment change, or deployment was added.

## Milestone v1.2.5 PWD verification foundation

PWD priority is no longer self-declared. Patient registration, Patient profile editing, and Staff walk-in registration do not accept an `is_pwd` input. The legacy `Patient.is_pwd` field remains only for backward data compatibility and is never treated as verified. Existing legacy `true` values do not gain queue priority.

An authenticated active Patient may view only their own verification status and, while no record exists, submit one bounded PWD ID number plus one PDF, JPG/JPEG, or PNG document of no more than 5 MB. Extension and binary signature must agree. The document is written to the private `pwd_verification_files` GridFS bucket under a generated name, with SHA-256 integrity metadata in one `pwd_verifications` record per Patient. Responses expose only `not_submitted`, `pending`, `verified`, or `rejected` status and safe timestamps—never the ID number, file metadata, hash, storage reference, filename, bytes, or URL.

Milestone v1.2.5 exposes no raw-document route and no Staff/Doctor/Admin review endpoint or UI. Duplicate submission is blocked; rejected resubmission, review actions, and outcome notification are deferred to v1.2.6. The record already contains nullable review metadata so the later workflow can be added without changing ownership boundaries.

Queue and analytics classification now use only a related verification record whose status is `verified`. Urgent priority remains first and unchanged; DOB-derived Senior priority remains unchanged. New/unverified walk-ins receive no PWD priority. This milestone adds no AI/OCR, public file URL, provider, environment variable, notification delivery, external storage, or deployment.

## Milestone v1.2.6 Staff PWD verification and Patient notifications

Staff **Patients → PWD Verification** provides a private, paginated queue of Pending submissions ordered oldest first. The list exposes only the Patient display name and submission time. An active Staff reviewer may open a selected submission through an authenticated inline document route, view its normalized PWD ID number, and choose Verify or Reject. The browser receives no public file URL, stored filename, hash, storage reference, or unrestricted download link. Patient, Doctor, Admin, inactive, and unauthenticated requests are denied.

Review transitions are atomic and status-guarded. Exactly one reviewer can change a Pending record; stale or duplicate review attempts return a controlled conflict. Verification records the reviewer and time. Rejection also requires a trimmed reason of at most 500 characters. Every successful review appends an immutable review-history entry. A rejected Patient sees the safe reason and may resubmit through the same validated private upload flow; the new current document replaces the rejected document only after metadata succeeds, while the append-only review history remains.

After a committed review, the Patient receives one fixed, privacy-safe notification. Notification content contains no ID number, filename, reason, document metadata, or URL. Only `verified` status activates eligible PWD queue priority; Pending and Rejected never do. No OCR, AI, government verification, public storage, new provider, environment change, or deployment is part of this milestone.

## Milestone v1.2.7 Official PWD verification review and final decision

On November 2, 2026, the project reviewed official NCDA, DSWD, DOH, DICT-linked, and National Privacy Commission materials for an authorized integration path. The official Unified Persons with Disabilities ID System (UPWDIS) provides centralized records, QR-based human verification, and phased LGU access, but the agencies publish no public API specification, public client-registration process, authentication scheme, service terms, or authorization allowing a private clinic portal to automate PWD ID verification.

NCDA Administrative Order No. 001, s. 2026 requires role-based access and says data sharing is governed exclusively by formal data-sharing agreements. National Privacy Commission guidance further requires a lawful purpose, proportional processing, safeguards, notice, and defined parties and access controls; information visible through an online verification page is not permission for unrestricted collection or browser automation. The project therefore does not treat the DOH legacy verification page, UPWDIS QR verification portal, or any undocumented network request as a public API. It performs no scraping or automated browser verification.

The final Arion workflow remains: Patient private upload → Pending → active Staff manually checks the submitted ID against the applicable official government registry/source → Verify or Reject → privacy-safe Patient notification → only Verified activates PWD queue priority. Staff must use the official human-facing registry/source appropriate to the issued card and follow clinic privacy procedures. Arion makes no OCR/AI legitimacy decision and adds no government integration code, credential, provider, environment setting, or deployment in v1.2.7. Any future integration requires separately published official API documentation, written access authorization, a lawful basis, privacy/security review, and any required formal data-sharing agreement before implementation approval.

### Current PWD submission refinement

New Patient submissions no longer collect a separately typed PWD ID number. They require two private images—front and back—in JPG/JPEG or PNG format, up to 5 MB each. The Patient UI states that the printed ID name must match the Patient profile name. Staff sees the authoritative profile name beside both private images and is instructed to compare them before using the direct Verify action. This is a human review only; no confirmation checkbox, OCR, or AI was added. Existing one-file legacy submissions remain reviewable for compatibility.

The Staff Patients tab displays the live Pending count as `PWD Verification (n)`. Each committed submission or resubmission sends active Staff a generic notification that a PWD request is ready, without Patient identity or document details. Verify/Reject, rejection resubmission, queue priority, privacy, RBAC, and append-only review history remain unchanged.
# v1.2.11 Doctor follow-up recommendation and scheduling

- A Medical Record stores the Doctor's immutable clinical recommendation using `follow_up_required`, `follow_up_recommended_date`, and `follow_up_reason`.
- An Appointment is the separate actual schedule. Patient or Staff must choose a published, unblocked, conflict-free slot for the same Doctor within the existing 14-day horizon; no appointment is created automatically.
- A linked follow-up Appointment uses `visit_type = follow_up` and `source_medical_record_id`. Its actual date may be later than the recommended date, and cancellation or rescheduling never changes the Medical Record.
- Doctor remains read-only for scheduling. Staff sees only operational Doctor/date/scheduled state and never receives the clinical follow-up reason. Patient sees their own recommendation and may self-book it.
- One pending or confirmed Appointment is allowed per recommendation. A terminal linked Appointment permits normal rebooking rules.
- Follow-up reasons are excluded from Staff operational views, notifications, email, SMS, Assistant provider data, and logs. v1.2.11 is local only and is not deployed.

# v1.2.12 Doctor unavailability rescheduling assistance

- Active Pending or Confirmed Appointments that overlap a Staff-created Doctor time-off block are flagged as requiring rescheduling. Completed, Cancelled, and No-show Appointments are excluded.
- Creating time off never moves, duplicates, cancels, or completes an Appointment. Staff and an eligible owning Patient must explicitly confirm a replacement before `appointment_at` changes.
- Up to five alternatives are calculated from the same Doctor's published, unblocked, unoccupied 30-minute slots inside the existing 14-day Asia/Manila booking horizon. Same-day later slots are preferred, followed by the nearest future date and then the time closest to the original schedule.
- Staff sees only operational Patient, Doctor, schedule, visit-type, status, lock state, and suggestions. Doctor absence notes and clinical content are not exposed to the Patient, notifications, email, or SMS.
- Patient self-rescheduling keeps all existing ownership, creator, one-hour cutoff, check-in, Medical Record, and terminal-state restrictions. Locked Appointments remain flagged for Staff review.
- Final confirmation rechecks authoritative availability and performs an atomic stale-state update. One competing Patient/Staff request can succeed; stale requests or newly occupied slots fail safely.
- Confirmed rescheduling keeps the same Appointment and preserves `source_medical_record_id`. The linked Medical Record and its recommended follow-up date/reason remain immutable.
- Flagging sends privacy-safe in-app notifications, invalidates future SMS reminders for the unusable schedule, and may send a safe navigation-only email. Confirmed rescheduling reuses the existing versioned SMS, notification, and email workflows. Delivery failures do not roll back the saved scheduling decision.
- Staff retains exclusive Doctor schedule mutation authority. Doctor schedule access remains read-only, Patients remain ownership-scoped, and Admin/unauthenticated roles receive no new access.
- v1.2.12 is local only. No deployment was performed.

# Schedule UI Redesign — Milestone 1 weekly calendar

- Staff Doctor Schedule now presents the existing schedule data in a Sunday-to-Saturday weekly calendar from 8:00 AM to 6:00 PM, with previous week, next week, and Today navigation.
- Recurring working hours are green, one-date special availability is blue, and whole-day or partial-day time off is red. Overlapping blocks share the available day-column width and remain keyboard-selectable.
- Add Working Hours, Add Special Availability, and Add Time Off use accessible dialogs. Selecting a calendar block opens its existing edit, enable/disable, delete, or remove actions as applicable.
- The existing appointments-needing-reschedule workflow remains below the calendar and retains its original confirmation, availability, lifecycle, privacy, and role rules.
- This milestone changes presentation only. It adds no API, database, scheduling-rule, role-permission, provider, environment, or deployment change.
- Narrow screens keep the week readable through a deliberately scrollable calendar, while the controls and action buttons reflow for touch use.

# Schedule UI Redesign — Milestone 2 reschedule review and final polish

- The affected-appointment area is now a compact status card immediately below the weekly calendar. It uses correct zero, singular, and plural wording and opens an accessible right-side **Review Appointments** drawer instead of permanently expanding operational details on the page.
- Each drawer card contains only approved scheduling information: Patient display name, Doctor display name, visit type, original date/time, status, suggested replacement times, and an optional another-date slot picker. No diagnosis, clinical notes, prescriptions, supporting documents, or other medical-record content is exposed.
- **Leave Pending** makes no mutation. **Reschedule** first opens a separate confirmation dialog showing the Patient, original schedule, and replacement schedule. Only **Confirm Reschedule** calls the established Staff rescheduling endpoint.
- Successful changes refresh the authoritative affected list, reduce its count, and show the compact zero state when none remain. A stale or newly occupied slot fails safely, refreshes the suggestions, keeps the Appointment affected, and offers an explicit **Reload suggestions** action.
- The weekly timeline retains the normal 8:00 AM–6:00 PM baseline but expands earlier or later when returned schedule blocks require it, up to the complete clinic day. Late-night ranges are therefore no longer clipped. Narrow screens retain the deliberate horizontal calendar scroll and use a full-width review drawer.
- Milestone 2 changes only frontend presentation and browser acceptance coverage. Existing API contracts, Staff-only permissions, availability/conflict rules, notification/email/SMS side effects, Patient behavior, database schema, providers, environment configuration, and deployment status are unchanged.

# Weekly booking publication and calendar interaction update

- **Working Hours** remain green and describe the Doctor's recurring schedule template. They do not create Patient booking slots by themselves.
- **Published for booking** is a blue layer inside the applicable Working Hours block. Staff may publish one date or choose **Every Monday** (or the selected weekday) to continue weekly until the series is stopped.
- **Time Off** is a red striped layer displayed above Working Hours and Published Availability. It makes overlapping Patient slots unavailable without deleting the underlying schedule records.
- Clicking a weekly published block opens only three footer actions because the dialog already has a close **×**: **Change Time**, **Remove This Monday**, and **Stop All Mondays**. The weekday text changes to match the selected event.
- **Change Time** opens a separate, uncluttered form. Staff chooses **This Monday only** or **All Mondays**. A one-date edit changes only that occurrence; later weeks keep the series time. An all-weeks edit changes the series base time while preserving dates that were individually edited.
- **Remove This Monday** excludes only the selected date. **Stop All Mondays** deletes the weekly publication and prevents later occurrences. Neither action deletes Working Hours or Appointment history.
- The Patient booking page uses the same effective published range shown on the calendar, including weekly repetition, one-date edits, removed dates, Time Off, occupied slots, and the existing 14-day booking horizon.
- The calendar remains keyboard-accessible, horizontally scrollable on narrow screens, and dynamically expands beyond the normal 8:00 AM–6:00 PM baseline when earlier or later events exist.
- Staff remains the only role allowed to mutate Doctor schedules. Doctor access stays read-only. No deployment was performed for this local update.
# v1.2.16 Optional Prescription Attachments

An assigned active Doctor creating a Medical Record may intentionally add a Prescription row as structured medicine/dosage text, one private attachment, or both. The optional attachment is limited to one JPG, JPEG, PNG, or PDF file per Prescription and 5 MB per file. The browser shows the selected filename, type, size, local preview, replace/remove controls, and retains the selection after a failed save. The server independently verifies size, extension, declared MIME type, binary signature, non-empty content, attachment-to-row mapping, and request bounds.

Validated bytes are stored under generated internal names in the private MongoDB GridFS bucket `prescription_files`. Prescription stores the private GridFS reference, sanitized original filename, allowlisted MIME type, size, SHA-256 hash, and server upload timestamp. No public URL, raw storage identifier, hash, or bytes are returned by normal record APIs. A failed upload or record transaction removes any newly stored file so no partial Medical Record, Prescription, or orphaned file remains.

Prescription rows and attachments become immutable when the Medical Record is saved. The assigned Doctor may retrieve only attachments linked to that Doctor's own Medical Records, and a Patient may retrieve only attachments from their own Medical Records. Staff, Admin, unrelated Doctors, unrelated Patients, inactive accounts, and unauthenticated callers have no attachment-content route. No OCR, AI extraction, external provider, edit, replacement, deletion, logging of file content, notification content, email content, SMS content, or deployment is added.
## v1.2.17 — Prescription Viewing, Download, and History

- Doctor Patient Details includes a read-only **Prescriptions** tab containing only prescriptions issued by the signed-in Doctor for that Patient.
- Patient **My Records** includes a **Prescriptions** view containing only the signed-in Patient's prescriptions. The existing Medical Record detail continues to show prescriptions for that visit.
- Prescription histories are ordered newest first and use server-side pagination with five items per page.
- Digital-only, attachment-only, and combined digital-plus-attachment prescriptions are displayed accurately with their linked Medical Record and appointment context.
- Private JPG, JPEG, PNG, and PDF prescription attachments are streamed through authenticated Doctor or Patient endpoints. **View** uses an inline, temporary browser object URL; **Download** uses the original bytes and safe original filename.
- Every attachment request repeats server-side ownership checks. The issuing Doctor and owning Patient are allowed; other Doctors, other Patients, Staff, Admin, and unauthenticated users receive no attachment content.
- Issued prescriptions and attachments remain immutable. The history UI provides no edit, replace, or delete action.
- Storage IDs, GridFS filenames, hashes, and public URLs are never exposed. Prescription content remains excluded from operational Staff/Admin pages, generic notifications, email, SMS, logs, and external Assistant payloads.
- Prescription attachments are never processed with OCR or AI.
- v1.2.17 is local-only and was not deployed.
# v1.2.21 Audit Log foundation

Arion stores important security, account, operational, and clinical-action metadata in the dedicated append-only `audit_logs` collection. The central audit service accepts only stable categories, actions, and the results `success`, `failed`, or `denied`; it allowlists safe metadata and excludes passwords, hashes, OTP/TOTP values, tokens, secrets, raw request bodies, PWD documents, clinical text, prescription details/files, certificate content, and uploaded-file data.

`GET /api/admin/audit-logs` is read-only and requires an active, fully MFA-authenticated Admin session. It returns newest-first server pagination with 10 records by default and a hard maximum of 50. Supported filters are date range, actor role, category, action, result, bounded actor search, and bounded safe target identifier/display search. There is no create, update, delete, or clear Admin endpoint and no automatic retention/deletion policy until an approved policy exists.

Audit persistence is best-effort. A completed appointment, schedule, PWD, clinical, certificate, account, or invitation action is not rolled back if its audit write fails; only privacy-safe server diagnostics are emitted. This foundation adds no Admin Audit Logs page and was not deployed.

# v3.0.1 Structured Patient Address

New Patient registration and new Staff walk-in registration require a complete Philippine address selected from the pinned PSA-based PSGC 2026-Q2 dataset. The server validates the hierarchy and stores canonical region, province (when applicable), city/municipality, barangay, and address-line values. Existing legacy text addresses remain readable. Patients may view and update their own address; Staff can collect and view walk-in addresses but has no edit API. Doctors receive only the authorized Patient city/municipality; Admin projections exclude address fields. Successful Patient address updates create a privacy-safe `PATIENT_ADDRESS_UPDATED` audit event.

# v3.0.2 Centralized Password Policy

# v3.0.3 Staff Portal Invitations

Staff have a dedicated `/staff/portal-invitations` page for walk-in Patient portal access. It provides server-side search, status filtering, pagination, summary counts, Manila-local timestamps, masked email addresses, and Staff Patient Details links. Supported states are Not Sent, Sent, Claimed, Expired, Failed, and Unknown; legacy rows without delivery metadata remain readable as Unknown.

The Staff-only API is `GET /api/staff/portal-invitations` plus `POST /api/staff/portal-invitations/:patientId/action` with `send`, `resend`, or `retry`. Actions require confirmation and reuse the secure token/OTP flow without exposing token material. Delivery acceptance records `sent_at`; provider failure records `failed_at` and invalidates the invitation without rolling back the Patient or appointment. No migration, production-data change, deployment, or permission expansion was introduced.

# v3.0.4 Appointment Workflow and Status Clarification

Patient booking reserves the selected slot immediately and presents the appointment as **Scheduled**. No manual Staff approval is required. The existing persisted values remain `pending`, `confirmed`, `completed`, `cancelled`, and `no_show`; presentation maps pending or unchecked confirmed appointments to Scheduled, confirmed appointments with a valid check-in timestamp to Checked In, and terminal values to Completed, Cancelled, or No Show. Terminal status always takes precedence over an old check-in timestamp.

Staff continues to use **Confirm Arrival** for the physical arrival operation. That existing operation records the server check-in timestamp and makes the appointment eligible for the existing Doctor queue and priority rules. Scheduled, unchecked appointments never enter the active queue. Doctor completion still requires the authorized checked-in appointment and its Medical Record. Cancellation, rescheduling, no-show, follow-up, unavailability, notification, and SMS behavior continue to use the existing internal statuses and transition rules. No database migration or new persisted status was introduced.

New and replaced passwords must contain at least 12 Unicode characters, one uppercase letter, one lowercase letter, one number, and one non-whitespace special character. Passwords are limited to 72 UTF-8 bytes to match bcrypt's effective input limit; they are never trimmed or silently truncated. The backend validator is authoritative for Patient registration, password reset, walk-in portal claims, and Admin Doctor/Staff creation and password replacement. Existing password hashes remain valid for login and are not forced through the new creation policy. Public password forms provide live, accessible requirement feedback. No schema or hashing-architecture change was introduced.
# v3.0.5 conditional account approval

### v3.0.5 final verification and closure

The Staff Doctors browser regression was a test synchronization defect, not a directory or authorization defect. The focused journey waits for the rendered Doctor count and passed three consecutive isolated runs. Conditional approval concurrency is covered by six HTTP integration scenarios in `server/test/accountApprovalConcurrency.test.js` against `arion_health_e2e` with mocked email delivery and two application instances. The scenarios cover duplicate name+DOB and phone+DOB registrations, legitimate name-only and phone-only sharing, duplicate email creation, same-account OTP races, and potentially duplicate-account verification.

Protection uses the registration transaction, the unique `AuthAccount.email` index, atomic one-time verification challenge consumption, and post-verification duplicate re-evaluation followed by a pending-only approval update. Duplicate identity signals are not unique database keys, so separate Patients remain distinct and can be manually reviewed. No migration or lock collection was introduced. The local test does not replace independent multi-process production load testing.

Final regression totals are 730 backend passed, 237 frontend passed, and 116 Playwright passed, with zero failures, skips, retries, or flaky tests. The production build succeeded, both dependency audits reported zero vulnerabilities, and `git diff --check` passed. Mobile approval evidence is in `artifacts/v3.0.5-screenshots/`; only `arion_health_e2e` was used.

Manual UAT remains required before v3.0.6 for actual email/SMS providers, chatbot behavior, responsive layouts, Admin MFA, role boundaries, walk-in invitation/claim, appointment/queue transitions, and privacy boundaries for records, prescriptions, and certificates.

### v3.0.6 Phase 1 manual-UAT environment

Manual UAT uses the separate `arion_health_uat` database. It is not an E2E database, is never reset by the Playwright runner or application startup, and must not overlap `arion_health_preview` or `arion_health_production`. `.env.uat.example` and `server/.env.uat.example` document the local profile; UAT keeps fake email delivery, disabled SMS scheduling, and disabled external AI. `server/scripts/seedManualUat.js` is guarded by the exact UAT database name, uses the centralized password policy, and seeds synthetic Admin, Staff, Doctor, Patient, Doctor availability, and published-slot data without printing credentials. Owner approval is required for any destructive UAT reset.

The owner starts the backend with `cd server; node --env-file=.env.uat.local src/server.js` and the frontend with `npm run dev -- --mode uat --port 5173 --strictPort`. The Admin completes normal TOTP enrollment on first login. Real Resend/UniSMS delivery is not enabled in Phase 1; provider testing belongs to a separately approved UAT step. Phase 1 prepares the environment only and does not claim that owner-led manual workflows have passed.

UAT messages use the fake provider and may be inspected only through the development-only `GET /api/e2e/email-capture/latest?recipient=<synthetic-email>&type=<type>` route with the ignored `x-e2e-capture-key` value from `server/.env.uat.local`. Supported message types are registration verification, password reset, portal invitation/claim verification, appointment rescheduling, and appointment-needs-reschedule. The route requires `NODE_ENV=development`, `EMAIL_PROVIDER=fake`, and `UAT_EMAIL_CAPTURE_KEY`; Preview and Production never mount it. It returns only matching synthetic code/link metadata and does not expose secrets or unrelated messages.

Phase 1 local verification seeded `arion_health_uat` with the documented synthetic roles and schedules, confirmed HTTP 200 health/public responses, verified Staff/Doctor/Patient logins, confirmed the Admin first-login response is `MFA_SETUP_REQUIRED`, and captured a password-reset message without sending real email or SMS.

Potential duplicate online registrations remain usable for login, profile, records, security, and logout but cannot create appointments until an MFA-authenticated Admin approves them. The booking service is authoritative and returns `ACCOUNT_APPROVAL_REQUIRED`; no slot, reminder, or booking notification is created on rejection. Admin review exposes only bounded identity fields and never merges Patient records. Legacy Patients without approval metadata remain approved, while every new registration initializes approval explicitly. Secure OTP-based walk-in claims preserve the existing Patient and explicitly set it approved.
