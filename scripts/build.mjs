// Builds the TV app into dist/, which is exactly what gets packaged into the .wgt.
//
//   node scripts/build.mjs            production build (minified)
//   node scripts/build.mjs --dev      unminified, inline source maps
//   node scripts/build.mjs --spike    launch the platform capability spike instead of the app
//   node scripts/build.mjs --debug    launch the Phase 2 debug screen (sounds, keys, screensaver)
//   node scripts/build.mjs --serve    build, then serve dist/ on http://localhost:8080
//
// After building, every file that config.xml or an HTML page points at is checked
// to exist in dist/ (v1 shipped without alarm.mp3 and icon.png), and bundle sizes
// are compared against the budget in docs/REWRITE_PLAN.md §10.
import * as esbuild from 'esbuild';
import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const SRC = join(ROOT, 'src');
const DIST = join(ROOT, 'dist');
const args = new Set(process.argv.slice(2));
const DEV = args.has('--dev');
const SPIKE = args.has('--spike');
const DEBUG = args.has('--debug');
const START_PAGE = SPIKE ? 'spike.html' : DEBUG ? 'debug.html' : 'index.html';
// Dev-only pages (platform spike, debug screen): built only for --dev, --spike
// and --debug, so the plain production build (what goes to the store) holds
// just the app. Left out of the size budget.
const DEV_PAGES = DEV || SPIKE || DEBUG ? ['spike', 'debug'] : [];
const SERVE = args.has('--serve');
const TARGET = 'chrome63'; // Tizen 5.0 (2019 TVs) — see docs/REWRITE_PLAN.md §3

// Bundled fonts (all OFL): Nunito for the UI and the "Rounded" digits,
// Inter for "Classic", JetBrains Mono for "Digital" (REWRITE_PLAN §7).
const FONTS = [
  ['nunito', 'nunito-latin-700-normal'],
  ['nunito', 'nunito-latin-800-normal'],
  ['nunito', 'nunito-latin-900-normal'],
  ['inter', 'inter-latin-900-normal'],
  ['jetbrains-mono', 'jetbrains-mono-latin-800-normal'],
].map(([pkg, file]) => ({
  from: join(ROOT, `node_modules/@fontsource/${pkg}/files/${file}.woff2`),
  to: `fonts/${file}.woff2`,
}));

const BUDGET = { js: 120 * 1024, css: 40 * 1024, fonts: 150 * 1024, sounds: 400 * 1024 };

async function copy(from, to) {
  await mkdir(dirname(join(DIST, to)), { recursive: true });
  await copyFile(from, join(DIST, to));
}

// Empties dist/ without deleting the folder itself, and leaves dot-entries
// alone. dist/ is the folder you open in the Tizen VS Code extension (and may
// be your shell's cwd); deleting it breaks both. The extension keeps its own
// state in dot-folders (.buildResult, .sign, .vscode, …).
async function cleanDist() {
  await mkdir(DIST, { recursive: true });
  for (const entry of await readdir(DIST)) {
    if (entry.startsWith('.')) continue;
    await rm(join(DIST, entry), { recursive: true, force: true });
  }
}

// Files the build produced (dot-entries belong to the Tizen tooling).
async function listFiles(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await listFiles(p)));
    else out.push(p);
  }
  return out;
}

