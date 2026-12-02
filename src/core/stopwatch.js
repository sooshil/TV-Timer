// Stopwatch state machine. Pure, same conventions as countdown.js: functions
// take a state and a clock and return a new state (or the same object).
//
//   idle ──start──▶ running ◀──toggle──▶ paused ──reset──▶ idle
//
// State fields:
//   status      'idle' | 'running' | 'paused'
//   elapsedMs   time banked before the current run
//   startAt     running only: monotonic time the current run started
//   startEpoch  running only: the same moment on the wall clock (resync)
//   laps        cumulative elapsed time at each lap press, oldest first

export const MAX_LAPS = 99;
/** Display ceiling, 99:59:59.9. Past it the stopwatch stops counting up. */
export const MAX_ELAPSED_MS = (99 * 3600 + 59 * 60 + 59) * 1000 + 900;

export function create() {
  return { status: 'idle', elapsedMs: 0, laps: [] };
}

export function elapsed(s, clock) {
  if (s.status !== 'running') return s.elapsedMs;
  return Math.min(MAX_ELAPSED_MS, s.elapsedMs + Math.max(0, clock.now() - s.startAt));
}

export function start(s, clock) {
  if (s.status === 'running') return s;
  return { status: 'running', elapsedMs: s.elapsedMs, startAt: clock.now(), startEpoch: clock.epoch(), laps: s.laps };
}

export function pause(s, clock) {
  if (s.status !== 'running') return s;
  return { status: 'paused', elapsedMs: elapsed(s, clock), laps: s.laps };
}

/** OK / Play-Pause. */
export function toggle(s, clock) {
  return s.status === 'running' ? pause(s, clock) : start(s, clock);
}

export function reset() {
  return create();
}

/** Record a lap (running only, up to 99, never a zero-length one). */
export function lap(s, clock) {
  if (s.status !== 'running' || s.laps.length >= MAX_LAPS) return s;
  const t = elapsed(s, clock);
  const prev = s.laps.length ? s.laps[s.laps.length - 1] : 0;
  if (t <= prev) return s; // a zero-length lap (double press, or at 0:00.0)
  const next = Object.assign({}, s);
  next.laps = s.laps.concat(t);
  return next;
}

/** Laps as { n, lapMs, totalMs }, oldest first. */
export function lapTimes(s) {
  return s.laps.map((totalMs, i) => ({
    n: i + 1,
    lapMs: totalMs - (i ? s.laps[i - 1] : 0),
    totalMs,
  }));
}

/** Lap numbers of the fastest and slowest lap; null with fewer than 2 laps. */
export function lapStats(s) {
  const laps = lapTimes(s);
  if (laps.length < 2) return null;
  let best = laps[0];
  let worst = laps[0];
  for (const l of laps) {
    if (l.lapMs < best.lapMs) best = l;
    if (l.lapMs > worst.lapMs) worst = l;
  }
  return { best: best.n, worst: worst.n };
}

/**
 * Milliseconds until the display next changes (stepMs = 100 with the tenths
 * digit shown, 1000 without); null when it's static.
 */
export function nextChangeIn(s, clock, stepMs = 100) {
  if (s.status !== 'running') return null;
  const t = elapsed(s, clock);
  if (t >= MAX_ELAPSED_MS) return null;
  return stepMs - (t % stepMs);
}

// ---------- Persistence & lifecycle ----------

/**
 * After the app was hidden. If the TV suspended, the monotonic clock may have
 * stood still; a stopwatch must not lose that time, so take whichever clock
 * says *more* time passed.
 */
export function resync(s, clock) {
  if (s.status !== 'running') return s;
  const byMono = clock.now() - s.startAt;
  const byWall = clock.epoch() - s.startEpoch;
  if (byWall <= byMono) return s;
  const next = Object.assign({}, s);
  next.startAt = clock.now() - byWall;
  return next;
}

/** Plain JSON for storage. A running stopwatch is saved with a wall-clock anchor. */
export function serialize(s, clock) {
  const out = { status: s.status, elapsedMs: elapsed(s, clock), laps: s.laps.slice() };
  if (s.status === 'running') out.anchorEpoch = clock.epoch();
  return out;
}

const isMs = (n) => typeof n === 'number' && isFinite(n) && n >= 0 && n <= MAX_ELAPSED_MS;

/**
 * Rebuild a stopwatch saved by serialize(). A running one keeps counting the
 * time the app was closed (if the wall clock went backwards, that counts as 0).
 */
export function restore(data, clock) {
  if (!data || typeof data !== 'object') return null;
  const { status, elapsedMs, laps } = data;
  if (!isMs(elapsedMs) || !Array.isArray(laps) || laps.length > MAX_LAPS) return null;
  for (let i = 0; i < laps.length; i++) {
    if (!isMs(laps[i]) || laps[i] > elapsedMs || (i && laps[i] < laps[i - 1])) return null;
  }
  if (status === 'idle' || status === 'paused') return { status, elapsedMs, laps: laps.slice() };
  if (status !== 'running' || typeof data.anchorEpoch !== 'number' || !isFinite(data.anchorEpoch)) return null;
  const away = Math.max(0, clock.epoch() - data.anchorEpoch);
  return {
    status: 'running',
    elapsedMs: Math.min(MAX_ELAPSED_MS, elapsedMs + away),
    startAt: clock.now(),
    startEpoch: clock.epoch(),
    laps: laps.slice(),
  };
}
