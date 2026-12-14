// Шторка выбора: поиск, «Создать «…»», блок «Выбрано», список (AGENT_GUIDE §3.12, PRODUCT §4.3).
import { useMemo, useState } from 'react';
import { Hash, Search, X, Plus, Check } from 'lucide-react';
import { Sheet } from '../../ui/Sheet';
import { normalizeTag } from '../../core/logic';
import { plural } from '../../core/dates';

export interface PickOption { value: string; hint?: string; meta?: string; color?: string }

export function PickerSheet({ title, glow, multi, options, selected, onDone, onCreate, onClose, hashPrefix, kindWord, rows, z = 1 }: {
  title: string; glow: 'crimson' | 'blue' | 'amber'; multi: boolean; options: PickOption[]; selected: string[];
  onDone: (v: string[]) => void; onCreate: (v: string) => void; onClose: () => void; hashPrefix?: boolean; kindWord: string; rows?: boolean; z?: number;
}) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string[]>(selected);
  const norm = normalizeTag(q);
  const filtered = useMemo(() => (norm ? options.filter((o) => o.value.toLowerCase().includes(norm.toLowerCase())) : options), [options, norm]);
  const exact = norm ? options.find((o) => o.value.toLowerCase() === norm.toLowerCase()) : undefined;
  const accent = glow === 'crimson' ? 'var(--crimson)' : glow === 'blue' ? 'var(--blue)' : 'var(--amber)';
  const gcls = glow === 'crimson' ? 'g-crimson' : glow === 'blue' ? 'g-blue' : 'g-amber';
  const pre = hashPrefix ? '#' : '';

  function toggle(v: string) {
    if (multi) setSel((s) => (s.some((x) => x.toLowerCase() === v.toLowerCase()) ? s.filter((x) => x.toLowerCase() !== v.toLowerCase()) : [...s, v]));
    else setSel((s) => (s[0] === v ? [] : [v]));
  }
  function create() {
    if (!norm || exact) return;
    onCreate(norm);
    if (multi) setSel((s) => [...s, norm]); else setSel([norm]);
    setQ('');
  }

  return (
    <Sheet z={z} onClose={onClose} glow={glow} full title={title}
      subtitle={multi ? `выбрано ${sel.length} · можно несколько` : `один ${kindWord}`}
      footer={<button className="btn btn-primary btn-block" style={{ height: 56 }} onClick={() => onDone(sel)}>Готово</button>}>
      <label className="row-flex glass g-ink" style={{ gap: 10, height: 52, borderRadius: 16, padding: '0 8px 0 16px', marginTop: 8 }}>
        {hashPrefix ? <Hash size={18} color="var(--text-dim)" /> : <Search size={18} color="var(--text-dim)" />}
        <input className="bare" style={{ fontSize: 16 }} autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={hashPrefix ? 'Найти или создать тег' : 'Поиск или новый'} aria-label="Поиск"
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (exact) toggle(exact.value); else create(); } }} />
        {q && <button className="icon-btn sm" style={{ width: 32, height: 32 }} aria-label="Очистить" onClick={() => setQ('')}><X size={15} /></button>}
      </label>

      {norm && !exact && (
        <button className={`glass ${gcls} row-flex`} onClick={create} style={{ width: '100%', gap: 14, padding: 12, borderRadius: 20, marginTop: 12, textAlign: 'left' }}>
          <span style={{ width: 40, height: 40, borderRadius: 13, background: accent, color: glow === 'crimson' ? 'var(--crimson-ink)' : '#0B0B0E', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><Plus size={20} /></span>
          <span className="grow">
            <span style={{ display: 'block', fontWeight: 700, fontSize: 15 }}>Создать «{norm}»</span>
            <span className="muted" style={{ fontSize: 12 }}>Такого ещё нет — добавлю в твой список</span>
          </span>
        </button>
      )}

      {sel.length > 0 && (
        <>
          <div className="label" style={{ margin: '18px 0 10px', color: 'var(--text-dim)' }}>Выбрано</div>
          <div className="chips">
            {sel.map((v) => (
              <button key={v} className="chip on" style={{ borderRadius: 12 }} onClick={() => toggle(v)} aria-label={`Убрать ${v}`}>{pre}{v}<X size={13} strokeWidth={2.6} /></button>
            ))}
          </div>
        </>
      )}

      <div className="label" style={{ margin: '18px 0 10px', color: 'var(--text-dim)' }}>{norm ? `Найдено: ${filtered.length}` : `Все ${kindWord === 'тип' ? 'типы' : kindWord === 'тег' ? 'теги' : 'категории'}`}</div>
      {filtered.length === 0 ? (
        <div className="muted" style={{ textAlign: 'center', padding: '14px 0', fontSize: 13 }}>В списке такого нет — создай выше</div>
      ) : rows ? (
        <div className="list">
          {filtered.map((o) => {
            const on = sel.includes(o.value);
            return (
              <button key={o.value} className="item-row g-row" style={{ minHeight: 60, border: on ? `1px solid ${accent}` : undefined }} onClick={() => toggle(o.value)} aria-pressed={on}>
                {o.color && <span style={{ width: 12, height: 12, borderRadius: 3, background: o.color, flex: 'none' }} />}
                <span className="grow">
                  <span style={{ display: 'block', fontWeight: 600, fontSize: 15 }}>{o.value}</span>
                  {o.hint && <span className="dim" style={{ fontSize: 12 }}>{o.hint}</span>}
                </span>
                {o.meta && <span className="num muted" style={{ fontSize: 12 }}>{o.meta}</span>}
                <span style={{ width: 22, height: 22, borderRadius: 11, border: on ? 'none' : '2px solid #3A3A44', background: on ? accent : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0B0B0E', flex: 'none' }}>{on && <Check size={14} strokeWidth={3} />}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="chips">
          {filtered.map((o) => (
            <button key={o.value} className="chip hot" aria-pressed={sel.some((x) => x.toLowerCase() === o.value.toLowerCase())} onClick={() => toggle(o.value)}>{pre}{o.value}</button>
          ))}
        </div>
      )}
      <div className="dim" style={{ fontSize: 11, marginTop: 16 }}>{options.length} {plural(options.length, ['вариант', 'варианта', 'вариантов'])} в списке{hashPrefix ? ' · «#» вводить не нужно' : ''}</div>
    </Sheet>
  );
}
