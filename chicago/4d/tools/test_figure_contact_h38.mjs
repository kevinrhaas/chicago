// SPDX-License-Identifier: GPL-3.0-or-later
// T-4323 (People H38) — every person drawn stands on the ground: a contact shade at the feet at every
// distance and in every light, and a shadow of their own on sunlit ground where their body casts
// nothing into the sun's map (renderers/web/js/figure-contact.js; humans.js, crowd.js, crowd-walkers.js,
// interior-people.js, jaunt-stage.js, classmates.js, fair-sitters-1933.js; main.js wiring).
//
// Without a GPU, on the real modules, it requires:
//  - the patch: each replacement finds its target in the vendored three's ShadowMaterial shaders
//    (r185), the original lit-where-shadowed line is gone, and the quad has an up normal (three's
//    shadow lookup pushes along it: with none WebGL reads zeros and the lookup is NaN);
//  - the shapes: the contact shade is darkest under the shoes and gone (< 1 %) at the quad's edge, so
//    no square shows; a body's shadow is as long as its height over tan(elevation), clamped; its
//    darkness is the ground's direct share of light, 0 with no key, weakened by the map's own
//    strength (the 1871 coal smoke) and faded out under a very low sun;
//  - the layer: one InstancedMesh, one draw, casting nothing, reading the shadow map; begin/add/end
//    keep exactly the people added; a person whose body casts lays a contact shade and no second
//    shadow; the cap holds; switched off it draws nothing; the shadow lies away from the key light;
//  - continuity: a whole figure walking out through humans.js's 30 m casting edge keeps the same
//    contact shade on both sides, and gains its own shadow exactly where its cast one ends; the patch
//    fades out over the last 25 m of the crowd's middle tier at every detail, so no card (written
//    every other frame) carries one;
//  - the wiring: every module that draws a person on their feet lays the ground under them, and
//    main.js clears, uploads and lights the list each frame.
// The look in motion and on hardware needs real views (tools/qa_figure_contact_h38.mjs).
import assert from 'node:assert/strict';
import fs from 'node:fs';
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

const THREE = await import(threeURL);
const fc = await import(new URL('../renderers/web/js/figure-contact.js', import.meta.url).href);
const { CONTACT, CONTACT_PATCH, lobeLength, keyShare, contactAlpha, contactFade, createFigureContact, contactMaterial, setContactSink, layContact, layFigure } = fc;
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const near = (a, b, tol, msg) => ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
const src = (f) => fs.readFileSync(new URL(`../renderers/web/js/${f}`, import.meta.url), 'utf8');

// --- the patch against the vendored three ---------------------------------------------------
const lib = THREE.ShaderLib.shadow;
for (const [from] of CONTACT_PATCH.vertex) ok(lib.vertexShader.includes(from), `vertex target in three r185 ShadowMaterial: ${from}`);
for (const [from] of CONTACT_PATCH.fragment) ok(lib.fragmentShader.includes(from), `fragment target in three r185 ShadowMaterial: ${from}`);
{
  const mat = contactMaterial();
  const shader = { vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader, uniforms: {} };
  mat.onBeforeCompile(shader);
  ok(!shader.fragmentShader.includes('opacity * ( 1.0 - getShadowMask() )'), 'the ShadowMaterial line (drawn where shadowed) is replaced');
  ok(shader.fragmentShader.includes('getShadowMask()'), 'the person\'s own shadow still reads the sun\'s map');
  ok(/vec3 transformed = vec3\(cOff\.x, 0\.0, cOff\.y\)/.test(shader.vertexShader), 'the quad is laid by the patch, not begin_vertex');
  ok(!/\bhalf\b/.test(shader.fragmentShader.replace(/\/\/.*$/gm, '')), 'no GLSL reserved word "half" in the patch');
  for (const k of ['uContactSun', 'uContactShape', 'uContactAo', 'uContactLobe']) ok(shader.uniforms[k], `uniform ${k} handed to the program`);
  ok(mat.depthWrite === false && mat.transparent === true, 'a decal: transparent, writes no depth');
  {
    // Over every ground layer's own offset (roads, yards, garden beds), read from their sources.
    let deepF = 0, deepU = 0;
    for (const f of ['streets.js', 'yards.js', 'gardens.js', 'back-yards.js', 'ground-strip.js']) {
      const text = src(f);
      for (const m of text.matchAll(/polygonOffsetFactor\s*[:=]\s*(-?\d+(?:\.\d+)?)/g)) deepF = Math.min(deepF, Number(m[1]));
      for (const m of text.matchAll(/polygonOffsetUnits\s*[:=]\s*(-?\d+(?:\.\d+)?)/g)) deepU = Math.min(deepU, Number(m[1]));
    }
    ok(mat.polygonOffset && mat.polygonOffsetFactor < deepF && mat.polygonOffsetUnits < deepU,
      `drawn over the ground it stands on: offset ${mat.polygonOffsetFactor}/${mat.polygonOffsetUnits} past the ground's deepest ${deepF}/${deepU}`);
  }
  ok(mat.forceSinglePass === true, 'one draw a frame: the double-sided decal is not drawn back then front');
  const frag = shader.fragmentShader;
  ok(frag.match(/getShadowMask\(\)/g)?.length === 1, 'one map lookup for the entire silhouette');
  ok(frag.includes('mix(oval, profile, detail)'), 'short projections blend back into the original oval');
  ok(frag.includes('fwidth(vContact.x)') && frag.indexOf('fwidth(vContact.x)') < frag.indexOf('if (cL >'),
    'compute screen footprint before branching on the shadow weight');
  ok(!/uniform\s+sampler/.test(frag), 'the distant profile adds no texture');
  ok(mat.customProgramCacheKey() === 'figure_contact_4769', 'one program, keyed');
}

