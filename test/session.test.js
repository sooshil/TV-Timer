import { describe, expect, it } from 'vitest';
import { clampDuration, createClock, createFakeClock, MAX_DURATION_MS } from '../src/core/clock.js';
import * as cd from '../src/core/countdown.js';
import { addRecent, cleanRecents } from '../src/core/recents.js';
import * as sw from '../src/core/stopwatch.js';
import { loadSession, saveSession, SESSION_KEY, SESSION_VERSION } from '../src/services/session.js';
import { createStorage } from '../src/services/storage.js';

const MIN = 60_000;

describe('session (relaunch)', () => {
  it('restores a running timer and stopwatch after the app restarts', () => {
    const storage = createStorage(undefined);
    const clock = createFakeClock();
    const timer = cd.start(cd.create(10 * MIN), clock);
    const watch = sw.start(sw.create(), clock);
    clock.advance(MIN);
    saveSession(storage, clock, { countdown: timer, stopwatch: watch, recents: [10 * MIN] });

    // Home → reopen: new process, monotonic clock restarts, 30 s of real time passed.
    const later = createFakeClock(5, clock.epoch() + 30_000);
    const s = loadSession(storage, later);
    expect(cd.remaining(s.countdown, later)).toBe(8.5 * MIN);
    expect(sw.elapsed(s.stopwatch, later)).toBe(1.5 * MIN);
    expect(s.recents).toEqual([10 * MIN]);
  });

  it('has nothing to resume for idle parts or an empty store', () => {
    const storage = createStorage(undefined);
    const clock = createFakeClock();
    expect(loadSession(storage, clock)).toEqual({ countdown: null, until: false, tag: null, stopwatch: null, routine: null, recents: [] });
    saveSession(storage, clock, { countdown: cd.create(MIN), stopwatch: sw.create() });
    expect(storage.read(SESSION_KEY, SESSION_VERSION)).toEqual({ countdown: null, until: false, tag: null, stopwatch: null, routine: null, recents: [] });
    storage.write(SESSION_KEY, SESSION_VERSION, { countdown: cd.create(MIN), stopwatch: sw.create(), recents: 'x' });
    expect(loadSession(storage, clock)).toEqual({ countdown: null, until: false, tag: null, stopwatch: null, routine: null, recents: [] });
  });
});

describe('recents', () => {
  it('keeps the last five, newest first, without duplicates', () => {
    let r = [];
    for (const m of [5, 10, 5, 15, 20, 25, 30]) r = addRecent(r, m * MIN);
    expect(r).toEqual([30, 25, 20, 15, 5].map((m) => m * MIN));
    expect(addRecent(r, 0)).toBe(r);
  });

  it('cleans stored data', () => {
    expect(cleanRecents([MIN, MIN, -1, 'x', 1.5, MAX_DURATION_MS + 1, 2 * MIN])).toEqual([MIN, 2 * MIN]);
    expect(cleanRecents(null)).toEqual([]);
  });

  it('keeps a picture with a recent, as a different entry from the plain time', () => {
    const park = { pic: 'park' };
    let r = addRecent([], 10 * MIN);
    r = addRecent(r, 10 * MIN, park);
    expect(r).toEqual([{ ms: 10 * MIN, tag: park }, 10 * MIN]);
    r = addRecent(r, 10 * MIN, { pic: 'park' }); // same again: moves to the front, no copy
    expect(r.length).toBe(2);
    r = addRecent(r, 10 * MIN, { pic: 'star', label: 'Piano' });
    expect(r[0]).toEqual({ ms: 10 * MIN, tag: { pic: 'star', label: 'Piano' } });
    expect(r.length).toBe(3);
    expect(cleanRecents([{ ms: MIN, tag: park }, { ms: MIN, tag: { pic: 'park' } }, { ms: MIN, tag: { pic: '<x>' } }, { ms: -1 }, null, MIN]))
      .toEqual([{ ms: MIN, tag: park }, MIN]); // a bad tag falls back to the plain time, already listed
  });
});

describe('clock', () => {
  it('reads performance.now and Date.now', () => {
    const c = createClock();
    expect(typeof c.now()).toBe('number');
    expect(Math.abs(c.epoch() - Date.now())).toBeLessThan(1000);
  });

  it('clamps durations', () => {
    expect(clampDuration(1500.4)).toBe(1500);
    expect(clampDuration(undefined)).toBe(0);
    expect(clampDuration(MAX_DURATION_MS * 2)).toBe(MAX_DURATION_MS);
  });
});

describe('routine in the session', () => {
  it('saves a running routine and brings it back', async () => {
    const rt = await import('../src/core/routine.js');
    const storage = createStorage(undefined);
    const clock = createFakeClock();
    const routine = rt.sanitize({ id: 'r1', steps: [{ pic: 'play', ms: MIN }, { pic: 'bed', ms: MIN }], advance: 'auto' });
    saveSession(storage, clock, { countdown: null, stopwatch: null, routine: rt.start(routine, clock), recents: [] });
    clock.advance(90_000);
    const back = loadSession(storage, clock).routine;
    expect(back.index).toBe(1);
    expect(back.cd.endAt - clock.now()).toBe(30_000);
  });
});

describe('timer tag', () => {
  it('is cleaned, and saved only with a countdown', async () => {
    const { cleanTag } = await import('../src/core/tag.js');
    expect(cleanTag({ pic: 'park' })).toEqual({ pic: 'park' });
    expect(cleanTag({ pic: 'star', label: '  Piano practice for a very long time ' })).toEqual({ pic: 'star', label: 'Piano practice for a ver' });
    expect(cleanTag({ pic: 'star', label: '   ' })).toEqual({ pic: 'star' });
    expect([cleanTag(null), cleanTag('park'), cleanTag({ pic: '<b>' }), cleanTag({})]).toEqual([null, null, null, null]);
    const storage = createStorage(undefined);
    const clock = createFakeClock();
    const countdown = cd.start(cd.create(MIN), clock);
    saveSession(storage, clock, { countdown, tag: { pic: 'car' } });
    expect(loadSession(storage, clock).tag).toEqual({ pic: 'car' });
    saveSession(storage, clock, { countdown: null, tag: { pic: 'car' } });
    expect(loadSession(storage, clock).tag).toBeNull();
  });
});
