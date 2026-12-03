import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAudio } from '../src/services/audio.js';
import { ALARM_IDS, ALARMS, CUES, SAMPLE_IDS, scheduleNotes, soundLength, volumeToGain } from '../src/services/sounds.js';
import { SCHEMA } from '../src/services/settings.js';

afterEach(() => vi.unstubAllGlobals());

// A fake AudioContext that records what gets scheduled.
function fakeContext(state = 'running') {
  const ctx = {
    state,
    currentTime: 0,
    destination: { name: 'destination' },
    oscillators: [],
    gains: [],
    resume: vi.fn(() => {
      ctx.state = 'running';
      return Promise.resolve();
    }),
    createOscillator() {
      const o = {
        type: '',
        frequency: { value: 0 },
        connect: vi.fn(),
        start: vi.fn((t) => (o.startAt = t)),
        stop: vi.fn((t) => (o.stopAt = t)),
      };
      ctx.oscillators.push(o);
      return o;
    },
    sources: [],
    createBufferSource() {
      const b = { buffer: null, connect: vi.fn(), start: vi.fn((t) => (b.startAt = t)) };
      ctx.sources.push(b);
      return b;
    },
    createGain() {
      const g = {
        gain: {
          value: 1,
          events: [],
          setValueAtTime: vi.fn((v, t) => g.gain.events.push(['set', v, t])),
          exponentialRampToValueAtTime: vi.fn((v, t) => g.gain.events.push(['ramp', v, t])),
          cancelScheduledValues: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      ctx.gains.push(g);
      return g;
    },
  };
  return ctx;
}

// Manual timers.
function fakeTimers() {
  let id = 0;
  const pending = new Map();
  return {
    setTimeout: (fn, ms) => {
      pending.set(++id, { fn, ms });
      return id;
    },
    clearTimeout: (i) => pending.delete(i),
    /** Run every timer due within `ms` (one round). */
    run(filter = () => true) {
      for (const [i, t] of Array.from(pending)) {
        if (!filter(t)) continue;
        pending.delete(i);
        t.fn();
      }
    },
    pending,
  };
}

describe('sound catalogue', () => {
  it('has a sound for every alarm id the settings allow', () => {
    expect(ALARM_IDS.sort()).toEqual(SCHEMA['sound.alarm'].values.slice().sort());
  });

  it('every note is well-formed and every alarm fits its loop period', () => {
    for (const sound of Object.values(ALARMS).concat(Object.values(CUES))) {
      for (const n of sound.notes) {
        expect(n.freq).toBeGreaterThan(20);
        expect(n.freq).toBeLessThan(20000);
        expect(n.dur).toBeGreaterThan(n.attack);
        expect(n.gain).toBeGreaterThan(0);
        expect(n.gain).toBeLessThanOrEqual(1);
        expect(['sine', 'square', 'triangle', 'sawtooth']).toContain(n.type);
      }
    }
    for (const id of ALARM_IDS) expect(soundLength(ALARMS[id])).toBeLessThanOrEqual(ALARMS[id].period);
  });

  it('maps volume 1–10 onto a perceptual gain curve', () => {
    expect(volumeToGain(10)).toBe(1);
    expect(volumeToGain(5)).toBe(0.25);
    expect(volumeToGain(0)).toBe(0);
    expect(volumeToGain(99)).toBe(1);
  });

  it('schedules each note with an attack/decay envelope', () => {
    const ctx = fakeContext();
    const oscs = scheduleNotes(ctx, 'dest', ALARMS.chime, 10);
    expect(oscs.length).toBe(2);
    expect(oscs[0].frequency.value).toBe(880);
    expect(oscs[1].startAt).toBeCloseTo(10.18);
    expect(ctx.gains[0].gain.events[0]).toEqual(['set', 0.0001, 10]);
    expect(ctx.gains[0].connect).toHaveBeenCalledWith('dest');
  });
});

describe('audio service', () => {
  function setup(state) {
    const ctx = fakeContext(state);
    const timers = fakeTimers();
    const audio = createAudio({ makeContext: () => ctx, setTimeout: timers.setTimeout, clearTimeout: timers.clearTimeout });
    return { ctx, timers, audio };
  }

  it('creates the context lazily, with master volume', () => {
    const made = vi.fn(() => fakeContext());
    const audio = createAudio({ makeContext: made });
    audio.setVolume(5); // before the context exists
    expect(made).not.toHaveBeenCalled();
    expect(audio.available).toBe(true);
    expect(made).toHaveBeenCalledTimes(1);
    audio.play('chime');
    expect(made).toHaveBeenCalledTimes(1);
  });

  it('applies volume to the master gain', () => {
    const { ctx, audio } = setup();
    audio.play('chime');
    const master = ctx.gains[0];
    expect(master.gain.value).toBe(volumeToGain(7));
    audio.setVolume(10);
    expect(master.gain.setValueAtTime).toHaveBeenCalledWith(1, 0);
  });

  it('resumes a suspended context', () => {
    const { ctx, audio } = setup('suspended');
    audio.cue('tick');
    expect(ctx.resume).toHaveBeenCalled();
  });

  it('plays sounds and cues, and rejects unknown ids', () => {
    const { ctx, audio } = setup();
    expect(audio.play('bell')).toBe(true);
    expect(audio.cue('warning')).toBe(true);
    expect(audio.play('nope')).toBe(false);
    expect(audio.cue('nope')).toBe(false);
    expect(ctx.oscillators.length).toBe(ALARMS.bell.notes.length + CUES.warning.notes.length);
  });

  it('loops an alarm ahead of time until stopped', () => {
    const { ctx, timers, audio } = setup();
    expect(audio.startAlarm('chime', { fadeIn: false, autoStopSec: 0 })).toBe(true);
    expect(audio.alarmPlaying).toBe(true);
    const first = ctx.oscillators.length;
    expect(first).toBe(ALARMS.chime.notes.length); // one repeat inside the look-ahead
    ctx.currentTime = 1.9;
    timers.run(); // poll
    expect(ctx.oscillators.length).toBe(first * 2);
    audio.stopAlarm();
    expect(audio.alarmPlaying).toBe(false);
    timers.run(); // the delayed disconnect
    const alarmGain = ctx.gains[1];
    expect(alarmGain.disconnect).toHaveBeenCalled();
    expect(timers.pending.size).toBe(0);
    audio.stopAlarm(); // harmless when nothing plays
  });

  it('fades in over 3 s when asked', () => {
    const { ctx, audio } = setup();
    audio.startAlarm('bell', { fadeIn: true, autoStopSec: 0 });
    const g = ctx.gains[1].gain.events;
    expect(g[0]).toEqual(['set', 0.0001, 0]);
    expect(g[1]).toEqual(['ramp', 1, 3]);
  });

  it('auto-stops and tells the caller', () => {
    const { timers, audio } = setup();
    const onAutoStop = vi.fn();
    audio.startAlarm('beeps', { autoStopSec: 60, onAutoStop });
    timers.run((t) => t.ms === 60_000);
    expect(audio.alarmPlaying).toBe(false);
    expect(onAutoStop).toHaveBeenCalled();
    audio.startAlarm('beeps', { autoStopSec: 30 });
    timers.run((t) => t.ms === 30_000); // no callback given: fine
    expect(audio.alarmPlaying).toBe(false);
  });

  it('starting a new alarm replaces the old one', () => {
    const { ctx, audio } = setup();
    audio.startAlarm('chime');
    audio.startAlarm('bell');
    expect(ctx.gains[1].disconnect).not.toHaveBeenCalled(); // fades out first
    expect(audio.alarmPlaying).toBe(true);
    expect(audio.startAlarm('nope')).toBe(false);
  });

  it('is silent but safe without Web Audio', () => {
    const audio = createAudio({ makeContext: () => null });
    expect(audio.available).toBe(false);
    expect(audio.play('chime')).toBe(false);
    expect(audio.startAlarm('chime')).toBe(false);
    audio.setVolume(3);
    audio.stopAlarm();
    const broken = createAudio({
      makeContext: () => {
        throw new Error('NotAllowed');
      },
    });
    expect(broken.available).toBe(false);
  });

  it('finds AudioContext or webkitAudioContext on window by default', () => {
    expect(createAudio().available).toBe(false); // node: no window
    vi.stubGlobal('window', { webkitAudioContext: function Ctx() { return fakeContext(); } });
    expect(createAudio().available).toBe(true);
  });

  it('survives a resume() that rejects', async () => {
    const ctx = fakeContext('suspended');
    ctx.resume = () => Promise.reject(new Error('no gesture'));
    const audio = createAudio({ makeContext: () => ctx });
    expect(audio.play('chime')).toBe(true);
    await Promise.resolve();
  });
});

describe('recorded alarms', () => {
  const flush = async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); };

  it('classic and gentle have recordings that fit their loop', () => {
    expect(SAMPLE_IDS).toEqual(['classic', 'gentle', 'fanfare']);
    for (const id of SAMPLE_IDS) expect(ALARMS[id].sample.url).toBe(`sounds/${id}.m4a`);
  });

  it('plays the generated notes until the recording loads, then the recording', async () => {
    const ctx = fakeContext();
    const timers = fakeTimers();
    const loadSample = vi.fn((c, url) => Promise.resolve({ url }));
    const audio = createAudio({ makeContext: () => ctx, loadSample, setTimeout: timers.setTimeout, clearTimeout: timers.clearTimeout });
    audio.play('classic'); // creates the context, starts loading
    expect(loadSample.mock.calls.map((c) => c[1])).toEqual(['sounds/classic.m4a', 'sounds/gentle.m4a', 'sounds/fanfare.m4a']);
    expect(ctx.sources.length).toBe(0);
    expect(ctx.oscillators.length).toBe(ALARMS.classic.notes.length);
    await flush();
    audio.play('classic');
    expect(ctx.sources.length).toBe(1);
    expect(ctx.sources[0].buffer).toEqual({ url: 'sounds/classic.m4a' });
    audio.startAlarm('gentle', { fadeIn: false, autoStopSec: 0 });
    expect(ctx.sources.length).toBe(2);
    ctx.currentTime = 5.5;
    timers.run();
    expect(ctx.sources[2].startAt).toBeCloseTo(0.02 + ALARMS.gentle.sample.period);
    audio.stopAlarm();
  });

  it('keeps the generated version when a recording fails', async () => {
    const ctx = fakeContext();
    const audio = createAudio({ makeContext: () => ctx, loadSample: () => Promise.reject(new Error('no')) });
    audio.play('gentle');
    await flush();
    audio.play('gentle');
    expect(ctx.sources.length).toBe(0);
    expect(ctx.oscillators.length).toBe(2 * ALARMS.gentle.notes.length);
  });

  it('loads over XHR and decodes, accepting file: status 0', async () => {
    const sent = [];
    class FakeXHR {
      open(m, url) { this.url = url; }
      send() { sent.push(this); }
    }
    vi.stubGlobal('XMLHttpRequest', FakeXHR);
    const ctx = fakeContext();
    ctx.decodeAudioData = vi.fn((data, ok) => ok({ decoded: data }));
    const audio = createAudio({ makeContext: () => ctx });
    audio.play('chime');
    expect(sent.map((x) => x.url)).toEqual(['sounds/classic.m4a', 'sounds/gentle.m4a', 'sounds/fanfare.m4a']);
    Object.assign(sent[0], { status: 0, response: 'bytes' });
    sent[0].onload();
    Object.assign(sent[1], { status: 404, response: 'nope' });
    sent[1].onload();
    await flush();
    audio.play('classic');
    audio.play('gentle');
    expect(ctx.sources.length).toBe(1);
    expect(ctx.sources[0].buffer).toEqual({ decoded: 'bytes' });
    sent[1].onerror(); // a late error is harmless
  });

  it('plays one Settings preview at a time', () => {
    const ctx = fakeContext();
    const timers = fakeTimers();
    const audio = createAudio({ makeContext: () => ctx, loadSample: () => new Promise(() => {}), setTimeout: timers.setTimeout, clearTimeout: timers.clearTimeout });
    // Preview voices are the gains wired straight into the master gain.
    const voices = () => ctx.gains.filter((g) => g.connect.mock.calls.some((c) => c[0] === ctx.gains[0]));
    audio.play('classic');
    const first = voices()[0];
    audio.play('gentle');
    const second = voices()[1];
    expect(second).not.toBe(first);
    expect(first.gain.events[first.gain.events.length - 1][0]).toBe('ramp'); // fading out
    expect(second.gain.events.length).toBe(0); // still playing
    audio.stopPreview();
    expect(second.gain.events[second.gain.events.length - 1][0]).toBe('ramp');
    audio.stopPreview(); // nothing playing: harmless
  });
});
