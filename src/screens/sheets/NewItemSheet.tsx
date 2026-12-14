// Создание и редактирование: задача / встреча / напоминание (PRODUCT §4.3, screens 20–20c).
import { useMemo, useState } from 'react';
import { Plus, ChevronRight, X, Target, Trash2 } from 'lucide-react';
import { Sheet } from '../../ui/Sheet';
import { DifficultySteps, Dot } from '../../ui/kit';
import { PickerSheet } from './PickerSheet';
import { useStore, liveItems } from '../../store/store';
import { toast, askConfirm } from '../../store/ui';
import { Picker, type PickRequest } from '../../ui/pickers';
import { Checklist } from '../../ui/Checklist';
import type { Item, ItemKind, Repeat, TimerMode } from '../../core/types';
import { DEFAULT_TAGS, DEFAULT_MEETING_TYPES, DEFAULT_CATEGORIES, DIFFICULTY_LABEL, REMINDER_OPTIONS, TIMER_PRESETS } from '../../store/defaults';
import { todayISO, addDays, fmtWdDay, WD_SHORT, weekdayMon, fromISO, addMinHM, hmToMin, nowHM, minToHM, fmtDuration } from '../../core/dates';
import { addUnique, difficultyHint, sprintForDate, REPEAT_LABEL } from '../../core/logic';
import { xpPreview } from '../../core/xp';
import { uid } from '../../db/db';
import { play } from '../../lib/sound';

const KIND_TABS: { v: ItemKind; l: string; c: string; round?: boolean }[] = [
  { v: 'task', l: 'Задача', c: 'var(--crimson)' },
  { v: 'meeting', l: 'Встреча', c: 'var(--blue)', round: true },
  { v: 'reminder', l: 'Напоминание', c: 'var(--amber)', round: true },
];
const TITLES: Record<ItemKind, string> = { task: 'Новая задача', meeting: 'Новая встреча', reminder: 'Новое напоминание' };
const CREATE: Record<ItemKind, string> = { task: 'Создать задачу', meeting: 'Создать встречу', reminder: 'Создать напоминание' };
const REPEATS: Repeat[] = ['none', 'daily', 'weekdays', 'weekly'];

function roundNow(): string {
  const m = hmToMin(nowHM());
  return minToHM(Math.ceil((m + 10) / 15) * 15);
}

