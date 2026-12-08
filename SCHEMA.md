# Arion Health Portal - Revised Database Schema

## v3.0.6 schema and compatibility note

The current Mongoose model set preserves nullable Patient portal links for walk-ins, optional approval metadata for legacy Patients, immutable invitation history, appointment ownership, clinical-record ownership, and additive availability, notification, audit, PWD, and private-file relationships. No destructive migration is required for the frozen local baseline. Production index verification and backup/rollback planning remain release activities.

## v1.2.9 Patient identity safeguards

Nullable `Patient.portal_email` now has a unique partial index for string values. It protects pre-claim invitation identities from concurrent duplicate attachment while allowing any number of Patients with no email. `AuthAccount.email` remains independently unique. Duplicate review uses canonical `Patient.contact_number`, normalized `portal_email`/AuthAccount email, and normalized full name plus DOB; it creates no merge table and never changes an existing relationship. Invitation replacement is transactional so concurrent resend/claim operations fail closed or leave one current invitation.

## v1.2.8 schema addition

`portal_invitations` stores an immutable `patient_id`, normalized `email`, unique protected `token_hash`, expiry/consumption/invalidation timestamps, protected OTP code/session hashes with expiry and attempts, and a protected short-lived claim-session hash. Patient adds nullable `portal_email` and `portal_invitation_expires_at`; neither field creates credentials. Successful claim creates one UserProfile/AuthAccount and links the existing Patient in the same transaction.

This is the approved logical schema for the Arion Health Portal MVP. Relational type examples remain useful as a reference, while the selected MEN backend implements the same entities with Mongoose documents, generated `_id` ObjectIds, ObjectId references, and `created_at`/`updated_at` timestamps. The implementation must preserve the approved data, relationships, constraints, and access rules.

Main revisions:
- UUID primary keys
- A dedicated authentication system handles credentials and sessions
- `Appointment` replaces `Schedule`
- `MedicalRecord` replaces generic `Records`
- Doctor availability is normalized
- Prescriptions use their own table
- Appointment date/time uses timestamps
- Queue/check-in support is included
- Created/updated timestamps are included

### MongoDB/Mongoose mapping

- Each model uses MongoDB `_id` as its `id`; relationship fields use ObjectId references.
- Mongoose timestamps map to `created_at` and `updated_at`.
- `Doctor.user_profile_id` and `Staff.user_profile_id` are required unique links. `Patient.user_profile_id` is a nullable unique link so multiple walk-ins can remain unlinked.
- No hard-delete cascade middleware is used. Account deactivation preserves every historical reference.

---

# 1. Authentication and User Profiles

Authentication credentials, account-verification state, Patient password-recovery state, and Admin MFA state are owned by backend authentication models. Email, `password_hash`, verification state, session version, and MFA secrets are authentication data and are not fields in the approved UserProfile structure. Milestone 1.26 enforces email verification for newly self-registered Patients; Milestone 1.27 adds Patient-only self-service password recovery.

Passwords, including password hashes, must not be stored in UserProfile, Patient, Doctor, or Staff. UserProfile stores application identity, role, common contact information, and account status, not authentication credentials. Doctor and Staff must not contain username-based authentication fields.

Portal accounts have one AuthAccount linked one-to-one with one UserProfile. Patient records are independent and only link to a UserProfile when the patient has a portal account. Doctor and Staff link through their required unique `user_profile_id` references.

Admin is represented by `UserProfile.role = admin`; there is no separate Admin entity.

### Authentication and provisioning boundary

- `/login` is shared by Patient, Doctor, Staff, and Admin. Real authentication uses credentials managed by the selected authentication system and never requires manual role selection.
- `/register` is Patient self-registration only. Public registration must force the trusted application role to `patient`; it must not accept a client-selected role or permit self-registration as Doctor, Staff, or Admin.
- Admin provisions Doctor and Staff accounts. The Admin account is provisioned separately. Patients cannot promote their own role.
- AuthAccount links to UserProfile through required unique `user_profile_id`. The trusted UserProfile supplies application role and status.
- The current mock role selector and “Exit mock preview” controls are temporary and must be removed during real authentication implementation.

## AuthAccount

| Field | Type | Notes |
|---|---|---|
| id | identifier, PK | MongoDB `_id` |
| user_profile_id | identifier, FK, unique | Required reference to `UserProfile.id`; one credential account per profile |
| email | text, unique | Required; normalized to lowercase |
| password_hash | text | Required bcrypt hash; excluded from normal query/API output |
| email_verification_required | boolean | Defaults false for existing/legacy accounts; explicitly true for new public Patient registrations until successful OTP verification |
| email_verified_at | timestamp, nullable | Server-owned verification completion time; set only after successful Patient registration OTP verification |
| auth_session_version | integer | Defaults to zero; incremented after a successful password reset so previously issued authenticated JWTs are rejected |
| mfa_enabled | boolean | Defaults false; mandatory before an Admin receives full portal access |
| mfa_secret_encrypted | text, nullable | Authenticated-encryption ciphertext for the enrolled TOTP secret; excluded from normal queries and all APIs |
| mfa_pending_secret_encrypted | text, nullable | Temporary encrypted TOTP secret used only during Admin enrollment |
| mfa_enrolled_at | timestamp, nullable | Set when initial Admin TOTP verification succeeds |
| mfa_challenge_hash | text, nullable | Server-only hash of the current short-lived pre-authentication challenge |
| mfa_challenge_expires_at | timestamp, nullable | Expiration for the current pre-authentication challenge |
| created_at | timestamp | Managed by Mongoose timestamps |
| updated_at | timestamp | Managed by Mongoose timestamps |

Plaintext passwords are never persisted. The current implementation hashes with bcryptjs using work factor 12. A successful non-Admin login produces a server-signed JWT in the HttpOnly `arion_auth` cookie with `SameSite=Lax`, an eight-hour expiration, and `Secure` in production. The signing secret comes from `AUTH_SECRET` and is never returned or logged.

Admin accounts require TOTP MFA. Valid Admin credentials create only a separate HttpOnly `arion_mfa_challenge` cookie with a ten-minute lifetime; that challenge cannot authorize protected routes. A first-time Admin must enroll through `/api/auth/mfa/setup` and `/api/auth/mfa/verify-setup`; an enrolled Admin verifies through `/api/auth/mfa/verify`. Only successful TOTP verification consumes the challenge and issues `arion_auth`. Challenges are server-verifiable, stored only as hashes, expire, and cannot be replayed after success.

TOTP secrets are generated and verified by the maintained `otplib` library. Enrolled and pending secrets use AES-256-GCM authenticated encryption with a separately configured `MFA_ENCRYPTION_KEY`; plaintext secrets are returned only during the enrollment response and are never stored or logged. Verification accepts a six-digit code with one 30-second clock-skew step and is limited to five failed attempts per ten minutes. Recovery codes and self-service MFA reset are deferred; loss of the authenticator requires a controlled offline operator recovery process.

Public Patient registration creates AuthAccount, UserProfile with role `patient`, and linked Patient records in one MongoDB transaction. New registrations set `email_verification_required = true`, create a verification challenge, deliver a six-digit OTP through the trusted email service, and issue no authenticated session. A request body cannot assign Doctor, Staff, or Admin. If an unlinked walk-in candidate already has the same contact number and date of birth, registration stops for later verified account-linking review instead of automatically matching by name or creating a silent duplicate.

## EmailVerificationChallenge

The `email_verification_challenges` collection supports Patient registration verification. The browser receives only a random opaque token in the HttpOnly `arion_email_verification` cookie; account IDs, challenge IDs, OTP hashes, and full email addresses are not returned to frontend code.

| Field | Type | Notes |
|---|---|---|
| id | identifier, PK | MongoDB `_id` |
| account_id | identifier, FK | Required immutable AuthAccount reference |
| purpose | enum | `registration_verification` |
| session_hash | string, select-false | Unique HMAC hash of the temporary opaque browser verification token; plaintext token is cookie-only and never persisted |
| code_hash | text | Required keyed HMAC-SHA-256 digest; excluded from normal queries; plaintext OTP is never persisted |
| expires_at | timestamp | Ten minutes after creation |
| attempt_count | integer | Starts at zero |
| max_attempts | integer | Five attempts per challenge |
| resend_count | integer | Increments when a replacement registration code is issued |
| last_sent_at | timestamp, nullable | Trusted server time for the most recent delivery attempt |
| consumed_at | timestamp, nullable | Set once after successful verification |
| invalidated_at | timestamp, nullable | Set when a newer replacement challenge invalidates this challenge |
| created_at / updated_at | timestamp | Managed by Mongoose |

