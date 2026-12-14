import { useEffect, lazy, Suspense } from 'react';
import { Routes, Route, NavLink, useLocation, useNavigate, Navigate, useSearchParams } from 'react-router-dom';
import { Home as HomeIc, CalendarDays, BarChart3, Trophy, Plus, ListTodo } from 'lucide-react';
import { useStore, xpTotal, coinsTotal, liveItems, isOpen } from './store/store';
import { useUI } from './store/ui';
import { applyAppearance, useIsDesktop } from './lib/hooks';
import { startScheduler } from './lib/scheduler';
import { Toasts } from './ui/Toasts';
import { SheetHost } from './screens/sheets/SheetHost';
import { Mascot, ProgressBar, Dot } from './ui/kit';
import { levelFromXp } from './core/levels';
import { todayISO } from './core/dates';
import { HomeScreen } from './screens/Home';
import { initSync } from './sync/sync';
import { ConfirmHost } from './ui/Confirm';
import { configureSound } from './lib/sound';
import { isStandalone, installSeen, markInstallSeen } from './lib/install';
import { DEFAULT_CATEGORIES } from './store/defaults';

const CalendarScreen = lazy(() => import('./screens/Calendar'));
const ReportsScreen = lazy(() => import('./screens/Reports'));
const AchievementsScreen = lazy(() => import('./screens/Achievements'));
const ProfileScreen = lazy(() => import('./screens/Profile'));
const InboxScreen = lazy(() => import('./screens/Inbox'));
const AuthScreen = lazy(() => import('./screens/Auth'));
const FocusScreen = lazy(() => import('./screens/Focus'));
const TaskDetailScreen = lazy(() => import('./screens/TaskDetail'));
const BacklogScreen = lazy(() => import('./screens/Backlog'));

export function App() {
  const ready = useStore((s) => s.ready);
  const init = useStore((s) => s.init);
  const settings = useStore((s) => s.settings);
  const loc = useLocation();
  const nav = useNavigate();
  const desktop = useIsDesktop();
  const [params, setParams] = useSearchParams();
  const openSheet = useUI((s) => s.openSheet);

  useEffect(() => { void init().then(() => { startScheduler(); void initSync(); }); }, [init]);
  useEffect(() => {
    applyAppearance(settings.theme, settings.accent, settings.glass);
    if (settings.theme !== 'auto') return;
    const m = window.matchMedia('(prefers-color-scheme: dark)');
    const fn = () => applyAppearance(settings.theme, settings.accent, settings.glass);
    m.addEventListener('change', fn);
    return () => m.removeEventListener('change', fn);
  }, [settings.theme, settings.accent, settings.glass]);
  useEffect(() => {
    const neon = settings.appIcon === 'neon';
    document.getElementById('fav32')?.setAttribute('href', neon ? '/icons-neon/favicon-32.png' : '/icons/favicon-32.png');
    document.getElementById('apple-icon')?.setAttribute('href', neon ? '/icons-neon/apple-touch-icon.png' : '/icons/apple-touch-icon.png');
  }, [settings.appIcon]);
  useEffect(() => { configureSound(settings.sound, settings.endSound, settings.sfxPack ?? 'soft'); }, [settings.sound, settings.endSound, settings.sfxPack]);
  // iOS игнорирует user-scalable=no — глушим жест щипка
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault();
    document.addEventListener('gesturestart', stop);
    return () => document.removeEventListener('gesturestart', stop);
  }, []);
  // первый запуск → экран входа с «Пропустить»
  useEffect(() => {
    if (ready && !settings.onboarded && loc.pathname !== '/auth') nav('/auth', { replace: true });
  }, [ready, settings.onboarded, loc.pathname, nav]);
  // ярлыки PWA: /?new=task
  useEffect(() => {
    const k = params.get('new');
    if (ready && k && settings.onboarded) { openSheet({ type: 'new', kind: k as 'task' }); params.delete('new'); setParams(params, { replace: true }); }
  }, [ready, params, settings.onboarded, openSheet, setParams]);
  // один раз предлагаем установить — на телефоне, на главной
  useEffect(() => {
    if (!ready || !settings.onboarded || desktop || loc.pathname !== '/' || isStandalone() || installSeen()) return;
    const t = setTimeout(() => { if (useUI.getState().sheets.length === 0) { markInstallSeen(); openSheet({ type: 'install' }); } }, 2500);
    return () => clearTimeout(t);
  }, [ready, settings.onboarded, desktop, loc.pathname, openSheet]);
  // горячие клавиши на ПК: N — новая задача
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input,textarea,select,[contenteditable]')) return;
      if ((e.key === 'n' || e.key === 'т') && !e.metaKey && !e.ctrlKey && useUI.getState().sheets.length === 0) { e.preventDefault(); openSheet({ type: 'new', kind: 'task' }); }
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [openSheet]);

  if (!ready) return <Splash />;

  const bare = loc.pathname.startsWith('/focus') || loc.pathname === '/auth';
  const routes = (
    <Suspense fallback={<Skeleton />}>
      <Routes>
        <Route path="/" element={<HomeScreen />} />
        <Route path="/calendar" element={<CalendarScreen />} />
        <Route path="/reports" element={<ReportsScreen />} />
        <Route path="/achievements" element={<AchievementsScreen />} />
        <Route path="/profile" element={<ProfileScreen />} />
        <Route path="/inbox" element={<InboxScreen />} />
        <Route path="/auth" element={<AuthScreen />} />
        <Route path="/focus/:id" element={<FocusScreen />} />
        <Route path="/task/:id" element={<TaskDetailScreen />} />
        <Route path="/backlog" element={<BacklogScreen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );

  return (
    <div className="app">
      {desktop && !bare ? (
        <div className="desk">
          <Sidebar />
          <main className="desk-main">{routes}</main>
        </div>
      ) : (
        <>
          <main>{routes}</main>
          {!bare && <BottomNav />}
        </>
      )}
      <SheetHost />
      <Toasts />
      <ConfirmHost />
    </div>
  );
}

