#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4311 round 10 (People H26). The independent review of dev after round 9 (#3354, build-server
 * pictures riders/glessner-brougham-passenger-kerbside and -streetside) still found, from the
 * street side, the brougham's quarter window solid black with Mr. Glessner hidden, and from the
 * kerb side Mr. Glessner against a flat pale panel with a hard lower edge.
 *
 * The street-side picture was not of the coach round 9 glazed. Its window is the same to the
 * pixel as before round 9 (mean difference 0.05 of 255), no name tag stands over the seat, and
 * through its door glass the cab is empty and unlined: the parked twin (parked-transport.js,
 * brougham-near-delivery-v1.glb, no occupant, its quarters an opaque dark surface) back on the
 * stand. The summoned coach had been put away between the two pictures: town-transport-scene.js
 * counted its idling at the stand with the frame's unclamped `visualDt`, so the half-minute the
 * kerb-side picture took to draw and save came in as one frame past the twenty seconds; and it
 * counted while a visitor stood beside the coach looking in. The kerb side's pale panel is the
 * far quarter: the street behind the passenger seen through two blended white panes, the far
 * one's inner face mirroring the sky.
 *
 * Checks, on the real brougham-v20-near.glb and -mid.glb, assembled as driven-assembly-loader.js
 * does (glass.js plainTransmissiveGlass, the door cut, coachwork.js applyCoachwork with the row's
 * finish, cab-door.js showCabInside with its cab_inside):
 *   - put away: town-transport-scene.js idleAtStand, against the rule dev ran (idling + dt,
 *     put away at 20 s), for the review's own sequence (summoned, a 27 s frame while the kerb
 *     side is drawn, the street side), a visitor walking round the coach for a minute, one
 *     walked off 40 m, and the coach out of sight;
 *   - each side's sight lines: from that side's review camera (2.3 m off his head bone, level,
 *     aimed 0.2 m under it, 40 degree lens) and walk eyes, how many reach points over Mr.
 *     Glessner's head, shoulders and chest at his seat passing only glass, +x and -x apart;
 *   - behind him: over the near quarter in each review frame (every 8th px), how many panes of glass three
 *     draws on each line with both faces of a quarter's pane and with its outer face only, and the veil
 *     they lay (1 - (1 - opacity)^panes). Round 10 drew the outer face alone, for the veil was white;
 *     clear glass (T-4736) only dims, and both faces are drawn again. And what the line meets first inside: the cab's
 *     lining, its seat, other body, or the street out of the far window.
 *
 * Node evidence: geometry, materials and ray casts only. No GPU, no device, no picture.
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
const { createCabDoor, showCabInside, cabInsideSpec } = await import('../renderers/web/js/cab-door.js');
const { plainTransmissiveGlass } = await import('../renderers/web/js/glass.js');
const { applyCoachwork } = await import('../renderers/web/js/coachwork.js');
const { idleAtStand } = await import('../renderers/web/js/town-transport-scene.js');

const ROOT = new URL('../', import.meta.url);
const row = JSON.parse(fs.readFileSync(new URL('data/transport/driven/loops.json', ROOT), 'utf8')).rows
  .find(r => r.id === 'prairie_driven_brougham_glessner_1904');
