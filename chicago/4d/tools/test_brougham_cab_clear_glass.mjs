#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4311 round 12 (People H26). The review of dev after round 11 (build-server pictures
 * riders/glessner-brougham-passenger-kerbside) and Kevin's MacBook (27 December, h26-panels) still
 * found the cab's inside behind Mr. Glessner flat, untextured grey, though round 11 had buttoned
 * the lining (tools/test_brougham_cab_lining.mjs). What the pictures draw is the lining seen
 * THROUGH the cab's glass, and that glass (glass.js plainTransmissiveGlass: the GLB's near-white
 * glass alpha-blended at 0.2) laid a fifth of its own lit white over everything behind it.
 *
 * On the real brougham-v20-near.glb and -mid.glb, assembled as driven-assembly-loader.js does
 * (glass.js, the door cut, coachwork.js, cab-door.js showCabInside with the row's cab_inside):
 *
 *   - every glass material of the cab (door lights, the glazed quarters, the front lights) is
 *     clear after showCabInside (no diffuse colour; reflection added over the scene dimmed by
 *     1 - transmission), and dispose puts each back as it was;
 *   - from the review's two cameras (2.3 m off his head, level, aimed 0.2 m under it, 40 degree
 *     lens, 960 x 600, every 4th pixel), the lines that enter by cab glass and meet the lining:
 *     what the frame is made of there, in a fixed light (the lining in the cab's enclosed light
 *     0.45, the glass's own colour lit by 1, the sky 1): the share of each seen value that is the
 *     glass's own white, and the buttoning's contrast (the spread of the seen values over their
 *     mean), dev against now, for the lines through exactly one pane. What the glass reflects (the
 *     street and sky, by Fresnel) is the same before and after and is left out.
 *
 *   - the bright line along every window's lower edge in the same pictures is the use outline
 *     (use-outline.js: the lamp-white line round the thing Interact names, here the team) drawn
 *     on the cab's lining: on the inner sill, whose normals turn from up to inward, n.v passes 0
 *     and its silhouette test lights (round 12's picture run 52162100164 found the outline's pass
 *     for surface_vehicle_body_0:lining at the line's pixels). The meshes the outline draws for
 *     the coach, with the lining outlined (dev) and now that the lining says it is no edge of the
 *     coach (userData.noUseOutline).
 *
 * Node evidence only: geometry, materials and ray casts on the CPU, an idealised light. No GPU,
 * no device, no picture.
 */
import fs from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
const { createCabDoor, showCabInside, cabInsideSpec, liningShade } = await import('../renderers/web/js/cab-door.js');
const { plainTransmissiveGlass } = await import('../renderers/web/js/glass.js');
const { applyCoachwork } = await import('../renderers/web/js/coachwork.js');
const { outlineMeshes, MAX_PARTS } = await import('../renderers/web/js/use-outline.js');

const ROOT = new URL('../', import.meta.url);
const row = JSON.parse(fs.readFileSync(new URL('data/transport/driven/loops.json', ROOT), 'utf8')).rows
  .find(r => r.id === 'prairie_driven_brougham_glessner_1904');
let failures = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}`); if (!cond) failures++; };
// clear glass is off by default (cab-door.js clear_glass); this check turns it on to test the drawing
const S = cabInsideSpec({ ...row.cab_inside, clear_glass: true });
const out = [];

async function coach(file, opts = {}) {
  const b = fs.readFileSync(new URL(`renderers/web/${file}`, ROOT));
  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '');
  plainTransmissiveGlass(g.scene);
  const door = createCabDoor(g.scene, row.cab_door); door.set(0);
  applyCoachwork(g.scene, row.vehicle_finish, { wheelRadius_m: row.wheel_radii_m[0] });
  const glasses = new Set();
  g.scene.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && o.material.transparent && /glass/.test(o.material.name)) glasses.add(o.material); });
  // dev's glass, as plainTransmissiveGlass leaves it (the quarter takes a copy of the cabin glass).
  const dev = new Map([...glasses].map(m => [m.name, { colour: m.color.clone(), opacity: m.opacity }]));
  dev.set(`thin_physical_cabin_glass_reconstruction:quarter`, dev.get('thin_physical_cabin_glass_reconstruction'));
  const inside = showCabInside(g.scene, { ...row.cab_inside, clear_glass: !opts.plain });
  g.scene.updateMatrixWorld(true);
  const solids = []; g.scene.traverse(o => { if (o.isMesh && o.visible) solids.push(o); });
  return { scene: g.scene, inside, solids, before: glasses, dev };
}
const matOf = h => Array.isArray(h.object.material) ? h.object.material[h.face.materialIndex] : h.object.material;
const ray = new THREE.Raycaster();
const P = row.passengers[0].seat_local_m;
const head = new THREE.Vector3(P[0], 1.83, P[2]);
const camera = side => {
  const cam = new THREE.PerspectiveCamera(40, 960 / 600, .05, 100);
  cam.position.set(head.x + side * 2.3, head.y, head.z); cam.lookAt(head.x, head.y - .2, head.z); cam.updateMatrixWorld(true);
  return cam;
};
const schlick = c => 0.04 + 0.96 * (1 - Math.max(0, Math.min(1, c))) ** 5;
// What the glass reflects is the street and sky round it, the same physics before and after, so it is
// left out: this measures what the glass's OWN colour does to the lining seen through one pane.
const LIT_GLASS = 1, ENCLOSED = S.enclosed, SKY = 0;

function seen(c, side, era) {
  const cam = camera(side), vals = [], veil = [];
  const n = new THREE.Vector3();
  for (let py = 0; py < 600; py += 4) for (let px = 0; px < 960; px += 4) {
    ray.setFromCamera(new THREE.Vector2((px + .5) / 480 - 1, 1 - (py + .5) / 300), cam); ray.far = 12;
    const hits = ray.intersectObjects(c.solids, false);
    const k = hits.findIndex(h => !matOf(h).transparent);
    if (k !== 1) continue;                                     // through exactly one pane
    const first = hits[k];
    if (!/:lining$/.test(first.object.name)) continue;
    n.copy(first.face.normal).transformDirection(first.object.matrixWorld);
    const a = S.lining_rgb[1] * liningShade(first.point.toArray(), n.toArray(), S);
    let C = a * ENCLOSED, white = 0;
    for (let i = k - 1; i >= 0; i--) {                         // glass layers, back to front
      const m = matOf(hits[i]);
      const cos = Math.abs(hits[i].face.normal.clone().transformDirection(hits[i].object.matrixWorld).dot(ray.ray.direction));
      if (era === 'dev') {
        const d = c.dev.get(m.name) ?? { colour: new THREE.Color(1, 1, 1), opacity: 0.2 };
        const w = d.opacity * d.colour.g * LIT_GLASS;
        C = (1 - d.opacity) * C + w + d.opacity * schlick(cos) * SKY; white = (1 - d.opacity) * white + w;
      } else {
        C = (1 - m.opacity) * C + m.color.g * LIT_GLASS * m.opacity + schlick(cos) * SKY; white = (1 - m.opacity) * white + m.color.g * m.opacity;
      }
    }
    vals.push(C); veil.push(white / C);
  }
  const mean = vals.reduce((s, x) => s + x, 0) / (vals.length || 1);
  const sd = Math.sqrt(vals.reduce((s, x) => s + (x - mean) ** 2, 0) / (vals.length || 1));
  const sorted = [...vals].sort((p, q) => p - q), q = f => sorted[Math.floor(f * (sorted.length - 1))] ?? 0;
  return { lines: vals.length, mean, contrast: (q(.95) - q(.05)) / (mean || 1), cv: sd / (mean || 1), veil: veil.reduce((s, x) => s + x, 0) / (veil.length || 1) };
}

for (const file of [row.vehicle_file, row.vehicle_file_light].filter(Boolean)) {
  const tag = file.split('/').pop();
  const c = await coach(file);
  const glasses = new Set(); c.scene.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && /glass/.test(o.material.name) && o.material.transparent) glasses.add(o.material); });
  const clear = [...glasses].filter(m => m.color.r === 0 && m.color.g === 0 && m.color.b === 0 && m.blending === THREE.CustomBlending
    && m.blendSrc === THREE.OneFactor && m.blendDst === THREE.OneMinusSrcAlphaFactor && Math.abs(m.opacity - (1 - S.glass_transmission)) < 1e-9);
  ok(glasses.size >= 3 && clear.length === glasses.size && c.inside.clear_glass === glasses.size,
    `${tag}: ${clear.length} of ${glasses.size} cab glass materials clear (${[...glasses].map(m => m.name.replace(/_reconstruction/, '')).join(', ')}): no diffuse colour, ${(S.glass_transmission * 100).toFixed(0)} % let through, reflection added`);
  const r = {};
  for (const side of [1, -1]) {
    const name = side > 0 ? 'kerb side' : 'street side';
    const d = seen(c, side, 'dev'), now = seen(c, side, 'now');
    ok(d.lines > 200 && now.lines === d.lines, `${tag}: ${name}: ${now.lines} lines enter by the cab glass and meet the lining`);
    ok(d.veil > 0.5 && now.veil < 0.05, `${tag}: ${name}: the glass's own white in what is seen there: dev ${(d.veil * 100).toFixed(0)} % -> now ${(now.veil * 100).toFixed(1)} %`);
    ok(now.contrast > 3 * d.contrast && now.contrast > 0.35, `${tag}: ${name}: the buttoning's contrast through the glass (5-95 % spread over the mean): dev ${d.contrast.toFixed(3)} -> now ${now.contrast.toFixed(3)}; mean seen ${d.mean.toFixed(3)} -> ${now.mean.toFixed(3)}`);
    r[name] = { d, now };
  }
  out.push(`${tag}: ` + Object.entries(r).map(([k, { d, now }]) => `${k}: ${now.lines} lines, glass white ${(d.veil * 100).toFixed(0)}% -> ${(now.veil * 100).toFixed(1)}%, buttoning contrast ${d.contrast.toFixed(3)} -> ${now.contrast.toFixed(3)}`).join('; '));
  const mats = [...glasses].filter(m => !/:quarter$/.test(m.name));
  c.inside.dispose();
  ok(mats.every(m => m.blending === THREE.NormalBlending && m.opacity === c.dev.get(m.name).opacity && m.color.equals(c.dev.get(m.name).colour)),
    `${tag}: dispose puts the ${mats.length} glass materials back as they were (colour, opacity, normal blending)`);
}
console.log(out.join('\n'));
// and as the coach is drawn today: clear glass off by default (cab-door.js clear_glass, set back after
// the round's batch pictures), so the glass is dev's
for (const file of [row.vehicle_file, row.vehicle_file_light].filter(Boolean)) {
  const tag = file.split('/').pop();
  const c = await coach(file, { plain: true });
  ok(cabInsideSpec(row.cab_inside).clear_glass === false && c.inside.clear_glass === 0
    && [...c.before].every(m => m.blending === THREE.NormalBlending && m.color.equals(c.dev.get(m.name)?.colour ?? m.color)),
    `${tag}: by default the cab glass is left as dev draws it (clear glass off)`);
  c.inside.dispose();
}

