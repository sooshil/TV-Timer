// Audio service: plays the generated sounds in sounds.js through one
// AudioContext with a master volume (REWRITE_PLAN §6).
//
//   const audio = createAudio();
//   audio.setVolume(7);
//   audio.play('chime');                 // one-shot preview
//   audio.cue('warning');                // short cue
//   audio.startAlarm('bell', { fadeIn: true, autoStopSec: 60, onAutoStop });
//   audio.stopAlarm();                   // any key on the time's-up screen
//
// Alarms with a recording (sounds.js `sample`) load it when the context is
// created and use it once decoded; until then, or if it fails, they play
// their generated notes, so an alarm always sounds.
//
// The context is created on first use. On the Phase 0 TV it started without
// a user gesture (44.1 kHz, ~50 ms latency); resume() covers browsers that
// start it suspended. Without Web Audio every call is a silent no-op.

import { ALARMS, CUES, SAMPLE_IDS, scheduleNotes, volumeToGain } from './sounds.js';

const LOOKAHEAD_S = 0.6; // schedule alarm repeats this far ahead…
const POLL_MS = 200; // …checking this often
const FADE_IN_S = 3;
const FADE_OUT_S = 0.15;
const PREVIEW_FADE_S = 0.06; // quick, so the next preview starts clean

function defaultContext() {
  const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  return Ctx ? new Ctx() : null;
}

/**
 * Fetch and decode a recording. XHR rather than fetch(): it reads the app's
 * own files on the TV (file: URLs report status 0). Callback-style decode
 * for older Chromium.
 */
function defaultLoadSample(ctx, url) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url);
    xhr.responseType = 'arraybuffer';
    xhr.onload = () => {
      if (!xhr.response || (xhr.status !== 200 && xhr.status !== 0)) {
        reject(new Error(`sound ${url}: ${xhr.status}`));
        return;
      }
      ctx.decodeAudioData(xhr.response, resolve, reject);
    };
    xhr.onerror = () => reject(new Error(`sound ${url}`));
    xhr.send();
  });
}

export function createAudio(opts = {}) {
  const makeContext = opts.makeContext || defaultContext;
  const loadSample = opts.loadSample || defaultLoadSample;
  const buffers = {}; // url → AudioBuffer once decoded
  const setT = opts.setTimeout || ((fn, ms) => setTimeout(fn, ms));
  const clearT = opts.clearTimeout || ((id) => clearTimeout(id));

  let ctx;
  let master = null;
  let level = 7;
  let alarm = null; // { gain, poll, autoStop, nextAt, sound }
  let preview = null; // gain node of the Settings preview now sounding

  function ensure() {
    if (ctx === undefined) {
      try {
        ctx = makeContext();
      } catch {
        ctx = null;
      }
      if (ctx) {
        master = ctx.createGain();
        master.gain.value = volumeToGain(level);
        master.connect(ctx.destination);
        for (const id of SAMPLE_IDS) {
          const { url } = ALARMS[id].sample;
          let loading;
          try {
            loading = Promise.resolve(loadSample(ctx, url));
          } catch (e) {
            loading = Promise.reject(e);
          }
          loading.then((buf) => { if (buf) buffers[url] = buf; }).catch(() => {}); // keep the generated version
        }
      }
    }
    if (ctx && ctx.state === 'suspended' && ctx.resume) {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  /** Play a sound once at `at` into `dest`; returns its loop period. */
  function schedule(sound, dest, at) {
    const buf = sound.sample && buffers[sound.sample.url];
    if (buf) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(dest);
      src.start(at);
      return sound.sample.period;
    }
    scheduleNotes(ctx, dest, sound, at);
    return sound.period;
  }

  function playSound(sound) {
    if (!sound || !ensure()) return false;
    schedule(sound, master, ctx.currentTime + 0.02);
    return true;
  }

  function pump() {
    if (!alarm) return;
    while (alarm.nextAt < ctx.currentTime + LOOKAHEAD_S) {
      alarm.nextAt += schedule(alarm.sound, alarm.gain, alarm.nextAt);
    }
    alarm.poll = setT(pump, POLL_MS);
  }

  /** Fade a gain node to silence and unhook it (its sources die with it). */
  function fadeOut(gain, seconds) {
    const now = ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    setT(() => gain.disconnect(), seconds * 1000 + 50);
  }

  /** Silence the Settings preview, so only one plays at a time. */
  function stopPreview() {
    if (!preview) return;
    const g = preview;
    preview = null;
    fadeOut(g, PREVIEW_FADE_S);
  }

  function stopAlarm() {
    if (!alarm) return;
    const a = alarm;
    alarm = null;
    clearT(a.poll);
    if (a.autoStop !== null) clearT(a.autoStop);
    // Notes already scheduled keep their oscillators until they end; cutting
    // the alarm's gain off from the master silences them.
    fadeOut(a.gain, FADE_OUT_S);
  }

  return {
    /** Whether Web Audio exists here (creates the context on first ask). */
    get available() {
      return !!ensure();
    },

    get alarmPlaying() {
      return !!alarm;
    },

    /** Master volume, the `sound.volume` setting (1–10). */
    setVolume(v) {
      level = v;
      if (master) master.gain.setValueAtTime(volumeToGain(v), ctx.currentTime);
    },

    /**
     * Play an alarm sound once (Settings preview). A new preview cuts off
     * the one before, so scrolling through the list never stacks sounds.
     */
    play(id) {
      const sound = ALARMS[id];
      if (!sound || !ensure()) return false;
      stopPreview();
      preview = ctx.createGain();
      preview.connect(master);
      schedule(sound, preview, ctx.currentTime + 0.02);
      return true;
    },

    stopPreview,

    /** Play a short cue: 'warning' (5 min), 'warning1' (1 min), 'tick' or 'transition'. */
    cue(id) {
      return playSound(CUES[id]);
    },

    /**
     * Loop an alarm until stopAlarm(). fadeIn ramps up over 3 s ("Gentle
     * start"); autoStopSec > 0 stops it after that long and calls onAutoStop.
     */
    startAlarm(id, { fadeIn = true, autoStopSec = 60, onAutoStop } = {}) {
      const sound = ALARMS[id];
      if (!sound || !ensure()) return false;
      stopAlarm();
      const gain = ctx.createGain();
      const now = ctx.currentTime;
      if (fadeIn) {
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(1, now + FADE_IN_S);
      } else {
        gain.gain.setValueAtTime(1, now);
      }
      gain.connect(master);
      alarm = { gain, sound, nextAt: now + 0.02, poll: null, autoStop: null };
      if (autoStopSec > 0) {
        alarm.autoStop = setT(() => {
          stopAlarm();
          if (onAutoStop) onAutoStop();
        }, autoStopSec * 1000);
      }
      pump();
      return true;
    },

    stopAlarm,
  };
}
