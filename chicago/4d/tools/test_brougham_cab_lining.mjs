#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4311 round 11 (People H26). The review of dev after round 10 (build-server pictures
 * riders/glessner-brougham-passenger-*) and Kevin's MacBook on Metal (27 December, h26-panels)
 * both found, behind Mr. Glessner in the brougham, flat untextured grey slabs, and a bright hard
 * line along the lower edge of the rear quarter's glass. On the real brougham-v20-near.glb and
 * -mid.glb, assembled as driven-assembly-loader.js does (glass.js plainTransmissiveGlass, the door
 * cut, coachwork.js applyCoachwork, cab-door.js showCabInside with the row's cab_inside), from the
 * review's two cameras (2.3 m off his head, level, aimed 0.2 m under it, 40 degree lens, 960 x 600):
 *
 *   - the slabs: what the lines entering by the near quarter's glass meet first behind it (every
 *     6th pixel), and, on the cab's lining, the cloth's albedo factor there (cab-door.js
 *     liningShade, the rule the shader draws): one flat value before (round 9's plain drab), the
 *     buttoned cloth's spread after; and the light from all round inside the closed cab;
 *   - the line: along the quarter's lower edge (every 2 cm), the lacquer the eye meets at the
 *     waist rail's outer edge and the panel's top row, with its drawn (interpolated) normal; for
 *     a sun at every height from 10 to 85 degrees and every bearing on that side, the clear coat's
 *     and the paint's GGX highlight there (three's own BRDF: GGX, Smith-correlated visibility,
 *     Schlick), counted white where it passes 1 under a sun of 3 (the town's noon): the share of
 *     sun places that draw a white line along a quarter of the edge or more, round 10's 45 degree
 *     moulding against round 11's edge shaded as the panel below it.
 *
 * Node evidence only: geometry, materials, ray casts and the BRDF on the CPU. No GPU, no device,
 * no picture.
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

const ROOT = new URL('../', import.meta.url);
const row = JSON.parse(fs.readFileSync(new URL('data/transport/driven/loops.json', ROOT), 'utf8')).rows
  .find(r => r.id === 'prairie_driven_brougham_glessner_1904');
let failures = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}`); if (!cond) failures++; };
const lines = [];
const S = cabInsideSpec(row.cab_inside);
ok(S.bevel_deg === 95 && S.enclosed < 1 && S.tuft_depth > 0, `the row's cab_inside: the waist edge shaded as the panel (bevel ${S.bevel_deg}), the lining buttoned (depth ${S.tuft_depth}) in enclosed light (${S.enclosed})`);

async function coach(file, inside) {
  const b = fs.readFileSync(new URL(`renderers/web/${file}`, ROOT));
  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '');
  plainTransmissiveGlass(g.scene);
  const door = createCabDoor(g.scene, row.cab_door); door.set(0);
  const coachwork = applyCoachwork(g.scene, row.vehicle_finish, { wheelRadius_m: row.wheel_radii_m[0] });
  const shown = showCabInside(g.scene, inside);
  g.scene.updateMatrixWorld(true);
  const solids = []; g.scene.traverse(o => { if (o.isMesh && o.visible) solids.push(o); });
  return { scene: g.scene, door, coachwork, inside: shown, solids };
}
const matOf = h => Array.isArray(h.object.material) ? h.object.material[h.face.materialIndex] : h.object.material;
const isGlass = m => m.transparent && m.opacity < .5;
const ray = new THREE.Raycaster();
const P = row.passengers[0].seat_local_m;
const head = new THREE.Vector3(P[0], 1.83, P[2]);
const camera = side => {
  const cam = new THREE.PerspectiveCamera(40, 960 / 600, .05, 100);
  cam.position.set(head.x + side * 2.3, head.y, head.z); cam.lookAt(head.x, head.y - .2, head.z); cam.updateMatrixWorld(true);
  return cam;
};
const quarterGlass = c => c.solids.find(o => /^surface_vehicle_body/.test(o.name) && !Array.isArray(o.material) && /:quarter$/.test(o.material.name))?.material ?? null;

