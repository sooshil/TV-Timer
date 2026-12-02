// Countdown state machine. Pure: every function takes a state and a clock
// ({ now(), epoch() }, see clock.js) and returns a new state, or the same
// object when nothing changed (so callers can skip work with ===).
//
//   idle ──start──▶ running ◀──toggle──▶ paused
//                      │ update() at the deadline
//                      ▼
//                   finished  (overtime counts up from endAt; ringing and
//                              auto-stop are the audio service's business)
//
// State fields:
//   status       'idle' | 'running' | 'paused' | 'finished'
//   durationMs   what the user picked (Restart and Recents use it)
//   totalMs      duration plus ±min adjustments; progress is measured against it
//   remainingMs  idle / paused only
//   endAt        running / finished: monotonic deadline (display)
//   endAtEpoch   running / finished: the same deadline on the wall clock (persistence)

import { clampDuration, MAX_DURATION_MS } from './clock.js';

/** ±minute adjustments never take a running timer below this. */
export const MIN_ADJUSTED_MS = 1000;

export const DEFAULT_PHASES = { close: 0.25, almost: 0.1 };

export function create(durationMs) {
  const d = clampDuration(durationMs);
  return { status: 'idle', durationMs: d, totalMs: d, remainingMs: d };
}

function running(base, remainingMs, clock) {
  return {
    status: 'running',
    durationMs: base.durationMs,
    totalMs: base.totalMs,
    endAt: clock.now() + remainingMs,
    endAtEpoch: clock.epoch() + remainingMs,
  };
}

function finished(s) {
  return {
    status: 'finished',
    durationMs: s.durationMs,
    totalMs: s.totalMs,
    endAt: s.endAt,
    endAtEpoch: s.endAtEpoch,
  };
}

/** Start an idle timer or resume a paused one. A zero timer can't start. */
export function start(s, clock) {
  if ((s.status !== 'idle' && s.status !== 'paused') || !(s.remainingMs > 0)) return s;
  return running(s, s.remainingMs, clock);
}

export function pause(s, clock) {
  if (s.status !== 'running') return s;
  const left = s.endAt - clock.now();
  if (left <= 0) return finished(s);
  return { status: 'paused', durationMs: s.durationMs, totalMs: s.totalMs, remainingMs: left };
}

/** OK / Play-Pause. */
export function toggle(s, clock) {
  return s.status === 'running' ? pause(s, clock) : start(s, clock);
}

/** Back to idle with the same duration (Stop). */
export function reset(s) {
  return create(s.durationMs);
}

/** Restart the same timer from the top (time's-up screen). */
export function restart(s, clock) {
  return start(create(s.durationMs), clock);
}

/**
 * ±time (Up/Down, CH±). Works while idle, running or paused. The result is
 * clamped to 1 s … 99:59:59, so "−1 min" at 0:30 leaves 0:01 rather than
 * ending the timer. totalMs moves by the same amount so progress stays honest;
 * while idle the picked duration changes too.
 */
export function adjust(s, deltaMs, clock) {
  if (s.status === 'finished') return s;
  const before = remaining(s, clock);
  if (s.status === 'running' && before <= 0) return finished(s);
  const after = Math.max(MIN_ADJUSTED_MS, Math.min(MAX_DURATION_MS, before + deltaMs));
  const diff = after - before;
  if (diff === 0) return s;
  const totalMs = Math.min(MAX_DURATION_MS, Math.max(after, s.totalMs + diff));
  if (s.status === 'idle') return { status: 'idle', durationMs: after, totalMs: after, remainingMs: after };
  if (s.status === 'paused') return { status: 'paused', durationMs: s.durationMs, totalMs, remainingMs: after };
  return {
    status: 'running',
    durationMs: s.durationMs,
    totalMs,
    endAt: s.endAt + diff,
    endAtEpoch: s.endAtEpoch + diff,
  };
}

/** Call on every tick: moves a running timer to finished at the deadline. */
export function update(s, clock) {
  if (s.status === 'running' && clock.now() >= s.endAt) return finished(s);
  return s;
}

/** Milliseconds left, never negative. */
export function remaining(s, clock) {
  if (s.status === 'idle' || s.status === 'paused') return s.remainingMs;
  if (s.status === 'finished') return 0;
  return Math.max(0, s.endAt - clock.now());
}

/** Milliseconds past the deadline (0 unless finished). */
export function overtime(s, clock) {
  if (s.status !== 'finished') return 0;
  return Math.max(0, clock.now() - s.endAt);
}

