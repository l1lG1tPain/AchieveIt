// Отчёты: Неделя / Спринт / Месяц / Год (screens 05, 06, 06b, 07).
import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, CheckCircle2 } from 'lucide-react';
import { useStore, liveItems } from '../store/store';
import { useUI } from '../store/ui';
import type { Item, Sprint } from '../core/types';
import { todayISO, addDays, startOfWeek, startOfMonth, addMonths, fmtShort, MONTHS_SHORT, WD_SHORT, weekdayMon, fromISO, range, diffDays, plural, fmtDuration, toISO } from '../core/dates';
import { peakHours, sprintEnd, sprintResult } from '../core/logic';
import { Segmented, Empty, Dot, ProgressBar } from '../ui/kit';
import { Heatmap, HeatLegend, PlanFactBars, HourBars, Burndown } from '../ui/charts';
import { DEFAULT_CATEGORIES } from '../store/defaults';
import { doneISO } from '../store/selectors';
import { SmartHeader } from '../ui/SmartHeader';

type Period = 'week' | 'sprint' | 'month' | 'year';

function heatLevel(v: number, max: number): number {
  if (!v) return 0;
  return Math.max(1, Math.min(5, Math.ceil((v / Math.max(1, max)) * 5)));
}

export default function ReportsScreen() {
  const s = useStore();
  const [period, setPeriod] = useState<Period>('month');
  const today = todayISO();
  const items = liveItems(s);
  const sprints = [...s.sprints].sort((a, b) => a.startDate.localeCompare(b.startDate));
  const [sprintIdx, setSprintIdx] = useState(Math.max(0, sprints.length - 1));
  const sprint: Sprint | undefined = sprints[Math.min(sprintIdx, sprints.length - 1)];

  const [from, to] = useMemo((): [string, string] => {
    if (period === 'week') { const f = startOfWeek(today, s.settings.weekStart); return [f, addDays(f, 6)]; }
    if (period === 'month') return [addDays(startOfWeek(today, 1), -7 * 18), today];
    if (period === 'year') return [addDays(startOfWeek(today, 1), -7 * 51), today];
    return sprint ? [sprint.startDate, sprintEnd(sprint)] : [today, today];
  }, [period, today, sprint, s.settings.weekStart]);

  const rangeLabel = period === 'month' ? `${fmtShort(addDays(today, -29))} — ${fmtShort(today)}` : `${fmtShort(from)} — ${fmtShort(to)}`;
  const statsFrom = period === 'month' ? addDays(today, -29) : period === 'year' ? addDays(today, -364) : from;
  const statsTo = period === 'sprint' ? to : today;
  const prevFrom = addDays(statsFrom, -(diffDays(statsFrom, statsTo) + 1));
  const prevTo = addDays(statsFrom, -1);

  const doneIn = (a: string, b: string) => items.filter((i) => i.kind === 'task' && i.status === 'done' && doneISO(i)! >= a && doneISO(i)! <= b);
  const done = doneIn(statsFrom, statsTo);
  const prevDone = doneIn(prevFrom, prevTo);
  const focusH = done.reduce((a, i) => a + (i.actualMin ?? 0), 0) / 60;
  const prevFocusH = prevDone.reduce((a, i) => a + (i.actualMin ?? 0), 0) / 60;
  const onTime = done.length ? done.filter((i) => i.movedCount === 0 && (!i.date || doneISO(i)! <= i.date)).length / done.length : 0;
  const hasData = items.some((i) => i.status === 'done');

  return (
    <div className="screen reports">
      <SmartHeader><header className="between" style={{ padding: '16px 16px 14px' }}>
        <h1 className="screen-title">Отчёты</h1>
        <span className="muted" style={{ fontSize: 13 }}>{period === 'sprint' && sprint ? `${fmtShort(from)} — ${fmtShort(to)}` : period === 'year' ? `${fmtShort(statsFrom)} — ${fmtShort(today)}` : rangeLabel}</span>
      </header></SmartHeader>
      <div className="pad">
        <Segmented value={period} onChange={setPeriod} size="lg" label="Период" options={[{ value: 'week', label: 'Неделя' }, { value: 'sprint', label: 'Спринт' }, { value: 'month', label: 'Месяц' }, { value: 'year', label: 'Год' }]} />
      </div>

      {period === 'sprint' ? (
        <SprintTab sprints={sprints} idx={sprintIdx} setIdx={setSprintIdx} items={items} />
      ) : !hasData ? (
        <div className="pad" style={{ marginTop: 16 }}>
          <div className="glass g-ink card lg"><Empty title="Пока мало данных" text="Закрой пару задач — и здесь появятся тепловая карта, план и факт, пиковые часы и подсказки." /></div>
        </div>
      ) : (
        <div className="pad col rgrid" style={{ gap: 12, marginTop: 14 }}>
          <div className="span2"><KPIs done={done.length} prev={prevDone.length} focusH={focusH} prevFocusH={prevFocusH} onTime={onTime} /></div>
          <ActivityHeat period={period} items={items} from={from} to={to} />
          <PlanFact period={period} items={items} from={from} />
        </div>
      )}
      {period !== 'sprint' && hasData && <CommonBlocks items={items} from={statsFrom} to={statsTo} unitHours={focusH} />}
    </div>
  );
}

