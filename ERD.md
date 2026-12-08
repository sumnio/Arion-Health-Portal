# Arion Health Portal - Revised ERD

## v3.0.6 relationship summary

The logical model retains four role projections over `UserProfile`, credential and MFA state in authentication entities, nullable `Patient.user_profile_id` for legitimate walk-ins, Doctor/Staff one-to-one profile links, Patient-owned appointments and records, Doctor-owned availability, and append-only invitations, notifications, audit events, PWD reviews, supporting documents, and private GridFS files. Approval, invitation, and address additions are backward-compatible and do not merge or delete Patient records.

## v1.2.9 identity reuse and invitation concurrency

No entity or relationship is added. Returning-Patient search resolves the existing Patient and new appointments keep referencing that same `Patient.id`. Duplicate review never merges Patient nodes. A unique partial `Patient.portal_email` index protects unclaimed email identity, while `AuthAccount.email` remains unique for active credentials. Transactional invitation replacement leaves at most one current unused invitation and preserves the existing Patient-to-PortalInvitation and Patient-to-UserProfile relationships.

## v1.2.8 relationship addition

`Patient (1) → (many historical, at most one current) PortalInvitation` and, only after a successful OTP-backed claim, `Patient (1) → (1) UserProfile → (1) AuthAccount`. Claiming updates the existing Patient; it never creates a replacement Patient or moves appointment/clinical ownership.

This ERD is the logical and relational reference model. UUID and PostgreSQL-specific default notation is retained pending the backend decision; it does not require Supabase as the only implementation and is not a MongoDB collection design.

## Entity Overview

The Arion Health Portal contains the following main entities and external identity relationship:

- AuthAccount
- EmailVerificationChallenge
- PasswordResetToken
- UserProfile
- Patient
- Doctor
- Staff
- DoctorAvailability
- DoctorPublishedAvailability
- DoctorBlockedTime
- Appointment
- MedicalRecord
- Prescription
- MedicalCertificate

---

# Authentication Structure

AuthAccount handles credentials and Admin MFA state for portal accounts. Passwords, password hashes, and MFA secrets must not be stored in UserProfile, Patient, Doctor, or Staff. Guest/walk-in Patient records do not require an AuthAccount or UserProfile.

AuthAccount owns normalized email and the bcrypt password hash. UserProfile owns application identity, role, common contact information, and active/inactive status. Real login is shared across all four roles and never asks the user to select a role.

```text
AuthAccount
    │
    │ 1:1
    ▼
UserProfile
```

`UserProfile` stores application identity, role, common contact information, and account status, not authentication credentials.

A UserProfile may correspond to one role-specific profile. In the Mongoose implementation, Doctor and Staff have their own `_id` plus a required unique `user_profile_id` reference. Patient has its own `_id` and a nullable, unique `user_profile_id` reference.

Admin is represented by `UserProfile.role = admin`; there is no separate Admin entity.

Public `/register` creates Patient access only. Admin provisions Doctor and Staff accounts, while the Admin account is provisioned separately. Patient self-registration cannot assign or promote to another role.

```text
UserProfile 0..1 ─── 0..1 Patient
                via Patient.user_profile_id (nullable, unique)

UserProfile 1 ─── 0..1 Doctor
                via Doctor.user_profile_id
UserProfile 1 ─── 0..1 Staff
                via Staff.user_profile_id
```

AuthAccount fields are `id`, unique `user_profile_id`, unique normalized `email`, `password_hash`, backward-compatible `email_verification_required` (default false), nullable `email_verified_at`, `auth_session_version` (default zero), `mfa_enabled`, encrypted enrolled and pending MFA secrets, `mfa_enrolled_at`, short-lived MFA challenge hash/expiration, `created_at`, and `updated_at`. Password hashes, encrypted MFA secrets, and challenge state are excluded from normal queries and all API responses. New public Patient registrations require email verification; legacy accounts retain the false default. Successful Patient password reset increments the session version so existing authenticated JWTs are rejected.

Authentication uses a server-signed JWT stored in an HttpOnly cookie. Password hashes stay in AuthAccount; cookie/token validation establishes identity, while UserProfile status and role authorization determine access. Admin password verification creates only a separate ten-minute pre-authentication challenge. The full session is issued only after TOTP enrollment or verification succeeds, and consumed challenges cannot be replayed.

Admin TOTP secrets use authenticated encryption with `MFA_ENCRYPTION_KEY`; they are never hashed, returned after enrollment, or logged. The first setup response may show the secret as a QR-compatible `otpauth://` URI and manual key. Patient, Doctor, and Staff authentication remains password-only. Recovery codes and self-service MFA reset are deferred, so authenticator loss requires controlled offline recovery.

Relationship:

```text
AuthAccount 1 ─── 1 UserProfile
```

Patient account verification and password recovery use separate server-owned security records:

```text
AuthAccount 1 ─── 0..* EmailVerificationChallenge
AuthAccount 1 ─── 0..* PasswordResetToken
```

`EmailVerificationChallenge` stores an immutable account reference, fixed registration-verification purpose, HMAC code hash, unique opaque-session hash, ten-minute expiry, attempt/resend counters, last-sent time, and consumption/invalidation times. Patient registration, verification status, OTP submission, and resend use the temporary HttpOnly verification cookie; resend replaces and invalidates the prior challenge. Successful verification consumes the challenge and updates AuthAccount without creating a login session. `PasswordResetToken` stores the raw-link HMAC hash, thirty-minute expiry, consumption/invalidation state, and—after exchange—a sparse unique opaque-session hash with a fifteen-minute expiry and one-use timestamp. Both collections use `ACCOUNT_TOKEN_HMAC_SECRET`, store no plaintext secret, logically reject expired/consumed/invalidated records, and have no TTL deletion.

```text
UserProfile 0..1 ─── 0..1 Patient
UserProfile 1 ─── 0..1 Doctor
UserProfile 1 ─── 0..1 Staff
```

### Protected access

The Auth-to-UserProfile relationship supplies three separate checks for protected access: an authenticated Auth user, an active UserProfile, and the role permitted for the route. Patient, Doctor, Staff, and Admin route groups accept only their matching roles. Unauthenticated access redirects to `/login`; a wrong-role account is sent to `/unauthorized` or denied; an inactive account receives no normal portal access.

Post-login role redirects lead to the matching dashboard but provide navigation only. Frontend route guards do not replace backend authorization and database access controls. Supabase RLS is one possible enforcement mechanism when that provider is selected. Hiding UI controls is not sufficient.

