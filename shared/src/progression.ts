import { CHALLENGE_TYPES, type ChallengeType } from './types';

// ------------------------------------------------------------------ zones
// Fictional game zones (not real oceanography). A single dive tops out at
// 7,000 m, so the deepest two zones are reached through lifetime depth.
export const ZONES = [
  { id: 'reef', name: 'Sunlit Reef', from: 0 },
  { id: 'twilight', name: 'Twilight Zone', from: 2000 },
  { id: 'midnight', name: 'Midnight Zone', from: 5000 },
  { id: 'abyss', name: 'The Abyss', from: 10000 },
  { id: 'unknown', name: 'The Unknown', from: 20000 },
] as const;
export type ZoneId = (typeof ZONES)[number]['id'];

export function zoneFor(depth: number) {
  let z: (typeof ZONES)[number] = ZONES[0];
  for (const zone of ZONES) if (depth >= zone.from) z = zone;
  return z;
}

// ---------------------------------------------------------------- catalog
export type ItemCategory = 'suit' | 'trail' | 'companion' | 'frame';

export interface CatalogItem {
  id: string;
  category: ItemCategory;
  name: string;
  price: number; // 0 = starter item
  description: string;
  /** unlocked by an achievement instead of pearls */
  achievement?: string;
}

export const CATALOG: CatalogItem[] = [
  { id: 'suit-brass', category: 'suit', name: 'Brass Standard', price: 0, description: 'The classic. Polished, dependable, slightly heavy.' },
  { id: 'suit-rust', category: 'suit', name: 'Salvage Rust', price: 100, description: 'Patched together from a wreck. It holds.' },
  { id: 'suit-kelp', category: 'suit', name: 'Kelp Runner', price: 120, description: 'Green canvas, quick fins.' },
  { id: 'suit-coral', category: 'suit', name: 'Coral Shell', price: 160, description: 'Warm pinks for warm water.' },
  { id: 'suit-abyss', category: 'suit', name: 'Abyssal Ink', price: 400, description: 'Matte black plating that drinks the light.' },
  { id: 'suit-lantern', category: 'suit', name: 'Lantern Keeper', price: 650, description: 'Glows faintly. Nobody knows how.' },
  { id: 'suit-pearl', category: 'suit', name: 'Mother of Pearl', price: 1000, description: 'Iridescent plates for divers who have seen it all.' },

  { id: 'trail-bubbles', category: 'trail', name: 'Bubbles', price: 0, description: 'Honest bubbles.' },
  { id: 'trail-plankton', category: 'trail', name: 'Plankton Drift', price: 150, description: 'A soft cloud of drifting specks.' },
  { id: 'trail-ink', category: 'trail', name: 'Ink Ribbon', price: 220, description: 'A curling stroke of ink behind you.' },
  { id: 'trail-sparks', category: 'trail', name: 'Glow Sparks', price: 380, description: 'Bioluminescent sparks that fade slowly.' },

  { id: 'comp-none', category: 'companion', name: 'Solo', price: 0, description: 'Just you and the water.' },
  { id: 'comp-lanternfish', category: 'companion', name: 'Lanternfish', price: 250, description: 'Small, loyal, carries its own light.' },
  { id: 'comp-jelly', category: 'companion', name: 'Moon Jelly', price: 320, description: 'Drifts beside you without a care.' },
  { id: 'comp-nautilus', category: 'companion', name: 'Nautilus', price: 480, description: 'Old as the sea. Keeps excellent time.' },
  { id: 'comp-ray', category: 'companion', name: 'Little Ray', price: 600, description: 'Glides in slow arcs around your descent.' },

  { id: 'frame-none', category: 'frame', name: 'Plain', price: 0, description: 'No decoration.' },
  { id: 'frame-rope', category: 'frame', name: 'Deck Rope', price: 100, description: 'Twisted hemp, salt-stiff.' },
  { id: 'frame-coral', category: 'frame', name: 'Coral Ring', price: 220, description: 'A ring of branching coral.' },
  { id: 'frame-pearl', category: 'frame', name: 'Pearl String', price: 450, description: 'Twelve pearls, perfectly matched.' },
  { id: 'frame-abyss', category: 'frame', name: 'Abyss Rim', price: 0, achievement: 'abyss', description: 'Earned by reaching 10,000 m lifetime.' },
  { id: 'frame-unknown', category: 'frame', name: 'Uncharted', price: 0, achievement: 'unknown', description: 'Earned by passing 20,000 m lifetime.' },
];

export const STARTER_ITEMS = CATALOG.filter((i) => i.price === 0 && !i.achievement).map((i) => i.id);

export const itemById = (id: string) => CATALOG.find((i) => i.id === id);

