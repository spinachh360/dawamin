# Performance, scaling & motion rules (applied 2026-12-30)

Source: design/engineering video rules reviewed 2026-12-30 (transition design,
alignment lines, micro-interactions, vibe-coded scaling, feel-instant prompts).

## Applied
- **N+1 / repeated work**: workspace load already fetched 15 tables in parallel
  (`Promise.all` in `dbLoadWorkspace`). Payroll items were grouped with a
  filter-per-run (O(runs × items)); now grouped once into a Map.
  Login email lookup switched `ilike` → `eq` on the normalized address so the
  `LOWER(email)` unique index applies.
- **Indexes** (`supabase/schema.sql`): added org-scoped indexes matching the
  actual filters/sorts — attendance (org, clock_in DESC) and
  (org, user, work_date DESC), users/branches (org, created_at), shifts,
  field visits, leaves, shift swaps, payroll runs/items, subscriptions,
  api_keys, webhooks. Re-run schema.sql in Supabase to create them
  (`IF NOT EXISTS`, safe to re-run).
- **Caching rarely-changing data**: tenant/subscription/branches/shifts are
  cached in-process 15s (`loadStaticWorkspace`), invalidated on tenant/branch
  writes in the same instance. Attendance, leaves, alerts, users (PIN hashes,
  device binding) are never cached.
- **Lazy images**: tenant logo (`BrandLogoBadge`) loads lazy + async decode.
  No other below-fold `<img>` exists; selfie is a local data URL preview.
- **Optimistic UI**: leave approve/reject and alert mark-reviewed update the
  screen instantly and roll back with a toast if the server refuses.
  Punch is deliberately NOT optimistic — geofence/device checks are
  server-decided (Batch 2.5); the button morphs to progress → check instead.
- **Background work**: offline punches already queue client-side and sync via
  `/api/attendance/sync` (sequential by design — punch order per employee
  matters). Payroll calculation is a single server request; ZKTeco import is
  bounded CSV parsing. No queue infrastructure exists yet; add one before
  real webhook dispatch/email sending lands (currently not dispatched).
- **Alignment lines**: components already use logical properties only
  (no ml/mr/pl/pr/left/right utilities — RTL-safe). Sidebar nav icon column
  is fixed-width shrink-0 so labels share one line; list rows share card
  padding lines. Target ≤3 alignment lines per component on new screens.
- **Transitions** (`globals.css`, reduced-motion respected): press squash
  (scale .97), stagger-in lists (30ms steps, capped), skeleton handoff
  (Admin/Staff loading now render `WorkspaceSkeleton`, not plain text),
  ring-to-check success, hold-to-confirm for branch/staff deletes
  (fill while holding, drains/cancels on early release, keyboard hold works),
  origin-aware menu utility for future menus.
- **Skipped**: magnetic button (desktop hover; mobile-first product),
  search-expand (no search field exists), toggle squash utility is defined
  but unused (no switch component yet), edge glow/odometer/text morph
  (no live-updating numbers on screen; add when a live counter ships).

## Load-test readiness (not yet run — no results claimed)
Before onboarding a large tenant, run against a staging deploy with seeded
data (e.g. k6 or autocannon, from a machine that is not production):
1. `GET /api/workspace` at 10 / 100 / 500 concurrent authenticated sessions —
   watch p95 latency and Supabase REST errors; this is the heaviest read.
2. `POST /api/attendance/punch` burst at shift start (all staff within
   5 minutes) — rate limits must throttle abuse without blocking legit punches.
3. `POST /api/attendance/sync` with a 100-item offline queue.
4. Payroll calculate for the largest tenant size you plan to sell.
Record: p50/p95, error rate, which endpoint saturates first. Horizontal
scaling is provided by the host (serverless) + Supabase; the in-process
static cache and rate limiter are per-instance, which is acceptable at
current scale and must be revisited (shared store) before multi-instance
guarantees are promised.
