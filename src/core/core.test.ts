import { describe, it, expect } from 'vitest';
import { LEVELS, levelFromXp, xpToReach, xpToNext, rankForLevel } from './levels';
import { xpForDone, streakMultiplier, xpPreview } from './xp';
import { normalizeTag, addUnique, computeStreak, carryOverAtMidnight, sprintResult, dayLoad, difficultyHint, nextRepeatDate } from './logic';
import type { Item, Sprint } from './types';

const base = (p: Partial<Item> = {}): Item => ({
  id: Math.random().toString(36).slice(2), kind: 'task', title: 'Задача', description: '', date: '2026-12-14', time: null, endTime: null,
  timerMode: 'timer', durationMin: 50, deadline: null, difficulty: 3, tags: [], meetingType: null, category: null, link: '', place: '', participants: '',
  repeat: 'none', reminders: [], subtasks: [], sprintId: null, status: 'planned', movedCount: 0, actualMin: null, felt: null, note: '', proof: '',
  xpAwarded: 0, focus: null, order: 0, imported: false, createdAt: 0, updatedAt: 0, doneAt: null, ...p,
});

describe('уровни совпадают с data/levels.csv', () => {
  it('формула 40 + 6×L и таблица', () => {
    expect(LEVELS.length).toBe(333);
    for (const r of LEVELS) {
      expect(xpToReach(r.level)).toBe(r.xpToReach);
      expect(xpToNext(r.level)).toBe(r.xpToNext);
    }
    expect(xpToReach(333)).toBe(344948);
  });
  it('levelFromXp и ранги', () => {
    expect(levelFromXp(0).level).toBe(1);
    expect(levelFromXp(45).level).toBe(1);
    expect(levelFromXp(46).level).toBe(2);
    const l47 = levelFromXp(xpToReach(47) + 214);
    expect(l47.level).toBe(47); expect(l47.into).toBe(214); expect(l47.need).toBe(322);
    expect(l47.rankLabel).toBe('Скат III');
    expect(levelFromXp(10_000_000).level).toBe(333);
    expect(rankForLevel(100).name).toBe('Молот');
  });
});

describe('XP', () => {
  it('пример с экрана «Готово»: сложность 4, 54 мин, в срок, серия 7 → 66 XP, 12 монет', () => {
    const r = xpForDone(base({ difficulty: 4, durationMin: 40 }), { focusMin: 54, onTime: true, streakDays: 12, tasksWithXpToday: 2, hasNote: false, hasProof: false });
    expect(r.total).toBe(66); expect(r.coins).toBe(12);
  });
  it('лимит 20 задач в день', () => {
    expect(xpForDone(base(), { focusMin: 0, onTime: true, streakDays: 0, tasksWithXpToday: 20, hasNote: false, hasProof: false }).total).toBe(0);
  });
  it('импортированное прошлое по умолчанию 0', () => {
    expect(xpForDone(base({ imported: true }), { focusMin: 0, onTime: true, streakDays: 0, tasksWithXpToday: 0, hasNote: false, hasProof: false }).total).toBe(0);
  });
  it('сложность 5 без таймера и подтверждения = 4', () => {
    const r = xpForDone(base({ difficulty: 5, timerMode: 'free' }), { focusMin: 0, onTime: false, streakDays: 0, tasksWithXpToday: 0, hasNote: false, hasProof: false });
    expect(r.total).toBe(40);
  });
  it('множитель серии', () => { expect(streakMultiplier(6)).toBe(1); expect(streakMultiplier(30)).toBe(1.25); expect(streakMultiplier(400)).toBe(2); });
  it('прогноз формы: сложность 3, таймер 50 → +50', () => expect(xpPreview('task', 3, 'timer', 50)).toBe(50));
});

describe('теги', () => {
  it('# отбрасывается, без дублей', () => {
    expect(normalizeTag('  #Design ')).toBe('Design');
    expect(normalizeTag('#')).toBeNull();
    const r = addUnique(['Дизайн'], 'дизайн');
    expect(r.list.length).toBe(1); expect(r.value).toBe('Дизайн');
  });
});

describe('серия', () => {
  it('сегодня пусто — считаем со вчера; заморозка 1 в неделю', () => {
    const days = new Set(['2026-12-10', '2026-12-11', '2026-12-13']);
    const s = computeStreak(days, '2026-12-14');
    expect(s.days).toBe(3);
    expect(computeStreak(new Set(['2026-12-14']), '2026-12-14').days).toBe(1);
  });
});

describe('перенос и спринт', () => {
  it('незакрытая задача переезжает на сегодня, moved_count++', () => {
    const r = carryOverAtMidnight([base({ date: '2026-12-13' }), base({ date: '2026-12-13', status: 'done' })], '2026-12-14');
    expect(r.length).toBe(1); expect(r[0].item.date).toBe('2026-12-14'); expect(r[0].item.movedCount).toBe(1);
  });
  it('результат по уникальным задачам', () => {
    const a = base({ status: 'done', doneAt: new Date(2026, 11, 15, 12).getTime() });
    const b = base({ status: 'planned' });
    const c = base({ status: 'done', doneAt: new Date(2027, 0, 10).getTime() }); // ушедший хвост
    const s: Sprint = { id: 's', name: 'Зимний', startDate: '2026-12-14', lengthWeeks: 3, goalPct: 80, itemIds: [a.id, b.id, c.id], finishedAt: null, resultPct: null, bonusXp: null, createdAt: 0, updatedAt: 0 };
    const r = sprintResult(s, [a, b, c], '2026-12-20');
    expect(r.total).toBe(3); expect(r.done).toBe(1); expect(r.pct).toBe(33); expect(r.bonus).toBe(600);
  });
  it('нагрузка дня: задача 1, встреча 1.5, перегруз ≥ 9', () => {
    const items = [...Array(6)].map(() => base()).concat([...Array(2)].map(() => base({ kind: 'meeting' })));
    expect(dayLoad(items, '2026-12-14').load).toBe(9);
    expect(dayLoad(items, '2026-12-14').overloaded).toBe(true);
  });
  it('повтор по будням пропускает выходные', () => expect(nextRepeatDate('2026-12-18', 'weekdays')).toBe('2026-12-21'));
});

describe('подсказка сложности', () => {
  it('≥ 3 похожих и факт/план > 1.2', () => {
    const h = [80, 75, 90].map((a) => base({ title: 'Дизайн экрана профиля', status: 'done', durationMin: 50, actualMin: a, difficulty: 3 }));
    const hint = difficultyHint({ title: 'Дизайн экрана настроек', tags: [], difficulty: 3 }, h);
    expect(hint?.suggestDifficulty).toBe(4); expect(hint?.suggestMin).toBe(80);
  });
});
