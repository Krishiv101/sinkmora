import { getState, setState, type PublicPlayer } from './store';

const TOKEN_KEY = 'sinkmora.token';
const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '';

export const getToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

export const setToken = (t: string | null) => {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
};

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api${path}`, {
      method: init.method ?? 'GET',
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((data as { error?: string }).error ?? `Request failed (${res.status}).`, res.status);
  return data as T;
}

export async function refreshPlayer() {
  const { player } = await api<{ player: PublicPlayer }>('/me');
  setState({ player });
  return player;
}

export function applyPlayer(player: PublicPlayer) {
  setState({ player });
}

export function patchPearls(pearls: number) {
  const p = getState().player;
  if (p) setState({ player: { ...p, profile: { ...p.profile, pearls } } });
}

export function wsUrl() {
  if (API_BASE) return API_BASE.replace(/^http/, 'ws') + '/ws';
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${location.host}/ws`;
}
