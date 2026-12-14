// Вход и синхронизация через Supabase (необязательно).
// Без VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY приложение работает полностью локально.
//
// Модель: local-first. Каждая запись (задача, событие, спринт, XP, награда, уведомление, настройки)
// хранится в таблице achieveit_docs как JSON-документ. Слияние — по id, побеждает последнее изменение
// (поле ts в документе). Схема — supabase/schema.sql.
// Что скачивать, решает серверное время записи (server_at), а не ts: запись с телефона может
// попасть в облако намного позже, чем была изменена.
import { create } from 'zustand';
import type { SupabaseClient, Session } from '@supabase/supabase-js';
import { db } from '../db/db';
import { useStore } from '../store/store';
import { toast, askConfirm } from '../store/ui';
import { useBreak } from '../store/brk';
import { play } from '../lib/sound';

const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const syncEnabled = !!(URL && KEY);

let client: SupabaseClient | null = null;
async function sb(): Promise<SupabaseClient | null> {
  if (!syncEnabled) return null;
  if (!client) {
    const { createClient } = await import('@supabase/supabase-js');
    client = createClient(URL!, KEY!, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  }
  return client;
}

interface AuthState { email: string | null; userId: string | null; syncing: boolean }
export const useAuth = create<AuthState>(() => ({ email: null, userId: null, syncing: false }));

type Kind = 'item' | 'event' | 'sprint' | 'ledger' | 'reward' | 'notification' | 'settings';
interface Doc { kind: Kind; id: string; data: unknown; ts: number; deleted: boolean }

function setSession(s: Session | null) {
  const email = s?.user.email;
  const tgName = email?.endsWith('@telegram.invalid') ? `Telegram: ${s?.user.user_metadata?.full_name ?? 'аккаунт'}` : null;
  useAuth.setState({ email: tgName ?? email ?? null, userId: s?.user.id ?? null });
}

export async function initSync() {
  const c = await sb();
  if (!c) return;
  const { data } = await c.auth.getSession();
  setSession(data.session);
  c.auth.onAuthStateChange((ev, session) => {
    // SIGNED_IN приходит и при возврате на вкладку — полная синхронизация только при новом входе
    const isNew = ev === 'SIGNED_IN' && !!session && session.user.id !== useAuth.getState().userId;
    setSession(session);
    if (isNew) setTimeout(() => void syncNow(true), 0); // вне колбэка, иначе supabase-js блокируется
  });
  if (data.session) void syncNow();
  setInterval(() => { if (useAuth.getState().userId && navigator.onLine && document.visibilityState === 'visible') void syncNow(); }, 30000);
  // при возврате — забрать, при сворачивании — успеть отправить
  document.addEventListener('visibilitychange', () => { if (useAuth.getState().userId) void syncNow(); });
  // локальное изменение отправляется сразу, не дожидаясь таймера
  let timer: ReturnType<typeof setTimeout> | undefined;
  useStore.subscribe((s, p) => {
    if (s.items === p.items && s.events === p.events && s.sprints === p.sprints && s.ledger === p.ledger && s.rewards === p.rewards && s.notifications === p.notifications) return;
    clearTimeout(timer);
    timer = setTimeout(() => { if (useAuth.getState().userId && navigator.onLine) void syncNow(); }, 2000);
  });
  window.addEventListener('online', () => { if (useAuth.getState().userId) void syncNow(); });
}

/* ---------- вход ---------- */
export async function sendEmailCode(email: string): Promise<string | null> {
  const c = await sb();
  if (!c) return 'Синхронизация не настроена (нет ключей Supabase).';
  const { error } = await c.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  return error?.message ?? null;
}
export async function verifyEmailCode(email: string, token: string): Promise<string | null> {
  const c = await sb();
  if (!c) return 'Синхронизация не настроена.';
  const { error } = await c.auth.verifyOtp({ email, token, type: 'email' });
  return error?.message ?? null;
}
export async function signInGoogle(): Promise<string | null> {
  const c = await sb();
  if (!c) return 'Синхронизация не настроена.';
  // выключенный провайдер иначе открывает страницу с сырой ошибкой
  try {
    const settings = await (await fetch(`${URL}/auth/v1/settings`, { headers: { apikey: KEY! } })).json();
    if (!settings.external?.google) return 'Вход через Google пока не включён. Войди по почте или через Telegram.';
  } catch { return 'Нет связи с сервером.'; }
  const { error } = await c.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + '/profile' } });
  return error?.message ?? null;
}

