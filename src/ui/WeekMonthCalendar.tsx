// Календарь на главной: неделя ↔ месяц. Всё вычисляется из одного прогресса p (0 — неделя, 1 — месяц).
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform, type MotionValue, type PanInfo } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { useStore, liveItems } from '../store/store';
import { todayISO, addDays, addMonths, startOfMonth, startOfWeek, fromISO, fmtWdDay, diffDays, daysInMonth, weekdayMon, plural, pad, MONTHS, WD_SHORT } from '../core/dates';
import { dayLoad, loadLevel } from '../core/logic';
import { haptic, play } from '../lib/sound';
import { Dot } from './kit';

const WEEK_H = 104, CELL_H = 56, GAP = 6, HEAD_H = 22, SEG_W = 72;
const STEP = CELL_H + GAP;
const SPRING = { type: 'spring', stiffness: 380, damping: 34, mass: 1 } as const;
const FILL = [0, 10, 18, 26, 36, 48].map((n) => (n ? `color-mix(in srgb, var(--accent) ${n}%, transparent)` : 'rgba(255,255,255,.035)'));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number) => Math.max(0, Math.min(1, v));

type Load = ReturnType<typeof dayLoad>;
interface Day extends Load { date: string; inMonth: boolean }

export function WeekMonthCalendar({ sel, onSel }: { sel: string; onSel: (d: string) => void }) {
  const items = liveItems(useStore());
  const ws = useStore((s) => s.settings.weekStart);
  const reduce = useReducedMotion();
  const today = todayISO();

  const month = startOfMonth(sel);
  const first = startOfWeek(month, ws);
  const rows = Math.ceil((diffDays(first, month) + daysInMonth(month)) / 7);
  const anchor = Math.floor(diffDays(first, sel) / 7);
  const weeks: Day[][] = Array.from({ length: rows }, (_, r) => Array.from({ length: 7 }, (_, c) => {
    const date = addDays(first, r * 7 + c);
    return { date, inMonth: date.slice(0, 7) === month.slice(0, 7), ...dayLoad(items, date) };
  }));
  const monthH = rows * CELL_H + (rows - 1) * GAP;
  const range = monthH - WEEK_H;

  const p = useMotionValue(0);
  const over = useMotionValue(0);
  const fade = useMotionValue(1);
  const [open, setOpen] = useState(false);
  const [half, setHalf] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [[nav, dir], setNav] = useState<[number, number]>([0, 0]);
  const pan = useRef<{ axis: 'x' | 'y' | null; from: number; moved: boolean }>({ axis: null, from: 0, moved: false });
  const later = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => p.on('change', (v) => {
    setHalf((was) => { const is = v > 0.5; if (is !== was) haptic(); return is; });
  }), [p]);
  useEffect(() => () => clearTimeout(later.current), []);

  function settle(to: 0 | 1) {
    clearTimeout(later.current);
    setOpen(to === 1);
    if (reduce) {
      p.set(to); over.set(0); fade.set(0);
      animate(fade, 1, { duration: 0.15 });
      return;
    }
    animate(p, to, SPRING);
    animate(over, 0, SPRING);
  }

  // раскрытый календарь сворачивается, когда страницу прокрутили вниз
  useEffect(() => {
    if (!open) return;
    const base = window.scrollY;
    const onScroll = () => { if (window.scrollY - base > 40) settle(0); };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  function flip(d: 1 | -1) {
    setNav(([n]) => [n + 1, d]);
    if (!open) { onSel(addDays(sel, d * 7)); return; }
    const m = addMonths(month, d);
    onSel(m.slice(0, 8) + pad(Math.min(fromISO(sel).getDate(), daysInMonth(m))));
  }

  function onPanStart(_: PointerEvent, info: PanInfo) {
    pan.current.axis = Math.abs(info.offset.x) > Math.abs(info.offset.y) ? 'x' : 'y';
    pan.current.from = p.get();
    p.stop(); over.stop();
    if (pan.current.axis === 'y') play('dragStart');
  }
  function onPan(_: PointerEvent, info: PanInfo) {
    if (Math.hypot(info.offset.x, info.offset.y) > 8) pan.current.moved = true;
    if (pan.current.axis !== 'y') return;
    setDragging(true);
    if (reduce) return;
    const raw = pan.current.from + info.offset.y / range;
    p.set(clamp(raw));
    over.set(Math.max(-24, Math.min(24, (raw - clamp(raw)) * range * 0.35)));
  }
  function onPanEnd(_: PointerEvent, info: PanInfo) {
    setDragging(false);
    const { axis, from } = pan.current;
    if (axis === 'x') { settle(open ? 1 : 0); if (Math.abs(info.offset.x) > 50) flip(info.offset.x < 0 ? 1 : -1); return; }
    play('drop');
    const v = info.velocity.y;
    const at = reduce ? from + info.offset.y / range : p.get();
    settle(v > 600 ? 1 : v < -600 ? 0 : at > 0.5 ? 1 : 0);
  }

  function pick(d: string) {
    onSel(d);
    if (open) later.current = setTimeout(() => settle(0), 150);
  }

  const gridH = useTransform(() => lerp(WEEK_H, monthH, p.get()) + over.get());
  const gridY = useTransform(() => -anchor * STEP * (1 - p.get()));
  const headH = useTransform(() => HEAD_H * p.get());
  const headO = useTransform(p, [0.5, 1], [0, 1]);
  const chevron = useTransform(p, [0, 1], [0, 180]);
  const segX = useTransform(() => SEG_W * clamp(p.get()));
  const weekO = useTransform(p, [0.4, 0.5], [1, 0]);
  const monthO = useTransform(p, [0.5, 0.6], [0, 1]);
  const glow = useTransform(p, [0, 1], [0, 0.16]);

  const wd = ws === 1 ? WD_SHORT : [WD_SHORT[6], ...WD_SHORT.slice(0, 6)];
  const sum = (list: Day[]) => list.reduce((a, d) => ({ tasks: a.tasks + d.tasks, meetings: a.meetings + d.meetings }), { tasks: 0, meetings: 0 });
  const weekSum = sum(weeks[anchor]);
  const monthSum = sum(weeks.flat().filter((d) => d.inMonth));
  const m = fromISO(month);

  return (
    <motion.section aria-label="Календарь" className="glass g-crimson card lg cal"
      onPointerDown={() => { pan.current.moved = false; }}
      onClickCapture={(e) => { if (pan.current.moved) { e.preventDefault(); e.stopPropagation(); pan.current.moved = false; } }}
      onPanStart={onPanStart} onPan={onPan} onPanEnd={onPanEnd}>
      <motion.span aria-hidden className="cal-glow" style={{ opacity: glow }} />

      <div className="between rel" style={{ padding: '0 4px 14px' }}>
        <button className="row-flex" style={{ gap: 6 }} onClick={() => settle(open ? 0 : 1)} aria-label={open ? 'Свернуть календарь' : 'Развернуть календарь'}>
          <span className="display" style={{ fontSize: 'clamp(14px, 4.2vw, 16px)', whiteSpace: 'nowrap' }}>{MONTHS[m.getMonth()]} {m.getFullYear()}</span>
          <motion.span style={{ rotate: chevron, display: 'flex' }}><ChevronDown size={16} color="var(--text-muted)" /></motion.span>
        </button>
        <div className="cal-seg" role="group" aria-label="Вид календаря">
          <motion.span aria-hidden style={{ x: segX }} />
          <button aria-pressed={!open} style={{ color: half ? 'var(--text-muted)' : 'var(--btn-primary-ink)' }} onClick={() => settle(0)}>Неделя</button>
          <button aria-pressed={open} style={{ color: half ? 'var(--btn-primary-ink)' : 'var(--text-muted)' }} onClick={() => settle(1)}>Месяц</button>
        </div>
      </div>

      <motion.div aria-hidden className="cal-row" style={{ height: headH, opacity: headO, overflow: 'hidden' }}>
        {wd.map((w) => <span key={w} className="dim" style={{ fontSize: 12, textAlign: 'center' }}>{w}</span>)}
      </motion.div>

      <motion.div style={{ height: gridH, opacity: fade, position: 'relative', overflow: 'hidden' }}>
        <AnimatePresence initial={false} custom={dir}>
          <motion.div key={nav} custom={dir}
            variants={{
              enter: (d: number) => (reduce ? { opacity: 0 } : { x: `${d * 100}%`, opacity: 0 }),
              center: { x: 0, opacity: 1 },
              exit: (d: number) => (reduce ? { opacity: 0 } : { x: `${d * -100}%`, opacity: 0 }),
            }}
            initial="enter" animate="center" exit="exit" transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
            style={{ position: 'absolute', inset: 0 }}>
            <motion.div style={{ y: gridY }}>
              {weeks.map((days, i) => (
                <Week key={i} index={i} anchor={anchor} days={days} p={p} open={open} sel={sel} today={today} pill={`cal-sel-${nav}`} onPick={pick} />
              ))}
            </motion.div>
          </motion.div>
        </AnimatePresence>
      </motion.div>

      <div className="between rel" style={{ padding: '12px 4px 0', fontSize: 11 }}>
        <div className="row-flex muted" style={{ gap: 14 }}>
          <span className="row-flex" style={{ gap: 5 }}><Dot color="var(--crimson-soft)" square />Задачи</span>
          <span className="row-flex" style={{ gap: 5 }}><Dot color="var(--blue)" />Встречи</span>
        </div>
        <span className="muted" style={{ display: 'grid', justifyItems: 'end' }}>
          <motion.span style={{ gridArea: '1 / 1', opacity: weekO }} aria-hidden={half}><Total label="Неделя" {...weekSum} /></motion.span>
          <motion.span style={{ gridArea: '1 / 1', opacity: monthO }} aria-hidden={!half}><Total label={MONTHS[m.getMonth()]} {...monthSum} /></motion.span>
        </span>
      </div>

      <button className="cal-handle" aria-label={open ? 'Свернуть календарь' : 'Развернуть календарь'} aria-expanded={open} onClick={() => settle(open ? 0 : 1)}>
        <span className={dragging ? 'on' : ''} />
      </button>
    </motion.section>
  );
}

function Total({ label, tasks, meetings }: { label: string; tasks: number; meetings: number }) {
  return <>{label}: <Roll n={tasks} /> {plural(tasks, ['задача', 'задачи', 'задач'])} · <Roll n={meetings} /> {plural(meetings, ['встреча', 'встречи', 'встреч'])}</>;
}

/** прокрутка цифр */
function Roll({ n }: { n: number }) {
  return (
    <span style={{ display: 'inline-block', position: 'relative', overflow: 'hidden', verticalAlign: 'bottom' }}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span key={n} style={{ display: 'inline-block' }} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '-100%', opacity: 0 }} transition={{ duration: 0.25 }}>{n}</motion.span>
      </AnimatePresence>
    </span>
  );
}

