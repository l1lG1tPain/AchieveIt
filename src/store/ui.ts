// UI-состояние: тостеры и открытые шторки.
import { create } from 'zustand';
import type { Item } from '../core/types';

export type ToastKind = 'success' | 'support' | 'info';
export interface ToastAction { label: string; onClick: () => void; primary?: boolean }
export interface Toast { id: number; kind: ToastKind; title: string; body?: string; actions?: ToastAction[]; sticky?: boolean; xp?: number }

export type SheetState =
  | { type: 'new'; kind?: Item['kind']; date?: string | null; edit?: Item; template?: Item; time?: string; title?: string }
  | { type: 'complete'; itemId: string; xp: import('../core/xp').XpResult }
  | { type: 'break'; itemId: string | null; focusMin: number; difficulty: number }
  | { type: 'next'; lastItemId: string | null }
  | { type: 'fail'; itemId: string }
  | { type: 'sprint' }
  | { type: 'import' }
  | { type: 'install' }
  | { type: 'day'; date: string }
  | { type: 'reward' }
  | { type: 'settingPick'; key: string };

interface UI {
  toasts: Toast[];
  sheets: SheetState[];
  pushToast: (t: Omit<Toast, 'id'>) => number;
  dismissToast: (id: number) => void;
  openSheet: (s: SheetState) => void;
  closeSheet: () => void;
  replaceSheet: (s: SheetState) => void;
  closeAll: () => void;
  confirm: Ask | null;
  answer: (yes: boolean) => void;
}

export interface Ask { title: string; text?: string; ok: string; resolve: (yes: boolean) => void }
/** Своё окно подтверждения. */
export const askConfirm = (title: string, text?: string, ok = 'Удалить') =>
  new Promise<boolean>((resolve) => { useUI.getState().confirm?.resolve(false); useUI.setState({ confirm: { title, text, ok, resolve } }); });

let seq = 1;
export const useUI = create<UI>((set, get) => ({
  toasts: [],
  sheets: [],
  pushToast(t) {
    const id = seq++;
    set((s) => ({ toasts: [...s.toasts.slice(-2), { ...t, id }] }));
    const ttl = t.kind === 'success' ? 4000 : t.kind === 'support' ? 8000 : 3000;
    if (!t.sticky) setTimeout(() => get().dismissToast(id), ttl);
    return id;
  },
  dismissToast(id) { set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })); },
  openSheet(sh) { set((s) => ({ sheets: [...s.sheets, sh] })); },
  closeSheet() { set((s) => ({ sheets: s.sheets.slice(0, -1) })); },
  replaceSheet(sh) { set((s) => ({ sheets: [...s.sheets.slice(0, -1), sh] })); },
  closeAll() { set({ sheets: [] }); },
  confirm: null,
  answer(yes) { get().confirm?.resolve(yes); set({ confirm: null }); },
}));

export const toast = {
  success: (title: string, body?: string, actions?: ToastAction[], xp?: number) => useUI.getState().pushToast({ kind: 'success', title, body, actions, xp }),
  support: (title: string, body?: string, actions?: ToastAction[], sticky = false) => useUI.getState().pushToast({ kind: 'support', title, body, actions, sticky }),
  info: (title: string, body?: string) => useUI.getState().pushToast({ kind: 'info', title, body }),
};
