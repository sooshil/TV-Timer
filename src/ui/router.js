// Screen stack and key dispatch. Owns Back behaviour (REWRITE_PLAN §8):
// Back goes up one level; on the last screen it exits the app.
//
// A screen is a factory (ctx, params) → instance:
//   {
//     el,                        // root element (required)
//     onAction(action, info),    // optional: return true if handled
//     focusFirst(),              // optional: where focus starts (else first focusable)
//     onShow(), onHide(),        // optional: became top / covered by another screen
//     destroy(),                 // optional: popped
//   }
// Covered screens stay in the DOM (hidden), so their state and focus survive.
//
// Layers (dialogs) sit above screens and get every action first.

const ARROWS = { up: 'up', down: 'down', left: 'left', right: 'right' };

export function createRouter({ screensEl, layersEl, screens, ctx, focus, onExit }) {
  const stack = []; // { name, screen, lastFocus }
  const layers = []; // { el, onAction, lastFocus }

  function top() {
    return stack[stack.length - 1];
  }

  function enterScope(el, preferred, fallback) {
    focus.setScope(el);
    if (preferred && el.contains(preferred) && preferred.isConnected) focus.focus(preferred);
    else if (fallback) fallback();
    else focus.first();
  }

  function show(entry, restore) {
    entry.screen.el.classList.remove('is-hidden');
    enterScope(entry.screen.el, restore ? entry.lastFocus : null, entry.screen.focusFirst && !restore ? () => entry.screen.focusFirst() : null);
    if (entry.screen.onShow) entry.screen.onShow();
  }

  function hide(entry) {
    entry.lastFocus = document.activeElement;
    entry.screen.el.classList.add('is-hidden');
    if (entry.screen.onHide) entry.screen.onHide();
  }

  function destroy(entry) {
    if (entry.screen.onHide) entry.screen.onHide();
    if (entry.screen.destroy) entry.screen.destroy();
    if (entry.screen.el.parentNode) entry.screen.el.parentNode.removeChild(entry.screen.el);
  }

  function create(name, params) {
    const factory = screens[name];
    if (!factory) throw new Error(`Unknown screen: ${name}`);
    const screen = factory(ctx, params || {});
    screen.el.classList.add('screen');
    screensEl.appendChild(screen.el);
    return { name, screen, lastFocus: null };
  }

  const router = {
    /** Open a screen on top of the current one. */
    push(name, params) {
      if (top()) hide(top());
      const entry = create(name, params);
      stack.push(entry);
      show(entry, false);
    },

    /** Swap the current screen for another (no Back to it). */
    replace(name, params) {
      const old = stack.pop();
      if (old) destroy(old);
      const entry = create(name, params);
      stack.push(entry);
      show(entry, false);
    },

    /** Up one level; exits the app from the last screen. */
    back() {
      if (stack.length <= 1) {
        if (onExit) onExit();
        return;
      }
      destroy(stack.pop());
      show(top(), true);
    },

    get current() {
      return top() ? top().name : null;
    },

    get depth() {
      return stack.length;
    },

    /**
     * Open a layer above everything (dialogs). Returns close(); closing
     * returns focus to where it was.
     */
    openLayer(layer) {
      const entry = { el: layer.el, onAction: layer.onAction, lastFocus: document.activeElement };
      layers.push(entry);
      layersEl.appendChild(layer.el);
      enterScope(layer.el, null, layer.focusFirst || null);
      let open = true;
      return function close() {
        if (!open) return;
        open = false;
        layers.splice(layers.indexOf(entry), 1);
        if (entry.el.parentNode) entry.el.parentNode.removeChild(entry.el);
        const under = layers.length ? layers[layers.length - 1].el : top() ? top().screen.el : null;
        if (under) enterScope(under, entry.lastFocus, null);
      };
    },

    /** Re-measure focus targets after a screen changed its layout. */
    invalidateFocus() {
      focus.invalidate();
    },

    get layerOpen() {
      return layers.length > 0;
    },

    /** Route one decoded key action. */
    dispatch(action, info = {}) {
      const layer = layers[layers.length - 1];
      if (layer) {
        if (layer.onAction && layer.onAction(action, info)) return;
      } else {
        const t = top();
        if (t && t.screen.onAction && t.screen.onAction(action, info)) return;
      }
      if (ARROWS[action]) focus.move(ARROWS[action]);
      else if (action === 'ok') {
        const el = focus.current();
        if (el) el.click();
      } else if (action === 'back' && !layer) router.back();
    },
  };
  return router;
}
