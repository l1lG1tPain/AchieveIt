// Пример данных, чтобы сразу увидеть все экраны в деле. Вызывается кнопкой «Заполнить примером».
import type { Item, ItemEvent, LedgerEntry, Sprint, AppNotification, CustomReward } from '../core/types';
import { useStore } from './store';
import { blankItem } from './defaults';
import { uid } from '../db/db';
import { todayISO, addDays, weekdayMon, fromISO, startOfWeek, addMinHM } from '../core/dates';
import { xpForDone, XP } from '../core/xp';
import { emptyFocus } from '../core/logic';

const TITLES: [string, string[], number, number][] = [
  ['Дизайн экрана профиля', ['Работа', 'Дизайн'], 3, 50], ['Дизайн экрана настроек', ['Работа', 'Дизайн'], 3, 50], ['Дизайн экранов онбординга', ['Работа', 'Дизайн'], 3, 60],
  ['Ревью пул-реквеста', ['Работа', 'Front'], 2, 30], ['Починить баг с пушами', ['Работа', 'Баг', 'Push'], 3, 45], ['Пост в Телеграм-канал', ['Мои проекты', 'Пост'], 2, 30],
  ['Исследование конкурентов', ['Работа', 'SPIKE'], 4, 90], ['API для отчётов', ['Работа', 'Back'], 4, 90], ['Тесты для календаря', ['Работа', 'Test'], 3, 50],
  ['Разбор почты и задач', ['Работа'], 1, 15], ['Прочитать главу книги', ['Учёба'], 2, 30], ['Курс по TypeScript', ['Учёба'], 3, 50],
  ['Тренировка', ['Здоровье'], 2, 45], ['Релиз Android-сборки', ['Работа', 'Android', 'Prod'], 5, 120], ['Брейншторм фич', ['Мои проекты', 'Брейншторм'], 3, 50],
];
const MEETINGS: [string, string, number][] = [['Daily', 'Daily', 15], ['Синк с командой', 'Синк', 30], ['1-2-1 с руководителем', '1-2-1', 30], ['Ретро спринта', 'Ретро', 60], ['Груминг бэклога', 'PBR / груминг', 60]];

let rnd = 42;
const rand = () => { rnd = (rnd * 16807) % 2147483647; return (rnd - 1) / 2147483646; };
const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
const at = (date: string, hm: string) => { const d = fromISO(date); const [h, m] = hm.split(':').map(Number); d.setHours(h, m, 0, 0); return d.getTime(); };

