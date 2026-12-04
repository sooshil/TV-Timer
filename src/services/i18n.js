// Strings. English only for launch (REWRITE_PLAN §11 #4). The code is ready
// for more languages, but a language is more than its code. To add one, e.g.
// Nepali ("ne"):
//   1. Translate: src/strings/ne.js with the same keys as en.js.
//   2. Register it: import it here and add it to TABLES.
//   3. Offer it: add 'ne' to 'general.language' in services/settings.js and a
//      'set.general.language.ne' label in every table.
//   4. Fonts: the bundled fonts are Latin-only subsets, so a script such as
//      Devanagari needs a font that has it (the timer digits can stay Latin).
//   5. Grammar: plurals and word order are written into some strings and
//      core/format.js; check those read naturally.
// Any key a translation lacks falls back to English, so a partial table
// still works.
//
//   const t = createI18n('en').t;
//   t('timer.endedAgo', { ago: '3 min' })  // "Time's up — ended 3 min ago"
//
// Missing keys fall back to English, then to the key itself, so a missing
// translation shows up as text instead of breaking a screen.

import en from '../strings/en.js';

export const TABLES = { en };
export const LANGUAGES = Object.keys(TABLES);

function interpolate(text, params) {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : whole);
}

export function createI18n(lang = 'en', tables = TABLES) {
  const fallback = tables.en || {};
  let table = tables[lang] || fallback;
  let current = tables[lang] ? lang : 'en';

  function t(key, params) {
    const text = Object.prototype.hasOwnProperty.call(table, key)
      ? table[key]
      : Object.prototype.hasOwnProperty.call(fallback, key) ? fallback[key] : key;
    return interpolate(text, params);
  }

  return {
    t,
    get lang() {
      return current;
    },
    /** Switch language; unknown codes are ignored. Returns the active one. */
    setLang(code) {
      if (tables[code]) {
        table = tables[code];
        current = code;
      }
      return current;
    },
  };
}
