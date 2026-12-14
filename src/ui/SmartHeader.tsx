// Шапка: уезжает при прокрутке вниз, возвращается при малейшей прокрутке вверх.
import { type ReactNode, useEffect, useState } from 'react';

export function SmartHeader({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState(false);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = Math.max(0, window.scrollY);
      setStuck(y > 4);
      if (y < 72) { setHidden(false); last = y; return; }
      const d = y - last;
      if (d > 8) { setHidden(true); last = y; }
      else if (d < -4) { setHidden(false); last = y; }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return <div className={`smart-head ${stuck ? 'stuck' : ''} ${hidden ? 'away' : ''}`} onFocusCapture={() => setHidden(false)}>{children}</div>;
}
