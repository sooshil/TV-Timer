import { describe, expect, it } from 'vitest';
import { createFakeClock } from '../src/core/clock.js';
import * as cd from '../src/core/countdown.js';
import { formatCountdown } from '../src/core/format.js';
import { createTicker, SLACK_MS } from '../src/core/ticker.js';

// A tiny fake event loop: timeouts fire in time order, frames run right after.
function fakeEnv(clock) {
  let timers = [];
  let frames = [];
  let nextId = 1;
  return {
    env: {
      setTimeout(fn, ms) {
        const id = nextId++;
        timers.push({ id, fn, at: clock.now() + ms });
        return id;
      },
      clearTimeout(id) {
        timers = timers.filter((t) => t.id !== id);
      },
      requestAnimationFrame(fn) {
        frames.push(fn);
      },
    },
    /** Run until `until` (monotonic ms). */
    runUntil(until) {
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        const t = timers[0];
        if (!t || t.at > until) break;
        timers.shift();
        clock.advance(t.at - clock.now());
        t.fn();
        const fs = frames;
        frames = [];
        fs.forEach((f) => f());
      }
      clock.advance(Math.max(0, until - clock.now()));
    },
    flushFrames() {
      const fs = frames;
      frames = [];
      fs.forEach((f) => f());
    },
    get pending() {
      return timers.length;
    },
  };
}

describe('ticker', () => {
  it('renders once per displayed second and stops when nothing changes', () => {
    const clock = createFakeClock();
    const loop = fakeEnv(clock);
    let s = cd.start(cd.create(3000), clock);
    const shown = [];
    const t = createTicker({
      env: loop.env,
      slack: 0,
      nextDelay: () => cd.nextChangeIn(s, clock),
      onTick: () => {
        s = cd.update(s, clock);
        shown.push(s.status === 'finished' ? 'done' : formatCountdown(cd.remaining(s, clock)));
      },
    });
    t.start();
    loop.runUntil(clock.now() + 3000);
    expect(shown).toEqual(['3', '2', '1', 'done']);
    t.stop();
    expect(t.running).toBe(false);
    expect(loop.pending).toBe(0);
  });

  it('never skips a second when a wake lands just before a boundary (TV bug)', () => {
    // A TV timer that fires 0.5 ms early, and a render that takes 1 ms: the
    // render reads the old second, the next sleep is planned after the
    // boundary. Without slack the next second is skipped.
    function run(slack) {
      const clock = createFakeClock();
      const loop = fakeEnv(clock);
      const early = Object.assign({}, loop.env, { setTimeout: (fn, ms) => loop.env.setTimeout(fn, Math.max(0, ms - 0.5)) });
      let s = cd.start(cd.create(5000), clock);
      const shown = [];
      const t = createTicker({
        env: early,
        slack,
        nextDelay: () => cd.nextChangeIn(s, clock),
        onTick: () => {
          s = cd.update(s, clock);
          shown.push(s.status === 'finished' ? 'done' : formatCountdown(cd.remaining(s, clock)));
          clock.advance(1); // render cost
        },
      });
      t.start();
      loop.runUntil(clock.now() + 6000);
      t.stop();
      return shown;
    }
    // The bug's signature: a wake that re-renders the second already shown,
    // after which every number arrives a second late (on the TV, where early
    // wakes are sporadic, the next on-time wake then skips a number).
    expect(run(0).slice(0, 3)).toEqual(['5', '5', '4']);
    expect(run(undefined)).toEqual(['5', '4', '3', '2', '1', 'done']); // default slack fixes it
  });

  it('goes idle by itself when nextDelay returns null (paused)', () => {
    const clock = createFakeClock();
    const loop = fakeEnv(clock);
    let ticks = 0;
    const t = createTicker({ env: loop.env, nextDelay: () => null, onTick: () => ticks++ });
    t.start();
    expect(ticks).toBe(1);
    expect(t.running).toBe(false);
    expect(loop.pending).toBe(0);
  });

  it('start twice does not double-schedule', () => {
    const clock = createFakeClock();
    const loop = fakeEnv(clock);
    let ticks = 0;
    const t = createTicker({ env: loop.env, slack: 0, nextDelay: () => 1000, onTick: () => ticks++ });
    t.start();
    t.start();
    expect(ticks).toBe(1);
    expect(loop.pending).toBe(1);
    loop.runUntil(clock.now() + 2000);
    expect(ticks).toBe(3);
    t.stop();
  });

  it('kick renders now and re-plans the sleep', () => {
    const clock = createFakeClock();
    const loop = fakeEnv(clock);
    let ticks = 0;
    const t = createTicker({ env: loop.env, slack: 0, nextDelay: () => 1000, onTick: () => ticks++ });
    t.start();
    loop.runUntil(clock.now() + 500);
    t.kick();
    expect(ticks).toBe(2);
    expect(loop.pending).toBe(1);
    loop.runUntil(clock.now() + 999);
    expect(ticks).toBe(2);
    loop.runUntil(clock.now() + 1);
    expect(ticks).toBe(3);
    t.stop();
  });

  it('a frame already queued when stop() is called does nothing', () => {
    let ticks = 0;
    const queued = [];
    const t = createTicker({
      env: {
        setTimeout: (fn) => {
          fn();
          return 1;
        },
        clearTimeout: () => {},
        requestAnimationFrame: (fn) => queued.push(fn),
      },
      nextDelay: () => 1000,
      onTick: () => ticks++,
    });
    t.start();
    expect(ticks).toBe(1);
    t.stop();
    queued.forEach((f) => f());
    expect(ticks).toBe(1);
  });

  it('uses the real timer functions by default', async () => {
    let ticks = 0;
    const g = globalThis;
    const hadRaf = 'requestAnimationFrame' in g;
    if (!hadRaf) g.requestAnimationFrame = (fn) => setTimeout(fn, 0);
    let first = true;
    await new Promise((resolve) => {
      const t = createTicker({
        nextDelay: () => (first ? ((first = false), 1) : null),
        onTick: () => {
          ticks++;
          if (ticks === 2) resolve();
        },
      });
      t.start();
    });
    if (!hadRaf) delete g.requestAnimationFrame;
    expect(ticks).toBe(2);
  });

  it('the slack never adds up: an hour-long timer is 15 ms late at every second, and at the end', () => {
    const clock = createFakeClock();
    const loop = fakeEnv(clock);
    const start = clock.now();
    let s = cd.start(cd.create(3_600_000), clock);
    const late = []; // how far past each whole second each render landed
    const t = createTicker({
      env: loop.env,
      nextDelay: () => cd.nextChangeIn(s, clock),
      onTick: () => {
        if (s.status === 'finished') return; // after the end it counts overtime; not measured here
        s = cd.update(s, clock);
        late.push((clock.now() - start) % 1000);
        if (s.status === 'finished') end = clock.now();
      },
    });
    let end = null;
    t.start();
    loop.runUntil(start + 3_600_000 + 500);
    t.stop();
    expect(late.length).toBe(3601); // the first render, then one per second
    expect(Math.max(...late.slice(1))).toBe(SLACK_MS);
    expect(Math.min(...late.slice(1))).toBe(SLACK_MS);
    expect(s.status).toBe('finished');
    expect(end - start).toBe(3_600_000 + SLACK_MS); // ends 15 ms after the deadline, never before
  });
});

