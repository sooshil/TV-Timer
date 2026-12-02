import { afterEach, describe, expect, it, vi } from 'vitest';
import { decode, listenKeys, registerKeys, REGISTERED_KEYS } from '../src/platform/keys.js';
import { watchVisibility } from '../src/platform/lifecycle.js';
import { createScreensaver } from '../src/platform/screensaver.js';
import { exitApp, hasTizen, hasWebapis } from '../src/platform/tizen.js';

afterEach(() => vi.unstubAllGlobals());

// Minimal EventTarget-like object.
function target() {
  const handlers = {};
  return {
    handlers,
    addEventListener: (type, fn) => {
      (handlers[type] = handlers[type] || []).push(fn);
    },
    removeEventListener: (type, fn) => {
      handlers[type] = (handlers[type] || []).filter((h) => h !== fn);
    },
    fire(type, e = {}) {
      (handlers[type] || []).slice().forEach((h) => h(e));
    },
  };
}

describe('decode', () => {
  const key = (keyCode, extra) => decode(Object.assign({ keyCode }, extra));

  it('maps the remote', () => {
    expect(key(37)).toEqual({ action: 'left', repeat: false });
    expect(key(38).action).toBe('up');
    expect(key(39).action).toBe('right');
    expect(key(40).action).toBe('down');
    expect(key(13).action).toBe('ok');
    expect(key(10009).action).toBe('back');
    expect(key(10252).action).toBe('playpause');
    expect(key(415).action).toBe('play');
    expect(key(19).action).toBe('pause');
    expect(key(413).action).toBe('stop');
    expect(key(427).action).toBe('chup');
    expect(key(428).action).toBe('chdown');
    expect([403, 404, 405, 406].map((c) => key(c).action)).toEqual(['red', 'green', 'yellow', 'blue']);
  });

  it('maps digits from the remote, number row and numpad', () => {
    expect(key(48).action).toBe('digit:0');
    expect(key(57).action).toBe('digit:9');
    expect(key(96).action).toBe('digit:0');
    expect(key(105).action).toBe('digit:9');
  });

  it('maps desktop stand-ins', () => {
    expect(key(8).action).toBe('back');
    expect(key(27).action).toBe('back');
    expect(key(32).action).toBe('playpause');
    expect(key(33).action).toBe('chup');
    expect(key(34).action).toBe('chdown');
    expect(key(112, { key: 'F1' }).action).toBe('red');
    expect(key(115, { key: 'F4' }).action).toBe('blue');
  });

  it('flags auto-repeat and ignores unknown keys', () => {
    expect(key(38, { repeat: true })).toEqual({ action: 'up', repeat: true });
    expect(key(65, { key: 'a' })).toBeNull();
  });
});

describe('listenKeys', () => {
  it('reports actions, prevents their default, and detaches', () => {
    const t = target();
    const seen = [];
    const stop = listenKeys((a, info) => seen.push([a, info.repeat]), t);
    const ev = { keyCode: 13, preventDefault: vi.fn() };
    t.fire('keydown', ev);
    const unknown = { keyCode: 65, key: 'a', preventDefault: vi.fn() };
    t.fire('keydown', unknown);
    expect(seen).toEqual([['ok', false]]);
    expect(ev.preventDefault).toHaveBeenCalled();
    expect(unknown.preventDefault).not.toHaveBeenCalled();
    stop();
    t.fire('keydown', ev);
    expect(seen.length).toBe(1);
  });
});

describe('registerKeys', () => {
  it('does nothing off-TV', () => {
    expect(hasTizen()).toBe(false);
    expect(registerKeys()).toEqual([]);
  });

  it('registers every key and reports failures', () => {
    const registerKey = vi.fn((name) => {
      if (name === 'ColorF0Red') throw new Error('not supported');
    });
    vi.stubGlobal('tizen', { tvinputdevice: { registerKey } });
    expect(registerKeys()).toEqual(['ColorF0Red']);
    expect(registerKey).toHaveBeenCalledTimes(REGISTERED_KEYS.length);
  });

  it('skips registration when tvinputdevice is missing', () => {
    vi.stubGlobal('tizen', {});
    expect(registerKeys()).toEqual([]);
  });
});

