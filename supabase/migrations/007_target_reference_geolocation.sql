alter table targets
  add column if not exists reference_latitude double precision,
  add column if not exists reference_longitude double precision,
  add column if not exists reference_location_accuracy_meters double precision,
  add column if not exists reference_location_captured_at timestamptz;
