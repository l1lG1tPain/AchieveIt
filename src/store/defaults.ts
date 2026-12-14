import dict from '../data/dictionaries.json';
import type { Item, Settings, MeetingType } from '../core/types';

export const DEFAULT_TAGS: string[] = dict.tags_default;
export const DEFAULT_MEETING_TYPES: MeetingType[] = dict.meeting_types.map((m) => ({ name: m.name, defaultMin: m.default_min, hint: m.hint }));
export const DEFAULT_CATEGORIES: { name: string; color: string }[] = [
  { name: 'Работа', color: '#FF4D62' },
  { name: 'Учёба', color: '#FFB547' },
  { name: 'Здоровье', color: '#B48CFF' },
  { name: 'Дом', color: '#8E8E99' },
  ...dict.reminder_categories.filter((c) => !['Дом', 'Здоровье', 'Учёба'].includes(c)).map((name, i) => ({ name, color: ['#6EA0FF', '#7FD9A0', '#FF8A3D', '#9DBDFF', '#C98A5B'][i % 5] })),
];
export const FAIL_REASONS: string[] = dict.fail_reasons;
export const DIFFICULTY_LABEL: Record<number, string> = { 1: 'Легко', 2: 'Просто', 3: 'Средне', 4: 'Сложно', 5: 'Хардкор' };
export const ACCENTS = ['#FF4D62', '#6EA0FF', '#FFB547', '#B48CFF', '#7FD9A0'];
export const REMINDER_OPTIONS: { min: number; label: string }[] = [
  { min: 0, label: 'В момент' }, { min: 10, label: 'За 10 мин' }, { min: 60, label: 'За 1 час' }, { min: 1440, label: 'За день' },
];
export const TIMER_PRESETS = [15, 25, 50, 90, 120];

export function defaultSettings(): Settings {
  return {
    id: 'me', name: 'Ваше имя', username: '', theme: 'dark', accent: '#FF4D62', glass: true, appIcon: 'warm',
    push: false, quietFrom: '23:00', quietTo: '08:00', defaultTimerMin: 50, defaultBreak: 'smart', weekStart: 1,
    onboarded: false, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Tashkent',
    userTags: [], userMeetingTypes: [], userCategories: [], createdAt: Date.now(), lastOpenDate: null, lastSyncAt: null,
    sound: true, endSound: 'bell', sfxPack: 'soft',
  };
}

export function blankItem(kind: Item['kind'] = 'task'): Omit<Item, 'id' | 'createdAt' | 'updatedAt'> {
  return {
    kind, title: '', description: '', date: null, time: null, endTime: null,
    timerMode: kind === 'task' ? 'timer' : null, durationMin: kind === 'task' ? 50 : kind === 'meeting' ? 30 : null,
    deadline: null, difficulty: kind === 'task' ? 3 : null, tags: [], meetingType: null, category: null,
    link: '', place: '', participants: '', repeat: 'none', reminders: [10], subtasks: [], sprintId: null,
    status: 'planned', movedCount: 0, actualMin: null, felt: null, note: '', proof: '', xpAwarded: 0, focus: null,
    order: Date.now(), imported: false, doneAt: null,
  };
}
