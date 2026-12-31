// SPDX-License-Identifier: GPL-3.0-or-later
// T-4317 (People H32), T-3553 P6: "a set-down basket still shows in the crowd". The 1904 errand
// body (nelson_christine_1904_errand) carries a willow market basket with a cloth over it in the
// left hand. Ten Prairie Avenue maids are drawn on that body with the basket set down (their dress
// `hide`s it): the whole figure hides its mesh (human-looks.js dressCloth), but the crowd's shared
// body could not leave a piece out, only draw it in what it covers. The basket covers nothing, so
// it showed in the middle tier as a skin-coloured basket with a navy cloth (its `under` was the
// hand), and vanished at the hand-over to the whole figure. The whole figure itself still took the
// wardrobe's basket hold: an empty fist held out at the side where no basket was.
//
// This proves, on the real modules, the real errand body and the real 1904 people tables, on the
// CPU (deterministic; no clock, no random):
//  A. The bake: the basket and its cloth are `carried` slots that keep their own points, so leaving
//     them out leaves no hole in the skirt or the hand. Every triangle that touches a carried point
//     is wholly carried (before: other layers' triangles reached into the basket's points). In
//     every frame of the walk and the idle the basket rides with the hand (contact held: its offset
//     from the hand round its handle moves less than CONTACT_SLIP_M) and never goes through the
//     ground.
//  B. The dress: every one of the ten maids, in every season, dealt as crowd.js deals the shared
//     body, leaves the basket and cloth out (dressSlots flag 2); every other slot is exactly what it
//     was. Before, all ten drew it. A dress that keeps the basket draws it.
//  C. End to end through the hand-over, ten crossings each way of the near and far boundaries at
//     four frame rates, a maid and a carrier on real figures: whenever the whole figure or the
//     middle body is drawn, the basket the one shows is the basket the other shows (none for the
//     maid, one for the carrier: no pop, never two); the whole figure holds a basket exactly when
//     it has one (no empty fist); the carrier's basket handle stays in the hand (within
//     HAND_REACH_M of the hand bone) and the basket above the ground in every frame it is whole.
//
//  D. The far card (T-4317 H32 review 2026-12-24, "the far card still shows the basket"): a card
//     was one picture a body, so past MID's far edge every errand figure carried the basket. A
//     dress that leaves slots out now draws its card from a row of its own, baked with exactly
//     those slots discarded (bake material uGone): the maid's card row is baked with the basket
//     and cloth gone and never without; the carrier's is the body's own row, baked with nothing
//     gone; neither card is drawn before its row is whole.
//
// What this cannot show: pixels. The discards (vCrowdGone, in the middle body and in the bake)
// are read from the shader source, not drawn here (tools/qa_crowd_card_basket.mjs draws them);
// and how the maid's arm hangs without the basket is the walk clip's (baked into the asset).
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';

const web = new URL('../renderers/web/', import.meta.url);
const three = new URL('vendor/three-0.185.1/', web);
const hooks = registerHooks({
  resolve(spec, ctx, next) {
    if (spec === 'three') return { url: new URL('three.module.js', three).href, shortCircuit: true };
    if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), three).href, shortCircuit: true };
    return next(spec, ctx);
  },
});
const THREE = await import(new URL('three.module.js', three));
const { buildCrowdBody, createCrowd, dressSlots, hash01, CROWD_SLOTS, CARD_SLOTS, WALK_FRAMES } = await import(new URL('js/crowd.js', web));
const { CARRIED_PIECE } = await import(new URL('js/crowd-body.js', web));
const { wornDress } = await import(new URL('js/human-wear.js', web));
const { HumanActor } = await import(new URL('js/humans.js', web));
const { parseVariationKit } = await import(new URL('js/human-variation.js', web));
hooks.deregister();

