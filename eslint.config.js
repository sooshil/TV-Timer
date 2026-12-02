import js from '@eslint/js';
import globals from 'globals';

// Runtime APIs newer than Chromium 63 (Tizen 5.0, 2019 TVs). esbuild lowers
// *syntax* to chrome63, but it does not polyfill APIs, so we forbid these.
const tooNewProperties = [
  ['flat', 'Array#flat needs Chrome 69'],
  ['flatMap', 'Array#flatMap needs Chrome 69'],
  ['at', '.at() needs Chrome 92'],
  ['replaceAll', 'String#replaceAll needs Chrome 85'],
  ['fromEntries', 'Object.fromEntries needs Chrome 73'],
  ['allSettled', 'Promise.allSettled needs Chrome 76'],
  ['any', 'Promise.any needs Chrome 85'],
  ['matchAll', 'String#matchAll needs Chrome 73'],
  ['hasOwn', 'Object.hasOwn needs Chrome 93'],
].map(([property, message]) => ({ property, message: `${message}; target is Chrome 63.` }));

const tooNewGlobals = [
  ['structuredClone', 'Chrome 98'],
  ['ResizeObserver', 'Chrome 64'],
  ['AbortController', 'Chrome 66'],
  ['queueMicrotask', 'Chrome 71'],
  ['globalThis', 'Chrome 71'],
].map(([name, v]) => ({ name, message: `${name} needs ${v}; target is Chrome 63.` }));

export default [
  { ignores: ['dist/', 'node_modules/', 'Debug/', '.buildResult/'] },
  js.configs.recommended,
  {
    files: ['src/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.browser,
        tizen: 'readonly',
        webapis: 'readonly',
        // Injected by esbuild `define` (scripts/build.mjs) and vitest.config.js.
        __APP_VERSION__: 'readonly',
        __DEV__: 'readonly',
      },
    },
    rules: {
      'no-restricted-properties': ['error', ...tooNewProperties],
      'no-restricted-globals': ['error', ...tooNewGlobals],
    },
  },
  {
    // UI tests run in happy-dom (// @vitest-environment happy-dom).
    files: ['test/ui*.test.js'],
    languageOptions: { globals: { ...globals.browser } },
  },
  {
    files: ['scripts/**/*.mjs', 'test/**/*.js', '*.config.js'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: { ...globals.node },
    },
  },
];
