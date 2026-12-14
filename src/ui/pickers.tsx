// Свои шторки выбора даты и времени вместо системных пикеров.
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Sheet } from './Sheet';
import { Swipe } from './Swipe';
import { useStore } from '../store/store';
import { todayISO, addDays, addMonths, startOfMonth, startOfWeek, fromISO, fmtWdDay, weekdayMon, MONTHS, WD_SHORT, pad, hmToMin, minToHM } from '../core/dates';
import { play } from '../lib/sound';

type Glow = 'crimson' | 'blue' | 'amber';

function DateSheet({ title, value, min, allowClear, glow, onDone, onClose }: {
  title: string; value: string | null; min?: string; allowClear?: boolean; glow: Glow; onDone: (v: string | null) => void; onClose: () => void;
}) {
  const ws = useStore((s) => s.settings.weekStart);
  const today = todayISO();
  const [sel, setSel] = useState(value ?? today);
  const [[month, dir], setMonth] = useState<[string, number]>([startOfMonth(value ?? today), 0]);
  const first = startOfWeek(month, ws);
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i));
  const wd = ws === 1 ? WD_SHORT : [WD_SHORT[6], ...WD_SHORT.slice(0, 6)];
  const m = fromISO(month);
  const flip = (d: 1 | -1) => setMonth([addMonths(month, d), d]);
  const pick = (d: string) => { play('select'); setSel(d); if (d.slice(0, 7) !== month.slice(0, 7)) setMonth([startOfMonth(d), d > month ? 1 : -1]); };
  const quick: [string, string][] = [['Сегодня', today], ['Завтра', addDays(today, 1)], ['В понедельник', addDays(today, 7 - weekdayMon(today))], ['Через неделю', addDays(today, 7)]];

  return (
    <Sheet z={1} glow={glow} title={title} subtitle={fmtWdDay(sel)} onClose={onClose}
      footer={
        <div className="row-flex" style={{ gap: 10 }}>
          {allowClear && <button className="btn btn-ghost" style={{ height: 54 }} onClick={() => onDone(null)}>Без даты</button>}
          <button className="btn btn-primary grow" style={{ height: 54 }} onClick={() => onDone(sel)}>Выбрать</button>
        </div>
      }>
      <div className="chips" style={{ margin: '4px 0 14px' }}>
        {quick.map(([l, d]) => <button key={l} className="chip pill" aria-pressed={sel === d} onClick={() => pick(d)}>{l}</button>)}
      </div>
      <div className="between" style={{ marginBottom: 10 }}>
        <button className="icon-btn sm" aria-label="Предыдущий месяц" onClick={() => flip(-1)}><ChevronLeft size={18} /></button>
        <span className="display" style={{ fontSize: 16 }}>{MONTHS[m.getMonth()]} {m.getFullYear()}</span>
        <button className="icon-btn sm" aria-label="Следующий месяц" onClick={() => flip(1)}><ChevronRight size={18} /></button>
      </div>
      <div className="pick-grid" style={{ marginBottom: 6 }}>
        {wd.map((w) => <span key={w} className="dim" style={{ fontSize: 12, textAlign: 'center' }}>{w}</span>)}
      </div>
      <Swipe id={month} dir={dir} onSwipe={flip}>
        <div className="pick-grid">
          {days.map((d) => {
            const out = d.slice(0, 7) !== month.slice(0, 7);
            return (
              <button key={d} className={`pick-day ${d === sel ? 'on' : ''} ${d === today ? 'today' : ''}`} style={{ opacity: out ? 0.35 : 1 }}
                disabled={!!min && d < min} aria-pressed={d === sel} aria-label={fmtWdDay(d)} onClick={() => pick(d)}>{fromISO(d).getDate()}</button>
            );
          })}
        </div>
      </Swipe>
    </Sheet>
  );
}

const ROW = 44;
function Wheel({ count, value, onChange, label }: { count: number; value: number; onChange: (v: number) => void; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const own = useRef(value);
  useEffect(() => { if (ref.current) ref.current.scrollTop = value * ROW; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (own.current !== value) { own.current = value; ref.current?.scrollTo({ top: value * ROW, behavior: 'smooth' }); }
  }, [value]);
  const set = (v: number) => { if (v !== own.current) { own.current = v; play('select'); onChange(v); } };
  return (
    <div ref={ref} className="wheel" role="listbox" aria-label={label} tabIndex={0}
      onScroll={(e) => set(Math.max(0, Math.min(count - 1, Math.round(e.currentTarget.scrollTop / ROW))))}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        e.preventDefault();
        ref.current?.scrollBy({ top: e.key === 'ArrowUp' ? -ROW : ROW });
      }}>
      {Array.from({ length: count }, (_, i) => (
        <button key={i} type="button" role="option" tabIndex={-1} aria-selected={i === value} className="wheel-row num"
          onClick={() => ref.current?.scrollTo({ top: i * ROW, behavior: 'smooth' })}>{pad(i)}</button>
      ))}
    </div>
  );
}

const PRESETS = ['09:00', '12:00', '15:00', '18:00', '21:00'];
function TimeSheet({ title, value, allowClear, glow, onDone, onClose }: {
  title: string; value: string | null; allowClear?: boolean; glow: Glow; onDone: (v: string | null) => void; onClose: () => void;
}) {
  const [min, setMin] = useState(() => hmToMin(value ?? '12:00'));
  const h = Math.floor(min / 60), m = min % 60;
  return (
    <Sheet z={1} glow={glow} title={title} onClose={onClose}
      footer={
        <div className="row-flex" style={{ gap: 10 }}>
          {allowClear && <button className="btn btn-ghost" style={{ height: 54 }} onClick={() => onDone(null)}>Без времени</button>}
          <button className="btn btn-primary grow" style={{ height: 54 }} onClick={() => onDone(minToHM(min))}>Выбрать {minToHM(min)}</button>
        </div>
      }>
      <div className="wheels">
        <Wheel count={24} value={h} label="Часы" onChange={(v) => setMin((x) => v * 60 + (x % 60))} />
        <span className="display" style={{ fontSize: 26, zIndex: 1 }}>:</span>
        <Wheel count={60} value={m} label="Минуты" onChange={(v) => setMin((x) => Math.floor(x / 60) * 60 + v)} />
      </div>
      <div className="chips" style={{ justifyContent: 'center', marginTop: 14 }}>
        {PRESETS.map((t) => <button key={t} className="chip pill" aria-pressed={minToHM(min) === t} onClick={() => { play('select'); setMin(hmToMin(t)); }}>{t}</button>)}
      </div>
    </Sheet>
  );
}

export interface PickRequest {
  kind: 'date' | 'time';
  title: string;
  value: string | null;
  min?: string;
  allowClear?: boolean;
  glow?: Glow;
  onDone: (v: string | null) => void;
}

export function Picker({ req, onClose }: { req: PickRequest | null; onClose: () => void }) {
  return (
    <AnimatePresence>
      {req && (req.kind === 'date'
        ? <DateSheet key="date" title={req.title} value={req.value} min={req.min} allowClear={req.allowClear} glow={req.glow ?? 'crimson'} onClose={onClose} onDone={(v) => { req.onDone(v); onClose(); }} />
        : <TimeSheet key="time" title={req.title} value={req.value} allowClear={req.allowClear} glow={req.glow ?? 'crimson'} onClose={onClose} onDone={(v) => { req.onDone(v); onClose(); }} />)}
    </AnimatePresence>
  );
}
