#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4291 (People H05) — A STRONG COMPUTER'S PEOPLE TAKE THEIR OWN BUDGET ON THE EXISTING ULTRA,
 * AND SWITCHING BACK RESTORES FULL, BALANCED AND LIGHT EXACTLY.
 *
 * Holds device-profile.js resolvePeopleBudget, humans.js's budget hooks and human-hair-dynamics.js's
 * groom caps to the ticket's rules, in node, on the real code (no copy of a rule):
 *
 *   1. ELIGIBILITY. Only a strong computer offered Ultra (ultra.js ultraEligible), drawing Ultra at
 *      Full outside a headset, takes PEOPLE_ULTRA; a phone or any touch device never does, whatever
 *      its class or a stored Ultra; every other case is the one fallback, the tier's own people,
 *      with its reason.
 *   2. EXPOSED. humanPeopleBudget(tier) gives the numbers the figures are actually drawn by, and they
 *      are humans.js's and human-hair-dynamics.js's own constants wherever Ultra's is not in force.
 *   3. ROUND TRIP. Ultra's people on and off again leave every tier's budget, the pose stride, the
 *      shadows, the groom and the face pages exactly as they were, and let the extra heads go.
 *   4. FULL'S FIGURE RETURNS. The actual HumanActor update (sliced from humans.js, as
 *      test_human_frame_time.mjs runs it) with Christine Nelson's fixture at 28.55 m: held at
 *      her coarser level walking in, given the finer one by Ultra, and given Full's back when
 *      Ultra goes; the level drawn only for Ultra is let go, not parked. Then seeded walks with
 *      Ultra switched at random: after every switch back the figure's level is the one a Full-only
 *      twin on the same walk draws.
 *
 * NOT PROVED HERE, AND STILL OPEN ON THE TICKET: a real strong desktop's A/B at one camera,
 * roster and time; memory given back on hardware; the visual review of the finer people.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const threeURL = process.env.C4D_THREE_MODULE
  ? pathToFileURL(process.env.C4D_THREE_MODULE).href
  : new URL('../renderers/web/vendor/three-0.185.1/three.module.js', import.meta.url).href;
const { register } = await import('node:module');
register('data:text/javascript,' + encodeURIComponent(`
  import { readFile } from 'node:fs/promises';
  export async function resolve(s,c,n) {
    if(s==='three') return {url:${JSON.stringify(threeURL)},shortCircuit:true};
    if(s.startsWith('three/addons/')) return {url:${JSON.stringify(new URL('./addons/', threeURL).href)}+s.slice(13),shortCircuit:true};
    return n(s,c);
  }
  export async function load(u,c,n) {
    if(u.startsWith('file:')&&u.endsWith('.js'))
      return {format:'module',source:await readFile(new URL(u),'utf8'),shortCircuit:true};
    return n(u,c);
  }
`), import.meta.url);

const js = (name) => new URL(`../renderers/web/js/${name}`, import.meta.url);
const dp = await import(js('device-profile.js').href);
const { ultraEligible, resolveUltra, ultraWanted } = await import(js('ultra.js').href);
const humans = await import(js('humans.js').href);
const hairMod = await import(js('human-hair-dynamics.js').href);
const faces = await import(js('photo-face-pages.js').href);
const { THREE, createHumanExpression } = await import('./human_expression_test_scope.mjs');
const source = async (name) => (await readFile(js(name), 'utf8')).replaceAll('\r\n', '\n');
const engine = await source('humans.js');
const main = await source('main.js');
const { PEOPLE_ULTRA, resolvePeopleBudget, peopleUltraEligible, decide } = dp;
const { humanPeopleBudget, setHumanPeopleBudget, animateEvery, chooseHumanLod } = humans;

// A fast approach can cross two bands between updates. A coarse figure can
// linger just outside the next threshold, but never two whole levels back.
assert.equal(chooseHumanLod(7.5, 'balanced', 3), 1);
assert.equal(chooseHumanLod(19, 'balanced', 3), 2);
assert.equal(chooseHumanLod(11, 'full', 3), 1);
assert.equal(chooseHumanLod(11, 'full', 1), 1);
assert.equal(chooseHumanLod(10, 'full', 1), 0);
assert.equal(chooseHumanLod(7.5, 'light', 3), 2);
assert.equal(chooseHumanLod(7.5, 'balanced', 3, { policy: 'fixed', fixed: 3 }), 3);

