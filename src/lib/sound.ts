// Звуки: сигналы действий — файлы public/sounds/sfx/<стиль>/<событие>.mp3 (карта — там же в README),
// пока файл не загружен, играет синтезированный запасной. Конец таймера и перерыва — public/sounds.

export type EndSound = 'gong' | 'bell' | 'soft';
export const END_SOUNDS: { value: EndSound; label: string }[] = [
  { value: 'bell', label: 'Колокольчик' },
  { value: 'gong', label: 'Гонг' },
  { value: 'soft', label: 'Мягкий звон' },
];

export type SfxPack = 'soft' | 'arcade' | 'glass' | 'minimal';
export const SFX_PACKS: { value: SfxPack; label: string }[] = [
  { value: 'soft', label: 'Мягкий' },
  { value: 'arcade', label: 'Игровой' },
  { value: 'glass', label: 'Стеклянный' },
  { value: 'minimal', label: 'Минимальный' },
];

export type Sfx =
  | 'create' | 'done' | 'undo' | 'level' | 'rank' | 'title' | 'bonus' | 'streak' | 'unlock' | 'delete'
  | 'start' | 'pause' | 'resume' | 'addtime' | 'overtime' | 'fail' | 'move' | 'tick' | 'untick' | 'break'
  | 'breakEnd' | 'remind' | 'inbox' | 'readAll' | 'warning' | 'info' | 'rewardAdd' | 'rewardClaim' | 'blocked'
  | 'sprint' | 'aiAccept' | 'select' | 'toggleOn' | 'toggleOff' | 'open' | 'close' | 'dragStart' | 'drop'
  | 'success' | 'error' | 'login' | 'logout';

const FREQUENT: Sfx[] = ['create', 'done', 'tick', 'untick', 'start', 'pause', 'select', 'open', 'close'];
/** фоновые звуки уступают звуку самого действия; чем правее, тем важнее */
const AMBIENT: Sfx[] = ['close', 'open', 'info', 'warning'];

let enabled = true;
let endSound: EndSound = 'bell';
let pack: SfxPack = 'soft';
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let unlocked = false;
let muted = 0;
let lastAction = 0;
let ambient: { name: Sfx; timer: ReturnType<typeof setTimeout> } | null = null;
const buffers = new Map<string, AudioBuffer>();
const last = new Map<Sfx, number>();

export function configureSound(on: boolean, end: EndSound, style: SfxPack = 'soft') {
  enabled = on;
  endSound = end;
  pack = style;
  if (on && unlocked) preload();
}

/** Всё, что происходит внутри fn (загрузка, демо-данные), звучать не должно. */
export async function quietly<T>(fn: () => Promise<T>): Promise<T> {
  muted++;
  try { return await fn(); } finally { muted--; }
}

function audio(): AudioContext | null {
  if (typeof window === 'undefined' || !window.AudioContext) return null;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.6; // тише звонка конца таймера
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Браузер разрешает звук только после первого касания. */
export function unlockSound() {
  const once = () => {
    if (unlocked) return;
    unlocked = true;
    audio();
    void load(`/sounds/${endSound}.mp3`);
    if (enabled) preload();
  };
  window.addEventListener('pointerdown', once, { once: true, capture: true });
  window.addEventListener('keydown', once, { once: true, capture: true });
}

const sfxUrl = (name: Sfx, style: SfxPack) => `/sounds/sfx/${style}/${name}.mp3`;
function preload() { for (const n of FREQUENT) void load(sfxUrl(n, pack)); }

async function load(url: string): Promise<AudioBuffer | null> {
  const have = buffers.get(url);
  if (have) return have;
  const a = audio();
  if (!a) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = await a.decodeAudioData(await res.arrayBuffer());
    buffers.set(url, buf);
    return buf;
  } catch { return null; }
}

function start(buf: AudioBuffer, out: AudioNode) {
  const src = ctx!.createBufferSource();
  src.buffer = buf;
  src.connect(out);
  src.start();
}

/** нота: частота, задержка, длительность, громкость */
type Note = [freq: number, at: number, dur: number, gain?: number, to?: number];
const SYNTH: Partial<Record<Sfx, { type: OscillatorType; notes: Note[] }>> = {
  create: { type: 'sine', notes: [[523, 0, 0.1], [784, 0.07, 0.16]] },
  done: { type: 'triangle', notes: [[523, 0, 0.14], [659, 0.08, 0.14], [784, 0.16, 0.16], [1047, 0.24, 0.4]] },
  level: { type: 'triangle', notes: [[392, 0, 0.14], [523, 0.1, 0.14], [659, 0.2, 0.14], [784, 0.3, 0.2], [1047, 0.44, 0.6]] },
  delete: { type: 'sine', notes: [[340, 0, 0.2, 0.14, 140]] },
  start: { type: 'sine', notes: [[440, 0, 0.22, 0.14, 880]] },
  pause: { type: 'sine', notes: [[660, 0, 0.18, 0.12, 440]] },
  tick: { type: 'sine', notes: [[1400, 0, 0.05, 0.07]] },
  break: { type: 'sine', notes: [[587, 0, 0.5, 0.1], [440, 0.22, 0.7, 0.1]] },
  remind: { type: 'sine', notes: [[880, 0, 0.16], [1175, 0.14, 0.34]] },
};

function synth(name: Sfx) {
  const a = ctx, s = SYNTH[name];
  if (!a || !s) return;
  for (const [freq, at, dur, gain = 0.12, to] of s.notes) {
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at;
    o.type = s.type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
}

function emit(name: Sfx, style: SfxPack) {
  if (!audio()) return;
  const now = Date.now();
  if (now - (last.get(name) ?? 0) < 80) return;
  last.set(name, now);
  const url = sfxUrl(name, style);
  const buf = buffers.get(url);
  if (buf) return start(buf, master!);
  synth(name);
  void load(url);
}

export function play(name: Sfx) {
  // до первого касания молчим: иначе отложенные сигналы прозвучат разом
  if (!enabled || muted || !unlocked) return;
  const rank = AMBIENT.indexOf(name);
  if (rank < 0) {
    lastAction = Date.now();
    emit(name, pack);
    return;
  }
  // фоновый звук ждёт: если само действие уже прозвучало, он не нужен
  if (ambient && AMBIENT.indexOf(ambient.name) > rank) return;
  if (ambient) clearTimeout(ambient.timer);
  ambient = { name, timer: setTimeout(() => { ambient = null; if (Date.now() - lastAction > 600) emit(name, pack); }, 120) };
}

/** Пример стиля в профиле: звучит и при выключенных звуках. */
export function preview(name: Sfx, style: SfxPack) {
  unlocked = true;
  void load(sfxUrl(name, style)).then((buf) => { if (buf && audio()) start(buf, master!); });
}

/** Конец таймера или перерыва. */
export function playEnd(force?: EndSound) {
  if (!force) {
    if (!enabled || muted) return;
    lastAction = Date.now();
  }
  void load(`/sounds/${force ?? endSound}.mp3`).then((buf) => {
    const a = audio();
    if (a && buf) start(buf, a.destination);
  });
}

export function haptic(ms = 8) {
  if (typeof navigator !== 'undefined') navigator.vibrate?.(ms);
}
