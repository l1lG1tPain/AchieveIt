// Центр уведомлений (screen 13).
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Bell, Zap, Target, Flag, X } from 'lucide-react';
import { useStore, liveItems } from '../store/store';
import { toast } from '../store/ui';
import type { AppNotification } from '../core/types';
import { toISO, todayISO, addDays } from '../core/dates';
import { rescheduleAdvice } from '../core/logic';
import { Empty } from '../ui/kit';
import { SmartHeader } from '../ui/SmartHeader';
import { play } from '../lib/sound';

type F = 'all' | 'reminder' | 'reward' | 'tip';
const ICON = { reminder: Bell, reward: Zap, tip: Target, sprint: Flag };
const COLOR = { reminder: 'var(--amber)', reward: 'var(--amber)', tip: 'var(--blue)', sprint: 'var(--blue)' };

export default function InboxScreen() {
  const s = useStore();
  const nav = useNavigate();
  const [f, setF] = useState<F>('all');
  const list = [...s.notifications].filter((n) => f === 'all' || n.kind === f || (f === 'tip' && n.kind === 'sprint')).sort((a, b) => b.createdAt - a.createdAt);
  const now = Date.now();
  const today = todayISO(), yesterday = addDays(today, -1);
  const groups: [string, AppNotification[]][] = [
    ['Сейчас', list.filter((n) => now - n.createdAt < 3600000)],
    ['Сегодня', list.filter((n) => now - n.createdAt >= 3600000 && toISO(new Date(n.createdAt)) === today)],
    ['Вчера', list.filter((n) => toISO(new Date(n.createdAt)) === yesterday)],
    ['Раньше', list.filter((n) => toISO(new Date(n.createdAt)) < yesterday)],
  ];

  async function act(n: AppNotification, a: string) {
    await s.markRead(n.id);
    if (a.startsWith('open:')) window.open(a.slice(5), '_blank', 'noopener');
    else if (a.startsWith('item:')) nav(`/task/${a.slice(5)}`);
    else if (a.startsWith('snooze:')) {
      const it = s.items.find((i) => i.id === a.slice(7));
      setTimeout(() => void useStore.getState().notify({ kind: 'reminder', title: 'Напоминаю ещё раз', body: it ? `«${it.title}»` : '', itemId: it?.id }, true), 5 * 60000);
      toast.info('Напомню через 5 минут');
    } else if (a.startsWith('resched:')) {
      const adv = rescheduleAdvice(liveItems(s), a.slice(8));
      if (adv) { for (const i of adv.items) await s.moveItem(i.id, adv.to); toast.info(`Перенесено: ${adv.items.length}`); }
      await s.removeNotification(n.id);
    } else if (a === 'dismiss') await s.removeNotification(n.id);
    else if (a === 'sprint') nav('/reports');
  }

  return (
    <div className="screen">
      <SmartHeader><header className="topbar">
        <button className="icon-btn" aria-label="Назад" onClick={() => (history.length > 1 ? nav(-1) : nav('/'))}><ArrowLeft size={20} /></button>
        <h1>Уведомления</h1>
        <button style={{ color: 'var(--crimson-soft)', fontWeight: 600, fontSize: 14, minHeight: 44 }} onClick={() => { play('readAll'); void s.readAll(); }} disabled={!s.notifications.some((n) => !n.readAt)}>Прочитать все</button>
      </header></SmartHeader>
      <div className="pad">
        <div className="chips scroll" style={{ marginBottom: 6 }}>
          {([['all', 'Все'], ['reminder', 'Напоминания'], ['reward', 'Награды'], ['tip', 'Советы']] as [F, string][]).map(([v, l]) => <button key={v} className="chip pill" aria-pressed={f === v} onClick={() => setF(v)}>{l}</button>)}
        </div>
        {!list.length && <div className="glass g-ink card lg" style={{ marginTop: 16 }}><Empty title="Тишина" text="Здесь появятся напоминания о встречах, награды и советы по расписанию." /></div>}
        {groups.map(([g, ns]) => ns.length > 0 && (
          <div key={g}>
            <div className="group-label">{g}</div>
            <div className="list">
              {ns.map((n) => {
                const Ic = ICON[n.kind];
                const unread = !n.readAt;
                return (
                  <div key={n.id} className={`glass ${unread ? 'g-blue' : 'g-ink'} card`} style={{ borderRadius: 22, padding: 14, display: 'flex', gap: 12 }} onClick={() => s.markRead(n.id)}>
                    <span style={{ width: 40, height: 40, borderRadius: 13, background: 'rgba(255,255,255,.06)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none', color: COLOR[n.kind] }}><Ic size={18} /></span>
                    <div className="grow">
                      <div className="between" style={{ alignItems: 'flex-start' }}>
                        <span style={{ fontWeight: 700, fontSize: 14 }}>{n.title}</span>
                        <span className="row-flex dim num" style={{ gap: 6, fontSize: 11, flex: 'none' }}>{now - n.createdAt < 60000 ? 'сейчас' : new Date(n.createdAt).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })}{unread && <span style={{ width: 7, height: 7, borderRadius: 4, background: 'var(--crimson)' }} />}</span>
                      </div>
                      {n.body && <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>{n.body}</div>}
                      {!!n.actions?.length && (
                        <div className="row-flex" style={{ gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                          {n.actions.map((a, i) => <button key={i} className={`btn btn-xs ${a.primary ?? i === 0 ? 'btn-primary' : 'btn-ghost'}`} onClick={(e) => { e.stopPropagation(); void act(n, a.action); }}>{a.label}</button>)}
                        </div>
                      )}
                    </div>
                    {!n.actions?.length && !unread && <button aria-label="Удалить" style={{ alignSelf: 'flex-start' }} onClick={(e) => { e.stopPropagation(); void s.removeNotification(n.id); }}><X size={14} color="var(--text-dim)" /></button>}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
