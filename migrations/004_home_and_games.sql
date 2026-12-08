-- Home page layouts: one draft, one published, and older published versions kept for restoring.
CREATE TABLE home_layouts (
  id           SERIAL PRIMARY KEY,
  data         JSONB NOT NULL,
  status       TEXT NOT NULL CHECK (status IN ('draft','published','archived')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX home_layouts_one_draft ON home_layouts (status) WHERE status IN ('draft','published');

-- Best game scores, per account.
CREATE TABLE game_scores (
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game       TEXT NOT NULL,
  level      TEXT NOT NULL,
  best       INT NOT NULL DEFAULT 0,
  plays      INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, game, level)
);