function KPIs({ done, prev, focusH, prevFocusH, onTime, sub }: { done: number; prev: number; focusH: number; prevFocusH: number; onTime: number; sub?: [string, string, string] }) {
  const dPct = prev ? Math.round(((done - prev) / prev) * 100) : null;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 8 }}>
      <div className="glass g-crimson card" style={{ padding: 14, borderRadius: 20 }}>
        <div className="muted" style={{ fontSize: 12 }}>Выполнено</div>
        <div className="display num" style={{ fontSize: 26, margin: '6px 0 4px', color: 'var(--crimson-soft)' }}>{done}</div>
        <div className="dim" style={{ fontSize: 11 }}>{sub?.[0] ?? (dPct != null ? `${dPct >= 0 ? '+' : ''}${dPct}% к пред.` : 'первый период')}</div>
      </div>
      <div className="glass g-blue card" style={{ padding: 14, borderRadius: 20 }}>
        <div className="muted" style={{ fontSize: 12 }}>Фокус</div>
        <div className="display num" style={{ fontSize: 26, margin: '6px 0 4px', color: 'var(--blue-soft)' }}>{Math.round(focusH)}<span className="unit" style={{ fontSize: 12 }}> ч</span></div>
        <div className="dim" style={{ fontSize: 11 }}>{sub?.[1] ?? `${focusH - prevFocusH >= 0 ? '+' : ''}${Math.round(focusH - prevFocusH)} ч`}</div>
      </div>
      <div className="glass g-amber card" style={{ padding: 14, borderRadius: 20 }}>
        <div className="muted" style={{ fontSize: 12 }}>Вовремя</div>
        <div className="display num" style={{ fontSize: 26, margin: '6px 0 4px', color: 'var(--amber)' }}>{Math.round(onTime * 100)}%</div>
        <div className="dim" style={{ fontSize: 11 }}>{sub?.[2] ?? 'цель 90%'}</div>
      </div>
    </div>
  );
}

