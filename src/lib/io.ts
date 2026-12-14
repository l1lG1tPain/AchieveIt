// Экспорт и импорт: CSV, JSON-бэкап, .ics (PRODUCT §4.9).
import type { Item, ItemKind } from '../core/types';
import type { DataState } from '../store/store';
import { blankItem } from '../store/defaults';
import { uid } from '../db/db';
import { toISO, pad } from '../core/dates';

const CSV_COLS = ['id', 'kind', 'title', 'description', 'date', 'time', 'end_time', 'status', 'difficulty', 'duration_min', 'actual_min', 'tags', 'meeting_type', 'category', 'felt', 'note', 'proof', 'xp', 'moved_count', 'done_at'] as const;

function esc(v: unknown): string {
  const s = v == null ? '' : String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function exportCSV(s: DataState): string {
  const rows = s.items.filter((i) => !i.deleted).map((i) => [
    i.id, i.kind, i.title, i.description, i.date ?? '', i.time ?? '', i.endTime ?? '', i.status, i.difficulty ?? '', i.durationMin ?? '', i.actualMin ?? '',
    i.tags.join('|'), i.meetingType ?? '', i.category ?? '', i.felt ?? '', i.note, i.proof, i.xpAwarded, i.movedCount, i.doneAt ? new Date(i.doneAt).toISOString() : '',
  ].map(esc).join(','));
  return '﻿' + [CSV_COLS.join(','), ...rows].join('\n');
}

export function exportJSON(s: DataState): string {
  const { items, events, sprints, ledger, notifications, rewards, settings } = s;
  return JSON.stringify({ app: 'AchieveIt', version: 1, exportedAt: new Date().toISOString(), items, events, sprints, ledger, notifications, rewards, settings }, null, 2);
}

export function download(name: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

/* ---------- CSV ---------- */
export function parseCSV(text: string): string[][] {
  text = text.replace(/^﻿/, '');
  const delim = (text.split('\n')[0].match(/;/g)?.length ?? 0) > (text.split('\n')[0].match(/,/g)?.length ?? 0) ? ';' : ',';
  const out: string[][] = [];
  let row: string[] = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); out.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur); out.push(row); }
  return out.filter((r) => r.some((x) => x.trim()));
}

/** Автосопоставление колонок по названиям (рус/англ). */
const ALIASES: Record<string, string[]> = {
  title: ['title', 'name', 'название', 'задача', 'task', 'summary', 'content', 'subject'],
  description: ['description', 'описание', 'notes', 'note', 'details'],
  date: ['date', 'дата', 'due', 'due date', 'срок', 'day', 'start date'],
  time: ['time', 'время', 'start', 'start time', 'начало'],
  end_time: ['end_time', 'end', 'end time', 'конец'],
  status: ['status', 'статус', 'done', 'completed', 'выполнено'],
  difficulty: ['difficulty', 'сложность', 'priority', 'приоритет'],
  duration_min: ['duration_min', 'duration', 'длительность', 'estimate', 'минут'],
  tags: ['tags', 'теги', 'labels', 'tag', 'project', 'проект'],
  kind: ['kind', 'type', 'тип'],
  category: ['category', 'категория'],
};

export function mapColumns(header: string[]): Record<string, number> {
  const m: Record<string, number> = {};
  header.forEach((h, i) => {
    const k = h.trim().toLowerCase();
    for (const [field, al] of Object.entries(ALIASES)) if (m[field] == null && al.includes(k)) m[field] = i;
  });
  return m;
}

function normDate(v: string): string | null {
  v = v.trim();
  if (!v) return null;
  let m = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = v.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2,4})/);
  if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
  const d = new Date(v);
  return isNaN(+d) ? null : toISO(d);
}
function normTime(v: string): string | null {
  const m = v?.trim().match(/(\d{1,2}):(\d{2})/);
  return m ? `${pad(+m[1])}:${m[2]}` : null;
}

