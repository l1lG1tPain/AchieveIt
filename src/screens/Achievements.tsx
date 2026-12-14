// Достижения: уровень, ранги, циклы, звания, свои награды (screens 08, 31).
import { useState } from 'react';
import { Coins, Check, Flame, Users, Timer, Lock, Zap, Sunrise, Coffee, Target, Swords, Trash2 } from 'lucide-react';
import { useStore, xpTotal, coinsTotal, streakOf, liveItems, itemsForDate } from '../store/store';
import { useUI } from '../store/ui';
import { levelFromXp, RANKS, nextRank, TIER_COLOR, TIER_LABEL } from '../core/levels';
import { streakMultiplier, XP } from '../core/xp';
import { todayISO, startOfWeek, addDays, startOfMonth, daysInMonth, MONTHS, fromISO, diffDays, plural, fmtDayMonth } from '../core/dates';
import { sprintEnd, sprintResult } from '../core/logic';
import { computeTitles } from '../store/titles';
import { Mascot, ProgressBar } from '../ui/kit';
import { SmartHeader } from '../ui/SmartHeader';

const TRACK_ICON: Record<string, typeof Check> = {
  'Задачи': Check, 'Встречи': Users, 'Серия (дней подряд)': Flame, 'Часы фокуса': Timer, 'Спринты ≥ 80%': Target,
  'Задачи сложности 5': Swords, 'Месяцы вовремя ≥ 90%': Zap, 'Задачи до 9:00': Sunrise, 'Перерывы по совету': Coffee,
};

