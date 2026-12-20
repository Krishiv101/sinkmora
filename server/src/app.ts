import { createHash, randomBytes, randomInt } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { join } from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { WebSocketServer } from 'ws';
import {
  CATALOG,
  dailyKey,
  itemById,
  newProfile,
  unlockedTitles,
  type ClientMessage,
  type ServerMessage,
} from '@sinkmora/shared';
import { loadConfig, type Config } from './config';
import { RoomManager, type Conn } from './rooms';
import { FileStore } from './store/fileStore';
import { PgStore } from './store/pgStore';
import type { BoardKind, PlayerRow, Store } from './store/types';

const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');

// Placeholder for a moderation list. Add terms you want blocked in player
// names here (lower-case). Public leaderboards should have some moderation.
const BLOCKED_NAME_TERMS: string[] = [];

export function cleanName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.normalize('NFKC').replace(/[^\p{L}\p{N} _.\-']/gu, '').replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 16) return null;
  const lower = name.toLowerCase();
  if (BLOCKED_NAME_TERMS.some((t) => lower.includes(t))) return null;
  return name;
}

/** Simple fixed-window rate limiter keyed by IP. */
function limiter(max: number, windowMs: number) {
  const hits = new Map<string, { n: number; reset: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip ?? 'unknown';
    const now = Date.now();
    const h = hits.get(key);
    if (!h || h.reset < now) hits.set(key, { n: 1, reset: now + windowMs });
    else if (++h.n > max) return res.status(429).json({ error: 'Too many requests. Slow down a little.' });
    if (hits.size > 10000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
    next();
  };
}

function publicPlayer(p: PlayerRow) {
  return { id: p.id, name: p.name, friendCode: p.friendCode, profile: p.profile, titles: unlockedTitles(p.profile) };
}

export interface App {
  server: Server;
  store: Store;
  rooms: RoomManager;
  cfg: Config;
  listen(port?: number): Promise<number>;
  close(): Promise<void>;
}

export async function createApp(overrides: Partial<Config> = {}, store?: Store): Promise<App> {
  const cfg = loadConfig(overrides);
  store ??= cfg.databaseUrl ? new PgStore(cfg.databaseUrl) : new FileStore(cfg.dataFile);
  await store.init();
  const rooms = new RoomManager(cfg, store);
  const s = store;

  const app = express();
  if (cfg.trustProxy) app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    if (cfg.corsOrigin) {
      res.setHeader('Access-Control-Allow-Origin', cfg.corsOrigin);
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
      if (req.method === 'OPTIONS') return res.sendStatus(204);
    }
    next();
  });

  type AuthedRequest = Request & { player?: PlayerRow };
  const auth = async (req: AuthedRequest, res: Response, next: NextFunction) => {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) return res.status(401).json({ error: 'Missing token.' });
    try {
      const player = await s.getPlayerByToken(hashToken(token));
      if (!player) return res.status(401).json({ error: 'Unknown token.' });
      req.player = player;
      next();
    } catch (e) {
      next(e);
    }
  };
  const wrap =
    (fn: (req: AuthedRequest, res: Response) => Promise<unknown>) => (req: AuthedRequest, res: Response, next: NextFunction) =>
      fn(req, res).catch(next);

  app.get('/api/health', (_req, res) => res.json({ ok: true, store: s.kind, time: Date.now() }));

  app.post(
    '/api/guest',
    limiter(cfg.guestRateLimit, 60_000),
    wrap(async (req, res) => {
      const name = cleanName(req.body?.name);
      if (!name) return res.status(400).json({ error: 'Pick a name with 2 to 16 letters or numbers.' });
      const token = randomBytes(32).toString('base64url');
      let friendCode = '';
      for (let i = 0; i < 10; i++) {
        friendCode = String(randomInt(100000, 999999));
        if (!(await s.getPlayerByFriendCode(friendCode))) break;
      }
      const player = await s.createPlayer(name, hashToken(token), friendCode, newProfile());
      res.json({ token, player: publicPlayer(player) });
    }),
  );

  app.get('/api/me', auth, (req: AuthedRequest, res) => res.json({ player: publicPlayer(req.player!) }));

  app.patch(
    '/api/me',
    auth,
    wrap(async (req, res) => {
      const name = cleanName(req.body?.name);
      if (!name) return res.status(400).json({ error: 'Pick a name with 2 to 16 letters or numbers.' });
      await s.renamePlayer(req.player!.id, name);
      res.json({ player: publicPlayer((await s.getPlayer(req.player!.id))!) });
    }),
  );

  app.post(
    '/api/shop/buy',
    auth,
    wrap(async (req, res) => {
      const item = itemById(String(req.body?.itemId));
      if (!item || item.achievement) return res.status(400).json({ error: 'That item is not for sale.' });
      try {
        await s.mutateProfile(req.player!.id, (p) => {
          if (p.owned.includes(item.id)) throw new Error('You already own that.');
          if (p.pearls < item.price) throw new Error('Not enough pearls.');
          p.pearls -= item.price;
          p.owned.push(item.id);
          return { profile: p, result: null };
        });
      } catch (e) {
        return res.status(400).json({ error: (e as Error).message });
      }
      res.json({ player: publicPlayer((await s.getPlayer(req.player!.id))!) });
    }),
  );

  app.post(
    '/api/equip',
    auth,
    wrap(async (req, res) => {
      const slot = String(req.body?.slot);
      const id = String(req.body?.id);
      try {
        await s.mutateProfile(req.player!.id, (p) => {
          if (slot === 'title') {
            if (!unlockedTitles(p).includes(id)) throw new Error('Title not unlocked yet.');
            p.equipped.title = id;
          } else {
            const item = itemById(id);
            if (!item || item.category !== slot) throw new Error('Unknown item.');
            if (!p.owned.includes(id)) throw new Error('You do not own that yet.');
            p.equipped[item.category] = id;
          }
          return { profile: p, result: null };
        });
      } catch (e) {
        return res.status(400).json({ error: (e as Error).message });
      }
      res.json({ player: publicPlayer((await s.getPlayer(req.player!.id))!) });
    }),
  );

  app.get('/api/catalog', (_req, res) => res.json({ items: CATALOG }));

  app.get(
    '/api/leaderboard/:board',
    wrap(async (req, res) => {
      const board = req.params.board as BoardKind;
      if (!['lifetime', 'dive', 'round', 'daily', 'friends'].includes(board)) return res.status(404).json({ error: 'Unknown board.' });
      let playerId: string | undefined;
      if (board === 'friends') {
        const header = req.headers.authorization ?? '';
        const p = header.startsWith('Bearer ') ? await s.getPlayerByToken(hashToken(header.slice(7))) : null;
        if (!p) return res.status(401).json({ error: 'Sign in to see friends.' });
        playerId = p.id;
      }
      const date = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date) ? req.query.date : dailyKey();
      const entries = await s.leaderboard(board, { dateKey: date, playerId, limit: 50 });
      res.json({ board, date, entries });
    }),
  );

  app.post(
    '/api/friends',
    auth,
    wrap(async (req, res) => {
      const code = String(req.body?.code ?? '').replace(/\D/g, '');
      const friend = await s.getPlayerByFriendCode(code);
      if (!friend) return res.status(404).json({ error: 'No diver with that friend code.' });
      if (friend.id === req.player!.id) return res.status(400).json({ error: 'That is your own code.' });
      await s.addFriend(req.player!.id, friend.id);
      res.json({ friends: await s.listFriends(req.player!.id) });
    }),
  );

  app.get(
    '/api/friends',
    auth,
    wrap(async (req, res) => res.json({ friends: await s.listFriends(req.player!.id) })),
  );

  app.get('/api/daily', auth, (req: AuthedRequest, res) => {
    const key = dailyKey();
    const next = new Date(`${key}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    const d = req.player!.profile.daily;
    const streakAlive = d.lastDate === key || d.lastDate === new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    res.json({ dateKey: key, resetsAt: next.getTime(), best: d.history[key] ?? null, streak: streakAlive ? d.streak : 0 });
  });

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));

  // Serve the built client in production.
  if (existsSync(join(cfg.clientDist, 'index.html'))) {
    app.use(express.static(cfg.clientDist, { index: false, maxAge: '1h' }));
    app.get('*', (_req, res) => res.sendFile(join(cfg.clientDist, 'index.html')));
  }

  app.use((e: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error(e);
    res.status(500).json({ error: 'Something went wrong on our side.' });
  });

  const server = createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 32 * 1024 });

  wss.on('connection', (ws) => {
    const conn: Conn = {
      ws,
      playerId: null,
      send(msg: ServerMessage) {
        if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
      },
    };
    let alive = true;
    let budget = 40;
    const refill = setInterval(() => (budget = 40), 1000);
    const heartbeat = setInterval(() => {
      if (!alive) return ws.terminate();
      alive = false;
      ws.ping();
    }, 20000);
    ws.on('pong', () => (alive = true));

    ws.on('message', async (data) => {
      if (--budget < 0) return; // drop floods
      let msg: ClientMessage;
      try {
        msg = JSON.parse(String(data));
      } catch {
        return conn.send({ t: 'error', code: 'bad_json', message: 'Malformed message.' });
      }
      try {
        if (msg.t === 'ping') return conn.send({ t: 'pong', c: Number(msg.c), s: Date.now() });
        if (msg.t === 'hello') {
          const player = await s.getPlayerByToken(hashToken(String(msg.token ?? '')));
          if (!player) return conn.send({ t: 'error', code: 'unauthenticated', message: 'Unknown player. Please sign in again.' });
          conn.send({ t: 'welcome', playerId: player.id, serverTime: Date.now() });
          await rooms.attach(conn, player.id);
          return;
        }
        await rooms.handle(conn, msg);
      } catch (e) {
        console.error('ws handler error', e);
        conn.send({ t: 'error', code: 'server', message: 'Something went wrong on our side.' });
      }
    });

    ws.on('close', () => {
      clearInterval(refill);
      clearInterval(heartbeat);
      rooms.detach(conn);
    });
  });

  return {
    server,
    store: s,
    rooms,
    cfg,
    listen(port = cfg.port) {
      return new Promise((resolve) => {
        server.listen(port, () => {
          const addr = server.address();
          resolve(typeof addr === 'object' && addr ? addr.port : port);
        });
      });
    },
    async close() {
      for (const r of [...rooms.rooms.values()]) rooms.destroyRoom(r);
      for (const c of wss.clients) c.terminate();
      wss.close();
      await new Promise<void>((r) => server.close(() => r()));
      await s.close();
    },
  };
}