// ------------------------------------------------------------ achievements
export interface Achievement {
  id: string;
  name: string;
  description: string;
  pearls: number;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first_dive', name: 'First Descent', description: 'Finish your first seven-round dive.', pearls: 20 },
  { id: 'pin_drop', name: 'Pin Drop', description: 'Score 98% or better on any round.', pearls: 30 },
  { id: 'lights_out', name: 'Lights Out', description: 'Reach 5,000 m in a single dive.', pearls: 40 },
  { id: 'trench_run', name: 'Trench Run', description: 'Reach 6,000 m in a single dive.', pearls: 75 },
  { id: 'steady', name: 'Steady Breath', description: 'Score 90% or better on all seven rounds of a dive.', pearls: 120 },
  { id: 'six_currents', name: 'Six Currents', description: 'Finish a Themed Dive in every category.', pearls: 80 },
  { id: 'tide_keeper', name: 'Tide Keeper', description: 'Keep a 3-day Daily Dive streak.', pearls: 40 },
  { id: 'moon_tides', name: 'Moon Tides', description: 'Keep a 7-day Daily Dive streak.', pearls: 100 },
  { id: 'first_floor', name: 'First to the Floor', description: 'Win a multiplayer dive.', pearls: 40 },
  { id: 'abyss', name: 'Into the Abyss', description: 'Reach 10,000 m of lifetime depth.', pearls: 50 },
  { id: 'unknown', name: 'Beyond the Map', description: 'Reach 20,000 m of lifetime depth.', pearls: 100 },
];

// ------------------------------------------------------------------ titles
export interface Title {
  id: string;
  name: string;
  requirement: string;
}

export const TITLES: Title[] = [
  { id: 'surface', name: 'Surface Dweller', requirement: 'Everyone starts here.' },
  { id: 'reef', name: 'Reef Explorer', requirement: 'Best dive of 2,000 m.' },
  { id: 'deep', name: 'Sinkmorar', requirement: 'Best dive of 3,500 m.' },
  { id: 'abyss', name: 'Abyss Walker', requirement: '10,000 m of lifetime depth.' },
  { id: 'trench', name: 'Trench Master', requirement: 'Best dive of 6,000 m.' },
  { id: 'unforgettable', name: 'The Unforgettable', requirement: 'Earn Steady Breath.' },
];

// ------------------------------------------------------------------ profile
export interface TypeStats {
  rounds: number;
  accSum: number;
  best: number;
}

export interface ProfileData {
  pearls: number;
  owned: string[];
  equipped: { suit: string; trail: string; companion: string; frame: string; title: string };
  achievements: string[];
  stats: {
    dives: number;
    lifetimeDepth: number;
    bestDive: number;
    bestRound: number;
    roundsPlayed: number;
    accuracySum: number;
    byType: Record<ChallengeType, TypeStats>;
    themesCompleted: ChallengeType[];
    mpGames: number;
    mpWins: number;
  };
  daily: { lastDate: string | null; streak: number; bestStreak: number; history: Record<string, number> };
}

export function newProfile(): ProfileData {
  const byType = Object.fromEntries(CHALLENGE_TYPES.map((t) => [t, { rounds: 0, accSum: 0, best: 0 }])) as Record<ChallengeType, TypeStats>;
  return {
    pearls: 50,
    owned: STARTER_ITEMS.slice(),
    equipped: { suit: 'suit-brass', trail: 'trail-bubbles', companion: 'comp-none', frame: 'frame-none', title: 'surface' },
    achievements: [],
    stats: {
      dives: 0,
      lifetimeDepth: 0,
      bestDive: 0,
      bestRound: 0,
      roundsPlayed: 0,
      accuracySum: 0,
      byType,
      themesCompleted: [],
      mpGames: 0,
      mpWins: 0,
    },
    daily: { lastDate: null, streak: 0, bestStreak: 0, history: {} },
  };
}

export function unlockedTitles(p: ProfileData): string[] {
  const t = ['surface'];
  if (p.stats.bestDive >= 2000) t.push('reef');
  if (p.stats.bestDive >= 3500) t.push('deep');
  if (p.stats.lifetimeDepth >= 10000) t.push('abyss');
  if (p.stats.bestDive >= 6000) t.push('trench');
  if (p.achievements.includes('steady')) t.push('unforgettable');
  return t;
}

export interface DiveRecord {
  kind: 'solo' | 'multi' | 'daily';
  theme: ChallengeType | null; // null for mixed
  total: number;
  rounds: { type: ChallengeType; accuracy: number }[];
  /** multiplayer only: finished first among all participants */
  won?: boolean;
  /** daily only: UTC date key */
  dateKey?: string;
}

export interface RewardLine {
  label: string;
  pearls: number;
}

export interface RewardSummary {
  pearls: number;
  lines: RewardLine[];
  personalBest: boolean;
  previousBest: number;
  newAchievements: string[];
  newTitles: string[];
  dailyStreak?: number;
}

