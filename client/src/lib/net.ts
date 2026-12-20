// WebSocket connection: authentication, reconnection with backoff, and
// clock synchronisation so every client renders the server's timers.
import type { ClientMessage, ServerMessage } from '@sinkmora/shared';
import { getToken, patchPearls, refreshPlayer, setToken, wsUrl } from './api';
import { getState, setState, toast } from './store';
import { sfx } from './audio';

let ws: WebSocket | null = null;
let retry = 0;
let pingTimer: ReturnType<typeof setInterval> | null = null;
let wanted = false;
const samples: number[] = [];
const queue: ClientMessage[] = [];

function handle(msg: ServerMessage) {
  switch (msg.t) {
    case 'welcome':
      retry = 0;
      setState({ connection: 'online', you: msg.playerId, clockOffset: msg.serverTime - Date.now() });
      while (queue.length) send(queue.shift()!);
      return;
    case 'pong': {
      const now = Date.now();
      const rtt = now - msg.c;
      samples.push(msg.s + rtt / 2 - now);
      if (samples.length > 7) samples.shift();
      const sorted = samples.slice().sort((a, b) => a - b);
      setState({ clockOffset: sorted[Math.floor(sorted.length / 2)] });
      return;
    }
    case 'state': {
      const prev = getState().room;
      const patch: Parameters<typeof setState>[0] = { room: msg.room, you: msg.you };
      if (!prev || prev.round !== msg.room.round || prev.gameId !== msg.room.gameId) patch.replaysLeft = null;
      setState(patch);
      return;
    }
    case 'left':
      setState({ room: null });
      return;
    case 'replayOk':
      setState({ replaysLeft: msg.remaining });
      return;
    case 'replayDenied':
      setState({ replaysLeft: 0 });
      toast('No replays left for this round.');
      return;
    case 'rewards':
      patchPearls(msg.pearls);
      setState({ rewards: { rewards: msg.rewards, pearls: msg.pearls, gameId: getState().room?.gameId ?? 0 } });
      void refreshPlayer().catch(() => undefined);
      return;
    case 'error':
      if (msg.code === 'unauthenticated') {
        setToken(null);
        setState({ player: null, screen: 'onboarding', room: null });
        disconnect();
        return;
      }
      if (msg.code === 'replaced') {
        wanted = false;
        toast('This account was opened in another tab.', 'error');
        return;
      }
      sfx('error');
      toast(msg.message, 'error');
      return;
  }
}

export function connect() {
  const token = getToken();
  if (!token) return;
  wanted = true;
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
  setState({ connection: 'connecting' });
  const sock = new WebSocket(wsUrl());
  ws = sock;
  sock.onopen = () => {
    sock.send(JSON.stringify({ t: 'hello', token }));
    if (pingTimer) clearInterval(pingTimer);
    const ping = () => sock.readyState === WebSocket.OPEN && sock.send(JSON.stringify({ t: 'ping', c: Date.now() }));
    ping();
    setTimeout(ping, 300);
    pingTimer = setInterval(ping, 5000);
  };
  sock.onmessage = (e) => {
    try {
      handle(JSON.parse(e.data));
    } catch (err) {
      console.error('bad message', err);
    }
  };
  sock.onclose = () => {
    if (ws !== sock) return;
    ws = null;
    if (pingTimer) clearInterval(pingTimer);
    setState({ connection: 'offline' });
    if (!wanted) return;
    retry++;
    const delay = Math.min(8000, 400 * 2 ** Math.min(retry, 5));
    setTimeout(connect, delay);
  };
}

export function disconnect() {
  wanted = false;
  ws?.close();
  ws = null;
}

export function send(msg: ClientMessage) {
  if (ws && ws.readyState === WebSocket.OPEN && getState().connection === 'online') ws.send(JSON.stringify(msg));
  else {
    queue.push(msg);
    connect();
  }
}
