import { beforeEach, describe, expect, it } from 'vitest';
import { createFakeClock, MAX_DURATION_MS } from '../src/core/clock.js';
import * as cd from '../src/core/countdown.js';
import { formatCountdown } from '../src/core/format.js';

const MIN = 60_000;
let clock;
beforeEach(() => {
  clock = createFakeClock();
});

describe('create / start', () => {
  it('starts idle with the full duration', () => {
    const s = cd.create(5 * MIN);
    expect(s).toEqual({ status: 'idle', durationMs: 5 * MIN, totalMs: 5 * MIN, remainingMs: 5 * MIN });
    expect(cd.remaining(s, clock)).toBe(5 * MIN);
    expect(cd.progress(s, clock)).toBe(1);
    expect(cd.nextChangeIn(s, clock)).toBeNull();
  });

  it('clamps the duration to 0 … 99:59:59', () => {
    expect(cd.create(-5).durationMs).toBe(0);
    expect(cd.create(NaN).durationMs).toBe(0);
    expect(cd.create(1e12).durationMs).toBe(MAX_DURATION_MS);
  });

  it('a zero timer cannot start', () => {
    const s = cd.create(0);
    expect(cd.start(s, clock)).toBe(s);
    expect(cd.progress(s, clock)).toBe(0);
  });

  it('counts down on the monotonic clock', () => {
    const s = cd.start(cd.create(MIN), clock);
    expect(s.status).toBe('running');
    clock.advance(15_500);
    expect(cd.remaining(s, clock)).toBe(44_500);
    expect(formatCountdown(cd.remaining(s, clock))).toBe('45');
  });

  it('start on a running or finished timer is a no-op', () => {
    const s = cd.start(cd.create(MIN), clock);
    expect(cd.start(s, clock)).toBe(s);
  });
});

describe('finishing and overtime', () => {
  it('finishes exactly at the deadline, showing 0 only then', () => {
    let s = cd.start(cd.create(3000), clock);
    clock.advance(2999);
    expect(cd.update(s, clock)).toBe(s);
    expect(formatCountdown(cd.remaining(s, clock))).toBe('1');
    clock.advance(1);
    s = cd.update(s, clock);
    expect(s.status).toBe('finished');
    expect(cd.remaining(s, clock)).toBe(0);
    expect(cd.phase(s, clock)).toBe('done');
  });

  it('counts overtime from the deadline', () => {
    let s = cd.start(cd.create(1000), clock);
    clock.advance(43_200);
    s = cd.update(s, clock);
    expect(cd.overtime(s, clock)).toBe(42_200);
    expect(cd.overtime(cd.create(1000), clock)).toBe(0);
  });

  it('update leaves non-running states alone', () => {
    const idle = cd.create(1000);
    expect(cd.update(idle, clock)).toBe(idle);
  });
});

describe('pause / resume', () => {
  it('pauses with the remaining time and resumes from it', () => {
    let s = cd.start(cd.create(MIN), clock);
    clock.advance(10_000);
    s = cd.toggle(s, clock);
    expect(s).toEqual({ status: 'paused', durationMs: MIN, totalMs: MIN, remainingMs: 50_000 });
    clock.advance(999_999); // paused time doesn't count
    expect(cd.remaining(s, clock)).toBe(50_000);
    expect(cd.nextChangeIn(s, clock)).toBeNull();
    s = cd.toggle(s, clock);
    expect(s.status).toBe('running');
    clock.advance(50_000);
    expect(cd.update(s, clock).status).toBe('finished');
  });

  it('pausing after the deadline finishes instead', () => {
    const s = cd.start(cd.create(1000), clock);
    clock.advance(1000);
    expect(cd.pause(s, clock).status).toBe('finished');
  });

  it('pause on a non-running timer is a no-op', () => {
    const s = cd.create(1000);
    expect(cd.pause(s, clock)).toBe(s);
  });
});

describe('reset / restart', () => {
  it('reset goes back to idle with the picked duration', () => {
    let s = cd.start(cd.create(MIN), clock);
    s = cd.adjust(s, MIN, clock);
    expect(cd.reset(s)).toEqual(cd.create(MIN));
  });

  it('restart runs the same duration again from the top', () => {
    let s = cd.start(cd.create(MIN), clock);
    clock.advance(MIN + 5000);
    s = cd.restart(cd.update(s, clock), clock);
    expect(s.status).toBe('running');
    expect(cd.remaining(s, clock)).toBe(MIN);
  });
});

