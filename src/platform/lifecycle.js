// App visibility (REWRITE_PLAN §9). On hide: anchor timers to the wall clock,
// save the session, stop the ticker. On show: resync timers and restart it.
//
// On the Phase 0 TV, Home → reopen restarted the app instead of firing these,
// so session restore at launch is the main path; this covers TVs and flows
// (e.g. the multitasking switcher) that do suspend and resume.

export function watchVisibility({ onHide, onShow }, doc = document) {
  function handler() {
    if (doc.visibilityState === 'hidden') {
      if (onHide) onHide();
    } else if (onShow) {
      onShow();
    }
  }
  doc.addEventListener('visibilitychange', handler);
  // pagehide catches the app being closed outright, where visibilitychange may not fire.
  const win = doc.defaultView;
  const pagehide = () => onHide && onHide();
  if (win) win.addEventListener('pagehide', pagehide);
  return () => {
    doc.removeEventListener('visibilitychange', handler);
    if (win) win.removeEventListener('pagehide', pagehide);
  };
}