const CONTACT_SLIP_M = 0.02;     // the basket's offset from the hand round its handle, frame to frame
const HAND_GAP_M = 0.06;         // the handle's top to the nearest point of that hand, any frame
const HAND_REACH_M = 0.12;       // the whole figure's handle top to its hand bone
const GROUND_M = -0.01;
const SEASONS = ['summer', 'spring', 'fall', 'winter'];
const ASSET = 'nelson_christine_1904_errand';

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const folder = new URL('../assets/humans/web/', import.meta.url);
const load = (name) => fs.readFile(new URL(name, folder));
const table = async (name) => JSON.parse(await load(name)).persons;
const persons = { ...(await table('hm08_variation_persons_1871.json')), ...(await table('hm08_variation_persons.json')) };
const loader = await gltfLoader();
const parse = async (n) => loader.parseAsync(geometryOnly(await load(`${ASSET}.lod${n}.glb`)), '');
const middle = await parse(3), near = await parse(1);

// ── A. the bake ─────────────────────────────────────────────────────────────────────────────
const body = buildCrowdBody(middle);
const carriedSlots = body.slots.map((s, k) => (s.carried ? k : -1)).filter((k) => k >= 0);
const slotName = (k) => body.slots[k].material;
ok(carriedSlots.map(slotName).sort().join() === 'accessory__basket_cloth,accessory__market_basket',
  `the basket and its cloth, and nothing else, are carried slots (${carriedSlots.map(slotName).join(', ')})`);
ok(carriedSlots.every((k) => k >= CARD_SLOTS), `neither is one of the card's ${CARD_SLOTS} slots (slots ${carriedSlots.join(', ')}): the card stays one picture`);
const carriedPoint = (r) => carriedSlots.includes(body.slotOf[r]);
function mixedTriangles(b, isCarried) {
  const idx = b.geometry.index.array;
  let mixed = 0, carried = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const n = isCarried(idx[t]) + isCarried(idx[t + 1]) + isCarried(idx[t + 2]);
    if (n === 3) carried++;
    else if (n > 0) mixed++;
  }
  return { mixed, carried };
}
const tri = mixedTriangles(body, carriedPoint);
// Before: the same body with the basket's materials not taken as carried (renamed out of the
// pattern), as every body was baked before T-4317.
const renamed = await parse(3);
renamed.scene.traverse((o) => {
  if (!o.isMesh || !CARRIED_PIECE.test(o.material?.name ?? '')) return;
  o.material = o.material.clone();
  o.material.name = o.material.name.replace('basket', 'bskt');
});
const old = buildCrowdBody(renamed);
const oldSlots = old.slots.map((s, k) => (/bskt/.test(s.material) ? k : -1)).filter((k) => k >= 0);
const oldTri = mixedTriangles(old, (r) => oldSlots.includes(old.slotOf[r]));
console.log(JSON.stringify({ check: 'bake', reps: body.reps, repsBefore: old.reps, carriedTriangles: tri.carried, mixed: tri.mixed, mixedBefore: oldTri.mixed,
  underBefore: oldSlots.map((k) => [old.slots[k].material, old.slots[k].under]) }));
ok(oldTri.mixed > 0, `before, ${oldTri.mixed} triangles of the skirt, hand or cuff reached into the basket's points (leaving it out would tear them)`);
ok(tri.carried > 40 && tri.mixed === 0, `now every triangle touching the basket is the basket's own (${tri.carried} carried, ${tri.mixed} mixed)`);
ok(body.reps - old.reps < 40, `keeping its own points costs ${body.reps - old.reps} points of ${old.reps}`);

