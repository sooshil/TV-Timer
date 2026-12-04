// Store screenshots: builds the app, opens it in headless Chrome at
// 1920 x 1080, sets up each scene through the saved session and settings
// (the same way a relaunch restores a running timer), and saves a JPG per
// scene to store/screenshots/. Seller Office wants 1920 x 1080 JPGs under
// 500 KB.
//
//   npm run screenshots
//   CHROME=/path/to/chrome npm run screenshots
//
// No extra packages: Chrome is driven over its DevTools protocol with
// Node's built-in WebSocket, and macOS `sips` converts PNG to JPG.

import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, stat, writeFile, mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const DIST = join(ROOT, 'dist');
const OUT = join(ROOT, 'store/screenshots');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const MIN = 60_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Scenes ----------
// settings: stored settings · session(now): the saved session · keys: remote
// keys pressed after launch · wait: ms before the picture.

const running = (totalMs, leftMs, now) => ({ status: 'running', durationMs: totalMs, totalMs, endAtEpoch: now + leftMs });
const recents = [{ ms: 15 * MIN, tag: { pic: 'park' } }, 5 * MIN, { ms: 25 * MIN, tag: { pic: 'homework' } }, 10 * MIN];
const homework = { id: null, name: 'Homework blocks', steps: [{ pic: 'homework', ms: 25 * MIN }, { pic: 'break', ms: 5 * MIN }], repeat: 3, advance: 'auto', chime: true };
const laps = [98_200, 200_100, 304_200, 416_900, 511_900, 613_800, 712_000];

// Numbered in the order the README shows them; the store uses a few of them.
const SCENES = [
  { name: '01-home', session: () => ({ recents }), wait: 800 },
  { name: '02-set-a-timer', session: () => ({ recents }), keys: ['ok'], wait: 800 },
  { name: '03-ring', settings: { 'display.clock': '12h' }, session: (now) => ({ countdown: running(20 * MIN, 12 * MIN + 34_400, now), tag: { pic: 'park' }, recents }), wait: 1200 },
  { name: '04-pie', settings: { 'progress.style': 'pie' }, session: (now) => ({ countdown: running(10 * MIN, 2 * MIN + 10_400, now), recents }), wait: 1200 },
  { name: '05-blocks', settings: { 'progress.style': 'blocks' }, session: (now) => ({ countdown: running(5 * MIN, 2 * MIN + 40_400, now), recents }), wait: 1200 },
  { name: '06-frame', settings: { 'progress.style': 'frame' }, session: (now) => ({ countdown: running(MIN, 8400, now), recents }), wait: 1200 },
  { name: '07-bar', settings: { 'progress.style': 'bar' }, session: (now) => ({ countdown: running(45 * MIN, 31 * MIN + 8400, now), recents }), wait: 1200 },
  { name: '08-times-up', settings: { 'motion.level': 'full' }, session: (now) => ({ countdown: running(10 * MIN, -2000, now), recents }), wait: 2200 },
  { name: '09-stopwatch', session: (now) => ({ stopwatch: { status: 'running', elapsedMs: 12 * MIN + 34_500, laps, anchorEpoch: now }, recents }), wait: 1200 },
  { name: '10-routines', session: () => ({ recents }), keys: ['right', 'right', 'right', 'ok'], wait: 800 },
  { name: '11-routine-running', session: (now) => ({ routine: { routine: homework, index: 2, waiting: false, cd: running(25 * MIN, 17 * MIN + 42_400, now) }, recents }), wait: 1200 },
  { name: '12-until-setup', settings: { 'display.clock': '12h' }, session: () => ({ recents }), keys: ['right', 'right', 'ok'], wait: 800 },
  { name: '13-until-running', settings: { 'display.clock': '12h' }, session: (now) => ({ countdown: running(60 * MIN, 47 * MIN + 12_400, now), until: true, recents }), wait: 1200 },
  { name: '14-settings', session: () => ({ recents }), keys: ['blue', 'down', 'right'], wait: 800 },
];

const KEYS = {
  left: 37, up: 38, right: 39, down: 40, ok: 13, red: 403, green: 404, yellow: 405, blue: 406,
};

// ---------- Static server for dist/ ----------

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png' };