function Week({ index, anchor, days, p, open, sel, today, pill, onPick }: {
  index: number; anchor: number; days: Day[]; p: MotionValue<number>; open: boolean; sel: string; today: string; pill: string; onPick: (d: string) => void;
}) {
  const isAnchor = index === anchor;
  const dist = Math.abs(index - anchor);
  const shown = () => (isAnchor ? 1 : clamp((p.get() - (dist - 1) * 0.06) / 0.6));
  const top = useTransform(() => index * STEP + (index > anchor ? (WEEK_H - CELL_H) * (1 - p.get()) : 0));
  const height = useTransform(() => { const v = p.get(); return isAnchor ? lerp(WEEK_H, CELL_H, v) : CELL_H; });
  const opacity = useTransform(shown);
  const scale = useTransform(() => lerp(0.96, 1, shown()));
  return (
    <motion.div className="cal-row" style={{ position: 'absolute', left: 0, right: 0, y: top, height, opacity, scale, pointerEvents: open || isAnchor ? 'auto' : 'none' }}
      aria-hidden={!open && !isAnchor}>
      {days.map((d) => <Cell key={d.date} d={d} p={p} anchor={isAnchor} focusable={open || isAnchor} active={d.date === sel} today={d.date === today} pill={pill} onPick={onPick} />)}
    </motion.div>
  );
}

