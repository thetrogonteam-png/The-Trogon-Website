-- Briefs show "Tuesday Morning" / "Tuesday Afternoon" instead of a clock time.
ALTER TABLE briefs ADD COLUMN IF NOT EXISTS day_part TEXT CHECK (day_part IN ('morning', 'afternoon'));