function prevDay(key: string): string {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** Pure function: apply a finished dive to a profile and compute rewards. */
export function applyDive(input: ProfileData, dive: DiveRecord): { profile: ProfileData; rewards: RewardSummary } {
  const p: ProfileData = JSON.parse(JSON.stringify(input));
  const titlesBefore = unlockedTitles(p);
  const lines: RewardLine[] = [];
  const s = p.stats;

  const previousBest = s.bestDive;
  s.dives++;
  s.lifetimeDepth += dive.total;
  for (const r of dive.rounds) {
    s.roundsPlayed++;
    s.accuracySum += r.accuracy;
    s.bestRound = Math.max(s.bestRound, r.accuracy);
    const t = s.byType[r.type];
    t.rounds++;
    t.accSum += r.accuracy;
    t.best = Math.max(t.best, r.accuracy);
  }

  lines.push({ label: 'Dive complete', pearls: 10 + Math.floor(dive.total / 250) });

  const personalBest = dive.total > previousBest;
  if (personalBest) {
    s.bestDive = dive.total;
    if (previousBest > 0) lines.push({ label: 'New personal best', pearls: 25 });
  }

  if (dive.theme && !s.themesCompleted.includes(dive.theme)) {
    s.themesCompleted.push(dive.theme);
    lines.push({ label: 'New current explored', pearls: 20 });
  }

  if (dive.kind === 'multi') {
    s.mpGames++;
    if (dive.won) {
      s.mpWins++;
      lines.push({ label: 'Deepest in the room', pearls: 15 });
    }
  }

  let dailyStreak: number | undefined;
  if (dive.kind === 'daily' && dive.dateKey) {
    const d = p.daily;
    const firstToday = d.history[dive.dateKey] === undefined;
    d.history[dive.dateKey] = Math.max(d.history[dive.dateKey] ?? 0, dive.total);
    // keep the last 60 days of history only
    const keys = Object.keys(d.history).sort();
    while (keys.length > 60) delete d.history[keys.shift()!];
    if (firstToday) {
      d.streak = d.lastDate === prevDay(dive.dateKey) ? d.streak + 1 : 1;
      d.lastDate = dive.dateKey;
      d.bestStreak = Math.max(d.bestStreak, d.streak);
      lines.push({ label: 'Daily dive', pearls: 40 });
      if (d.streak > 1) lines.push({ label: `${d.streak}-day streak`, pearls: 5 * Math.min(d.streak, 7) });
    }
    dailyStreak = d.streak;
  }

  const earned = new Set(p.achievements);
  const grant = (id: string, cond: boolean) => {
    if (cond && !earned.has(id)) {
      earned.add(id);
      p.achievements.push(id);
    }
  };
  grant('first_dive', true);
  grant('pin_drop', dive.rounds.some((r) => r.accuracy >= 98));
  grant('lights_out', dive.total >= 5000);
  grant('trench_run', dive.total >= 6000);
  grant('steady', dive.rounds.length === 7 && dive.rounds.every((r) => r.accuracy >= 90));
  grant('six_currents', CHALLENGE_TYPES.every((t) => s.themesCompleted.includes(t)));
  grant('tide_keeper', p.daily.streak >= 3);
  grant('moon_tides', p.daily.streak >= 7);
  grant('first_floor', s.mpWins >= 1);
  grant('abyss', s.lifetimeDepth >= 10000);
  grant('unknown', s.lifetimeDepth >= 20000);

  const newAchievements = p.achievements.filter((a) => !input.achievements.includes(a));
  for (const id of newAchievements) {
    const a = ACHIEVEMENTS.find((x) => x.id === id)!;
    lines.push({ label: `Achievement: ${a.name}`, pearls: a.pearls });
    for (const item of CATALOG) if (item.achievement === id && !p.owned.includes(item.id)) p.owned.push(item.id);
  }

  const pearls = lines.reduce((sum, l) => sum + l.pearls, 0);
  p.pearls += pearls;
  const newTitles = unlockedTitles(p).filter((t) => !titlesBefore.includes(t));

  return {
    profile: p,
    rewards: { pearls, lines, personalBest, previousBest, newAchievements, newTitles, dailyStreak },
  };
}

/** Repair or upgrade a stored profile so old saves never crash new code. */
export function normalizeProfile(raw: unknown): ProfileData {
  const base = newProfile();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<ProfileData>;
  const merged: ProfileData = {
    ...base,
    ...r,
    equipped: { ...base.equipped, ...(r.equipped ?? {}) },
    stats: { ...base.stats, ...(r.stats ?? {}), byType: { ...base.stats.byType, ...(r.stats?.byType ?? {}) } },
    daily: { ...base.daily, ...(r.daily ?? {}) },
    owned: Array.from(new Set([...(r.owned ?? []), ...STARTER_ITEMS])),
    achievements: r.achievements ?? [],
  };
  return merged;
}
