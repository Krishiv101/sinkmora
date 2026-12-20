import { clamp, normalizeHsv, type HSV } from './color';
import { estimateTruth } from './challenges';
import { Rng } from './rng';
import type { Answer, BotLevel, Challenge } from './types';

// Bots never produce a score directly. They read the same challenge data a
// player sees, form an imperfect "memory" of it, and submit an answer that the
// server then scores with exactly the same code it uses for humans.

export interface BotProfile {
  id: string;
  name: string;
  level: BotLevel;
  tagline: string;
  suit: string; // outfit id from the catalog, for their avatar
}

export const BOT_ROSTER: BotProfile[] = [
  { id: 'bot-pip', name: 'Pip Lantern', level: 'easy', tagline: 'Forgets things on purpose. Probably.', suit: 'suit-kelp' },
  { id: 'bot-murk', name: 'Murk', level: 'easy', tagline: 'Squints a lot.', suit: 'suit-rust' },
  { id: 'bot-dory', name: 'Nell Barnacle', level: 'easy', tagline: 'Here for the snacks.', suit: 'suit-coral' },
  { id: 'bot-tide', name: 'Tidewell', level: 'medium', tagline: 'Steady hands, steady breath.', suit: 'suit-brass' },
  { id: 'bot-vance', name: 'Coral Vance', level: 'medium', tagline: 'Notes everything in a waterproof pad.', suit: 'suit-coral' },
  { id: 'bot-ossi', name: 'Ossian Reef', level: 'medium', tagline: 'Hums while he works.', suit: 'suit-kelp' },
  { id: 'bot-juno', name: 'Juno Fathom', level: 'hard', tagline: 'Has never surfaced early.', suit: 'suit-abyss' },
  { id: 'bot-abbot', name: 'The Abbot', level: 'hard', tagline: 'Remembers every color he has ever seen.', suit: 'suit-lantern' },
  { id: 'bot-sable', name: 'Sable Ng', level: 'hard', tagline: 'Counts in cents.', suit: 'suit-abyss' },
];

const LEVELS: Record<BotLevel, { noise: number; blunder: number }> = {
  easy: { noise: 0.6, blunder: 0.14 },
  medium: { noise: 0.3, blunder: 0.06 },
  hard: { noise: 0.1, blunder: 0.02 },
};

function perceiveColor(c: HSV, k: number, rng: Rng): HSV {
  // Real people drift toward more saturated, brighter memories of colors.
  return normalizeHsv({
    h: c.h + rng.gauss() * 26 * k,
    s: c.s + rng.gauss() * 18 * k + 6 * k,
    v: c.v + rng.gauss() * 16 * k + 4 * k,
  });
}

export function botAnswer(challenge: Challenge, level: BotLevel, rng: Rng): Answer {
  const p = LEVELS[level];
  const blunder = rng.chance(p.blunder);
  // harder rounds make everyone noisier; a blunder is a bad round
  const k = p.noise * (1 + 0.1 * challenge.difficulty) * (blunder ? 3 : 1);

  switch (challenge.type) {
    case 'color':
      return { type: 'color', color: perceiveColor(challenge.target, k, rng) };

    case 'pattern': {
      const n = challenge.cells.length;
      const cells = new Array(n).fill(-1);
      const recall = clamp(1 - 0.42 * k, 0.15, 0.995);
      const colorRecall = clamp(1 - 0.35 * k, 0.2, 0.995);
      const empties = challenge.cells.map((c, i) => (c < 0 ? i : -1)).filter((i) => i >= 0);
      challenge.cells.forEach((target, i) => {
        if (target < 0) return;
        if (rng.chance(recall)) {
          cells[i] = rng.chance(colorRecall) ? target : rng.int(0, challenge.palette.length - 1);
        } else if (empties.length && rng.chance(0.35)) {
          // misplaced: paints a nearby empty cell instead
          const j = rng.pick(empties);
          cells[j] = target;
        }
      });
      return { type: 'pattern', cells };
    }

    case 'gradient':
      return {
        type: 'gradient',
        stops: challenge.stops.map((s, i, arr) => ({
          pos: i === 0 || i === arr.length - 1 ? clamp(s.pos + rng.gauss() * 6 * k, 0, 100) : clamp(s.pos + rng.gauss() * 22 * k, 0, 100),
          color: perceiveColor(s.color, k, rng),
        })),
      };

    case 'sound':
      return {
        type: 'sound',
        tones: challenge.tones.map((f) => clamp(f * Math.pow(2, (rng.gauss() * 330 * k) / 1200), challenge.minHz, challenge.maxHz)),
      };

    case 'sequence': {
      const len = challenge.sequence.length;
      const errP = clamp(0.42 * k * (0.6 + len / 10), 0, 0.9);
      const taps = challenge.sequence.map((t) => (rng.chance(errP) ? rng.int(0, challenge.pads.length - 1) : t));
      return { type: 'sequence', taps };
    }

    case 'estimate': {
      const truth = estimateTruth(challenge.figure);
      const span = challenge.figure.kind === 'angle' ? 15 : challenge.figure.kind === 'area' ? 15 : 12;
      return { type: 'estimate', value: clamp(truth + rng.gauss() * span * 1.5 * k, challenge.min, challenge.max) };
    }
  }
}

/** When during the answer window a bot submits (fraction 0-1). */
export function botSubmitFraction(level: BotLevel, rng: Rng): number {
  const base = level === 'hard' ? 0.25 : level === 'medium' ? 0.35 : 0.45;
  return clamp(base + rng.range(0, 0.35), 0.1, 0.9);
}