// ---- the slabs ----------------------------------------------------------------------------
function behind(c, side, q) {
  const cam = camera(side), out = { lines: 0, lining: 0, seat: 0, body: 0, street: 0, shades: [] };
  const n = new THREE.Vector3();
  for (let py = 0; py < 600; py += 6) for (let px = 0; px < 960; px += 6) {
    ray.setFromCamera(new THREE.Vector2((px + .5) / 480 - 1, 1 - (py + .5) / 300), cam); ray.far = 12;
    const hits = ray.intersectObjects(c.solids, false);
    if (!hits.length || matOf(hits[0]) !== q || Math.sign(hits[0].point.x) !== side) continue;
    out.lines++;
    const first = hits.find(h => !isGlass(matOf(h)));
    if (!first || Math.abs(first.point.x) >= S.glazing_x_m) { out.street++; continue; }
    if (/:lining$/.test(first.object.name)) {
      out.lining++;
      n.copy(first.face.normal).transformDirection(first.object.matrixWorld);
      out.shades.push(liningShade(first.point.toArray(), n.toArray(), S));
    } else if (/upholstery|leather/.test(matOf(first).name)) out.seat++;
    else out.body++;
  }
  return out;
}
const stats = a => {
  if (!a.length) return { min: 1, max: 1, mean: 1, sd: 0 };
  const mean = a.reduce((s, x) => s + x, 0) / a.length;
  return { min: Math.min(...a), max: Math.max(...a), mean, sd: Math.sqrt(a.reduce((s, x) => s + (x - mean) ** 2, 0) / a.length) };
};

// ---- the line -----------------------------------------------------------------------------
// three's BRDF (bsdfs.glsl.js): GGX, Smith-correlated visibility, Schlick with F0 0.04.
const D_GGX = (a, nh) => { const a2 = a * a, d = nh * nh * (a2 - 1) + 1; return a2 / (Math.PI * d * d); };
const V_Smith = (a, nl, nv) => { const a2 = a * a; return 0.5 / Math.max(1e-6, nl * Math.sqrt(a2 + (1 - a2) * nv * nv) + nv * Math.sqrt(a2 + (1 - a2) * nl * nl)); };
const F_Schlick = vh => 0.04 + 0.96 * (1 - vh) ** 5;
const SUN = 3;
function glint(n, v, l, roughness) {
  const nl = n.dot(l), nv = n.dot(v);
  if (nl <= 0 || nv <= 0) return 0;
  const h = v.clone().add(l).normalize();
  return D_GGX(roughness * roughness, Math.max(0, n.dot(h))) * V_Smith(roughness * roughness, nl, nv) * F_Schlick(Math.max(0, v.dot(h))) * nl * SUN;
}
function edge(c, side) {
  const cam = camera(side).position, cols = [];
  const quarters = c.solids.filter(o => !Array.isArray(o.material) && /:quarter$/.test(o.material.name));
  const box = new THREE.Box3(); for (const q of quarters) box.expandByObject(q);
  const nA = new THREE.Vector3(), nB = new THREE.Vector3(), nC = new THREE.Vector3();
  for (let z = box.min.z + .02; z <= box.max.z - .02; z += .02) {
    const col = [];
    for (let y = 1.47; y >= 1.44; y -= .0005) {
      const t = new THREE.Vector3(side * .62, y, z), dir = t.clone().sub(cam).normalize();
      ray.set(cam, dir); ray.far = 6;
      const h = ray.intersectObjects(c.solids, false).find(x => !isGlass(matOf(x)));
      if (!h || !/lacquer/.test(matOf(h).name) || /:lining$/.test(h.object.name)) continue;
      if (Math.abs(h.point.x) < S.glazing_x_m - 1e-4 || Math.abs(h.point.y - S.sill_y_m) > .012) continue;
      const N = h.object.geometry.attributes.normal;
      nA.fromBufferAttribute(N, h.face.a).multiplyScalar(h.barycoord.x);
      nB.fromBufferAttribute(N, h.face.b).multiplyScalar(h.barycoord.y);
      nC.fromBufferAttribute(N, h.face.c).multiplyScalar(h.barycoord.z);
      const n = nA.clone().add(nB).add(nC).normalize().transformDirection(h.object.matrixWorld);
      col.push({ n, v: cam.clone().sub(h.point).normalize(), m: matOf(h) });
    }
    if (col.length) cols.push(col);
  }
  // Every sun place on this side: heights 10..85, bearings -80..80 off the side's outward normal.
  const suns = [];
  for (let el = 10; el <= 85; el += 5) for (let az = -80; az <= 80; az += 10) {
    const e = el * Math.PI / 180, a = az * Math.PI / 180;
    suns.push(new THREE.Vector3(side * Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)));
  }
  let whiteSuns = 0, worst = 0, ups = [];
  for (const col of cols) for (const s of col) ups.push(Math.asin(Math.max(-1, Math.min(1, s.n.y))) * 180 / Math.PI);
  for (const l of suns) {
    let lit = 0;
    for (const col of cols) {
      const peak = Math.max(...col.map(s => Math.max(glint(s.n, s.v, l, s.m.clearcoatRoughness ?? 1) * (s.m.clearcoat ?? 0), glint(s.n, s.v, l, s.m.roughness))));
      worst = Math.max(worst, peak);
      if (peak > 1) lit++;
    }
    if (cols.length && lit >= cols.length / 4) whiteSuns++;
  }
  return { cols: cols.length, suns: suns.length, whiteSuns, worst, up: [Math.min(...ups), Math.max(...ups)] };
}