export async function seedDemo() {
  rnd = 42;
  const today = todayISO();
  const items: Item[] = [], events: ItemEvent[] = [], ledger: LedgerEntry[] = [];
  const DAYS = 56;
  let streak = 0;
  const mk = (p: Partial<Item> & { kind: Item['kind'] }): Item => {
    const created = p.date ? at(addDays(p.date, -1), '20:00') : Date.now();
    const it: Item = { ...blankItem(p.kind), id: uid(), createdAt: created, updatedAt: created, ...p } as Item;
    items.push(it);
    events.push({ id: uid(), itemId: it.id, type: 'created', at: created, payload: { difficulty: it.difficulty, durationMin: it.durationMin, timerMode: it.timerMode } });
    return it;
  };
  const sprintStart = addDays(startOfWeek(today, 1), -7);
  const sprint: Sprint = { id: uid(), name: 'Зимний', startDate: sprintStart, lengthWeeks: 3, goalPct: 80, itemIds: [], finishedAt: null, resultPct: null, bonusXp: null, createdAt: at(sprintStart, '09:00'), updatedAt: Date.now() };

  // прошлое
  for (let k = DAYS; k >= 1; k--) {
    const d = addDays(today, -k);
    const wd = weekdayMon(d);
    const n = wd >= 5 ? 1 : 3 + Math.floor(rand() * 4);
    let doneToday = 0;
    for (let j = 0; j < n; j++) {
      const [title, tags, diff, dur] = pick(TITLES);
      const done = rand() < 0.84;
      const over = tags.includes('Дизайн') ? 1.35 + rand() * 0.4 : 0.8 + rand() * 0.5;
      const actual = Math.round(dur * over);
      const hour = 9 + Math.floor(rand() < 0.45 ? 1 + rand() * 2.5 : rand() * 10);
      const doneAt = at(d, `${String(Math.min(22, hour)).padStart(2, '0')}:${String(Math.floor(rand() * 60)).padStart(2, '0')}`);
      const it = mk({ kind: 'task', title, tags, difficulty: diff, durationMin: dur, timerMode: 'timer', date: d, time: null, reminders: [] });
      if (d >= sprintStart) { it.sprintId = sprint.id; sprint.itemIds.push(it.id); }
      if (done) {
        const r = xpForDone(it, { focusMin: actual, onTime: true, streakDays: streak, tasksWithXpToday: doneToday, hasNote: false, hasProof: false });
        Object.assign(it, { status: 'done', doneAt, actualMin: actual, xpAwarded: r.total, felt: actual > dur * 1.25 ? 'harder' : actual < dur * 0.9 ? 'easier' : 'same', focus: { ...emptyFocus(), accumulatedMs: actual * 60000 }, updatedAt: doneAt });
        events.push({ id: uid(), itemId: it.id, type: 'started', at: doneAt - actual * 60000, payload: { mode: 'timer', durationMin: dur } });
        if (actual > dur) events.push({ id: uid(), itemId: it.id, type: 'overtime_started', at: doneAt - (actual - dur) * 60000 });
        events.push({ id: uid(), itemId: it.id, type: 'done', at: doneAt, payload: { xp: r.total, felt: it.felt } });
        ledger.push({ id: uid(), source: 'task', itemId: it.id, xp: r.total, coins: r.coins, at: doneAt });
        doneToday++;
      } else if (rand() < 0.5) {
        Object.assign(it, { status: 'failed', updatedAt: doneAt });
        events.push({ id: uid(), itemId: it.id, type: 'failed', at: doneAt, payload: { reason_text: '', reason_chips: [pick(['Не хватило времени', 'Отвлекли', 'Ждал других', 'Неверно оценил'])] } });
      } else {
        // перенесена и выполнена на следующий день — для простоты считаем выполненной
        Object.assign(it, { status: 'done', doneAt: doneAt + 86400000, actualMin: actual, movedCount: 1, xpAwarded: XP.perDifficulty * diff, focus: { ...emptyFocus(), accumulatedMs: actual * 60000 } });
        events.push({ id: uid(), itemId: it.id, type: 'moved_auto', at: at(addDays(d, 1), '00:00'), payload: { from: d, to: addDays(d, 1) } });
        events.push({ id: uid(), itemId: it.id, type: 'done', at: doneAt + 86400000, payload: { xp: XP.perDifficulty * diff } });
        ledger.push({ id: uid(), source: 'task', itemId: it.id, xp: XP.perDifficulty * diff, coins: diff * 2, at: doneAt + 86400000 });
      }
    }
    if (wd < 5 && rand() < 0.8) {
      const [t, type, dur] = pick(MEETINGS);
      const time = pick(['10:00', '11:30', '14:00', '16:00']);
      const m = mk({ kind: 'meeting', title: t, meetingType: type, date: d, time, endTime: addMinHM(time, dur), durationMin: dur, status: 'done', doneAt: at(d, addMinHM(time, dur)), xpAwarded: XP.meeting, link: 'https://zoom.us/j/000' });
      ledger.push({ id: uid(), source: 'meeting', itemId: m.id, xp: XP.meeting, coins: 2, at: m.doneAt! });
    }
    streak = doneToday ? streak + 1 : wd >= 5 ? streak : 0;
  }
  // заметки в журнал
  items.filter((i) => i.status === 'done' && i.tags.includes('Дизайн')).slice(-2).forEach((i) => { i.note = 'Собрал 3 варианта, выбрали короткий из 4 шагов. Сложнее, чем думал: долго спорили про регистрацию.'; i.proof = 'ссылка на макет отправлена в чат'; });

  // сегодня
  const T = (p: Partial<Item> & { kind: Item['kind'] }) => { const it = mk({ date: today, ...p }); if (it.kind === 'task') { it.sprintId = sprint.id; sprint.itemIds.push(it.id); } return it; };
  const doneT = (it: Item, hm: string, min: number) => {
    const r = xpForDone(it, { focusMin: min, onTime: true, streakDays: streak, tasksWithXpToday: 0, hasNote: false, hasProof: false });
    Object.assign(it, { status: 'done', doneAt: at(today, hm), actualMin: it.kind === 'task' ? min : null, xpAwarded: r.total, focus: it.kind === 'task' ? { ...emptyFocus(), accumulatedMs: min * 60000 } : null });
    events.push({ id: uid(), itemId: it.id, type: 'done', at: at(today, hm), payload: { xp: r.total } });
    ledger.push({ id: uid(), source: it.kind === 'task' ? 'task' : 'meeting', itemId: it.id, xp: r.total, coins: r.coins, at: at(today, hm) });
  };
  doneT(T({ kind: 'task', title: 'Разбор почты и задач', tags: ['Работа'], difficulty: 1, durationMin: 15, time: '09:00' }), '09:16', 15);
  doneT(T({ kind: 'meeting', title: 'Синк с командой', meetingType: 'Синк', time: '10:30', endTime: '11:00', durationMin: 30, link: 'https://meet.google.com/abc' }), '11:00', 30);
  const uf = T({ kind: 'task', title: 'User flow онбординга', tags: ['Работа', 'Дизайн'], difficulty: 3, durationMin: 60 });
  doneT(uf, '13:40', 84);
  uf.note = 'Собрал 3 варианта, выбрали короткий из 4 шагов. Сложнее, чем думал: долго спорили про регистрацию.'; uf.proof = 'ссылка на макет отправлена в чат'; uf.felt = 'harder';
  const nowMs = Date.now();
  const focusTask = T({ kind: 'task', title: 'Дизайн экрана отчётов', tags: ['Работа', 'Дизайн', 'Мои проекты'], difficulty: 4, durationMin: 50, status: 'in_progress', description: 'Экран месячного отчёта: карта активности, сложность план/факт, пиковые часы.',
    subtasks: [{ id: uid(), title: 'Сетка и карточки статистики', done: true }, { id: uid(), title: 'Графики сложности и времени', done: false }],
    focus: { ...emptyFocus(), running: true, segmentStart: nowMs - 32 * 60000 - 14000, accumulatedMs: 0 } });
  events.push({ id: uid(), itemId: focusTask.id, type: 'started', at: nowMs - 32 * 60000, payload: { mode: 'timer', durationMin: 50 } });
  T({ kind: 'meeting', title: 'Встреча с заказчиком', meetingType: 'С клиентом', time: '18:00', endTime: '18:45', durationMin: 45, link: 'https://zoom.us/j/123456', reminders: [10] });
  T({ kind: 'reminder', title: 'Оплатить хостинг', time: '19:00', category: 'Финансы', reminders: [0] });
  T({ kind: 'task', title: 'Прочитать 20 страниц', tags: ['Учёба'], difficulty: 2, timerMode: 'free', durationMin: null });

  // ближайшие дни
  for (let k = 1; k <= 12; k++) {
    const d = addDays(today, k);
    const wd = weekdayMon(d);
    const n = wd >= 5 ? 1 : k === 2 ? 7 : 2 + Math.floor(rand() * 4);
    for (let j = 0; j < n; j++) { const [title, tags, diff, dur] = pick(TITLES); const it = mk({ kind: 'task', title, tags, difficulty: diff, durationMin: dur, date: d }); if (d <= addDays(sprintStart, 20)) { it.sprintId = sprint.id; sprint.itemIds.push(it.id); } }
    if (wd < 5) { const [t, type, dur] = pick(MEETINGS); const time = pick(['10:00', '12:00', '15:00']); mk({ kind: 'meeting', title: t, meetingType: type, date: d, time, endTime: addMinHM(time, dur), durationMin: dur }); }
    if (k === 2) for (let m = 0; m < 2; m++) mk({ kind: 'meeting', title: m ? 'Ревью дизайна' : 'Созвон с бухгалтером', meetingType: m ? 'Ревью / демо' : 'С клиентом', date: d, time: m ? '16:00' : '12:30', durationMin: 60 });
  }
  mk({ kind: 'task', title: 'Пустые состояния отчётов', tags: ['Работа', 'Дизайн'], difficulty: 3, durationMin: 50, date: null });
  mk({ kind: 'task', title: 'Иконки для Android', tags: ['Android', 'Дизайн'], difficulty: 2, durationMin: 30, date: null });

  const notifications: AppNotification[] = [
    { id: uid(), kind: 'reward', title: 'Звание «Искра»', body: '7 дней подряд без пропусков. Множитель серии ×1.1 включён.', readAt: Date.now(), createdAt: Date.now() - 86400000 * 1.1, dedupeKey: 'title:Серия (дней подряд):bronze' },
    { id: uid(), kind: 'sprint', title: `Спринт «${sprint.name}» идёт`, body: 'Держи темп 3 задачи в день, чтобы взять +600 XP.', readAt: null, createdAt: at(today, '09:00') },
  ];
  const rewards: CustomReward[] = [
    { id: uid(), title: 'Вечер сериала без чувства вины', cost: 400, claimedAt: null, createdAt: Date.now() },
    { id: uid(), title: 'Выходной без задач', cost: 3000, claimedAt: null, createdAt: Date.now() },
  ];
  const st = useStore.getState();
  await st.replaceAll({
    items, events, ledger, notifications, rewards, sprints: [sprint],
    settings: { ...st.settings, onboarded: true, name: st.settings.name === 'Ваше имя' ? 'Акула' : st.settings.name, createdAt: at(addDays(today, -DAYS - 1), '10:00') },
  });
  await st.runDaily();
  const { checkTitles } = await import('./store');
  await checkTitles(true);
  for (const n of useStore.getState().notifications) if (n.dedupeKey?.startsWith('title:') && !n.readAt) await useStore.getState().markRead(n.id);
}
