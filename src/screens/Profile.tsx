// Профиль и настройки (screen 10).
import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Pencil, ArrowRight, ChevronRight, Lock, Check } from 'lucide-react';
import { useStore, xpTotal, streakOf, liveItems } from '../store/store';
import { useUI, toast, askConfirm } from '../store/ui';
import { useBreak } from '../store/brk';
import { isStandalone } from '../lib/install';
import { AkulkaBlock } from '../ui/AkulkaBlock';
import { Picker, type PickRequest } from '../ui/pickers';
import { END_SOUNDS, SFX_PACKS, playEnd, play, preview } from '../lib/sound';
import { levelFromXp, NEON_LEVEL } from '../core/levels';
import { MONTHS_GEN, fromISO, toISO, plural } from '../core/dates';
import { focusElapsedMs } from '../core/logic';
import { Segmented, Switch, Mascot } from '../ui/kit';
import { ACCENTS } from '../store/defaults';
import { currentTitle } from '../store/titles';
import { exportCSV, exportJSON, download } from '../lib/io';
import { APP_VERSION, STUDIO } from '../config';
import { useAuth, signOut, syncNow, syncEnabled } from '../sync/sync';
import { SmartHeader } from '../ui/SmartHeader';

export default function ProfileScreen() {
  const s = useStore();
  const nav = useNavigate();
  const openSheet = useUI((x) => x.openSheet);
  const auth = useAuth();
  const st = s.settings;
  const [editName, setEditName] = useState(false);
  const [req, setReq] = useState<PickRequest | null>(null);
  const [name, setName] = useState(st.name);
  const [username, setUsername] = useState(st.username);
  const lv = levelFromXp(xpTotal(s));
  const streak = streakOf(s);
  const items = liveItems(s);
  const doneTasks = items.filter((i) => i.kind === 'task' && i.status === 'done').length;
  const focusH = Math.round(items.reduce((a, i) => a + focusElapsedMs(i.focus), 0) / 3600000);
  const title = currentTitle(s);
  const since = fromISO(toISO(new Date(st.createdAt)));
  const neonUnlocked = lv.level >= NEON_LEVEL;

  async function togglePush(v: boolean) {
    if (v) {
      if (typeof Notification === 'undefined') { toast.support('Пуши недоступны', 'Этот браузер не поддерживает уведомления. На iPhone установи AchieveIt на экран «Домой».'); return; }
      const p = await Notification.requestPermission();
      if (p !== 'granted') { toast.support('Доступ не выдан', 'Разреши уведомления для сайта в настройках браузера.'); return; }
    }
    await s.updateSettings({ push: v });
  }
  const cycleTimer = () => { const opts = [25, 50, 90]; s.updateSettings({ defaultTimerMin: opts[(opts.indexOf(st.defaultTimerMin) + 1) % opts.length] }); };
  const cycleBreak = () => { const opts: typeof st.defaultBreak[] = ['smart', 5, 10, 15]; s.updateSettings({ defaultBreak: opts[(opts.indexOf(st.defaultBreak) + 1) % opts.length] }); };

  return (
    <div className="screen">
      <SmartHeader><header className="topbar">
        <button className="icon-btn" aria-label="Назад" onClick={() => (history.length > 1 ? nav(-1) : nav('/'))}><ArrowLeft size={20} /></button>
        <h1>Профиль</h1><span style={{ width: 44 }} />
      </header></SmartHeader>
      <div className="pad col" style={{ gap: 4 }}>
        <section className="glass g-crimson card lg" style={{ padding: 18 }}>
          <div className="row-flex" style={{ gap: 14, alignItems: 'flex-start' }}>
            <Mascot size={64} style={{ borderRadius: 18, flex: 'none' }} />
            <div className="grow">
              {editName ? (
                <div className="col" style={{ gap: 6 }}>
                  <input className="field" style={{ padding: '8px 12px' }} value={name} onChange={(e) => setName(e.target.value)} aria-label="Имя" autoFocus />
                  <input className="field" style={{ padding: '8px 12px' }} value={username} onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))} placeholder="username" aria-label="Имя пользователя" />
                </div>
              ) : (
                <>
                  <div className="display ellipsis" style={{ fontSize: 20 }}>{st.name || 'Ваше имя'}</div>
                  <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{st.username ? `@${st.username}` : auth.email ?? 'без аккаунта'} · с {MONTHS_GEN[since.getMonth()]} {since.getFullYear()}</div>
                  <div style={{ fontSize: 12, color: 'var(--amber)', marginTop: 2 }}>{lv.rankLabel} · Lv {lv.level}{title ? ` · звание «${title.title}»` : ''}</div>
                </>
              )}
            </div>
            <button className="icon-btn sm" aria-label={editName ? 'Сохранить имя' : 'Изменить имя'} onClick={async () => { if (editName) await s.updateSettings({ name: name.trim() || 'Ваше имя', username }); setEditName(!editName); }}>{editName ? <Check size={16} /> : <Pencil size={16} />}</button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8, margin: '18px 0 16px' }}>
            <Big n={doneTasks} l={plural(doneTasks, ['задача', 'задачи', 'задач'])} />
            <Big n={focusH} u="ч" l="фокуса" />
            <Big n={streak.days} l={`${plural(streak.days, ['день', 'дня', 'дней'])} серии`} />
          </div>
          <Link to="/achievements" className="btn btn-primary btn-block" style={{ height: 48 }}>Достижения и звания <ArrowRight size={16} /></Link>
        </section>

        <div className="group-label">Оформление</div>
        <section className="glass g-ink settings-card" style={{ padding: '14px 16px' }}>
          <div className="label">Тема</div>
          <Segmented value={st.theme} onChange={(v) => s.updateSettings({ theme: v })} options={[{ value: 'dark', label: 'Тёмная' }, { value: 'light', label: 'Светлая' }, { value: 'auto', label: 'Как в системе' }]} />
          <div className="label" style={{ marginTop: 16 }}>Акцент</div>
          <div className="row-flex" style={{ gap: 12 }}>
            {ACCENTS.map((c) => (
              <button key={c} aria-label={`Акцент ${c}`} aria-pressed={st.accent === c} onClick={() => s.updateSettings({ accent: c })}
                style={{ width: 40, height: 40, borderRadius: 20, background: c, boxShadow: st.accent === c ? `0 0 0 3px var(--bg), 0 0 0 5px ${c}` : 'none' }} />
            ))}
          </div>
          <div className="label" style={{ marginTop: 16 }}>Иконка приложения</div>
          <div className="row-flex" style={{ gap: 12 }}>
            <button aria-pressed={st.appIcon === 'warm'} aria-label="Тёплая иконка" onClick={() => s.updateSettings({ appIcon: 'warm' })} style={{ borderRadius: 16, padding: 2, border: st.appIcon === 'warm' ? '2px solid var(--text)' : '2px solid transparent' }}><Mascot neon={false} size={52} /></button>
            <button aria-pressed={st.appIcon === 'neon'} aria-label="Неоновая иконка" disabled={!neonUnlocked} onClick={() => s.updateSettings({ appIcon: 'neon' })} style={{ borderRadius: 16, padding: 2, border: st.appIcon === 'neon' ? '2px solid var(--text)' : '2px solid transparent', opacity: 1, position: 'relative' }}>
              <Mascot neon size={52} style={{ filter: neonUnlocked ? 'none' : 'grayscale(.6) brightness(.6)' }} />
              {!neonUnlocked && <Lock size={16} style={{ position: 'absolute', inset: 0, margin: 'auto' }} />}
            </button>
            {!neonUnlocked && <span className="dim" style={{ fontSize: 12 }}>Неон откроется<br />на ранге «Молот»</span>}
          </div>
          <div className="between" style={{ marginTop: 16 }}>
            <span><span style={{ display: 'block', fontWeight: 600 }}>Стеклянные карточки</span><span className="dim" style={{ fontSize: 12 }}>Градиент и свечение в блоках</span></span>
            <Switch checked={st.glass} onChange={(v) => s.updateSettings({ glass: v })} label="Стеклянные карточки" />
          </div>
        </section>

        <div className="group-label">Фокус и уведомления</div>
        <section className="glass g-ink settings-card">
          <div className="settings-row"><span>Пуш-напоминания</span><Switch checked={st.push} onChange={togglePush} label="Пуш-напоминания" /></div>
          <div className="settings-row"><span>Тихие часы</span>
            <span className="val num">
              <button className="chip sm num" aria-label="Тихие часы с" onClick={() => setReq({ kind: 'time', title: 'Тихие часы с', value: st.quietFrom, onDone: (v) => v && void s.updateSettings({ quietFrom: v }) })}>{st.quietFrom}</button> –
              <button className="chip sm num" aria-label="Тихие часы до" onClick={() => setReq({ kind: 'time', title: 'Тихие часы до', value: st.quietTo, onDone: (v) => v && void s.updateSettings({ quietTo: v }) })}>{st.quietTo}</button>
            </span></div>
          <div className="settings-row"><span>Звуки</span><Switch checked={st.sound} onChange={(v) => s.updateSettings({ sound: v })} label="Звуки" /></div>
          {st.sound && (
            <>
            <div className="settings-row" style={{ flexWrap: 'wrap', paddingBlock: 10 }}><span>Стиль звуков</span>
              <span className="chips" style={{ gap: 6 }}>
                {SFX_PACKS.map((x) => <button key={x.value} className="chip sm" aria-pressed={(st.sfxPack ?? 'soft') === x.value} onClick={() => { void s.updateSettings({ sfxPack: x.value }); preview('done', x.value); }}>{x.label}</button>)}
              </span>
            </div>
            <div className="settings-row" style={{ flexWrap: 'wrap', paddingBlock: 10 }}><span>Конец таймера и перерыва</span>
              <span className="chips" style={{ gap: 6 }}>
                {END_SOUNDS.map((x) => <button key={x.value} className="chip sm" aria-pressed={st.endSound === x.value} onClick={() => { void s.updateSettings({ endSound: x.value }); playEnd(x.value); }}>{x.label}</button>)}
              </span>
            </div>
            </>
          )}
          <button className="settings-row" onClick={cycleTimer}><span>Таймер по умолчанию</span><span className="val">{st.defaultTimerMin} мин</span></button>
          <button className="settings-row" onClick={cycleBreak}><span>Перерыв по умолчанию</span><span className="val">{st.defaultBreak === 'smart' ? 'Умный · 5–15 мин' : `${st.defaultBreak} мин`}</span></button>
          <button className="settings-row" onClick={() => s.updateSettings({ weekStart: st.weekStart === 1 ? 0 : 1 })}><span>Начало недели</span><span className="val">{st.weekStart === 1 ? 'Понедельник' : 'Воскресенье'}</span></button>
        </section>

        <div className="group-label">Аккаунт</div>
        <section className="glass g-ink settings-card">
          <div className="settings-row"><span>Почта</span><span className="val">{auth.email ?? 'не указана'}</span></div>
          <button className="settings-row" onClick={() => nav('/auth')}><span>Вход и синхронизация</span><span className="val">{auth.email ? 'вошли' : syncEnabled ? 'войти' : 'локально'}<ChevronRight size={16} /></span></button>
          {auth.email && <button className="settings-row" onClick={() => void syncNow(true)}><span>Синхронизировать сейчас</span><span className="val">{st.lastSyncAt ? new Date(st.lastSyncAt).toLocaleString('ru', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'}</span></button>}
          <div className="settings-row"><span>Устройства</span><span className="val">{auth.email ? 'Телефон · ПК' : 'Только это'}</span></div>
          <div className="settings-row"><span>Google Календарь</span><span className="badge" style={{ background: 'rgba(110,160,255,.16)', color: 'var(--blue-soft)' }}>скоро</span></div>
          <div className="settings-row"><span>Экспорт истории</span>
            <span className="row-flex" style={{ gap: 6 }}>
              <button className="chip sm" onClick={() => { download(`achieveit-${toISO(new Date())}.csv`, exportCSV(s), 'text/csv;charset=utf-8'); play('success'); }}>CSV</button>
              <button className="chip sm" onClick={() => { download(`achieveit-backup-${toISO(new Date())}.json`, exportJSON(s), 'application/json'); play('success'); }}>JSON</button>
            </span></div>
          <button className="settings-row" onClick={() => openSheet({ type: 'import' })}><span>Импорт данных</span><span className="val">CSV · JSON · .ics<ChevronRight size={16} /></span></button>
          <button className="settings-row" style={{ color: 'var(--crimson-soft)' }} onClick={async () => {
            if (!(await askConfirm(auth.email ? 'Удалить данные с устройства?' : 'Стереть все данные?', auth.email ? 'Данные в облаке останутся, пока вы не удалите аккаунт.' : 'Задачи, история и XP пропадут. Это нельзя отменить.', 'Стереть'))) return;
            useBreak.getState().cancel(); await s.wipe(); toast.info('Данные стёрты'); nav('/');
          }}>{auth.email ? 'Удалить данные с устройства' : 'Стереть все данные'}</button>
        </section>

        {!isStandalone() && (
          <button className="glass g-crimson card lg row-flex" style={{ gap: 14, marginTop: 20, width: '100%', textAlign: 'left' }} onClick={() => openSheet({ type: 'install' })}>
            <Mascot size={52} style={{ borderRadius: 15, flex: 'none' }} />
            <span className="grow"><span className="display" style={{ display: 'block', fontSize: 15 }}>Установить приложение</span><span className="muted" style={{ fontSize: 12 }}>Иконка на экране и работа без сети</span></span>
            <ChevronRight size={18} />
          </button>
        )}
        <AkulkaBlock />

        {auth.email && <button className="btn btn-ghost btn-block" style={{ marginTop: 16 }} onClick={async () => { await signOut(); play('logout'); toast.info('Вы вышли', 'Данные остались на этом устройстве'); }}>Выйти</button>}
        <div className="dim" style={{ textAlign: 'center', fontSize: 12, margin: '16px 0' }}>AchieveIt {APP_VERSION} · сделано в {STUDIO}</div>
      </div>
      <Picker req={req} onClose={() => setReq(null)} />
    </div>
  );
}
function Big({ n, u, l }: { n: number; u?: string; l: string }) {
  return <div><div className="display num" style={{ fontSize: 22 }}>{n}{u && <span className="unit" style={{ fontSize: 12, marginLeft: 3 }}>{u}</span>}</div><div className="muted" style={{ fontSize: 12 }}>{l}</div></div>;
}
