// Tiny global store built on useSyncExternalStore (no extra dependency).
import { useSyncExternalStore } from 'react';
import type { ProfileData, RewardSummary, RoomState } from '@sinkmora/shared';

export interface PublicPlayer {
  id: string;
  name: string;
  friendCode: string;
  profile: ProfileData;
  titles: string[];
}

export type Screen =
  | 'boot'
  | 'onboarding'
  | 'menu'
  | 'dive'
  | 'practice'
  | 'create'
  | 'join'
  | 'collection'
  | 'leaderboards'
  | 'profile'
  | 'settings';

export interface Settings {
  master: number;
  music: number;
  sfx: number;
  visualSound: boolean;
  reducedMotion: boolean;
}

export interface AppState {
  screen: Screen;
  player: PublicPlayer | null;
  connection: 'offline' | 'connecting' | 'online';
  room: RoomState | null;
  you: string | null;
  /** serverTime - clientTime, ms */
  clockOffset: number;
  rewards: { rewards: RewardSummary; pearls: number; gameId: number } | null;
  toast: { id: number; text: string; tone: 'info' | 'error' } | null;
  replaysLeft: number | null;
  settings: Settings;
  pendingRoomCode: string | null;
}

const SETTINGS_KEY = 'sinkmora.settings';

function loadSettings(): Settings {
  const defaults: Settings = {
    master: 0.8,
    music: 0.5,
    sfx: 0.8,
    visualSound: false,
    reducedMotion: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') };
  } catch {
    return defaults;
  }
}

let state: AppState = {
  screen: 'boot',
  player: null,
  connection: 'offline',
  room: null,
  you: null,
  clockOffset: 0,
  rewards: null,
  toast: null,
  replaysLeft: null,
  settings: loadSettings(),
  pendingRoomCode: null,
};

const listeners = new Set<() => void>();

export function getState() {
  return state;
}

export function setState(patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)) {
  const p = typeof patch === 'function' ? patch(state) : patch;
  state = { ...state, ...p };
  if (p.settings) {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
    } catch {
      /* private mode */
    }
  }
  listeners.forEach((l) => l());
}

export function useApp<T>(select: (s: AppState) => T): T {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => select(state),
  );
}

let toastId = 0;
export function toast(text: string, tone: 'info' | 'error' = 'info') {
  const id = ++toastId;
  setState({ toast: { id, text, tone } });
  setTimeout(() => {
    if (state.toast?.id === id) setState({ toast: null });
  }, 4200);
}

export const serverNow = () => Date.now() + state.clockOffset;
export const go = (screen: Screen) => setState({ screen });
