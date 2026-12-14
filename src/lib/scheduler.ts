// Локальный планировщик: напоминания, конец таймера, полночь.
// Работает, пока приложение открыто (или висит в фоне). Пуши при закрытом приложении
// требуют сервер — см. README, раздел «Пуши через Supabase».
import { useStore, itemsForDate } from '../store/store';
import { todayISO, hmToMin, addDays, fmtDuration } from '../core/dates';
import { focusElapsedMs } from '../core/logic';
import { toast } from '../store/ui';
import { inQuietHours } from '../store/store';
import { restoreBreak, useBreak } from '../store/brk';
import { play, playEnd, haptic, unlockSound } from './sound';

let started = false;
let lastDay = todayISO();

export function startScheduler() {
  if (started) return;
  started = true;
  unlockSound();
  restoreBreak();
  tick();
  setInterval(tick, 15000);
  setInterval(checkTimers, 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick(); });
}

function tick() {
  const st = useStore.getState();
  if (!st.ready) return;
  const today = todayISO();
  if (today !== lastDay) { lastDay = today; void st.runDaily(); }
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();

  // напоминания сегодня и «за день» для завтра
  const candidates = [...itemsForDate(st.items, today), ...itemsForDate(st.items, addDays(today, 1))];
  for (const it of candidates) {
    if (!it.time || it.status === 'done' || it.status === 'failed') continue;
    const start = hmToMin(it.time) + (it.date === today ? 0 : 1440);
    for (const off of it.reminders) {
      const fire = start - off;
      if (nowMin >= fire && nowMin < fire + 15) {
        const key = `rem:${it.id}:${it.date}:${off}`;
        const when = off === 0 ? 'Сейчас' : off === 10 ? 'Через 10 минут' : off === 60 ? 'Через час' : 'Завтра';
        const what = it.kind === 'meeting' ? 'встреча' : it.kind === 'reminder' ? 'напоминание' : 'задача';
        const actions = it.kind === 'meeting' && it.link ? [{ label: /zoom/i.test(it.link) ? 'Открыть Zoom' : 'Открыть ссылку', action: `open:${it.link}`, primary: true }, { label: 'Через 5 мин', action: `snooze:${it.id}` }] : [{ label: 'Открыть', action: `item:${it.id}`, primary: true }];
        if (!st.notifications.some((n) => n.dedupeKey === key) && !inQuietHours(st.settings)) play('remind');
        void st.notify({ kind: 'reminder', title: `${when} ${what}`, body: `«${it.title}»${it.time ? ` в ${it.time}` : ''}${it.meetingType ? ` · ${it.meetingType}` : ''}.`, itemId: it.id, dedupeKey: key, actions }, true, true);
        // встреча через 10 минут — ставим активный таймер на паузу
        if (it.kind === 'meeting' && off <= 10) {
          const running = st.items.find((x) => x.focus?.running);
          if (running && !st.notifications.some((n) => n.dedupeKey === key)) void st.pauseFocus(running.id, true);
        }
      }
    }
  }

}

/** конец таймера → перелимит (задача не закрывается сама) */
function checkTimers() {
  const st = useStore.getState();
  if (!st.ready) return;
  // телефон мог уснуть, и таймер перерыва опоздал
  const brk = useBreak.getState().brk;
  if (brk && Date.now() >= brk.endAt) useBreak.getState().finish();
  for (const it of st.items) {
    if (!it.focus?.running || it.timerMode !== 'timer' || !it.durationMin || it.focus.overtimeLogged) continue;
    const planMs = (it.durationMin + it.focus.addedMin) * 60000;
    if (focusElapsedMs(it.focus) >= planMs) {
      play('overtime');
      playEnd();
      haptic(200);
      void st.patchItem(it.id, { focus: { ...it.focus, overtimeLogged: true } }, { type: 'overtime_started' });
      void st.notify({ kind: 'reminder', title: 'Время вышло — и это нормально', body: `«${it.title}»: план ${fmtDuration(it.durationMin + it.focus.addedMin)}. Таймер идёт дальше, закроешь, когда будет готово.`, itemId: it.id, dedupeKey: `over:${it.id}:${it.focus.addedMin}` }, true, true);
      toast.support('Время вышло — и это нормально', 'Таймер считает сверх плана. Добавить 15 минут?', [
        { label: '+15 мин', onClick: () => void useStore.getState().addTime(it.id, 15), primary: true },
      ], true);
    }
  }
}
