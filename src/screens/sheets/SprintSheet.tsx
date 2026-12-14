// Новый спринт (screen 14).
import { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { Sheet } from '../../ui/Sheet';
import { Picker, type PickRequest } from '../../ui/pickers';
import { useStore, liveItems } from '../../store/store';
import { todayISO, addDays, startOfWeek, fmtShort, weekdayMon, WD_SHORT, fromISO, plural } from '../../core/dates';
import { dayLoad, loadLevel, sprintEnd } from '../../core/logic';
import type { Sprint } from '../../core/types';

const WINTER = ['Зимний', 'Снежный', 'Полярный'], SPRING = ['Весенний', 'Ручей', 'Оттепель'], SUMMER = ['Летний', 'Прибой', 'Зной'], AUTUMN = ['Осенний', 'Листопад', 'Туман'];
function suggestName(date: string, n: number) {
  const m = fromISO(date).getMonth();
  const list = m === 11 || m <= 1 ? WINTER : m <= 4 ? SPRING : m <= 7 ? SUMMER : AUTUMN;
  return list[n % list.length];
}

export function SprintSheet({ onClose }: { onClose: () => void }) {
  const s = useStore();
  const today = todayISO();
  const mon = addDays(startOfWeek(today, 1), 7);
  const [name, setName] = useState(suggestName(today, s.sprints.length));
  const [start, setStart] = useState(today);
  const [len, setLen] = useState<2 | 3 | 4>(3);
  const [goal, setGoal] = useState<Sprint['goalPct']>(80);
  const [req, setReq] = useState<PickRequest | null>(null);
  const end = sprintEnd({ startDate: start, lengthWeeks: len });
  const items = liveItems(s);
  const inPeriod = items.filter((i) => i.date && i.date >= start && i.date <= end && i.kind !== 'reminder').length;
  const bonus = { 2: 400, 3: 600, 4: 800 }[len];
  const active = s.sprints.find((x) => !x.finishedAt);
  const gridStart = startOfWeek(start, 1);
  const other = start !== today && start !== mon;

  return (
    <>
    <Sheet onClose={onClose} full glow="blue" label="Новый спринт"
      head={<div className="between" style={{ padding: '12px 12px 4px 8px' }}>
        <button className="btn-text" onClick={onClose} onPointerDown={(e) => e.stopPropagation()}>Отмена</button>
        <h2 className="display" style={{ fontSize: 16, margin: 0 }}>Новый спринт</h2><span style={{ width: 70 }} /></div>}
      footer={<div className="between" style={{ gap: 14 }}>
        <div className="col" style={{ flex: 'none' }}><span className="muted" style={{ fontSize: 12 }}>При цели</span><span className="display num" style={{ fontSize: 20, color: 'var(--amber)' }}>+{bonus} XP</span></div>
        <button className="btn btn-primary" style={{ flex: 1, height: 56 }} disabled={!name.trim()} onClick={async () => { await s.createSprint({ name: name.trim(), startDate: start, lengthWeeks: len, goalPct: goal }); onClose(); }}>Запустить спринт</button>
      </div>}>
      <p className="muted" style={{ fontSize: 13, margin: '4px 0 16px' }}>Спринт необязателен. Это рамка на 2–4 недели: все задачи с датой внутри неё автоматически считаются задачами спринта.</p>
      {active && <div className="glass g-amber card row" style={{ padding: 12, fontSize: 13, marginBottom: 14 }}>Сейчас идёт «{active.name}». Новый спринт завершит его досрочно — одновременно активен только один.</div>}
      <div className="glass g-ink card" style={{ padding: '12px 16px' }}>
        <label className="dim" style={{ fontSize: 12 }} htmlFor="sp-name">Название</label>
        <input id="sp-name" className="bare" value={name} onChange={(e) => setName(e.target.value)} style={{ fontSize: 19, fontWeight: 700, paddingTop: 4 }} />
      </div>
      <div className="label" style={{ marginTop: 18 }}>Начало</div>
      <div className="row-flex" style={{ gap: 8 }}>
        <button className="chip" style={{ height: 44, borderRadius: 16 }} aria-pressed={start === today} onClick={() => setStart(today)}>Сегодня, {fmtShort(today)}</button>
        {mon !== today && <button className="chip" style={{ height: 44, borderRadius: 16 }} aria-pressed={start === mon} onClick={() => setStart(mon)}>Пн, {fmtShort(mon)}</button>}
        <span className="grow" />
        <button className="chip rel" style={{ height: 44, borderRadius: 16 }} aria-pressed={other} aria-label="Выбрать дату" onClick={() => setReq({ kind: 'date', glow: 'blue', title: 'Начало спринта', value: start, min: today, onDone: (v) => v && setStart(v) })}>
          {other ? `${WD_SHORT[weekdayMon(start)]}, ${fmtShort(start)}` : <CalendarDays size={18} />}
        </button>
      </div>
      <div className="label" style={{ marginTop: 18 }}>Длительность</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8 }}>
        {([2, 3, 4] as const).map((n) => (
          <button key={n} className={len === n ? 'glass g-blue' : 'g-row'} aria-pressed={len === n} onClick={() => setLen(n)}
            style={{ borderRadius: 20, padding: '14px 0', border: len === n ? '1px solid rgba(110,160,255,.5)' : '1px solid rgba(255,255,255,.06)' }}>
            <span className="display" style={{ display: 'block', fontSize: 24 }}>{n}</span><span className="muted" style={{ fontSize: 12 }}>недели</span>
          </button>
        ))}
      </div>
      <div className="glass g-blue card" style={{ marginTop: 12, padding: 16 }}>
        <div className="between"><span className="display" style={{ fontSize: 18 }}>{fmtShort(start)} → {fmtShort(end)}</span><span className="muted" style={{ fontSize: 12 }}>{len * 7} дней</span></div>
        <div className="col" style={{ gap: 5, marginTop: 14 }}>
          {Array.from({ length: Math.ceil((7 * len + weekdayMon(start)) / 7) }, (_, w) => (
            <div key={w} className="row-flex" style={{ gap: 5 }}>
              <span className="dim" style={{ fontSize: 11, width: 44 }}>нед. {w + 1}</span>
              {Array.from({ length: 7 }, (_, d) => {
                const day = addDays(gridStart, w * 7 + d);
                const inside = day >= start && day <= end;
                const lv = loadLevel(dayLoad(items, day).load);
                return <span key={d} style={{ flex: 1, height: 18, borderRadius: 5, background: !inside ? 'transparent' : lv ? `rgba(110,160,255,${0.2 + lv * 0.14})` : 'rgba(110,160,255,.12)', border: inside ? 'none' : '1px dashed rgba(255,255,255,.06)' }} />;
              })}
            </div>
          ))}
        </div>
        <div style={{ fontSize: 13, marginTop: 12, color: 'var(--text-2)' }}>
          {inPeriod ? <>В этот период уже запланировано <b>{inPeriod} {plural(inPeriod, ['задача или встреча', 'задачи и встречи', 'задач и встреч'])}</b> — они войдут в спринт сами.</> : 'Пока в этом периоде пусто — задачи с датой внутри войдут сами.'}
        </div>
      </div>
      <div className="between" style={{ marginTop: 18, marginBottom: 10 }}><span className="label" style={{ margin: 0 }}>Цель</span><span className="dim" style={{ fontSize: 12 }}>выполнить от плана</span></div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 8 }}>
        {([70, 80, 90, 100] as const).map((g) => <button key={g} className="chip" style={{ height: 48, justifyContent: 'center', borderRadius: 16 }} aria-pressed={goal === g} onClick={() => setGoal(g)}>{g}%</button>)}
      </div>
      <div className="glass g-ink card" style={{ marginTop: 16 }}>
        <div style={{ fontWeight: 700, marginBottom: 8 }}>Как считается результат</div>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: 'var(--text-2)', lineHeight: 1.6 }}>
          <li>Результат = выполненные ÷ все задачи, которые были в спринте.</li>
          <li>Не успел — задача сама переедет на следующий день, внутри спринта.</li>
          <li>Спринт закончился — хвосты уйдут в следующий спринт или на завтра.</li>
        </ul>
      </div>
    </Sheet>
    <Picker req={req} onClose={() => setReq(null)} />
    </>
  );
}
