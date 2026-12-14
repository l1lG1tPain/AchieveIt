import { useEffect, useState, useSyncExternalStore } from 'react';

export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia(query); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
export const useIsDesktop = () => useMedia('(min-width: 768px)');
export const useIsWide = () => useMedia('(min-width: 1024px)');

/** Применяет тему, акцент и «стекло» к <html>. */
export function applyAppearance(theme: 'dark' | 'light' | 'auto', accent: string, glass: boolean) {
  const root = document.documentElement;
  const sysDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const t = theme === 'auto' ? (sysDark ? 'dark' : 'light') : theme;
  root.dataset.theme = t;
  root.dataset.glass = glass ? 'on' : 'off';
  root.style.setProperty('--accent', accent);
  // остальные цвета акцента выводятся в CSS (app.css, «Палитра акцента»)
  root.dataset.accent = accent.slice(1).toLowerCase();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#0B0B0E' : '#F4F3F6');
}