The former mock role selector and preview-exit controls have been removed. The frontend restores the authenticated session through `/api/auth/me`.

---

# UserProfile Structure and Account Lifecycle

The UserProfile fields match `SCHEMA.md`:

| Field | Type | Notes |
|---|---|---|
| id | identifier, PK | MongoDB `_id`; referenced by AuthAccount and role-specific profiles |
| display_name | text | User's full/display name |
| role | enum | `patient`, `doctor`, `staff`, `admin` |
| contact_number | text | Common contact number for the account holder |
| status | enum | `active`, `inactive` only |
| created_at | timestamptz | Defaults to `now()` |
| updated_at | timestamptz | Updated when profile changes |

`display_name` and `contact_number` belong in UserProfile for account holders. Patient retains its own `full_name` and `contact_number` so a walk-in can exist without an account. Account contact information does not replace Patient contact information.

Doctor and Staff contain no username-based authentication fields. Shared account fields belong in UserProfile.

- The only MVP account statuses are `active` and `inactive`.
- Use deactivation instead of hard deletion. Inactive accounts must not be allowed to log in or retain application access based solely on their preserved role/profile links.
- Admin can deactivate/reactivate Doctor accounts, Staff accounts, and Patient portal access. Reactivation sets the existing UserProfile status to `active`.
- Deactivation preserves UserProfile and related Patient, Doctor, and Staff records, along with Appointment, MedicalRecord, Prescription, and MedicalCertificate history and relationships. Account lifecycle must not cascade-delete them, and Admin must not delete historical clinical data.
- Reactivating or relinking a returning Patient's account access keeps the same `Patient.id`. Verify identity and reuse the existing Patient, updating `user_profile_id` when needed; do not create a second medical-history identity.

These rules are provider-independent implementation requirements.

---

# Staff Structure

The Staff fields match `SCHEMA.md`:

| Field | Type | Notes |
|---|---|---|
| id | identifier, PK | MongoDB `_id` |
| user_profile_id | identifier, FK, unique | Required reference to `UserProfile.id` |

Staff display name, contact number, role, and account status come from UserProfile. Authentication credentials do not belong in Staff.

---

# Patient Structure

The Patient fields match `SCHEMA.md`:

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

The three emergency contact fields replace the former single `emergency_contact` field. Senior status is derived from `dob`; there is no stored `is_senior` field and no manual senior selection.

Walk-in patients can exist with `user_profile_id = null` and do not require a UserProfile or authentication account. Their name and contact information live in Patient. Non-null account links reference a UserProfile with role `patient`; each Patient has at most one linked UserProfile and each UserProfile links to at most one Patient.

If a returning walk-in later receives a portal account, verify their identity and link the new UserProfile through the existing `Patient.user_profile_id`. Keep the same `Patient.id`; do not create a replacement Patient. Appointment, MedicalRecord, and MedicalCertificate continue to reference that same Patient through `patient_id`.

## Admin Patient account-management boundary

The `/admin/patients` route uses the existing nullable, unique `Patient.user_profile_id` relationship for account administration; it adds no entity or relationship.

- Admin may view `Patient.full_name` and `Patient.contact_number` plus basic linked UserProfile information required for administration, including `status` and `created_at`.
- A Patient with `user_profile_id = null` has no portal account. This is distinct from the only two account statuses, `active` and `inactive`.
- Deactivation changes the linked UserProfile status to `inactive`; reactivation changes the same profile back to `active`. The Patient-to-UserProfile link and `Patient.id` remain unchanged.
- Appointment, MedicalRecord, Prescription, and MedicalCertificate history remains linked and must not be deleted.
- Admin cannot edit diagnoses, MedicalRecords, doctor notes, Prescriptions, MedicalCertificates, or Doctor clinical decisions, and cannot permanently delete Patient clinical history.
- Backend authorization and database access controls must enforce this account-only boundary; hiding UI controls is insufficient.

---

# Patient and Appointment

A patient can have many appointments.

```text
Patient
   │
   │ 1
   │
   │ *
   ▼
Appointment
```

Relationship:

```text
Patient 1 ─── * Appointment
```

## Staff access boundary

Staff has no ownership relationship with MedicalRecord, Prescription, or MedicalCertificate. Staff access is role-based and follows least privilege.

- Staff may use basic Patient and Appointment information for calendar, appointment confirmation/cancellation, patient search, walk-in registration, same-day Appointment creation, check-in, queue management, and explicit eligible no-show updates at least five minutes after the scheduled start. Staff cannot mark a consultation completed.
- When operationally necessary, Staff may read only Patient name, encounter date, and attending Doctor as non-clinical metadata from the related MedicalRecord.
- Staff must not see diagnosis, Doctor notes, Prescription details, MedicalCertificate clinical contents, or other clinical narrative.
- Staff cannot create, edit, or delete MedicalRecords; create or edit Prescriptions; issue, edit, or delete MedicalCertificates; modify Doctor clinical decisions; edit Patient clinical history; or manage Doctor, Staff, or Admin accounts.
- Backend authorization and database access controls must enforce this boundary. UI visibility alone is not authorization.

This permission note changes no entity relationship or schema field. Staff Patient Detail uses the existing Patient-to-Appointment relationship for operational history and does not project MedicalRecord clinical content.

Clinic Analytics is a read-only projection over existing Appointment -> Patient and Appointment -> Doctor relationships. It creates no analytics entity or relationship. Active Staff and MFA-authenticated Admin receive aggregate counts plus Doctor display labels; Patient identifiers/names and all MedicalRecord, Prescription, MedicalCertificate, free-text urgency, and legacy free-text reason content remain outside the projection.

## Queue and check-in behavior

The waiting queue is derived from Appointment and Patient data; the approved model has no separate queue entity or additional queue fields.

1. Urgent
2. Senior / PWD
3. Normal

