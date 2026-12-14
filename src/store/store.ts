// Глобальное состояние: данные из IndexedDB + действия. Каждое изменение сразу пишется в базу.
import { create } from 'zustand';
import { db, uid } from '../db/db';
import type { Item, ItemEvent, Sprint, LedgerEntry, AppNotification, CustomReward, Settings, EventType, Felt, LedgerSource } from '../core/types';
import { defaultSettings, blankItem } from './defaults';
import { todayISO, toISO, addDays, startOfWeek, startOfMonth, addMonths, hmToMin, nowHM, fmtDayMonth, plural } from '../core/dates';
import {
  carryOverAtMidnight, computeStreak, doneDays, emptyFocus, focusElapsedMs, nextRepeatDate, sprintEnd, sprintForDate,
  sprintResult, MAX_PAUSES, activeSprint, isOpen, rescheduleAdvice, dayLoad,
} from '../core/logic';
import { xpForDone, XP, type XpResult } from '../core/xp';
import { levelFromXp, NEON_LEVEL } from '../core/levels';
import { toast } from './ui';
import { play, quietly } from '../lib/sound';

export interface DataState {
  ready: boolean;
  items: Item[];
  events: ItemEvent[];
  sprints: Sprint[];
  ledger: LedgerEntry[];
  notifications: AppNotification[];
  rewards: CustomReward[];
  settings: Settings;
}

interface Actions {
  init: () => Promise<void>;
  saveItem: (draft: Partial<Item> & { kind: Item['kind'] }, opts?: { silent?: boolean }) => Promise<Item>;
  patchItem: (id: string, patch: Partial<Item>, ev?: { type: EventType; payload?: Record<string, unknown> }) => Promise<Item | undefined>;
  deleteItem: (id: string) => Promise<void>;
  logEvent: (itemId: string, type: EventType, payload?: Record<string, unknown>, at?: number) => Promise<void>;

  startFocus: (id: string) => Promise<void>;
  pauseFocus: (id: string, quiet?: boolean) => Promise<boolean>;
  resumeFocus: (id: string) => Promise<void>;
  addTime: (id: string, min: number) => Promise<void>;
  shiftDeadline: (id: string, min: number) => Promise<void>;
  completeItem: (id: string) => Promise<XpResult | null>;
  finishComplete: (id: string, data: { felt: Felt | null; note: string; proof: string }) => Promise<void>;
  undoComplete: (id: string) => Promise<void>;
  failItem: (id: string, data: { reason: string; chips: string[]; action: 'tomorrow' | 'failed' }) => Promise<void>;
  moveItem: (id: string, date: string) => Promise<void>;
  reopenItem: (id: string) => Promise<void>;
  awardBreak: () => Promise<void>;

  createSprint: (s: Pick<Sprint, 'name' | 'startDate' | 'lengthWeeks' | 'goalPct'>) => Promise<Sprint>;

  addReward: (title: string, cost: number) => Promise<void>;
  claimReward: (id: string) => Promise<boolean>;
  deleteReward: (id: string) => Promise<void>;

  notify: (n: Omit<AppNotification, 'id' | 'createdAt' | 'readAt'>, system?: boolean, quiet?: boolean) => Promise<void>;
  markRead: (id: string) => Promise<void>;
  readAll: () => Promise<void>;
  removeNotification: (id: string) => Promise<void>;

  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  runDaily: () => Promise<void>;
  replaceAll: (data: Partial<DataState>) => Promise<void>;
  wipe: () => Promise<void>;
}

export type Store = DataState & Actions;

/* ---------- производные ---------- */
export const xpTotal = (s: DataState) => s.ledger.reduce((a, l) => a + l.xp, 0);
export const coinsTotal = (s: DataState) => s.ledger.reduce((a, l) => a + l.coins, 0);
export const streakOf = (s: DataState) => computeStreak(doneDays(s.items), todayISO());
export const liveItems = (s: DataState) => s.items.filter((i) => !i.deleted);

