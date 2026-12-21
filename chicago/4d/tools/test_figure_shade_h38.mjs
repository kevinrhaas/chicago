// SPDX-License-Identifier: GPL-3.0-or-later
// T-4323 (People H38) — every person takes the sun's shade where they stand, at every distance
// they are drawn, built figure and crowd alike (renderers/web/js/figure-shade.js; humans.js
// applyCosts and its level swaps; crowd.js's middle bodies, cards and carried loads).
//
// Without a GPU, on the real modules, it walks one person away from the eye along a continuous
// route, 0.25 m a step from 2 m to 300 m, and requires:
//  - the rule: taking the sun's shadow does not change at any boundary a person crosses on the
//    way (casting's 30 m, the crowd's 28 m hand-over, its 70/90/110 m card edges, the 140 m
//    drawing range); it holds out to the sun's widest shadow box (world.js SHADOW_REACH_M and
//    every main.js DETAIL shadowReachM), past which three reads the point as lit anyway;
//  - a built figure (humans.js HumanActor.applyCosts on a figure of body, coat, hair cards, a
//    hat, spectacles and teeth): EVERY piece takes the shade wherever the figure is drawn (the
//    hair, hat and spectacles put on after the body never did before); casting is exactly
//    what it was (within humanShadowM, at levels up to humanShadowLod) for the body; a hat or a
//    spectacle wire casts only while the body casts (no hat's shadow on the road without a
//    figure's, out to 140 m, as before), and hair cards and teeth never cast;
//  - the crowd (crowd.js, a real layer built over a stand-in figure): its middle bodies, its
//    cards and its carried loads take the sun's shade and cast none;
//  - actor and crowd agree at every step of the route where either draws the person;
//  - taking the shade compiles nothing new: in the vendored three (r185) receiveShadow is a
//    uniform tested in the light loop, not a program define, so no program and no byte is added.
// Day and night light are otherwise unchanged; the visual look in motion needs real views.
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
const js = (f) => import(new URL(`../renderers/web/js/${f}`, import.meta.url).href);
const shade = await js('figure-shade.js');
const humans = await js('humans.js');
const crowd = await js('crowd.js');
const read = (f) => fs.readFileSync(new URL(`../renderers/web/js/${f}`, import.meta.url), 'utf8');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

const ROUTE = [];
for (let d = 2; d <= 300 + 1e-9; d += 0.25) ROUTE.push(+d.toFixed(2));

// ── the rule ────────────────────────────────────────────────────────────────────────────────
{
  const reach = Number(read('world.js').match(/export const SHADOW_REACH_M = (\d+(?:\.\d+)?);/)?.[1]);
  ok(shade.SUN_SHADE_M === reach, `a figure takes the shade out to the sun's box (${shade.SUN_SHADE_M} m, world.js ${reach} m)`);
  const tiers = [...read('main.js').matchAll(/shadowReachM: (\d+)/g)].map((m) => Number(m[1]));
  ok(tiers.length >= 3 && tiers.every((r) => r <= shade.SUN_SHADE_M), `no tier's box reaches past it (${tiers.join(', ')} m)`);
  ok(humans.DRAW_M < shade.SUN_SHADE_M && crowd.MID.full[1] < shade.SUN_SHADE_M,
    `every body drawn takes it (built to ${humans.DRAW_M} m, crowd bodies to ${crowd.MID.full[1]} m)`);
  const edges = [humans.SHADOW_M, humans.humanShadowM('full'), humans.DRAW_M, crowd.MID.full[0],
    ...Object.values(crowd.MID).map((m) => m[1]), crowd.HYST_M + crowd.MID.full[0]];
  for (const e of edges) {
    ok(shade.figureTakesShade(e - 0.01) && shade.figureTakesShade(e + 0.01), `no change in shade at ${e} m`);
  }
  let flips = 0;
  for (let i = 1; i < ROUTE.length; i++) if (shade.figureTakesShade(ROUTE[i]) !== shade.figureTakesShade(ROUTE[i - 1])) flips++;
  ok(flips === 1, `one change along 2–300 m, at the box's edge (${flips})`);
  ok(!shade.figureTakesShade(NaN) && !shade.figureTakesShade(-1) && !shade.figureTakesShade(Infinity), 'no distance, no shade');
}

