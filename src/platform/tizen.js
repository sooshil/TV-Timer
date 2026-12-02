// Feature detection and app exit. platform/ is the only place that touches
// Tizen or Samsung APIs; everything degrades to a no-op in a desktop browser.

export function hasTizen() {
  return typeof tizen !== 'undefined' && !!tizen;
}

export function hasWebapis() {
  return typeof webapis !== 'undefined' && !!webapis;
}

/** Close the app (Back on Home). Falls back to window.close() off-TV. */
export function exitApp() {
  try {
    if (hasTizen() && tizen.application) {
      tizen.application.getCurrentApplication().exit();
      return;
    }
  } catch (err) {
    if (__DEV__) console.warn('tizen exit failed', err);
  }
  window.close();
}
