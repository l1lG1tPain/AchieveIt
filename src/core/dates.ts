// Работа с датами в локальном часовом поясе устройства (формат YYYY-MM-DD).

export const pad = (n: number) => String(n).padStart(2, '0');

export function toISO(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function fromISO(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export const todayISO = (now = new Date()) => toISO(now);

export function addDays(iso: string, n: number): string {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}
export function diffDays(a: string, b: string): number {
  return Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86400000);
}
/** 0 = понедельник … 6 = воскресенье */
export function weekdayMon(iso: string): number {
  return (fromISO(iso).getDay() + 6) % 7;
}
export function startOfWeek(iso: string, weekStart: 0 | 1 = 1): string {
  const wd = fromISO(iso).getDay();
  const shift = weekStart === 1 ? (wd + 6) % 7 : wd;
  return addDays(iso, -shift);
}
export function startOfMonth(iso: string): string { return iso.slice(0, 8) + '01'; }
export function daysInMonth(iso: string): number {
  const d = fromISO(iso);
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}
export function addMonths(iso: string, n: number): string {
  const d = fromISO(startOfMonth(iso));
  d.setMonth(d.getMonth() + n);
  return toISO(d);
}
export function range(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
export const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
export const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
export const WD_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
export const WD_LONG = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];

export function fmtDayMonth(iso: string): string {
  const d = fromISO(iso);
  return `${d.getDate()} ${MONTHS_GEN[d.getMonth()]}`;
}
export function fmtShort(iso: string): string {
  const d = fromISO(iso);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}
export function fmtWdDay(iso: string): string {
  return `${WD_SHORT[weekdayMon(iso)]}, ${fmtDayMonth(iso)}`;
}
export function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 5) return 'Доброй ночи';
  if (h < 12) return 'Доброе утро';
  if (h < 18) return 'Добрый день';
  return 'Добрый вечер';
}
export function nowHM(now = new Date()): string { return `${pad(now.getHours())}:${pad(now.getMinutes())}`; }
export function hmToMin(hm: string): number { const [h, m] = hm.split(':').map(Number); return h * 60 + m; }
export function minToHM(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}
export function addMinHM(hm: string, add: number): string { return minToHM(hmToMin(hm) + add); }

/** «1 ч 20 мин», «50 мин» */
export function fmtDuration(min: number): string {
  min = Math.round(min);
  if (min < 60) return `${min} мин`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h} ч ${m} мин` : `${h} ч`;
}
/** часы с одной цифрой: 2:46 */
export function fmtHoursClock(min: number): string {
  min = Math.round(min);
  return `${Math.floor(min / 60)}:${pad(min % 60)}`;
}
/** таймер: 17:45 или 1:12:36 */
export function fmtClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

/** Склонение: plural(5, ['задача','задачи','задач']) */
export function plural(n: number, forms: [string, string, string]): string {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b > 1 && b < 5) return forms[1];
  if (b === 1) return forms[0];
  return forms[2];
}

export function isoWeekKey(iso: string): string { return 'w:' + startOfWeek(iso, 1); }
