// PostgreSQL persistence. Schema is created automatically on startup
// (idempotent), and also shipped as server/schema.sql for manual setup.
import pg from 'pg';
import { normalizeProfile, type ProfileData } from '@sinkmora/shared';
import type { BoardEntry, BoardKind, DiveRow, PlayerRow, Store } from './types';

export const SCHEMA = `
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
`;

interface Row {
  id: string;
  name: string;
  friend_code: string;
  token_hash: string;
  profile: ProfileData;
  created_at: Date;
}

const toPlayer = (r: Row): PlayerRow => ({
  id: r.id,
  name: r.name,
  friendCode: r.friend_code,
  tokenHash: r.token_hash,
  profile: normalizeProfile(r.profile),
  createdAt: new Date(r.created_at).getTime(),
});

const toEntry = (r: { id: string; name: string; profile: ProfileData; value: number | string }): BoardEntry => {
  const e = normalizeProfile(r.profile).equipped;
  return { playerId: r.id, name: r.name, title: e.title, frame: e.frame, suit: e.suit, value: Number(r.value) };
};

export class PgStore implements Store {
  readonly kind = 'postgres' as const;
  private pool: pg.Pool;

  constructor(connectionString: string) {
    const ssl = /sslmode=require/.test(connectionString) || process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : undefined;
    this.pool = new pg.Pool({ connectionString, ssl, max: 10 });
  }

  async init() {
    await this.pool.query('CREATE EXTENSION IF NOT EXISTS pgcrypto');
    await this.pool.query(SCHEMA);
  }

  async close() {
    await this.pool.end();
  }

  async createPlayer(name: string, tokenHash: string, friendCode: string, profile: ProfileData) {
    const { rows } = await this.pool.query<Row>(
      `INSERT INTO players (name, token_hash, friend_code, profile) VALUES ($1,$2,$3,$4) RETURNING *`,
      [name, tokenHash, friendCode, profile],
    );
    return toPlayer(rows[0]);
  }

  async getPlayer(id: string) {
    const { rows } = await this.pool.query<Row>(`SELECT * FROM players WHERE id = $1`, [id]);
    return rows[0] ? toPlayer(rows[0]) : null;
  }

  async getPlayerByToken(tokenHash: string) {
    const { rows } = await this.pool.query<Row>(`SELECT * FROM players WHERE token_hash = $1`, [tokenHash]);
    return rows[0] ? toPlayer(rows[0]) : null;
  }

  async getPlayerByFriendCode(code: string) {
    const { rows } = await this.pool.query<Row>(`SELECT * FROM players WHERE friend_code = $1`, [code]);
    return rows[0] ? toPlayer(rows[0]) : null;
  }

  async renamePlayer(id: string, name: string) {
    await this.pool.query(`UPDATE players SET name = $2 WHERE id = $1`, [id, name]);
  }

  async mutateProfile<T>(id: string, fn: (p: ProfileData) => { profile: ProfileData; result: T }): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query<Row>(`SELECT * FROM players WHERE id = $1 FOR UPDATE`, [id]);
      if (!rows[0]) throw new Error('player_not_found');
      const { profile, result } = fn(normalizeProfile(rows[0].profile));
      await client.query(
        `UPDATE players SET profile = $2, lifetime_depth = $3, best_dive = $4, best_round = $5 WHERE id = $1`,
        [id, profile, profile.stats.lifetimeDepth, profile.stats.bestDive, profile.stats.bestRound],
      );
      await client.query('COMMIT');
      return result;
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  async recordDive(d: DiveRow) {
    await this.pool.query(
      `INSERT INTO dives (player_id, kind, theme, total, best_round, daily_date, created_at) VALUES ($1,$2,$3,$4,$5,$6,to_timestamp($7/1000.0))`,
      [d.playerId, d.kind, d.theme, d.total, d.bestRound, d.dateKey, d.createdAt],
    );
  }

  async leaderboard(board: BoardKind, opts: { dateKey?: string; playerId?: string; limit: number }) {
    const limit = Math.min(100, Math.max(1, opts.limit));
    let sql: string;
    let params: unknown[];
    switch (board) {
      case 'lifetime':
        sql = `SELECT id, name, profile, lifetime_depth AS value FROM players WHERE lifetime_depth > 0 ORDER BY lifetime_depth DESC, created_at LIMIT $1`;
        params = [limit];
        break;
      case 'dive':
        sql = `SELECT id, name, profile, best_dive AS value FROM players WHERE best_dive > 0 ORDER BY best_dive DESC, created_at LIMIT $1`;
        params = [limit];
        break;
      case 'round':
        sql = `SELECT id, name, profile, best_round AS value FROM players WHERE best_round > 0 ORDER BY best_round DESC, created_at LIMIT $1`;
        params = [limit];
        break;
      case 'daily':
        sql = `SELECT p.id, p.name, p.profile, MAX(d.total) AS value FROM dives d JOIN players p ON p.id = d.player_id
               WHERE d.kind = 'daily' AND d.daily_date = $1 GROUP BY p.id HAVING MAX(d.total) > 0 ORDER BY value DESC LIMIT $2`;
        params = [opts.dateKey, limit];
        break;
      case 'friends':
        if (!opts.playerId) return [];
        sql = `SELECT id, name, profile, best_dive AS value FROM players
               WHERE id = $1 OR id IN (SELECT friend_id FROM friends WHERE player_id = $1)
               ORDER BY best_dive DESC LIMIT $2`;
        params = [opts.playerId, limit];
        break;
    }
    const { rows } = await this.pool.query(sql, params);
    return rows.map(toEntry);
  }

  async addFriend(playerId: string, friendId: string) {
    await this.pool.query(
      `INSERT INTO friends (player_id, friend_id) VALUES ($1,$2), ($2,$1) ON CONFLICT DO NOTHING`,
      [playerId, friendId],
    );
  }

  async listFriends(playerId: string) {
    const { rows } = await this.pool.query<{ id: string; name: string; friend_code: string }>(
      `SELECT p.id, p.name, p.friend_code FROM friends f JOIN players p ON p.id = f.friend_id WHERE f.player_id = $1 ORDER BY p.name`,
      [playerId],
    );
    return rows.map((r) => ({ id: r.id, name: r.name, friendCode: r.friend_code }));
  }
}
