-- Staff break recording on attendance_logs
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS break_started_at TIMESTAMPTZ;
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS break_ended_at TIMESTAMPTZ;
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS break_minutes INTEGER NOT NULL DEFAULT 0;
