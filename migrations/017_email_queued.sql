-- An article's email is queued exactly once: at the moment it first goes live (publish now, or its scheduled time).
-- The sender only looks at queued articles, so editing or re-saving a live article can never send an email.
ALTER TABLE posts ADD COLUMN IF NOT EXISTS email_queued_at timestamptz;