// ── a built figure ──────────────────────────────────────────────────────────────────────────
{
  const mat = () => new THREE.MeshStandardMaterial();
  const scene = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BufferGeometry(), mat()); body.name = 'body';
  const coat = new THREE.Mesh(new THREE.BufferGeometry(), mat()); coat.name = 'coat';
  const kit = new THREE.Mesh(new THREE.BufferGeometry(), mat()); kit.name = 'garrison_drum';
  scene.add(body, coat, kit);
  // Put on after the body, as humans.js build does, each made as its module makes it.
  const hair = new THREE.Mesh(new THREE.BufferGeometry(), mat()); hair.name = 'hair_cards'; hair.castShadow = false; hair.receiveShadow = false;
  const hat = new THREE.Mesh(new THREE.BufferGeometry(), mat()); hat.name = 'headwear_top_hat'; hat.castShadow = true; hat.receiveShadow = false;
  const wire = new THREE.Mesh(new THREE.BufferGeometry(), mat()); wire.name = 'spectacles_wire'; wire.castShadow = true;
  const teeth = new THREE.Mesh(new THREE.BufferGeometry(), mat()); teeth.name = 'teeth'; teeth.castShadow = false;
  const head = new THREE.Group(); head.add(hair, hat, wire, teeth); scene.add(head);
  const late = [hair, hat, wire, teeth];
  const figure = { body: { lod: 0, scene, meshes: [body, coat], extras: [kit], faces: [] },
    tier: 'full', distance: 2, costs: '', expression: {}, variation: null, applyFace() {} };
  const apply = (d, lod = 0) => { figure.distance = d; figure.body.lod = lod; humans.HumanActor.prototype.applyCosts.call(figure); };
  const shadowM = humans.humanShadowM('full'), shadowLod = humans.humanShadowLod('full');
  // The rule before this ticket, for the record: the body took the shade only within casting's
  // distance, the late pieces and the crowd never. The route must cross where it cut off.
  const cut = ROUTE.filter((d) => d <= humans.DRAW_M && !(d < shadowM)).length;
  ok(cut > 400, `the route walks ${cut} steps where a figure used to stand sunlit in shade`);
  for (const lod of [0, 1, 2, 3]) {
    for (const d of ROUTE) {
      if (d > humans.DRAW_M) break;
      apply(d, lod);
      const casts = d < shadowM && lod <= shadowLod;
      ok([body, coat, kit, ...late].every((m) => m.receiveShadow === true), `every piece takes the shade at ${d} m, level ${lod}`);
      ok(body.castShadow === casts && coat.castShadow === casts && kit.castShadow === casts, `the body casts as before at ${d} m, level ${lod}`);
      ok(hat.castShadow === casts && wire.castShadow === casts, `a hat and spectacles cast only with the body (${d} m, level ${lod})`);
      ok(!hair.castShadow && !teeth.castShadow, `hair cards and teeth never cast (${d} m)`);
    }
  }
  // A level swap (humans.js setLod's warm-up) shades the incoming body by the same rule.
  const next = { scene: new THREE.Group(), meshes: [], extras: [] };
  const piece = new THREE.Mesh(new THREE.BufferGeometry(), mat()); next.scene.add(piece); next.meshes.push(piece);
  const cap = new THREE.Mesh(new THREE.BufferGeometry(), mat()); cap.castShadow = true; next.scene.add(cap);
  ok(shade.shadeFigure(next, false, shade.figureTakesShade(60)) === 2 && piece.receiveShadow && cap.receiveShadow && !cap.castShadow,
    'an incoming level far off takes the shade and its hat casts none');
  shade.shadeFigure(next, true, true);
  ok(cap.castShadow && piece.castShadow, 'and near, the hat casts again by its own make');
  const src = read('humans.js');
  ok(!/receiveShadow = this\.distance < /.test(src), 'humans.js ties no figure\'s shade to casting\'s distance');
  ok((src.match(/shadeFigure\(/g) ?? []).length >= 4, 'every level swap and every band crossing shades the whole figure');
}

