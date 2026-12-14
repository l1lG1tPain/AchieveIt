// Идущий перерыв на главной.
import { Coffee } from 'lucide-react';
import { useBreak } from '../store/brk';
import { useNow } from '../lib/hooks';
import { fmtClock } from '../core/dates';

export function BreakCard({ desktop }: { desktop?: boolean }) {
  const brk = useBreak((s) => s.brk);
  const { extend, stop } = useBreak.getState();
  const now = useNow(1000);
  if (!brk) return null;
  const left = Math.max(0, Math.ceil((brk.endAt - now) / 1000));
  const pct = 1 - Math.min(1, left / (brk.min * 60));
  return (
    <section className="glass g-blue card lg" aria-label="Перерыв" style={{ margin: desktop ? 0 : '16px 16px 0', padding: 18 }}>
      <div className="row-flex" style={{ gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--blue-soft)' }}><Coffee size={15} />Перерыв идёт</div>
      <div className="between" style={{ marginTop: 10 }}>
        <span className="display num" role="timer" style={{ fontSize: 40, lineHeight: 1 }}>{fmtClock(left)}</span>
        <span className="row-flex" style={{ gap: 8 }}>
          <button className="btn btn-sm btn-ghost" onClick={() => extend(5)}>+5 мин</button>
          <button className="btn btn-sm btn-primary" onClick={stop}>Закончить</button>
        </span>
      </div>
      <div className="bar" style={{ marginTop: 14 }}><i style={{ width: `${pct * 100}%`, background: 'var(--blue)', transition: 'width 1s linear' }} /></div>
    </section>
  );
}
