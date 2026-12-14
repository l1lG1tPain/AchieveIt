// Горизонтальное перелистывание (месяцы календаря).
import { type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

export function Swipe({ id, dir, onSwipe, children }: { id: string; dir: number; onSwipe: (dir: 1 | -1) => void; children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div style={{ position: 'relative', overflow: 'hidden', touchAction: 'pan-y' }}
      onPanEnd={(_, i) => { if (Math.abs(i.offset.x) > 50 && Math.abs(i.offset.x) > Math.abs(i.offset.y)) onSwipe(i.offset.x < 0 ? 1 : -1); }}>
      <AnimatePresence initial={false} mode="popLayout" custom={dir}>
        <motion.div key={id} custom={dir}
          variants={{
            enter: (d: number) => (reduce ? { opacity: 0 } : { x: `${d * 100}%`, opacity: 0 }),
            center: { x: 0, opacity: 1 },
            exit: (d: number) => (reduce ? { opacity: 0 } : { x: `${d * -100}%`, opacity: 0 }),
          }}
          initial="enter" animate="center" exit="exit" transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}>
          {children}
        </motion.div>
      </AnimatePresence>
    </motion.div>
  );
}
