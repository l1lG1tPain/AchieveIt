// Производные данные для экранов.
import type { Item } from '../core/types';
import type { DataState } from './store';
import { liveItems, xpTotal, streakOf } from './store';
import { toISO, todayISO, addDays, startOfWeek, range } from '../core/dates';
import { focusElapsedMs, dayLoad, isOpen } from '../core/logic';
import { levelFromXp } from '../core/levels';

export const doneISO = (i: Item) => (i.doneAt ? toISO(new Date(i.doneAt)) : null);

/** Минуты фокуса, относящиеся к дню (по дате выполнения или дате задачи для незакрытых). */
export function focusMinForDate(items: Item[], date: string): number {
  let ms = 0;
  for (const i of items) {
    if (i.deleted || !i.focus) continue;
    const d = i.status === 'done' ? doneISO(i) : i.date;
    if (d === date) ms += focusElapsedMs(i.focus);
  }
  return Math.round(ms / 60000);
}

export function dayStats(s: DataState, date: string) {
  const items = liveItems(s).filter((i) => i.date === date);
  const done = items.filter((i) => i.status === 'done').length;
  return { total: items.length, done, left: items.filter(isOpen).length, items };
}

export function xpToday(s: DataState): number {
  const t = todayISO();
  return s.ledger.filter((l) => toISO(new Date(l.at)) === t && l.xp > 0).reduce((a, l) => a + l.xp, 0);
}

export function weekSummary(s: DataState, anyDate: string) {
  const from = startOfWeek(anyDate, s.settings.weekStart);
  const days = range(from, addDays(from, 6));
  const items = liveItems(s);
  let tasks = 0, meetings = 0;
  const perDay = days.map((d) => { const l = dayLoad(items, d); tasks += l.tasks; meetings += l.meetings; return { date: d, ...l }; });
  return { from, days: perDay, tasks, meetings };
}

export function weekDonePct(s: DataState, anyDate: string) {
  const from = startOfWeek(anyDate, s.settings.weekStart);
  const to = addDays(from, 6);
  const t = liveItems(s).filter((i) => i.kind === 'task' && i.date && i.date >= from && i.date <= to);
  return t.length ? t.filter((i) => i.status === 'done').length / t.length : 0;
}

export function profileNumbers(s: DataState) {
  const xp = xpTotal(s);
  const lv = levelFromXp(xp);
  const st = streakOf(s);
  return { xp, lv, streak: st };
}

/** Текущая задача в фокусе: идёт или на паузе; иначе null. */
export function activeFocusItem(s: DataState): Item | null {
  const items = liveItems(s);
  return items.find((i) => i.focus?.running) ?? items.filter((i) => i.status === 'paused' && i.focus && i.date === todayISO()).sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null;
}
