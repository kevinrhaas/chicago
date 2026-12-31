// T-4821. Reproduce a missing WebGLShaderPrecisionFormat on the scene canvas.
import assert from 'node:assert/strict';
import { prepareRenderer, rendererStartup } from '../renderers/web/js/renderer-start.js';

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

// One unusable canvas can persist across every probe of that same context.
for (const kind of ['healthy', 'absent', 'lost', 'recovered', 'both-failed', 'second-absent']) {
  const events = [];
  const makeCanvas = (i) => {
    const canvas = new EventTarget();
    const gl = {
      isContextLost: () => kind === 'lost' && !i,
      getShaderPrecisionFormat: () => kind === 'healthy' || (i && kind !== 'both-failed') ? { precision: 23 } : null,
      getExtension: name => {
        assert.equal(name, 'WEBGL_lose_context');
        return { loseContext: () => events.push('release' + i) };
      },
    };
    canvas.getContext = (name, attrs) => {
      events.push('probe' + i);
      assert.equal(name, 'webgl2');
      assert.equal(attrs.antialias, !i);
      assert.equal(attrs.powerPreference, i ? 'default' : 'high-performance');
      return kind === 'absent' || (i && kind === 'second-absent') ? null : gl;
    };
    canvas.cloneNode = deep => {
      assert.equal(deep, false);
      assert.equal(i, 0, 'no retry loop');
      return makeCanvas(1);
    };
    canvas.replaceWith = node => { events.push('install'); canvas.replacedBy = node; };
    return canvas;
  };
  const options = { canvas: makeCanvas(0), powerPreference: 'high-performance', antialias: true, stencil: false };
  let delay = 0;
  const result = await prepareRenderer(options, async ms => { delay += ms; });
  if (kind === 'healthy' || kind === 'absent') {
    assert.equal(result.status, kind === 'healthy' ? 'ready' : 'unavailable');
    assert.deepEqual(events, ['probe0']);
    assert.equal(delay, 0);
  } else if (kind === 'lost' || kind === 'recovered') {
    assert.equal(result.status, 'ready');
    assert.equal(result.options.canvas, options.canvas.replacedBy);
    assert.equal(result.options.antialias, false);
    assert.deepEqual(events, ['probe0', 'release0', 'probe1', 'install']);
    assert.equal(delay, 2000);
  } else {
    assert.equal(result.status, 'precision');
    assert.equal(result.options, options);
    assert.deepEqual(events, ['probe0', 'release0', 'probe1', ...(kind === 'both-failed' ? ['release1'] : [])]);
    assert.equal(delay, kind === 'both-failed' ? 4000 : 2000);
  }
}
console.log('RENDERER RECOVERY PASS — one lighter replacement, no fabricated values or reload');
