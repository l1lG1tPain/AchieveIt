// Фокус: таймер, перелимит, без срока, до времени, пауза и «не получилось» (screens 21–25).
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ChevronDown, MoreHorizontal, Pause, Play, Check, LifeBuoy, Pencil, CalendarArrowUp, FileText } from 'lucide-react';
import { useStore } from '../store/store';
import { useUI, toast } from '../store/ui';
import { useNow } from '../lib/hooks';
import { TimerRing } from '../ui/charts';
import { focusElapsedMs, MAX_PAUSES } from '../core/logic';
import { fmtClock, hmToMin, minToHM, fmtDuration, addDays, todayISO } from '../core/dates';
import { xpBadge } from '../core/xp';
import { Empty } from '../ui/kit';
import { Checklist } from '../ui/Checklist';

export default function FocusScreen() {
  const { id } = useParams();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const s = useStore();
  const openSheet = useUI((x) => x.openSheet);
  const now = useNow(1000);
  const item = s.items.find((i) => i.id === id && !i.deleted);
  const [menu, setMenu] = useState(false);
  const autoDone = useRef(false);

  useEffect(() => {
    if (!item) return;
    if (params.get('start') === '1' && !item.focus?.running && item.status !== 'done') { void s.startFocus(item.id); params.delete('start'); setParams(params, { replace: true }); }
    if (params.get('done') === '1' && !autoDone.current) { autoDone.current = true; void finish(); params.delete('done'); setParams(params, { replace: true }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);

  if (!item) return <div className="screen pad"><Empty title="Задача не найдена" text="Возможно, её удалили." action={<button className="btn btn-primary btn-sm" onClick={() => nav('/')}>На главную</button>} /></div>;

  const f = item.focus;
  const running = !!f?.running;
  const started = !!f && (f.accumulatedMs > 0 || f.running);
  const elapsed = focusElapsedMs(f, now) / 1000;
  const mode = item.timerMode ?? 'free';
  const pausesUsed = f?.pausesUsed ?? 0;
  const isDone = item.status === 'done';

  let label = '', big = '', sub = '', pct = 0, over = 0, color = 'var(--accent)', glow = 'color-mix(in srgb, var(--accent) 32%, transparent)';
  let overtime = false;
  if (mode === 'timer') {
    const plan = ((item.durationMin ?? 25) + (f?.addedMin ?? 0)) * 60;
    const left = plan - elapsed;
    if (left >= 0) {
      label = running ? 'осталось' : started ? 'на паузе' : 'готов к старту';
      big = fmtClock(left);
      const endAt = minToHM(hmToMin(`${new Date().getHours()}:${new Date().getMinutes()}`) + Math.ceil(left / 60));
      sub = `из ${fmtClock(plan)}${running ? ` · до ${endAt}` : ''}`;
      pct = left / plan;
    } else {
      overtime = true;
      label = 'сверх плана';
      big = '+' + fmtClock(-left);
      sub = `план ${fmtDuration(plan / 60)} · идёт ${fmtDuration(elapsed / 60)}`;
      pct = 1; over = Math.min(1, -left / plan); color = 'var(--accent)'; glow = 'rgba(255,138,61,.32)';
    }
  } else if (mode === 'free') {
    label = running ? 'в фокусе' : started ? 'на паузе' : 'секундомер';
    big = fmtClock(elapsed);
    const nextBreak = 25 - Math.floor((elapsed / 60) % 25);
    sub = running ? `перерыв через ${nextBreak} мин` : 'без срока';
    pct = (elapsed % 1500) / 1500; color = 'var(--blue)'; glow = 'rgba(110,160,255,.30)';
  } else {
    const nowD = new Date(now);
    const nowSec = nowD.getHours() * 3600 + nowD.getMinutes() * 60 + nowD.getSeconds();
    const dlMin = hmToMin(item.deadline ?? '19:00') + (f?.deadlineShiftMin ?? 0);
    const dl = dlMin * 60;
    const left = dl - nowSec;
    const total = Math.max(60, dl - (nowSec - elapsed));
    if (left >= 0) { label = `до ${minToHM(dlMin)} осталось`; big = fmtClock(left); sub = `в фокусе ${fmtDuration(elapsed / 60)}`; pct = left / total; }
    else { overtime = true; label = 'просрочено на'; big = fmtClock(-left); sub = `дедлайн был в ${minToHM(dlMin)}`; pct = 1; over = Math.min(1, -left / 3600); glow = 'rgba(255,138,61,.32)'; }
  }
  if (!running && started) { color = '#55555F'; glow = 'rgba(120,120,130,.12)'; }

  const headerLabel = mode === 'timer' ? `Таймер · ${fmtDuration((item.durationMin ?? 25) + (f?.addedMin ?? 0))}` : mode === 'free' ? 'Без срока · секундомер' : `До времени · ${minToHM(hmToMin(item.deadline ?? '19:00') + (f?.deadlineShiftMin ?? 0))}`;

  async function finish() {
    const it = useStore.getState().items.find((i) => i.id === id);
    if (!it || it.status === 'done') return;
    const r = await s.completeItem(it.id);
    if (r) openSheet({ type: 'complete', itemId: it.id, xp: r });
  }
  async function togglePause() {
    if (!started) { await s.startFocus(item!.id); return; }
    if (running) {
      if (pausesUsed >= MAX_PAUSES) { toast.support('Паузы закончились', 'Две паузы на сессию — чтобы не терять поток. Можно закончить или отметить «не получилось».'); return; }
      await s.pauseFocus(item!.id);
    } else await s.resumeFocus(item!.id);
  }
  const minutesAnnounce = Math.floor(elapsed / 60);

  return (
    <div className="screen" style={{ display: 'flex', flexDirection: 'column', minHeight: '100dvh', paddingBottom: 0, background: overtime ? 'radial-gradient(60% 40% at 50% 30%, rgba(255,138,61,.10), transparent 70%)' : undefined }}>
      <header className="topbar">
        <button className="icon-btn" aria-label="Свернуть" onClick={() => (history.length > 1 ? nav(-1) : nav('/'))}><ChevronDown size={20} /></button>
        <span className="muted" style={{ fontSize: 13, fontWeight: 600 }}>{headerLabel}</span>
        <div className="rel">
          <button className="icon-btn" aria-label="Ещё" aria-expanded={menu} onClick={() => setMenu(!menu)}><MoreHorizontal size={20} /></button>
          {menu && (
            <div className="glass g-ink" style={{ position: 'absolute', right: 0, top: 50, width: 230, borderRadius: 18, padding: 6, zIndex: 20 }} onMouseLeave={() => setMenu(false)}>
              <button className="settings-row" style={{ minHeight: 44, borderRadius: 12 }} onClick={() => { setMenu(false); openSheet({ type: 'new', edit: item }); }}><span className="row-flex" style={{ gap: 10 }}><Pencil size={16} />Изменить</span></button>
              <button className="settings-row" style={{ minHeight: 44, borderRadius: 12 }} onClick={async () => { setMenu(false); if (running) await s.pauseFocus(item.id); await s.moveItem(item.id, addDays(todayISO(), 1)); toast.info('Перенесено на завтра'); nav('/'); }}><span className="row-flex" style={{ gap: 10 }}><CalendarArrowUp size={16} />На завтра</span></button>
              <button className="settings-row" style={{ minHeight: 44, borderRadius: 12 }} onClick={() => { setMenu(false); nav(`/task/${item.id}`); }}><span className="row-flex" style={{ gap: 10 }}><FileText size={16} />Карточка и история</span></button>
            </div>
          )}
        </div>
      </header>

      <div className="pad" style={{ textAlign: 'center' }}>
        <div className="chips" style={{ justifyContent: 'center', gap: 6 }}>
          {item.tags.slice(0, 2).map((t) => <span key={t} className="tag">#{t}</span>)}
          {item.difficulty && <span className="tag gray">Сложность {item.difficulty}</span>}
          <span className="tag amber">+{xpBadge(item)} XP</span>
        </div>
        <h1 className="ellipsis" style={{ fontSize: 22, fontWeight: 700, margin: '12px 0 18px', letterSpacing: '-0.01em' }}>{item.title}</h1>
      </div>

      <TimerRing pct={pct} overPct={over} color={color} glow={glow} dim={!running}>
        <span className="muted" style={{ fontSize: 14, fontWeight: 600, color: overtime ? 'var(--orange)' : undefined }}>{label}</span>
        <span className="display num" style={{ fontSize: big.length > 6 ? 46 : 58, letterSpacing: '-0.04em', lineHeight: 1.1, margin: '6px 0', color: overtime ? 'var(--orange)' : undefined }}>{big}</span>
        <span className="muted num" style={{ fontSize: 13 }}>{sub}</span>
        <span className="sr-only" aria-live="polite">{minutesAnnounce} мин в фокусе</span>
      </TimerRing>

      <div className="pad" style={{ marginTop: 20 }}>
        {overtime && mode === 'timer' && (
          <div className="glass g-amber row-flex" style={{ gap: 12, padding: 14, borderRadius: 20, marginBottom: 14 }}>
            <LifeBuoy size={20} color="var(--orange)" style={{ flex: 'none' }} />
            <span className="grow" style={{ fontSize: 13 }}><b>Время вышло — и это нормально.</b> Таймер идёт дальше, закроешь, когда будет готово.</span>
            <button className="btn btn-xs" style={{ background: 'var(--orange)', color: '#1A0A02', height: 36 }} onClick={() => s.addTime(item.id, 15)}>+15 мин</button>
          </div>
        )}
        {!isDone && (
          <div className="chips" style={{ justifyContent: 'center' }}>
            {mode === 'timer' && <>
              <button className="chip pill" onClick={() => s.addTime(item.id, 5)}>+5 мин</button>
              <button className="chip pill" onClick={() => s.addTime(item.id, 10)}>+10 мин</button>
            </>}
            {mode === 'until' && <>
              <button className="chip pill" onClick={() => s.shiftDeadline(item.id, 15)}>Сдвинуть дедлайн +15</button>
              <button className="chip pill" onClick={() => s.shiftDeadline(item.id, 30)}>+30</button>
            </>}
            {mode === 'free' && <span className="chip pill ghost dim" style={{ fontWeight: 500 }}>Каждые 25 мин — совет перерыва</span>}
            {started && <span className="chip pill ghost" style={{ color: 'var(--text-dim)', fontWeight: 500, background: 'var(--hover)' }}>Пауза {Math.min(pausesUsed + (running ? 1 : 0), MAX_PAUSES)} из {MAX_PAUSES}</span>}
          </div>
        )}

        {item.subtasks.length > 0 && (
          <div className="glass g-ink card" style={{ marginTop: 18, padding: '8px 14px' }}>
            <Checklist checkable items={item.subtasks} onChange={(update) => { const cur = useStore.getState().items.find((i) => i.id === item.id); if (cur) void s.patchItem(item.id, { subtasks: update(cur.subtasks) }); }} />
          </div>
        )}
      </div>

      <div style={{ flex: 1 }} />
      <div className="pad" style={{ paddingBottom: 'calc(20px + var(--safe-b))', paddingTop: 16 }}>
        {started && !running && !isDone && (
          <button className="btn btn-danger btn-block" style={{ marginBottom: 10 }} onClick={() => openSheet({ type: 'fail', itemId: item.id })}>Не получилось</button>
        )}
        {isDone ? (
          <button className="btn btn-primary btn-block" style={{ height: 60 }} onClick={() => nav('/')}>Задача выполнена · на главную</button>
        ) : (
          <div className="row-flex" style={{ gap: 12 }}>
            <button className="icon-btn" style={{ width: 60, height: 60, borderRadius: 30, background: 'var(--surface-3)' }} aria-label={!started ? 'Начать' : running ? 'Пауза' : 'Продолжить'} onClick={togglePause}>
              {running ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}
            </button>
            {started ? (
              <button className="btn btn-primary grow" style={{ height: 60, fontSize: 16 }} onClick={finish}><Check size={20} strokeWidth={2.6} />Готово</button>
            ) : (
              <button className="btn btn-hot grow" style={{ height: 60, fontSize: 16 }} onClick={() => s.startFocus(item.id)}><Play size={18} fill="currentColor" />Начать фокус</button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