/** Fraction of the timer still left: 1 at the start, 0 at the end. */
export function progress(s, clock) {
  if (!(s.totalMs > 0)) return 0;
  return Math.min(1, remaining(s, clock) / s.totalMs);
}

/**
 * Color phase: 'calm' → 'close' → 'almost' → 'done'. Thresholds are fractions
 * of the total ("getting close" at 25 % left, "almost done" at 10 %).
 * Optional `almostMs`: also count as 'almost' once this little time is left
 * (the final 10 seconds), for timers longer than that. Without it a 1-minute
 * timer would only turn "almost done" at 6 s, after its final-seconds
 * emphasis started at 10.
 */
export function phase(s, clock, thresholds = DEFAULT_PHASES) {
  if (s.status === 'finished') return 'done';
  const p = progress(s, clock);
  const finalStretch = thresholds.almostMs > 0 && s.totalMs > thresholds.almostMs
    && remaining(s, clock) <= thresholds.almostMs;
  if (p <= thresholds.almost || finalStretch) return 'almost';
  if (p <= thresholds.close) return 'close';
  return 'calm';
}

/**
 * Milliseconds until the display next changes, for the ticker; null when the
 * display is static (idle, paused). Countdowns round up, so "5" turns into
 * "4" exactly when 4000 ms remain; overtime rounds down and changes every
 * whole second past the deadline.
 */
export function nextChangeIn(s, clock) {
  if (s.status === 'running') {
    const left = s.endAt - clock.now();
    if (left <= 0) return 0;
    return left % 1000 || 1000;
  }
  if (s.status === 'finished') {
    const over = Math.max(0, clock.now() - s.endAt);
    return 1000 - (over % 1000);
  }
  return null;
}

// ---------- Persistence & lifecycle ----------

/**
 * Re-derive the wall-clock deadline from the monotonic one. Call before the
 * app is hidden: if the TV syncs its clock while we run, endAtEpoch would
 * otherwise drift from the truth.
 */
export function anchor(s, clock) {
  if (s.status !== 'running' && s.status !== 'finished') return s;
  const endAtEpoch = clock.epoch() + (s.endAt - clock.now());
  if (endAtEpoch === s.endAtEpoch) return s;
  const next = Object.assign({}, s);
  next.endAtEpoch = endAtEpoch;
  return next;
}

/**
 * After the app was hidden (visibilitychange → visible). If the TV suspended,
 * the monotonic clock may have stood still while real time passed, so trust
 * whichever clock says *less* time is left: a timer may end on time or a
 * little early after a clock sync, but never late.
 */
export function resync(s, clock) {
  if (s.status !== 'running' && s.status !== 'finished') return s;
  const byMono = s.endAt - clock.now();
  const byWall = s.endAtEpoch - clock.epoch();
  if (byWall >= byMono) return update(s, clock);
  const next = Object.assign({}, s);
  next.endAt = clock.now() + byWall;
  return update(next, clock);
}

/** Plain JSON for storage. Wall-clock based, so it survives a relaunch. */
export function serialize(s, clock) {
  const out = { status: s.status, durationMs: s.durationMs, totalMs: s.totalMs };
  if (s.status === 'idle' || s.status === 'paused') out.remainingMs = s.remainingMs;
  else out.endAtEpoch = anchor(s, clock).endAtEpoch;
  return out;
}

const isMs = (n) => typeof n === 'number' && isFinite(n) && n >= 0 && n <= MAX_DURATION_MS;

/**
 * Rebuild a state saved by serialize() in an earlier run. Returns null for
 * anything malformed. A running timer whose deadline passed while the app was
 * closed comes back finished, with overtime counted from the real deadline.
 */
export function restore(data, clock) {
  if (!data || typeof data !== 'object') return null;
  const { status, durationMs, totalMs } = data;
  if (!isMs(durationMs) || !isMs(totalMs)) return null;
  if (status === 'idle' || status === 'paused') {
    if (!isMs(data.remainingMs) || data.remainingMs > totalMs) return null;
    return { status, durationMs, totalMs, remainingMs: data.remainingMs };
  }
  if (status !== 'running' && status !== 'finished') return null;
  if (typeof data.endAtEpoch !== 'number' || !isFinite(data.endAtEpoch)) return null;
  // If the wall clock went backwards, don't hand back more time than the timer had.
  const left = Math.min(totalMs, data.endAtEpoch - clock.epoch());
  const s = {
    status: 'running',
    durationMs,
    totalMs,
    endAt: clock.now() + left,
    endAtEpoch: clock.epoch() + left,
  };
  return status === 'finished' ? finished(s) : update(s, clock);
}
