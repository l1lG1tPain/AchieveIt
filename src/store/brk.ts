// Перерыв: живёт вне шторки, переживает перезагрузку, виден на главной.
import { create } from 'zustand';
import { useStore } from './store';
import { useUI, toast } from './ui';
import { play, playEnd, haptic } from '../lib/sound';

export interface Break { endAt: number; min: number; advised: number; itemId: string | null }

const KEY = 'achieveit-break';
const read = (): Break | null => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; }
};
const write = (b: Break | null) => {
  try { b ? localStorage.setItem(KEY, JSON.stringify(b)) : localStorage.removeItem(KEY); } catch { /* приватный режим */ }
};

/** Перерыв уже закрыт или изменён в другой вкладке. */
function stale(b: Break): boolean {
  const saved = read();
  if (saved && saved.endAt === b.endAt) return false;
  useBreak.setState({ brk: saved });
  arm(saved);
  return true;
}

interface BreakState {
  brk: Break | null;
  start: (b: Omit<Break, 'endAt'>) => void;
  extend: (min: number) => void;
  /** пользователь вернулся сам */
  stop: () => void;
  /** сбросить без награды */
  cancel: () => void;
  /** время вышло */
  finish: () => void;
}

let timer: ReturnType<typeof setTimeout> | undefined;
function arm(b: Break | null) {
  clearTimeout(timer);
  if (b) timer = setTimeout(() => useBreak.getState().finish(), Math.max(0, b.endAt - Date.now()));
}

export const useBreak = create<BreakState>((set, get) => ({
  brk: null,
  start(b) {
    const brk = { ...b, endAt: Date.now() + b.min * 60000 };
    write(brk); set({ brk }); arm(brk); play('break');
  },
  extend(min) {
    const cur = get().brk;
    if (!cur) return;
    const brk = { ...cur, endAt: cur.endAt + min * 60000 };
    write(brk); set({ brk }); arm(brk);
  },
  stop() {
    const b = get().brk;
    if (!b || stale(b)) return;
    if (b.min === b.advised && b.endAt - Date.now() < b.min * 30000) void useStore.getState().awardBreak();
    write(null); set({ brk: null }); arm(null);
  },
  cancel() { write(null); set({ brk: null }); arm(null); },
  finish() {
    const b = get().brk;
    if (!b || stale(b)) return;
    write(null); set({ brk: null }); arm(null);
    if (b.min === b.advised) void useStore.getState().awardBreak();
    void useStore.getState().notify({ kind: 'reminder', title: 'Перерыв закончился', body: 'Возвращаемся? Следующая задача уже ждёт.', dedupeKey: `break:${b.endAt}` }, true, true);
    play('breakEnd');
    playEnd();
    haptic(200);
    if (!useUI.getState().sheets.some((s) => s.type === 'break')) {
      toast.support('Перерыв закончился', 'Возвращаемся к делам?', [
        { label: 'Что дальше', primary: true, onClick: () => useUI.getState().openSheet({ type: 'next', lastItemId: b.itemId }) },
      ], true);
    }
  },
}));

/** Вызывается после загрузки данных: восстанавливает перерыв после перезапуска. */
export function restoreBreak() {
  const b = read();
  if (!b) return;
  if (Date.now() - b.endAt > 30 * 60000) { write(null); return; }
  useBreak.setState({ brk: b });
  arm(b);
}
