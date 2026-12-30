-- Dawamin branch location: run once in Supabase SQL editor.
-- Existing branches become location_set = FALSE (admin must confirm/set
-- workplace location; geofence is not enforced until then). This kills the
-- silent Manama default. Code also works pre-migration via 0,0 sentinel.
ALTER TABLE branches ADD COLUMN IF NOT EXISTS location_set BOOLEAN NOT NULL DEFAULT FALSE;
DO $$ BEGIN
  ALTER TABLE branches ADD CONSTRAINT branches_latitude_range CHECK (latitude >= -90 AND latitude <= 90);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE branches ADD CONSTRAINT branches_longitude_range CHECK (longitude >= -180 AND longitude <= 180);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE branches ADD CONSTRAINT branches_radius_range CHECK (geofence_radius_meters BETWEEN 25 AND 2000);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
