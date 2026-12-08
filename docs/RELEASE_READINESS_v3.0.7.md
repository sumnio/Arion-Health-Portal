# Arion Health Portal v3.0.7 — Release Readiness

This checklist records what remains before any controlled Preview or Production release. The owner approved v3.0.6 local UAT on December 8, 2026 and authorized release preparation only. No deployment, migration, cleanup, database connection to Preview/Production, or remote configuration change was performed.

## Phase 1 investigation snapshot

- Branch: `main`.
- Latest local commit: `7ab616d` (`Updated UI Front and auth pages`), also shown as `origin/main` in the local checkout.
- Working tree: substantially modified by prior milestones; all existing changes are preserved and none were staged, committed, reverted, or discarded.
- Current implementation versions: frontend package `0.1.0` with Vite/React/Tailwind; backend package `0.1.0` with Node 24, Express 5, Mongoose 8, MongoDB, bcryptjs, otplib and Helmet. Exact lockfiles remain authoritative.
- Documentation and source review: current role, approval, invitation, address, password, appointment, clinical, privacy and integration descriptions are reflected in the milestone documents. Remaining release requirements below are intentionally not represented as completed.
- Sensitive-file review: local `.env*` files are ignored by repository rules; only examples and test-safe E2E values are tracked. No secret value is included in this report.
- Development artifacts: `dist`, `playwright-report`, `test-results`, and screenshot artifacts exist locally. They are development evidence, not deployment configuration; confirm deployment packaging excludes test reports before release.

## Configuration inventory (names only)

| Variable group | Names | Environment / requirement |
|---|---|---|
| Database/runtime | `PORT`, `MONGODB_URI`, `MONGODB_DB_NAME`, `NODE_ENV`, `CORS_ORIGIN` | Backend; mandatory per environment. Production/Preview must use separate databases and explicit origins. |
| Authentication/MFA | `AUTH_SECRET`, `MFA_ENCRYPTION_KEY`, `ACCOUNT_TOKEN_HMAC_SECRET` | Backend; mandatory outside tests; unique secret values required. |
| URLs/email | `APP_BASE_URL`, `EMAIL_PROVIDER`, `RESEND_API_KEY`, `EMAIL_FROM` | Backend; URL/from/provider required for live email; provider key required only when Resend is enabled. |
| SMS/cron | `SMS_ENABLED`, `SMS_PROVIDER`, `UNISMS_API_KEY`, `UNISMS_SENDER_ID`, `CRON_REMINDER_SECRET`, `SMS_PROVIDER_TIMEOUT_MS`, `SMS_SCHEDULER_RATE_LIMIT_WINDOW_MS`, `SMS_SCHEDULER_RATE_LIMIT_MAX`, `SMS_STALE_PROCESSING_MS` | Backend; disabled/optional locally, needs live configuration and controlled verification for release. |
| Assistant | `AI_EXTERNAL_ENABLED`, `AI_PROVIDER`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `AI_PROVIDER_TIMEOUT_MS`, `AI_MAX_OUTPUT_TOKENS` | Backend; external AI remains disabled until separately approved; key required only when enabled. |
| Clinic/security | `CLINIC_TIME_ZONE`, `CLINIC_OPEN_TIME`, `CLINIC_CLOSE_TIME`, `CLINIC_NAME`, `CLINIC_LOCATION`, `CERTIFICATE_ISSUANCE_ENABLED` | Backend; clinic values required; certificate issuance requires protected production signing/rendering review. |
| Frontend | `VITE_API_BASE_URL`, `VITE_CERTIFICATE_ISSUANCE_ENABLED` | Public build values only; never place backend secrets in `VITE_` variables. |

## Deployment configuration findings

`vercel.json` defines separate Vercel frontend and Express backend services, Vite `dist` output, `/api/*` routing to the backend, SPA fallback rewrites, and basic security headers. Preview/Production database and environment separation must be verified in Vercel before deployment. Cookie `Secure`/HTTPS, trusted CORS origins, deployment protection, Node 24 runtime compatibility, serverless execution limits, and API timeouts require controlled Preview verification. No remote settings were inspected or changed.

## Database compatibility review

The source model is additive/backward-compatible for structured Patient addresses, nullable legacy Patient portal links, optional approval metadata, invitation delivery metadata, Scheduled/arrival/terminal appointment states, walk-in claiming, appointment-scoped clinical documents, certificates and private GridFS files. Unique/partial indexes for credentials, portal email, invitations, ownership and supporting documents must be verified against a production backup before release. Potential production work is limited to reviewed index creation or carefully planned backfills; no migration or data change is authorized in this phase.

