// Кольцо таймера, тепловая карта, бары «план и факт», гистограмма часов.
import type { ReactNode } from 'react';

export function TimerRing({ pct, color, overPct = 0, size = 280, stroke = 16, glow, children, dim }: {
  pct: number; color: string; overPct?: number; size?: number; stroke?: number; glow?: string; children?: ReactNode; dim?: boolean;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, pct));
  return (
    <div style={{ position: 'relative', width: size, height: size, margin: '0 auto' }}>
      <div aria-hidden style={{ position: 'absolute', inset: -40, borderRadius: '50%', background: `radial-gradient(closest-side, ${glow ?? 'transparent'} 0%, transparent 100%)`, opacity: dim ? 0.3 : 1, transition: 'opacity .4s' }} />
      <div aria-hidden style={{ position: 'absolute', inset: stroke + 6, borderRadius: '50%', background: 'radial-gradient(70% 70% at 50% 55%, #0A0A0D 0%, #15151A 70%, #1D1D24 100%)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.08), 0 20px 50px rgba(0,0,0,.45)', border: '1px solid rgba(255,255,255,.05)' }} />
      <svg width={size} height={size} style={{ position: 'absolute', inset: 0, transform: 'rotate(-90deg)' }} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeOpacity={0.55} strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={`${c * p} ${c}`} style={{ transition: 'stroke-dasharray 1s linear, stroke .4s' }} opacity={overPct > 0 ? 0.35 : 1} />
        {overPct > 0 && (
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--orange)" strokeWidth={stroke} strokeLinecap="round"
            strokeDasharray={`${c * Math.min(1, overPct)} ${c}`} style={{ transition: 'stroke-dasharray 1s linear' }} />
        )}
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>{children}</div>
    </div>
  );
}

/** Тепловая карта: rows × cols, значения 0..5 */
export function Heatmap({ grid, rowLabels, cell = 14, gap = 3, colLabels }: { grid: (number | null)[][]; rowLabels?: string[]; cell?: number; gap?: number; colLabels?: (string | null)[] }) {
  return (
    <div style={{ display: 'flex', gap: 6, overflowX: 'auto' }} className="hscroll">
      {rowLabels && (
        <div style={{ display: 'grid', gridTemplateRows: `repeat(${grid.length}, ${cell}px)`, gap, fontSize: 10, color: 'var(--text-dim)', lineHeight: `${cell}px`, flex: 'none' }}>
          {rowLabels.map((l, i) => <span key={i}>{l}</span>)}
        </div>
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateRows: `repeat(${grid.length}, ${cell}px)`, gap }}>
          {grid.map((row, i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: `repeat(${row.length}, minmax(${cell - 4}px, 1fr))`, gap }}>
              {row.map((v, j) => <span key={j} style={{ borderRadius: 3, background: v == null ? 'transparent' : `var(--heat-${v})`, height: cell }} title={v == null ? '' : `уровень ${v}`} />)}
            </div>
          ))}
        </div>
        {colLabels && (
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${colLabels.length}, 1fr)`, gap, fontSize: 9, color: 'var(--text-dim)', marginTop: 4 }}>
            {colLabels.map((l, i) => <span key={i} style={{ textAlign: 'center' }}>{l ?? ''}</span>)}
          </div>
        )}
      </div>
    </div>
  );
}

export function HeatLegend() {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--text-dim)' }}>
      меньше {[1, 2, 3, 4, 5].map((i) => <i key={i} style={{ width: 10, height: 10, borderRadius: 2, background: `var(--heat-${i})` }} />)} больше
    </span>
  );
}

/** Бары «план и факт»: план — пунктир, факт — заливка. */
export function PlanFactBars({ data, height = 150, highlightLast = true }: { data: { label: string; plan: number; fact: number }[]; height?: number; highlightLast?: boolean }) {
  const max = Math.max(1, ...data.map((d) => Math.max(d.plan, d.fact)));
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${data.length}, 1fr)`, gap: 6, alignItems: 'end', height: height + 34 }}>
      {data.map((d, i) => {
        const last = highlightLast && i === data.length - 1;
        return (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, minWidth: 0 }}>
            <span className="num" style={{ fontSize: 11, fontWeight: 700, color: last ? 'var(--amber)' : 'var(--text-2)' }}>{d.fact || ''}</span>
            <div style={{ position: 'relative', width: '100%', height }}>
              <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: `${(d.plan / max) * 100}%`, border: '1.5px dashed rgba(160,160,171,.45)', borderRadius: 8 }} />
              <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: `${(d.fact / max) * 100}%`, borderRadius: 8, background: last ? 'linear-gradient(180deg, color-mix(in srgb, var(--accent) 70%, #fff), var(--accent))' : 'linear-gradient(180deg, var(--crimson-soft), color-mix(in srgb, var(--accent) 85%, #000))', opacity: last ? 1 : 0.9, transition: 'height .5s' }} />
            </div>
            <span style={{ fontSize: 10, color: 'var(--text-dim)', whiteSpace: 'nowrap', overflow: 'hidden', maxWidth: '100%' }}>{d.label}</span>
          </div>
        );
      })}
    </div>
  );
}

export function HourBars({ hist, from = 7, to = 23, peak, height = 90 }: { hist: number[]; from?: number; to?: number; peak: [number, number] | null; height?: number }) {
  const slice = hist.slice(from, to + 1);
  const max = Math.max(1, ...slice);
  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${slice.length}, 1fr)`, gap: 4, alignItems: 'end', height }}>
        {slice.map((v, i) => {
          const h = from + i;
          const on = peak && h >= peak[0] && h < peak[1];
          return <span key={i} style={{ height: `${Math.max(6, (v / max) * 100)}%`, borderRadius: 5, background: on ? 'linear-gradient(180deg, var(--blue-soft), var(--blue))' : 'color-mix(in srgb, var(--blue) 28%, transparent)' }} />;
        })}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-dim)', marginTop: 6 }}>
        {[from, from + 4, from + 8, from + 12, to].map((h) => <span key={h}>{h}</span>)}
      </div>
    </div>
  );
}

/** Сгорание задач спринта: факт-бары и идеальная линия. */
export function Burndown({ remaining, total, days, today }: { remaining: (number | null)[]; total: number; days: number; today: number }) {
  const max = Math.max(1, total);
  return (
    <div>
      <div style={{ position: 'relative', height: 120 }}>
        <svg viewBox={`0 0 ${days} 100`} preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} aria-hidden>
          <line x1="0" y1="0" x2={days} y2="100" stroke="rgba(160,160,171,.6)" strokeWidth="0.8" strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />
        </svg>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${days}, 1fr)`, gap: 2, alignItems: 'end', height: '100%' }}>
          {Array.from({ length: days }, (_, i) => {
            const v = remaining[i];
            const ideal = total - (total * i) / Math.max(1, days - 1);
            const behind = v != null && v > ideal + 0.5;
            return v == null || i > today
              ? <span key={i} style={{ height: '100%', borderLeft: '1px dashed rgba(160,160,171,.15)' }} />
              : <span key={i} style={{ height: `${(v / max) * 100}%`, borderRadius: 3, background: behind ? 'var(--amber)' : 'var(--blue)' }} />;
          })}
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-dim)', marginTop: 6 }}>
        <span>1</span><span>{Math.ceil(days / 2)}</span><span>{days}</span>
      </div>
    </div>
  );
}
