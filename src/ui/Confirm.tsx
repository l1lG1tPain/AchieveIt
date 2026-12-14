// Окно подтверждения вместо системного confirm().
import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Trash2 } from 'lucide-react';
import { useUI } from '../store/ui';

export function ConfirmHost() {
  const ask = useUI((s) => s.confirm);
  const answer = useUI((s) => s.answer);
  useEffect(() => {
    if (!ask) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); answer(false); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [ask, answer]);
  return (
    <AnimatePresence>
      {ask && (
        <motion.div key="confirm" className="confirm-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onClick={() => answer(false)}>
          <motion.div role="alertdialog" aria-modal="true" aria-label={ask.title} className="confirm-box glass g-ink"
            initial={{ scale: 0.94, y: 12 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.96 }} transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }} onClick={(e) => e.stopPropagation()}>
            <span className="confirm-ic"><Trash2 size={22} /></span>
            <h2>{ask.title}</h2>
            {ask.text && <p>{ask.text}</p>}
            <div className="confirm-actions">
              <button className="btn btn-ghost" autoFocus onClick={() => answer(false)}>Отмена</button>
              <button className="btn btn-destroy" onClick={() => answer(true)}>{ask.ok}</button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