function ActivityHeat({ period, items, from, to }: { period: Period; items: Item[]; from: string; to: string }) {
  const doneByDay = new Map<string, number>();
  const doneByDayHour = new Map<string, number>();
  for (const i of items) if (i.status === 'done' && i.doneAt) {
    const d = toISO(new Date(i.doneAt));
    doneByDay.set(d, (doneByDay.get(d) ?? 0) + 1);
    const k = d + ':' + new Date(i.doneAt).getHours();
    doneByDayHour.set(k, (doneByDayHour.get(k) ?? 0) + 1);
  }
  let grid: (number | null)[][], rows: string[], cols: (string | null)[] | undefined, title: string, right: string, bottom: string;
  if (period === 'week') {
    const days = range(from, to);
    const max = Math.max(1, ...[...doneByDayHour.values()]);
    grid = days.map((d) => Array.from({ length: 15 }, (_, h) => (d > todayISO() ? null : heatLevel(doneByDayHour.get(d + ':' + (h + 8)) ?? 0, max))));
    rows = days.map((d) => WD_SHORT[weekdayMon(d)]);
    cols = Array.from({ length: 15 }, (_, h) => ((h + 8) % 3 === 2 ? String(h + 8) : null));
    title = 'Активность по часам'; right = 'дни × часы';
    bottom = `Всего за неделю: ${days.reduce((a, d) => a + (doneByDay.get(d) ?? 0), 0)}`;
  } else {
    const weeks = period === 'month' ? 19 : 52;
    const start = addDays(startOfWeek(todayISO(), 1), -7 * (weeks - 1));
    const max = Math.max(1, ...[...doneByDay.values()]);
    grid = Array.from({ length: 7 }, (_, wd) => Array.from({ length: weeks }, (_, w) => { const d = addDays(start, w * 7 + wd); return d > todayISO() ? null : heatLevel(doneByDay.get(d) ?? 0, max); }));
    rows = ['П', 'В', 'С', 'Ч', 'П', 'С', 'В'];
    cols = undefined;
    title = 'Активность'; right = `${weeks} ${plural(weeks, ['неделя', 'недели', 'недель'])}`;
    // лучшая серия в окне
    let best = 0, cur = 0;
    for (const d of range(start, todayISO())) { if (doneByDay.get(d)) { cur++; best = Math.max(best, cur); } else cur = 0; }
    bottom = `Лучшая серия: ${best} ${plural(best, ['день', 'дня', 'дней'])}`;
  }
  return (
    <section className="glass g-crimson card lg">
      <div className="between" style={{ marginBottom: 12 }}><h3 className="section-title" style={{ fontSize: 16 }}>{title}</h3><span className="muted" style={{ fontSize: 12 }}>{right}</span></div>
      <Heatmap grid={grid} rowLabels={rows} colLabels={cols} cell={period === 'year' ? 9 : 14} gap={period === 'year' ? 2 : 3} />
      <div className="between" style={{ marginTop: 10, fontSize: 11 }}><span className="muted">{bottom}</span><HeatLegend /></div>
    </section>
  );
}

function PlanFact({ period, items, from }: { period: Period; items: Item[]; from: string }) {
  const tasks = items.filter((i) => i.kind === 'task');
  const today = todayISO();
  let data: { label: string; plan: number; fact: number }[];
  let title: string;
  if (period === 'week') {
    title = 'План и факт по дням';
    data = range(from, addDays(from, 6)).map((d) => ({ label: WD_SHORT[weekdayMon(d)], plan: tasks.filter((i) => i.date === d).length, fact: tasks.filter((i) => i.status === 'done' && doneISO(i) === d).length }));
  } else if (period === 'month') {
    title = 'План и факт по неделям';
    const w0 = addDays(startOfWeek(today, 1), -7 * 7);
    data = Array.from({ length: 8 }, (_, k) => {
      const a = addDays(w0, k * 7), b = addDays(a, 6);
      return { label: `${MONTHS_SHORT[fromISO(a).getMonth()][0].toUpperCase()} ${fromISO(a).getDate()}`, plan: tasks.filter((i) => i.date && i.date >= a && i.date <= b).length, fact: tasks.filter((i) => i.status === 'done' && doneISO(i)! >= a && doneISO(i)! <= b).length };
    });
  } else {
    title = 'План и факт по месяцам';
    const m0 = addMonths(startOfMonth(today), -11);
    data = Array.from({ length: 12 }, (_, k) => {
      const a = addMonths(m0, k), b = addDays(addMonths(a, 1), -1);
      return { label: MONTHS_SHORT[fromISO(a).getMonth()].slice(0, 1).toUpperCase(), plan: tasks.filter((i) => i.date && i.date >= a && i.date <= b).length, fact: tasks.filter((i) => i.status === 'done' && doneISO(i)! >= a && doneISO(i)! <= b).length };
    });
  }
  return (
    <section className="glass g-ink card lg">
      <div className="between"><h3 className="section-title" style={{ fontSize: 16 }}>{title}</h3><span className="muted" style={{ fontSize: 12 }}>задач</span></div>
      <div className="row-flex" style={{ gap: 14, fontSize: 11, margin: '8px 0 14px' }}>
        <span className="row-flex muted" style={{ gap: 5 }}><Dot color="var(--crimson-soft)" square />Выполнено</span>
        <span className="row-flex muted" style={{ gap: 5 }}><span style={{ width: 9, height: 9, border: '1.5px dashed var(--text-dim)', borderRadius: 2 }} />Запланировано</span>
      </div>
      <PlanFactBars data={data} height={140} />
    </section>
  );
}

