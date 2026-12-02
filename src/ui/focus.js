// Spatial navigation (REWRITE_PLAN §3 ui/focus.js). Arrow keys move focus to
// the nearest focusable element in that direction, inside the current scope
// (the top screen, or an open dialog).
//
// Element rects are measured once per scope and cached; call invalidate()
// after a layout change. That keeps key presses cheap on the TV: no layout
// reads on every press.

const SELECTOR = '.focusable:not([disabled])';

function center(r) {
  return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 };
}

/**
 * Pick the best rect in a direction. Pure, so it's unit-tested directly.
 * Candidates must lie in that direction (by center). Score = gap along the
 * direction + 2 × misalignment across it, where overlapping ranges count as
 * aligned. Returns the index of the winner, or -1.
 */
export function pickNext(from, rects, dir) {
  const fc = center(from);
  const horizontal = dir === 'left' || dir === 'right';
  let best = -1;
  let bestScore = Infinity;
  rects.forEach((r, i) => {
    const c = center(r);
    let gap;
    if (dir === 'right') gap = c.x > fc.x + 1 ? r.left - from.right : NaN;
    else if (dir === 'left') gap = c.x < fc.x - 1 ? from.left - r.right : NaN;
    else if (dir === 'down') gap = c.y > fc.y + 1 ? r.top - from.bottom : NaN;
    else gap = c.y < fc.y - 1 ? from.top - r.bottom : NaN;
    if (gap !== gap) return; // NaN: wrong side
    gap = Math.max(0, gap);
    let across;
    if (horizontal) across = r.bottom < from.top ? from.top - r.bottom : r.top > from.bottom ? r.top - from.bottom : 0;
    else across = r.right < from.left ? from.left - r.right : r.left > from.right ? r.left - from.right : 0;
    const score = gap + 2 * across;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

export function createFocus() {
  let scope = null;
  let cache = null; // [{ el, rect }]

  function measure() {
    if (cache) return cache;
    cache = [];
    if (!scope) return cache;
    const els = scope.querySelectorAll(SELECTOR);
    for (let i = 0; i < els.length; i++) {
      const r = els[i].getBoundingClientRect();
      if (r.width > 0 && r.height > 0) cache.push({ el: els[i], rect: r });
    }
    return cache;
  }

  function current() {
    const a = document.activeElement;
    return a && scope && scope.contains(a) && a.matches(SELECTOR) ? a : null;
  }

  function focusEl(el) {
    if (!el) return false;
    el.focus();
    return true;
  }

  return {
    /** Restrict navigation to this element's subtree. */
    setScope(el) {
      scope = el;
      cache = null;
    },
    get scope() {
      return scope;
    },
    /** Forget measured rects (after showing/hiding or moving elements). */
    invalidate() {
      cache = null;
    },
    current,
    focus: focusEl,
    /** Focus the first focusable element in scope. */
    first() {
      return focusEl(scope && scope.querySelector(SELECTOR));
    },
    /** Move focus; returns false when there's nothing that way. */
    move(dir) {
      const items = measure();
      const from = current();
      if (!from) return focusEl(items.length ? items[0].el : null);
      const mine = items.filter((it) => it.el !== from);
      const fromItem = items.filter((it) => it.el === from)[0];
      const fromRect = fromItem ? fromItem.rect : from.getBoundingClientRect();
      const i = pickNext(fromRect, mine.map((it) => it.rect), dir);
      return i === -1 ? false : focusEl(mine[i].el);
    },
  };
}
