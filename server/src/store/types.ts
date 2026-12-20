import type { ChallengeType, ProfileData } from '@sinkmora/shared';

export interface PlayerRow {
  id: string;
  name: string;
  friendCode: string;
  tokenHash: string;
  profile: ProfileData;
  createdAt: number;
}

export interface DiveRow {
  playerId: string;
  kind: 'solo' | 'multi' | 'daily';
  theme: ChallengeType | null;
  total: number;
  bestRound: number;
  dateKey: string | null;
  createdAt: number;
}

export type BoardKind = 'lifetime' | 'dive' | 'round' | 'daily' | 'friends';

export interface BoardEntry {
  playerId: string;
  name: string;
  title: string;
  frame: string;
  suit: string;
  value: number;
}

export interface Store {
  readonly kind: 'postgres' | 'file';
  init(): Promise<void>;
  close(): Promise<void>;
  createPlayer(name: string, tokenHash: string, friendCode: string, profile: ProfileData): Promise<PlayerRow>;
  getPlayer(id: string): Promise<PlayerRow | null>;
  getPlayerByToken(tokenHash: string): Promise<PlayerRow | null>;
  getPlayerByFriendCode(code: string): Promise<PlayerRow | null>;
  renamePlayer(id: string, name: string): Promise<void>;
  /** Atomic read-modify-write of a player's profile. */
  mutateProfile<T>(id: string, fn: (p: ProfileData) => { profile: ProfileData; result: T }): Promise<T>;
  recordDive(dive: DiveRow): Promise<void>;
  leaderboard(board: BoardKind, opts: { dateKey?: string; playerId?: string; limit: number }): Promise<BoardEntry[]>;
  addFriend(playerId: string, friendId: string): Promise<void>;
  listFriends(playerId: string): Promise<{ id: string; name: string; friendCode: string }[]>;
}
