// SPDX-License-Identifier: GPL-3.0-or-later
// T-4398. Illinois Central express trains standing in the Terminal Station.
//
// The Report of the President (printed p. 140): the Terminal Station "could not be used to
// advantage by any railroad but the Illinois Central, but ... its express trains could be brought
// thither from the main line in a few minutes, and this was done soon after July 1st". So from the
// calendar's first day for them (fair-calendar-1893.js) three trains stand at the umbrella sheds,
// each an engine and tender at the outer end, ready to take visitors back to the city, then a
// baggage car and six coaches up to the stop blocks. Which tracks, how many trains, the cars'
// length and the paint are our reconstruction (liberty L-1893-fair-day); the engine and cars are
// the project's own period stock (train-stock-1871.js), the coaches lengthened to 19.5 m.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  GAUGE_HALF, DRIVER_R, DRIVERS_Z, LOCO, locoGeometry, locoFarGeometry, tenderGeometry, coachGeometry, coachMidGeometry,
  wheelsetGeometry, driverGeometry, sideRodGeometry, mainRodGeometry, crossheadGeometry, locoMotion, stockMaterial,
} from './train-stock-1871.js';

export const IC_EXPRESS = Object.freeze({
  tracks: Object.freeze(['terminal_04', 'terminal_10', 'terminal_16']),
  coaches: 6, coachLength: 19.5, gap: 0.9, start: 2.4,
  coach: '#3d4934', engine: '#262422',
});
const TENDER_L = 6.8;
const SOURCE = 'higinbotham_1898_fair_report';

export const EXPRESS_SITE = Object.freeze({
  id: 'ic_express_terminal', label: 'Illinois Central express',
  note: 'From soon after 1 July the Illinois Central ran its express trains from the main line into the Terminal Station. '
    + 'A visitor could board for the city here without the long walk to the line. '
    + 'The report says few rode all the way in. The tracks, engines, cars and paint are reconstructions.',
  confidence: 'reconstructed', source_ids: Object.freeze([SOURCE]),
});

/** A car's body with its wheelsets (a stock geometry's userData.axles) merged in. */
function withWheels(geometry) {
  const { axles = [], axleR = [] } = geometry.userData ?? {};
  const parts = [geometry];
  for (const [i, z] of axles.entries()) {
    const r = axleR[i] ?? 0.42, w = wheelsetGeometry();
    if (r !== 0.42) w.scale(1, r / 0.42, r / 0.42);
    parts.push(w.translate(0, r, z));
  }
  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

/** The engine at rest: its drivers, rods and crossheads where a standing crank puts them. */
function engineGeometry(light) {
  if (light) return locoFarGeometry({ fuel: 'coal' });
  const parts = [withWheels(locoGeometry({ fuel: 'coal' }))];
  const m = new THREE.Matrix4(), r = new THREE.Matrix4();
  for (const o of locoMotion(0).sides) {
    const s = o.s;
    for (const z of DRIVERS_Z) {
      m.makeTranslation(s * (GAUGE_HALF + 0.03), DRIVER_R, z);
      if (s < 0) m.multiply(r.makeRotationY(Math.PI));
      parts.push(driverGeometry().applyMatrix4(m));
    }
    parts.push(sideRodGeometry().translate(s * LOCO.sideX, o.pinY, o.pinZR));
    parts.push(mainRodGeometry().applyMatrix4(m.makeTranslation(s * LOCO.mainX, LOCO.cylY, o.zc).multiply(r.makeRotationX(-o.tilt))));
    parts.push(crossheadGeometry().translate(s * LOCO.cylX, LOCO.cylY, o.zc));
  }
  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

/**
 * The trains. `lines` are the fair_rail lines, `path` makes a stationed line of points
 * (fair-rail-1893.js) and `seatY(station, i)` is the rail head's height there on the i-th line. Returns { meshes, picks, placed }; walls go through `footprint`.
 */
export function icExpress({ lines, path, seatY, footprint, light = false, confidence = null }) {
  const material = stockMaterial(new THREE.MeshStandardMaterial({ name: '1893_ic_express', vertexColors: true, roughness: 0.78, metalness: 0.05 }));
  confidence?.patch?.(material);
  const L = IC_EXPRESS.coachLength, gap = IC_EXPRESS.gap;
  const kinds = {
    engine: engineGeometry(light),
    tender: light ? tenderGeometry({ fuel: 'coal' }) : withWheels(tenderGeometry({ fuel: 'coal' })),
    baggage: light ? coachMidGeometry({ length: L, baggage: true }) : withWheels(coachGeometry({ length: L, baggage: true })),
    coach: light ? coachMidGeometry({ length: L }) : withWheels(coachGeometry({ length: L })),
  };
  const placed = { engine: [], tender: [], baggage: [], coach: [] };
  for (const id of IC_EXPRESS.tracks) {
    const i = lines.findIndex((l) => l.id === id);
    if (i < 0) continue;
    const line = path(lines[i].points);
    // From the stop blocks outward: six coaches, the baggage car, the tender, the engine facing out.
    const consist = [...Array(IC_EXPRESS.coaches).fill(['coach', L]), ['baggage', L], ['tender', TENDER_L], ['engine', LOCO.length]];
    let s = IC_EXPRESS.start;
    for (const [kind, len] of consist) {
      const a = line.at(s), b = line.at(s + len), mid = line.at(s + len / 2);
      const y = seatY(mid, i);
      placed[kind].push({ e: mid.e, n: mid.n, y, yaw: Math.atan2(b.e - a.e, a.n - b.n) });
      const ux = b.e - a.e, un = b.n - a.n, d = Math.hypot(ux, un) || 1;
      const fe = ux / d, fn = un / d, w = 1.58;
      const corner = (t, x) => [mid.e + fe * t + fn * x, mid.n + fn * t - fe * x];
      footprint('ic-express', [corner(-len / 2, -w), corner(-len / 2, w), corner(len / 2, w), corner(len / 2, -w)], y + 4.5);
      s += len + gap;
    }
  }
  const meshes = [], picks = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  const engineColor = new THREE.Color(IC_EXPRESS.engine), coachColor = new THREE.Color(IC_EXPRESS.coach);
  let centre = null;
  for (const [kind, rows] of Object.entries(placed)) {
    if (!rows.length) continue;
    const mesh = new THREE.InstancedMesh(kinds[kind], material, rows.length);
    mesh.name = `context:fair:rail:ic-express:${kind}`;
    mesh.castShadow = !light; mesh.receiveShadow = true;
    for (const [j, r] of rows.entries()) {
      m.compose(new THREE.Vector3(r.e, r.y, -r.n), q.setFromAxisAngle(up, r.yaw), one);
      mesh.setMatrixAt(j, m);
      mesh.setColorAt(j, kind === 'engine' || kind === 'tender' ? engineColor : coachColor);
      centre ??= r;
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.userData = { layer: 'vehicles', confidence: 'reconstructed', liberty: 'L-1893-fair-day' };
    meshes.push(mesh);
  }
  for (const g of Object.values(kinds)) if (!meshes.some((x) => x.geometry === g)) g.dispose();
  const site = centre ? { ...EXPRESS_SITE, e: centre.e, n: centre.n } : null;
  if (site) for (const mesh of meshes) picks.push({ mesh, site });
  return { meshes, picks, placed };
}
