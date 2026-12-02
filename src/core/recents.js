// "Recent" row on the timer setup screen: the last few durations used,
// newest first, no duplicates.

import { clampDuration } from './clock.js';

export const MAX_RECENTS = 5;

export function addRecent(list, durationMs, max = MAX_RECENTS) {
  const d = clampDuration(durationMs);
  if (!d) return list;
  return [d].concat(list.filter((x) => x !== d)).slice(0, max);
}

/** Keep only valid, unique durations from stored data. */
export function cleanRecents(data, max = MAX_RECENTS) {
  if (!Array.isArray(data)) return [];
  const out = [];
  for (const x of data) {
    const d = clampDuration(x);
    if (d && d === x && out.indexOf(d) === -1) out.push(d);
  }
  return out.slice(0, max);
}
