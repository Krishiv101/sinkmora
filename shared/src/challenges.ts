import { Rng } from './rng';
import type { HSV } from './color';
import {
  CHALLENGE_TYPES,
  ROUNDS_PER_DIVE,
  type Challenge,
  type ChallengeType,
  type DiveMode,
  type EstimateChallenge,
  type EstimateFigure,
  type PadShape,
} from './types';

// Difficulty tables are indexed by difficulty 0 (round 1) .. 6 (round 7).
const D = (arr: number[], d: number) => arr[Math.max(0, Math.min(arr.length - 1, d))];

export const TIMING = {
  introMs: 2200,
  resultsMs: 7500,
  countdownMs: 3000,
  /** grace for network latency after the answer deadline */
  graceMs: 750,
};

function hueDistance(a: number, b: number) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

function genColor(rng: Rng, d: number): HSV {
  // Early rounds: vivid, distinct colors. Later rounds: muted, darker, subtler.
  const h = rng.range(0, 360);
  if (d <= 2) return { h, s: rng.range(55, 95), v: rng.range(62, 96) };
  if (d <= 4) return { h, s: rng.range(30, 82), v: rng.range(42, 90) };
  return { h, s: rng.range(14, 62), v: rng.range(26, 78) };
}

function makeColor(rng: Rng, d: number, round: number): Challenge {
  return {
    id: '',
    type: 'color',
    round,
    difficulty: d,
    viewMs: D([5000, 4500, 4000, 3500, 3000, 2200, 1600], d),
    answerMs: 25000,
    target: genColor(rng, d),
  };
}

function distinctPalette(rng: Rng, k: number, d: number): HSV[] {
  const offset = rng.range(0, 360);
  // Late rounds pack hues closer together so colors become harder to tell apart.
  const spread = d >= 5 ? 250 : 360;
  const order = rng.shuffle(Array.from({ length: k }, (_, i) => i));
  return order.map((i) => ({
    h: (offset + (spread / k) * i + rng.range(-6, 6) + 360) % 360,
    s: rng.range(62, 86),
    v: rng.range(74, 96),
  }));
}

function makePattern(rng: Rng, d: number, round: number): Challenge {
  const size = D([3, 3, 4, 4, 4, 5, 5], d);
  const k = D([2, 2, 3, 3, 4, 4, 5], d);
  const filled = D([4, 5, 6, 8, 9, 11, 13], d);
  const palette = distinctPalette(rng, k, d);
  const cells = new Array(size * size).fill(-1);
  const positions = rng.shuffle(Array.from({ length: size * size }, (_, i) => i)).slice(0, filled);
  positions.forEach((p, i) => {
    // guarantee every palette color appears at least once
    cells[p] = i < k ? i : rng.int(0, k - 1);
  });
  return {
    id: '',
    type: 'pattern',
    round,
    difficulty: d,
    viewMs: D([5000, 4800, 5000, 4600, 4400, 4200, 3800], d),
    answerMs: 35000,
    size,
    palette,
    cells,
  };
}

function makeGradient(rng: Rng, d: number, round: number): Challenge {
  const n = D([2, 2, 3, 3, 3, 4, 4], d);
  const colors: HSV[] = [];
  for (let i = 0; i < n; i++) {
    let c: HSV;
    let tries = 0;
    do {
      c = genColor(rng, Math.min(d, 4));
      tries++;
    } while (i > 0 && hueDistance(c.h, colors[i - 1].h) < 45 && tries < 20);
    colors.push(c);
  }
  let positions: number[];
  if (n === 2) positions = [0, 100];
  else if (n === 3) positions = [0, Math.round(rng.range(28, 72)), 100];
  else {
    const a = Math.round(rng.range(20, 42));
    const b = Math.round(rng.range(58, 80));
    positions = [0, a, b, 100];
  }
  // Later rounds move the end stops inward so transitions are less obvious.
  if (d >= 5) {
    positions[0] = Math.round(rng.range(0, 12));
    positions[n - 1] = Math.round(rng.range(88, 100));
  }
  return {
    id: '',
    type: 'gradient',
    round,
    difficulty: d,
    viewMs: D([5500, 5000, 5000, 4500, 4000, 3500, 3000], d),
    answerMs: 50000,
    stops: positions.map((pos, i) => ({ pos, color: colors[i] })),
  };
}