function serveDist() {
  return new Promise((resolve) => {
    const server = createServer(async (req, res) => {
      const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (path === '/blank') {
        // A real page on the app's origin (a bare 404 becomes Chrome's own error page,
        // on another origin, and the storage seeded there never reaches the app).
        res.writeHead(200, { 'content-type': 'text/html' });
        res.end('<!doctype html><title>blank</title>');
        return;
      }
      try {
        const body = await readFile(join(DIST, path === '/' ? 'index.html' : path));
        res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'text/html' });
        res.end(body);
      } catch {
        res.writeHead(404);
        res.end();
      }
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

// ---------- Chrome over the DevTools protocol ----------

async function launchChrome() {
  const profile = await mkdtemp(join(tmpdir(), 'tvtimer-shots-'));
  const proc = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--window-size=1920,1080', '--hide-scrollbars', '--mute-audio', '--no-first-run',
    '--autoplay-policy=no-user-gesture-required', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = '';
    proc.stderr.on('data', (d) => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) resolve(m[1]);
    });
    proc.on('exit', () => reject(new Error(`Chrome exited early. Is it at ${CHROME}? Set CHROME=…`)));
  });
  const port = new URL(wsUrl).port;
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const page = targets.filter((t) => t.type === 'page')[0];
  return { proc, profile, page: await connect(page.webSocketDebuggerUrl) };
}

function connect(url) {
  return new Promise((resolve) => {
    const ws = new WebSocket(url);
    let id = 0;
    const pending = new Map();
    const waiters = []; // [method, resolve]
    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.method) {
        for (let i = waiters.length - 1; i >= 0; i--) {
          if (waiters[i][0] === msg.method) waiters.splice(i, 1)[0][1](msg.params);
        }
      }
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      }
    };
    const send = (method, params = {}) => new Promise((res, rej) => {
      id += 1;
      pending.set(id, { res, rej });
      ws.send(JSON.stringify({ id, method, params }));
    });
    const once = (method) => new Promise((res) => waiters.push([method, res]));
    ws.onopen = () => resolve({ send, once, close: () => ws.close() });
  });
}

/** Navigate and wait for the new page's load event. */
async function go(page, url) {
  const loaded = page.once('Page.loadEventFired');
  await page.send('Page.navigate', { url });
  await loaded;
}

async function evaluate(page, expression) {
  const r = await page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  return r.result.value;
}

async function press(page, name) {
  const code = KEYS[name];
  for (const type of ['rawKeyDown', 'keyUp']) {
    await page.send('Input.dispatchKeyEvent', { type, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code });
  }
  await sleep(250);
}

// ---------- Main ----------

execFileSync('node', [join(ROOT, 'scripts/build.mjs')], { stdio: 'inherit' });
await mkdir(OUT, { recursive: true });
const server = await serveDist();
const origin = `http://127.0.0.1:${server.address().port}`;
const { proc, profile, page } = await launchChrome();

try {
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  await page.send('Page.enable');
  // Show a late afternoon whenever this runs (wall clocks, Until's "4:30 PM"):
  // pick the fixed-offset zone where it's about 4 PM now. Etc/GMT-N means UTC+N.
  let offset = (16 - new Date().getUTCHours() + 24) % 24;
  if (offset > 14) offset -= 24;
  const zone = offset === 0 ? 'Etc/GMT' : `Etc/GMT${offset > 0 ? '-' : '+'}${Math.abs(offset)}`;
  await page.send('Emulation.setTimezoneOverride', { timezoneId: zone });
  for (const scene of SCENES) {
    // Leave the app first (it saves its session on the way out), then seed storage.
    await go(page, `${origin}/blank`);
    const now = Date.now();
    const session = Object.assign({ countdown: null, stopwatch: null, recents: [] }, scene.session ? scene.session(now) : {});
    await evaluate(page, `localStorage.clear();
      localStorage.setItem('tvtimer.settings', ${JSON.stringify(JSON.stringify({ v: 1, data: scene.settings || {} }))});
      localStorage.setItem('tvtimer.session', ${JSON.stringify(JSON.stringify({ v: 1, data: session }))}); true`);
    await go(page, `${origin}/`);
    await evaluate(page, 'document.fonts.ready.then(() => true)');
    for (const k of scene.keys || []) await press(page, k);
    await sleep(scene.wait);
    const shot = await page.send('Page.captureScreenshot', { format: 'png' });
    const png = join(OUT, `${scene.name}.png`);
    const jpg = join(OUT, `${scene.name}.jpg`);
    await writeFile(png, Buffer.from(shot.data, 'base64'));
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '90', png, '--out', jpg], { stdio: 'ignore' });
    await rm(png);
    const kb = (await stat(jpg)).size / 1024;
    console.log(`  ${scene.name}.jpg  ${kb.toFixed(0)} KB${kb > 500 ? '  <- over the 500 KB store limit' : ''}`);
  }
} finally {
  page.close();
  const exited = new Promise((r) => proc.once('exit', r));
  proc.kill();
  await exited;
  server.close();
  await rm(profile, { recursive: true, force: true }).catch(() => {}); // only a temp profile
}
console.log(`Screenshots written to store/screenshots/`);