/* ---------- общие блоки ---------- */
function CommonBlocks({ items, from, to }: { items: Item[]; from: string; to: string; unitHours: number }) {
  const done = items.filter((i) => i.status === 'done' && doneISO(i)! >= from && doneISO(i)! <= to);
  return (
    <div className="pad col rgrid" style={{ gap: 12, marginTop: 12 }}>
      <TimeSpent done={done} />
      <DifficultyReality done={done.filter((i) => i.kind === 'task')} />
      <PeakHours items={items} />
      <Insights items={items} />
      <div className="span2"><Journal done={done} /></div>
    </div>
  );
}

function TimeSpent({ done }: { done: Item[] }) {
  const bucket = new Map<string, number>();
  for (const i of done) {
    const key = i.kind === 'meeting' ? 'Встречи' : i.category ?? i.tags[0] ?? 'Без тега';
    const min = i.kind === 'meeting' ? i.durationMin ?? 30 : i.actualMin ?? i.durationMin ?? 0;
    bucket.set(key, (bucket.get(key) ?? 0) + min);
  }
  const total = [...bucket.values()].reduce((a, b) => a + b, 0);
  const palette = ['var(--crimson-soft)', '#6EA0FF', '#FFB547', '#B48CFF', '#7FD9A0', '#8E8E99', '#FF8A3D'];
  const list = [...bucket.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7).map(([k, v], i) => ({ k, v, c: k === 'Встречи' ? '#6EA0FF' : DEFAULT_CATEGORIES.find((c) => c.name === k)?.color ?? palette[i % palette.length] }));
  if (!total) return null;
  return (
    <section className="glass g-ink card lg">
      <div className="between" style={{ marginBottom: 14 }}><h3 className="section-title" style={{ fontSize: 16 }}>Куда ушло время</h3><span className="muted num" style={{ fontSize: 12 }}>{Math.round(total / 60)} ч</span></div>
      <div style={{ display: 'flex', gap: 3, height: 12, borderRadius: 6, overflow: 'hidden' }}>
        {list.map((x) => <span key={x.k} style={{ flex: x.v, background: x.c, borderRadius: 3 }} title={x.k} />)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 20, rowGap: 10, marginTop: 14, fontSize: 13 }}>
        {list.map((x) => <div key={x.k} className="between" style={{ minWidth: 0 }}><span className="row-flex" style={{ gap: 8, minWidth: 0 }}><Dot color={x.c} square size={9} /><span className="ellipsis">{x.k}</span></span><span className="muted num" style={{ whiteSpace: 'nowrap' }}>{x.v >= 60 ? `${Math.round(x.v / 60)} ч` : `${x.v} мин`}</span></div>)}
      </div>
    </section>
  );
}

