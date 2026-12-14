// Локальная база (IndexedDB через Dexie). Приложение работает local-first: всё хранится здесь,
// синхронизация с Supabase — поверх (src/sync).
import Dexie, { type Table } from 'dexie';
import type { Item, ItemEvent, Sprint, LedgerEntry, AppNotification, CustomReward, Settings } from '../core/types';

export class AchieveDB extends Dexie {
  items!: Table<Item, string>;
  events!: Table<ItemEvent, string>;
  sprints!: Table<Sprint, string>;
  ledger!: Table<LedgerEntry, string>;
  notifications!: Table<AppNotification, string>;
  rewards!: Table<CustomReward, string>;
  settings!: Table<Settings, string>;

  constructor() {
    super('achieveit');
    this.version(1).stores({
      items: 'id, date, status, kind, updatedAt',
      events: 'id, itemId, at',
      sprints: 'id, startDate',
      ledger: 'id, at, source, periodKey',
      notifications: 'id, createdAt, dedupeKey',
      rewards: 'id',
      settings: 'id',
    });
  }
}

export const db = new AchieveDB();

export const uid = (): string =>
  (globalThis.crypto && 'randomUUID' in globalThis.crypto)
    ? globalThis.crypto.randomUUID()
    : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
