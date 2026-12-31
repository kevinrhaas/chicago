#!/usr/bin/env node
// T-3885: the 1871 outer street trees' canopy (street-canopy.js) and the grown wood's pool
// (tree-instances.js place/park). The canopy draws every outer tree in a few instanced draws;
// the trees nearest the eye are handed to the wood's pool and put away in the canopy; a tree
// the canopy draws is a picture of the very tree the wood grows (tree-cards.js); the fire's bare is a flag per tree; and the
// packed rows in data/street_trees/1871.json decode to trees on the walks' height.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { TreeInstances, stemOf, spreadVariants } = await import('../renderers/web/js/tree-instances.js');
const { createStreetCanopy, decodeOuter } = await import('../renderers/web/js/street-canopy.js');
const { CARD_FLOATS, sheetLayout, TILE, VIEWS, MAX_LOD } = await import('../renderers/web/js/tree-cards.js');
const { SPECIES } = await import('../renderers/web/js/trees.js');

// The committed file's packed rows.
const doc = JSON.parse(readFileSync(new URL('../data/street_trees/1871.json', import.meta.url)));
const rows = decodeOuter(doc.outer_trees);
assert.equal(rows.length, doc.summary.outer_trees, 'every packed row decodes');
assert.ok(rows.length > 20000, 'the outer streets are planted');
assert.ok(rows.every((r) => r.y === doc.outer_trees.y_m && r.scale >= 0.45 && r.scale <= 1.1 && r.variant >= 0 && r.variant < 12));
assert.equal(rows.filter((r) => r.young).length, doc.summary.outer_young);
assert.ok(rows.filter((r) => r.yard).length > 5000 && doc.outer_trees.yard_card?.name, 'the yards behind the houses are planted, with their own card');
assert.deepEqual(decodeOuter({ fields: ['a'], rows: [1, 2, 3] }), [], 'a malformed packing draws nothing');
// The owner's "correct tree variation" (2026-11-29): every named kind is planted, the elm the most, none alone.
const kinds = doc.outer_trees.species ?? [];
const perKind = kinds.map((_, s) => rows.filter((r) => r.species === s).length);
assert.ok(kinds[0] === 'ulmus_americana' && kinds.length >= 3 && perKind.every((c) => c > rows.length * 0.08)
  && perKind[0] === Math.max(...perKind), `the outer streets mix their kinds, the elm leading (${kinds.map((k, s) => `${k} ${perKind[s]}`).join(', ')})`);
assert.ok(rows.every((r) => r.species >= 0 && r.species < kinds.length), 'every tree names a planted kind');
const sizes = new Set(rows.slice(0, 4000).map((r) => Math.round(r.scale * 20)));
assert.ok(sizes.size >= 6, 'the trees come in many sizes, not two');

const spec = { ...SPECIES.ulmus_americana, speciesId: 'ulmus_americana', arch: 'ulmus_americana_vase', conf: 1, crownW: null,
  form: 'gallery', h: [17, 23], dbh: [0.45, 0.7], spreadK: 0.85, boleK: 0.48, puffs: 8, lean: 0.05 };
