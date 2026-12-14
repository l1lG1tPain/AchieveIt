// Карточка задачи с историей (screen 15).
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, MoreHorizontal, Check, CheckCircle2, Play, Pencil, Trash2, CalendarArrowUp, ExternalLink, Copy } from 'lucide-react';
import { useStore } from '../store/store';
import { useUI, toast, askConfirm } from '../store/ui';
import { Checklist } from '../ui/Checklist';
import type { ItemEvent, Item } from '../core/types';
import { fmtDuration, addDays, todayISO, fmtDayMonth, MONTHS_SHORT } from '../core/dates';
import { focusElapsedMs, REPEAT_LABEL } from '../core/logic';
import { xpBadge } from '../core/xp';
import { Empty } from '../ui/kit';
import { SmartHeader } from '../ui/SmartHeader';

const FELT = { easier: 'ощущалась легче', same: 'как ожидалось', harder: 'ощущалась сложнее' };

function fmtWhen(at: number, prev?: number) {
  const d = new Date(at);
  const sameDay = prev && new Date(prev).toDateString() === d.toDateString();
  const t = d.toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' });
  return sameDay ? t : `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}, ${t}`;
}

function describe(e: ItemEvent, item: Item, attempt: number): { title: string; text?: string; color: string; chips?: string[] } {
  const p = (e.payload ?? {}) as Record<string, unknown>;
  switch (e.type) {
    case 'created': return { title: 'Создана', text: [p.difficulty ? `Сложность ${p.difficulty}` : '', p.timerMode === 'timer' && p.durationMin ? `Таймер ${p.durationMin} мин` : p.timerMode === 'free' ? 'Без срока' : p.timerMode === 'until' ? 'До времени' : ''].filter(Boolean).join(' · ') || undefined, color: '#8E8E99' };
    case 'edited': return { title: 'Изменена', color: '#8E8E99' };
    case 'started': return { title: item.timerMode === 'timer' ? 'Старт таймера' : 'Старт фокуса', text: item.timerMode === 'timer' ? `Обратный отсчёт ${p.durationMin ?? item.durationMin} минут` : item.timerMode === 'until' ? `До ${item.deadline}` : 'Секундомер', color: 'var(--crimson)' };
    case 'paused': return { title: 'Пауза', color: '#8E8E99' };
    case 'resumed': return { title: p.pauseMin ? `Продолжение после паузы ${p.pauseMin} мин` : 'Продолжение', color: '#8E8E99' };
    case 'time_added': return { title: `+${p.minutes} мин`, text: 'Время добавлено', color: 'var(--orange)' };
    case 'deadline_moved': return { title: `Дедлайн сдвинут на ${p.minutes} мин`, color: 'var(--orange)' };
    case 'overtime_started': return { title: 'Перелимит', text: 'Время вышло, работа продолжилась', color: 'var(--orange)' };
    case 'moved_auto': return { title: 'Перенесена автоматически', text: `Не закрыта в срок → на ${fmtDayMonth(p.to as string)}${item.sprintId ? ', внутри спринта' : ''}`, color: 'var(--blue)' };
    case 'moved_manual': return { title: 'Перенесена вручную', text: p.to ? `На ${fmtDayMonth(p.to as string)}` : undefined, color: 'var(--blue)' };
    case 'failed': return { title: `Попытка ${attempt} — не получилось`, text: p.reason_text ? `«${p.reason_text}»` : undefined, chips: (p.reason_chips as string[]) ?? [], color: 'var(--crimson)' };
    case 'reopened': return { title: 'Открыта заново', color: '#8E8E99' };
    case 'done': return { title: 'Выполнено', text: [p.felt ? FELT[p.felt as keyof typeof FELT] : '', p.xp ? `+${p.xp} XP` : '', p.note || p.proof ? 'заметка и результат сохранены' : ''].filter(Boolean).join(' · ') || undefined, color: 'var(--mint)' };
  }
}

