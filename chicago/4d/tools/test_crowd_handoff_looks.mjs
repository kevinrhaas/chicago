// SPDX-License-Identifier: GPL-3.0-or-later
// T-4318 (People H33): the same person on both sides of every hand-over. A crowd walker is drawn
// as a far card, then the shared middle body, then (near) a whole figure made by
// crowd-walkers.js, and back. test_crowd_crossings.mjs proves the stride, root and bundle carry
// across the near boundary; this proves the person's appearance does, on the real modules and the
// real 1871 people tables, on the CPU:
//
//  A. A sweep over every 1871 townsperson a fire or town crowd walker may be dressed as (and the
//     1904 Prairie people the fairs dress theirs as): the dress the whole figure is dealt
//     (human-wear.js wornDress on crowd-walkers.js figureAppearance, as humans.js reads it) is the
//     dress the shared body is dealt (as crowd.js looksOf reads it), slot for slot; and the
//     figure's looks record carries the complexion, hair colour and stature the crowd tinted
//     them by. Before T-4318 the figure was dealt by another key (its dress_of person's, or
//     `walker:<key>`) and given no complexion or hair colour, so more than a quarter of 1871 walkers
//     changed neckerchief, waistcoat or suit at the near hand-over, and all changed skin.
//  B. End to end, on real figures: a walker whose old dealing changed their clothes crosses the
//     near boundary (whole figure <-> middle body) and the far boundary (middle body <-> card)
//     twenty times each way, the eye reversing each time, at four frame rates. Every frame a tier
//     is drawn, its colours are compared with the others': the figure's own cloth (its material
//     colours), skin tint, hair colour and stature against the middle body's per-instance dress
//     row, skin, hair and scale; the card's dress deltas and scale against the middle body's.
//
// What this cannot show: pixels. Lighting, the dithered fade, silhouettes, the card bake's
// picture, patterns (fabric.js draws a figure's pattern; the crowd its mean) and hair strands
// need a GPU and a person looking; see the PR for what stays open.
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
const { buildCrowdBody, createCrowd, dressSlots, hash01, CROWD_SLOTS, CARD_SLOTS } = await import(new URL('js/crowd.js', web));
const { figureAppearance, figureRecord } = await import(new URL('js/crowd-walkers.js', web));
const { wornDress } = await import(new URL('js/human-wear.js', web));
const { bodyOf } = await import(new URL('js/human-menswear.js', web));
const { COMPLEXION_TINT } = await import(new URL('js/human-looks.js', web));
const { HAIR_COLOURS } = await import(new URL('js/human-hair-styles.js', web));
const { HumanActor } = await import(new URL('js/humans.js', web));
const { parseVariationKit } = await import(new URL('js/human-variation.js', web));
const GW = await import(new URL('js/garment-weather.js', web));  // T-4328
hooks.deregister();

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const folder = new URL('../assets/humans/web/', import.meta.url);
const load = (name) => fs.readFile(new URL(name, folder));
const table = async (name) => JSON.parse(await load(name)).persons;
const main = await table('hm08_variation_persons.json');
const own1871 = await table('hm08_variation_persons_1871.json');
const persons = { ...own1871, ...main };
const same = (a, b, eps = 1e-6) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) <= eps);

// ── A. the sweep ────────────────────────────────────────────────────────────────────────────
// A presence as crowd.js keeps one for a source's walker (fire-crowd.js, town-crowd-1871.js: the
// row's person is the walker's key, dress_of the townsperson they are dressed as).
function presence(key, assetId, who, extra = {}) {
  const looks = persons[who]?.looks ?? null;
  const drawn = looks?.complexion?.drawn || looks?.hair?.drawn ? { ...(looks.complexion?.drawn ? { complexion: { drawn: looks.complexion.drawn } } : {}),
    ...(looks.hair?.drawn ? { hair: { drawn: looks.hair.drawn } } : {}) } : null;
  return { key, assetId, dressOf: who, lookKey: who, ...extra, look: { scale: 0.97 + hash01(`h:${key}`) * 0.06, drawn } };
}
// What crowd.js looksOf deals the shared body (renderers/web/js/crowd.js, the `p.actor ?? {...}`
// it passes to looksOf for a source's walker) and what humans.js deals the whole figure crowd-walkers.js
// makes (HumanActor: personId null for an extra, id `walker:<key>`, appearance figureAppearance;
// humans.js reads the dress_of person's record).
const crowdSide = (p, scene) => wornDress(persons[p.dressOf ?? p.key]?.dress ?? null, { personId: p.key,
  instance: { scene, appearance: { asset_id: p.assetId, ...(scene === '1893' || scene === '1933' ? { dress_of: p.dressOf } : {}), ...(p.look1933 ? { look1933: p.look1933 } : {}), ...(p.wear ? { wear: p.wear } : {}) } } });