const LV = { full: { near: 10, mid: 44, distant: 420 } };
const wood = new TreeInstances({ level: 'full', shadowM: 44, name: 'street-trees', variants: (c) => Math.min(3, c), levels: LV, fadeS: 0.8, castFar: true });
for (let i = 0; i < 6; i++) wood.add(spec, i * 9, 3.38, 0, 0.8, { variant: i });
for (let i = 0; i < 4; i++) wood.add(spec, 1e5 + i * 7, 0, 1e5, 1, { pool: true });
const woodMat = new THREE.MeshStandardMaterial(), leafMat = woodMat.clone();
const forest = await wood.build({ woodMat, leafMat, keep: [], cards: { renderer: null }, checkpoint: () => null, season: {} });
assert.equal(forest.pool, 4, 'the pool holds its slots');
const kept = forest.templatesFor(spec);
assert.equal(kept.length, 3, 'the wood hands over its three variants');
assert.deepEqual(kept.map((v) => v.row), [0, 1, 2], 'each with its own row of pictures');
assert.ok(kept.every((v) => !Object.keys(v.levels).length) && !forest.batches.far, 'no far or distant crown is modelled beside them');
assert.equal(forest.cards.count, 3);
// What each picture is framed to: the tree's own reach, its foot and its top.
for (const [v, shape] of forest.cards.shapes.entries()) {
  assert.ok(shape.H >= kept[v].H * 0.98 && shape.R > 3 && shape.R < shape.H, 'the frame is the tree\'s own size');
  for (const [w, lo, hi] of shape.seen) assert.ok(w >= shape.R * 0.99 && lo < 0 && hi > shape.H * 0.3, 'and holds it whole from both heights');
  assert.ok(shape.crown[3] > 0.02 && shape.crown[0] > shape.H * 0.3, 'a leafed crown shades itself');
}
assert.equal(forest.cards.shapes[0].fromM, 44, 'the picture is taken from where the mesh takes over');
// A mip never mixes two pictures: every tile, its half-height row and its half-size depth divide by the last mip's texel.
for (const [tw, th] of Object.values(TILE)) assert.ok([tw, th / 2].every((t) => Number.isInteger(t / 2 ** (MAX_LOD - 1))), `${tw}x${th} mips cleanly`);
// Twelve trees of a city and their burnt outlines, by detail, against the sheet's own reading.
for (const [detail, mb] of [['full', 50], ['balanced', 36], ['light', 6]]) {
  const l = sheetLayout(12, detail);
  assert.ok(l.fits && l.W === l.cols * VIEWS * l.tw && l.cols * l.rows >= 12, `${detail}: twelve trees fit a 4096 px sheet`);
  assert.ok(l.bytes + l.woodBytes < mb * 1048576, `${detail}: ${((l.bytes + l.woodBytes) / 1048576).toFixed(1)} MB`);
}
const eye = new THREE.Vector3(0, 1.7, 0);
forest.update(eye); forest.settle();
const drawn = () => forest.stats.near + forest.stats.mid + forest.stats.far + (forest.stats.distant ?? 0) + (forest.stats.close ?? 0);
assert.equal(drawn(), 6, 'a parked slot is drawn at no level');

// A canopy of a small street: 40 trees along x, the eye at one end.
const small = Array.from({ length: 40 }, (_, i) => ({ e: i * 9.1, n: -2, y: 3.38, variant: i % 12, scale: 0.8 + (i % 5) * 0.04, young: i % 4 === 0 }));
const canopy = createStreetCanopy({ rows: small, spec, templates: kept, cards: forest.cards, rings: { far: 120 }, reach: 250 });
assert.equal(canopy.stats.trees, 40);
const [near, far] = ['near', 'far'].map((l) => canopy.group.children.find((x) => x.name === `street-canopy-${l}`));
assert.equal(canopy.group.children.length, 2, 'two draws a kind, whatever its variants');
assert.ok(near.castShadow && !far.castShadow, 'the near trees cast, the far do not');
assert.ok([near, far].every((m) => !m.visible), 'nothing is drawn before the eye is known');
canopy.update(eye);
const drawnBy = (m) => m.geometry.instanceCount;
const card = (m, n) => Array.from(m.geometry.attributes.aCardA.data.array.subarray(n * CARD_FLOATS, (n + 1) * CARD_FLOATS));
assert.ok(canopy.stats.built === drawnBy(near) && drawnBy(near) >= small.filter((r) => Math.hypot(r.e, r.n) < 120).length,
  'the trees within the near ring are drawn casting');
