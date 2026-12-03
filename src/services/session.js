// Session: what must survive a relaunch. On the Phase 0 TV, Home → reopen
// restarted the app from scratch, so a running timer or stopwatch is saved at
// every state change (not every tick) and restored at launch.
//
// Stored under "tvtimer.session": { countdown, until, tag, stopwatch, routine, recents }.
// `until` marks the countdown as an Until one (counting down to a clock time);
// `tag` is a single countdown's optional picture and name, { pic, label? }.
// A running routine keeps its current step's countdown inside `routine`.

import * as countdown from '../core/countdown.js';
import * as routine from '../core/routine.js';
import * as stopwatch from '../core/stopwatch.js';
import { cleanRecents } from '../core/recents.js';
import { cleanTag } from '../core/tag.js';

export const SESSION_KEY = 'session';
export const SESSION_VERSION = 1;
export const MIGRATIONS = {};

/**
 * Load the saved session. Each part is null/empty when absent or invalid;
 * idle timers and stopwatches come back as null since there's nothing to resume.
 */
export function loadSession(storage, clock) {
  const data = storage.read(SESSION_KEY, SESSION_VERSION, MIGRATIONS) || {};
  const c = countdown.restore(data.countdown, clock);
  const s = stopwatch.restore(data.stopwatch, clock);
  const r = routine.restore(data.routine, clock);
  return {
    countdown: c && c.status !== 'idle' ? c : null,
    until: !!(data.until && c && c.status !== 'idle'),
    tag: c && c.status !== 'idle' ? cleanTag(data.tag) : null,
    stopwatch: s && s.status !== 'idle' ? s : null,
    routine: r,
    recents: cleanRecents(data.recents),
  };
}

/** Save the session. Pass null for a part that has nothing to resume. */
export function saveSession(storage, clock, session) {
  const c = session.countdown;
  const s = session.stopwatch;
  const r = session.routine;
  return storage.write(SESSION_KEY, SESSION_VERSION, {
    countdown: c && c.status !== 'idle' ? countdown.serialize(c, clock) : null,
    until: !!(session.until && c && c.status !== 'idle'),
    tag: c && c.status !== 'idle' ? cleanTag(session.tag) : null,
    stopwatch: s && s.status !== 'idle' ? stopwatch.serialize(s, clock) : null,
    routine: r ? routine.serialize(r, clock) : null,
    recents: session.recents || [],
  });
}
