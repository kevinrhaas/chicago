// SPDX-License-Identifier: GPL-3.0-or-later
// T-4294 (People H08): the close-up look every person's near levels wear
// (renderers/web/js/human-closeup.js), on by the owner's ruling of 25 December 2026 and kept off
// only by `?closeup=today`. It must: be on unless the page asks for today, at the near levels
// only; ease a collar out of the neck to its gap and smooth its top edge without writing the
// position the garment was exported with or giving the figure a geometry of its own (the move is
// an attribute the garment's shader adds); tell skin a cap covers (even a full cap standing well
// off the scalp) from bare skin beside it; do a body's work once, in steps, and let the next
// figure of that body find it done; give back only a figure's own material clones at teardown;
// and be wired into humans.js after the figure's hair, hat and cloth and before its eyes are
// fitted, in a build phase of its own. Not a visual review: tools/closeup_pair_h08.mjs shoots
// people for that.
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
assert.equal(C.resolveCloseupMode(''), 'h08', 'on by default');
assert.equal(C.resolveCloseupMode('?closeup=today&x=1'), 'today');
assert.equal(C.resolveCloseupMode(new URLSearchParams('closeup=no')), 'h08', 'only the named word turns it off');
assert.equal(C.closeupMode(), 'h08', 'no page address: on');
assert.equal(C.closeupLevel(0), true);
assert.equal(C.closeupLevel(1), true);
assert.equal(C.closeupLevel(2), false, 'lower levels keep today');
C.setCloseupMode('today');
assert.equal(C.closeupLevel(0), false, 'off when the page asks for today');
assert.throws(() => C.setCloseupMode('on'));
C.setCloseupMode(null);
assert.equal(C.CLOSEUP.assets, undefined, 'no list of bodies: everyone');

// --- a neck and a collar: a cylinder of skin, a collar ring partly inside it with a saw-tooth top ---
const root = new THREE.Group();
const neckR = 0.06, neck = new THREE.CylinderGeometry(neckR, neckR, 0.3, 48, 30, true);
neck.translate(0, 1.45, 0);
const skin = new THREE.Mesh(neck, new THREE.MeshStandardMaterial());
root.add(skin);
const ring = () => {
  const g = new THREE.CylinderGeometry(1, 1, 0.05, 48, 4, true);
  g.translate(0, 1.5, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)), top = p.getY(i) > 1.52;
    // Half the ring sinks 4 mm into the neck, half stands 15 mm off; the top edge saw-toothed by 6 mm.
    const r = neckR + (Math.cos(a) > 1e-6 ? -0.004 : 0.015);   // both copies of the seam alike
    p.setXYZ(i, Math.cos(a) * r, p.getY(i) + (top ? (Math.round(a * 48 / (2 * Math.PI)) % 2 ? 0.006 : 0) : 0), Math.sin(a) * r);
  }
  return g;
};
const collarG = ring();
const collar = new THREE.Mesh(collarG, new THREE.MeshStandardMaterial());
root.add(collar);
root.updateMatrixWorld(true);
const before = collarG.attributes.position.array.slice();
const band = { axis: [0, 1.7, 0], from: 1.45, to: 1.72 };
const moved = C.easeCollar(collar, skin, root, band);
assert.ok(moved > 0, 'the collar moved');
assert.equal(collar.geometry, collarG, 'no geometry of its own');
assert.deepEqual(collarG.attributes.position.array, before, 'the position it was exported with is not written');
const move = collarG.attributes.chiH08Move;
assert.ok(move && move.count === collarG.attributes.position.count, 'the move is the geometry\'s own attribute');
assert.match(String(collar.material.customProgramCacheKey()), /closeup-h08-v1-move/, 'and its material adds it');
// Where the shader draws it: the position plus the move.
const at = i => [before[3 * i] + move.getX(i), before[3 * i + 1] + move.getY(i), before[3 * i + 2] + move.getZ(i)];
const gap = C.CLOSEUP.collar.gap_m;
let inside = 0, tops = [];
for (let i = 0; i < move.count; i++) {
  const [x, y, z] = at(i), r = Math.hypot(x, z);
  if (r < neckR + gap - 0.0012) inside++;
  if (before[3 * i + 1] > 1.52) tops.push(y);
}
assert.equal(inside, 0, 'no collar vertex inside the neck or nearer than its gap');
const spread = a => Math.max(...a) - Math.min(...a);
const topsBefore = []; for (let i = 0; i < move.count; i++) if (before[3 * i + 1] > 1.52) topsBefore.push(before[3 * i + 1]);
assert.ok(spread(tops) < 0.5 * spread(topsBefore), `the top edge smoothed (${spread(topsBefore).toFixed(4)} -> ${spread(tops).toFixed(4)} m)`);
for (let i = 0; i < move.count; i++) {
  const [x, y, z] = at(i), a = Math.atan2(z, x), r = Math.hypot(x, z);
  if (y > 1.52 && Math.cos(a) < -0.5) assert.ok(r < neckR + 0.015 - 0.003, 'a gaping top edge is drawn in');
}