// ---- the use outline and the cab's lining -------------------------------------------------------
for (const file of [row.vehicle_file, row.vehicle_file_light].filter(Boolean)) {
  const tag = file.split('/').pop();
  const c = await coach(file);
  const scene = new THREE.Scene(); scene.add(c.scene); scene.updateMatrixWorld(true);
  const liners = c.solids.filter(o => /:lining$/.test(o.name));
  const now = new Set(outlineMeshes([c.scene], { max: 64 }).map(x => x.mesh));
  for (const l of liners) delete l.userData.noUseOutline;
  const dev = new Set(outlineMeshes([c.scene], { max: 64 }).map(x => x.mesh));
  const dev12 = outlineMeshes([c.scene]).filter(x => liners.includes(x.mesh)).length; // the parts the outline draws, its 12 largest
  for (const l of liners) l.userData.noUseOutline = true;
  const now12 = outlineMeshes([c.scene]).filter(x => liners.includes(x.mesh)).length;
  ok(dev12 > 0 && now12 === 0, `${tag}: cab linings among the outline's ${MAX_PARTS} largest parts: dev ${dev12} -> now ${now12}`);
  ok(liners.length >= 2 && liners.every(l => dev.has(l) && !now.has(l)) && now.size === dev.size - liners.length,
    `${tag}: the use outline draws ${dev.size} of the coach's meshes on dev, the ${liners.length} cab linings among them; now ${now.size}, no lining`);
}
if (failures) { console.error(`test_brougham_cab_clear_glass: ${failures} failed`); process.exit(1); }
console.log('test_brougham_cab_clear_glass: PASS');
