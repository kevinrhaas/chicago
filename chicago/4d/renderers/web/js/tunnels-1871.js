/**
 * tunnels-1871.js — T-3887: the 1871 river tunnels at Washington and LaSalle streets, the Lake
 * Tunnel and the water crib two miles out, drawn from data/tunnels/1871.json
 * (tools/build_tunnels_1871.py) and walked by tunnels-1871-walk.js.
 *
 * The owner, 2026-11-29, against Davis's 1871 bird's-eye view: the two river tunnels "with open
 * ramps cut into the streets", the crowds that fled the fire through the LaSalle Street tunnel, and
 * the crib "two miles out in the lake with the Lake Tunnel"; then "we should be able to walk or
 * ride the crib through the tunnel".
 *
 * WHAT IS DRAWN, and from what:
 *   - Each river tunnel's two open approaches: the woodblock roadway falling at the documented
 *     grade (1 in 16 at Washington Street, 1 in 20 at LaSalle Street) between rock-faced ashlar
 *     walls with a heavy coping and an iron railing on it, stone piers with lamps at the street
 *     end, and the portal's face wall with its two round arches (Andreas p. 64's engraving of the
 *     Washington Street approach; Colbert and Chamberlin's plate p. 430 of the LaSalle Street one).
 *     The street's paving and the field are cut out over the approach (terrain.setPassageGround,
 *     and `cutStreets` below on the context city's street surfaces).
 *   - The covered way between the portals: two arched roadways 11 ft wide with the pier between,
 *     lit by gas lamps every 50 ft (reconstructed), dark after the gas works blew up on the fire
 *     night (Colbert and Chamberlin pp. 350-351; Sheahan and Upton pp. 244-245).
 *   - Washington Street's pump chamber over its east portal (Andreas p. 64).
 *   - The Lake Tunnel, 5 ft by 5 ft 2 in inside, two miles in a straight line, with its tunnel
 *     railway, the shore shaft and its cage, the crib's shaft and the marble block Mayor Rice laid
 *     a mile and a half out; an earth car and its mule (Andreas pp. 67-68).
 *   - The crib: the pentagon of timber walls 98 1/2 ft across, iron on its angles, twelve feet
 *     out of the water, the house over it with its cupola, light and fog bell (Wing pp. 27-35).
 * The tunnel interiors are lit by their own lamps and the visitor's lantern, not by the sun: an
 * unlit material whose colour is the lamplight at the fragment (TUNNEL_LIGHT below), so nothing
 * under the street pays for shadows.
 *
 * The reconstructed parts (the walls', coping's and railing's dimensions read off the engravings,
 * the lamps, the shore shaft's spot, the crib house's form, the ride's speed and a dry Lake
 * Tunnel) are L-1871-tunnels-crib-3887.
 */
import * as THREE from 'three';
import { paintedOnce } from './canvas-release.js'; // T-4036: the canvas goes once uploaded, on a phone
import { createTunnelWalk, profileAt, frameOf, tunnelCrowd, fireMinute, cribPentagon,
  MOUTH_H_M, NEWEL_R, STAIR_STEPS, TOP_LANDING_RAD, LAKE_EYE_M, SEATED_EYE_M } from './tunnels-1871-walk.js';
import { paintSurface } from './street-surfaces-1871.js';
import { spokedWheelGeometry } from './weathering.js';

/** T-4153: a standing eye over the feet (walker.js WALK.eyeHeight is about this; a seat is lower). */
const EYE_M = 1.6;
const CONF = { attested: 0, documented: 0, inferred: 0.5, reconstructed: 1 };
const W3 = (e, n, y) => [e, y, -n];

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const canvas = (w, h, doc = globalThis.document) => { const c = doc.createElement('canvas'); c.width = w; c.height = h; return c; };
const rgb = (r, g, b) => `rgb(${r | 0},${g | 0},${b | 0})`;

/** Rock-faced ashlar: 2.4 m by 1.2 m, courses 0.4 m (the Andreas engraving's walls). */
function paintAshlar(px = 256) {
  const c = canvas(px * 2, px), g = c.getContext('2d'), R = rng(1871);
  const sx = (px * 2) / 2.4, sy = px / 1.2;
  g.fillStyle = rgb(118, 110, 96); g.fillRect(0, 0, px * 2, px);
  for (let row = 0; row < 3; row++) {
    let x = -R() * 0.6;
    while (x < 2.4) {
      const len = 0.6 + R() * 0.7, y0 = row * 0.4;
      const tone = 150 + R() * 28;
      g.fillStyle = rgb(tone, tone * 0.94, tone * 0.82);
      const X = (x + 0.012) * sx, Y = (y0 + 0.012) * sy, Wd = (len - 0.024) * sx, H = (0.4 - 0.024) * sy;
      for (const dx of [0, -px * 2, px * 2]) g.fillRect(X + dx, Y, Wd, H);
      // The rock face: a darker skirt at the arris and pocked mottling.
      for (let k = 0; k < 40; k++) {
        const bx = X + R() * Wd, by = Y + R() * H, r = 1 + R() * 3.5, t = tone - 20 - R() * 40;
        g.fillStyle = rgb(t, t * 0.93, t * 0.8); g.globalAlpha = 0.35;
        for (const dx of [0, -px * 2, px * 2]) { g.beginPath(); g.arc(bx + dx, by, r, 0, Math.PI * 2); g.fill(); }
      }
      g.globalAlpha = 0.25; g.fillStyle = rgb(70, 64, 56);
      for (const dx of [0, -px * 2, px * 2]) { g.fillRect(X + dx, Y + H - 3, Wd, 3); g.fillRect(X + dx + Wd - 3, Y, 3, H); }
      g.globalAlpha = 1;
      x += len;
    }
  }
  return c;
}

/** Common brick, soot-dulled: a tile 1.2 m by 0.6 m (8 in by 2 1/4 in brick, 3/8 in joints). */
function paintBrick(px = 256, tone = [92, 60, 48]) {
  const c = canvas(px * 2, px), g = c.getContext('2d'), R = rng(1866);
  const sx = (px * 2) / 1.2, sy = px / 0.6, bh = 0.067, bl = 0.213, j = 0.009;
  g.fillStyle = rgb(78, 72, 64); g.fillRect(0, 0, px * 2, px);
  const rows = Math.round(0.6 / (bh + j));
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (bl + j) / 2;
    for (let x = -off; x < 1.2; x += bl + j) {
      const k = 0.75 + R() * 0.4;
      g.fillStyle = rgb(tone[0] * k, tone[1] * k, tone[2] * k);
      const X = x * sx, Y = r * (0.6 / rows) * sy;
      for (const dx of [0, -px * 2, px * 2]) g.fillRect(X + dx, Y, bl * sx, (0.6 / rows - j) * sy);
    }
  }
  return c;
}

/** The railing: square bars 4 1/2 in apart between a top and a bottom rail, 6 ft a panel. */
function paintRailing(px = 256) {
  const c = canvas(px, px / 2), g = c.getContext('2d');
  g.clearRect(0, 0, px, px / 2);
  g.fillStyle = rgb(30, 28, 26);
  const h = px / 2, bars = 16;
  g.fillRect(0, 0, px, h * 0.07);
  g.fillRect(0, h * 0.86, px, h * 0.07);
  g.fillRect(0, h * 0.2, px, h * 0.035);
  for (let i = 0; i < bars; i++) {
    const x = ((i + 0.5) / bars) * px;
    g.fillRect(x - 2, 0, 4, h);
    g.beginPath(); g.moveTo(x - 4, h * 0.07); g.lineTo(x, -2); g.lineTo(x + 4, h * 0.07); g.fill();
  }
  return c;
}

/** Squared logs (the crib's walls), wet and dark low down: 3 m by 1.2 m, a log a foot. */
function paintLogs(px = 256) {
  const c = canvas(px * 2, px), g = c.getContext('2d'), R = rng(1865);
  const sy = px / 1.2;
  for (let r = 0; r < 4; r++) {
    const t = 92 + R() * 22;
    g.fillStyle = rgb(t, t * 0.86, t * 0.7); g.fillRect(0, r * 0.3 * sy, px * 2, 0.3 * sy);
    g.fillStyle = rgb(44, 38, 30); g.fillRect(0, (r + 1) * 0.3 * sy - 2, px * 2, 2);
    g.globalAlpha = 0.3;
    for (let k = 0; k < 18; k++) { g.fillStyle = rgb(60, 50, 40); const y = (r * 0.3 + R() * 0.3) * sy; g.fillRect(0, y, px * 2, 1); }
    g.globalAlpha = 1;
  }
  return c;
}

/** Painted clapboard, weathered: 2 m by 1 m, a board 5 in to the weather. */
function paintClapboard(px = 256) {
  const c = canvas(px * 2, px), g = c.getContext('2d'), R = rng(1867);
  const sy = px / 1.0, step = 0.127;
  for (let y = 0; y < 1.0; y += step) {
    const t = 214 + R() * 14;
    g.fillStyle = rgb(t, t * 0.98, t * 0.92); g.fillRect(0, y * sy, px * 2, step * sy);
    g.fillStyle = rgb(140, 136, 126); g.fillRect(0, (y + step) * sy - 3, px * 2, 3);
  }
  return c;
}

/** Mayor Rice's marble (Andreas p. 68): white, a foot by six inches, its words cut. */
function paintKeystone(text) {
  const c = canvas(256, 128), g = c.getContext('2d');
  g.fillStyle = rgb(232, 230, 222); g.fillRect(0, 0, 256, 128);
  g.fillStyle = rgb(80, 78, 72); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'bold 30px Georgia, serif';
  const [a, b] = String(text).toUpperCase().split(/,?\s(?=DECEMBER)/);
  g.fillText(a ?? '', 128, 44); g.fillText(b ?? '', 128, 86);
  return c;
}

/**
 * The lamplight under the street, for the unlit tunnel materials: `aTun` is (s from the first
 * lamp, kind, distance in from the daylight). Kind 0 is a river tunnel's covered way (its gas
 * lamps every uTunSpacing m); kind 1 the Lake Tunnel and its shafts (the visitor's lantern only,
 * and the day down the shaft). A negative distance reads it off the fragment's depth.
 */
const TUNNEL_LIGHT_HEAD = /* glsl */`
varying vec3 vTun;
varying vec3 vTunW;
uniform float uTunGas;
uniform float uTunDay;
uniform float uTunLantern;
uniform float uTunSpacing;
vec3 chiTunLight(vec3 t) {
  float lamp = 0.0;
  if (t.y < 0.5) {
    float d = abs(mod(t.x + 0.5 * uTunSpacing, uTunSpacing) - 0.5 * uTunSpacing);
    lamp = uTunGas * (0.05 + 0.95 / (1.0 + d * d * 0.16));
  }
  vec3 dv = vTunW - cameraPosition;
  float lantern = uTunLantern * (t.y > 0.5 ? 0.85 : 0.18) / (1.0 + dot(dv, dv) * (t.y > 0.5 ? 0.09 : 0.2));
  float deep = t.z < 0.0 ? max(0.0, 3.4 - vTunW.y) : t.z;
  float day = uTunDay * 0.8 * exp(-deep * 0.13);
  return vec3(1.0, 0.74, 0.42) * (lamp + lantern) + vec3(0.8, 0.86, 1.0) * day + vec3(0.012);
}
`;

