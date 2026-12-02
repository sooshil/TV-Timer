// The sound catalogue, as data. Every sound is generated with Web Audio
// oscillators: zero bytes in the package and no licensing questions
// (REWRITE_PLAN §6). The ids match the `sound.alarm` setting.
//
// A note is { t, freq, dur, type?, gain?, attack? }: start time in seconds
// from the sound's start, frequency in Hz, length in seconds (the envelope
// decays to silence by then). Alarms loop every `period` seconds.
//
// The plan also wants 2–4 sampled sounds (classic alarm, gentle wake,
// fanfare). Until CC0 recordings are chosen, 'classic', 'gentle' and
// 'fanfare' are synthesised stand-ins with the same ids, so swapping in a
// sample later needs no settings migration.

const n = (t, freq, dur, type = 'sine', gain = 1, attack = 0.01) => ({ t, freq, dur, type, gain, attack });

// Note frequencies (equal temperament, A4 = 440 Hz).
const C5 = 523.25;
const E5 = 659.25;
const G4 = 392.0;
const G5 = 783.99;
const C6 = 1046.5;
const A5 = 880.0;
const E6 = 1318.51;

/** Bell: a fundamental plus inharmonic partials, long decay. */
function bellStrike(at, f) {
  return [n(at, f, 1.8, 'sine', 1), n(at, f * 2.76, 1.2, 'sine', 0.35), n(at, f * 5.4, 0.6, 'sine', 0.15)];
}

export const ALARMS = {
  chime: { period: 2.0, notes: [n(0, A5, 0.6), n(0.18, E6, 0.8)] },
  bell: { period: 3.2, notes: bellStrike(0, 660).concat(bellStrike(1.2, 660)) },
  beeps: {
    period: 1.2,
    notes: [0, 0.2, 0.4, 0.6].map((at) => n(at, 1000, 0.1, 'square', 0.35, 0.005)),
  },
  marimba: {
    period: 1.6,
    notes: [C5, E5, G5, C6].map((f, i) => n(i * 0.14, f, 0.45, 'triangle', 0.9, 0.005)),
  },
  classic: {
    period: 1.0,
    notes: [0, 0.06, 0.12, 0.18, 0.24, 0.3, 0.36, 0.42].map((at, i) =>
      n(at, i % 2 ? 900 : 1200, 0.055, 'square', 0.3, 0.003)),
  },
  gentle: { period: 3.0, notes: [n(0, C5, 1.6, 'sine', 0.8, 0.3), n(0.5, E5, 1.6, 'sine', 0.6, 0.3), n(1.0, G5, 1.8, 'sine', 0.5, 0.3)] },
  fanfare: {
    period: 2.4,
    notes: [n(0, G4, 0.18, 'triangle'), n(0.2, C5, 0.18, 'triangle'), n(0.4, E5, 0.18, 'triangle'), n(0.6, G5, 0.9, 'triangle')],
  },
};

/** Short cues: warning chimes, the last-10-seconds tick, routine transitions. */
export const CUES = {
  warning: { notes: [n(0, E5, 0.5, 'sine', 0.7), n(0.15, A5, 0.7, 'sine', 0.6)] },
  tick: { notes: [n(0, 1500, 0.03, 'square', 0.25, 0.002)] },
  transition: { notes: [n(0, C5, 0.25, 'triangle', 0.8), n(0.12, G5, 0.5, 'triangle', 0.8)] },
};

export const ALARM_IDS = Object.keys(ALARMS);

/** Seconds from a sound's start until its last note has died away. */
export function soundLength(sound) {
  let end = 0;
  for (const note of sound.notes) end = Math.max(end, note.t + note.dur);
  return end;
}

/** Volume setting 1–10 → gain. Squared, because loudness is perceived roughly that way. */
export function volumeToGain(level) {
  const v = Math.max(0, Math.min(10, level)) / 10;
  return v * v;
}

/**
 * Schedule a sound's notes on an AudioContext, starting at time t0
 * (context seconds), into `dest`. Returns the oscillators.
 */
export function scheduleNotes(ctx, dest, sound, t0) {
  const oscs = [];
  for (const note of sound.notes) {
    const start = t0 + note.t;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = note.type;
    osc.frequency.value = note.freq;
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(note.gain, start + note.attack);
    env.gain.exponentialRampToValueAtTime(0.0001, start + note.dur);
    osc.connect(env);
    env.connect(dest);
    osc.start(start);
    osc.stop(start + note.dur + 0.05);
    oscs.push(osc);
  }
  return oscs;
}
