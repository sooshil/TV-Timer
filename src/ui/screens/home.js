// Home (mockup "Home"): five big mode tiles, a Recent row, key hints.
// Arrow keys move between tiles with spatial focus; colour keys are shortcuts.

import { formatCountdown } from '../../core/format.js';
import { recentMs, recentTag } from '../../core/recents.js';
import { h } from '../dom.js';
import { icon } from '../icons.js';
import { picture, stepName } from '../pictures.js';
import { createHeader, createHints } from './header.js';

const TILES = ['timer', 'stopwatch', 'until', 'routines', 'settings'];

export function homeScreen(ctx) {
  const { t, router } = ctx;
  const header = createHeader(ctx, { title: t('app.name'), logo: true });

  const open = (id) => {
    if (id === 'settings' || id === 'timer' || id === 'stopwatch' || id === 'routines' || id === 'until') router.push(id);
    else router.push('soon', { title: t(`home.${id}`) });
  };
  /** Run a recent entry again, picture and all. */
  const run = (entry) => {
    const tag = recentTag(entry);
    router.push('run', tag ? { durationMs: recentMs(entry), tag } : { durationMs: recentMs(entry) });
  };

  function chip(entry) {
    const tag = recentTag(entry);
    const time = formatCountdown(recentMs(entry));
    if (!tag) return h('button', { class: 'chip focusable digits', on: { click: () => run(entry) } }, time);
    return h('button', { class: 'chip chip--tag focusable', on: { click: () => run(entry) } },
      h('span', { class: 'chip__pic', html: picture(tag.pic, 72) }),
      h('span', { class: 'chip__text' },
        h('span', { class: 'chip__time digits' }, time),
        h('span', { class: 'chip__name' }, stepName(tag, t))));
  }

  const tiles = TILES.map((id, i) =>
    h('button', { class: `tile focusable${i === 0 ? ' tile--primary' : ''}`, data: { id }, on: { click: () => open(id) } },
      h('span', { class: 'tile__icon', html: icon(id, 60) }),
      h('span', { class: 'tile__text' },
        h('span', { class: 'tile__title' }, t(`home.${id}`)),
        h('span', { class: 'tile__sub' }, t(`home.${id}.sub`)))));

  // Recent timers start in one press. Rebuilt each time Home shows, since a
  // timer run from here adds to the list.
  const recentBox = h('div', { class: 'recent-box' });
  let shownRecents = null;
  function renderRecents() {
    const recents = ctx.session.recents;
    if (shownRecents === recents) return;
    shownRecents = recents;
    const focusedIndex = Array.prototype.indexOf.call(recentBox.querySelectorAll('.chip'), document.activeElement);
    while (recentBox.firstChild) recentBox.removeChild(recentBox.firstChild);
    recentBox.appendChild(recents.length
      ? h('div', { class: 'recent' }, recents.map(chip))
      : h('p', { class: 'recent__empty' }, t('home.recentEmpty')));
    if (focusedIndex !== -1) {
      const chips = recentBox.querySelectorAll('.chip');
      if (chips.length) chips[0].focus();
    }
  }
  renderRecents();

  const el = h('div', { class: 'home' },
    header.el,
    h('h1', { class: 'home__title' }, t('home.title')),
    h('div', { class: 'tiles' }, tiles),
    h('h2', { class: 'home__subtitle' }, t('home.recent')),
    recentBox,
    createHints([
      ['OK', t('hint.select')],
      [t('common.back').toUpperCase(), t('hint.exit')],
      ['dot:green', t('hint.quickTimer')],
      ['dot:red', t('hint.stopwatch')],
      ['dot:blue', t('hint.settings')],
    ]));

  return {
    el,
    focusFirst: () => tiles[0].focus(),
    onShow() {
      renderRecents();
      ctx.router.invalidateFocus();
      header.start();
    },
    onHide: header.stop,
    onAction(action) {
      if (action === 'green') open('timer');
      else if (action === 'red') open('stopwatch');
      else if (action === 'blue') open('settings');
      else if (action === 'yellow') {
        if (ctx.session.recents.length) run(ctx.session.recents[0]);
        else ctx.toast.show(t('home.noRecent'));
      } else return false;
      return true;
    },
  };
}

/** Stand-in for screens that arrive in later phases. Back returns. */
export function soonScreen(ctx, params) {
  const { t } = ctx;
  const header = createHeader(ctx, { title: params.title, big: true });
  const el = h('div', { class: 'soon' },
    header.el,
    h('div', { class: 'soon__body' }, h('p', null, t('soon.body'))),
    createHints([[t('common.back').toUpperCase(), t('hint.back')]]));
  return { el, onShow: header.start, onHide: header.stop };
}