/* Telegram: бот присылает код, см. supabase/functions/tg-auth */
export interface TgLogin { id: string; secret: string; url: string; until: number }
const TG_KEY = 'achieveit-tg-login';
async function tgCall(body: object) {
  const r = await fetch(`${URL}/functions/v1/tg-auth`, { method: 'POST', headers: { apikey: KEY!, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error ?? 'Сервер недоступен');
  return data;
}
/** незавершённый вход переживает перезагрузку приложения, пока пользователь в Telegram */
export function pendingTelegram(): TgLogin | null {
  try {
    const t = JSON.parse(localStorage.getItem(TG_KEY) ?? 'null') as TgLogin | null;
    return t && t.until > Date.now() ? t : null;
  } catch { return null; }
}
export function cancelTelegram() { localStorage.removeItem(TG_KEY); }
export async function startTelegram(): Promise<TgLogin> {
  const t: TgLogin = { ...(await tgCall({ action: 'start' })), until: Date.now() + 5 * 60000 };
  localStorage.setItem(TG_KEY, JSON.stringify(t));
  return t;
}
export async function verifyTelegram(t: TgLogin, code: string): Promise<'ok' | 'wrong' | 'nocode' | 'expired'> {
  if (Date.now() > t.until) { cancelTelegram(); return 'expired'; }
  const r = await tgCall({ action: 'verify', id: t.id, secret: t.secret, code });
  if (r.status === 'ok') {
    cancelTelegram();
    const c = await sb();
    const { error } = await c!.auth.verifyOtp({ token_hash: r.token_hash, type: 'email' });
    if (error) throw error;
  } else if (r.status === 'expired') cancelTelegram();
  return r.status;
}
export async function signOut() {
  const c = await sb();
  await c?.auth.signOut();
  setSession(null);
}

/* ---------- синхронизация ---------- */
const tsOf = (kind: Kind, x: Record<string, unknown>): number =>
  (x.updatedAt as number) ?? (kind === 'reward' ? Math.max((x.createdAt as number) ?? 0, (x.claimedAt as number) ?? 0) : (x.at as number) ?? (x.createdAt as number) ?? (x.readAt as number) ?? 0);

let running = false;
let failed = false;
let again = false; // изменения во время идущей синхронизации — повторить после неё
export async function syncNow(manual = false) {
  const c = await sb();
  const uid = useAuth.getState().userId;
  if (!c || !uid) return;
  if (running) { again = true; return; }
  running = true;
  useAuth.setState({ syncing: true });
  try {
    // локальные данные другого аккаунта в этот не переносятся
    const owner = useStore.getState().settings.ownerId;
    if (owner && owner !== uid) {
      const yes = await askConfirm('Другой аккаунт', 'На этом устройстве данные другого аккаунта. Они будут удалены отсюда; то, что не успело синхронизироваться, пропадёт.', 'Удалить и войти');
      if (!yes) { await signOut(); return; }
      useBreak.getState().cancel();
      await useStore.getState().wipe();
    }
    if (owner !== uid) await useStore.getState().updateSettings({ ownerId: uid });
    const st = useStore.getState();
    const startedAt = Date.now();
    const since = manual ? 0 : st.settings.lastSyncAt ?? 0;
    const cursor = manual ? undefined : st.settings.syncCursor;
    const full = !cursor; // без курсора сверяем всё
    // запас в минуту — на записи, которые ещё фиксировались в момент прошлого запроса
    const after = new Date(cursor ? Date.parse(cursor) - 60000 : 0).toISOString();
    let nextCursor = cursor;
    // 1. забрать изменения с сервера (до отправки, чтобы не затереть более новое)
    const remote: Doc[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await c.from('achieveit_docs').select('kind,id,data,ts,deleted,server_at').gt('server_at', after).order('kind').order('id').range(from, from + 999);
      if (error) throw error;
      remote.push(...(data as Doc[]));
      for (const r of data as { server_at: string }[]) if (!nextCursor || Date.parse(r.server_at) > Date.parse(nextCursor)) nextCursor = r.server_at;
      if (!data || data.length < 1000) break;
    }
    const remoteTs = new Map(remote.map((r) => [`${r.kind}:${r.id}`, r.ts]));

    // 2. отправить локальные изменения
    const local: Doc[] = [];
    const add = (kind: Kind, arr: Record<string, unknown>[]) => { for (const x of arr) { const ts = tsOf(kind, x); if (full || ts > since) local.push({ kind, id: x.id as string, data: x, ts, deleted: !!x.deleted }); } };
    add('item', st.items as never); add('event', st.events as never); add('sprint', st.sprints as never); add('ledger', st.ledger as never);
    add('reward', st.rewards as never); add('notification', st.notifications as never);
    const { lastSyncAt: _l, syncCursor: _c, ownerId: _o, ...settings } = st.settings;
    // при первом входе на устройстве настройки берутся из аккаунта, а не наоборот
    if (!(since === 0 || full) || !remoteTs.has('settings:me')) local.push({ kind: 'settings', id: 'me', data: settings, ts: Date.now(), deleted: false });
    const outgoing = local.filter((d) => d.kind === 'settings' || d.ts > (remoteTs.get(`${d.kind}:${d.id}`) ?? -1));
    for (let i = 0; i < outgoing.length; i += 500) {
      const chunk = outgoing.slice(i, i + 500).map((d) => ({ user_id: uid, kind: d.kind, id: d.id, data: d.data, ts: d.ts, deleted: d.deleted }));
      const { error } = await c.from('achieveit_docs').upsert(chunk, { onConflict: 'user_id,kind,id' });
      if (error) throw error;
    }
    // 3. слить: побеждает более позднее изменение
    const cur = useStore.getState();
    const merge = <T extends { id: string }>(kind: Kind, list: T[]): T[] | null => {
      const map = new Map(list.map((x) => [x.id, x]));
      let changed = false;
      for (const r of remote) {
        if (r.kind !== kind) continue;
        const l = map.get(r.id) as Record<string, unknown> | undefined;
        if (kind === 'ledger' && !l) {
          const pk = (r.data as { periodKey?: string }).periodKey;
          if (pk && list.some((x) => (x as unknown as { periodKey?: string }).periodKey === pk)) continue; // бонус уже начислен на этом устройстве
        }
        if (!l || r.ts > tsOf(kind, l)) { map.set(r.id, r.data as T); changed = true; }
      }
      return changed ? [...map.values()] : null;
    };
    const items = merge('item', cur.items), events = merge('event', cur.events), sprints = merge('sprint', cur.sprints);
    const ledger = merge('ledger', cur.ledger), rewards = merge('reward', cur.rewards), notifications = merge('notification', cur.notifications);
    const rs = remote.find((r) => r.kind === 'settings');
    const patch: Parameters<typeof cur.replaceAll>[0] = {};
    if (items) patch.items = items; if (events) patch.events = events; if (sprints) patch.sprints = sprints;
    if (ledger) patch.ledger = ledger; if (rewards) patch.rewards = rewards; if (notifications) patch.notifications = notifications;
    if (rs && since === 0) patch.settings = { ...cur.settings, ...(rs.data as object), onboarded: true, lastSyncAt: cur.settings.lastSyncAt, syncCursor: cur.settings.syncCursor, ownerId: uid };
    if (Object.keys(patch).length) await cur.replaceAll(patch);
    await useStore.getState().updateSettings({ lastSyncAt: startedAt, syncCursor: nextCursor });
    failed = false;
    if (manual) toast.info('Синхронизировано', `Отправлено ${outgoing.length}, получено ${remote.length}`);
  } catch (e) {
    console.warn('sync failed', e);
    if (!failed || manual) play('error'); // фоновые повторы не пищат
    failed = true;
    toast.info('Не удалось синхронизировать — попробуем ещё раз', navigator.onLine ? 'Работа продолжается локально' : 'Нет сети, данные сохранены на устройстве');
  } finally {
    running = false;
    useAuth.setState({ syncing: false });
    if (again) { again = false; setTimeout(() => void syncNow(), 0); }
  }
}

export { db };