assert.ok(drawnBy(near) < small.length, 'and only those');
assert.equal(canopy.stats.triangles, 2 * (drawnBy(near) + drawnBy(far)), 'two triangles a tree');
// THE TREE DOES NOT CHANGE when the wood takes it: a canopy tree's card is the card, and the mesh
// matrix, the wood gives the same tree in a pool slot.
const r0 = canopy.row(canopy.nearest(0, 2, 5, 1)[0]);
const s0 = stemOf(spec, r0.x, r0.z, r0.scale);
assert.ok(s0.h > 13 && s0.h < 24);
const mine = Array.from({ length: drawnBy(near) }, (_, n) => card(near, n)).find((c) => Math.abs(c[0] - r0.x) < 1e-3 && Math.abs(c[2] - r0.z) < 1e-3);
assert.ok(forest.place(3, r0.x, r0.y, r0.z, r0.scale, { variant: r0.variant }));
const woodCards = forest.group.getObjectByName('street-trees-cards');
const theirs = Array.from({ length: drawnBy(woodCards) }, (_, n) => card(woodCards, n)).find((c) => Math.abs(c[0] - r0.x) < 1e-3 && Math.abs(c[2] - r0.z) < 1e-3);
for (const k of [0, 1, 2, 3, 5, 6]) assert.ok(Math.abs(mine[k] - theirs[k]) < 1e-4, `card field ${k}: ${mine[k]} and ${theirs[k]}`);
assert.ok(forest.stats.stems === 10 && mine[4] > 0 && theirs[4] === 0, 'close to, the wood draws its mesh and hides its picture');
const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
let found = null;
for (let i = 0; i < forest.batches.shade.wood.instanceCount && !found; i++) {
  if (!forest.batches.shade.wood.getVisibleAt(i)) continue;
  forest.batches.shade.wood.getMatrixAt(i, m); m.decompose(p, q, sc);
  if (Math.abs(p.x - r0.x) < 1e-3 && Math.abs(p.z - r0.z) < 1e-3) found = { p: p.clone(), sc: sc.clone(), yaw: 2 * Math.atan2(q.y, q.w) };
}
assert.ok(found, 'the wood stands the mesh there');
assert.ok(Math.abs(found.p.y - mine[1]) < 1e-3 && Math.abs(found.sc.x - mine[4]) < 1e-3 && Math.abs(found.sc.y - mine[5]) < 1e-3
  && Math.abs(Math.sin((found.yaw - mine[3]) / 2)) < 1e-3, 'mesh and picture share foot, height, width and turn');
forest.park(3);
// Walking off, the mesh gives way to its picture over the dissolve, one share of the screen each.
assert.ok(forest.place(3, 0, 3.38, 0, 1, { variant: 0 }));
const cardAt = (x, z) => Array.from({ length: drawnBy(woodCards) }, (_, n) => card(woodCards, n)).find((c) => Math.abs(c[0] - x) < 1e-3 && Math.abs(c[2] - z) < 1e-3);
forest.update(new THREE.Vector3(0, 1.7, 30)); forest.settle();
forest.update(new THREE.Vector3(0, 1.7, 46), 0.016);
assert.equal(cardAt(0, 0)[4], 0, 'a mesh is held a few metres past its ring');
forest.update(new THREE.Vector3(0, 1.7, 52), 0.016);
assert.ok(forest.stats.fading > 0, 'past it they dissolve');
forest.update(new THREE.Vector3(0, 1.7, 52), 0.2);
const half = cardAt(0, 0);
assert.ok(half[4] > 0 && half[7] > 0.1 && half[7] < 0.9, `the picture comes in as the mesh goes out (${half[7]})`);
forest.settle(); forest.park(3);
forest.update(eye); forest.settle();