describe('adjust (±time)', () => {
  it('adds time to a running timer and to its total', () => {
    let s = cd.start(cd.create(10 * MIN), clock);
    clock.advance(4 * MIN);
    s = cd.adjust(s, MIN, clock);
    expect(cd.remaining(s, clock)).toBe(7 * MIN);
    expect(s.totalMs).toBe(11 * MIN);
    expect(s.durationMs).toBe(10 * MIN); // Restart uses what was picked
    expect(s.endAtEpoch - clock.epoch()).toBe(7 * MIN);
  });

  it('never drops below 1 s, so −1 min near the end does not finish the timer', () => {
    let s = cd.start(cd.create(MIN), clock);
    clock.advance(30_000);
    s = cd.adjust(s, -MIN, clock);
    expect(cd.remaining(s, clock)).toBe(1000);
    expect(s.status).toBe('running');
    expect(cd.adjust(s, -MIN, clock)).toBe(s); // already at the floor
  });

  it('keeps the total at least the remaining time', () => {
    let s = cd.start(cd.create(10 * MIN), clock);
    clock.advance(9 * MIN);
    s = cd.adjust(s, -5 * MIN, clock);
    expect(s.totalMs).toBeGreaterThanOrEqual(cd.remaining(s, clock));
    expect(cd.progress(s, clock)).toBeLessThanOrEqual(1);
  });

  it('caps at 99:59:59', () => {
    const s = cd.adjust(cd.create(MAX_DURATION_MS - 1000), 5 * MIN, clock);
    expect(s.remainingMs).toBe(MAX_DURATION_MS);
  });

  it('changes the picked duration while idle', () => {
    const s = cd.adjust(cd.create(5 * MIN), MIN, clock);
    expect(s).toEqual(cd.create(6 * MIN));
  });

  it('works while paused', () => {
    let s = cd.pause(cd.start(cd.create(5 * MIN), clock), clock);
    s = cd.adjust(s, -MIN, clock);
    expect(s).toEqual({ status: 'paused', durationMs: 5 * MIN, totalMs: 4 * MIN, remainingMs: 4 * MIN });
  });

  it('does nothing once finished; a running timer past its deadline finishes', () => {
    let s = cd.start(cd.create(1000), clock);
    clock.advance(2000);
    expect(cd.adjust(s, MIN, clock).status).toBe('finished');
    s = cd.update(s, clock);
    expect(cd.adjust(s, MIN, clock)).toBe(s);
  });
});

describe('progress and phases', () => {
  it('goes calm → close (25 %) → almost (10 %) → done', () => {
    let s = cd.start(cd.create(100_000), clock);
    expect(cd.phase(s, clock)).toBe('calm');
    clock.advance(74_000);
    expect(cd.phase(s, clock)).toBe('calm');
    clock.advance(1000);
    expect(cd.phase(s, clock)).toBe('close');
    clock.advance(15_000);
    expect(cd.phase(s, clock)).toBe('almost');
    expect(cd.progress(s, clock)).toBeCloseTo(0.1);
    clock.advance(10_000);
    s = cd.update(s, clock);
    expect(cd.phase(s, clock)).toBe('done');
  });

  it('the final stretch counts as "almost" for timers longer than it', () => {
    const th = { close: 0.25, almost: 0.1, almostMs: 10_000 };
    const s = cd.start(cd.create(60_000), clock);
    clock.advance(45_000);
    expect(cd.phase(s, clock, th)).toBe('close'); // 15 s = 25 %
    clock.advance(5000);
    expect(cd.phase(s, clock, th)).toBe('almost'); // 10 s left, not 6 s
    expect(cd.phase(s, clock)).toBe('close'); // without almostMs: still close
    const short = cd.start(cd.create(8000), clock);
    expect(cd.phase(short, clock, th)).toBe('calm'); // a timer shorter than the stretch isn't all coral
  });

  it('accepts custom thresholds', () => {
    const s = cd.start(cd.create(100_000), clock);
    clock.advance(55_000);
    expect(cd.phase(s, clock, { close: 0.5, almost: 0.2 })).toBe('close');
  });
});

describe('nextChangeIn (ticker schedule)', () => {
  it('wakes exactly when the rounded-up seconds change', () => {
    const s = cd.start(cd.create(5000), clock);
    expect(cd.nextChangeIn(s, clock)).toBe(1000); // 5 → 4 at 4000 ms left
    clock.advance(300);
    expect(cd.nextChangeIn(s, clock)).toBe(700);
    clock.advance(700);
    expect(formatCountdown(cd.remaining(s, clock))).toBe('4');
    clock.advance(4000);
    expect(cd.nextChangeIn(s, clock)).toBe(0); // at the deadline: finish now
  });

  it('ticks overtime on whole seconds past the deadline', () => {
    let s = cd.start(cd.create(1000), clock);
    clock.advance(1250);
    s = cd.update(s, clock);
    expect(cd.nextChangeIn(s, clock)).toBe(750);
  });
});

