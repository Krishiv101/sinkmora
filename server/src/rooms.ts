// Server-authoritative rooms. All timers, challenge generation, answer
// validation and scoring happen here; clients only display state and send
// raw answers.
import { randomBytes, randomInt } from 'node:crypto';
import type { WebSocket } from 'ws';
import {
  BOT_ROSTER,
  ROUNDS_PER_DIVE,
  Rng,
  TIMING,
  applyDive,
  botAnswer,
  botSubmitFraction,
  dailyKey,
  dailySeed,
  depthFromAccuracy,
  generateChallenge,
  generateDive,
  scoreAnswer,
  solutionFor,
  validateAnswer,
  CHALLENGE_TYPES,
  type Answer,
  type BotLevel,
  type Challenge,
  type ChallengeType,
  type ClientMessage,
  type Phase,
  type PlayerPublic,
  type ProfileData,
  type RoomKind,
  type RoomSettings,
  type RoomState,
  type RoundResult,
  type ServerMessage,
} from '@sinkmora/shared';
import type { Config } from './config';
import type { Store } from './store/types';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I

export interface Conn {
  ws: WebSocket;
  playerId: string | null;
  send(msg: ServerMessage): void;
}

interface Member {
  id: string;
  name: string;
  isBot: boolean;
  botLevel?: BotLevel;
  tagline?: string;
  suit: string;
  frame: string;
  title: string;
  conn: Conn | null;
  ready: boolean;
  wantsRematch: boolean;
  total: number;
  dropTimer: NodeJS.Timeout | null;
}

export function cleanSettings(raw: unknown, kind: RoomKind): RoomSettings | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const m = r.mode as Record<string, unknown> | undefined;
  let mode: RoomSettings['mode'];
  if (m?.kind === 'mixed') mode = { kind: 'mixed' };
  else if (m?.kind === 'themed' && CHALLENGE_TYPES.includes(m.theme as never)) mode = { kind: 'themed', theme: m.theme as never };
  else return null;
  const levels = ['easy', 'medium', 'hard', 'mixed'];
  const botLevel = levels.includes(r.botLevel as string) ? (r.botLevel as RoomSettings['botLevel']) : 'medium';
  const solo = kind === 'solo' || kind === 'daily' || kind === 'practice';
  const maxPlayers = solo ? 1 : Math.min(8, Math.max(2, Math.floor(Number(r.maxPlayers) || 4)));
  const botCount = kind === 'solo' ? Math.min(3, Math.max(0, Math.floor(Number(r.botCount) || 0))) : 0;
  const settings: RoomSettings = { mode, maxPlayers, botsFill: !solo && r.botsFill !== false, botLevel, botCount };
  if (kind === 'practice') {
    const p = r.practice as Record<string, unknown> | undefined;
    const type: ChallengeType = CHALLENGE_TYPES.includes(p?.type as never) ? (p!.type as ChallengeType) : 'color';
    const difficulty = Math.min(6, Math.max(0, Math.floor(Number(p?.difficulty) || 0)));
    settings.practice = { type, difficulty };
    settings.mode = { kind: 'themed', theme: type };
  }
  if (kind === 'daily') settings.mode = { kind: 'mixed' };
  return settings;
}

export class Room {
  readonly members = new Map<string, Member>();
  hostId: string | null = null;
  phase: Phase = 'lobby';
  phaseEndsAt = 0;
  phaseStartedAt = Date.now();
  round = -1;
  gameId = 0;
  seed = '';
  dateKey: string | null = null;
  challenges: Challenge[] = [];
  history: Record<string, number[]> = {};
  submissions = new Map<string, Answer | null>();
  replays = new Map<string, number>();
  results: RoundResult[] | null = null;
  private timer: NodeJS.Timeout | null = null;
  private botTimers: NodeJS.Timeout[] = [];
  destroyed = false;

  constructor(
    readonly code: string,
    readonly kind: RoomKind,
    public settings: RoomSettings,
    private mgr: RoomManager,
  ) {
    if (kind === 'quick') this.setPhase('lobby', 15000, () => this.autoStart());
  }

  private ms(x: number) {
    return Math.max(1, Math.round(x * this.mgr.cfg.timeScale));
  }