Indexes support `(account_id, purpose, created_at DESC)` history and `expires_at` lookup. Expiration is enforced logically; no TTL deletion is configured so tests and later audit policy are not complicated. A code is exactly six numeric digits generated with cryptographic randomness, including possible leading zeroes. The digest uses the separate `ACCOUNT_TOKEN_HMAC_SECRET`, never `AUTH_SECRET`, `MFA_ENCRYPTION_KEY`, or database credentials.

## PasswordResetToken

The `password_reset_tokens` collection supports Patient-only password recovery. Raw email-link and browser-session tokens are never persisted.

| Field | Type | Notes |
|---|---|---|
| id | identifier, PK | MongoDB `_id` |
| account_id | identifier, FK | Required immutable AuthAccount reference |
| token_hash | text, unique | Keyed HMAC-SHA-256 digest of a 32-byte URL-safe random token; excluded from normal queries |
| expires_at | timestamp | Thirty minutes after creation |
| consumed_at | timestamp, nullable | Set when the raw email-link token is exchanged for a temporary reset session |
| invalidated_at | timestamp, nullable | Set when a newer token replaces outstanding tokens for the account |
| session_hash | text, nullable, unique, select-false | HMAC hash of the exchanged opaque browser reset token; omitted until exchange |
| session_expires_at | timestamp, nullable | Fifteen minutes after successful link exchange |
| session_consumed_at | timestamp, nullable | Set atomically when the password update succeeds |
| created_at / updated_at | timestamp | Managed by Mongoose |

Indexes support unique raw-token hash lookup, sparse unique reset-session hash lookup, `(account_id, created_at DESC)` history, and expiry lookup. Plaintext reset tokens, reset-session tokens, and complete reset links are never stored or logged. Expiration and consumption are logical, with no TTL deletion. Forgot-password responses remain identical whether an eligible account exists, and only active Patient accounts receive delivery. Successful completion increments `AuthAccount.auth_session_version`, preserves verification state, and invalidates other outstanding reset records for the account.

## UserProfile

| Field | Type | Notes |
|---|---|---|
| id | identifier, PK | MongoDB `_id`; referenced by AuthAccount and role-specific profiles |
| display_name | text | User's full/display name |
| role | enum | `patient`, `doctor`, `staff`, `admin` |
| contact_number | text | Common contact number for the account holder |
| status | enum | `active`, `inactive` only |
| created_at | timestamptz | Defaults to `now()` |
| updated_at | timestamptz | Updated when profile changes |

`display_name` and `contact_number` belong in UserProfile for account holders. `Patient.full_name` and `Patient.contact_number` remain in Patient so walk-ins can exist without a UserProfile. Account contact information does not replace Patient contact information.

Patient-facing and Staff walk-in mobile numbers are stored canonically as exactly 11 digits matching `^09\d{9}$`. Formatting spaces may be removed at the request boundary; punctuation, letters, other prefixes, and `+63` are not accepted.

### Account lifecycle

- Use `UserProfile.status = inactive` to deactivate account access instead of hard-deleting an account. Inactive accounts must not be allowed to log in; application access must respect this status.
- Admin can deactivate and reactivate Doctor accounts, Staff accounts, and Patient portal access. Reactivation sets the existing account's status to `active`.
- Deactivation preserves UserProfile and the related Patient, Doctor, and Staff records. It must not delete Appointment, MedicalRecord, Prescription, or MedicalCertificate history or their existing relationships.
- Admin must not delete historical clinical data. Account lifecycle actions must not cascade-delete related records.
- Reactivating or relinking a returning Patient's account access must preserve the existing `Patient.id`. After identity verification, reuse the existing Patient and link account access through `user_profile_id` when needed; do not create a second medical-history identity.
- These are requirements for backend implementation; the current frontend mock does not enforce the production account lifecycle.

### Protected access and post-login navigation

After successful authentication, active accounts navigate by role: Patient to `/patient/dashboard`, Doctor to `/doctor/dashboard`, Staff to `/staff/dashboard`, and Admin to `/admin/dashboard`. This redirect is navigation only.

Every protected request and route must independently require:

1. an authenticated user;
2. `UserProfile.status = active`; and
3. the role permitted for the requested route group.

`/patient/*`, `/doctor/*`, `/staff/*`, and `/admin/*` are restricted to their matching roles. Unauthenticated users are redirected to `/login`; authenticated users with the wrong role are sent to `/unauthorized` or denied. Inactive accounts receive no normal portal access.

Frontend guards must be combined with future backend authorization and database access controls. Supabase RLS may provide part of those controls when Supabase is selected. UI visibility and redirect logic alone do not protect data. Authentication establishes identity; authorization limits allowed actions and records.

---

## Patient

| Field | Type | Notes |
|---|---|---|
| id | uuid, PK | Defaults to `gen_random_uuid()`; independent of the account UUID |
| user_profile_id | uuid, FK, nullable, unique | References `UserProfile.id`; null for guest/walk-in patients |
| full_name | text | Patient's full name, stored independently of any portal account |
| dob | date | Used to determine senior status |
| sex | text | Project-defined value |
| contact_number | text | Patient contact number |
| address | text, nullable | Optional patient address |
| emergency_contact_name | text, nullable | Optional emergency contact name |
| emergency_contact_number | text, nullable | Optional emergency contact number |
| emergency_contact_relationship | text, nullable | Optional emergency contact relationship to the patient |
| allergies | text[] | Optional; defaults to empty array |
| is_pwd | boolean | Self-reported PWD status; default false |

A Patient can exist without a UserProfile or authentication account. Staff can register a guest/walk-in patient with `user_profile_id = null`.

`full_name` belongs to Patient so a walk-in's name does not depend on a UserProfile. `contact_number`, optional `address`, and the three optional emergency contact fields also belong to Patient. The separate emergency contact fields replace the former single `emergency_contact` field.

`Patient.contact_number` is required and uses the canonical Philippine mobile format above. `emergency_contact_number` remains nullable; any non-null value must use the same format.

For a registered patient, `user_profile_id` links to a UserProfile with the `patient` role. Each Patient has at most one linked UserProfile, and each UserProfile can link to at most one Patient. Multiple guest patients can have a null `user_profile_id`.

If a returning walk-in later receives a portal account, an authorized process can verify the patient's identity and set the existing `Patient.user_profile_id` to the new patient-role `UserProfile.id`. Do not create a replacement Patient or change `Patient.id`. Existing Appointment, MedicalRecord, and MedicalCertificate relationships continue to reference the same Patient through `patient_id`.

### Derived values

Senior status must be calculated from `dob`; do not add a stored `is_senior` field or allow manual selection. `is_pwd` remains stored in Patient.

---

## Doctor

| Field | Type | Notes |
|---|---|---|
| id | identifier, PK | MongoDB `_id` |
| user_profile_id | identifier, FK, unique | Required reference to `UserProfile.id` |
| specialty | text | Doctor specialty |
| license_number | text | Doctor license number; later displayed on issued medical certificates |
| ptr_number | text | Doctor PTR number; later displayed on issued medical certificates |
| signature_path | text | Reference to the doctor's securely stored signature image; not image binary |

Doctor contains only the fields above. `display_name`, `contact_number`, and account `status` come from the linked UserProfile through `Doctor.user_profile_id`; do not duplicate them in Doctor. Doctor has no password or username fields.

The signature image must be stored in protected object/file storage. Supabase Storage is one option when that provider is selected. `signature_path` stores only its reference; the actual image binary must not be stored in Doctor.

Active Staff manages availability for active Doctors through Staff-only scheduling APIs. Doctors view their own schedule read-only through `/doctor/schedule`. Saved medical records and issued medical certificates remain read-only; these profile fields do not authorize editing historical clinical documents.

---

## Staff

| Field | Type | Notes |
|---|---|---|
| id | identifier, PK | MongoDB `_id` |
| user_profile_id | identifier, FK, unique | Required reference to `UserProfile.id` |

Authentication remains outside the Staff model. Staff has no username or authentication fields. Shared display name, contact number, role, and account status belong in UserProfile.

