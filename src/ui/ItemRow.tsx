import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Item } from '../core/types';
import { KindCheck, DifficultyBars } from './kit';
import { fmtDuration } from '../core/dates';
import { xpBadge } from '../core/xp';
import { focusElapsedMs } from '../core/logic';
import { useStore } from '../store/store';
import { toast } from '../store/ui';

export function itemMeta(it: Item): string {
  const parts: string[] = [];
  if (it.kind === 'meeting') {
    parts.push(it.time ? (it.endTime ? `${it.time}–${it.endTime}` : it.time) : 'без времени');
    if (it.meetingType) parts.push(it.meetingType);
    else if (it.link) parts.push(/zoom/i.test(it.link) ? 'Zoom' : /meet\.google/i.test(it.link) ? 'Meet' : 'ссылка');
    else if (it.place) parts.push(it.place);
  } else if (it.kind === 'reminder') {
    parts.push(it.time ?? 'весь день', 'напоминание');
  } else {
    if (it.status === 'in_progress') parts.push('идёт');
    else if (it.status === 'paused') parts.push('на паузе');
    else if (it.time) parts.push(it.time);
    if (it.status === 'done' && it.actualMin) parts.push(fmtDuration(it.actualMin));
    else if (it.timerMode === 'free') parts.push('без срока');
    else if (it.timerMode === 'until' && it.deadline) parts.push(`до ${it.deadline}`);
    else if (it.durationMin) parts.push(fmtDuration(it.durationMin));
    if (it.status === 'failed') parts.push('не выполнено');
  }
  return parts.join(' · ');
}

export function ItemRow({ item, showDate }: { item: Item; showDate?: string }) {
  const nav = useNavigate();
  const complete = useStore((s) => s.completeItem);
  const undo = useStore((s) => s.undoComplete);
  const [fly, setFly] = useState<number | null>(null);
  const done = item.status === 'done';
  const right = item.kind === 'task' || done
    ? <span className="num" style={{ fontSize: 13, fontWeight: 600, color: done ? 'var(--text-dim)' : 'var(--amber)' }}>+{done ? item.xpAwarded : xpBadge(item)}</span>
    : <span className="num" style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>{item.time ?? ''}</span>;

  async function onCheck(e: React.MouseEvent) {
    e.stopPropagation();
    if (done) { await undo(item.id); return; }
    const r = await complete(item.id);
    if (r) {
      setFly(r.total);
      setTimeout(() => setFly(null), 900);
      toast.success(r.total ? `+${r.total} XP · ${item.title}` : `Готово: ${item.title}`, r.coins ? `+${r.coins} монет` : undefined, [{ label: 'Отменить', onClick: () => undo(item.id), primary: false }]);
    }
  }
  const elapsed = item.focus ? Math.round(focusElapsedMs(item.focus) / 60000) : 0;

  return (
    <div className={`item-row g-row rel ${done ? 'is-done' : ''}`} role="button" tabIndex={0}
      onClick={() => nav(`/task/${item.id}`)} onKeyDown={(e) => e.key === 'Enter' && nav(`/task/${item.id}`)}>
      <button aria-label={done ? `Вернуть «${item.title}» в план` : `Отметить «${item.title}» выполненным`} onClick={onCheck} style={{ borderRadius: 12 }}>
        <KindCheck item={item} />
      </button>
      <div className="grow">
        <div className="item-title ellipsis">{item.title}</div>
        <div className="item-meta">
          {showDate && <span>{showDate} ·</span>}
          <span className="ellipsis">{itemMeta(item)}{elapsed > 0 && item.status !== 'done' ? ` · ${elapsed} мин в фокусе` : ''}</span>
          {item.kind === 'task' && item.difficulty && <DifficultyBars value={item.difficulty} color={done ? '#55555F' : undefined} />}
        </div>
      </div>
      {right}
      {fly != null && fly > 0 && <span className="xp-fly">+{fly} XP</span>}
    </div>
  );
}
