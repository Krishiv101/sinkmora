// All sound is synthesized live with the Web Audio API: no audio files, no
// third-party samples, nothing to license.
import { getState } from './store';

let ctx: AudioContext | null = null;
let master: GainNode;
let musicBus: GainNode;
let sfxBus: GainNode;
let toneBus: GainNode;
let ambient: { stop(): void } | null = null;
let music: { stop(): void } | null = null;

function ensure(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    ctx = new AC();
    master = ctx.createGain();
    master.connect(ctx.destination);
    musicBus = ctx.createGain();
    musicBus.connect(master);
    sfxBus = ctx.createGain();
    sfxBus.connect(master);
    // challenge tones ignore the sfx slider so Sound Memory always works
    toneBus = ctx.createGain();
    toneBus.connect(master);
    applyVolumes();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Call from any user gesture; browsers only allow audio after one. */
export function unlockAudio() {
  ensure();
}

export function audioReady() {
  return !!ctx && ctx.state === 'running';
}

export function applyVolumes() {
  if (!ctx) return;
  const s = getState().settings;
  const t = ctx.currentTime;
  master.gain.setTargetAtTime(s.master, t, 0.05);
  musicBus.gain.setTargetAtTime(s.music * 0.9, t, 0.05);
  sfxBus.gain.setTargetAtTime(s.sfx * 0.7, t, 0.05);
  toneBus.gain.setTargetAtTime(1, t, 0.05);
}

function blip(freq: number, start: number, dur: number, opts: { type?: OscillatorType; gain?: number; to?: number; bus?: GainNode } = {}) {
  const c = ctx!;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = opts.type ?? 'sine';
  o.frequency.setValueAtTime(freq, start);
  if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, start + dur);
  const peak = opts.gain ?? 0.2;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(peak, start + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(opts.bus ?? sfxBus);
  o.start(start);
  o.stop(start + dur + 0.05);
}

function noiseBuffer(c: AudioContext, seconds: number, brown = false) {
  const buf = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    if (brown) {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    } else d[i] = w;
  }
  return buf;
}

function bubbles(start: number, count: number) {
  for (let i = 0; i < count; i++) {
    const t = start + i * 0.07 + Math.random() * 0.05;
    const f = 500 + Math.random() * 900;
    blip(f, t, 0.08, { to: f * 2.2, gain: 0.05 });
  }
}

export type Sfx = 'click' | 'tick' | 'go' | 'submit' | 'good' | 'ok' | 'bad' | 'depth' | 'reveal' | 'error' | 'buy' | 'pad';

export function sfx(name: Sfx, arg = 0) {
  const c = ensure();
  if (!c) return;
  const t = c.currentTime + 0.005;
  switch (name) {
    case 'click':
      blip(880, t, 0.06, { gain: 0.07, type: 'triangle' });
      break;
    case 'tick':
      blip(1320, t, 0.05, { gain: 0.08 });
      break;
    case 'go':
      blip(660, t, 0.12, { gain: 0.12 });
      blip(990, t + 0.08, 0.2, { gain: 0.12 });
      break;
    case 'submit':
      blip(520, t, 0.08, { gain: 0.1, type: 'triangle' });
      blip(780, t + 0.06, 0.14, { gain: 0.1, type: 'triangle' });
      break;
    case 'good':
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => blip(f, t + i * 0.07, 0.5, { gain: 0.1 }));
      break;
    case 'ok':
      [440, 554.37, 659.25].forEach((f, i) => blip(f, t + i * 0.08, 0.4, { gain: 0.09 }));
      break;
    case 'bad':
      blip(330, t, 0.25, { gain: 0.1, type: 'triangle', to: 247 });
      blip(220, t + 0.15, 0.4, { gain: 0.09, type: 'triangle', to: 180 });
      break;
    case 'depth':
      blip(420, t, 1.4, { gain: 0.08, to: 70 });
      bubbles(t + 0.1, 9);
      break;
    case 'reveal':
      blip(196, t, 0.9, { gain: 0.1 });
      blip(293.66, t + 0.05, 0.9, { gain: 0.06 });
      break;
    case 'error':
      blip(180, t, 0.18, { gain: 0.1, type: 'square' });
      break;
    case 'buy':
      [784, 1175, 1568].forEach((f, i) => blip(f, t + i * 0.05, 0.3, { gain: 0.08 }));
      break;
    case 'pad':
      blip(arg || 440, t, 0.32, { gain: 0.12, type: 'triangle' });
      break;
  }
}

/** Play a challenge tone sequence. `when` is seconds from now. */
export function playTones(tones: number[], toneMs: number, gapMs: number, when = 0) {
  const c = ensure();
  if (!c) return;
  let t = c.currentTime + Math.max(0, when) + 0.02;
  for (const f of tones) {
    const dur = toneMs / 1000;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.28, t + 0.03);
    g.gain.setValueAtTime(0.28, t + dur - 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(toneBus);
    o.start(t);
    o.stop(t + dur + 0.02);
    t += (toneMs + gapMs) / 1000;
  }
}

export function startAmbient() {
  const c = ensure();
  if (!c || ambient) return;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, 6, true);
  src.loop = true;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 380;
  const lfo = c.createOscillator();
  const lfoGain = c.createGain();
  lfo.frequency.value = 0.07;
  lfoGain.gain.value = 160;
  lfo.connect(lfoGain).connect(lp.frequency);
  const g = c.createGain();
  g.gain.value = 0.0001;
  g.gain.exponentialRampToValueAtTime(0.35, c.currentTime + 3);
  src.connect(lp).connect(g).connect(musicBus);
  // a slow, low drone underneath the water
  const drones = [55, 82.4].map((f) => {
    const o = c.createOscillator();
    o.frequency.value = f;
    const dg = c.createGain();
    dg.gain.value = 0.035;
    o.connect(dg).connect(g);
    o.start();
    return o;
  });
  src.start();
  lfo.start();
  ambient = {
    stop() {
      const t = c.currentTime;
      g.gain.setTargetAtTime(0.0001, t, 0.6);
      setTimeout(() => {
        src.stop();
        lfo.stop();
        drones.forEach((d) => d.stop());
      }, 2500);
    },
  };
}

export function stopAmbient() {
  ambient?.stop();
  ambient = null;
}

/** A short generative piece for the final results screen. */
export function playFinale(good: boolean) {
  const c = ensure();
  if (!c) return;
  music?.stop();
  const root = good ? 261.63 : 220;
  const scale = good ? [0, 4, 7, 11, 14, 16, 19] : [0, 3, 7, 10, 12, 15, 19];
  const step = 0.18;
  const start = c.currentTime + 0.1;
  const oscs: OscillatorNode[] = [];
  const pattern = [0, 2, 4, 6, 4, 2, 1, 3, 5, 3, 0, 2, 4, 6, 5, 4];
  pattern.forEach((deg, i) => {
    const f = root * Math.pow(2, scale[deg] / 12);
    blip(f, start + i * step, 0.5, { gain: 0.06, type: 'triangle', bus: musicBus });
  });
  // pad chord under the arpeggio
  [0, 2, 4].forEach((deg) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.value = (root / 2) * Math.pow(2, scale[deg] / 12);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(0.05, start + 0.8);
    g.gain.exponentialRampToValueAtTime(0.0001, start + pattern.length * step + 1.6);
    o.connect(g).connect(musicBus);
    o.start(start);
    o.stop(start + pattern.length * step + 1.8);
    oscs.push(o);
  });
  music = {
    stop() {
      oscs.forEach((o) => {
        try {
          o.stop();
        } catch {
          /* already stopped */
        }
      });
    },
  };
}
