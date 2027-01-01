// T-4086. Leslie's (10 November 1866) gives the tiers, paired columns, stack of boxes,
// swags and cornice. The Tribune (29 September 1871) describes their new finishes, the
// dome, six chandeliers and scarlet curtain. Unless specified, dimensions, patterns, shades and lamp
// positions are reconstruction. See L-1871-crosbys-interior-4086 and (the engraving match, the
// panels, box curtains, wire-work fronts and orchestra rail) L-1871-crosbys-auditorium-match-4086.
// Coordinates are those of tools/build_landmark_interiors_1871.mjs, in plan metres.
import { PATTERN } from './crosby-patterns.mjs';
import { painter } from './works-decor.mjs';

const TAU = 2 * Math.PI;
// Sheahan (March 1866) gives the diameter of the dome as 28 feet.
const DOME = { z: 5.5, radius: 14 * 0.3048, jets: 24 };
const BOX = { x: 10.4, z: 11, radius: 0.42, jets: 4 };
const round = (x) => Math.round(x * 1000) / 1000;
const around = (i, n, r) => [r * Math.cos(TAU * i / n), r * Math.sin(TAU * i / n)];

/** The page's normal gas pendants, packed in rings at the dome and over each box.
 * Keep the authored points through furnishing so the jets sit in the fittings. */
export function crosbyLamps(plan) {
  const lamps = [];
  for (const room of plan.rooms) {
    const y = plan.levels[room.level].floor_m;
    const lamp = (x, z, h, house = false) => lamps.push({
      id: 'gas_' + (lamps.length + 1), room: room.id, kind: 'gas_pendant', fixed: true,
      at: [x, y + h, z].map(round), tags: house ? ['gas', 'house_lights'] : ['gas'],
      grade: 'reconstructed', sources: [],
    });
    if (room.id === 'parquet') {
      for (let i = 0; i < DOME.jets; i++) {
        const [x, z] = around(i, DOME.jets, DOME.radius);
        lamp(x, DOME.z + z, 15.88, true);
      }
    } else if (room.kind === 'opera_box') {
      const cx = room.id.startsWith('box_w') ? BOX.x : -BOX.x;
      for (let i = 0; i < BOX.jets; i++) {
        const [x, z] = around(i, BOX.jets, BOX.radius);
        lamp(cx + x, BOX.z + z, room.ceiling.height_m - 1.05, true);
      }
    } else if (room.id === 'parquet_circle' || room.kind === 'theatre_tier') {
      for (const [x, z] of [[-11, 4], [11, 4], [-7, -5], [0, -5], [7, -5]]) lamp(x, z, room.ceiling.height_m - 0.7, true);
    } else if (room.id === 'stage') {
      for (const x of [-6, -2, 2, 6]) lamp(x, 14.3, 9.8, true);
    } else {
      const xs = room.polygon.map(([x]) => x), zs = room.polygon.map(([, z]) => z);
      const x = (Math.min(...xs) + Math.max(...xs)) / 2, z = (Math.min(...zs) + Math.max(...zs)) / 2;
      const h = room.ceiling.height_m - 0.8;
      if (Math.max(...xs) - Math.min(...xs) > 20) for (const dx of [-8, 0, 8]) lamp(x + dx, z, h);
      else if (Math.max(...zs) - Math.min(...zs) > 14) for (const dz of [-4, 4]) lamp(x, z + dz, h);
      else lamp(x, z, h);
    }
  }
  return lamps;
}

// Linear tints over the kit's undyed textile and white plaster. Vary the shade across
// alternating pleats, since the metre-spaced light probes cannot resolve a fold.
const IVORY = [255, 238, 210], GILT = [245, 137, 32], BRONZE = [108, 46, 12];
const PLUSH = [145, 6, 10], REP = [210, 10, 15], SHADE = [65, 3, 5], WALNUT = [92, 58, 40];
const CLOTH = new Set([PLUSH, REP, SHADE]);

