import { describe, expect, it } from 'vitest';
import { createFakeClock } from '../src/core/clock.js';
import * as rt from '../src/core/routine.js';

const MIN = 60_000;
const routine = (over = {}) => rt.sanitize(Object.assign({
  id: 'r1',
  name: null,
  steps: [{ pic: 'play', ms: 2 * MIN }, { pic: 'homework', ms: MIN }],
  repeat: 1,
  advance: 'auto',
  chime: true,
}, over));

describe('routine model', () => {
  it('sanitizes, keeping only what it can use', () => {
    const r = routine({ name: '  After school ', steps: [{ pic: 'star', label: ' Lego ', ms: 30_000 }], repeat: 99, advance: 'x', chime: false });
    expect(r).toEqual({ id: 'r1', name: 'After school', steps: [{ pic: 'star', label: 'Lego', ms: 30_000 }], repeat: 1, advance: 'ok', chime: false });
    expect(rt.sanitize(null)).toBeNull();
    expect(rt.sanitize({ steps: [] })).toBeNull();
    expect(rt.sanitize({ steps: [{ pic: 'play', ms: 1000 }] })).toBeNull(); // under 5 s
    expect(rt.sanitize({ steps: [{ pic: 'play', ms: 1500.5 }] })).toBeNull();
    expect(rt.sanitize({ steps: [{ pic: '', ms: MIN }] })).toBeNull();
    expect(rt.sanitize({ steps: [{ pic: 'play', ms: MIN, label: '' }] })).toBeNull();
    expect(rt.sanitize({ steps: new Array(9).fill({ pic: 'play', ms: MIN }) })).toBeNull();
    expect(rt.sanitize({ steps: [{ pic: 'play', ms: MIN }], repeat: 3 }).repeat).toBe(3);
    expect(rt.sanitize({ steps: [{ pic: 'play', ms: MIN }] }).id).toBeNull();
  });

  it('flattens rounds and adds up the total', () => {
    const r = routine({ repeat: 2 });
    expect(rt.flatten(r).map((s) => `${s.pic}${s.step}/${s.round}`)).toEqual(['play1/1', 'homework2/1', 'play1/2', 'homework2/2']);
    expect(rt.totalMs(r)).toBe(6 * MIN);
    expect(rt.stepCount(r)).toBe(4);
  });
});

describe('running a routine', () => {
  it('auto: each step starts when the last one ends', () => {
    const clock = createFakeClock(1000, 1e12);
    let run = rt.start(routine(), clock);
    expect(rt.current(run).pic).toBe('play');
    expect(rt.upcoming(run).pic).toBe('homework');
    clock.advance(2 * MIN + 300); // 300 ms late tick
    run = rt.update(run, clock);
    expect(run.index).toBe(1);
    expect(run.cd.status).toBe('running');
    expect(run.cd.endAt - clock.now()).toBe(MIN - 300); // no drift
    expect(rt.isLast(run)).toBe(true);
    expect(rt.upcoming(run)).toBeNull();
    clock.advance(MIN);
    run = rt.update(run, clock);
    expect(rt.isDone(run)).toBe(true);
    expect(rt.update(run, clock)).toBe(run);
  });

  it('ok: waits after a step, OK starts the next', () => {
    const clock = createFakeClock();
    let run = rt.start(routine({ advance: 'ok' }), clock);
    expect(rt.next(run, clock)).toBe(run); // not waiting
    clock.advance(2 * MIN);
    run = rt.update(run, clock);
    expect(run.waiting).toBe(true);
    expect(run.index).toBe(0);
    clock.advance(5 * MIN);
    expect(rt.update(run, clock)).toBe(run); // still waiting
    run = rt.next(run, clock);
    expect(run).toMatchObject({ index: 1, waiting: false });
    expect(run.cd.status).toBe('running');
  });

  it('skip moves on, finishes on the last step, and restart begins again', () => {
    const clock = createFakeClock();
    let run = rt.start(routine(), clock);
    run = rt.skip(run, clock);
    expect(run.index).toBe(1);
    run = rt.skip(run, clock);
    expect(rt.isDone(run)).toBe(true);
    expect(rt.skip(run, clock)).toBe(run);
    run = rt.restart(run, clock);
    expect(run).toMatchObject({ index: 0, waiting: false });
    let waiting = rt.update(Object.assign(rt.start(routine({ advance: 'ok' }), clock)), clock);
    clock.advance(2 * MIN);
    waiting = rt.update(waiting, clock);
    expect(rt.skip(waiting, clock).index).toBe(1); // skip while waiting = start next
  });

  it('survives a relaunch, catching up on steps that ended meanwhile', () => {
    const clock = createFakeClock(0, 1e12);
    const run = rt.start(routine({ repeat: 2 }), clock); // 2 + 1 + 2 + 1 min
    const saved = JSON.parse(JSON.stringify(rt.serialize(run, clock)));
    const later = createFakeClock(50, 1e12 + 3.5 * MIN); // app closed for 3½ min
    const back = rt.restore(saved, later);
    expect(back.index).toBe(2); // third step (2 min), half a minute in
    expect(back.cd.endAt - later.now()).toBe(1.5 * MIN);
    expect(back.routine.id).toBe('r1');

    const waitRun = rt.start(routine({ advance: 'ok' }), clock);
    const w = rt.restore(rt.serialize(waitRun, clock), createFakeClock(0, 1e12 + 3 * MIN));
    expect(w).toMatchObject({ index: 0, waiting: true });

    expect(rt.restore(null, clock)).toBeNull();
    expect(rt.restore({ routine: {}, index: 0 }, clock)).toBeNull();
    expect(rt.restore(Object.assign({}, saved, { index: 9 }), clock)).toBeNull();
    expect(rt.restore(Object.assign({}, saved, { cd: null }), clock)).toBeNull();
    expect(rt.restore(Object.assign({}, saved, { cd: { status: 'idle', durationMs: MIN, totalMs: MIN, remainingMs: MIN } }), clock)).toBeNull();
  });
});