## External integration readiness

- **Resend:** implemented through the provider adapter with safe fake-provider behavior. Live sending requires a verified sending domain and sender; the previously encountered verified-domain limitation remains a blocker until resolved.
- **UniSMS:** adapter and reminder paths exist, but real sender/API credentials, delivery response semantics and rate-limit behavior require controlled live verification.
- **OpenAI Assistant:** external calls are opt-in and disabled locally; production requires a separately approved key, model, privacy review, budget and failure fallback verification.
- **cron-job.org:** reminder processing has a protected secret and idempotent server path; scheduling, retries, monitoring and duplicate prevention require controlled Preview/live verification.

## Backup, cleanup and rollback plan

Before release, take a provider-supported MongoDB backup and verify restoration into an isolated database. Preserve GridFS chunks/files together with metadata and validate Patient → appointment → record → certificate/document relationships. Identify synthetic records using documented markers and audit evidence only; do not assume all existing records are dummy data. Preserve legitimate Patients, appointments, clinical history and administrative accounts. Use an immutable deployment version, database rollback plan, monitored smoke tests and an owner-approved rollback decision. No records were created, deleted or modified by this investigation.

## Phase 2 status — DEFERRED

The owner deferred the read-only Production database assessment rather than creating an additional restricted MongoDB user. Production collection counts, orphan analysis, dummy-data classification, live index inspection and record-level compatibility verification remain outstanding release requirements. They must not be inferred from local schema review. Backup and rollback planning is documented in [BACKUP_AND_ROLLBACK_v3.0.7.md](BACKUP_AND_ROLLBACK_v3.0.7.md).

## Readiness classification

| Requirement | Status | Reason |
|---|---|---|
| Local automated baseline and documentation | READY | Accepted v3.0.6 baseline and reports are present. |
| Repository working-tree cleanup | REQUIRES OWNER APPROVAL | Many prior uncommitted changes exist; none may be discarded blindly. |
| Vercel Preview/Production configuration | NEEDS VERIFICATION | Remote settings were not accessed. |
| Environment secrets and trusted origins | NEEDS CONFIGURATION | Values must be provisioned per environment without reuse. |
| Production schema/index compatibility | NEEDS VERIFICATION | Source review is complete; backup-based verification is outstanding. |
| Resend verified domain | BLOCKED | Previously observed verified-domain limitation remains unresolved. |
| UniSMS/OpenAI/cron live verification | NEEDS VERIFICATION | External delivery is intentionally disabled. |
| Backup/restore and synthetic-data cleanup | REQUIRES OWNER APPROVAL | Must be planned and executed under a separate approved change. |
| Production deployment | BLOCKED | Explicitly not authorized in Phase 1. |

## Recommended sequence

1. Owner reviews this investigation and confirms which release changes are authorized.
2. Create isolated Preview configuration/database and verify secrets, CORS, HTTPS cookies and deployment protection.
3. Resolve Resend domain and perform controlled provider tests; then verify UniSMS, OpenAI and cron separately.
4. Take and restore a production backup in isolation; verify indexes and legacy compatibility.
5. Run Preview smoke/regression checks, review synthetic-data cleanup, and obtain separate deployment approval.

## Completed locally

- Feature-freeze baseline: 735 backend, 237 frontend and 116 Playwright tests passed.
- Production build passed; dependency audits reported zero vulnerabilities.
- E2E database isolation uses `arion_health_e2e`; UAT records remain preserved.
- Role authorization, Admin MFA, legacy Patient compatibility, approval restrictions, invitation claiming, queue behavior and private document boundaries are verified locally.

## Required before release

- Deploy to controlled Preview with a separately verified Preview database.
- Verify production schema/index compatibility and apply only reviewed additive migrations.
- Confirm required environment variables without recording secret values.
- Verify Resend sending domain and real email delivery for registration, reset, appointment and invitation messages.
- Verify UniSMS delivery and failure handling.
- Decide and validate the OpenAI external integration boundary.
- Configure and observe cron-job.org reminder processing.
- Establish managed backups, restore testing, rollback ownership and monitoring/alerts.
- Verify production authentication, Admin MFA enrollment/recovery process and rate limits.
- Identify and remove synthetic/demo data through an approved change plan.
- Run post-deployment smoke tests for public pages and all four roles using non-sensitive test data.

## Explicit restrictions

Do not treat local UAT acceptance as Production approval. Do not run production migrations, delete data, enable live providers, or deploy without owner approval and a change record.