  get humans() {
    return [...this.members.values()].filter((m) => !m.isBot);
  }

  get bots() {
    return [...this.members.values()].filter((m) => m.isBot);
  }

  get totalRounds() {
    return this.kind === 'practice' ? 1 : ROUNDS_PER_DIVE;
  }

  // ------------------------------------------------------------ membership
  addHuman(id: string, name: string, profile: ProfileData, conn: Conn) {
    const existing = this.members.get(id);
    if (existing) {
      existing.conn = conn;
      if (existing.dropTimer) clearTimeout(existing.dropTimer);
      existing.dropTimer = null;
    } else {
      this.members.set(id, {
        id,
        name,
        isBot: false,
        suit: profile.equipped.suit,
        frame: profile.equipped.frame,
        title: profile.equipped.title,
        conn,
        ready: false,
        wantsRematch: false,
        total: 0,
        dropTimer: null,
      });
      this.history[id] = this.history[id] ?? [];
    }
    if (!this.hostId || !this.members.has(this.hostId)) this.hostId = id;
    if (this.phase === 'lobby' || this.phase === 'final') this.rebalanceBots();
    this.broadcast();
  }

  removeMember(id: string) {
    const m = this.members.get(id);
    if (!m) return;
    if (m.dropTimer) clearTimeout(m.dropTimer);
    this.members.delete(id);
    delete this.history[id];
    if (this.humans.length === 0) {
      this.mgr.destroyRoom(this);
      return;
    }
    if (this.hostId === id) this.hostId = this.humans.find((h) => h.conn)?.id ?? this.humans[0].id;
    if (this.phase === 'lobby' || this.phase === 'final') this.rebalanceBots();
    if (this.phase === 'answer') this.maybeCloseEarly();
    this.broadcast();
  }

  disconnected(id: string) {
    const m = this.members.get(id);
    if (!m || m.isBot) return;
    m.conn = null;
    // keep the seat for a while so the player can reconnect mid-dive
    m.dropTimer = setTimeout(() => {
      this.mgr.leave(id);
    }, this.mgr.cfg.reconnectGraceSec * 1000);
    if (this.hostId === id) {
      const next = this.humans.find((h) => h.conn);
      if (next) this.hostId = next.id;
    }
    if (this.phase === 'answer') this.maybeCloseEarly();
    this.broadcast();
  }

  private botLevelFor(i: number): BotLevel {
    if (this.settings.botLevel === 'mixed') return (['easy', 'medium', 'hard'] as const)[i % 3];
    return this.settings.botLevel;
  }

  rebalanceBots() {
    let target = 0;
    if (this.kind === 'solo') target = this.settings.botCount ?? 0;
    else if (this.kind === 'private' || this.kind === 'quick') {
      target = this.settings.botsFill ? Math.max(0, this.settings.maxPlayers - this.humans.length) : 0;
    }
    const bots = this.bots;
    while (bots.length > target) {
      const b = bots.pop()!;
      this.members.delete(b.id);
      delete this.history[b.id];
    }
    // re-level existing bots if the setting changed
    bots.forEach((b, i) => {
      const lvl = this.botLevelFor(i);
      if (b.botLevel !== lvl) {
        this.members.delete(b.id);
        delete this.history[b.id];
      }
    });
    const current = this.bots;
    const used = new Set(current.map((b) => b.id));
    for (let i = current.length; i < target; i++) {
      const level = this.botLevelFor(i);
      const pick = BOT_ROSTER.find((p) => p.level === level && !used.has(p.id)) ?? BOT_ROSTER.find((p) => !used.has(p.id));
      if (!pick) break;
      used.add(pick.id);
      this.members.set(pick.id, {
        id: pick.id,
        name: pick.name,
        isBot: true,
        botLevel: pick.level,
        tagline: pick.tagline,
        suit: pick.suit,
        frame: 'frame-none',
        title: pick.level === 'hard' ? 'deep' : pick.level === 'medium' ? 'reef' : 'surface',
        conn: null,
        ready: true,
        wantsRematch: true,
        total: 0,
        dropTimer: null,
      });
      this.history[pick.id] = [];
    }
  }

