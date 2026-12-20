// Wire protocol between client and server (JSON over WebSocket).
import type { Answer, BotLevel, Challenge, ChallengeType, DiveMode } from './types';
import type { RewardSummary } from './progression';

export type RoomKind = 'private' | 'quick' | 'solo' | 'daily' | 'practice';

export interface RoomSettings {
  mode: DiveMode;
  maxPlayers: number; // 2-8 (1 for solo)
  botsFill: boolean;
  botLevel: BotLevel | 'mixed';
  /** solo only: number of bot rivals (0-3) */
  botCount?: number;
  /** practice only */
  practice?: { type: ChallengeType; difficulty: number };
}

export type Phase = 'lobby' | 'countdown' | 'intro' | 'view' | 'answer' | 'results' | 'final';

export interface PlayerPublic {
  id: string;
  name: string;
  isBot: boolean;
  botLevel?: BotLevel;
  tagline?: string;
  suit: string;
  frame: string;
  title: string;
  connected: boolean;
  ready: boolean;
  isHost: boolean;
  submitted: boolean;
  total: number;
  wantsRematch: boolean;
}

export interface RoundResult {
  playerId: string;
  accuracy: number;
  depth: number;
  total: number;
  errorLabel: string;
  answer: Answer | null;
}

export interface RoomState {
  code: string;
  kind: RoomKind;
  settings: RoomSettings;
  phase: Phase;
  /** server epoch ms when the current phase ends (0 = no timer) */
  phaseEndsAt: number;
  phaseStartedAt: number;
  round: number; // 0-based, -1 before start
  totalRounds: number;
  /** the current challenge, visible from the intro phase onward */
  challenge: Challenge | null;
  /** revealed only in results/final */
  solution: Answer | null;
  results: RoundResult[] | null;
  /** per player, per round accuracy history */
  history: Record<string, number[]>;
  players: PlayerPublic[];
  gameId: number;
  /** challenge type of each round played so far */
  roundTypes: ChallengeType[];
}

export type ClientMessage =
  | { t: 'hello'; token: string }
  | { t: 'ping'; c: number }
  | { t: 'createRoom'; settings: RoomSettings }
  | { t: 'joinRoom'; code: string }
  | { t: 'quickPlay' }
  | { t: 'startSolo'; kind: 'solo' | 'daily' | 'practice'; settings: RoomSettings }
  | { t: 'leaveRoom' }
  | { t: 'setReady'; ready: boolean }
  | { t: 'updateSettings'; settings: RoomSettings }
  | { t: 'startGame' }
  | { t: 'submit'; gameId: number; round: number; answer: unknown }
  | { t: 'replay'; gameId: number; round: number }
  | { t: 'rematch' }
  | { t: 'practiceAgain' };

export type ServerMessage =
  | { t: 'welcome'; playerId: string; serverTime: number }
  | { t: 'pong'; c: number; s: number }
  | { t: 'state'; room: RoomState; you: string; serverTime: number }
  | { t: 'left' }
  | { t: 'replayOk'; remaining: number }
  | { t: 'replayDenied' }
  | { t: 'rewards'; rewards: RewardSummary; pearls: number }
  | { t: 'error'; code: string; message: string };
