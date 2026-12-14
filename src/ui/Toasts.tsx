import { AnimatePresence, motion } from 'framer-motion';
import { Zap, LifeBuoy, Info } from 'lucide-react';
import { useUI } from '../store/ui';

export function Toasts() {
  const toasts = useUI((s) => s.toasts);
  const dismiss = useUI((s) => s.dismissToast);
  return (
    <div className="toasts" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const cls = t.kind === 'success' ? 'g-amber' : t.kind === 'support' ? 'g-blue' : 'g-ink';
          const Ic = t.kind === 'success' ? Zap : t.kind === 'support' ? LifeBuoy : Info;
          const icBg = t.kind === 'success' ? 'rgba(255,181,71,.18)' : t.kind === 'support' ? 'rgba(110,160,255,.18)' : 'var(--hover)';
          const icColor = t.kind === 'success' ? 'var(--amber)' : t.kind === 'support' ? 'var(--blue)' : 'var(--text-2)';
          return (
            <motion.div key={t.id} layout className={`toast glass ${cls}`} role="status"
              initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.22 } }} exit={{ opacity: 0, y: -12, transition: { duration: 0.14 } }}
              onClick={() => !t.actions?.length && dismiss(t.id)}>
              <span className="ic" style={{ background: icBg, color: icColor }}><Ic size={20} /></span>
              <div className="grow">
                <h4>{t.title}</h4>
                {t.body && <p>{t.body}</p>}
                {!!t.actions?.length && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                    {t.actions.map((a, i) => (
                      <button key={i} className={`btn btn-xs ${a.primary ?? i === 0 ? 'btn-primary' : 'btn-ghost'}`} onClick={(e) => { e.stopPropagation(); a.onClick(); dismiss(t.id); }}>{a.label}</button>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
