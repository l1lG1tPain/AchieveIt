// Блок AkulkaProjects: другие наши приложения, как в остальных продуктах студии.
import { MessageSquare, Send, ArrowUpRight } from 'lucide-react';
import { LINKS, STUDIO } from '../config';

const PRODUCTS: [id: string, name: string, about: string, url: string][] = [
  ['budgetit', 'Budgetit', 'Бюджет с акулкой-помощницей', 'https://budgetit.app/'],
  ['migry', 'Migry', 'Дневник мигрени', 'https://migry-bice.vercel.app/'],
  ['teatimer', 'TeaTimer', 'Таймер гунфу-ча', 'https://teatimer-livid.vercel.app/'],
  ['trackit', 'TrackIt', 'Счёт в настольных играх', 'https://l1lg1tpain.github.io/TrackIt/'],
  ['calmcheck', 'CalmCheck', 'Спокойная проверка дома', 'https://calm-check-nine.vercel.app/'],
  ['hookahub', 'Hookahub', '«IMDb» для кальяна', 'https://hookahhub.netlify.app/'],
  ['akulkin', 'Akulkin', 'Вырасти свою акулку', 'https://akulkin.project-xype.workers.dev/'],
  ['ludomania', 'Ludomania', 'Кликер с автоматами призов · Telegram', 'https://t.me/LUdomania_app_bot'],
];

export function AkulkaBlock() {
  return (
    <section className="glass g-violet card lg" aria-label={STUDIO} style={{ marginTop: 20, padding: 18 }}>
      <a className="row-flex" style={{ gap: 12 }} href={LINKS.projects} target="_blank" rel="noopener noreferrer">
        <img src="/akulka/fin.webp" alt="" width={44} height={44} style={{ borderRadius: 12 }} />
        <span className="grow">
          <span className="display" style={{ display: 'block', fontSize: 16 }}>Akulka Projects</span>
          <span className="muted" style={{ fontSize: 12 }}>Инди-студия маленьких полезных приложений</span>
        </span>
        <ArrowUpRight size={18} />
      </a>
      <div className="chips" style={{ gap: 6, margin: '12px 0' }}>
        {['Без рекламы', 'Работают в браузере', 'Ставятся как приложение'].map((t) => <span key={t} className="tag violet">{t}</span>)}
      </div>
      <div className="list">
        {PRODUCTS.map(([id, name, about, url]) => (
          <a key={id} className="ak-item" href={url} target="_blank" rel="noopener noreferrer">
            <img src={`/akulka/${id}.webp`} alt="" width={48} height={48} loading="lazy" />
            <span className="grow">
              <span style={{ display: 'block', fontWeight: 700, fontSize: 14 }}>{name}</span>
              <span className="muted ellipsis" style={{ display: 'block', fontSize: 12 }}>{about}</span>
            </span>
            <span className="chip sm">Открыть</span>
          </a>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: LINKS.telegram ? '1fr 1fr' : '1fr', gap: 8, marginTop: 12 }}>
        <a className="btn btn-ghost btn-sm" href={LINKS.feedback} target="_blank" rel="noopener noreferrer"><MessageSquare size={16} />Обратная связь</a>
        {LINKS.telegram && <a className="btn btn-ghost btn-sm" href={LINKS.telegram} target="_blank" rel="noopener noreferrer"><Send size={16} />Telegram-канал</a>}
      </div>
    </section>
  );
}
