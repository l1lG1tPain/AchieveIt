// Звуки: короткие сигналы действий синтезируются на лету (WebAudio),
// сигналы конца таймера и перерыва — из TeaTimer (public/sounds).

export type EndSound = 'gong' | 'bell' | 'soft';
export const END_SOUNDS: { value: EndSound; label: string }[] = [
  { value: 'bell', label: 'Колокольчик' },
  { value: 'gong', label: 'Гонг' },
  { value: 'soft', label: 'Мягкий звон' },
];
export type Sfx = 'create' | 'done' | 'level' | 'delete' | 'start' | 'pause' | 'tick' | 'break' | 'remind';

let enabled = true;
let endSound: EndSound = 'bell';
let ctx: AudioContext | null = null;
const buffers = new Map<EndSound, AudioBuffer>();

export function configureSound(on: boolean, end: EndSound) {
  enabled = on;
  endSound = end;
  if (on && ctx) void load(end);
}

function audio(): AudioContext | null {
  if (typeof window === 'undefined' || !window.AudioContext) return null;
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Браузер разрешает звук только после первого касания. */
export function unlockSound() {
  const once = () => { audio(); void load(endSound); };
  window.addEventListener('pointerdown', once, { once: true });
  window.addEventListener('keydown', once, { once: true });
}

async function load(name: EndSound): Promise<AudioBuffer | null> {
  const have = buffers.get(name);
  if (have) return have;
  const a = audio();
  if (!a) return null;
  try {
    const data = await (await fetch(`/sounds/${name}.mp3`)).arrayBuffer();
    const buf = await a.decodeAudioData(data);
    buffers.set(name, buf);
    return buf;
  } catch { return null; }
}

/** нота: частота, задержка, длительность, громкость */
type Note = [freq: number, at: number, dur: number, gain?: number, to?: number];
const SFX: Record<Sfx, { type: OscillatorType; notes: Note[] }> = {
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

export function play(name: Sfx) {
  if (!enabled) return;
  const a = audio();
  if (!a) return;
  const { type, notes } = SFX[name];
  for (const [freq, at, dur, gain = 0.12, to] of notes) {
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at;
    o.type = type;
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

/** Конец таймера или перерыва. */
export function playEnd(force?: EndSound) {
  if (!enabled && !force) return;
  void load(force ?? endSound).then((buf) => {
    const a = audio();
    if (!a || !buf) return;
    const src = a.createBufferSource();
    src.buffer = buf;
    src.connect(a.destination);
    src.start();
  });
}

export function haptic(ms = 8) {
  if (typeof navigator !== 'undefined') navigator.vibrate?.(ms);
}
