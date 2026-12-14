// Вход (необязательный): Telegram, Google, почта с 6-значным кодом (screens 11, 12).
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MonitorSmartphone, ShieldCheck, RefreshCw, Send, Mail, ArrowLeft, Info } from 'lucide-react';
import { useStore } from '../store/store';
import { toast } from '../store/ui';
import { Mascot } from '../ui/kit';
import { syncEnabled, sendEmailCode, verifyEmailCode, signInGoogle, pendingTelegram, startTelegram, pollTelegram, cancelTelegram, useAuth, type TgLogin } from '../sync/sync';
import { LINKS } from '../config';

export default function AuthScreen() {
  const nav = useNavigate();
  const s = useStore();
  const auth = useAuth();
  const [tg, setTg] = useState<TgLogin | null>(() => pendingTelegram());
  const [step, setStep] = useState<'start' | 'email' | 'code' | 'telegram'>(() => (pendingTelegram() ? 'telegram' : 'start'));
  const [email, setEmail] = useState('');
  const [code, setCode] = useState(['', '', '', '', '', '']);
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => { if (resendIn <= 0) return; const t = setTimeout(() => setResendIn(resendIn - 1), 1000); return () => clearTimeout(t); }, [resendIn]);
  useEffect(() => { if (auth.userId) void finish(); }, [auth.userId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function finish() { await s.updateSettings({ onboarded: true }); nav('/', { replace: true }); }
  async function skip() { await s.updateSettings({ onboarded: true }); nav('/', { replace: true }); }
  function notConfigured() { toast.support('Синхронизация пока не подключена', 'Добавь ключи Supabase в .env (см. README). А пока всё хранится на этом устройстве.', [{ label: 'Продолжить без входа', onClick: skip }]); }

  useEffect(() => {
    if (step !== 'telegram' || !tg) return;
    let alive = true, timer: ReturnType<typeof setTimeout> | undefined, inFlight = false;
    const check = async () => {
      clearTimeout(timer);
      if (inFlight) return;
      inFlight = true;
      try {
        const status = await pollTelegram(tg);
        if (!alive) return;
        if (status === 'ok') { toast.success('Вы вошли', 'Локальные задачи, история и XP объединятся с аккаунтом'); return; }
        if (status === 'expired') { toast.info('Время на вход вышло', 'Начни заново'); setStep('start'); return; }
      } catch (e) { console.warn('telegram login', e); }
      finally { inFlight = false; }
      if (alive) timer = setTimeout(check, 2000);
    };
    const onVisible = () => { if (document.visibilityState === 'visible') void check(); };
    document.addEventListener('visibilitychange', onVisible);
    void check();
    return () => { alive = false; clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [step, tg]);

  async function telegram() {
    if (!syncEnabled) return notConfigured();
    setBusy(true);
    try { setTg(await startTelegram()); setStep('telegram'); }
    catch (e) { toast.support('Telegram', e instanceof Error ? e.message : 'Нет связи с сервером'); }
    finally { setBusy(false); }
  }

  async function sendCode() {
    if (!/^\S+@\S+\.\S+$/.test(email)) { toast.info('Проверь адрес почты'); return; }
    setBusy(true);
    const err = await sendEmailCode(email);
    setBusy(false);
    if (err) { toast.support('Не удалось отправить код', err); return; }
    setStep('code'); setResendIn(60);
    setTimeout(() => refs.current[0]?.focus(), 50);
  }
  async function verify(digits: string[]) {
    const token = digits.join('');
    if (token.length !== 6) return;
    setBusy(true);
    const err = await verifyEmailCode(email, token);
    setBusy(false);
    if (err) { toast.support('Код не подошёл', 'Проверь цифры или запроси новый код.'); setCode(['', '', '', '', '', '']); refs.current[0]?.focus(); return; }
    toast.success('Вы вошли', 'Локальные задачи, история и XP объединятся с аккаунтом');
  }
  function onDigit(i: number, v: string) {
    const digits = v.replace(/\D/g, '');
    if (digits.length > 1) { const arr = digits.slice(0, 6).split(''); const next = [...arr, ...Array(6 - arr.length).fill('')]; setCode(next); void verify(next); return; }
    const next = [...code]; next[i] = digits; setCode(next);
    if (digits && i < 5) refs.current[i + 1]?.focus();
    if (next.every(Boolean)) void verify(next);
  }

  const bg = 'radial-gradient(70% 45% at 85% 0%, color-mix(in srgb, var(--accent) 22%, transparent), transparent 70%), radial-gradient(60% 40% at 0% 30%, color-mix(in srgb, var(--blue) 14%, transparent), transparent 70%), var(--bg)';

  if (step !== 'start') {
    return (
      <div className="screen pad" style={{ minHeight: '100dvh', background: bg, display: 'flex', flexDirection: 'column', paddingBottom: 24 }}>
        <header className="topbar" style={{ padding: '12px 0' }}>
          <button className="icon-btn" aria-label="Назад" onClick={() => { if (step === 'telegram') cancelTelegram(); setStep(step === 'code' ? 'email' : 'start'); }}><ArrowLeft size={20} /></button>
          <span /><span style={{ width: 44 }} />
        </header>
        {step === 'telegram' && tg ? (
          <>
            <h1 className="display" style={{ fontSize: 26, margin: '20px 0 8px' }}>Вход через Telegram</h1>
            <p className="muted" style={{ margin: '0 0 20px' }}>Открой бота, нажми «Start», сверь код и подтверди вход.</p>
            <div className="glass g-blue display num" style={{ fontSize: 44, letterSpacing: 10, textAlign: 'center', padding: '22px 0', borderRadius: 20 }}>{tg.code}</div>
            <p className="muted" style={{ textAlign: 'center', marginTop: 16 }} role="status">Ждём подтверждения…</p>
            <div style={{ flex: 1 }} />
            <a className="btn btn-block" style={{ height: 56, background: '#2AABEE', color: '#fff' }} href={tg.url} target="_blank" rel="noreferrer"><Send size={18} />Открыть Telegram</a>
          </>
        ) : step === 'email' ? (
          <>
            <h1 className="display" style={{ fontSize: 26, margin: '20px 0 8px' }}>Вход по почте</h1>
            <p className="muted" style={{ margin: '0 0 20px' }}>Пришлём 6-значный код. Без пароля.</p>
            <input className="field" type="email" inputMode="email" autoComplete="email" autoFocus placeholder="you@email.com" value={email} onChange={(e) => setEmail(e.target.value.trim())} onKeyDown={(e) => e.key === 'Enter' && sendCode()} aria-label="Почта" style={{ height: 56, fontSize: 17 }} />
            <div style={{ flex: 1 }} />
            <button className="btn btn-primary btn-block" style={{ height: 56 }} disabled={busy || !email} onClick={sendCode}>{busy ? 'Отправляю…' : 'Получить код'}</button>
          </>
        ) : (
          <>
            <h1 className="display" style={{ fontSize: 26, margin: '20px 0 8px' }}>Код из письма</h1>
            <p className="muted" style={{ margin: '0 0 24px' }}>Отправили на <b style={{ color: 'var(--text)' }}>{email}</b></p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 8 }}>
              {code.map((d, i) => (
                <input key={i} ref={(el) => { refs.current[i] = el; }} className="field display num" inputMode="numeric" autoComplete={i === 0 ? 'one-time-code' : 'off'} maxLength={i === 0 ? 6 : 1}
                  value={d} onChange={(e) => onDigit(i, e.target.value)} onKeyDown={(e) => { if (e.key === 'Backspace' && !d && i > 0) refs.current[i - 1]?.focus(); }}
                  aria-label={`Цифра ${i + 1}`} style={{ height: 64, textAlign: 'center', fontSize: 26, padding: 0, borderColor: d ? 'rgba(255,255,255,.3)' : undefined }} />
              ))}
            </div>
            <button className="btn-text" style={{ marginTop: 14, alignSelf: 'flex-start', padding: 0 }} disabled={resendIn > 0 || busy} onClick={sendCode}>{resendIn > 0 ? `Отправить повторно через 0:${String(resendIn).padStart(2, '0')}` : 'Отправить код повторно'}</button>
            <div className="glass g-blue row-flex" style={{ gap: 12, padding: 14, borderRadius: 20, marginTop: 20, alignItems: 'flex-start' }}>
              <RefreshCw size={18} color="var(--blue)" style={{ flex: 'none', marginTop: 2 }} />
              <span style={{ fontSize: 13 }}>Задачи, история и XP с этого устройства объединятся с аккаунтом — ничего не потеряется.</span>
            </div>
            <div style={{ flex: 1 }} />
            {busy && <div className="muted" style={{ textAlign: 'center' }}>Проверяю…</div>}
          </>
        )}
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100dvh', background: bg }}>
      <div className="screen pad" style={{ display: 'flex', flexDirection: 'column', minHeight: '100dvh', paddingBottom: 24 }}>
        <div className="between" style={{ padding: '12px 0' }}>
          <span />
          <button className="btn-text" onClick={skip}>{s.settings.onboarded ? 'Закрыть' : 'Пропустить'}</button>
        </div>
        <div style={{ textAlign: 'center', marginTop: 10 }}>
          <Mascot size={124} style={{ margin: '0 auto', borderRadius: 34, boxShadow: '0 20px 60px color-mix(in srgb, var(--accent) 25%, transparent)' }} />
          <h1 className="display" style={{ fontSize: 28, margin: '24px 0 10px', lineHeight: 1.2 }}>Прогресс —<br />на всех устройствах</h1>
          <p className="muted" style={{ margin: '0 auto', maxWidth: 300 }}>Вход необязателен. Без него всё хранится только на этом устройстве.</p>
        </div>
        <div className="glass g-ink settings-card" style={{ marginTop: 26 }}>
          {[[MonitorSmartphone, 'Синхронизация телефона и ПК', 'var(--blue)'], [ShieldCheck, 'Задачи и XP не потеряются при смене телефона', 'var(--mint)'], [RefreshCw, 'Уже созданное объединится с аккаунтом', 'var(--amber)']].map(([Ic, t, c]) => {
            const I = Ic as typeof Send;
            return <div key={t as string} className="settings-row" style={{ justifyContent: 'flex-start', gap: 14, minHeight: 56 }}><I size={18} color={c as string} style={{ flex: 'none' }} /><span style={{ fontSize: 14 }}>{t as string}</span></div>;
          })}
        </div>
        {!syncEnabled && (
          <div className="row-flex dim" style={{ gap: 8, fontSize: 12, marginTop: 14 }}><Info size={14} style={{ flex: 'none' }} />Сервер синхронизации ещё не подключён — можно работать без входа.</div>
        )}
        <div style={{ flex: 1, minHeight: 24 }} />
        <div className="col" style={{ gap: 10 }}>
          <button className="btn btn-block" style={{ height: 56, background: '#2AABEE', color: '#fff' }} disabled={busy} onClick={telegram}><Send size={18} />Войти через Telegram</button>
          <button className="btn btn-primary btn-block" style={{ height: 56 }} onClick={async () => { if (!syncEnabled) return notConfigured(); const e = await signInGoogle(); if (e) toast.support('Google', e); }}>
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
            Войти через Google
          </button>
          <button className="btn btn-ghost btn-block" style={{ height: 56 }} onClick={() => (syncEnabled ? setStep('email') : notConfigured())}><Mail size={18} />Войти по почте</button>
        </div>
        <p className="dim" style={{ textAlign: 'center', fontSize: 11, marginTop: 14 }}>
          Продолжая, вы принимаете <a href={LINKS.terms || '#'} style={{ textDecoration: 'underline' }}>условия</a> и <a href={LINKS.privacy || '#'} style={{ textDecoration: 'underline' }}>политику конфиденциальности</a>
        </p>
      </div>
    </div>
  );
}