function sortDay(a: Item, b: Item) {
  const rank = (i: Item) => (i.status === 'done' ? 0 : i.status === 'in_progress' || i.status === 'paused' ? 1 : 2);
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  if (rank(a) === 0) return (a.doneAt ?? 0) - (b.doneAt ?? 0);
  const ta = a.time ? hmToMin(a.time) : a.kind === 'task' ? 24 * 60 - 1 : 24 * 60;
  const tb = b.time ? hmToMin(b.time) : b.kind === 'task' ? 24 * 60 - 1 : 24 * 60;
  return ta - tb || a.order - b.order;
}
export function itemsForDate(items: Item[], date: string): Item[] {
  return items.filter((i) => !i.deleted && i.date === date).sort(sortDay);
}

/* ---------- запись ---------- */
async function putItem(i: Item) { await db.items.put(i); }

export const useStore = create<Store>((set, get) => ({
  ready: false,
  items: [], events: [], sprints: [], ledger: [], notifications: [], rewards: [],
  settings: defaultSettings(),

  async init() {
    const [items, events, sprints, ledger, notifications, rewards, st] = await Promise.all([
      db.items.toArray(), db.events.toArray(), db.sprints.toArray(), db.ledger.toArray(),
      db.notifications.toArray(), db.rewards.toArray(), db.settings.get('me'),
    ]);
    const settings = { ...defaultSettings(), ...(st ?? {}) };
    if (!st) await db.settings.put(settings);
    set({ ready: true, items, events, sprints, ledger, notifications, rewards, settings });
    await quietly(() => get().runDaily());
  },

  async logEvent(itemId, type, payload, at = Date.now()) {
    const e: ItemEvent = { id: uid(), itemId, type, at, payload };
    await db.events.put(e);
    set((s) => ({ events: [...s.events, e] }));
  },

  async saveItem(draft, opts) {
    const s = get();
    const now = Date.now();
    const existing = draft.id ? s.items.find((i) => i.id === draft.id) : undefined;
    let item: Item = existing
      ? { ...existing, ...draft, updatedAt: now }
      : { ...blankItem(draft.kind), ...draft, id: draft.id ?? uid(), createdAt: now, updatedAt: now } as Item;
    // спринт подставляется по дате
    const sp = sprintForDate(s.sprints, item.date);
    item.sprintId = sp?.id ?? null;
    await putItem(item);
    set((st) => ({ items: existing ? st.items.map((i) => (i.id === item.id ? item : i)) : [...st.items, item] }));
    if (sp && item.kind === 'task' && !sp.itemIds.includes(item.id)) await attachToSprint(sp.id, item.id);
    if (!opts?.silent && !existing) play('create');
    await get().logEvent(item.id, existing ? 'edited' : 'created', existing ? undefined : { difficulty: item.difficulty, durationMin: item.durationMin, timerMode: item.timerMode });
    if (!opts?.silent && !existing) toast.info(item.kind === 'task' ? 'Задача создана' : item.kind === 'meeting' ? 'Встреча добавлена' : 'Напоминание добавлено', item.title);
    return item;
  },

  async patchItem(id, patch, ev) {
    const cur = get().items.find((i) => i.id === id);
    if (!cur) return;
    const item: Item = { ...cur, ...patch, updatedAt: Date.now() };
    if ('date' in patch) {
      const sp = sprintForDate(get().sprints, item.date);
      item.sprintId = sp?.id ?? null;
      if (sp && item.kind === 'task') await attachToSprint(sp.id, item.id);
    }
    // состояние — до записи в базу, чтобы следующий вызов видел эту правку
    set((s) => ({ items: s.items.map((i) => (i.id === id ? item : i)) }));
    await putItem(item);
    if (ev) await get().logEvent(id, ev.type, ev.payload);
    return item;
  },

  async deleteItem(id) {
    const cur = get().items.find((i) => i.id === id);
    if (!cur) return;
    const item = { ...cur, deleted: true, updatedAt: Date.now() };
    await putItem(item);
    set((s) => ({ items: s.items.map((i) => (i.id === id ? item : i)) }));
    play('delete');
  },

  /* ---------- фокус ---------- */
  async startFocus(id) {
    const s = get();
    // остановить другие активные
    for (const o of s.items) if (o.id !== id && o.focus?.running) await get().pauseFocus(o.id, true);
    const it = get().items.find((i) => i.id === id);
    if (!it) return;
    const f = it.focus ?? emptyFocus();
    if (f.running) return;
    play('start');
    const first = !it.focus || (f.accumulatedMs === 0 && it.status === 'planned');
    await get().patchItem(id, {
      status: 'in_progress',
      date: it.date ?? todayISO(),
      focus: { ...f, running: true, segmentStart: Date.now(), pauseStartedAt: null },
    }, { type: first ? 'started' : 'resumed', payload: first ? { mode: it.timerMode, durationMin: it.durationMin } : undefined });
  },
  async pauseFocus(id, quiet) {
    const it = get().items.find((i) => i.id === id);
    if (!it?.focus?.running) return false;
    const f = it.focus;
    if (!quiet) play('pause');
    await get().patchItem(id, {
      status: 'paused',
      focus: { ...f, running: false, accumulatedMs: focusElapsedMs(f), segmentStart: null, pausesUsed: f.pausesUsed + 1, pauseStartedAt: Date.now() },
    }, { type: 'paused' });
    return true;
  },
  async resumeFocus(id) {
    const it = get().items.find((i) => i.id === id);
    if (!it?.focus || it.focus.running) return;
    play('resume');
    const pauseMin = it.focus.pauseStartedAt ? Math.round((Date.now() - it.focus.pauseStartedAt) / 60000) : 0;
    await get().patchItem(id, { status: 'in_progress', focus: { ...it.focus, running: true, segmentStart: Date.now(), pauseStartedAt: null } }, { type: 'resumed', payload: { pauseMin } });
  },
  async addTime(id, min) {
    const it = get().items.find((i) => i.id === id);
    if (!it) return;
    const f = it.focus ?? emptyFocus();
    play('addtime');
    await get().patchItem(id, { focus: { ...f, addedMin: f.addedMin + min } }, { type: 'time_added', payload: { minutes: min } });
  },
  async shiftDeadline(id, min) {
    const it = get().items.find((i) => i.id === id);
    if (!it) return;
    const f = it.focus ?? emptyFocus();
    play('addtime');
    await get().patchItem(id, { focus: { ...f, deadlineShiftMin: f.deadlineShiftMin + min } }, { type: 'deadline_moved', payload: { minutes: min } });
  },

  /* ---------- выполнение ---------- */
  async completeItem(id) {
    const s = get();
    const it = s.items.find((i) => i.id === id);
    if (!it || it.status === 'done') return null;
    const now = Date.now();
    const today = todayISO();
    const elapsedMin = Math.round(focusElapsedMs(it.focus, now) / 60000);
    const focusMin = elapsedMin;
    let onTime = it.movedCount === 0 && (it.date == null || it.date >= today);
    if (it.timerMode === 'until' && it.deadline) {
      const dl = hmToMin(it.deadline) + (it.focus?.deadlineShiftMin ?? 0);
      onTime = onTime && hmToMin(nowHM()) <= dl;
    }
    if (it.timerMode === 'timer' && it.durationMin) onTime = onTime && elapsedMin <= it.durationMin + (it.focus?.addedMin ?? 0) + 2;
    const tasksWithXpToday = s.ledger.filter((l) => l.source === 'task' && toISO(new Date(l.at)) === today).length;
    const streak = streakOf(s);
    // серия, считая сегодняшнее выполнение
    const streakDays = streak.todayDone ? streak.days : streak.days + (it.kind === 'task' ? 1 : 0);
    const r = xpForDone(it, { focusMin, onTime, streakDays, tasksWithXpToday, hasNote: false, hasProof: false });
    const before = levelFromXp(xpTotal(s));
    const lvBefore = before.level;
    const f = it.focus ? { ...it.focus, running: false, accumulatedMs: focusElapsedMs(it.focus, now), segmentStart: null } : null;
    await get().patchItem(id, {
      status: 'done', doneAt: now, actualMin: f ? Math.max(1, focusMin) : it.actualMin, xpAwarded: r.total, focus: f,
    }, { type: 'done', payload: { xp: r.total, focusMin, onTime } });
    if (r.total > 0) {
      await addLedger(it.kind === 'task' ? 'task' : it.kind, r.total, r.coins, id);
    }
    if (r.capped) toast.info('Лимит XP на сегодня', '20 задач с XP в день — остальное засчитаем в статистику');
    // повтор
    const next = it.date ? nextRepeatDate(it.date, it.repeat) : null;
    if (next) {
      await get().saveItem({ ...stripForCopy(it), date: next }, { silent: true });
    }
    // день закрыт полностью
    const dayBonus = await checkDayClosed(today);
    const lvAfter = levelFromXp(xpTotal(get())).level;
    if (lvAfter > lvBefore) {
      const info = levelFromXp(xpTotal(get()));
      toast.success(`Новый уровень — ${lvAfter}!`, `${info.rankLabel}. Так держать`);
      await get().notify({ kind: 'reward', title: `Уровень ${lvAfter}`, body: `Ты теперь ${info.rankLabel}.` }, false, true);
    }
    const newTitles = await checkTitles();
    const after = levelFromXp(xpTotal(get()));
    const streakGrew = !streak.todayDone && streak.days > 0 && streakOf(get()).todayDone;
    play(
      lvBefore < NEON_LEVEL && after.level >= NEON_LEVEL ? 'unlock'
        : after.rank.no !== before.rank.no || after.division !== before.division ? 'rank'
        : after.level > lvBefore ? 'level'
        : newTitles ? 'title'
        : dayBonus ? 'bonus'
        : streakGrew ? 'streak'
        : r.capped ? 'blocked' : 'done',
    );
    return r;
  },

  async finishComplete(id, { felt, note, proof }) {
    const it = get().items.find((i) => i.id === id);
    if (!it) return;
    let xpAwarded = it.xpAwarded;
    if (note.trim() && proof.trim() && it.kind === 'task' && !it.note && !it.proof && !it.imported) {
      await addLedger('note', XP.noteAndProof, 1, id);
      xpAwarded += XP.noteAndProof;
    }
    await get().patchItem(id, { felt, note, proof, xpAwarded });
    const evs = get().events.filter((e) => e.itemId === id && e.type === 'done');
    const last = evs[evs.length - 1];
    if (last) {
      const upd = { ...last, payload: { ...(last.payload ?? {}), felt, note, proof, xp: xpAwarded } };
      await db.events.put(upd);
      set((s) => ({ events: s.events.map((e) => (e.id === upd.id ? upd : e)) }));
    }
  },

  async undoComplete(id) {
    const it = get().items.find((i) => i.id === id);
    if (!it || it.status !== 'done') return;
    const entries = get().ledger.filter((l) => l.itemId === id && l.source !== 'undo');
    const xp = entries.reduce((a, l) => a + l.xp, 0), coins = entries.reduce((a, l) => a + l.coins, 0);
    if (xp || coins) await addLedger('undo', -xp, -coins, id);
    play('undo');
    await get().patchItem(id, { status: it.focus && it.focus.accumulatedMs > 0 ? 'paused' : 'planned', doneAt: null, xpAwarded: 0 }, { type: 'reopened' });
  },

  async reopenItem(id) {
    const it = get().items.find((i) => i.id === id);
    if (!it) return;
    if (it.status === 'done') return get().undoComplete(id);
    await get().patchItem(id, { status: 'planned', date: it.date && it.date < todayISO() ? todayISO() : it.date }, { type: 'reopened' });
  },

  async failItem(id, { reason, chips, action }) {
    const it = get().items.find((i) => i.id === id);
    if (!it) return;
    const f = it.focus ? { ...it.focus, running: false, accumulatedMs: focusElapsedMs(it.focus), segmentStart: null, pausesUsed: 0, addedMin: 0, overtimeLogged: false } : null;
    play('fail');
    await get().logEvent(id, 'failed', { reason_text: reason, reason_chips: chips });
    if (action === 'tomorrow') {
      const to = addDays(todayISO(), 1);
      await get().patchItem(id, { status: 'planned', date: to, movedCount: it.movedCount + 1, focus: f }, { type: 'moved_manual', payload: { from: it.date, to } });
      toast.info('Перенесено на завтра', 'Серия не сгорит, если сегодня закроешь хотя бы одну задачу');
    } else {
      await get().patchItem(id, { status: 'failed', focus: f, doneAt: null });
      toast.support('Отмечено «не выполнено»', 'Это нормально. Причина сохранится и поможет точнее планировать.');
    }
  },

  async moveItem(id, date) {
    const it = get().items.find((i) => i.id === id);
    if (!it) return;
    play('move');
    await get().patchItem(id, { date, status: it.status === 'failed' || it.status === 'moved' ? 'planned' : it.status, movedCount: it.movedCount + (it.date && it.date !== date ? 1 : 0) }, { type: 'moved_manual', payload: { from: it.date, to: date } });
  },

  async awardBreak() { await addLedger('break', 3, 1, null); },

  /* ---------- спринты ---------- */
  async createSprint(p) {
    play('sprint');
    const now = Date.now();
    const sp: Sprint = { ...p, id: uid(), itemIds: [], finishedAt: null, resultPct: null, bonusXp: null, createdAt: now, updatedAt: now };
    // одновременно активен только один спринт
    for (const o of get().sprints) if (!o.finishedAt) await finishSprint(o.id, true, true);
    const end = sprintEnd(sp);
    sp.itemIds = get().items.filter((i) => !i.deleted && i.kind === 'task' && i.date && i.date >= sp.startDate && i.date <= end).map((i) => i.id);
    await db.sprints.put(sp);
    set((s) => ({ sprints: [...s.sprints, sp] }));
    // проставить sprintId элементам периода
    const upd = get().items.filter((i) => !i.deleted && i.date && i.date >= sp.startDate && i.date <= end).map((i) => ({ ...i, sprintId: sp.id }));
    await db.items.bulkPut(upd);
    set((s) => ({ items: s.items.map((i) => upd.find((u) => u.id === i.id) ?? i) }));
    toast.success(`Спринт «${sp.name}» запущен`, `${sp.itemIds.length} ${plural(sp.itemIds.length, ['задача', 'задачи', 'задач'])} уже внутри`);
    return sp;
  },

  /* ---------- награды ---------- */
  async addReward(title, cost) {
    const r: CustomReward = { id: uid(), title, cost, claimedAt: null, createdAt: Date.now() };
    await db.rewards.put(r);
    set((s) => ({ rewards: [...s.rewards, r] }));
    play('rewardAdd');
  },
  async claimReward(id) {
    const r = get().rewards.find((x) => x.id === id);
    if (!r || coinsTotal(get()) < r.cost) { play('blocked'); return false; }
    await addLedger('reward', 0, -r.cost, null);
    const upd = { ...r, claimedAt: Date.now() };
    await db.rewards.put(upd);
    set((s) => ({ rewards: s.rewards.map((x) => (x.id === id ? upd : x)) }));
    play('rewardClaim');
    toast.success('Награда твоя', `«${r.title}» — заслужено`);
    return true;
  },
  async deleteReward(id) {
    play('delete');
    await db.rewards.delete(id);
    set((s) => ({ rewards: s.rewards.filter((x) => x.id !== id) }));
  },

  /* ---------- уведомления ---------- */
  async notify(n, system = false, quiet = false) {
    if (n.dedupeKey && get().notifications.some((x) => x.dedupeKey === n.dedupeKey)) return;
    const full: AppNotification = { ...n, id: uid(), createdAt: Date.now(), readAt: null };
    await db.notifications.put(full);
    set((s) => ({ notifications: [...s.notifications, full] }));
    if (!quiet && !inQuietHours(get().settings)) play('inbox');
    if (system) void showSystemNotification(full, get().settings);
  },
  async markRead(id) {
    const n = get().notifications.find((x) => x.id === id);
    if (!n || n.readAt) return;
    const upd = { ...n, readAt: Date.now() };
    await db.notifications.put(upd);
    set((s) => ({ notifications: s.notifications.map((x) => (x.id === id ? upd : x)) }));
  },
  async readAll() {
    const now = Date.now();
    const upd = get().notifications.map((n) => (n.readAt ? n : { ...n, readAt: now }));
    await db.notifications.bulkPut(upd);
    set({ notifications: upd });
  },
  async removeNotification(id) {
    play('delete');
    await db.notifications.delete(id);
    set((s) => ({ notifications: s.notifications.filter((x) => x.id !== id) }));
  },

  async updateSettings(patch) {
    const settings = { ...get().settings, ...patch };
    await db.settings.put(settings);
    set({ settings });
  },

  /** Ежедневные правила: перенос в 00:00, итоги недели/месяца, завершение спринта. */
  async runDaily() {
    const today = todayISO();
    const s = get();
    // 1. перенос незакрытых задач
    const moved = carryOverAtMidnight(s.items, today);
    if (moved.length) {
      for (const m of moved) {
        await get().patchItem(m.item.id, m.item, { type: 'moved_auto', payload: { from: m.fromDate, to: today } });
      }
      play('move');
      const names = moved.slice(0, 2).map((m) => `«${m.item.title}»`).join(' и ');
      await get().notify({ kind: 'reminder', title: `${moved.length} ${plural(moved.length, ['задача перенесена', 'задачи перенесены', 'задач перенесено'])}`, body: `${names}${moved.length > 2 ? ' и другие' : ''} переехали на сегодня.`, dedupeKey: `carry:${today}` }, false, true);
      toast.info(`${moved.length} ${plural(moved.length, ['задача', 'задачи', 'задач'])} переехали на сегодня`, 'Незакрытое со вчера — без потери серии');
    }
    // 2. завершить истёкшие спринты
    for (const sp of get().sprints) if (!sp.finishedAt && sprintEnd(sp) < today) await finishSprint(sp.id);
    // 3. бонусы недели и месяца за прошедшие периоды
    await settlePeriods(today);
    // 4. серия под угрозой (вечером)
    const st = streakOf(get());
    if (st.days >= 3 && !st.todayDone && new Date().getHours() >= 19) {
      await get().notify({ kind: 'reminder', title: 'Серия под угрозой', body: `${st.days} ${plural(st.days, ['день', 'дня', 'дней'])} подряд. Закрой одну задачу до полуночи — хватит самой маленькой.`, dedupeKey: `streak:${today}` }, true);
    }
    // 5. совет по перегруженным дням
    for (let k = 0; k < 3; k++) {
      const d = addDays(today, k);
      const adv = rescheduleAdvice(liveItems(get()), d);
      if (adv) {
        const l = dayLoad(liveItems(get()), d);
        await get().notify({
          kind: 'tip', title: `${k === 0 ? 'Сегодня' : fmtDayMonth(d)} перегружено`,
          body: `${l.tasks} ${plural(l.tasks, ['задача', 'задачи', 'задач'])} и ${l.meetings} ${plural(l.meetings, ['встреча', 'встречи', 'встреч'])}. Перенести ${adv.items.length} ${plural(adv.items.length, ['лёгкую', 'лёгкие', 'лёгких'])} на ${fmtDayMonth(adv.to)}?`,
          actions: [{ label: 'Перенести', action: `resched:${d}`, primary: true }, { label: 'Оставить', action: 'dismiss' }],
          dedupeKey: `overload:${d}`,
        });
      }
    }
    await get().updateSettings({ lastOpenDate: today });
  },

  async replaceAll(data) {
    await db.transaction('rw', [db.items, db.events, db.sprints, db.ledger, db.notifications, db.rewards, db.settings], async () => {
      if (data.items) { await db.items.clear(); await db.items.bulkPut(data.items); }
      if (data.events) { await db.events.clear(); await db.events.bulkPut(data.events); }
      if (data.sprints) { await db.sprints.clear(); await db.sprints.bulkPut(data.sprints); }
      if (data.ledger) { await db.ledger.clear(); await db.ledger.bulkPut(data.ledger); }
      if (data.notifications) { await db.notifications.clear(); await db.notifications.bulkPut(data.notifications); }
      if (data.rewards) { await db.rewards.clear(); await db.rewards.bulkPut(data.rewards); }
      if (data.settings) await db.settings.put(data.settings);
    });
    set((s) => ({ ...s, ...data }));
  },

  async wipe() {
    await db.delete();
    await db.open();
    const settings = { ...defaultSettings(), onboarded: true };
    await db.settings.put(settings);
    set({ items: [], events: [], sprints: [], ledger: [], notifications: [], rewards: [], settings });
  },
}));

