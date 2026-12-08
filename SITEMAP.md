PUBLIC
/
/login
/register
/verify-email
/forgot-password
/reset-password
/claim-account
/unauthorized

Authentication notes:
- `/login` is shared by Patient, Doctor, Staff, and Admin. Real login uses account credentials and does not ask the user to select a role.
- `/register` is Patient self-registration only. Doctor and Staff accounts are Admin-provisioned; the Admin account is provisioned separately.
- `/verify-email` is the public Patient registration verification step. It uses an HttpOnly temporary verification session, displays only a masked email address, and never authenticates the Patient automatically.
- `/forgot-password` accepts an email and always shows the same confirmation for valid submissions. Only eligible active Patient accounts receive reset email.
- `/reset-password` immediately exchanges an emailed one-time token for an opaque HttpOnly reset session, removes the token from the visible URL, and requires normal login after a successful reset.
- `/claim-account` validates a one-time Staff-issued walk-in invitation, verifies email ownership with a protected OTP, and lets the Patient create their own password for the existing Patient record.
- Unauthenticated access to any protected route redirects to `/login`.
- An authenticated user with the wrong role is sent to `/unauthorized` or denied access.
- Inactive accounts do not receive normal portal access.
- The former mock role selector and “Exit mock preview” controls have been removed. Session restoration uses `/api/auth/me`.
- Admin password verification enters the MFA setup or verification step on the same `/login` page. No full Admin session or `/admin/*` access exists until TOTP verification succeeds.

PATIENT
/patient/dashboard
/patient/profile
/patient/book
/patient/appointments
/patient/appointments/:id
/patient/records
/patient/records/:id
/patient/certificates
/patient/certificates/:id
/patient/notifications

DOCTOR
/doctor/dashboard
/doctor/schedule
/doctor/patients
/doctor/patients/:id
/doctor/patients/:id/add-record
/doctor/records/:id/certificate/new
/doctor/notifications
/doctor/profile

STAFF
/staff/dashboard
/staff/analytics
/staff/calendar
/staff/queue
/staff/patients
/staff/portal-invitations
/staff/patients/:id
/staff/doctors
/staff/doctors/:id/schedule
/staff/patients/new
/staff/patients/:id/walk-in
/staff/notifications

ADMIN
/admin/dashboard
/admin/analytics
/admin/patients
/admin/account-approvals
/admin/doctors
/admin/staff
/admin/audit-logs
/admin/notifications

Protected route groups:
- `/patient/*` requires an authenticated, active UserProfile with role `patient`.
- `/doctor/*` requires an authenticated, active UserProfile with role `doctor`.
- `/staff/*` requires an authenticated, active UserProfile with role `staff`.
- `/admin/*` requires an authenticated, active UserProfile with role `admin`.

Post-login navigation:
- `patient` -> `/patient/dashboard`
- `doctor` -> `/doctor/dashboard`
- `staff` -> `/staff/dashboard`
- `admin` -> `/admin/dashboard`

These redirects are navigation only. Route guards and future backend authorization plus database access controls must independently enforce authentication, active status, ownership, and role permissions. Supabase RLS is one possible enforcement mechanism when that provider is selected.

## Address reference routes (v3.0.1)

- `GET /api/address/geography` returns pinned PSGC regions, provinces, and independent cities.
- `GET /api/address/areas/:code` returns dependent cities/municipalities and barangays.
- Registration and Staff walk-in forms use these dependent controls; backend hierarchy validation remains authoritative.