---

# 2. Scheduling

## DoctorAvailability

Represents the doctor's regular recurring weekly working schedule, managed by active Staff. A doctor may have multiple availability ranges for the same `day_of_week`. For example, 09:00-12:00 and 13:00-17:00 leaves a recurring lunch break between the ranges. This is the preferred representation for a regular lunch break or other recurring break and does not require DoctorBlockedTime. These example ranges are illustrative DoctorAvailability values, not fixed clinic operating hours.

| Field | Type | Notes |
|---|---|---|
| id | uuid, PK | Defaults to `gen_random_uuid()` |
| doctor_id | uuid, FK | References `Doctor.id` |
| day_of_week | smallint | Day number such as 0-6 |
| start_time | time | Start of available period |
| end_time | time | End of available period |
| is_active | boolean | Allows the availability slot to be disabled |

Example:

```text
Doctor: Dr. Maria Santos
Monday
08:00 - 12:00

Monday
13:00 - 16:00
```

---

## DoctorPublishedAvailability

Represents a date-specific time range the Doctor has actually published for patient booking. It is separate from the recurring weekly DoctorAvailability template.

| Field | Type | Notes |
|---|---|---|
| id | identifier, PK | MongoDB `_id` |
| doctor_id | identifier, FK | References `Doctor.id` |
| availability_date | date | First published calendar date; the only date when `repeat_weekly` is false |
| repeat_weekly | boolean | When true, applies on the same weekday until Staff stops the series |
| excluded_dates | date[] | Weekly occurrence dates removed without stopping the series |
| date_overrides | object[] | Per-date `availability_date`, `start_time`, and `end_time` overrides for weekly occurrences |
| start_time | time | Start of the published range |
| end_time | time | End of the published range; must be later than `start_time` |
| created_at | timestamp | Managed by Mongoose timestamps |
| updated_at | timestamp | Managed by Mongoose timestamps |

Staff may publish multiple non-overlapping ranges for one date. A publication may apply once or repeat weekly. Weekly removed dates and one-date time changes are stored on the publication so later weeks remain intact. The 30-day first-publication horizon and clinic-hours boundary are service rules; the 14-day Patient booking window is a separate service rule.

---

## DoctorBlockedTime

Represents one-time or temporary exceptions to the regular schedule. A block can cover a whole day or part of a day, such as leave, a meeting, a conference, clinic closure, an emergency absence, a personal break, a temporary lunch-time change, or another one-time unavailable period.

| Field | Type | Notes |
|---|---|---|
| id | uuid, PK | Defaults to `gen_random_uuid()` |
| doctor_id | uuid, FK | References `Doctor.id` |
| start_at | timestamptz | Start of the blocked interval |
| end_at | timestamptz | End of the blocked interval |
| reason | text | Reason for the one-time unavailability |

---

### Scheduling and publication rules

- Appointment slots are fixed at 30 minutes.
- Staff manages recurring availability, published availability, and blocked time for active Doctors. Doctor schedule views are read-only.
- A doctor may publish multiple DoctorAvailability ranges for the same day. Gaps between ranges represent regular recurring breaks.
- Staff may publish one date or begin a weekly publication up to 30 days ahead. Weekly publication continues on the same weekday until Staff stops it. Patients see only effective published times after removed dates and one-date overrides are applied; Working Hours alone are never bookable.
- Exact clinic operating hours are TBD and must be configurable. Do not hardcode clinic-hour values. Once configured, DoctorAvailability and every bookable 30-minute slot must remain within those hours.
- DoctorBlockedTime overrides regular DoctorAvailability. Any slot overlapping blocked time is unavailable, including when only part of a day is blocked.
- Already-booked slots are unavailable for new booking. The same doctor must not have two active appointments in the same time slot or overlapping appointment intervals. Different doctors may have appointments at the same time.

Bookable slot logic: Published DoctorAvailability within the patient's next 14 days and configured clinic operating hours - DoctorBlockedTime - already-booked appointment slots = available 30-minute patient booking slots.

### Unresolved implementation details

The approved DoctorAvailability fields describe weekly recurrence and do not record specific published dates. `is_active` enables/disables a weekly period; it must not be treated as proof that all dates in the next 30 days were published. Date-specific publication is stored in DoctorPublishedAvailability.

Clinic operating-hour values remain intentionally TBD. The backend exposes optional `CLINIC_OPEN_TIME` and `CLINIC_CLOSE_TIME` configuration values; both must be configured together as ordered 30-minute `HH:MM` values. When absent, no invented clinic-hours restriction is applied. No Clinic entity is introduced.

The approved patient booking window is up to 14 days ahead. The doctor publication limit remains 30 days and must not be used as the patient booking limit.

Appointment `created_by` is a nullable reference to `UserProfile.id`. It stores the authenticated account that originally created the Appointment. Patient self-booking uses the authenticated Patient UserProfile ID, and the future Staff walk-in API must use the authenticated Staff UserProfile ID. Imported, system-generated, or legacy records may use null when no authenticated creator exists. Account deactivation preserves the reference and Appointment history.

Backend scheduling uses `CLINIC_TIME_ZONE`, with `Asia/Manila` as the current centralized development default. DoctorPublishedAvailability `availability_date` is a date-only calendar value normalized to UTC midnight for storage; its `start_time` and `end_time` are interpreted in the configured clinic timezone. Appointment and DoctorBlockedTime fields remain absolute timestamps. Patient slot generation and booking must use the same conversion boundary.

### Patient appointment booking rules

Patient booking is limited to up to 14 days ahead. Doctor publication remains up to 30 days ahead; doctors need not publish all 30 days. Publication beyond the patient window does not make those dates bookable by patients yet.

A patient slot is bookable only when all conditions hold:

1. The date is within the next 14 days.
2. The selected doctor has actually published availability for that date/time.
3. The full 30-minute slot falls within that published availability and, once defined, the configured clinic operating hours.
4. The slot does not overlap DoctorBlockedTime.
5. No other active appointment occupies that doctor's slot.

The same doctor must not have two active appointments in the same 30-minute slot. Different doctors may have appointments at the same time.

The backend exposes only explicitly published slots within the Patient's 14-day horizon. It subtracts DoctorBlockedTime and appointments with `pending`, `confirmed`, or `completed` status. A new block overlapping one of those active appointments is rejected; schedule changes do not delete, move, or cancel existing Appointments.

### Fixed MVP visit types

- General Consultation
- Follow-up
- Check-up

These are the only approved fixed MVP visit types. Appointment stores them in `visit_type` with canonical values `general_consultation`, `follow_up`, and `check_up`. Do not create a Service or Department table, and do not conflate visit type with the separate reason for visit. Patient self-booking uses the approved reason labels; `Other concern` is stored as `Other concern: [trimmed text]`. Staff walk-in reason entry remains free text.

### Normal walk-in appointment flow

Staff selects an existing Patient or registers a new walk-in Patient, creates a same-day Appointment, and checks the patient in. The patient enters the queue and the doctor consults through the normal appointment flow. MedicalRecord normally links to that Appointment through appointment_id. A portal account is not required. Nullable appointment_id remains for exceptional/manual records, not the normal walk-in flow.


---

## Appointment

Replaces the previous `Schedule` entity.

| Field | Type | Notes |
|---|---|---|
| id | uuid, PK | Defaults to `gen_random_uuid()` |
| patient_id | uuid, FK | References `Patient.id` |
| doctor_id | uuid, FK | References `Doctor.id` |
| appointment_at | timestamptz | Scheduled appointment date/time |
| check_in_at | timestamptz, nullable | Actual patient check-in time |
| status | enum | `pending`, `confirmed`, `completed`, `cancelled`, `no_show` |
| visit_type | enum | `general_consultation`, `follow_up`, `check_up` |
| reason | text | Reason for visit |
| priority | enum | `normal`, `urgent` |
| created_by | identifier, FK, nullable | References `UserProfile.id`; authenticated creator account, or null only for imported/system/legacy records without a known creator |
| requires_reschedule_due_to_doctor_unavailability | boolean | Explicit unresolved operational flag; defaults to false and does not replace `status` |
| doctor_unavailability_block_ids | ObjectId[] | DoctorBlockedTime references currently causing the unresolved flag |
| doctor_unavailability_flagged_at | timestamptz, nullable | Server timestamp for the latest affected-state detection |
| created_at | timestamptz | Defaults to `now()` |
| updated_at | timestamptz | Updated when changed |