function DifficultyReality({ done }: { done: Item[] }) {
  const rows = [1, 2, 3, 4, 5].map((d) => {
    const xs = done.filter((i) => i.difficulty === d && i.durationMin && i.actualMin);
    const plan = xs.length ? Math.round(xs.reduce((a, i) => a + i.durationMin!, 0) / xs.length) : 0;
    const fact = xs.length ? Math.round(xs.reduce((a, i) => a + i.actualMin!, 0) / xs.length) : 0;
    return { d, plan, fact, n: xs.length };
  });
  const max = Math.max(1, ...rows.map((r) => Math.max(r.plan, r.fact)));
  if (!rows.some((r) => r.n)) return null;
  return (
    <section className="glass g-ink card lg">
      <h3 className="section-title" style={{ fontSize: 16 }}>Сложность: оценка и реальность</h3>
      <div className="muted" style={{ fontSize: 12, margin: '4px 0 14px' }}>Среднее время на задачу, минут</div>
      <div className="col" style={{ gap: 12 }}>
        {rows.map((r) => {
          const over = r.fact > r.plan * 1.1;
          return (
            <div key={r.d} className="row-flex" style={{ gap: 10 }}>
              <span className="diff" style={{ width: 22 }} aria-label={`сложность ${r.d}`}>{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= r.d ? 'on' : ''} />)}</span>
              <div className="grow col" style={{ gap: 3 }}>
                <span style={{ height: 5, width: `${(r.plan / max) * 100}%`, background: 'rgba(160,160,171,.35)', borderRadius: 3 }} />
                <span style={{ height: 5, width: `${(r.fact / max) * 100}%`, background: over ? 'var(--amber)' : 'var(--blue)', borderRadius: 3 }} />
              </div>
              <span className="num" style={{ fontSize: 12, fontWeight: 700, width: 72, textAlign: 'right', color: r.n ? (over ? 'var(--amber)' : 'var(--blue-soft)') : 'var(--text-disabled)' }}>{r.n ? `${r.plan} → ${r.fact}` : '—'}</span>
            </div>
          );
        })}
      </div>
      <div className="row-flex" style={{ gap: 14, fontSize: 11, marginTop: 14, flexWrap: 'wrap' }}>
        <span className="row-flex muted" style={{ gap: 5 }}><Dot color="rgba(160,160,171,.5)" square />Оценка</span>
        <span className="row-flex muted" style={{ gap: 5 }}><Dot color="var(--blue)" square />Факт в норме</span>
        <span className="row-flex muted" style={{ gap: 5 }}><Dot color="var(--amber)" square />Перерасход</span>
      </div>
    </section>
  );
}

function PeakHours({ items }: { items: Item[] }) {
  const p = peakHours(items);
  return (
    <section className="glass g-blue card lg">
      <div className="between" style={{ marginBottom: 14 }}><h3 className="section-title" style={{ fontSize: 16 }}>Пиковые часы</h3><span className="num" style={{ fontSize: 12, color: 'var(--blue-soft)', fontWeight: 600 }}>{p.peak ? `${p.peak[0]}:00–${p.peak[1]}:00` : '—'}</span></div>
      <HourBars hist={p.hist} peak={p.peak} />
    </section>
  );
}

