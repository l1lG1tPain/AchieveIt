// Бэклог: задачи без даты, предстоящие и «не выполнено».
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus } from 'lucide-react';
import { useStore, liveItems, isOpen } from '../store/store';
import { useUI } from '../store/ui';
import { todayISO, fmtWdDay } from '../core/dates';
import { ItemRow } from '../ui/ItemRow';
import { Empty } from '../ui/kit';
import { SmartHeader } from '../ui/SmartHeader';

export default function BacklogScreen() {
  const s = useStore();
  const nav = useNavigate();
  const openSheet = useUI((x) => x.openSheet);
  const today = todayISO();
  const items = liveItems(s);
  const noDate = items.filter((i) => isOpen(i) && !i.date).sort((a, b) => a.order - b.order);
  const upcoming = items.filter((i) => isOpen(i) && i.date && i.date > today).sort((a, b) => a.date!.localeCompare(b.date!) || (a.time ?? '').localeCompare(b.time ?? ''));
  const failed = items.filter((i) => i.status === 'failed').sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 20);
  return (
    <div className="screen">
      <SmartHeader><header className="topbar">
        <button className="icon-btn mobile-only" aria-label="Назад" onClick={() => nav(-1)}><ArrowLeft size={20} /></button>
        <h1 className="screen-title" style={{ fontSize: 22 }}>Бэклог</h1>
        <button className="icon-btn" style={{ background: 'var(--btn-primary-bg)', color: 'var(--btn-primary-ink)' }} aria-label="Добавить в бэклог" onClick={() => openSheet({ type: 'new', kind: 'task', date: null })}><Plus size={20} /></button>
      </header></SmartHeader>
      <div className="pad">
        {!noDate.length && !upcoming.length && !failed.length && <div className="glass g-ink card lg"><Empty title="Бэклог пуст" text="Сюда попадают задачи без даты и запланированные на будущее." /></div>}
        {noDate.length > 0 && <><div className="group-label">Без даты · {noDate.length}</div><div className="list">{noDate.map((i) => <ItemRow key={i.id} item={i} />)}</div></>}
        {upcoming.length > 0 && <><div className="group-label">Предстоящие · {upcoming.length}</div><div className="list">{upcoming.map((i) => <ItemRow key={i.id} item={i} showDate={fmtWdDay(i.date!)} />)}</div></>}
        {failed.length > 0 && <><div className="group-label">Не выполнено</div><div className="list">{failed.map((i) => <ItemRow key={i.id} item={i} />)}</div></>}
      </div>
    </div>
  );
}
