// The UI is designed at 1920×1080. On the TV the window is exactly that
// (Phase 0: 1920×1080 @1x), so the scale is 1. In a desktop browser the stage
// is scaled to fit, so screens can be checked at any window size.

export const STAGE_W = 1920;
export const STAGE_H = 1080;

export function fitScale(w, h) {
  return Math.min(w / STAGE_W, h / STAGE_H);
}

export function fitStage(stage, win = window) {
  function apply() {
    const s = fitScale(win.innerWidth, win.innerHeight);
    stage.style.transform = s === 1 ? '' : `scale(${s})`;
  }
  apply();
  win.addEventListener('resize', apply);
  return apply;
}

/** Mirror settings onto <html> attributes that the CSS keys off. */
export function applyLook(settings, root = document.documentElement) {
  root.setAttribute('data-theme', settings.get('display.theme'));
  root.setAttribute('data-motion', settings.get('motion.level'));
  root.setAttribute('data-font', settings.get('display.font'));
  root.setAttribute('data-accent', settings.get('display.accent'));
}
