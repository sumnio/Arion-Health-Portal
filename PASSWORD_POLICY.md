# Password policy (v3.0.2)

## v3.0.6 verification scope

The same policy is covered for Patient registration and reset, walk-in portal claims, Admin-created Doctor and Staff accounts, and supported password replacement forms. Existing weak-password hashes remain login-compatible; policy enforcement applies only when creating or replacing a password. Admin MFA is independent of password replacement and approval status.

New and replaced passwords are validated by the backend before hashing. They must contain at least 12 Unicode characters, one uppercase letter, one lowercase letter, one number, and one non-whitespace special character. The password must also be no more than 72 UTF-8 bytes, matching bcrypt's effective input limit. Passwords are never trimmed or truncated.

The shared validator is used for Patient registration, password reset, walk-in portal claims, and Admin Doctor/Staff account creation and password replacement. Existing password hashes remain valid for login; the policy is not applied to login verification or existing accounts. The existing bcrypt work factor and hashing service are unchanged.

Public password forms show the same live requirement checklist. The backend remains authoritative, and password values are not returned or written to logs or audit events.