// --- the shapes ------------------------------------------------------------------------------
near(contactAlpha(0), 1 - (1 - CONTACT.ao.core) * (1 - CONTACT.ao.halo), 1e-9, 'darkest under the shoes');
ok(contactAlpha(0) > 0.35 && contactAlpha(0) < 0.75, `contact core is a shade, not a hole (${contactAlpha(0).toFixed(3)})`);
ok(contactAlpha(CONTACT.reachM) < 0.01, `gone at the quad's edge (${contactAlpha(CONTACT.reachM).toFixed(4)})`);
ok(contactAlpha(CONTACT.reachM * 0.7, 0.6) < 0.01, 'a child\'s (scale 0.6) is gone well inside the edge');
for (let r = 0.05; r < 1; r += 0.05) ok(contactAlpha(r) < contactAlpha(r - 0.05), `falls off with distance from the feet (${r.toFixed(2)} m)`);
near(lobeLength(45), CONTACT.bodyM, 1e-9, 'a 45 degree sun throws a body-high shadow');
near(lobeLength(60, 0.6), (CONTACT.bodyM * 0.6) / Math.tan(Math.PI / 3), 1e-9, 'a child\'s shadow scales with them');
ok(lobeLength(0) === 0 && lobeLength(-5) === 0, 'no key above the ground, no shadow');
ok(lobeLength(3) === CONTACT.maxShadowM, 'clamped under a low sun');
for (let e = 5; e < 89; e += 1) ok(lobeLength(e + 1) <= lobeLength(e), `shorter as the key rises (${e} deg)`);
const FILL = [0.3663, 0.7916, 1.5492];  // world.js SKY_FILL_UP, the noon sky fill
ok(keyShare(0, 60, FILL) === 0, 'no key, no shadow');
ok(keyShare(3, -2, FILL) === 0, 'a key under the ground, no shadow');
const noon = keyShare(3, 60, FILL);
ok(noon > 0.55 && noon < 0.75, `noon shadow takes most of the ground's light (${noon.toFixed(3)})`);
near(keyShare(3, 60, FILL, 0.5), noon * 0.5, 1e-9, 'the map\'s own strength (coal smoke) weakens it alike');
ok(keyShare(3, 4, FILL) === 0 && keyShare(3, 8, FILL) < keyShare(3, 12, FILL), 'faded out under a very low sun');
ok(keyShare(0.42 * 0.3, 20, FILL.map((v) => v * 0.05)) < noon, 'a moonlit shadow is fainter than noon\'s');

