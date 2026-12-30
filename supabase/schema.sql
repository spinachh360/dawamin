-- ============================================================================
-- Dawamin (داومين) Multi-Tenant PostgreSQL Schema with Row-Level Security (RLS)
-- Strict tenant isolation via organization_id (USING + WITH CHECK) on all tables
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Tenants (Organizations)
CREATE TABLE IF NOT EXISTS tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  logo_url TEXT,
  default_locale TEXT NOT NULL DEFAULT 'ar' CHECK (default_locale IN ('ar', 'en')),
  timezone TEXT NOT NULL DEFAULT 'Asia/Bahrain',
  currency TEXT NOT NULL DEFAULT 'BHD',
  grace_period_minutes INTEGER NOT NULL DEFAULT 10,
  early_leave_grace_minutes INTEGER NOT NULL DEFAULT 10,
  overtime_threshold_minutes INTEGER NOT NULL DEFAULT 15,
  late_streak_threshold INTEGER NOT NULL DEFAULT 2,
  rotation_anchor_date DATE NOT NULL DEFAULT CURRENT_DATE,
  rotation_flipped BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Subscriptions
CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  tier TEXT NOT NULL DEFAULT 'pro' CHECK (tier IN ('starter', 'pro', 'enterprise')),
  seat_limit INTEGER NOT NULL DEFAULT 9999,
  price_per_seat NUMERIC(10, 2) NOT NULL DEFAULT 15,
  billing_cycle TEXT NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'yearly')),
  status TEXT NOT NULL DEFAULT 'trialing' CHECK (status IN ('active', 'trialing', 'past_due', 'canceled')),
  trial_ends_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '3 days'),
  current_period_end TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id)
);

-- 3. Branches (with GPS Geofence & Printable QR Token)
CREATE TABLE IF NOT EXISTS branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (latitude >= -90 AND latitude <= 90),
  longitude DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (longitude >= -180 AND longitude <= 180),
  geofence_radius_meters INTEGER NOT NULL DEFAULT 200 CHECK (geofence_radius_meters BETWEEN 25 AND 2000),
  -- False until admin sets workplace location; 0,0 = unset, geofence off.
  location_set BOOLEAN NOT NULL DEFAULT FALSE,
  qr_token TEXT NOT NULL DEFAULT encode(gen_random_bytes(16), 'hex'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Users (RBAC, Hashed Password, Hashed PIN, Device Binding, Weekly Schedule)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES branches(id) ON DELETE SET NULL,
  full_name_ar TEXT NOT NULL,
  full_name_en TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'employee' CHECK (role IN ('super_admin', 'owner', 'hr_manager', 'employee')),
  password_hash TEXT,
  pin_hash TEXT,
  must_change_pin BOOLEAN NOT NULL DEFAULT FALSE,
  zkteco_pin TEXT,
  bound_device_id TEXT,
  base_salary NUMERIC(12, 2) NOT NULL DEFAULT 0,
  overtime_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.50,
  late_deduction_per_minute NUMERIC(8, 2) NOT NULL DEFAULT 0.10,
  annual_leave_balance NUMERIC(5, 2) NOT NULL DEFAULT 21,
  sick_leave_balance NUMERIC(5, 2) NOT NULL DEFAULT 14,
  id_number TEXT,
  id_expiry_date DATE,
  passport_expiry_date DATE,
  contract_expiry_date DATE,
  invite_token TEXT,
  weekly_schedule JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, email)
);

-- 5. Shifts (Templates)
CREATE TABLE IF NOT EXISTS shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  shift_type TEXT NOT NULL DEFAULT 'standard' CHECK (shift_type IN ('standard', 'split', 'overnight')),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  break_start TIME,
  break_end TIME,
  grace_period_minutes INTEGER NOT NULL DEFAULT 10,
  overtime_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.50,
  late_deduction_per_minute NUMERIC(8, 2) NOT NULL DEFAULT 0.10,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Attendance Logs
