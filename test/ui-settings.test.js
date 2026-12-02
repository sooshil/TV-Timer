// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '../src/services/i18n.js';
import { createSettings, DEFAULT_PRESETS, MAX_PRESETS } from '../src/services/settings.js';
import { createStorage } from '../src/services/storage.js';
import { stylePreview } from '../src/ui/components/style-previews.js';
import { createFocus } from '../src/ui/focus.js';
import { createRouter } from '../src/ui/router.js';
import { homeScreen, soonScreen } from '../src/ui/screens/home.js';
import { aboutScreen, nextNewPreset, presetsScreen, STEPS, stepPreset } from '../src/ui/screens/presets.js';
import { presetsSummary } from '../src/ui/screens/settings-model.js';
import { settingsScreen } from '../src/ui/screens/settings.js';
import { applyLook } from '../src/ui/stage.js';

const t = createI18n('en').t;

function makeApp(presets) {
  document.body.innerHTML = '<div id="stage"><div id="screens"></div><div id="layers"></div></div>';
  const settings = createSettings(createStorage(undefined));
  if (presets) settings.set('timer.presets', presets);
  const ctx = {
    t,
    settings,
    audio: { play: vi.fn(), cue: vi.fn(), setVolume: vi.fn() },
    session: { recents: [] },
    version: '2.0.0',
    toast: { show: vi.fn() },
  };
  const router = createRouter({
    screensEl: document.getElementById('screens'),
    layersEl: document.getElementById('layers'),
    screens: { home: homeScreen, settings: settingsScreen, soon: soonScreen, presets: presetsScreen, about: aboutScreen },
    ctx,
    focus: createFocus(),
    onExit: vi.fn(),
  });
  ctx.router = router;
  return { ctx, router, settings };
}

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const active = () => document.activeElement;
const presetTexts = () => $$('.row--preset .row__val').map((e) => e.textContent);

afterEach(() => {
  document.body.innerHTML = '';
});

describe('progress style cards', () => {
  it('◀▶ pick a card, mark it, and explain it', () => {
    const { router, settings } = makeApp();
    router.push('settings');
    router.dispatch('down'); // Progress
    router.dispatch('right');
    expect(active().classList.contains('row--cards')).toBe(true);
    expect($('.card.is-on').getAttribute('data-value')).toBe('ring');
    router.dispatch('right');
    expect(settings.get('progress.style')).toBe('pie');
    expect($('.card.is-on').getAttribute('data-value')).toBe('pie');
    expect($('.cards__note').textContent).toContain('Coming soon');
    router.dispatch('right');
    expect($('.cards__note').textContent).toMatch(/^Bar:/);
  });

  it('every style has a picture and a note', () => {
    for (const id of ['ring', 'pie', 'bar', 'frame', 'blocks', 'none']) {
      expect(stylePreview(id)).toContain('<svg');
      expect(t(`set.progress.style.${id}.note`)).not.toContain('set.');
    }
    expect(stylePreview('nope')).toContain('></svg>');
  });
});

describe('look', () => {
  it('accent and font become <html> attributes', () => {
    const settings = createSettings(createStorage(undefined));
    settings.set('display.accent', 'violet');
    settings.set('display.font', 'digital');
    applyLook(settings);
    expect(document.documentElement.getAttribute('data-accent')).toBe('violet');
    expect(document.documentElement.getAttribute('data-font')).toBe('digital');
  });
});

