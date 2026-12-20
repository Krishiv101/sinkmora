import { clamp, deltaEHsv, deltaERgb, normalizeHsv, sampleGradient, type HSV } from './color';
import { estimateTruth } from './challenges';
import { METERS_PER_POINT, type Answer, type Challenge, type GradientStop } from './types';

/**
 * Shared error -> accuracy curve. Every mode measures its error in a natural
 * unit (Delta E, cents, degrees, percentage points) and divides by a
 * per-mode `scale` chosen so that "noticeably off" lands in a similar place
 * on the 0-100 scale for every mode.
 */
export function accuracyFromError(error: number, scale: number, power = 1.5): number {
  if (!Number.isFinite(error)) return 0;
  return 100 * Math.exp(-Math.pow(Math.max(0, error) / scale, power));
}

export const SCALES = {
  colorDeltaE: 17,
  gradientDeltaE: 19,
  soundCents: 270,
  angleDeg: 15,
  fillPts: 13,
  lengthPts: 12,
  areaPts: 15,
};

export const roundAccuracy = (x: number) => Math.round(clamp(x, 0, 100) * 10) / 10;

/** Depth earned = 10 x accuracy, in whole meters. */
export const depthFromAccuracy = (accuracy: number) => Math.round(roundAccuracy(accuracy) * METERS_PER_POINT);

// ---------------------------------------------------------------- validation

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

function cleanHsv(raw: unknown): HSV | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!isNum(r.h) || !isNum(r.s) || !isNum(r.v)) return null;
  return normalizeHsv({ h: r.h, s: r.s, v: r.v });
}

/**
 * Validate an untrusted answer from a client (or bot) against the challenge it
 * claims to answer. Returns a sanitized answer, or null if it is malformed.
 */
export function validateAnswer(challenge: Challenge, raw: unknown): Answer | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.type !== challenge.type) return null;
  switch (challenge.type) {
    case 'color': {
      const color = cleanHsv(r.color);
      return color ? { type: 'color', color } : null;
    }
    case 'pattern': {
      const cells = r.cells;
      const n = challenge.size * challenge.size;
      if (!Array.isArray(cells) || cells.length !== n) return null;
      const k = challenge.palette.length;
      if (!cells.every((c) => Number.isInteger(c) && c >= -1 && c < k)) return null;
      return { type: 'pattern', cells: cells.slice() as number[] };
    }
    case 'gradient': {
      const stops = r.stops;
      if (!Array.isArray(stops) || stops.length !== challenge.stops.length) return null;
      const out: GradientStop[] = [];
      for (const s of stops) {
        if (!s || typeof s !== 'object') return null;
        const pos = (s as Record<string, unknown>).pos;
        const color = cleanHsv((s as Record<string, unknown>).color);
        if (!isNum(pos) || !color) return null;
        out.push({ pos: clamp(pos, 0, 100), color });
      }
      return { type: 'gradient', stops: out };
    }
    case 'sound': {
      const tones = r.tones;
      if (!Array.isArray(tones) || tones.length !== challenge.tones.length) return null;
      if (!tones.every(isNum)) return null;
      return { type: 'sound', tones: (tones as number[]).map((f) => clamp(f, challenge.minHz, challenge.maxHz)) };
    }
    case 'sequence': {
      const taps = r.taps;
      if (!Array.isArray(taps) || taps.length > challenge.sequence.length) return null;
      if (!taps.every((t) => Number.isInteger(t) && t >= 0 && t < challenge.pads.length)) return null;
      return { type: 'sequence', taps: taps.slice() as number[] };
    }
    case 'estimate': {
      if (!isNum(r.value)) return null;
      return { type: 'estimate', value: clamp(r.value, challenge.min, challenge.max) };
    }
  }
}

// ------------------------------------------------------------------- scoring

export function levenshtein(a: number[], b: number[]): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}

export interface ScoreDetail {
  accuracy: number;
  /** human-readable error, e.g. "ΔE 4.2" or "38 cents" */
  errorLabel: string;
}

/**
 * Official scoring. Only ever trust this when run on the server with a
 * validated answer. Returns accuracy rounded to one decimal place.
 */
