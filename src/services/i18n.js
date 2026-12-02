// Strings. English only for launch (REWRITE_PLAN §11 #4); this scaffold makes
// adding a language a matter of adding a table to TABLES.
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
