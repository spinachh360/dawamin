# Dawamin (داومين)

Arabic-first, RTL/LTR bilingual multi-tenant B2B SaaS platform for workforce attendance, shift management, leaves, and automated payroll — built as an installable Progressive Web App (PWA).

## Key Features
- **Arabic-First RTL / English LTR:** Logical CSS properties (`ps-`, `pe-`, `ms-`, `me-`) with instant language switching.
- **Attendance & Verification Engine:** GPS geofence validation, optional verification selfie, 1-to-1 anti-buddy-punching device binding, consecutive lateness escalation, and offline punch queuing (`IndexedDB` / `localStorage`) with automatic sync.
- **Shifts, Leaves & Field Visits:** Standard, split (single-punch), overnight, and bi-weekly alternating schedules, shift-swap workflows, leave requests, client-site field visits, and ZKTeco biometric CSV import.
- **Automated Payroll:** Monthly payroll calculation (overtime multipliers, late deductions, unpaid leaves, bonuses) with printable bilingual payslips and CSV exports.
- **Multi-Tenant PostgreSQL:** Schema in [`supabase/schema.sql`](supabase/schema.sql) with `organization_id` on every tenant table and audit logging, plus a zero-config local/demo mode for instant operation. See "Tenant isolation" below for exactly how isolation is enforced.
- **4-Tier SaaS Billing:** Free (up to 3 employees + 3-day full trial), Starter, Growth, and Enterprise.

## Getting Started

```bash
npm install
npm test
npm run dev
```

Open `http://localhost:3000` and click **Try Live Demo Preview** to explore the pre-seeded workspace.

## Tenant isolation (how it actually works)

Be precise here, because the marketing version is wrong:

- The server talks to Supabase with the **service-role key**, which **bypasses
  Row-Level Security**. RLS policies in `supabase/schema.sql` are
  defense-in-depth for any future anon/authenticated-key access; they are
  **not** the active enforcement layer today.
- The active enforcement is **application-level org filtering**: the session
  carries `organizationId`, and every store query in
  `src/lib/server/supabaseStore.ts` filters or stamps `organization_id` with
  it. A static test (`src/lib/server/__tests__/orgIsolation.test.ts`) fails CI
  if a new store call forgets the org filter (allowlisted exceptions are
  commented there: tenant creation, tenant-by-id, pre-auth email lookup).
- Never expose the service-role key to the browser, and never accept an
  organization id from the client as authority — it must come from the session.

## API error codes

Routes return `{ error, errorCode }`. `error` is a generic English message
(raw/internal errors are logged server-side only, never returned). Clients
should map `errorCode` to localized text; Arabic strings below are new and
need a native-speaker check before release.

| errorCode | English | Arabic (needs vetting) |
|---|---|---|
| `RATE_LIMITED` | Too many requests. Try again later. | طلبات كثيرة جداً. حاول مرة أخرى لاحقاً. |
| `INTERNAL_ERROR` | Something went wrong. Please try again. | حدث خطأ ما. حاول مرة أخرى. |
| `INVALID_SIGNUP` / `SIGNUP_FAILED` | Could not create account. | تعذّر إنشاء الحساب. |
| `EMAIL_ALREADY_EXISTS` | An account with this email already exists. | يوجد حساب بهذا البريد الإلكتروني. |
| `PASSWORD_RESET_NOT_ENABLED` | Password reset is not enabled. Contact your admin. | إعادة تعيين كلمة المرور غير مفعّلة. تواصل مع الإدارة. |
| `WORKSPACE_LOAD_FAILED` | Failed to load workspace. | تعذّر تحميل مساحة العمل. |
| `INVALID_SYNC_QUEUE` / `INVALID_SYNC_PAYLOAD` | Invalid sync payload. | بيانات مزامنة غير صالحة. |
| `PAYROLL_FAILED` | Payroll operation failed. | فشلت عملية الرواتب. |
| `BILLING_NOT_ENABLED` | Billing is not enabled yet. | الفوترة غير مفعّلة بعد. |
| `REASON_REQUIRED` | Leave reason is required. | سبب الإجازة مطلوب. |
| `INVALID_DATE_RANGE` | Invalid date range. | نطاق تاريخ غير صالح. |
| `INVALID_LEAVE_TYPE` | Invalid leave type. | نوع إجازة غير صالح. |
| `LEAVE_SUBMIT_FAILED` / `LEAVE_UPDATE_FAILED` | Leave request failed. | فشل طلب الإجازة. |
| `INVALID_FIELD_VISIT` / `FIELD_VISIT_FAILED` | Field visit failed. | فشلت الزيارة الميدانية. |
| `INVALID_SHIFT_SWAP` / `SHIFT_SWAP_FAILED` | Shift swap failed. | فشل طلب تبديل المناوبة. |
| `INVALID_WEBHOOK_URL` / `WEBHOOK_FAILED` | Invalid webhook URL. | رابط Webhook غير صالح. |
| `DEMO_FAILED` | Could not start demo. | تعذّر بدء العرض التجريبي. |

## Operations

- Backups, PITR checks, restore steps, org export, and Sentry setup:
  [`docs/backup-and-restore.md`](docs/backup-and-restore.md). The Supabase
  plan/backup status cannot be verified from code — check the dashboard.
- CI (`.github/workflows/ci.yml`) runs `npm ci`, `tsc --noEmit`, and vitest.
