// SPDX-License-Identifier: GPL-3.0-or-later
// T-4294 (People H08): the paired close-up candidate (renderers/web/js/human-closeup.js) behind
// `?closeup=h08`. It must: be off unless the page asks for it, and then touch only the near levels of
// John J. Glessner's and Mary Reynolds' bodies; ease a collar out of the neck to its gap and smooth
// its top edge without writing the shared source geometry; tell skin a cap covers (even a full cap
// standing well off the scalp) from bare skin beside it; give back only what a figure owns at
// teardown; and be wired into humans.js after the figure's hair, hat and cloth and before its eyes
// are fitted. Not a visual review: tools/closeup_pair_h08.mjs shoots the pair for that.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const here = new URL('../', import.meta.url);
const threeURL = new URL('renderers/web/vendor/three-0.185.1/three.module.js', here).href;
registerHooks({ resolve: (specifier, context, next) => (specifier === 'three' ? { url: threeURL, shortCircuit: true } : next(specifier, context)) });
const THREE = await import(threeURL);
const C = await import(new URL('renderers/web/js/human-closeup.js', here));
const src = async (p) => fs.readFile(new URL(p, here), 'utf8');

// --- the switch ---
assert.equal(C.resolveCloseupMode(''), 'today', 'today by default');
assert.equal(C.resolveCloseupMode('?closeup=h08&x=1'), 'h08');
assert.equal(C.resolveCloseupMode(new URLSearchParams('closeup=yes')), 'today', 'only the named candidate');
assert.equal(C.closeupMode(), 'today', 'no page address: today');
assert.equal(C.closeupCandidate('glessner_john_j_1904', 0), false, 'off unless asked');
C.setCloseupMode('h08');
assert.equal(C.closeupCandidate('glessner_john_j_1904', 0), true);
assert.equal(C.closeupCandidate('reynolds_mary_1904_maid', 1), true);
assert.equal(C.closeupCandidate('reynolds_mary_1904_maid', 2), false, 'lower levels keep today');
assert.equal(C.closeupCandidate('ryan_kate_1904_cook', 0), false, 'only the pair');
assert.throws(() => C.setCloseupMode('on'));
C.setCloseupMode(null);
assert.deepEqual([...C.CLOSEUP.assets].sort(), ['glessner_john_j_1904', 'reynolds_mary_1904_maid']);

// --- a neck and a collar: a cylinder of skin, a collar ring partly inside it with a saw-tooth top ---
const root = new THREE.Group();
const neckR = 0.06, neck = new THREE.CylinderGeometry(neckR, neckR, 0.3, 48, 30, true);
neck.translate(0, 1.45, 0);
const skin = new THREE.Mesh(neck, new THREE.MeshStandardMaterial());
root.add(skin);
const collarG = new THREE.CylinderGeometry(1, 1, 0.05, 48, 4, true);
collarG.translate(0, 1.5, 0);
{
  const p = collarG.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)), top = p.getY(i) > 1.52;
    // Half the ring sinks 4 mm into the neck, half stands 15 mm off; the top edge saw-toothed by 6 mm.
    const r = neckR + (Math.cos(a) > 1e-6 ? -0.004 : 0.015);   // both copies of the seam alike
    p.setXYZ(i, Math.cos(a) * r, p.getY(i) + (top ? (Math.round(a * 48 / (2 * Math.PI)) % 2 ? 0.006 : 0) : 0), Math.sin(a) * r);
  }
}
const collar = new THREE.Mesh(collarG, new THREE.MeshStandardMaterial());
root.add(collar);
root.updateMatrixWorld(true);
const before = collarG.attributes.position.array.slice();
const band = { axis: [0, 1.7, 0], from: 1.45, to: 1.72 };
const moved = C.easeCollar(collar, skin, root, band);
assert.ok(moved > 0, 'the collar moved');
assert.notEqual(collar.geometry, collarG, 'a wrapper of its own');
assert.deepEqual(collarG.attributes.position.array, before, 'the shared source is not written');
assert.equal(collar.geometry.attributes.normal, collarG.attributes.normal, 'unchanged attributes are shared');
const P = collar.geometry.attributes.position, gap = C.CLOSEUP.collar.gap_m;
let inside = 0, tops = [];
for (let i = 0; i < P.count; i++) {
  const r = Math.hypot(P.getX(i), P.getZ(i));
  if (r < neckR + gap - 0.0012) inside++;
  if (collarG.attributes.position.getY(i) > 1.52) tops.push(P.getY(i));
}
assert.equal(inside, 0, 'no collar vertex inside the neck or nearer than its gap');
const spread = a => Math.max(...a) - Math.min(...a);
const topsBefore = []; for (let i = 0; i < P.count; i++) if (before[3 * i + 1] > 1.52) topsBefore.push(before[3 * i + 1]);
assert.ok(spread(tops) < 0.5 * spread(topsBefore), `the top edge smoothed (${spread(topsBefore).toFixed(4)} -> ${spread(tops).toFixed(4)} m)`);
for (let i = 0; i < P.count; i++) {
  const a = Math.atan2(P.getZ(i), P.getX(i)), r = Math.hypot(P.getX(i), P.getZ(i));
  if (P.getY(i) > 1.52 && Math.cos(a) < -0.5) assert.ok(r < neckR + 0.015 - 0.003, 'a gaping top edge is drawn in');
}
// Teardown gives back only the wrapper's own position; the source keeps everything.
root.userData.chiCloseup = { collars: [{ mesh: 'collar', moved }] };
const sourceAttrs = Object.keys(collarG.attributes);
C.releaseCloseup(root);
assert.deepEqual(Object.keys(collarG.attributes), sourceAttrs, 'the source keeps its attributes');
assert.ok(collarG.index, 'and its index');
assert.equal(collar.geometry, collarG, 'the collar is back on its own geometry before the rest of teardown frees it');

