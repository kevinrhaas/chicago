// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * chair-stations-1893.js — T-4431: the Columbian Rolling Chair Company's stations, where its chairs
 * waited for hire at the fair's gates and building entrances.
 *
 * Kevin, 2026-12-19 ("Keep going", on T-4427's leftover "the chair stations at gates are not drawn").
 * The company kept 22 stations (Report of the President, 1898, pp. 312-313); Flinn's Official Guide
 * (p. 21) puts them "at the gates and building entrances". Which of the 22 stood where is not in our
 * sources: these five are at the principal ways in (the Terminal Station's plaza, the Casino by the
 * landing pier, the Midway's head by the Woman's Building, the 57th Street side by Fine Arts, the
 * Mines and Transportation junction), each a small booth with its board and four chairs ranked before
 * it, the booth's look as the company's office on the Government plaza (fair-attractions-1893.js)
 * (L-1893-chair-stations-4431).
 */
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { drawRollingChair } from './fair-attractions-1893.js';
import { PUSHER_Z } from './rolling-chairs-1893.js';

/** [id, label, e, n, yaw (the chairs' +z turned to face the open walk)] */
export const CHAIR_STATIONS_1893 = Object.freeze([
  ['terminal', 'the Terminal Station plaza', 4658.0, -12095.0, Math.PI / 2],
  // Keep the booth and chair rank on the level terrace above the three pier steps.
  ['casino', 'the Casino, by the landing pier', 5248.0, -11943.35, -Math.PI / 2],
  ['midway', 'the head of the Midway, by the Woman\u2019s Building', 4236.5, -11108.0, -Math.PI / 2],
  ['fine_arts', 'the 57th Street side, by the Palace of Fine Arts', 4504.7, -10772.6, 0],
  ['mines', 'the Mines and Transportation junction', 4603.3, -11735.0, Math.PI],
].map(Object.freeze));

/** One station in its own frame: the booth at the back, its board, four chairs in front (+z). */
export function drawStation(g, light) {
  const wall = '#e4d6b8', trim = '#2f4a6d', roof = '#6f7d8c', W = 2.6, D = 1.8, h = 2.5;
  g.box([0, .08, -1.2], [W, .16, D], '#cfc3a8');
  g.box([0, h / 2 + .16, -2.0], [W, h, .16], wall);
  for (const s of [-1, 1]) g.box([s * (W / 2 - .08), h / 2 + .16, -1.2], [.16, h, D], wall);
  for (const s of [-1, 1]) g.quad([-W / 2 - .2, h + .16, -1.2 + s * (D / 2 + .25)], [W / 2 + .2, h + .16, -1.2 + s * (D / 2 + .25)], [W / 2 + .2, h + 1.0, -1.2], [-W / 2 - .2, h + 1.0, -1.2], roof);
  g.box([0, h + .45, -.25], [W * .95, .5, .06], trim);
  g.box([0, h + .45, -.21], [W * .88, .34, .02], '#e9e0c8');
  g.box([0, .95, -.55], [W * .7, .9, .4], '#7a5a3a');
  for (let i = 0; i < 4; i++) drawRollingChair(g, -2.1 + i * 1.4, 1.6, light);
}

/**
 * The stations' meshes and footprints (the booths), where each attendant waits ({ e, n, y, yaw }), and
 * `attendants(eye, reach)`: those posts within reach as the chair attendants' layer takes them (standing
 * at the bar, step -1), the uniformed men of rolling-chair-attendants-1893.js.
 */
export function createChairStations({ ground = () => 0, confidence = null, detail = 'full' } = {}) {
  const light = detail === 'light';
  const g = sculpture(); drawStation(g, light);
  const geometry = g.geometry();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, metalness: 0, side: THREE.DoubleSide });
  confidence?.patch(material);
  const mesh = new THREE.InstancedMesh(geometry, material, CHAIR_STATIONS_1893.length);
  mesh.name = 'context:fair:rolling-chair-stations';
  mesh.castShadow = !light; mesh.receiveShadow = true;
  const footprints = [], posts = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  CHAIR_STATIONS_1893.forEach(([id, , e, n, yaw], i) => {
    const y = ground(e, n), base = Number.isFinite(y) ? y : 0;
    m.compose(new THREE.Vector3(e, base, -n), q.setFromAxisAngle(up, yaw), new THREE.Vector3(1, 1, 1));
    mesh.setMatrixAt(i, m);
    // the booth's corners in the world (frame x right, z toward the walk)
    const at = (x, z) => [e + x * Math.cos(yaw) + z * Math.sin(yaw), n - (-x * Math.sin(yaw) + z * Math.cos(yaw))];
    footprints.push({ id: `rolling_chair_station_${id}`, pts: [at(-1.4, -2.15), at(1.4, -2.15), at(1.4, -.3), at(-1.4, -.3)], top: base + 3.6 });
    // two attendants waiting at the bar behind the first and third chairs: their soles PUSHER_Z behind
    // the chair's axle (drawRollingChair puts the axle 0.08 m behind the chair's z), facing the walk
    for (const x of [-2.1, .7]) { const [pe, pn] = at(x, 1.6 - .08 + PUSHER_Z); posts.push({ e: pe, n: pn, y: base, yaw, station: id }); }
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  const site = { id: 'rolling_chair_stations', label: 'Rolling chair station', confidence: 'reconstructed',
    source_ids: ['higinbotham_1898_fair_report', 'flinn_1893_official_guide'],
    note: 'One of the Columbian Rolling Chair Company\u2019s 22 stations, where chairs waited for hire at the gates and building entrances, with or without an attendant to push. Which stations stood where is not recorded; these follow the guide\u2019s gates and entrances.' };
  const waiting = posts.map((p) => ({ m: new THREE.Matrix4().makeRotationY(p.yaw).setPosition(p.e, p.y, -p.n), step: -1, bar: true, p }));
  const attendants = (eye, reach = Infinity) => waiting.filter(({ p }) => Math.hypot(p.e - eye.e, p.n - eye.n) <= reach);
  return { meshes: [mesh], footprints, posts, attendants, site };
}
