// "Until": count down to a clock time ("we leave for the park at 4:30 PM").
// Pure helpers on epoch milliseconds in the TV's local time zone. The
// countdown itself is an ordinary core/countdown.js timer whose wall-clock
// deadline is the target, so persistence and resync already work.

const MIN = 60_000;

/** The next time the clock shows h:m (today if still ahead, else tomorrow). */
export function untilTarget(nowMs, h, m) {
  const d = new Date(nowMs);
  d.setHours(h, m, 0, 0);
  if (d.getTime() <= nowMs) d.setDate(d.getDate() + 1);
  return d.getTime();
}

/** True when the target is on a later day than now. */
export function isTomorrow(nowMs, targetMs) {
  return new Date(nowMs).getDate() !== new Date(targetMs).getDate();
}

/** The picker's starting time: the next quarter hour at least 15 minutes away. */
export function defaultTime(nowMs) {
  const t = new Date(nowMs + 15 * MIN);
  const q = Math.ceil((t.getHours() * 60 + t.getMinutes() + (t.getSeconds() || t.getMilliseconds() ? 1 : 0)) / 15) * 15;
  return { h: Math.floor(q / 60) % 24, m: q % 60 };
}

/** Quick picks: the next `count` half hours at least `aheadMs` away, as epochs. */
export function quickTargets(nowMs, count = 4, aheadMs = 10 * MIN) {
  const d = new Date(nowMs + aheadMs);
  if (d.getSeconds() || d.getMilliseconds()) d.setMinutes(d.getMinutes() + 1, 0, 0);
  const m = d.getMinutes();
  if (m !== 0 && m !== 30) d.setMinutes(m < 30 ? 30 : 60, 0, 0);
  const out = [];
  for (let i = 0; i < count; i++) out.push(d.getTime() + i * 30 * MIN);
  return out;
}
