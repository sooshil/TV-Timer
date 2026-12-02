// Time formatting. Pure functions, no DOM — see test/format.test.js.
//
// Countdowns round UP to whole seconds: a 1-hour timer shows 1:00:00 at the
// start, and 0 appears at exactly the moment time runs out (and the alarm
// fires). v1 rounded down, which showed 59:59 immediately and 0 a full
// second early.

function pad2(n) {
  return n < 10 ? '0' + n : String(n);
}

function splitSeconds(totalSeconds) {
  return {
    h: Math.floor(totalSeconds / 3600),
    m: Math.floor((totalSeconds % 3600) / 60),
    s: totalSeconds % 60,
  };
}

/** Whole seconds left on a countdown, rounded up. Never negative. */
export function remainingSeconds(remainingMs) {
  if (!(remainingMs > 0)) return 0;
  return Math.ceil(remainingMs / 1000);
}

/**
 * Countdown display.
 * style 'compact' (default): "1:00:00", "4:59", "9"
 * style 'full':              "01:00:00", "00:04:59", "00:00:09"
 */
export function formatCountdown(remainingMs, style = 'compact') {
  const { h, m, s } = splitSeconds(remainingSeconds(remainingMs));
  if (style === 'full') return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
  if (h > 0) return `${h}:${pad2(m)}:${pad2(s)}`;
  if (m > 0) return `${m}:${pad2(s)}`;
  return String(s);
}

/** Time past zero, rounded down, always with minutes: "+0:42", "+1:05:00". */
export function formatOvertime(overMs) {
  const total = overMs > 0 ? Math.floor(overMs / 1000) : 0;
  const { h, m, s } = splitSeconds(total);
  return h > 0 ? `+${h}:${pad2(m)}:${pad2(s)}` : `+${m}:${pad2(s)}`;
}

/** Wall clock for the header: "4:12 PM" (12h) or "16:12" (24h). */
export function formatClock(date, mode = '12h') {
  const h = date.getHours();
  const m = pad2(date.getMinutes());
  if (mode === '24h') return `${h}:${m}`;
  return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
}

/**
 * Stopwatch display, rounded down. Returns the main part and the tenths
 * separately so the UI can render the tenths smaller.
 *   formatStopwatch(754_500) → { main: "12:34", tenths: "5" }
 */
export function formatStopwatch(elapsedMs) {
  const ms = elapsedMs > 0 ? elapsedMs : 0;
  const { h, m, s } = splitSeconds(Math.floor(ms / 1000));
  const main = h > 0 ? `${h}:${pad2(m)}:${pad2(s)}` : `${m}:${pad2(s)}`;
  return { main, tenths: String(Math.floor((ms % 1000) / 100)) };
}