  // --------------------------------------------------------------- phases
  private setPhase(phase: Phase, durationMs: number | null, next?: () => void) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.phase = phase;
    this.phaseStartedAt = Date.now();
    if (durationMs === null) {
      this.phaseEndsAt = 0;
    } else {
      const d = this.ms(durationMs);
      this.phaseEndsAt = this.phaseStartedAt + d;
      // answer phase: allow a small grace window for latency before closing
      const extra = phase === 'answer' ? this.ms(TIMING.graceMs) : 0;
      if (next) this.timer = setTimeout(next, d + extra);
    }
    this.broadcast();
  }

  private autoStart() {
    if (this.phase !== 'lobby' || this.destroyed) return;
    if (this.members.size >= 2) this.startGame();
    else this.setPhase('lobby', 15000, () => this.autoStart());
  }

  canStart(): string | null {
    if (this.phase !== 'lobby' && this.phase !== 'final') return 'Game already running.';
    const solo = this.kind === 'solo' || this.kind === 'daily' || this.kind === 'practice';
    if (!solo && this.members.size < 2) return 'Need at least 2 divers. Invite a friend or let bots fill empty spots.';
    const notReady = this.humans.filter((h) => h.id !== this.hostId && h.conn && !h.ready);
    if (this.phase === 'lobby' && notReady.length) return `Waiting for ${notReady.map((n) => n.name).join(', ')} to ready up.`;
    return null;
  }

  startGame() {
    if (this.destroyed) return;
    this.gameId++;
    this.clearBotTimers();
    if (this.kind === 'daily') {
      this.dateKey = dailyKey();
      this.seed = dailySeed(this.dateKey);
    } else {
      this.seed = randomBytes(8).toString('hex');
    }
    if (this.kind === 'practice' && this.settings.practice) {
      const p = this.settings.practice;
      this.challenges = [generateChallenge(p.type, p.difficulty, this.seed, 0)];
    } else {
      this.challenges = generateDive(this.seed, this.settings.mode);
    }
    for (const m of this.members.values()) {
      m.total = 0;
      m.wantsRematch = m.isBot;
      m.ready = m.isBot;
      this.history[m.id] = [];
    }
    this.round = -1;
    this.results = null;
    this.setPhase('countdown', TIMING.countdownMs, () => this.beginRound(0));
  }

  private get challenge(): Challenge | null {
    return this.round >= 0 ? this.challenges[this.round] ?? null : null;
  }

  private beginRound(r: number) {
    this.round = r;
    this.submissions.clear();
    this.results = null;
    const c = this.challenge!;
    this.replays.clear();
    if (c.type === 'sound') for (const m of this.humans) this.replays.set(m.id, c.replays);
    this.setPhase('intro', TIMING.introMs, () =>
      this.setPhase('view', c.viewMs, () => {
        this.setPhase('answer', c.answerMs, () => this.closeRound());
        this.scheduleBots();
      }),
    );
  }

  private clearBotTimers() {
    this.botTimers.forEach(clearTimeout);
    this.botTimers = [];
  }

  private botSubmit(id: string) {
    const bot = this.members.get(id);
    const c = this.challenge;
    if (!bot || !bot.isBot || !c || this.submissions.has(id)) return;
    // Independent RNG stream per bot and round: bots cannot influence the
    // challenge or anyone else's score.
    const rng = new Rng(`${this.seed}|bot|${id}|${this.round}`);
    const answer = validateAnswer(c, botAnswer(c, bot.botLevel!, rng));
    this.submissions.set(id, answer);
  }

  private scheduleBots() {
    const c = this.challenge!;
    for (const bot of this.bots) {
      const frac = botSubmitFraction(bot.botLevel!, new Rng(`${this.seed}|bott|${bot.id}|${this.round}`));
      this.botTimers.push(
        setTimeout(() => {
          if (this.phase !== 'answer') return;
          this.botSubmit(bot.id);
          this.broadcast();
          this.maybeCloseEarly();
        }, this.ms(c.answerMs * frac)),
      );
    }
  }

  private maybeCloseEarly() {
    if (this.phase !== 'answer') return;
    const waiting = this.humans.filter((h) => h.conn && !this.submissions.has(h.id));
    if (waiting.length === 0 && this.humans.some((h) => this.submissions.has(h.id) || h.conn)) {
      // everyone present has answered; bots lock in what they remember now
      for (const b of this.bots) this.botSubmit(b.id);
      this.closeRound();
    }
  }

  handleSubmit(id: string, gameId: number, round: number, raw: unknown): string | null {
    if (gameId !== this.gameId || round !== this.round) return 'stale_round';
    if (this.phase !== 'answer') return 'not_accepting';
    if (Date.now() > this.phaseEndsAt + this.ms(TIMING.graceMs)) return 'too_late';
    if (this.submissions.has(id)) return 'already_submitted';
    const c = this.challenge!;
    const answer = validateAnswer(c, raw);
    if (!answer) return 'invalid_answer';
    this.submissions.set(id, answer);
    this.broadcast();
    this.maybeCloseEarly();
    return null;
  }

  handleReplay(id: string, gameId: number, round: number): number | null {
    if (gameId !== this.gameId || round !== this.round || this.phase !== 'answer') return null;
    const left = this.replays.get(id) ?? 0;
    if (left <= 0) return null;
    this.replays.set(id, left - 1);
    return left - 1;
  }

  private closeRound() {
    if (this.phase !== 'answer') return;
    this.clearBotTimers();
    const c = this.challenge!;
    const results: RoundResult[] = [];
    for (const m of this.members.values()) {
      const answer = this.submissions.get(m.id) ?? null;
      const { accuracy, errorLabel } = scoreAnswer(c, answer);
      const depth = depthFromAccuracy(accuracy);
      m.total += depth;
      (this.history[m.id] ??= []).push(accuracy);
      results.push({ playerId: m.id, accuracy, depth, total: m.total, errorLabel, answer });
    }
    results.sort((a, b) => b.total - a.total);
    this.results = results;
    const last = this.round >= this.totalRounds - 1;
    this.setPhase('results', TIMING.resultsMs, () => (last ? this.finish() : this.beginRound(this.round + 1)));
  }

  private finish() {
    this.setPhase('final', null);
    if (this.kind === 'practice') return;
    const all = [...this.members.values()];
    const top = Math.max(...all.map((m) => m.total));
    for (const m of this.humans) {
      const rounds = (this.history[m.id] ?? []).map((accuracy, i) => ({ type: this.challenges[i].type, accuracy }));
      if (rounds.length !== ROUNDS_PER_DIVE) continue; // joined late / incomplete
      const kind = this.kind === 'daily' ? 'daily' : this.kind === 'solo' ? 'solo' : 'multi';
      void this.mgr.recordDive(m.id, {
        kind,
        theme: this.settings.mode.kind === 'themed' && kind !== 'daily' ? this.settings.mode.theme : null,
        total: m.total,
        rounds,
        won: kind === 'multi' && all.length > 1 && m.total === top && top > 0,
        dateKey: this.dateKey ?? undefined,
      });
    }
  }

  rematch(id: string) {
    if (this.phase !== 'final') return;
    const m = this.members.get(id);
    if (!m) return;
    m.wantsRematch = true;
    const everyone = this.humans.filter((h) => h.conn).every((h) => h.wantsRematch);
    if (id === this.hostId || everyone) {
      this.rebalanceBots();
      this.startGame();
    } else this.broadcast();
  }

  updateSettings(id: string, raw: unknown): string | null {
    if (id !== this.hostId) return 'Only the host can change settings.';
    if (this.phase !== 'lobby' && this.phase !== 'final') return 'Settings are locked during a dive.';
    const s = cleanSettings(raw, this.kind);
    if (!s) return 'Invalid settings.';
    if (s.maxPlayers < this.humans.length) return 'Too many divers in the room for that size.';
    this.settings = s;
    this.rebalanceBots();
    this.broadcast();
    return null;
  }

  // ------------------------------------------------------------- snapshot
  snapshot(): RoomState {
    const revealed = this.phase === 'results' || this.phase === 'final';
    const showChallenge = this.phase !== 'lobby' && this.phase !== 'countdown';
    const players: PlayerPublic[] = [...this.members.values()].sort((a, b) => Number(a.isBot) - Number(b.isBot)).map((m) => ({
      id: m.id,
      name: m.name,
      isBot: m.isBot,
      botLevel: m.botLevel,
      tagline: m.tagline,
      suit: m.suit,
      frame: m.frame,
      title: m.title,
      connected: m.isBot || !!m.conn,
      ready: m.isBot || m.ready || m.id === this.hostId,
      isHost: m.id === this.hostId,
      submitted: this.submissions.has(m.id),
      total: m.total,
      wantsRematch: m.wantsRematch,
    }));
    return {
      code: this.code,
      kind: this.kind,
      settings: this.settings,
      phase: this.phase,
      phaseEndsAt: this.phaseEndsAt,
      phaseStartedAt: this.phaseStartedAt,
      round: this.round,
      totalRounds: this.totalRounds,
      challenge: showChallenge ? this.challenge : null,
      solution: revealed && this.challenge ? solutionFor(this.challenge) : null,
      results: revealed ? this.results : null,
      history: this.history,
      players,
      gameId: this.gameId,
      roundTypes: this.challenges.slice(0, Math.max(0, this.round + 1)).map((c) => c.type),
    };
  }

  broadcast() {
    if (this.destroyed) return;
    const room = this.snapshot();
    const serverTime = Date.now();
    for (const m of this.members.values()) {
      m.conn?.send({ t: 'state', room, you: m.id, serverTime });
    }
  }

  destroy() {
    this.destroyed = true;
    if (this.timer) clearTimeout(this.timer);
    this.clearBotTimers();
    for (const m of this.members.values()) if (m.dropTimer) clearTimeout(m.dropTimer);
  }
}