/* ---------- вспомогательные ---------- */

function stripForCopy(it: Item): Partial<Item> & { kind: Item['kind'] } {
  const { id: _i, createdAt: _c, updatedAt: _u, ...rest } = it;
  return { ...rest, status: 'planned', doneAt: null, xpAwarded: 0, focus: null, actualMin: null, felt: null, note: '', proof: '', movedCount: 0, subtasks: it.subtasks.map((s) => ({ ...s, id: uid(), done: false })) };
}

async function addLedger(source: LedgerSource, xp: number, coins: number, itemId: string | null, periodKey?: string) {
  const e: LedgerEntry = { id: uid(), source, xp, coins, itemId, periodKey: periodKey ?? null, at: Date.now() };
  await db.ledger.put(e);
  useStore.setState((s) => ({ ledger: [...s.ledger, e] }));
}
const hasPeriod = (key: string) => useStore.getState().ledger.some((l) => l.periodKey === key);

async function attachToSprint(sprintId: string, itemId: string) {
  const sp = useStore.getState().sprints.find((x) => x.id === sprintId);
  if (!sp || sp.itemIds.includes(itemId)) return;
  const upd = { ...sp, itemIds: [...sp.itemIds, itemId], updatedAt: Date.now() };
  await db.sprints.put(upd);
  useStore.setState((s) => ({ sprints: s.sprints.map((x) => (x.id === sprintId ? upd : x)) }));
}