function BottomNav() {
  const loc = useLocation();
  const openSheet = useUI((s) => s.openSheet);
  const showFab = loc.pathname === '/';
  const tabs = [
    { to: '/', icon: HomeIc, label: 'Главная' },
    { to: '/calendar', icon: CalendarDays, label: 'Календарь' },
    { to: '/reports', icon: BarChart3, label: 'Отчёты' },
    { to: '/achievements', icon: Trophy, label: 'Достижения' },
  ];
  if (!['/', '/calendar', '/reports', '/achievements', '/backlog'].includes(loc.pathname)) return null;
  return (
    <>
      {showFab && (
        <button className="fab" aria-label="Создать" onClick={() => openSheet({ type: 'new', kind: 'task' })}><Plus size={28} strokeWidth={2.2} /></button>
      )}
      <nav className="bottom-nav glass-bar" aria-label="Основное меню">
        {tabs.map((t) => (
          <NavLink key={t.to} to={t.to} end aria-label={t.label} className={({ isActive }) => (isActive ? 'active' : '')}>
            <t.icon size={22} strokeWidth={2} />
          </NavLink>
        ))}
      </nav>
    </>
  );
}

function Sidebar() {
  const openSheet = useUI((s) => s.openSheet);
  const s = useStore();
  const items = liveItems(s);
  const today = todayISO();
  const todayOpen = items.filter((i) => i.date === today && isOpen(i)).length;
  const backlog = items.filter((i) => isOpen(i) && (!i.date || i.date > today)).length;
  const lv = levelFromXp(xpTotal(s));
  const cats = s.settings.userCategories;
  const catCounts = new Map<string, number>();
  for (const i of items) if (i.category && isOpen(i)) catCounts.set(i.category, (catCounts.get(i.category) ?? 0) + 1);
  const catList = [...cats, ...DEFAULT_CATEGORIES].filter((c, i, a) => a.findIndex((x) => x.name === c.name) === i && catCounts.has(c.name));
  const links = [
    { to: '/', icon: HomeIc, label: 'Сегодня', cnt: todayOpen },
    { to: '/calendar', icon: CalendarDays, label: 'Календарь' },
    { to: '/backlog', icon: ListTodo, label: 'Бэклог', cnt: backlog },
    { to: '/reports', icon: BarChart3, label: 'Отчёты' },
    { to: '/achievements', icon: Trophy, label: 'Достижения' },
  ];
  return (
    <aside className="sidebar" aria-label="Меню">
      <NavLink to="/" className="brand"><Mascot size={34} /><span className="hide-collapsed">AchieveIt</span></NavLink>
      <button className="btn btn-hot hide-collapsed" style={{ height: 48, borderRadius: 16, marginBottom: 14, boxShadow: '0 10px 30px var(--accent-glow)' }} onClick={() => openSheet({ type: 'new', kind: 'task' })}>
        <Plus size={18} /> Создать <span className="badge" style={{ background: 'rgba(26,4,8,.18)', height: 18 }}>N</span>
      </button>
      <button className="icon-btn show-collapsed" aria-label="Создать" style={{ width: 52, height: 52, borderRadius: 16, background: 'var(--accent)', color: 'var(--accent-ink)', marginBottom: 10 }} onClick={() => openSheet({ type: 'new', kind: 'task' })}><Plus size={22} /></button>
      {links.map((l) => (
        <NavLink key={l.to} to={l.to} end className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`} aria-label={l.label}>
          <l.icon size={20} strokeWidth={1.9} /><span className="lbl">{l.label}</span>{l.cnt ? <span className="cnt">{l.cnt}</span> : null}
        </NavLink>
      ))}
      {catList.length > 0 && (
        <div className="hide-collapsed" style={{ marginTop: 18 }}>
          <div style={{ fontSize: 12, color: 'var(--text-dim)', fontWeight: 600, padding: '0 14px 8px' }}>Категории</div>
          {catList.map((c) => (
            <div key={c.name} className="side-link" style={{ height: 40 }}><Dot color={c.color} square size={8} /><span className="lbl">{c.name}</span><span className="cnt">{catCounts.get(c.name)}</span></div>
          ))}
        </div>
      )}
      <div style={{ flex: 1 }} />
      <NavLink to="/profile" className="card glass g-violet hide-collapsed" style={{ borderRadius: 20, padding: 14 }}>
        <div style={{ fontSize: 12, fontWeight: 600 }}>{lv.rankLabel} · Lv {lv.level}</div>
        <div style={{ margin: '10px 0 8px' }}><ProgressBar pct={lv.pct} color="var(--amber)" height={5} /></div>
        <div className="muted num" style={{ fontSize: 11 }}>{lv.into} / {lv.need} XP · {coinsTotal(s).toLocaleString('ru')} монет</div>
      </NavLink>
    </aside>
  );
}


function Splash() {
  return (
    <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <img src="/mascot.webp" alt="AchieveIt" width={84} height={84} style={{ borderRadius: 24, animation: 'pulse 1.4s infinite' }} />
    </div>
  );
}
function Skeleton() {
  return (
    <div className="screen pad" aria-busy="true">
      <div className="skeleton" style={{ height: 64, marginTop: 16 }} />
      <div className="skeleton" style={{ height: 200, marginTop: 16, borderRadius: 28 }} />
      <div className="skeleton" style={{ height: 120, marginTop: 12 }} />
    </div>
  );
}
