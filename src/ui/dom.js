// Tiny DOM helpers. No framework: screens build their DOM once and update
// the few text nodes / classes that change.
//
//   h('button', { class: 'tile focusable', on: { click: go }, data: { id: 'timer' } },
//     h('span', { class: 'tile__title' }, 'Timer'))

const SVG_NS = 'http://www.w3.org/2000/svg';

function append(el, child) {
  if (child === null || child === undefined || child === false) return;
  if (Array.isArray(child)) {
    child.forEach((c) => append(el, c));
    return;
  }
  el.appendChild(typeof child === 'object' ? child : document.createTextNode(String(child)));
}

function applyProps(el, props) {
  if (!props) return;
  for (const key of Object.keys(props)) {
    const value = props[key];
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') el.setAttribute('class', value);
    else if (key === 'on') for (const ev of Object.keys(value)) el.addEventListener(ev, value[ev]);
    else if (key === 'data') for (const d of Object.keys(value)) el.setAttribute(`data-${d}`, value[d]);
    else if (key === 'html') el.innerHTML = value; // trusted, static markup only (icons)
    else el.setAttribute(key, value === true ? '' : value);
  }
}

/** Create an HTML element. */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  applyProps(el, props);
  append(el, children);
  return el;
}

/** Create an SVG element. */
export function svg(tag, props, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  applyProps(el, props);
  append(el, children);
  return el;
}

/** Set text only when it changed (avoids needless layout on the TV). */
export function setText(el, text) {
  const s = String(text);
  if (el.textContent !== s) el.textContent = s;
}

/**
 * Set a time like "1:05:00" with each colon in its own `.colon` span, so CSS
 * can lift it: fonts draw ':' for lowercase text, which at clock sizes sits
 * visibly below the middle of the digits.
 */
export function setDigits(el, text) {
  const s = String(text);
  if (el.textContent === s) return;
  clear(el);
  s.split(':').forEach((part, i) => {
    if (i) el.appendChild(h('span', { class: 'colon' }, ':'));
    if (part) el.appendChild(document.createTextNode(part));
  });
}

/** Add or remove a class. */
export function toggleClass(el, name, on) {
  if (on) el.classList.add(name);
  else el.classList.remove(name);
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
}
