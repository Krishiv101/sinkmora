import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { generateDive, solutionFor, dailyKey, dailySeed, type Challenge, type RoomState } from '@sinkmora/shared';
import { createApp, type App } from '../src/app';
import { FileStore } from '../src/store/fileStore';
import { TestClient } from './helpers';

const SCALE = 0.04;
let app: App;
let base: string;
let dataFile: string;

beforeAll(async () => {
  dataFile = join(mkdtempSync(join(tmpdir(), 'dd-')), 'db.json');
  app = await createApp({ timeScale: SCALE, dataFile, databaseUrl: null, clientDist: '/nonexistent', reconnectGraceSec: 5, guestRateLimit: 1000 });
  const port = await app.listen(0);
  base = `http://localhost:${port}`;
});

afterAll(async () => {
  await app.close();
});

/** Play a whole dive by submitting `answerFor` in every answer phase. */
async function playDive(clients: TestClient[], answerFor: (c: Challenge, who: TestClient) => unknown) {
  const seen: Record<string, Challenge[]> = {};
  const endsAt: Record<string, number[]> = {};
  for (let r = 0; ; r++) {
    const states = await Promise.all(
      clients.map((cl) => cl.waitState((s) => (s.phase === 'answer' && s.round === r) || s.phase === 'final')),
    );
    if (states[0].phase === 'final') break;
    for (const [i, cl] of clients.entries()) {
      const s = states[i];
      (seen[cl.you] ??= []).push(s.challenge!);
      (endsAt[cl.you] ??= []).push(s.phaseEndsAt);
      cl.send({ t: 'submit', gameId: s.gameId, round: s.round, answer: answerFor(s.challenge!, cl) });
    }
    await Promise.all(clients.map((cl) => cl.waitState((s) => (s.phase === 'results' && s.round === r) || s.phase === 'final')));
  }
  const final = await Promise.all(clients.map((cl) => cl.waitState((s) => s.phase === 'final')));
  return { seen, endsAt, final };
}

describe('solo', () => {
  it('runs a full 7-round mixed dive with server-side scoring and saves progression', async () => {
    const a = await TestClient.guest(base, 'Solo Sam');
    a.send({ t: 'startSolo', kind: 'solo', settings: { mode: { kind: 'mixed' } } });
    const { seen, final } = await playDive([a], (c) => solutionFor(c));
    expect(seen[a.you]).toHaveLength(7);
    const me = final[0].players.find((p) => p.id === a.you)!;
    expect(me.total).toBe(7000);
    expect(final[0].history[a.you]).toEqual([100, 100, 100, 100, 100, 100, 100]);
    // types never repeat back-to-back
    const types = seen[a.you].map((c) => c.type);
    for (let i = 1; i < 7; i++) expect(types[i]).not.toBe(types[i - 1]);

    const rewards = await a.waitMsg((m) => m.t === 'rewards');
    expect(rewards.t === 'rewards' && rewards.rewards.personalBest).toBe(true);
    const meApi = await a.api('/api/me');
    expect(meApi.body.player.profile.stats.bestDive).toBe(7000);
    expect(meApi.body.player.profile.achievements).toContain('steady');

    const lb = await a.api('/api/leaderboard/dive');
    expect(lb.body.entries[0]).toMatchObject({ name: 'Solo Sam', value: 7000 });
    a.close();
  }, 60000);

  it('never trusts client accuracy: claimed scores are ignored, bad answers rejected', async () => {
    const a = await TestClient.guest(base, 'Cheater');
    a.send({ t: 'startSolo', kind: 'solo', settings: { mode: { kind: 'themed', theme: 'color' } } });
    const s = await a.waitState((st) => st.phase === 'answer' && st.round === 0);
    const before = a.log.length;
    a.send({ t: 'submit', gameId: s.gameId, round: 0, answer: { type: 'color', color: 'red' } });
    const err = await a.waitMsg((m) => m.t === 'error', before);
    expect(err.t === 'error' && err.code).toBe('invalid_answer');
    // well-formed but wrong answer, with a fake accuracy attached
    const c = s.challenge as Extract<Challenge, { type: 'color' }>;
    a.send({
      t: 'submit',
      gameId: s.gameId,
      round: 0,
      answer: { type: 'color', color: { h: (c.target.h + 180) % 360, s: 100 - c.target.s, v: 100 - c.target.v }, accuracy: 100, depth: 1000 },
    });
    const res = await a.waitState((st) => st.phase === 'results');
    const mine = res.results!.find((r) => r.playerId === a.you)!;
    expect(mine.accuracy).toBeLessThan(50);
    expect(mine.depth).toBe(Math.round(mine.accuracy * 10));
    // late submission for a closed round is refused
    const b2 = a.log.length;
    a.send({ t: 'submit', gameId: s.gameId, round: 0, answer: solutionFor(c) });
    const late = await a.waitMsg((m) => m.t === 'error', b2);
    expect(late.t === 'error' && ['not_accepting', 'stale_round'].includes(late.code)).toBe(true);
    a.send({ t: 'leaveRoom' });
    a.close();
  }, 30000);

  it('practice runs a single round and can repeat without saving stats', async () => {
    const a = await TestClient.guest(base, 'Practicer');
    a.send({ t: 'startSolo', kind: 'practice', settings: { mode: { kind: 'mixed' }, practice: { type: 'sequence', difficulty: 4 } } });
    const s = await a.waitState((st) => st.phase === 'answer');
    expect(s.challenge!.type).toBe('sequence');
    expect(s.challenge!.difficulty).toBe(4);
    expect(s.totalRounds).toBe(1);
    a.send({ t: 'submit', gameId: s.gameId, round: 0, answer: solutionFor(s.challenge!) });
    await a.waitState((st) => st.phase === 'final');
    a.send({ t: 'practiceAgain' });
    await a.waitState((st) => st.gameId === s.gameId + 1);
    const me = await a.api('/api/me');
    expect(me.body.player.profile.stats.dives).toBe(0);
    a.close();
  }, 30000);
});

