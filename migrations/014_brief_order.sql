-- Order of briefs posted for the same date and time of day (higher shows first)
ALTER TABLE briefs ADD COLUMN IF NOT EXISTS slot_order int NOT NULL DEFAULT 0;