CREATE TABLE IF NOT EXISTS attendance_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES branches(id) ON DELETE SET NULL,
  shift_id UUID REFERENCES shifts(id) ON DELETE SET NULL,
  work_date DATE NOT NULL,
  clock_in_at TIMESTAMPTZ NOT NULL,
  clock_out_at TIMESTAMPTZ,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  distance_meters INTEGER,
  geofence_status TEXT NOT NULL DEFAULT 'inside' CHECK (geofence_status IN ('inside', 'outside', 'exempt', 'biometric')),
  selfie_url TEXT,
  source TEXT NOT NULL DEFAULT 'gps' CHECK (source IN ('gps', 'offline_sync', 'zkteco_csv', 'manual')),
  status TEXT NOT NULL DEFAULT 'on_time' CHECK (status IN ('on_time', 'late', 'early_leave', 'absent', 'off_day_work', 'missed_punch_out')),
  late_minutes INTEGER NOT NULL DEFAULT 0,
  early_leave_minutes INTEGER NOT NULL DEFAULT 0,
  overtime_minutes INTEGER NOT NULL DEFAULT 0,
  device_id TEXT,
  offline_client_id TEXT,
  adjusted_by TEXT,
  adjusted_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Field Visits
CREATE TABLE IF NOT EXISTS field_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_name TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  check_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  check_out_at TIMESTAMPTZ,
  notes TEXT,
  photo_url TEXT
);

-- 8. Leaves
CREATE TABLE IF NOT EXISTS leaves (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  leave_type TEXT NOT NULL CHECK (leave_type IN ('annual', 'sick', 'unpaid', 'emergency')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  days_count NUMERIC(5, 2) NOT NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Shift Swaps
CREATE TABLE IF NOT EXISTS shift_swaps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  requester_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shift_date DATE NOT NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Alerts & Escalations
CREATE TABLE IF NOT EXISTS alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('LATE_STREAK', 'DEVICE_MISMATCH', 'DOCUMENT_EXPIRY', 'MISSED_PUNCH_OUT')),
  message_ar TEXT NOT NULL,
  message_en TEXT NOT NULL,
  work_date DATE NOT NULL,
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Payroll Runs & Line Items
CREATE TABLE IF NOT EXISTS payroll_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  period_month TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'finalized')),
  total_gross NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_deductions NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_overtime NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_net NUMERIC(14, 2) NOT NULL DEFAULT 0,
  finalized_by TEXT,
  finalized_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, period_month)
);

CREATE TABLE IF NOT EXISTS payroll_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  payroll_run_id UUID NOT NULL REFERENCES payroll_runs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  base_salary NUMERIC(12, 2) NOT NULL,
  worked_days INTEGER NOT NULL DEFAULT 0,
  late_minutes INTEGER NOT NULL DEFAULT 0,
  overtime_minutes INTEGER NOT NULL DEFAULT 0,
  unpaid_leave_days NUMERIC(5, 2) NOT NULL DEFAULT 0,
  overtime_pay NUMERIC(12, 2) NOT NULL DEFAULT 0,
  bonuses NUMERIC(12, 2) NOT NULL DEFAULT 0,
  late_deductions NUMERIC(12, 2) NOT NULL DEFAULT 0,
  unpaid_leave_deductions NUMERIC(12, 2) NOT NULL DEFAULT 0,
  manual_deductions NUMERIC(12, 2) NOT NULL DEFAULT 0,
  net_pay NUMERIC(12, 2) NOT NULL
);

-- 12. Immutable Audit Logs (Append-only)
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  summary TEXT NOT NULL DEFAULT '',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is immutable: % not allowed', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_immutable_audit_logs ON audit_logs;
CREATE TRIGGER trg_immutable_audit_logs
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

-- 13. API Keys & Outbound Webhooks
CREATE TABLE IF NOT EXISTS api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS webhooks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  target_url TEXT NOT NULL,
  events TEXT[] NOT NULL DEFAULT ARRAY['punch.created', 'leave.approved', 'payroll.finalized'],
  secret_hash TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- Row-Level Security (RLS) Policies: USING + WITH CHECK on organization_id
-- ============================================================================
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE field_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE leaves ENABLE ROW LEVEL SECURITY;
ALTER TABLE shift_swaps ENABLE ROW LEVEL SECURITY;
ALTER TABLE alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhooks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_tenants ON tenants;
CREATE POLICY tenant_isolation_tenants ON tenants FOR ALL
  USING (id = (auth.jwt() ->> 'organization_id')::uuid)
  WITH CHECK (id = (auth.jwt() ->> 'organization_id')::uuid);

DROP POLICY IF EXISTS tenant_isolation_subscriptions ON subscriptions;
CREATE POLICY tenant_isolation_subscriptions ON subscriptions FOR ALL
  USING (organization_id = (auth.jwt() ->> 'organization_id')::uuid)
  WITH CHECK (organization_id = (auth.jwt() ->> 'organization_id')::uuid);

