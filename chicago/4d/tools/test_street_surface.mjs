// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { roomImpulse, createRoomReturn } from '../renderers/web/js/room-return.js';
import { tileRoadGrit } from '../renderers/web/js/ground-strip-mask.js';
import { wearPlanks } from '../renderers/web/js/relief-pack.js';

const root = new URL('../renderers/web/', import.meta.url);
const read = file => readFile(new URL('js/' + file, root), 'utf8');
const three = new URL('vendor/three-0.185.1/three.module.js', root);
const T = await import(three.href);
const source = (await read('confidence.js')).replace("from 'three'", "from '" + three.href + "'");
const { createConfidenceView } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const { fragmentShader, vertexShader } = T.ShaderLib.standard;
for (const graded of [false,true]) {
  const shader = { fragmentShader, vertexShader };
  wearPlanks(shader, graded);
  assert.ok(shader.vertexShader.includes('dot(aChiPlankGap'));
  assert.equal(shader.fragmentShader.includes('uConfMode'), graded);
  assert.ok(shader.fragmentShader.indexOf('float chiBrush') < shader.fragmentShader.indexOf('chiBoardFlat'));
  const roads = await read('streets.js');
  const hex = tileRoadGrit(fragmentShader.replace('#include <map_fragment>', roads.split('const ROAD_FRAGMENT = /* glsl */`')[1].split('`;')[0]), graded);
  assert.ok(hex.includes('vec4 chiGrit = chiHex('));
  assert.ok(hex.includes('textureGrad('));
  assert.equal(hex.includes('uConfMode'), graded);
}
const oldLocation = globalThis.location;
for (const grade of ['neutral','cinema','']) {
  globalThis.location = { search: '?grade=' + grade };
  const view = createConfidenceView();
  const aces = T.ACESFilmicToneMapping;
  const renderer = { toneMapping: aces, render() { this.used = this.toneMapping; } };
  view.render(renderer);
  // The grade stays on the renderer between frames and in the evidence view: programs are keyed on it.
  const screen = grade === 'neutral' ? T.NeutralToneMapping : aces;
  assert.equal(renderer.used, screen);
  assert.equal(renderer.toneMapping, screen);
  renderer.xr = { isPresenting:true };
  view.render(renderer);
  assert.equal(renderer.used, aces);
  renderer.xr.isPresenting = false;
  view.set(true);
  view.render(renderer);
  assert.equal(renderer.used, screen);
  view.set(false);
  renderer.render = () => { throw Error('interrupted'); };
  assert.throws(() => view.render(renderer), /interrupted/);
  assert.equal(renderer.toneMapping, screen);
}
if (oldLocation) globalThis.location = oldLocation;
else delete globalThis.location;

for (const rate of [44100,48000,96000]) {
  for (const kind of ['building','tunnel']) {
    const ir = roomImpulse(kind, rate);
    assert.deepEqual(ir, roomImpulse(kind, rate));
    assert.ok(ir.findIndex(x => x !== 0) > .004 * rate);
    const weight = ir.reduce((n, x) => n + Math.abs(x), 0);
    assert.ok(weight <= 1.00001 && weight > .999);
    assert.ok(ir.byteLength <= 153600);
  }
}
let created = 0;
const node = () => ({
  gain: { setTargetAtTime(x) { this.value=x; } },
  connect(n) { this.output=n; }, disconnect() { this.output=null; }
});
const output = node();
const ctx = {
  sampleRate:48000, currentTime:0, createGain:node,
  createBuffer:(_,n)=>({getChannelData:()=>new Float32Array(n)}),
  createConvolver() { created++; return node(); }
};
const fx = createRoomReturn(ctx,output);
const place = (kind,inside=1) => fx.sync(()=>({state:{place:{kind},inside}}));
place('enclosure');
assert.equal(created,0);
place('building');
const first = fx.input.output;
assert.equal(first.output.output, output);
assert.equal(first.normalize,false);
place('building',.5);
assert.equal(created,1);
assert.equal(first.output.gain.value,.08);
place('tunnel');
assert.equal(first.output,null);
assert.equal(fx.bytes,76800);
fx.sync({state:{fading:true,inside:.09}});
assert.equal(created,2);
place('cab');
assert.equal(fx.bytes,0);
place('building');
fx.clear();
assert.equal(fx.input.output,null);
assert.equal(fx.bytes,0);
assert.equal(createRoomReturn({},output),null);
console.log('PASS T-4687..4690. Surface hooks, Confidence and XR, tone restoration, bounded responses, place changes and cleanup.');
