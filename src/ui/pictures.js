// Step pictures for routines (mockup "Add step — pick a picture"). Each is a
// line icon with its own colour; the round badge behind it is the same
// colour, faint, so it works on every theme. Static, trusted markup.

const P = {
  play: ['#FBBF24', '<rect x="2.5" y="7" width="19" height="10" rx="5"/><path d="M7 12h4"/><path d="M9 10v4"/><path d="M15.5 11h.01"/><path d="M17.5 13h.01"/>'],
  homework: ['#A5B4FC', '<path d="M4 20l4-1L19 8l-3-3L5 16z"/><path d="M14 7l3 3"/>'],
  read: ['#7DD3FC', '<path d="M3 5h6a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H3z"/><path d="M21 5h-6a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h7z"/>'],
  park: ['#3DDBB4', '<path d="M12 3l-6 8h3.5L6 16h12l-3.5-5H18z"/><path d="M12 16v5"/>'],
  meal: ['#FB7185', '<path d="M6 3v7a2 2 0 0 0 4 0V3"/><path d="M8 10v11"/><path d="M17 21V3c-2 1-3 3-3 6v4h3"/>'],
  bath: ['#7DD3FC', '<path d="M3 12h18v2a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z"/><path d="M6 12V6a2 2 0 0 1 4 0"/><path d="M7 19l-1 2"/><path d="M17 19l1 2"/>'],
  teeth: ['#3DDBB4', '<path d="M7.5 3C5 3 3.5 5 3.5 8c0 4 2 6 3 13 1.2 0 2-4 3-7h5c1 3 1.8 7 3 7 1-7 3-9 3-13 0-3-1.5-5-4-5-2 0-2.5 1-4.5 1S9.5 3 7.5 3z"/>'],
  bed: ['#A5B4FC', '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'],
  tidy: ['#FBBF24', '<path d="M15 3l-4 9"/><path d="M6 12h9l2 9H4z"/><path d="M9 16v5"/><path d="M13 16v5"/>'],
  screen: ['#FB7185', '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>'],
  music: ['#A5B4FC', '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>'],
  break: ['#3DDBB4', '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2"/><path d="M9.5 2.5h5"/>'],
  car: ['#FB923C', '<path d="M4 16v-4l2-5h12l2 5v4z"/><path d="M4 12h16"/><circle cx="7.5" cy="17" r="1.8"/><circle cx="16.5" cy="17" r="1.8"/>'],
  // For a step the family names themselves ("Something else?").
  star: ['#FFD447', '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'],
};

/** The pictures offered in the picker, in mockup order ('star' is for typed names). */
export const PICTURE_IDS = ['play', 'homework', 'read', 'park', 'meal', 'bath', 'teeth', 'bed', 'tidy', 'screen', 'music', 'break'];

/** The pictures offered for a single timer (mockup "Set a timer"). */
export const TIMER_PICS = ['park', 'read', 'play', 'meal', 'bed', 'car'];

/** A sensible first time for a new step with this picture. */
export const DEFAULT_STEP_MIN = { teeth: 3, break: 5, bath: 15, meal: 20, read: 15, tidy: 10 };

function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** Markup for a picture in its round badge, `size` px across. */
export function picture(id, size = 72) {
  const p = P[id] || P.star;
  const glyph = Math.round(size * 0.58);
  return `<span class="pic" style="width:${size}px;height:${size}px;border-radius:${size / 2}px;background:${rgba(p[0], 0.18)};color:${p[0]}">`
    + `<svg width="${glyph}" height="${glyph}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p[1]}</svg></span>`;
}

/** What a step is called: its typed label, else its picture's name. */
export function stepName(step, t) {
  return step.label || t(`pic.${step.pic}`);
}

/** Ready-made routines (mockup "Routines" → Ready-made). */
export const TEMPLATES = [
  { id: 'tpl-bedtime', nameKey: 'routines.tpl.bedtime', steps: [{ pic: 'bath', ms: 15 * 60_000 }, { pic: 'teeth', ms: 3 * 60_000 }, { pic: 'read', ms: 15 * 60_000 }], repeat: 1, advance: 'ok', chime: true },
  { id: 'tpl-homework', nameKey: 'routines.tpl.homework', steps: [{ pic: 'homework', ms: 25 * 60_000 }, { pic: 'break', ms: 5 * 60_000 }], repeat: 3, advance: 'auto', chime: true },
  { id: 'tpl-game', nameKey: 'routines.tpl.game', steps: [{ pic: 'play', labelKey: 'routines.tpl.round', ms: 2 * 60_000 }, { pic: 'break', ms: 30_000 }], repeat: 5, advance: 'auto', chime: true },
];

/** A template as a plain routine (names filled in from the current language). */
export function fromTemplate(tpl, t) {
  return {
    id: null,
    name: t(tpl.nameKey),
    steps: tpl.steps.map((s) => (s.labelKey ? { pic: s.pic, label: t(s.labelKey), ms: s.ms } : { pic: s.pic, ms: s.ms })),
    repeat: tpl.repeat,
    advance: tpl.advance,
    chime: tpl.chime,
  };
}