DROP POLICY IF EXISTS tenant_isolation_branches ON branches;
CREATE POLICY tenant_isolation_branches ON branches FOR ALL
  USING (organization_id = (auth.jwt() ->> 'organization_id')::uuid)
  WITH CHECK (organization_id = (auth.jwt() ->> 'organization_id')::uuid);

DROP POLICY IF EXISTS tenant_isolation_users ON users;
CREATE POLICY tenant_isolation_users ON users FOR ALL
  USING (organization_id = (auth.jwt() ->> 'organization_id')::uuid)
  WITH CHECK (organization_id = (auth.jwt() ->> 'organization_id')::uuid);

DROP POLICY IF EXISTS tenant_isolation_shifts ON shifts;
CREATE POLICY tenant_isolation_shifts ON shifts FOR ALL
  USING (organization_id = (auth.jwt() ->> 'organization_id')::uuid)
  WITH CHECK (organization_id = (auth.jwt() ->> 'organization_id')::uuid);

DROP POLICY IF EXISTS tenant_isolation_attendance_logs ON attendance_logs;
CREATE POLICY tenant_isolation_attendance_logs ON attendance_logs FOR ALL
  USING (organization_id = (auth.jwt() ->> 'organization_id')::uuid)
  WITH CHECK (organization_id = (auth.jwt() ->> 'organization_id')::uuid);

DROP POLICY IF EXISTS tenant_isolation_field_visits ON field_visits;
CREATE POLICY tenant_isolation_field_visits ON field_visits FOR ALL
  USING (organization_id = (auth.jwt() ->> 'organization_id')::uuid)
  WITH CHECK (organization_id = (auth.jwt() ->> 'organization_id')::uuid);

DROP POLICY IF EXISTS tenant_isolation_leaves ON leaves;
CREATE POLICY tenant_isolation_leaves ON leaves FOR ALL
  USING (organization_id = (auth.jwt() ->> 'organization_id')::uuid)
  WITH CHECK (organization_id = (auth.jwt() ->> 'organization_id')::uuid);

DROP POLICY IF EXISTS tenant_isolation_shift_swaps ON shift_swaps;
CREATE POLICY tenant_isolation_shift_swaps ON shift_swaps FOR ALL
  USING (organization_id = (auth.jwt() ->> 'organization_id')::uuid)
  WITH CHECK (organization_id = (auth.jwt() ->> 'organization_id')::uuid);

DROP POLICY IF EXISTS tenant_isolation_alerts ON alerts;
CREATE POLICY tenant_isolation_alerts ON alerts FOR ALL
  USING (organization_id = (auth.jwt() ->> 'organization_id')::uuid)
  WITH CHECK (organization_id = (auth.jwt() ->> 'organization_id')::uuid);

DROP POLICY IF EXISTS tenant_isolation_payroll_runs ON payroll_runs;
CREATE POLICY tenant_isolation_payroll_runs ON payroll_runs FOR ALL
  USING (organization_id = (auth.jwt() ->> 'organization_id')::uuid)
  WITH CHECK (organization_id = (auth.jwt() ->> 'organization_id')::uuid);

DROP POLICY IF EXISTS tenant_isolation_payroll_items ON payroll_items;
CREATE POLICY tenant_isolation_payroll_items ON payroll_items FOR ALL
  USING (organization_id = (auth.jwt() ->> 'organization_id')::uuid)
  WITH CHECK (organization_id = (auth.jwt() ->> 'organization_id')::uuid);

DROP POLICY IF EXISTS tenant_isolation_audit_logs ON audit_logs;
CREATE POLICY tenant_isolation_audit_logs ON audit_logs FOR ALL
  USING (organization_id = (auth.jwt() ->> 'organization_id')::uuid)
  WITH CHECK (organization_id = (auth.jwt() ->> 'organization_id')::uuid);

DROP POLICY IF EXISTS tenant_isolation_api_keys ON api_keys;
CREATE POLICY tenant_isolation_api_keys ON api_keys FOR ALL
  USING (organization_id = (auth.jwt() ->> 'organization_id')::uuid)
  WITH CHECK (organization_id = (auth.jwt() ->> 'organization_id')::uuid);

