// The sound catalogue, as data. Every sound is generated with Web Audio
// oscillators: zero bytes in the package and no licensing questions
// (REWRITE_PLAN §6). The ids match the `sound.alarm` setting.
//
// A note is { t, freq, dur, type?, gain?, attack? }: start time in seconds
// from the sound's start, frequency in Hz, length in seconds (the envelope
// decays to silence by then). Alarms loop every `period` seconds.
//
// Sampled sounds (REWRITE_PLAN §6): an alarm may also name a `sample`,
// { url, period }: a short CC0 recording in dist/sounds/ (credits in
// src/assets/sounds/CREDITS.md). Its notes stay as the fallback, played
// until the recording has loaded, or if this TV can't decode it.

const n = (t, freq, dur, type = 'sine', gain = 1, attack = 0.01) => ({ t, freq, dur, type, gain, attack });

// Note frequencies (equal temperament, A4 = 440 Hz).
const C5 = 523.25;
const E5 = 659.25;
const G4 = 392.0;
const G5 = 783.99;
const A4 = 440.0;
const D5 = 587.33;
const F5 = 698.46;
const B5 = 987.77;
const C6 = 1046.5;
const A5 = 880.0;
const E6 = 1318.51;

/** Bell: a fundamental plus inharmonic partials, long decay. */
function bellStrike(at, f) {
  return [n(at, f, 1.8, 'sine', 1), n(at, f * 2.76, 1.2, 'sine', 0.35), n(at, f * 5.4, 0.6, 'sine', 0.15)];
}

/** A brass-ish note: a triangle body with a quieter saw-like edge an octave up. */
function horn(at, f, dur, gain = 0.8) {
  return [n(at, f, dur, 'triangle', gain, 0.02), n(at, f * 2, dur * 0.8, 'sawtooth', gain * 0.12, 0.03)];
}

/** A music-box tine: a pure tone with a faint bright overtone, quick decay. */
function musicBoxNote(at, f) {
  return [n(at, f, 1.2, 'sine', 0.8, 0.004), n(at, f * 4, 0.3, 'sine', 0.12, 0.002)];
}

/** An old twin-bell clock: two hammer hits, each a bright inharmonic clang. */
function clang(at, f) {
  return [n(at, f, 0.09, 'square', 0.22, 0.002), n(at, f * 2.4, 0.07, 'sine', 0.25, 0.002), n(at, f * 3.9, 0.05, 'sine', 0.12, 0.002)];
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
  // A wind-up clock's bells: a fast hammer run, then a breath.
  classic: {
    sample: { url: 'sounds/classic.m4a', period: 3.3 },
    period: 1.1,
    notes: [].concat(...[0, 0.07, 0.14, 0.21, 0.28, 0.35, 0.42, 0.49, 0.56].map((at, i) => clang(at, i % 2 ? 1180 : 1320))),
  },
  // Wake gently: a music-box tune (the id stays 'gentle' so saved settings keep working).
  gentle: {
    sample: { url: 'sounds/gentle.m4a', period: 5.4 },
    period: 5.4,
    notes: [C5, E5, G5, E5, F5, A5, G5, 0, E5, G5, F5, D5, C5]
      .map((f, i) => f && musicBoxNote(i * 0.3, f))
      .filter(Boolean)
      .reduce((all, x) => all.concat(x), []),
  },
  // "Ta-da!" for kids: a pick-up run into a held chord.
  fanfare: {
    sample: { url: 'sounds/fanfare.m4a', period: 2.4 },
    period: 2.8,
    notes: [].concat(
      horn(0, G4, 0.16), horn(0.17, G4, 0.16), horn(0.34, G4, 0.16),
      horn(0.52, C5, 0.5, 0.9), horn(1.02, A4, 0.16), horn(1.2, B5 / 2, 0.16),
      horn(1.38, C5, 1.1, 0.9), horn(1.38, E5, 1.1, 0.5), horn(1.38, G5, 1.1, 0.4)),
  },
};

/** Short cues: warning chimes, the last-10-seconds tick, routine transitions. */
export const CUES = {
  // Five minutes left: two calm notes. One minute left: three, higher, so
  // it's clear which one just played without looking.
  warning: { notes: [n(0, D5, 0.6, 'sine', 0.7), n(0.2, A5, 0.9, 'sine', 0.6)] },
  warning1: { notes: [n(0, F5, 0.4, 'sine', 0.7), n(0.16, A5, 0.4, 'sine', 0.65), n(0.32, D5 * 2, 0.9, 'sine', 0.6)] },
  tick: { notes: [n(0, 1500, 0.03, 'square', 0.25, 0.002)] },
  transition: { notes: [n(0, C5, 0.25, 'triangle', 0.8), n(0.12, G5, 0.5, 'triangle', 0.8)] },
};

export const ALARM_IDS = Object.keys(ALARMS);

/** Alarm ids that use a recording. */
export const SAMPLE_IDS = Object.keys(ALARMS).filter((id) => ALARMS[id].sample);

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