// --- a cap over a scalp: covered skin, even 3 cm under a full cap, and the bare skin beside it ---
const scalp = new THREE.PlaneGeometry(0.2, 0.2, 40, 40);   // facing +z
const capG = new THREE.PlaneGeometry(0.1, 0.2, 20, 40); capG.translate(-0.05, 0, 0.03);   // over x < 0, 3 cm out
const metricOf = g => ({ P: g.attributes.position.array, N: g.attributes.normal.array, count: g.attributes.position.count });
const cover = C.capCover(metricOf(scalp), metricOf(capG));
let wrongCovered = 0, wrongBare = 0, bare = 0;
for (let i = 0; i < scalp.attributes.position.count; i++) {
  const x = scalp.attributes.position.getX(i);
  if (x < -0.012 && cover[i] !== 1) wrongBare++;
  if (x > 0.015 && (cover[i] === 1 || cover[i] === 2)) wrongCovered++;
  if (cover[i] === 0) bare++;
}
assert.equal(wrongBare, 0, 'skin under a cap standing 3 cm off is covered');
assert.equal(wrongCovered, 0, 'skin beside the cap is bare');
assert.ok(bare > 0, 'bare skin near the cap is found');

// --- wiring ---
const humans = await src('renderers/web/js/humans.js');
const at = s => humans.indexOf(s);
assert.ok(at("from './human-closeup.js'") > 0, 'humans.js imports the candidate');
assert.ok(at('refineCloseup(scene, { hair })') > at("this.buildPhase = 'finish'"), 'after the hair, hat and cloth');
assert.ok(at('refineCloseup(scene, { hair })') < at('fitEyePivots(scene);'), 'before the eyes are fitted');
assert.ok(/closeupCandidate\(this\.instance\.appearance\.asset_id, lod\)/.test(humans), 'only a candidate body and level');
assert.ok(at('body.scene.userData?.chiCloseupRelease?.()') > at('teardown(body) {'), 'given back at teardown');
assert.ok(at('body.scene.userData?.chiCloseupRelease?.()') < at('chiPhotoEyeOwned))) g.dispose()'), 'before the photo-eye geometries are freed');
const mod = await src('renderers/web/js/human-closeup.js');
assert.ok(!/import[^;]*human-(looks|variation|hair-styles)\.js/.test(mod), 'no pinned photo-library input imported for writing');
const pinned = ['human-skin.js', 'human-looks.js', 'human-hair-styles.js', 'human-variation.js'];
for (const f of pinned) assert.ok(!mod.includes(`${f.replace('.js', '')}.js', 'w'`), `${f} untouched`);
console.log(`test_human_closeup: ok (collar moved ${moved}, top edge ${spread(topsBefore).toFixed(4)} -> ${spread(tops).toFixed(4)} m, ${bare} bare scalp vertices)`);
