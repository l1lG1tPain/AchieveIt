// Прогресс по 36 званиям (9 направлений × 4 тира, data/titles.json).
import { TITLES, type TitleTier } from '../core/levels';
import { doneDays, computeStreak, focusElapsedMs } from '../core/logic';
import { todayISO, toISO, startOfMonth, plural } from '../core/dates';
import type { DataState } from './store';

export interface TitleProgress { track: string; tier: TitleTier['tier']; title: string; threshold: number; value: number; earned: boolean; desc: string; unit: string }

const UNITS: Record<string, [string, string, string]> = {
  'Задачи': ['задача', 'задачи', 'задач'], 'Встречи': ['встреча', 'встречи', 'встреч'], 'Серия (дней подряд)': ['день серии', 'дня серии', 'дней серии'],
  'Часы фокуса': ['ч фокуса', 'ч фокуса', 'ч фокуса'], 'Спринты ≥ 80%': ['спринт ≥ 80%', 'спринта ≥ 80%', 'спринтов ≥ 80%'],
  'Задачи сложности 5': ['задача «5»', 'задачи «5»', 'задач «5»'], 'Месяцы вовремя ≥ 90%': ['месяц вовремя', 'месяца вовремя', 'месяцев вовремя'],
  'Задачи до 9:00': ['задача до 9:00', 'задачи до 9:00', 'задач до 9:00'], 'Перерывы по совету': ['перерыв по совету', 'перерыва по совету', 'перерывов по совету'],
};

export function titleMetrics(s: DataState): Record<string, number> {
  const done = s.items.filter((i) => !i.deleted && i.status === 'done');
  const tasks = done.filter((i) => i.kind === 'task');
  // лучшая серия за всё время
  const days = doneDays(s.items);
  let best = 0;
  for (const d of days) best = Math.max(best, computeStreak(days, d).days);
  best = Math.max(best, computeStreak(days, todayISO()).days);
  const focusH = s.items.reduce((a, i) => a + focusElapsedMs(i.focus), 0) / 3600000;
  // месяцы, где ≥ 90% задач закрыто в свой день
  const byMonth = new Map<string, { t: number; ok: number }>();
  for (const i of tasks) {
    if (!i.doneAt || !i.date) continue;
    const m = startOfMonth(i.date);
    const r = byMonth.get(m) ?? { t: 0, ok: 0 };
    r.t++; if (i.movedCount === 0 && toISO(new Date(i.doneAt)) <= i.date) r.ok++;
    byMonth.set(m, r);
  }
  const cur = startOfMonth(todayISO());
  const months = [...byMonth.entries()].filter(([m, r]) => m < cur && r.t >= 10 && r.ok / r.t >= 0.9).length;
  return {
    'Задачи': tasks.length,
    'Встречи': done.filter((i) => i.kind === 'meeting').length,
    'Серия (дней подряд)': best,
    'Часы фокуса': Math.floor(focusH),
    'Спринты ≥ 80%': s.sprints.filter((sp) => sp.finishedAt && (sp.resultPct ?? 0) >= 80).length,
    'Задачи сложности 5': tasks.filter((i) => i.difficulty === 5).length,
    'Месяцы вовремя ≥ 90%': months,
    'Задачи до 9:00': tasks.filter((i) => i.doneAt && new Date(i.doneAt).getHours() < 9).length,
    'Перерывы по совету': s.ledger.filter((l) => l.source === 'break').length,
  };
}

export function computeTitles(s: DataState): TitleProgress[] {
  const m = titleMetrics(s);
  const out: TitleProgress[] = [];
  for (const t of TITLES) {
    for (const tier of t.tiers) {
      const value = m[t.track] ?? 0;
      const forms = UNITS[t.track] ?? ['', '', ''];
      const unit = plural(tier.threshold, forms);
      out.push({ track: t.track, tier: tier.tier, title: tier.title, threshold: tier.threshold, value, earned: value >= tier.threshold, unit, desc: `${tier.threshold} ${unit}` });
    }
  }
  return out;
}
/** Последнее полученное звание (высший тир среди заработанных). */
export function currentTitle(s: DataState): TitleProgress | null {
  const order = { bronze: 1, silver: 2, gold: 3, diamond: 4 };
  const earned = computeTitles(s).filter((t) => t.earned);
  return earned.sort((a, b) => order[b.tier] - order[a.tier] || b.threshold - a.threshold)[0] ?? null;
}
