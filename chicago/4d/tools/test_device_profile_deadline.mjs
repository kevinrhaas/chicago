import assert from 'node:assert/strict';
import test from 'node:test';
import * as dp from '../renderers/web/js/device-profile.js';

test('a suspended animation frame cannot strand a GPU timer query at arrival', async () => {
  const raf = globalThis.requestAnimationFrame;
  const cancel = globalThis.cancelAnimationFrame;
  const pending = new Set();
  const queries = new Set();
  let next = 0;
  const gl = new Proxy({
    createProgram: () => ({}),
    getProgramParameter: () => true,
    getExtension: () => ({ TIME_ELAPSED_EXT: 1 }),
    createQuery() { const q = {}; queries.add(q); return q; },
    deleteQuery(q) { queries.delete(q); },
    getQueryParameter() { throw new Error('polled a suspended frame'); },
  }, { get: (target, key) => target[key] ?? (() => {}) });
  let watchdog;
  try {
    globalThis.requestAnimationFrame = () => { pending.add(++next); return next; };
    globalThis.cancelAnimationFrame = id => pending.delete(id);
    const result = await Promise.race([
      dp.benchmark(gl, { budgetMs: 60, now: () => 0 }),
      new Promise((_, reject) => { watchdog = setTimeout(() => reject(new Error('GPU benchmark hung')), 1500); }),
    ]);
    assert.equal(next, 2, 'the fill and vertex samples both started');
    assert.equal(queries.size, 0);
    assert.equal(pending.size, 0);
    assert.ok(Number.isNaN(result.fill) && Number.isNaN(result.verts));
  } finally {
    clearTimeout(watchdog);
    if (raf) globalThis.requestAnimationFrame = raf;
    else delete globalThis.requestAnimationFrame;
    if (cancel) globalThis.cancelAnimationFrame = cancel;
    else delete globalThis.cancelAnimationFrame;
  }
});

test('GPU timing still accepts measurements within the budget', async () => {
  const raf = globalThis.requestAnimationFrame;
  let released = 0;
  const gl = new Proxy({
    createProgram: () => ({}),
    getProgramParameter: () => true,
    getExtension: () => ({ TIME_ELAPSED_EXT: 1 }),
    createQuery: () => ({}),
    deleteQuery() { released++; },
    QUERY_RESULT_AVAILABLE: 2,
    getQueryParameter: (_, what) => what === 2 ? true : 10_000_000,
    getParameter: () => false,
  }, { get: (target, key) => target[key] ?? (() => {}) });
  try {
    globalThis.requestAnimationFrame = callback => setTimeout(callback, 0);
    const result = await dp.benchmark(gl, { now: () => 0 });
    assert.equal(result.method, 'timer-query');
    assert.ok(result.fill > 0 && result.verts > 0);
    assert.equal(released, 2);
  } finally {
    if (raf) globalThis.requestAnimationFrame = raf;
    else delete globalThis.requestAnimationFrame;
  }
});