describe('multiplayer', () => {
  it('two players get identical prompts and timers, see shared results, and can rematch', async () => {
    const a = await TestClient.guest(base, 'Host Hana');
    const b = await TestClient.guest(base, 'Guest Gil');
    a.send({ t: 'createRoom', settings: { mode: { kind: 'mixed' }, maxPlayers: 4, botsFill: false, botLevel: 'medium' } });
    const lobby = await a.waitState((s) => s.phase === 'lobby');
    expect(lobby.code).toMatch(/^[A-Z2-9]{5}$/);
    b.send({ t: 'joinRoom', code: lobby.code.toLowerCase() });
    await a.waitState((s) => s.players.length === 2);

    // host cannot start until the guest is ready
    const before = a.log.length;
    a.send({ t: 'startGame' });
    const err = await a.waitMsg((m) => m.t === 'error', before);
    expect(err.t === 'error' && err.code).toBe('cannot_start');
    b.send({ t: 'setReady', ready: true });
    await a.waitState((s) => s.players.every((p) => p.ready));
    a.send({ t: 'startGame' });

    const { seen, endsAt, final } = await playDive([a, b], (c, who) => (who === a ? solutionFor(c) : { ...solutionFor(c) }));
    expect(seen[a.you]).toEqual(seen[b.you]);
    expect(endsAt[a.you]).toEqual(endsAt[b.you]);
    expect(final[0].players.map((p) => p.total)).toEqual([7000, 7000]);
    // standings identical for both
    expect(final[0].history).toEqual(final[1].history);

    const gid = final[0].gameId;
    a.send({ t: 'rematch' });
    const re = await b.waitState((s) => s.gameId === gid + 1 && s.phase === 'countdown');
    expect(re.players.every((p) => p.total === 0)).toBe(true);
    a.send({ t: 'leaveRoom' });
    b.send({ t: 'leaveRoom' });
    a.close();
    b.close();
  }, 60000);

  it('bots fill empty seats, appear in the lobby, and submit legitimate scored answers', async () => {
    const a = await TestClient.guest(base, 'Botwatcher');
    a.send({ t: 'createRoom', settings: { mode: { kind: 'themed', theme: 'estimate' }, maxPlayers: 4, botsFill: true, botLevel: 'mixed' } });
    const lobby = await a.waitState((s) => s.players.length === 4);
    const bots = lobby.players.filter((p) => p.isBot);
    expect(bots).toHaveLength(3);
    expect(new Set(bots.map((b) => b.botLevel))).toEqual(new Set(['easy', 'medium', 'hard']));
    expect(bots.every((b) => b.name && b.tagline)).toBe(true);

    // a second human replaces one bot
    const b = await TestClient.guest(base, 'Latecomer');
    b.send({ t: 'joinRoom', code: lobby.code });
    const l2 = await a.waitState((s) => s.players.filter((p) => !p.isBot).length === 2);
    expect(l2.players).toHaveLength(4);
    b.send({ t: 'leaveRoom' });
    await a.waitState((s) => s.players.filter((p) => p.isBot).length === 3);

    a.send({ t: 'startGame' });
    const { final } = await playDive([a], (c) => solutionFor(c));
    for (const bot of final[0].players.filter((p) => p.isBot)) {
      const hist = final[0].history[bot.id];
      expect(hist).toHaveLength(7);
      expect(hist.some((x) => x > 0)).toBe(true);
      expect(bot.total).toBe(hist.reduce((s, x) => s + Math.round(x * 10), 0));
    }
    a.close();
    b.close();
  }, 60000);

  it('a disconnected player can reconnect into the same running dive', async () => {
    const a = await TestClient.guest(base, 'Steady');
    const b = await TestClient.guest(base, 'Flaky');
    a.send({ t: 'createRoom', settings: { mode: { kind: 'themed', theme: 'pattern' }, maxPlayers: 2, botsFill: false, botLevel: 'easy' } });
    const lobby = await a.waitState((s) => s.phase === 'lobby');
    b.send({ t: 'joinRoom', code: lobby.code });
    await a.waitState((s) => s.players.length === 2);
    b.send({ t: 'setReady', ready: true });
    await a.waitState((s) => s.players.every((p) => p.ready));
    a.send({ t: 'startGame' });
    await b.waitState((s) => s.phase === 'answer' && s.round === 0);
    b.close();
    const dc = await a.waitState((s) => s.players.some((p) => p.id === b.you && !p.connected));
    expect(dc.code).toBe(lobby.code);
    await b.connect();
    const back = await b.waitState((s) => s.code === lobby.code && s.players.find((p) => p.id === b.you)!.connected);
    expect(back.round).toBeGreaterThanOrEqual(0);
    a.send({ t: 'leaveRoom' });
    b.send({ t: 'leaveRoom' });
    a.close();
    b.close();
  }, 30000);

  it('rejects unknown codes and joining a dive in progress', async () => {
    const a = await TestClient.guest(base, 'Knocker');
    let before = a.log.length;
    a.send({ t: 'joinRoom', code: 'ZZZZZ' });
    let err = await a.waitMsg((m) => m.t === 'error', before);
    expect(err.t === 'error' && err.code).toBe('not_found');

    const h = await TestClient.guest(base, 'Busy Host');
    h.send({ t: 'createRoom', settings: { mode: { kind: 'mixed' }, maxPlayers: 4, botsFill: true, botLevel: 'easy' } });
    const lobby = await h.waitState((s) => s.phase === 'lobby');
    h.send({ t: 'startGame' });
    await h.waitState((s) => s.phase !== 'lobby');
    before = a.log.length;
    a.send({ t: 'joinRoom', code: lobby.code });
    err = await a.waitMsg((m) => m.t === 'error', before);
    expect(err.t === 'error' && err.code).toBe('in_progress');
    h.send({ t: 'leaveRoom' });
    a.close();
    h.close();
  }, 30000);

  it('quick play groups players into a shared public room', async () => {
    const a = await TestClient.guest(base, 'Quick One');
    const b = await TestClient.guest(base, 'Quick Two');
    a.send({ t: 'quickPlay' });
    const s1 = await a.waitState((s) => s.kind === 'quick');
    b.send({ t: 'quickPlay' });
    const s2 = await b.waitState((s) => s.kind === 'quick');
    expect(s2.code).toBe(s1.code);
    a.send({ t: 'leaveRoom' });
    b.send({ t: 'leaveRoom' });
    a.close();
    b.close();
  }, 20000);
});

