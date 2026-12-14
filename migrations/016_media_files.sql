-- Uploaded images and PDFs, kept in the database when no Cloudflare R2 bucket is set up (Vercel has no lasting disk).
CREATE TABLE IF NOT EXISTS media_files (
  key          text PRIMARY KEY,
  content_type text NOT NULL,
  body         bytea NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
