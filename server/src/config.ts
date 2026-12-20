import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));

export interface Config {
  port: number;
  databaseUrl: string | null;
  dataFile: string;
  clientDist: string;
  /** multiply every game timer by this (tests use a small value) */
  timeScale: number;
  /** seconds a disconnected player keeps their seat */
  reconnectGraceSec: number;
  corsOrigin: string | null;
  trustProxy: boolean;
  /** new guest accounts allowed per IP per minute */
  guestRateLimit: number;
}

export function loadConfig(overrides: Partial<Config> = {}): Config {
  const env = process.env;
  return {
    port: Number(env.PORT ?? 8787),
    databaseUrl: env.DATABASE_URL || null,
    dataFile: env.DATA_FILE ?? resolve(here, '../data/dev-db.json'),
    clientDist: env.CLIENT_DIST ?? resolve(here, '../../client/dist'),
    timeScale: Number(env.TIME_SCALE ?? 1),
    reconnectGraceSec: Number(env.RECONNECT_GRACE_SEC ?? 90),
    corsOrigin: env.CORS_ORIGIN || null,
    trustProxy: env.TRUST_PROXY === 'true',
    guestRateLimit: Number(env.GUEST_RATE_LIMIT ?? 10),
    ...overrides,
  };
}