- Senior and PWD share the same tier. A patient who qualifies for both appears once in that tier and receives no double priority.
- Senior status is derived from `Patient.dob`; there is no stored or manually assigned `is_senior` field. PWD status comes from `Patient.is_pwd`.
- Pregnancy does not create a separate priority or status. Cases that meet clinic urgent criteria use the existing `Appointment.priority = urgent`; otherwise the standard derived tier applies.
- `Appointment.priority` remains limited to `normal` and `urgent`; Senior/PWD is a derived queue tier.
- Staff may assign Urgent only to a confirmed, checked-in Appointment and must provide one approved urgency reason. `Other urgent concern` requires a bounded explanation. Returning to Normal requires a bounded correction reason.
- Each priority transition appends an `AppointmentPriorityAudit` event in the same MongoDB transaction as the Appointment update. Audit history is never rewritten, and `Appointment.reason` remains the Patient's visit reason.
- Within a tier, order by `Appointment.check_in_at`, with earlier check-in first. Where a fallback is required because `check_in_at` is unavailable, use `Appointment.appointment_at` consistently. Never use `Appointment.created_at` for queue ordering.
- Confirm Arrival applies only to eligible current-clinic-day Appointments. `pending` and `confirmed` may be eligible; `cancelled`, `completed`, and `no_show` are not eligible.
- An authenticated Patient may reschedule only an owned Appointment created by that same Patient account, while it is `pending` or unchecked `confirmed`, has no MedicalRecord, and remains at least one hour away. Rescheduling changes only `appointment_at`, retains the same Appointment identity and clinical/ownership fields, and resets status to `pending`; no separate reschedule entity or history field is introduced.
- Confirm Arrival atomically sets `Appointment.status = confirmed` and `Appointment.check_in_at` from server time, placing the patient in the waiting queue. Requiring that `check_in_at` is null prevents duplicate arrival confirmation and preserves the original timestamp.
- Walk-in patients use the same behavior after staff creates their same-day Appointment: Urgent -> Senior/PWD -> Normal, then check-in time within the tier.
- Only the Doctor assigned through `Appointment.doctor_id` may mark an eligible consultation `completed`, normally after saving its linked MedicalRecord. Completion removes the patient from the active waiting queue. Staff and Patient views read that same Appointment status.

---

# Doctor Structure

The Doctor fields match `SCHEMA.md`:

| Field | Type | Notes |
|---|---|---|
| id | identifier, PK | MongoDB `_id` |
| user_profile_id | identifier, FK, unique | Required reference to `UserProfile.id` |
| specialty | text | Doctor specialty |
| license_number | text | Doctor license number; later displayed on issued medical certificates |
| ptr_number | text | Doctor PTR number; later displayed on issued medical certificates |
| signature_path | text | Reference to the doctor's securely stored signature image; not image binary |

Doctor contains only these fields. Display name, contact number, and account status come from `UserProfile.display_name`, `UserProfile.contact_number`, and `UserProfile.status` through `Doctor.user_profile_id`. They are not duplicated in Doctor. Doctor has no password or username fields.

The actual signature image must be stored in protected object/file storage; Supabase Storage is one option when that provider is selected. Doctor stores only `signature_path`, never the image binary. License and PTR numbers will appear on issued medical certificates. Saved medical records and issued medical certificates remain read-only.

Active Staff manages availability and blocked time for active Doctors through Staff-only scheduling routes. Doctors retain read-only access to their own schedule.

---

# Doctor and Appointment

A doctor can have many appointments.

```text
Doctor
   │
   │ 1
   │
   │ *
   ▼
Appointment
```

Relationship:

```text
Doctor 1 ─── * Appointment
```

Therefore, Appointment connects Patient and Doctor:

```text
Patient
   │
   │
   ▼
Appointment
   ▲
   │
   │
Doctor
```

---

# Doctor Availability

Represents the doctor's regular recurring weekly working schedule, managed by active Staff. A doctor may have multiple availability ranges for the same `day_of_week`. For example, 09:00-12:00 and 13:00-17:00 leaves a recurring lunch break between the ranges. This is the preferred representation for a regular lunch break or other recurring break and does not require DoctorBlockedTime. These example ranges are illustrative DoctorAvailability values, not fixed clinic operating hours.

| Field | Type | Notes |
|---|---|---|
| id | uuid, PK | Defaults to `gen_random_uuid()` |
| doctor_id | uuid, FK | References `Doctor.id` |
| day_of_week | smallint | Day number such as 0-6 |
| start_time | time | Start of available period |
| end_time | time | End of available period |
| is_active | boolean | Allows the availability slot to be disabled |

A doctor may define multiple availability periods on the same day. Gaps between those ranges represent regular recurring breaks.

```text
Doctor
   │
   │ 1
   │
   │ *
   ▼
DoctorAvailability
```

Relationship:

```text
Doctor 1 ─── * DoctorAvailability
```

---

# Doctor Published Availability

DoctorPublishedAvailability stores the date-specific ranges a Doctor has actually published for booking.

| Field | Type | Notes |
|---|---|---|
| id | identifier, PK | MongoDB `_id` |
| doctor_id | identifier, FK | References `Doctor.id` |
| availability_date | date | First published calendar date; the only date when `repeat_weekly` is false |
| repeat_weekly | boolean | Applies on the same weekday until Staff stops the series |
| excluded_dates | date[] | Weekly dates removed without ending later occurrences |
| date_overrides | object[] | One-date start/end changes for weekly occurrences |
| start_time | time | Start of published range |
| end_time | time | End of published range; later than `start_time` |
| created_at | timestamp | Managed by Mongoose timestamps |
| updated_at | timestamp | Managed by Mongoose timestamps |

Relationship: Doctor 1 -> many DoctorPublishedAvailability, via `DoctorPublishedAvailability.doctor_id`.

---

# Doctor Blocked Time

Represents one-time or temporary exceptions to the regular schedule. A block can cover a whole day or part of a day, such as leave, a meeting, a conference, clinic closure, an emergency absence, a personal break, a temporary lunch-time change, or another one-time unavailable period.

| Field | Type | Notes |
|---|---|---|
| id | uuid, PK | Defaults to `gen_random_uuid()` |
| doctor_id | uuid, FK | References `Doctor.id` |
| start_at | timestamptz | Start of the blocked interval |
| end_at | timestamptz | End of the blocked interval |
| reason | text | Reason for the one-time unavailability |

Relationship: Doctor 1 -> many DoctorBlockedTime, via DoctorBlockedTime.doctor_id.

### Scheduling and publication rules

- Appointment slots are fixed at 30 minutes.
- Staff manages recurring availability, published availability, and blocked time for active Doctors; `/doctor/schedule` is read-only.
- A doctor may publish multiple DoctorAvailability ranges for the same day. Gaps between ranges represent regular recurring breaks.
- Staff may publish one date or begin a weekly publication up to 30 days ahead. Weekly publication continues on the same weekday until Staff stops it. Patients see only effective published times after removed dates and one-date overrides are applied; Working Hours alone are never bookable.
- Exact clinic operating hours are TBD and must be configurable. Do not hardcode clinic-hour values. Once configured, DoctorAvailability and every bookable 30-minute slot must remain within those hours.
- DoctorBlockedTime overrides regular DoctorAvailability. Any slot overlapping blocked time is unavailable, including when only part of a day is blocked.
- Already-booked slots are unavailable for new booking. The same doctor must not have two active appointments in the same time slot or overlapping appointment intervals. Different doctors may have appointments at the same time.

