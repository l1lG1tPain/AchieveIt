// Установка PWA: событие браузера ловим при загрузке модуля, до отрисовки React.
type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

let deferred: PromptEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as PromptEvent; emit(); });
  window.addEventListener('appinstalled', () => { deferred = null; emit(); });
}

export const subscribeInstall = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const canPrompt = (): boolean => deferred !== null;
export const isStandalone = (): boolean =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

/** true — пользователь согласился */
export async function promptInstall(): Promise<boolean> {
  const e = deferred;
  if (!e) return false;
  deferred = null;
  await e.prompt();
  const { outcome } = await e.userChoice;
  emit();
  return outcome === 'accepted';
}

export type Platform = 'ios' | 'android' | 'desktop';
export function platformOf(ua: string, touchPoints = 0): Platform {
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && touchPoints > 1)) return 'ios';
  return /android/i.test(ua) ? 'android' : 'desktop';
}

const SEEN = 'achieveit-install-seen';
export const installSeen = () => { try { return localStorage.getItem(SEEN) === '1'; } catch { return true; } };
export const markInstallSeen = () => { try { localStorage.setItem(SEEN, '1'); } catch { /* приватный режим */ } };
