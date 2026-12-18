// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4407: the 1893 gondolas row their round trips (Kevin, 2026-12-18: "The cable cars, launches
 * and gondolas sit still too"; "everything you could board or drive you should be able to do
 * both"; "Or just ride if there is a captain also").
 *
 * Flinn, p. 20, gives a gondola round trip at 50 cents; plate 43's note, that they could be hired
 * by the hour. No source says where a gondolier took his riders, so each of the transport
 * register's five gondolas rows a laid round trip in the water it is drawn on
 * (tools/lay_gondola_loops_1893.py), out from a plank stage at a low bank and back to it, and
 * waits there for riders. The service is the launches' (launch-circuit-1893.js) with a gondola's
 * pace, words and oar: ride with the gondolier from his stage, or take the oar from the stage,
 * the bank beside her or your seat, and hand her back to him. Reconstructed throughout
 * (docs/LIBERTIES.md L-1893-launch-circuit): the trips, the stages, the pace and the oar.
 */
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { launchCircuit1893 } from './launch-circuit-1893.js';
import { GONDOLA_LOOPS_1893 } from './gondola-loops-1893-route.js';

/** How a gondola answers the visitor's oar (boat-pilot.js reads it as her kind). */
export const GONDOLA_KIND = Object.freeze({ draft_m: 0.3, masted: false, max_speed_m_s: 1.6, turn_deg_s: 20, accel: 0.4 });
/** The gondolier's place: standing on the stern deck, facing forward (her frame: x ahead, y up from the water). */
export const GONDOLA_HELM = Object.freeze({ x: -4.3, y: 2.0, z: 0 });
/** A rowed pace (about 2.5 mph), the time he waits at his stage, the room he keeps to the boat ahead. */
export const GONDOLA = Object.freeze({ speed_m_s: 1.1, accel: 0.2, dwell_s: 25, gap_m: 20, rejoin_m_s: 0.9 });
const STAGE_NAMES = Object.freeze({
  north_pond_gondola: 'Gondola stage, North Pond', west_lagoon_gondola: 'Gondola stage, Wooded Island',
  east_lagoon_gondola: 'Gondola stage, East Lagoon', north_canal_gondola: 'Gondola stage, Grand Basin west',
  basin_gondola: 'Gondola stage, Grand Basin',
});
const wood = 0x976e46, oak = 0x654933;

export function gondolaProfile(id, i = 0) {
  return Object.freeze({
    // each starts at her stage; they leave a few minutes apart, not all at once
    firstDwell: { [id]: 8 + (i * 37) % 120 },
    kind: 'gondola', navKind: 'gondola', spec: GONDOLA_KIND, helm: GONDOLA_HELM, pace: GONDOLA,
    word: 'gondola', name: 'Gondola', craftName: 'a gondola', carPrefix: 'gondola:',
    thingId: 'fair-gondola:' + id, floorY: 0.25, height: 1.9, airDraft: 2.1, routeName: 'Gondola trips',
    takeLabel: 'Row the gondola', takeSaid: 'At the oar of a gondola', takeOverSaid: 'At the oar: the gondolier steps aside',
    handLabel: 'Hand her back to the gondolier', handSaid: 'The gondolier takes her back', none: 'No gondola here',
    noWayBack: 'Her gondolier sees no clear way back from here: bring her nearer his stage',
    leftSaid: 'Her gondolier will bring her round once you are ashore',
  });
}

/**
 * A plank stage from the bank out to where she comes alongside: its mesh and its walkable deck.
 * `loop` is { id, route: [[e, n], …] (her berth first), stop: { e, n, y } (on the bank) }; the
 * Viking's landing (lake-craft-1893.js) is one too, for a wider hull.
 */
export function plankStage(loop, level, material, { halfBeam = 0.72, idPrefix = 'gondola_stage:' } = {}) {
  const [we, wn] = loop.route[0];
  const { e: se, n: sn, y: gy } = loop.stop;
  const L0 = Math.hypot(we - se, wn - sn) || 1;
  const fe = (we - se) / L0, fn = (wn - sn) / L0;
  const end = L0 - halfBeam - 0.35;          // her side, and a hand's gap
  const start = -0.8;                        // onto the bank
  const y = Math.max(gy, level + 0.25) + 0.08;
  const w = 0.7;
  const pt = (u, v) => [se + fe * u + fn * v, sn + fn * u - fe * v];
  const pts = [pt(start, -w), pt(end, -w), pt(end, w), pt(start, w)];
  const g = sculpture();
  const yaw = Math.atan2(fe, -fn);           // the box's long (z) side along the stage: three's z is -north
  const mid = pt((start + end) / 2, 0);
  g.box([mid[0], y - 0.04, -mid[1]], [2 * w, 0.08, end - start], wood, yaw);
  for (let u = start + 0.4; u <= end; u += 1.5) {
    for (const v of [-w + 0.08, w - 0.08]) {
      const [pe, pn] = pt(u, v);
      const foot = level - 0.8;
      g.box([pe, (y - 0.08 + foot) / 2, -pn], [0.14, y - 0.08 - foot, 0.14], oak, yaw);
    }
  }
  const mesh = new THREE.Mesh(g.geometry(), material);
  mesh.castShadow = mesh.receiveShadow = true;
  // the rider waits at its outer end, a step from her side
  const [stopE, stopN] = pt(end - 0.35, 0);
  return { mesh, deck: { id: idPrefix + loop.id, pts, y }, stop: { e: stopE, n: stopN, y } };
}

/**
 * @param {object} o  pieces (water-transport-1893.js inlandBoats), level, ground (e, n) => bed (m),
 *   craft: the boats that stand still · movers: () => the launches' and other moving hulls
 */
export function gondolas1893({ pieces, level, ground, craft = [], movers = () => [], material, loops = GONDOLA_LOOPS_1893 }) {
  const services = [], stages = [];
  for (const loop of loops) {
    if (!pieces.some((p) => p.site.id === loop.id)) continue;
    const st = plankStage(loop, level, material);
    st.mesh.name = 'context:fair:gondola-stage:' + loop.id;
    stages.push(st);
    const profile = gondolaProfile(loop.id, services.length);
    let service = null;
    service = launchCircuit1893({
      pieces, level, ground, circuit: { route: loop.route }, profile, only: [loop.id],
      stops: [{ id: 'gondola_stage_' + loop.id, name: STAGE_NAMES[loop.id] ?? 'Gondola stage', ...st.stop, s: 0 }],
      craft: () => [...craft, ...movers().filter((h) => !service || !service.boats.some((b) => b.car.id === h.id))],
    });
    services.push(service);
  }
  /** Every gondola hull as it lies now, for the others to keep clear of. */
  const hulls = () => services.flatMap((s) => s.boats.map((b) => ({ id: b.car.id, e: b.pose.e, n: b.pose.n, bearing: b.pose.bearing, length: b.L, beam: b.B })));
  // fair-transit-1933.js steps each service's line, as it does the launches'
  return { services, stages, decks: stages.map((s) => s.deck), hulls };
}
