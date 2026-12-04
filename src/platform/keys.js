// Remote keys → semantic actions (REWRITE_PLAN §8). Screens only ever see
// actions like 'up', 'ok', 'back', 'digit:5', 'red'; never key codes.
//
// Codes are Samsung's standard ones (checked on the Phase 0 TV: digits,
// colours, Play/Pause and CH± all arrive as keydown once registered).
// Desktop keyboard equivalents are mapped too, so screens can be built and
// tested in a browser.

import { hasTizen } from './tizen.js';

/** Keys the TV only delivers after tizen.tvinputdevice.registerKey(). */
export const REGISTERED_KEYS = [
  '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
  'ColorF0Red', 'ColorF1Green', 'ColorF2Yellow', 'ColorF3Blue',
  'MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaStop',
  'ChannelUp', 'ChannelDown',
];

const BY_CODE = {
  37: 'left',
  38: 'up',
  39: 'right',
  40: 'down',
  13: 'ok',
  10009: 'back', // TV Return
  415: 'play',
  19: 'pause',
  10252: 'playpause',
  413: 'stop',
  427: 'chup',
  428: 'chdown',
  403: 'red',
  404: 'green',
  405: 'yellow',
  406: 'blue',
  65376: 'ok', // on-screen keyboard: Done
  65385: 'back', // on-screen keyboard: Cancel
  // Desktop keyboard
  8: 'back', // Backspace
  27: 'back', // Escape
  32: 'playpause', // Space
  33: 'chup', // Page Up
  34: 'chdown', // Page Down
};

// Desktop stand-ins for the colour keys: F1–F4.
const BY_KEY = { F1: 'red', F2: 'green', F3: 'yellow', F4: 'blue' };

/**
 * Decode a keydown event to { action, repeat }, or null for keys we don't use.
 * Digits come from the number row, the numpad, and the remote (all 48–57 / 96–105).
 */
export function decode(e) {
  const code = e.keyCode;
  let action;
  if (code >= 48 && code <= 57) action = `digit:${code - 48}`;
  else if (code >= 96 && code <= 105) action = `digit:${code - 96}`;
  else action = BY_CODE[code] || BY_KEY[e.key] || null;
  return action ? { action, repeat: !!e.repeat } : null;
}

/** Register the extra remote keys. Returns the names that failed (empty off-TV). */
export function registerKeys(names = REGISTERED_KEYS) {
  if (!hasTizen() || !tizen.tvinputdevice) return [];
  const failed = [];
  for (const name of names) {
    try {
      tizen.tvinputdevice.registerKey(name);
    } catch {
      failed.push(name);
    }
  }
  return failed;
}

// Keys a focused text field needs for editing: Backspace, Space, ◀ ▶,
// digits. Enter, ▲ ▼ and Return still reach the app.
const TYPING_CODES = [8, 32, 37, 39];

/** True when the key should go to a focused text field, not the app. */
export function isTypingKey(e) {
  const el = e.target;
  if (!el || (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA')) return false;
  const c = e.keyCode;
  return TYPING_CODES.indexOf(c) !== -1 || (c >= 48 && c <= 57) || (c >= 96 && c <= 105);
}

/**
 * Listen for keys. onAction(action, { repeat, event }) is called for every
 * key we know; their default browser behaviour (scrolling, history back) is
 * prevented. Returns a function that stops listening.
 */
export function listenKeys(onAction, target = document) {
  function handler(e) {
    if (isTypingKey(e)) return; // let a text field have it
    const hit = decode(e);
    if (!hit) return;
    e.preventDefault();
    onAction(hit.action, { repeat: hit.repeat, event: e });
  }
  target.addEventListener('keydown', handler);
  return () => target.removeEventListener('keydown', handler);
}
