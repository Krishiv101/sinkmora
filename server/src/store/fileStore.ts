// Local-development persistence fallback: a single JSON file.
// Used automatically when DATABASE_URL is not set. Good for one server
// process on your own machine; use PostgreSQL for anything shared.
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { normalizeProfile, type ProfileData } from '@sinkmora/shared';
import type { BoardEntry, BoardKind, DiveRow, PlayerRow, Store } from './types';

interface FileData {
  version: 1;
  players: Record<string, PlayerRow>;
  dives: DiveRow[];
  friends: Record<string, string[]>;
}

export class FileStore implements Store {
  readonly kind = 'file' as const;
  private data: FileData = { version: 1, players: {}, dives: [], friends: {} };
  private writeTimer: NodeJS.Timeout | null = null;
  private writing: Promise<void> = Promise.resolve();
  private locks = new Map<string, Promise<unknown>>();

  constructor(private path: string) {}

  async init() {
    try {
      const raw = JSON.parse(await readFile(this.path, 'utf8')) as FileData;
      this.data = { version: 1, players: raw.players ?? {}, dives: raw.dives ?? [], friends: raw.friends ?? {} };
      for (const p of Object.values(this.data.players)) p.profile = normalizeProfile(p.profile);
    } catch (e: unknown) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
      await mkdir(dirname(this.path), { recursive: true });
      await this.flush();
    }
  }

  async close() {
    if (this.writeTimer) clearTimeout(this.writeTimer);
    await this.flush();
  }

  private schedule() {
    if (this.writeTimer) return;
    this.writeTimer = setTimeout(() => {
      this.writeTimer = null;
      void this.flush();
    }, 250);
  }

  private flush() {
    // atomic: write a temp file then rename over the original
    this.writing = this.writing.then(async () => {
      const tmp = `${this.path}.tmp`;
      await writeFile(tmp, JSON.stringify(this.data));
      await rename(tmp, this.path);
    });
    return this.writing;
  }

  async createPlayer(name: string, tokenHash: string, friendCode: string, profile: ProfileData) {
    const row: PlayerRow = { id: randomUUID(), name, tokenHash, friendCode, profile, createdAt: Date.now() };
    this.data.players[row.id] = row;
    this.schedule();
    return structuredClone(row);
  }

  async getPlayer(id: string) {
    const p = this.data.players[id];
    return p ? structuredClone(p) : null;
  }

  async getPlayerByToken(tokenHash: string) {
    const p = Object.values(this.data.players).find((x) => x.tokenHash === tokenHash);
    return p ? structuredClone(p) : null;
  }

  async getPlayerByFriendCode(code: string) {
    const p = Object.values(this.data.players).find((x) => x.friendCode === code);
    return p ? structuredClone(p) : null;
  }

  async renamePlayer(id: string, name: string) {
    const p = this.data.players[id];
    if (p) {
      p.name = name;
      this.schedule();
    }
  }

  async mutateProfile<T>(id: string, fn: (p: ProfileData) => { profile: ProfileData; result: T }): Promise<T> {
    const prev = this.locks.get(id) ?? Promise.resolve();
    const run = prev.then(() => {
      const p = this.data.players[id];
      if (!p) throw new Error('player_not_found');
      const { profile, result } = fn(structuredClone(p.profile));
      p.profile = profile;
      this.schedule();
      return result;
    });
    this.locks.set(id, run.catch(() => undefined));
    return run;
  }

  async recordDive(dive: DiveRow) {
    this.data.dives.push(dive);
    // keep the file bounded; leaderboards only need recent dailies
    if (this.data.dives.length > 20000) this.data.dives.splice(0, this.data.dives.length - 20000);
    this.schedule();
  }

  private entry(p: PlayerRow, value: number): BoardEntry {
    const e = p.profile.equipped;
    return { playerId: p.id, name: p.name, title: e.title, frame: e.frame, suit: e.suit, value };
  }

  async leaderboard(board: BoardKind, opts: { dateKey?: string; playerId?: string; limit: number }) {
    const players = Object.values(this.data.players);
    const sortTake = (rows: BoardEntry[]) => rows.filter((r) => r.value > 0).sort((a, b) => b.value - a.value).slice(0, opts.limit);
    switch (board) {
      case 'lifetime':
        return sortTake(players.map((p) => this.entry(p, p.profile.stats.lifetimeDepth)));
      case 'dive':
        return sortTake(players.map((p) => this.entry(p, p.profile.stats.bestDive)));
      case 'round':
        return sortTake(players.map((p) => this.entry(p, p.profile.stats.bestRound)));
      case 'daily': {
        const best = new Map<string, number>();
        for (const d of this.data.dives) {
          if (d.kind === 'daily' && d.dateKey === opts.dateKey) best.set(d.playerId, Math.max(best.get(d.playerId) ?? 0, d.total));
        }
        return sortTake(
          [...best.entries()].filter(([id]) => this.data.players[id]).map(([id, v]) => this.entry(this.data.players[id], v)),
        );
      }
      case 'friends': {
        if (!opts.playerId) return [];
        const ids = [opts.playerId, ...(this.data.friends[opts.playerId] ?? [])];
        return ids
          .map((id) => this.data.players[id])
          .filter(Boolean)
          .map((p) => this.entry(p, p.profile.stats.bestDive))
          .sort((a, b) => b.value - a.value)
          .slice(0, opts.limit);
      }
    }
  }

  async addFriend(playerId: string, friendId: string) {
    for (const [a, b] of [
      [playerId, friendId],
      [friendId, playerId],
    ]) {
      const list = (this.data.friends[a] ??= []);
      if (!list.includes(b)) list.push(b);
    }
    this.schedule();
  }

  async listFriends(playerId: string) {
    return (this.data.friends[playerId] ?? [])
      .map((id) => this.data.players[id])
      .filter(Boolean)
      .map((p) => ({ id: p.id, name: p.name, friendCode: p.friendCode }));
  }
}
