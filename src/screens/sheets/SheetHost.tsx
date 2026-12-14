import { useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { useUI } from '../../store/ui';
import { useStore } from '../../store/store';
import { Sheet } from '../../ui/Sheet';
import { NewItemSheet } from './NewItemSheet';
import { CompleteSheet, BreakSheet, NextSheet, FailSheet } from './FlowSheets';
import { SprintSheet } from './SprintSheet';
import { ImportSheet } from './ImportSheet';
import { InstallSheet } from './InstallSheet';
import { DayPanel } from '../Calendar';

export function SheetHost() {
  const sheets = useUI((s) => s.sheets);
  const close = useUI((s) => s.closeSheet);
  return (
    <AnimatePresence>
      {sheets.map((sh, i) => {
        const key = `${i}-${sh.type}`;
        switch (sh.type) {
          case 'new': return <NewItemSheet key={key} kind={sh.kind} date={sh.date} edit={sh.edit} template={sh.template} title={sh.title} onClose={close} />;
          case 'complete': return <CompleteSheet key={key} itemId={sh.itemId} xp={sh.xp} onClose={close} />;
          case 'break': return <BreakSheet key={key} itemId={sh.itemId} focusMin={sh.focusMin} difficulty={sh.difficulty} onClose={close} />;
          case 'next': return <NextSheet key={key} lastItemId={sh.lastItemId} onClose={close} />;
          case 'fail': return <FailSheet key={key} itemId={sh.itemId} onClose={close} />;
          case 'sprint': return <SprintSheet key={key} onClose={close} />;
          case 'import': return <ImportSheet key={key} onClose={close} />;
          case 'install': return <InstallSheet key={key} onClose={close} />;
          case 'reward': return <RewardSheet key={key} onClose={close} />;
          case 'day': return <Sheet key={key} onClose={close} glow="none"><DayPanel date={sh.date} /></Sheet>;
          default: return null;
        }
      })}
    </AnimatePresence>
  );
}

function RewardSheet({ onClose }: { onClose: () => void }) {
  const add = useStore((s) => s.addReward);
  const [title, setTitle] = useState('');
  const [cost, setCost] = useState(400);
  return (
    <Sheet onClose={onClose} glow="violet" title="Своя награда" subtitle="Копи монеты и забирай, когда заработал"
      footer={<button className="btn btn-primary btn-block" style={{ height: 56 }} disabled={!title.trim() || cost <= 0} onClick={async () => { await add(title.trim(), cost); onClose(); }}>Добавить</button>}>
      <div className="col" style={{ gap: 10, marginTop: 6 }}>
        <input className="field" autoFocus placeholder="Например: вечер сериала без чувства вины" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Название награды" />
        <div className="label" style={{ marginTop: 8 }}>Стоимость в монетах</div>
        <div className="chips">{[100, 250, 400, 1000, 3000].map((c) => <button key={c} className="chip" aria-pressed={cost === c} onClick={() => setCost(c)}>{c.toLocaleString('ru')}</button>)}</div>
        <input className="field num" type="number" min={1} value={cost} onChange={(e) => setCost(Math.max(0, parseInt(e.target.value || '0', 10)))} aria-label="Своя стоимость" />
        <div className="dim" style={{ fontSize: 12 }}>Монеты = 20% от заработанного XP.</div>
      </div>
    </Sheet>
  );
}