Bookable slot logic: Published DoctorAvailability within the patient's next 14 days and configured clinic operating hours - DoctorBlockedTime - already-booked appointment slots = available 30-minute patient booking slots.

### Unresolved implementation details

The approved DoctorAvailability fields describe weekly recurrence and do not record specific published dates. `is_active` enables/disables a weekly period; it must not be treated as proof that all dates in the next 30 days were published. DoctorPublishedAvailability now stores the specific published date and time ranges.

Clinic operating-hour values remain intentionally TBD. Optional `CLINIC_OPEN_TIME` and `CLINIC_CLOSE_TIME` configuration values provide the backend boundary and must be supplied together as ordered 30-minute `HH:MM` values. Blank values mean no clinic-hours restriction is applied. This adds no Clinic entity.

The approved patient booking window is up to 14 days ahead. The doctor publication limit remains 30 days and must not be used as the patient booking limit.

Appointment `created_by` is a nullable reference to `UserProfile.id`. Patient self-booking records the authenticated Patient UserProfile ID, and the future Staff walk-in API records the authenticated Staff UserProfile ID. Imported, system-generated, or legacy Appointments may use null when no authenticated creator is available. Deactivating the creator preserves both the reference and Appointment history.

Scheduling uses the centralized `CLINIC_TIME_ZONE` configuration, currently defaulting to `Asia/Manila` for development. DoctorPublishedAvailability dates are stored as date-only values normalized to UTC midnight; range times are clinic-local. Appointment and DoctorBlockedTime values are absolute timestamps. Both slot lookup and appointment creation use this same conversion boundary.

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

These are the only approved fixed MVP visit types. Appointment stores them in `visit_type` using `general_consultation`, `follow_up`, and `check_up`. Do not create a Service or Department table or conflate visit type with the free-text reason for visit.

### Normal walk-in appointment flow

Staff selects an existing Patient or registers a new walk-in Patient, creates a same-day Appointment, and checks the patient in. The patient enters the queue and the doctor consults through the normal appointment flow. MedicalRecord normally links to that Appointment through appointment_id. A portal account is not required. Nullable appointment_id remains for exceptional/manual records, not the normal walk-in flow.


---

# Appointment Structure

The Appointment fields match `SCHEMA.md`:

| Field | Type | Notes |
|---|---|---|
| id | uuid, PK | Relational reference defaults to `gen_random_uuid()` |
| patient_id | uuid, FK | References `Patient.id` |
| doctor_id | uuid, FK | References `Doctor.id` |
| appointment_at | timestamptz | Scheduled appointment date/time |
| check_in_at | timestamptz, nullable | Actual patient check-in time |
| status | enum | `pending`, `confirmed`, `completed`, `cancelled`, `no_show` |
| visit_type | enum | `general_consultation`, `follow_up`, `check_up` |
| reason | text | Reason for visit |
| priority | enum | `normal`, `urgent` |
| created_by | identifier, FK, nullable | References `UserProfile.id`; authenticated creator account, or null for imported/system/legacy records without a known creator |
| created_at | timestamptz | Relational reference defaults to `now()` |
| updated_at | timestamptz | Updated when changed |

The same Doctor cannot have two blocking Appointments in the same 30-minute slot. Mongoose enforces a partial unique `(doctor_id, appointment_at)` index for `pending`, `confirmed`, and `completed`; `cancelled` and `no_show` do not block the slot. Different Doctors may have Appointments at the same time.

Patient-facing slot generation uses only DoctorPublishedAvailability within 14 days, then removes DoctorBlockedTime overlaps, past slots, and blocking Appointments. Recurring DoctorAvailability is a publication template and is never exposed directly as bookable. Creating a block that overlaps a blocking Appointment is rejected, and deleting schedule rows does not delete or alter Appointment history.

`patient_id`, `doctor_id`, and `created_by` have separate meanings: Patient receiving care, Doctor assigned to the consultation, and UserProfile account that created the Appointment. The creator relationship stores only the UserProfile reference and does not expose or copy authentication credentials. UserProfile deactivation does not null `created_by` and does not delete the Appointment.

## AppointmentPriorityAudit Structure

| Field | Type | Notes |
|---|---|---|
| id | identifier, PK | Append-only event identity |
| appointment_id | identifier, FK | References Appointment |
| previous_priority | enum | `normal`, `urgent` |
| new_priority | enum | `normal`, `urgent` |
| urgency_reason | enum, nullable | Approved urgency label for Normal → Urgent |
| explanation | text, nullable | Maximum 200 characters; Other urgent concern only |
| correction_reason | text, nullable | Maximum 200 characters; required for Urgent → Normal |
| staff_actor_user_profile_id | identifier, FK | Server-derived Staff UserProfile |
| created_at | timestamptz | Server-generated immutable event time |

`Appointment 1 -> many AppointmentPriorityAudit` preserves every priority transition. `UserProfile 1 -> many AppointmentPriorityAudit` identifies the Staff actor without copying account data. Staff may read operational history; only the assigned Doctor has read-only Doctor access. Patient and Admin have no urgency-history access.

---

# Appointment and Medical Record

A scheduled appointment may create one medical record.

```text
Appointment
     │
     │ 0..1
     ▼
MedicalRecord
```

Recommended relationship:

```text
Appointment 1 ─── 0..1 MedicalRecord
```

Normal walk-in consultations use a same-day Appointment, and MedicalRecord normally links to that Appointment. Nullable `appointment_id` supports exceptional/manual records outside the normal flow; it is not the default for walk-ins.

The Mongoose model uses a partial unique index for non-null `appointment_id`, so a normal Appointment has at most one MedicalRecord while exceptional/manual records may retain a null link.

Once saved, a MedicalRecord is read-only. Doctors may create a record for an eligible consultation that does not already have one and may view permitted saved records, but they may not edit or delete saved records. Staff receives only the approved limited read-only projection, and Admin has no clinical editing permission.

For the normal scheduled and walk-in flow, the assigned Doctor saves the linked MedicalRecord and then explicitly marks the Appointment `completed`. A cancelled, no-show, or already completed Appointment cannot be completed. Appointment status is shared across Doctor, Staff, and Patient views; there is no separate role-specific completion field.