export async function createTunnels1871({ dataBase, terrain = null, confidence = null, problems = [],
  detail = 'full', daylight = () => 1, place = null, visitor = () => null, say = () => {}, walkTo = null } = {}) {
  const group = new THREE.Group();
  group.name = 'tunnels-1871';
  const out = { group, walk: null, things: [], cutPieces: [], stats: { triangles: 0, drawCalls: 0 },
    pickAt: () => null, figureFloor: () => null, crowd: () => [], update: () => {}, cutStreets: () => 0, setClock: () => {} };
  if (!dataBase) return out;
  let doc;
  try {
    const res = await fetch(new URL('tunnels/1871.json', dataBase), { cache: 'no-cache' });
    if (!res.ok) throw new Error(`tunnels/1871.json ${res.status}`);
    doc = await res.json();
  } catch (err) {
    problems.push(`tunnels: ${err.message} — no tunnel is drawn`);
    return out;
  }
  const walk = createTunnelWalk(doc);
  out.walk = walk;
  const dress = doc.dress, street = doc.street_y, half = dress.clear_w / 2;
  const yC = street + dress.coping_up;
  const light = detail === 'light';
  const px = light ? 128 : 256;

  // ---------------------------------------------------------------- buffers
  const bufs = new Map();
  let cardId = null, conf = 0;
  const buf = (name) => {
    let b = bufs.get(name);
    if (!b) bufs.set(name, b = { name, pos: [], uv: [], conf: [], tun: [], nrm: [], smooth: false, spans: [], tris: 0 });
    return b;
  };
  /** A face of 3 or 4 three-space points, its uvs, and (tunnel materials) its light coordinates. `N` (the 1871
   *  smooth sweep, 2026-12-20): each corner's own normal, for a face of something round, so it shades round
   *  (turned to the face's own side, which the double-sided materials light); without it the face is flat. */
  function face(b, P, U, T = null, N = null) {
    const idx = P.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2];
    const last = b.spans[b.spans.length - 1];
    if (!last || last.id !== cardId) b.spans.push({ id: cardId, from: b.tris, to: b.tris });
    let gx = 0, gy = 0, gz = 0;
    if (N) {
      const u = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], v = [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]];
      gx = u[1] * v[2] - u[2] * v[1]; gy = u[2] * v[0] - u[0] * v[2]; gz = u[0] * v[1] - u[1] * v[0];
      b.smooth = true;
    }
    for (const i of idx) {
      b.pos.push(P[i][0], P[i][1], P[i][2]);
      b.uv.push(U[i][0], U[i][1]);
      b.conf.push(conf);
      const t = T ? T[i] : [0, 1, 0];
      b.tun.push(t[0], t[1], t[2]);
      if (N) {
        const n = N[i], l = (Math.hypot(n[0], n[1], n[2]) || 1) * (n[0] * gx + n[1] * gy + n[2] * gz < 0 ? -1 : 1);
        b.nrm.push(n[0] / l, n[1] / l, n[2] / l);
      } else b.nrm.push(NaN, NaN, NaN);
    }
    b.tris += idx.length / 3;
    b.spans[b.spans.length - 1].to = b.tris;
  }
  /** A frame point: `s` along, `x` left, `y` up. */
  const FP = (f, s, x, y) => { const [e, n] = f.world(s, x); return W3(e, n, y); };
  /** A box in a frame, s0..s1 along, x0..x1 across, y0..y1 up (no bottom unless asked; `ends` false: no
   *  end faces, for a rail whose ends stand inside its posts or against its next length). */
  function box(b, f, s0, s1, x0, x1, y0, y1, { bottom = false, T = null, ys0 = null, ends = true } = {}) {
    const p = (s, x, y) => FP(f, s, x, y);
    const y0a = ys0 ?? y0;
    const t = T ? [T, T, T, T] : null;
    face(b, [p(s0, x0, y1), p(s1, x0, y1), p(s1, x1, y1), p(s0, x1, y1)], [[s0, x0], [s1, x0], [s1, x1], [s0, x1]], t);
    face(b, [p(s0, x0, y0a), p(s1, x0, y0), p(s1, x0, y1), p(s0, x0, y1)], [[s0, y0a], [s1, y0], [s1, y1], [s0, y1]], t);
    face(b, [p(s0, x1, y0a), p(s0, x1, y1), p(s1, x1, y1), p(s1, x1, y0)], [[s0, y0a], [s0, y1], [s1, y1], [s1, y0]], t);
    if (ends) face(b, [p(s0, x0, y0a), p(s0, x0, y1), p(s0, x1, y1), p(s0, x1, y0a)], [[x0, y0a], [x0, y1], [x1, y1], [x1, y0a]], t);
    if (ends) face(b, [p(s1, x0, y0), p(s1, x1, y0), p(s1, x1, y1), p(s1, x0, y1)], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], t);
    if (bottom) face(b, [p(s0, x0, y0a), p(s0, x1, y0a), p(s1, x1, y0), p(s1, x0, y0)], [[s0, x0], [s0, x1], [s1, x1], [s1, x0]], t);
  }
  /** A ring of a cylinder about (e, n) between y0 and y1, `a0..a1` of its turn, inside faces. */
  function ring(b, at, r, y0, y1, a0 = 0, a1 = Math.PI * 2, segs = 16, T = null, f = null) {
    const fr = f ?? frameOf(at, [0, 1]);
    const c = FP(fr, 0, 0, 0);
    // each corner's normal straight out from the axis (the 1871 smooth sweep: a round wall shades round)
    const rn = (a) => { const p = FP(fr, Math.cos(a), Math.sin(a), 0); return [p[0] - c[0], 0, p[2] - c[2]]; };
    for (let i = 0; i < segs; i++) {
      const u0 = a0 + ((a1 - a0) * i) / segs, u1 = a0 + ((a1 - a0) * (i + 1)) / segs;
      const q = (a, y) => FP(fr, Math.cos(a) * r, Math.sin(a) * r, y);
      const t = T ? [T(y0), T(y0), T(y1), T(y1)] : null;
      const n0 = rn(u0), n1 = rn(u1);
      face(b, [q(u0, y0), q(u1, y0), q(u1, y1), q(u0, y1)], [[u0 * r, y0], [u1 * r, y0], [u1 * r, y1], [u0 * r, y1]], t, [n0, n1, n1, n0]);
    }
  }

  // ---------------------------------------------------------------- the railings' runs (T-4172 L15)
  // Each open cut's railing on each side is one run: the vertices it laid in 'railing' and
  // 'railIron', its frame (along, out across the cut, up from the coping) and its middle, so the
  // fire map can say when it burned and `twist` can bend it (see the frame update below).
  const railRuns = {
    list: [],
    begin(f, xr, side, yC, sMid) {
      const [e, n] = f.world(sMid, xr);
      return { f, xr, side, yC, at: [e, n], from: { railing: buf('railing').pos.length, railIron: buf('railIron').pos.length } };
    },
    end(run) { run.to = { railing: buf('railing').pos.length, railIron: buf('railIron').pos.length }; this.list.push(run); },
  };

  // ---------------------------------------------------------------- the river tunnels
  const lampsAt = [];
  let cribLampAt = null;   // T-4172 L15: the crib's light, seen from the shore by night      // [three point, kind] of every gas lamp's glass
  const cards = new Map();
  const portalDepth = 0.9;
  // The vaults' chords (the 1871 smooth sweep, 2026-12-24: from inside at eye height a crown of 8 or 12
  // chords stood out as a polygon against its lamps; paid for by the railings' buried rail ends, `ends`).
  const portalArc = light ? 24 : 40;
  const arc = light ? 20 : 32;
  for (const r of walk.rivers) {
    const t = r.t, f = r.f, prof = t.profile;
    cardId = t.id;
    cards.set(t.id, cardRecord(t, f.world(r.L / 2, 0), doc));
    const z = (s) => profileAt(prof, s);
    const innerStart = r.p0 + portalDepth, innerEnd = r.p1 - portalDepth;
    const w2 = t.passage_w / 2, spring = t.passage_h - w2;
    const sections = r.lanes.map((xc) => {
      const points = [[xc - w2, 0], [xc - w2, spring]];
      for (let i = 1; i < portalArc; i++) {
        const a = Math.PI - (Math.PI * i) / portalArc;
        points.push([xc + Math.cos(a) * w2, spring + Math.sin(a) * w2]);
      }
      points.push([xc + w2, spring], [xc + w2, 0]);
      // ExtrudeGeometry stores its opening in Float32. Use the same points for the brick seam.
      return points.map(([x, h]) => [Math.fround(x), Math.fround(h)]);
    });
    for (const [s0, s1] of r.open) {
      const mouth = s1 === r.p0 ? s0 : s1, portal = s1 === r.p0 ? s1 : s0, dir = portal > mouth ? 1 : -1;
      // The roadway down the cut (documented grade); the walls, coping and railing (reconstructed sizes).
      conf = CONF.documented;
      // Run on half a metre under the street at the mouth, so no seam opens where the two meet.
      const sm0 = s0 === mouth ? s0 - 0.5 : s0, sm1 = s1 === mouth ? s1 + 0.5 : s1;
      const zm = (s) => (s < 0 || s > r.L ? street - 0.02 : z(s));
      face(buf('paving'), [FP(f, sm0, -half, zm(sm0)), FP(f, sm1, -half, zm(sm1)), FP(f, sm1, half, zm(sm1)), FP(f, sm0, half, zm(sm0))],
        [[-half, sm0], [-half, sm1], [half, sm1], [half, sm0]]);
      conf = CONF.reconstructed;
      for (const side of [-1, 1]) {
        const x = side * half;
        face(buf('stone'), [FP(f, s0, x, z(s0) - 0.05), FP(f, s1, x, z(s1) - 0.05), FP(f, s1, x, yC - 0.28), FP(f, s0, x, yC - 0.28)],
          [[s0, z(s0)], [s1, z(s1)], [s1, yC - 0.28], [s0, yC - 0.28]]);
        // The coping: a heavy stone overhanging the wall's face.
        const xi = side * (half - 0.07), xo = side * (half + dress.wall);
        box(buf('stone'), f, s0, s1, Math.min(xi, xo), Math.max(xi, xo), yC - 0.3, yC);
        // The railing on it: posts, the panels between, the top rail, a panel at a time, so the
        // fire can twist it (T-4172 L15: "the railing twisted ... by the fire", C&C p. 363).
        const xr = side * (half + dress.wall * 0.45);
        const n = Math.max(1, Math.round((s1 - s0) / dress.rail_post));
        const run = railRuns.begin(f, xr, side, yC, (s0 + s1) / 2);
        for (let i = 0; i <= n; i++) {
          const s = s0 + ((s1 - s0) * i) / n;
          box(buf('railIron'), f, s - 0.035, s + 0.035, xr - 0.035, xr + 0.035, yC, yC + dress.rail_h + 0.06);
          if (i === n) break;
          const sa = s, sb = s0 + ((s1 - s0) * (i + 1)) / n, u = (sb - sa) / dress.rail_post;
          face(buf('railing'), [FP(f, sa, xr, yC), FP(f, sb, xr, yC), FP(f, sb, xr, yC + dress.rail_h), FP(f, sa, xr, yC + dress.rail_h)],
            [[0, 0], [u, 0], [u, 1], [0, 1]]);
          box(buf('railIron'), f, sa, sb, xr - 0.03, xr + 0.03, yC + dress.rail_h - 0.02, yC + dress.rail_h + 0.04, { ends: false });
        }
        railRuns.end(run);
        // The end pier at the street, its lamp on top.
        const xp = side * (half + dress.wall / 2), hp = dress.end_pier / 2;
        box(buf('stone'), f, mouth - hp * dir - hp, mouth - hp * dir + hp, xp - hp, xp + hp, street - 0.2, yC + 1.25);
        box(buf('stone'), f, mouth - hp * dir - hp - 0.06, mouth - hp * dir + hp + 0.06, xp - hp - 0.06, xp + hp + 0.06, yC + 1.25, yC + 1.42);
        ring(buf('iron'), f.world(mouth - hp * dir, xp), 0.055, yC + 1.42, yC + 2.6, 0, Math.PI * 2, light ? 8 : 14);
        const g = [mouth - hp * dir, xp, yC + 2.75];
        box(buf('glass'), f, g[0] - 0.16, g[0] + 0.16, g[1] - 0.16, g[1] + 0.16, g[2] - 0.18, g[2] + 0.18);
        box(buf('iron'), f, g[0] - 0.2, g[0] + 0.2, g[1] - 0.2, g[1] + 0.2, g[2] + 0.18, g[2] + 0.26);
      }
      // The portal's face wall with its two arches, its coping, and the railing across its top.
      conf = CONF.documented;
      const zp = z(portal), wTop = yC + 0.35;
      const back = dir > 0 ? innerStart : innerEnd, zb = z(back);
      const top = Math.fround(wTop - zp);
      const shape = new THREE.Shape();
      // its ends stop 10 cm short in the earth: at the walls' full width the south one stood 1 cm inside the foot
      // passage, and a phone's depth buffer still lets an edge a centimetre behind the brick through
      const xe = half + dress.wall - 0.1;
      shape.moveTo(-xe, -0.4); shape.lineTo(xe, -0.4);
      shape.lineTo(xe, top); shape.lineTo(-xe, top); shape.closePath();
      for (const section of sections) {
        const hole = new THREE.Path();
        hole.moveTo(...section[0]);
        for (const point of section.slice(1)) hole.lineTo(...point);
        hole.closePath();
        shape.holes.push(hole);
      }
      const g = new THREE.ExtrudeGeometry(shape, { depth: portalDepth, bevelEnabled: false });
      const pa = g.getAttribute('position'), ua = g.getAttribute('uv');
      const P = [], U = [], Nn = [];
      for (let i = 0; i < pa.count; i++) {
        const atBack = pa.getZ(i) > 0, h = pa.getY(i);
        // The arch and threshold follow the ramp. Keep the wall's coping level.
        const y = h === top ? wTop : h + (atBack ? zb : zp);
        P.push(FP(f, atBack ? back : portal, pa.getX(i), y));
        const cap = i < g.groups[0].count;
        U.push([ua.getX(i), ua.getY(i) + (cap ? zp : 0)]);
        // the arch ring's inside: each corner's normal from the arch's own centre, so the stone turns as a curve
        const xc = r.lanes[pa.getX(i) < 0 ? 0 : 1], onArch = !cap && h >= spring - 1e-3 && h < top && Math.abs(pa.getX(i) - xc) <= w2 + 1e-3;
        if (onArch) { const o = FP(f, 0, 0, 0), q = FP(f, 0, xc - pa.getX(i), spring - h); Nn.push([q[0] - o[0], q[1] - o[1], q[2] - o[2]]); }
        if (P.length === 3) { const N = Nn.splice(0); face(buf('stone'), P.splice(0), U.splice(0), null, N.length === 3 ? N : null); }
      }
      g.dispose();
      conf = CONF.reconstructed;
      const sa = Math.min(portal, back), sb = Math.max(portal, back);
      box(buf('stone'), f, sa - 0.08, sb + 0.08, -half - dress.wall - 0.08, half + dress.wall + 0.08, wTop, wTop + 0.18);
      const sr = (portal + back) / 2;
      const xs = half + dress.wall * 0.45;
      face(buf('railing'), [FP(f, sr, -xs, wTop + 0.18), FP(f, sr, xs, wTop + 0.18), FP(f, sr, xs, wTop + 0.18 + dress.rail_h), FP(f, sr, -xs, wTop + 0.18 + dress.rail_h)],
        [[0, 0], [(2 * xs) / dress.rail_post, 0], [(2 * xs) / dress.rail_post, 1], [0, 1]]);
      box(buf('iron'), f, sr - 0.03, sr + 0.03, -xs, xs, wTop + 0.16 + dress.rail_h, wTop + 0.22 + dress.rail_h);
      out.cutPieces.push({ id: t.id, pts: [f.world(s0, -half - dress.wall), f.world(s1, -half - dress.wall), f.world(s1, half + dress.wall), f.world(s0, half + dress.wall)],
        y: [z(s0), z(s1), z(s1), z(s0)] });
    }
    // Start the brick and wood at the back of each stone portal so their surfaces never overlap.
    conf = CONF.documented;
    const brk = [r.p0, ...prof.map((q) => q[0]).filter((s) => s > r.p0 && s < r.p1), (r.p0 + r.p1) / 2, r.p1].sort((a, b) => a - b);
    const lining = [innerStart, ...brk.filter((s) => s > innerStart && s < innerEnd), innerEnd];
    const lamp0 = t.lamps_s?.[0] ?? r.p0;
    const T = (s) => [s - lamp0, 0, Math.min(s - r.p0, r.p1 - s)];
    for (const [lane, sect] of sections.entries()) {
      const xc = r.lanes[lane];
      const left = sect[0][0], right = sect[sect.length - 1][0];
      const along = [0];
      for (let i = 1; i < sect.length; i++) along.push(along[i - 1] + Math.hypot(sect[i][0] - sect[i - 1][0], sect[i][1] - sect[i - 1][1]));
      for (let k = 1; k < lining.length; k++) {
        const s0 = lining[k - 1], s1 = lining[k];
        if (s1 - s0 < 0.01) continue;
        for (let i = 1; i < sect.length; i++) {
          const [x0, h0] = sect[i - 1], [x1, h1] = sect[i];
          face(buf('brickIn'), [FP(f, s0, x0, z(s0) + h0), FP(f, s1, x0, z(s1) + h0), FP(f, s1, x1, z(s1) + h1), FP(f, s0, x1, z(s0) + h1)],
            [[s0, along[i - 1]], [s1, along[i - 1]], [s1, along[i]], [s0, along[i]]], [T(s0), T(s1), T(s1), T(s0)]);
        }
        face(buf('pavingIn'), [FP(f, s0, left, z(s0)), FP(f, s1, left, z(s1)), FP(f, s1, right, z(s1)), FP(f, s0, right, z(s0))],
          [[left, s0], [left, s1], [right, s1], [right, s0]], [T(s0), T(s1), T(s1), T(s0)]);
      }
      // The lamps on each roadway's outer wall.
      conf = CONF.reconstructed;
      const xo = xc + Math.sign(xc) * (w2 - 0.12);
      for (const s of t.lamps_s ?? []) {
        if (s <= r.p0 || s >= r.p1) continue;
        const y = z(s) + 2.7;
        box(buf('glass'), f, s - 0.13, s + 0.13, xo - 0.1, xo + 0.1, y - 0.16, y + 0.16);
        lampsAt.push(FP(f, s, xo, y));
      }
      conf = CONF.documented;
    }
    // T-3887: Washington Street's foot passage on the south side, from portal to portal, and its
    // winding stairs down from the walk on Market and Canal streets (Colbert and Chamberlin
    // p. 153). The passage's width is documented; its arch, height, lamps and the stairs' form
    // are reconstructed.
    for (const pass of walk.passages.filter((q) => q.r === r)) {
      const sd = pass.side, w2 = (pass.x1 - pass.x0) / 2, xc = sd * pass.xc, spring = pass.h - w2;
      const Tp = (s) => [s - lamp0, 0, Math.min(s - pass.s0, pass.s1 - s) + 4];
      const sect = [[xc - w2, -0.05], [xc - w2, spring]];
      for (let i = 1; i < arc; i++) { const a = Math.PI - (Math.PI * i) / arc; sect.push([xc + Math.cos(a) * w2, spring + Math.sin(a) * w2]); }
      sect.push([xc + w2, spring], [xc + w2, -0.05]);
      const along = [0];
      for (let i = 1; i < sect.length; i++) along.push(along[i - 1] + Math.hypot(sect[i][0] - sect[i - 1][0], sect[i][1] - sect[i - 1][1]));
      const [stA, stB] = pass.stairs;
      const pz = (s) => pass.floor(s);
      const pb = [stA.s + stA.R, ...brk.filter((q) => q > stA.s + stA.R && q < stB.s - stB.R), stB.s - stB.R];
      conf = CONF.documented;
      // At each end the passage runs into a round shaft: every line of its section stops where it meets the
      // shaft's wall, on the floor's own slope (all cut off square, they left the walls open to the sky beside the
      // stair; the 1871 smooth sweep, 2026-12-24).
      const meet = (x) => Math.sqrt(Math.max(0, stA.R ** 2 - (x - xc) ** 2));
      const line = (q, a, b) => pz(a) + ((pz(b) - pz(a)) * (q - a)) / (b - a);
      for (let k = 1; k < pb.length; k++) {
        const first = k === 1, last = k === pb.length - 1, a = first ? stA.s : pb[k - 1], b = last ? stB.s : pb[k];
        if (b - a < 0.01) continue;
        const s0 = (x) => (first ? stA.s + meet(x) : a), s1 = (x) => (last ? stB.s - meet(x) : b);
        for (let i = 1; i < sect.length; i++) {
          const [x0, h0] = sect[i - 1], [x1, h1] = sect[i], q = [[s0(x0), x0, h0], [s1(x0), x0, h0], [s1(x1), x1, h1], [s0(x1), x1, h1]];
          face(buf('brickIn'), q.map(([z1, x, h]) => FP(f, z1, x, line(z1, a, b) + h)), q.map(([z1], j) => [z1, along[j === 0 || j === 1 ? i - 1 : i]]), q.map(([z1]) => Tp(z1)));
        }
      }
      // and the shaft's wall comes down beside the arch to meet it, from the band over the mouth
      for (const [st, dir] of [[stA, 1], [stB, -1]]) for (let i = 2; i < sect.length - 1; i++) {
        const c = [sect[i - 1], sect[i]].map(([x, h]) => ({ x, h: Math.min(h, MOUTH_H_M), a: Math.asin(Math.max(-1, Math.min(1, (x - xc) / st.R))) * st.R }));
        if (c[0].h >= MOUTH_H_M && c[1].h >= MOUTH_H_M) continue;
        const w = (q, h) => FP(f, st.s + dir * meet(q.x), q.x, st.yBot + h);
        face(buf('brickIn'), [w(c[0], c[0].h), w(c[1], c[1].h), w(c[1], MOUTH_H_M), w(c[0], MOUTH_H_M)],
          [[c[0].a, st.yBot + c[0].h], [c[1].a, st.yBot + c[1].h], [c[1].a, st.yBot + MOUTH_H_M], [c[0].a, st.yBot + MOUTH_H_M]], Array(4).fill([0, 1, -1]));
      }
      // The flags of its floor, from stair foot to stair foot.
      for (let k = 1; k < pb.length; k++) {
        const s0 = k === 1 ? stA.s : pb[k - 1], s1 = k === pb.length - 1 ? stB.s : pb[k];
        face(buf('pavingIn'), [FP(f, s0, xc - w2, pz(s0)), FP(f, s1, xc - w2, pz(s1)), FP(f, s1, xc + w2, pz(s1)), FP(f, s0, xc + w2, pz(s0))],
          [[xc - w2, s0], [xc - w2, s1], [xc + w2, s1], [xc + w2, s0]], [Tp(s0), Tp(s1), Tp(s1), Tp(s0)]);
      }
      conf = CONF.reconstructed;
      // Its lamps on the outer wall, at the roadways' spacing.
      const xo = xc + sd * (w2 - 0.12);
      for (const s of t.lamps_s ?? []) {
        if (s <= stA.s + stA.R || s >= stB.s - stB.R) continue;
        const y = pz(s) + 2.2;
        box(buf('glass'), f, s - 0.13, s + 0.13, xo - 0.1, xo + 0.1, y - 0.16, y + 0.16);
        lampsAt.push(FP(f, s, xo, y));
      }
      for (const st of pass.stairs) {
        const Td = () => [0, 1, -1];
        const fs = frameOf(st.at, [f.ue, f.un]);
        const N = light ? 24 : 40;   // a multiple of 4, so the wall over the mouth and the wall beside it share corners
        const toward = st.mouth, open = Math.PI / 2;
        // The shaft's brick: whole above the passage's arch, its mouth open below.
        ring(buf('brickIn'), st.at, st.R, st.yBot + MOUTH_H_M, st.yTop - 0.02, 0, Math.PI * 2, N, Td, fs);
        ring(buf('brickIn'), st.at, st.R, st.yBot - 0.05, st.yBot + MOUTH_H_M, toward + open, toward + Math.PI * 2 - open, Math.ceil(N / 2), Td, fs);
        // The foot's floor, the newel, and the treads winding about it.
        const Q = (a, rad, y) => FP(fs, Math.cos(a) * rad, Math.sin(a) * rad, y);
        for (let i = 0; i < N; i++) {
          const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
          face(buf('pavingIn'), [Q(0, 0, st.yBot), Q(a1, st.R, st.yBot), Q(a0, st.R, st.yBot)], [[0, 0], [Math.cos(a1), Math.sin(a1)], [Math.cos(a0), Math.sin(a0)]], [[0, 1, -1], [0, 1, -1], [0, 1, -1]]);
        }
        ring(buf('stoneIn'), st.at, NEWEL_R, st.yBot - 0.05, st.yTop + 2.2, 0, Math.PI * 2, light ? 12 : 20, Td, fs);
        const steps = Math.round(st.turns * STAIR_STEPS), rise = (st.yTop - st.yBot) / steps;
        const dA = (st.turns * 2 * Math.PI) / steps;
        const Tt = [[0, 1, -1], [0, 1, -1], [0, 1, -1], [0, 1, -1]];
        for (let k = 0; k < steps; k++) {
          const a0 = st.door + st.hand * k * dA, a1 = a0 + st.hand * dA;
          const y = st.yTop - rise * (k + 1), yU = y + rise;
          // The tread and its soffit, and its riser to the tread above.
          // The tread and the soffit in two halves, their outer edge following the round wall (one chord left a
          // 35 mm gap to it at the middle of a step).
          for (const [h0, h1] of [[0, 0.5], [0.5, 1]]) for (const yy of [y, y - 0.12]) {
            const b0 = a0 + (a1 - a0) * h0, b1 = a0 + (a1 - a0) * h1;
            face(buf('stoneIn'), [Q(b0, NEWEL_R, yy), Q(b0, st.R, yy), Q(b1, st.R, yy), Q(b1, NEWEL_R, yy)], [[0, h0], [1, h0], [1, h1], [0, h1]], Tt);
          }
          face(buf('stoneIn'), [Q(a0, NEWEL_R, y), Q(a0, st.R, y), Q(a0, st.R, yU), Q(a0, NEWEL_R, yU)], [[0, 0], [1, 0], [1, rise], [0, rise]], Tt);
        }
        // The top landing, inside the door, before the first step.
        for (let i = 0; i < 4; i++) {
          const a0 = st.door - st.hand * (TOP_LANDING_RAD * i) / 4, a1 = st.door - st.hand * (TOP_LANDING_RAD * (i + 1)) / 4;
          face(buf('stone'), [Q(a0, NEWEL_R, st.yTop - 0.01), Q(a0, st.R, st.yTop - 0.01), Q(a1, st.R, st.yTop - 0.01), Q(a1, NEWEL_R, st.yTop - 0.01)], [[0, 0], [1, 0], [1, 1], [0, 1]]);
        }
        // The rail at the landing's edge over the well.
        {
          const aL = st.door - st.hand * TOP_LANDING_RAD;
          for (const y of [st.yTop + 0.5, st.yTop + 0.95]) {
            const [p0, p1] = [Q(aL, NEWEL_R, y), Q(aL, st.R, y)];
            face(buf('iron'), [p0, p1, [p1[0], p1[1] + 0.04, p1[2]], [p0[0], p0[1] + 0.04, p0[2]]], [[0, 0], [1, 0], [1, 1], [0, 1]]);
          }
        }
        // The head on the walk: a round brick house over the stair, its door to the walk and a
        // conical roof (reconstructed).
        const doorHalf = Math.asin(Math.min(0.99, 0.7 / st.R));
        ring(buf('stone'), st.at, st.R + 0.12, st.yTop - 0.05, st.yTop + 2.5, st.door + doorHalf, st.door + Math.PI * 2 - doorHalf, N, null, fs);
        ring(buf('stone'), st.at, st.R + 0.12, st.yTop + 2.1, st.yTop + 2.5, st.door - doorHalf, st.door + doorHalf, light ? 4 : 6, null, fs);
        const apex = st.yTop + 4.1;
        // the cone's normals: out and up by its slope at each corner, the apex's by the face's middle (round, not faceted)
        const coneN = (a) => { const c0 = Q(0, 0, 0), p = Q(a, 1, 0), h = apex - (st.yTop + 2.5), rr = st.R + 0.4; return [(p[0] - c0[0]) * h, rr, (p[2] - c0[2]) * h]; };
        for (let i = 0; i < N; i++) {
          const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
          face(buf('roof'), [Q(a0, st.R + 0.4, st.yTop + 2.5), Q(a1, st.R + 0.4, st.yTop + 2.5), Q(0, 0, apex)], [[a0, 0], [a1, 0], [(a0 + a1) / 2, 1]],
            null, [coneN(a0), coneN(a1), coneN((a0 + a1) / 2)]);
        }
        // A lamp over the door, and one at the stair's foot.
        conf = CONF.reconstructed;
        const ld = Q(st.door, st.R + 0.3, st.yTop + 2.2);
        box(buf('glass'), fs, Math.cos(st.door) * (st.R + 0.3) - 0.12, Math.cos(st.door) * (st.R + 0.3) + 0.12,
          Math.sin(st.door) * (st.R + 0.3) - 0.12, Math.sin(st.door) * (st.R + 0.3) + 0.12, st.yTop + 2.05, st.yTop + 2.35);
        lampsAt.push(ld);
        conf = CONF.documented;
      }
    }
    // Washington Street's pump chamber over the east portal (Andreas p. 64), its cupola.
    if (t.pump_house) {
      conf = CONF.reconstructed;
      const s0 = r.p0, s1 = r.p0 + 5.2;
      box(buf('stone'), f, s0, s1, -3, 3, street - 0.2, street + 3.4);
      const ridge = street + 5.0;
      const p = (s, x, y) => FP(f, s, x, y);
      const m = [(s0 + s1) / 2, 0];
      face(buf('roof'), [p(s0 - 0.2, -3.2, street + 3.4), p(s1 + 0.2, -3.2, street + 3.4), p(m[0], 0, ridge)], [[0, 0], [5.6, 0], [2.8, 2]]);
      face(buf('roof'), [p(s1 + 0.2, -3.2, street + 3.4), p(s1 + 0.2, 3.2, street + 3.4), p(m[0], 0, ridge)], [[0, 0], [6.4, 0], [3.2, 2]]);
      face(buf('roof'), [p(s1 + 0.2, 3.2, street + 3.4), p(s0 - 0.2, 3.2, street + 3.4), p(m[0], 0, ridge)], [[0, 0], [5.6, 0], [2.8, 2]]);
      face(buf('roof'), [p(s0 - 0.2, 3.2, street + 3.4), p(s0 - 0.2, -3.2, street + 3.4), p(m[0], 0, ridge)], [[0, 0], [6.4, 0], [3.2, 2]]);
      box(buf('clapboard'), f, m[0] - 0.6, m[0] + 0.6, -0.6, 0.6, ridge - 0.5, ridge + 1.1);
      const c = ridge + 1.1;
      for (const [a, b2] of [[[-0.75, -0.75], [0.75, -0.75]], [[0.75, -0.75], [0.75, 0.75]], [[0.75, 0.75], [-0.75, 0.75]], [[-0.75, 0.75], [-0.75, -0.75]]]) {
        face(buf('roof'), [p(m[0] + a[0], a[1], c), p(m[0] + b2[0], b2[1], c), p(m[0], 0, c + 0.9)], [[0, 0], [1.5, 0], [0.75, 1]]);
      }
    }
  }

  // ---------------------------------------------------------------- the Lake Tunnel
  const lt = doc.lake_tunnel, lf = walk.lake.frame, LL = walk.lake.length;
  cardId = lt.id;
  cards.set(lt.id, cardRecord(lt, lt.shore, doc));
  {
    conf = CONF.documented;
    const rr = lt.inside_w / 2, ih = lt.inside_h;
    const sect = [];
    const N = light ? 32 : 48;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      const up = Math.sin(a) >= 0;
      sect.push([Math.cos(a) * rr, (up ? ih - rr : rr) + Math.sin(a) * rr]);
    }
    // The straight 2 in at each side between the two half circles, closing the ring.
    sect[sect.length - 1] = [rr, rr];
    sect.push([rr, ih - rr]);
    const shaftR = lt.shaft_d / 2;
    const gap = Math.sqrt(Math.max(0, shaftR * shaftR - rr * rr));
    // straight and at one grade from shaft to shaft: six lengths of it (they were twelve, of 10 and 16 chords)
    const segs = 6, sA = gap, sB = LL - gap;
    for (let k = 0; k < segs; k++) {
      const s0 = sA + ((sB - sA) * k) / segs, s1 = sA + ((sB - sA) * (k + 1)) / segs;
      for (let i = 1; i < sect.length; i++) {
        const [x0, h0] = sect[i - 1], [x1, h1] = sect[i];
        const inv0 = walk.lake.invert(s0), inv1 = walk.lake.invert(s1);
        const T = [0, 1, 99];
        const v0 = ((i - 1) / (sect.length - 1)) * (Math.PI * 2 * rr + 0.1), v1 = (i / (sect.length - 1)) * (Math.PI * 2 * rr + 0.1);
        face(buf('brickIn'), [FP(lf, s0, x0, inv0 + h0), FP(lf, s0, x1, inv0 + h1), FP(lf, s1, x1, inv1 + h1), FP(lf, s1, x0, inv1 + h0)],
          [[s0, v0], [s0, v1], [s1, v1], [s1, v0]], [T, T, T, T]);
      }
      // The plank walk between the rails, and the rails (the tunnel railway, Sheahan and Upton p. 33).
      conf = CONF.reconstructed;
      const f0 = walk.lake.floor(s0), f1 = walk.lake.floor(s1), Tf = [0, 1, 99];
      face(buf('plankIn'), [FP(lf, s0, -0.52, f0), FP(lf, s1, -0.52, f1), FP(lf, s1, 0.52, f1), FP(lf, s0, 0.52, f0)],
        [[-0.52, s0], [-0.52, s1], [0.52, s1], [0.52, s0]], [Tf, Tf, Tf, Tf]);
      for (const x of [-0.3, 0.3]) box(buf('ironIn'), lf, s0, s1, x - 0.025, x + 0.025, f0, f0 + 0.07, { T: Tf, ys0: f0, ends: k === 0 || k === segs - 1 });
      conf = CONF.documented;
    }
    // The marble block, a mile and a half out on the south side (Andreas p. 68).
    conf = CONF.documented;
    {
      const s = lt.keystone_s, inv = walk.lake.invert(s), y = inv + ih * 0.55, x = -(rr - 0.015);
      const Tk = [0, 1, 99];
      face(buf('keystone'), [FP(lf, s + 0.15, x, y - 0.075), FP(lf, s - 0.15, x, y - 0.075), FP(lf, s - 0.15, x, y + 0.075), FP(lf, s + 0.15, x, y + 0.075)],
        [[0, 0], [1, 0], [1, 1], [0, 1]], [Tk, Tk, Tk, Tk]);
    }
    // The shafts: brick all the way down (the bore's mouth left open at the foot), a floor, a curb.
    for (const sh of walk.shafts) {
      const sf = frameOf(sh.at, lt.u);
      const toward = sh.id === 'shore' ? 0 : Math.PI;
      const g2 = Math.asin(Math.min(0.99, rr / sh.r));
      const foot = sh.bottom - 0.3, mouthTop = walk.lake.invert(sh.s) + ih + 0.05;
      const Td = () => [0, 1, -1], shN = light ? 32 : 40;
      ring(buf('brickIn'), sh.at, sh.r, mouthTop, sh.top + 0.05, 0, Math.PI * 2, shN, Td, sf);
      ring(buf('brickIn'), sh.at, sh.r, foot, mouthTop, toward + g2, toward + Math.PI * 2 - g2, shN - 4, Td, sf);
      // The floor of the foot, planked.
      const fl = sh.bottom;
      for (let i = 0; i < shN; i++) {
        const a0 = (i / shN) * Math.PI * 2, a1 = ((i + 1) / shN) * Math.PI * 2;
        face(buf('plankIn'), [FP(sf, 0, 0, fl), FP(sf, Math.cos(a1) * sh.r, Math.sin(a1) * sh.r, fl), FP(sf, Math.cos(a0) * sh.r, Math.sin(a0) * sh.r, fl)],
          [[0, 0], [Math.cos(a1) * sh.r, Math.sin(a1) * sh.r], [Math.cos(a0) * sh.r, Math.sin(a0) * sh.r]], [[0, 1, -1], [0, 1, -1], [0, 1, -1]]);
      }
      conf = CONF.reconstructed;
      cardId = sh.id === 'crib' ? doc.crib.id : lt.id;
      // The curb round the mouth, its gate on the frame's left.
      const cr = sh.r + 0.35;
      const cN = 32;   // its gate's gap is 22.5 degrees either side, as it was at 16
      for (let i = 0; i < cN; i++) {
        const a0 = (i / cN) * Math.PI * 2, a1 = ((i + 1) / cN) * Math.PI * 2, am = (a0 + a1) / 2;
        if (Math.abs(Math.atan2(Math.sin(am - Math.PI / 2), Math.cos(am - Math.PI / 2))) < 0.42) continue;
        const q = (a, rad, y) => FP(sf, Math.cos(a) * rad, Math.sin(a) * rad, y);
        const y0 = sh.top - 0.05, y1 = sh.top + 0.95;
        const o0 = q(a0, 1, 0), o1 = q(a1, 1, 0), oc = q(0, 0, 0), n0 = [o0[0] - oc[0], 0, o0[2] - oc[2]], n1 = [o1[0] - oc[0], 0, o1[2] - oc[2]];
        face(buf('timber'), [q(a0, cr, y0), q(a1, cr, y0), q(a1, cr, y1), q(a0, cr, y1)], [[a0 * cr, y0], [a1 * cr, y0], [a1 * cr, y1], [a0 * cr, y1]], null, [n0, n1, n1, n0]);
        face(buf('timber'), [q(a0, sh.r, y1), q(a1, sh.r, y1), q(a1, cr, y1), q(a0, cr, y1)], [[a0, 0], [a1, 0], [a1, 1], [a0, 1]]);
        face(buf('timber'), [q(a0, sh.r + 0.02, y0), q(a0, sh.r + 0.02, y1), q(a1, sh.r + 0.02, y1), q(a1, sh.r + 0.02, y0)], [[a0 * cr, y0], [a0 * cr, y1], [a1 * cr, y1], [a1 * cr, y0]], null, [n0, n0, n1, n1]);
      }
      if (sh.id === 'shore') {
        // The headframe over the shore shaft and its sheave (reconstructed).
        const H = sh.top + 6.4, L2 = sh.r + 0.6;
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(buf('timber'), sf, a * L2 - 0.13, a * L2 + 0.13, b * L2 - 0.13, b * L2 + 0.13, sh.top - 0.05, H);
        for (const b of [-1, 1]) box(buf('timber'), sf, -L2 - 0.15, L2 + 0.15, b * L2 - 0.15, b * L2 + 0.15, H - 0.3, H);
        for (const a of [-1, 1]) box(buf('timber'), sf, a * L2 - 0.15, a * L2 + 0.15, -L2 - 0.15, L2 + 0.15, H - 0.6, H - 0.3);
        box(buf('timber'), sf, -0.15, 0.15, -L2, L2, H, H + 0.3);
        const wheel = new THREE.CylinderGeometry(0.9, 0.9, 0.12, light ? 20 : 36, 1).rotateX(Math.PI / 2);
        const wg = wheel.index ? wheel.toNonIndexed() : wheel, wp = wg.getAttribute('position'), wn = wg.getAttribute('normal');
        const P = [], U = [], Nn = [], o = FP(sf, 0, 0, 0);
        for (let i = 0; i < wp.count; i++) {
          P.push(FP(sf, wp.getY(i), wp.getZ(i), H + 0.3 + 0.9 + wp.getX(i)));
          U.push([0, 0]);
          // its own normal, carried into the frame as its points are (the rim shades round; the 1871 smooth sweep)
          const p = FP(sf, wn.getY(i), wn.getZ(i), wn.getX(i));
          Nn.push([p[0] - o[0], p[1] - o[1], p[2] - o[2]]);
          if (P.length === 3) face(buf('iron'), P.splice(0), U.splice(0), null, Nn.splice(0));
        }
        wheel.dispose(); if (wg !== wheel) wg.dispose();
      }
      conf = CONF.documented;
      cardId = lt.id;
    }
  }

  // ---------------------------------------------------------------- the crib
  const crib = doc.crib;
  cardId = crib.id;
  cards.set(crib.id, cardRecord(crib, crib.at, doc));
  {
    conf = CONF.documented;
    const pent = walk.pent, top = crib.top_y, foot = Math.max(crib.bottom_y, -3.5);
    for (let i = 0; i < 5; i++) {
      const [a, b] = [pent[i], pent[(i + 1) % 5]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      face(buf('logs'), [W3(a[0], a[1], foot), W3(b[0], b[1], foot), W3(b[0], b[1], top), W3(a[0], a[1], top)], [[0, foot], [len, foot], [len, top], [0, top]]);
      // The deck: a fan from the centre.
      face(buf('deck'), [W3(crib.at[0], crib.at[1], top), W3(b[0], b[1], top), W3(a[0], a[1], top)],
        [[crib.at[0], crib.at[1]], [b[0], b[1]], [a[0], a[1]]]);
      // The low curb round the deck's edge (reconstructed).
      conf = CONF.reconstructed;
      const f = frameOf(a, [(b[0] - a[0]) / len, (b[1] - a[1]) / len]);
      box(buf('timber'), f, 0, len, -0.3, 0, top, top + 0.35);
      conf = CONF.documented;
    }
    // The iron on each angle: 2 ft each way, 12 ft down from the top (Wing pp. 27-35).
    for (let i = 0; i < 5; i++) {
      const c = pent[i];
      for (const j of [i + 4, i + 1]) {
        const o = pent[j % 5], len = Math.hypot(o[0] - c[0], o[1] - c[1]);
        const u = [(o[0] - c[0]) / len, (o[1] - c[1]) / len];
        const out2 = [c[0] - crib.at[0], c[1] - crib.at[1]], ol = Math.hypot(...out2);
        const push = [(out2[0] / ol) * 0.03, (out2[1] / ol) * 0.03];
        const p0 = [c[0] + push[0], c[1] + push[1]], p1 = [c[0] + u[0] * crib.armour_w + push[0], c[1] + u[1] * crib.armour_w + push[1]];
        face(buf('iron'), [W3(p0[0], p0[1], top - crib.armour_down), W3(p1[0], p1[1], top - crib.armour_down), W3(p1[0], p1[1], top), W3(p0[0], p0[1], top)],
          [[0, 0], [1, 0], [1, 1], [0, 1]]);
      }
    }
    // The house over it (reconstructed form), its door toward the shore; the cupola, light and bell.
    conf = CONF.reconstructed;
    const h = walk.house, hf = h.frame, hw = h.w / 2, hd = h.d / 2, eave = top + crib.house.eave_m, ridge = top + crib.house.ridge_m;
    const p = (s, x, y) => FP(hf, s, x, y);
    const wall = (s0, x0, s1, x1, y0 = top, y1 = eave) => face(buf('clapboard'), [p(s0, x0, y0), p(s1, x1, y0), p(s1, x1, y1), p(s0, x0, y1)],
      [[0, y0], [Math.hypot(s1 - s0, x1 - x0), y0], [Math.hypot(s1 - s0, x1 - x0), y1], [0, y1]]);
    const DW = 0.7, DH = 2.2;
    wall(-hd, -hw, -hd, -DW); wall(-hd, DW, -hd, hw); wall(-hd, -DW, -hd, DW, top + DH, eave);
    wall(-hd, hw, hd, hw); wall(hd, hw, hd, -hw); wall(hd, -hw, -hd, -hw);
    // Gables at the shore and lake ends, the ridge across the tunnel's line.
    face(buf('clapboard'), [p(-hd, -hw, eave), p(-hd, hw, eave), p(-hd, 0, ridge)], [[0, 0], [h.w, 0], [hw, ridge - eave]]);
    face(buf('clapboard'), [p(hd, hw, eave), p(hd, -hw, eave), p(hd, 0, ridge)], [[0, 0], [h.w, 0], [hw, ridge - eave]]);
    face(buf('roof'), [p(-hd - 0.4, -hw - 0.4, eave - 0.1), p(hd + 0.4, -hw - 0.4, eave - 0.1), p(hd + 0.4, 0, ridge), p(-hd - 0.4, 0, ridge)], [[0, 0], [h.d, 0], [h.d, 4], [0, 4]]);
    face(buf('roof'), [p(hd + 0.4, hw + 0.4, eave - 0.1), p(-hd - 0.4, hw + 0.4, eave - 0.1), p(-hd - 0.4, 0, ridge), p(hd + 0.4, 0, ridge)], [[0, 0], [h.d, 0], [h.d, 4], [0, 4]]);
    // Windows: dark panes, two a long side, one each side of the door.
    for (const [s, x, side] of [[-hd / 2, -hw, -1], [hd / 2, -hw, -1], [-hd / 2, hw, 1], [hd / 2, hw, 1]]) {
      const xx = x + side * 0.02;
      face(buf('pane'), [p(s - 0.5, xx, top + 1.0), p(s + 0.5, xx, top + 1.0), p(s + 0.5, xx, top + 2.4), p(s - 0.5, xx, top + 2.4)], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    }
    for (const x of [-hw / 2, hw / 2]) {
      const ss = -hd - 0.02;
      face(buf('pane'), [p(ss, x - 0.5, top + 1.0), p(ss, x + 0.5, top + 1.0), p(ss, x + 0.5, top + 2.4), p(ss, x - 0.5, top + 2.4)], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    }
    const cu = crib.house.cupola_m;
    box(buf('clapboard'), hf, -1.0, 1.0, -1.0, 1.0, ridge - 0.8, ridge + cu * 0.45);
    // The crib's light burned oil (no gas reached it): its glass is its own, lit by night whatever the gas works did.
    box(buf('cribGlass'), hf, -0.7, 0.7, -0.7, 0.7, ridge + cu * 0.45, ridge + cu * 0.75);
    cribLampAt = p(0, 0, ridge + cu * 0.6);
    const ct = ridge + cu * 0.75;
    for (const [a, b] of [[[-1.15, -1.15], [1.15, -1.15]], [[1.15, -1.15], [1.15, 1.15]], [[1.15, 1.15], [-1.15, 1.15]], [[-1.15, 1.15], [-1.15, -1.15]]]) {
      face(buf('roof'), [p(a[0], a[1], ct), p(b[0], b[1], ct), p(0, 0, top + crib.house.ridge_m + cu)], [[0, 0], [2.3, 0], [1.15, 1]]);
    }
    lampsAt.push(p(0, 0, ridge + cu * 0.6));
    // The fog bell, hung at the lake gable: turned (crown, waist and flared lip) in the 0.32 m by 0.5 m it had
    // as a box (the 1871 smooth sweep, 2026-12-24), on an iron arm from the wall (reconstructed).
    {
      const bs = hd + 0.46, y0 = eave - 0.2, seg = light ? 12 : 24;
      const prof = [[0, 0.44], [0.055, 0.435], [0.085, 0.4], [0.095, 0.32], [0.105, 0.2], [0.125, 0.09], [0.16, 0], [0.15, 0], [0.1, 0.12]];
      const o = p(0, 0, 0);
      const at = (k, a) => p(bs + Math.cos(a) * prof[k][0], Math.sin(a) * prof[k][0], y0 + prof[k][1]);
      // the slope at joint j as piece k meets it: the mean of the two pieces there, but square at the lip and the ends
      const piece = (k) => { const dr = prof[k][0] - prof[k - 1][0], dy = prof[k][1] - prof[k - 1][1], l = Math.hypot(dr, dy); return [-dy / l, dr / l]; };
      const nr = (j, k) => { if (j < 1 || j > 5) return piece(k); const u = piece(j), v = piece(j + 1); return [u[0] + v[0], u[1] + v[1]]; };
      const nAt = (n, a) => { const q = p(Math.cos(a) * n[0], Math.sin(a) * n[0], n[1]); return [q[0] - o[0], q[1] - o[1], q[2] - o[2]]; };
      for (let k = 1; k < prof.length; k++) for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2, n0 = nr(k - 1, k), n1 = nr(k, k);
        if (k === 1) face(buf('iron'), [at(0, a0), at(1, a1), at(1, a0)], [[0, 0], [1, 1], [0, 1]], null, [[0, 1, 0], nAt(n1, a1), nAt(n1, a0)]);
        else face(buf('iron'), [at(k - 1, a0), at(k - 1, a1), at(k, a1), at(k, a0)], [[0, 0], [1, 0], [1, 1], [0, 1]], null, [nAt(n0, a0), nAt(n0, a1), nAt(n1, a1), nAt(n1, a0)]);
      }
      box(buf('iron'), hf, hd, bs + 0.03, -0.03, 0.03, y0 + 0.44, y0 + 0.5, { bottom: true });
    }
    conf = CONF.documented;
  }

  // ---------------------------------------------------------------- materials and meshes
  const textures = [];
  const tex = (c, rx, ry, srgb = true) => {
    const t = paintedOnce(new THREE.CanvasTexture(c));
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    textures.push(t);
    return t;
  };
  const doc2 = globalThis.document;
  const wood = paintSurface('woodblock', px, doc2).color, plank = paintSurface('plank', px, doc2).color;
  const lightU = { uTunGas: { value: 1 }, uTunDay: { value: 1 }, uTunLantern: { value: 1 }, uTunSpacing: { value: 15.24 } };
  const std = (name, opts) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, side: THREE.DoubleSide, ...opts }); m.name = name; return m; };
  /** An unlit material lit by the tunnel's own light. */
  const under = (name, opts) => {
    const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, ...opts });
    m.name = name;
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, lightU);
      shader.vertexShader = 'attribute vec3 aTun;\nvarying vec3 vTun;\nvarying vec3 vTunW;\n' + shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n  vTun = aTun;\n  vTunW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = TUNNEL_LIGHT_HEAD + shader.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\n  diffuseColor.rgb *= chiTunLight(vTun);');
    };
    m.customProgramCacheKey = () => 'chicago4d-tunnel-light-v1';
    return m;
  };
  const glassMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 }); glassMat.name = 'tunnel-lamp-glass';
  const cribGlassMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 }); cribGlassMat.name = 'crib-light-glass';
  // One texture for each painted picture, whoever wears it: a phone lets the canvas go at the first upload
  // (canvas-release.js), so a second texture made of the same canvas drew black there (the tunnels' floors).
  const woodMap = tex(wood, 0.5, 0.5), plankMap = tex(plank, 1 / 2.4, 1 / 2.4);
  const mats = {
    paving: std('tunnel-paving', { map: woodMap }),
    stone: std('tunnel-ashlar', { map: tex(paintAshlar(px), 1 / 2.4, 1 / 1.2), side: THREE.DoubleSide }),
    iron: std('tunnel-iron', { color: 0x2a2724, roughness: 0.6, metalness: 0.35, side: THREE.DoubleSide }),
    railIron: std('tunnel-rail-iron', { color: 0x2a2724, roughness: 0.6, metalness: 0.35, side: THREE.DoubleSide }),
    railing: std('tunnel-railing', { map: tex(paintRailing(px), 1, 1), alphaTest: 0.5, transparent: false, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.3 }),
    glass: glassMat,
    cribGlass: cribGlassMat,
    roof: std('tunnel-roof', { color: 0x4a4540, side: THREE.DoubleSide }),
    clapboard: std('crib-clapboard', { map: tex(paintClapboard(px), 0.5, 1), side: THREE.DoubleSide }),
    timber: std('tunnel-timber', { map: tex(paintLogs(px), 1 / 3, 1 / 1.2), side: THREE.DoubleSide }),
    logs: std('crib-logs', { map: tex(paintLogs(px), 1 / 3, 1 / 1.2), side: THREE.DoubleSide }),
    deck: std('crib-deck', { map: plankMap }),
    pane: std('crib-pane', { color: 0x1c2024, roughness: 0.25, metalness: 0.2, side: THREE.DoubleSide }),
    brickIn: under('tunnel-brick', { map: tex(paintBrick(px), 1 / 1.2, 1 / 0.6) }),
    pavingIn: under('tunnel-paving-in', { map: woodMap }),
    plankIn: under('tunnel-plank-in', { map: plankMap }),
    ironIn: under('tunnel-iron-in', { color: 0x4a4640 }),
    stoneIn: under('tunnel-stair-stone', { map: tex(paintAshlar(px), 1 / 2.4, 1 / 1.2) }),
    keystone: under('lake-tunnel-keystone', { map: tex(paintKeystone(lt.keystone_text), 1, 1) }),
  };
  const meshes = [];
  for (const [name, b] of bufs) {
    if (!b.tris) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    geo.setAttribute('_confidence', new THREE.Float32BufferAttribute(b.conf, 1));
    if (name.endsWith('In') || name === 'keystone') geo.setAttribute('aTun', new THREE.Float32BufferAttribute(b.tun, 3));
    geo.computeVertexNormals();
    if (b.smooth) {
      // the faces given their corners' normals (face `N`) keep them; the rest stay as computed (flat)
      const nm = geo.getAttribute('normal');
      for (let i = 0; i < nm.count; i++) if (!Number.isNaN(b.nrm[i * 3])) nm.setXYZ(i, b.nrm[i * 3], b.nrm[i * 3 + 1], b.nrm[i * 3 + 2]);
    }
    geo.computeBoundingSphere();
    const mat = mats[name];
    if (mat !== glassMat && mat !== cribGlassMat) confidence?.patch(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `tunnels-1871:${name}`;
    const under2 = name.endsWith('In') || name === 'keystone';
    mesh.castShadow = !under2 && name !== 'glass' && name !== 'cribGlass' && name !== 'railing';
    mesh.receiveShadow = !under2 && name !== 'glass' && name !== 'cribGlass';
    mesh.userData.spans = b.spans;
    group.add(mesh);
    meshes.push(mesh);
    out.stats.triangles += b.tris;
  }
  bufs.clear();   // T-4009: the build lists (4.6 MB) are in the geometry now; the tunnels' own functions kept them

  // ---------------------------------------------------------------- the crib's light from the shore (T-4172 L15)
  // A lamp two miles out is a point of light, not a lit pane: by night a small glow of a few
  // pixels whatever the distance (sizeAttenuation off), so the crib's light reads from the
  // lakefront as it did ("the light at the crib", Wing 1867 pp. 27-35), fading out close to,
  // where its own glass shows. Its colour is the lamps'; its size and the flicker are ours.
  let cribGlow = null;
  if (cribLampAt && globalThis.document?.createElement) {
    const c = globalThis.document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext?.('2d');
    const grad = g?.createRadialGradient?.(32, 32, 0, 32, 32, 32);
    if (grad) {
      grad.addColorStop(0, 'rgba(255,244,214,1)'); grad.addColorStop(0.18, 'rgba(255,214,150,0.85)');
      grad.addColorStop(0.5, 'rgba(255,170,90,0.22)'); grad.addColorStop(1, 'rgba(255,150,70,0)');
      g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; textures.push(t);
      const m = new THREE.SpriteMaterial({ map: t, color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false,
        transparent: true, fog: false, sizeAttenuation: false });
      m.name = 'crib-light-glow';
      cribGlow = new THREE.Sprite(m);
      cribGlow.name = 'tunnels-1871:crib-light';
      cribGlow.position.set(cribLampAt[0], cribLampAt[1], cribLampAt[2]);
      cribGlow.renderOrder = 3;
      cribGlow.visible = false;
      cribGlow.frustumCulled = false;
      group.add(cribGlow);
    }
  }
  out.cribGlow = cribGlow;

  // ---------------------------------------------------------------- brands on the crib (T-4172 L15)
  // The fire night at the crib: "fire-brands and coals fell about him ... three miles from their
  // place of starting" and the Man at the Crib put them out with the lake's water (C&C p. 351).
  // From half an hour before the fire map reaches the shore shaft at the water works until
  // BRANDS_H hours after, a few brands come down on and about the deck, glowing as they fall
  // and dying where they land; the keeper is at work (`keeperAtWork`, main.js gives him the
  // broom and the bucket). The hours are inferred from the fire map (the North Side burning
  // nearest the lake); the brands' number, size and fall are reconstructed.
  const BRANDS = light ? 10 : 22, BRANDS_H = 8;
  const brandGeo = new THREE.BufferGeometry();
  const brandPos = new Float32Array(BRANDS * 3), brandSeed = [];
  for (let i = 0; i < BRANDS; i++) brandSeed.push({ a: (i * 2.399963) % 6.283, r: 0.15 + 0.85 * ((i * 0.6180339) % 1), t: (i * 0.37) % 1, sp: 0.6 + ((i * 0.31) % 0.5) });
  brandGeo.setAttribute('position', new THREE.BufferAttribute(brandPos, 3).setUsage(THREE.DynamicDrawUsage));
  brandGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(crib.at[0], crib.top_y + 10, -crib.at[1]), crib.r_circ + 20);
  const brandMat = new THREE.PointsMaterial({ color: 0xff8a2a, size: 0.22, sizeAttenuation: true, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  brandMat.name = 'crib-brands';
  const brands = new THREE.Points(brandGeo, brandMat);
  brands.name = 'tunnels-1871:crib-brands';
  brands.visible = false;
  group.add(brands);
  const shoreShaft = walk.shafts.find((sh) => sh.id === 'shore');
  out.brandHours = (catchAtFn = catchAt) => {
    const c = shoreShaft ? catchAtFn(shoreShaft.at[0], shoreShaft.at[1]) : null;
    return Number.isFinite(c) ? [c - 30, c + BRANDS_H * 60] : null;
  };
  /** Is the Man at the Crib putting out brands at fire minute `m` (the fire clock's now when omitted)? */
  out.keeperAtWork = (m = clockMinute()) => {
    if (m === null || m === undefined) return false;
    const w = out.brandHours();
    return !!w && m >= w[0] && m < w[1];
  };
  function stepBrands(dt, camera) {
    const on = out.keeperAtWork() && (!camera || Math.hypot(camera.position.x - crib.at[0], camera.position.z + crib.at[1]) < 1500);
    brands.visible = on;
    out.stats.brands = on ? BRANDS : 0;
    if (!on) return;
    const R = crib.r_circ + 6, top = crib.top_y;
    for (let i = 0; i < BRANDS; i++) {
      const b = brandSeed[i];
      b.t += dt * b.sp / 9;
      if (b.t >= 1) { b.t -= 1; b.a = (b.a + 2.399963) % 6.283; b.r = ((b.r + 0.618034) % 1); }
      const r = Math.sqrt(b.r) * R, y = top + 14 * (1 - b.t) + 0.05;
      const drift = 3 * (1 - b.t);   // blown in from the city, to the west-south-west
      brandPos[i * 3] = crib.at[0] + r * Math.sin(b.a) - drift;
      brandPos[i * 3 + 1] = Math.max(top + 0.05, y);
      brandPos[i * 3 + 2] = -(crib.at[1] + r * Math.cos(b.a)) + drift * 0.3;
    }
    brandGeo.getAttribute('position').needsUpdate = true;
  }

  // ---------------------------------------------------------------- the fire's twist (T-4172 L15)
  // "The iron railing was twisted, and the stone chipped" (C&C p. 363; Andreas p. 65): once the
  // fire map has reached a run's middle its railing bends over the next TWIST_MIN minutes, a
  // buckle along it (the top most, the foot held in the coping), the top rail sagging between
  // its posts. How far and which way are reconstructed (seeded per run); the record gives no
  // measure. Before the fire, and where it never came, the railing stands straight.
  const TWIST_MIN = 25;
  const twist = { runs: railRuns.list, meshes: {}, key: '' };
  for (const name of ['railing', 'railIron']) {
    const mesh = meshes.find((m) => m.name === `tunnels-1871:${name}`);
    if (!mesh) continue;
    const pos = mesh.geometry.getAttribute('position');
    pos.setUsage(THREE.DynamicDrawUsage);
    twist.meshes[name] = { mesh, pos, base: Float32Array.from(pos.array), off: new Float32Array(pos.array.length) };
  }
  twist.runs.forEach((run, k) => {
    let h = 2166136261 ^ (k * 2654435761);
    const rnd = () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
    const amp = 0.14 + 0.16 * rnd(), p1 = rnd() * 6.283, p2 = rnd() * 6.283, p3 = rnd() * 6.283, lean = (rnd() - 0.35) * 0.12;
    const { f, side, yC } = run, oe = f.we * side, on = f.wn * side;
    for (const name of ['railing', 'railIron']) {
      const m = twist.meshes[name];
      if (!m) continue;
      for (let j = run.from[name]; j < run.to[name]; j += 3) {
        const e = m.base[j], y = m.base[j + 1], nn = -m.base[j + 2];
        const { s: sa } = f.local(e, nn);
        const t = Math.max(0, Math.min(1.1, (y - yC) / dress.rail_h));
        const A = amp * (0.6 * Math.sin(sa / 6.1 * 6.283 + p1) + 0.4 * Math.sin(sa / 2.3 * 6.283 + p2)) + lean;
        const out = A * t * t, sag = -0.16 * Math.abs(Math.sin(sa / 1.829 * 3.1416 + p3)) * t * t;
        m.off[j] = oe * out; m.off[j + 1] = sag; m.off[j + 2] = -(on * out);
      }
    }
  });
  out.stats.railRuns = twist.runs.length;
  /** Bend each run as far as the fire clock has it (0 straight .. 1 twisted); true if any moved. */
  function twistNow(minute, catchAt) {
    const amounts = twist.runs.map((run) => {
      if (minute === null || minute === undefined) return 0;
      const c = catchAt(run.at[0], run.at[1]);
      return Number.isFinite(c) ? Math.max(0, Math.min(1, (minute - c) / TWIST_MIN)) : 0;
    });
    const key = amounts.map((a) => Math.round(a * 50)).join(',');
    if (key === twist.key) return false;
    twist.key = key;
    for (const m of Object.values(twist.meshes)) {
      twist.runs.forEach((run, k) => {
        const a = amounts[k], name = m.mesh.name.slice('tunnels-1871:'.length);
        for (let j = run.from[name]; j < run.to[name]; j++) m.pos.array[j] = m.base[j] + a * m.off[j];
      });
      m.pos.needsUpdate = true;
    }
    out.stats.railTwisted = amounts.filter((a) => a > 0.5).length;
    return true;
  }
  out.twistAt = (minute) => twistNow(minute, (e, n) => catchAt(e, n));

  // ---------------------------------------------------------------- moving things: cages, the car, the mule
  const movers = new THREE.Group(); movers.name = 'tunnels-1871-movers';
  group.add(movers);
  const moverGeo = [];
  const solid = (geo, mat, T = [0, 1, -1]) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const n = g.getAttribute('position').count;
    g.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(n).fill(1), 1));
    const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(T, i * 3);
    g.setAttribute('aTun', new THREE.Float32BufferAttribute(a, 3));
    moverGeo.push(g);
    return new THREE.Mesh(g, mat);
  };
  const timberIn = under('tunnel-timber-in', { map: tex(paintLogs(px), 1 / 3, 1 / 1.2) });
  confidence?.patch(timberIn);
  const cages = new Map();
  for (const sh of walk.shafts) {
    const cg = new THREE.Group(); cg.name = `cage:${sh.id}`;
    const r = sh.r - 0.12, round = light ? 24 : 32;
    cg.add(solid(new THREE.CylinderGeometry(r, r, 0.12, round), timberIn));
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const post = solid(new THREE.BoxGeometry(0.07, 2.3, 0.07), mats.ironIn);
      post.position.set(a * r * 0.68, 1.15, b * r * 0.68); cg.add(post);
    }
    const top = solid(new THREE.TorusGeometry(r * 0.96, 0.03, 4, round).rotateX(Math.PI / 2), mats.ironIn); top.position.y = 2.3; cg.add(top);
    const mid = solid(new THREE.TorusGeometry(r * 0.96, 0.025, 4, round).rotateX(Math.PI / 2), mats.ironIn); mid.position.y = 1.05; cg.add(mid);
    const rope = solid(new THREE.CylinderGeometry(0.02, 0.02, 1, 4), mats.ironIn); rope.name = 'rope'; cg.add(rope);
    movers.add(cg);
    cages.set(sh.id, { group: cg, rope });
  }
  const car = new THREE.Group(); car.name = 'earth-car';
  {
    // An earth car of the tunnel railway, four to a car (Andreas p. 68): a box on four wheels.
    const L = 1.5, Wd = 0.82, H = 0.62;
    const floor = solid(new THREE.BoxGeometry(Wd, 0.06, L), timberIn); floor.position.y = 0.2; car.add(floor);
    for (const [x, z2, w, l] of [[-Wd / 2, 0, 0.05, L], [Wd / 2, 0, 0.05, L], [0, -L / 2, Wd, 0.05], [0, L / 2, Wd, 0.05]]) {
      const side = solid(new THREE.BoxGeometry(w, H - 0.2, l), timberIn); side.position.set(x, 0.2 + (H - 0.2) / 2, z2); car.add(side);
    }
    // spoked, so they are seen to turn as the car goes (Kevin, 2026-12-06: "make sure all wheels rotate")
    const wheels = [];
    for (const [x, z2] of [[-0.3, -0.5], [0.3, -0.5], [-0.3, 0.5], [0.3, 0.5]]) {
      const w = solid(spokedWheelGeometry(0.15, 0.05, light ? { spokes: 4, seg: 10, hubSides: 6 } : { spokes: 4, seg: 16, hubSides: 8 }), mats.ironIn); w.position.set(x, 0.15, z2); car.add(w); wheels.push(w);
    }
    car.userData.wheels = wheels;
    // The mule ahead, "dimly discerned in the gloom": a low body, neck, head and legs.
    const mule = new THREE.Group(); mule.name = 'mule';
    const hide = under('lake-tunnel-mule', { color: 0x5a4a3c }); confidence?.patch(hide);
    const body = solid(new THREE.BoxGeometry(0.42, 0.5, 1.15), hide); body.position.set(0, 1.0, 0); mule.add(body);
    const neck = solid(new THREE.BoxGeometry(0.22, 0.5, 0.26), hide); neck.position.set(0, 1.3, 0.62); neck.rotation.x = -0.6; mule.add(neck);
    const head = solid(new THREE.BoxGeometry(0.2, 0.22, 0.48), hide); head.position.set(0, 1.42, 0.86); head.rotation.x = 0.5; mule.add(head);
    for (const side of [-1, 1]) { const ear = solid(new THREE.BoxGeometry(0.05, 0.22, 0.06), hide); ear.position.set(side * 0.07, 1.62, 0.72); mule.add(ear); }
    const legs = [];
    for (const [x, z2] of [[-0.14, -0.45], [0.14, -0.45], [-0.14, 0.45], [0.14, 0.45]]) {
      const leg = solid(new THREE.BoxGeometry(0.09, 0.8, 0.09), hide); leg.geometry.translate(0, -0.4, 0); leg.position.set(x, 0.78, z2); mule.add(leg); legs.push(leg);
    }
    // A small mule, as the bore (5 ft 2 in) allows: scaled to stand under its crown.
    mule.scale.setScalar(0.74);
    mule.position.z = L / 2 + 1.3;
    mule.userData.legs = legs;
    car.add(mule);
    // The traces from the car to the collar.
    for (const side of [-1, 1]) {
      const tr = solid(new THREE.BoxGeometry(0.02, 0.02, 1.6), mats.ironIn); tr.position.set(side * 0.2, 0.7, L / 2 + 0.8); car.add(tr);
    }
    car.userData.mule = mule;
  }
  movers.add(car);
  for (const o of movers.children) o.traverse((m) => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = false; } });

  out.stats.drawCalls = meshes.length;
  out.stats.lamps = lampsAt.length;

  // ---------------------------------------------------------------- cards
  const raycaster = new THREE.Raycaster();
  out.pickAt = (ndc, camera) => {
    if (!camera) return null;
    raycaster.setFromCamera(ndc ?? new THREE.Vector2(0, 0), camera);
    raycaster.far = 600;
    const hits = raycaster.intersectObjects(meshes, false);
    const hit = hits[0];
    if (!hit) return null;
    const span = hit.object.userData.spans?.find((sp) => hit.faceIndex >= sp.from && hit.faceIndex < sp.to);
    if (!span?.id) return null;
    return { id: span.id, record: cards.get(span.id) ?? null, point: hit.point.clone(), distance: hit.distance };
  };
  out.figureFloor = (e, n) => walk.figureFloor(e, n);

  // ---------------------------------------------------------------- the cut through the streets
  // The field (terrain.setPassageGround) and the context city's street surfaces, which lie over
  // the approaches at the street's height: their fragments inside the cut are dropped.
  // The shafts' mouths too: the field over the shore shaft, and the water plane in both.
  for (const sh of walk.shafts) {
    const q = sh.r + 0.05, [e0, n0] = sh.at;
    out.cutPieces.push({ id: sh.id, pts: [[e0 - q, n0 - q], [e0 + q, n0 - q], [e0 + q, n0 + q], [e0 - q, n0 + q]], y: null });
  }
  // And the foot passage's stair wells, under their houses on the walk.
  for (const pass of walk.passages) for (const st of pass.stairs) {
    const fs = frameOf(st.at, [pass.r.f.ue, pass.r.f.un]), q = st.R + 0.1;
    out.cutPieces.push({ id: `stair:${st.end}`, pts: [fs.world(-q, -q), fs.world(q, -q), fs.world(q, q), fs.world(-q, q)], y: null });
  }
  out.cutPieces = out.cutPieces.map((p) => ({
    id: p.id, pts: p.pts,
    z: p.pts.map(([e, n], i) => (p.y ? p.y[i] - (terrain?.surfaceHeight?.(e, n) ?? doc.ground_y) : 0)),
  }));
  const quads = out.cutPieces.map((p) => p.pts.map(([e, n]) => [e, -n]));
  const quadU = { value: Array.from({ length: 16 }, () => new THREE.Vector4()) };
  quads.slice(0, 8).forEach((q, i) => { quadU.value[2 * i].set(q[0][0], q[0][1], q[1][0], q[1][1]); quadU.value[2 * i + 1].set(q[2][0], q[2][1], q[3][0], q[3][1]); });
  const cutN = { value: Math.min(8, quads.length) };
  const CUT_FRAG = /* glsl */`
  for (int i = 0; i < 8; i++) {
    if (float(i) >= uTunCutN) break;
    vec4 qab = uTunCut[2 * i]; vec4 qcd = uTunCut[2 * i + 1];
    vec2 p = vTunCutW.xz;
    float c1 = (qab.z - qab.x) * (p.y - qab.y) - (qab.w - qab.y) * (p.x - qab.x);
    float c2 = (qcd.x - qab.z) * (p.y - qab.w) - (qcd.y - qab.w) * (p.x - qab.z);
    float c3 = (qcd.z - qcd.x) * (p.y - qcd.y) - (qcd.w - qcd.y) * (p.x - qcd.x);
    float c4 = (qab.x - qcd.z) * (p.y - qcd.w) - (qab.y - qcd.w) * (p.x - qcd.z);
    if (vTunCutW.y < ${(street + 0.5).toFixed(2)} && ((c1 >= 0.0 && c2 >= 0.0 && c3 >= 0.0 && c4 >= 0.0) || (c1 <= 0.0 && c2 <= 0.0 && c3 <= 0.0 && c4 <= 0.0))) discard;
  }
`;
  const cutDone = new WeakSet();
  function cutMaterial(m) {
    if (!m || cutDone.has(m)) return false;
    cutDone.add(m);
    const prior = m.onBeforeCompile, priorKey = m.customProgramCacheKey;
    m.onBeforeCompile = function tunnelCut(shader, renderer) {
      if (typeof prior === 'function') prior.call(this, shader, renderer);
      shader.uniforms.uTunCut = quadU; shader.uniforms.uTunCutN = cutN;
      shader.vertexShader = 'varying vec3 vTunCutW;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  { vec4 tw = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    tw = instanceMatrix * tw;
  #endif
    vTunCutW = (modelMatrix * tw).xyz; }`);
      shader.fragmentShader = 'varying vec3 vTunCutW;\nuniform vec4 uTunCut[16];\nuniform float uTunCutN;\n'
        + shader.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${CUT_FRAG}`);
    };
    m.customProgramCacheKey = function key() {
      const k = typeof priorKey === 'function' ? priorKey.call(this) : '';
      return `${k}|tunnel-cut-1871`;
    };
    m.needsUpdate = true;
    return true;
  }
  /**
   * The water plane lies at the datum right through the approaches below it, the shafts and the
   * bores. It is one quad tens of kilometres across, too coarse to cut by its fragments' place
   * (the varying is metres out at a grazing look from just over it), so while the eye is down in
   * a cut, a shaft or a tunnel under the datum, where no water can be seen, it is not drawn.
   */
  let water = null, waterHidden = false;
  out.setWater = (mesh) => { water = mesh?.isMesh ? mesh : null; };
  /**
   * Seen from the street, the approaches' floors fall below the datum, and the water plane would
   * lie over them. A cap a metre over the datum (a metre, not a hair: at a grazing look from the
   * street a thin gap is lost in the depth buffer) over each approach and the shore shaft writes
   * depth only, after the town's opaque things (renderOrder 0) and before the water (terrain.js
   * gives it 1), so what is in the cut is kept and the water is not drawn over it. While the eye
   * is down in a cut, where the water is not drawn at all, it is put away so it hides nothing.
   */
  const capPos = [];
  for (const p of out.cutPieces) {
    if (!p.z.some((z, i) => z !== 0) && p.id !== 'shore' && !p.id.startsWith('stair:')) continue;
    const [a, b, c, d] = p.pts.map(([e, n]) => [e, 1, -n]);
    // Wound counter-clockwise seen from above: (b - a) x (c - a) points up.
    const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0;
    capPos.push(...(up ? [...a, ...b, ...c, ...a, ...c, ...d] : [...a, ...c, ...b, ...a, ...d, ...c]));
  }
  const capGeo = new THREE.BufferGeometry();
  capGeo.setAttribute('position', new THREE.Float32BufferAttribute(capPos, 3));
  const capMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, side: THREE.FrontSide });
  const cap = new THREE.Mesh(capGeo, capMat);
  cap.name = 'tunnels_1871_water_cap';
  cap.renderOrder = 0.5;
  cap.frustumCulled = false;
  cap.raycast = () => {};
  group.add(cap);
  function underDatum(camera) {
    if (!camera) return false;
    const e = camera.position.x, n = -camera.position.z;
    // T-4153: inside a cut, the covered way or the passage, never the bank over the covered way.
    if (camera.position.y < street - 0.2 && walk.insideAt(e, n, camera.position.y, EYE_M)) return true;
    if (camera.position.y > 0.35) return false;
    if (walk.shaftNear(e, n, walk.shafts[0].r + 0.5)) return true;
    const { s, x } = walk.lake.frame.local(e, n);
    return s > -5 && s < walk.lake.length + 5 && Math.abs(x) < 3;
  }
  /** T-4037: the covered way, the foot passage or the Lake Tunnel the listener ({ e, n, y }) is in,
   * as a place the town is heard in through its portals (sound-walls.js), else null. The river
   * tunnels open at both ends of the arch, out along their line; the Lake Tunnel only up its shafts. */
  out.soundPlace = ({ e, n, y } = {}) => {
    if (![e, n, y].every(Number.isFinite)) return null;
    const at = y < street - 0.2 && walk.insideAt(e, n, y, EYE_M) ? walk.riverAt(e, n) : null;
    if (at && !walk.isOpen(at.r, at.s)) {
      const f = at.r.f;
      return { kind: 'tunnel', id: at.r.t.id ?? 'river_tunnel', openings: [[at.r.p0, -1], [at.r.p1, 1]].map(([s0, k]) => {
        const [pe, pn] = f.world(s0, 0);
        return { e: pe, n: pn, ne: f.ue * k, nn: f.un * k, open: 1 };
      }) };
    }
    if (y < street - 1.5 && walk.passageAt(e, n) && walk.insideAt(e, n, y, EYE_M)) return { kind: 'tunnel', id: 'foot_passage', openings: [] };
    if (y > 0.35) return null;
    const { s, x } = walk.lake.frame.local(e, n);
    if (s > -5 && s < walk.lake.length + 5 && Math.abs(x) < 3) {
      return { kind: 'tunnel', id: 'lake_tunnel', openings: walk.shafts.map((sh) => ({ e: sh.at[0], n: sh.at[1], open: 1 })) };
    }
    return null;
  };
  /** Cut the street surfaces under `root` (the context city's group) out over the approaches. */
  out.cutStreets = (root) => {
    if (!root || !quads.length) return 0;
    let n = 0;
    const box = new THREE.Box3(), qb = new THREE.Box3();
    for (const q of quads) for (const [x, z2] of q) qb.expandByPoint(new THREE.Vector3(x, street, z2));
    qb.min.y = street - 6; qb.max.y = street + 0.5;
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      if (o.isInstancedMesh || box.intersectsBox(qb)) {
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (cutMaterial(m)) n++;
      }
    });
    out.stats.cutMaterials = (out.stats.cutMaterials ?? 0) + n;
    return n;
  };

  // ---------------------------------------------------------------- the shafts' cages and the ride, as things to work
  const sayLine = (text) => { try { say(text); } catch { /* the HUD's own */ } };
  const placeAt = (e, n, bearing, y = null) => {
    if (Number.isFinite(y)) walk.arriveAt(y);
    place?.({ e, n, bearing });
    walk.arriveAt(null);
  };
  const lakeBearing = lt.bearing_deg;
  // T-3553 (Kevin, 2026-12-11: "all of them should have a boarding and deboarding animation not just
  // flash jump"): the eye walks onto the cage, and into the earth car and out again, rather than
  // being put there (`walkTo`, main.js over board-way.js: nodes { e, n, floor, cap } walked in order,
  // `done` when there). Without it, or under reduced motion, they are put there at once as before.
  const stepping = { on: false };
  const walkThen = (nodes, bearing, done) => {
    stepping.on = true;
    const finish = () => { stepping.on = false; done(); };
    let started = false;
    try { started = !!walkTo?.(nodes, { endBearing: bearing, done: finish }); } catch { started = false; }
    if (!started && stepping.on) finish();
  };
  /** Beside the car in the bore, on the visitor's side of it, `s` along. */
  const besideCar = (s) => {
    const v = visitor?.(), f = walk.lake.frame;
    const side = v && f.local(v.e, v.n).x < 0 ? -1 : 1;
    const [e, n] = f.world(s, side * 0.55);
    return { e, n, floor: walk.lake.floor(s), cap: LAKE_EYE_M };
  };
  for (const sh of walk.shafts) {
    const isShore = sh.id === 'shore';
    const target = { y: null };
    const cageTo = (y) => ({ label: 'The cage comes', until: () => Math.abs(sh.cage.y - y) < 1e-3 && !sh.cage.moving,
      run: (t) => { if (t === 0) target.y = y; }, timeout: 90 });
    const board = (y) => ({ label: 'Into the cage', until: () => !stepping.on, timeout: 8, run: (t) => {
      if (t !== 0) return;
      const bearing = isShore ? lakeBearing : lakeBearing + 180;
      walkThen([{ e: sh.at[0], n: sh.at[1], floor: y }], bearing, () => { sh.cage.carrying = true; placeAt(sh.at[0], sh.at[1], bearing, y); });
    } });
    const descend = { id: 'shaft_down', label: isShore ? 'Go down the Lake Tunnel shaft' : 'Go down the crib’s shaft', to: 'bottom',
      steps: [cageTo(sh.top), board(sh.top), { ...cageTo(sh.bottom), label: 'Going down' },
        { label: 'At the foot', seconds: 0, run: () => { sh.cage.carrying = false; } }],
      said: isShore ? `At the foot of the shore shaft, ${Math.round((sh.top - sh.bottom) / 0.3048)} ft down. The tunnel runs two miles to the crib.`
        : 'At the foot of the crib’s shaft, under the lake.' };
    const ascend = { id: 'shaft_up', label: isShore ? 'Go up the shaft to the water works' : 'Go up to the crib', to: 'top',
      steps: [cageTo(sh.bottom), board(sh.bottom), { ...cageTo(sh.top), label: 'Going up' },
        { label: 'At the top', seconds: 0, run: () => { sh.cage.carrying = false; } }],
      said: isShore ? 'At the top of the shore shaft.' : 'On the crib, two miles out in the lake.' };
    const ride = { id: 'tunnel_ride', label: isShore ? 'Ride the tunnel railway to the crib' : 'Ride the tunnel railway back to shore', to: 'bottom',
      steps: [
        { label: 'Into the car', until: () => !stepping.on, timeout: 8, run: (t) => {
          if (t !== 0) return;
          const from = isShore ? 'shore' : 'crib', bearing = isShore ? lakeBearing : lakeBearing + 180;
          const s0 = walk.carS(from), [se, sn] = walk.lake.frame.world(s0, 0);
          // to the car's side in the bore, then down onto its seat
          walkThen([besideCar(s0), { e: se, n: sn, floor: walk.lake.floor(s0) + 0.2, cap: SEATED_EYE_M }], bearing, () => {
            walk.ride.car = s0;
            walk.startRide(from);
            const [e, n] = walk.ride.seat;
            place?.({ e, n, bearing });
            sayLine(isShore ? 'The mule leans into the collar; two miles to the crib.' : 'Back toward the shore, two miles.');
          });
        } },
        { label: 'Riding the tunnel railway', until: () => !walk.ride.active, timeout: 1200 },
        { label: 'Out of the car', until: () => !stepping.on, timeout: 8, run: (t) => {
          if (t !== 0) return;
          const p2 = walk.alight(), bearing = isShore ? lakeBearing + 180 : lakeBearing;
          // up off the seat beside the car, then along the walk to the shaft's foot
          walkThen([besideCar(walk.ride.car ?? walk.carS(isShore ? 'crib' : 'shore')), { e: p2.e, n: p2.n, floor: p2.y, cap: LAKE_EYE_M }], bearing,
            () => placeAt(p2.e, p2.n, bearing, p2.y));
        } },
      ],
      said: isShore ? 'At the crib’s end of the Lake Tunnel. The cage goes up to the crib.' : 'At the shore end of the Lake Tunnel.' };
    const thing = { id: `lake_tunnel_shaft:${sh.id}`, name: isShore ? 'Lake Tunnel shaft' : 'The crib’s shaft', kind: 'shaft',
      states: ['top', 'bottom'], state: 'top', at: sh.at, reach: sh.r + 1.6, actions: { top: [descend], bottom: [ride, ascend] } };
    sh.thing = thing; sh.target = target;
    out.things.push(thing);
  }

  // ---------------------------------------------------------------- the clock, the crowd, the frame
  // The gas works' catch minute on the fire map, and a little longer for the holders to go
  // (data/tunnels gas_lamps); the accounts' own hour where the map has none.
  let clockMinute = () => null, catchAt = () => null;
  const gasWorks = doc.gas_lamps?.gas_works ?? null;
  const gasOut = () => {
    const c = gasWorks ? catchAt(gasWorks.at[0], gasWorks.at[1]) : null;
    return Number.isFinite(c) ? c + (gasWorks.after_catch_min ?? 0) : fireMinute(doc.gas_lamps?.fallback_out);
  };
  out.setClock = ({ minute = null, catchAt: c = null } = {}) => {
    if (typeof minute === 'function') clockMinute = minute;
    if (typeof c === 'function') catchAt = c;
  };
  out.gasLit = () => {
    const m = clockMinute();
    if (m === null || m === undefined) return true;
    const g = gasOut();
    return !(Number.isFinite(g) && m >= g);
  };
  out.crowd = (v, within, wearers) => tunnelCrowd(walk, { minute: clockMinute(), v, within, wearers });

  const lampOn = new THREE.Color(0xffd9a0), lampOff = new THREE.Color(0x24211d);
  let t0 = 0;
  let twistIn = 0;
  out.update = (dt = 0, camera = null) => {
    t0 += dt;
    twistIn -= dt;
    if (twistIn <= 0) { twistIn = 1; twistNow(clockMinute(), (e, n) => catchAt(e, n)); }
    stepBrands(dt, camera);
    const lit = out.gasLit();
    lightU.uTunGas.value = lit ? 1 : 0;
    const day = Math.max(0, Math.min(1, Number(daylight()) || 0));
    lightU.uTunDay.value = day;
    glassMat.color.copy(lit ? lampOn : lampOff).multiplyScalar(lit ? (day > 0.5 ? 0.9 : 1.6) : 1);
    cribGlassMat.color.copy(lampOn).multiplyScalar(day > 0.5 ? 0.9 : 1.6);
    if (cribGlow) {
      const night = Math.max(0, Math.min(1, (0.55 - day) / 0.4));
      const d = camera ? Math.hypot(camera.position.x - cribLampAt[0], camera.position.y - cribLampAt[1], camera.position.z - cribLampAt[2]) : 1e4;
      const far = Math.max(0, Math.min(1, (d - 40) / 160));
      const k = night * far;
      cribGlow.visible = k > 0.01;
      if (cribGlow.visible) {
        const flick = 0.9 + 0.06 * Math.sin(t0 * 7.1) + 0.04 * Math.sin(t0 * 17.3 + 1.1);
        cribGlow.material.opacity = k * flick;
        const sz = 0.011 + 0.004 * Math.min(1, d / 3000);
        cribGlow.scale.set(sz, sz, 1);
      }
    }
    // The cages: each toward where it was asked to go.
    for (const sh of walk.shafts) {
      if (sh.target.y !== null) { if (walk.stepCage(sh, sh.target.y, dt)) sh.target.y = null; }
      const c = cages.get(sh.id);
      c.group.position.set(sh.at[0], sh.cage.y - 0.06, -sh.at[1]);
      const ropeLen = Math.max(0.1, sh.top + 6.4 - sh.cage.y - 2.3);
      c.rope.scale.y = ropeLen; c.rope.position.y = 2.3 + ropeLen / 2;
      // Which end of the shaft a visitor is at, so the key offers the way out of it.
      const v = visitor();
      if (v && !sh.thing.running) sh.thing.state = v.groundY !== undefined && v.groundY < sh.top - 3 ? 'bottom' : 'top';
    }
    // The ride and the car.
    if (walk.ride.active) walk.stepRide(dt);
    const s = walk.ride.car, y = walk.lake.floor(s);
    // its wheels roll the way it goes (forwards: it is turned to face its way)
    const rolled = car.userData.lastS == null ? 0 : Math.abs(s - car.userData.lastS);
    car.userData.lastS = s;
    if (rolled > 0 && rolled < 5) for (const w of car.userData.wheels) w.rotation.x = (w.rotation.x + rolled / 0.15) % (2 * Math.PI);
    const [e, n] = walk.lake.frame.world(s, 0);
    car.position.set(e, y + 0.05, -n);
    const dir = walk.ride.active ? walk.ride.dir : (walk.ride.at === 'shore' ? 1 : -1);
    const ang = Math.atan2(lt.u[0] * dir, lt.u[1] * dir);   // bearing of travel
    car.rotation.y = Math.PI - ang;
    const mule = car.userData.mule;
    const gait = walk.ride.active ? t0 * 9 : 0;
    mule.userData.legs.forEach((leg, i) => { leg.rotation.x = Math.sin(gait + (i % 2 ? Math.PI : 0) + (i > 1 ? 0.6 : 0)) * 0.45; });
    mule.position.y = walk.ride.active ? Math.abs(Math.sin(gait)) * 0.04 : 0;
    if (camera) cap.visible = !underDatum(camera);
    if (water) {
      const hide = underDatum(camera);
      if (hide && !waterHidden && water.visible) { water.visible = false; waterHidden = true; }
      else if (!hide && waterHidden) { water.visible = true; waterHidden = false; }
    }
    // Lamps, cages and car are only worth drawing near: underground nobody sees them from afar.
    if (camera) {
      const near = (p, r) => Math.hypot(camera.position.x - p[0], camera.position.z + p[1]) < r;
      car.visible = near([e, n], 400);
      for (const sh of walk.shafts) cages.get(sh.id).group.visible = near(sh.at, 300);
    }
  };

  out.dispose = () => {
    for (const m of meshes) m.geometry.dispose();
    for (const g of moverGeo) g.dispose();
    for (const m of Object.values(mats)) m.dispose();
    cribGlow?.material.dispose();
    brandGeo.dispose(); brandMat.dispose();
    timberIn.dispose();
    capGeo.dispose(); capMat.dispose();
    for (const t of textures) t.dispose();
  };
  return out;
}

