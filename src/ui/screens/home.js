// Home (mockup "Home"): five big mode tiles, a Recent row, key hints.
// Arrow keys move between tiles with spatial focus; colour keys are shortcuts.

import { formatCountdown } from '../../core/format.js';
import { h } from '../dom.js';
import { icon } from '../icons.js';
import { createHeader, createHints } from './header.js';

const TILES = ['timer', 'stopwatch', 'until', 'routines', 'settings'];

export function homeScreen(ctx) {
  const { t, router } = ctx;
  const header = createHeader(ctx, { title: t('app.name'), logo: true });

  const open = (id) => router.push(id === 'settings' ? 'settings' : 'soon', { title: t(`home.${id}`) });

  const tiles = TILES.map((id, i) =>
    h('button', { class: `tile focusable${i === 0 ? ' tile--primary' : ''}`, data: { id }, on: { click: () => open(id) } },
      h('span', { class: 'tile__icon', html: icon(id, 60) }),
      h('span', { class: 'tile__text' },
        h('span', { class: 'tile__title' }, t(`home.${id}`)),
        h('span', { class: 'tile__sub' }, t(`home.${id}.sub`)))));

  const recents = ctx.recents || [];
  const recentRow = recents.length
    ? h('div', { class: 'recent' }, recents.map((ms) =>
      h('button', { class: 'chip focusable digits', on: { click: () => open('timer') } }, formatCountdown(ms))))
    : h('p', { class: 'recent__empty' }, t('home.recentEmpty'));

  const el = h('div', { class: 'home' },
    header.el,
    h('h1', { class: 'home__title' }, t('home.title')),
    h('div', { class: 'tiles' }, tiles),
    h('h2', { class: 'home__subtitle' }, t('home.recent')),
    recentRow,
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
    onShow: header.start,
    onHide: header.stop,
    onAction(action) {
      if (action === 'green') open('timer');
      else if (action === 'red') open('stopwatch');
      else if (action === 'blue') open('settings');
      else if (action === 'yellow') {
        if (recents.length) open('timer');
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