Backend ownership follows these relationships: the Doctor is resolved from the authenticated UserProfile, the Appointment must reference that Doctor, and MedicalRecord Patient/Doctor links are copied from the Appointment rather than accepted from the request. Completion additionally requires `Appointment.status = confirmed`, non-null `check_in_at`, and the linked MedicalRecord. These checks add no new fields or relationships.

---

# MedicalRecord Structure

The MedicalRecord fields match `SCHEMA.md`:

| Field | Type | Notes |
|---|---|---|
| id | uuid, PK | Relational reference defaults to `gen_random_uuid()` |
| patient_id | uuid, FK | References `Patient.id` |
| doctor_id | uuid, FK | References `Doctor.id` |
| appointment_id | uuid, FK, nullable | References `Appointment.id`; normally linked, nullable only for exceptional/manual records |
| encounter_at | timestamptz | Consultation/record date and time |
| diagnosis | text | Clinical diagnosis |
| notes | text, nullable | Doctor's notes |
| follow_up | text, nullable | Follow-up recommendation |
| created_at | timestamptz | Relational reference defaults to `now()` |
| updated_at | timestamptz | Updated when changed |

---

# Patient and Medical Record

A patient can have many medical records.

```text
Patient 1 ─── * MedicalRecord
```

---

# Doctor and Medical Record

A doctor can create many medical records.

```text
Doctor 1 ─── * MedicalRecord
```

---

# Medical Record and Prescription

A medical record can contain multiple prescriptions.

```text
MedicalRecord
      │
      │ 1
      │
      │ *
      ▼
Prescription
```

Relationship:

```text
MedicalRecord 1 ─── * Prescription
```

---

# Prescription Structure

The Prescription fields match `SCHEMA.md`:

| Field | Type | Notes |
|---|---|---|
| id | uuid, PK | Relational reference defaults to `gen_random_uuid()` |
| medical_record_id | uuid, FK | References `MedicalRecord.id` |
| medicine | text | Medicine name |
| dosage | text | Dose, strength, frequency |
| instructions | text, nullable | Patient instructions |
| created_at | timestamp | Managed by Mongoose timestamps |
| updated_at | timestamp | Managed by Mongoose timestamps |

Prescriptions remain linked to their MedicalRecord and do not exist as independent clinical records.

---

# Medical Record and Medical Certificate

The MedicalCertificate fields match `SCHEMA.md`:

| Field | Type | Notes |
|---|---|---|
| id | uuid, PK | Defaults to `gen_random_uuid()` |
| medical_certificate_number | text, unique | Required unique certificate identifier; exact numbering format is not yet finalized |
| patient_id | uuid, FK | References `Patient.id` |
| doctor_id | uuid, FK | References `Doctor.id`; certificate signer |
| medical_record_id | uuid, FK, nullable | References `MedicalRecord.id` |
| date_issued | date | Required certificate issue date |
| purpose | text | Backward-compatible resolved display purpose; legacy values remain readable |
| purpose_code | enum, nullable | Controlled purpose for new certificates; null for legacy certificates |
| custom_purpose | text, nullable | Safe bounded value used only when purpose is `Other` |
| diagnosis_summary | text | Doctor-controlled certificate summary, maximum 500 characters for new certificates |
| recommendation | text, nullable | Doctor-controlled recommendation, maximum 500 characters; nullable for legacy certificates |
| valid_until | date, nullable | Required for new issuance and on/after the server-generated issue date; nullable only for legacy certificates |
| status | enum | `draft`, `issued` |
| pdf_storage_file_id | ObjectId, nullable, immutable | Private immutable PDF artifact; null for legacy certificates |
| pdf_sha256 | text, nullable, immutable | Artifact integrity hash |
| pdf_file_size | integer, nullable, immutable | Artifact byte count |
| pdf_render_version | text, nullable, immutable | Certificate renderer version |
| pdf_generated_at | timestamptz, nullable, immutable | Artifact creation time |
| created_at | timestamptz | Defaults to `now()` |
| updated_at | timestamptz | Updated when changed |

The certificate number is unique; its format is deferred. Patient and Doctor links are required. The MedicalRecord link remains optional and points to the related record when present.

New issuance reads the linked Doctor profile and active private DoctorSignature exactly once, embeds that signature in the final server-generated PDF, stores the immutable bytes in the private `medical_certificate_files` GridFS bucket, and records the artifact reference/hash on MedicalCertificate. The artifact is not related to the mutable active DoctorSignature after issuance. Legacy certificates have no artifact relationship and use a signature-free compatibility PDF.

Clinic location is simple application/global configuration used for certificate display/generation. It is not a MedicalCertificate field and does not create a clinic-management entity.

Drafts exist only during the approved Doctor creation flow. After status becomes `issued`, the certificate is read-only: no Edit, Update, Delete, Reissue, or Modify action is allowed. Patients and Staff cannot edit certificates, and Admin cannot edit certificate clinical content.

For new certificates, `purpose_code` is limited to Sick Leave, School Absence, Fit to Return, Medical Consultation, Follow-up Consultation, Work Clearance, Travel / General Purpose, or Other. Other requires `custom_purpose`; standard purposes reject it. The formal statement is generated deterministically from the stored structured purpose rather than stored as editable text. `date_issued` is server-authoritative, while the trusted consultation date is derived through `MedicalCertificate.medical_record_id -> MedicalRecord.appointment_id -> Appointment.appointment_at`. Legacy records keep their existing `purpose` and remain readable.

The current backend creation endpoint directly persists `issued`, matching the approved UI submission. Certificate numbers are generated server-side and database-unique. Doctor and Patient read endpoints filter by the stored relationship IDs. Responses resolve Doctor credentials and signature availability without exposing the protected `signature_path`.

Validity remains derived rather than stored: `valid_until = null` is Legacy, an Asia/Manila clinic date on or before `valid_until` is Active, and a later clinic date is Expired. New issuance requires the Doctor to choose `valid_until`; no automatic duration is assigned. Existing null values stay unchanged and no legacy PDF is regenerated.

Issued certificates can be downloaded only through authenticated owner-scoped Doctor and Patient routes. QR verification, public certificate verification, external sharing, advanced cryptographic signing, and payment integration remain future scope.

```text
MedicalCertificate 0..1 ─── 1 private GridFS PDF artifact
DoctorSignature (current) ── used once at issuance; no historical back-reference
```

A MedicalRecord can have zero or multiple medical certificates.