/** A card's record, in the inspect panel's sidecar shape, from a generated tunnel or the crib. */
function cardRecord(rec, at, doc) {
  const card = rec.card ?? {};
  const ids = (card.sources ?? []).map((s) => s.id);
  const attributes = {};
  for (const row of card.rows ?? []) {
    attributes[row.key] = { value: row.value, confidence: row.grade ?? 'documented', sources: row.grade === 'reconstructed' ? [] : ids,
      note: row.grade === 'reconstructed' ? `Reconstructed: see ${doc.liberty}.` : '' };
  }
  const located = (card.sources ?? []).map((s) => `${s.id}: ${s.locator}`).join(' · ');
  return {
    id: rec.id,
    sidecar: {
      name: rec.name ?? rec.id,
      phase: null,
      placement: {
        local_e: at[0], local_n: at[1],
        symbolic_location: (card.notes ?? [])[0] ?? '',
        position_confidence: 'documented', position_sources: ids,
        position_note: (card.notes ?? []).slice(1).join(' '),
        vertical_anchor: 'street',
      },
      attributes,
      citations: [],
      research_note: `Laid by tools/build_tunnels_1871.py from data/tunnels/research.json on the 1870 plan. ${located}`
        + (card.picture ? ` Drawn after ${card.picture.id}, ${card.picture.locator}.` : '')
        + ` What is reconstructed is listed in ${doc.liberty}.`,
    },
  };
}