describe('daily', () => {
  it('everyone gets the same seven prompts for the UTC day', async () => {
    const a = await TestClient.guest(base, 'Daily A');
    const b = await TestClient.guest(base, 'Daily B');
    a.send({ t: 'startSolo', kind: 'daily', settings: { mode: { kind: 'mixed' } } });
    b.send({ t: 'startSolo', kind: 'daily', settings: { mode: { kind: 'mixed' } } });
    const [ra, rb] = await Promise.all([playDive([a], (c) => solutionFor(c)), playDive([b], () => null)]);
    const expected = generateDive(dailySeed(dailyKey()), { kind: 'mixed' });
    expect(ra.seen[a.you]).toEqual(expected);
    expect(rb.seen[b.you]).toEqual(expected);
    const rewards = await a.waitMsg((m) => m.t === 'rewards');
    expect(rewards.t === 'rewards' && rewards.rewards.dailyStreak).toBe(1);
    const lb = await a.api('/api/leaderboard/daily');
    expect(lb.body.entries.map((e: { name: string }) => e.name)).toContain('Daily A');
    const daily = await a.api('/api/daily');
    expect(daily.body).toMatchObject({ dateKey: dailyKey(), best: 7000, streak: 1 });
    a.close();
    b.close();
  }, 60000);
});

