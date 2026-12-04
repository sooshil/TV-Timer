import { describe, expect, it } from 'vitest';
import { createStorage } from '../src/services/storage.js';
import {
  createSettings,
  defaults,
  DEFAULT_PRESETS,
  isValid,
  sanitize,
  SCHEMA,
  SETTINGS_KEY,
  SETTINGS_VERSION,
} from '../src/services/settings.js';

const memory = () => createStorage(undefined);

describe('schema', () => {
  it('has a valid default for every setting', () => {
    for (const key of Object.keys(SCHEMA)) expect(isValid(key, SCHEMA[key].default)).toBe(true);
  });

  it('matches the plan defaults', () => {
    const d = defaults();
    expect(d['display.theme']).toBe('midnight');
    expect(d['progress.style']).toBe('ring');
    expect(d['progress.closeAt']).toBe(25);
    expect(d['progress.almostAt']).toBe(10);
    expect(d['sound.volume']).toBe(7);
    expect(d['sound.autoStopSec']).toBe(60);
    expect(d['motion.level']).toBe('subtle');
    expect(d['timer.presets']).toEqual(DEFAULT_PRESETS);
  });

  it('validates each type', () => {
    expect(isValid('display.theme', 'oled')).toBe(true);
    expect(isValid('display.theme', 'pink')).toBe(false);
    expect(isValid('progress.smooth', 1)).toBe(false);
    expect(isValid('sound.volume', 10)).toBe(true);
    expect(isValid('sound.volume', 11)).toBe(false);
    expect(isValid('sound.volume', 2.5)).toBe(false);
    expect(isValid('sound.volume', '5')).toBe(false);
    expect(isValid('no.such', 1)).toBe(false);
  });

  it('validates quick-pick presets', () => {
    expect(isValid('timer.presets', [3, 7, 11])).toBe(true);
    expect(isValid('timer.presets', [])).toBe(false);
    expect(isValid('timer.presets', [5, 3])).toBe(false);
    expect(isValid('timer.presets', [5, 5])).toBe(false);
    expect(isValid('timer.presets', [0])).toBe(false);
    expect(isValid('timer.presets', [1.5])).toBe(false);
    expect(isValid('timer.presets', ['5'])).toBe(false);
    expect(isValid('timer.presets', new Array(13).fill(0).map((_, i) => i + 1))).toBe(false);
    expect(isValid('timer.presets', 'nope')).toBe(false);
  });

  it('rejects an unknown schema type', () => {
    SCHEMA['test.weird'] = { type: 'mystery', default: 1 };
    expect(isValid('test.weird', 1)).toBe(false);
    delete SCHEMA['test.weird'];
  });
});

describe('sanitize', () => {
  it('fills in defaults, keeps valid values, drops junk', () => {
    const out = sanitize({ 'display.theme': 'oled', 'sound.volume': 99, junk: true });
    expect(out['display.theme']).toBe('oled');
    expect(out['sound.volume']).toBe(7);
    expect('junk' in out).toBe(false);
    expect(sanitize(null)).toEqual(defaults());
  });

  it('resets the phase thresholds if "almost" is not below "close"', () => {
    const out = sanitize({ 'progress.closeAt': 10, 'progress.almostAt': 20 });
    expect(out['progress.closeAt']).toBe(25);
    expect(out['progress.almostAt']).toBe(10);
  });
});

describe('createSettings', () => {
  it('starts from defaults and persists changes', () => {
    const storage = memory();
    const s = createSettings(storage);
    expect(s.get('display.theme')).toBe('midnight');
    expect(s.set('display.theme', 'daylight')).toBe(true);
    expect(storage.read(SETTINGS_KEY, SETTINGS_VERSION)['display.theme']).toBe('daylight');
    expect(createSettings(storage).get('display.theme')).toBe('daylight');
  });

  it('loads stored values forgivingly', () => {
    const storage = memory();
    storage.write(SETTINGS_KEY, SETTINGS_VERSION, { 'sound.volume': 3, 'display.font': 'comic' });
    const s = createSettings(storage);
    expect(s.get('sound.volume')).toBe(3);
    expect(s.get('display.font')).toBe('rounded');
  });

  it('rejects invalid values and broken phase thresholds', () => {
    const s = createSettings(memory());
    expect(s.set('sound.volume', 0)).toBe(false);
    expect(s.set('nope', 1)).toBe(false);
    expect(s.set('progress.almostAt', 25)).toBe(false); // not below closeAt (25)
    expect(s.get('progress.almostAt')).toBe(10);
  });

  it('notifies listeners of real changes only', () => {
    const s = createSettings(memory());
    const seen = [];
    const off = s.subscribe((c) => seen.push(c));
    s.set('motion.level', 'off');
    s.set('motion.level', 'off'); // unchanged: no event
    s.set('timer.presets', [5, 10]);
    off();
    s.set('motion.level', 'full');
    off(); // twice is harmless
    expect(seen).toEqual([{ 'motion.level': 'off' }, { 'timer.presets': [5, 10] }]);
  });

  it('hands out copies, so callers cannot mutate stored arrays', () => {
    const s = createSettings(memory());
    s.get('timer.presets').push(999);
    s.all()['timer.presets'].push(999);
    expect(s.get('timer.presets')).toEqual(DEFAULT_PRESETS);
  });

  it('reset restores defaults and reports what changed', () => {
    const s = createSettings(memory());
    s.set('display.theme', 'oled');
    s.set('sound.volume', 2);
    const seen = [];
    s.subscribe((c) => seen.push(c));
    s.reset();
    expect(s.all()).toEqual(defaults());
    expect(seen).toEqual([{ 'display.theme': 'midnight', 'sound.volume': 7 }]);
    s.reset(); // nothing changed: no event
    expect(seen.length).toBe(1);
  });
});
