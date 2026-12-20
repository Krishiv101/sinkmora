-- Sinkmora PostgreSQL schema. The server also runs this automatically on startup.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS players (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL,
  friend_code   TEXT NOT NULL UNIQUE,
  token_hash    TEXT NOT NULL UNIQUE,
  profile       JSONB NOT NULL,
  lifetime_depth INTEGER NOT NULL DEFAULT 0,
  best_dive     INTEGER NOT NULL DEFAULT 0,
  best_round    REAL NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS players_lifetime_idx ON players (lifetime_depth DESC);
CREATE INDEX IF NOT EXISTS players_best_dive_idx ON players (best_dive DESC);
CREATE INDEX IF NOT EXISTS players_best_round_idx ON players (best_round DESC);

CREATE TABLE IF NOT EXISTS dives (
  id          BIGSERIAL PRIMARY KEY,
  player_id   UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('solo','multi','daily')),
  theme       TEXT,
  total       INTEGER NOT NULL CHECK (total BETWEEN 0 AND 7000),
  best_round  REAL NOT NULL,
  daily_date  DATE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS dives_daily_idx ON dives (daily_date, total DESC) WHERE daily_date IS NOT NULL;
CREATE INDEX IF NOT EXISTS dives_player_idx ON dives (player_id, created_at DESC);

CREATE TABLE IF NOT EXISTS friends (
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  friend_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, friend_id)
);