let failures = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}`); if (!cond) failures++; };
const lines = [];

// ---- put away -----------------------------------------------------------------------------
// dev's rule (town-transport-scene.js before round 10): resting at the stand, idling += dt,
// put away at 20 s or out of sight.
const devRule = (t, dt, { resting, visible = true }) => {
  const next = resting ? t + dt : 0;
  return { t: next, putAway: resting && (next >= 20 || !visible) };
};
function run(rule, frames) {
  let t = 0, at = null;
  frames.forEach((f, i) => { if (at !== null) return; const r = rule(t, f.dt, { resting: true, ...f }); t = r.t; if (r.putAway) at = i; });
  return at;
}
const frame = (dt, distance_m, visible = true) => ({ dt, distance_m, visible });
const fps = (s, distance_m, dt = 1 / 30) => Array.from({ length: Math.round(s / dt) }, () => frame(dt, distance_m));
// The review: summoned and waited on (a 0.1 s step every quarter second, ~10 s of scene time),
// the kerb-side picture (a 27 s frame: the draw and the save, wall time), the street side's 0.1 s.
const review = [...fps(10, 8, .05), ...fps(.1, 2.3, .05), frame(27, 2.3), ...fps(.1, 2.3, .05)];
const rb = run(devRule, review), ra = run(idleAtStand, review);
ok(rb !== null && rb < review.length - 1, `dev: in the review's own sequence the coach is put away at frame ${rb} of ${review.length} (the 27 s frame), before the street-side picture: the parked twin drawn there`);
ok(ra === null, `round 10: the coach stays for the street-side picture (put away: ${ra === null ? 'never' : `frame ${ra}`})`);
const walkRound = fps(60, 3);
const wb = run(devRule, walkRound), wa = run(idleAtStand, walkRound);
ok(wb !== null && wa === null, `a visitor 3 m off walking round it for 60 s: dev put it away after ${(wb / 30).toFixed(1)} s, now ${wa === null ? 'never' : `after ${(wa / 30).toFixed(1)} s`}`);
const away = fps(30, 40), aa = run(idleAtStand, away);
ok(aa !== null && Math.abs(aa / 30 - 20) < .2, `walked off 40 m: put away after ${(aa / 30).toFixed(1)} s, as before`);
ok(idleAtStand(5, 1 / 30, { resting: true, visible: false, distance_m: 3 }).putAway, 'out of sight: put away at once, as before');
ok(!idleAtStand(19.5, 27, { resting: true, distance_m: 40 }).putAway, 'one long frame counts a quarter second, not its whole length');
ok(idleAtStand(19, 1, { resting: false, distance_m: 40 }).t === 0, 'not resting (driving, aboard, door open): the count starts again');
lines.push(`put away: review sequence frame ${rb} -> ${ra === null ? 'kept' : ra}; walking round 60 s ${(wb / 30).toFixed(1)} s -> ${wa === null ? 'kept' : (wa / 30).toFixed(1) + ' s'}; 40 m off ${(aa / 30).toFixed(1)} s`);

// ---- the coach, as the app assembles it ---------------------------------------------------
const S = cabInsideSpec(row.cab_inside);
async function coach(file) {
  const b = fs.readFileSync(new URL(`renderers/web/${file}`, ROOT));
  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '');
  plainTransmissiveGlass(g.scene);
  const door = createCabDoor(g.scene, row.cab_door); door.set(0);
  const coachwork = applyCoachwork(g.scene, row.vehicle_finish, { wheelRadius_m: row.wheel_radii_m[0] });
  const inside = showCabInside(g.scene, row.cab_inside);
  g.scene.updateMatrixWorld(true);
  const solids = []; g.scene.traverse(o => { if (o.isMesh && o.visible) solids.push(o); });
  return { scene: g.scene, door, coachwork, inside, solids };
}
const matOf = h => Array.isArray(h.object.material) ? h.object.material[h.face.materialIndex] : h.object.material;
const isGlass = m => m.transparent && m.opacity < .5;
const ray = new THREE.Raycaster();
const P = row.passengers[0].seat_local_m;
const head = new THREE.Vector3(P[0], 1.83, P[2]);
const targets = [];
for (const dx of [-.1, 0, .1]) for (let y = 1.35; y <= 1.9001; y += .05) for (const dz of [.04, .1]) targets.push(new THREE.Vector3(P[0] + dx, y, P[2] + dz));
const camera = side => {
  const cam = new THREE.PerspectiveCamera(40, 960 / 600, .05, 100);
  cam.position.set(head.x + side * 2.3, head.y, head.z); cam.lookAt(head.x, head.y - .2, head.z); cam.updateMatrixWorld(true);
  return cam;
};
function seenFrom(c, side) {
  const from = [camera(side).position];
  for (const d of [2.5, 4]) for (const off of [0, .5, -.5]) from.push(new THREE.Vector3(head.x + side * d, 1.75, head.z + off * d * .6));
  let clear = 0;
  for (const o of from) for (const t of targets) {
    const dir = t.clone().sub(o), dist = dir.length();
    ray.set(o, dir.normalize()); ray.far = dist - .005;
    if (!ray.intersectObjects(c.solids, false).some(h => !isGlass(matOf(h)))) clear++;
  }
  return { clear, of: from.length * targets.length };
}
// Over the near quarter in a review frame (every 8th px): the lines that enter by its glass.
function behind(c, side, quarterGlass) {
  const cam = camera(side), out = { lines: 0, panes: 0, veil: 0, lining: 0, seat: 0, body: 0, street: 0, twoPanes: 0 };
  for (let py = 0; py < 600; py += 8) for (let px = 0; px < 960; px += 8) {
    ray.setFromCamera(new THREE.Vector2((px + .5) / 480 - 1, 1 - (py + .5) / 300), cam); ray.far = 12;
    const hits = ray.intersectObjects(c.solids, false);
    if (!hits.length || matOf(hits[0]) !== quarterGlass || Math.sign(hits[0].point.x) !== side) continue;
    out.lines++;
    let panes = 0, first = null;
    for (const h of hits) {
      const m = matOf(h);
      if (isGlass(m)) { panes++; continue; }   // the ray caster keeps only the faces three draws (material.side)
      first = h; break;
    }
    out.panes += panes; out.veil += 1 - (1 - quarterGlass.opacity) ** panes; if (panes >= 2) out.twoPanes++;
    if (!first || Math.abs(first.point.x) >= S.glazing_x_m) out.street++;
    else if (/:lining$/.test(first.object.name)) out.lining++;
    else if (/upholstery|leather/.test(matOf(first).name)) out.seat++;
    else out.body++;
  }
  return out;
}