```text
MedicalRecord
      │
      │ 1
      │
      │ 0..*
      ▼
MedicalCertificate
```

Relationship:

```text
MedicalRecord 1 ─── 0..* MedicalCertificate
```

The `medical_record_id` on a certificate may be nullable if a certificate is not attached to a specific visit.

---

# Patient and Medical Certificate

A patient can have many certificates.

```text
Patient 1 ─── * MedicalCertificate
```

---

# Doctor and Medical Certificate

A doctor can issue many certificates.

```text
Doctor 1 ─── * MedicalCertificate
```

The doctor referenced by `doctor_id` is the certificate signer.

Detailed clinical APIs allow Doctors to read only records and certificates matching their Doctor profile, and Patients only records and issued certificates matching the Patient linked to their authenticated UserProfile. Staff and Admin are denied these detailed endpoints.

---

# UserProfile and Notification

Each Notification belongs to exactly one authenticated UserProfile recipient. A separate document is required for every recipient; there is no shared broadcast notification.

```text
UserProfile 1 ─── 0..* Notification
```

Notification stores immutable `recipient_user_profile_id`, recipient-role snapshot, allowlisted type, bounded plain-text title/message, optional paired allowlisted related-resource type and ID, optional server-derived `patient_display_name`, `doctor_display_name`, and `appointment_at`, read state, an optional recipient dismissal timestamp, and server timestamps. The related-resource reference is navigation metadata only and never proves authorization to the referenced Appointment, Patient, or Doctor. The rich-context and dismissal fields are optional for backward compatibility and require no migration.

Recipient ownership is authoritative for every list and update query. Patient, Staff, Doctor, and fully MFA-authenticated Admin accounts may access only their own inbox; Admin cannot browse another account's notifications. New notifications begin with `is_read = false`, `read_at = null`, and `dismissed_at = null`; recipient-only mark-read and clear-all operations set server timestamps and are idempotent. Clear-all soft-dismisses the recipient's visible records and marks them read without hard deletion. Creation is internal-only, with no public POST route, arbitrary metadata, HTML, clinical content, delivery channels, TTL, automatic deletion, or restore operation.

Approved Appointment workflow triggers derive recipients through the existing Patient-to-UserProfile and Doctor-to-UserProfile relationships plus active Staff UserProfile lookup. They resolve safe context from the related Appointment after its successful mutation. Patient records omit Patient name, Staff records may include Patient and Doctor names, Doctor records omit Doctor name, and Admin receives no routine Appointment event. Unlinked walk-ins and inactive profiles receive no portal notification; Admin is never a routine workflow recipient. Notification creation remains a best-effort side effect and does not alter the Appointment, Patient, Doctor, or clinical relationships shown here. Every generated event references its Appointment only as navigation metadata.

The collection retains its history and unread indexes and adds recipient-role plus `dismissed_at` visible-inbox indexes for newest-first and unread queries.

---

# Complete Relationship Summary

The Patient branch below is optional in both directions: a Patient can exist independently with `user_profile_id = null`, and a UserProfile can have zero or one linked Patient. Doctor and Staff retain their required UserProfile link. The AuthAccount/UserProfile 1:1 relationship describes provisioned portal accounts.

```text
AuthAccount
    │
    │ 1:1
    ▼
UserProfile
    │
    ├───────────────┬────────────────┐
    │               │                │
    ▼               ▼                ▼
 Patient*         Doctor            Staff
    │               │
    │               ├───────────────┐
    │               │               │
    │               ▼               ▼
    │        DoctorAvailability   Appointment
    │                               ▲
    │                               │
    └──────────── Appointment ───────┘
                    │
                    │ 0..1
                    ▼
              MedicalRecord
               /         \
              /           \
             ▼             ▼
      Prescription   MedicalCertificate
                          ▲
                          │
                  Patient + Doctor
```

Doctor also has one-to-many relationships with DoctorPublishedAvailability for date-specific published ranges and DoctorBlockedTime for one-time schedule exceptions. Blocked intervals override published availability; they do not replace or delete Appointment history.

`Patient*` links through nullable, unique `Patient.user_profile_id`; its own `id` is independent of UserProfile. Admin remains a UserProfile role only.

---

# Relationship List

```text
AuthAccount 1 -> 1 UserProfile

UserProfile 0..1 -> 0..1 Patient (via nullable, unique Patient.user_profile_id)
UserProfile 1 -> 0..1 Doctor
UserProfile 1 -> 0..1 Staff
UserProfile 1 -> 0..many Appointment (via nullable Appointment.created_by)
UserProfile 1 -> 0..many AppointmentPriorityAudit (via Staff actor)
UserProfile 1 -> 0..many Notification (private recipient inbox)

Patient 1 -> many Appointment
Doctor 1 -> many Appointment
Staff Appointment History is a read-only projection over existing Appointment relationships. Its supporting index is `(status, appointment_at DESC, _id DESC, doctor_id)`; it adds no entity, field, or relationship.
Appointment 1 -> many AppointmentPriorityAudit

Doctor 1 -> many DoctorAvailability
Doctor 1 -> many DoctorPublishedAvailability
Doctor 1 -> many DoctorBlockedTime

Patient 1 -> many MedicalRecord
Doctor 1 -> many MedicalRecord

Appointment 1 -> 0..1 MedicalRecord

MedicalRecord 1 -> many Prescription

MedicalRecord 1 -> zero-or-many MedicalCertificate

Patient 1 -> many MedicalCertificate
Doctor 1 -> many MedicalCertificate

Patient 1 -> many ConsultationSupportingDocument
Appointment 1 -> zero-to-5 ConsultationSupportingDocument
ConsultationSupportingDocument 1 -> 1 private GridFS file
```

Admin provisioning creates the existing linked AuthAccount, UserProfile, and Doctor/Staff records without introducing another account entity. Deactivate/reactivate changes only `UserProfile.status`; it does not remove or replace any node or relationship in this diagram. A walk-in Patient with no UserProfile link has no portal lifecycle operation.

---

# Walk-in Flow

A walk-in does not need a pre-booked appointment or a portal account. Staff selects an existing Patient or registers a new guest Patient with its own UUID and `user_profile_id = null`. Staff then creates a same-day Appointment. Existing registered patients retain their Patient identity and account link.

```text
Staff selects existing Patient / registers new walk-in Patient
   ↓
Staff creates same-day Appointment
   ↓
Staff checks patient in
   ↓
Patient enters queue
   ↓
Doctor consultation through normal appointment flow
   ↓
MedicalRecord linked to that Appointment
```