// --- the layer -------------------------------------------------------------------------------
{
  const layer = createFigureContact({ cap: 8 });
  const m = layer.mesh;
  ok(m.isInstancedMesh && m.castShadow === false && m.receiveShadow === true, 'one instanced mesh, reads the map, casts nothing');
  ok(m.renderOrder > 10, 'drawn after the road decals (streets.js ROAD_RENDER_ORDER 10 + levels)');
  const nrm = m.geometry.getAttribute('normal');
  ok(nrm && nrm.count === 4 && [0, 1, 2, 3].every((i) => nrm.getY(i) === 1), 'an up normal at every corner');
  // The quad faces up (counter-clockwise from above).
  const pos = m.geometry.getAttribute('position'), idx = m.geometry.index.array;
  for (let t = 0; t < idx.length; t += 3) {
    const a = new THREE.Vector3().fromBufferAttribute(pos, idx[t]), b = new THREE.Vector3().fromBufferAttribute(pos, idx[t + 1]), c = new THREE.Vector3().fromBufferAttribute(pos, idx[t + 2]);
    ok(new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).y > 0, `triangle ${t / 3} faces up`);
  }
  layer.begin();
  ok(layer.add(1, 2, 3, 1, 1, false), 'one added');
  ok(layer.add(4, 0, 5, 0.6, 0.5, true), 'a casting one added');
  ok(!layer.add(NaN, 0, 0), 'a person with no place is refused');
  ok(!layer.add(0, 0, 0, 1, 0), 'a person faded out is not laid');
  ok(layer.end() === 2 && m.count === 2 && m.visible, 'two drawn');
  const d = m.geometry.getAttribute('aContact').array, mx = m.instanceMatrix.array;
  near(mx[12], 1, 0, 'placed at x'); near(mx[13], 2 + CONTACT.liftM, 1e-6, 'lifted over the feet'); near(mx[14], 3, 0, 'placed at z');
  ok(d[0] === 1 && d[1] === 1 && d[2] === 1, 'a non-casting person: contact and own shadow');
  ok(d[3] === 0.5 && d[4] === 0 && d[5] === Math.fround(0.6), 'a casting person: contact only, their real shadow is in the map');
  layer.begin();
  for (let i = 0; i < 12; i++) layer.add(i, 0, 0);
  ok(layer.end() === 8 && layer.stats.over === 4, 'the cap holds and the overflow is counted');
  // A held frame keeps what was last uploaded, whatever is added (crowd.js writes nothing then).
  layer.begin(); layer.add(1, 0, 1); layer.add(2, 0, 2); layer.end();
  layer.hold(); ok(!layer.add(3, 0, 3), 'nothing is added on a held frame');
  ok(layer.end() === 2 && m.count === 2 && m.visible && mx[12] === 1, 'a held frame keeps the last frame\'s people');
  layer.begin(); ok(layer.add(5, 0, 5) && layer.end() === 1, 'the next live frame starts afresh');
  layer.enabled = false; layer.begin(); layer.add(0, 0, 0); layer.end();
  ok(!m.visible, 'switched off, nothing drawn');
  layer.enabled = true; layer.begin(); layer.end();
  ok(!m.visible && m.count === 0, 'nobody added, nothing drawn');
  // The shadow lies away from the key light.
  const light = new THREE.DirectionalLight(0xffffff, 3);
  light.position.set(100, 100 * Math.sqrt(3), 0); light.target.position.set(0, 0, 0);
  const share = layer.setLight(light, FILL, true);
  const u = m.material.userData.contact.uContactSun.value;
  near(u.x, -1, 1e-9, 'shadow points away from the sun (x)'); near(u.y, 0, 1e-9, 'shadow points away from the sun (z)');
  near(u.z, lobeLength(60), 1e-6, 'shadow length from the key\'s elevation'); near(u.w, share, 1e-9, 'its darkness is the key\'s share');
  ok(layer.setLight(light, FILL, false) === 0 && u.w === 0, 'with no shadow map, contact shade only (nothing knows where the ground is shaded)');
  light.castShadow = false;
  ok(layer.setLight(light, FILL, true) === 0, 'a key that casts no shadow, contact shade only');
  layer.dispose();
}

