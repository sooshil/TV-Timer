import { beforeEach, describe, expect, it } from 'vitest';
import { createFakeClock } from '../src/core/clock.js';
import * as sw from '../src/core/stopwatch.js';

let clock;
beforeEach(() => {
  clock = createFakeClock();
});

describe('stopwatch', () => {
  it('starts at zero and counts up while running', () => {
    let s = sw.create();
    expect(sw.elapsed(s, clock)).toBe(0);
    expect(sw.nextChangeIn(s, clock)).toBeNull();
    s = sw.toggle(s, clock);
    clock.advance(1234);
    expect(sw.elapsed(s, clock)).toBe(1234);
    expect(sw.start(s, clock)).toBe(s);
  });

  it('pauses, ignores paused time, and resumes', () => {
    let s = sw.start(sw.create(), clock);
    clock.advance(5000);
    s = sw.toggle(s, clock);
    expect(s.status).toBe('paused');
    clock.advance(60_000);
    expect(sw.elapsed(s, clock)).toBe(5000);
    expect(sw.pause(s, clock)).toBe(s);
    s = sw.toggle(s, clock);
    clock.advance(1000);
    expect(sw.elapsed(s, clock)).toBe(6000);
  });

  it('reset clears time and laps', () => {
    const s = sw.lap(sw.start(sw.create(), clock), clock);
    expect(s.laps.length).toBe(0); // no lap at 0:00.0
    clock.advance(1000);
    expect(sw.lap(s, clock).laps.length).toBe(1);
    expect(sw.reset()).toEqual({ status: 'idle', elapsedMs: 0, laps: [] });
  });

  it('stops counting at the display ceiling', () => {
    const s = sw.start(sw.create(), clock);
    clock.advance(sw.MAX_ELAPSED_MS + 10_000);
    expect(sw.elapsed(s, clock)).toBe(sw.MAX_ELAPSED_MS);
    expect(sw.nextChangeIn(s, clock)).toBeNull();
  });

  it('schedules ticks on tenths or whole seconds', () => {
    const s = sw.start(sw.create(), clock);
    clock.advance(1234);
    expect(sw.nextChangeIn(s, clock)).toBe(66);
    expect(sw.nextChangeIn(s, clock, 1000)).toBe(766);
  });
});

describe('laps', () => {
  it('records lap and split times with best and worst', () => {
    let s = sw.start(sw.create(), clock);
    for (const ms of [10_000, 8000, 12_000]) {
      clock.advance(ms);
      s = sw.lap(s, clock);
    }
    expect(sw.lapTimes(s)).toEqual([
      { n: 1, lapMs: 10_000, totalMs: 10_000 },
      { n: 2, lapMs: 8000, totalMs: 18_000 },
      { n: 3, lapMs: 12_000, totalMs: 30_000 },
    ]);
    expect(sw.lapStats(s)).toEqual({ best: 2, worst: 3 });
  });

  it('needs two laps for best/worst', () => {
    let s = sw.start(sw.create(), clock);
    expect(sw.lapStats(s)).toBeNull();
    clock.advance(1000);
    s = sw.lap(s, clock);
    expect(sw.lapStats(s)).toBeNull();
  });

  it('ignores laps while not running, double presses, and past 99', () => {
    let s = sw.create();
    expect(sw.lap(s, clock)).toBe(s);
    s = sw.start(s, clock);
    clock.advance(1000);
    s = sw.lap(s, clock);
    expect(sw.lap(s, clock)).toBe(s); // same instant
    for (let i = 0; i < 120; i++) {
      clock.advance(100);
      s = sw.lap(s, clock);
    }
    expect(s.laps.length).toBe(sw.MAX_LAPS);
  });
});

describe('persistence and resync', () => {
  it('round-trips a paused stopwatch with laps', () => {
    let s = sw.start(sw.create(), clock);
    clock.advance(2000);
    s = sw.pause(sw.lap(s, clock), clock);
    expect(sw.restore(JSON.parse(JSON.stringify(sw.serialize(s, clock))), clock)).toEqual(s);
  });

  it('a running stopwatch counts the time the app was closed', () => {
    const s = sw.start(sw.create(), clock);
    clock.advance(5000);
    const saved = sw.serialize(s, clock);
    const later = createFakeClock(10, clock.epoch() + 60_000);
    const r = sw.restore(saved, later);
    expect(r.status).toBe('running');
    expect(sw.elapsed(r, later)).toBe(65_000);
  });

  it('a wall clock that went backwards counts as no time away', () => {
    const s = sw.start(sw.create(), clock);
    clock.advance(5000);
    const saved = sw.serialize(s, clock);
    const later = createFakeClock(10, clock.epoch() - 3_600_000);
    expect(sw.elapsed(sw.restore(saved, later), later)).toBe(5000);
  });

  it('rejects malformed data', () => {
    for (const bad of [
      null,
      7,
      { status: 'idle', elapsedMs: -1, laps: [] },
      { status: 'idle', elapsedMs: 0, laps: 'no' },
      { status: 'paused', elapsedMs: 1000, laps: [2000] },
      { status: 'paused', elapsedMs: 3000, laps: [2000, 1000] },
      { status: 'running', elapsedMs: 0, laps: [] },
      { status: 'weird', elapsedMs: 0, laps: [], anchorEpoch: 1 },
      { status: 'idle', elapsedMs: 0, laps: new Array(100).fill(0) },
    ]) {
      expect(sw.restore(bad, clock)).toBeNull();
    }
  });

  it('resync recovers time lost while the TV was suspended', () => {
    const s = sw.start(sw.create(), clock);
    clock.advance(1000);
    clock.advanceWall(30_000);
    expect(sw.elapsed(sw.resync(s, clock), clock)).toBe(31_000);
  });

  it('resync keeps the monotonic time when the wall clock lags', () => {
    const s = sw.start(sw.create(), clock);
    clock.advance(1000);
    clock.advanceWall(-500);
    expect(sw.resync(s, clock)).toBe(s);
    const idle = sw.create();
    expect(sw.resync(idle, clock)).toBe(idle);
  });
});