/** Emit into this room's own batches so the portal test hides the ornament too. */
export function drawCrosbyDecor(B, plan, room, tags) {
  const y = plan.levels[room.level].floor_m;
  if (room.id !== 'parquet' && room.id !== 'stage' && room.kind !== 'opera_box') return;
  // One planar facet, front in the direction of n. UVs are in metres on the
  // facet's first edge and perpendicular to it, including on the sloping folds.
  function face(tint, pts, n, pattern = tint === GILT ? PATTERN.gilding :
    CLOTH.has(tint) ? PATTERN.rep : room.id === 'stage' ? PATTERN.scenery : PATTERN.plain, normals = null, tints = null) {
    const [a, b, c] = pts;
    const u = unit(sub(b, a));
    const normal = unit(cross(u, sub(c, a)));
    const v = unit(cross(normal, u));
    // The curtains and their gilt ties in the side boxes face across the
    // house. Keep the weave in register from the valance to the floor.
    const boxDrape = room.kind === 'opera_box' && Math.abs(n[0]) === 1;
    // The vertical return of the painted dome projects to a line in plan.
    // Unfold its height radially from the edge of the fresco.
    const rim = pattern === PATTERN.fresco && n[1] === 0;
    const radius = rim ? Math.hypot(a[0], a[2] - DOME.z) : 0;
    const uv = pts.map(p => boxDrape ? [p[2], p[1]]
      : rim ? [p[0] + p[0] * (p[1] - a[1]) / radius, p[2] + (p[2] - DOME.z) * (p[1] - a[1]) / radius]
      : pattern === PATTERN.fresco ? [p[0], p[2]]
      : (pattern === PATTERN.rep || pattern === PATTERN.scenery) && Math.abs(n[2]) > 0.5
        ? [p[0], p[1]] : [dot(sub(p, a), u), dot(sub(p, a), v)]);
    B.poly(CLOTH.has(tint) ? 'textile' : 'lime_plaster', room.level, pts, uv,
      dot(normal, n) < 0 ? normal.map((t) => -t) : normal, tags.trim, tints ?? tint, pattern, 0, normals);
  }
  if (room.id === 'stage') {
    // A painted architectural flat, as on the stage in Leslie's. Its pattern
    // in October 1871 is unknown. It stands flush against the upstage wall.
    const back = Math.max(...room.polygon.map((p) => p[1]));
    const n = [0, 0, -1], sage = [77, 116, 105], dark = [23, 46, 40];
    const flat = (x0, x1, y0, y1, d, tint) => {
      const z = back - d;
      face(tint, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], n);
    };
    flat(-14, 14, 0, 17, 0.036, sage);
    for (const [a, b, tint] of [[1.1, 2, dark], [2, 2.1, GILT], [9.3, 9.48, GILT],
      [9.48, 10.25, dark], [10.25, 10.44, IVORY], [10.44, 10.6, GILT]]) flat(-14, 14, a, b, 0.04, tint);
    for (let bay = -3; bay <= 3; bay++) {
      const x = 4 * bay;
      flat(x - 1.4, x + 1.4, 2.35, 6.6, 0.05, dark);
      for (const s of [-1, 1]) {
        const cx = x + 1.52 * s;
        flat(cx - 0.12, cx + 0.12, 2.1, 6.6, 0.06, IVORY);
        flat(cx - 0.032, cx + 0.032, 2.1, 6.6, 0.07, BRONZE);
        for (const h of [2.1, 6.45]) flat(cx - 0.24, cx + 0.24, h, h + 0.16, 0.08, GILT);
      }
      const arch = (i, r) => [x + r * Math.cos(i * Math.PI / 16), 6.6 + r * Math.sin(i * Math.PI / 16), back - 0.055];
      for (let i = 0; i < 16; i++) {
        face(dark, [arch(i, 0), arch(i, 1.4), arch(i + 1, 1.4)], n);
        for (const [a, b, tint] of [[1.4, 1.52, GILT], [1.52, 1.64, IVORY], [1.64, 1.71, BRONZE]]) {
          face(tint, [arch(i, a), arch(i, b), arch(i + 1, b), arch(i + 1, a)], n);
        }
      }
      for (let j = -1; j <= 1; j++) {
        const cx = x + j * 1.2, z = back - 0.05;
        face(GILT, [[cx - 0.48, 9.86, z], [cx, 10.12, z], [cx + 0.48, 9.86, z], [cx, 9.6, z]], n);
      }
    }
    return;
  }
  // A moulding turned about a vertical axis. Each step names the finish of the
  // strip from the previous point in the section to this one.
  function turn(x, z, section, n, ivoryPattern) {
    for (let i = 0; i < n; i++) {
      const pt = (k, [h, r]) => {
        const [a, b] = around(k, n, r);
        return [x + a, h, z + b];
      };
      for (let j = 1; j < section.length; j++) {
        const a = section[j - 1], b = section[j], [dx, dz] = around(i + 0.5, n, b[0] - a[0]);
        // each corner takes the turned section's own normal, so the dome and the shafts shade round
        const N = (k) => { const [u, v] = around(k, n, b[0] - a[0]); return unit([u, a[1] - b[1], v]); };
        face(b[2], [pt(i, a), pt(i + 1, a), pt(i + 1, b), pt(i, b)], [dx, a[1] - b[1], dz],
          b[2] === IVORY ? ivoryPattern : undefined, [N(i), N(i + 1), N(i + 1), N(i)]);
      }
    }
  }
  if (room.kind === 'opera_box') {
    // A bronze drop with a bowl and four jets. The flames themselves are drawn by
    // lamp-draw.mjs and follow the visitor's light switch.
    const x = room.id.startsWith('box_w') ? BOX.x : -BOX.x, top = y + room.ceiling.height_m;
    turn(x, BOX.z, [[top - 1.48, 0.035], [top - 1.29, 0.13, GILT], [top - 1.16, 0.49, BRONZE],
      [top - 1.13, 0.49, GILT], [top - 1.1, 0.06, GILT], [top - 0.12, 0.04, BRONZE], [top, 0.18, GILT]], 12);
    // Leslie's draws a pair of curtains looped back in every box's opening, under a
    // short valance. Their cloth in 1871 is not reported: crimson, as the boxes' rep.
    const open = plan.portals.find((p) => p.kind === 'void' && p.rooms.includes(room.id) && p.rooms.includes('parquet'));
    if (open) {
      const sign = Math.sign(x), cx = sign * 9.14, n = [-sign, 0, 0];
      const zs = open.edge.map(([, z]) => z), z0 = Math.min(...zs), z1 = Math.max(...zs);
      const sill = y + open.sill_m, head = y + open.head_m, drop = head - sill + 0.95;
      const both = (tint, pts) => { face(tint, pts, n); face(SHADE, pts, [sign, 0, 0]); };
      for (const [edge, dir] of [[z0, 1], [z1, -1]]) {
        // full at the head, gathered to a tie a little over half way down, falling to the floor
        const width = [[0, 0.95], [0.56, 0.3], [0.62, 0.32], [1, 0.55]];
        const pt = (k, f) => [cx + 0.03 * (k % 2), head - drop * width[f][0], edge + dir * width[f][1] * k / 4];
        for (let k = 0; k < 4; k++) for (let f = 1; f < width.length; f++) {
          both(f === 2 ? GILT : k % 2 ? REP : PLUSH, [pt(k, f - 1), pt(k + 1, f - 1), pt(k + 1, f), pt(k, f)]);
        }
      }
      for (let i = 0; i < 6; i++) {
        const za = z0 + (z1 - z0) * i / 6, zb = z0 + (z1 - z0) * (i + 1) / 6;
        const sag = (t) => 0.32 + 0.14 * Math.sin(Math.PI * ((t - z0) / (z1 - z0)) * 3) ** 2;
        both(i % 2 ? REP : PLUSH, [[cx - sign * 0.02, head, za], [cx - sign * 0.02, head, zb], [cx - sign * 0.02, head - sag(zb), zb], [cx - sign * 0.02, head - sag(za), za]]);
        both(GILT, [[cx - sign * 0.03, head - sag(za), za], [cx - sign * 0.03, head - sag(zb), zb], [cx - sign * 0.03, head - sag(zb) - 0.06, zb], [cx - sign * 0.03, head - sag(za) - 0.06, za]]);
      }
    }
    // The two uninterrupted crimson walls either side of the passage door.
    for (const z of [9.02, 12.98]) {
      const n = [0, 0, z < 11 ? 1 : -1], sign = Math.sign(x);
      for (const [a, b, tint] of [[0.17, 0.24, GILT], [0.24, top - y - 0.3, PLUSH], [top - y - 0.3, top - y - 0.24, GILT]]) {
        face(tint, [[9 * sign, y+a, z], [14 * sign, y+a, z], [14 * sign, y+b, z], [9 * sign, y+b, z]], n);
      }
    }
    return;
  }

  // The dome sits within the hall's high coved ceiling. Concentric painted panels
  // and silvered reflectors rise behind the ring of gas jets.
  const z = DOME.z, scale = DOME.radius / 5.5;
  turn(0, z, [[17.71, 0.06], [17.68, 0.8, GILT], [17.63, 1, BRONZE],
    [17.62, 1.1, GILT], [17.0, 4.45, IVORY], [16.92, 4.55, GILT], [16.8, 4.9, PLUSH],
    [16.7, 5, GILT], [16.07, 5.58, IVORY], [16.05, 5.76, GILT], [15.95, 5.8, BRONZE],
    [15.95, 5.94, GILT], [16.14, 6, IVORY], [16.2, 6.16, GILT], [16.9, 6.16, IVORY]].map(([h, r, tint]) => [h, r * scale, tint]), 48, PATTERN.fresco);
  for (let i = 0; i < 12; i++) {
    const at = (k, r, h) => {
      const [u, v] = around(k, 12, r * scale);
      return [u, h, z + v];
    };
    face(GILT, [at(i - 0.05, 1, 17.6), at(i + 0.05, 1, 17.6), at(i + 0.02, 4.55, 16.89),
      at(i - 0.02, 4.55, 16.89)], [0, -1, 0]);
  }

  // A long upper cord, a shorter lower cord and a run of pleats make one swag.
  // The stage has the four-foot flounce reported in September 1871.
  const front = [0, 0, -1];
  // The folds shade as soft waves (they were flat pleats in two reds until 2026-12-24): the cloth is
  // light on each ridge, dark in each fall between, and leans one way at a ridge and the other in a fall.
  // `ridge` says which corners stand forward.
  const cloth = (tint, dark, pts, ridge, along, back = true, flat = false) => {
    const down = sub(pts[3], pts[0]), n = unit(cross(along, down)), s = n[2] > 0 ? -1 : 1;
    const lean = unit(along), N = ridge.map((r) => unit(n.map((v, c) => v * s + (r ? 0.5 : -0.5) * lean[c])));
    face(tint, pts, front, undefined, flat ? null : N, ridge.map((r) => (r ? tint : dark)));
    if (back) face(tint === GILT ? BRONZE : SHADE, pts, [0, 0, 1], undefined, flat ? null : N.map((v) => v.map((t) => -t)));
  };
  function swag(x0, x1, h, fall, depth, zz) {
    const steps = 32;
    const point = (i, f) => {
      const t = i / steps, bow = 4 * t * (1 - t), fold = i % 2;
      return [x0 + t * (x1 - x0), h - bow * fall * (0.6 + 0.4 * f) - depth * f,
        zz - 0.22 * bow - 0.09 * fold - 0.06 * Math.sin(f * Math.PI)];
    };
    for (let i = 0; i < steps; i++) {
      const far = i % 2, along = sub(point(Math.min(steps, i + 2 - far), 0), point(Math.max(0, i - far), 0));
      for (const [lo, hi, tint, dark] of [[0, 0.6, REP, PLUSH], [0.6, 0.65, GILT, GILT],
        [0.65, 0.94, PLUSH, SHADE], [0.94, 1, GILT, GILT]]) {
        cloth(tint, dark, [point(i, lo), point(i + 1, lo), point(i + 1, hi), point(i, hi)], [far, !far, !far, far], along, false);
      }
      // its lining, seen from the stage: the fall in one length and the fringe
      for (const [lo, hi, tint] of [[0, 0.94, SHADE], [0.94, 1, BRONZE]]) face(tint, [point(i, lo), point(i + 1, lo), point(i + 1, hi), point(i, hi)], [0, 0, 1]);
    }
  }
  const panel = (x0, x1, y0, y1, z, tint) =>
    face(tint, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], front);
  panel(-9, 9, 10.95, 15.45, 12.97, PLUSH);
  for (let i = 0; i < 3; i++) {
    swag(-9 + 6 * i, -3 + 6 * i, 15.1, 1.32, 2.45, 12.5);
    swag(-9 + 6 * i, -3 + 6 * i, 12.52, 1.66, 3.05, 12.65);
  }
  for (const s of [-1, 1]) {
    // Side legs: pulled back and tied on the box side, full above and below.
    const leg = (i, w, h) => [s * (8.9 - w * i / 16), h, 12.61 - 0.16 * (i % 2)];
    const lengths = [[1.1, 1.85], [1.18, 1.83], [4.6, 0.74], [4.8, 0.74], [11.8, 3.8]];
    // only the two reds run together here: a leaning fold catches the low sun in one hard step across the leg
    for (let i = 0; i < 16; i++) for (let j = 1; j < lengths.length; j++) {
      const [y0, w0] = lengths[j - 1], [y1, w1] = lengths[j];
      cloth(j % 2 ? GILT : REP, j % 2 ? GILT : PLUSH, [leg(i, w0, y0), leg(i + 1, w0, y0), leg(i + 1, w1, y1), leg(i, w1, y1)],
        [i % 2, !(i % 2), !(i % 2), i % 2], [1, 0, 0], true, true);
    }
    // The fluted pilasters between the tier fronts and the six box openings.
    for (const cz of [9.22, 12.78]) {
      const cx = s * 8.84;
      turn(cx, cz, [[0, 0.39], [0.32, 0.39, IVORY], [0.44, 0.32, GILT], [3.74, 0.29, IVORY],
        [3.88, 0.4, GILT], [4.12, 0.39, IVORY], [4.32, 0.27, GILT], [13.04, 0.235, IVORY],
        [13.12, 0.29, GILT], [13.71, 0.44, IVORY], [13.8, 0.44, GILT], [14.1, 0.3, IVORY]], 12);
      for (let j = 0; j < 12; j++) {
        const [dx, dz] = around(j, 12, 1);
        const pt = (a, h, r) => [cx + dx * r - dz * a, h, cz + dz * r + dx * a];
        face(GILT, [pt(-0.018, 4.32, 0.272), pt(0.018, 4.32, 0.272), pt(0.018, 13.04, 0.238), pt(-0.018, 13.04, 0.238)], [dx, 0, dz]);
      }
    }
  }
  for (const [lo, hi, tint] of [[15.12, 15.22, GILT], [15.22, 15.74, IVORY], [15.74, 15.86, GILT]]) {
    panel(-9, 9, lo, hi, 12.3, tint);
  }
  for (let i = 0; i < 36; i++) panel(-8.88 + i * 0.5, -8.62 + i * 0.5, 15.28, 15.66, 12.28, BRONZE);

  // Leslie's: between each circle's end and the stack of boxes, tall round-headed panels with a
  // cartouche, on the wall the shortened circles leave bare. Only the arrangement is the cut's.
  for (const s of [-1, 1]) {
    const wx = s * 8.985, n = [-s, 0, 0];
    const rect = (tint, z0, z1, h0, h1, d) =>
      face(tint, [[wx - s * d, h0, z0], [wx - s * d, h0, z1], [wx - s * d, h1, z1], [wx - s * d, h1, z0]], n);
    for (const [z0, z1, h0, h1] of [[7.25, 8.6, 5.75, 15.0], [5.3, 6.75, 10.35, 15.0]]) {
      const zc = (z0 + z1) / 2, r = (z1 - z0) / 2, spring = h1 - r;
      rect(GILT, z0, z1, h0, spring, 0.012);
      rect(IVORY, z0 + 0.09, z1 - 0.09, h0 + 0.09, spring, 0.018);
      rect(GILT, z0 + 0.16, z1 - 0.16, h0 + 0.16, spring, 0.022);
      rect(IVORY, z0 + 0.2, z1 - 0.2, h0 + 0.2, spring, 0.026);
      for (let i = 0; i < 8; i++) {
        const arc = (k, rr) => [wx - s * 0.02, spring + rr * Math.sin(Math.PI * k / 8), zc - rr * Math.cos(Math.PI * k / 8)];
        for (const [a, b, tint, d] of [[0, r - 0.2, IVORY, 0.026], [r - 0.2, r - 0.16, GILT, 0.022], [r - 0.16, r - 0.09, IVORY, 0.018], [r - 0.09, r, GILT, 0.012]]) {
          // the first three corners distinct: the innermost ring starts at the centre
          const q = [arc(i + 1, b), arc(i, b), arc(i, a), arc(i + 1, a)].map(([, h, z]) => [wx - s * d, h, z]);
          face(tint, q, n);
        }
      }
      // the cartouche: an oval wreath in the panel's upper part
      const cy = spring - 1.4, rz = Math.min(0.42, r - 0.3), ry = rz * 1.35;
      for (let i = 0; i < 16; i++) {
        const o = (k, f) => [wx - s * 0.034, cy + ry * f * Math.sin(TAU * k / 16), zc + rz * f * Math.cos(TAU * k / 16)];
        face(GILT, [o(i, 0.72), o(i + 1, 0.72), o(i + 1, 1), o(i, 1)], n);
        if (i % 2 === 0) face(GILT, [o(i + 0.5, 0.3), o(i + 0.2, 0.6), o(i + 0.5, 0.72), o(i + 0.8, 0.6)], n);
      }
    }
  }

  // The Tribune (29 September 1871): the orchestra's wooden box gave way to a low balustrade of
  // black walnut with white posts, of heavy pattern. Its height, line and spacing are ours; a gap
  // is left on the centre aisle.
  {
    const z = 10.15, H = 0.86, n = [0, 0, -1];
    const rail = painter(B, room, tags, { timber: true });
    const wood = (pts, nn = n) => rail.face('grained_wood', WALNUT, pts, nn);
    const box = (x0, x1, h0, h1, z0, z1, tint) => {
      const put = tint ? (pts, nn) => face(tint, pts, nn) : wood;
      put([[x0, h0, z0], [x1, h0, z0], [x1, h1, z0], [x0, h1, z0]], [0, 0, -1]);
      put([[x1, h0, z1], [x0, h0, z1], [x0, h1, z1], [x1, h1, z1]], [0, 0, 1]);
      put([[x0, h1, z0], [x1, h1, z0], [x1, h1, z1], [x0, h1, z1]], [0, 1, 0]);
      put([[x0, h0, z1], [x0, h0, z0], [x0, h1, z0], [x0, h1, z1]], [-1, 0, 0]);
      put([[x1, h0, z0], [x1, h0, z1], [x1, h1, z1], [x1, h1, z0]], [1, 0, 0]);
    };
    for (const s of [-1, 1]) {
      const posts = [0.55, 2.2, 3.9, 5.6, 7.3, 8.85];
      for (const px of posts) box(s * px - 0.09, s * px + 0.09, 0, H + 0.1, z - 0.09, z + 0.09, IVORY);
      for (let k = 1; k < posts.length; k++) {
        const a = Math.min(s * posts[k - 1], s * posts[k]) + 0.09, b = Math.max(s * posts[k - 1], s * posts[k]) - 0.09;
        box(a, b, H - 0.11, H, z - 0.07, z + 0.07);
        box(a, b, 0, 0.14, z - 0.06, z + 0.06);
        const m = Math.max(2, Math.round((b - a) / 0.16));
        for (let j = 0; j < m; j++) {
          const bx = a + (b - a) * (j + 0.5) / m;
          wood([[bx - 0.035, 0.14, z - 0.035], [bx + 0.035, 0.14, z - 0.035], [bx + 0.035, H - 0.11, z - 0.035], [bx - 0.035, H - 0.11, z - 0.035]]);
        }
      }
    }
  }

  // The circle fronts follow the actual void edges. Return the top and the
  // underside into the wall, and lay crossed ironwork over the plaster panels.
  for (const portal of plan.portals) {
    if (portal.kind !== 'void' || !portal.rooms.includes('parquet')) continue;
    const other = plan.rooms.find((r) => r.id !== 'parquet' && portal.rooms.includes(r.id));
    const box = other.kind === 'opera_box';
    if (!box && other.kind !== 'theatre_tier') continue;
    const floor = plan.levels[other.level].floor_m;
    const [[x0, z0], [x1, z1]] = portal.edge, w = Math.hypot(x1 - x0, z1 - z0);
    const dx = (x1 - x0) / w, dz = (z1 - z0) / w;
    const N = [dz, 0, -dx], P = (u, h, d) => [x0 + dx * u + dz * d, floor + h, z0 + dz * u - dx * d];
    const strip = (l, r, h0, h1, d, tint) =>
      face(tint, [P(l, h0, d), P(r, h0, d), P(r, h1, d), P(l, h1, d)], N);
    // Sheahan (March 1866): the gallery fronts are open wire-work painted white and gold,
    // cushioned. Seen through the wire, the circle behind is dim; the cushion is crimson
    // plush, as the refit's seats (its blue silk of 1866 is not reported again in 1871).
    for (const [lo, hi, tint] of [[0, 0.12, GILT], [0.12, 0.81, box ? IVORY : SHADE], [0.81, 0.88, GILT], [0.88, 0.95, box ? BRONZE : PLUSH]]) {
      strip(0, w, lo, hi, 0.12, tint);
    }
    face(box ? BRONZE : PLUSH, [P(0, 0.95, 0), P(w, 0.95, 0), P(w, 0.95, 0.12), P(0, 0.95, 0.12)], [0, 1, 0]);
    if (floor) {
      strip(0, w, -0.23, 0, 0.12, IVORY);
      strip(0, w, -0.30, -0.23, 0.12, GILT);
      face(IVORY, [P(0, -0.3, 0), P(w, -0.3, 0), P(w, -0.3, 0.12), P(0, -0.3, 0.12)], [0, -1, 0]);
    }
    const n = Math.round(w / (box ? 0.45 : 0.4));
    for (let j = 0; j < n; j++) {
      const l = w * j / n, r = w*(j + 1) / n;
      for (const [a, b, d] of [[l, r, 0.135], [r, l, 0.145]]) {
        face(box ? GILT : IVORY, [P(a - 0.026, 0.12, d), P(a + 0.026, 0.12, d), P(b + 0.026, 0.81, d), P(b - 0.026, 0.81, d)], N);
      }
    }
    if (!box) continue;
    // Gilded head to each of the boxes, the uppermost a round arch.
    const crown = portal.head_m, rise = other.level === 2 ? 1.06 : 0.3;
    const arch = (i, dh) => P(w * (1 - Math.cos(Math.PI * i / 16)) / 2, crown - rise * (1 - Math.sin(Math.PI * i / 16)) + dh, 0.1);
    for (let i = 0; i < 16; i++) {
      for (const [a, b, tint] of [[-0.13, 0, GILT], [0, 0.16, IVORY], [0.16, 0.22, GILT]]) {
        face(tint, [arch(i, a), arch(i + 1, a), arch(i + 1, b), arch(i, b)], N);
      }
    }
  }
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => {
  const len = Math.hypot(...a);
  return a.map((v) => v / len);
};
