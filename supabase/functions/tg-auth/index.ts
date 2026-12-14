// Вход через Telegram-бота.
// 1. Приложение просит start → получает ссылку на бота, код и секрет.
// 2. Пользователь в боте сверяет код и жмёт «Подтвердить» (вебхук Telegram приходит сюда же).
// 3. Приложение опрашивает poll с секретом → получает одноразовый token_hash для supabase.auth.verifyOtp.
// Секреты: TELEGRAM_BOT_TOKEN (задаётся вручную), SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY — от платформы.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const TOKEN = Deno.env.get('TELEGRAM_BOT_TOKEN')!;
const SB_URL = Deno.env.get('SUPABASE_URL')!;
const db = createClient(SB_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const TABLE = 'achieveit_tg_logins';
const TTL = 5 * 60_000;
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
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0');
  const me = await tg('getMe');
  if (!me.ok) return json({ error: 'Бот не настроен' }, 500);
  const { error } = await db.from(TABLE).insert({ id, secret_hash: await sha(secret), code });
  if (error) return json({ error: 'Не удалось начать вход' }, 500);
  return json({ id, secret, code, url: `https://t.me/${me.result.username}?start=${id}` });
}

async function poll(id: string, secret: string) {
  const { data: row } = await db.from(TABLE).select('*').eq('id', id).gt('created_at', fresh()).maybeSingle();
  if (!row || row.secret_hash !== await sha(secret)) return json({ status: 'expired' });
  if (row.status !== 'ok') return json({ status: 'wait' });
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
  if (msg?.text?.startsWith('/start')) {
    const chat_id = msg.chat.id;
    const id = msg.text.split(' ')[1];
    const { data: row } = id ? await db.from(TABLE).select('code,status').eq('id', id).gt('created_at', fresh()).maybeSingle() : { data: null };
    if (!row || row.status !== 'wait') {
      await tg('sendMessage', { chat_id, text: 'Это бот входа в AchieveIt. Открой приложение и нажми «Войти через Telegram».\nhttps://achieveit.pages.dev' });
      return;
    }
    await tg('sendMessage', {
      chat_id,
      text: `Вход в AchieveIt\n\nКод: ${row.code}\n\nПодтверждай, только если ты сам сейчас входишь и видишь в приложении этот же код.`,
      reply_markup: { inline_keyboard: [[{ text: '✅ Подтвердить вход', callback_data: `ok:${id}` }], [{ text: 'Это не я', callback_data: `no:${id}` }]] },
    });
    return;
  }
  const q = u.callback_query;
  if (!q?.data) return;
  const [action, id] = String(q.data).split(':');
  let text = 'Ссылка устарела. Начни вход заново в приложении.';
  if (action === 'no') {
    await db.from(TABLE).delete().eq('id', id);
    text = 'Вход отменён.';
  } else {
    const name = [q.from.first_name, q.from.last_name].filter(Boolean).join(' ') || q.from.username || 'Telegram';
    const { data } = await db.from(TABLE).update({ status: 'ok', tg_id: q.from.id, name }).eq('id', id).eq('status', 'wait').gt('created_at', fresh()).select('id');
    if (data?.length) text = 'Готово! Возвращайся в AchieveIt.';
  }
  await tg('answerCallbackQuery', { callback_query_id: q.id });
  if (q.message) await tg('editMessageText', { chat_id: q.message.chat.id, message_id: q.message.message_id, text });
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
  if (body.action === 'poll') return poll(String(body.id), String(body.secret));
  // идемпотентно: направляет вебхук бота на эту же функцию
  if (body.action === 'setup') {
    const r = await tg('setWebhook', { url: `${SB_URL}/functions/v1/tg-auth`, secret_token: await hookSecret(), allowed_updates: ['message', 'callback_query'] });
    const me = await tg('getMe');
    return json({ ok: !!r.ok, bot: me.result?.username ?? null });
  }
  return json({ error: 'action' }, 400);
});