export function scoreAnswer(challenge: Challenge, answer: Answer | null): ScoreDetail {
  if (!answer || answer.type !== challenge.type) return { accuracy: 0, errorLabel: 'No answer' };
  switch (challenge.type) {
    case 'color': {
      const a = answer as Extract<Answer, { type: 'color' }>;
      const dE = deltaEHsv(challenge.target, a.color);
      return { accuracy: roundAccuracy(accuracyFromError(dE, SCALES.colorDeltaE)), errorLabel: `\u0394E ${dE.toFixed(1)}` };
    }
    case 'pattern': {
      const a = answer as Extract<Answer, { type: 'pattern' }>;
      let credit = 0;
      let filled = 0;
      let falsePositives = 0;
      challenge.cells.forEach((target, i) => {
        const guess = a.cells[i];
        if (target >= 0) {
          filled++;
          if (guess === target) credit += 1;
          else if (guess >= 0) {
            // right place, wrong color: partial credit by perceptual similarity
            const sim = accuracyFromError(deltaEHsv(challenge.palette[target], challenge.palette[guess]), SCALES.colorDeltaE) / 100;
            credit += 0.6 + 0.4 * sim;
          }
        } else if (guess >= 0) falsePositives++;
      });
      const raw = (credit - 0.6 * falsePositives) / Math.max(1, filled);
      const hits = challenge.cells.filter((t, i) => t >= 0 && a.cells[i] === t).length;
      return { accuracy: roundAccuracy(raw * 100), errorLabel: `${hits}/${filled} exact` };
    }
    case 'gradient': {
      const a = answer as Extract<Answer, { type: 'gradient' }>;
      const N = 25;
      let total = 0;
      for (let i = 0; i < N; i++) {
        const t = (i / (N - 1)) * 100;
        total += deltaERgb(sampleGradient(challenge.stops, t), sampleGradient(a.stops, t));
      }
      const mean = total / N;
      return { accuracy: roundAccuracy(accuracyFromError(mean, SCALES.gradientDeltaE)), errorLabel: `avg \u0394E ${mean.toFixed(1)}` };
    }
    case 'sound': {
      const a = answer as Extract<Answer, { type: 'sound' }>;
      const cents = challenge.tones.map((f, i) => Math.abs(1200 * Math.log2(a.tones[i] / f)));
      const mean = cents.reduce((s, c) => s + c, 0) / cents.length;
      return { accuracy: roundAccuracy(accuracyFromError(mean, SCALES.soundCents)), errorLabel: `${Math.round(mean)} cents off` };
    }
    case 'sequence': {
      const a = answer as Extract<Answer, { type: 'sequence' }>;
      const dist = levenshtein(challenge.sequence, a.taps);
      const acc = Math.max(0, 1 - dist / challenge.sequence.length) * 100;
      return { accuracy: roundAccuracy(acc), errorLabel: dist === 0 ? 'Perfect order' : `${dist} mistake${dist === 1 ? '' : 's'}` };
    }
    case 'estimate': {
      const a = answer as Extract<Answer, { type: 'estimate' }>;
      const truth = estimateTruth(challenge.figure);
      const err = Math.abs(a.value - truth);
      const scale =
        challenge.figure.kind === 'angle'
          ? SCALES.angleDeg
          : challenge.figure.kind === 'fill'
            ? SCALES.fillPts
            : challenge.figure.kind === 'length'
              ? SCALES.lengthPts
              : SCALES.areaPts;
      return {
        accuracy: roundAccuracy(accuracyFromError(err, scale)),
        errorLabel: `Actual ${truth.toFixed(0)}${challenge.unit}, off by ${err.toFixed(1)}${challenge.unit}`,
      };
    }
  }
}

/** The correct answer, used to show a reveal after the round closes. */
export function solutionFor(challenge: Challenge): Answer {
  switch (challenge.type) {
    case 'color':
      return { type: 'color', color: challenge.target };
    case 'pattern':
      return { type: 'pattern', cells: challenge.cells.slice() };
    case 'gradient':
      return { type: 'gradient', stops: challenge.stops.map((s) => ({ ...s })) };
    case 'sound':
      return { type: 'sound', tones: challenge.tones.slice() };
    case 'sequence':
      return { type: 'sequence', taps: challenge.sequence.slice() };
    case 'estimate':
      return { type: 'estimate', value: Math.round(estimateTruth(challenge.figure) * 10) / 10 };
  }
}