// Contact held, in every frame of the walk and the idle (VAT: frame f, point r at (f * reps + r)).
const half = (i) => THREE.DataUtils.fromHalfFloat(body.vat.image.data[i]);
const at = (f, r) => [0, 1, 2].map((c) => half((f * body.reps + r) * 4 + c));
const basketPts = [], skinPts = [];
for (let r = 0; r < body.reps; r++) {
  if (body.slotOf[r] >= 0 && slotName(body.slotOf[r]) === 'accessory__market_basket') basketPts.push(r);
  else if ((body.geometry.attributes.aRegion.array[r] % 4) === 1) skinPts.push(r);
}
const idle = WALK_FRAMES;
const restOf = (r) => at(idle, r);
const top = Math.max(...basketPts.map((r) => restOf(r)[1]));
const handle = basketPts.filter((r) => restOf(r)[1] > top - 0.03);
const hc = (f, pts) => [0, 1, 2].map((c) => pts.reduce((s, r) => s + at(f, r)[c], 0) / pts.length);
const handleAt = hc(idle, handle);
const hand = skinPts.filter((r) => Math.hypot(...restOf(r).map((x, c) => x - handleAt[c])) < 0.1);
ok(handle.length >= 3 && hand.length >= 3, `the handle's top (${handle.length} points) and the hand round it (${hand.length} points) are found`);
const offset0 = hc(idle, basketPts).map((x, c) => x - hc(idle, hand)[c]);
let slip = 0, gap = 0, lowest = Infinity;
for (let f = 0; f <= WALK_FRAMES; f++) {
  const o = hc(f, basketPts).map((x, c) => x - hc(f, hand)[c]);
  slip = Math.max(slip, Math.hypot(...o.map((x, c) => x - offset0[c])));
  const h = hc(f, handle);
  gap = Math.max(gap, Math.min(...hand.map((r) => Math.hypot(...at(f, r).map((x, c) => x - h[c])))));
  for (const r of basketPts) lowest = Math.min(lowest, at(f, r)[1]);
}
console.log(JSON.stringify({ check: 'contact', frames: WALK_FRAMES + 1, slip: +slip.toFixed(4), gap: +gap.toFixed(4), lowest: +lowest.toFixed(4) }));
ok(slip < CONTACT_SLIP_M, `in all ${WALK_FRAMES + 1} frames the basket rides with the hand (slip ${slip.toFixed(3)} m < ${CONTACT_SLIP_M})`);
ok(gap < HAND_GAP_M, `and its handle stays in the hand (gap at most ${gap.toFixed(3)} m)`);
ok(lowest > GROUND_M, `and it never goes through the ground (lowest ${lowest.toFixed(3)} m)`);

// ── B. the dress ────────────────────────────────────────────────────────────────────────────
const maids = Object.keys(persons).filter((k) => (persons[k].dress?.hide ?? []).includes('market_basket')).sort();
ok(maids.length === 10, `the ten maids with the basket set down are read (${maids.length})`);
const before = { ...body, slots: body.slots.map(({ carried, ...s }) => s) };
const actorOf = (key) => ({ personId: key, instance: { scene: '1904', appearance: { asset_id: ASSET } } });
let drawnBefore = 0, changedOther = 0, leftOut = 0, cases = 0;
for (const who of maids) for (const season of SEASONS) {
  const dress = wornDress(persons[who].dress, actorOf(who));
  const now = dressSlots(body, dress, { season }), was = dressSlots(before, dress, { season });
  cases++;
  for (let k = 0; k < Math.min(CROWD_SLOTS, body.slots.length); k++) {
    const o = k * 4;
    if (carriedSlots.includes(k)) {
      if (now[o + 3] === 2) leftOut++;
      if (!(was?.[o + 3] > 1.5)) drawnBefore++;
    } else if ([0, 1, 2, 3].some((c) => (now?.[o + c] ?? 0) !== (was?.[o + c] ?? 0))) changedOther++;
  }
}
ok(drawnBefore === cases * carriedSlots.length, `before, every maid's basket and cloth were drawn in the crowd (${drawnBefore} of ${cases * carriedSlots.length})`);
ok(leftOut === cases * carriedSlots.length, `now every maid in every season leaves them out (${leftOut} of ${cases * carriedSlots.length})`);
ok(changedOther === 0, `and every other slot is exactly as it was (${changedOther} differ)`);
const kept = dressSlots(body, wornDress(null, actorOf('carrier')), { season: 'summer' });
ok(carriedSlots.every((k) => !(kept?.[k * 4 + 3] > 1.5)), 'a dress that keeps the basket draws it');


