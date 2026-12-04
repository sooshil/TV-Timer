// Fails the lint step if any stylesheet uses CSS that Chromium 63
// (Tizen 5.0, 2019 TVs) does not support. See docs/REWRITE_PLAN.md §3.
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;

const FORBIDDEN = [
  [/(?<![\w-])clamp\(/, 'clamp() needs Chrome 79'],
  [/(?<![\w-])min\(/, 'min() needs Chrome 79'],
  [/(?<![\w-])max\(/, 'max() needs Chrome 79'],
  [/(?<![\w-])inset\s*:/, 'inset needs Chrome 87 — use top/right/bottom/left'],
  [/backdrop-filter/, 'backdrop-filter is unsupported on older Tizen and expensive everywhere'],
  [/conic-gradient/, 'conic-gradient needs Chrome 69 — use SVG'],
  [/:focus-visible/, ':focus-visible needs Chrome 86'],
  [/:(is|where|has)\(/, ':is/:where/:has need Chrome 88+'],
  [/aspect-ratio\s*:/, 'aspect-ratio needs Chrome 88'],
  [/(?<![\w-])(margin|padding)-(inline|block)/, 'logical margin/padding shorthands need Chrome 87'],
];

async function cssFiles(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await cssFiles(p)));
    else if (entry.name.endsWith('.css')) out.push(p);
  }
  return out;
}

const problems = [];
for (const file of await cssFiles(join(ROOT, 'src'))) {
  const text = (await readFile(file, 'utf8')).replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    for (const [re, msg] of FORBIDDEN) {
      if (re.test(line)) problems.push(`${relative(ROOT, file)}:${i + 1}  ${msg}`);
    }
  });
  // Flexbox `gap` needs Chrome 84. Grid gap is fine. Flag gap in any rule
  // block that makes a flex container.
  const blockRe = /\{([^{}]*)\}/g;
  let m;
  while ((m = blockRe.exec(text))) {
    const body = m[1];
    if (/display\s*:\s*(inline-)?flex/.test(body) && /(?<![\w-])(row-|column-)?gap\s*:/.test(body)) {
      const line = text.slice(0, m.index).split('\n').length;
      problems.push(`${relative(ROOT, file)}:${line}  gap on a flex container needs Chrome 84 — use margins`);
    }
  }
}

if (problems.length) {
  console.error('CSS compatibility problems (target: Chrome 63 / Tizen 5.0):');
  for (const p of problems) console.error('  ' + p);
  process.exit(1);
}
console.log('CSS compatibility check passed.');
