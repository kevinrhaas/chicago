// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * cottage-cable-1893.js — T-4414: the Cottage Grove cable cars run past the fair.
 *
 * The ticket's acceptance: "Cable cars on Cottage Grove and the other approach lines run where
 * the 1893 scene draws them." The fair scene draws Cottage Grove Avenue down its west edge, from
 * 56th Street past the Midway Plaisance's west end to 67th Street (data/context/1893.json, the
 * `streets` batch), and drew it bare. The 1893 guide (Rand, McNally, pp. 44–45) has the Wabash
 * and Cottage Grove cable run south on Cottage Grove Avenue from 22nd Street, with electric cars
 * from its end at 73rd Street; "the cable, which here runs on Cottage Grove Avenue at a high rate
 * of speed, will carry you at once to the gates of Jackson Park" (p. 238), and the Cottage Grove
 * lines "reach both the main park and Midway Plaisance" (p. 306).
 *
 * So here the line's two tracks run the length of the drawn avenue, with the Wabash line's green
 * grip cars and two open trailers (downtown-transit-1893.js `cableTrain`) going each way on the
 * right-hand track, calling at each cross street and at the Midway's Cottage Grove entrance, and
 * on past both ends of the drawn avenue (cable-run-1893.js). Riders sit on the open benches and
 * step down into the street at the stops; those waiting step up. Riders of a northbound car at the
 * Midway walk round the ticket booths and in at the entrance, and people come out of it to ride.
 * Board at any stop and ride with the gripman, or take the grip and hand it back.
 *
 * Reconstructed (liberty L-1893-rail-runs-4414): the track spacing, the trains, their signs and
 * stops, who rides; beside the Midway the tracks lie 2.5 m west of the drawn street's middle,
 * where the drawn fence and its ticket booths stand in the street.
 */
import { createDowntownTransit } from './downtown-transit-1893.js';
import { EDGES_1893 } from './edges-1893-data.js';

/** Half the distance between the two tracks' middles (cable-run-1893.js lays a site 1.76 m right). */
const SHIFT_AT_MIDWAY = 2.5;
const SOURCES = ['rand_mcnally_1893_downtown_transport', 'cable_car_chicago_city'];
const NOTE = 'The 1893 guide sends the Wabash and Cottage Grove cable south on Cottage Grove Avenue, past the west end of the Midway Plaisance, to its end at 73rd Street, and says the Cottage Grove cars reach the Midway and the park. The track spacing, the trains, their signs and stops, and the riders are illustrative; beside the Midway the tracks lie a little west of the drawn street\'s middle, where the drawn fence and its ticket booths stand.';

/**
 * The avenue's middle, north to south, from the scene's street rows, moved west beside the
 * Midway's fence (and easing back over the next block each way).
 */
export function cottageGroveAxis(doc) {
  const rows = (doc.batches ?? []).find((b) => b.id === 'streets')?.rows.filter((r) => r[4] === 'cottage_grove') ?? [];
  if (!rows.length) return [];
  const pts = [rows[0].slice(0, 2), ...rows.map((r) => r.slice(2, 4))].sort((a, b) => b[1] - a[1]);
  const fence = EDGES_1893.runs.cg, top = Math.max(fence[0][1], fence.at(-1)[1]), foot = Math.min(fence[0][1], fence.at(-1)[1]);
  const shift = (n) => {
    if (n <= top + 1 && n >= foot - 1) return SHIFT_AT_MIDWAY;
    const d = n > top ? n - top : foot - n;
    return Math.max(0, SHIFT_AT_MIDWAY * (1 - d / 200));
  };
  return pts.map(([e, n]) => [e - shift(n), n]);
}

/** The gate's own frame (edges-1893.js): x along the fence, y out toward the street. */
function gateFrame(gate) {
  const [ge, gn] = gate.at, [oe, on] = gate.o, a = on, b = -oe;
  return (x, y) => [ge + x * a - y * b, gn + x * b + y * a];
}

/**
 * `doc`: the 1893 fair scene; `ground(e, n)`. Returns createDowntownTransit's { pieces, cable,
 * footprints, decks, ... } for the two tracks, or null where the scene draws no Cottage Grove.
 */
export function cottageGroveCable(doc, ground, confidence, detail) {
  const axis = cottageGroveAxis(doc);
  if (axis.length < 2) return null;
  const streets = (doc.batches ?? []).find((b) => b.id === 'streets').rows;
  const gate = EDGES_1893.gates.find((g) => g.id === 'gate_cottage_grove');
  // the cross streets that meet the avenue: a street row's end within 24 m of a corner of it
  const corners = axis.slice(1, -1).map(([e, n]) => {
    let best = null, bd = 24;
    for (const r of streets) {
      if (r[4] === 'cottage_grove') continue;
      for (const [x, y] of [[r[0], r[1]], [r[2], r[3]]]) {
        const d = Math.hypot(x - e, y - n);
        if (d < bd) { bd = d; best = r[5].replace(/ (west|east) of .*$/, ''); }
      }
    }
    return best ? { at: [e, n], name: best } : null;
  }).filter(Boolean);
  const W = gate ? gateFrame(gate) : null;
  // The booths stand either side of a clear way in, 2.05-4.55 m out from the fence, the
  // southmost reaching 11.4 m south of the gate's middle (edges-1893.js). A northbound train
  // stands with its head 13.4 m south of the gate's middle, clear of them.
  const BOOTH_OUT = 4.55 + 0.3, SOUTH_BOOTH = 11.4, LANE = 1.6;
  const pt = (x, y, h = 0) => { const [e, n] = W(x, y); return { e, n, y: ground(e, n) + h }; };
  const midwayNorthbound = gate && {
    at: W(-(SOUTH_BOOTH + 2), 0), ahead: 0, name: 'Midway Plaisance entrance',
    // from beside the train, past its head, up along the booths' street faces, in at the first
    // exit gate and on into the Midway's entrance court
    way: (out) => {
      const head = out(-2.95, 5.1);
      const via = [pt(-(SOUTH_BOOTH + 0.5), BOOTH_OUT), pt(LANE, BOOTH_OUT), pt(LANE, 2.0)];
      const foot = pt(LANE, -2.0);
      const ends = [[2.4, -4.5], [0.2, -6.0], [3.6, -7.2], [-1.4, -8.0]].map(([x, y]) => pt(x, y));
      return { head, via, foot, ends, laneX: -2.95 };
    },
  };
  const midwaySouthbound = gate && { at: W(-12.2, 0), ahead: 0, name: 'Midway Plaisance entrance' }; // the train beside the gate
  const byN = (list, north) => list.slice().sort((a, b) => (north ? a.at[1] - b.at[1] : b.at[1] - a.at[1]));
  const site = (id, path, destination, stops) => ({
    id, kind: 'cable', label: 'Cottage Grove cable', note: NOTE, confidence: 'reconstructed', source_ids: SOURCES,
    path, walks: false, trailer_count: 2, trailer_destination: destination, destination, trains: 4, stops_at: stops,
  });
  const sites = [
    site('fair_1893_cottage_grove_cable_south', axis, 'SEVENTY-THIRD ST.',
      byN([...corners, ...(midwaySouthbound ? [midwaySouthbound] : [])], false)),
    site('fair_1893_cottage_grove_cable_north', axis.slice().reverse(), 'MADISON ST.',
      byN([...corners, ...(midwayNorthbound ? [midwayNorthbound] : [])], true)),
  ];
  return createDowntownTransit(sites, ground, confidence, detail, streets);
}
