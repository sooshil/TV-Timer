import { describe, expect, it } from 'vitest';
import { createI18n, LANGUAGES } from '../src/services/i18n.js';
import { SCHEMA } from '../src/services/settings.js';
import { ALARM_IDS } from '../src/services/sounds.js';
import en from '../src/strings/en.js';

describe('i18n', () => {
  it('looks up strings and fills in parameters', () => {
    const { t } = createI18n('en');
    expect(t('timer.timesUp')).toBe("Time's up!");
    expect(t('timer.endedAgo', { ago: '3 min' })).toBe("Time's up — ended 3 min ago");
    expect(t('stopwatch.lap', { n: 4 })).toBe('Lap 4');
  });

  it('leaves unknown placeholders and missing keys visible', () => {
    const { t } = createI18n('en');
    expect(t('timer.endedAgo')).toBe("Time's up — ended {ago} ago");
    expect(t('timer.endedAgo', { other: 1 })).toBe("Time's up — ended {ago} ago");
    expect(t('no.such.key')).toBe('no.such.key');
  });

  it('falls back to English for missing translations and unknown languages', () => {
    const tables = { en: { a: 'A', b: 'B' }, xx: { a: 'Ä' } };
    const i = createI18n('xx', tables);
    expect(i.lang).toBe('xx');
    expect(i.t('a')).toBe('Ä');
    expect(i.t('b')).toBe('B');
    expect(i.setLang('zz')).toBe('xx');
    expect(i.setLang('en')).toBe('en');
    expect(i.t('a')).toBe('A');
    expect(createI18n('zz', tables).lang).toBe('en');
    expect(createI18n('xx', { xx: {} }).t('a')).toBe('a');
  });

  it('every language setting has a table, and every sound has a name', () => {
    expect(SCHEMA['general.language'].values.every((l) => LANGUAGES.indexOf(l) !== -1)).toBe(true);
    for (const id of ALARM_IDS) expect(en[`sound.${id}`]).toBeTruthy();
  });
});
