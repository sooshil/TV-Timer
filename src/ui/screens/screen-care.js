// Care for screens that stay up for a long time (running timer, stopwatch):
//   - the key hints fade 5 s after the last key press,
//   - burn-in protection (Settings → Screen): the picture shifts a few
//     pixels every 30 minutes (gliding, with animations on) and dims after
//     30 minutes without a key press. Every minute was noticeable and
//     unnecessary; burn-in takes hours of a static picture.

const HINTS_FADE_MS = 5000;
export const DRIFT_MS = 30 * 60_000;
const DIM_AFTER_MS = 30 * 60_000;
const DRIFT = [[0, 0], [8, 4], [0, 8], [-8, 4], [-8, -4], [0, -8], [8, -4]];

/** el: the screen (gets .is-dim) · stage: what drifts · hints: what fades. */
export function createScreenCare({ el, stage, hints, settings }) {
  let hintsTimer = null;
  let driftTimer = null;
  let dimTimer = null;
  let step = 0;

  function wake() {
    hints.classList.remove('is-faded');
    el.classList.remove('is-dim');
    clearTimeout(hintsTimer);
    hintsTimer = setTimeout(() => hints.classList.add('is-faded'), HINTS_FADE_MS);
    if (settings.get('screen.burnIn')) {
      clearTimeout(dimTimer);
      dimTimer = setTimeout(() => el.classList.add('is-dim'), DIM_AFTER_MS);
    }
  }

  function drift() {
    step = (step + 1) % DRIFT.length;
    stage.style.transform = `translate(${DRIFT[step][0]}px, ${DRIFT[step][1]}px)`;
    driftTimer = setTimeout(drift, DRIFT_MS);
  }

  return {
    wake,
    start() {
      wake();
      clearTimeout(driftTimer);
      if (settings.get('screen.burnIn')) driftTimer = setTimeout(drift, DRIFT_MS);
    },
    stop() {
      clearTimeout(hintsTimer);
      clearTimeout(driftTimer);
      clearTimeout(dimTimer);
    },
  };
}
