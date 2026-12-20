import WebSocket from 'ws';
import type { RoomState, ServerMessage } from '@sinkmora/shared';

export class TestClient {
  ws!: WebSocket;
  log: ServerMessage[] = [];
  state: RoomState | null = null;
  you = '';
  token = '';
  name = '';
  private listeners = new Set<() => void>();

  constructor(private base: string) {}

  static async guest(base: string, name: string) {
    const c = new TestClient(base);
    const res = await fetch(`${base}/api/guest`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    const body = (await res.json()) as { token: string; player: { id: string } };
    c.token = body.token;
    c.you = body.player.id;
    c.name = name;
    await c.connect();
    return c;
  }

  async connect() {
    this.ws = new WebSocket(this.base.replace('http', 'ws') + '/ws');
    this.ws.on('message', (d) => {
      const m = JSON.parse(String(d)) as ServerMessage;
      this.log.push(m);
      if (m.t === 'state') this.state = m.room;
      this.listeners.forEach((l) => l());
    });
    await new Promise((r) => this.ws.once('open', r));
    const before = this.log.length;
    this.send({ t: 'hello', token: this.token });
    await this.waitMsg((m) => m.t === 'welcome', before);
  }

  send(msg: unknown) {
    this.ws.send(JSON.stringify(msg));
  }

  api(path: string, init: RequestInit = {}) {
    return fetch(`${this.base}${path}`, {
      ...init,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.token}`, ...(init.headers ?? {}) },
    }).then(async (r) => ({ status: r.status, body: (await r.json()) as any }));
  }

  waitMsg(pred: (m: ServerMessage) => boolean, since = 0, timeout = 15000): Promise<ServerMessage> {
    return new Promise((resolve, reject) => {
      const check = () => {
        const hit = this.log.slice(since).find(pred);
        if (hit) {
          this.listeners.delete(check);
          clearTimeout(t);
          resolve(hit);
        }
      };
      const t = setTimeout(() => {
        this.listeners.delete(check);
        reject(new Error(`timeout waiting for message; last state phase=${this.state?.phase} round=${this.state?.round}`));
      }, timeout);
      this.listeners.add(check);
      check();
    });
  }

  waitState(pred: (s: RoomState) => boolean, timeout = 15000): Promise<RoomState> {
    return new Promise((resolve, reject) => {
      const check = () => {
        if (this.state && pred(this.state)) {
          this.listeners.delete(check);
          clearTimeout(t);
          resolve(this.state);
        }
      };
      const t = setTimeout(() => {
        this.listeners.delete(check);
        reject(new Error(`timeout waiting for state; phase=${this.state?.phase} round=${this.state?.round}`));
      }, timeout);
      this.listeners.add(check);
      check();
    });
  }

  close() {
    this.ws.close();
  }
}