for (const file of [row.vehicle_file, row.vehicle_file_light].filter(Boolean)) {
  const tag = file.split('/').pop();
  const dev = await coach(file, { ...row.cab_inside, bevel_deg: 45 });
  const now = await coach(file, row.cab_inside);
  const q = quarterGlass(now);
  // The lining's own materials: one program, buttoned cloth, the enclosed light.
  const liners = now.solids.filter(o => /:lining$/.test(o.name));
  const mats = liners.flatMap(o => o.material);
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  mats[0].onBeforeCompile(shader, null);
  ok(liners.length >= 2 && mats.every(m => m.userData.cabLining && m.customProgramCacheKey() === mats[0].customProgramCacheKey())
    && /cabLiningTuft/.test(shader.fragmentShader) && /cabLiningFill = mix\( cabLiningMore\.z, cabLiningMore\.y,/.test(shader.fragmentShader) && /reflectedLight\.indirectDiffuse = .* \* cabLiningFill;/.test(shader.fragmentShader),
  `${tag}: ${liners.length} liners, ${mats.length} lining materials under one program key, drawing the buttoned cloth and the enclosed light`);
  const result = {};
  for (const side of [1, -1]) {
    const name = side > 0 ? 'kerb side' : 'street side';
    const b = behind(now, side, q), s = stats(b.shades);
    ok(b.lining > b.lines * .25, `${tag}: ${name}: of ${b.lines} lines in by the near quarter, ${b.lining} meet the lining first (the slabs), seat ${b.seat}, body ${b.body}, the street ${b.street}`);
    ok(s.sd > .08 && s.max - s.min > .4 && s.min > .25, `${tag}: ${name}: the lining's albedo there: one flat value before (spread 0); now ${s.min.toFixed(2)} to ${s.max.toFixed(2)}, mean ${s.mean.toFixed(2)}, sd ${s.sd.toFixed(3)} (pads, creases and buttons)`);
    const e0 = edge(dev, side), e1 = edge(now, side);
    ok(e0.cols >= 15 && e1.cols >= 15, `${tag}: ${name}: the waist rail's outer edge met along ${e1.cols} columns of the quarter's lower edge`);
    ok(e0.whiteSuns >= 15 && e1.whiteSuns === 0,
      `${tag}: ${name}: sun places drawing a white line along a quarter of the edge or more: round 10 ${e0.whiteSuns} of ${e0.suns} (normals ${e0.up[0].toFixed(0)} to ${e0.up[1].toFixed(0)} degrees up), now ${e1.whiteSuns} (normals ${e1.up[0].toFixed(0)} to ${e1.up[1].toFixed(0)}); brightest highlight ${e0.worst.toFixed(1)} -> ${e1.worst.toFixed(2)}`);
    result[name] = { b, s, e0, e1 };
  }
  lines.push(`${tag}: ` + Object.entries(result).map(([k, { b, s, e0, e1 }]) =>
    `${k}: lining ${b.lining}/${b.lines} lines, albedo 1.00 flat -> ${s.min.toFixed(2)}..${s.max.toFixed(2)} sd ${s.sd.toFixed(3)}; white-line suns ${e0.whiteSuns}/${e0.suns} -> ${e1.whiteSuns}/${e1.suns}, peak ${e0.worst.toFixed(1)} -> ${e1.worst.toFixed(2)}`).join('; ')
    + `; indirect light inside 1 -> ${S.enclosed}`);
  // Dispose gives back every material and frees the lining's own.
  now.inside.dispose();
  ok(!now.solids.some(o => o.parent && /:lining$/.test(o.name) && o.parent.children.includes(o)) && mats.every(m => !m.userData.__live),
    `${tag}: dispose takes the lining off`);
  dev.inside.dispose(); dev.coachwork.dispose(); now.coachwork.dispose();
}
console.log(lines.join('\n'));
if (failures) { console.error(`test_brougham_cab_lining: ${failures} failed`); process.exit(1); }
console.log('test_brougham_cab_lining: PASS');
