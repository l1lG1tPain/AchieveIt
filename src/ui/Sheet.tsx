import { type ReactNode, useEffect, useRef } from 'react';
import { motion, useDragControls, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import { play } from '../lib/sound';

const stack: symbol[] = [];

const GLOW: Record<string, string> = {
  crimson: 'radial-gradient(90% 100% at 85% 0%, color-mix(in srgb, var(--accent) 28%, transparent) 0%, color-mix(in srgb, var(--accent) 0%, transparent) 70%)',
  blue: 'radial-gradient(90% 100% at 85% 0%, color-mix(in srgb, var(--blue) 26%, transparent) 0%, color-mix(in srgb, var(--blue) 0%, transparent) 70%)',
  amber: 'radial-gradient(90% 100% at 85% 0%, rgba(255,181,71,.24) 0%, rgba(255,181,71,0) 70%)',
  violet: 'radial-gradient(90% 100% at 85% 0%, rgba(180,140,255,.24) 0%, rgba(180,140,255,0) 70%)',
  none: 'none',
};

export function Sheet({ children, onClose, title, subtitle, footer, glow = 'crimson', full, head, closeButton = true, label, z = 0, silent }: {
  children: ReactNode; onClose: () => void; title?: ReactNode; subtitle?: ReactNode; footer?: ReactNode;
  glow?: keyof typeof GLOW; full?: boolean; head?: ReactNode; closeButton?: boolean; label?: string; z?: number; silent?: boolean;
}) {
  const controls = useDragControls();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const isDesk = typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches;

  const me = useRef(Symbol());
  useEffect(() => {
    const id = me.current;
    stack.push(id);
    if (!silent) play('open');
    return () => { stack.splice(stack.indexOf(id), 1); if (!silent) play('close'); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && stack[stack.length - 1] === me.current) onClose(); };
    window.addEventListener('keydown', onKey);
    const t = setTimeout(() => { if (ref.current && !ref.current.contains(document.activeElement)) ref.current.focus(); }, 30);
    return () => { window.removeEventListener('keydown', onKey); clearTimeout(t); };
  }, [onClose]);

  return (
    <>
      <motion.div className="sheet-overlay" style={{ zIndex: 60 + z * 2 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }} onClick={onClose} />
      <motion.div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={label ?? (typeof title === 'string' ? title : undefined)}
        className={`sheet ${full ? 'full' : ''}`}
        style={{ zIndex: 61 + z * 2, outline: 'none' }}
        initial={reduce ? { opacity: 0 } : isDesk ? { x: 40, opacity: 0 } : { y: '100%' }}
        animate={reduce ? { opacity: 1 } : isDesk ? { x: 0, opacity: 1 } : { y: 0 }}
        exit={reduce ? { opacity: 0 } : isDesk ? { x: 40, opacity: 0, transition: { duration: 0.16 } } : { y: '100%', transition: { duration: 0.22, ease: [0.2, 0.8, 0.2, 1] } }}
        transition={{ duration: 0.38, ease: [0.32, 1.25, 0.4, 1] }}
        drag={isDesk ? false : 'y'}
        dragControls={controls}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.6 }}
        onDragEnd={(_, info) => { if (info.offset.y > 120 || info.velocity.y > 600) onClose(); }}
      >
        <div className="sheet-glow" style={{ background: GLOW[glow] }} />
        <div onPointerDown={(e) => controls.start(e)} style={{ touchAction: 'none', cursor: isDesk ? 'default' : 'grab', paddingBottom: 2 }}>
          <div className="sheet-handle mobile-only" />
          {head ?? (title != null && (
            <div className="sheet-head">
              <div className="grow">
                <h2>{title}</h2>
                {subtitle && <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>{subtitle}</div>}
              </div>
              {closeButton && <button className="icon-btn sm" aria-label="Закрыть" onClick={onClose} onPointerDown={(e) => e.stopPropagation()}><X size={18} /></button>}
            </div>
          ))}
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </motion.div>
    </>
  );
}