Mongoose declares a partial unique index on `(doctor_id, appointment_at)` for `pending`, `confirmed`, and `completed` appointments. `cancelled` and `no_show` appointments do not reserve the slot. This enforces one blocking appointment per Doctor per exact 30-minute slot while allowing different Doctors to use the same time.

Doctor appointment-history reads use the supporting compound index `(doctor_id, status, appointment_at descending, _id descending)`. It changes no Appointment field or relationship. The query remains session-owned, terminal-status-only, past-only, newest-first, and fixed at 10 results per page.

Staff appointment-history reads use the supporting compound index `(status, appointment_at descending, _id descending, doctor_id)`. This supports the default clinic-wide terminal history and stable newest-first pagination while retaining optional Doctor filtering. It changes no Appointment field or relationship. The endpoint remains Staff-only, past-only, terminal-status-only, and fixed at 10 results per page.

`patient_id` identifies the Patient receiving care. `doctor_id` identifies the Doctor assigned to the consultation. `created_by` independently identifies the UserProfile account that created the Appointment. Store only the UserProfile reference, never copied names, roles, emails, or credentials. `created_by` is not cleared when that account becomes inactive, and no account lifecycle action may cascade-delete the Appointment.

### Consultation completion rules

- Only the Doctor referenced by `Appointment.doctor_id` may change an eligible consultation to `completed`.
- In the normal scheduled and walk-in flow, a linked saved MedicalRecord is required before Doctor completion.
- Patient cancellation is allowed only for a future `pending` or `confirmed` Appointment that has not been checked in and has no linked MedicalRecord.
- Patient rescheduling retains the same Appointment and changes only `appointment_at`; it is limited to Patient-created `pending` or unchecked `confirmed` Appointments with no MedicalRecord and an original start at least 60 minutes away. The Doctor, Patient, visit type, reason, priority, and creator remain unchanged, while status resets to `pending`. The replacement must satisfy the existing 14-day Patient booking and availability rules. No reschedule field or history entity is stored.
- `cancelled`, `no_show`, and already `completed` Appointments cannot transition to `completed`.
- Staff may confirm or cancel eligible Appointments and explicitly mark eligible unattended Appointments `no_show` only at or after the scheduled start plus five minutes, using trusted server time. No-show is never automatic, and Staff may not set `completed`.
- `Appointment.status` is the single shared status read by Doctor, Staff, and Patient views. Do not add role-specific completion fields.
- A completed Appointment is no longer part of the active waiting queue. Queue priority and check-in ordering remain unchanged.

### Doctor-unavailability rescheduling rules (v1.2.12)

- A Staff-created `DoctorBlockedTime` flags overlapping `pending` and `confirmed` Appointments without changing their normal status or schedule. Terminal Appointments are excluded.
- The block-reference array supports overlapping time-off records. Removing one block clears only that reference; the flag clears only when no related block remains or a replacement is confirmed.
- Patient or Staff confirmation clears the flag fields while atomically changing the existing Appointment's `appointment_at`. The final write requires the expected original instant, active and unchecked state, and authoritative availability.
- The compound index `(doctor_id, requires_reschedule_due_to_doctor_unavailability, appointment_at)` supports the Staff affected list.
- `source_medical_record_id`, visit context, creator, Patient, Doctor, priority, and the immutable Medical Record recommendation are not changed by this workflow.

### Queue priority

Queue ordering for checked-in patients follows these three tiers:

1. Urgent
2. Senior / PWD
3. Normal

- Senior and PWD share one priority tier. A patient who is both Senior and PWD remains in that single tier and receives no additional or duplicate priority.
- Senior status is derived from `Patient.dob`; do not add or store an `is_senior` field and do not allow manual senior assignment.
- PWD status comes from `Patient.is_pwd`.
- Pregnancy does not have a separate queue priority or status. A case that qualifies as urgent under clinic policy uses the existing Appointment `priority = urgent`; otherwise it follows the Senior/PWD or Normal rules.
- Appointment priority values remain only `normal` and `urgent`. Senior/PWD is a derived queue tier, not another Appointment priority value.
- Staff may set `urgent` only after Confirm Arrival, when the Appointment is confirmed and `check_in_at` is non-null. An approved urgency reason is required. Returning `urgent` to `normal` requires a correction reason.
- Priority state and its audit event are persisted in one MongoDB transaction. Existing Appointments without priority audit events remain valid historical data.

Within the same priority tier:

1. Order by `check_in_at`; earlier check-in goes first.
2. If `check_in_at` is unavailable where a fallback is required, use `appointment_at` consistently.

Do not order the queue by Appointment `created_at`.

### Check-in rules

- Confirm Arrival is allowed only for an eligible current-clinic-day Appointment. `pending` and `confirmed` may be eligible; `cancelled`, `completed`, and `no_show` are not eligible.
- Confirm Arrival uses one conditional database update to set `Appointment.status = confirmed` and `Appointment.check_in_at` from server time, after which the patient enters the waiting queue.
- Prevent duplicate arrival confirmation: Confirm Arrival requires `check_in_at` to be null and must not replace an existing check-in timestamp.
- Walk-ins follow the same rules. Staff first selects or registers the Patient, creates the same-day Appointment, and then checks the patient in. Queue placement uses Urgent -> Senior/PWD -> Normal and the same within-tier timestamp ordering.
- These rules introduce no additional queue fields or priority values.
- The backend creates Staff walk-in Appointments directly as `confirmed`, records the authenticated Staff UserProfile in `created_by`, and sets `check_in_at` only through the same Staff Confirm Arrival transition using server time.
- Active queue queries include only current-clinic-day Appointments with `status = confirmed` and non-null `check_in_at`. Doctor completion and Staff no-show transitions preserve the Appointment while removing it from active queue results.

## AppointmentPriorityAudit

Append-only operational history for Staff priority changes. It does not replace or reuse `Appointment.reason`.

| Field | Type | Notes |
|---|---|---|
| id | identifier, PK | Audit event identity |
| appointment_id | identifier, FK | References `Appointment.id`; immutable |
| previous_priority | enum | `normal` or `urgent`; immutable |
| new_priority | enum | `normal` or `urgent`; immutable |
| urgency_reason | enum, nullable | One approved urgency reason when `new_priority = urgent` |
| explanation | text, nullable | Trimmed, maximum 200 characters; only for `Other urgent concern` |
| correction_reason | text, nullable | Trimmed, maximum 200 characters; required when returning to Normal |
| staff_actor_user_profile_id | identifier, FK | Authenticated Staff UserProfile derived server-side; immutable |
| created_at | timestamptz | Server-generated event time; no `updated_at` |

Approved urgency reasons are exactly: `Sudden worsening of condition`, `Severe pain or discomfort`, `Breathing difficulty or respiratory concern`, `Dizziness, weakness, or risk of fainting`, `Active bleeding or recent injury`, `Doctor-directed priority`, and `Other urgent concern`.

Indexes support `(appointment_id, created_at)` history reads and `(staff_actor_user_profile_id, created_at)` operational audit lookup. Application routes provide no update or delete operation for audit events. Staff may read relevant operational history. A Doctor may read history only for an Appointment assigned to that Doctor. Patient and Admin have no priority-history route.

---

# 3. Medical Records

## MedicalRecord

Replaces the previous generic `Records` entity.

| Field | Type | Notes |
|---|---|---|
| id | uuid, PK | Defaults to `gen_random_uuid()` |
| patient_id | uuid, FK | References `Patient.id` |
| doctor_id | uuid, FK | References `Doctor.id` |
| appointment_id | uuid, FK, nullable | References `Appointment.id`; normally linked for scheduled and walk-in consultations; nullable for exceptional/manual records |
| encounter_at | timestamptz | Consultation/record date and time |
| diagnosis | text | Clinical diagnosis |
| notes | text, nullable | Doctor's notes |
| follow_up | text, nullable | Follow-up recommendation |
| created_at | timestamptz | Defaults to `now()` |
| updated_at | timestamptz | Updated when changed |

Normal scheduled and walk-in consultations link MedicalRecord to their Appointment. Walk-ins use a same-day appointment. A MedicalRecord may have `appointment_id = null` only for exceptional/manual records outside the normal appointment flow.

