import { describe, expect, it } from 'vitest';
import {
  CHALLENGE_TYPES,
  Rng,
  applyDive,
  botAnswer,
  dailySeed,
  deltaE2000,
  depthFromAccuracy,
  estimateTruth,
  generateChallenge,
  generateDive,
  hsvToRgb,
  newProfile,
  planDive,
  rgbToLab,
  scoreAnswer,
  solutionFor,
  validateAnswer,
  type BotLevel,
  type Challenge,
} from '../src';

describe('CIEDE2000', () => {
  // Reference pairs from Sharma, Wu & Dalal (2005), Table 1.
  const cases: [number[], number[], number][] = [
    [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
    [[50, 3.1571, -77.2803], [50, 0, -82.7485], 2.8615],
    [[50, 0, 0], [50, -1, 2], 2.3669],
    [[50, 2.5, 0], [73, 25, -18], 27.1492],
    [[50, 2.5, 0], [50, 3.1736, 0.5854], 1.0],
    [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
    [[22.7233, 20.0904, -46.694], [23.0331, 14.973, -42.5619], 2.0373],
    [[2.0776, 0.0795, -1.135], [0.9033, -0.0636, -0.5514], 0.9082],
  ];
  it.each(cases)('matches reference %#', (a, b, expected) => {
    expect(deltaE2000(a as [number, number, number], b as [number, number, number])).toBeCloseTo(expected, 3);
  });

  it('converts sRGB white to L=100', () => {
    const [L, a, b] = rgbToLab([255, 255, 255]);
    expect(L).toBeCloseTo(100, 1);
    expect(Math.abs(a)).toBeLessThan(0.05);
    expect(Math.abs(b)).toBeLessThan(0.05);
  });

  it('hsv pure red', () => {
    expect(hsvToRgb({ h: 0, s: 100, v: 100 }).map(Math.round)).toEqual([255, 0, 0]);
    expect(hsvToRgb({ h: 120, s: 100, v: 50 }).map(Math.round)).toEqual([0, 128, 0]);
  });
});

describe('generation', () => {
  it('is deterministic for the same seed', () => {
    expect(generateDive('abc', { kind: 'mixed' })).toEqual(generateDive('abc', { kind: 'mixed' }));
    expect(generateDive('abc', { kind: 'mixed' })).not.toEqual(generateDive('abd', { kind: 'mixed' }));
  });

  it('daily seed is identical for everyone on the same date', () => {
    const a = generateDive(dailySeed('2026-12-19'), { kind: 'mixed' });
    const b = generateDive(dailySeed('2026-12-19'), { kind: 'mixed' });
    expect(a).toEqual(b);
  });

  it('mixed dives never repeat a type back-to-back and use any type at most twice', () => {
    for (let i = 0; i < 500; i++) {
      const plan = planDive(`seed${i}`, { kind: 'mixed' });
      expect(plan).toHaveLength(7);
      for (let r = 1; r < 7; r++) expect(plan[r]).not.toBe(plan[r - 1]);
      for (const t of CHALLENGE_TYPES) expect(plan.filter((p) => p === t).length).toBeLessThanOrEqual(2);
    }
  });

  it('themed dives use one type and get harder', () => {
    for (const theme of CHALLENGE_TYPES) {
      const dive = generateDive('t', { kind: 'themed', theme });
      expect(dive.every((c) => c.type === theme)).toBe(true);
      expect(dive.map((c) => c.difficulty)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    }
    const colors = generateDive('t', { kind: 'themed', theme: 'color' });
    expect(colors[6].viewMs).toBeLessThan(colors[0].viewMs);
    const seq = generateDive('t', { kind: 'themed', theme: 'sequence' }) as Extract<Challenge, { type: 'sequence' }>[];
    expect(seq[6].sequence.length).toBeGreaterThan(seq[0].sequence.length);
    const pat = generateDive('t', { kind: 'themed', theme: 'pattern' }) as Extract<Challenge, { type: 'pattern' }>[];
    expect(pat[6].size).toBeGreaterThan(pat[0].size);
  });

  it('estimate truths are in range', () => {
    for (let i = 0; i < 300; i++) {
      const c = generateChallenge('estimate', i % 7, `e${i}`) as Extract<Challenge, { type: 'estimate' }>;
      const t = estimateTruth(c.figure);
      expect(t).toBeGreaterThanOrEqual(c.min);
      expect(t).toBeLessThanOrEqual(c.max);
    }
  });

  it('circle fill truth: half height = half area', () => {
    expect(estimateTruth({ kind: 'fill', shape: 'circle', level: 0.5, rotation: 0 })).toBeCloseTo(50, 5);
    expect(estimateTruth({ kind: 'fill', shape: 'triangle', level: 0.5, rotation: 0 })).toBeCloseTo(75, 5);
  });
});

describe('scoring', () => {
  it('perfect answers score 100 and earn 1000 m in every mode', () => {
    for (const type of CHALLENGE_TYPES) {
      for (let d = 0; d < 7; d++) {
        const c = generateChallenge(type, d, `p${d}`);
        const s = scoreAnswer(c, validateAnswer(c, solutionFor(c)));
        expect(s.accuracy).toBe(100);
        expect(depthFromAccuracy(s.accuracy)).toBe(1000);
      }
    }
  });

  it('depth = 10 x accuracy', () => {
    expect(depthFromAccuracy(95)).toBe(950);
    expect(depthFromAccuracy(85)).toBe(850);
    expect(depthFromAccuracy(70)).toBe(700);
    expect(depthFromAccuracy(50)).toBe(500);
    expect(depthFromAccuracy(20)).toBe(200);
    expect(depthFromAccuracy(87.3)).toBe(873);
  });

  it('missing or malformed answers score 0', () => {
    const c = generateChallenge('color', 0, 'x');
    expect(scoreAnswer(c, null).accuracy).toBe(0);
    expect(validateAnswer(c, { type: 'color', color: { h: 'a', s: 1, v: 1 } })).toBeNull();
    expect(validateAnswer(c, { type: 'pattern', cells: [] })).toBeNull();
    expect(validateAnswer(c, { type: 'color', color: { h: 10, s: 50, v: 50 }, accuracy: 100 })).toEqual({
      type: 'color',
      color: { h: 10, s: 50, v: 50 },
    });
  });

  it('rejects out-of-range pattern cells and over-long sequences', () => {
    const p = generateChallenge('pattern', 0, 'x') as Extract<Challenge, { type: 'pattern' }>;
    expect(validateAnswer(p, { type: 'pattern', cells: p.cells.map(() => 99) })).toBeNull();
    const s = generateChallenge('sequence', 0, 'x') as Extract<Challenge, { type: 'sequence' }>;
    expect(validateAnswer(s, { type: 'sequence', taps: [...s.sequence, 0] })).toBeNull();
  });

  it('closer color answers score higher', () => {
    const c = generateChallenge('color', 0, 'close') as Extract<Challenge, { type: 'color' }>;
    const near = scoreAnswer(c, { type: 'color', color: { ...c.target, h: c.target.h + 4 } }).accuracy;
    const far = scoreAnswer(c, { type: 'color', color: { ...c.target, h: c.target.h + 40 } }).accuracy;
    expect(near).toBeGreaterThan(far);
    expect(near).toBeLessThan(100);
  });

  it('sequence scoring by edit distance', () => {
    const c = generateChallenge('sequence', 2, 'seq') as Extract<Challenge, { type: 'sequence' }>;
    const taps = c.sequence.slice();
    taps[1] = (taps[1] + 1) % c.pads.length;
    expect(scoreAnswer(c, { type: 'sequence', taps }).accuracy).toBe(80);
    expect(scoreAnswer(c, { type: 'sequence', taps: [] }).accuracy).toBe(0);
  });

  it('sound scoring: one semitone off is decent but not perfect', () => {
    const c = generateChallenge('sound', 0, 's') as Extract<Challenge, { type: 'sound' }>;
    const acc = scoreAnswer(c, { type: 'sound', tones: c.tones.map((f) => f * Math.pow(2, 1 / 12)) }).accuracy;
    expect(acc).toBeGreaterThan(70);
    expect(acc).toBeLessThan(85);
  });
});

describe('bots', () => {
  function average(level: BotLevel) {
    const rng = new Rng(`bots-${level}`);
    const per: Record<string, number[]> = {};
    for (let i = 0; i < 150; i++) {
      for (const type of CHALLENGE_TYPES) {
        const c = generateChallenge(type, i % 7, `b${i}`);
        const ans = validateAnswer(c, botAnswer(c, level, rng));
        expect(ans).not.toBeNull(); // bots always submit legitimate, valid answers
        (per[type] ??= []).push(scoreAnswer(c, ans).accuracy);
      }
    }
    const byType = Object.fromEntries(Object.entries(per).map(([k, v]) => [k, v.reduce((a, b) => a + b, 0) / v.length]));
    const all = Object.values(per).flat();
    return { overall: all.reduce((a, b) => a + b, 0) / all.length, byType };
  }

  it('hard > medium > easy, with plausible ranges', () => {
    const e = average('easy');
    const m = average('medium');
    const h = average('hard');
    console.log('bot calibration', JSON.stringify({ easy: e, medium: m, hard: h }, null, 1));
    expect(h.overall).toBeGreaterThan(m.overall);
    expect(m.overall).toBeGreaterThan(e.overall);
    expect(h.overall).toBeGreaterThan(80);
    expect(e.overall).toBeLessThan(75);
    expect(e.overall).toBeGreaterThan(35);
  });
});

describe('progression', () => {
  const rounds = (acc: number) => Array.from({ length: 7 }, () => ({ type: 'color' as const, accuracy: acc }));

  it('awards pearls, personal bests and achievements', () => {
    const p0 = newProfile();
    const { profile, rewards } = applyDive(p0, { kind: 'solo', theme: null, total: 6510, rounds: rounds(93) });
    expect(rewards.personalBest).toBe(true);
    expect(profile.stats.bestDive).toBe(6510);
    expect(profile.achievements).toEqual(expect.arrayContaining(['first_dive', 'lights_out', 'trench_run', 'steady']));
    expect(profile.pearls).toBe(p0.pearls + rewards.pearls);
    expect(rewards.newTitles).toEqual(expect.arrayContaining(['reef', 'deep', 'trench', 'unforgettable']));
  });

  it('daily streaks count consecutive UTC days and pay once per day', () => {
    let p = newProfile();
    const day = (k: string) => applyDive(p, { kind: 'daily', theme: null, total: 3000, rounds: rounds(50), dateKey: k });
    let r = day('2026-12-17');
    p = r.profile;
    expect(r.rewards.dailyStreak).toBe(1);
    r = day('2026-12-18');
    p = r.profile;
    expect(r.rewards.dailyStreak).toBe(2);
    const again = day('2026-12-18');
    expect(again.rewards.lines.some((l) => l.label === 'Daily dive')).toBe(false);
    r = day('2026-12-19');
    p = r.profile;
    expect(r.rewards.dailyStreak).toBe(3);
    expect(p.achievements).toContain('tide_keeper');
    r = day('2026-12-21');
    expect(r.rewards.dailyStreak).toBe(1);
  });
});
