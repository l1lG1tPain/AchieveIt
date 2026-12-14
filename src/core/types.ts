// Модели AchieveIt (PRODUCT.md §3). Ядро не зависит от React и браузера —
// его можно переиспользовать в будущем Android-приложении (Capacitor / React Native).

export type ItemKind = 'task' | 'meeting' | 'reminder';
export type TimerMode = 'free' | 'timer' | 'until';
export type ItemStatus = 'planned' | 'in_progress' | 'paused' | 'done' | 'failed' | 'moved';
export type Felt = 'easier' | 'same' | 'harder';
export type Repeat = 'none' | 'daily' | 'weekdays' | 'weekly';

export interface Subtask { id: string; title: string; done: boolean }

/** Состояние фокус-сессии, хранится прямо в задаче, чтобы переживать перезагрузку. */
export interface FocusState {
  running: boolean;
  /** когда запущен текущий отрезок (ms epoch) */
  segmentStart: number | null;
  /** накопленное время прошлых отрезков, мс */
  accumulatedMs: number;
  /** сколько минут добавлено кнопками «+5/+10/+15» */
  addedMin: number;
  pausesUsed: number;
  pauseStartedAt: number | null;
  overtimeLogged: boolean;
  /** сдвиг дедлайна для режима «до времени», минуты */
  deadlineShiftMin: number;
}

export interface Item {
  id: string;            // client_id — создаётся на устройстве (для слияния)
  kind: ItemKind;
  title: string;
  description: string;
  date: string | null;   // YYYY-MM-DD (null — бэклог)
  time: string | null;   // HH:MM — начало
  endTime: string | null;// HH:MM — конец встречи
  timerMode: TimerMode | null;
  durationMin: number | null; // план, минуты
  deadline: string | null;    // HH:MM для режима «до времени»
  difficulty: number | null;  // 1–5
  tags: string[];
  meetingType: string | null;
  category: string | null;
  link: string;
  place: string;
  participants: string;
  repeat: Repeat;
  reminders: number[];   // минуты до начала: 0, 10, 60, 1440
  subtasks: Subtask[];
  sprintId: string | null;
  status: ItemStatus;
  movedCount: number;
  actualMin: number | null;
  felt: Felt | null;
  note: string;
  proof: string;
  xpAwarded: number;
  focus: FocusState | null;
  order: number;
  imported: boolean;
  createdAt: number;
  updatedAt: number;
  doneAt: number | null;
  deleted?: boolean;
}

export type EventType =
  | 'created' | 'edited' | 'started' | 'paused' | 'resumed' | 'time_added' | 'overtime_started'
  | 'moved_auto' | 'moved_manual' | 'failed' | 'done' | 'reopened' | 'deadline_moved';

export interface ItemEvent {
  id: string;
  itemId: string;
  type: EventType;
  at: number;
  payload?: Record<string, unknown>;
}

export interface Sprint {
  id: string;
  name: string;
  startDate: string;
  lengthWeeks: 2 | 3 | 4;
  goalPct: 70 | 80 | 90 | 100;
  /** уникальные задачи, которые когда-либо попадали в спринт */
  itemIds: string[];
  finishedAt: number | null;
  resultPct: number | null;
  bonusXp: number | null;
  createdAt: number;
  updatedAt: number;
}

export type LedgerSource =
  | 'task' | 'focus' | 'on_time' | 'meeting' | 'reminder' | 'note' | 'estimate' | 'break'
  | 'streak' | 'day' | 'week' | 'sprint' | 'month' | 'import' | 'reward' | 'undo';

export interface LedgerEntry {
  id: string;
  source: LedgerSource;
  itemId?: string | null;
  /** ключ периода для бонусов циклов, чтобы не начислить дважды: day:2026-12-14 */
  periodKey?: string | null;
  xp: number;
  coins: number;
  at: number;
}

export type NotificationKind = 'reminder' | 'reward' | 'tip' | 'sprint';
export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  actions?: { label: string; action: string; primary?: boolean }[];
  itemId?: string | null;
  dedupeKey?: string;
  readAt: number | null;
  createdAt: number;
}

export interface CustomReward { id: string; title: string; cost: number; claimedAt: number | null; createdAt: number }

export interface MeetingType { name: string; defaultMin: number; hint: string }

export interface Settings {
  id: 'me';
  name: string;
  username: string;
  theme: 'dark' | 'light' | 'auto';
  accent: string;
  glass: boolean;
  appIcon: 'warm' | 'neon';
  push: boolean;
  quietFrom: string;
  quietTo: string;
  defaultTimerMin: number;
  defaultBreak: 'smart' | 5 | 10 | 15;
  weekStart: 1 | 0;
  onboarded: boolean;
  tz: string;
  userTags: string[];
  userMeetingTypes: MeetingType[];
  userCategories: { name: string; color: string }[];
  createdAt: number;
  lastOpenDate: string | null;
  lastSyncAt: number | null;
  /** server_at последней полученной записи — курсор загрузки из облака */
  syncCursor?: string;
  /** аккаунт, которому принадлежат локальные данные */
  ownerId?: string;
  sound: boolean;
  sfxPack: import('../lib/sound').SfxPack;
  endSound: 'gong' | 'bell' | 'soft';
}