Mongoose uses a partial unique index on non-null `appointment_id`, enforcing one MedicalRecord for a normal Appointment while allowing multiple exceptional records with a null appointment link.

Once saved, a MedicalRecord is read-only. Doctors may create a record for an eligible consultation that does not already have one and may view permitted saved records, but they may not edit or delete saved records. Staff receives only the limited read-only projection described in the security section, and Admin has no clinical editing permission.

The backend normal-consultation endpoint derives `patient_id` and `doctor_id` from the Appointment and authenticated Doctor and requires a non-null `appointment_id`. Record and Prescription creation uses a MongoDB transaction when supported, with explicit cleanup fallback where transactions are unavailable. No PATCH or DELETE API exists for MedicalRecord or Prescription in the MVP.

---

## Prescription

A medical record can have multiple prescriptions.

| Field | Type | Notes |
|---|---|---|
| id | uuid, PK | Defaults to `gen_random_uuid()` |
| medical_record_id | uuid, FK | References `MedicalRecord.id` |
| medicine | text | Medicine name |
| dosage | text | Dose, strength, frequency |
| instructions | text, nullable | Patient instructions |
| created_at | timestamp | Managed by Mongoose timestamps |
| updated_at | timestamp | Managed by Mongoose timestamps |

Example:

```text
MedicalRecord
├── Paracetamol 500 mg
└── Cetirizine 10 mg
```

---

# 4. Medical Certificates

## MedicalCertificate

| Field | Type | Notes |
|---|---|---|
| id | uuid, PK | Defaults to `gen_random_uuid()` |
| medical_certificate_number | text, unique | Required unique certificate identifier; exact numbering format is not yet finalized |
| patient_id | uuid, FK | References `Patient.id` |
| doctor_id | uuid, FK | References `Doctor.id`; certificate signer |
| medical_record_id | uuid, FK, nullable | References `MedicalRecord.id` |
| date_issued | date | Required certificate issue date |
| purpose | text | Backward-compatible resolved display purpose; legacy free-text certificates remain readable |
| purpose_code | enum, nullable | New certificates use `Sick Leave`, `School Absence`, `Fit to Return`, `Medical Consultation`, `Follow-up Consultation`, `Work Clearance`, `Travel / General Purpose`, or `Other`; null on legacy records |
| custom_purpose | text, nullable | Required, plain text, and at most 100 characters only when `purpose_code` is `Other` |
| diagnosis_summary | text | Doctor-controlled certificate summary, at most 500 characters for new certificates |
| recommendation | text, nullable | Doctor-controlled certificate recommendation, at most 500 characters; nullable for legacy records |
| valid_until | date, nullable | Required for new issuance and on/after the server-generated issue date; nullable only for legacy certificates |
| status | enum | `draft`, `issued` |
| pdf_storage_file_id | ObjectId, nullable, immutable | Private GridFS object in `medical_certificate_files`; null only for legacy certificates |
| pdf_sha256 | text, nullable, immutable | SHA-256 of the frozen PDF artifact; null on legacy certificates |
| pdf_file_size | integer, nullable, immutable | Stored artifact size in bytes |
| pdf_render_version | text, nullable, immutable | Renderer version used at issuance |
| pdf_generated_at | timestamptz, nullable, immutable | Trusted artifact-generation instant |
| created_at | timestamptz | Defaults to `now()` |
| updated_at | timestamptz | Updated when changed |

`medical_certificate_number` must be unique. Its exact numbering format is intentionally deferred. QR and public-verification behavior remain outside the approved MVP.

Patient and Doctor relationships are required and must be preserved. `medical_record_id` remains nullable; when present, it links the certificate to the related MedicalRecord. A single MedicalRecord may produce multiple certificates if necessary.

New issuance resolves the Doctor profile and current private `DoctorSignature` once, generates the final PDF server-side, embeds the signature bytes, and stores the immutable result in the private `medical_certificate_files` GridFS bucket. The MedicalCertificate keeps only the immutable artifact reference, SHA-256, byte size, render version, and generation time. Replacing the Doctor's active signature cannot alter an already issued artifact. No raw signature identifier, file path, or public URL is exposed.

Clinic location is required for certificate display/generation and is treated as simple application/global configuration for the MVP. Do not add a clinic-management entity or duplicate clinic location in MedicalCertificate.

Certificate lifecycle rules:

- Status values remain only `draft` and `issued`.
- Draft certificates may exist only during the approved Doctor creation flow at `/doctor/records/:id/certificate/new`.
- Once status becomes `issued`, the certificate is read-only. The MVP provides no Edit, Update, Delete, Reissue, or Modify action for an issued certificate.
- Patients and Staff cannot edit certificates. Admin cannot edit certificate clinical content. Doctors issue certificates only through the approved creation flow.

New certificate creation uses a controlled purpose allowlist and requires a concise Recommendation. The backend assigns `date_issued` from the configured clinic date and derives the consultation date from the linked MedicalRecord's Appointment. A centralized purpose-based helper generates the formal certification statement deterministically from `purpose_code` and `custom_purpose`; the statement is not accepted from the client and is not separately persisted. Legacy certificates with only `purpose` remain readable through a neutral generated statement. Certificate output excludes prescriptions, full Doctor notes, follow-up notes, supporting documents, allergies, emergency contacts, and queue data.

New issuance also requires a Doctor-selected `valid_until` on or after `date_issued`; no fixed validity period is assigned automatically. Validity is not persisted as a mutable field. API responses derive `active` when the current Asia/Manila date is on or before `valid_until`, `expired` when it is later, and `legacy` when `valid_until` is null. Legacy values are not backfilled and legacy PDFs are not regenerated.
- Issued certificates may be downloaded only through ownership-scoped authenticated Doctor and Patient PDF routes. New certificates stream the exact stored artifact. Legacy certificates without artifact metadata use a signature-free compatibility renderer and never adopt the Doctor's current signature.
- QR verification, public certificate verification, external sharing, advanced cryptographic signing, and payment integration remain future scope.

The current backend endpoint directly creates the certificate as `issued`, matching the approved Doctor UI submission behavior. `medical_certificate_number` is generated server-side and protected by the unique database index. Patient reads filter to the authenticated Patient's issued certificates; Doctor reads filter to certificates issued by the authenticated Doctor. The protected `signature_path` is not returned directly; API responses expose signature availability with the Doctor's display name, specialty, license number, and PTR number.

Example:

```text
MedicalRecord
├── Fit-to-Work Certificate
└── Sick Leave Certificate
```

If the final project requires only one certificate per medical record, a unique constraint can later be placed on `medical_record_id`. That constraint is not part of the current approved structure.

---

## Notification

Recipient-private, non-clinical operational messages are stored in the `notifications` collection.

| Field | Type | Rule |
| --- | --- | --- |
| recipient_user_profile_id | ObjectId, FK | Required immutable reference to exactly one `UserProfile` |
| recipient_role | enum | Required immutable snapshot: `patient`, `staff`, `doctor`, or `admin` |
| type | enum | Required immutable allowlisted notification type |
| title | text | Required plain text, maximum 120 characters; HTML is rejected |
| message | text | Required plain text, maximum 500 characters; HTML is rejected |
| related_resource_type | enum, nullable | Optional immutable value: `appointment`, `patient`, or `doctor` |
| related_resource_id | ObjectId, nullable | Optional immutable resource identifier; required together with resource type |
| patient_display_name | text, nullable | Optional immutable server-derived Patient display name, maximum 160 characters |
| doctor_display_name | text, nullable | Optional immutable server-derived Doctor display name, maximum 160 characters |
| appointment_at | timestamp, nullable | Optional immutable scheduled Appointment time used for safe operational display |
| is_read | boolean | Defaults to `false` |
| read_at | timestamp, nullable | Defaults to null; set from server time when first marked read |
| dismissed_at | timestamp, nullable | Defaults to null; a server timestamp soft-hides the Notification from that recipient's inbox without deleting history |
| created_at | timestamp | Server-generated creation time |
| updated_at | timestamp | Server-maintained update time |

The fixed type contract includes the appointment/security types plus `pwd_verification_submitted`, `pwd_verification_verified`, and `pwd_verification_rejected`. A committed Patient submission sends active Staff a generic review notification, and a committed Staff decision sends the owning Patient a privacy-safe outcome notification. PWD notifications contain no ID number, filename, document metadata, rejection reason, or file URL.

