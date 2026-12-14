import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Check, Timer, Flame, Zap, ArrowRight, Play, Pause, Search, Sparkles, ChevronLeft, ChevronRight, CalendarClock } from 'lucide-react';
import { useStore, liveItems, itemsForDate, isOpen, streakOf } from '../store/store';
import { useUI } from '../store/ui';
import { todayISO, fmtWdDay, greeting, MONTHS, addDays, fromISO, WD_SHORT, fmtHoursClock, fmtClock, nowHM, hmToMin, weekdayMon, plural, fmtDayMonth } from '../core/dates';
import { focusElapsedMs, dayLoad, peakHours, difficultyHint, rescheduleAdvice } from '../core/logic';
import { streakMultiplier } from '../core/xp';
import { xpBadge } from '../core/xp';
import { useIsWide, useNow } from '../lib/hooks';
import { Avatar, Empty, ProgressBar, NumUnit, Dot } from '../ui/kit';
import { ItemRow } from '../ui/ItemRow';
import { focusMinForDate, xpToday, activeFocusItem, weekDonePct, profileNumbers } from '../store/selectors';
import { MonthGrid } from './Calendar';
import { WeekMonthCalendar } from '../ui/WeekMonthCalendar';
import { BreakCard } from '../ui/BreakCard';
import { SmartHeader } from '../ui/SmartHeader';
import { seedDemo } from '../store/demo';
import { quietly } from '../lib/sound';

type Filter = 'all' | 'task' | 'meeting' | 'reminder';

export function HomeScreen() {
  const wide = useIsWide();
  return wide ? <DesktopHome /> : <MobileHome />;
}

/* ================= Телефон ================= */
function MobileHome() {
  const s = useStore();
  const unread = s.notifications.filter((n) => !n.readAt).length;
  const today = todayISO();
  const [sel, setSel] = useState(today);
  return (
    <div className="screen">
      <SmartHeader><header className="between" style={{ padding: '8px 20px 16px' }}>
        <div className="col" style={{ gap: 4 }}>
          <span className="muted" style={{ fontSize: 13, fontWeight: 500 }}>{fmtWdDay(today)}</span>
          <h1 className="screen-title">{greeting()}</h1>
        </div>
        <div className="row-flex" style={{ gap: 10 }}>
          <Link to="/inbox" className="icon-btn" aria-label={unread ? `Уведомления, ${unread} новых` : 'Уведомления'}>
            <Bell size={20} strokeWidth={1.8} />{unread > 0 && <span className="dot" />}
          </Link>
          <Link to="/profile" aria-label="Профиль и настройки"><Avatar /></Link>
        </div>
      </header></SmartHeader>
      <WeekMonthCalendar sel={sel} onSel={setSel} />
      <BreakCard />
      <Summary2x2 />
      <FocusCard />
      <DayPlan date={sel} />
    </div>
  );
}