export default function AchievementsScreen() {
  const s = useStore();
  const openSheet = useUI((x) => x.openSheet);
  const [allTitles, setAllTitles] = useState(false);
  const xp = xpTotal(s);
  const coins = coinsTotal(s);
  const lv = levelFromXp(xp);
  const st = streakOf(s);
  const nr = nextRank(lv.level);
  const today = todayISO();
  const items = liveItems(s);

  // циклы
  const dayItems = itemsForDate(s.items, today);
  const dayDone = dayItems.filter((i) => i.status === 'done').length;
  const wFrom = startOfWeek(today, s.settings.weekStart), wTo = addDays(wFrom, 6);
  const wTasks = items.filter((i) => i.kind === 'task' && i.date && i.date >= wFrom && i.date <= wTo);
  const wDone = wTasks.filter((i) => i.status === 'done').length;
  const mFrom = startOfMonth(today), mTo = addDays(mFrom, daysInMonth(today) - 1);
  const mTasks = items.filter((i) => i.kind === 'task' && i.date && i.date >= mFrom && i.date <= mTo);
  const mDone = mTasks.filter((i) => i.status === 'done').length;
  const sp = s.sprints.find((x) => !x.finishedAt && today >= x.startDate && today <= sprintEnd(x));
  const spr = sp ? sprintResult(sp, items, today) : null;

  const titles = computeTitles(s);
  const earnedCount = titles.filter((t) => t.earned).length;
  const shown = allTitles ? titles : (() => {
    const byTrack = new Map<string, typeof titles>();
    for (const t of titles) byTrack.set(t.track, [...(byTrack.get(t.track) ?? []), t]);
    const out: typeof titles = [];
    for (const list of byTrack.values()) {
      const earned = list.filter((t) => t.earned);
      if (earned.length) out.push(earned[earned.length - 1]);
      const next = list.find((t) => !t.earned);
      if (next) out.push(next);
    }
    return out.sort((a, b) => Number(b.earned) - Number(a.earned)).slice(0, 9);
  })();

  return (
    <div className="screen">
      <SmartHeader><header className="between" style={{ padding: '16px 16px 14px' }}>
        <h1 className="screen-title">Достижения</h1>
        <span className="glass g-amber row-flex num" style={{ whiteSpace: 'nowrap', flex: 'none', gap: 6, height: 36, padding: '0 14px', borderRadius: 18, fontSize: 13, fontWeight: 700, color: 'var(--amber)' }}><Coins size={15} />{coins.toLocaleString('ru')} {plural(coins, ['монета', 'монеты', 'монет'])}</span>
      </header></SmartHeader>

      <div className="pad col" style={{ gap: 12 }}>
        <section className="glass g-crimson card lg" style={{ padding: 18 }}>
          <div className="row-flex" style={{ gap: 16 }}>
            <div className="rel" style={{ flex: 'none' }}>
              <Mascot size={78} style={{ borderRadius: 22, boxShadow: '0 10px 30px rgba(0,0,0,.4)' }} />
              <span className="num" style={{ position: 'absolute', bottom: -6, right: -6, background: 'var(--amber)', color: 'var(--amber-ink)', fontFamily: 'var(--font-display)', fontSize: 13, fontWeight: 700, padding: '3px 8px', borderRadius: 10, border: '2px solid #1A1216' }}>{lv.level}</span>
            </div>
            <div className="grow">
              <div className="muted" style={{ fontSize: 12 }}>Ранг {lv.rank.no} из 12{lv.division ? ` · дивизион ${lv.division}` : ''}</div>
              <div className="display" style={{ fontSize: 26, margin: '4px 0' }}>{lv.rankLabel}</div>
              <div className="muted num" style={{ fontSize: 12 }}>{xp.toLocaleString('ru')} XP всего{nr ? ` · ${nr.name} на ${nr.levels[0]} ур.` : ' · вершина'}</div>
            </div>
          </div>
          <div className="between" style={{ marginTop: 16, fontSize: 12 }}><span className="muted">До {lv.level + 1} уровня</span><span className="num" style={{ fontWeight: 700 }}>{lv.into} / {lv.need} XP</span></div>
          <div style={{ margin: '8px 0' }}><ProgressBar pct={lv.pct} color="var(--amber)" height={8} /></div>
          <div className="between dim" style={{ fontSize: 11 }}>
            <span>{streakMultiplier(st.days) > 1 ? `Множитель серии ×${streakMultiplier(st.days)} активен` : `Множитель ×1.1 — с 7 дней серии (${st.days}/7)`}</span>
            {nr && <span>{nr.name} через {nr.levels[0] - lv.level} ур.</span>}
          </div>
        </section>

        <div className="between" style={{ marginTop: 10 }}><h2 className="section-title">Путь в глубину</h2><span className="muted" style={{ fontSize: 12 }}>1 → 333 ур.</span></div>
        <div className="hscroll" style={{ display: 'flex', gap: 8, margin: '0 -16px', padding: '0 16px 4px' }} ref={(el) => { if (el) { const cur = el.querySelector('[data-cur="1"]') as HTMLElement | null; if (cur && el.scrollLeft === 0) el.scrollLeft = Math.max(0, cur.offsetLeft - 120); } }}>
          {RANKS.map((r) => {
            const cur = r.no === lv.rank.no;
            const passed = r.no < lv.rank.no;
            return (
              <div key={r.no} data-cur={cur ? '1' : '0'} className={cur ? 'g-hot' : 'glass g-ink'} style={{ flex: 'none', width: 118, borderRadius: 20, padding: 14, opacity: passed || cur ? 1 : 0.6 }}>
                <div className="display num" style={{ fontSize: 13, color: cur ? undefined : r.color }}>{String(r.no).padStart(2, '0')}</div>
                <div style={{ fontWeight: 700, fontSize: 14, marginTop: 6 }}>{r.name}</div>
                <div style={{ fontSize: 11, opacity: 0.75, marginTop: 2 }}>{r.levels[0] === r.levels[1] ? `${r.levels[0]} ур.` : `${r.levels[0]}–${r.levels[1]} ур.`}</div>
                {passed && <Check size={14} style={{ marginTop: 6, color: 'var(--mint)' }} />}
              </div>
            );
          })}
        </div>

        <h2 className="section-title" style={{ marginTop: 12 }}>Циклы</h2>
        <Cycle title="День закрыт" sub={`Все задачи дня · сегодня ${dayDone} из ${dayItems.length}`} xp={XP.dayClosed} pct={dayItems.length ? dayDone / dayItems.length : 0} right={`${dayItems.length ? Math.round((dayDone / dayItems.length) * 100) : 0}%`} color="var(--crimson)" />
        <Cycle title="Неделя" sub={`≥ 80% плана · ещё ${diffDays(today, wTo)} ${plural(diffDays(today, wTo), ['день', 'дня', 'дней'])}`} xp={XP.week80} pct={wTasks.length ? wDone / wTasks.length : 0} right={`${wDone} / ${wTasks.length}`} color="var(--crimson)" />
        {sp && spr && <Cycle title={`Спринт «${sp.name}» · ${sp.lengthWeeks} недели`} sub={`≥ ${sp.goalPct}% плана · до ${fmtDayMonth(sprintEnd(sp))}`} xp={spr.bonus} pct={spr.total ? spr.done / spr.total : 0} right={`${spr.done} / ${spr.total}`} color="var(--blue)" />}
        <Cycle title={`Месяц · ${MONTHS[fromISO(today).getMonth()].toLowerCase()}`} sub={`≥ 80% плана · ещё ${diffDays(today, mTo)} ${plural(diffDays(today, mTo), ['день', 'дня', 'дней'])}`} xp={XP.month80} pct={mTasks.length ? mDone / mTasks.length : 0} right={`${mDone} / ${mTasks.length}`} color="var(--amber)" />

        <div className="between" style={{ marginTop: 12 }}><h2 className="section-title">Звания</h2><button className="muted" style={{ fontSize: 12 }} onClick={() => setAllTitles(!allTitles)}>{earnedCount} из 36 · {allTitles ? 'свернуть' : 'все'}</button></div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 8 }}>
          {shown.map((t) => {
            const Ic = TRACK_ICON[t.track] ?? Check;
            const c = TIER_COLOR[t.tier];
            return (
              <div key={t.track + t.tier} className="glass g-ink" style={{ borderRadius: 20, padding: '16px 8px 12px', textAlign: 'center', opacity: t.earned ? 1 : 0.75 }} title={`${t.track}, ${TIER_LABEL[t.tier]}`}>
                <span style={{ width: 46, height: 46, borderRadius: 14, margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', border: `1.5px solid ${t.earned ? c : 'var(--line)'}`, color: t.earned ? c : 'var(--text-dim)', background: t.earned ? 'rgba(255,255,255,.03)' : 'transparent' }}>
                  {t.earned ? <Ic size={20} /> : t.value === 0 ? <Lock size={18} /> : <Ic size={20} />}
                </span>
                <div style={{ fontWeight: 700, fontSize: 13, marginTop: 10 }} className="ellipsis">{t.title}</div>
                <div className="dim num" style={{ fontSize: 11, marginTop: 2 }}>{t.earned ? t.desc : `${Math.min(t.value, t.threshold)} / ${t.threshold}`}</div>
              </div>
            );
          })}
        </div>

        <div className="between" style={{ marginTop: 12 }}><h2 className="section-title">Свои награды</h2><button style={{ color: 'var(--crimson-soft)', fontWeight: 600, fontSize: 13 }} onClick={() => openSheet({ type: 'reward' })}>+ Добавить</button></div>
        {s.rewards.filter((r) => !r.claimedAt).length === 0 && <div className="glass g-ink card muted" style={{ fontSize: 13 }}>Придумай, чем себя порадовать: «Вечер сериала — 400 монет». Монеты = 20% от XP.</div>}
        {s.rewards.filter((r) => !r.claimedAt).map((r, i) => {
          const can = coins >= r.cost;
          return (
            <div key={r.id} className={`glass ${i % 2 ? 'g-amber' : 'g-violet'} card`} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div className="grow">
                <div style={{ fontWeight: 700 }}>{r.title}</div>
                {can ? <div className="muted num" style={{ fontSize: 12 }}>{r.cost.toLocaleString('ru')} монет</div> : (
                  <div className="row-flex" style={{ gap: 10, marginTop: 8 }}><div className="grow"><ProgressBar pct={coins / r.cost} color="var(--amber)" height={5} /></div><span className="muted num" style={{ fontSize: 11 }}>{coins.toLocaleString('ru')} / {r.cost.toLocaleString('ru')}</span></div>
                )}
              </div>
              {can ? <button className="btn btn-primary btn-sm" onClick={() => s.claimReward(r.id)}>Забрать</button> : <span className="muted" style={{ fontSize: 12, fontWeight: 600 }}>Копим</span>}
              <button aria-label="Удалить награду" onClick={() => s.deleteReward(r.id)}><Trash2 size={15} color="var(--text-dim)" /></button>
            </div>
          );
        })}
        {s.rewards.some((r) => r.claimedAt) && <div className="dim" style={{ fontSize: 12, textAlign: 'center' }}>Получено наград: {s.rewards.filter((r) => r.claimedAt).length}</div>}
      </div>
    </div>
  );
}

function Cycle({ title, sub, xp, pct, right, color }: { title: string; sub: string; xp: number; pct: number; right: string; color: string }) {
  return (
    <div className="glass g-ink card" style={{ padding: 16 }}>
      <div className="between" style={{ alignItems: 'flex-start' }}>
        <div><div style={{ fontWeight: 700, fontSize: 15 }}>{title}</div><div className="dim" style={{ fontSize: 12 }}>{sub}</div></div>
        <span className="badge num" style={{ background: 'rgba(255,181,71,.15)', color: 'var(--amber)', height: 26, padding: '0 9px' }}>+{xp} XP</span>
      </div>
      <div className="row-flex" style={{ gap: 12, marginTop: 12 }}><div className="grow"><ProgressBar pct={pct} color={color} height={5} /></div><span className="muted num" style={{ fontSize: 12 }}>{right}</span></div>
    </div>
  );
}
