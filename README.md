# Dawamin (داومين)

Arabic-first, RTL/LTR bilingual multi-tenant B2B SaaS platform for workforce attendance, shift management, leaves, and automated payroll — built as an installable Progressive Web App (PWA).

## Key Features
- **Arabic-First RTL / English LTR:** Logical CSS properties (`ps-`, `pe-`, `ms-`, `me-`) with instant language switching.
- **Attendance & Verification Engine:** GPS geofence validation, optional verification selfie, 1-to-1 anti-buddy-punching device binding, consecutive lateness escalation, and offline punch queuing (`IndexedDB` / `localStorage`) with automatic sync.
- **Shifts, Leaves & Field Visits:** Standard, split (single-punch), overnight, and bi-weekly alternating schedules, shift-swap workflows, leave requests, client-site field visits, and ZKTeco biometric CSV import.
- **Automated Payroll:** Monthly payroll calculation (overtime multipliers, late deductions, unpaid leaves, bonuses) with printable bilingual payslips and CSV exports.
- **Multi-Tenant PostgreSQL + RLS:** Schema in [`supabase/schema.sql`](supabase/schema.sql) with `organization_id` Row-Level Security and immutable audit logging, plus a zero-config `LocalDemoRepository` for instant local/demo operation.
- **4-Tier SaaS Billing:** Free (up to 3 employees + 3-day full trial), Starter, Growth, and Enterprise.

## Getting Started

```bash
npm install
npm test
npm run dev
```

Open `http://localhost:3000` and click **Try Live Demo Preview** to explore the pre-seeded workspace.
