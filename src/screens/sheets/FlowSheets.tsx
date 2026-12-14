// «Готово!» → «Перерыв» → «Что дальше?», и «Не получилось» (screens 25–28).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Play, CheckCircle2 } from 'lucide-react';
import { Sheet } from '../../ui/Sheet';
import { useStore, xpTotal, itemsForDate, isOpen, liveItems } from '../../store/store';
import { useUI, toast } from '../../store/ui';
import type { XpResult } from '../../core/xp';
import { xpBadge } from '../../core/xp';
import { levelFromXp } from '../../core/levels';
import { suggestBreak, nextTaskScore, peakHours, estimateMin, type Energy } from '../../core/logic';
import { fmtClock, fmtDuration, todayISO, nowHM, hmToMin, addDays, plural } from '../../core/dates';
import { FAIL_REASONS } from '../../store/defaults';
import { useNow } from '../../lib/hooks';
import { useBreak } from '../../store/brk';
import { Dot, KIND_COLOR } from '../../ui/kit';
import type { Felt } from '../../core/types';

/* ---------------- Готово! ---------------- */
export function CompleteSheet({ itemId, xp, onClose }: { itemId: string; xp: XpResult; onClose: () => void }) {
  const s = useStore();
  const replace = useUI((x) => x.replaceSheet);
  const item = s.items.find((i) => i.id === itemId)!;
  const [felt, setFelt] = useState<Felt | null>(null);
  const [note, setNote] = useState('');
  const [proof, setProof] = useState('');
  const total = xpTotal(s);
  const after = levelFromXp(total);
  const before = levelFromXp(total - xp.total);
  const [barPct, setBarPct] = useState(before.level === after.level ? before.pct : 0);
  useEffect(() => { const t = setTimeout(() => setBarPct(after.pct), 120); return () => clearTimeout(t); }, [after.pct]);
  const levelUp = after.level > before.level;
  const focusMin = item?.actualMin ?? 0;
  const similarCount = liveItems(s).filter((i) => i.id !== itemId && i.kind === 'task' && i.tags.some((t) => item?.tags.includes(t))).length;

  async function save(next: 'break' | 'next') {
    await s.finishComplete(itemId, { felt, note, proof });
    if (next === 'break' && item.kind === 'task') replace({ type: 'break', itemId, focusMin, difficulty: item.difficulty ?? 2 });
    else replace({ type: 'next', lastItemId: itemId });
  }
  if (!item) return null;
  const nearNext = after.need - after.into;
  return (
    <Sheet onClose={() => { void s.finishComplete(itemId, { felt, note, proof }); onClose(); }} glow="crimson" label="Готово"
      footer={
        <div className="col" style={{ gap: 6 }}>
          <button className="btn btn-primary btn-block" style={{ height: 58, fontSize: 16 }} onClick={() => save(item.kind === 'task' ? 'break' : 'next')}>{item.kind === 'task' ? 'Сохранить и отдохнуть' : 'Сохранить'}</button>
          {item.kind === 'task' && <button className="btn-text" onClick={() => save('next')}>Без перерыва — к следующей</button>}
        </div>
      }>
      <div style={{ textAlign: 'center', paddingTop: 8 }}>
        <div className="g-hot" style={{ width: 58, height: 58, borderRadius: 18, margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', animation: 'pop .45s var(--ease-spring)' }}><Check size={28} strokeWidth={3} /></div>
        <h2 className="display" style={{ fontSize: 22, margin: '14px 0 4px' }}>Готово!</h2>
        <div className="muted ellipsis" style={{ fontSize: 13 }}>«{item.title}»{item.kind === 'task' && focusMin ? ` · ${focusMin} мин${item.durationMin ? ` из ${item.durationMin}` : ''}` : ''}</div>
      </div>

      <div className={`glass ${levelUp ? 'g-amber' : 'g-ink'} card`} style={{ marginTop: 18, padding: 18, transition: 'background .7s' }}>
        <div className="between">
          <span className="display num" style={{ fontSize: 34, color: 'var(--amber)', letterSpacing: '-0.03em' }}>+{xp.total} XP</span>
          {xp.coins > 0 && <span className="num" style={{ color: 'var(--amber)', fontWeight: 700, fontSize: 13 }}>+{xp.coins} {plural(xp.coins, ['монета', 'монеты', 'монет'])}</span>}
        </div>
        {xp.capped && <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Сегодня уже 20 задач с XP — эта идёт в статистику.</div>}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 18, rowGap: 6, marginTop: 12, fontSize: 13 }}>
          {xp.parts.map((p) => (
            <div key={p.label} className="between"><span className="muted">{p.label}</span><span className="num" style={{ fontWeight: 700 }}>+{p.xp}</span></div>
          ))}
        </div>
        <div style={{ marginTop: 14, height: 8, borderRadius: 4, background: 'var(--track)', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${barPct * 100}%`, borderRadius: 4, background: 'linear-gradient(90deg, #C98A3B, var(--amber))', transition: 'width 700ms var(--ease-out)' }} />
        </div>
        <div className="between dim num" style={{ fontSize: 11, marginTop: 6 }}>
          <span>Lv {after.level} · {after.into} / {after.need}</span>
          <span>{levelUp ? `Новый уровень — ${after.rankLabel}!` : `ещё ${nearNext} XP до ${after.level + 1}`}</span>
        </div>
      </div>

      {item.kind === 'task' && (
        <>
          <div className="between" style={{ marginTop: 18, marginBottom: 10 }}>
            <span className="label" style={{ margin: 0 }}>Как по ощущениям?</span>
            {felt && felt !== 'same' && <span className="dim" style={{ fontSize: 12 }}>учту: похожие = {Math.min(5, Math.max(1, (item.difficulty ?? 3) + (felt === 'harder' ? 1 : -1)))}</span>}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8 }}>
            {([['easier', 'Легче'], ['same', 'Как ждал'], ['harder', 'Сложнее']] as [Felt, string][]).map(([v, l]) => (
              <button key={v} className="chip" style={{ height: 50, justifyContent: 'center', borderRadius: 16 }} aria-pressed={felt === v} onClick={() => setFelt(v)}>{l}</button>
            ))}
          </div>
          <div className="glass g-ink card" style={{ marginTop: 14, padding: '12px 16px' }}>
            <label className="dim" style={{ fontSize: 12 }} htmlFor="c-note">Заметка о процессе · необязательно</label>
            <textarea id="c-note" className="bare" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Что получилось, что мешало, что учесть в следующий раз" style={{ fontSize: 14, padding: '6px 0 10px', borderBottom: '1px solid var(--line-soft)' }} />
            <label className="row-flex" style={{ gap: 6, fontSize: 12, marginTop: 10, color: 'var(--mint)' }} htmlFor="c-proof"><CheckCircle2 size={14} />Подтверждение результата</label>
            <input id="c-proof" className="bare" value={proof} onChange={(e) => setProof(e.target.value)} placeholder="Например: ссылка на макет отправлена в чат" style={{ fontSize: 14, padding: '6px 0 2px' }} />
          </div>
          {note.trim() && proof.trim() && <div className="dim" style={{ fontSize: 12, marginTop: 8 }}>+5 XP за заметку и подтверждение</div>}
          {similarCount === 0 && <div className="dim" style={{ fontSize: 12, marginTop: 8 }}>Ответ «как по ощущениям» улучшит подсказки сложности.</div>}
        </>
      )}
    </Sheet>
  );
}

/* ---------------- Перерыв ---------------- */
const BREAKS: { m: 5 | 10 | 15; t: string; h: string }[] = [
  { m: 5, t: 'Микро-пауза', h: 'Вода и растяжка у стола' },
  { m: 10, t: 'Перезагрузка', h: 'Пройтись, проветрить комнату' },
  { m: 15, t: 'Полный отдых', h: 'Без экрана: прогулка или чай' },
];
const BREAK_TIPS = ['Встань и потянись — плечи, шея, спина', 'Выпей стакан воды', 'Посмотри вдаль 20 секунд', 'Пройдись по комнате или до окна', 'Не открывай ленту — пусть мозг отдохнёт'];

export function BreakSheet({ itemId, focusMin, difficulty, onClose }: { itemId: string | null; focusMin: number; difficulty: number; onClose: () => void }) {
  const s = useStore();
  const replace = useUI((x) => x.replaceSheet);
  const pref = s.settings.defaultBreak;
  const advice = pref === 'smart' ? suggestBreak(difficulty, focusMin) : pref;
  const [pick, setPick] = useState<5 | 10 | 15>(advice);
  const brk = useBreak((x) => x.brk);
  const { start, extend, stop } = useBreak.getState();
  const running = useRef(false);
  const now = useNow(1000);
  const left = brk ? Math.max(0, Math.ceil((brk.endAt - now) / 1000)) : 0;
  useEffect(() => {
    if (brk) running.current = true;
    else if (running.current) { running.current = false; replace({ type: 'next', lastItemId: itemId }); }
  }, [brk]); // eslint-disable-line react-hooks/exhaustive-deps

  if (brk) {
    const tip = BREAK_TIPS[Math.floor((now / 20000) % BREAK_TIPS.length)];
    return (
      <Sheet onClose={onClose} glow="blue" label="Перерыв"
        footer={<div className="col" style={{ gap: 6 }}>
          <button className="btn btn-primary btn-block" style={{ height: 56 }} onClick={stop}>Вернуться к делам</button>
          <button className="btn-text" onClick={() => extend(5)}>Ещё 5 минут</button>
        </div>}>
        <div style={{ textAlign: 'center', padding: '20px 0 8px' }}>
          <div className="muted" style={{ fontSize: 14, fontWeight: 600 }}>перерыв</div>
          <div className="display num" style={{ fontSize: 72, letterSpacing: '-0.04em', margin: '8px 0', color: 'var(--blue-soft)' }}>{fmtClock(left)}</div>
          <div className="muted">{tip}</div>
        </div>
        <div className="glass g-blue card" style={{ marginTop: 20 }}>
          <div style={{ fontWeight: 700, marginBottom: 6 }}>Чем заняться</div>
          <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--text-2)', fontSize: 13, lineHeight: 1.7 }}>{(BREAKS.find((b) => b.m === brk.min) ?? BREAKS[0]).h.split(':').concat(BREAK_TIPS.slice(0, 2)).map((t, i) => <li key={i}>{t.trim()}</li>)}</ul>
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet onClose={onClose} glow="blue" title="Время выдохнуть" closeButton={false}
      footer={<div className="col" style={{ gap: 6 }}>
        <button className="btn btn-primary btn-block" style={{ height: 56 }} onClick={() => start({ min: pick, advised: advice, itemId })}>Начать перерыв · {pick} мин</button>
        <button className="btn-text" onClick={() => replace({ type: 'next', lastItemId: itemId })}>Пропустить перерыв</button>
      </div>}>
      <p className="muted" style={{ margin: '0 0 16px', fontSize: 14 }}>
        {difficulty >= 4 ? 'Задача была сложной' : 'Хорошая работа'}{focusMin ? ` и шла ${focusMin} ${plural(focusMin, ['минуту', 'минуты', 'минут'])}` : ''}. Советую <b style={{ color: 'var(--blue)' }}>{advice} минут</b> — короткая пауза помогает держать темп весь день.
      </p>
      <div className="list">
        {BREAKS.map((b) => {
          const on = pick === b.m;
          return (
            <button key={b.m} className={on ? 'glass g-blue' : 'g-row'} aria-pressed={on} onClick={() => setPick(b.m)}
              style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '16px 16px', borderRadius: 20, textAlign: 'left', border: on ? '1px solid rgba(110,160,255,.5)' : '1px solid rgba(255,255,255,.06)' }}>
              <span className="display num" style={{ fontSize: 26, width: 62 }}>{b.m}<span className="unit" style={{ fontSize: 10, marginLeft: 3 }}>мин</span></span>
              <span className="grow"><span style={{ display: 'block', fontWeight: 700 }}>{b.t}</span><span className="dim" style={{ fontSize: 12 }}>{b.h}</span></span>
              {b.m === advice && <span className="badge" style={{ background: 'var(--blue)', color: '#0B1020' }}>совет</span>}
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}

/* ---------------- Что дальше? ---------------- */
export function NextSheet({ lastItemId, onClose }: { lastItemId: string | null; onClose: () => void }) {
  const s = useStore();
  const nav = useNavigate();
  const closeAll = useUI((x) => x.closeAll);
  const [energy, setEnergy] = useState<Energy>('mid');
  const today = todayISO();
  const last = s.items.find((i) => i.id === lastItemId);
  const todays = itemsForDate(s.items, today).filter(isOpen);
  const backlog = liveItems(s).filter((i) => i.kind === 'task' && isOpen(i) && !i.date).slice(0, 5);
  const nowMin = hmToMin(nowHM());
  const nextMeeting = todays.filter((i) => i.kind === 'meeting' && i.time && hmToMin(i.time) > nowMin).sort((a, b) => hmToMin(a.time!) - hmToMin(b.time!))[0];
  const picks = useMemo(() => nextTaskScore([...todays, ...backlog], {
    energy, nowMin, nextMeetingMin: nextMeeting?.time ? hmToMin(nextMeeting.time) : null, lastTags: last?.tags ?? [],
    peakHours: (() => { const p = peakHours(liveItems(s)).peak; return p ? [p[0], p[0] + 1] : []; })(), lastDifficulty: last?.difficulty ?? null,
  }), [energy, todays.length, backlog.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const best = picks[0];
  const others = [...todays.filter((i) => i.id !== best?.item.id), ...backlog.filter((i) => i.id !== best?.item.id)].slice(0, 5);
  const untilMeet = nextMeeting?.time ? hmToMin(nextMeeting.time) - nowMin : null;

  function start(id: string) { closeAll(); void s.startFocus(id); nav(`/focus/${id}`, { replace: true }); }
  async function endDay() {
    const tomorrow = addDays(today, 1);
    const tasks = todays.filter((i) => i.kind === 'task');
    for (const t of tasks) await s.moveItem(t.id, tomorrow);
    closeAll();
    toast.success('День закрыт', tasks.length ? `${tasks.length} ${plural(tasks.length, ['задача переехала', 'задачи переехали', 'задач переехали'])} на завтра. Отдыхай!` : 'Отдыхай!');
    nav('/', { replace: true });
  }

  return (
    <Sheet onClose={() => { onClose(); }} glow="crimson" title="Что дальше?"
      subtitle={untilMeet != null && nextMeeting ? `До встречи «${nextMeeting.title}» ${fmtDuration(untilMeet)} · осталось ${todays.length} ${plural(todays.length, ['пункт', 'пункта', 'пунктов'])}` : todays.length ? `На сегодня осталось ${todays.length} ${plural(todays.length, ['пункт', 'пункта', 'пунктов'])}` : 'План на сегодня закрыт'}
      footer={<button className="btn-text btn-block" onClick={endDay}>Закончить день · перенести остаток на завтра</button>}>
      <div className="label" style={{ marginTop: 6 }}>Сколько сил осталось?</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8 }}>
        {([['low', 'Мало', 1], ['mid', 'Норм', 2], ['high', 'Много', 3]] as [Energy, string, number][]).map(([v, l, n]) => (
          <button key={v} className="chip" style={{ height: 48, justifyContent: 'center', borderRadius: 16 }} aria-pressed={energy === v} onClick={() => setEnergy(v)}>
            <span style={{ display: 'inline-flex', gap: 2, alignItems: 'flex-end' }} aria-hidden>{[1, 2, 3].map((k) => <i key={k} style={{ width: 4, height: 6 + k * 3, borderRadius: 1, background: k <= n ? 'var(--crimson-soft)' : '#55555F' }} />)}</span>{l}
          </button>
        ))}
      </div>

      {best ? (
        <div className="glass g-crimson card lg" style={{ marginTop: 16, padding: 18 }}>
          <div className="between" style={{ fontSize: 12, fontWeight: 700 }}><span style={{ color: 'var(--crimson-soft)' }}>Рекомендую</span><span className="num" style={{ color: 'var(--amber)' }}>+{xpBadge(best.item)} XP</span></div>
          <div style={{ fontSize: 20, fontWeight: 700, margin: '10px 0 6px' }}>{best.item.title}</div>
          <div className="muted" style={{ fontSize: 13 }}>{best.reasons.length ? capital(best.reasons.slice(0, 2).join(' и ')) + '.' : 'Ближайшая по плану.'}</div>
          <div className="chips" style={{ margin: '12px 0 16px', gap: 6 }}>
            <span className="chip sm">~{estimateMin(best.item)} мин</span>
            {best.item.difficulty && <span className="chip sm">сложность {best.item.difficulty}</span>}
            {best.reasons.slice(0, 2).map((r) => <span key={r} className="chip sm">{r}</span>)}
          </div>
          <button className="btn btn-primary btn-block" onClick={() => start(best.item.id)}><Play size={16} fill="currentColor" />Начать сейчас</button>
        </div>
      ) : (
        <div className="glass g-ink card lg" style={{ marginTop: 16, textAlign: 'center', padding: 24 }}>
          <div style={{ fontSize: 17, fontWeight: 700 }}>Всё на сегодня сделано</div>
          <div className="muted" style={{ fontSize: 13, marginTop: 6 }}>Можно отдохнуть — или добавить что-то из бэклога.</div>
          <button className="btn btn-primary btn-sm" style={{ marginTop: 14 }} onClick={() => { closeAll(); nav('/'); }}>На главную</button>
        </div>
      )}

      {others.length > 0 && (
        <>
          <div className="label" style={{ marginTop: 20 }}>Или выбери сам</div>
          <div className="list">
            {others.map((i) => (
              <button key={i.id} className="item-row g-row" onClick={() => (i.kind === 'task' ? start(i.id) : (closeAll(), nav(`/task/${i.id}`)))}>
                <Dot color={KIND_COLOR[i.kind]} square={i.kind === 'task'} size={9} />
                <span className="grow"><span className="ellipsis" style={{ display: 'block', fontWeight: 600, fontSize: 15 }}>{i.title}</span>
                  <span className="dim" style={{ fontSize: 12 }}>{i.date ? (i.time ?? 'сегодня') : 'из бэклога'}{i.kind === 'reminder' ? ' · напоминание' : i.difficulty ? ` · сложн. ${i.difficulty}` : ''}</span></span>
                <span className="num" style={{ color: 'var(--amber)', fontWeight: 600, fontSize: 13 }}>+{xpBadge(i)}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}
const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/* ---------------- Не получилось ---------------- */
export function FailSheet({ itemId, onClose }: { itemId: string; onClose: () => void }) {
  const s = useStore();
  const nav = useNavigate();
  const closeAll = useUI((x) => x.closeAll);
  const [reason, setReason] = useState('');
  const [chips, setChips] = useState<string[]>([]);
  async function act(action: 'tomorrow' | 'failed') {
    await s.failItem(itemId, { reason, chips, action });
    closeAll();
    nav('/', { replace: true });
  }
  return (
    <Sheet onClose={onClose} glow="crimson" title="Не получилось — бывает" closeButton={false}
      footer={<div className="col" style={{ gap: 10 }}>
        <button className="btn btn-primary btn-block" style={{ height: 56 }} onClick={() => act('tomorrow')}>Перенести на завтра</button>
        <button className="btn btn-danger btn-block" style={{ height: 56 }} onClick={() => act('failed')}>Отметить «не выполнено»</button>
        <button className="btn-text" onClick={onClose}>Вернуться к задаче</button>
      </div>}>
      <p className="muted" style={{ margin: '0 0 16px', fontSize: 14 }}>Задача сохранится в истории с пометкой. Серия не сгорит, если сегодня закроешь хотя бы одну другую задачу.</p>
      <div className="glass g-ink card" style={{ padding: '12px 16px' }}>
        <label className="dim" style={{ fontSize: 12 }} htmlFor="f-r">Почему не получилось? · необязательно</label>
        <textarea id="f-r" className="bare" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Пара слов для себя — пригодится в отчётах" style={{ fontSize: 14, paddingTop: 6 }} />
      </div>
      <div className="chips" style={{ marginTop: 14 }}>
        {FAIL_REASONS.map((r) => <button key={r} className="chip pill" aria-pressed={chips.includes(r)} onClick={() => setChips((x) => (x.includes(r) ? x.filter((y) => y !== r) : [...x, r]))}>{r}</button>)}
      </div>
    </Sheet>
  );
}