export class RoomManager {
  readonly rooms = new Map<string, Room>();
  private playerRoom = new Map<string, string>();
  private conns = new Map<string, Conn>();

  constructor(
    readonly cfg: Config,
    private store: Store,
  ) {}

  private newCode(): string {
    for (;;) {
      let code = '';
      for (let i = 0; i < 5; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
      if (!this.rooms.has(code)) return code;
    }
  }

  roomOf(playerId: string) {
    const code = this.playerRoom.get(playerId);
    return code ? this.rooms.get(code) ?? null : null;
  }

  destroyRoom(room: Room) {
    room.destroy();
    this.rooms.delete(room.code);
    for (const [pid, code] of this.playerRoom) if (code === room.code) this.playerRoom.delete(pid);
  }

  async attach(conn: Conn, playerId: string) {
    const prev = this.conns.get(playerId);
    if (prev && prev !== conn) {
      prev.send({ t: 'error', code: 'replaced', message: 'Signed in from another tab.' });
      prev.playerId = null;
      prev.ws.close(4000, 'replaced');
    }
    this.conns.set(playerId, conn);
    conn.playerId = playerId;
    const room = this.roomOf(playerId);
    if (room) {
      const player = await this.store.getPlayer(playerId);
      if (player) room.addHuman(playerId, player.name, player.profile, conn);
    }
  }

  detach(conn: Conn) {
    const id = conn.playerId;
    if (!id || this.conns.get(id) !== conn) return;
    this.conns.delete(id);
    this.roomOf(id)?.disconnected(id);
  }

  leave(playerId: string) {
    const room = this.roomOf(playerId);
    this.playerRoom.delete(playerId);
    room?.removeMember(playerId);
  }

  private async join(conn: Conn, room: Room) {
    const id = conn.playerId!;
    const player = await this.store.getPlayer(id);
    if (!player) return conn.send({ t: 'error', code: 'no_player', message: 'Player not found.' });
    const current = this.roomOf(id);
    if (current && current !== room) this.leave(id);
    this.playerRoom.set(id, room.code);
    room.addHuman(id, player.name, player.profile, conn);
  }

  async recordDive(playerId: string, dive: Parameters<typeof applyDive>[1]) {
    try {
      const { rewards, pearls } = await this.store.mutateProfile(playerId, (p) => {
        const out = applyDive(p, dive);
        return { profile: out.profile, result: { rewards: out.rewards, pearls: out.profile.pearls } };
      });
      await this.store.recordDive({
        playerId,
        kind: dive.kind,
        theme: dive.theme,
        total: dive.total,
        bestRound: Math.max(...dive.rounds.map((r) => r.accuracy)),
        dateKey: dive.dateKey ?? null,
        createdAt: Date.now(),
      });
      this.conns.get(playerId)?.send({ t: 'rewards', rewards, pearls });
    } catch (e) {
      console.error('recordDive failed', e);
    }
  }

  async handle(conn: Conn, msg: ClientMessage) {
    const id = conn.playerId;
    if (!id) return conn.send({ t: 'error', code: 'unauthenticated', message: 'Say hello first.' });
    const room = this.roomOf(id);
    const err = (code: string, message: string) => conn.send({ t: 'error', code, message });

    switch (msg.t) {
      case 'createRoom': {
        const settings = cleanSettings(msg.settings, 'private');
        if (!settings) return err('bad_settings', 'Invalid room settings.');
        const r = new Room(this.newCode(), 'private', settings, this);
        this.rooms.set(r.code, r);
        await this.join(conn, r);
        return;
      }
      case 'joinRoom': {
        const code = String(msg.code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
        const r = this.rooms.get(code);
        if (!r || r.kind === 'solo' || r.kind === 'daily' || r.kind === 'practice') return err('not_found', 'No room with that code.');
        if (r.members.has(id)) return this.join(conn, r);
        if (r.phase !== 'lobby' && r.phase !== 'final') return err('in_progress', 'That dive has already started. Try again when it ends.');
        if (r.humans.length >= r.settings.maxPlayers) return err('room_full', 'That room is full.');
        return this.join(conn, r);
      }
      case 'quickPlay': {
        let r = [...this.rooms.values()].find((x) => x.kind === 'quick' && x.phase === 'lobby' && x.humans.length < x.settings.maxPlayers);
        if (!r) {
          r = new Room(this.newCode(), 'quick', { mode: { kind: 'mixed' }, maxPlayers: 4, botsFill: true, botLevel: 'mixed' }, this);
          this.rooms.set(r.code, r);
        }
        return this.join(conn, r);
      }
      case 'startSolo': {
        const kind = msg.kind === 'daily' || msg.kind === 'practice' ? msg.kind : 'solo';
        const settings = cleanSettings(msg.settings, kind);
        if (!settings) return err('bad_settings', 'Invalid dive settings.');
        const r = new Room(this.newCode(), kind, settings, this);
        this.rooms.set(r.code, r);
        await this.join(conn, r);
        r.rebalanceBots();
        r.startGame();
        return;
      }
      case 'leaveRoom':
        this.leave(id);
        return conn.send({ t: 'left' });
    }

    if (!room) return err('no_room', 'You are not in a room.');
    switch (msg.t) {
      case 'setReady': {
        const m = room.members.get(id);
        if (m && room.phase === 'lobby') {
          m.ready = !!msg.ready;
          room.broadcast();
          // quick play: start as soon as every human is ready
          if (room.kind === 'quick' && room.humans.every((h) => h.ready || h.id === room.hostId) && room.members.size >= 2) room.startGame();
        }
        return;
      }
      case 'updateSettings': {
        const e = room.updateSettings(id, msg.settings);
        if (e) err('settings', e);
        return;
      }
      case 'startGame': {
        if (id !== room.hostId) return err('not_host', 'Only the host can start.');
        const e = room.canStart();
        if (e) return err('cannot_start', e);
        room.startGame();
        return;
      }
      case 'submit': {
        const e = room.handleSubmit(id, Number(msg.gameId), Number(msg.round), msg.answer);
        if (e && e !== 'already_submitted') err(e, e === 'invalid_answer' ? 'That answer could not be read.' : 'The round has closed.');
        return;
      }
      case 'replay': {
        const left = room.handleReplay(id, Number(msg.gameId), Number(msg.round));
        conn.send(left === null ? { t: 'replayDenied' } : { t: 'replayOk', remaining: left });
        return;
      }
      case 'rematch':
        room.rematch(id);
        return;
      case 'practiceAgain':
        if (room.kind === 'practice' && room.phase === 'final') room.startGame();
        return;
    }
  }
}
