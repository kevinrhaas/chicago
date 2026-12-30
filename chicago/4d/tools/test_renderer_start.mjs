// T-4821. Reproduce a missing WebGLShaderPrecisionFormat on the scene canvas.
import assert from 'node:assert/strict';
import { rendererStartup } from '../renderers/web/js/renderer-start.js';

async function probe(replies, { lost = 0, missing = false } = {}) {
  const calls = [], waits = [], canvas = new EventTarget();
  const gl = {
    VERTEX_SHADER: 'v', FRAGMENT_SHADER: 'f', HIGH_FLOAT: 'h', MEDIUM_FLOAT: 'm',
    isContextLost: () => lost > waits.length,
    getShaderPrecisionFormat(stage, level) {
      calls.push(stage + level);
      const precision = replies.shift();
      assert.notEqual(precision, undefined, 'unexpected extra precision query');
      return precision === null ? null : { precision };
    },
  };
  let contexts = 0;
  canvas.getContext = (name, attrs) => {
    contexts++;
    assert.equal(name, 'webgl2');
    assert.deepEqual(attrs, { alpha: true, antialias: false, powerPreference: 'high-performance', stencil: false });
    return missing ? null : gl;
  };
  const lose = () => canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
  const state = await rendererStartup({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false },
    async ms => {
      assert.equal(lose(), false, 'allow restoration during the wait');
      waits.push(ms);
    });
  assert.equal(lose(), true, 'startup listener removed');
  assert.equal(contexts, 1);
  return [state, calls.join(' '), waits.reduce((n, ms) => n + ms, 0)];
}

assert.deepEqual(await probe([23, 23]), ['ready', 'vh fh', 0]);
assert.deepEqual(await probe([null, 23, 23]), ['ready', 'vh vh fh', 250]);
assert.deepEqual(await probe([23, null, 23, 23]), ['ready', 'vh fh vh fh', 250]);
assert.deepEqual(await probe([0, 10, 10]), ['ready', 'vh vm fm', 0]);
assert.deepEqual(await probe([23, 0, 0]), ['ready', 'vh fh vm', 0]);
assert.deepEqual(await probe([0, null, 0, 10, null, 23, 23]), ['ready', 'vh vm vh vm fm vh fh', 500]);
assert.deepEqual(await probe(Array(9).fill(null)), ['precision', 'vh vh vh vh vh vh vh vh vh', 2000]);
assert.deepEqual(await probe([23, 23], { lost: 2 }), ['ready', 'vh fh', 500]);
assert.deepEqual(await probe([], { lost: Infinity }), ['precision', '', 2000]);
assert.deepEqual(await probe([], { missing: true }), ['unavailable', '', 0]);
console.log('RENDERER START PASS — same canvas, bounded shader precision wait and listener cleanup');
