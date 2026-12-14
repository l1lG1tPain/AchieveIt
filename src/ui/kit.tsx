// Примитивы интерфейса (AGENT_GUIDE §2).
import { type ReactNode, type CSSProperties } from 'react';
import { Check, Users, Bell } from 'lucide-react';
import type { Item } from '../core/types';
import { useStore, xpTotal } from '../store/store';
import { levelFromXp } from '../core/levels';
import { play } from '../lib/sound';

export function Segmented<T extends string | number>({ value, options, onChange, size, className, label }: {
  value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; size?: 'sm' | 'lg'; className?: string; label?: string;
}) {
  return (
    <div className={`seg ${size ?? ''} ${className ?? ''}`} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.value)} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className="switch" onClick={() => { play(checked ? 'toggleOff' : 'toggleOn'); onChange(!checked); }} />;
}

export function DifficultyBars({ value, size = 10, color }: { value: number | null; size?: number; color?: string }) {
  const v = value ?? 0;
  return (
    <span className="diff" aria-label={`сложность ${v}`} style={{ height: size }}>
      {[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= v ? 'on' : ''} style={{ height: size, ...(n <= v && color ? { background: color } : {}) }} />)}
    </span>
  );
}

/** Полоски сложности для кнопок выбора: высота растёт ступеньками. */
export function DifficultySteps({ value, active }: { value: number; active: boolean }) {
  return (
    <span style={{ display: 'inline-flex', gap: 2, alignItems: 'flex-end', height: 14 }} aria-hidden>
      {[1, 2, 3, 4, 5].map((n) => (
        <i key={n} style={{ width: 3, height: 4 + n * 2, borderRadius: 1, background: n <= value ? (active ? 'var(--accent-ink)' : 'var(--crimson-soft)') : active ? 'rgba(26,4,8,.25)' : '#3A3A44' }} />
      ))}
    </span>
  );
}

export function ProgressBar({ pct, color, height = 6, track }: { pct: number; color?: string; height?: number; track?: string }) {
  return (
    <div className="bar" style={{ height, background: track }} role="progressbar" aria-valuenow={Math.round(pct * 100)} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${Math.max(0, Math.min(1, pct)) * 100}%`, background: color }} />
    </div>
  );
}

export function KindCheck({ item, size = 36 }: { item: Item; size?: number }) {
  const done = item.status === 'done';
  if (item.kind === 'task') return <span className={`check ${done ? 'done' : ''}`} style={{ width: size, height: size }}><Check size={18} strokeWidth={3} /></span>;
  const Ic = item.kind === 'meeting' ? Users : Bell;
  return (
    <span className={`check round ${item.kind === 'meeting' ? 'meet' : 'rem'} ${done ? 'done' : ''}`} style={{ width: size, height: size }}>
      {done ? <Check size={18} strokeWidth={3} /> : <Ic size={16} strokeWidth={2} />}
    </span>
  );
}

export function Mascot({ size = 40, style, neon }: { size?: number; style?: CSSProperties; neon?: boolean }) {
  const icon = useStore((s) => s.settings.appIcon);
  const src = neon ?? icon === 'neon' ? '/mascot-neon.webp' : '/mascot.webp';
  return <img src={src} alt="" width={size} height={size} style={{ width: size, height: size, borderRadius: size * 0.28, objectFit: 'cover', display: 'block', ...style }} />;
}

/** Аватар с кольцом прогресса уровня и бейджем уровня. */
export function Avatar({ size = 44 }: { size?: number }) {
  const xp = useStore(xpTotal);
  const lv = levelFromXp(xp);
  return (
    <span style={{ position: 'relative', width: size, height: size, borderRadius: size / 2, padding: 2, display: 'block', background: `conic-gradient(var(--amber) 0 ${lv.pct * 100}%, var(--track) ${lv.pct * 100}% 100%)` }}>
      <Mascot size={size - 4} style={{ borderRadius: (size - 4) / 2, border: '2px solid var(--bg)' }} />
      <span className="num" style={{ position: 'absolute', bottom: -6, left: '50%', transform: 'translateX(-50%)', background: 'var(--amber)', color: 'var(--amber-ink)', fontFamily: 'var(--font-display)', fontSize: 9, fontWeight: 700, padding: '2px 6px', borderRadius: 8, border: '2px solid var(--bg)', lineHeight: 1.2 }}>{lv.level}</span>
    </span>
  );
}

export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <Mascot size={84} />
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

/** Число и единица: «2:46 ч» */
export function NumUnit({ n, unit, size = 32, color, unitColor }: { n: ReactNode; unit?: ReactNode; size?: number; color?: string; unitColor?: string }) {
  return (
    <span className="display num" style={{ fontSize: size, lineHeight: 1, letterSpacing: '-0.03em', color }}>
      {n}{unit != null && <span className="unit" style={{ fontSize: Math.max(11, Math.round(size * 0.38)), marginLeft: 3, color: unitColor }}>{unit}</span>}
    </span>
  );
}

export function Dot({ color, square, size = 7 }: { color: string; square?: boolean; size?: number }) {
  return <span aria-hidden style={{ width: size, height: size, borderRadius: square ? 2 : size, background: color, display: 'inline-block', flex: 'none' }} />;
}

export const KIND_COLOR: Record<Item['kind'], string> = { task: 'var(--crimson-soft)', meeting: 'var(--blue)', reminder: 'var(--amber)' };