describe('exitApp', () => {
  it('exits through tizen.application on a TV', () => {
    const exit = vi.fn();
    vi.stubGlobal('tizen', { application: { getCurrentApplication: () => ({ exit }) } });
    exitApp();
    expect(exit).toHaveBeenCalled();
  });

  it('falls back to window.close off-TV or when tizen throws', () => {
    const close = vi.fn();
    vi.stubGlobal('window', { close });
    exitApp();
    vi.stubGlobal('tizen', {
      application: {
        getCurrentApplication: () => {
          throw new Error('boom');
        },
      },
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    exitApp();
    expect(close).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });
});

describe('watchVisibility', () => {
  it('calls onHide / onShow and detaches', () => {
    const win = target();
    const doc = Object.assign(target(), { visibilityState: 'visible', defaultView: win });
    const log = [];
    const stop = watchVisibility({ onHide: () => log.push('hide'), onShow: () => log.push('show') }, doc);
    doc.visibilityState = 'hidden';
    doc.fire('visibilitychange');
    doc.visibilityState = 'visible';
    doc.fire('visibilitychange');
    win.fire('pagehide');
    stop();
    doc.fire('visibilitychange');
    win.fire('pagehide');
    expect(log).toEqual(['hide', 'show', 'hide']);
  });

  it('tolerates missing callbacks and a document without a window', () => {
    const doc = Object.assign(target(), { visibilityState: 'hidden', defaultView: null });
    const stop = watchVisibility({}, doc);
    expect(() => doc.fire('visibilitychange')).not.toThrow();
    doc.visibilityState = 'visible';
    expect(() => doc.fire('visibilitychange')).not.toThrow();
    stop();
    const win = target();
    const doc2 = Object.assign(target(), { visibilityState: 'visible', defaultView: win });
    watchVisibility({}, doc2);
    expect(() => win.fire('pagehide')).not.toThrow();
  });
});

describe('screensaver', () => {
  function fakeApi(mode = 'ok') {
    const calls = [];
    return {
      calls,
      AppCommonScreenSaverState: { SCREEN_SAVER_OFF: 0, SCREEN_SAVER_ON: 1 },
      setScreenSaver(state, ok, fail) {
        calls.push(state);
        if (mode === 'throw') throw new Error('no privilege');
        if (mode === 'fail') fail({ message: 'denied' });
        else if (mode === 'fail-silent') fail();
        else ok();
      },
    };
  }

  it('turns the screensaver off while awake and on again, only on changes', () => {
    const api = fakeApi();
    const s = createScreensaver(api);
    expect(s.available).toBe(true);
    expect(s.status).toBe('not called yet');
    s.keepAwake(true);
    s.keepAwake(true);
    expect(s.awake).toBe(true);
    expect(s.status).toBe('screensaver off');
    s.keepAwake(false);
    expect(s.status).toBe('screensaver on');
    expect(api.calls).toEqual([0, 1]);
  });

  it('reports errors from the callback or a throw', () => {
    const a = createScreensaver(fakeApi('fail'));
    a.keepAwake(true);
    expect(a.status).toBe('error: denied');
    const b = createScreensaver(fakeApi('fail-silent'));
    b.keepAwake(true);
    expect(b.status).toBe('error: unknown');
    const c = createScreensaver(fakeApi('throw'));
    c.keepAwake(true);
    expect(c.status).toBe('error: no privilege');
  });

  it('is a no-op without the API', () => {
    expect(hasWebapis()).toBe(false);
    const s = createScreensaver();
    s.keepAwake(true);
    expect(s.available).toBe(false);
    expect(s.status).toBe('unavailable');
    expect(s.awake).toBe(true); // the wish is still tracked
  });

  it('uses webapis.appcommon on a TV', () => {
    const api = fakeApi();
    vi.stubGlobal('webapis', { appcommon: api });
    createScreensaver().keepAwake(true);
    expect(api.calls).toEqual([0]);
  });

  it('handles a throw without a message', () => {
    const api = fakeApi();
    api.setScreenSaver = () => {
      throw 'plain string';
    };
    const s = createScreensaver(api);
    s.keepAwake(true);
    expect(s.status).toBe('error: plain string');
  });
});
