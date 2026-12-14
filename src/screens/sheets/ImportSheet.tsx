// Импорт: CSV / JSON-бэкап / .ics, дубликаты, XP за прошлое (screen 10b).
import { useRef, useState } from 'react';
import { FileSpreadsheet, FileJson, CalendarDays, Upload } from 'lucide-react';
import { Sheet } from '../../ui/Sheet';
import { Segmented, Switch } from '../../ui/kit';
import { useStore } from '../../store/store';
import { toast } from '../../store/ui';
import { itemsFromCSV, itemsFromICS, isDuplicate } from '../../lib/io';
import type { Item, LedgerEntry } from '../../core/types';
import type { DataState } from '../../store/store';
import { db, uid } from '../../db/db';
import { XP } from '../../core/xp';
import { plural } from '../../core/dates';
import { play } from '../../lib/sound';

type Src = 'csv' | 'json' | 'ics';
type Dup = 'skip' | 'replace' | 'both';

export function ImportSheet({ onClose }: { onClose: () => void }) {
  const s = useStore();
  const [src, setSrc] = useState<Src>('csv');
  const [file, setFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<{ items: Item[]; backup?: Partial<DataState>; mapped?: string[] } | null>(null);
  const [dup, setDup] = useState<Dup>('skip');
  const [awardXp, setAwardXp] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function onFile(f: File) {
    setFile(f);
    const text = await f.text();
    try {
      if (src === 'json' || f.name.endsWith('.json')) {
        const j = JSON.parse(text);
        if (!Array.isArray(j.items)) throw new Error('bad');
        setSrc('json');
        setParsed({ items: j.items, backup: j });
      } else if (src === 'ics' || f.name.endsWith('.ics')) {
        setSrc('ics'); setParsed({ items: itemsFromICS(text) });
      } else {
        const r = itemsFromCSV(text); setParsed({ items: r.items, mapped: r.mapped });
      }
    } catch {
      play('error');
      toast.support('Не получилось прочитать файл', 'Проверь формат: CSV с заголовками, JSON-бэкап AchieveIt или .ics');
      setParsed(null);
    }
  }

  const existing = s.items.filter((i) => !i.deleted);
  const dups = parsed ? parsed.items.filter((n) => existing.some((e) => isDuplicate(e, n))).length : 0;
  const counts = parsed ? { task: parsed.items.filter((i) => i.kind === 'task').length, meeting: parsed.items.filter((i) => i.kind === 'meeting').length, reminder: parsed.items.filter((i) => i.kind === 'reminder').length, done: parsed.items.filter((i) => i.status === 'done').length } : null;

  async function run() {
    if (!parsed) return;
    setBusy(true);
    let added = 0;
    const toPut: Item[] = [];
    const removeIds: string[] = [];
    for (const n of parsed.items) {
      const ex = existing.find((e) => isDuplicate(e, n));
      if (ex && dup === 'skip') continue;
      if (ex && dup === 'replace') { removeIds.push(ex.id); toPut.push({ ...n, id: ex.id, updatedAt: Date.now() }); added++; continue; }
      toPut.push({ ...n, id: ex && ex.id === n.id ? uid() : n.id, imported: src !== 'json' ? true : n.imported });
      added++;
    }
    await db.items.bulkPut(toPut);
    const ledgerAdds: LedgerEntry[] = [];
    if (awardXp) {
      for (const i of toPut) if (i.status === 'done' && i.xpAwarded === 0) {
        const xp = i.kind === 'task' ? XP.perDifficulty * (i.difficulty ?? 1) : i.kind === 'meeting' ? XP.meeting : XP.reminder;
        ledgerAdds.push({ id: uid(), source: 'import', itemId: i.id, xp, coins: Math.round(xp * XP.coinsRate), at: i.doneAt ?? Date.now() });
        i.xpAwarded = xp;
      }
      await db.items.bulkPut(toPut);
      await db.ledger.bulkPut(ledgerAdds);
    }
    // JSON-бэкап: события, спринты, журнал XP, награды
    if (src === 'json' && parsed.backup) {
      const b = parsed.backup;
      if (b.events) await db.events.bulkPut(b.events);
      if (b.sprints) await db.sprints.bulkPut(b.sprints);
      if (b.ledger && !awardXp) await db.ledger.bulkPut(b.ledger.filter((l) => !s.ledger.some((x) => x.id === l.id)));
      if (b.rewards) await db.rewards.bulkPut(b.rewards);
    }
    await s.init();
    setBusy(false);
    play('success');
    toast.success('Импорт готов', `${added} ${plural(added, ['элемент', 'элемента', 'элементов'])} добавлено${ledgerAdds.length ? `, +${ledgerAdds.reduce((a, l) => a + l.xp, 0)} XP за прошлое` : ''}`);
    onClose();
  }

  const accept = src === 'csv' ? '.csv,text/csv' : src === 'json' ? '.json,application/json' : '.ics,text/calendar';
  return (
    <Sheet onClose={onClose} glow="violet" title="Импорт данных" subtitle="Задачи из других приложений, бэкап или календарь"
      footer={<button className="btn btn-primary btn-block" style={{ height: 56 }} disabled={!parsed || busy || !parsed.items.length} onClick={run}>{busy ? 'Импортирую…' : parsed ? `Импортировать ${parsed.items.length}` : 'Выбери файл'}</button>}>
      <div className="label" style={{ marginTop: 6 }}>Источник</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8 }}>
        {([['csv', 'CSV', 'таблица', FileSpreadsheet], ['json', 'JSON', 'бэкап', FileJson], ['ics', '.ics', 'календарь', CalendarDays]] as const).map(([v, l, h, Ic]) => (
          <button key={v} className={src === v ? 'glass g-violet' : 'g-row'} aria-pressed={src === v} onClick={() => { setSrc(v); setParsed(null); setFile(null); }}
            style={{ borderRadius: 20, padding: '14px 12px', textAlign: 'left', border: src === v ? '1px solid rgba(180,140,255,.5)' : '1px solid rgba(255,255,255,.06)' }}>
            <Ic size={20} color="var(--violet)" /><span style={{ display: 'block', fontWeight: 700, marginTop: 8 }}>{l}</span><span className="dim" style={{ fontSize: 12 }}>{h}</span>
          </button>
        ))}
      </div>
      <button className="glass g-ink row-flex" style={{ width: '100%', gap: 12, padding: 16, borderRadius: 20, marginTop: 12, borderStyle: 'dashed', textAlign: 'left' }} onClick={() => input.current?.click()}>
        <Upload size={20} color="var(--text-muted)" />
        <span className="grow"><span style={{ display: 'block', fontWeight: 600 }}>{file ? file.name : 'Выбрать файл'}</span><span className="dim" style={{ fontSize: 12 }}>{src === 'csv' ? 'Колонки сопоставлю автоматически: название, дата, статус, теги…' : src === 'json' ? 'Файл «Экспорт истории → JSON» из AchieveIt' : 'Экспорт из Google, Apple или Яндекс Календаря'}</span></span>
      </button>
      <input ref={input} type="file" accept={accept} hidden onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />

      {parsed && counts && (
        <>
          <div className="glass g-ink card" style={{ marginTop: 16 }}>
            <div style={{ fontWeight: 700, marginBottom: 10 }}>Что найдено</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8 }}>
              <Stat n={counts.task} l="задач" c="var(--crimson-soft)" />
              <Stat n={counts.meeting} l="встреч" c="var(--blue)" />
              <Stat n={counts.done} l="выполнено" c="var(--mint)" />
            </div>
            {parsed.mapped && <div className="dim" style={{ fontSize: 12, marginTop: 10 }}>Колонки: {parsed.mapped.join(', ') || 'не распознаны — нужна колонка «title» или «Название»'}</div>}
          </div>
          {dups > 0 && (
            <>
              <div className="label" style={{ marginTop: 16 }}>Дубликаты: {dups}</div>
              <Segmented value={dup} onChange={setDup} options={[{ value: 'skip', label: 'Пропустить' }, { value: 'replace', label: 'Заменить' }, { value: 'both', label: 'Оставить оба' }]} />
            </>
          )}
          <div className="glass g-ink settings-card" style={{ marginTop: 16 }}>
            <div className="settings-row" style={{ minHeight: 64 }}>
              <span><span style={{ display: 'block', fontWeight: 600 }}>Начислить XP за прошлое</span><span className="dim" style={{ fontSize: 12 }}>По умолчанию выключено — честный прогресс</span></span>
              <Switch checked={awardXp} onChange={setAwardXp} label="Начислить XP за прошлое" />
            </div>
          </div>
        </>
      )}
    </Sheet>
  );
}
function Stat({ n, l, c }: { n: number; l: string; c: string }) {
  return <div><div className="display num" style={{ fontSize: 22, color: c }}>{n}</div><div className="dim" style={{ fontSize: 12 }}>{l}</div></div>;
}
