#!/usr/bin/env node
/**
 * T-4034 — the use-outline: a fine line on the one thing Interact would work now.
 *
 *   - nothing targeted (or the setting off): nothing in the outline group, nothing drawn;
 *   - a door: its leaf pivot's meshes, `frame` mode, one draw each, the box in the pivot's frame;
 *   - a person: the actor's root, `silhouette` mode, the skinned body bound to its own skeleton;
 *     transparent and cut-out parts (hair cards) are left out; at most MAX_PARTS, largest first;
 *   - a hidden or detached thing draws nothing; a thing that names no outline is never guessed at;
 *   - materials are pooled, so a second door costs no new shader;
 *   - the hooks: every door, gate, coach-house, team and vessel thing names what to outline,
 *     and Settings › Show › On screen carries the switch, on by default.
 *
 *   node tools/test_use_outline.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);

const THREE = await import('three');
const { createUseOutline, outlineMode, outlineRoots, outlineMeshes, lineWidthFor, acrossOf, MAX_PARTS, HULL_MIN_SHARE, personOutlined } =
  await import('../renderers/web/js/use-outline.js');

const scene = new THREE.Scene();
const mat = () => new THREE.MeshStandardMaterial();

// A door: a pivot holding a 1 x 2.1 x 0.05 m leaf, standing 3 m off.
const holder = new THREE.Group(); holder.position.set(3, 0, 0); scene.add(holder);
const pivot = new THREE.Object3D(); pivot.position.set(0.5, 0, 0); holder.add(pivot);
const leaf = new THREE.Mesh(new THREE.BoxGeometry(1, 2.1, 0.05), mat()); leaf.position.set(-0.5, 1.05, 0); pivot.add(leaf);
const door = { id: 'door:a', kind: 'door', outline: () => [pivot] };

// A person: a skinned body, a hat, and a hair card (cut out) and a glass (transparent).
const actorRoot = new THREE.Group(); actorRoot.position.set(-2, 0, 1); scene.add(actorRoot);
const bone = new THREE.Bone(); actorRoot.add(bone);
const bodyGeo = new THREE.CylinderGeometry(0.25, 0.25, 1.7, 8, 2);
const n = bodyGeo.getAttribute('position').count;
bodyGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
bodyGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 ? 0 : 1)), 4));
const body = new THREE.SkinnedMesh(bodyGeo, mat()); actorRoot.add(body);
body.bind(new THREE.Skeleton([bone]));
const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.2, 8), mat()); hat.position.y = 1; actorRoot.add(hat);
const hairMat = mat(); hairMat.alphaTest = 0.5;
const hair = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), hairMat); actorRoot.add(hair);
const glassMat = mat(); glassMat.transparent = true;
actorRoot.add(new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), glassMat));
// Kevin 2026-12-07: an eye, small beside the body: no line round it on a person.
actorRoot.add(new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 4), mat()));
const proxyHidden = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat()); proxyHidden.visible = false; actorRoot.add(proxyHidden);
const person = { id: 'person:p1', kind: 'person', actor: { root: actorRoot } };

scene.updateMatrixWorld(true);

// ---- the pure helpers
assert.equal(outlineMode(door), 'frame');
assert.equal(outlineMode({ kind: 'gate' }), 'frame');
assert.equal(outlineMode(person), 'hull', 'a person: their outer edge alone (Kevin 2026-12-07)');
assert.equal(outlineMode({ kind: 'vehicle' }), 'silhouette');
assert.equal(outlineMode({ kind: 'door', outlineMode: 'silhouette' }), 'silhouette', 'a thing may say');
assert.deepEqual(outlineRoots({ id: 'call:x', kind: 'vehicle' }), [], 'a thing naming nothing is never guessed at');
assert.deepEqual(outlineRoots({ outline: () => { throw new Error('gone'); } }), [], 'a failing hook is nothing');
assert.deepEqual(outlineRoots(person), [actorRoot]);
const personMeshes = outlineMeshes(outlineRoots(person)).map((x) => x.mesh);
assert.deepEqual(personMeshes.slice(0, 2), [body, hat], 'the body first (largest), the hat; no hair card, glass or hidden proxy');
assert.deepEqual(outlineMeshes(outlineRoots(person), { minShare: HULL_MIN_SHARE }).map((x) => x.mesh), [body, hat], 'and on a person, no eye');
assert.equal(lineWidthFor(1080).toFixed(2), '1.93');
assert.equal(lineWidthFor(300), 1.25, 'never under 1.25 px');
assert.equal(lineWidthFor(4000), 3, 'never over 3 px');
assert.deepEqual(acrossOf(new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.06, 2.4, 1.6))).toArray(), [0, 1, 1]);

// ---- the layer
let target = null, on = true;
const outline = createUseOutline({ scene, current: () => target, enabled: () => on, height: () => 1080 });
const group = outline.group;
assert.equal(group.parent, scene);

outline.update(0.016);
assert.equal(group.children.length, 0, 'nothing targeted: nothing in the group');
assert.equal(group.visible, false, 'nothing targeted: nothing drawn');
assert.equal(outline.state().draws, 0);

target = door;
outline.update(0.016);
let s = outline.state();
assert.equal(s.thing, 'door:a');
assert.equal(s.mode, 'frame');
assert.equal(s.parts, 1, 'one leaf, one draw');
assert.equal(s.draws, 1);
assert.equal(group.visible, true);
const doorProxy = group.children[0];
assert.equal(doorProxy.geometry, leaf.geometry, 'the leaf\'s own geometry, no copy');
assert.equal(doorProxy.castShadow, false);
const u = doorProxy.material.uniforms;
assert.equal(u.frame.value, 1);
assert.ok(Math.abs(u.boxMin.value.x - -1) < 1e-6 && Math.abs(u.boxMax.value.x) < 1e-6, `the leaf's box in the pivot's frame: ${u.boxMin.value.x}..${u.boxMax.value.x}`);
assert.ok(Math.abs(u.boxMax.value.y - 2.1) < 1e-6);
assert.deepEqual(u.across.value.toArray(), [1, 1, 0], 'never through the leaf\'s thickness');
assert.equal(doorProxy.material.depthWrite, false);
assert.equal(doorProxy.material.depthFunc, THREE.LessEqualDepth, 'depth-tested equal: only where the leaf itself is seen');
// The swing: the proxy takes the leaf's place when three draws it.
pivot.rotation.y = 1.2; scene.updateMatrixWorld(true);
doorProxy.onBeforeRender();
assert.ok(doorProxy.matrixWorld.equals(leaf.matrixWorld), 'the proxy stands where the leaf swings');
assert.ok(s.strength > 0 && s.strength < 1, 'fading in');
for (let i = 0; i < 20; i += 1) outline.update(0.05);
assert.equal(outline.state().strength, 1);
const doorMaterial = doorProxy.material;

// Hidden (a door taken down, a person gone in): nothing drawn.
holder.visible = false;
outline.update(0.3);
assert.equal(outline.state().draws, 0);
assert.equal(group.visible, false);
holder.visible = true;

// A person: silhouette mode, the skinned body on its own skeleton, the hat; the material reused.
target = person;
outline.update(0.016);
s = outline.state();
assert.equal(s.mode, 'hull');
assert.equal(s.parts, 2);
const [bodyProxy, hatProxy] = group.children;
assert.ok(bodyProxy.isSkinnedMesh, 'a skinned body is drawn skinned');
assert.equal(bodyProxy.skeleton, body.skeleton, 'on the figure\'s own skeleton, posed as it is');
assert.ok(hatProxy.isMesh && !hatProxy.isSkinnedMesh);
assert.equal(bodyProxy.material.uniforms.frame.value, 0);
assert.equal(bodyProxy.material.uniforms.hull.value, 1, 'a person is drawn as an inverted hull');
assert.equal(bodyProxy.material.side, THREE.BackSide, 'its back faces, which the body hides but for the rim');
assert.ok([bodyProxy.material, hatProxy.material].includes(doorMaterial), 'materials are pooled, not remade');

// A LOD swap: the body replaced; the outline follows at the next re-read.
body.visible = false;
const body2 = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 1.7, 6), mat()); actorRoot.add(body2);
scene.updateMatrixWorld(true);
outline.update(0.3);
assert.deepEqual(group.children.map((p) => p.userData.outlineOf), [body2, hat], 'the new level is outlined');

// A geometry swapped on the same mesh (a face's expression wraps the head's geometry, then
// unwraps it and empties the wrapper): the line follows at the next frame, never the emptied one.
{
  const before = hat.geometry;
  const wrapper = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(before.attributes)) wrapper.setAttribute(name, a);
  wrapper.morphAttributes.position = [before.getAttribute('position').clone()];
  hat.geometry = wrapper;
  outline.update(0.016);
  const hatLine = group.children.find((p) => p.userData.outlineOf === hat);
  assert.equal(hatLine.geometry, wrapper, 'the line takes the wrapped geometry');
  hat.geometry = before;
  wrapper.attributes = {}; wrapper.dispose();
  outline.update(0.016);
  assert.equal(hatLine.geometry, before, 'and gives it back when it is unwrapped');
  assert.ok(hatLine.geometry.getAttribute('position'), 'never left on a geometry with no position');
  hat.geometry = wrapper;
  outline.update(0.016);
  assert.equal(hatLine.visible, false, 'a mesh on an emptied geometry draws no line');
  hat.geometry = before;
  outline.update(0.016);
  assert.equal(hatLine.visible, true);
}

// The cap: a figure of many parts draws at most MAX_PARTS, largest first.
const crowd = new THREE.Group(); scene.add(crowd);
for (let i = 0; i < MAX_PARTS + 6; i += 1) crowd.add(new THREE.Mesh(new THREE.SphereGeometry(0.05 + i * 0.01, 6, 4), mat()));
scene.updateMatrixWorld(true);
target = { id: 'driver:t', kind: 'vehicle', outline: () => crowd };
outline.update(0.016);
assert.equal(outline.state().parts, MAX_PARTS);
assert.equal(group.children[0].userData.outlineOf, crowd.children.at(-1), 'the largest first');

// Off: nothing at once; on again: back.
on = false;
outline.update(0.016);
assert.equal(group.children.length, 0);
assert.equal(group.visible, false);
on = true;
outline.setEnabled(false);
outline.update(0.016);
assert.equal(group.children.length, 0, 'setEnabled(false) holds');
outline.setEnabled(true);
outline.update(0.016);
assert.equal(outline.state().parts, MAX_PARTS);

// Nothing targeted again.
target = null;
outline.update(0.016);
assert.equal(group.children.length, 0);
outline.dispose();
assert.equal(group.parent, null);

// ---- Kevin 2026-12-11: a gentle glow on the doors near you that open
{
  const { glowDoors, createDoorGlow, GLOW_M, GLOW_MAX, GLOW_PEAK, shownFor } = await import('../renderers/web/js/use-outline.js');
  const mk = (id, at, extra = {}) => ({ id, kind: 'door', state: 'closed', at, outline: () => [pivot], ...extra });
  const near = mk('d:near', [2, 0]), far = mk('d:far', [GLOW_M + 1, 0]), mid = mk('d:mid', [10, 0]);
  const open = mk('d:open', [1, 0], { state: 'open' }), moving = mk('d:moving', [1, 1], { running: true });
  const gate = { ...mk('g', [3, 0]), kind: 'gate' }, person2 = { id: 'p', kind: 'person', at: [0.5, 0], actor: { root: actorRoot } };
  const bare = { id: 'd:bare', kind: 'door', state: 'closed', at: [1, 0] };
  const got = glowDoors([far, mid, open, moving, gate, person2, bare, near], 0, 0);
  assert.deepEqual(got.map((t) => t.id), ['d:near', 'g', 'd:mid'], 'shut, idle, outlinable doors and gates within reach of the eye, nearest first');
  assert.deepEqual(glowDoors([near, mid], 0, 0, { exclude: near }).map((t) => t.id), ['d:mid'], 'the one the key names has its own line');
  assert.equal(glowDoors(Array.from({ length: 20 }, (_, i) => mk(`d${i}`, [i, 0])), 0, 0).length, GLOW_MAX);
  // An interior's doorway mark: hidden itself, outlined while its building is drawn.
  const house = new THREE.Group(); scene.add(house);
  const mark = new THREE.Mesh(new THREE.BoxGeometry(1, 2.2, 0.02), mat()); mark.visible = false; mark.userData.outlineOnly = true; house.add(mark);
  scene.updateMatrixWorld(true);
  assert.equal(shownFor(mark), true);
  assert.deepEqual(outlineMeshes([mark]).map((x) => x.mesh), [mark], 'an outline-only mark is outlined though hidden');
  let list = [near, { ...mk('d:mark', [4, 0]), outline: () => mark }];
  let glowOn = true;
  const glow = createDoorGlow({ scene, doors: () => list, enabled: () => glowOn });
  for (let k = 0; k < 30; k++) glow.update(0.05);
  let st = glow.state();
  assert.deepEqual(st.doors, ['d:near', 'd:mark']);
  assert.equal(st.draws, 2, 'one draw for the leaf, one for the doorway mark');
  const strengths = scene.children.filter((o) => o.name === 'use-outline').flatMap((g) => g.children.map((c) => c.material.uniforms.strength.value));
  assert.ok(strengths.length === 2 && strengths.every((x) => Math.abs(x - GLOW_PEAK) < 1e-9), `gentle: ${strengths}`);
  house.visible = false;
  for (let k = 0; k < 10; k++) glow.update(0.05);
  assert.equal(glow.state().draws, 1, 'a building not drawn shows no glow at its door');
  house.visible = true;
  list = [near];
  glow.update(0.05);
  assert.deepEqual(glow.state().doors, ['d:near']);
  const groups = scene.children.filter((o) => o.name === 'use-outline').length;
  list = [near, mid];
  glow.update(0.05);
  assert.equal(scene.children.filter((o) => o.name === 'use-outline').length, groups, 'a door met later reuses a spare line');
  glowOn = false;
  glow.update(0.05);
  assert.equal(glow.state().draws, 0, 'the switch off: nothing');
  glow.dispose();
  scene.remove(house);
}

// ---- the hooks and the switch
const WEB = new URL('../renderers/web/', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, WEB), 'utf8');
for (const [file, re] of [
  ['js/fort-gates.js', /outline: \(\) => leaves/],
  ['js/house-doors.js', /outline: \(\) => entry\.pivots \?\? \[entry\.pivot\]/],
  ['js/house-doors.js', /outline: \(\) => pivots/],
  ['js/house-doors.js', /outline: \(\) => passage\.outline\?\.\(\)/],
  ['js/coach-house.js', /outline: \(\) => pivots/],
  ['js/coach-house.js', /outline: \(\) => \(manPivot/],
  ['js/transport-interactions.js', /outline: \(\) => live\?\.assembly\?\.root/],
  ['js/vessels.js', /outline: \(\) => v\.model\?\.group/],
  ['js/riding.js', /outline: \(\) => h\.built\?\.root/],
  ['js/main.js', /createUseOutline\(\{ scene: scene3d,\s*current: \(\) => \{ const t = interactKey\.lead \?\? interactKey\.current;/],
  // Kevin 2026-12-07: a person is outlined only once picked, and only when the setting says so.
  ['js/main.js', /outlinePerson\(\) && t === interactKey\.selected/],
  // Kevin 2026-12-07: a picked person is marked on their name card by default; the outline is a choice.
  ['js/main.js', /setPicked\?\.\(\['card', 'both'\]\.includes\(hud\.settings\.pickMark \?\? 'card'\)/],
  ['js/hud.js', /pickMark: 'card',/],
  // A BackSide material's normal comes flipped: the person's shell must still push OUT.
  ['js/use-outline.js', /#ifdef FLIP_SIDED\s*outN = - outN;/],
  ['js/hud.js', /wireSelect\('s-pick-mark', 'pickMark', 'card'\)/],
  ['js/main.js', /api\.useOutline\?\.update\(elapsed\)/],
  ['js/hud.js', /useOutline: true,/],
  ['js/hud.js', /wireToggle\('s-use-outline', 'useOutline'\)/],
  // Kevin 2026-12-11: the doors near you that open glow, a switch beside Outline what you can use.
  ['js/hud.js', /doorGlow: true,/],
  ['js/hud.js', /wireToggle\('s-door-glow', 'doorGlow'\)/],
  ['js/main.js', /api\.doorGlow\?\.update\(elapsed\)/],
  ['js/main.js', /enabled: \(\) => hud\.settings\.doorGlow !== false/],
  // the doorway's mark, where the eye could see it (markSeen: not from within its own building, 2026-12-25)
  ['js/interior-entry.js', /outline: \(\) => \(markSeen\(entry, seenFrom, [^\n]*\) \? mark : null\),/],
]) assert.match(read(file), re, `${file}: ${re}`);
const html = read('index.html');
// Kevin 2026-12-07: for everyone, not only Expert: Settings › Display › Nearby people.
const nearbyPeople = html.slice(html.indexOf('<h4>Nearby people</h4>'), html.indexOf('</div>', html.indexOf('<h4>Nearby people</h4>')));
assert.match(html.slice(html.lastIndexOf('data-set-pane=', html.indexOf('<h4>Nearby people</h4>')), html.indexOf('<h4>Nearby people</h4>')), /"display"/);
assert.match(nearbyPeople, /<input type="checkbox" id="s-use-outline">/, 'Settings › Display › Nearby people carries the switch');
assert.equal((html.match(/id="s-use-outline"/g) ?? []).length, 1);
assert.match(nearbyPeople, /<input type="checkbox" id="s-door-glow">/, 'Glow on doors you can open sits with it');
// Kevin 2026-12-09 (1871: name cards and Outline what you can use both off, Show who you picked
// "Their name card", and a picked man still drawn with the rim): a person is outlined only where
// the pick mark says outline, or a card mark falls back to it while Outline what you can use is on.
assert.equal(personOutlined({ pickMark: 'card', nameCards: false, useOutline: false }), false, "Kevin's settings: no outline");
assert.equal(personOutlined({ pickMark: 'card', nameCards: true, useOutline: true }), false, 'the card marks the pick');
assert.equal(personOutlined({ pickMark: 'card', nameCards: false, useOutline: true }), true, 'no cards to mark: outline, while outlines are on');
assert.equal(personOutlined({ pickMark: 'card', nameCards: false }), true, 'useOutline defaults on');
assert.equal(personOutlined({ pickMark: 'person', useOutline: false }), true, 'an outline chosen as the pick mark is drawn');
assert.equal(personOutlined({ pickMark: 'both', nameCards: false, useOutline: false }), true);
assert.equal(personOutlined({ pickMark: 'none', nameCards: false, useOutline: true }), false, 'no pick mark: none');
assert.equal(personOutlined({}), false, 'defaults: the name card');
assert.match(read('js/main.js'), /const outlinePerson = \(\) => personOutlined\(hud\.settings\);/);
// The Dark Mod is credited for the technique.
assert.match(read('js/use-outline.js'), /FrobOutlineStage\.cpp/);

console.log('use-outline: nothing untargeted, door frame, person silhouette, cap, pooling, door glow, switch and hooks OK (T-4034)');