// ── C. end to end through the hand-over ────────────────────────────────────────────────────
const { buffer, byteOffset, byteLength } = await load('hm08_variation_kit.bin');
const kit = parseVariationKit(JSON.parse(await load('hm08_variation_kit.json')), buffer.slice(byteOffset, byteOffset + byteLength));
const variation = { kit, persons };
// D: every atlas picture the bake draws, by row, with the slots its bake left out.
let target = null, baking = null;
const renderer = { getRenderTarget: () => null, getClearColor: (c) => c, getClearAlpha: () => 0, setRenderTarget(t) { target = t; }, setClearColor() {},
  render(scene) {
    if (target?.texture?.name !== 'crowd_atlas' || !baking) return;
    const mesh = scene.children[0];
    if (!baking.gone) {
      const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader };
      mesh.material.onBeforeCompile(sh, null);
      baking.gone = sh.uniforms.uGone ?? { value: new THREE.Vector4(-1, -1, -1, -1) };  // dev before T-4317's card: none
      baking.shader = sh;
    }
    const row = target.viewport.y / 64, gone = baking.gone.value.toArray().filter((k) => k >= 0).sort((a, b) => a - b).join();
    const at = baking.rows.get(row) ?? new Set();
    at.add(gone); baking.rows.set(row, at);
  } };