function Summary2x2() {
  const s = useStore();
  useNow(30000);
  const today = todayISO();
  const items = itemsForDate(s.items, today);
  const done = items.filter((i) => i.status === 'done').length;
  const total = items.length;
  const focusMin = focusMinForDate(s.items, today);
  const st = streakOf(s);
  const { lv } = profileNumbers(s);
  const xpT = xpToday(s);
  // мини-график фокуса: последние 7 дней
  const week = Array.from({ length: 7 }, (_, k) => focusMinForDate(s.items, addDays(today, k - 6)));
  const wmax = Math.max(1, ...week);
  const weekDays = Array.from({ length: 7 }, (_, k) => addDays(today, k - 6));
  const dd = new Set(liveItems(s).filter((i) => i.status === 'done' && i.kind === 'task' && i.doneAt).map((i) => new Date(i.doneAt!).toDateString()));
  const segs = Math.max(total, 1);
  return (
    <section aria-label="Сводка дня" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 10, padding: '16px 16px 0' }}>
      <div className="glass g-ink card" style={{ height: 132, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span className="row-flex muted" style={{ gap: 6, fontSize: 12, fontWeight: 500 }}><Check size={14} color="var(--crimson-soft)" strokeWidth={2.4} />Выполнено</span>
        <NumUnit n={<>{done}<span style={{ color: 'var(--text-disabled)' }}>/{total}</span></>} />
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(segs, 12)}, minmax(0,1fr))`, gap: 3, marginTop: 'auto' }}>
          {Array.from({ length: Math.min(segs, 12) }, (_, i) => <span key={i} style={{ height: 6, borderRadius: 3, background: i < Math.round((done / segs) * Math.min(segs, 12)) ? 'var(--crimson-soft)' : 'var(--track)' }} />)}
        </div>
      </div>
      <div className="glass g-blue card" style={{ height: 132, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span className="row-flex muted" style={{ gap: 6, fontSize: 12, fontWeight: 500 }}><Timer size={14} color="var(--blue)" />Фокус</span>
        <NumUnit n={fmtHoursClock(focusMin)} unit="ч" />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 4, alignItems: 'end', height: 26, marginTop: 'auto' }}>
          {week.map((v, i) => <span key={i} title={`${v} мин`} style={{ height: `${Math.max(14, (v / wmax) * 100)}%`, borderRadius: 3, background: i === 6 ? 'var(--blue)' : 'rgba(110,160,255,.25)' }} />)}
        </div>
      </div>
      <div className="glass g-amber card" style={{ height: 132, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span className="row-flex muted" style={{ gap: 6, fontSize: 12, fontWeight: 500 }}><Flame size={14} color="var(--orange)" />Серия</span>
        <NumUnit n={st.days} unit={plural(st.days, ['день', 'дня', 'дней'])} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 3, marginTop: 'auto' }}>
          {weekDays.map((d) => <span key={d} style={{ height: 6, borderRadius: 3, background: dd.has(fromISO(d).toDateString()) ? 'var(--orange)' : 'var(--track)' }} />)}
        </div>
      </div>
      <Link to="/achievements" className="glass g-violet card" style={{ height: 132, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span className="between" style={{ fontSize: 12, fontWeight: 500 }}>
          <span className="row-flex muted" style={{ gap: 6 }}><Zap size={14} color="var(--amber)" />{lv.rankLabel}</span>
          {xpT > 0 && <span className="num" style={{ color: 'var(--amber)', fontWeight: 700 }}>+{xpT}</span>}
        </span>
        <NumUnit n={lv.level} unit={<span style={{ fontSize: 13 }}>Lv</span>} />
        <div style={{ marginTop: 'auto' }}>
          <ProgressBar pct={lv.pct} color="var(--amber)" height={5} />
          <div className="dim num" style={{ fontSize: 10, marginTop: 5 }}>{lv.into} / {lv.need} XP</div>
        </div>
      </Link>
    </section>
  );
}

/** Карточка «В фокусе»: целиком кликабельна, стрелка → экран фокуса. */
export function FocusCard({ desktop }: { desktop?: boolean }) {
  const s = useStore();
  const nav = useNavigate();
  const now = useNow(1000);
  const today = todayISO();
  const active = activeFocusItem(s);
  const next = active ?? itemsForDate(s.items, today).find((i) => i.kind === 'task' && isOpen(i));
  if (!next) return null;
  const f = next.focus;
  const elapsedSec = focusElapsedMs(f, now) / 1000;
  const plan = next.timerMode === 'timer' && next.durationMin ? (next.durationMin + (f?.addedMin ?? 0)) * 60 : null;
  let big = '', small = '', pct = 0;
  if (!active) { big = next.durationMin && next.timerMode === 'timer' ? fmtClock(next.durationMin * 60) : '00:00'; small = next.timerMode === 'until' && next.deadline ? `до ${next.deadline}` : ''; }
  else if (plan) {
    const left = plan - elapsedSec;
    big = left >= 0 ? fmtClock(elapsedSec) : '+' + fmtClock(-left);
    small = '/' + fmtClock(plan);
    pct = Math.min(1, elapsedSec / plan);
  } else if (next.timerMode === 'until' && next.deadline) {
    const dl = (hmToMin(next.deadline) + (f?.deadlineShiftMin ?? 0)) * 60;
    const nowSec = hmToMin(nowHM()) * 60 + new Date().getSeconds();
    big = fmtClock(Math.abs(dl - nowSec)); small = dl >= nowSec ? `до ${next.deadline}` : 'просрочено';
    pct = 0.5;
  } else { big = fmtClock(elapsedSec); small = 'секундомер'; pct = (elapsedSec % 1500) / 1500; }
  const label = active ? (active.focus?.running ? 'В фокусе' : 'На паузе') : 'Следующая';
  return (
    <section className="g-hot card lg" role="link" tabIndex={0} aria-label={`${label}: ${next.title}. Открыть фокус`}
      onClick={() => nav(`/focus/${next.id}`)} onKeyDown={(e) => e.key === 'Enter' && nav(`/focus/${next.id}`)}
      style={{ margin: desktop ? 0 : '16px 16px 0', padding: 18, cursor: 'pointer' }}>
      <div className="between" style={{ fontSize: 12, fontWeight: 700 }}>
        <span className="row-flex" style={{ gap: 6 }}>{active?.focus?.running && <span style={{ width: 7, height: 7, borderRadius: 4, background: 'var(--accent-ink)', animation: 'pulse 1.6s infinite' }} />}{label}{next.difficulty ? ` · сложность ${next.difficulty}` : ''}</span>
        <span style={{ background: 'rgba(26,4,8,.14)', padding: '4px 10px', borderRadius: 10 }}>+{xpBadge(next)} XP</span>
      </div>
      <div className="ellipsis" style={{ fontSize: 18, fontWeight: 700, margin: '12px 0 10px', letterSpacing: '-0.01em' }}>{next.title}</div>
      <div className="between">
        <span className="display num" style={{ fontSize: desktop ? 44 : 40, letterSpacing: '-0.04em', lineHeight: 1 }}>{big}<span style={{ fontSize: 15, opacity: .6, marginLeft: 4, letterSpacing: 0 }}>{small}</span></span>
        {desktop && active ? (
          <span className="row-flex" style={{ gap: 8 }}>
            <button className="icon-btn" aria-label={active.focus?.running ? 'Пауза' : 'Продолжить'} style={{ background: 'var(--accent-ink)', color: 'var(--accent)', border: 0 }}
              onClick={(e) => { e.stopPropagation(); void (active.focus?.running ? s.pauseFocus(active.id) : s.resumeFocus(active.id)); }}>
              {active.focus?.running ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
            </button>
            <button className="btn btn-sm" style={{ background: 'var(--accent-ink)', color: '#F5F5F7', height: 44 }} onClick={(e) => { e.stopPropagation(); nav(`/focus/${active.id}?done=1`); }}>Готово</button>
          </span>
        ) : (
          <span style={{ width: 44, height: 44, borderRadius: 22, background: 'var(--accent-ink)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }} aria-hidden>
            {active ? <ArrowRight size={20} /> : <Play size={18} fill="currentColor" />}
          </span>
        )}
      </div>
      <div style={{ height: 6, borderRadius: 3, background: 'rgba(26,4,8,.2)', marginTop: 14, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct * 100}%`, background: 'var(--accent-ink)', borderRadius: 3, transition: 'width 1s linear' }} />
      </div>
    </section>
  );
}