export function NewItemSheet({ kind: initialKind = 'task', date: initialDate, edit, template, title: initialTitle, onClose }: { kind?: ItemKind; date?: string | null; edit?: Item; template?: Item; title?: string; onClose: () => void }) {
  const src = edit ?? template;
  const s = useStore();
  const settings = s.settings;
  const today = todayISO();
  const isEdit = !!edit;
  const [kind, setKind] = useState<ItemKind>(src?.kind ?? initialKind);
  const [title, setTitle] = useState(src?.title ?? initialTitle ?? '');
  const [desc, setDesc] = useState(src?.description ?? '');
  const [tags, setTags] = useState<string[]>(src?.tags ?? []);
  const [meetingType, setMeetingType] = useState<string | null>(src?.meetingType ?? null);
  const [category, setCategory] = useState<string | null>(src?.category ?? null);
  const [date, setDate] = useState<string | null>(edit ? edit.date : initialDate !== undefined ? initialDate : today);
  const [time, setTime] = useState<string | null>(src?.time ?? (initialKind === 'task' ? null : roundNow()));
  const [endTime, setEndTime] = useState<string | null>(src?.endTime ?? null);
  const [timerMode, setTimerMode] = useState<TimerMode>(src?.timerMode ?? 'timer');
  const [duration, setDuration] = useState<number>(src?.durationMin ?? settings.defaultTimerMin);
  const [deadline, setDeadline] = useState<string>(src?.deadline ?? '19:00');
  const [difficulty, setDifficulty] = useState<number>(src?.difficulty ?? 3);
  const [reminders, setReminders] = useState<number[]>(src?.reminders ?? [10]);
  const [repeat, setRepeat] = useState<Repeat>(src?.repeat ?? 'none');
  const [link, setLink] = useState(src?.link ?? '');
  const [place, setPlace] = useState(src?.place ?? '');
  const [participants, setParticipants] = useState(src?.participants ?? '');
  const [subtasks, setSubtasks] = useState(edit?.subtasks ?? template?.subtasks.map((x) => ({ ...x, id: uid(), done: false })) ?? []);
  const [picker, setPicker] = useState<null | 'tags' | 'meeting' | 'category'>(null);
  const [hintDismissed, setHintDismissed] = useState(false);
  const [req, setReq] = useState<PickRequest | null>(null);
  const [err, setErr] = useState(false);

  const allTags = useMemo(() => [...new Set([...settings.userTags, ...DEFAULT_TAGS])], [settings.userTags]);
  const allMeet = useMemo(() => [...settings.userMeetingTypes, ...DEFAULT_MEETING_TYPES.filter((d) => !settings.userMeetingTypes.some((u) => u.name.toLowerCase() === d.name.toLowerCase()))], [settings.userMeetingTypes]);
  const allCats = useMemo(() => [...settings.userCategories, ...DEFAULT_CATEGORIES.filter((d) => !settings.userCategories.some((u) => u.name.toLowerCase() === d.name.toLowerCase()))], [settings.userCategories]);

  const hint = useMemo(() => (kind === 'task' && !hintDismissed ? difficultyHint({ title, tags, difficulty }, liveItems(s).filter((i) => i.id !== edit?.id)) : null), [kind, title, tags, difficulty, s, hintDismissed, edit]);
  const sprint = sprintForDate(s.sprints, date);
  const xp = xpPreview(kind, difficulty, timerMode, duration);
  const tomorrow = addDays(today, 1);
  const otherDate = date && date !== today && date !== tomorrow ? date : null;

  async function save() {
    if (!title.trim()) { setErr(true); return; }
    const mt = allMeet.find((m) => m.name === meetingType);
    const meetDur = kind === 'meeting' && time && endTime ? Math.max(5, hmToMin(endTime) - hmToMin(time)) : mt?.defaultMin ?? 30;
    const draft: Partial<Item> & { kind: ItemKind } = {
      ...(edit ? { id: edit.id } : {}),
      kind, title: title.trim(), description: desc.trim(),
      date, time: kind === 'task' ? time : time ?? null,
      endTime: kind === 'meeting' ? (endTime ?? (time ? addMinHM(time, meetDur) : null)) : null,
      timerMode: kind === 'task' ? timerMode : null,
      durationMin: kind === 'task' ? (timerMode === 'timer' ? duration : timerMode === 'until' ? null : null) : kind === 'meeting' ? meetDur : null,
      deadline: kind === 'task' && timerMode === 'until' ? deadline : null,
      difficulty: kind === 'task' ? difficulty : null,
      tags: kind === 'task' ? tags : [],
      meetingType: kind === 'meeting' ? meetingType : null,
      category: kind !== 'meeting' ? category : null,
      link: kind === 'meeting' ? link.trim() : '', place: kind === 'meeting' ? place.trim() : '', participants: kind === 'meeting' ? participants.trim() : '',
      repeat, reminders, subtasks: kind === 'task' ? subtasks : [],
    };
    if (kind === 'task' && timerMode === 'until' && date === today && hmToMin(deadline) < hmToMin(nowHM())) {
      toast.support('Дедлайн уже прошёл', 'Сдвинь время «до» — или выбери «Таймер».');
      return;
    }
    await s.saveItem(draft);
    if (reminders.length && settings.push === false && typeof Notification !== 'undefined' && Notification.permission === 'default' && (time || kind !== 'task')) {
      toast.support('Включить пуш-напоминания?', 'Чтобы напомнить вовремя, нужен доступ к уведомлениям.', [
        { label: 'Включить', onClick: async () => { const p = await Notification.requestPermission(); if (p === 'granted') await s.updateSettings({ push: true }); } },
        { label: 'Позже', onClick: () => {} },
      ]);
    }
    onClose();
  }

  const glow = kind === 'task' ? 'crimson' : kind === 'meeting' ? 'blue' : 'amber';
  const shownEnd = endTime ?? (time ? addMinHM(time, allMeet.find((m) => m.name === meetingType)?.defaultMin ?? 30) : null);
  const askDate = () => setReq({ kind: 'date', glow, title: 'Дата', value: date, allowClear: kind === 'task', onDone: setDate });
  const askTime = () => setReq({ kind: 'time', glow, title: kind === 'meeting' ? 'Начало' : 'Время', value: time ?? roundNow(), allowClear: kind === 'task', onDone: setTime });

  async function remove() {
    if (!(await askConfirm('Удалить запись?', `«${edit!.title}» исчезнет из плана и отчётов.`))) return;
    await s.deleteItem(edit!.id);
    toast.info('Удалено', edit!.title);
    onClose();
    if (/^\/(task|focus)\//.test(location.pathname)) history.back();
  }

  const chipsBtn = kind === 'task' ? 'Тег' : kind === 'meeting' ? 'Тип' : 'Категория';

  return (
    <>
      <Sheet onClose={onClose} full glow={kind === 'task' ? 'crimson' : kind === 'meeting' ? 'blue' : 'amber'} label={TITLES[kind]}
        head={
          <div className="between" style={{ padding: '12px 12px 4px 8px' }}>
            <button className="btn-text" onClick={onClose} onPointerDown={(e) => e.stopPropagation()}>Отмена</button>
            <h2 className="display" style={{ fontSize: 16, margin: 0 }}>{isEdit ? 'Редактирование' : TITLES[kind]}</h2>
            {isEdit ? <button className="icon-btn sm" aria-label="Удалить" onPointerDown={(e) => e.stopPropagation()} onClick={remove}><Trash2 size={17} /></button> : <span style={{ width: 70 }} />}
          </div>
        }
        footer={
          <div className="between" style={{ gap: 14 }}>
            <div className="col" style={{ flex: 'none' }}>
              <span className="muted" style={{ fontSize: 12 }}>Награда</span>
              <span className="display num" style={{ fontSize: 20, color: 'var(--amber)' }}>+{xp} XP</span>
            </div>
            <button className="btn btn-primary" style={{ flex: 1, height: 56, fontSize: 16 }} onClick={save}>{isEdit ? 'Сохранить' : CREATE[kind]}</button>
          </div>
        }>
        {!isEdit && (
          <div className="seg lg" style={{ marginBottom: 14, background: 'var(--surface-2)' }} role="tablist">
            {KIND_TABS.map((t) => (
              <button key={t.v} role="tab" aria-pressed={kind === t.v} aria-selected={kind === t.v} onClick={() => { setKind(t.v); if (t.v !== 'task' && !time) setTime(roundNow()); }}
                style={kind === t.v ? { background: 'var(--surface-3)', color: 'var(--text)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.08)' } : undefined}>
                <span className="row-flex" style={{ gap: 7, justifyContent: 'center' }}><Dot color={t.c} square={!t.round} size={8} />{t.l}</span>
              </button>
            ))}
          </div>
        )}

        {/* Название и описание */}
        <div className="glass g-ink card" style={{ padding: '14px 16px 12px', borderColor: err ? 'color-mix(in srgb, var(--accent) 60%, transparent)' : undefined }}>
          <label className="dim" style={{ fontSize: 12 }} htmlFor="ni-title">Название</label>
          <input id="ni-title" className="bare" autoFocus={!isEdit} value={title} onChange={(e) => { setTitle(e.target.value); setErr(false); }}
            placeholder={kind === 'task' ? 'Что сделать?' : kind === 'meeting' ? 'С кем и о чём?' : 'О чём напомнить?'}
            style={{ fontSize: 19, fontWeight: 700, padding: '6px 0 12px', borderBottom: '1px solid var(--line-soft)' }} onKeyDown={(e) => e.key === 'Enter' && save()} />
          <label className="dim" style={{ fontSize: 12, display: 'block', marginTop: 10 }} htmlFor="ni-desc">Описание · необязательно</label>
          <textarea id="ni-desc" className="bare" rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Детали, ссылки, чек-лист…" style={{ fontSize: 14, padding: '6px 0 10px', borderBottom: '1px solid var(--line-soft)' }} />
          <div className="between" style={{ paddingTop: 12, gap: 10, alignItems: 'flex-start' }}>
            <div className="chips grow" style={{ gap: 6 }}>
              {kind === 'task' && tags.map((t) => <span key={t} className="tag">#{t}</span>)}
              {kind === 'meeting' && meetingType && <span className="tag blue">{meetingType}</span>}
              {kind !== 'meeting' && category && <span className="tag amber">{category}</span>}
              {((kind === 'task' && !tags.length) || (kind === 'meeting' && !meetingType) || (kind === 'reminder' && !category)) && <span className="dim" style={{ fontSize: 12, alignSelf: 'center' }}>{kind === 'task' ? 'Теги помогут подсказкам и отчётам' : kind === 'meeting' ? 'Тип подскажет длительность' : 'Без категории'}</span>}
            </div>
            <button className="chip" style={{ height: 36, borderRadius: 12 }} onClick={() => setPicker(kind === 'task' ? 'tags' : kind === 'meeting' ? 'meeting' : 'category')}>{chipsBtn} <Plus size={15} /></button>
          </div>
        </div>

        {/* ИИ-подсказка сложности */}
        {hint && (difficulty < hint.suggestDifficulty || (timerMode === 'timer' && duration < hint.suggestMin)) && (
          <div className="glass g-amber row-flex" style={{ gap: 12, padding: '12px 12px 12px 14px', borderRadius: 20, marginTop: 10 }}>
            <Target size={20} color="var(--amber)" style={{ flex: 'none' }} />
            <span className="grow" style={{ fontSize: 13, color: '#FFE2B0' }}>Похожие «{hint.label}» занимали ~{hint.suggestMin} мин. Советую сложность {hint.suggestDifficulty}.</span>
            <button className="btn btn-xs" style={{ background: 'var(--amber)', color: 'var(--amber-ink)', height: 36 }} onClick={() => { play('aiAccept'); setDifficulty(hint.suggestDifficulty); setDuration(hint.suggestMin); setTimerMode('timer'); setHintDismissed(true); }}>Принять</button>
          </div>
        )}

        {/* Когда */}
        <div className="label" style={{ marginTop: 18 }}>Когда</div>
        <div className="row-flex" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="chip" style={{ height: 44, borderRadius: 16, padding: '0 16px' }} aria-pressed={date === today} onClick={() => setDate(today)}>Сегодня</button>
          <button className="chip" style={{ height: 44, borderRadius: 16, padding: '0 16px' }} aria-pressed={date === tomorrow} onClick={() => setDate(tomorrow)}>Завтра</button>
          <button className="chip" style={{ height: 44, borderRadius: 16, padding: '0 16px' }} aria-pressed={!!otherDate} onClick={askDate}>
            {otherDate ? `${WD_SHORT[weekdayMon(otherDate)]}, ${fromISO(otherDate).getDate()}` : 'Дата'}
          </button>
          <span style={{ flex: 1 }} />
          <button className="chip num" style={{ height: 44, borderRadius: 16, padding: '0 14px' }} onClick={askTime}>
            {time ?? 'Время'}
          </button>
          {kind === 'meeting' && (
            <button className="chip num" style={{ height: 44, borderRadius: 16, padding: '0 14px' }} onClick={() => setReq({ kind: 'time', glow, title: 'Конец встречи', value: shownEnd ?? roundNow(), onDone: setEndTime })}>
              <span className="dim" style={{ fontSize: 12 }}>до</span>{shownEnd ?? '—'}
            </button>
          )}
        </div>
        <div className="between dim" style={{ fontSize: 12, marginTop: 8 }}>
          <span>{date ? fmtWdDay(date) : 'Без даты — в бэклоге'}</span>
          {kind === 'task' && date && <button style={{ fontSize: 12, color: 'var(--text-muted)', minHeight: 28 }} onClick={() => setDate(null)}>В бэклог</button>}
        </div>

        {/* Встреча: ссылка и участники */}
        {kind === 'meeting' && (
          <div className="col" style={{ gap: 8, marginTop: 16 }}>
            <input className="field" value={link} onChange={(e) => setLink(e.target.value)} placeholder="Ссылка: Zoom, Meet, Телемост…" inputMode="url" aria-label="Ссылка" />
            <input className="field" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Место · необязательно" aria-label="Место" />
            <input className="field" value={participants} onChange={(e) => setParticipants(e.target.value)} placeholder="Участники через запятую" aria-label="Участники" />
          </div>
        )}

        {/* Таймер */}
        {kind === 'task' && (
          <>
            <div className="label" style={{ marginTop: 18 }}>Таймер</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 8 }}>
              {([['free', 'Без срока', 'секундомер'], ['timer', 'Таймер', 'обратный отсчёт'], ['until', 'До времени', 'к дедлайну']] as [TimerMode, string, string][]).map(([v, l, h]) => (
                <button key={v} className={timerMode === v ? 'g-hot' : 'g-row'} aria-pressed={timerMode === v} onClick={() => setTimerMode(v)}
                  style={{ borderRadius: 20, padding: '12px 12px', textAlign: 'left', minHeight: 62, border: timerMode === v ? undefined : '1px solid rgba(255,255,255,.06)', boxShadow: timerMode === v ? undefined : 'none' }}>
                  <span style={{ display: 'block', fontWeight: 700, fontSize: 14 }}>{l}</span>
                  <span style={{ fontSize: 11, opacity: timerMode === v ? 0.75 : 1, color: timerMode === v ? undefined : 'var(--text-dim)' }}>{h}</span>
                </button>
              ))}
            </div>
            {timerMode === 'timer' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0,1fr))', gap: 8, marginTop: 10 }}>
                {TIMER_PRESETS.map((m) => (
                  <button key={m} className="chip" style={{ height: 44, justifyContent: 'center', padding: 0, borderRadius: 16 }} aria-pressed={duration === m} onClick={() => setDuration(m)}>
                    {m < 60 ? `${m} мин` : m === 90 ? '1,5 ч' : `${m / 60} ч`}
                  </button>
                ))}
              </div>
            )}
            {timerMode === 'timer' && !TIMER_PRESETS.includes(duration) && <div className="dim" style={{ fontSize: 12, marginTop: 8 }}>Своё значение: {fmtDuration(duration)}</div>}
            {timerMode === 'until' && (
              <button className="between g-row" style={{ width: '100%', marginTop: 10, padding: '0 16px', height: 52, borderRadius: 16, border: '1px solid var(--line-soft)' }}
                onClick={() => setReq({ kind: 'time', glow, title: 'Дедлайн', value: deadline, onDone: (v) => v && setDeadline(v) })}>
                <span className="muted" style={{ fontSize: 14 }}>Дедлайн</span>
                <span className="num" style={{ fontWeight: 700, fontSize: 16 }}>{deadline}</span>
              </button>
            )}
            {timerMode === 'free' && <div className="dim" style={{ fontSize: 12, marginTop: 8 }}>Секундомер считает вверх; каждые 25 минут подскажу про перерыв.</div>}

            {/* Сложность */}
            <div className="between" style={{ marginTop: 18, marginBottom: 10 }}>
              <span className="label" style={{ margin: 0 }}>Сложность</span>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--crimson-soft)' }}>{DIFFICULTY_LABEL[difficulty]}</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0,1fr))', gap: 8 }}>
              {[1, 2, 3, 4, 5].map((d) => (
                <button key={d} className={difficulty === d ? 'g-hot' : 'g-row'} aria-pressed={difficulty === d} aria-label={`Сложность ${d}, ${DIFFICULTY_LABEL[d]}`} onClick={() => { play('select'); setDifficulty(d); }}
                  style={{ borderRadius: 18, height: 60, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, border: difficulty === d ? undefined : '1px solid rgba(255,255,255,.06)', boxShadow: difficulty === d ? undefined : 'none' }}>
                  <DifficultySteps value={d} active={difficulty === d} />
                  <span className="display" style={{ fontSize: 16 }}>{d}</span>
                </button>
              ))}
            </div>
            {difficulty === 5 && timerMode === 'free' && <div className="dim" style={{ fontSize: 12, marginTop: 8 }}>Для полного XP за «5» нужен таймер или подтверждение результата.</div>}
          </>
        )}

        {/* Пуш */}
        <div className="label" style={{ marginTop: 18 }}>Пуш-напоминание</div>
        <div className="chips">
          {REMINDER_OPTIONS.map((r) => (
            <button key={r.min} className="chip" style={{ height: 44, borderRadius: 16, padding: '0 16px' }} aria-pressed={reminders.includes(r.min)} onClick={() => setReminders((x) => (x.includes(r.min) ? x.filter((y) => y !== r.min) : [...x, r.min]))}>{r.label}</button>
          ))}
        </div>
        {reminders.length > 0 && !time && <div className="dim" style={{ fontSize: 12, marginTop: 8 }}>Укажи время — без него напоминание не сработает.</div>}

        {/* Настройки */}
        <div className="glass g-ink settings-card" style={{ marginTop: 18 }}>
          <button className="settings-row" onClick={() => setRepeat(REPEATS[(REPEATS.indexOf(repeat) + 1) % REPEATS.length])}>
            <span className="muted">Повтор</span><span className="val" style={{ color: 'var(--text)', fontWeight: 600 }}>{REPEAT_LABEL[repeat]}<ChevronRight size={16} /></span>
          </button>
          {kind === 'task' && (
            <button className="settings-row" onClick={() => setPicker('category')}>
              <span className="muted">Категория</span>
              <span className="val" style={{ color: 'var(--text)', fontWeight: 600 }}>{category ? <><Dot color={allCats.find((c) => c.name === category)?.color ?? 'var(--crimson)'} square size={9} />{category}</> : 'Нет'}<ChevronRight size={16} /></span>
            </button>
          )}
          <div className="settings-row">
            <span className="muted">Спринт</span>
            <span className="val" style={{ color: 'var(--text)', fontWeight: 600 }}>{sprint ? <><Dot color="var(--blue)" size={8} />«{sprint.name}» · по дате</> : <span className="muted" style={{ fontWeight: 500 }}>вне спринта</span>}</span>
          </div>
          {kind === 'task' && (
            <div style={{ borderTop: '1px solid var(--line-soft)', padding: '10px 16px 14px' }}>
              <div className="muted" style={{ marginBottom: 6 }}>Подзадачи{subtasks.length ? ` · ${subtasks.length}` : ''}</div>
              <Checklist items={subtasks} onChange={setSubtasks} />
            </div>
          )}
        </div>
        <div style={{ height: 8 }} />
      </Sheet>

      <Picker req={req} onClose={() => setReq(null)} />

      {picker === 'tags' && (
        <PickerSheet title="Теги" glow="crimson" multi hashPrefix kindWord="тег" options={allTags.map((v) => ({ value: v }))} selected={tags}
          onClose={() => setPicker(null)} onDone={(v) => { setTags(v); setPicker(null); }}
          onCreate={(v) => { const r = addUnique(settings.userTags, v); void s.updateSettings({ userTags: r.list }); }} />
      )}
      {picker === 'meeting' && (
        <PickerSheet title="Тип встречи" glow="blue" multi={false} rows kindWord="тип" options={allMeet.map((m) => ({ value: m.name, hint: m.hint, meta: `${m.defaultMin} мин` }))} selected={meetingType ? [meetingType] : []}
          onClose={() => setPicker(null)}
          onDone={(v) => { setMeetingType(v[0] ?? null); const mt = allMeet.find((m) => m.name === v[0]); if (mt && time) setEndTime(addMinHM(time, mt.defaultMin)); setPicker(null); }}
          onCreate={(v) => { if (!settings.userMeetingTypes.some((m) => m.name.toLowerCase() === v.toLowerCase())) void s.updateSettings({ userMeetingTypes: [...settings.userMeetingTypes, { name: v, defaultMin: 30, hint: 'свой тип' }] }); }} />
      )}
      {picker === 'category' && (
        <PickerSheet title="Категория" glow="amber" multi={false} rows kindWord="категория" options={allCats.map((c) => ({ value: c.name, color: c.color }))} selected={category ? [category] : []}
          onClose={() => setPicker(null)} onDone={(v) => { setCategory(v[0] ?? null); setPicker(null); }}
          onCreate={(v) => { if (!settings.userCategories.some((c) => c.name.toLowerCase() === v.toLowerCase())) void s.updateSettings({ userCategories: [...settings.userCategories, { name: v, color: ['#FF4D62', '#6EA0FF', '#FFB547', '#B48CFF', '#7FD9A0', '#FF8A3D'][settings.userCategories.length % 6] }] }); }} />
      )}
    </>
  );
}

