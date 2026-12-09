-- Display date: an optional date the article shows instead of when it was really published.
ALTER TABLE posts ADD COLUMN IF NOT EXISTS display_date DATE;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS posted_at TIMESTAMPTZ;   -- the real moment it went live
UPDATE posts SET posted_at = published_at WHERE posted_at IS NULL AND published_at IS NOT NULL;
