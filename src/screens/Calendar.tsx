import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus, ArrowLeft, CalendarClock } from 'lucide-react';
import { useStore, liveItems, itemsForDate } from '../store/store';
import { useUI } from '../store/ui';
import { todayISO, MONTHS, fromISO, addDays, startOfWeek, startOfMonth, addMonths, WD_SHORT, weekdayMon, fmtWdDay, plural, fmtDuration, fmtDayMonth } from '../core/dates';
import { dayLoad, loadLevel, rescheduleAdvice } from '../core/logic';
import { xpBadge } from '../core/xp';
import { KIND_COLOR, Dot } from '../ui/kit';
import { Swipe } from '../ui/Swipe';
import { SmartHeader } from '../ui/SmartHeader';

const FILL = ['transparent', 'color-mix(in srgb, var(--accent) 10%, transparent)', 'color-mix(in srgb, var(--accent) 18%, transparent)', 'color-mix(in srgb, var(--accent) 26%, transparent)', 'color-mix(in srgb, var(--accent) 36%, transparent)', 'color-mix(in srgb, var(--accent) 48%, transparent)'];

export function MonthGrid({ month, sel, onSel, desktop }: { month: string; sel: string; onSel: (d: string) => void; desktop?: boolean }) {
  const s = useStore();
  const items = liveItems(s);
  const today = todayISO();
  const ws = s.settings.weekStart;
  const first = startOfWeek(startOfMonth(month), ws);
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i));
  const lastRowNeeded = days.slice(35).some((d) => d.slice(0, 7) === month.slice(0, 7));
  const shown = lastRowNeeded ? days : days.slice(0, 35);
  const wd = ws === 1 ? WD_SHORT : [WD_SHORT[6], ...WD_SHORT.slice(0, 6)];
  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0,1fr))', gap: desktop ? 8 : 6, marginBottom: 8 }}>
        {wd.map((w) => <span key={w} style={{ fontSize: 12, color: 'var(--text-dim)', textAlign: desktop ? 'left' : 'center', paddingLeft: desktop ? 4 : 0 }}>{w}</span>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0,1fr))', gap: desktop ? 8 : 6 }}>
        {shown.map((d) => {
          const inMonth = d.slice(0, 7) === month.slice(0, 7);
          const l = dayLoad(items, d);
          const lvl = loadLevel(l.load);
          const active = d === sel;
          const isToday = d === today;
          const whiteSel = active && !desktop;
          return (
            <button key={d} onClick={() => onSel(d)} aria-pressed={active} aria-label={`${fmtWdDay(d)}: ${l.tasks} задач, ${l.meetings} встреч${l.overloaded ? ', перегруз' : ''}`}
              style={{
                position: 'relative', minHeight: desktop ? 86 : 56, borderRadius: desktop ? 14 : 14, padding: desktop ? '10px 10px' : '8px 0 6px', textAlign: desktop ? 'left' : 'center',
                display: 'flex', flexDirection: 'column', alignItems: desktop ? 'flex-start' : 'center', gap: desktop ? 6 : 3,
                background: whiteSel ? '#F5F5F7' : inMonth ? (lvl ? FILL[lvl] : 'rgba(255,255,255,.035)') : 'transparent',
                border: desktop && active ? '1.5px solid var(--crimson-soft)' : desktop && inMonth ? '1px solid rgba(255,255,255,.05)' : '1px solid transparent',
                color: whiteSel ? '#0B0B0E' : inMonth ? 'var(--text)' : 'var(--text-disabled)', opacity: inMonth ? 1 : 0.5,
                boxShadow: whiteSel ? '0 10px 24px rgba(0,0,0,.35)' : 'none',
              }}>
              <span className="display num" style={{ fontSize: desktop ? 16 : 16, lineHeight: 1, color: desktop && isToday ? 'var(--crimson-soft)' : undefined }}>{fromISO(d).getDate()}</span>
              {inMonth && (desktop ? (
                <span className="col" style={{ gap: 2, fontSize: 11 }}>
                  {l.tasks > 0 && <span className="row-flex" style={{ gap: 5, color: 'var(--crimson-soft)' }}><Dot color="currentColor" square size={6} />{l.tasks} {plural(l.tasks, ['задача', 'задачи', 'задач'])}</span>}
                  {l.meetings > 0 && <span className="row-flex" style={{ gap: 5, color: 'var(--blue)' }}><Dot color="currentColor" size={6} />{l.meetings} {plural(l.meetings, ['встреча', 'встречи', 'встреч'])}</span>}
                </span>
              ) : (l.tasks + l.meetings > 0 && (
                <span className="num" style={{ fontSize: 10, fontWeight: 700, display: 'flex', gap: 4 }}>
                  {l.tasks > 0 && <span style={{ color: whiteSel ? '#E0435A' : 'var(--crimson-soft)' }}>{l.tasks}</span>}
                  {l.meetings > 0 && <span style={{ color: whiteSel ? '#3B6FE0' : 'var(--blue)' }}>{l.meetings}</span>}
                </span>
              )))}
              {inMonth && l.overloaded && <span style={{ position: 'absolute', top: 7, right: 7, width: 6, height: 6, borderRadius: 3, background: 'var(--amber)' }} aria-hidden />}
              {!desktop && isToday && !active && <span style={{ position: 'absolute', bottom: 4, width: 4, height: 4, borderRadius: 2, background: 'var(--crimson)' }} aria-hidden />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DayPanel({ date }: { date: string }) {
  const s = useStore();
  const nav = useNavigate();
  const openSheet = useUI((x) => x.openSheet);
  const items = itemsForDate(s.items, date);
  const l = dayLoad(liveItems(s), date);
  const xp = items.filter((i) => i.status !== 'done').reduce((a, i) => a + xpBadge(i), 0);
  const adv = rescheduleAdvice(liveItems(s), date);
  const today = todayISO();
  const rel = date === today ? 'сегодня' : date === addDays(today, 1) ? 'завтра' : date === addDays(today, -1) ? 'вчера' : '';
  return (
    <section className="glass g-ink" style={{ borderRadius: '34px 34px 28px 28px', padding: '12px 20px 22px', marginTop: 18 }} aria-label={`День ${fmtWdDay(date)}`}>
      <div className="sheet-handle" style={{ marginBottom: 14 }} />
      <div className="between">
        <h2 className="display" style={{ fontSize: 19, margin: 0 }}>{fmtWdDay(date)}</h2>
        {xp > 0 && <span className="badge num" style={{ background: 'rgba(255,181,71,.14)', color: 'var(--amber)', height: 28, padding: '0 10px', fontSize: 12 }}>≈ +{xp} XP</span>}
      </div>
      <div className="muted" style={{ fontSize: 13, margin: '4px 0 16px' }}>
        {l.tasks} {plural(l.tasks, ['задача', 'задачи', 'задач'])} · {l.meetings} {plural(l.meetings, ['встреча', 'встречи', 'встреч'])}{l.reminders ? ` · ${l.reminders} напом.` : ''}{rel ? ` · ${rel}` : ''}
      </div>
      {adv && (
        <div className="glass g-amber card row" style={{ display: 'flex', gap: 12, alignItems: 'center', padding: 12, marginBottom: 14 }}>
          <CalendarClock size={18} color="var(--amber)" />
          <span className="grow" style={{ fontSize: 13 }}>Перенести {adv.items.length} {plural(adv.items.length, ['лёгкую задачу', 'лёгкие задачи', 'лёгких задач'])} на {WD_SHORT[weekdayMon(adv.to)].toLowerCase()}?</span>
          <button className="btn btn-xs btn-primary" onClick={async () => { for (const i of adv.items) await s.moveItem(i.id, adv.to); }}>Да</button>
        </div>
      )}
      {items.length ? (
        <div className="col" style={{ gap: 14 }}>
          {items.map((i) => (
            <button key={i.id} className="row-flex" style={{ gap: 14, alignItems: 'stretch', textAlign: 'left' }} onClick={() => nav(`/task/${i.id}`)}>
              <span className="num muted" style={{ width: 42, fontSize: 13, paddingTop: 2, flex: 'none' }}>{i.time ?? '—'}</span>
              <span style={{ width: 3, borderRadius: 2, background: KIND_COLOR[i.kind], flex: 'none', opacity: i.status === 'done' ? 0.4 : 1 }} />
              <span className="grow">
                <span className="ellipsis" style={{ display: 'block', fontWeight: 600, fontSize: 15, textDecoration: i.status === 'done' ? 'line-through' : 'none', color: i.status === 'done' ? 'var(--text-dim)' : 'var(--text)' }}>{i.title}</span>
                <span className="dim" style={{ fontSize: 12 }}>
                  {i.kind === 'task' ? `Задача${i.durationMin ? ' · ' + fmtDuration(i.durationMin) : ''}${i.difficulty ? ' · сложн. ' + i.difficulty : ''}` : i.kind === 'meeting' ? `Встреча${i.durationMin ? ' · ' + fmtDuration(i.durationMin) : ''}${i.meetingType ? ' · ' + i.meetingType : ''}` : `Напоминание${i.category ? ' · ' + i.category : ''}`}
                </span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="muted" style={{ fontSize: 13, padding: '8px 0' }}>Свободный день.</div>
      )}
      <button className="btn btn-ghost btn-sm btn-block" style={{ marginTop: 18 }} onClick={() => openSheet({ type: 'new', kind: 'task', date })}><Plus size={16} />Добавить на {fmtDayMonth(date)}</button>
    </section>
  );
}

export default function CalendarScreen() {
  const nav = useNavigate();
  const openSheet = useUI((x) => x.openSheet);
  const today = todayISO();
  const [month, setMonth] = useState(startOfMonth(today));
  const [sel, setSel] = useState(today);
  const [dir, setDir] = useState(0);
  const m = fromISO(month);
  const flip = (d: 1 | -1) => { setDir(d); setMonth(addMonths(month, d)); };
  return (
    <div className="screen">
      <SmartHeader><header className="between" style={{ padding: '6px 16px 18px' }}>
        <button className="icon-btn mobile-only" aria-label="Назад" onClick={() => nav(-1)}><ArrowLeft size={20} /></button>
        <div className="row-flex" style={{ gap: 8 }}>
          <button className="icon-btn sm" style={{ background: 'transparent', border: 0 }} aria-label="Предыдущий месяц" onClick={() => flip(-1)}><ChevronLeft size={18} /></button>
          <h1 className="display" style={{ fontSize: 18, margin: 0, minWidth: 160, textAlign: 'center', whiteSpace: 'nowrap' }}>{MONTHS[m.getMonth()]} {m.getFullYear()}</h1>
          <button className="icon-btn sm" style={{ background: 'transparent', border: 0 }} aria-label="Следующий месяц" onClick={() => flip(1)}><ChevronRight size={18} /></button>
        </div>
        <button className="icon-btn" style={{ background: 'var(--btn-primary-bg)', color: 'var(--btn-primary-ink)' }} aria-label="Добавить" onClick={() => openSheet({ type: 'new', kind: 'task', date: sel })}><Plus size={22} /></button>
      </header></SmartHeader>
      <div className="pad">
        <Swipe id={month} dir={dir} onSwipe={flip}>
          <MonthGrid month={month} sel={sel} onSel={(d) => { setSel(d); if (d.slice(0, 7) !== month.slice(0, 7)) { setDir(d > month ? 1 : -1); setMonth(startOfMonth(d)); } }} />
        </Swipe>
        <div className="row-flex" style={{ gap: 14, fontSize: 11, marginTop: 14, flexWrap: 'wrap' }}>
          <span className="muted"><b style={{ color: 'var(--crimson-soft)' }}>5</b> задач</span>
          <span className="muted"><b style={{ color: 'var(--blue)' }}>2</b> встречи</span>
          <span className="row-flex muted" style={{ gap: 5 }}><Dot color="var(--amber)" size={6} />перегруз</span>
          <span className="row-flex muted" style={{ gap: 4, marginLeft: 'auto' }}>заливка = нагрузка {[2, 3, 5].map((k) => <i key={k} style={{ width: 10, height: 10, borderRadius: 3, background: FILL[k] }} />)}</span>
        </div>
        <DayPanel date={sel} />
        {sel !== today && <button className="btn-text" style={{ display: 'block', margin: '8px auto' }} onClick={() => { setSel(today); setMonth(startOfMonth(today)); }}>К сегодня</button>}
      </div>
    </div>
  );
}
