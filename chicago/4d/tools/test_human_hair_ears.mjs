// SPDX-License-Identifier: GPL-3.0-or-later
// T-3553 (the owner, 2027-01-02: "Looks like there is hair penetrating the ear"): the scalp's
// strands stop at the ear (renderers/web/js/human-hair-ears.js), on a made-up head and on the
// real bodies' exports; and a hat cuts them along its own brim (human-hair.js hatBand).
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const here = new URL('../', import.meta.url);
const threeURL = new URL('renderers/web/vendor/three-0.185.1/three.module.js', here).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: threeURL, shortCircuit: true } : next(s, c)) });
const THREE = await import(threeURL);
const { earSkin, endAtEars, capUnderEars } = await import(new URL('renderers/web/js/human-hair-ears.js', here));
const { hatBand } = await import(new URL('renderers/web/js/human-hair.js', here));
const run = g => { let r = g.next(); while (!r.done) r = g.next(); return r.value; };

// A face's frame, and a skin in metres: a flat cheek at x = ±7 cm and an ear on each, a closed
// slab 3 mm thick standing out from it, its back toward the head.
const f = { o: new THREE.Vector3(0, 1.6, .1), x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
const P = [], index = [];
const add = (g, m) => { g.applyMatrix4(m); const b = P.length / 3; P.push(...g.attributes.position.array); for (const i of g.index.array) index.push(b + i); };
for (const s of [1, -1]) {
  add(new THREE.PlaneGeometry(.2, .2, 20, 20).rotateY(s * Math.PI / 2), new THREE.Matrix4().makeTranslation(s * .07, 1.6, .02));
  add(new THREE.BoxGeometry(.003, .06, .035, 1, 6, 4), new THREE.Matrix4().makeTranslation(s * .08, 1.585, .005));
}
const ears = earSkin({ P: Float32Array.from(P), index }, f);
assert(ears.every(e => e.tris.length > 0), 'an ear is found on each side');
for (const e of ears) assert(Math.abs(e.at.lo[1] + 4.5) < .01 && Math.abs(e.at.hi[1] - 1.5) < .01, `the ear's own height: ${e.at.lo[1]}..${e.at.hi[1]}`);

// Cards: a strip of three from `a` by `d`, 2 mm across in y.
const lay = cards => {
  const out = { position: [], normal: [], strand: [], card: [], index: [] };
  for (const [a, d] of cards) {
    const b = out.position.length / 3;
    for (let s = 0; s <= 3; s++) for (const c of [-1, 1]) {
      out.position.push(a[0] + d[0] * s, a[1] + d[1] * s + c * .001, a[2] + d[2] * s);
      out.normal.push(1, 0, 0); out.strand.push(0, 0, -1); out.card.push((c + 1) / 2, s / 3, 0, 0);
      if (s && c > 0) { const i = b + 2 * s - 2; out.index.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); }
    }
  }
  return out;
};
const through = [[.076, 1.585, .005], [.004, 0, 0]];     // from behind, through the ear
const behind = [[.074, 1.6, .005], [0, -.01, 0]];                // down behind it
const over = [[.085, 1.63, .005], [0, -.02, 0]];                 // outside it, down over it
const inside = [[.08, 1.585, .005], [.004, 0, 0]];               // rooted in its flesh
const far = [[.071, 1.66, .005], [0, .01, 0]];                   // above, nowhere near
for (const side of [1, -1]) {
  const flip = ([a, d]) => [[a[0] * side, a[1], a[2]], [d[0] * side, d[1], d[2]]];
  const out = lay([through, behind, over, inside, far].map(flip)), was = structuredClone(out);
  const done = run(endAtEars(out, ears, f, { over: true }));
  assert.deepEqual(done, { ended: 1, dropped: 1 }, `side ${side}`);
  const strips = k => out.index.filter((_, i) => i % 6 === 0).filter(i => Math.floor(i / 8) === k).length;
  assert.deepEqual([0, 1, 2, 3, 4].map(strips), [1, 3, 3, 0, 3], 'ended at the ear; hair behind, over and away from it whole; none from its flesh');
  // Its end lies in the skin it met, no more than the sink past it, and its strand ends there too.
  assert(Math.abs(Math.abs(out.position[6]) - (.0785 + .0005)) < 1e-6, `ends at the skin: ${out.position[6]}`);
  assert(out.card[4 * 2 + 1] > was.card[4 * 1 + 1] && out.card[4 * 2 + 1] <= was.card[4 * 2 + 1] * 1.5);
  assert.equal(out.position.length, was.position.length, 'no vertex is added or taken');
  for (let i = 8 * 3; i < out.position.length; i++) assert.equal(out.position[i], was.position[i], 'no other card moves');
}
// A card rooted in front of the ear is not drawn on a cut worn off the ears, and is on one worn over them.
for (const [worn, left] of [[false, 0], [true, 3]]) {
  const out = lay([[[.083, 1.585, .005], [0, -.004, 0]]]);
  run(endAtEars(out, ears, f, { over: worn }));
  assert.equal(out.index.length / 6, left, `rooted in the bowl, worn ${worn ? 'over' : 'off'} the ears`);
}
// The cap is drawn in under an ear and nowhere else.
{
  const scalp = { P: Float32Array.from([.078, 1.585, .005, .078, 1.64, .005, 0, 1.7, .05, -.078, 1.585, .005]) };
  const under = capUnderEars(scalp, ears, f);
  assert(Math.abs(under[0] - (.078 - .0025)) < 1e-6 && Math.abs(under[9] + (.078 - .0025)) < 1e-6, 'drawn in toward the head on both sides');
  for (let i = 3; i < 9; i++) assert.equal(under[i], scalp.P[i], 'the rest of the cap stays');
  assert.equal(capUnderEars({ P: Float32Array.from([0, 1.7, .05]) }, ears, f), null);
}
// A head with no ears modelled is left alone.
{
  const out = lay([through]);
  const none = earSkin({ P: Float32Array.from(P).map((v, i) => (i % 3 ? v : 0)), index }, f);
  assert.deepEqual(run(endAtEars(out, none, f)), { ended: 0, dropped: 0 });
  assert.equal(out.index.length, 18);
}

