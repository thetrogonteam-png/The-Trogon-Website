-- Articles can appear in more than one section: `section` stays the main one, `extra_sections` lists the others.
ALTER TABLE posts ADD COLUMN IF NOT EXISTS extra_sections TEXT[] NOT NULL DEFAULT '{}';
CREATE INDEX IF NOT EXISTS posts_extra_sections_idx ON posts USING GIN (extra_sections);
-- Photo credit for the lead image (shown small under the caption, as in the print layout).
ALTER TABLE posts ADD COLUMN IF NOT EXISTS cover_credit TEXT;