export function itemsFromCSV(text: string): { items: Item[]; mapped: string[] } {
  const rows = parseCSV(text);
  if (rows.length < 2) return { items: [], mapped: [] };
  const map = mapColumns(rows[0]);
  const get = (r: string[], f: string) => (map[f] != null ? (r[map[f]] ?? '').trim() : '');
  const now = Date.now();
  const items: Item[] = [];
  for (const r of rows.slice(1)) {
    const title = get(r, 'title');
    if (!title) continue;
    const k = get(r, 'kind').toLowerCase();
    const kind: ItemKind = /meet|встреч/.test(k) ? 'meeting' : /remind|напомин/.test(k) ? 'reminder' : 'task';
    const st = get(r, 'status').toLowerCase();
    const done = /done|выполн|true|1|yes|да|complete/.test(st);
    const date = normDate(get(r, 'date'));
    const diff = parseInt(get(r, 'difficulty'), 10);
    const dur = parseInt(get(r, 'duration_min'), 10);
    items.push({
      ...blankItem(kind), id: uid(), createdAt: now, updatedAt: now, title, description: get(r, 'description'), date,
      time: normTime(get(r, 'time')), endTime: normTime(get(r, 'end_time')),
      status: done ? 'done' : /fail|не вып/.test(st) ? 'failed' : 'planned', doneAt: done ? (date ? new Date(date + 'T12:00').getTime() : now) : null,
      difficulty: kind === 'task' ? (diff >= 1 && diff <= 5 ? diff : 3) : null, durationMin: dur > 0 ? dur : kind === 'task' ? null : 30,
      timerMode: kind === 'task' ? (dur > 0 ? 'timer' : 'free') : null,
      tags: get(r, 'tags').split(/[|,;#]/).map((t) => t.trim()).filter(Boolean),
      category: get(r, 'category') || null, imported: true, reminders: [],
    });
  }
  return { items, mapped: Object.keys(map) };
}

/* ---------- ICS ---------- */
export function itemsFromICS(text: string): Item[] {
  const unfolded = text.replace(/\r?\n[ \t]/g, '');
  const events = unfolded.split('BEGIN:VEVENT').slice(1).map((b) => b.split('END:VEVENT')[0]);
  const now = Date.now();
  const out: Item[] = [];
  for (const ev of events) {
    const prop = (name: string) => { const m = ev.match(new RegExp(`^${name}(;[^:\\n]*)?:(.*)$`, 'm')); return m ? m[2].trim() : ''; };
    const title = prop('SUMMARY').replace(/\\,/g, ',').replace(/\\n/g, ' ');
    if (!title) continue;
    const parse = (v: string) => {
      const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?/);
      if (!m) return null;
      if (!m[4]) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: null };
      const d = m[7] ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])) : new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
      return { date: toISO(d), time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
    };
    const st = parse(prop('DTSTART'));
    const en = parse(prop('DTEND'));
    const link = (prop('URL') || (prop('DESCRIPTION').match(/https?:\/\/\S+/)?.[0] ?? '')).replace(/\\/g, '');
    out.push({
      ...blankItem('meeting'), id: uid(), createdAt: now, updatedAt: now, title, description: prop('DESCRIPTION').replace(/\\n/g, '\n').replace(/\\,/g, ',').slice(0, 500),
      date: st?.date ?? null, time: st?.time ?? null, endTime: en?.time ?? null, place: prop('LOCATION').replace(/\\,/g, ','), link,
      durationMin: st?.time && en?.time ? Math.max(5, (+en.time.slice(0, 2) * 60 + +en.time.slice(3)) - (+st.time.slice(0, 2) * 60 + +st.time.slice(3))) : 30,
      imported: true, reminders: [10],
    });
  }
  return out;
}

export function isDuplicate(a: Item, b: Item): boolean {
  return a.id === b.id || (a.title.trim().toLowerCase() === b.title.trim().toLowerCase() && a.date === b.date && a.kind === b.kind);
}