async function build() {
  await cleanDist();

  const pkg = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8'));

  await esbuild.build({
    entryPoints: Object.assign({ app: join(SRC, 'app.js') }, ...DEV_PAGES.map((p) => ({ [p]: join(SRC, `${p}/${p}.js`) }))),
    bundle: true,
    format: 'iife',
    target: TARGET,
    minify: !DEV,
    sourcemap: DEV ? 'inline' : false,
    legalComments: 'none',
    define: { __APP_VERSION__: JSON.stringify(pkg.version), __DEV__: String(DEV) },
    outdir: DIST,
    logLevel: 'warning',
  });

  await esbuild.build({
    entryPoints: Object.assign({ app: join(SRC, 'styles/app.css') }, ...DEV_PAGES.map((p) => ({ [p]: join(SRC, `${p}/${p}.css`) }))),
    bundle: true,
    target: TARGET,
    minify: !DEV,
    external: ['*.woff2', '*.png', '*.svg'],
    outdir: DIST,
    logLevel: 'warning',
  });

  await copy(join(SRC, 'index.html'), 'index.html');
  for (const page of DEV_PAGES) await copy(join(SRC, `${page}/${page}.html`), `${page}.html`);
  await copy(join(SRC, 'assets/icon.png'), 'icon.png');
  for (const f of await readdir(join(SRC, 'assets/sounds'))) {
    if (f.endsWith('.m4a')) await copy(join(SRC, 'assets/sounds', f), `sounds/${f}`);
  }
  for (const f of FONTS) await copy(f.from, f.to);

  // config.xml: sync the version from package.json; point at the spike if asked.
  let config = await readFile(join(ROOT, 'config.xml'), 'utf8');
  config = config.replace(/(<widget[^>]*\sversion=")[^"]*(")/, `$1${pkg.version}$2`);
  config = config.replace(/<content src="[^"]*"/, `<content src="${START_PAGE}"`);
  await writeFile(join(DIST, 'config.xml'), config);

  const files = (await listFiles(DIST)).map((p) => relative(DIST, p)).sort();
  await writeFile(join(DIST, 'tizen_web_project.yaml'), tizenProjectYaml(pkg, files));

  await verify(config);
  await report();
  console.log(`\nBuilt ${START_PAGE === 'index.html' ? 'app' : START_PAGE.replace('.html', '').toUpperCase()} (${DEV ? 'dev' : 'production'}) → dist/`);
}

function tizenProjectYaml(pkg, files) {
  return [
    '# Generated by scripts/build.mjs — do not edit. Open dist/ as the Tizen project.',
    'project_type: web_app',
    'profile: tv',
    'api_version: "5.0"',
    `build_type: ${DEV ? 'Debug' : 'Release'}`,
    `output_name: ${pkg.name}`,
    'output_path: ""',
    'opt: false',
    'signing_profile: ""',
    'trust_anchor: []',
    'files:',
    ...files.map((f) => `  - ${f}`),
    'excludes:',
    '  - \\.buildResult/.*',
    '  - \\.sign/.*',
    '  - \\.wgt',
    'deps: []',
    '',
  ].join('\n');
}

async function exists(rel) {
  try {
    await stat(join(DIST, rel));
    return true;
  } catch {
    return false;
  }
}

async function verify(config) {
  const missing = [];
  const refs = [];
  for (const m of config.matchAll(/<(?:content|icon)\s+src="([^"]+)"/g)) refs.push(['config.xml', m[1]]);
  for (const page of ['index.html'].concat(DEV_PAGES.map((p) => `${p}.html`))) {
    const html = await readFile(join(DIST, page), 'utf8');
    for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      if (/^(https?:|data:|#|\$WEBAPIS)/.test(m[1])) continue;
      refs.push([page, m[1]]);
    }
  }
  const css = await readFile(join(DIST, 'app.css'), 'utf8');
  for (const m of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) {
    if (!/^data:/.test(m[1])) refs.push(['app.css', m[1]]);
  }
  for (const [from, ref] of refs) if (!(await exists(ref))) missing.push(`${from} → ${ref}`);
  if (missing.length) {
    console.error('Missing files referenced by the package:\n  ' + missing.join('\n  '));
    process.exit(1);
  }
}

async function report() {
  const totals = { js: 0, css: 0, fonts: 0, sounds: 0 };
  for (const p of await listFiles(DIST)) {
    const rel = relative(DIST, p);
    const size = (await stat(p)).size;
    if (DEV_PAGES.some((p) => rel === `${p}.js` || rel === `${p}.css`)) continue; // dev-only pages
    const ext = extname(rel);
    if (ext === '.js') totals.js += size;
    else if (ext === '.css') totals.css += size;
    else if (ext === '.woff2') totals.fonts += size;
    else if (['.mp3', '.ogg', '.wav', '.m4a'].includes(ext)) totals.sounds += size;
  }
  const kb = (n) => (n / 1024).toFixed(1).padStart(6) + ' KB';
  console.log('\nSize budget (app only):');
  let over = false;
  for (const k of Object.keys(BUDGET)) {
    const bad = totals[k] > BUDGET[k];
    over ||= bad;
    console.log(`  ${k.padEnd(7)}${kb(totals[k])}  / ${kb(BUDGET[k]).trim()}${bad ? '  ← OVER BUDGET' : ''}`);
  }
  if (over && !DEV) {
    console.error('\nBuild is over the size budget.');
    process.exit(1);
  }
}

function serve(port = 8080) {
  const types = {
    '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
    '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.xml': 'text/xml',
  };
  createServer(async (req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const rel = url === '/' ? 'index.html' : url.slice(1);
    const file = join(DIST, rel);
    if (relative(DIST, file).startsWith('..')) return res.writeHead(403).end();
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404).end('Not found');
    }
  }).listen(port, () => console.log(`Serving dist/ on http://localhost:${port}  (spike: /spike.html, debug: /debug.html)`));
}

await build();
if (SERVE) serve();
