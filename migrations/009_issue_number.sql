-- Issue number, shown next to the date in the article header ("Issue #10").
ALTER TABLE posts ADD COLUMN IF NOT EXISTS issue_number INT;
