// Бизнес-правила AchieveIt: теги, серия, спринты, переносы, подсказки (PRODUCT.md §4, AGENT_GUIDE §5).
import type { Item, Sprint, FocusState, Repeat } from './types';
import { addDays, diffDays, hmToMin, startOfWeek, weekdayMon, fromISO, toISO } from './dates';

/* ---------------- Теги и словари ---------------- */

/** «#Design » → «Design». Пустая строка → null. */
export function normalizeTag(raw: string): string | null {
  const v = raw.trim().replace(/^#+/, '').trim();
  return v ? v : null;
}
/** Добавляет значение без дублей (сравнение без учёта регистра); возвращает существующее написание. */
export function addUnique(list: string[], value: string): { list: string[]; value: string } {
  const found = list.find((x) => x.toLowerCase() === value.toLowerCase());
  if (found) return { list, value: found };
  return { list: [...list, value], value };
}
export function searchList(list: string[], q: string): string[] {
  const n = (normalizeTag(q) ?? '').toLowerCase();
  if (!n) return list;
  return list.filter((x) => x.toLowerCase().includes(n));
}

/* ---------------- Фокус ---------------- */

export function emptyFocus(): FocusState {
  return { running: false, segmentStart: null, accumulatedMs: 0, addedMin: 0, pausesUsed: 0, pauseStartedAt: null, overtimeLogged: false, deadlineShiftMin: 0 };
}
export function focusElapsedMs(f: FocusState | null, now = Date.now()): number {
  if (!f) return 0;
  return f.accumulatedMs + (f.running && f.segmentStart ? now - f.segmentStart : 0);
}
export const MAX_PAUSES = 2;

/* ---------------- Серия ---------------- */

/** Дни, когда закрыта хотя бы одна задача (любого типа: задача). */
export function doneDays(items: Item[]): Set<string> {
  const s = new Set<string>();
  for (const it of items) if (it.status === 'done' && it.doneAt && it.kind === 'task' && !it.deleted) s.add(toISO(new Date(it.doneAt)));
  return s;
}

/**
 * Серия = подряд идущие дни с ≥ 1 закрытой задачей. Сегодня ещё «не сгорело», поэтому если сегодня пусто,
 * считаем со вчера. Один пропуск в неделю закрывается «заморозкой».
 */
export function computeStreak(days: Set<string>, today: string): { days: number; frozeThisWeek: boolean; todayDone: boolean } {
  const todayDone = days.has(today);
  let cur = todayDone ? today : addDays(today, -1);
  let count = 0;
  const frozenWeeks = new Set<string>();
  let frozeThisWeek = false;
  for (let guard = 0; guard < 3000; guard++) {
    if (days.has(cur)) { count++; cur = addDays(cur, -1); continue; }
    const wk = startOfWeek(cur, 1);
    // заморозка: только если до этого дня серия уже есть и раньше есть закрытый день
    if (count > 0 && !frozenWeeks.has(wk) && days.has(addDays(cur, -1))) {
      frozenWeeks.add(wk);
      if (wk === startOfWeek(today, 1)) frozeThisWeek = true;
      cur = addDays(cur, -1);
      continue;
    }
    break;
  }
  return { days: count, frozeThisWeek, todayDone };
}

/* ---------------- Спринты ---------------- */

export function sprintEnd(s: Pick<Sprint, 'startDate' | 'lengthWeeks'>): string {
  return addDays(s.startDate, s.lengthWeeks * 7 - 1);
}
export function sprintForDate(sprints: Sprint[], date: string | null): Sprint | null {
  if (!date) return null;
  return sprints.find((s) => !s.finishedAt && date >= s.startDate && date <= sprintEnd(s)) ?? null;
}
export function activeSprint(sprints: Sprint[], today: string): Sprint | null {
  return sprints.find((s) => !s.finishedAt && today <= sprintEnd(s)) ?? null;
}

export interface SprintResult { total: number; done: number; pct: number; moved: number; daysLeft: number; dayNo: number; days: number; reachedGoal: boolean; bonus: number }

/** Результат = выполненные ÷ все уникальные задачи, побывавшие в спринте. Ушедший хвост — невыполнен. */
export function sprintResult(s: Sprint, items: Item[], today: string): SprintResult {
  const end = sprintEnd(s);
  const ids = new Set(s.itemIds);
  const inSprint = items.filter((i) => !i.deleted && i.kind === 'task' && ids.has(i.id));
  const done = inSprint.filter((i) => i.status === 'done' && i.doneAt && toISO(new Date(i.doneAt)) <= end && toISO(new Date(i.doneAt)) >= s.startDate).length;
  const total = inSprint.length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const days = s.lengthWeeks * 7;
  const dayNo = Math.min(days, Math.max(0, diffDays(s.startDate, today) + 1));
  const reachedGoal = total > 0 && pct >= s.goalPct;
  const bonus = { 2: 400, 3: 600, 4: 800 }[s.lengthWeeks];
  return { total, done, pct, moved: inSprint.reduce((a, i) => a + i.movedCount, 0), daysLeft: Math.max(0, diffDays(today, end)), dayNo, days, reachedGoal, bonus };
}

/* ---------------- Перенос в 00:00 ---------------- */

export const isOpen = (i: Item) => i.status === 'planned' || i.status === 'in_progress' || i.status === 'paused' || i.status === 'moved';

/**
 * Незакрытые задачи с прошедшей датой переезжают на сегодня. Счётчик moved_count растёт на число пропущенных дней.
 * Возвращает изменённые копии.
 */
export function carryOverAtMidnight(items: Item[], today: string): { item: Item; fromDate: string }[] {
  const out: { item: Item; fromDate: string }[] = [];
  for (const it of items) {
    if (it.deleted || it.kind !== 'task' || !it.date || it.date >= today || !isOpen(it)) continue;
    const fromDate = it.date;
    const moved: Item = {
      ...it,
      date: today,
      status: it.status === 'moved' ? 'planned' : it.status === 'in_progress' ? 'paused' : it.status,
      movedCount: it.movedCount + 1,
      updatedAt: Date.now(),
    };
    if (moved.focus) moved.focus = { ...moved.focus, running: false, segmentStart: null, accumulatedMs: moved.focus.accumulatedMs + (it.focus?.running && it.focus.segmentStart ? Date.now() - it.focus.segmentStart : 0) };
    out.push({ item: moved, fromDate });
  }
  return out;
}

/* ---------------- Повтор ---------------- */

export function nextRepeatDate(date: string, repeat: Repeat): string | null {
  if (repeat === 'none') return null;
  if (repeat === 'daily') return addDays(date, 1);
  if (repeat === 'weekly') return addDays(date, 7);
  // будни
  let d = addDays(date, 1);
  while (weekdayMon(d) >= 5) d = addDays(d, 1);
  return d;
}
export const REPEAT_LABEL: Record<Repeat, string> = { none: 'Нет', daily: 'Каждый день', weekdays: 'По будням', weekly: 'Каждую неделю' };

/* ---------------- Нагрузка дня ---------------- */

export function dayLoad(items: Item[], date: string): { tasks: number; meetings: number; reminders: number; load: number; overloaded: boolean } {
  const day = items.filter((i) => !i.deleted && i.date === date);
  const tasks = day.filter((i) => i.kind === 'task').length;
  const meetings = day.filter((i) => i.kind === 'meeting').length;
  const reminders = day.filter((i) => i.kind === 'reminder').length;
  const load = tasks + 1.5 * meetings;
  return { tasks, meetings, reminders, load, overloaded: load >= 9 };
}
/** Шкала заливки 0..5 для календаря. */
export function loadLevel(load: number): number {
  if (load <= 0) return 0;
  if (load < 2) return 1;
  if (load < 4) return 2;
  if (load < 6) return 3;
  if (load < 9) return 4;
  return 5;
}
/** Совет по переносу для перегруженного дня: лёгкие открытые задачи → ближайший свободный день. */
export function rescheduleAdvice(items: Item[], date: string): { items: Item[]; to: string } | null {
  const l = dayLoad(items, date);
  if (!l.overloaded) return null;
  const easy = items.filter((i) => !i.deleted && i.date === date && i.kind === 'task' && isOpen(i)).sort((a, b) => (a.difficulty ?? 1) - (b.difficulty ?? 1));
  const need = Math.ceil(l.load - 8);
  const pick = easy.slice(0, Math.max(1, Math.min(need, 3)));
  if (!pick.length) return null;
  let to = addDays(date, 1);
  for (let k = 0; k < 14 && dayLoad(items, to).load + pick.length >= 9; k++) to = addDays(to, 1);
  return { items: pick, to };
}

/* ---------------- Подсказка сложности ---------------- */

const STOP = new Set(['и', 'в', 'на', 'с', 'по', 'для', 'к', 'о', 'the', 'a']);
export function words(s: string): string[] {
  return s.toLowerCase().replace(/[«»"'.,!?()\-—:]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.slice(0, 6));
}
export function isSimilar(a: Pick<Item, 'title' | 'tags'>, b: Pick<Item, 'title' | 'tags'>): boolean {
  const wa = new Set(words(a.title));
  const shared = words(b.title).filter((w) => wa.has(w)).length;
  if (shared >= 2 || (shared >= 1 && wa.size <= 2)) return true;
  const ta = new Set(a.tags.map((t) => t.toLowerCase()));
  return b.tags.filter((t) => ta.has(t.toLowerCase())).length >= 2;
}
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export interface DifficultyHint { sample: number; ratio: number; suggestDifficulty: number; suggestMin: number; label: string }

/** Если похожие задачи (≥ 3) в среднем шли дольше плана в 1,2+ раза — предложить сложность +1 и время = медиана факта. */
export function difficultyHint(draft: Pick<Item, 'title' | 'tags' | 'difficulty'>, history: Item[]): DifficultyHint | null {
  if (!draft.title.trim() && !draft.tags.length) return null;
  const similar = history.filter((h) => h.kind === 'task' && h.status === 'done' && h.durationMin && h.actualMin && isSimilar(draft, h));
  if (similar.length < 3) return null;
  const ratio = similar.reduce((s, h) => s + h.actualMin! / h.durationMin!, 0) / similar.length;
  if (ratio <= 1.2) return null;
  const avgDiff = Math.round(similar.reduce((s, h) => s + (h.difficulty ?? 3), 0) / similar.length);
  const suggestDifficulty = Math.min(5, Math.max(draft.difficulty ?? avgDiff, avgDiff) + 1);
  const suggestMin = Math.round(median(similar.map((h) => h.actualMin!)) / 5) * 5;
  const w = words(draft.title).slice(0, 2).join(' ') || draft.tags[0] || 'такие задачи';
  return { sample: similar.length, ratio, suggestDifficulty, suggestMin, label: w };
}

/** Подсказка длительности и сложности на основе ощущения «Сложнее/Легче» у похожих задач. */
export function feltAdjust(history: Item[], draft: Pick<Item, 'title' | 'tags'>): number {
  const sim = history.filter((h) => h.felt && isSimilar(draft, h));
  return sim.reduce((s, h) => s + (h.felt === 'harder' ? 1 : h.felt === 'easier' ? -1 : 0), 0);
}

/* ---------------- Перерыв ---------------- */

export function suggestBreak(difficulty: number, focusMin: number): 5 | 10 | 15 {
  if (difficulty >= 5 || focusMin >= 80) return 15;
  if (difficulty >= 4 || focusMin >= 40) return 10;
  return 5;
}

/* ---------------- «Что дальше» ---------------- */

export type Energy = 'low' | 'mid' | 'high';
export interface NextPick { item: Item; score: number; reasons: string[]; fitsBeforeMeeting: boolean }

export function estimateMin(i: Item): number {
  if (i.kind !== 'task') return 5;
  if (i.durationMin) return i.durationMin;
  return [15, 30, 45, 60, 90][(i.difficulty ?? 2) - 1] ?? 30;
}

export function nextTaskScore(candidates: Item[], opts: { energy: Energy; nowMin: number; nextMeetingMin: number | null; lastTags: string[]; peakHours: number[]; lastDifficulty: number | null }): NextPick[] {
  const out: NextPick[] = [];
  for (const it of candidates) {
    if (it.kind !== 'task') continue;
    let score = 0;
    const reasons: string[] = [];
    const est = estimateMin(it);
    const d = it.difficulty ?? 2;
    const fits = opts.nextMeetingMin == null ? true : opts.nowMin + est <= opts.nextMeetingMin;
    if (opts.nextMeetingMin != null && fits) { score += 3; reasons.push('влезает до встречи'); }
    if (opts.nextMeetingMin != null && !fits) score -= 3;
    if (it.tags.some((t) => opts.lastTags.map((x) => x.toLowerCase()).includes(t.toLowerCase()))) { score += 2; reasons.push('тот же контекст'); }
    const want = opts.energy === 'low' ? [1, 2] : opts.energy === 'mid' ? [2, 3, 4] : [4, 5];
    if (want.includes(d)) { score += 3; } else score -= Math.abs(d - want[0]);
    if (opts.peakHours.includes(Math.floor(opts.nowMin / 60)) && d >= 4) { score += 2; reasons.push('твой пиковый час'); }
    if (est <= 30) { score += 1; reasons.push('быстрая победа'); }
    if (opts.lastDifficulty && opts.lastDifficulty >= 4 && d <= 2) { score += 1; reasons.push('лёгкая после сложной'); }
    if (it.time && hmToMin(it.time) <= opts.nowMin + 30) score += 1;
    out.push({ item: it, score, reasons, fitsBeforeMeeting: fits });
  }
  return out.sort((a, b) => b.score - a.score);
}

/* ---------------- Аналитика ---------------- */

export function peakHours(items: Item[]): { hist: number[]; peak: [number, number] | null } {
  const hist = new Array(24).fill(0);
  for (const i of items) if (i.status === 'done' && i.doneAt && i.kind === 'task' && (i.difficulty ?? 0) >= 4) hist[new Date(i.doneAt).getHours()]++;
  const total = hist.reduce((a, b) => a + b, 0);
  if (!total) {
    // если сложных нет — берём все задачи
    for (const i of items) if (i.status === 'done' && i.doneAt && i.kind === 'task') hist[new Date(i.doneAt).getHours()]++;
  }
  let best = -1, bestH = -1;
  for (let h = 0; h < 23; h++) { const v = hist[h] + hist[h + 1]; if (v > best) { best = v; bestH = h; } }
  return { hist, peak: best > 0 ? [bestH, bestH + 2] : null };
}

export function dateOfDone(i: Item): string | null { return i.doneAt ? toISO(new Date(i.doneAt)) : null; }
export function inRange(iso: string | null, from: string, to: string) { return !!iso && iso >= from && iso <= to; }
export { fromISO };