const figureSide = (appearance, p, scene) => wornDress((appearance.dress_of ? persons[appearance.dress_of] : null)?.dress ?? null,
  { personId: null, id: `walker:${p.key}`, instance: { scene: String(scene), appearance } });
// The appearance take() gave a walker's figure before T-4318, to show the sweep can see a change.
const before = (p) => ({ asset_id: p.assetId, ...(p.dressOf && p.dressOf !== p.key ? { dress_of: p.dressOf } : {}), ...(p.look1933 ? { look1933: p.look1933 } : {}), ...(p.wear ? { wear: p.wear } : {}) });
// The shared body's slots for the dress (crowd.js dressSlots), on a stand-in body with every slot
// a dress names, so a difference in any garment, piece hidden or hat shows.
function slotsOf(dress) {
  const names = new Set();
  for (const d of [dress, ...Object.values(dress?.seasons ?? {})]) for (const k of Object.keys(d?.colours ?? {})) names.add(k);
  const slots = [...names].sort().map((material) => ({ material, base: [0.5, 0.5, 0.5], meshes: [material], under: null }));
  return slots.length ? dressSlots({ slots }, dress, { season: 'summer' }) : null;
}
const sweep = { walkers: 0, changedBefore: 0, changed: 0, skinBefore: 0, skin: 0, stature: 0, beforeByScene: {} };
const ids1871 = Object.keys(persons).filter((k) => persons[k].scene === '1871' && persons[k].dress).sort();
const ids1904 = Object.keys(persons).filter((k) => k.startsWith('pa1904_') && persons[k].dress).sort();
ok(ids1871.length > 4000 && ids1904.length > 300, `the 1871 town and the 1904 Prairie people are read (${ids1871.length}, ${ids1904.length})`);
for (const [scene, ids, keyOf] of [
  ['1871', ids1871, (who, i) => `fire:c${i % 7}:${i}:${who.length % 5}`],
  ['1871', ids1871, (who, i) => `town:${i}:${who.length}`],
  ['1893', ids1904, (who, i) => `fair1893:${i}`],
  ['1933', ids1904, (who, i) => `stroll1933:${i}`],
]) {
  ids.forEach((who, i) => {
    const dress = persons[who].dress;
    const p = presence(keyOf(who, i), bodyOf(null, dress) ?? 'reynolds_mary_1904_maid', who);
    const want = JSON.stringify(slotsOf(crowdSide(p, scene)));
    const now = JSON.stringify(slotsOf(figureSide(figureAppearance(p), p, scene)));
    const was = JSON.stringify(slotsOf(figureSide(before(p), p, scene)));
    sweep.walkers++;
    if (now !== want) sweep.changed++;
    if (was !== want) { sweep.changedBefore++; sweep.beforeByScene[scene] = (sweep.beforeByScene[scene] ?? 0) + 1; }
    // The figure's looks record (crowd-walkers.js figureRecord) against what the crowd tinted.
    const rec = figureRecord(p)?.looks ?? {};
    const tint = (l) => [COMPLEXION_TINT[l?.complexion?.drawn] ?? null, HAIR_COLOURS[l?.hair?.drawn] ?? null];
    const looks = persons[who].looks;
    if (JSON.stringify(tint(rec)) !== JSON.stringify(tint(looks))) sweep.skin++;
    if (JSON.stringify(tint({ height_scale: p.look.scale })) !== JSON.stringify(tint(looks))) sweep.skinBefore++;
    if (rec.height_scale !== p.look.scale) sweep.stature++;
  });
}
console.log(JSON.stringify({ check: 'sweep', ...sweep }));
ok(sweep.changedBefore > 200, `the sweep sees the old hand-over change clothes (${sweep.changedBefore} of ${sweep.walkers} walkers before T-4318)`);
ok(sweep.changed === 0, `every walker's figure is dealt the dress its shared body wears (${sweep.changed} of ${sweep.walkers} differ)`);
ok(sweep.skinBefore > 1000 && sweep.skin === 0, `and is given the complexion and hair colour the crowd tinted (${sweep.skin} differ; ${sweep.skinBefore} before)`);
ok(sweep.stature === 0, 'and the stature the crowd drew them at');
// A source person's own looks (T-4404) are still the figure's, whole.
{
  const p = { ...presence('own:1', 'mahoney_patrick_1835', ids1871[0]), ownLooks: { complexion: { drawn: 'tan' }, eyes: { drawn: 'brown' } } };
  const rec = figureRecord(p, 1.01);
  ok(rec.looks.complexion.drawn === 'tan' && rec.looks.eyes.drawn === 'brown' && rec.looks.height_scale === 1.01, 'a source\'s own looks are passed whole, with the stature');
  ok(figureRecord({ key: 'x' }, undefined) === null, 'and nothing of theirs is no record');
  ok(figureAppearance(p).dress_key === 'own:1' && figureAppearance(p).dress_of === ids1871[0], 'the figure is dressed as its dress_of person, dealt by its own crowd key');
}