describe('persistence', () => {
  it('round-trips idle and paused timers', () => {
    const idle = cd.create(5 * MIN);
    expect(cd.restore(cd.serialize(idle, clock), clock)).toEqual(idle);
    const paused = cd.pause(cd.start(idle, clock), clock);
    expect(cd.restore(JSON.parse(JSON.stringify(cd.serialize(paused, clock))), clock)).toEqual(paused);
  });

  it('a running timer keeps running across a relaunch', () => {
    const s = cd.start(cd.create(10 * MIN), clock);
    clock.advance(MIN);
    const saved = cd.serialize(s, clock);
    // Relaunch: the monotonic clock restarts from ~0, the wall clock moved on 2 min.
    const later = createFakeClock(50, clock.epoch() + 2 * MIN);
    const r = cd.restore(saved, later);
    expect(r.status).toBe('running');
    expect(cd.remaining(r, later)).toBe(7 * MIN);
    expect(r.totalMs).toBe(10 * MIN);
  });

  it('a timer that ran out while the app was closed comes back finished with overtime', () => {
    const s = cd.start(cd.create(MIN), clock);
    const saved = cd.serialize(s, clock);
    const later = createFakeClock(50, clock.epoch() + 4 * MIN);
    const r = cd.restore(saved, later);
    expect(r.status).toBe('finished');
    expect(cd.overtime(r, later)).toBe(3 * MIN);
  });

  it('a finished timer round-trips with its overtime', () => {
    let s = cd.start(cd.create(1000), clock);
    clock.advance(5000);
    s = cd.update(s, clock);
    const later = createFakeClock(50, clock.epoch() + 1000);
    const r = cd.restore(cd.serialize(s, clock), later);
    expect(r.status).toBe('finished');
    expect(cd.overtime(r, later)).toBe(5000);
  });

  it('never hands back more time than the timer had if the wall clock went back', () => {
    const s = cd.start(cd.create(MIN), clock);
    const saved = cd.serialize(s, clock);
    const later = createFakeClock(50, clock.epoch() - 3_600_000);
    expect(cd.remaining(cd.restore(saved, later), later)).toBe(MIN);
  });

  it('serialize uses the monotonic truth even if the wall clock jumped', () => {
    const s = cd.start(cd.create(10 * MIN), clock);
    clock.advanceWall(3_600_000); // TV clock sync while running
    expect(cd.serialize(s, clock).endAtEpoch - clock.epoch()).toBe(10 * MIN);
  });

  it('rejects malformed data', () => {
    for (const bad of [
      null,
      'x',
      {},
      { status: 'idle', durationMs: -1, totalMs: 0, remainingMs: 0 },
      { status: 'idle', durationMs: 1000, totalMs: 1000 },
      { status: 'paused', durationMs: 1000, totalMs: 1000, remainingMs: 2000 },
      { status: 'running', durationMs: 1000, totalMs: 1000 },
      { status: 'running', durationMs: 1000, totalMs: 1000, endAtEpoch: Infinity },
      { status: 'exploded', durationMs: 1000, totalMs: 1000, endAtEpoch: 5 },
    ]) {
      expect(cd.restore(bad, clock)).toBeNull();
    }
  });
});

describe('lifecycle: anchor and resync', () => {
  it('anchor re-derives the wall deadline after a clock sync', () => {
    const s = cd.start(cd.create(10 * MIN), clock);
    expect(cd.anchor(s, clock)).toBe(s);
    clock.advanceWall(-30 * MIN);
    const a = cd.anchor(s, clock);
    expect(a.endAtEpoch - clock.epoch()).toBe(10 * MIN);
    expect(a.endAt).toBe(s.endAt);
    expect(cd.anchor(cd.create(1000), clock)).toEqual(cd.create(1000));
  });

  it('resync catches up when the TV suspended and the monotonic clock stood still', () => {
    const s = cd.start(cd.create(10 * MIN), clock);
    clock.advance(MIN);
    clock.advanceWall(3 * MIN); // suspended for 3 min
    const r = cd.resync(s, clock);
    expect(cd.remaining(r, clock)).toBe(6 * MIN);
  });

  it('resync finishes a timer whose deadline passed during suspend', () => {
    const s = cd.start(cd.create(MIN), clock);
    clock.advanceWall(5 * MIN);
    const r = cd.resync(s, clock);
    expect(r.status).toBe('finished');
    expect(cd.overtime(r, clock)).toBe(4 * MIN);
  });

  it('resync ignores a wall clock that went backwards', () => {
    const s = cd.start(cd.create(MIN), clock);
    clock.advance(10_000);
    clock.advanceWall(-3_600_000);
    expect(cd.resync(s, clock)).toBe(s);
    expect(cd.resync(cd.create(1000), clock)).toEqual(cd.create(1000));
  });
});