export const SOUND_RANGE = { minHz: 220, maxHz: 880 };

function makeSound(rng: Rng, d: number, round: number): Challenge {
  const count = D([1, 1, 1, 2, 2, 3, 3], d);
  const toneMs = D([1300, 1100, 900, 850, 750, 700, 600], d);
  const gapMs = 300;
  const leadMs = 700;
  const tones: number[] = [];
  const semis = (f: number) => 12 * Math.log2(f / SOUND_RANGE.minHz);
  const maxSemi = semis(SOUND_RANGE.maxHz);
  while (tones.length < count) {
    // keep tones away from the extreme ends of the slider
    const s = rng.range(1.5, maxSemi - 1.5);
    const f = SOUND_RANGE.minHz * Math.pow(2, s / 12);
    if (tones.every((t) => Math.abs(semis(t) - s) >= 3)) tones.push(Math.round(f * 10) / 10);
  }
  return {
    id: '',
    type: 'sound',
    round,
    difficulty: d,
    viewMs: leadMs + count * (toneMs + gapMs) + 300,
    answerMs: 30000 + count * 5000,
    tones,
    toneMs,
    gapMs,
    leadMs,
    replays: D([2, 2, 1, 1, 1, 1, 0], d),
    ...SOUND_RANGE,
  };
}

const SHAPES: PadShape[] = ['circle', 'triangle', 'square', 'diamond', 'star', 'hex', 'cross', 'ring', 'wave'];

function makeSequence(rng: Rng, d: number, round: number): Challenge {
  const padCount = D([4, 4, 6, 6, 6, 9, 9], d);
  const len = D([3, 4, 5, 6, 7, 8, 9], d);
  const stepMs = D([820, 760, 700, 640, 580, 520, 470], d);
  const leadMs = 800;
  const shapes = rng.shuffle(SHAPES).slice(0, padCount);
  // Late rounds reuse a few hues, so players must track shape and position too.
  const hueCount = d >= 5 ? 3 : padCount;
  const base = rng.range(0, 360);
  const hues = Array.from({ length: hueCount }, (_, i) => (base + (360 / hueCount) * i) % 360);
  const pads = shapes.map((shape, i) => ({
    shape,
    color: { h: hues[i % hueCount], s: rng.range(55, 75), v: rng.range(82, 96) },
  }));
  const sequence: number[] = [];
  for (let i = 0; i < len; i++) {
    let p = rng.int(0, padCount - 1);
    // avoid triple repeats which are hard to read visually
    if (i >= 1 && p === sequence[i - 1] && rng.chance(0.7)) p = (p + rng.int(1, padCount - 1)) % padCount;
    sequence.push(p);
  }
  return {
    id: '',
    type: 'sequence',
    round,
    difficulty: d,
    viewMs: leadMs + len * stepMs + 300,
    answerMs: 9000 + len * 1800,
    pads,
    sequence,
    stepMs,
    leadMs,
  };
}

function makeEstimate(rng: Rng, d: number, round: number): Challenge {
  const pools: EstimateFigure['kind'][][] = [
    ['angle', 'fill'],
    ['length', 'angle'],
    ['fill', 'length'],
    ['area', 'angle'],
    ['fill', 'area', 'length'],
    ['angle', 'area', 'fill'],
    ['area', 'fill', 'length', 'angle'],
  ];
  const kind = rng.pick(pools[Math.max(0, Math.min(d, 6))]);
  const hard = d >= 3;
  let figure: EstimateFigure;
  let prompt: string;
  let unit: '°' | '%' = '%';
  let min = 0;
  let max = 100;
  switch (kind) {
    case 'angle':
      figure = {
        kind: 'angle',
        angle: Math.round(rng.range(12, 168)),
        rotation: hard ? Math.round(rng.range(-180, 180)) : 0,
        armA: rng.range(0.75, 1),
        armB: hard ? rng.range(0.45, 1) : rng.range(0.75, 1),
      };
      prompt = 'How wide was the angle?';
      unit = '°';
      max = 180;
      break;
    case 'fill': {
      const shapes = d <= 1 ? (['rect'] as const) : d <= 3 ? (['rect', 'circle'] as const) : (['circle', 'triangle', 'rect'] as const);
      figure = {
        kind: 'fill',
        shape: rng.pick(shapes),
        level: Math.round(rng.range(0.08, 0.92) * 1000) / 1000,
        rotation: d >= 5 ? Math.round(rng.range(-25, 25)) : 0,
      };
      prompt = 'What share of the shape\u2019s area was filled?';
      break;
    }
    case 'length': {
      const a = rng.range(0.55, 1);
      const ratio = rng.range(0.12, 0.95);
      figure = {
        kind: 'length',
        a,
        b: a * ratio,
        angleA: hard ? Math.round(rng.range(-60, 60)) : 0,
        angleB: hard ? Math.round(rng.range(-60, 60)) : 0,
      };
      prompt = 'The shorter line was what % of the longer one?';
      break;
    }
    case 'area':
    default: {
      const r1 = rng.range(0.6, 1);
      const r2 = r1 * Math.sqrt(rng.range(0.08, 0.9));
      figure = { kind: 'area', r1, r2, offset: rng.range(-0.3, 0.3) };
      prompt = 'The small circle\u2019s area was what % of the large one?';
      break;
    }
  }
  const c: EstimateChallenge = {
    id: '',
    type: 'estimate',
    round,
    difficulty: d,
    viewMs: D([6000, 5500, 5000, 4500, 4000, 3200, 2600], d),
    answerMs: 20000,
    figure,
    prompt,
    unit,
    min,
    max,
  };
  return c;
}