async function finishSprint(id: string, early = false, quiet = false) {
  const st = useStore.getState();
  const sp = st.sprints.find((x) => x.id === id);
  if (!sp || sp.finishedAt) return;
  const r = sprintResult(sp, st.items, todayISO());
  const bonus = r.reachedGoal && !early ? r.bonus : 0;
  const upd: Sprint = { ...sp, finishedAt: Date.now(), resultPct: r.pct, bonusXp: bonus, updatedAt: Date.now() };
  await db.sprints.put(upd);
  useStore.setState((s) => ({ sprints: s.sprints.map((x) => (x.id === id ? upd : x)) }));
  if (bonus && !hasPeriod('sprint:' + id)) await addLedger('sprint', bonus, Math.round(bonus * XP.coinsRate), null, 'sprint:' + id);
  await useStore.getState().notify({
    kind: 'sprint', title: `Спринт «${sp.name}»: ${r.pct}%`,
    body: bonus ? `Цель ${sp.goalPct}% взята — +${bonus} XP.` : `Выполнено ${r.done} из ${r.total}. Хвосты переехали дальше — без вины.`,
    dedupeKey: 'sprint-end:' + id,
  }, true, quiet || !!bonus);
  if (bonus && !quiet) play('bonus');
}

async function checkDayClosed(date: string) {
  const items = itemsForDate(useStore.getState().items, date);
  if (items.length < 2 || items.some((i) => i.status !== 'done')) return false;
  const key = 'day:' + date;
  if (hasPeriod(key)) return false;
  await addLedger('day', XP.dayClosed, 5, null, key);
  toast.success('День закрыт полностью', `+${XP.dayClosed} XP — всё из плана сделано`);
  return true;
}