export default function TaskDetailScreen() {
  const { id } = useParams();
  const nav = useNavigate();
  const s = useStore();
  const openSheet = useUI((x) => x.openSheet);
  const [menu, setMenu] = useState(false);
  const item = s.items.find((i) => i.id === id && !i.deleted);
  if (!item) return <div className="screen pad"><Empty title="Не найдено" text="Похоже, запись удалена." action={<button className="btn btn-primary btn-sm" onClick={() => nav('/')}>На главную</button>} /></div>;

  const events = s.events.filter((e) => e.itemId === item.id).sort((a, b) => a.at - b.at);
  const failed = events.filter((e) => e.type === 'failed').length;
  const attempts = failed + (item.status === 'done' ? 1 : 0) || (events.some((e) => e.type === 'started') ? 1 : 0);
  const sprint = s.sprints.find((x) => x.id === item.sprintId);
  const focusMin = Math.round(focusElapsedMs(item.focus) / 60000);
  const fact = item.actualMin ?? (focusMin || null);
  const delta = fact != null && item.durationMin ? fact - item.durationMin : null;
  const status = item.status === 'done' ? { t: `Выполнено${item.doneAt ? ' · ' + new Date(item.doneAt).toLocaleString('ru', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}`, c: 'var(--mint)', bg: 'rgba(127,217,160,.16)' }
    : item.status === 'failed' ? { t: 'Не выполнено', c: 'var(--crimson-soft)', bg: 'color-mix(in srgb, var(--accent) 16%, transparent)' }
    : item.status === 'in_progress' ? { t: 'Идёт фокус', c: 'var(--amber)', bg: 'rgba(255,181,71,.16)' }
    : item.status === 'paused' ? { t: 'На паузе', c: 'var(--amber)', bg: 'rgba(255,181,71,.16)' }
    : { t: item.date ? `Запланировано · ${fmtDayMonth(item.date)}${item.time ? ', ' + item.time : ''}` : 'В бэклоге', c: 'var(--blue-soft)', bg: 'rgba(110,160,255,.16)' };
  const kindLabel = item.kind === 'task' ? 'Задача' : item.kind === 'meeting' ? 'Встреча' : 'Напоминание';
  let attemptNo = 0;

  function copy() {
    openSheet({ type: 'new', kind: item!.kind, template: item!, date: todayISO() });
  }

  return (
    <div className="screen">
      <SmartHeader><header className="topbar">
        <button className="icon-btn" aria-label="Назад" onClick={() => (history.length > 1 ? nav(-1) : nav('/'))}><ArrowLeft size={20} /></button>
        <h1>{kindLabel}</h1>
        <div className="rel">
          <button className="icon-btn" aria-label="Ещё" onClick={() => setMenu(!menu)}><MoreHorizontal size={20} /></button>
          {menu && (
            <div className="glass g-ink" style={{ position: 'absolute', right: 0, top: 50, width: 220, borderRadius: 18, padding: 6, zIndex: 20 }}>
              <button className="settings-row" style={{ minHeight: 44, borderRadius: 12 }} onClick={() => { setMenu(false); openSheet({ type: 'new', edit: item }); }}><span className="row-flex" style={{ gap: 10 }}><Pencil size={16} />Изменить</span></button>
              {item.status !== 'done' && <button className="settings-row" style={{ minHeight: 44, borderRadius: 12 }} onClick={async () => { setMenu(false); await s.moveItem(item.id, addDays(todayISO(), 1)); toast.info('Перенесено на завтра'); }}><span className="row-flex" style={{ gap: 10 }}><CalendarArrowUp size={16} />На завтра</span></button>}
              <button className="settings-row" style={{ minHeight: 44, borderRadius: 12, color: 'var(--crimson-soft)' }} onClick={async () => { setMenu(false); if (await askConfirm('Удалить запись?', `«${item.title}» исчезнет из плана и отчётов.`)) { await s.deleteItem(item.id); toast.info('Удалено', item.title); nav(-1); } }}><span className="row-flex" style={{ gap: 10 }}><Trash2 size={16} />Удалить</span></button>
            </div>
          )}
        </div>
      </header></SmartHeader>

      <div className="pad col" style={{ gap: 4 }}>
        <section className={`glass ${item.kind === 'meeting' ? 'g-blue' : item.kind === 'reminder' ? 'g-amber' : 'g-crimson'} card lg`} style={{ padding: 18 }}>
          <span className="badge" style={{ background: status.bg, color: status.c, height: 26, gap: 6, padding: '0 10px', fontSize: 12 }}>{item.status === 'done' && <Check size={13} strokeWidth={3} />}{status.t}</span>
          <h2 className="display" style={{ fontSize: 22, margin: '12px 0 10px', lineHeight: 1.25 }}>{item.title}</h2>
          <div className="chips" style={{ gap: 6 }}>
            {item.tags.map((t) => <span key={t} className="chip sm" style={{ background: 'rgba(0,0,0,.3)', borderColor: 'transparent' }}>#{t}</span>)}
            {item.meetingType && <span className="chip sm" style={{ background: 'rgba(0,0,0,.3)', borderColor: 'transparent' }}>{item.meetingType}</span>}
            {item.category && <span className="chip sm" style={{ background: 'rgba(0,0,0,.3)', borderColor: 'transparent' }}>{item.category}</span>}
            {sprint && <span className="chip sm" style={{ background: 'rgba(110,160,255,.2)', borderColor: 'transparent', color: 'var(--blue-soft)' }}>Спринт «{sprint.name}»</span>}
            {item.repeat !== 'none' && <span className="chip sm" style={{ background: 'rgba(0,0,0,.3)', borderColor: 'transparent' }}>{REPEAT_LABEL[item.repeat]}</span>}
          </div>
          {item.kind === 'task' ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 16 }}>
              <Mini label="Время: план → факт">
                <span className="display num" style={{ fontSize: 20 }}>{item.durationMin ?? '—'} → {fact ?? '—'}</span>
                {delta != null && delta !== 0 && <span style={{ fontSize: 12, fontWeight: 700, color: delta > 0 ? 'var(--orange)' : 'var(--mint)', marginLeft: 6 }}>{delta > 0 ? '+' : ''}{delta} мин</span>}
              </Mini>
              <Mini label="Сложность">
                <span className="display num" style={{ fontSize: 20 }}>{item.difficulty ?? '—'}</span>
                {item.felt && <span style={{ fontSize: 12, fontWeight: 600, color: item.felt === 'harder' ? 'var(--crimson-soft)' : item.felt === 'easier' ? 'var(--mint)' : 'var(--text-muted)', marginLeft: 6 }}>· {FELT[item.felt]}</span>}
              </Mini>
              <Mini label="Награда"><span className="display num" style={{ fontSize: 20, color: 'var(--amber)' }}>+{item.status === 'done' ? item.xpAwarded : xpBadge(item)} XP</span></Mini>
              <Mini label="Попыток"><span className="display num" style={{ fontSize: 20 }}>{Math.max(1, attempts)}</span><span className="muted" style={{ fontSize: 12, marginLeft: 6 }}>· {item.movedCount} {item.movedCount === 1 ? 'перенос' : item.movedCount < 5 && item.movedCount > 1 ? 'переноса' : 'переносов'}</span></Mini>
            </div>
          ) : (
            <div className="col" style={{ gap: 6, marginTop: 14, fontSize: 14 }}>
              <span>{item.date ? fmtDayMonth(item.date) : 'без даты'}{item.time ? `, ${item.time}${item.endTime ? '–' + item.endTime : ''}` : ''}</span>
              {item.place && <span className="muted">{item.place}</span>}
              {item.participants && <span className="muted">Участники: {item.participants}</span>}
              {item.link && <a href={item.link} target="_blank" rel="noopener" className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-start', marginTop: 6 }}><ExternalLink size={15} />Открыть ссылку</a>}
            </div>
          )}
        </section>

        {item.description && (<><div className="group-label">Описание</div><div className="glass g-ink card" style={{ whiteSpace: 'pre-wrap', fontSize: 14 }}>{item.description}</div></>)}
        {item.kind === 'task' && (
          <><div className="group-label">Подзадачи{item.subtasks.length ? ` · ${item.subtasks.filter((x) => x.done).length} из ${item.subtasks.length}` : ''}</div>
            <div className="glass g-ink card" style={{ padding: '8px 14px' }}>
              <Checklist checkable items={item.subtasks} onChange={(update) => { const cur = useStore.getState().items.find((i) => i.id === item.id); if (cur) void s.patchItem(item.id, { subtasks: update(cur.subtasks) }); }} />
            </div></>
        )}
        {(item.proof || item.note) && (
          <><div className="group-label">Результат</div>
            <div className="glass g-ink card">
              {item.proof && <div className="row-flex" style={{ gap: 8, alignItems: 'flex-start' }}><CheckCircle2 size={17} color="var(--mint)" style={{ flex: 'none', marginTop: 2 }} /><span>{item.proof}</span></div>}
              {item.note && <div className="muted" style={{ fontSize: 13, marginTop: item.proof ? 12 : 0, paddingTop: item.proof ? 12 : 0, borderTop: item.proof ? '1px solid var(--line-soft)' : 'none' }}>«{item.note}»</div>}
            </div></>
        )}

        <div className="group-label">История {item.kind === 'task' ? 'задачи' : ''}</div>
        <div className="glass g-ink card" style={{ padding: '16px 16px 6px' }}>
          {events.length === 0 && <div className="muted" style={{ fontSize: 13, paddingBottom: 10 }}>Пока пусто.</div>}
          {events.map((e, i) => {
            if (e.type === 'failed') attemptNo++;
            const d = describe(e, item, attemptNo);
            const last = i === events.length - 1;
            return (
              <div key={e.id} style={{ display: 'flex', gap: 12, position: 'relative', paddingBottom: 16 }}>
                <span style={{ width: 10, height: 10, borderRadius: 5, background: d.color, flex: 'none', marginTop: 5, zIndex: 1 }} />
                {!last && <span style={{ position: 'absolute', left: 4, top: 14, bottom: -2, width: 2, background: 'var(--line)' }} />}
                <div className="grow">
                  <div className="between" style={{ alignItems: 'flex-start' }}><span style={{ fontWeight: 700, fontSize: 14 }}>{d.title}</span><span className="dim num" style={{ fontSize: 11, flex: 'none' }}>{fmtWhen(e.at, events[i - 1]?.at)}</span></div>
                  {d.text && <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{d.text}</div>}
                  {!!d.chips?.length && <div className="chips" style={{ gap: 6, marginTop: 8 }}>{d.chips.map((c) => <span key={c} className="tag">{c}</span>)}</div>}
                </div>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 16 }}>
          <button className="btn btn-primary" style={{ padding: '0 12px', fontSize: 14, whiteSpace: 'nowrap' }} onClick={copy}>Создать похожую</button>
          {item.status === 'done' || item.status === 'failed' ? (
            <button className="btn btn-ghost" onClick={async () => { await s.reopenItem(item.id); toast.info('Открыта заново'); }}>Открыть заново</button>
          ) : item.kind === 'task' ? (
            <button className="btn btn-hot" onClick={() => nav(`/focus/${item.id}`)}><Play size={16} fill="currentColor" />Фокус</button>
          ) : (
            <button className="btn btn-ghost" onClick={async () => { const r = await s.completeItem(item.id); if (r) toast.success(`+${r.total} XP`, item.kind === 'meeting' ? 'Встреча проведена' : 'Сделано'); }}>Отметить</button>
          )}
        </div>
        {item.kind === 'task' && item.status !== 'done' && focusMin > 0 && <div className="dim" style={{ textAlign: 'center', fontSize: 12, marginTop: 10 }}>В фокусе уже {fmtDuration(focusMin)}</div>}
      </div>
    </div>
  );
}

function Mini({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ background: 'rgba(0,0,0,.28)', borderRadius: 16, padding: 12, border: '1px solid rgba(255,255,255,.05)' }}>
      <div className="muted" style={{ fontSize: 11, marginBottom: 6 }}>{label}</div>
      <div className="row-flex" style={{ flexWrap: 'wrap', alignItems: 'baseline' }}>{children}</div>
    </div>
  );
}