// Hold the clock as in a still or walk back to a stop at 120 Hz. The same
// crowns and shade must return, even across the 4 m sample and the dead band.
const shade = () => {
  const meshes = Object.values(forest.batches.shade).map(b =>
    Array.from({ length: b.instanceCount }, (_, i) => b.getVisibleAt(i) ? b.getGeometryIdAt(i) : null));
  const cards = Array.from({ length: drawnBy(woodCards) }, (_, i) => card(woodCards, i))
    .filter(c => c[4] > 0).sort((a, b) => a[0] - b[0]);
  return { meshes, cards, fading: forest.stats.fading };
};
const arrival = shade();
const step = (x, dt) => forest.update(new THREE.Vector3(x, 1.7, 0), dt);
step(7, 0);
assert.equal(forest.stats.fading, 0, 'a held clock cannot advance a dissolve');
step(2, 0);
step(0, 0);
assert.deepEqual(shade(), arrival, 'held return inside the last sample step');
step(45, 1 / 120);
step(0, 1 / 120);
assert.deepEqual(shade(), arrival, 'a jump does not import a previous street’s hysteresis');
for (const dir of [1, -1]) {
  for (let i = 1; i <= 960; i++) step(dir * Math.min(i, 960 - i) / 30, 1 / 120);
  for (let i = 0; i < 210; i++) step(0, 1 / 120);
  assert.deepEqual(shade(), arrival, 'a continuous walk eases back to the same shade');
}
step(7, 1 / 120);
assert.ok(forest.stats.fading > 0, 'a live walk still dissolves between levels');
step(7, 0);
assert.equal(forest.stats.fading, 0, 'holding mid-dissolve leaves no ghosts');
step(0, 0);
assert.deepEqual(shade(), arrival);

// The pool: the nearest trees go to the wood; the canopy puts them away.
const close = canopy.nearest(0, 2, 60, 4);
assert.equal(close.length, 4);
const dists = close.map((k) => Math.hypot(canopy.row(k).x, canopy.row(k).z - 2));
assert.deepEqual(dists, [...dists].sort((a, b) => a - b), 'nearest first');
close.forEach((k, slot) => { const r = canopy.row(k); assert.ok(forest.place(slot, r.x, r.y, r.z, r.scale, { variant: r.variant })); canopy.setPooled(k, true); });
canopy.flush();
assert.equal(canopy.stats.pooled, 4);
assert.equal(Array.from({ length: drawnBy(near) }, (_, n) => card(near, n)).filter((c) => c[4] === 0).length, 4, 'the canopy draws them no more');
forest.update(new THREE.Vector3(0.5, 1.7, 0.5)); forest.update(new THREE.Vector3(9, 1.7, 0)); forest.settle();
assert.equal(drawn(), 10, 'a placed slot is drawn by the wood');
assert.ok(forest.park(0) && !forest.park(0), 'a slot parks once');
canopy.setPooled(close[0], false); canopy.flush();
assert.equal(canopy.stats.pooled, 3);
forest.update(new THREE.Vector3(20, 1.7, 0)); forest.settle();
assert.equal(drawn(), 9, 'a parked slot is drawn no more');

// The fire: a tree it has been through is bare, and back when the fire is unset.
canopy.setBare((e) => e < 100);
assert.equal(canopy.stats.bare, small.filter((r) => r.e < 100).length);
assert.ok(Array.from({ length: drawnBy(near) }, (_, n) => card(near, n)).every((c) => (c[6] % 2 === 1) === (c[0] < 100)), 'a burnt tree draws its bare wood');
canopy.setBare(null);
assert.equal(canopy.stats.bare, 0);

// The eye far off: no far crowns are drawn.
canopy.update(new THREE.Vector3(5000, 2, 5000));
assert.ok(!drawnBy(near) && !drawnBy(far) && !near.visible, 'far from the street, no trees');
assert.equal(canopy.stats.triangles, 0);
canopy.dispose();
assert.equal(canopy.group.children.length, 0);