Creation is available only to trusted backend code through the notification service. There is no user-facing notification creation endpoint and no arbitrary metadata field. The three optional rich-context fields are resolved from the related Appointment and are role-minimized: Patient notifications may contain Doctor name and schedule, Staff notifications may contain Patient name, Doctor name, and schedule, and Doctor notifications may contain Patient name and schedule. Admin receives no routine Appointment context. Text must contain only short operational wording and must never include visit reason, diagnosis, MedicalRecord notes, Prescription or certificate clinical details, urgent explanations, contact details, DOB, address, private notes, credentials, MFA material, tokens, or environment values. A related-resource reference is navigation metadata only and does not grant resource access.

All inbox reads, read-state updates, and clear-all operations are scoped by authenticated `recipient_user_profile_id` and matching role. Admin has no override to browse another recipient's notifications, and Admin access requires a full MFA-authenticated session. Newest-first listing supports `unread_only`, page numbers from 1, a default limit of 20, and a maximum limit of 50. Visible queries include `dismissed_at = null`, which also matches legacy documents where the field is absent. Marking one or all notifications read and clearing the inbox are idempotent; there is no mark-unread or restore operation.

Existing indexes remain `recipient_user_profile_id + created_at` descending and `recipient_user_profile_id + is_read + created_at` descending. Additional visible-inbox indexes include recipient profile, recipient role, `dismissed_at`, creation time, and read state where applicable. No TTL or automatic deletion is configured. The optional context and dismissal fields require no migration; older documents without them remain visible and valid. Workflow integration creates one Notification per derived active recipient after successful guarded transitions, skips unlinked/inactive recipients, and treats delivery failure as a safely logged non-transactional side effect. No action path, delivery channel, reminder scheduler, hard deletion, or restoration process is implemented.

---

# 5. Recommended Constraints

## Authentication

`AuthAccount.user_profile_id` is a required unique ObjectId reference to UserProfile. AuthAccount email is also unique after lowercase normalization. `password_hash` is excluded from normal query selection and never appears in API responses.

Account lifecycle uses UserProfile deactivation, not deletion of AuthAccount or UserProfile. Do not configure account deletion to cascade into application profiles or history. Preserve related Patient, Doctor, Staff, Appointment, MedicalRecord, Prescription, and MedicalCertificate records and references.

---

## Patient account link

`Patient.id` is its own UUID primary key, not a foreign key to UserProfile.

`Patient.user_profile_id` is a nullable foreign key to `UserProfile.id` with a unique constraint on non-null values. This allows multiple guest/walk-in patients without accounts while preventing one account from linking to multiple Patient records.

## Appointment conflicts

Prevent the same doctor from having overlapping active appointments.

For the MVP, use one patient per doctor per 30-minute appointment slot. Already-booked slots cannot be booked again for that doctor; different doctors may use the same time slot. Published availability and blocked-time checks must also pass.

---

## Medical record per appointment

For the selected Mongoose implementation, one non-null appointment link produces at most one MedicalRecord:

```text
UNIQUE(appointment_id)
```

when `appointment_id` is not null. This is implemented as a partial unique index so null exceptional/manual links do not conflict.

Exceptional/manual records outside the normal appointment flow may have:

```text
appointment_id = null
```

---

## Enums

Enforce these allowed values at the persistence boundary. A PostgreSQL implementation may use enums or CHECK constraints; another datastore must provide equivalent validation.

### User Role

```text
patient
doctor
staff
admin
```

### Account Status (UserProfile)

```text
active
inactive
```

These are the only MVP account statuses. Appointment and certificate statuses below describe their own entities, not account lifecycle.

### Appointment Status

```text
pending
confirmed
completed
cancelled
no_show
```

### Appointment Priority

```text
normal
urgent
```

### Certificate Status

```text
draft
issued
```

---

## Timestamps

Use:

```text
created_at DEFAULT now()
```

and update:

```text
updated_at
```

through application logic or an equivalent datastore mechanism.

---

# 6. Security and Authorization

Enforce these rules in the backend and persistence layer. Use Supabase Row Level Security when Supabase is selected; an Express implementation must enforce equivalent authorization in the API and data-access layers.

General intended permissions:

Account-based access requires an active UserProfile in addition to the role and ownership rules below. Inactive accounts must not be allowed to log in or retain application access merely because their historical profile and role links remain intact.

## Patient

Portal ownership is determined by matching `Patient.user_profile_id` to the authenticated UserProfile ID, not by comparing `Patient.id` to the authentication identity. In Supabase this authenticated ID is available as `auth.uid()`. Related appointments, records, and certificates are matched through their `patient_id` to that Patient. A null account link grants no patient portal access; Staff and Doctor access remains governed by their role permissions.

Can access:
- own profile
- own appointments
- own medical records
- own certificates

## Doctor

Can access:
- own schedule
- assigned patient information
- permitted medical records
- certificates they issue

Staff manages recurring availability and blocked time for active Doctors; Doctors retain read-only own-schedule access under the scheduling rules above. The assigned Doctor may mark an eligible consultation completed only after its linked MedicalRecord has been saved. Saved medical records and issued medical certificates are read-only.

## Staff

Staff access follows least privilege. Backend authorization and database access controls must enforce these permissions at the data-access layer; hiding buttons or routes in the UI is not sufficient.

Staff may access operational information needed to:

- view the Staff Dashboard and clinic calendar;
- view active Doctors and manage their schedules through the dedicated Staff Doctors pages;
- view operational Appointment details;
- confirm or cancel eligible Appointments where appropriate;
- search Patients and view basic Patient information needed for operations;
- register walk-in Patients and create same-day walk-in Appointments;
- check in eligible Patients and manage the queue; and
- mark eligible unattended Appointments as `no_show`.

When operationally necessary, Staff may read only this limited non-clinical MedicalRecord metadata projection:

- patient name;
- `MedicalRecord.encounter_at`;
- attending Doctor.

Staff must not access `MedicalRecord.diagnosis`, detailed `MedicalRecord.notes`, Prescription details, MedicalCertificate clinical contents, or other clinical narrative. Detailed clinical information remains Doctor-only.

Staff must not create, edit, or delete MedicalRecords; create or edit Prescriptions; issue, edit, or delete MedicalCertificates; modify Doctor clinical decisions; edit Patient clinical history; or manage Doctor, Staff, or Admin accounts.

The Staff backend's legacy record-summary route exposes only non-clinical metadata: Patient name, MedicalRecord encounter time, and attending Doctor display name. It does not reuse the Doctor/Patient detailed response and never includes diagnosis, notes, Prescriptions, or MedicalCertificate contents. Staff Patient Detail instead uses Patient demographics and operational Appointment history.

Clinic Analytics adds no schema. Its Staff/Admin read routes aggregate existing Appointment records with minimal Patient DOB/PWD fields and Doctor display names for the selected Asia/Manila period. No analytics documents, cached counters, monthly totals, Patient lists, MedicalRecord fields, or clinical narratives are returned or persisted. Standard visit reasons remain exact labels; any other stored reason contributes only to the `Other / legacy` aggregate bucket.

Staff must not mark an Appointment `completed`. Staff may read the resulting shared status after the assigned Doctor completes the consultation.

The operational Staff projection is an authorization/view boundary and adds no schema field.

## Admin

Can manage:
- Doctor account provisioning and active/inactive lifecycle
- Staff account provisioning and active/inactive lifecycle
- Patient portal access through `/admin/patients`
- approved non-clinical account administration

Admin can deactivate/reactivate Doctor accounts, Staff accounts, and Patient portal access through UserProfile status. This does not grant permission to delete historical clinical data. Deactivation preserves the related profiles and all appointment, medical record, prescription, and certificate history.

For Patient account administration, Admin may read only the basic account/profile data needed for the operation: `Patient.id`, `Patient.full_name`, `Patient.contact_number`, `Patient.user_profile_id`, and the linked UserProfile's `contact_number`, `status`, and `created_at` where present. A null `Patient.user_profile_id` means no portal account and is not a third UserProfile status.

Admin may change the linked UserProfile status only between `active` and `inactive`. Deactivation blocks portal access but must not unlink or delete UserProfile, Patient, Appointment, MedicalRecord, Prescription, or MedicalCertificate data. Reactivation and appropriate relinking must preserve the same `Patient.id` and must not create another medical-history identity.