export function DayPlan({ date, desktop }: { date: string; desktop?: boolean }) {
  const s = useStore();
  const openSheet = useUI((x) => x.openSheet);
  const [filter, setFilter] = useState<Filter>('all');
  const today = todayISO();
  const all = itemsForDate(s.items, date);
  const list = filter === 'all' ? all : all.filter((i) => i.kind === filter);
  const left = all.filter(isOpen).length;
  const advice = useMemo(() => rescheduleAdvice(liveItems(s), date), [s, date]);
  const hasAny = liveItems(s).length > 0;
  const title = date === today ? 'План на сегодня' : date === addDays(today, 1) ? 'План на завтра' : `План на ${fmtDayMonth(date)}`;
  return (
    <section style={{ padding: desktop ? 0 : '24px 16px 0' }} aria-label={title}>
      <div className="between" style={{ marginBottom: 12 }}>
        <h2 className="section-title" style={{ fontSize: desktop ? 16 : 17 }}>{title}</h2>
        <span className="muted" style={{ fontSize: 12 }}>{desktop ? (all.length ? `осталось ${left}` : '') : `осталось ${left}`}</span>
      </div>
      {!desktop && (
        <div className="chips scroll" style={{ marginBottom: 12 }} role="group" aria-label="Фильтр">
          {([['all', 'Все'], ['task', 'Задачи'], ['meeting', 'Встречи'], ['reminder', 'Напоминания']] as [Filter, string][]).map(([v, l]) => (
            <button key={v} className="chip pill" aria-pressed={filter === v} onClick={() => setFilter(v)}>{l}</button>
          ))}
        </div>
      )}
      {advice && (
        <div className="glass g-amber card row" style={{ marginBottom: 10, display: 'flex', gap: 12, alignItems: 'center', padding: 14 }}>
          <CalendarClock size={20} color="var(--amber)" style={{ flex: 'none' }} />
          <div className="grow" style={{ fontSize: 13 }}>
            День перегружен. Перенести {advice.items.length} {plural(advice.items.length, ['лёгкую задачу', 'лёгкие задачи', 'лёгких задач'])} на {WD_SHORT[weekdayMon(advice.to)].toLowerCase()}, {fmtDayMonth(advice.to)}?
          </div>
          <button className="btn btn-xs btn-primary" onClick={async () => { for (const i of advice.items) await s.moveItem(i.id, advice.to); }}>Перенести</button>
        </div>
      )}
      {list.length ? (
        <div className="list">{list.map((i) => <ItemRow key={i.id} item={i} />)}</div>
      ) : (
        <div className="glass g-ink card lg">
          <Empty
            title={hasAny ? (filter === 'all' ? 'На этот день пусто' : 'Здесь пока ничего') : 'Начнём с первой задачи'}
            text={hasAny ? 'Свободный день — или время добавить одно важное дело.' : 'Добавь задачу, встречу или напоминание. Всё хранится на этом устройстве, вход не нужен.'}
            action={
              <div className="col" style={{ gap: 8, alignItems: 'center', marginTop: 6 }}>
                <button className="btn btn-primary btn-sm" onClick={() => openSheet({ type: 'new', kind: filter === 'all' ? 'task' : filter, date })}>Добавить</button>
                {import.meta.env.DEV && !hasAny && <button className="btn-text" onClick={() => void quietly(seedDemo)}><Sparkles size={14} style={{ verticalAlign: -2, marginRight: 6 }} />Заполнить примером</button>}
              </div>
            }
          />
        </div>
      )}
    </section>
  );
}