describe('shop, friends and persistence', () => {
  it('buys and equips cosmetics, adds friends, and survives a restart', async () => {
    const a = await TestClient.guest(base, 'Shopper');
    const b = await TestClient.guest(base, 'Buddy');
    let r = await a.api('/api/shop/buy', { method: 'POST', body: JSON.stringify({ itemId: 'suit-pearl' }) });
    expect(r.status).toBe(400); // too expensive at 50 pearls
    r = await a.api('/api/shop/buy', { method: 'POST', body: JSON.stringify({ itemId: 'frame-abyss' }) });
    expect(r.status).toBe(400); // achievement-only
    r = await a.api('/api/equip', { method: 'POST', body: JSON.stringify({ slot: 'suit', id: 'suit-kelp' }) });
    expect(r.status).toBe(400); // not owned

    // earn pearls with a perfect solo dive, then buy
    a.send({ t: 'startSolo', kind: 'solo', settings: { mode: { kind: 'themed', theme: 'sequence' } } });
    await playDive([a], (c) => solutionFor(c));
    await a.waitMsg((m) => m.t === 'rewards');
    r = await a.api('/api/shop/buy', { method: 'POST', body: JSON.stringify({ itemId: 'suit-kelp' }) });
    expect(r.status).toBe(200);
    r = await a.api('/api/equip', { method: 'POST', body: JSON.stringify({ slot: 'suit', id: 'suit-kelp' }) });
    expect(r.body.player.profile.equipped.suit).toBe('suit-kelp');
    r = await a.api('/api/equip', { method: 'POST', body: JSON.stringify({ slot: 'title', id: 'trench' }) });
    expect(r.status).toBe(200);

    const bMe = await b.api('/api/me');
    r = await a.api('/api/friends', { method: 'POST', body: JSON.stringify({ code: bMe.body.player.friendCode }) });
    expect(r.body.friends.map((f: { name: string }) => f.name)).toEqual(['Buddy']);
    const fl = await b.api('/api/leaderboard/friends');
    expect(fl.body.entries.map((e: { name: string }) => e.name)).toEqual(['Shopper', 'Buddy']);

    // restart: reload the JSON file into a fresh store
    await new Promise((res) => setTimeout(res, 400));
    const fresh = new FileStore(dataFile);
    await fresh.init();
    const reloaded = await fresh.getPlayer(a.you);
    expect(reloaded!.profile.equipped.suit).toBe('suit-kelp');
    expect(reloaded!.profile.stats.bestDive).toBe(7000);
    a.close();
    b.close();
  }, 60000);

  it('rejects bad names and unauthenticated requests', async () => {
    const res = await fetch(`${base}/api/guest`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'x' }) });
    expect(res.status).toBe(400);
    const me = await fetch(`${base}/api/me`);
    expect(me.status).toBe(401);
  });
});

export type { RoomState };