for (const file of [row.vehicle_file, row.vehicle_file_light].filter(Boolean)) {
  const c = await coach(file);
  const tag = file.split('/').pop();
  const quarters = c.solids.filter(o => /^surface_vehicle_body/.test(o.name) && !Array.isArray(o.material) && /cabin_glass/.test(o.material.name)
    && (o.geometry.computeBoundingBox(), o.geometry.boundingBox.max.z < -.4));
  const q = quarters[0]?.material;
  ok(c.inside.glazed >= 1 && q && /:quarter$/.test(q.name) && q.side === THREE.DoubleSide && q.userData.cabGlass && q.transparent && q.depthWrite === false,
    `${tag}: the quarters take their own cabin glass ${q?.name}, clear and drawn from both faces (T-4736; dims ${q?.opacity.toFixed(2)}, no depth write)`);
  const door7 = c.solids.find(o => o.name === 'surface_vehicle_body_7')?.material;
  ok(door7 && door7 !== q && door7.side === THREE.DoubleSide, `${tag}: the door lights keep their own glass, both faces (${door7?.name})`);
  // Each side apart: the street side is the cut door's (-x), the kerb side the passenger's (+x).
  const sp = seenFrom(c, 1), sm = seenFrom(c, -1);
  ok(sp.clear >= sp.of * .6, `${tag}: kerb side (+x): ${sp.clear} of ${sp.of} sight lines reach Mr. Glessner through glass only`);
  ok(sm.clear >= sm.of * .6, `${tag}: street side (-x, the door's): ${sm.clear} of ${sm.of} sight lines reach him through glass only`);
  const result = {};
  for (const side of [1, -1]) {
    q.side = THREE.DoubleSide; q.needsUpdate = true;
    const b = behind(c, side, q);
    q.side = THREE.FrontSide; q.needsUpdate = true;
    const a = behind(c, side, q);
    q.side = THREE.DoubleSide; q.needsUpdate = true;
    const name = side > 0 ? 'kerb side' : 'street side';
    ok(b.lines > 300 && a.lines === b.lines, `${tag}: ${name}: ${a.lines} lines enter by the near quarter's glass`);
    ok(b.twoPanes > b.lines * .3 && a.twoPanes <= b.twoPanes * .35 && a.veil < b.veil,
      `${tag}: ${name}: lines through two drawn panes ${b.twoPanes} -> ${a.twoPanes} (those left go out by the far door light); mean dimming ${(b.veil / b.lines).toFixed(3)} -> ${(a.veil / a.lines).toFixed(3)}`);
    ok(a.lining + a.seat + a.body + a.street === a.lines && a.lining > 0,
      `${tag}: ${name}: met first behind the glass: lining ${a.lining}, seat ${a.seat}, other body ${a.body}, the street out of the far window ${a.street}`);
    result[name] = { b, a };
  }
  lines.push(`${tag}: sight lines kerb ${sp.clear}/${sp.of}, street ${sm.clear}/${sm.of}; `
    + Object.entries(result).map(([k, { b, a }]) => `${k} two-pane lines ${b.twoPanes}/${b.lines} -> ${a.twoPanes}, veil ${(b.veil / b.lines).toFixed(3)} -> ${(a.veil / a.lines).toFixed(3)}, behind: lining ${a.lining} seat ${a.seat} body ${a.body} street ${a.street}`).join('; '));
  // Dispose gives back the quarter's own material and frees the copy.
  c.inside.dispose();
  ok(/quarter_surface/.test(quarters[0].material.name), `${tag}: dispose gives the quarter back its own material`);
  c.coachwork.dispose();
}
console.log(lines.join('\n'));
if (failures) { console.error(`test_brougham_passenger_sides: ${failures} failed`); process.exit(1); }
console.log('test_brougham_passenger_sides: PASS');