// The middle body's material as the GPU gets it (crowd.js midMaterial's onBeforeCompile).
function compiled(mesh) {
  const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  mesh.material.onBeforeCompile(s, null);
  return s;
}
const shownOf = (o) => { for (let q = o; q; q = q.parent) if (q.visible === false) return false; return true; };
const log = [];
let shaderRead = false;
async function walk(label, who, i) {
  const key = `h32:basket:${i}`;
  const problems = [];
  const assets = { async acquire() { return middle; }, release() {}, async variation() { return variation; } };
  const start = -300 * hash01('p:' + key);
  const list = [{ person: key, asset_id: ASSET, ...(who ? { dress_of: who } : {}), path: [[start, -45], [start + 300, -45]], minute: 1, pace: 1.3, d: 45, far: true }];
  let actor = null, ready = 0;
  const humans = {
    assets, shown: true, actors: [],
    createActor(instance, options) {
      actor = new HumanActor({ instance, assets, ...options });
      actor.setLod = async () => {};
      actor.interimFor = () => {};
      ready = 2;
      return actor;
    },
  };
  const layer = createCrowd({ humans, problems, renderer, tier: 'full', scene: '1904' });
  baking = { rows: new Map(), gone: null, shader: null };
  const cardRows = new Set();
  layer.addSource({ outdoors: () => list });
  const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 3000);
  let e = 0;
  const seen = { whole: 0, mid: 0, card: 0, entries: 0, exits: 0, toCard: 0, fromCard: 0, missing: 0, compared: 0, pop: 0, emptyFist: 0, handGap: 0, ground: 0, wholeBaskets: 0, midBaskets: 0 };
  let prev = null, midBasket = null, wholeBasket = null, maxGap = 0, minY = Infinity;
  const v = new THREE.Vector3(), hb = new THREE.Vector3();
  function figureBasket() {
    const meshes = [];
    actor.body.scene.traverse((o) => { if (o.isMesh && CARRIED_PIECE.test(o.material?.name ?? '')) meshes.push(o); });
    const shown = meshes.filter(shownOf);
    return { meshes, shown };
  }
  function frame(dist, dt, measure = true) {
    camera.position.set(e, 1.6, 45 - dist);
    camera.lookAt(e, 1.6, 45); camera.updateMatrixWorld();
    if (actor && !actor.disposed && !actor.body && --ready <= 0) actor.show(actor.build(near, 1, variation));
    layer.update(dt, camera);
    assert.deepEqual(problems, []);
    const mesh = layer.group.getObjectByName('crowd_mid'), cards = layer.group.getObjectByName('crowd_cards');
    const whole = !!(actor && !actor.disposed && actor.body && actor.root.visible);
    const mid = (mesh?.count || 0) > 0, card = (cards?.geometry.instanceCount || 0) > 0 && cards.visible !== false;
    if (!measure) return;
    if (!whole && !mid && !card) { seen.missing++; return; }
    if (card) {
      const sc = compiled(cards);
      const row = cards.geometry.attributes.iCell.getY(0) / sc.uniforms.uGrid.value.x;
      cardRows.add(row);
      if (!baking.rows.has(row)) seen.cardUnbaked = (seen.cardUnbaked ?? 0) + 1;
    }
    seen.whole += whole; seen.mid += mid; seen.card += card;
    if (mid) {
      const m = new THREE.Matrix4();
      mesh.getMatrixAt(0, m);
      e = m.elements[12];
      const s = compiled(mesh);
      if (!shaderRead) {
        ok(/own\.a > 1\.5\) vCrowdGone = 1\.0/.test(s.vertexShader) && /if \(vCrowdGone > 0\.5 \|\|/.test(s.fragmentShader),
          'the middle body\'s shader leaves out a slot flagged 2 (vertex sets vCrowdGone, fragment discards)');
        shaderRead = true;
      }
      const dress = s.uniforms.uDress.value.image.data, row = mesh.geometry.attributes.iA.getY(0);
      midBasket = carriedSlots.filter((k) => !(dress[(row * CROWD_SLOTS + k) * 4 + 3] > 1.5)).length > 0;
      seen.midBaskets += midBasket;
    }
    if (whole) {
      e = actor.root.position.x;
      actor.root.updateMatrixWorld(true);
      const { meshes, shown } = figureBasket();
      wholeBasket = shown.length > 0;
      seen.wholeBaskets += wholeBasket;
      if (!!actor.actions?.basket !== wholeBasket) seen.emptyFist++;
      if (wholeBasket) {
        // The handle's top (the highest skinned point of the basket) against the hand bone.
        const handBone = actor.body.scene.getObjectByName('hand_l');
        handBone.getWorldPosition(hb);
        let topY = -Infinity, topP = null;
        const basket = meshes.find((o) => /market_basket/.test(o.material.name));
        basket.skeleton?.update();
        const n = basket.geometry.attributes.position.count;
        for (let j = 0; j < n; j += 3) {
          basket.getVertexPosition(j, v).applyMatrix4(basket.matrixWorld);
          if (v.y > topY) { topY = v.y; topP = v.clone(); }
          minY = Math.min(minY, v.y - actor.root.position.y);
        }
        const g = topP.distanceTo(hb);
        maxGap = Math.max(maxGap, g);
        if (g > HAND_REACH_M) seen.handGap++;
      }
    }
    if ((whole || mid) && wholeBasket !== null && midBasket !== null) {
      seen.compared++;
      if (wholeBasket !== midBasket) seen.pop++;
    }
    const tierNow = whole ? 'whole' : mid ? 'mid' : 'card';
    if (prev && prev !== tierNow) {
      if (tierNow === 'whole') seen.entries++;
      if (prev === 'whole') seen.exits++;
      if (tierNow === 'card') seen.toCard++;
      if (prev === 'card') seen.fromCard++;
    }
    prev = tierNow;
  }
  frame(45, 1 / 60, false);
  await new Promise((r) => setImmediate(r));
  for (let k = 0; k < 24; k++) frame(45, 1 / 60, false);
  const repeats = 10;
  for (let r = 0; r < repeats; r++) {
    const dt = [1 / 30, 1 / 60, 1 / 120, 0.05][r % 4];
    for (let k = 0; k < 8; k++) frame(25, dt);           // in: a whole figure
    for (let k = 0; k < 6; k++) frame(45, dt);           // out: the middle body again
    for (let d = 50; d <= 130; d += 5) frame(d, dt);     // out to the card
    for (let k = 0; k < Math.ceil(1.2 / dt); k++) frame(130, dt);
    for (let d = 125; d >= 45; d -= 5) frame(d, dt);     // and back
    for (let k = 0; k < Math.ceil(1.2 / dt); k++) frame(45, dt);
  }
  layer.dispose();
  const bakes = Object.fromEntries([...cardRows].map((r) => [r, [...(baking.rows.get(r) ?? [])]]));
  const bakeSrc = baking.shader;
  const result = { label, who, ...seen, cardRows: bakes, maxGap: +maxGap.toFixed(4), minY: Number.isFinite(minY) ? +minY.toFixed(4) : null, wholeBasket, midBasket };
  log.push(result);
  console.log(JSON.stringify(result));
  ok(seen.missing === 0, `${label}: drawn in some tier every frame (${seen.missing} missing)`);
  ok(seen.entries === repeats && seen.exits === repeats, `${label}: ten hand-overs each way at the near boundary (${seen.entries} in, ${seen.exits} out)`);
  ok(seen.toCard >= repeats && seen.fromCard >= repeats, `${label}: and ten each way at the far one (${seen.toCard}, ${seen.fromCard})`);
  ok(seen.compared > 500, `${label}: the figure's basket compared with the middle body's (${seen.compared} frames)`);
  ok(seen.pop === 0, `${label}: the same basket on both sides of every hand-over (${seen.pop} frames differ)`);
  ok(seen.emptyFist === 0, `${label}: the whole figure holds a basket exactly when it has one (${seen.emptyFist} frames differ)`);
  ok(cardRows.size === 1, `${label}: one card row through every far crossing (${[...cardRows].join(', ')})`);
  ok(!seen.cardUnbaked, `${label}: no card drawn from a row not yet baked (${seen.cardUnbaked ?? 0} frames)`);
  ok(bakeSrc && /uniform vec4 uGone/.test(bakeSrc.vertexShader) && /if \(vCrowdGone > 0\.5\) discard;/.test(bakeSrc.fragmentShader),
    `${label}: the bake's shader leaves out the slots in uGone (vertex reads them, fragment discards)`);
  return result;
}
const maid = await walk('maid', maids[0], 0);
ok(maid.wholeBaskets === 0 && maid.midBaskets === 0, `the maid shows no basket as whole figure or middle body (${maid.wholeBaskets}, ${maid.midBaskets} frames)`);
const want = [...carriedSlots].sort((a, b) => a - b).join();
ok(Object.values(maid.cardRows).every((g) => g.length === 1 && g[0] === want),
  `the maid's far card row is baked only with the basket and cloth left out (${JSON.stringify(maid.cardRows)}, want slots ${want})`);
const carrier = await walk('carrier', null, 1);
ok(carrier.wholeBaskets === carrier.whole && carrier.midBaskets === carrier.mid, `the carrier shows hers in every frame of both (${carrier.wholeBaskets}/${carrier.whole}, ${carrier.midBaskets}/${carrier.mid})`);
ok(Object.values(carrier.cardRows).every((g) => g.length === 1 && g[0] === ''),
  `the carrier's far card is the body's own row, baked with nothing left out (${JSON.stringify(carrier.cardRows)})`);
ok(carrier.handGap === 0, `and its handle stays in her hand in every whole frame (at most ${carrier.maxGap} m from the hand bone, < ${HAND_REACH_M})`);
ok(carrier.minY > GROUND_M, `and above the ground (lowest ${carrier.minY} m)`);
body.geometry.dispose(); body.vat.dispose(); old.geometry.dispose(); old.vat.dispose();
console.log(`test_crowd_basket: PASS (${checks} checks)`);
