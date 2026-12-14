// Чек-лист подзадач: добавлять, переименовывать, отмечать и удалять без ограничений.
import { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import type { Subtask } from '../core/types';
import { uid } from '../db/db';
import { play } from '../lib/sound';

export function Checklist({ items, onChange, checkable }: { items: Subtask[]; onChange: (update: (prev: Subtask[]) => Subtask[]) => void; checkable?: boolean }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const title = draft.trim();
    if (!title) return;
    const id = uid();
    onChange((prev) => [...prev, { id, title, done: false }]);
    setDraft('');
  };
  return (
    <div>
      {items.map((st) => (
        <div key={st.id} className="check-row">
          {checkable ? (
            <button type="button" aria-label={st.done ? `Снять отметку: ${st.title}` : `Отметить: ${st.title}`} aria-pressed={st.done}
              onClick={() => { play(st.done ? 'untick' : 'tick'); onChange((prev) => prev.map((x) => (x.id === st.id ? { ...x, done: !x.done } : x))); }}>
              <span className={`check ${st.done ? 'done' : ''}`} style={{ width: 22, height: 22, borderRadius: 7 }}><Check size={14} strokeWidth={3} /></span>
            </button>
          ) : <span className="check" style={{ width: 16, height: 16, borderRadius: 5 }} />}
          <input className="bare grow" defaultValue={st.title} aria-label="Подзадача"
            style={{ textDecoration: st.done ? 'line-through' : 'none', color: st.done ? 'var(--text-dim)' : 'var(--text)' }}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            onBlur={(e) => {
              const title = e.target.value.trim();
              if (title && title !== st.title) onChange((prev) => prev.map((x) => (x.id === st.id ? { ...x, title } : x)));
              else e.target.value = st.title;
            }} />
          <button type="button" className="check-del" aria-label={`Удалить подзадачу ${st.title}`} onClick={() => onChange((prev) => prev.filter((x) => x.id !== st.id))}><X size={16} /></button>
        </div>
      ))}
      <div className="check-row">
        <input className="field grow" style={{ padding: '10px 14px', fontSize: 14 }} placeholder="Новый пункт" aria-label="Новая подзадача" enterKeyHint="enter"
          value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={add}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <button type="button" className="icon-btn sm" aria-label="Добавить пункт" onPointerDown={(e) => e.preventDefault()} onClick={add}><Plus size={18} /></button>
      </div>
    </div>
  );
}
