// Settings: schema, defaults, validation and change events (REWRITE_PLAN §5).
//
// Stored as one versioned object under "tvtimer.settings". Reading is
// forgiving: unknown keys are dropped and any invalid stored value falls back
// to its default, so a bad value can never break the app. Writing is strict:
// set() rejects values the schema doesn't allow.
//
// Once the app ships, renaming a value needs a migration below and a bumped
// SETTINGS_VERSION. (Accent ids changed in Phase 5, before any release;
// unknown stored values fall back to the default anyway.)

export const SETTINGS_KEY = 'settings';
export const SETTINGS_VERSION = 1;
export const MIGRATIONS = {}; // e.g. 2: (data) => ({ ...data, 'sound.alarm': … })

const oneOf = (values, def) => ({ type: 'enum', values, default: def });
const bool = (def) => ({ type: 'bool', default: def });
const int = (min, max, def) => ({ type: 'int', min, max, default: def });

export const DEFAULT_PRESETS = [1, 2, 5, 10, 15, 20, 30, 45, 60, 90];
export const MAX_PRESETS = 12;

export const SCHEMA = {
  'display.theme': oneOf(['midnight', 'daylight', 'oled', 'contrast'], 'midnight'),
  'display.accent': oneOf(['mint', 'sky', 'indigo', 'violet', 'lime', 'pearl'], 'mint'),
  'display.font': oneOf(['rounded', 'classic', 'digital'], 'rounded'),
  'display.timeFormat': oneOf(['compact', 'full'], 'compact'),
  'display.clock': oneOf(['off', '12h', '24h'], 'off'),

  'progress.style': oneOf(['ring', 'pie', 'bar', 'frame', 'blocks', 'none'], 'ring'),
  'progress.colorPhases': bool(true),
  'progress.closeAt': int(5, 50, 25), // % left for "getting close"
  'progress.almostAt': int(1, 25, 10), // % left for "almost done"; must stay below closeAt
  'progress.smooth': bool(false),

  'sound.alarm': oneOf(['chime', 'bell', 'beeps', 'marimba', 'classic', 'gentle', 'fanfare'], 'chime'),
  'sound.volume': int(1, 10, 7),
  'sound.fadeIn': bool(true),
  'sound.autoStopSec': oneOf([30, 60, 120, 300, 0], 60), // 0 = never
  'sound.warnings': oneOf(['off', '1', '5', '5+1'], 'off'), // minutes before the end
  'sound.lastTenTick': bool(false),

  'motion.level': oneOf(['off', 'subtle', 'full'], 'subtle'),
  'motion.celebrate': bool(true),

  'timer.overtime': bool(true),
  'timer.presets': { type: 'presets', default: DEFAULT_PRESETS },
  'timer.rememberLast': bool(true),

  'stopwatch.tenths': bool(true),

  'screen.keepAwake': bool(true),
  'screen.burnIn': bool(true),

  'general.language': oneOf(['en'], 'en'),
};

/** Quick-pick minutes: 1–12 unique whole minutes in 1 … 5999, ascending. */
function validPresets(v) {
  if (!Array.isArray(v) || v.length < 1 || v.length > MAX_PRESETS) return false;
  for (let i = 0; i < v.length; i++) {
    const n = v[i];
    if (typeof n !== 'number' || n % 1 !== 0 || n < 1 || n > 5999) return false;
    if (i && n <= v[i - 1]) return false;
  }
  return true;
}

/** Whether a single value fits its schema entry (cross-field rules aside). */
export function isValid(key, value) {
  const def = SCHEMA[key];
  if (!def) return false;
  switch (def.type) {
    case 'enum':
      return def.values.indexOf(value) !== -1;
    case 'bool':
      return value === true || value === false;
    case 'int':
      return typeof value === 'number' && value % 1 === 0 && value >= def.min && value <= def.max;
    case 'presets':
      return validPresets(value);
    default:
      return false;
  }
}

function copy(value) {
  return Array.isArray(value) ? value.slice() : value;
}

export function defaults() {
  const out = {};
  for (const key of Object.keys(SCHEMA)) out[key] = copy(SCHEMA[key].default);
  return out;
}

function phasesOk(values) {
  return values['progress.almostAt'] < values['progress.closeAt'];
}

/** Turn whatever was stored into a complete, valid settings object. */
export function sanitize(data) {
  const out = defaults();
  if (data && typeof data === 'object') {
    for (const key of Object.keys(SCHEMA)) {
      if (isValid(key, data[key])) out[key] = copy(data[key]);
    }
  }
  if (!phasesOk(out)) {
    out['progress.closeAt'] = SCHEMA['progress.closeAt'].default;
    out['progress.almostAt'] = SCHEMA['progress.almostAt'].default;
  }
  return out;
}

/**
 * The live settings object. listeners get (changes), an object of the keys
 * that changed and their new values.
 */
export function createSettings(storage) {
  let values = sanitize(storage.read(SETTINGS_KEY, SETTINGS_VERSION, MIGRATIONS));
  const listeners = [];

  function save() {
    storage.write(SETTINGS_KEY, SETTINGS_VERSION, values);
  }

  function emit(changes) {
    if (!Object.keys(changes).length) return;
    for (const fn of listeners.slice()) fn(changes);
  }

  return {
    get(key) {
      return copy(values[key]);
    },

    all() {
      const out = {};
      for (const key of Object.keys(values)) out[key] = copy(values[key]);
      return out;
    },

    /** Returns false (and changes nothing) if the value isn't allowed. */
    set(key, value) {
      if (!isValid(key, value)) return false;
      const next = Object.assign({}, values);
      next[key] = copy(value);
      if (!phasesOk(next)) return false;
      if (JSON.stringify(values[key]) === JSON.stringify(value)) return true;
      values = next;
      save();
      const changes = {};
      changes[key] = copy(value);
      emit(changes);
      return true;
    },

    reset() {
      const before = values;
      values = defaults();
      save();
      const changes = {};
      for (const key of Object.keys(values)) {
        if (JSON.stringify(before[key]) !== JSON.stringify(values[key])) changes[key] = copy(values[key]);
      }
      emit(changes);
    },

    /** Returns an unsubscribe function. */
    subscribe(fn) {
      listeners.push(fn);
      return () => {
        const i = listeners.indexOf(fn);
        if (i !== -1) listeners.splice(i, 1);
      };
    },
  };
}