function Cell({ d, p, anchor, focusable, active, today, pill, onPick }: {
  d: Day; p: MotionValue<number>; anchor: boolean; focusable: boolean; active: boolean; today: boolean; pill: string; onPick: (d: string) => void;
}) {
  // вне якорной недели ячейка всегда в «месячном» виде
  const q = () => { const v = p.get(); return anchor ? v : 1; };
  const both = d.tasks > 0 && d.meetings > 0;
  const radius = useTransform(() => lerp(16, 14, q()));
  const fill = useTransform(() => clamp((q() - 0.4) / 0.6));
  const wdH = useTransform(() => 18 * (1 - clamp(q() * 2)));
  const wdO = useTransform(() => 1 - clamp(q() * 2));
  const cntH = useTransform(() => lerp(34, 13, q()));
  const taskX = useTransform(() => (both ? -8 * q() : 0));
  const meetX = useTransform(() => (both ? 8 * q() : 0));
  const meetY = useTransform(() => (both ? 18 * (1 - q()) : 0));
  const dotW = useTransform(() => 9 * (1 - q()));
  const dotO = useTransform(() => clamp(1 - q() * 2.5));
  const dim = useTransform(() => (d.inMonth ? 1 : lerp(1, 0.4, q())));
  const mark = (color: string, square?: boolean) => (
    <motion.i style={{ width: dotW, opacity: dotO, overflow: 'hidden', display: 'flex' }}><Dot color={color} square={square} size={6} /></motion.i>
  );
  const red = active ? 'color-mix(in srgb, var(--accent) 75%, #000)' : 'var(--crimson-soft)';
  const blue = active ? 'color-mix(in srgb, var(--blue) 65%, #000)' : 'var(--blue)';
  return (
    <motion.button type="button" className="cal-cell" style={{ opacity: dim, color: active ? '#0B0B0E' : 'var(--text)' }} tabIndex={focusable ? 0 : -1}
      aria-pressed={active} onClick={() => onPick(d.date)}
      aria-label={`${fmtWdDay(d.date)}: ${d.tasks} ${plural(d.tasks, ['задача', 'задачи', 'задач'])}, ${d.meetings} ${plural(d.meetings, ['встреча', 'встречи', 'встреч'])}${d.overloaded ? ', день перегружен' : ''}`}>
      <motion.span aria-hidden className="cal-bg" style={{ background: FILL[loadLevel(d.load)], opacity: fill, borderRadius: radius }} />
      {active && <motion.span layoutId={pill} aria-hidden className="cal-bg cal-pill" style={{ borderRadius: radius }} />}
      {anchor && <motion.span className="cal-wd" style={{ height: wdH, opacity: wdO, color: active ? '#55555F' : 'var(--text-muted)' }}>{WD_SHORT[weekdayMon(d.date)]}</motion.span>}
      <span className="display num rel" style={{ fontSize: 17, lineHeight: 1 }}>{fromISO(d.date).getDate()}</span>
      <motion.span className="cal-counts" style={{ height: cntH }}>
        {d.tasks > 0 && <motion.span style={{ x: taskX, color: red }}>{mark(red, true)}{d.tasks}</motion.span>}
        {d.meetings > 0 && <motion.span style={{ x: meetX, y: meetY, color: blue }}>{mark(blue)}{d.meetings}</motion.span>}
      </motion.span>
      {d.overloaded && <motion.span aria-hidden className="cal-over" style={{ opacity: fill }} />}
      {today && !active && <span aria-hidden className="cal-today" />}
    </motion.button>
  );
}