// ── B. end to end on real figures ─────────────────────────────────────────────────────────────
const loader = await gltfLoader();
const { buffer, byteOffset, byteLength } = await load('hm08_variation_kit.bin');
const kit = parseVariationKit(JSON.parse(await load('hm08_variation_kit.json')), buffer.slice(byteOffset, byteOffset + byteLength));
const variation = { kit, persons };
const asset = 'mahoney_patrick_1835';
const parse = async (n) => loader.parseAsync(geometryOnly(await load(`${asset}.lod${n}.glb`)), '');
const middle = await parse(3), near = await parse(1);
const nearSkin = new Map();
near.scene.traverse((o) => { if (o.isMesh && /^skin($|__)/.test(o.material?.name ?? '')) nearSkin.set(o.material.name, o.material.color.clone()); });
// Townspeople on this body whose old dealing changed their clothes at the near hand-over, and
// whose complexion and hair were not the figure's default: the cases the fix is for.
const chosen = ids1871.filter((who) => bodyOf(null, persons[who].dress) === asset && persons[who].looks?.complexion?.drawn && persons[who].looks?.hair?.drawn)
  .filter((who) => {
    const p = presence(`fire:b:${who}`, asset, who);
    return JSON.stringify(slotsOf(figureSide(before(p), p, '1871'))) !== JSON.stringify(slotsOf(crowdSide(p, '1871')));
  }).slice(0, 2);
