// Ticker: sleep until the display next changes, render in an animation frame,
// repeat (REWRITE_PLAN §9). No setInterval, and no wake-ups when nothing on
// screen would change. On the Phase 0 TV run this approach landed within
// ~2 ms of each second boundary.
//
//   const t = createTicker({
//     nextDelay: () => countdown.nextChangeIn(state, clock), // ms, or null = stop
//     onTick:    () => render(),
//   });
//   t.start();  // renders now, then on each change
//   t.kick();   // a key changed the state: render now and re-plan the sleep
//   t.stop();
//
// The timer functions are injectable so tests can drive them.
//
// Why SLACK_MS: the render and the next sleep each read the clock. If a wake
// lands a fraction of a millisecond before a boundary, the render still
// shows the old second ("53") while the sleep, computed a moment later, is
// already past it and waits a whole second, so "52" never appears. The TV
// showed exactly that every half-minute or so. Waking a few ms after each
// boundary keeps both reads on the same side of it; 15 ms late is invisible.
//
// The 15 ms never adds up. Each sleep is worked out afresh from the fixed
// deadline (endAt) and the clock, not from the previous sleep, so every
// second lands about 15 ms after its true boundary, whether it's the 5th
// second or the 5000th. The timer ends 15 ms after its deadline, never
// before (test/ticker.test.js: "the slack never adds up").
export const SLACK_MS = 15;

const defaults = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (id) => clearTimeout(id),
  requestAnimationFrame: (fn) => requestAnimationFrame(fn),
};

export function createTicker(opts) {
  const env = Object.assign({}, defaults, opts.env);
  let timer = null;
  let generation = 0; // bumps on stop(), so a frame already queued does nothing
  let active = false;

  function plan() {
    const delay = opts.nextDelay();
    if (delay === null || delay === undefined) {
      active = false;
      return;
    }
    const gen = generation;
    timer = env.setTimeout(() => {
      timer = null;
      env.requestAnimationFrame(() => {
        if (gen !== generation) return;
        opts.onTick();
        plan();
      });
    }, Math.max(0, delay) + (opts.slack === undefined ? SLACK_MS : opts.slack));
  }

  function cancel() {
    generation += 1;
    if (timer !== null) env.clearTimeout(timer);
    timer = null;
  }

  return {
    start() {
      if (active) return;
      active = true;
      opts.onTick();
      plan();
    },
    kick() {
      cancel();
      active = true;
      opts.onTick();
      plan();
    },
    stop() {
      cancel();
      active = false;
    },
    get running() {
      return active;
    },
  };
}
