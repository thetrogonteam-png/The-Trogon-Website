-- The Trogon: initial schema

CREATE TABLE users (
  id              SERIAL PRIMARY KEY,
  email           TEXT NOT NULL UNIQUE,
  name            TEXT,
  password_hash   TEXT,
  role            TEXT NOT NULL DEFAULT 'reader' CHECK (role IN ('admin','reader')),
  plan            TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free','paid','comp')),
  stripe_customer_id TEXT,
  email_pref      TEXT NOT NULL DEFAULT 'all' CHECK (email_pref IN ('all','following','none')),
  push_pref       BOOLEAN NOT NULL DEFAULT TRUE,
  banned          BOOLEAN NOT NULL DEFAULT FALSE,
  source          TEXT NOT NULL DEFAULT 'signup',
  unsubscribe_token TEXT NOT NULL UNIQUE,
  email_verified_at TIMESTAMPTZ,
  last_seen_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX users_created_idx ON users (created_at);

CREATE TABLE sessions (
  token_hash  TEXT PRIMARY KEY,
  user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

CREATE TABLE login_tokens (
  token_hash  TEXT PRIMARY KEY,
  email       TEXT NOT NULL,
  purpose     TEXT NOT NULL CHECK (purpose IN ('login','reset')),
  next_path   TEXT,
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE posts (
  id              SERIAL PRIMARY KEY,
  slug            TEXT NOT NULL UNIQUE,
  title           TEXT NOT NULL DEFAULT '',
  subtitle        TEXT NOT NULL DEFAULT '',
  section         TEXT NOT NULL DEFAULT 'israel',
  content_json    JSONB,
  content_html    TEXT NOT NULL DEFAULT '',
  cover_image     TEXT,
  cover_caption   TEXT,
  status          TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','published')),
  published_at    TIMESTAMPTZ,
  scheduled_at    TIMESTAMPTZ,
  pinned          BOOLEAN NOT NULL DEFAULT FALSE,
  seo_title       TEXT,
  seo_description TEXT,
  social_image    TEXT,
  send_email      BOOLEAN NOT NULL DEFAULT TRUE,
  send_push       BOOLEAN NOT NULL DEFAULT TRUE,
  email_sent_at   TIMESTAMPTZ,
  push_sent_at    TIMESTAMPTZ,
  paid_only       BOOLEAN NOT NULL DEFAULT FALSE,
  source          TEXT NOT NULL DEFAULT 'editor',
  source_id       TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  search          TSVECTOR GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(title,'')), 'A') ||
    setweight(to_tsvector('english', coalesce(subtitle,'')), 'B') ||
    setweight(to_tsvector('english', regexp_replace(coalesce(content_html,''), '<[^>]+>', ' ', 'g')), 'C')
  ) STORED
);
CREATE INDEX posts_pub_idx ON posts (status, published_at DESC);
CREATE INDEX posts_section_idx ON posts (section, published_at DESC);
CREATE INDEX posts_search_idx ON posts USING GIN (search);
CREATE UNIQUE INDEX posts_source_idx ON posts (source, source_id) WHERE source_id IS NOT NULL;

CREATE TABLE revisions (
  id           SERIAL PRIMARY KEY,
  post_id      INT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  subtitle     TEXT NOT NULL,
  content_json JSONB,
  content_html TEXT NOT NULL,
  reason       TEXT NOT NULL DEFAULT 'autosave',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX revisions_post_idx ON revisions (post_id, created_at DESC);

CREATE TABLE comments (
  id          SERIAL PRIMARY KEY,
  post_id     INT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  parent_id   INT REFERENCES comments(id) ON DELETE CASCADE,
  body        TEXT NOT NULL,
  deleted_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX comments_post_idx ON comments (post_id, created_at);

CREATE TABLE saves (
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id    INT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);

CREATE TABLE follows (
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  section    TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, section)
);

CREATE TABLE reading_history (
  user_id  INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id  INT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  read_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);

-- Privacy-friendly analytics: no IPs stored, visitor = daily-salted hash
CREATE TABLE events (
  id          BIGSERIAL PRIMARY KEY,
  kind        TEXT NOT NULL CHECK (kind IN ('view','read')),
  post_id     INT REFERENCES posts(id) ON DELETE CASCADE,
  path        TEXT NOT NULL,
  referrer    TEXT,
  visitor     TEXT NOT NULL,
  day         DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX events_day_idx ON events (day, kind);
CREATE INDEX events_post_idx ON events (post_id, kind);
CREATE UNIQUE INDEX events_dedupe_idx ON events (kind, path, visitor, day);

CREATE TABLE briefs (
  id           SERIAL PRIMARY KEY,
  title        TEXT NOT NULL,
  body         TEXT NOT NULL,
  published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  source       TEXT NOT NULL DEFAULT 'manual',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX briefs_pub_idx ON briefs (published_at DESC);

CREATE TABLE pages (
  slug         TEXT PRIMARY KEY,
  title        TEXT NOT NULL,
  content_json JSONB,
  content_html TEXT NOT NULL DEFAULT '',
  in_footer    BOOLEAN NOT NULL DEFAULT TRUE,
  sort         INT NOT NULL DEFAULT 0,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE email_sends (
  id          SERIAL PRIMARY KEY,
  post_id     INT REFERENCES posts(id) ON DELETE SET NULL,
  subject     TEXT NOT NULL,
  recipients  INT NOT NULL DEFAULT 0,
  sent        INT NOT NULL DEFAULT 0,
  failed      INT NOT NULL DEFAULT 0,
  started_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ
);

CREATE TABLE push_subscriptions (
  id         SERIAL PRIMARY KEY,
  user_id    INT REFERENCES users(id) ON DELETE CASCADE,
  endpoint   TEXT NOT NULL UNIQUE,
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE uploads (
  id            SERIAL PRIMARY KEY,
  path          TEXT NOT NULL UNIQUE,
  original_name TEXT,
  mime          TEXT NOT NULL,
  bytes         INT NOT NULL,
  width         INT,
  height        INT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value JSONB NOT NULL
);
