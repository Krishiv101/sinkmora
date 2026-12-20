import type { HSV } from './color';

export const CHALLENGE_TYPES = ['color', 'pattern', 'gradient', 'sound', 'sequence', 'estimate'] as const;
export type ChallengeType = (typeof CHALLENGE_TYPES)[number];

export const CHALLENGE_INFO: Record<ChallengeType, { name: string; short: string; brief: string }> = {
  color: { name: 'Color Recall', short: 'Color', brief: 'Memorize the color. Rebuild it from hue, saturation and brightness.' },
  pattern: { name: 'Pattern Recall', short: 'Pattern', brief: 'Memorize where each color sits on the grid, then paint it back.' },
  gradient: { name: 'Gradient Guess', short: 'Gradient', brief: 'Study the gradient. Recreate every stop and where it blends.' },
  sound: { name: 'Sound Memory', short: 'Sound', brief: 'Listen to the tones. Tune each one back to the same pitch.' },
  sequence: { name: 'Sequence Memory', short: 'Sequence', brief: 'Watch the signals light up. Repeat them in the same order.' },
  estimate: { name: 'Visual Estimate', short: 'Estimate', brief: 'Read the figure by eye. Estimate the measurement.' },
};

export const ROUNDS_PER_DIVE = 7;
export const MAX_ACCURACY = 100;
export const METERS_PER_POINT = 10;

interface ChallengeBase {
  id: string;
  round: number; // 0-based
  difficulty: number; // 0-6
  /** how long the reference is visible / audible */
  viewMs: number;
  /** response window after the reference disappears */
  answerMs: number;
}

export interface ColorChallenge extends ChallengeBase {
  type: 'color';
  target: HSV;
}

export interface PatternChallenge extends ChallengeBase {
  type: 'pattern';
  size: number;
  palette: HSV[];
  /** row-major, -1 = empty, otherwise palette index */
  cells: number[];
}

export interface GradientStop {
  pos: number; // 0-100
  color: HSV;
}

export interface GradientChallenge extends ChallengeBase {
  type: 'gradient';
  stops: GradientStop[];
}

export interface SoundChallenge extends ChallengeBase {
  type: 'sound';
  tones: number[]; // Hz
  toneMs: number;
  gapMs: number;
  leadMs: number;
  replays: number;
  minHz: number;
  maxHz: number;
}

export type PadShape = 'circle' | 'triangle' | 'square' | 'diamond' | 'star' | 'hex' | 'cross' | 'ring' | 'wave';

export interface SequenceChallenge extends ChallengeBase {
  type: 'sequence';
  pads: { shape: PadShape; color: HSV }[];
  sequence: number[];
  stepMs: number;
  leadMs: number;
}

export type EstimateFigure =
  | { kind: 'angle'; angle: number; rotation: number; armA: number; armB: number }
  | { kind: 'fill'; shape: 'rect' | 'circle' | 'triangle'; level: number; rotation: number }
  | { kind: 'length'; a: number; b: number; angleA: number; angleB: number }
  | { kind: 'area'; r1: number; r2: number; offset: number };

export interface EstimateChallenge extends ChallengeBase {
  type: 'estimate';
  figure: EstimateFigure;
  prompt: string;
  unit: '°' | '%';
  min: number;
  max: number;
}

export type Challenge =
  | ColorChallenge
  | PatternChallenge
  | GradientChallenge
  | SoundChallenge
  | SequenceChallenge
  | EstimateChallenge;

export type Answer =
  | { type: 'color'; color: HSV }
  | { type: 'pattern'; cells: number[] }
  | { type: 'gradient'; stops: GradientStop[] }
  | { type: 'sound'; tones: number[] }
  | { type: 'sequence'; taps: number[] }
  | { type: 'estimate'; value: number };

export type DiveMode =
  | { kind: 'mixed' }
  | { kind: 'themed'; theme: ChallengeType };

export type BotLevel = 'easy' | 'medium' | 'hard';