/** Ground truth for a visual estimate. Lives in shared code so the server can score it. */
export function estimateTruth(figure: EstimateFigure): number {
  switch (figure.kind) {
    case 'angle':
      return figure.angle;
    case 'length':
      return (Math.min(figure.a, figure.b) / Math.max(figure.a, figure.b)) * 100;
    case 'area':
      return (Math.pow(Math.min(figure.r1, figure.r2), 2) / Math.pow(Math.max(figure.r1, figure.r2), 2)) * 100;
    case 'fill': {
      const t = figure.level; // fraction of the shape's height that is filled, from the bottom
      if (figure.shape === 'rect') return t * 100;
      if (figure.shape === 'triangle') return (1 - Math.pow(1 - t, 2)) * 100; // apex up
      const theta = 2 * Math.acos(1 - 2 * t); // circular segment
      return ((theta - Math.sin(theta)) / (2 * Math.PI)) * 100;
    }
  }
}

const MAKERS: Record<ChallengeType, (rng: Rng, d: number, round: number) => Challenge> = {
  color: makeColor,
  pattern: makePattern,
  gradient: makeGradient,
  sound: makeSound,
  sequence: makeSequence,
  estimate: makeEstimate,
};

export function generateChallenge(type: ChallengeType, difficulty: number, seed: string, round = difficulty): Challenge {
  const rng = new Rng(`${seed}|${type}|${round}|${difficulty}`);
  const c = MAKERS[type](rng, difficulty, round);
  c.id = `${seed}:${round}`;
  return c;
}

/** Pick the challenge type for each of the seven rounds. */
export function planDive(seed: string, mode: DiveMode): ChallengeType[] {
  if (mode.kind === 'themed') return Array(ROUNDS_PER_DIVE).fill(mode.theme);
  const rng = new Rng(`${seed}|plan`);
  const counts: Record<string, number> = {};
  const plan: ChallengeType[] = [];
  for (let r = 0; r < ROUNDS_PER_DIVE; r++) {
    const prev = plan[r - 1];
    const candidates = CHALLENGE_TYPES.filter((t) => t !== prev && (counts[t] ?? 0) < 2);
    const unused = candidates.filter((t) => !counts[t]);
    // strongly prefer types we have not seen yet in this dive
    const pool = unused.length > 0 && rng.chance(0.85) ? unused : candidates;
    const t = rng.pick(pool);
    counts[t] = (counts[t] ?? 0) + 1;
    plan.push(t);
  }
  return plan;
}

export function generateDive(seed: string, mode: DiveMode): Challenge[] {
  return planDive(seed, mode).map((type, round) => generateChallenge(type, round, seed, round));
}

/** Server-side UTC date key; the daily dive resets at 00:00 UTC. */
export function dailyKey(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function dailySeed(key: string) {
  return `daily:${key}`;
}

/** Total time a round occupies (intro + view + answer + results). */
export function roundDuration(c: Challenge) {
  return TIMING.introMs + c.viewMs + c.answerMs + TIMING.resultsMs;
}