The Staff API registers a new walk-in as Patient only (`user_profile_id = null`) and creates no UserProfile/AuthAccount. Its same-day Appointment is immediately `confirmed`, with `created_by` referencing the authenticated Staff UserProfile. Confirm Arrival later sets `check_in_at` from server time through the same atomic Staff transition. No separate walk-in or queue entity is introduced.

The active queue is a projection of current-day confirmed Appointments with non-null `check_in_at`. Ordering derives Urgent -> Senior/PWD -> Normal from Appointment priority and Patient DOB/PWD data, then uses check-in time. No-show and Doctor completion preserve the Appointment but exclude it from this projection.

`MedicalRecord.appointment_id` normally references the same-day Appointment. Null is reserved for exceptional/manual records.

If a guest later registers for the portal, an authorized process can verify the patient's identity and set the existing `Patient.user_profile_id` to the new patient-role UserProfile's ID. Keep `Patient.id` unchanged to preserve all linked appointments, medical records, and certificates.

---

# Scheduled Appointment Flow

```text
Patient
   ↓
Appointment
   ↓
Check-in
   ↓
Doctor
   ↓
MedicalRecord
   ├── Prescription
   └── MedicalCertificate
```

## Arion Assistant 1.28–1.30 relationship impact

The internal Arion Assistant privacy gateway adds no ERD entity or relationship. Its endpoint derives the active Patient role from the authenticated UserProfile, classifies one transient text message locally, returns a deterministic reply, and discards both values. It does not traverse or expose Patient, Appointment, Doctor, Notification, MedicalRecord, Prescription, or MedicalCertificate relationships. No conversation or message record is stored. The existing operational rate-limit counter is not a clinical/domain relationship and contains no assistant content.

The Milestone 1.29 curated knowledge base is static application code, not domain data. Topic matching does not traverse any ERD relationship, and Patient-specific questions continue to return navigation guidance rather than querying Patient-linked records. No assistant, knowledge, conversation, vector, or embedding node is introduced.

Milestone 1.30 introduces no node or relationship. For approved live intents only, the tool layer follows the existing authenticated `UserProfile -> Patient -> Appointment -> Doctor/UserProfile display name` path or the existing recipient-private `UserProfile -> Notification` path. Reads are ownership-scoped and minimally projected; they do not traverse MedicalRecord, Prescription, MedicalCertificate, emergency-contact, allergy, priority-audit, or other Patient relationships. Tool results and assistant messages remain transient and are not represented in the ERD.

Milestone 1.31 introduces no ERD node or relationship. The optional provider adapter receives only a server-owned canonical task and approved non-sensitive fact fragment after local safety and internal-answer routing; it never receives or traverses UserProfile, Patient, Appointment, Doctor, Notification, MedicalRecord, Prescription, MedicalCertificate, or authentication relationships. No prompt, reply, usage, provider session, conversation, or external-tool entity is persisted.

Milestone 1.32 introduces no ERD node or relationship. Its Patient-only React panel holds transient display messages in memory and sends one text message at a time through the existing authenticated assistant endpoint. It does not create a conversation, message, preference, attachment, or transcript entity, and Clear chat performs no database operation.

## Milestone 1.36 relationship impact

`ConsultationSupportingDocument` belongs to exactly one existing Appointment and records that Appointment's owning Patient. Its `storage_file_id` points to one binary object in the private `consultation_supporting_files` GridFS bucket. An Appointment may have zero through five supporting documents. A document cannot be moved to another Appointment and is not embedded in a MedicalRecord.

Patient access follows `authenticated UserProfile -> Patient -> owned Appointment -> ConsultationSupportingDocument`. Doctor access follows `authenticated UserProfile -> Doctor -> assigned Pending/Confirmed Appointment -> ConsultationSupportingDocument` and ends when a MedicalRecord exists or the appointment leaves the eligible status set. Staff and Admin have no traversal or content route. The relationship adds no assistant, provider, transcript, external-storage, or public-link node.

## Milestone 1.39 SMS reminder relationship

```text
Appointment 1 ─── 0..many AppointmentSmsReminder
Patient     1 ─── 0..many AppointmentSmsReminder
```

Each `AppointmentSmsReminder` belongs to one existing Appointment and records that Appointment's Patient. Its logical identity is `(appointment_id, reminder_type, schedule_version)`, which prevents duplicates while allowing immutable history for later schedule versions. The reminder contains no SMS body, phone snapshot, name, visit reason, clinical content, or secret. Delivery resolves the matching Appointment and current Patient contact only inside the backend after an atomic `scheduled -> processing` claim.

The statuses are `scheduled`, `processing`, `sent`, `failed`, and `invalidated`. A stale processing claim becomes terminal failed and is not automatically resent. Milestone 1.40 connects Patient booking and rescheduling to versioned reminder plans. Cancellation, Staff confirmation/arrival, no-show, and Doctor completion invalidate unsent reminder nodes. A reminder also carries the immutable scheduled Appointment instant so due processing can reject a moved or stale plan before resolving and sending to the current Patient contact. The relationship does not change Appointment, Patient, MedicalRecord, SupportingDocument, Notification, or assistant ownership.

## Milestone 1.43 Doctor signature relationship

```text
Doctor 1 ─── 0..1 DoctorSignature 1 ─── 1 private GridFS file
```

The authenticated UserProfile resolves to its Doctor before any signature operation. Unique `DoctorSignature.doctor_id` gives each Doctor at most one active signature metadata record, and `storage_file_id` points to one object in `doctor_signature_files`. Replacement changes the active storage reference only after the new file is safely stored. Existing MedicalCertificate records do not point to this mutable current-signature record and are not rewritten. Patient, Staff, Admin, and other Doctors have no traversal route to the bytes.

## Milestone 1.45 Doctor history relationship impact

Milestone 1.45 adds no ERD entity or relationship. The Doctor History tab is a paginated read-only projection over the existing authenticated `UserProfile -> Doctor -> Appointment -> Patient` relationship. It may check the existing `Appointment -> MedicalRecord` relationship only to decide whether to show a link for that exact owned Appointment. It does not traverse or expose clinical record content, Prescriptions, MedicalCertificates, supporting documents, notifications, queue-priority audits, or contact/private profile data.

## Milestone v1.2.5 PWD verification relationship

```text
Patient 1 ─── 0..1 PwdVerification 1 ─── 2 private GridFS images (front + back)
                         │
                         └── optional future reviewer UserProfile
```

