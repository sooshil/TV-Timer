// Saved routines ("Yours" on the Routines screen), stored under
// "tvtimer.routines" as a versioned list. Reading drops anything invalid,
// so a bad entry can never break the app.

import { MAX_ROUTINES, sanitize } from '../core/routine.js';

export const ROUTINES_KEY = 'routines';
export const ROUTINES_VERSION = 1;

let counter = 0;
/** A new id, unique on this TV. */
export function newId(now = Date.now()) {
  counter += 1;
  return `r${now.toString(36)}${counter.toString(36)}`;
}

export function loadRoutines(storage) {
  const data = storage.read(ROUTINES_KEY, ROUTINES_VERSION);
  if (!Array.isArray(data)) return [];
  const out = [];
  for (const raw of data) {
    const r = sanitize(raw);
    if (r && r.id && out.length < MAX_ROUTINES && !out.some((x) => x.id === r.id)) out.push(r);
  }
  return out;
}

export function saveRoutines(storage, list) {
  return storage.write(ROUTINES_KEY, ROUTINES_VERSION, list.slice(0, MAX_ROUTINES));
}

/** Insert or replace by id. Returns the new list, or null when it's full. */
export function upsertRoutine(list, routine) {
  const i = list.findIndex((r) => r.id === routine.id);
  if (i !== -1) return list.slice(0, i).concat(routine, list.slice(i + 1));
  if (list.length >= MAX_ROUTINES) return null;
  return list.concat(routine);
}

export function removeRoutine(list, id) {
  return list.filter((r) => r.id !== id);
}