/* ================= ПК ================= */
function DesktopHome() {
  const s = useStore();
  const today = todayISO();
  const [sel, setSel] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 8) + '01');
  const [q, setQ] = useState('');
  const nav = useNavigate();
  const openSheet = useUI((x) => x.openSheet);
  const unread = s.notifications.filter((n) => !n.readAt).length;
  const items = itemsForDate(s.items, today);
  const done = items.filter((i) => i.status === 'done').length;
  const focusMin = focusMinForDate(s.items, today);
  const st = streakOf(s);
  const peak = peakHours(liveItems(s)).peak;
  const mult = streakMultiplier(st.days);
  const nextMult = st.days < 7 ? [7, 1.1] : st.days < 30 ? [30, 1.25] : st.days < 100 ? [100, 1.5] : st.days < 365 ? [365, 2] : null;
  const weekPct = weekDonePct(s, today);
  const results = q.trim() ? liveItems(s).filter((i) => i.title.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 6) : [];

  return (
    <div className="screen wide">
      <header className="between" style={{ marginBottom: 22, alignItems: 'flex-end' }}>
        <div>
          <div className="muted" style={{ fontSize: 13 }}>{fmtWdDay(today)}</div>
          <h1 className="display" style={{ fontSize: 28, margin: '4px 0 0' }}>{greeting()}{items.length ? `, ${done} из ${items.length} уже готово` : ''}</h1>
        </div>
        <div className="row-flex" style={{ gap: 12 }}>
          <div className="rel">
            <label className="row-flex glass g-ink" style={{ gap: 10, height: 46, padding: '0 14px', borderRadius: 16, width: 310 }}>
              <Search size={17} color="var(--text-dim)" />
              <input className="bare" placeholder="Найти или создать…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Поиск"
                onKeyDown={(e) => { if (e.key === 'Enter' && q.trim()) { if (results[0]) nav(`/task/${results[0].id}`); else openSheet({ type: 'new', kind: 'task', title: q.trim() }); } }} />
              <span className="badge" style={{ background: 'var(--hover)', color: 'var(--text-dim)', border: '1px solid var(--line)' }}>N</span>
            </label>
            {q.trim() && (
              <div className="glass g-ink" style={{ position: 'absolute', top: 52, left: 0, right: 0, borderRadius: 18, padding: 6, zIndex: 30 }}>
                {results.map((r) => <button key={r.id} className="settings-row" style={{ minHeight: 44, borderRadius: 12 }} onClick={() => { setQ(''); nav(`/task/${r.id}`); }}><span className="ellipsis">{r.title}</span><span className="val">{r.date ? fmtDayMonth(r.date) : 'бэклог'}</span></button>)}
                <button className="settings-row" style={{ minHeight: 44, borderRadius: 12, color: 'var(--crimson-soft)' }} onClick={() => { const t = q; setQ(''); openSheet({ type: 'new', kind: 'task', title: t }); }}>+ Создать «{q.trim()}»</button>
              </div>
            )}
          </div>
          <Link to="/inbox" className="icon-btn" style={{ width: 46, height: 46, borderRadius: 16 }} aria-label="Уведомления"><Bell size={19} />{unread > 0 && <span className="dot" />}</Link>
          <Link to="/profile" aria-label="Профиль"><Avatar size={46} /></Link>
        </div>
      </header>

      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gap: 16, marginBottom: 22 }}>
        <div className="glass g-ink card" style={{ minHeight: 138 }}>
          <div className="muted" style={{ fontSize: 13 }}>Выполнено сегодня</div>
          <div style={{ margin: '10px 0 18px' }}><NumUnit size={44} n={<><span style={{ color: 'var(--crimson-soft)' }}>{done}</span><span style={{ color: 'var(--text-disabled)' }}>/{items.length}</span></>} /></div>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.max(1, Math.min(items.length, 10))},1fr)`, gap: 4 }}>
            {Array.from({ length: Math.max(1, Math.min(items.length, 10)) }, (_, i) => <span key={i} style={{ height: 5, borderRadius: 3, background: i < Math.round((done / Math.max(1, items.length)) * Math.min(items.length, 10)) ? 'var(--crimson-soft)' : 'var(--track)' }} />)}
          </div>
        </div>
        <div className="glass g-blue card" style={{ minHeight: 138 }}>
          <div className="muted" style={{ fontSize: 13 }}>Фокус сегодня</div>
          <div style={{ margin: '10px 0 14px' }}><NumUnit size={44} n={fmtHoursClock(focusMin)} unit="ч" /></div>
          <div style={{ fontSize: 12 }}>{peak ? `Пик: ${peak[0]}:00–${peak[1]}:00` : 'Пиковые часы появятся после пары задач'}</div>
        </div>
        <div className="glass g-amber card" style={{ minHeight: 138 }}>
          <div className="muted" style={{ fontSize: 13 }}>Серия</div>
          <div style={{ margin: '10px 0 14px' }}><NumUnit size={44} n={st.days} unit={plural(st.days, ['день', 'дня', 'дней'])} unitColor="var(--amber)" /></div>
          <div style={{ fontSize: 12 }}>Множитель ×{mult}{nextMult ? ` · до ×${nextMult[1]} — ${(nextMult[0] as number) - st.days} ${plural((nextMult[0] as number) - st.days, ['день', 'дня', 'дней'])}` : ''}</div>
        </div>
        <div className="glass g-crimson card" style={{ minHeight: 138 }}>
          <div className="muted" style={{ fontSize: 13 }}>Неделя</div>
          <div style={{ margin: '10px 0 18px' }}><NumUnit size={44} n={Math.round(weekPct * 100)} unit="%" /></div>
          <ProgressBar pct={weekPct} height={5} />
        </div>
      </section>

      <section style={{ display: 'flex', gap: 22, alignItems: 'flex-start' }}>
        <div className="glass g-ink card lg" style={{ flex: 2, padding: 20, minWidth: 0 }}>
          <div className="between" style={{ marginBottom: 16 }}>
            <div className="row-flex" style={{ gap: 12 }}>
              <h2 className="display" style={{ fontSize: 22, margin: 0 }}>{MONTHS[fromISO(month).getMonth()]} {fromISO(month).getFullYear()}</h2>
              <button className="icon-btn sm" aria-label="Предыдущий месяц" onClick={() => setMonth(addDays(month, -1).slice(0, 8) + '01')}><ChevronLeft size={16} /></button>
              <button className="icon-btn sm" aria-label="Следующий месяц" onClick={() => setMonth(addDays(month, 32).slice(0, 8) + '01')}><ChevronRight size={16} /></button>
            </div>
            <div className="seg sm"><button aria-pressed="false" onClick={() => { setMonth(today.slice(0, 8) + '01'); setSel(today); }}>Сегодня</button><button aria-pressed="true">Месяц</button></div>
          </div>
          <MonthGrid month={month} sel={sel} onSel={(d) => setSel(d)} desktop />
        </div>
        <div style={{ flex: 1, minWidth: 320, display: 'flex', flexDirection: 'column', gap: 18 }}>
          <BreakCard desktop />
          <FocusCard desktop />
          <DayPlan date={sel} desktop />
        </div>
      </section>

      <DesktopHints />
    </div>
  );
}

function DesktopHints() {
  const s = useStore();
  const items = liveItems(s);
  const today = todayISO();
  const hints: { cls: string; color: string; kicker: string; title: string; text: string }[] = [];
  const open = items.filter((i) => i.kind === 'task' && isOpen(i));
  for (const t of open) {
    const h = difficultyHint(t, items.filter((x) => x.id !== t.id));
    if (h && (t.difficulty ?? 0) < h.suggestDifficulty) { hints.push({ cls: 'g-amber', color: 'var(--amber)', kicker: 'Подсказка сложности', title: `«${t.title}» — ставь ${h.suggestDifficulty}, а не ${t.difficulty}`, text: `Похожие задачи шли в ${h.ratio.toFixed(1).replace('.', ',')} раза дольше плана. Медиана — ${h.suggestMin} мин.` }); break; }
  }
  for (let k = 0; k < 7; k++) {
    const d = addDays(today, k);
    const l = dayLoad(items, d);
    if (l.overloaded) {
      const adv = rescheduleAdvice(items, d);
      hints.push({ cls: 'g-blue', color: 'var(--blue)', kicker: 'Расписание', title: `${k === 0 ? 'Сегодня' : fmtWdDay(d)} перегружен${k === 0 ? '' : 'о'}: ${l.tasks} задач и ${l.meetings} встреч`, text: adv ? `Перенести ${adv.items.map((i) => `«${i.title}»`).join(' и ')} на ${fmtDayMonth(adv.to)}? Там свободнее.` : 'Попробуй разнести задачи по неделе.' });
      break;
    }
  }
  const lv = levelFromXpSafe(s);
  const left = lv.need - lv.into;
  const todayOpen = itemsForDate(s.items, today).filter((i) => isOpen(i));
  const sum = todayOpen.reduce((a, i) => a + xpBadge(i), 0);
  hints.push({ cls: 'g-violet', color: 'var(--violet)', kicker: 'Награда рядом', title: `${left} XP до ${lv.level + 1} уровня`, text: sum >= left && todayOpen.length ? `Закрой ${todayOpen.slice(0, 2).map((i) => `«${i.title}»`).join(' и ')} — и новый уровень твой сегодня.` : `В плане на сегодня ещё ${sum} XP. Каждая задача приближает уровень.` });
  if (hints.length < 3) hints.unshift({ cls: 'g-amber', color: 'var(--amber)', kicker: 'Совет', title: 'Отмечай «как по ощущениям»', text: 'После каждой задачи AchieveIt учится и подсказывает реальную сложность похожих.' });
  return (
    <section style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 16, marginTop: 22 }}>
      {hints.slice(0, 3).map((h, i) => (
        <div key={i} className={`glass ${h.cls} card`} style={{ padding: 18 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: h.color }}>{h.kicker}</div>
          <div style={{ fontSize: 15, fontWeight: 700, margin: '8px 0 6px' }}>{h.title}</div>
          <div className="muted" style={{ fontSize: 13 }}>{h.text}</div>
        </div>
      ))}
    </section>
  );
}
function levelFromXpSafe(s: ReturnType<typeof useStore.getState>) { return profileNumbers(s).lv; }