// A brim that dips before and behind and lifts 1 cm at the sides is followed round; one that
// shows no edge on most sides is cut level at its lowest, as it always was.
{
  const bone = Object.assign(new THREE.Bone(), { name: 'head' }), root = new THREE.Group();
  root.add(bone); root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton([bone]), frame = { head: new THREE.Vector3(0, 1.6, 0), o: new THREE.Vector3(0, 1.64, 0) };
  const hat = (y, n = 64) => {
    const q = [];
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, h = y(a); if (h != null) q.push(.095 * Math.sin(a), h, .095 * Math.cos(a)); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3));
    return { skeleton, geometry: g, bindMatrix: new THREE.Matrix4() };
  };
  const derby = hatBand(hat(a => 1.64 + .01 * Math.sin(a) ** 2), { skeleton }, root, frame);
  assert(Math.abs(derby.y - 1.64) < 1e-6 && derby.rim.length === 16, 'its lowest point, and the edge round it');
  assert(Math.abs(derby.rim[4] - .01) < 1e-3 && Math.abs(derby.rim[12] - .01) < 1e-3 && derby.rim[0] < 1e-3 && derby.rim[8] < 1e-3, `lifted at the sides: ${derby.rim}`);
  const open = hatBand(hat(a => (Math.cos(a) > .9 ? 1.64 : 1.75)), { skeleton }, root, frame);
  assert(Math.abs(open.y - 1.64) < 1e-6 && open.rim.every(v => v === 0), 'level where most sides show no brim');
  const gap = hatBand(hat(a => (Math.cos(a) < -.9 ? 1.74 : 1.64)), { skeleton }, root, frame);
  assert(gap.rim.every(v => v < 1e-6), 'a side that shows only its crown takes its neighbours\' brim');
}
console.log('T-3553 hair at the ears: strands end at the skin, none from inside it, hair over and behind it whole; hats cut along their brims: PASS');