export function buildInsights(items: Item[], sprint?: { s: Sprint; r: ReturnType<typeof sprintResult> }): { title: string; text: string; cls: string }[] {
  const out: { title: string; text: string; cls: string }[] = [];
  const done = items.filter((i) => i.kind === 'task' && i.status === 'done' && i.durationMin && i.actualMin);
  // теги с перерасходом
  const byTag = new Map<string, Item[]>();
  for (const i of done) for (const t of i.tags) byTag.set(t, [...(byTag.get(t) ?? []), i]);
  let worst: { t: string; ratio: number; n: number; d: number; med: number } | null = null;
  for (const [t, xs] of byTag) {
    if (xs.length < 3) continue;
    const ratio = xs.reduce((a, i) => a + i.actualMin! / i.durationMin!, 0) / xs.length;
    if (ratio > 1.2 && (!worst || ratio > worst.ratio)) worst = { t, ratio, n: xs.length, d: Math.round(xs.reduce((a, i) => a + (i.difficulty ?? 3), 0) / xs.length), med: Math.round(xs.map((i) => i.actualMin!).sort((a, b) => a - b)[xs.length >> 1] / 5) * 5 };
  }
  if (sprint && !sprint.r.reachedGoal && sprint.r.daysLeft > 0 && !sprint.s.finishedAt) {
    const need = Math.ceil((sprint.s.goalPct / 100) * sprint.r.total) - sprint.r.done;
    if (need > 0) out.push({ cls: 'g-amber', title: `Чтобы взять +${sprint.r.bonus} XP`, text: `Нужно закрывать ~${(need / Math.max(1, sprint.r.daysLeft)).toFixed(1).replace('.', ',')} задачи в день до конца спринта. Добавь одну лёгкую задачу через день.` });
  }
  if (worst) out.push({ cls: 'g-amber', title: `«${worst.t}» — это ${['', 'единица', 'двойка', 'тройка', 'четвёрка', 'пятёрка'][Math.min(5, worst.d + 1)]}`, text: `Ставишь сложность ${worst.d}, а тратишь в ${worst.ratio.toFixed(1).replace('.', ',')} раза больше. Для похожих задач предложу сложность ${Math.min(5, worst.d + 1)} и ${worst.med} минут.` });
  // перерывы
  const breaks = items.length ? done.filter((i) => i.felt === 'easier').length : 0;
  const harder = done.filter((i) => i.felt === 'harder').length;
  if (harder >= 3) out.push({ cls: 'g-blue', title: 'Сложнее, чем казалось', text: `${harder} ${plural(harder, ['задача оказалась', 'задачи оказались', 'задач оказались'])} сложнее ожидания. Подсказки сложности уже учитывают это.` });
  else if (breaks >= 3) out.push({ cls: 'g-blue', title: 'Ты недооцениваешь себя', text: `${breaks} задач прошли легче, чем ждал. Можно смелее брать сложные утром.` });
  // лучший день недели
  const byWd = new Array(7).fill(0);
  for (const i of items) if (i.status === 'done' && i.doneAt) byWd[(new Date(i.doneAt).getDay() + 6) % 7]++;
  const bestWd = byWd.indexOf(Math.max(...byWd));
  if (Math.max(...byWd) >= 5) out.push({ cls: 'g-violet', title: `${['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'][bestWd]} — твой день`, text: 'В этот день ты закрываешь больше всего задач. Ставь на него самое важное.' });
  const pk = peakHours(items).peak;
  if (pk) out.push({ cls: 'g-blue', title: 'Пиковые часы', text: `Сложные задачи ты чаще закрываешь с ${pk[0]}:00 до ${pk[1]}:00. Держи это окно свободным от встреч.` });
  if (!out.length) out.push({ cls: 'g-violet', title: 'Данных пока мало', text: 'Закрой ещё несколько задач с таймером — и я начну замечать закономерности.' });
  return out.slice(0, 2);
}

function Insights({ items, sprint }: { items: Item[]; sprint?: { s: Sprint; r: ReturnType<typeof sprintResult> } }) {
  const ins = buildInsights(items, sprint);
  return (
    <section>
      <h3 className="section-title" style={{ fontSize: 18, margin: '10px 0 12px' }}>AchieveIt <span className="muted" style={{ fontWeight: 500 }}>заметил</span></h3>
      <div className="col" style={{ gap: 10 }}>
        {ins.map((x, i) => (
          <div key={i} className={`glass ${x.cls} card`}><div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>{x.title}</div><div className="muted" style={{ fontSize: 13 }}>{x.text}</div></div>
        ))}
      </div>
    </section>
  );
}