// --- continuity ------------------------------------------------------------------------------
{
  const layer = createFigureContact();
  setContactSink(layer);
  const humans = await import(new URL('../renderers/web/js/humans.js', import.meta.url).href);
  const crowd = await import(new URL('../renderers/web/js/crowd.js', import.meta.url).href);
  const shadowM = humans.humanShadowM('full');
  // A whole figure walking away through the casting edge (casting as humans.js applyCosts sets it).
  let lastCast = null;
  for (let dd = shadowM - 2; dd <= shadowM + 2; dd += 0.25) {
    const root = new THREE.Object3D(); root.visible = true;
    const a = { root, inRange: true, body: { scene: { scale: { y: 1 } } }, foot: new THREE.Vector3(dd, 0, 0), casting: dd < shadowM };
    layer.begin(); ok(layFigure(a), `laid at ${dd} m`); layer.end();
    const d = layer.mesh.geometry.getAttribute('aContact').array;
    ok(d[0] === 1, `the same contact shade at ${dd} m`);
    ok(d[1] === (a.casting ? 0 : 1), `own shadow exactly where the cast one ends (${dd} m)`);
    lastCast = a.casting;
  }
  ok(lastCast === false, 'walked out past the casting edge');
  // A figure in a transformed group (an interior's room) is laid where it stands in the world.
  const room = new THREE.Group(); room.position.set(100, 5, -40); room.updateMatrixWorld(true);
  const r2 = new THREE.Object3D(); r2.visible = true; room.add(r2);
  layer.begin(); layFigure({ root: r2, inRange: true, body: { scene: { scale: { y: 1 } } }, foot: new THREE.Vector3(1, 0.5, 2), casting: false }); layer.end();
  const mx = layer.mesh.instanceMatrix.array;
  near(mx[12], 101, 1e-5, 'room x carried to the world'); near(mx[13], 5.5 + CONTACT.liftM, 1e-5, 'room floor height carried'); near(mx[14], -38, 1e-5, 'room z carried');
  // Hidden, out of range, unbuilt or never placed: nothing.
  for (const bad of [{ root: { visible: false }, inRange: true, body: {}, foot: new THREE.Vector3() }, { root: { visible: true }, inRange: false, body: {}, foot: new THREE.Vector3() },
    { root: { visible: true }, inRange: true, body: null, foot: new THREE.Vector3() }, { root: { visible: true }, inRange: true, body: {} }]) {
    layer.begin(); ok(!layFigure(bad), 'a figure not drawn lays nothing'); layer.end();
  }
  // In the saddle (riding.js `mounted`): the foot is where they mounted, left behind; nothing.
  layer.begin(); ok(!layFigure({ root: { visible: true, parent: null }, inRange: true, mounted: true, body: { scene: { scale: { y: 1 } } }, foot: new THREE.Vector3() }), 'a rider in the saddle lays nothing where they mounted'); layer.end();
  setContactSink(null);
  ok(layContact(0, 0, 0) === false, 'no layer set (a test, a page with no people), nothing laid and nothing thrown');
  // The fade ends at the crowd's middle tier's far edge at every detail: no card carries a patch.
  for (const tier of ['full', 'balanced', 'light']) {
    const [from, to] = contactFade(crowd.MID[tier][1]);
    ok(to === crowd.MID[tier][1] && to - from === 25, `${tier}: patches fade over the last 25 m of the middle tier (${from}-${to})`);
    ok(from > humans.humanShadowM(tier), `${tier}: the fade starts past the casting edge, so the hand-over is seen whole`);
  }
  near(CONTACT.fadeM[1], crowd.MID.full[1], 0, 'the default fade is Full\'s');
}

// --- the wiring ------------------------------------------------------------------------------
{
  const main = src('main.js'), humansSrc = src('humans.js'), crowdSrc = src('crowd.js');
  ok(/if \(frameDt > 0\) api\.figureContact\?\.begin\(\); else api\.figureContact\?\.hold\(\);/.test(main), 'a held frame keeps the last list');
  ok(/api\.figureContact\?\.begin\(\)/.test(main) && /api\.figureContact\.end\(\)/.test(main) && /api\.figureContact\.setLight\(world\.light/.test(main), 'main.js clears, uploads and lights the list each frame');
  ok(main.indexOf('api.figureContact?.begin()') < main.indexOf('api.humans?.update(frameDt') && main.indexOf('api.figureContact.end()') > main.indexOf('api.classmates?.update(frameDt)'),
    'cleared before the people move, uploaded after the last of them');
  ok(/setContactSink\(api\.figureContact\)/.test(main) && (main.match(/figureContact\?\.setFade\(\.\.\.contactFade\(MID\[level\]/g) ?? []).length === 2, 'the layer is the sink, and its fade follows every detail change');
  ok(/layFigure\(a\);/.test(humansSrc) && /ground\(actor\) \{ return layFigure\(actor\); \}/.test(humansSrc), 'humans.js lays its own figures and others it made');
  ok(/\(this\.foot \?\?= new THREE\.Vector3\(\)\)\.copy\(this\.root\.position\)/.test(humansSrc) && /this\.casting = shadow;/.test(humansSrc), 'humans.js keeps the feet before a posture moves the body, and whether it casts');
  ok(/if \(!\(p\.d > midFar \+ 2 \* HYST_M\)\) layContact\(p\.e, sitAt != null \? p\.y : p\.yd, -p\.n, p\.look\?\.scale \?\? 1, p\.wm \+ p\.wf, false\)/.test(crowdSrc), 'crowd.js lays every person it draws, at the ground (not a seat), as much as they are drawn, casting nothing');
  ok(/layFigure\(w\.actor\)/.test(src('crowd-walkers.js')), 'crowd-walkers.js lays its whole walkers');
  ok(/ground\?\.\(f\.actor\)/.test(src('interior-people.js')) && /ground: layFigure/.test(src('interior-entry.js')), 'the people indoors are laid on their floors');
  ok(/!m\.ride && !m\.boat && !m\.borne\) humans\?\.ground\?\.\(m\.actor\)/.test(src('jaunt-stage.js')), 'a jaunt\'s cast on foot is laid; riders and boatmen are not');
  ok(/humans\.ground\?\.\(fig\.actor\)/.test(src('classmates.js')) && /layFigure\(actor\)/.test(src('fair-sitters-1933.js')), 'classmates and the 1933 fair\'s sitters are laid');
}
console.log(`test_figure_contact_h38: ${checks} checks pass`);