Admin must not create or edit diagnoses, MedicalRecords, doctor notes, Prescriptions, or MedicalCertificates; issue certificates; alter Doctor clinical decisions; or permanently delete Patient clinical history.

The Admin backend provisions Doctor and Staff accounts as linked `AuthAccount -> UserProfile -> Doctor/Staff` records. Role and initial `active` status are server-controlled, and password hashes remain only in AuthAccount. Provisioning uses a transaction where supported with rollback cleanup otherwise.

Lifecycle endpoints update only `UserProfile.status` between `active` and `inactive`. They preserve all profile IDs, credentials, operational references, and clinical history. Patients with `user_profile_id = null` have no portal status to change and cannot be activated or deactivated through these routes. No Admin hard-delete endpoint exists.

Backend authorization and database access controls must enforce this limited account-administration projection and mutation boundary. UI hiding alone is not authorization.

---

# 7. Backend Portability

Do not call a database, Supabase, or another provider directly throughout React components.

Use service modules such as:

```text
services/
├── authService
├── appointmentService
├── patientService
├── medicalRecordService
├── certificateService
└── doctorAvailabilityService
```

Supported backend boundary:

```text
React
  ↓
Service Layer
  ↓
Backend Adapter or API
```

One implementation may use Supabase behind the service layer. Another may use:

```text
React
  ↓
Service Layer
  ↓
Express API
  ↓
MongoDB
```

The backend choice is not finalized. This section defines the boundary only; it does not design Express endpoints, MongoDB collections, or provider-specific authentication.

## Arion Assistant 1.28–1.30 schema impact

Milestone 1.28 adds no application collection, entity, relationship, field, index, migration, or persisted conversation. The Patient-only assistant request is stateless and uses no Patient, Appointment, Doctor, Notification, MedicalRecord, Prescription, or MedicalCertificate repository. Only the existing shared `rate_limit_counters` operational store may contain the dedicated `patient_assistant` limiter namespace in Production. It stores limiter keys and expiry/count state, not messages, replies, intent text, chat history, or clinical content.

There is no `AssistantConversation`, `ChatHistory`, assistant-message, embedding, vector, or model-configuration schema. Any later Patient-data tool or persistent assistant feature requires a separately approved schema and authorization review.

Milestone 1.29 keeps curated topics, aliases, suggested questions, and response text in application code. It adds no collection, document, field, index, migration, repository query, cache, vector, embedding, or transcript. The assistant still discards each message and response after returning the stateless result; only the existing content-free rate-limit counter and safe category-only security event behavior remain.

Milestone 1.30 adds no schema. Its read-only tool layer reuses the authenticated UserProfile-to-Patient link, existing Patient-owned Appointment relationship, Doctor display-name relationship, and recipient-owned Notification relationship. The appointment query projects only appointment time, status, visit type, and Doctor display name. The notification service returns only its existing Patient-safe projection before the tool further limits output. No Patient or recipient identifier comes from assistant input, and no assistant cache, tool-result, conversation, audit-content, vector, or embedding document is stored.

Milestone 1.31 adds no schema, collection, field, index, migration, model configuration document, prompt record, provider-response record, usage record, cache, transcript, vector, or embedding. An eligible request produces one stateless OpenAI Responses API call with `store: false`; Arion persists neither the canonical prompt nor the reply. Existing rate-limit storage remains content-free. Provider telemetry is emitted only as transient content-free event metadata and contains no Patient identifier or provider payload.

Milestone 1.32 adds no schema, collection, document, field, index, migration, transcript, preference, or UI-session record. The visible conversation is an in-memory React array owned by the mounted Patient component and is not written to browser storage or the backend. Clear chat is a local state reset and does not call a deletion endpoint. The existing content-free assistant rate-limit storage is unchanged.

## ConsultationSupportingDocument (Milestone 1.36)

Collection: `consultation_supporting_documents`

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | Primary identifier |
| `appointment_id` | ObjectId | Required reference to Appointment |
| `patient_id` | ObjectId | Required reference to the owning Patient |
| `storage_file_id` | ObjectId | Required unique reference to a private GridFS file |
| `slot` | Number | Required integer position from 0 through 4 |
| `original_filename` | String | Required, sanitized, maximum 120 characters |
| `stored_filename` | String | Required generated storage name, maximum 100 characters |
| `mime_type` | String | `application/pdf`, `image/png`, or `image/jpeg` only |
| `file_size` | Number | Required, 1 byte through 5 MB |
| `uploaded_at` | Date | Required server timestamp |

Indexes:

- unique `storage_file_id`
- unique compound `(appointment_id, slot)`, which provides no more than five stable document slots per appointment
- `(patient_id, appointment_id, uploaded_at)` for ownership-scoped ordered listing

Binary content is stored separately in MongoDB GridFS bucket `consultation_supporting_files`. GridFS creates its standard files and chunks collections. No public URL, external-object-storage identifier, AI/vector field, MedicalRecord binary field, mutable version, or deletion flag is added. The metadata references the existing Appointment and Patient; a MedicalRecord existence check controls upload and Doctor access but the document is not embedded in or owned by MedicalRecord.

## AppointmentSmsReminder (Milestone 1.39)

Collection: `appointment_sms_reminders`

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | Primary identifier |
| `appointment_id` | ObjectId | Required immutable Appointment reference |
| `patient_id` | ObjectId | Required immutable Patient reference |
| `reminder_type` | enum | `booking_immediate`, `reminder_24h`, `reminder_1h`, `reschedule_immediate`, or `cancellation_immediate` |
| `appointment_at` | Date | Required immutable snapshot of the scheduled instant used only for stale-plan revalidation |
| `scheduled_for` | Date | Required immutable due time |
| `status` | enum | `scheduled`, `processing`, `sent`, `failed`, or `invalidated` |
| `schedule_version` | Number | Required immutable integer, minimum 1 |
| `provider` | enum, nullable | `fake` or `unisms` after processing |
| `provider_reference_id` | String, nullable | Bounded normalized provider reference after accepted send |
| `processing_started_at` | Date, nullable | Atomic-claim timestamp |
| `sent_at` | Date, nullable | Successful provider-acceptance timestamp |
| `failed_at` | Date, nullable | Terminal failure timestamp |
| `invalidated_at` | Date, nullable | Future scheduling-rule invalidation timestamp |
| `failure_category` | enum, nullable | Safe category only; no raw provider response |
| `created_at`, `updated_at` | Date | Mongoose timestamps |

Indexes are unique `(appointment_id, reminder_type, schedule_version)`, due-queue `(status, scheduled_for)`, and lookup `(appointment_id, status)`. The logical identity keeps old schedule-version history separate instead of rewriting it. Milestone 1.40 still does not add a schedule-version field to Appointment; the current reminder version is derived from reminder history. Patient booking/rescheduling creates the approved plan, while cancellation, confirmation/arrival, no-show, and completion invalidate unsent work.

The collection never stores an SMS message body, phone-number snapshot, Patient name, Doctor name, visit reason, clinical content, or provider secret. The delivery service resolves the current matching Appointment/Patient contact and Doctor display name only after an atomic claim, then revalidates status, check-in state, appointment time, and schedule version. Stale `processing` records become terminal `failed` with `stale_processing`; no automatic retry is implemented.

## DoctorSignature (Milestone 1.43)

Collection: `doctor_signatures`

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | Primary identifier |
| `doctor_id` | ObjectId | Required, immutable, unique Doctor reference |
| `storage_file_id` | ObjectId | Required, unique private GridFS file reference |
| `mime_type` | String | Required; `image/png` only |
| `file_size` | Number | Required; 1 byte through 1 MB |
| `width` | Number | Required; 200 through 2000 pixels |
| `height` | Number | Required; 50 through 1000 pixels |
| `uploaded_at` | Date | Required server timestamp |
| `created_at`, `updated_at` | Date | Mongoose timestamps |

Unique `doctor_id` and `storage_file_id` values enforce one active signature per Doctor and one metadata owner per stored object. Binary bytes live only in the `doctor_signature_files` GridFS bucket. Metadata has no public URL, original filename, Doctor description, certificate snapshot, deletion flag, AI/OCR field, or external-provider identifier. The legacy nullable `Doctor.signature_path` remains only for backward compatibility and is not used by this service or Admin inputs.

## PwdVerification (Milestone v1.2.5)

