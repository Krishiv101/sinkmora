// Runs the PostgreSQL store against a real Postgres server.
// Uses DATABASE_URL_TEST if provided, otherwise boots an embedded Postgres.
import { chmodSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { applyDive, newProfile } from '@sinkmora/shared';
import { PgStore } from '../src/store/pgStore';

let pgServer: { stop(): Promise<void> } | null = null;
let url = process.env.DATABASE_URL_TEST ?? '';
let store: PgStore;
let available = true;

beforeAll(async () => {
  if (!url) {
    try {
      const { default: EmbeddedPostgres } = await import('embedded-postgres');
      const dir = mkdtempSync(join(tmpdir(), 'ddpg-'));
      chmodSync(dir, 0o777); // initdb may run as a non-root user
      const port = 15432 + Math.floor(Math.random() * 1000);
      const pg = new EmbeddedPostgres({ databaseDir: join(dir, 'data'), user: 'dd', password: 'dd', port, persistent: false, onLog: () => {} });
      await pg.initialise();
      await pg.start();
      await pg.createDatabase('sinkmora');
      pgServer = pg;
      url = `postgres://dd:dd@localhost:${port}/sinkmora`;
    } catch (e) {
      console.warn('Postgres unavailable, skipping:', (e as Error).message);
      available = false;
      return;
    }
  }
  store = new PgStore(url);
  await store.init();
  await store.init(); // schema creation is idempotent
}, 120000);

afterAll(async () => {
  await store?.close();
  await pgServer?.stop();
});

describe('PgStore', () => {
  it('creates players, mutates profiles atomically, ranks leaderboards', async () => {
    if (!available) return;
    const a = await store.createPlayer('Alpha', 'hash-a', '111111', newProfile());
    const b = await store.createPlayer('Bravo', 'hash-b', '222222', newProfile());
    expect((await store.getPlayerByToken('hash-a'))!.id).toBe(a.id);
    expect((await store.getPlayerByFriendCode('222222'))!.name).toBe('Bravo');

    const rounds = (x: number) => Array.from({ length: 7 }, () => ({ type: 'color' as const, accuracy: x }));
    // concurrent mutations must not lose updates
    await Promise.all(
      [80, 60, 90].map((acc) =>
        store.mutateProfile(a.id, (p) => {
          const out = applyDive(p, { kind: 'daily', theme: null, total: acc * 70, rounds: rounds(acc), dateKey: '2026-12-19' });
          return { profile: out.profile, result: null };
        }),
      ),
    );
    const a2 = (await store.getPlayer(a.id))!;
    expect(a2.profile.stats.dives).toBe(3);
    expect(a2.profile.stats.lifetimeDepth).toBe(80 * 70 + 60 * 70 + 90 * 70);
    expect(a2.profile.stats.bestDive).toBe(6300);

    await store.mutateProfile(b.id, (p) => ({ profile: applyDive(p, { kind: 'solo', theme: 'pattern', total: 6500, rounds: rounds(93) }).profile, result: null }));
    for (const total of [5600, 4200, 6300]) {
      await store.recordDive({ playerId: a.id, kind: 'daily', theme: null, total, bestRound: 90, dateKey: '2026-12-19', createdAt: Date.now() });
    }

    const dive = await store.leaderboard('dive', { limit: 10 });
    expect(dive.map((e) => [e.name, e.value])).toEqual([
      ['Bravo', 6500],
      ['Alpha', 6300],
    ]);
    const lifetime = await store.leaderboard('lifetime', { limit: 10 });
    expect(lifetime[0]).toMatchObject({ name: 'Alpha', value: 16100 });
    const round = await store.leaderboard('round', { limit: 10 });
    expect(round[0]).toMatchObject({ name: 'Bravo', value: 93 });
    const daily = await store.leaderboard('daily', { dateKey: '2026-12-19', limit: 10 });
    expect(daily).toEqual([expect.objectContaining({ name: 'Alpha', value: 6300 })]);

    await store.addFriend(a.id, b.id);
    await store.addFriend(a.id, b.id);
    expect((await store.listFriends(b.id)).map((f) => f.name)).toEqual(['Alpha']);
    const friends = await store.leaderboard('friends', { playerId: a.id, limit: 10 });
    expect(friends.map((f) => f.name)).toEqual(['Bravo', 'Alpha']);

    await store.renamePlayer(a.id, 'Alpha Two');
    expect((await store.getPlayer(a.id))!.name).toBe('Alpha Two');
  }, 60000);
});

describe('full app on PostgreSQL', () => {
  it('plays a solo dive end to end and persists the result', async () => {
    if (!available) return;
    const { createApp } = await import('../src/app');
    const { TestClient } = await import('./helpers');
    const { solutionFor } = await import('@sinkmora/shared');
    const app = await createApp({ timeScale: 0.04, databaseUrl: url, clientDist: '/nonexistent', guestRateLimit: 1000 });
    const port = await app.listen(0);
    expect(app.store.kind).toBe('postgres');
    const c = await TestClient.guest(`http://localhost:${port}`, 'Pg Diver');
    c.send({ t: 'startSolo', kind: 'solo', settings: { mode: { kind: 'themed', theme: 'gradient' } } });
    for (let r = 0; r < 7; r++) {
      const s = await c.waitState((st) => st.phase === 'answer' && st.round === r);
      c.send({ t: 'submit', gameId: s.gameId, round: r, answer: solutionFor(s.challenge!) });
    }
    await c.waitMsg((m) => m.t === 'rewards');
    const me = await c.api('/api/me');
    expect(me.body.player.profile.stats.bestDive).toBe(7000);
    const lb = await c.api('/api/leaderboard/dive');
    expect(lb.body.entries.some((e: { name: string }) => e.name === 'Pg Diver')).toBe(true);
    c.close();
    await app.close();
  }, 60000);
});
