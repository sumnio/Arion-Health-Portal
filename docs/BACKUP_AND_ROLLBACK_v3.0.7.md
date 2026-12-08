# Arion Health Portal v3.0.7 — Backup and Rollback Plan

## Scope and safety

This is a planning document only. No Production or Preview database was accessed, no backup or restoration command was executed, and no deployment or remote setting was changed. Phase 2 Production database assessment is **DEFERRED** because the owner chose not to create a separate read-only MongoDB user. Production compatibility and index verification remain release blockers.

## Database backup strategy

First confirm MongoDB Atlas subscription, backup/PITR availability, retention, encryption, regional storage, restore permissions and audit history. Do not assume paid Atlas backup features are enabled. If available, create a recoverable snapshot/PITR point before release and record its timestamp and retention. The scope must include every application collection plus GridFS metadata and binary chunks.

If native backup is unavailable, use a reviewed `mongodump` from an approved least-privileged environment. Example only — **not executed**:

```text
mongodump --uri="<securely injected production URI>" --db="arion_health_production" --archive="<encrypted backup path>" --gzip
```

Never place the URI in shell history or this document. Store the encrypted archive in access-controlled durable storage with retention and an integrity hash. Backups taken while the application is operating must use an Atlas-consistent snapshot or an approved consistent dump procedure; record the expected RPO.

## Restoration strategy

Never restore directly over Production as the first test. Restore into a new isolated recovery database such as `arion_health_recovery_<timestamp>`. Example only — **not executed**:

```text
mongorestore --uri="<securely injected recovery URI>" --nsFrom="arion_health_production.*" --nsTo="arion_health_recovery_<timestamp>" --archive="<encrypted backup path>" --gzip --noIndexRestore
```

Verify collection counts, index definitions, UserProfile/AuthAccount/role links, Admin MFA compatibility, Patient-to-appointment-to-clinical relationships, walk-in claims, invitation history, appointment uniqueness, GridFS `fs.files`/`fs.chunks` integrity, and authorized private-document downloads. Record restoration time (RTO) and backup age (RPO). Any broken references, index conflicts or unreadable files stop the rehearsal.

## Application rollback

The current local branch is `main` at `7ab616d`, with substantial uncommitted release-candidate changes. Preserve this working tree. Before release, record the actual Vercel deployment ID, commit SHA, frontend/backend versions, environment revision and database compatibility notes. Identify the stable deployment from Vercel history rather than assuming it is the local branch.

Example only — **not executed**:

```text
vercel deployments ls <project>
vercel rollback <stable-deployment-url-or-id>
```

Frontend and backend services must roll back as a compatible pair. A Vercel rollback does **not** restore database records, undo indexes, reverse backfills or recover deleted GridFS files.

## Emergency recovery decisions

| Incident | Immediate action |
|---|---|
| Failed deployment/runtime | Stop rollout, preserve logs, keep the prior deployment available, then consider application rollback. |
| Authentication/MFA failure | Stop release; never disable MFA or weaken sessions. |
| Database connection failure | Stop release activity; do not retry destructive commands. |
| Index conflict | Stop deployment/index work and inspect isolated recovery data. |
| Appointment booking failure | Protect existing appointments; do not manually alter statuses. |
| Missing clinical documents | Stop and verify GridFS metadata/chunks from backup. |
| Email/SMS failure | Use safe in-app fallback; do not mark ambiguous delivery successful. |
| Unexpected data modification | Stop all release work, preserve audit evidence and request database recovery. |

Legitimate clinic records take priority over release speed.

## Future cleanup safeguards

Cleanup requires a verified recoverable backup, evidence-based synthetic markers, owner review, a dry-run inventory, relationship/GridFS checks and separate explicit approval immediately before execution. Preserve legitimate Patients, appointments, clinical records, certificates, files, audit logs and required Admin accounts. No records are classified or deleted by this plan.

## Owner actions before execution

- Confirm Atlas backup/PITR availability and retention.
- Approve encrypted backup storage and recovery rehearsal destination.
- Identify the actual current Production deployment and rollback target.
- Approve any future restricted read-only Production assessment access.
- Approve cleanup criteria and any production change window.