// The reach: past `reach` a tree is not drawn, and a walk refills the cells about the eye.
const wide = Array.from({ length: 600 }, (_, i) => ({ e: (i % 60) * 100, n: -Math.floor(i / 60) * 100, y: 3.38, variant: i % 12, scale: 0.9, young: false }));
const reach = createStreetCanopy({ rows: wide, spec, templates: kept, cards: forest.cards, rings: { far: 120 }, reach: 1200 });
const out = reach.group.children.find((x) => x.name === 'street-canopy-far');
reach.update(new THREE.Vector3(0, 2, 0));
const within = (r) => wide.filter((w) => Math.hypot(w.e, w.n) <= r).length;
assert.ok(drawnBy(out) >= within(1200) && drawnBy(out) < wide.length, `the far draw holds the cells within reach (${drawnBy(out)})`);
assert.ok(out.geometry.attributes.aCardA.data.array.length < wide.length * CARD_FLOATS, 'and room for no more than a fill can take');
reach.update(new THREE.Vector3(5900, 2, 900));
assert.ok(drawnBy(out) > 0 && drawnBy(out) < wide.length, 'the eye moved: the cells in reach are refilled');
const variants = () => Array.from({ length: drawnBy(out) }, (_, n) => Math.floor(card(out, n)[6] / 2));
const before = variants();
assert.equal(new Set(before).size, kept.length);
reach.setPooled(0, true); reach.flush();
reach.setBare(() => true);
assert.deepEqual(before, variants(), 'the pool and fire leave each tree its own picture');
reach.dispose(); forest.dispose();
const silent = [];
createStreetCanopy({ rows: small, spec, templates: kept, cards: null, rings: { far: 120 }, problems: silent });
assert.equal(silent.length, 1, 'a wood with no pictures is said, not drawn as nothing');

// T-4533: the committed rows' neighbours do not twin a crown. Per kind, a tree's nearest neighbour
// within 12 m sharing its drawn variant (of three, or two) is the stamp the owner saw on the house
// streets; dealt at random it is about one in three, dealt by spreadVariants it is rare.
const twins = (rs, vs, nv) => {
  const cell = new Map(), key = (x, z) => `${Math.floor(x / 12)},${Math.floor(z / 12)}`;
  rs.forEach((r, i) => { const k = key(r.e, r.n); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(i); });
  let same = 0, pairs = 0;
  rs.forEach((r, i) => {
    let best = -1, bd = 144;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const j of cell.get(key(r.e + dx * 12, r.n + dz * 12)) ?? []) {
      const d = (rs[j].e - r.e) ** 2 + (rs[j].n - r.n) ** 2;
      if (j !== i && d < bd) { bd = d; best = j; }
    }
    if (best >= 0) { pairs++; if (vs[best] % nv === vs[i] % nv) same++; }
  });
  return same / Math.max(1, pairs);
};
for (const nv of [3, 2]) {
  for (let s = 0; s < kinds.length; s++) {
    const rs = rows.filter((r) => r.species === s);
    const t0 = performance.now();
    const dealt = spreadVariants(rs.length, (i) => rs[i].e, (i) => rs[i].n, (i) => rs[i].variant, nv);
    const ms = performance.now() - t0;
    const was = twins(rs, rs.map((r) => r.variant), nv), now = twins(rs, dealt, nv);
    assert.ok(was > 0.2 && now < 0.05, `${kinds[s]} (${nv} crowns): nearest neighbours twin ${(now * 100).toFixed(1)} % (dealt at random ${(was * 100).toFixed(1)} %)`);
    assert.ok(dealt.every((v) => v < nv) && ms < 400, `${kinds[s]}: dealt in range, in ${ms.toFixed(0)} ms`);
    // A tree whose authored crown no near neighbour has keeps it.
    const kept = dealt.filter((v, i) => v === rs[i].variant % nv).length / rs.length;
    assert.ok(kept > 0.5, `${kinds[s]}: most trees keep their authored crown (${(kept * 100).toFixed(0)} %)`);
  }
}
assert.deepEqual([...spreadVariants(3, () => 0, () => 0, (i) => i + 5, 1)], [0, 0, 0], 'one crown: every tree has it');
console.log(`STREET CANOPY T-3885 PASS — ${rows.length} outer trees decoded; pool, pictures, reach and bare hold`);
