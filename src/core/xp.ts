// Начисление XP (PRODUCT.md §4.8).
import type { Item } from './types';

export const XP = {
  perDifficulty: 10,
  focusPer5Min: 1,
  focusMax: 30,
  onTime: 10,
  meeting: 8,
  reminder: 2,
  noteAndProof: 5,
  accurateEstimate: 5,
  breakByAdvice: 3,
  dayClosed: 25,
  week80: 150, week100: 250,
  sprint: { 2: 400, 3: 600, 4: 800 } as Record<number, number>,
  month80: 1000, month100: 1500,
  maxTasksPerDay: 20,
  coinsRate: 0.2,
};

export function streakMultiplier(streakDays: number): number {
  if (streakDays >= 365) return 2;
  if (streakDays >= 100) return 1.5;
  if (streakDays >= 30) return 1.25;
  if (streakDays >= 7) return 1.1;
  return 1;
}

export interface XpPart { label: string; xp: number }
export interface XpResult { total: number; base: number; coins: number; parts: XpPart[]; multiplier: number; capped: boolean }

export interface DoneContext {
  focusMin: number;          // фактическое время в фокусе
  onTime: boolean;
  streakDays: number;
  tasksWithXpToday: number;  // сколько задач уже дали XP сегодня
  hasNote: boolean;
  hasProof: boolean;
  imported?: boolean;
  awardImported?: boolean;
}

/** Эффективная сложность: «5» без таймера и подтверждения считается как 4 (защита от накрутки). */
export function effectiveDifficulty(item: Pick<Item, 'difficulty' | 'timerMode'>, hasProof: boolean): number {
  const d = item.difficulty ?? 1;
  if (d === 5 && !(item.timerMode === 'timer' || item.timerMode === 'until') && !hasProof) return 4;
  return d;
}

export function isAccurateEstimate(plannedMin: number | null, actualMin: number): boolean {
  if (!plannedMin || plannedMin <= 0 || actualMin <= 0) return false;
  return Math.abs(actualMin - plannedMin) / plannedMin <= 0.2;
}

export function xpForDone(item: Item, ctx: DoneContext): XpResult {
  const parts: XpPart[] = [];
  if (item.imported && !ctx.awardImported) return { total: 0, base: 0, coins: 0, parts, multiplier: 1, capped: false };

  if (item.kind === 'meeting') parts.push({ label: 'Встреча', xp: XP.meeting });
  else if (item.kind === 'reminder') parts.push({ label: 'Напоминание', xp: XP.reminder });
  else {
    if (ctx.tasksWithXpToday >= XP.maxTasksPerDay) {
      return { total: 0, base: 0, coins: 0, parts: [], multiplier: 1, capped: true };
    }
    const d = effectiveDifficulty(item, ctx.hasProof);
    parts.push({ label: `Сложность ${d}`, xp: XP.perDifficulty * d });
    const focusXp = Math.min(XP.focusMax, Math.floor(ctx.focusMin / 5) * XP.focusPer5Min);
    if (focusXp > 0) parts.push({ label: `Фокус ${Math.round(ctx.focusMin)} мин`, xp: focusXp });
    if (ctx.onTime) parts.push({ label: 'В срок', xp: XP.onTime });
    if (ctx.hasNote && ctx.hasProof) parts.push({ label: 'Заметка и результат', xp: XP.noteAndProof });
    if (item.timerMode === 'timer' && isAccurateEstimate(item.durationMin, ctx.focusMin)) parts.push({ label: 'Точная оценка', xp: XP.accurateEstimate });
  }
  const base = parts.reduce((s, p) => s + p.xp, 0);
  const multiplier = streakMultiplier(ctx.streakDays);
  const bonus = Math.round(base * (multiplier - 1));
  if (bonus > 0) parts.push({ label: `Серия ×${multiplier}`, xp: bonus });
  const total = base + bonus;
  return { total, base, coins: Math.round(base * XP.coinsRate), parts, multiplier, capped: false };
}

/** Прогноз награды для формы создания (без фокуса и серии). */
export function xpPreview(kind: Item['kind'], difficulty: number | null, timerMode: Item['timerMode'], durationMin: number | null): number {
  if (kind === 'meeting') return XP.meeting;
  if (kind === 'reminder') return XP.reminder;
  const d = difficulty ?? 1;
  const focus = timerMode === 'timer' && durationMin ? Math.min(XP.focusMax, Math.floor(durationMin / 5)) : 0;
  return XP.perDifficulty * d + focus + XP.onTime;
}

/** Простой прогноз XP строки списка: «+40» за задачу сложности 4. */
export function xpBadge(item: Item): number {
  if (item.status === 'done') return item.xpAwarded;
  if (item.kind === 'meeting') return XP.meeting;
  if (item.kind === 'reminder') return XP.reminder;
  return xpPreview(item.kind, item.difficulty, item.timerMode, item.durationMin);
}
