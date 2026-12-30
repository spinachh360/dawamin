# Backup & Restore (Supabase)

> **Honesty note:** the Supabase plan tier, backup retention, and whether
> Point-in-Time Recovery (PITR) is enabled **cannot be verified from this
> codebase** — they live in the Supabase dashboard/billing. Nothing in this
> repo turns backups on. A human with project-owner access must check the
> steps below and record the result (date + plan + retention) here.

## 1. Check what backups actually exist (do this first)

1. Supabase Dashboard → your project → **Database → Backups**.
2. Note: plan tier, whether daily backups are listed, and the retention window.
   - Free tier: no downloadable daily backups / no PITR (verify in dashboard —
     Supabase changes plan details; trust the dashboard, not this doc).
   - Pro and above: daily backups with a retention window; PITR is a paid
     add-on that must be explicitly enabled.
3. **Database → Backups → Point in Time**: confirm PITR is ON if the business
   cannot afford to lose up to a day of attendance/payroll data. If it is off,
   the recovery point objective (RPO) is the last daily backup — say that out
   loud to the owner before an incident, not after.
4. Record the findings at the bottom of this file.

## 2. Restore procedure

Restoring is destructive and owner-only. Do not improvise during an incident.

1. **Stop writes first:** put the app in maintenance / scale the service to 0
   (or revoke the service-role key) so nothing writes during the restore.
2. In the dashboard (**Database → Backups**), pick the backup (or PITR
   timestamp) from *before* the incident. Prefer restoring into a **new
   project/branch first** and sanity-checking row counts per organization
   (`select organization_id, count(*) from users group by 1;` etc.) before
   pointing production at it.
3. If restoring in place, understand it overwrites the whole database —
   every tenant, not just the affected one. For a single-org incident, a
   full restore is usually the wrong tool; see org export below.
4. After restore: update `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` in the
   deployment env if the project changed, redeploy, then verify: login,
   workspace load, one punch, payroll list. Rotate the service-role key if it
   was exposed during the incident.
5. Write down what was lost between the restore point and the incident, and
   tell affected organizations plainly.

## 3. Per-organization export (single-tenant recovery / offboarding)

The org export (admin-triggered JSON/CSV export of one organization's data)
is the right tool for: a single tenant's data mistake, offboarding/data
portability requests, and pre-restore snapshots of one org.

- Export **before** risky operations (bulk import, payroll finalize, tenant
  deletion) and keep the file outside Supabase (it is not a backup if it lives
  only in the same project).
- Treat exports as sensitive: they contain employee PII and payroll figures.
  Store encrypted, limit who can download, delete when no longer needed.
- An export is **not** a substitute for database backups: it does not capture
  auth secrets/PIN hashes for re-import as-is, and re-importing is manual.
  Route: `GET /api/workspace/export` (admin session + PIN gate, 5/hr). Deletion requests: `POST /api/workspace/deletion-request` with `{confirmation:"DELETE"}` — recorded for manual processing, never instant.

## 4. Error monitoring (Sentry) — not yet wired

API routes now emit structured JSON errors via `src/lib/server/log.ts`
(route, organization id, error name/message — no PII/secrets), visible in the
host's logs (e.g. Cloud Run → Logs). Sentry is intentionally **not** a hard
dependency. To enable it:

1. `npm install @sentry/nextjs` and run its wizard, **or** hand-roll init
   gated on `process.env.SENTRY_DSN` so local/demo runs stay clean.
2. Forward from `logRouteError` with the same redacted fields; scrub request
   bodies/headers (PINs, passwords, session cookies must never leave).
3. Set `SENTRY_DSN` in the deployment env only; verify a test error arrives
   and contains no PII before calling it done.

## 5. Verification log

| Date | Checked by | Plan | Daily backups | PITR | Retention |
|------|-----------|------|---------------|------|-----------|
| _not yet checked_ | | | | | |
