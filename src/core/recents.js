// Recent timers (Home's Recent row, the yellow key, "remember last"): the
// last few used, newest first, no duplicates.
//
// An entry is a duration in ms, or { ms, tag } when the timer had a picture
// or name (core/tag.js). Plain numbers keep older saved lists valid, and
// "10 min" and "10 min · Park" are different recents.

import { clampDuration } from './clock.js';
import { cleanTag } from './tag.js';

export const MAX_RECENTS = 5;

/** The duration of a recent entry. */
export const recentMs = (entry) => (typeof entry === 'number' ? entry : entry.ms);

/** The tag of a recent entry, or null. */
export const recentTag = (entry) => (typeof entry === 'number' ? null : entry.tag);

const key = (entry) => {
  const tag = recentTag(entry);
  return `${recentMs(entry)}|${tag ? `${tag.pic}|${tag.label || ''}` : ''}`;
};

function makeEntry(durationMs, tag) {
  const ms = clampDuration(durationMs);
  if (!ms || ms !== durationMs) return null;
  const clean = cleanTag(tag);
  return clean ? { ms, tag: clean } : ms;
}

export function addRecent(list, durationMs, tag = null, max = MAX_RECENTS) {
  const entry = makeEntry(clampDuration(durationMs), tag);
  if (!entry) return list;
  const k = key(entry);
  return [entry].concat(list.filter((x) => key(x) !== k)).slice(0, max);
}

/** Keep only valid, unique entries from stored data. */
export function cleanRecents(data, max = MAX_RECENTS) {
  if (!Array.isArray(data)) return [];
  const out = [];
  const seen = [];
  for (const x of data) {
    const entry = typeof x === 'number' ? makeEntry(x, null)
      : x && typeof x === 'object' ? makeEntry(x.ms, x.tag) : null;
    if (entry === null || seen.indexOf(key(entry)) !== -1) continue;
    seen.push(key(entry));
    out.push(entry);
  }
  return out.slice(0, max);
}