DROP POLICY IF EXISTS tenant_isolation_webhooks ON webhooks;
CREATE POLICY tenant_isolation_webhooks ON webhooks FOR ALL
  USING (organization_id = (auth.jwt() ->> 'organization_id')::uuid)
  WITH CHECK (organization_id = (auth.jwt() ->> 'organization_id')::uuid);

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_attendance_org_date ON attendance_logs (organization_id, work_date);
CREATE INDEX IF NOT EXISTS idx_users_org_branch ON users (organization_id, branch_id);
CREATE INDEX IF NOT EXISTS idx_leaves_org_status ON leaves (organization_id, status);
CREATE INDEX IF NOT EXISTS idx_alerts_org_created ON alerts (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_org_created ON audit_logs (organization_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_unique_lower ON users (LOWER(email));
ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_pin BOOLEAN NOT NULL DEFAULT FALSE;
-- Performance indexes (2026-12-30): match actual workspace-load filters/sorts
-- (organization_id + created_at/clock_in_at DESC, user lookups, payroll joins).
CREATE INDEX IF NOT EXISTS idx_attendance_org_clockin ON attendance_logs (organization_id, clock_in_at DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_org_user_date ON attendance_logs (organization_id, user_id, work_date DESC);
CREATE INDEX IF NOT EXISTS idx_users_org_created ON users (organization_id, created_at);
CREATE INDEX IF NOT EXISTS idx_branches_org_created ON branches (organization_id, created_at);
CREATE INDEX IF NOT EXISTS idx_shifts_org ON shifts (organization_id);
CREATE INDEX IF NOT EXISTS idx_field_visits_org_checkin ON field_visits (organization_id, check_in_at DESC);
CREATE INDEX IF NOT EXISTS idx_leaves_org_created ON leaves (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shift_swaps_org_created ON shift_swaps (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payroll_runs_org_period ON payroll_runs (organization_id, period_month DESC);
CREATE INDEX IF NOT EXISTS idx_payroll_items_org_run ON payroll_items (organization_id, payroll_run_id);
CREATE INDEX IF NOT EXISTS idx_payroll_items_org_user ON payroll_items (organization_id, user_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_org ON subscriptions (organization_id);
CREATE INDEX IF NOT EXISTS idx_api_keys_org ON api_keys (organization_id);
CREATE INDEX IF NOT EXISTS idx_webhooks_org ON webhooks (organization_id);
CREATE INDEX IF NOT EXISTS idx_users_email_active ON users (email, is_active);
CREATE INDEX IF NOT EXISTS idx_users_org_active ON users (organization_id, is_active);
CREATE INDEX IF NOT EXISTS idx_users_org_role ON users (organization_id, role);

-- ============================================================================
-- List B edge-case hardening (2026-12-30). All statements are idempotent
-- (IF NOT EXISTS): safe to re-run the whole file in the Supabase SQL editor.
-- ============================================================================

-- Offline punch dedupe: one attendance row per (organization, offline id).
-- NOTE: if duplicate offline_client_id rows already exist, this index
-- creation will fail — delete/merge the duplicates first, then re-run.
CREATE UNIQUE INDEX IF NOT EXISTS idx_attendance_org_offline_client_unique
  ON attendance_logs (organization_id, offline_client_id)
  WHERE offline_client_id IS NOT NULL;

-- Employee soft-delete (archive): row + attendance + payroll history are
-- preserved; archived employees leave the roster and cannot sign in.
ALTER TABLE users ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_users_org_archived ON users (organization_id, archived_at);

-- Per-branch timezone (NULL = use tenant timezone). Column only for now;
-- app wiring (Branch type + UI) is a follow-up.
ALTER TABLE branches ADD COLUMN IF NOT EXISTS timezone TEXT;

-- Organization deletion requests: recorded for manual verification,
-- never an instant delete. Status moves pending -> approved/rejected
-- by support only.
CREATE TABLE IF NOT EXISTS org_deletion_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  requested_by TEXT NOT NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_org_deletion_requests_org_status
  ON org_deletion_requests (organization_id, status);
ALTER TABLE org_deletion_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_org_deletion_requests ON org_deletion_requests;
CREATE POLICY tenant_isolation_org_deletion_requests ON org_deletion_requests FOR ALL
  USING (organization_id = (auth.jwt() ->> 'organization_id')::uuid)
  WITH CHECK (organization_id = (auth.jwt() ->> 'organization_id')::uuid);