// --- a body's work is done once: two figures of one body, built in steps ---
const figure = (skinG, clothG) => {
  const scene = new THREE.Group(), hips = new THREE.Bone(), head = new THREE.Bone();
  hips.name = 'hips'; head.name = 'head'; head.position.set(0, 1.7, 0); hips.add(head); scene.add(hips);
  const skeleton = new THREE.Skeleton([hips, head]);
  const piece = (g, name, material) => {
    const m = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ name: material }));
    m.name = name; scene.add(m); m.bind(skeleton);
    return m;
  };
  return { scene, skin: piece(skinG, 'body', 'skin'), collar: piece(clothG, 'shirt_standing_collar_lod0', 'linen') };
};
const skinned = g => {
  const n = g.attributes.position.count;
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4));
  return g;
};
const bodyG = skinned(neck.clone()), shirtG = skinned(ring());
bodyG.morphAttributes.position = [new THREE.Float32BufferAttribute(new Float32Array(bodyG.attributes.position.count * 3), 3)];
bodyG.morphTargetsRelative = true;
const shirtBefore = shirtG.attributes.position.array.slice();
const run = f => { const steps = C.closeupSteps(f.scene, {}); let n = 0; for (;;) { const r = steps.next(); n++; if (r.done) return { ...r.value, yields: n - 1 }; assert.equal(r.value, 0, 'each step yields the build\'s SLICE'); } };
const a = figure(bodyG, shirtG), b = figure(bodyG, shirtG);
const first = run(a), second = run(b);
assert.ok(first.worked >= 3 && first.kept === 0, `the first figure of a body does its work (${first.worked} pieces)`);
assert.ok(first.yields >= first.worked, 'in steps the build queue can stop between');
assert.ok(second.worked === 0 && second.kept === first.worked, 'the next figure of that body finds it done');
assert.equal(first.collars.length, 1); assert.deepEqual(second.collars, first.collars, 'and wears the same fit');
assert.ok(bodyG.attributes.chiH08 && bodyG.attributes.chiH08.itemSize === 2 && bodyG.attributes.chiH08.normalized, 'the skin\'s lids are two bytes a vertex on the body\'s own geometry');
assert.equal(a.skin.geometry, bodyG); assert.equal(b.collar.geometry, shirtG, 'no figure takes a geometry of its own');
assert.deepEqual(shirtG.attributes.position.array, shirtBefore, 'nor is a garment\'s position written');
assert.equal(a.skin.material.customProgramCacheKey().includes('closeup-h08-v1'), true, 'the skin\'s material reads the bake');
// Teardown gives back a figure's own material clones; what lies on the body stays for the next figure.
const was = a.collar.material, own = C.ownMaterial(a.collar);
assert.ok(own !== was && a.collar.material === own && C.ownMaterial(a.collar) === own, 'a figure\'s own clone of a material, made once');
assert.deepEqual(Object.keys(own.userData), Object.keys(was.userData), 'and marked nowhere on the material');
let freed = 0; own.addEventListener('dispose', () => freed++);
assert.equal(typeof a.scene.userData.chiCloseupRelease, 'function', 'the teardown hook is set');
a.scene.userData.chiCloseupRelease();
assert.equal(a.collar.material, was, 'a mesh is back on the material it was built with');
assert.equal(freed, 1, 'and the clone is freed');
assert.equal(a.scene.userData.chiCloseup, undefined);
assert.ok(bodyG.attributes.chiH08 && shirtG.attributes.chiH08Move, 'the body keeps what was laid on it');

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