// ── the crowd ───────────────────────────────────────────────────────────────────────────────
{
  const bone = new THREE.Bone(); bone.name = 'root';
  const mk = (name, mat, r, color) => {
    const g = new THREE.CylinderGeometry(r, r, 1.6, 12, 8).translate(0, 0.8, 0);
    const n = g.attributes.position.count;
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
    const w = new Float32Array(n * 4); for (let i = 0; i < n; i++) w[i * 4] = 1;
    g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
    const m = new THREE.MeshStandardMaterial({ color }); m.name = mat;
    const mesh = new THREE.SkinnedMesh(g, m); mesh.name = name;
    return mesh;
  };
  const b = mk('fig_body_lod3', 'skin', 0.2, 0xd0a080), coat = mk('fig_coat_lod3', 'garment_outer__coat', 0.21, 0x202840);
  const scene = new THREE.Group(); scene.add(bone, b, coat);
  const skeleton = new THREE.Skeleton([bone]); b.bind(skeleton); coat.bind(skeleton);
  const walk = new THREE.AnimationClip('walk', 1, [new THREE.VectorKeyframeTrack('root.position', [0, 0.5, 1], [0, 0, 0, 0.1, 0, 0, 0, 0, 0])]);
  const idle = new THREE.AnimationClip('idle', 1, [new THREE.VectorKeyframeTrack('root.position', [0, 1], [0, 0, 0, 0, 0, 0])]);
  const renderer = { getRenderTarget: () => null, getClearColor: (c) => c, getClearAlpha: () => 0, setRenderTarget() {}, setClearColor() {}, render() {} };
  const assets = { acquire: () => Promise.resolve({ scene, animations: [walk, idle] }), release() {} };
  // One person a step along the route ahead of the eye (north is -z, the camera's view), some carrying.
  const spots = ROUTE.filter((d) => d >= 20 && d <= 280 && Math.round(d * 4) % 8 === 0).map((d, i) => ({
    person: `p${i}`, asset_id: 'coat', at: { e: (i % 7) - 3, n: d, heading_deg: 0 }, d, load: i % 5 === 0 ? 'trunk' : undefined }));
  const layer = crowd.createCrowd({ renderer, humans: { actors: [], assets }, days: { outdoors: () => spots }, tier: 'full' });
  const camera = new THREE.PerspectiveCamera(60, 1.6);
  for (let i = 0; i < 4; i++) layer.update(0.05, camera);
  await new Promise((r) => setImmediate(r));
  for (let i = 0; i < 40; i++) layer.update(0.05, camera);
  const c = layer.census();
  ok(c.mid > 0 && c.far > 0, `the crowd draws the route's people as bodies and cards (${c.mid} and ${c.far})`);
  const pieces = [];
  layer.group.traverse((o) => { if (o.isMesh) pieces.push(o); });
  const kinds = { mid: pieces.filter((o) => o.name === 'crowd_mid'), card: pieces.filter((o) => o.name === 'crowd_cards'),
    load: pieces.filter((o) => /^crowd_load_/.test(o.name)) };
  for (const [k, list] of Object.entries(kinds)) {
    ok(list.length > 0, `the crowd has its ${k} pieces (${list.length})`);
    for (const m of list) ok(m.receiveShadow === true && m.castShadow === false, `${m.name} takes the sun's shade and casts none`);
  }
  // Actor and crowd agree all along the route: whichever draws the person there, it takes the shade.
  const near = humans.DRAW_M, mid = crowd.MID.full;
  let both = 0;
  for (const d of ROUTE) {
    const actor = d <= near ? shade.figureTakesShade(d) : null;
    const theirs = d >= mid[0] ? (d <= mid[1] ? kinds.mid[0].receiveShadow : kinds.card[0].receiveShadow) && shade.figureTakesShade(d) : null;
    if (actor !== null && theirs !== null) { ok(actor === theirs, `actor and crowd take the same shade at ${d} m`); both++; }
  }
  ok(both > 400, `the route's shared stretch is walked (${both} steps)`);
  layer.dispose();
}

// ── nothing compiled, nothing allocated ─────────────────────────────────────────────────────
{
  const pars = THREE.ShaderChunk.lights_pars_begin, begin = THREE.ShaderChunk.lights_fragment_begin;
  ok(/uniform bool receiveShadow;/.test(pars), 'three r185 takes receiveShadow as a uniform');
  ok(/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap/.test(begin),
    'and tests it in the sun\'s loop, so taking the shade is the same program');
  const src = fs.readFileSync(new URL(threeURL), 'utf8');
  ok(!/parameters\.receiveShadow|receiveShadow: object\.receiveShadow/.test(src), 'receiveShadow is no program parameter');
}

console.log(`test_figure_shade_h38: ${checks} checks passed`);
