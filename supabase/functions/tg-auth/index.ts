// Вход через Telegram-бота.
// 1. Приложение просит start → получает ссылку на бота и секрет.
// 2. Бот присылает пользователю в чат 6-значный код (вебхук Telegram приходит сюда же).
// 3. Приложение отправляет verify с секретом и кодом → получает token_hash для supabase.auth.verifyOtp.
// Кнопки «подтвердить» в боте нет намеренно: по чужой ссылке войти нельзя, код видит только владелец Telegram.
// Секреты: TELEGRAM_BOT_TOKEN (задаётся вручную), SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY — от платформы.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const TOKEN = Deno.env.get('TELEGRAM_BOT_TOKEN')!;
const SB_URL = Deno.env.get('SUPABASE_URL')!;
const db = createClient(SB_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const TABLE = 'achieveit_tg_logins';
const TTL = 5 * 60_000;
const MAX_ATTEMPTS = 5;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const random = (bytes: number) => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
const hookSecret = () => sha(`${TOKEN}:webhook`);
const tg = async (method: string, body: unknown = {}) =>
  (await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
const fresh = () => new Date(Date.now() - TTL).toISOString();

async function start() {
  await db.from(TABLE).delete().lt('created_at', fresh());
  const { count } = await db.from(TABLE).select('id', { count: 'exact', head: true });
  if ((count ?? 0) > 500) return json({ error: 'Слишком много попыток входа, повтори через несколько минут' }, 429);
  const id = random(16), secret = random(32);
  const me = await tg('getMe');
  if (!me.ok) return json({ error: 'Бот не настроен' }, 500);
  const { error } = await db.from(TABLE).insert({ id, secret_hash: await sha(secret) });
  if (error) return json({ error: 'Не удалось начать вход' }, 500);
  return json({ id, secret, url: `https://t.me/${me.result.username}?start=${id}` });
}

async function verify(id: string, secret: string, code: string) {
  const { data: row } = await db.from(TABLE).select('*').eq('id', id).gt('created_at', fresh()).maybeSingle();
  if (!row || row.secret_hash !== await sha(secret)) return json({ status: 'expired' });
  if (row.status !== 'sent') return json({ status: 'nocode' });
  // попытка засчитывается до проверки; параллельные запросы не проходят по старому счётчику
  const { data: counted } = await db.from(TABLE).update({ attempts: row.attempts + 1 }).eq('id', id).eq('attempts', row.attempts).select('id');
  if (!counted?.length) return json({ status: 'wrong' });
  if (row.code !== await sha(`${id}:${code}`)) {
    if (row.attempts + 1 < MAX_ATTEMPTS) return json({ status: 'wrong' });
    await db.from(TABLE).delete().eq('id', id);
    return json({ status: 'expired' });
  }
  // одноразово: кто удалил строку, тот и получает вход
  const { data: taken } = await db.from(TABLE).delete().eq('id', id).select('id');
  if (!taken?.length) return json({ status: 'expired' });

  const email = `tg${row.tg_id}@telegram.invalid`;
  const meta = { full_name: row.name, telegram_id: row.tg_id };
  await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: meta }); // уже есть — не страшно
  const { data, error } = await db.auth.admin.generateLink({ type: 'magiclink', email });
  if (error) return json({ error: 'Не удалось войти' }, 500);
  return json({ status: 'ok', token_hash: data.properties.hashed_token });
}

// deno-lint-ignore no-explicit-any
async function update(u: any) {
  const msg = u.message;
  if (!msg?.text?.startsWith('/start') || msg.chat.type !== 'private') return;
  const chat_id = msg.chat.id;
  const id = msg.text.split(' ')[1];
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
  const name = [msg.from.first_name, msg.from.last_name].filter(Boolean).join(' ') || msg.from.username || 'Telegram';
  // код выдаётся по ссылке один раз
  const { data } = id
    ? await db.from(TABLE).update({ status: 'sent', code: await sha(`${id}:${code}`), tg_id: msg.from.id, name }).eq('id', id).eq('status', 'wait').gt('created_at', fresh()).select('id')
    : { data: null };
  if (!data?.length) {
    await tg('sendMessage', { chat_id, text: 'Это бот входа в AchieveIt. Открой приложение и нажми «Войти через Telegram».\nhttps://achieveit.pages.dev' });
    return;
  }
  await tg('sendMessage', {
    chat_id,
    parse_mode: 'HTML',
    text: `Код для входа в AchieveIt:\n\n<code>${code}</code>\n\nВведи его в приложении. Никому не пересылай: с этим кодом можно войти в твой аккаунт. Если вход начал не ты, ничего не делай.`,
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const body = await req.json().catch(() => ({}));

  const hook = req.headers.get('x-telegram-bot-api-secret-token');
  if (hook !== null) {
    if (hook !== await hookSecret()) return json({ error: 'forbidden' }, 403);
    await update(body).catch((e) => console.error(e));
    return json({ ok: true });
  }
  if (body.action === 'start') return start();
  if (body.action === 'verify') return verify(String(body.id), String(body.secret), String(body.code));
  // идемпотентно: направляет вебхук бота на эту же функцию
  if (body.action === 'setup') {
    const r = await tg('setWebhook', { url: `${SB_URL}/functions/v1/tg-auth`, secret_token: await hookSecret(), allowed_updates: ['message'] });
    const me = await tg('getMe');
    return json({ ok: !!r.ok, bot: me.result?.username ?? null });
  }
  return json({ error: 'action' }, 400);
});
