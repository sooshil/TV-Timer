// What the Settings screen shows: sections, rows, and how each value is
// labelled. Pure data + functions, kept apart from the DOM so it's tested.
//
// Row kinds:
//   choice  ◀ value ▶ — Left/Right step through `values`; named options
//           wrap around, numbers (volume, %, seconds) stop at the ends
//   toggle  a switch — OK flips, Left = off, Right = on
//   cards   like choice, shown as picture cards (Progress style)
//   action  OK runs it (Reset all settings)
//   link    OK opens another screen (Quick picks editor, About)

import { SCHEMA } from '../../services/settings.js';

const choice = (key, values) => ({ key, kind: 'choice', values: values || SCHEMA[key].values });
const toggle = (key, note) => ({ key, kind: 'toggle', note });

export const SECTIONS = [
  {
    id: 'display',
    rows: [choice('display.theme'), choice('display.accent'), choice('display.font'), choice('display.timeFormat'), choice('display.clock')],
  },
  {
    id: 'progress',
    rows: [
      { key: 'progress.style', kind: 'cards', values: SCHEMA['progress.style'].values },
      toggle('progress.colorPhases', 'set.progress.colorPhases.note'),
      choice('progress.closeAt', [10, 15, 20, 25, 30, 40, 50]),
      choice('progress.almostAt', [5, 10, 15, 20]),
      toggle('progress.smooth', 'set.progress.smooth.note'),
    ],
  },
  {
    id: 'sound',
    rows: [
      choice('sound.alarm'),
      choice('sound.volume', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
      toggle('sound.fadeIn', 'set.sound.fadeIn.note'),
      choice('sound.autoStopSec'),
      choice('sound.warnings'),
      toggle('sound.lastTenTick'),
    ],
  },
  { id: 'motion', rows: [choice('motion.level'), toggle('motion.celebrate')] },
  {
    id: 'timer',
    rows: [
      toggle('timer.overtime', 'set.timer.overtime.note'),
      toggle('timer.rememberLast'),
      { key: 'presets', kind: 'link', screen: 'presets', label: 'settings.presets' },
      toggle('stopwatch.tenths'),
    ],
  },
  { id: 'screen', rows: [toggle('screen.keepAwake'), toggle('screen.burnIn', 'set.screen.burnIn.note')] },
  {
    id: 'general',
    rows: [
      choice('general.language'),
      { key: 'reset', kind: 'action', label: 'settings.reset', note: 'settings.resetNote' },
      { key: 'about', kind: 'link', screen: 'about', label: 'settings.about' },
    ],
  },
];

/** Row label. */
export function rowLabel(row, t) {
  return t(row.label || `set.${row.key}`);
}

/** How a setting's value reads on screen. */
export function valueLabel(key, value, t) {
  if (typeof value === 'boolean') return t(value ? 'common.on' : 'common.off');
  if (key === 'progress.closeAt' || key === 'progress.almostAt') return t('set.progress.percent', { n: value });
  if (key === 'sound.volume') return String(value);
  if (key === 'sound.alarm') return t(`sound.${value}`);
  return t(`set.${key}.${value}`);
}

/** Named options wrap around; numbers stop at the ends (no 1 ⇄ 10 volume jumps). */
export function wraps(row) {
  return row.kind === 'cards' || (row.kind === 'choice' && typeof row.values[0] !== 'number');
}

/**
 * The value one step left (-1) or right (+1) of the current one, or
 * undefined at the end of the list (unless `wrap`, which goes round). A current value that isn't in the list
 * (e.g. a stored almostAt of 12) steps to the nearest listed value.
 */
export function stepValue(values, current, dir, wrap = false) {
  const i = values.indexOf(current);
  if (i !== -1) {
    const j = i + dir;
    if (wrap) return values[(j + values.length) % values.length];
    return j >= 0 && j < values.length ? values[j] : undefined;
  }
  if (typeof current === 'number') {
    const sorted = values.slice().sort((a, b) => a - b);
    const next = dir > 0 ? sorted.filter((v) => v > current)[0] : sorted.filter((v) => v < current).pop();
    return next;
  }
  return values[0];
}

/** Quick picks summary for the Settings row: "1, 2, 5, 10, 15 … 90 min". */
export function presetsSummary(presets) {
  const shown = presets.length > 6 ? presets.slice(0, 5).join(', ') + ' … ' + presets[presets.length - 1] : presets.join(', ');
  return `${shown} min`;
}