let passed = 0;
const ok = (name, fn) => { fn(); passed += 1; console.log(`  ok  ${name}`); };
const TIERS = ['full', 'balanced', 'light'];

// A computer as main.js profiles it: ultra.js says whether Ultra is offered, then the budget.
function deviceBudget({ cls = 'strong', coarse = false, headset = false, lowMem = false, weak = false, touch = coarse || headset,
  stored = true, query = null, detail = 'full', xr = false } = {}) {
  const eligible = ultraEligible({ coarse, headset, lowMem, weak });
  const ultraOn = resolveUltra(stored, query, eligible);
  return resolvePeopleBudget({ detail, ultraOn, ultraEligible: eligible, cls, touch, coarse, headset, xr });
}

ok('1. a strong computer drawing Ultra at Full takes the people\'s Ultra budget; nothing else does', () => {
  const strong = deviceBudget();
  assert.equal(strong.id, 'ultra'); assert.equal(strong.ultra, true); assert.equal(strong.fallback, null);
  assert.strictEqual(strong.overrides, PEOPLE_ULTRA);
  assert.equal(ultraWanted({ on: true, detail: strong.detail }), true, 'only where ultra.js itself draws Ultra');
  // Not chosen: the strong computer's own Full, no fallback to explain.
  const unchosen = deviceBudget({ stored: false });
  assert.deepEqual([unchosen.id, unchosen.ultra, unchosen.fallback, unchosen.overrides], ['full', false, null, null]);
  assert.equal(peopleUltraEligible({ ultraEligible: true, cls: 'strong' }), true);
  for (const cls of ['weak', 'standard']) assert.equal(peopleUltraEligible({ ultraEligible: true, cls }), false, cls);
});

ok('1. one clear fallback: Ultra chosen but not taken draws the tier\'s own people, and says why', () => {
  const cases = [
    [{ cls: 'standard' }, 'full', 'not a strong computer'],
    [{ detail: 'balanced' }, 'balanced', 'drawn at balanced, not Full'],
    [{ detail: 'light' }, 'light', 'drawn at light, not Full'],
    [{ xr: true }, 'full', 'a headset session'],
    [{ weak: true, cls: 'weak', detail: 'balanced' }, 'balanced', 'Ultra is not offered on this device'],
    [{ lowMem: true }, 'full', 'Ultra is not offered on this device'],
  ];
  for (const [o, id, why] of cases) {
    const b = deviceBudget({ ...o, query: '1' });
    assert.deepEqual([b.id, b.ultra, b.overrides, b.fallback], [id, false, null, why], JSON.stringify(o));
  }
});

ok('1. a phone, a tablet, a headset or any touch device never opts in, whatever its class or a stored Ultra', () => {
  for (const cls of ['weak', 'standard', 'strong']) {
    for (const o of [{ coarse: true }, { headset: true }, { touch: true }]) {
      // A phone boots the tier decide() gives it; try every tier and the harness ?ultra=1 too.
      for (const detail of [decide(cls, { touch: true }).detail, ...TIERS]) {
        for (const query of [null, '1']) {
          const b = deviceBudget({ cls, ...o, detail, query });
          assert.equal(b.ultra, false, `${cls} ${JSON.stringify(o)} ${detail} ${query}`);
          assert.equal(b.overrides, null);
          assert.equal(b.id, detail);
          // A stored Ultra never reaches a coarse-pointer phone (resolveUltra); the harness's ?ultra=1,
          // or a touch screen with a fine pointer, does, and is refused with its reason.
          const chosen = resolveUltra(true, query, ultraEligible({ coarse: !!o.coarse, headset: !!o.headset }));
          assert.equal(b.fallback, chosen ? 'a touch device keeps its own people' : null);
        }
      }
      assert.equal(peopleUltraEligible({ ultraEligible: true, cls, ...o }), false);
    }
  }
});

