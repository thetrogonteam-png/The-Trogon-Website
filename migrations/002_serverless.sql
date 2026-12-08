-- Substack export zips are kept here between "preview" and "import" (works on serverless hosts).
CREATE TABLE import_uploads (
  token      TEXT PRIMARY KEY,
  data       BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