// --- a parse is readied from itself: attributes only, no material, node or user data touched ---
{
  const srcBody = skinned(neck.clone()), srcShirt = skinned(ring());
  srcBody.morphAttributes.position = [new THREE.Float32BufferAttribute(new Float32Array(srcBody.attributes.position.count * 3), 3)];
  srcBody.morphTargetsRelative = true;
  const parse = figure(srcBody, srcShirt);
  const keys = m => [m.customProgramCacheKey(), String(m.onBeforeCompile)].join('|');
  const was = [keys(parse.skin.material), keys(parse.collar.material), JSON.stringify(parse.scene.userData)];
  assert.equal(C.closeupSourceReady(parse.scene), false);
  const steps = C.closeupSourceSteps(parse.scene); let laid;
  for (;;) { const r = steps.next(); if (r.done) { laid = r.value; break; } assert.equal(r.value, 0, 'in the build\'s slices'); }
  assert.ok(laid.worked >= 3 && laid.kept === 0, 'the parse lays its own pieces');
  assert.ok(srcBody.attributes.chiH08 && srcShirt.attributes.chiH08Move, 'as attributes on its own geometry');
  assert.deepEqual([keys(parse.skin.material), keys(parse.collar.material), JSON.stringify(parse.scene.userData)], was, 'and touches no material and no user data');
  assert.equal(parse.scene.userData.chiCloseup, undefined); assert.equal(parse.scene.userData.chiCloseupRelease, undefined);
  assert.equal(C.closeupSourceReady(parse.scene), true); assert.equal(C.readyCloseupSource(parse.scene), false, 'once');
  // A figure of it finds everything laid, and only patches its materials.
  const f = figure(srcBody, srcShirt), got = run(f);
  assert.ok(got.worked === 0 && got.kept === laid.worked, 'a figure of a readied parse works nothing out');
  assert.deepEqual(got.collars, laid.collars);
  assert.ok(f.skin.material.customProgramCacheKey().includes('closeup-h08-v1'));
  assert.deepEqual(Object.keys(f.scene.userData), ['chiCloseupRelease'], 'its summary is kept out of what a copy or a digest of its user data carries');
  assert.equal(f.scene.userData.chiCloseup.kept, got.kept, 'and still read by name');
  // A varied person's copies (new positions, every other attribute the source's own) take the source's record.
  const copy = g => { const c = new THREE.BufferGeometry(); c.setIndex(g.index); for (const [k, a2] of Object.entries(g.attributes)) c.setAttribute(k, a2);
    c.morphAttributes = g.morphAttributes; c.morphTargetsRelative = g.morphTargetsRelative; c.setAttribute('position', g.attributes.position.clone()); return c; };
  const v = figure(srcBody, srcShirt);
  v.skin.geometry = copy(srcBody); v.collar.geometry = copy(srcShirt);
  const steps2 = C.closeupSteps(v.scene, {}); let varied; for (;;) { const r = steps2.next(); if (r.done) { varied = r.value; break; } }
  assert.ok(varied.worked === 0 && varied.kept === laid.worked, 'a varied copy takes its source\'s pieces with its source\'s attributes');
  // One whose attribute is no longer its source's works its own out.
  const w = figure(srcBody, srcShirt); w.collar.geometry = copy(srcShirt); w.collar.geometry.deleteAttribute('chiH08Move');
  const steps3 = C.closeupSteps(w.scene, {}); let own2; for (;;) { const r = steps3.next(); if (r.done) { own2 = r.value; break; } }
  assert.ok(own2.worked >= 1 && w.collar.geometry.attributes.chiH08Move && w.collar.geometry.attributes.chiH08Move !== srcShirt.attributes.chiH08Move, 'a geometry that is no copy of a readied one is the figure\'s own to lay');
  assert.ok(srcShirt.attributes.chiH08Move, 'and the source keeps its own');
}

// --- wiring ---
const humans = await src('renderers/web/js/humans.js');
const where = s => humans.indexOf(s);
assert.ok(where("from './human-closeup.js'") > 0, 'humans.js imports the look');
assert.ok(where('yield* closeupSteps(scene, { hair })') > where("this.buildPhase = 'finish'"), 'after the hair, hat and cloth');
assert.ok(where('yield* closeupSteps(scene, { hair })') < where('fitEyePivots(scene);'), 'before the eyes are fitted');
assert.ok(humans.includes("if (closeupLevel(lod)) { yield SLICE; this.buildPhase = 'closeup'; yield* closeupSteps(scene, { hair }); }"), 'every body, at a near level, in a build phase of its own');
// T-4455: what lies on a parse's own geometry is laid when the parse is readied, before any clone of it.
const readies = "if (closeupLevel(lod) && !closeupSourceReady(gltf.scene)) { this.buildPhase = 'closeup'; yield* closeupSourceSteps(gltf.scene); yield; }";
assert.ok(where(readies) > where('readyFigureSource(gltf.scene); yield; }') && where(readies) < where('const scene = cloneSkinned(gltf.scene);'), 'a near level\'s parse is readied for close-up after its skin and before its first clone');
assert.ok(where('body.scene.userData?.chiCloseupRelease?.()') > where('teardown(body) {'), 'given back at teardown');
const mod = await src('renderers/web/js/human-closeup.js');
assert.ok(!/import[^;]*human-(looks|variation|hair-styles)\.js/.test(mod), 'no pinned photo-library input imported for writing');
assert.ok(!/\.geometry\s*=[^=]/.test(mod), 'the module gives no mesh another geometry');
assert.ok(!/setAttribute\(\s*'position'/.test(mod), 'and writes no position');
console.log(`test_human_closeup: ok (collar moved ${moved}, top edge ${spread(topsBefore).toFixed(4)} -> ${spread(tops).toFixed(4)} m, ${bare} bare scalp vertices; a body's ${first.worked} pieces worked once in ${first.yields} steps, then kept)`);
