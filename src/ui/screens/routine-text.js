// How routines read on screen: names, summaries, the meta line.

import { formatCountdown, formatLength } from '../../core/format.js';
import { stepCount, totalMs } from '../../core/routine.js';
import { stepName } from '../pictures.js';

const ARROW = ' → ';

/** Its own name, or one made from the steps: "Play → Homework", "Bath → Brush teeth → Read …". */
export function routineName(r, t) {
  if (r.name) return r.name;
  const names = r.steps.map((s) => stepName(s, t));
  if (!names.length) return t('builder.new');
  return names.length > 3 ? names.slice(0, 3).join(ARROW) + ' …' : names.join(ARROW);
}

/** A step's time in a list: "15" for whole minutes, else "2:30" / "0:30". */
export function stepTime(ms) {
  return ms % 60_000 === 0 ? String(ms / 60_000) : formatCountdown(ms).replace(/^(\d+)$/, '0:$1');
}

/** "Bath 15 → Brush teeth 3 → Read 15", with "×3" when it repeats. */
export function stepsSummary(r, t) {
  const s = r.steps.map((x) => `${stepName(x, t)} ${stepTime(x.ms)}`).join(ARROW);
  return r.repeat > 1 ? `${s}  ×${r.repeat}` : s;
}

/** "55 min · 2 steps" or "1 hr 30 min · repeats ×3". */
export function routineMeta(r, t) {
  const steps = r.repeat > 1
    ? t('routines.repeats', { n: r.repeat })
    : stepCount(r) === 1 ? t('routines.oneStep') : t('routines.steps', { n: stepCount(r) });
  return `${formatLength(totalMs(r))} · ${steps}`;
}