Collection: `pwd_verifications`

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | Primary identifier |
| `patient_id` | ObjectId | Required, unique Patient reference; one current record per Patient |
| `pwd_id_number` | String, nullable | Legacy compatibility only; new submissions do not collect a typed ID number; excluded from default query selection |
| `storage_file_id`, `stored_filename`, `mime_type`, `file_size`, `document_sha256` | nullable legacy file metadata | Retained for existing one-file submissions and internal storage-index compatibility; excluded from default query selection |
| `front_storage_file_id`, `front_stored_filename`, `front_mime_type`, `front_file_size`, `front_document_sha256` | private front-image metadata | New-submission front image; PNG or JPEG, maximum 5 MB, SHA-256 protected, excluded from default query selection |
| `back_storage_file_id`, `back_stored_filename`, `back_mime_type`, `back_file_size`, `back_document_sha256` | private back-image metadata | New-submission back image; PNG or JPEG, maximum 5 MB, SHA-256 protected, excluded from default query selection |
| `status` | enum | `pending`, `verified`, or `rejected`; absence of a record means `not_submitted` |
| `submitted_at` | Date | Required server timestamp |
| `verified_at` | Date, nullable | Successful verification timestamp |
| `verified_by` | ObjectId, nullable | Staff UserProfile that verified the submission |
| `reviewed_at` | Date, nullable | Timestamp of the current Verify or Reject decision |
| `reviewed_by` | ObjectId, nullable | Staff UserProfile that made the current decision |
| `rejection_reason` | String, nullable | Trimmed rejection reason, maximum 500 characters, excluded from default query selection |
| `review_history` | Embedded array | Immutable append-only Verify/Reject decisions containing action, reviewer, time, and optional bounded reason; excluded from default query selection |
| `created_at`, `updated_at` | Date | Mongoose timestamps |

Indexes are unique `patient_id`, sparse unique legacy/front/back storage references, `(patient_id, status)` for safe status lookup, and `(status, submitted_at, _id)` for stable oldest-first Staff review pagination. New submissions require one front image and one back image and do not accept PDFs or a typed PWD ID number. Binary content lives only in the dedicated private GridFS bucket `pwd_verification_files`. Staff document access is authenticated, inline, and Pending-only; there is no public URL, original filename, Patient/Doctor/Admin document API, OCR/AI field, or external-provider identifier.

Rejected resubmission updates the same Patient-owned record from Rejected to Pending only through an atomic status filter. It resets the current review fields and replaces both private images after safe upload, but preserves the append-only `review_history`. Superseded private binaries are deleted only after replacement metadata succeeds. Verified and Pending records cannot be reset by the Patient.

`Patient.is_pwd` remains a legacy compatibility field but is not an authority. No migration converts legacy `true` values into PwdVerification records. Only a related PwdVerification with `status=verified` can affect PWD queue/analytics classification.
# v1.2.11 follow-up recommendation fields and link

`MedicalRecord` adds immutable `follow_up_required` (boolean), `follow_up_recommended_date` (nullable date-only value stored at UTC midnight), and `follow_up_reason` (nullable bounded clinical text, maximum 500 characters). When required is true, date and reason are required, and the date cannot be before the linked consultation's Asia/Manila clinic date. Existing `follow_up` remains readable for legacy records.

`Appointment` adds nullable `source_medical_record_id -> MedicalRecord._id`. A linked Appointment must use the Medical Record's Patient and Doctor, `visit_type = follow_up`, and the fixed operational reason `Follow-up consultation`. A partial unique index permits only one `pending` or `confirmed` linked Appointment per Medical Record; terminal appointments do not prevent legitimate rebooking. The Appointment contains no copied follow-up reason.

The recommendation and actual Appointment are deliberately separate: scheduling and rescheduling change only the Appointment. MedicalRecord has no update/delete route. Patient/Staff booking continues to use published availability, blocked-time and slot-conflict checks, and the existing 14-day horizon.
# Prescription attachment fields (v1.2.16)

Collection: `prescriptions` (extended; no new metadata collection)

| Field | Type | Rules |
|---|---|---|
| `medical_record_id` | ObjectId | Existing required MedicalRecord reference |
| `medicine` | String, nullable | Required with `dosage` when no attachment exists; optional for attachment-only rows |
| `dosage` | String, nullable | Required with `medicine` when structured details are used |
| `instructions` | String, nullable | Existing bounded optional instructions |
| `attachment_storage_file_id` | ObjectId, nullable | Private GridFS reference; excluded from default selection |
| `attachment_mime_type` | enum, nullable | `application/pdf`, `image/png`, or `image/jpeg` |
| `attachment_file_size` | Number, nullable | 1 byte through 5 MB |
| `attachment_original_filename` | String, nullable | Sanitized display/download filename, maximum 180 characters |
| `attachment_sha256` | String, nullable | 64-character SHA-256 integrity hash; excluded from default selection |
| `attachment_uploaded_at` | Date, nullable | Server-authoritative immutable upload timestamp |

Binary bytes live only in the private GridFS bucket `prescription_files`, which creates the standard `prescription_files.files` and `prescription_files.chunks` collections. One Prescription has zero or one attachment. There is no public URL, external storage key, extracted text, OCR/AI field, mutable version, or deletion flag.

# Patient.address (v3.0.1)

# PortalInvitation (v3.0.3)

`PortalInvitation` adds nullable, backward-compatible delivery metadata: `delivery_status` (`pending`, `sent`, or `failed`), `sent_at`, and `failed_at`. New invitations begin as `pending`; provider acceptance marks them `sent`, while provider failure marks them `failed` and invalidates the invitation. Staff projections never return token hashes, raw OTPs, or links.

`Patient.address` is a structured object containing region, nullable province for independent cities, city/municipality, barangay, and a bounded address line. Names are server-normalized from the local PSGC 2026-Q2 dataset. Legacy string values remain readable for existing records and are excluded from Doctor and Admin projections.
# AuditLog (v1.2.21)

Collection: `audit_logs`

| Field | Type | Rules |
| --- | --- | --- |
| `actor_user_id` | ObjectId, nullable | Safe reference to `UserProfile`; null for unidentified failed authentication |
| `actor_role` | string | patient, doctor, staff, admin, system, or unknown |
| `actor_display_name_snapshot` | string, nullable | Safe bounded display snapshot only |
| `action` | string | Central approved action enum |
| `category` | string | AUTH, MFA, ACCOUNT, APPOINTMENT, SCHEDULE, PWD, MEDICAL_RECORD, PRESCRIPTION, CERTIFICATE, PORTAL_INVITATION, or PATIENT_ACCOUNT |
| `target_type` | string | Safe bounded entity label |
| `target_id` | string, nullable | Safe entity identifier, never a storage/token secret |
| `target_display_snapshot` | string, nullable | Safe bounded label |
| `result` | string | success, failed, or denied |
| `request_id` | string, nullable | Bounded request correlation ID when available |
| `safe_metadata` | object | Allowlisted operational metadata only |
| `created_at` | date | Server-generated and immutable |

Indexes: `created_at` descending; `actor_role + created_at`; `category + created_at`; `action + created_at`; `result + created_at`; and `target_type + target_id + created_at`. Update, replace, and delete model operations are rejected. The application exposes creation only through the central service and provides no mutation API. Retention is intentionally undefined; entries remain until an approved retention policy exists.

# Appointment lifecycle display mapping (v3.0.4)

No Appointment schema change was made. Existing status values remain authoritative: `pending` or unchecked `confirmed` displays Scheduled; checked-in `confirmed` displays Checked In; `completed`, `cancelled`, and `no_show` display Completed, Cancelled, and No Show. Terminal status is authoritative even if legacy data contains a stale check-in timestamp. The mapping is presentation-only; queue eligibility and authorization continue to use stored status, check-in timestamp, ownership, and existing transition services.
# v3.0.5 account approval

`Patient.approval_status` is independent of `AuthAccount.email_verification_required` and `UserProfile.status`. New online registrations explicitly start as `pending_review`; after successful email verification, the server rechecks normalized name+DOB and phone+DOB conflicts before moving a conflict-free registration to `approved`. Admin decisions are `approved` or `rejected` and are recorded with reviewer/timestamp metadata. Legacy Patient documents missing this field are read as approved for compatibility; no production backfill is required. Secure Staff-issued portal claims set the original Patient to `approved` after OTP/password claim completion.