Absence of a PwdVerification means `not_submitted`. A record begins `pending` and is structurally ready for a later Staff-controlled `verified` or `rejected` transition, but v1.2.5 implements no reviewer route. Patient access follows only `authenticated UserProfile -> own Patient -> own PwdVerification status/submission`. No role has a raw-file traversal route in this milestone.

The queue reads only the safe related status and grants the Senior/PWD tier when the Patient is DOB-derived Senior or the PwdVerification is `verified`. `Patient.is_pwd` is a legacy compatibility value and is excluded from this authority path. The relationship does not connect to Appointment mutation, MedicalRecord, Prescription, MedicalCertificate, supporting documents, notifications, assistant data, AI/OCR, or any public/external storage node.

## Milestone v1.2.6 PWD review relationship

```text
Patient 1 ─── 0..1 PwdVerification 1 ─── 2 current private GridFS images
                         │
                         ├── 0..many embedded ReviewHistory decisions
                         │                  └── 1 Staff UserProfile reviewer
                         └── 0..1 current Staff UserProfile reviewer
```

Only an authenticated active Staff reviewer can traverse from a Pending verification to the private front and back ID images. New submissions contain no separately typed PWD ID number. Staff is instructed to compare the printed ID name with the Patient profile name before the direct Verify action; Verify or Reject then atomically changes the current state and appends one decision to the embedded audit history. Rejected resubmission keeps the same PwdVerification relationship and history while safely replacing both current images. The Patient can read only status, safe timestamps, and their own rejection reason; Doctor and Admin have no traversal path to verification content.

A successful submission creates a privacy-safe notification for active Staff, and a successful review creates a privacy-safe Notification for the owning Patient. Neither notification attaches the ID, file, rejection reason, or document metadata. Queue classification continues to read only `status=verified`. No relationship is added to AI/OCR, an external verifier, a public file location, MedicalRecord, Prescription, MedicalCertificate, or SupportingDocument.
# v1.2.11 follow-up recommendation relationship

```text
MedicalRecord 1 ─── 0..many terminal/rebooked Appointment
                      via Appointment.source_medical_record_id
```

The MedicalRecord is the Doctor's immutable clinical recommendation. The linked Appointment is the actual operational schedule and may occur later than the recommended date when that is the nearest valid slot. At most one linked Appointment may be active (`pending` or `confirmed`) at a time. Cancellation, no-show, completion, and rescheduling do not rewrite the MedicalRecord.

Patient access follows ownership of both the MedicalRecord and Appointment. Staff may traverse only the operational recommendation projection (record ID, recommended date, same Doctor, scheduled state) and cannot traverse `follow_up_reason`. Doctor may create and read the recommendation but gains no Appointment scheduling mutation relationship. Admin and unauthenticated callers gain no clinical traversal.

# v1.2.12 Doctor-unavailability relationship impact

```text
Doctor 1 ─── 0..many DoctorBlockedTime
                    │
                    └── flags 0..many active Appointment
                                      │
                                      └── optional source MedicalRecord remains unchanged
```

`Appointment.doctor_unavailability_block_ids` records the active operational blocks that caused the unresolved flag. This does not create a new Appointment status or ownership path. A blocked period may flag several Appointments, and an Appointment may reference more than one overlapping block. Confirmation updates the same Appointment and clears its block references; it does not create a replacement entity.

Staff owns the `DoctorBlockedTime` mutation and may read the privacy-minimized affected projection. Patient access continues through `authenticated UserProfile -> own Patient -> owned Appointment` and is subject to existing self-reschedule rules. Doctor schedule access remains read-only, while Admin and unauthenticated roles gain no traversal. Doctor absence notes do not traverse to Patient, notification, email, SMS, Assistant, MedicalRecord, Prescription, Certificate, or supporting-document relationships.
# v1.2.16 Prescription attachment relationship

```text
MedicalRecord 1 ─── 0..many Prescription 1 ─── 0..1 private GridFS file
```

The existing Prescription belongs to one immutable MedicalRecord and may now reference one object in the private `prescription_files` GridFS bucket. A row may contain structured medicine/dosage data, an attachment, or both. The GridFS reference and SHA-256 hash stay private; normal record projections expose only safe attachment availability and display metadata.

Doctor access follows `authenticated UserProfile -> owning Doctor -> owned MedicalRecord -> Prescription -> attachment`. Patient access follows `authenticated UserProfile -> own Patient -> owned MedicalRecord -> Prescription -> attachment`. Staff, Admin, unrelated users, and unauthenticated callers have no traversal route to attachment bytes. The relationship adds no OCR/AI, external provider, public link, notification, email, SMS, edit, replace, or delete relationship.
# v1.2.21 AuditLog relationship

```text
UserProfile 1 -> 0..many AuditLog (optional actor_user_id)
AuditLog -> safe target reference (target_type + target_id; no polymorphic database ownership)
```

`AuditLog` is an append-only evidence collection, not a clinical relationship or authorization source. An actor snapshot identifies who performed an important action while the target fields identify only the affected entity through safe labels/IDs. Failed authentication may have no actor relationship. Audit entries never copy passwords, OTP/TOTP material, tokens, secrets, raw PWD images, diagnoses, Doctor notes, prescription details/attachments, certificate clinical content, supporting-document data, or invitation/reset/verification tokens.

Only an active MFA-authenticated Admin may read the safe projection through the paginated API. Admin cannot create, update, delete, or clear audit entries. There is no automatic retention edge or TTL index until an approved retention policy exists. Audit write failure is best-effort and cannot roll back the already completed domain relationship change.

# Structured address relationships (v3.0.1)

# Portal invitation relationships (v3.0.3)

```text
Patient 1 ─── 0..many PortalInvitation
PortalInvitation ─── 0..1 claimed UserProfile
```

Invitation history is operational, not clinical. Staff status projections derive the latest safe state without exposing token/OTP hashes. Delivery metadata is additive and nullable for legacy compatibility.

```text
Patient 1 ─── 0..1 structured PSGC address
Patient 1 ─── 0..many AuditLog (address update events)
```

The address is embedded in Patient rather than a separate user-editable table. PSGC reference data is versioned application data; Doctors receive only city/municipality and Admin receives no address fields.

## Appointment workflow status (v3.0.4)

The Appointment entity keeps its existing `status` enum and nullable `check_in_at` field. Scheduled and Checked In are derived labels, not new columns or relationships. A `confirmed` appointment becomes Checked In only after Staff records arrival; only then may the existing Doctor queue expose it as active. No ERD or migration change is required.