// The tier budgets the figures were drawn by before this ticket, from the modules' own constants.
const before = Object.fromEntries(TIERS.map((t) => [t, humanPeopleBudget(t)]));

ok('2. the active budget is exposed and, without Ultra\'s, is humans.js\'s own constants exactly', () => {
  for (const t of TIERS) {
    const b = before[t];
    assert.equal(b.ultra, false);
    assert.deepEqual(b.lodBands, [...(humans.LOD_BANDS_BY_TIER[t] ?? humans.LOD_BANDS_M)], t);
    assert.deepEqual(b.allowedLods, [...humans.HUMAN_TIERS[t]]);
    assert.equal(b.drawM, humans.DRAW_M_BY_TIER[t]);
    assert.equal(b.shadowM, humans.SHADOW_M); assert.equal(b.shadowLod, 1);
    assert.deepEqual(b.strideM, humans.ANIMATE_STRIDE_M.map((r) => [...r]));
    const q = hairMod.HAIR_QUALITY[t];
    assert.deepEqual(b.hair, { heads: q.heads, triangles: q.triangles, distance: q.distance });
  }
  assert.equal(setHumanPeopleBudget(deviceBudget()), true);
  const u = humanPeopleBudget('full');
  assert.equal(u.ultra, true);
  assert.deepEqual(u.lodBands, [...PEOPLE_ULTRA.lodBands]);
  assert.equal(u.shadowM, PEOPLE_ULTRA.shadowM); assert.equal(u.shadowLod, PEOPLE_ULTRA.shadowLod);
  assert.deepEqual(u.strideM, PEOPLE_ULTRA.strideM.map((r) => [...r]));
  assert.deepEqual(u.hair, { heads: PEOPLE_ULTRA.hair.heads, triangles: PEOPLE_ULTRA.hair.triangles, distance: PEOPLE_ULTRA.hair.distance });
  // The same people: the drawing range and the levels allowed do not move.
  assert.equal(u.drawM, before.full.drawM); assert.deepEqual(u.allowedLods, before.full.allowedLods);
  // Never coarser than Full anywhere.
  u.lodBands.forEach((m, i) => assert(m >= before.full.lodBands[i]));
  assert(u.shadowM >= before.full.shadowM && u.hair.heads >= before.full.hair.heads && u.hair.triangles >= before.full.hair.triangles);
  u.strideM.forEach(([m], i) => assert(m >= before.full.strideM[i][0]));
  // A step down while it is set is that tier's own people.
  assert.deepEqual(humanPeopleBudget('balanced'), before.balanced);
  assert.deepEqual(humanPeopleBudget('light'), before.light);
  // main.js exposes it, and sets it wherever Ultra, the detail or a headset session changes.
  assert(/peopleBudget: \{ get: \(\) => \(\{ id: peopleBudget\?\.id/.test(main) && /drawn: humanPeopleBudget\(detailLevel\)/.test(main));
  assert.equal((main.match(/api\.humans\?\.setTier\(level\);\n\s+applyPeopleBudget\(\);/g) ?? []).length, 2, 'both detail paths');
  assert(/setUltra\(on\) \{ ultraOn = !!on; if \(!ultraOn\) ultra\.release\(\); applyPeopleBudget\(\);/.test(main), 'the harness switch');
  assert(/addEventListener\?\.\('sessionstart', applyPeopleBudget\)/.test(main) && /addEventListener\?\.\('sessionend', applyPeopleBudget\)/.test(main));
  assert(!/people(?:Ultra|Budget)['"]?\s*:\s*\{[^}]*label/i.test(main), 'no second selector: the budget has no control of its own');
  setHumanPeopleBudget(null);
});

// The groom: fake heads as test_human_hair_dynamics.mjs makes them.
const makeHead = (id, distance) => {
  const layer = { visible: true }, uniform = { value: { x: 0, y: 0, z: 0, w: 1 } };
  const runtime = new hairMod.HairDynamics({ uniform, triangles: 9000, phase: distance, setVisible: (on) => { layer.visible = on; } });
  return { id, distance, root: { visible: true, position: { x: 0, z: 0 } }, heading: 0, inRange: true, hair: { runtime }, layer };
};

ok('3. on and off again restores every tier\'s budget, stride, shadows and face pages exactly', () => {
  const probe = () => ({
    budgets: Object.fromEntries(TIERS.map((t) => [t, humanPeopleBudget(t)])),
    strides: TIERS.map((t) => [5, 29.9, 30, 44, 45, 49.9, 50, 69, 74, 75].map((d) => animateEvery(d, t))),
    shadow: TIERS.map((t) => [humans.humanShadowM(t), humans.humanShadowLod(t)]),
    lods: TIERS.map((t) => [0, 11, 12, 17, 18, 29, 31, 44, 46, 59, 61, 89, 91, 139].map((d) => [-1, 0, 1, 2, 3].map((c) => chooseHumanLod(d, t, c)))),
  });
  const plain = probe();
  assert.deepEqual(plain.budgets, before);
  for (const [cls, ultraOnWas] of [['strong', true], ['standard', true], ['strong', false]]) {
    const on = resolvePeopleBudget({ ultraOn: ultraOnWas, ultraEligible: true, cls });
    setHumanPeopleBudget(on);
    faces.setPhotoFaceCapacity({ capable: on.portraits.capable });
    if (on.ultra) {
      assert.notDeepEqual(probe(), plain, 'Ultra\'s people draw differently');
      assert.equal(animateEvery(40, 'full'), 1, 'posed every frame farther out');
      assert.equal(animateEvery(40, 'balanced'), 2, 'not at a lower tier');
    } else assert.deepEqual(probe(), plain, `${cls} with Ultra ${ultraOnWas}: the tier's own people`);
    const off = resolvePeopleBudget({ ultraOn: false, ultraEligible: true, cls });
    setHumanPeopleBudget(off);
    faces.setPhotoFaceCapacity({ capable: off.portraits.capable });
    assert.deepEqual(probe(), plain, `${cls}: switching back restores the budgets exactly`);
  }
  // The face pages (T-4292): a standard computer's extra pages go with Ultra; a strong one keeps its four.
  const pages = (o) => resolvePeopleBudget({ ultraEligible: true, ...o }).portraits.capable;
  assert.deepEqual([pages({ cls: 'standard', ultraOn: true }), pages({ cls: 'standard' })], [true, false]);
  assert.deepEqual([pages({ cls: 'strong', ultraOn: true }), pages({ cls: 'strong' })], [true, true]);
  faces.setPhotoFaceCapacity({ capable: false });
  setHumanPeopleBudget(null);
});

ok('3. the groom takes Ultra\'s heads and lets the extra ones go the frame it is switched off', () => {
  const heads = Array.from({ length: 40 }, (_, i) => makeHead(`p${i}`, 1 + i * 0.8));
  const budget = new hairMod.HairBudget();
  const run = () => { let s; for (let i = 0; i < 3; i++) s = budget.update(heads, 1 / 60, 'full'); return { ...s }; };
  const full = run();
  const shown = heads.filter((h) => h.layer.visible).map((h) => h.id);
  assert.equal(full.heads, hairMod.HAIR_QUALITY.full.heads);
  setHumanPeopleBudget(deviceBudget());
  const ultra = run();
  assert.equal(ultra.detail, 'ultra');
  assert(ultra.heads > full.heads && ultra.heads <= PEOPLE_ULTRA.hair.heads, `${ultra.heads}`);
  setHumanPeopleBudget(resolvePeopleBudget({ ultraOn: false, ultraEligible: true, cls: 'strong' }));
  const back = run();
  assert.deepEqual(back, full, 'the same heads and triangles as before');
  assert.deepEqual(heads.filter((h) => h.layer.visible).map((h) => h.id), shown, 'the same heads groomed; the extras hidden');
  // Balanced never takes Ultra's caps even while they are set.
  setHumanPeopleBudget(deviceBudget());
  assert.equal(budget.update(heads, 1 / 60, 'balanced').heads, Math.min(hairMod.HAIR_QUALITY.balanced.heads, 8));
  setHumanPeopleBudget(null);
});

// ---- 4. The actual HumanActor update, as test_human_frame_time.mjs runs it -------------------------
function required(m, label) { assert(m, `humans.js ${label} must resolve`); return m; }
const constants = required(engine.match(/export const HUMAN_TIERS[\s\S]*?export const RECHECK_S = [^;]+;/), 'distance constants')[0];
const park = required(engine.match(/export const PARK_S = [^;]+;/), 'PARK_S')[0];
const choose = required(engine.match(/export function chooseHumanLod\([\s\S]*?\n\}/), 'LOD selector')[0];
const update = required(engine.match(/\n  update\(dt, cameraPosition, visualDt = dt\) \{([\s\S]*?)\n  \}\n\n  dispose/), 'actor update')[1];
const prune = required(engine.match(/\n  prune\(all = false\) \{([\s\S]*?)\n  \}\n/), 'actor prune')[1];
const skin = await source('human-skin.js');
const lid = required(skin.match(/export const AGE = [^;]+;/), 'face ages')[0] + '\n' + required(skin.match(/export function restingLid\([\s\S]*?\n\}/), 'resting lid')[0];
const mend = required(engine.match(/export function restBones\([\s\S]*?\n\}\nexport function mendBones\([\s\S]*?\n\}/), 'bone mend')[0];
const { expressionTestScope } = await import('./human_expression_test_scope.mjs');
const { standaloneExpressionPool } = expressionTestScope(engine, THREE);

/** One sealed copy of humans.js's distance block: its own budget, its own update and prune. */
function engineScope() {
  const code = [constants, park, lid, choose, mend].join('\n').replace(/^export /gm, '');
  // T-4325: update() keeps a body's world matrices (human-world-matrices.js); these bodies have no bones to keep.
  return new Function('THREE', 'standaloneExpressionPool', 'setUltraHairQuality', 'setUltraExpressionBudget', 'rememberWorldMatrices', 'rememberWorldMatrix', `${code}
    return { setBudget: setHumanPeopleBudget,
      update: function (dt, cameraPosition, visualDt = dt) {${update}},
      prune: function (all = false) {${prune}} };`)(THREE, standaloneExpressionPool, () => null, () => false, () => 0, () => 0);
}

/** A drawn figure whose level loads at once (the old one parked, as show() parks it). */
function figure(scope, id) {
  const a = { id, disposed: false, recheck: 0, inRange: false, tier: 'full', lod: -1, wanted: -1, instance: { lod: {} },
    root: new THREE.Group(), counters: { updates: 0, animated: 0, faced: 0, swaps: 0, reused: 0 }, body: null,
    visualIdleBody: null, state: 'standing', clipName: 'idle_natural_v1', blinkClock: 0, expression: {}, clock: 0,
    parked: new Map(), torn: [], walk() {}, applyFace() {}, blinkFace() {}, applyCosts() {}, stepTask() {}, dropTaskThings() {},
    interimFor() {},
    teardown(body) { this.torn.push(body.lod); },
    setLod(lod) {
      if (this.body) { this.body.parkedAt = this.clock; this.parked.set(this.lod, this.body); }
      const reused = this.parked.get(lod);
      this.parked.delete(lod);
      this.body = reused ?? { lod, scene: new THREE.Group(), faces: [{}], meshes: [], mixer: { update() {} } };
      this.lod = this.wanted = lod;
      return Promise.resolve(this.body);
    } };
  a.emotion = createHumanExpression({ id, scene: a.root, pool: standaloneExpressionPool('full') });
  a.prune = scope.prune;
  a.at = (d) => { a.d = d; scope.update.call(a, 1 / 60, { distanceTo: () => a.d }, 1 / 60); return a.lod; };
  return a;
}

const nelson = [];
ok('4. Christine Nelson at 28.55 m: Ultra gives her the finer figure, and switching back gives Full\'s exactly', () => {
  const scope = engineScope();
  const ultraBudget = deviceBudget();
  const fullBudget = resolvePeopleBudget({ ultraOn: false, ultraEligible: true, cls: 'strong' });
  const c = figure(scope, 'christine_nelson');
  // She walks in under Full from across the street and stops at 28.55 m: inside Full's 30 m band's
  // margin (26.4 m), so Full holds her at her coarser level (LOD2).
  for (let d = 70; d > 28.55; d -= 0.5) c.at(d);
  assert.equal(c.at(28.55), 2, 'Full holds her coarser level at 28.55 m');
  const fullLevel = c.lod;
  // The fixture bites: without Full's level kept through the interval, a switch back would keep LOD1.
  assert.equal(chooseHumanLod(28.55, 'full', 1), 1);
  scope.setBudget(ultraBudget);
  assert.equal(c.at(28.55), 1, 'Ultra draws her finer (its 45 m band)');
  for (let i = 0; i < 30; i++) c.at(28.55);
  assert.equal(c.lod, 1);
  scope.setBudget(fullBudget);
  assert.equal(c.at(28.55), fullLevel, 'switching back restores the level Full drew');
  assert.equal(c.fullLod, null, 'the kept level is spent');
  // The level drawn only for Ultra is let go on the next frame's prune, not parked for PARK_S.
  assert.equal(c.at(28.55), fullLevel);
  assert.equal(c.parked.has(1), false); assert.deepEqual(c.torn, [1]); assert.equal(c.counters.ultraFreed, 1);
  nelson.push({ distance_m: 28.55, full_lod: fullLevel, ultra_lod: 1, restored_lod: c.lod, freed: c.counters.ultraFreed });
});

ok('4. seeded walks with Ultra switched at random: every switch back draws the Full-only twin\'s level', () => {
  let checked = 0, differed = 0;
  for (let seed = 1; seed <= 24; seed++) {
    let s = seed * 2654435761 >>> 0;
    const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) >>> 0) / 4294967296);
    const solo = engineScope(), both = engineScope();
    const twin = figure(solo, `twin-${seed}`), toggled = figure(both, `toggled-${seed}`);
    const ultraBudget = deviceBudget(), fullBudget = resolvePeopleBudget({ ultraEligible: true, cls: 'strong' });
    let d = 5 + rnd() * 120, on = false, offFor = 0;
    for (let step = 0; step < 900; step++) {
      d = Math.min(130, Math.max(1, d + (rnd() - 0.5) * 3));
      if (rnd() < 0.03) { on = !on; offFor = 0; both.setBudget(on ? ultraBudget : fullBudget); }
      const a = twin.at(d), b = toggled.at(d);
      if (!on) { assert.equal(b, a, `seed ${seed} step ${step} at ${d.toFixed(2)} m`); checked++; }
      else if (a !== b) differed++;
      // Nothing drawn only for Ultra stays parked once it is off (after the swap's own frame).
      if (!on && ++offFor > 1) for (const lod of toggled.parked.keys()) assert(!toggled.ultraLods?.has(lod), `seed ${seed} step ${step}`);
    }
  }
  assert(checked > 5000 && differed > 100, `${checked} frames compared off Ultra; ${differed} drawn finer on it`);
});

ok('4. shadows and the pose stride read the budget at the actor and the build (no constant left behind)', () => {
  // T-4323: casting reads the people's budget; taking the sun's shade is figure-shade.js's, at every distance.
  assert(/const shadowM = humanShadowM\(this\.tier\), receive = figureTakesShade\(this\.distance\);/.test(engine)
    && /const shadow = this\.distance < shadowM && b\.lod <= humanShadowLod\(this\.tier\);/.test(engine), 'applyCosts');
  assert(/shadeFigure\(next, this\.distance < humanShadowM\(this\.tier\) && lod <= humanShadowLod\(this\.tier\)/.test(engine), 'a level prepared');
  assert(/const every = animateEvery\(this\.distance, this\.tier\);/.test(engine), 'the pose stride');
  assert(!/this\.distance < SHADOW_M/.test(engine), 'no figure reads SHADOW_M directly any more');
});

console.log(`PASS: T-4291 people Ultra budget, ${passed} checks — strong computers only, phones and touch never, one fallback with its reason, budgets exposed, round trip exact, Christine Nelson ${JSON.stringify(nelson[0])}`);