ok(chosen.length === 2, `two townspeople on ${asset} whose clothes the old hand-over changed (${chosen.join(', ')})`);
const renderer = { getRenderTarget: () => null, getClearColor: (c) => c, getClearAlpha: () => 0, setRenderTarget() {}, setClearColor() {}, render() {} };
// The middle body's per-instance dress texture (crowd.js midMaterial's uDress), as the GPU gets it.
function dressTexture(mesh) {
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  mesh.material.onBeforeCompile(shader, null);
  return shader.uniforms.uDress.value;
}
// fabric.js's far mean of each pattern kind (human-finery.js PATTERNS: 1 stripe .. 9 windowpane),
// read from the shader itself, in the order its branches test the kind.
const fabricSrc = await fs.readFile(new URL('js/fabric.js', web), 'utf8');
const open = 'float cover = 0.0, mean = 0.0;';
const branches = fabricSrc.slice(fabricSrc.indexOf(open) + open.length, fabricSrc.indexOf('cover = mix( mean, cover, fade )'));
const FABRIC_MEAN = [...branches.matchAll(/mean = ([0-9.]+);/g)].map((m) => Number(m[1]));
ok(FABRIC_MEAN.length === 9, `fabric.js draws nine patterns' means (${FABRIC_MEAN.join(', ')})`);
const log = [];
async function walk(who, i) {
  const key = `fire:h33:${i}`;
  const body = buildCrowdBody(middle);
  const problems = [];
  const assets = { async acquire() { return middle; }, release() {}, async variation() { return variation; } };
  const start = -300 * hash01('p:' + key);
  const list = [{ person: key, asset_id: asset, dress_of: who, path: [[start, -45], [start + 300, -45]], minute: 1, pace: 1.3, d: 45, far: true }];
  let actor = null, ready = 0;
  const humans = {
    assets, shown: true, actors: [],
    createActor(instance, options) {
      actor = new HumanActor({ instance, assets, ...options });
      // Control the stream's arrival, as test_crowd_crossings.mjs does; keep the build's own dress and looks.
      actor.setLod = async () => {};
      actor.interimFor = () => {};
      ready = 2;
      return actor;
    },
  };
  const layer = createCrowd({ humans, problems, renderer, tier: 'full', scene: '1871' });
  layer.addSource({ outdoors: () => list });
  const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 3000);
  let e = 0;
  const seen = { whole: 0, mid: 0, card: 0, entries: 0, exits: 0, toCard: 0, fromCard: 0, missing: 0, outfit: 0, skin: 0, hair: 0, stature: 0, cardDress: 0, cardScale: 0, slotsCompared: 0 };
  let prev = null, midLook = null, figureLook = null;
  const slots = body.slots.slice(0, CROWD_SLOTS);
  // The figure's drawn colours: each visible mesh's material, by name.
  function figureColours() {
    const out = new Map();
    actor.body.scene.traverse((o) => {
      if (!o.isMesh || o.visible === false || !o.material?.name) return;
      for (let q = o.parent; q; q = q.parent) if (q.visible === false) return;
      if (out.has(o.material.name)) return;
      // A patterned cloth is drawn far off as its mean (fabric.js fades the figure to it before it
      // can alias; the crowd draws that mean): the ground mixed toward the figure's colour.
      const f = o.material.userData?.chiFinery, c = o.material.color.toArray();
      const k = f?.pat?.[0] > 0 ? FABRIC_MEAN[f.pat[0] - 1] * f.pat[2] : 0;
      const drawn = c.map((x, i) => x + (f?.patRgb?.[i] - x) * k || x);
      // T-4328: and as the person's weather leaves it, on average (garment-weather.js), which the
      // middle body and the card draw from the same state.
      const g = actor.garmentWeather?.garment(o.material.name);
      out.set(o.material.name, g ? GW.weatheredColour(g, drawn) : drawn);
    });
    return out;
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
    seen.whole += whole; seen.mid += mid; seen.card += card;
    const matrix = new THREE.Matrix4();
    if (mid) {
      mesh.getMatrixAt(0, matrix);
      e = matrix.elements[12];
      const a = mesh.geometry.attributes, tex = dressTexture(mesh), row = a.iA.getY(0);
      const dress = Array.from(tex.image.data.slice(row * CROWD_SLOTS * 4, (row + 1) * CROWD_SLOTS * 4));
      midLook = { dress, skin: [a.iSkin.getX(0), a.iSkin.getY(0), a.iSkin.getZ(0)], hair: [a.iHair.getX(0), a.iHair.getY(0), a.iHair.getZ(0)],
        scale: new THREE.Vector3().setFromMatrixColumn(matrix, 1).length() };
    }
    if (whole) {
      e = actor.root.position.x;
      if (!figureLook) {
        const colours = figureColours(), skin = new Map();
        for (const [name, c0] of nearSkin) { const c = colours.get(name); if (c) skin.set(name, c.map((x, k) => x / c0.toArray()[k])); }
        figureLook = { colours, skin, hair: HAIR_COLOURS[actor.appearanceRecord?.looks?.hair?.drawn] ?? null, height: actor.variation?.height };
      }
    }
    if (card) {
      const g = cards.geometry, cardDress = [];
      for (let k = 0; k < Math.min(CARD_SLOTS, slots.length); k++) {
        const c = g.attributes[`iC${k}`];
        cardDress.push([c.getX(0), c.getY(0), c.getZ(0)]);
      }
      if (midLook) {
        // The card is the body's picture with the person's own deltas on its slots: base + delta
        // is their colour wherever the middle body draws their own (flag 1).
        cardDress.forEach((d, k) => {
          const o = k * 4;
          if (midLook.dress[o + 3] > 0.5 && !same(slots[k].base.map((b, c) => b + d[c]), midLook.dress.slice(o, o + 3), 1e-5)) seen.cardDress++;
          else if (!(midLook.dress[o + 3] > 0.5) && !same(d, [0, 0, 0])) seen.cardDress++;
        });
        if (Math.abs(g.attributes.iCell.getX(0) - midLook.scale) > 1e-5) seen.cardScale++;
      }
    }
    // Compare the whole figure with the middle body whenever both are known: every frame either
    // is drawn, and so at each hand-over in both directions.
    if ((whole || mid) && figureLook && midLook) {
      slots.forEach((sl, k) => {
        const o = k * 4;
        if (!(midLook.dress[o + 3] > 0.5)) return;
        const c = figureLook.colours.get(sl.material);
        if (!c) return;                       // hidden on the figure: the crowd draws what it covers
        seen.slotsCompared++;
        if (!same(c, midLook.dress.slice(o, o + 3), 2e-3)) { seen.outfit++; if (seen.outfit < 3) console.log('outfit', who, sl.material, c, midLook.dress.slice(o, o + 3)); }
      });
      for (const ratio of figureLook.skin.values()) if (!same(ratio, midLook.skin, 2e-3)) seen.skin++;
      if (!figureLook.hair || !same(figureLook.hair, midLook.hair)) seen.hair++;
      if (!(Math.abs(figureLook.height - midLook.scale) < 1e-6)) seen.stature++;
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
  // Let the shared body load and bake before measuring (its first frames draw nothing yet).
  frame(45, 1 / 60, false);
  await new Promise((r) => setImmediate(r));
  for (let k = 0; k < 24; k++) frame(45, 1 / 60, false);
  // T-4325: the feet still move at 120 Hz. The same person's unchanging
  // colours do not need another upload. A weather change does, even
  // though the colour sampler reuses its own array in place.
  const mesh = layer.group.getObjectByName('crowd_mid'), dress = dressTexture(mesh);
  const { iSkin, iHair, iA, iStep } = mesh.geometry.attributes;
  const uploads = () => [dress.version, iSkin.version, iHair.version, iStep.version];
  frame(45, 1 / 120, false);
  const dry = dress.image.data.slice(), held = uploads(), phase = iA.version;
  frame(45, 1 / 120, false);
  assert.deepEqual(uploads(), held);
  ok(mesh.count === 1 && iA.version > phase, 'the walker advances with the same looks');
  GW.stepGarmentWeather(0, { falling: true, precip: 'rain', intensity: 1, wet: 1 }, { snap: true });
  frame(45, 1 / 120, false);
  ok(dress.version > held[0], 'a weather change uploads the new dress');
  assert.notDeepEqual(dress.image.data, dry);
  GW.stepGarmentWeather(0, null, { snap: true });
  frame(45, 1 / 120, false);
  assert.deepEqual(dress.image.data, dry);
  const repeats = 20;
  for (let r = 0; r < repeats; r++) {
    const dt = [1 / 30, 1 / 60, 1 / 120, 0.05][r % 4];
    for (let k = 0; k < 8; k++) frame(25, dt);           // in: a whole figure
    for (let k = 0; k < 6; k++) frame(45, dt);           // out: the middle body again
    // Out past the middle tier's far edge in 5 m steps (no read is a cut), held while the card
    // takes over, and back (the eye reversing).
    for (let d = 50; d <= 130; d += 5) frame(d, dt);
    for (let k = 0; k < Math.ceil(1.2 / dt); k++) frame(130, dt);
    for (let d = 125; d >= 45; d -= 5) frame(d, dt);
    for (let k = 0; k < Math.ceil(1.2 / dt); k++) frame(45, dt);
  }
  layer.dispose();
  body.geometry.dispose(); body.vat.dispose();
  const result = { who, ...seen };
  log.push(result);
  console.log(JSON.stringify(result));
  ok(seen.missing === 0, `${who}: drawn in some tier every frame (${seen.missing} missing)`);
  ok(seen.entries === repeats && seen.exits === repeats, `${who}: twenty hand-overs each way at the near boundary (${seen.entries} in, ${seen.exits} out)`);
  ok(seen.toCard >= repeats && seen.fromCard >= repeats, `${who}: and twenty each way at the far one (${seen.toCard} to the card, ${seen.fromCard} back)`);
  ok(seen.slotsCompared > 1000, `${who}: the figure's cloth compared with the middle body's (${seen.slotsCompared} slot-frames)`);
  ok(seen.outfit === 0, `${who}: the figure wears the middle body's colours in every garment (${seen.outfit} differ)`);
  ok(seen.skin === 0 && seen.hair === 0, `${who}: and its skin and hair (${seen.skin}, ${seen.hair} differ)`);
  ok(seen.stature === 0, `${who}: at the same stature`);
  ok(seen.cardDress === 0 && seen.cardScale === 0, `${who}: the card wears the middle body's dress at its scale (${seen.cardDress}, ${seen.cardScale} differ)`);
}
for (const [i, who] of chosen.entries()) await walk(who, i);
console.log(`test_crowd_handoff_looks: PASS (${checks} checks)`);
