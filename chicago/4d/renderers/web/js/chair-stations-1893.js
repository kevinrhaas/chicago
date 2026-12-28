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
import { lettering } from './fair-signs-1893.js';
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


// T-4684. Flinn p. 21 and Higinbotham pp. 312–313. The telephone network and
// pre-August rates are recorded. The joinery and equipment are estimates.
function dispatch(g, light, trim) {
  const oak = '#765038', edge = '#996b45', brass = '#c09354', ivory = '#f5e8c9', black = '#282322';
  const sign = (color, a, b, c, d) => g.quad(a, b, c, d, color);
  // Paint the name on the existing fascia. Tie it to the eave.
  for (const x of [-1, 1]) g.box([x, 2.85, -.365], [.075, .37, .19], trim);
  lettering(sign, 'ROLLING CHAIRS', 0, 2.84, -.196, 2.07, .22, trim, 'roman');

  // A chest down to the floor, capped by a projecting writing shelf.
  // Leave a roughly 77 cm staff opening on the right.
  g.box([-.4, .59, -.575], [1.4, .86, .44], oak);
  g.box([-.385, 1.055, -.58], [1.50, .07, .55], edge);
  g.box([-.4, .245, -.34], [1.44, .17, .04], edge);
  for (const x of [-.896, -.4, .096]) {
    g.box([x, .674, -.344], [.39, .585, .036], edge);
    g.box([x, .674, -.325], [.326, .52, .02], oak);
  }
  // Hang the prices above the parked chairs and clear of the telephone.
  g.box([.471, 1.91, -1.886], [1.194, .678, .08], trim);
  g.box([.471, 1.91, -1.84], [1.135, .62, .018], ivory);
  lettering(sign, 'PER HOUR', .471, 2.028, -1.825, .64, .109, trim);
  lettering(sign, 'WITH GUIDE 75¢', .471, 1.852, -1.825, 1.036, .12, black);
  lettering(sign, 'NO GUIDE 40¢', .471, 1.672, -1.825, 1.036, .12, black);
  // Ledger and a low brass dish for change.
  g.box([-.58, 1.105, -.57], [.38, .03, .27], '#462d27');
  for (const x of [-.67, -.49]) g.box([x, 1.13, -.57], [.172, .02, .255], ivory);
  g.lathe([.07, 1.09, -.52], [[0, .07], [.028, .101], [.029, .09], [.008, .065], [.008, 0]], brass, 12);

  // Wall set behind the counter. A hanging ear receiver and separate
  // flared transmitter, with the twin gongs above and battery case below.
  const x = -.43;
  g.box([x, 1.64, -1.89], [.45, 1.12, .08], edge);
  g.box([x, 1.295, -1.74], [.38, .36, .22], oak);
  g.box([x, 1.863, -1.76], [.34, .30, .18], oak);
  for (const a of [x - .086, x + .086]) {
    g.rod([a, 2.105, -1.85], [a, 2.105, -1.79], .031, .073, brass);
    g.rod([a, 2.105, -1.79], [a, 2.105, -1.75], .073, .024, black);
  }
  g.rod([x, 1.835, -1.675], [x, 1.835, -1.568], .036, .093, black);
  g.rod([x, 1.835, -1.568], [x, 1.835, -1.558], .093, .085, brass);
  g.rod([x, 1.835, -1.559], [x, 1.835, -1.555], .076, .076, black, 12);
  g.rod([x - .16, 1.944, -1.72], [x - .274, 1.944, -1.72], .011, .011, brass, 5);
  g.lathe([x - .25, 1.727, -1.72], [[0, 0], [0, .051], [.058, .049], [.20, .023],
    [.226, .042], [.24, 0]], black, light ? 6 : 10);
  const cord = [[-.68, 1.737], [-.735, 1.55], [-.702, 1.39], [-.645, 1.35], [-.60, 1.36]];
  for (let i = 1; i < cord.length; i++) {
    g.rod([...cord[i - 1], -1.72], [...cord[i], -1.72], .006, .006, black, 4, false);
  }
  if (light) return;
  g.rod([-.78, 1.15, -.47], [-.525, 1.15, -.6], .01, .01, oak);
  g.rod([-.525, 1.15, -.6], [-.49, 1.15, -.617], .01, .001, brass);
  for (let row = 0; row < 4; row++) {
    for (const u of [-.67, -.49]) g.box([u, 1.141, -.674 + .048 * row], [.121, .001, .005], edge);
  }
  for (const u of [-.51, -.35]) g.box([u, 1.297, -1.628], [.038, .026, .023], brass);
  g.rod([x + .17, 1.85, -1.74], [x + .237, 1.85, -1.74], .014, .014, brass);
  g.rod([x + .237, 1.85, -1.74], [x + .237, 1.758, -1.74], .009, .009, brass);
  g.rod([x + .237, 1.758, -1.74], [x + .295, 1.758, -1.74], .016, .016, black);
}

/** One station in its own frame: the booth at the back, its board, four chairs in front (+z). */
export function drawStation(g, light) {
  const wall = '#e4d6b8', trim = '#2f4a6d', roof = '#6f7d8c', W = 2.6, D = 1.8, h = 2.5;
  g.box([0, .08, -1.2], [W, .16, D], '#cfc3a8');
  g.box([0, h / 2 + .16, -2.0], [W, h, .16], wall);
  for (const s of [-1, 1]) g.box([s * (W / 2 - .08), h / 2 + .16, -1.2], [.16, h, D], wall);
  for (const s of [-1, 1]) g.quad([-W / 2 - .2, h + .16, -1.2 + s * (D / 2 + .25)], [W / 2 + .2, h + .16, -1.2 + s * (D / 2 + .25)], [W / 2 + .2, h + 1.0, -1.2], [-W / 2 - .2, h + 1.0, -1.2], roof);
  g.box([0, h + .45, -.25], [W * .95, .5, .06], trim);
  g.box([0, h + .45, -.21], [W * .88, .34, .02], '#e9e0c8');
  for (const s of [-1, 1]) {
    const x = s * W / 2;
    g.tri([x, h + .16, -2.35], [x, h + .16, -.05], [x, h + 1, -1.2], wall);
    g.box([x - s * .08, 1.41, -.33], [.18, 2.5, .077], trim);
    for (const y of [.25, 2.58]) g.box([x - s * .08, y, -.315], [.22, .14, .075], '#c3a367');
  }
  dispatch(g, light, trim);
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
    source_ids: ['higinbotham_1898_fair_report', 'flinn_1893_official_guide', 'official_views_columbian_1893'],
    note: 'A rolling chair cost 75 cents an hour with a guide or 40 cents without. Staff could call for more chairs by telephone. The company had 22 stations. The locations of these five, their counters, signs and telephone designs are estimates.' };
  const waiting = posts.map((p) => ({ m: new THREE.Matrix4().makeRotationY(p.yaw).setPosition(p.e, p.y, -p.n), step: -1, bar: true, p }));
  const attendants = (eye, reach = Infinity) => waiting.filter(({ p }) => Math.hypot(p.e - eye.e, p.n - eye.n) <= reach);
  return { meshes: [mesh], footprints, posts, attendants, site };
}
