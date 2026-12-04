// Time sources. Everything in core/ takes times as arguments instead of
// reading a clock, so tests drive it with plain numbers. The app passes this
// clock's readings in; tests use createFakeClock().
//
// Two clocks, on purpose (REWRITE_PLAN §9):
// - now():   monotonic ms (performance.now). Used while the app runs. It never
//            jumps when the TV syncs its wall clock.
// - epoch(): wall-clock ms (Date.now). Used to persist a running timer across
//            relaunch (the TV restarts the app on Home → reopen, see
//            PHASE0_PLATFORM_CHECK.md), and for "Until" mode.

export const MAX_DURATION_MS = (99 * 3600 + 59 * 60 + 59) * 1000; // 99:59:59

/** The real clock. */
export function createClock() {
  return {
    now: () => performance.now(),
    epoch: () => Date.now(),
  };
}

/**
 * A clock for tests. advance() moves both readings together. advanceWall()
 * moves only the wall clock: a TV clock sync, or a suspended TV where the
 * monotonic clock stood still.
 */
export function createFakeClock(mono = 1000, wall = 1_700_000_000_000) {
  return {
    now: () => mono,
    epoch: () => wall,
    advance(ms) {
      mono += ms;
      wall += ms;
    },
    advanceWall(ms) {
      wall += ms;
    },
  };
}

/** Clamp a duration to whole milliseconds in 0 … 99:59:59. */
export function clampDuration(ms) {
  if (!(ms > 0)) return 0;
  return Math.min(Math.round(ms), MAX_DURATION_MS);
}
