// Уровни, ранги и звания. Источник правды — data/levels.csv, ranks.json, titles.json.
import levelsCsv from '../data/levels.csv?raw';
import ranksJson from '../data/ranks.json';
import titlesJson from '../data/titles.json';

export interface LevelRow { level: number; xpToReach: number; xpToNext: number; rankNo: number; rank: string; division: string }
export interface Rank { no: number; name: string; levels: [number, number]; color: string }
export interface TitleTier { tier: 'bronze' | 'silver' | 'gold' | 'diamond'; title: string; threshold: number }
export interface TitleTrack { track: string; tiers: TitleTier[] }

export const MAX_LEVEL = 333;
/** ранг «Молот»: открывается неоновая иконка */
export const NEON_LEVEL = 100;

export const LEVELS: LevelRow[] = levelsCsv.trim().split(/\r?\n/).slice(1).map((line) => {
  const [level, xpToReach, xpToNext, rankNo, rank, division] = line.split(',');
  return { level: +level, xpToReach: +xpToReach, xpToNext: +xpToNext, rankNo: +rankNo, rank, division: (division || '').trim() };
});
export const RANKS = ranksJson as Rank[];
export const TITLES = titlesJson as TitleTrack[];

/** XP, нужный для перехода с уровня L на L+1: 40 + 6 × L */
export const xpToNext = (level: number) => (level >= MAX_LEVEL ? 0 : 40 + 6 * level);
/** Сумма XP, чтобы достичь уровня L */
export const xpToReach = (level: number) => 40 * (level - 1) + 3 * (level - 1) * level;

export interface LevelInfo {
  level: number;
  /** XP внутри текущего уровня */
  into: number;
  /** сколько нужно на следующий уровень */
  need: number;
  pct: number;
  rank: Rank;
  division: string;
  rankLabel: string; // «Скат III»
}

export function levelFromXp(xpTotal: number): LevelInfo {
  const xp = Math.max(0, Math.floor(xpTotal));
  // бинарный поиск по таблице
  let lo = 0, hi = LEVELS.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (LEVELS[mid].xpToReach <= xp) lo = mid; else hi = mid - 1;
  }
  const row = LEVELS[lo];
  const need = row.xpToNext;
  const into = xp - row.xpToReach;
  const rank = rankForLevel(row.level);
  return {
    level: row.level,
    into: need ? into : 0,
    need,
    pct: need ? Math.min(1, into / need) : 1,
    rank,
    division: row.division,
    rankLabel: row.division ? `${rank.name} ${row.division}` : rank.name,
  };
}

export function rankForLevel(level: number): Rank {
  return RANKS.find((r) => level >= r.levels[0] && level <= r.levels[1]) ?? RANKS[0];
}
export function nextRank(level: number): Rank | null {
  const r = rankForLevel(level);
  return RANKS.find((x) => x.no === r.no + 1) ?? null;
}

export const TIER_COLOR: Record<TitleTier['tier'], string> = {
  bronze: 'var(--tier-bronze)', silver: 'var(--tier-silver)', gold: 'var(--tier-gold)', diamond: 'var(--tier-diamond)',
};
export const TIER_LABEL: Record<TitleTier['tier'], string> = { bronze: 'бронза', silver: 'серебро', gold: 'золото', diamond: 'алмаз' };