function periodPct(items: Item[], from: string, to: string) {
  const tasks = items.filter((i) => !i.deleted && i.kind === 'task' && i.date && i.date >= from && i.date <= to);
  const done = tasks.filter((i) => i.status === 'done').length;
  return { total: tasks.length, done, pct: tasks.length ? done / tasks.length : 0 };
}

async function settlePeriods(today: string) {
  const st = useStore.getState();
  const first = toISO(new Date(st.settings.createdAt));
  // прошлая неделя
  const thisWeek = startOfWeek(today, 1);
  const lastWeek = addDays(thisWeek, -7);
  if (lastWeek >= startOfWeek(first, 1) && !hasPeriod('week:' + lastWeek)) {
    const p = periodPct(st.items, lastWeek, addDays(thisWeek, -1));
    if (p.total >= 3 && p.pct >= 0.8) {
      const xp = p.pct >= 1 ? XP.week100 : XP.week80;
      await addLedger('week', xp, Math.round(xp * XP.coinsRate), null, 'week:' + lastWeek);
      await useStore.getState().notify({ kind: 'reward', title: `Неделя закрыта на ${Math.round(p.pct * 100)}%`, body: `+${xp} XP за неделю ${fmtDayMonth(lastWeek)} — ${p.done} из ${p.total} задач.`, dedupeKey: 'weekn:' + lastWeek }, true, true);
      play('bonus');
    }
  }
  // прошлый месяц
  const thisMonth = startOfMonth(today);
  const lastMonth = addMonths(thisMonth, -1);
  if (lastMonth >= startOfMonth(first) && !hasPeriod('month:' + lastMonth)) {
    const p = periodPct(st.items, lastMonth, addDays(thisMonth, -1));
    if (p.total >= 10 && p.pct >= 0.8) {
      const xp = p.pct >= 1 ? XP.month100 : XP.month80;
      await addLedger('month', xp, Math.round(xp * XP.coinsRate), null, 'month:' + lastMonth);
      play('bonus');
    }
  }
}

