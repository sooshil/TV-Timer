// Routines (REWRITE_PLAN §4.5): a named chain of steps such as Play 30 min →
// Homework 25 min, optionally repeated ("Homework 25 → Break 5, three
// times"). Pure, same conventions as countdown.js.
//
// A routine (what's saved):
//   { id, name, steps: [{ pic, label?, ms }], repeat, advance, chime }
//     name     null = made from the steps ("Play → Homework")
//     pic      picture id (ui/pictures.js); label overrides its name
//     repeat   1 … MAX_REPEAT rounds of all the steps
//     advance  'auto' starts the next step by itself; 'ok' waits for OK
//     chime    a chime between steps
//
// A run (what's on screen): { routine, index, waiting, cd }
//     index    position in the flattened list (steps × rounds)
//     waiting  advance 'ok': this step ended, the next waits for OK
//     cd       the current step's countdown (core/countdown.js)
// The run is done when the last step's countdown has finished.

import * as cd from './countdown.js';
import { MAX_DURATION_MS } from './clock.js';

export const MAX_STEPS = 8;
export const MAX_REPEAT = 10;
export const MAX_ROUTINES = 8;
export const MAX_LABEL = 24;
export const MIN_STEP_MS = 5000;

const isStepMs = (n) => typeof n === 'number' && isFinite(n) && n >= MIN_STEP_MS && n <= MAX_DURATION_MS && n % 1000 === 0;
const isText = (s, max) => typeof s === 'string' && s.trim().length > 0 && s.length <= max;

/** A clean copy of a routine, or null if it can't be used. */
export function sanitize(r) {
  if (!r || typeof r !== 'object' || !Array.isArray(r.steps)) return null;
  if (r.steps.length < 1 || r.steps.length > MAX_STEPS) return null;
  const steps = [];
  for (const s of r.steps) {
    if (!s || !isText(s.pic, 24) || !isStepMs(s.ms)) return null;
    const step = { pic: s.pic, ms: s.ms };
    if (s.label !== undefined && s.label !== null) {
      if (!isText(s.label, MAX_LABEL)) return null;
      step.label = s.label.trim();
    }
    steps.push(step);
  }
  const repeat = Number.isInteger(r.repeat) && r.repeat >= 1 && r.repeat <= MAX_REPEAT ? r.repeat : 1;
  return {
    id: typeof r.id === 'string' && r.id ? r.id : null,
    name: isText(r.name, MAX_LABEL) ? r.name.trim() : null,
    steps,
    repeat,
    advance: r.advance === 'auto' ? 'auto' : 'ok',
    chime: r.chime !== false,
  };
}

/** Every step in running order: [{ pic, label, ms, step, round }] (1-based step/round). */
export function flatten(r) {
  const out = [];
  for (let round = 1; round <= r.repeat; round++) {
    r.steps.forEach((s, i) => out.push({ pic: s.pic, label: s.label, ms: s.ms, step: i + 1, round }));
  }
  return out;
}

/** Total length of the routine, all rounds. */
export function totalMs(r) {
  return r.steps.reduce((sum, s) => sum + s.ms, 0) * r.repeat;
}

export function stepCount(r) {
  return r.steps.length * r.repeat;
}

// ---------- Running ----------

/** A countdown for `ms` that started `ago` ms in the past (catching up). */
function startedAgo(ms, ago, clock) {
  const s = cd.start(cd.create(ms), clock);
  if (!(ago > 0)) return s;
  return cd.update(Object.assign({}, s, { endAt: s.endAt - ago, endAtEpoch: s.endAtEpoch - ago }), clock);
}

export function start(routine, clock) {
  return { routine, index: 0, waiting: false, cd: cd.start(cd.create(routine.steps[0].ms), clock) };
}

export function current(run) {
  return flatten(run.routine)[run.index];
}

/** The step after this one, or null on the last. */
export function upcoming(run) {
  return flatten(run.routine)[run.index + 1] || null;
}

export function isLast(run) {
  return run.index >= stepCount(run.routine) - 1;
}

export function isDone(run) {
  return isLast(run) && run.cd.status === 'finished';
}

function moveTo(run, index, ago, clock) {
  return { routine: run.routine, index, waiting: false, cd: startedAgo(flatten(run.routine)[index].ms, ago, clock) };
}

/**
 * Call on every tick (after the countdown was updated or resynced). When a
 * step ends: with advance 'auto' the next one starts — on time, even if the
 * app was closed through several steps; with 'ok' the run waits.
 */
export function update(run, clock) {
  let r = run;
  const c = cd.update(r.cd, clock);
  if (c !== r.cd) r = Object.assign({}, r, { cd: c });
  while (r.cd.status === 'finished' && !r.waiting && !isLast(r)) {
    if (r.routine.advance !== 'auto') return Object.assign({}, r, { waiting: true });
    r = moveTo(r, r.index + 1, cd.overtime(r.cd, clock), clock);
  }
  return r;
}

/** OK while waiting: start the next step. */
export function next(run, clock) {
  if (!run.waiting) return run;
  return moveTo(run, run.index + 1, 0, clock);
}

/** Skip the rest of this step (Yellow). On the last step that ends the routine. */
export function skip(run, clock) {
  if (run.waiting) return next(run, clock);
  if (run.cd.status === 'finished') return run;
  if (!isLast(run)) return moveTo(run, run.index + 1, 0, clock);
  const c = run.cd;
  return Object.assign({}, run, {
    cd: { status: 'finished', durationMs: c.durationMs, totalMs: c.totalMs, endAt: clock.now(), endAtEpoch: clock.epoch() },
  });
}

/** Again from the first step. */
export function restart(run, clock) {
  return start(run.routine, clock);
}

// ---------- Persistence ----------

export function serialize(run, clock) {
  return { routine: run.routine, index: run.index, waiting: run.waiting, cd: cd.serialize(run.cd, clock) };
}

/** Rebuild a saved run, catching up on steps that ended while the app was closed. */
export function restore(data, clock) {
  if (!data || typeof data !== 'object') return null;
  const routine = sanitize(data.routine);
  if (!routine) return null;
  routine.id = data.routine.id || null;
  const index = data.index;
  if (!Number.isInteger(index) || index < 0 || index >= stepCount(routine)) return null;
  const c = cd.restore(data.cd, clock);
  if (!c || c.status === 'idle') return null;
  return update({ routine, index, waiting: !!data.waiting && c.status === 'finished', cd: c }, clock);
}
