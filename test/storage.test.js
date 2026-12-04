import { describe, expect, it, vi } from 'vitest';
import { createStorage } from '../src/services/storage.js';

function mapBackend() {
  const m = new Map();
  return {
    m,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}

describe('storage', () => {
  it('writes namespaced, versioned JSON and reads it back', () => {
    const b = mapBackend();
    const s = createStorage(b);
    expect(s.write('settings', 1, { a: 1 })).toBe(true);
    expect(JSON.parse(b.m.get('tvtimer.settings'))).toEqual({ v: 1, data: { a: 1 } });
    expect(s.read('settings', 1)).toEqual({ a: 1 });
    expect(s.persistent).toBe(true);
  });

  it('returns undefined for absent, corrupt or malformed data', () => {
    const b = mapBackend();
    const s = createStorage(b);
    expect(s.read('nope', 1)).toBeUndefined();
    b.m.set('tvtimer.bad', '{not json');
    expect(s.read('bad', 1)).toBeUndefined();
    b.m.set('tvtimer.shape', JSON.stringify({ hello: 1 }));
    expect(s.read('shape', 1)).toBeUndefined();
  });

  it('ignores data written by a newer app version', () => {
    const s = createStorage(mapBackend());
    s.write('k', 3, { x: 1 });
    expect(s.read('k', 2)).toBeUndefined();
  });

  it('migrates old data step by step and writes the upgrade back', () => {
    const b = mapBackend();
    const s = createStorage(b);
    s.write('k', 1, { n: 1 });
    const migrations = { 2: (d) => ({ n: d.n + 1 }), 3: (d) => ({ n: d.n * 10 }) };
    expect(s.read('k', 3, migrations)).toEqual({ n: 20 });
    expect(JSON.parse(b.m.get('tvtimer.k')).v).toBe(3);
  });

  it('gives up on a missing or failing migration', () => {
    const s = createStorage(mapBackend());
    s.write('k', 1, {});
    expect(s.read('k', 2, {})).toBeUndefined();
    expect(s.read('k', 2, { 2: () => { throw new Error('x'); } })).toBeUndefined();
  });

  it('removes keys, and swallows backend errors on remove', () => {
    const b = mapBackend();
    const s = createStorage(b);
    s.write('k', 1, 1);
    s.remove('k');
    expect(s.read('k', 1)).toBeUndefined();
    b.removeItem = () => { throw new Error('nope'); };
    expect(() => s.remove('k')).not.toThrow();
  });

  it('falls back to memory when the backend is full or broken', () => {
    const b = mapBackend();
    b.setItem = () => { throw new Error('QuotaExceededError'); };
    const s = createStorage(b);
    expect(s.write('k', 1, { a: 1 })).toBe(false);
    expect(s.persistent).toBe(false);
    expect(s.read('k', 1)).toEqual({ a: 1 }); // still usable this session
    expect(s.write('k', 1, { a: 2 })).toBe(true);
  });

  it('survives values that cannot be serialised', () => {
    const s = createStorage(mapBackend());
    const loop = {};
    loop.self = loop;
    expect(s.write('k', 1, loop)).toBe(false);
  });

  it('works without any backend', () => {
    const s = createStorage(undefined);
    expect(s.persistent).toBe(false);
    s.write('k', 1, 5);
    expect(s.read('k', 1)).toBe(5);
  });

  it('defaults to window.localStorage when there is one', () => {
    const b = mapBackend();
    vi.stubGlobal('window', { localStorage: b });
    const s = createStorage();
    s.write('k', 1, 1);
    expect(b.m.has('tvtimer.k')).toBe(true);
    vi.stubGlobal('window', {
      get localStorage() {
        throw new Error('SecurityError');
      },
    });
    expect(createStorage().persistent).toBe(false);
    vi.unstubAllGlobals();
  });
});