/** Звания: уведомление при получении нового тира. */
export async function checkTitles(silent = false) {
  const { computeTitles } = await import('./titles');
  const st = useStore.getState();
  const fresh = computeTitles(st).filter((t) => t.earned && !st.notifications.some((n) => n.dedupeKey === `title:${t.track}:${t.tier}`));
  for (const t of fresh) {
    await useStore.getState().notify({ kind: 'reward', title: `Звание «${t.title}»`, body: t.desc, dedupeKey: `title:${t.track}:${t.tier}` }, false, true);
  }
  // тостер — только за одно звание, чтобы не засыпать экран
  if (silent) return 0;
  if (fresh.length === 1) toast.success(`Звание «${fresh[0].title}»`, fresh[0].desc);
  else if (fresh.length > 1) toast.success(`Новые звания: ${fresh.length}`, fresh.map((t) => t.title).join(', '));
  return fresh.length;
}

/* ---------- системные уведомления ---------- */
export function inQuietHours(settings: Settings, now = new Date()): boolean {
  const m = now.getHours() * 60 + now.getMinutes();
  const a = hmToMin(settings.quietFrom), b = hmToMin(settings.quietTo);
  return a <= b ? m >= a && m < b : m >= a || m < b;
}
export async function showSystemNotification(n: Pick<AppNotification, 'title' | 'body' | 'dedupeKey'>, settings: Settings) {
  if (!settings.push || typeof Notification === 'undefined' || Notification.permission !== 'granted' || inQuietHours(settings)) return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const opts: NotificationOptions = { body: n.body, icon: '/icons/icon-192.png', badge: '/icons/favicon-48.png', tag: n.dedupeKey };
    if (reg) await reg.showNotification(n.title, opts);
    else new Notification(n.title, opts);
  } catch { /* ignore */ }
}

export { isOpen, activeSprint, MAX_PAUSES };