function Journal({ done }: { done: Item[] }) {
  const notes = done.filter((i) => i.note || i.proof).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0)).slice(0, 3);
  if (!notes.length) return null;
  return (
    <section>
      <div className="between" style={{ margin: '10px 0 12px' }}><h3 className="section-title" style={{ fontSize: 18 }}>Журнал результатов</h3><span className="muted" style={{ fontSize: 12 }}>{notes.length} из {done.filter((i) => i.note || i.proof).length}</span></div>
      <div className="col" style={{ gap: 10 }}>
        {notes.map((i) => (
          <div key={i.id} className="glass g-ink card">
            <div className="between" style={{ fontSize: 12 }}><span className="muted">{i.doneAt ? `${new Date(i.doneAt).toLocaleDateString('ru', { day: 'numeric', month: 'short' })}, ${new Date(i.doneAt).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })}` : ''}{i.actualMin ? ` · ${fmtDuration(i.actualMin)}` : ''}</span><span className="num" style={{ color: 'var(--amber)', fontWeight: 700 }}>+{i.xpAwarded} XP</span></div>
            <div style={{ fontWeight: 700, fontSize: 15, margin: '6px 0 4px' }}>{i.title}</div>
            {i.note && <div className="muted" style={{ fontSize: 13 }}>{i.note}</div>}
            {i.proof && <div className="row-flex" style={{ gap: 6, fontSize: 12, color: 'var(--mint)', marginTop: 8 }}><CheckCircle2 size={14} />Результат: {i.proof}</div>}
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------- Спринт ---------- */
function SprintTab({ sprints, idx, setIdx, items }: { sprints: Sprint[]; idx: number; setIdx: (n: number) => void; items: Item[] }) {
  const openSheet = useUI((x) => x.openSheet);
  const today = todayISO();
  if (!sprints.length) {
    return (
      <div className="pad" style={{ marginTop: 16 }}>
        <div className="glass g-blue card lg">
          <Empty title="Спринтов пока нет" text="Спринт — необязательная рамка на 2–4 недели с целью и бонусом до +800 XP." action={<button className="btn btn-primary btn-sm" onClick={() => openSheet({ type: 'sprint' })}><Plus size={16} />Новый спринт</button>} />
        </div>
      </div>
    );
  }
  const sp = sprints[Math.min(idx, sprints.length - 1)];
  const r = sprintResult(sp, items, today);
  const end = sprintEnd(sp);
  const active = !sp.finishedAt && today <= end && today >= sp.startDate;
  const future = sp.startDate > today;
  const pct = sp.finishedAt ? sp.resultPct ?? r.pct : r.pct;
  const sprintItems = items.filter((i) => sp.itemIds.includes(i.id) && i.kind === 'task');
  // сгорание: оставшиеся задачи на конец каждого дня
  const days = sp.lengthWeeks * 7;
  const todayIdx = Math.min(days - 1, diffDays(sp.startDate, sp.finishedAt ? end : today));
  const remaining = Array.from({ length: days }, (_, k) => {
    const d = addDays(sp.startDate, k);
    return sprintItems.length - sprintItems.filter((i) => i.status === 'done' && doneISO(i)! <= d).length;
  });
  const done = sprintItems.filter((i) => i.status === 'done');
  const focusH = done.reduce((a, i) => a + (i.actualMin ?? 0), 0) / 60;
  const onTime = done.length ? done.filter((i) => i.movedCount === 0).length / done.length : 0;
  const heat = Array.from({ length: 7 }, (_, wd) => Array.from({ length: sp.lengthWeeks }, (_, w) => {
    const d = addDays(startOfWeek(sp.startDate, 1), w * 7 + wd);
    if (d < sp.startDate || d > end || d > today) return null;
    const n = sprintItems.filter((i) => doneISO(i) === d).length;
    return heatLevel(n, 4);
  }));
  return (
    <div className="pad col rgrid" style={{ gap: 12, marginTop: 14 }}>
      <section className="glass g-blue card lg span2" style={{ padding: 18 }}>
        <div className="between">
          <button className="icon-btn sm" aria-label="Предыдущий спринт" disabled={idx <= 0} onClick={() => setIdx(idx - 1)}><ChevronLeft size={17} /></button>
          <div style={{ textAlign: 'center' }}>
            <div className="display" style={{ fontSize: 17 }}>{sp.name}</div>
            <div className="muted" style={{ fontSize: 12 }}>{fmtShort(sp.startDate)} — {fmtShort(end)} · {sp.lengthWeeks} недели</div>
            <div className="row-flex" style={{ gap: 4, justifyContent: 'center', marginTop: 6 }}>{sprints.map((_, i) => <i key={i} style={{ width: i === idx ? 14 : 5, height: 5, borderRadius: 3, background: i === idx ? 'var(--blue)' : 'rgba(255,255,255,.2)' }} />)}</div>
          </div>
          <button className="icon-btn sm" aria-label="Следующий спринт" disabled={idx >= sprints.length - 1} onClick={() => setIdx(idx + 1)}><ChevronRight size={17} /></button>
        </div>
        <div className="between" style={{ marginTop: 14, alignItems: 'flex-end' }}>
          <div>
            <span className="badge" style={{ background: active ? 'var(--blue)' : sp.finishedAt && r.reachedGoal ? 'var(--mint)' : 'var(--hover)', color: active || (sp.finishedAt && r.reachedGoal) ? '#0B1020' : 'var(--text-2)' }}>
              {future ? 'впереди' : active ? `идёт · день ${r.dayNo} из ${r.days}` : sp.finishedAt ? (r.reachedGoal ? 'цель взята' : 'завершён') : 'завершён'}
            </span>
            <div className="display num" style={{ fontSize: 46, letterSpacing: '-0.04em', marginTop: 6 }}>{pct}%</div>
          </div>
          <div style={{ textAlign: 'right', fontSize: 12 }} className="muted">цель {sp.goalPct}%<br /><span style={{ color: 'var(--amber)' }}>+{r.bonus} XP при цели</span></div>
        </div>
        <div className="rel" style={{ marginTop: 10 }}>
          <ProgressBar pct={pct / 100} color="var(--blue)" height={8} />
          <span style={{ position: 'absolute', top: -3, left: `${sp.goalPct}%`, width: 2, height: 14, background: 'var(--text)', borderRadius: 1 }} aria-label={`цель ${sp.goalPct}%`} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8, marginTop: 16 }}>
          <div><div className="display num" style={{ fontSize: 20 }}>{r.done}<span className="unit" style={{ fontSize: 13 }}>/{r.total}</span></div><div className="dim" style={{ fontSize: 11 }}>выполнено</div></div>
          <div><div className="display num" style={{ fontSize: 20 }}>{r.moved}</div><div className="dim" style={{ fontSize: 11 }}>переносов</div></div>
          <div><div className="display num" style={{ fontSize: 20 }}>{sp.finishedAt ? (sp.bonusXp ?? 0) : r.daysLeft}</div><div className="dim" style={{ fontSize: 11 }}>{sp.finishedAt ? 'бонус XP' : 'дней осталось'}</div></div>
        </div>
      </section>
      <button className="btn btn-ghost btn-block span2" onClick={() => openSheet({ type: 'sprint' })}><Plus size={16} />{active ? 'Запланировать следующий спринт' : 'Новый спринт'}</button>
      <div className="span2"><KPIs done={done.length} prev={0} focusH={focusH} prevFocusH={0} onTime={onTime} sub={[`из ${r.total}`, 'за спринт', 'цель 90%']} /></div>
      <section className="glass g-crimson card lg">
        <div className="between" style={{ marginBottom: 12 }}><h3 className="section-title" style={{ fontSize: 16 }}>Дни спринта</h3><span className="muted" style={{ fontSize: 12 }}>{days} {plural(days, ['день', 'дня', 'дней'])}</span></div>
        <Heatmap grid={heat} rowLabels={['П', 'В', 'С', 'Ч', 'П', 'С', 'В']} cell={16} />
        <div className="between" style={{ marginTop: 10, fontSize: 11 }}><span className="muted">Выполнено по дням спринта</span><HeatLegend /></div>
      </section>
      <section className="glass g-ink card lg">
        <div className="between"><h3 className="section-title" style={{ fontSize: 16 }}>Сгорание задач · осталось {remaining[Math.max(0, todayIdx)] ?? 0}</h3><span className="muted" style={{ fontSize: 12 }}>задач</span></div>
        <div className="row-flex" style={{ gap: 14, fontSize: 11, margin: '8px 0 14px' }}>
          <span className="row-flex muted" style={{ gap: 5 }}><Dot color="var(--blue)" square />Осталось задач</span>
          <span className="row-flex muted" style={{ gap: 5 }}><Dot color="var(--amber)" square />Отставание</span>
          <span className="muted">--- идеальный темп</span>
        </div>
        <Burndown remaining={future ? [] : remaining} total={sprintItems.length} days={days} today={todayIdx} />
      </section>
      <TimeSpent done={done} />
      <DifficultyReality done={done} />
      <Insights items={items} sprint={{ s: sp, r }} />
      <div className="span2"><Journal done={done} /></div>
    </div>
  );
}