describe('quick picks editor', () => {
  it('steps skip values already in the list; new ones are the smallest free step', () => {
    expect(stepPreset([1, 2, 5], 1, 1)).toBe(3);
    expect(stepPreset([1, 2, 5], 2, -1)).toBeUndefined();
    expect(stepPreset([480], 480, 1)).toBeUndefined();
    expect(nextNewPreset([1, 2, 3])).toBe(4);
    expect(nextNewPreset(STEPS)).toBeUndefined();
    expect(presetsSummary([1, 2, 5])).toBe('1, 2, 5 min');
    expect(presetsSummary(DEFAULT_PRESETS)).toBe('1, 2, 5, 10, 15 … 90 min');
  });

  it('opens from Settings, and the row summary updates on return', () => {
    const { router } = makeApp();
    router.push('settings');
    for (let i = 0; i < 4; i++) router.dispatch('down'); // Timer
    router.dispatch('right');
    router.dispatch('down');
    router.dispatch('down');
    expect(active().textContent).toContain('1, 2, 5, 10, 15 … 90 min');
    router.dispatch('ok');
    expect(router.current).toBe('presets');
    router.dispatch('right'); // 1 → 3
    router.dispatch('back');
    expect(router.current).toBe('settings');
    expect($$('.pane .row')[2].textContent).toContain('2, 3, 5, 10, 15 … 90 min');
  });

  it('◀▶ change a value, keep the list sorted and focus following it', () => {
    const { router, settings } = makeApp([5, 10]);
    router.push('presets');
    expect(presetTexts()).toEqual(['5 min', '10 min']);
    router.dispatch('right'); // 5 → 6
    expect(settings.get('timer.presets')).toEqual([6, 10]);
    for (let i = 0; i < 6; i++) router.dispatch('right'); // 7, 8, 9, (10 taken) 12, 15, 20
    expect(settings.get('timer.presets')).toEqual([10, 20]);
    expect(active().textContent).toContain('20 min');
    router.dispatch('up');
    expect(active().textContent).toContain('10 min');
    router.dispatch('left');
    router.dispatch('up'); // top: stays
    expect(settings.get('timer.presets')).toEqual([9, 20]);
    router.dispatch('digit:1'); // unhandled on a row
  });

  it('OK removes after asking; the last one stays', async () => {
    const { router, settings, ctx } = makeApp([5, 10]);
    router.push('presets');
    router.dispatch('ok');
    expect($('.dialog__title').textContent).toBe('Remove 5 min?');
    router.dispatch('back'); // cancel
    await Promise.resolve();
    expect(settings.get('timer.presets')).toEqual([5, 10]);
    router.dispatch('ok');
    $('.dialog__btn--danger').click();
    await Promise.resolve();
    expect(settings.get('timer.presets')).toEqual([10]);
    expect(ctx.toast.show).toHaveBeenCalledWith('Removed 5 min');
    router.dispatch('ok');
    await Promise.resolve();
    expect(ctx.toast.show).toHaveBeenCalledWith('Keep at least one quick pick');
  });

  it('Add and Restore, and moving between the list and the buttons', () => {
    const { router, settings, ctx } = makeApp([5]);
    router.push('presets');
    router.dispatch('down'); // past the last row: Add
    expect(active().textContent).toBe('Add a quick pick');
    router.dispatch('ok');
    expect(settings.get('timer.presets')).toEqual([1, 5]);
    expect(active().textContent).toContain('1 min'); // focus on the new one
    router.dispatch('down');
    router.dispatch('down');
    router.dispatch('down'); // Add → Restore
    expect(active().textContent).toBe('Restore the defaults');
    router.dispatch('down'); // bottom: stays
    router.dispatch('ok');
    expect(settings.get('timer.presets')).toEqual(DEFAULT_PRESETS);
    expect(ctx.toast.show).toHaveBeenCalledWith('Quick picks restored');
    expect(active().textContent).toBe('Add a quick pick');
    router.dispatch('up'); // Add → last row
    expect(active().textContent).toContain('1½ hours');
    router.dispatch('down');
    router.dispatch('left'); // from the buttons back to the list
    expect(active().textContent).toContain('1 min');
  });

  it('Add stops at 12; the full list skips the disabled button', () => {
    const full = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15];
    const { router, settings, ctx } = makeApp(full);
    router.push('presets');
    expect($('.presets__btn').disabled).toBe(true);
    $$('.row--preset')[11].focus();
    router.dispatch('down');
    expect(active().textContent).toBe('Restore the defaults');
    router.dispatch('up');
    expect(active().textContent).toContain('15 min');
    $('.presets__btn').dispatchEvent(new Event('click')); // reaches the handler even when disabled
    expect(settings.get('timer.presets').length).toBe(MAX_PRESETS);
    expect(ctx.toast.show).toHaveBeenCalledWith('That’s the most quick picks there can be');
  });
});
