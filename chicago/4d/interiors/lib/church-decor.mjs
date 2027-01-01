// T-4092. The two churches' fittings, drawn into their rooms' own batches. Coordinates are
// church-1871.mjs's.
//
// Second Presbyterian: Andreas (vol. 1) gives galleries along the sides, the choir and organ
// gallery facing the pulpit, and a clock; the galleries' panelled fronts, their iron columns, the
// organ's case either side of the great window and the pulpit's platform are reconstructed in the
// manner of the period. St. Michael's: the National Register nomination gives the nave's columns
// and the ribs of its vaulting and the choir and organ loft over the entrance; its 1871 altars,
// rail, pulpit and font are not known and are drawn in the manner of a German Catholic church of
// the 1860s, without figures (L-1871-church-naves-interiors-4092). Their mouldings (plinths,
// cornices, arched panels, buttresses and pinnacles) and the communion table are
// L-1871-churches-interiors.
import { painter } from './works-decor.mjs';
import { FINISH, finishOfPaint } from './finish.mjs';

const CREAM = [238, 230, 212], WALNUT = [104, 70, 46], OAK = [128, 92, 60], GILT = [206, 168, 92];
const STONE = [224, 216, 198], RIB = [192, 178, 152], MARBLE = [244, 240, 230], SHADE = [74, 56, 46];
const HEMP = [172, 152, 112], SALLY = [150, 40, 36], GLASS = [252, 248, 236];
// the mouldings' lights and the sunk panels' darks, so that a profile reads across the church
const WALNUT_LT = [214, 152, 104], WALNUT_DK = [50, 34, 26], OAK_LT = [226, 170, 116], OAK_DK = [70, 48, 34];
const VEIN = [206, 198, 184], NICHE = [96, 74, 62];

// T-4895. These details share the plaster batch. Give the gilded
// mouldings and gas fittings the same metal response as the brass kit.
function churchFinish(cls, tint) {
  if (tint === GILT) return FINISH.metal;
  return finishOfPaint(cls, tint);
}

export function drawChurchDecor(B, plan, room, tags) {
  const ch = plan.church;
  if (!ch) return;
  const y = plan.levels[room.level].floor_m;
  const top = y + room.ceiling.height_m;
  const D = () => painter(B, room, tags, { timber: true, finish: churchFinish });
  // T-4599: the fittings a drawn piece stands in for on this visit (door.mjs prepareEntry)
  const off = new Set(ch.drawing ?? []);
  if (room.kind === 'church_gallery' && ch.galleries) galleryFront(D(), ch, room, plan.levels[ch.galleries.level].floor_m);
  if (ch.galleries && room.kind === 'church_nave' && room.id.startsWith('under_')) galleryColumns(D(), ch, room, y, plan.levels[ch.galleries.level].floor_m);
  if (ch.kind === 'presbyterian') {
    if (room.id === 'gallery_west' && ch.organ) organCase(D(), ch.organ.x, ch.organ.z, ch.organ.w, ch.organ.gap, y, Math.min(top - 0.25, y + 6.2), -22.2 + 0.18, !off.has('organ_towers'));
    if (room.id === 'church' && ch.platform) {
      const P = D();
      platform(P, ch.platform, y);
      pulpitBack(P, ch.platform, y);
      if (ch.table) communionTable(P, ch.table, y);
    }
  }
  if (ch.kind === 'catholic') {
    if (room.id === 'nave') {
      const P = D(), ys = rooms(plan, 'west_aisle');
      const spring = y + ys.ceiling.height_m - 1.0;
      for (const [x, z] of ch.columns) column(P, x, z, y, spring);
      vaultRibs(P, room, ch.columns, spring, top);
      loftFront(P, room, ch.loft, y);
      if (ch.pulpit) pulpit(P, ch.pulpit, y, !off.has('pulpit'));
    }
    if (room.id === 'west_aisle' || room.id === 'east_aisle') aisleRibs(D(), room, ch.columns, top);
    if (room.id === 'sanctuary') {
      const P = D();
      highAltar(P, ch.altar, room, y, !off.has('high_altar'));
      altarRail(P, ch.rail, y, !off.has('altar_rail'));
    }
    for (const [k, at] of (ch.sideAltars || []).entries()) if (room.id === (k ? 'east_aisle' : 'west_aisle')) sideAltar(D(), at, room, y, !off.has('side_altars'));
    if (room.id === 'vestibule' && ch.font && !off.has('font')) font(D(), ch.font, y);
  }
  // the windows' coloured glass: Andreas gives the Second Presbyterian stained glass; St. Michael's
  // is drawn glazed the same way (reconstructed)
  const wins = plan.portals.filter((o) => o.kind === 'window' && o.rooms.includes(room.id) && o.rooms.includes('outside'));
  if (wins.length) { const P = D(); for (const o of wins) stainedGlass(P, o, room, y, ch.kind); }
  if (room.id === 'tower_base' && ch.bells) bellRopes(D(), ch.bells, y, top);
  if (room.id === (ch.kind === 'catholic' ? 'nave' : 'church')) chandeliers(D(), plan.lamps.filter((l) => l.room === room.id && l.id.startsWith('chandelier_')), top);
}

const rooms = (plan, id) => plan.rooms.find((r) => r.id === id);

/** A panel with an arched head on a face looking along -z (nz -1) or +z: square from y0 to its
 *  springing ys, then a pointed (two-centred) or a round head up to ya. */
function archFace(D, cls, tint, xa, xb, y0, ys, ya, z, pointed, nz = -1) {
  const m = (xa + xb) / 2, hw = (xb - xa) / 2, K = 4, pts = [[xa, y0, z], [xb, y0, z], [xb, ys, z]];
  for (let k = 1; k < 2 * K; k++) {
    let dx, dy;
    if (pointed) {
      const side = k <= K ? 1 : -1, a = (k <= K ? k / K : (2 * K - k) / K) * Math.PI / 3;
      dx = side * (2 * hw * Math.cos(a) - hw); dy = Math.sin(a) / Math.sin(Math.PI / 3);
    } else { dx = hw * Math.cos(k * Math.PI / (2 * K)); dy = Math.sin(k * Math.PI / (2 * K)); }
    pts.push([m + dx, ys + (ya - ys) * dy, z]);
  }
  pts.push([xa, ys, z]);
  // The grain of tall carved panels runs up through their arched heads.
  const grain = cls === 'grained_wood' && ya - y0 > xb - xa ? pts.map(([x, y]) => [y, x]) : null;
  D.face(cls, tint, pts, [0, 0, nz], null, grain);
}

/** A four-sided cap (a pinnacle's, a newel's) of half-width hw from y0 to its point at y1. */
function cap(D, cls, tint, x, z, hw, y0, y1) {
  const c = [[x - hw, y0, z - hw], [x + hw, y0, z - hw], [x + hw, y0, z + hw], [x - hw, y0, z + hw]];
  const out = [[0, 0.4, -1], [1, 0.4, 0], [0, 0.4, 1], [-1, 0.4, 0]];
  for (let i = 0; i < 4; i++) D.face(cls, tint, [c[i], c[(i + 1) % 4], [x, y1, z]], out[i]);
}

/** A plain cross of two bars (no figure), facing along z. */
function cross(D, tint, x, y0, y1, z, w = 0.06) {
  const arm = (y1 - y0) * 0.3;
  D.bar('lime_plaster', tint, [x, y0, z], [x, y1, z], w);
  D.bar('lime_plaster', tint, [x - arm, y0 + (y1 - y0) * 0.68, z], [x + arm, y0 + (y1 - y0) * 0.68, z], w);
}

/** A band of a turned or corbelled profile about a vertical axis: radius r0 at y0 to r1 at y1. */
function band(D, cls, tint, [x, z], r0, r1, y0, y1, n = 8) {
  for (let i = 0; i < n; i++) {
    const t0 = 2 * Math.PI * i / n, t1 = 2 * Math.PI * (i + 1) / n, tm = (t0 + t1) / 2;
    const P = (t, r, h) => [x + r * Math.cos(t), h, z + r * Math.sin(t)];
    D.face(cls, tint, [P(t0, r0, y0), P(t1, r0, y0), P(t1, r1, y1), P(t0, r1, y1)], [Math.cos(tm), (r0 - r1) / Math.max(0.01, y1 - y0), Math.sin(tm)]);
  }
}
const bounds = (poly) => {
  const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
};

/** A gallery's front along its open edge: a deep fascia under the floor, panels, a walnut rail. */
function galleryFront(D, ch, room, gy) {
  for (const [a, b] of ch.galleries.front) {
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (!onEdge(mid, room.polygon)) continue;
    const alongX = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]);
    // the side toward the body of the church
    const s = alongX ? -Math.sign(mid[1]) : -Math.sign(mid[0]);
    const lo = Math.min(alongX ? a[0] : a[1], alongX ? b[0] : b[1]), hi = Math.max(alongX ? a[0] : a[1], alongX ? b[0] : b[1]);
    const c = alongX ? mid[1] : mid[0];
    const slab = (u0, u1, y0, y1, d0, d1, cls, tint) => {
      const p0 = c + s * d0, p1 = c + s * d1;
      if (alongX) D.box(cls, tint, u0, y0, Math.min(p0, p1), u1, y1, Math.max(p0, p1), true);
      else D.box(cls, tint, Math.min(p0, p1), y0, u0, Math.max(p0, p1), y1, u1, true);
    };
    slab(lo, hi, gy - 0.55, gy + 0.95, -0.02, 0.1, 'lime_plaster', CREAM);              // the front itself
    slab(lo, hi, gy - 0.62, gy - 0.5, -0.02, 0.16, 'grained_wood', WALNUT);             // the fascia's moulding
    slab(lo, hi, gy + 0.95, gy + 1.03, -0.12, 0.16, 'grained_wood', WALNUT);            // the rail
    const n = Math.max(1, Math.round((hi - lo) / 1.25)), w = (hi - lo) / n;
    for (let i = 0; i < n; i++) {
      const u = lo + i * w;
      slab(u + 0.12, u + w - 0.12, gy + 0.12, gy + 0.8, 0.1, 0.13, 'lime_plaster', [226, 214, 190]);   // the raised panel
      slab(u - 0.04, u + 0.04, gy - 0.5, gy + 0.95, 0.1, 0.15, 'lime_plaster', CREAM);                 // the stile between panels
    }
  }
}

/** The iron columns under the galleries' fronts, one at each end and between every bay. */
function galleryColumns(D, ch, room, y, gy) {
  const seen = new Set();
  for (const [f, [a, b]] of ch.galleries.front.entries()) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / (ch.galleries.bay_m?.[f] ?? 4.2)));
    for (let k = 0; k <= n; k++) {
      const p = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n];
      const key = p.map((v) => v.toFixed(2)).join(',');
      if (seen.has(key) || !onEdge(p, room.polygon)) continue;
      seen.add(key);
      D.box('lime_plaster', CREAM, p[0] - 0.2, y, p[1] - 0.2, p[0] + 0.2, y + 0.28, p[1] + 0.2);
      D.cyl('lime_plaster', CREAM, 'y', p, 0.13, y + 0.28, gy - 0.85, 12, false);
      D.cyl('lime_plaster', GILT, 'y', p, 0.16, gy - 0.85, gy - 0.78, 12, true);
      D.box('lime_plaster', CREAM, p[0] - 0.22, gy - 0.78, p[1] - 0.22, p[0] + 0.22, gy - 0.6, p[1] + 0.22, true);
    }
  }
}

/** The organ: two cased towers of pipes either side of the great window, a low case between. */
function organCase(D, cx, cz, w, gap, y, top, back, towers = true) {
  const front = cz + 0.55;
  for (const sgn of towers ? [-1, 1] : []) {
    const x0 = cx + sgn * gap / 2, x1 = x0 + sgn * w, a = Math.min(x0, x1), b = Math.max(x0, x1);
    D.box('grained_wood', WALNUT, a, y, back, b, y + 2.2, front, false);                 // the case's base
    D.box('grained_wood', WALNUT, a, y + 2.2, back, a + 0.14, top, front);               // its stiles
    D.box('grained_wood', WALNUT, b - 0.14, y + 2.2, back, b, top, front);
    D.box('grained_wood', WALNUT, a - 0.08, top, back, b + 0.08, top + 0.28, front + 0.08, true);   // the cornice
    D.box('grained_wood', SHADE, a + 0.14, y + 2.2, back, b - 0.14, top, front - 0.12);  // the dark within
    // the front pipes, gilt, longest in the middle of the flat
    const m = 9;
    for (let i = 0; i < m; i++) {
      const x = a + 0.24 + (b - a - 0.48) * i / (m - 1), t = 1 - Math.abs(i - (m - 1) / 2) / ((m - 1) / 2);
      const foot = y + 2.35 + 0.5 * (1 - t), mouth = foot + 0.35;
      D.cyl('lime_plaster', GILT, 'y', [x, front - 0.06], 0.07, foot, top - 0.15 - 0.9 * (1 - t), 10, true);
      D.box('lime_plaster', SHADE, x - 0.03, mouth, front - 0.0, x + 0.03, mouth + 0.08, front + 0.02);
    }
  }
  // the console between, under the window
  D.box('grained_wood', WALNUT, cx - gap / 2, y, back, cx + gap / 2, y + 1.15, front - 0.3, false);
}

/** The pulpit's platform at the east end: a plinth, a front of pointed panels between stiles, a
 *  moulded nosing, steps at each end and a newel at each front corner. */
function platform(D, p, y) {
  D.box('grained_wood', WALNUT, p.x0, y, p.z0, p.x1, y + p.h, p.z1, false);
  D.box('grained_wood', WALNUT_DK, p.x0 - 0.03, y, p.z0 - 0.04, p.x1 + 0.03, y + 0.12, p.z0);                 // the plinth
  D.box('grained_wood', WALNUT_LT, p.x0 - 0.03, y + 0.12, p.z0 - 0.025, p.x1 + 0.03, y + 0.15, p.z0);         // its bead
  const n = 6, w = (p.x1 - p.x0) / n;
  for (let i = 0; i < n; i++) {
    archFace(D, 'grained_wood', WALNUT_DK, p.x0 + i * w + 0.1, p.x0 + (i + 1) * w - 0.1, y + 0.2, y + p.h - 0.3, y + p.h - 0.12, p.z0 - 0.006, true);
    if (i) D.box('grained_wood', WALNUT_LT, p.x0 + i * w - 0.025, y + 0.15, p.z0 - 0.02, p.x0 + i * w + 0.025, y + p.h - 0.07, p.z0);   // a stile
  }
  D.box('grained_wood', WALNUT_LT, p.x0 - 0.03, y + p.h - 0.07, p.z0 - 0.03, p.x1 + 0.03, y + p.h - 0.02, p.z0, true);                // the bed mould
  D.box('grained_wood', WALNUT_LT, p.x0 - 0.06, y + p.h - 0.02, p.z0 - 0.07, p.x1 + 0.06, y + p.h + 0.04, p.z1, true);                // the nosing
  for (const sgn of [-1, 1]) {
    const x = sgn < 0 ? p.x0 : p.x1;
    for (let k = 1; k <= 3; k++) {
      const d = 0.3 * (4 - k), a = Math.min(x, x + sgn * d), b = Math.max(x, x + sgn * d), top = y + p.h * k / 4;
      D.box('grained_wood', WALNUT, a, y, p.z0 + 0.2, b, top, p.z0 + 1.3, false);
      D.box('grained_wood', WALNUT_LT, a - 0.02, top - 0.035, p.z0 + 0.17, b + 0.02, top, p.z0 + 1.3, true);                           // the tread's nosing
    }
    // the newel at the platform's corner: a chamfered post, a moulded head and a pointed cap
    const nx = x + sgn * 0.02, nz = p.z0 - 0.02, t = y + p.h + 0.95;
    D.box('grained_wood', WALNUT, nx - 0.07, y, nz - 0.07, nx + 0.07, t, nz + 0.07, false);
    D.box('grained_wood', WALNUT_LT, nx - 0.1, t, nz - 0.1, nx + 0.1, t + 0.05, nz + 0.1, true);
    D.box('grained_wood', WALNUT_LT, nx - 0.09, y + p.h + 0.02, nz - 0.09, nx + 0.09, y + p.h + 0.08, nz + 0.09, true);
    cap(D, 'grained_wood', WALNUT, nx, nz, 0.08, t + 0.05, t + 0.24);
  }
}

/** The communion table before the platform: a moulded top on an arcaded apron and four chamfered
 *  legs joined by a stretcher. */
function communionTable(D, t, y) {
  const x0 = t.x - t.w / 2, x1 = t.x + t.w / 2, z0 = t.z - t.d / 2, z1 = t.z + t.d / 2, top = y + t.h;
  D.box('grained_wood', WALNUT_LT, x0 - 0.05, top - 0.045, z0 - 0.05, x1 + 0.05, top, z1 + 0.05, true);       // the top
  D.box('grained_wood', WALNUT, x0 - 0.02, top - 0.075, z0 - 0.02, x1 + 0.02, top - 0.045, z1 + 0.02, true);  // its bed mould
  D.box('grained_wood', WALNUT, x0 + 0.04, top - 0.25, z0 + 0.04, x1 - 0.04, top - 0.075, z1 - 0.04, true);   // the apron
  const n = 7, w = (t.w - 0.24) / n;
  for (const [z, nz] of [[z0 + 0.034, -1], [z1 - 0.034, 1]]) for (let i = 0; i < n; i++)
    archFace(D, 'grained_wood', WALNUT_DK, x0 + 0.12 + i * w + 0.03, x0 + 0.12 + (i + 1) * w - 0.03, top - 0.25, top - 0.17, top - 0.095, z, true, nz);
  for (const lx of [x0 + 0.09, x1 - 0.09]) {
    for (const lz of [z0 + 0.09, z1 - 0.09]) {
      D.box('grained_wood', WALNUT, lx - 0.045, y + 0.1, lz - 0.045, lx + 0.045, top - 0.075, lz + 0.045, false);
      D.box('grained_wood', WALNUT_LT, lx - 0.06, y, lz - 0.06, lx + 0.06, y + 0.1, lz + 0.06, false);        // the foot
      D.box('grained_wood', WALNUT_LT, lx - 0.06, top - 0.31, lz - 0.06, lx + 0.06, top - 0.25, lz + 0.06, true);   // the leg's capital
    }
    D.box('grained_wood', WALNUT, lx - 0.03, y + 0.16, z0 + 0.09, lx + 0.03, y + 0.22, z1 - 0.09, true);       // the end rails
  }
  D.box('grained_wood', WALNUT, x0 + 0.09, y + 0.16, t.z - 0.03, x1 - 0.09, y + 0.22, t.z + 0.03, true);       // the stretcher
}

/** A clustered column of the nave's arcade: a core, four shafts, a foliated capital. */
function column(D, x, z, y, spring) {
  D.box('lime_plaster', STONE, x - 0.58, y, z - 0.58, x + 0.58, y + 0.4, z + 0.58);
  D.cyl('lime_plaster', STONE, 'y', [x, z], 0.4, y + 0.4, spring - 0.45, 14, false);
  for (const [dx, dz] of [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) D.cyl('lime_plaster', STONE, 'y', [x + dx, z + dz], 0.12, y + 0.4, spring - 0.45, 8, false);
  const n = 14;
  for (let i = 0; i < n; i++) {
    const t0 = 2 * Math.PI * i / n, t1 = 2 * Math.PI * (i + 1) / n, tm = (t0 + t1) / 2;
    const P = (t, r, h) => [x + r * Math.cos(t), h, z + r * Math.sin(t)];
    // the bell's own normal at each corner (out and down by its flare), so the capital shades round
    const bell = (t) => { const l = Math.hypot(0.33, 0.16); return [0.33 * Math.cos(t) / l, -0.16 / l, 0.33 * Math.sin(t) / l]; };
    D.face('lime_plaster', GILT, [P(t0, 0.5, spring - 0.45), P(t1, 0.5, spring - 0.45), P(t1, 0.66, spring - 0.12), P(t0, 0.66, spring - 0.12)], [Math.cos(tm), -0.4, Math.sin(tm)],
      [bell(t0), bell(t1), bell(t1), bell(t0)]);
  }
  D.box('lime_plaster', STONE, x - 0.68, spring - 0.12, z - 0.68, x + 0.68, spring, z + 0.68, true);
}

/** The nave's vault: a pointed barrel sprung from shafts on the columns' capitals, with transverse
 *  and diagonal ribs lying on it, a ridge rib and a boss where the diagonals cross. */
function vaultRibs(D, room, columns, spring, top) {
  const b = bounds(room.polygon), xi = b.x1 - 0.2, yc = top - 0.08, ys = yc - 3.8, K = 10;
  const zs = [...new Set(columns.map(([, z]) => z))].sort((p, q) => p - q);
  const lines = [b.z0 + 0.2, ...zs, b.z1 - 0.2];
  // the profile across the nave: from (-xi, ys) up to the crown and down to (xi, ys)
  const prof = [];
  for (let k = 0; k <= 2 * K; k++) {
    const t = k / K, u = t <= 1 ? t : 2 - t;                     // 0 at a spring, 1 at the crown
    prof.push([-xi + xi * t, ys + (yc - ys) * Math.pow(Math.sin(u * Math.PI / 2), 0.75)]);
  }
  for (const z of zs) for (const s of [-1, 1]) D.cyl('lime_plaster', STONE, 'y', [s * (xi - 0.06), z], 0.12, spring, ys, 8, false);
  // the web between the ribs, shaded as the one curve it is: each line of the profile takes the
  // normal of the vault there (it was ten flat slopes a side until 2026-12-24)
  const nor = prof.map((p, k) => {
    const [x0, y0] = prof[Math.max(0, k - 1)], [x1, y1] = prof[Math.min(prof.length - 1, k + 1)], l = Math.hypot(x1 - x0, y1 - y0);
    return [(y1 - y0) / l, (x0 - x1) / l, 0];
  });
  for (let i = 0; i + 1 < lines.length; i++) for (let k = 0; k < prof.length - 1; k++) {
    const [x0, y0] = prof[k], [x1, y1] = prof[k + 1], dx = x1 - x0, dy = y1 - y0;
    D.face('lime_plaster', [240, 236, 226], [[x0, y0, lines[i]], [x1, y1, lines[i]], [x1, y1, lines[i + 1]], [x0, y0, lines[i + 1]]],
      [-Math.sign(x0 + x1) * Math.abs(dy), -Math.abs(dx), 0], [nor[k], nor[k + 1], nor[k + 1], nor[k]]);
  }
  const rib = (pts, w) => D.bend('lime_plaster', RIB, pts, w);
  for (const z of zs) rib(prof.map(([x, y]) => [x, y - 0.08, z]), 0.24);
  for (let i = 0; i + 1 < lines.length; i++) {
    const za = lines[i], zb = lines[i + 1], zm = (za + zb) / 2;
    for (const flip of [false, true]) {
      rib(prof.map(([x, y], k) => {
        const t = k / (prof.length - 1), z = flip ? zb + (za - zb) * t : za + (zb - za) * t;
        return [x, y - 0.07, z];
      }), 0.17);
    }
    D.cyl('lime_plaster', GILT, 'y', [0, zm], 0.24, yc - 0.3, yc - 0.06, 10, true);      // the boss
  }
  rib([[0, yc - 0.07, b.z0 + 0.2], [0, yc - 0.07, b.z1 - 0.2]], 0.14);
}

/** The aisles' ceilings: a transverse rib over each column, diagonals between. */
function aisleRibs(D, room, columns, top) {
  const b = bounds(room.polygon), yc = top - 0.07;
  const x0 = b.x0 + 0.2, x1 = b.x1 - 0.2;
  const zs = [b.z0 + 0.2, ...[...new Set(columns.map(([, z]) => z))].sort((p, q) => p - q), b.z1 - 0.2];
  for (const z of zs.slice(1, -1)) D.bar('lime_plaster', RIB, [x0, yc, z], [x1, yc, z], 0.18);
  for (let i = 0; i + 1 < zs.length; i++) {
    D.bar('lime_plaster', RIB, [x0, yc, zs[i]], [x1, yc, zs[i + 1]], 0.13);
    D.bar('lime_plaster', RIB, [x1, yc, zs[i]], [x0, yc, zs[i + 1]], 0.13);
  }
}

/** The choir and organ loft over the entrance, seen from the nave: its front on brackets over the
 *  vestibule's arches, the organ's case rising behind. */
function loftFront(D, room, loft, y) {
  if (!loft) return;
  const b = bounds(room.polygon), z = b.z0, ly = y + loft.y, x0 = b.x0 + 0.17, x1 = b.x1 - 0.17;
  D.box('grained_wood', OAK, x0, ly - 0.3, z, x1, ly, z + 0.95, true);                   // the loft's projecting floor
  D.box('grained_wood', OAK, x0, ly, z + 0.85, x1, ly + 1.05, z + 0.95, true);           // its front
  D.box('grained_wood', WALNUT, x0, ly + 1.05, z + 0.8, x1, ly + 1.12, z + 1.0, true);  // the rail
  const n = Math.max(1, Math.round((x1 - x0) / 1.1)), w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    D.box('grained_wood', WALNUT, x0 + i * w + 0.1, ly + 0.15, z + 0.95, x0 + (i + 1) * w - 0.1, ly + 0.9, z + 0.98);
    D.box('grained_wood', WALNUT, x0 + i * w + 0.3, ly - 0.75, z, x0 + i * w + 0.45, ly - 0.3, z + 0.7);   // a bracket
  }
  // the organ: three towers of gilt pipes in a Gothic case, its middle tower tallest
  const cx = 0, ow = Math.min(loft.organ?.w ?? 5, x1 - x0 - 1), back = z + 0.02, front = z + 0.6, base = ly + 1.12;
  const towers = [[-ow / 2, -ow / 6, 3.2], [-ow / 6, ow / 6, 4.4], [ow / 6, ow / 2, 3.2]];
  for (const [a0, a1, h] of towers) {
    const a = cx + a0, bb = cx + a1, t = base + h;
    D.box('grained_wood', WALNUT, a, base, back, a + 0.12, t, front);
    D.box('grained_wood', WALNUT, bb - 0.12, base, back, bb, t, front);
    D.box('grained_wood', SHADE, a + 0.12, base, back, bb - 0.12, t, front - 0.12);
    // a gable over the tower, pinnacles at its sides
    D.face('grained_wood', WALNUT, [[a, t, front], [bb, t, front], [(a + bb) / 2, t + 0.9, front]], [0, 0, 1]);
    for (const px of [a + 0.06, bb - 0.06]) D.bar('grained_wood', WALNUT, [px, t, front - 0.06], [px, t + 1.1, front - 0.06], 0.1);
    const m = 7;
    for (let i = 0; i < m; i++) {
      const x = a + 0.22 + (bb - a - 0.44) * i / (m - 1), u = 1 - Math.abs(i - (m - 1) / 2) / ((m - 1) / 2);
      D.cyl('lime_plaster', GILT, 'y', [x, front - 0.06], 0.065, base + 0.3 + 0.4 * (1 - u), t - 0.1 - 0.6 * (1 - u), 10, true);
    }
  }
}

/** The pulpit at the nave's head, on the west side of the sanctuary's arch: an eight-sided tub corbelled out
 *  from its stem, a sunk panel to each side between moulded rails, a back board up to the sounding
 *  board with its roof and plain cross, and a stair with a rail coming up from the aisle. */
function pulpit(D, [x, z], y, tub = true) {
  const c = [x, z];
  if (tub) {   // T-4599: a drawn tub on its stem stands here instead; the board, the sounding board and the stair stay
    D.cyl('grained_wood', OAK_DK, 'y', c, 0.34, y, y + 0.1, 8, true);                      // the base
    band(D, 'grained_wood', OAK, c, 0.3, 0.2, y + 0.1, y + 0.22);
    D.cyl('grained_wood', OAK, 'y', c, 0.2, y + 0.22, y + 0.95, 8, false);                 // the stem
    band(D, 'grained_wood', OAK_LT, c, 0.2, 0.42, y + 0.95, y + 1.1);                      // the corbelling, in two swells
    band(D, 'grained_wood', OAK, c, 0.42, 0.66, y + 1.1, y + 1.3);
    D.cyl('grained_wood', OAK_LT, 'y', c, 0.7, y + 1.3, y + 1.38, 8, true);                // the tub's base rail
    D.cyl('grained_wood', OAK, 'y', c, 0.64, y + 1.38, y + 2.3, 8, false);                 // the tub
    D.cyl('grained_wood', OAK_LT, 'y', c, 0.7, y + 2.3, y + 2.4, 8, true);                 // its top rail
    for (let i = 0; i < 8; i++) {                                                          // a sunk panel to each side
      const t0 = 2 * Math.PI * i / 8, t1 = 2 * Math.PI * (i + 1) / 8, tm = (t0 + t1) / 2, r = 0.64;
      const a = [x + r * Math.cos(t0), z + r * Math.sin(t0)], b = [x + r * Math.cos(t1), z + r * Math.sin(t1)];
      const P = (u, h) => [a[0] + (b[0] - a[0]) * u + 0.006 * Math.cos(tm), h, a[1] + (b[1] - a[1]) * u + 0.006 * Math.sin(tm)];
      D.face('grained_wood', OAK_DK, [P(0.16, y + 1.48), P(0.84, y + 1.48), P(0.84, y + 2.2), P(0.16, y + 2.2)], [Math.cos(tm), 0, Math.sin(tm)]);
    }
  }
  // the back board behind the preacher, and the sounding board with its valance, roof and cross
  D.box('grained_wood', OAK, x - 0.3, y + 2.4, z + 0.66, x + 0.3, y + 4.3, z + 0.73, false);
  D.box('grained_wood', OAK_DK, x - 0.2, y + 2.6, z + 0.654, x + 0.2, y + 4.1, z + 0.66);
  D.cyl('grained_wood', OAK_DK, 'y', c, 0.8, y + 4.2, y + 4.3, 8, true);                 // the valance
  D.cyl('grained_wood', OAK_LT, 'y', c, 0.95, y + 4.3, y + 4.38, 8, true);
  D.cyl('grained_wood', OAK, 'y', c, 0.88, y + 4.38, y + 4.5, 8, true);
  band(D, 'grained_wood', OAK, c, 0.88, 0.12, y + 4.5, y + 4.85);                        // the roof
  D.cyl('lime_plaster', GILT, 'y', c, 0.09, y + 4.85, y + 4.97, 8, true);
  cross(D, GILT, x, y + 4.97, y + 5.4, z, 0.05);
  // the stair from the aisle: six steps and a rail on turned posts toward the nave
  const step = (k) => x - 0.6 - (5 - k) * 0.26;                                           // a step's edge nearer the tub
  for (let k = 0; k < 6; k++) {
    const top = y + (k + 1) * 0.215;
    D.box('grained_wood', OAK, step(k) - 0.26, y, z - 0.35, step(k), top, z + 0.35, false);
    D.box('grained_wood', OAK_LT, step(k) - 0.28, top - 0.03, z - 0.37, step(k), top, z + 0.37, true);
  }
  const foot = [step(0) - 0.13, y + 0.215 + 0.85, z - 0.33], head = [step(5) - 0.06, y + 1.29 + 0.95, z - 0.33];
  D.bar('grained_wood', OAK_LT, foot, head, 0.06);
  for (const u of [0, 0.5, 1]) {
    const q = foot.map((v, k) => v + (head[k] - v) * u);
    D.cyl('grained_wood', OAK, 'y', [q[0], q[2]], 0.03, q[1] - 0.86, q[1], 6, false);
  }
}

/** The high altar on its three steps: a mensa on a plinth, its front an arcade of round arches
 *  between colonnettes, two gradines, a gabled tabernacle with a plain cross, and a retable. */
function highAltar(D, a, room, y, blocks = true) {
  const b = bounds(room.polygon), wall = b.z1 - 0.18, z0 = a.z - 1.5;
  for (let k = 0; k < a.steps; k++) {
    D.box('lime_plaster', MARBLE, -3.0, y + k * 0.18, z0 + k * 0.3, 3.0, y + (k + 1) * 0.18, wall, false);
    D.box('lime_plaster', VEIN, -3.02, y + (k + 1) * 0.18 - 0.04, z0 + k * 0.3 - 0.025, 3.02, y + (k + 1) * 0.18 - 0.012, z0 + k * 0.3, true);   // the nosing's shadow line
  }
  if (!blocks) return;   // T-4599: the steps stay; the drawn altar stands on them
  const f = y + a.steps * 0.18, hw = a.w / 2, zf = a.z - 0.65;
  D.box('lime_plaster', VEIN, -hw - 0.05, f, zf - 0.05, hw + 0.05, f + 0.1, a.z + 0.2, false);    // the plinth
  D.box('lime_plaster', MARBLE, -hw, f + 0.1, zf, hw, f + 0.9, a.z + 0.2, false);                 // the mensa's body
  D.box('lime_plaster', GILT, -hw - 0.03, f + 0.86, zf - 0.03, hw + 0.03, f + 0.9, a.z + 0.2);
  D.box('lime_plaster', MARBLE, -hw - 0.07, f + 0.9, zf - 0.07, hw + 0.07, f + 0.98, a.z + 0.2, true);   // the table slab
  const n = 5, w = a.w / n;
  for (let i = 0; i < n; i++) archFace(D, 'lime_plaster', i === 2 ? GILT : VEIN, -hw + i * w + 0.09, -hw + (i + 1) * w - 0.09, f + 0.16, f + 0.56, f + 0.78, zf - 0.006, false);
  for (let i = 0; i <= n; i++) {
    const cx = -hw + i * w, cc = [Math.max(-hw + 0.03, Math.min(hw - 0.03, cx)), zf - 0.035];
    D.cyl('lime_plaster', MARBLE, 'y', cc, 0.035, f + 0.14, f + 0.56, 6, false);
    D.box('lime_plaster', GILT, cc[0] - 0.05, f + 0.56, zf - 0.085, cc[0] + 0.05, f + 0.61, zf);
    D.box('lime_plaster', VEIN, cc[0] - 0.05, f + 0.1, zf - 0.085, cc[0] + 0.05, f + 0.14, zf);
  }
  D.box('lime_plaster', MARBLE, -hw, f, a.z + 0.2, hw, f + 1.08, a.z + 0.6, false);               // the gradine
  D.box('lime_plaster', GILT, -hw, f + 1.03, a.z + 0.19, hw, f + 1.08, a.z + 0.2);
  D.box('lime_plaster', MARBLE, -hw, f + 1.08, a.z + 0.42, hw, f + 1.3, a.z + 0.6, false);        // the upper gradine
  D.box('lime_plaster', GILT, -hw, f + 1.25, a.z + 0.41, hw, f + 1.3, a.z + 0.42);
  // the tabernacle: a gabled house with an arched door, set back clear of the candlesticks
  const tz = a.z + 0.36, tt = f + 1.86;
  D.box('lime_plaster', MARBLE, -0.36, f + 1.08, tz, 0.36, tt, a.z + 0.6, false);
  archFace(D, 'lime_plaster', GILT, -0.2, 0.2, f + 1.16, f + 1.58, f + 1.78, tz - 0.006, false);
  D.box('lime_plaster', GILT, -0.4, tt, tz - 0.04, 0.4, tt + 0.05, a.z + 0.6, true);
  D.face('lime_plaster', MARBLE, [[-0.4, tt + 0.05, tz - 0.04], [0.4, tt + 0.05, tz - 0.04], [0, tt + 0.5, tz - 0.04]], [0, 0, -1]);
  for (const sgn of [-1, 1]) D.face('lime_plaster', VEIN, [[sgn * 0.4, tt + 0.05, tz - 0.04], [0, tt + 0.5, tz - 0.04], [0, tt + 0.5, a.z + 0.6], [sgn * 0.4, tt + 0.05, a.z + 0.6]], [sgn, 0.9, 0]);
  cross(D, GILT, 0, tt + 0.5, tt + 1.0, tz + 0.08);
  retable(D, 0, wall, hw + 0.4, f + 1.3, f + 6.4, f + 8.4);
}

/** A retable against the wall: three round-arched niches (empty) between pinnacled buttresses,
 *  a base and a string course, a gable over each niche and a plain cross on the middle one. */
function retable(D, cx, wall, hw, y0, y1, spire) {
  const back = wall - 0.32, H = y1 - y0;
  D.box('lime_plaster', MARBLE, cx - hw, y0, back, cx + hw, y1, wall);
  D.box('lime_plaster', VEIN, cx - hw - 0.05, y0, back - 0.05, cx + hw + 0.05, y0 + H * 0.05, wall, false);   // the base
  const bays = 3, w = 2 * hw / bays;
  for (let i = 0; i < bays; i++) {
    const a = cx - hw + i * w, b = a + w, mid = i === 1, top = mid ? y1 : y1 - H * 0.18;
    archFace(D, 'lime_plaster', NICHE, a + 0.16, b - 0.16, y0 + H * 0.09, top - 0.7 - (w - 0.32) / 2, top - 0.7, back - 0.008, false);   // the niche, empty
    D.box('lime_plaster', VEIN, a + 0.1, y0 + H * 0.09 - 0.05, back - 0.05, b - 0.1, y0 + H * 0.09, back);     // its sill
    D.box('lime_plaster', GILT, a + 0.04, top - 0.62, back - 0.05, b - 0.04, top - 0.56, back);                // the string under the gable
    const apex = top + (mid ? 1.1 : 0.7);
    D.face('lime_plaster', MARBLE, [[a + 0.05, top - 0.56, back - 0.03], [b - 0.05, top - 0.56, back - 0.03], [(a + b) / 2, apex, back - 0.03]], [0, 0, -1]);
    for (const [p, q] of [[a + 0.05, (a + b) / 2], [b - 0.05, (a + b) / 2]]) D.bar('lime_plaster', GILT, [p, top - 0.56, back - 0.05], [q, apex, back - 0.05], 0.07);   // the gable's coping
    if (!mid) cap(D, 'lime_plaster', GILT, (a + b) / 2, back - 0.05, 0.06, apex, apex + 0.3);
  }
  for (let i = 0; i <= bays; i++) {
    const x = cx - hw + i * w, t = (i === 1 || i === 2) ? spire - 0.8 : y1 + 0.4;
    D.box('lime_plaster', MARBLE, x - 0.09, y0, back - 0.12, x + 0.09, y0 + H * 0.5, back, false);             // a buttress, set off once
    D.box('lime_plaster', MARBLE, x - 0.07, y0 + H * 0.5, back - 0.09, x + 0.07, t, back, false);
    D.box('lime_plaster', GILT, x - 0.1, y0 + H * 0.5 - 0.04, back - 0.13, x + 0.1, y0 + H * 0.5, back);
    cap(D, 'lime_plaster', GILT, x, back - 0.045, 0.085, t, t + (i === 1 || i === 2 ? 0.8 : 0.5));
  }
  cross(D, GILT, cx, y1 + 1.1, spire, back - 0.06, 0.08);
}

/** A side altar against an aisle's end wall: a step, a mensa on a plinth with an arcaded front, a
 *  gradine and a small retable. */
function sideAltar(D, [x, z], room, y, blocks = true) {
  const b = bounds(room.polygon), wall = b.z1 - 0.18;
  D.box('lime_plaster', MARBLE, x - 1.3, y, z - 0.6, x + 1.3, y + 0.14, wall, false);
  D.box('lime_plaster', VEIN, x - 1.32, y + 0.1, z - 0.625, x + 1.32, y + 0.128, z - 0.6, true);
  if (!blocks) return;   // T-4599: the step stays under the drawn altar
  D.box('lime_plaster', VEIN, x - 1.04, y + 0.14, z - 0.49, x + 1.04, y + 0.22, z + 0.15, false);
  D.box('lime_plaster', MARBLE, x - 1.0, y + 0.22, z - 0.45, x + 1.0, y + 0.9, z + 0.15, false);
  D.box('lime_plaster', GILT, x - 1.02, y + 0.86, z - 0.47, x + 1.02, y + 0.9, z + 0.15);
  D.box('lime_plaster', MARBLE, x - 1.06, y + 0.9, z - 0.51, x + 1.06, y + 0.96, z + 0.15, true);
  for (let i = 0; i < 3; i++) archFace(D, 'lime_plaster', i === 1 ? GILT : VEIN, x - 1.0 + i * (2 / 3) + 0.09, x - 1.0 + (i + 1) * (2 / 3) - 0.09, y + 0.28, y + 0.58, y + 0.78, z - 0.456, false);
  D.box('lime_plaster', MARBLE, x - 1.0, y + 0.14, z + 0.15, x + 1.0, y + 1.05, Math.min(z + 0.55, wall), false);
  D.box('lime_plaster', GILT, x - 1.0, y + 1.0, z + 0.14, x + 1.0, y + 1.05, z + 0.15);
  retable(D, x, wall, 1.0, y + 1.05, y + 3.4, y + 4.4);
}

/** The altar rail across the sanctuary's mouth: a marble cap on balusters, a gate in the middle. */
function altarRail(D, r, y, blocks = true) {
  for (const [a, b] of [[r.x0, r.gate[0]], [r.gate[1], r.x1]]) {
    if (blocks) {   // T-4599: a drawn rail stands here in sections; the kneeling step stays
      D.box('lime_plaster', MARBLE, a, y, r.z - 0.12, b, y + 0.12, r.z + 0.12, false);
      D.box('lime_plaster', MARBLE, a, y + 0.76, r.z - 0.14, b, y + 0.84, r.z + 0.14, false);
      for (let x = a + 0.1; x < b - 0.05; x += 0.2) D.cyl('lime_plaster', STONE, 'y', [x, r.z], 0.04, y + 0.12, y + 0.76, 6, false);
    }
    D.box('grained_wood', [120, 40, 40], a, y, r.z - 0.5, b, y + 0.12, r.z - 0.14, false);   // the kneeling step's cushion
  }
  if (blocks) for (const x of r.gate) D.box('lime_plaster', GILT, x - 0.06, y + 0.12, r.z - 0.05, x + 0.06, y + 0.82, r.z + 0.05);
}

/** The font in the vestibule: a stem, an octagonal bowl, a lid. */
function font(D, [x, z], y) {
  D.cyl('lime_plaster', MARBLE, 'y', [x, z], 0.34, y, y + 0.15, 8, true, true);
  D.cyl('lime_plaster', MARBLE, 'y', [x, z], 0.14, y + 0.15, y + 0.72, 8, false, true);
  D.cyl('lime_plaster', MARBLE, 'y', [x, z], 0.44, y + 0.72, y + 1.0, 8, true, true);
  D.cyl('grained_wood', WALNUT, 'y', [x, z], 0.4, y + 1.0, y + 1.08, 8, true, true);
  D.bar('lime_plaster', GILT, [x, y + 1.08, z], [x, y + 1.5, z], 0.05);
}

/** Two bell ropes hanging through the tower's ceiling, their sallies striped. */
function bellRopes(D, [x, z], y, top) {
  for (const d of [-0.35, 0.35]) {
    D.bar('textile', HEMP, [x + d, top, z], [x + d, y + 1.0, z], 0.03);
    D.cyl('textile', SALLY, 'y', [x + d, z], 0.045, y + 1.45, y + 1.95, 8, true);
  }
}

/** A gas chandelier's frame over each pendant: a rod from the ceiling, a ring, arms and cups. */
function chandeliers(D, lamps, top) {
  for (const l of lamps) {
    const [x, ly, z] = l.at, rr = 0.85, ring = ly - 0.25;
    D.bar('lime_plaster', GILT, [x, top, z], [x, ly + 0.2, z], 0.04);
    D.bend('lime_plaster', GILT, Array.from({ length: 24 }, (_, i) => [x + rr * Math.cos(Math.PI * i / 12), ring, z + rr * Math.sin(Math.PI * i / 12)]), 0.04, true);
    // twelve burners on the ring, each in a frosted tulip shade (neck, belly, lip) big enough to
    // read from the pews; six arms carry the ring from the centre, which ends in a drop finial
    for (let i = 0; i < 6; i++) {
      const t = 2 * Math.PI * i / 6;
      D.bar('lime_plaster', GILT, [x, ly, z], [x + rr * Math.cos(t), ring, z + rr * Math.sin(t)], 0.035);
    }
    D.cyl('lime_plaster', GILT, 'y', [x, z], 0.16, ly - 0.06, ly + 0.06, 10, true);
    D.cyl('lime_plaster', GILT, 'y', [x, z], 0.07, ly - 0.42, ly - 0.06, 8, true);
    D.cyl('lime_plaster', GILT, 'y', [x, z], 0.11, ly - 0.52, ly - 0.42, 8, true);
    for (let i = 0; i < 12; i++) {
      const t = 2 * Math.PI * (i + 0.5) / 12, px = x + rr * Math.cos(t), pz = z + rr * Math.sin(t);
      D.cyl('lime_plaster', GILT, 'y', [px, pz], 0.07, ring, ring + 0.06, 8, true);
      D.cyl('lime_plaster', GLASS, 'y', [px, pz], 0.06, ring + 0.06, ring + 0.1, 8, false);
      D.cyl('lime_plaster', GLASS, 'y', [px, pz], 0.11, ring + 0.1, ring + 0.24, 10, false);
      D.cyl('lime_plaster', GLASS, 'y', [px, pz], 0.085, ring + 0.24, ring + 0.3, 10, true);
    }
  }
}

/** Is the point on (or within a few centimetres of) one of the polygon's edges? */
function onEdge(p, poly) {
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L2));
    if (Math.hypot(a[0] + t * dx - p[0], a[1] + t * dz - p[1]) < 0.06) return true;
  }
  return false;
}

/** A window's coloured glass, set in the reveal behind the room's own glass: a border of ruby and
 *  blue, a field of amber and pale quarries, a medallion at its middle, and the leads between. */
function stainedGlass(D, o, room, floorY, kind) {
  const [a, b] = o.edge, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < 0.3) return;
  const ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
  let nx = -uz, nz = ux;
  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  if (!insideRoom([m[0] + nx * 0.3, m[1] + nz * 0.3], room.polygon)) { nx = -nx; nz = -nz; }
  const d = -0.05, y0 = floorY + (o.sill_m ?? 0.8), y1 = floorY + (o.head_m ?? 2.4);
  const P = (u, y, off = d) => [a[0] + ux * u + nx * off, y, a[1] + uz * u + nz * off];
  const nc = Math.max(3, Math.round(len / 0.38)), nr = Math.max(3, Math.round((y1 - y0) / 0.48));
  const cw = len / nc, rh = (y1 - y0) / nr, mc = (nc - 1) / 2, mr = (nr - 1) * 0.55;
  const RUBY = [204, 70, 60], BLUE = [80, 116, 196], AMBER = [248, 214, 140], PALE = [246, 240, 218], GREEN = [126, 176, 116], GOLD = [238, 194, 96];
  // Hand-made glass varies in thickness across a quarry. Approximate the
  // change in absorption with a tint at each corner. Seed the cuts from
  // this opening alone so loading the rooms in another order changes none.
  let seed = Math.round(a[0] * 1000) * 31 + Math.round(a[1] * 1000) + Math.round(y0 * 1000);
  const next = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < nc; i++) for (let j = 0; j < nr; j++) {
    const edge = i === 0 || i === nc - 1 || j === 0 || j === nr - 1;
    const r = Math.hypot((i - mc) / Math.max(1, mc), (j - mr) / Math.max(1, nr / 4));
    const tint = edge ? ((i + j) % 2 ? RUBY : BLUE)
      : r < 0.55 ? (kind === 'catholic' ? ((i + j) % 2 ? BLUE : GOLD) : ((i + j) % 2 ? RUBY : GOLD))
        : r < 0.8 ? GREEN : ((i + j) % 2 ? AMBER : PALE);
    const pts = [P(i * cw, y0 + j * rh), P((i + 1) * cw, y0 + j * rh), P((i + 1) * cw, y0 + (j + 1) * rh), P(i * cw, y0 + (j + 1) * rh)];
    const thickness = 0.84 + 0.32 * next(), slope = 0.24 * (next() - 0.5);
    const colours = [-1, -1, 1, 1].map(side => tint.map(c => Math.round(255 * (c / 255) ** (thickness + side * slope))));
    const uv = pts.map(([x, y, z]) => [ux * x + uz * z, y]);
    D.face('lime_plaster', colours, pts, [nx, 0, nz], null, uv);
  }
  const LEAD = [44, 40, 38];
  for (let i = 0; i <= nc; i++) D.bar('lime_plaster', LEAD, P(i * cw, y0, d + 0.012), P(i * cw, y1, d + 0.012), 0.022);
  for (let j = 0; j <= nr; j++) D.bar('lime_plaster', LEAD, P(0, y0 + j * rh, d + 0.012), P(len, y0 + j * rh, d + 0.012), 0.022);
}

/** Behind the Second Presbyterian's pulpit: a walnut screen against the wall in three bays of
 *  pointed panels between buttresses with pinnacles, a moulded cornice and a pointed head over the
 *  middle; before it the pulpit, its middle bay standing forward, panelled, with a moulded base
 *  and cornice and a crimson cushion. */
function pulpitBack(D, p, y) {
  const z1 = p.z1 - 0.18, z0 = z1 - 0.14, x0 = p.x0, x1 = p.x1, h = 5.2, R = (x1 - x0) / 2, f = y + p.h;
  D.box('grained_wood', WALNUT, x0, y, z0, x1, y + h, z1);
  // the head: a pointed arch with a gilt bead on its edge and a sunk roundel
  const K = 8, rise = R * 0.95, edge = [];
  for (let k = 0; k <= 2 * K; k++) {
    const side = k <= K ? 1 : -1, a = (k <= K ? k / K : (2 * K - k) / K) * Math.PI / 3;
    edge.push([side * (2 * R * Math.cos(a) - R), y + h + rise * Math.sin(a) / Math.sin(Math.PI / 3)]);
  }
  D.face('grained_wood', WALNUT, edge.map(([x, yy]) => [x, yy, z0]), [0, 0, -1]);
  for (let k = 0; k + 1 < edge.length; k++) D.bar('lime_plaster', GILT, [edge[k][0], edge[k][1], z0 - 0.03], [edge[k + 1][0], edge[k + 1][1], z0 - 0.03], 0.06);
  D.cyl('grained_wood', WALNUT_LT, 'z', [0, y + h + rise * 0.4], 0.5, z0 - 0.05, z0, 16, false);
  D.cyl('grained_wood', WALNUT_DK, 'z', [0, y + h + rise * 0.4], 0.42, z0 - 0.03, z0 - 0.029, 16, true);
  // the cornice and the base
  D.box('grained_wood', WALNUT_LT, x0 - 0.08, y + h - 0.1, z0 - 0.09, x1 + 0.08, y + h, z0, true);
  D.box('grained_wood', WALNUT_LT, x0 - 0.04, y + h - 0.18, z0 - 0.05, x1 + 0.04, y + h - 0.1, z0, true);
  D.box('grained_wood', WALNUT_LT, x0 - 0.04, f + 1.5, z0 - 0.04, x1 + 0.04, f + 1.58, z0, true);            // the dado's rail
  // three bays of tall pointed panels over a dado of square ones, buttresses between
  const bays = [[x0 + 0.16, -0.86], [-0.7, 0.7], [0.86, x1 - 0.16]];
  for (const [a, b] of bays) {
    archFace(D, 'grained_wood', WALNUT_DK, a + 0.1, b - 0.1, f + 1.72, y + h - 0.9, y + h - 0.32, z0 - 0.006, true);
    D.box('grained_wood', WALNUT_DK, a + 0.1, f + 0.16, z0 - 0.006, b - 0.1, f + 1.36, z0);
  }
  for (const [x, top] of [[x0, y + h + 0.55], [-0.78, y + h + 0.2], [0.78, y + h + 0.2], [x1, y + h + 0.55]]) {
    D.box('grained_wood', OAK, x - 0.1, y, z0 - 0.1, x + 0.1, f + 1.58, z0, false);                           // a buttress, set off twice
    D.box('grained_wood', OAK, x - 0.08, f + 1.58, z0 - 0.07, x + 0.08, top, z0, false);
    D.box('grained_wood', WALNUT_LT, x - 0.11, top, z0 - 0.1, x + 0.11, top + 0.05, z0 + 0.03, true);
    cap(D, 'grained_wood', OAK, x, z0 - 0.035, 0.085, top + 0.05, top + 0.5);
  }
  // the pulpit: a desk whose middle stands forward
  const zd = p.z0 + 0.55, top = f + 1.15;
  D.box('grained_wood', WALNUT, -1.0, f, zd, 1.0, top - 0.1, zd + 0.5, false);
  D.box('grained_wood', WALNUT, -0.52, f, zd - 0.16, 0.52, top, zd + 0.5, false);
  for (const [a, b, zf, t] of [[-1.0, -0.52, zd, top - 0.1], [-0.52, 0.52, zd - 0.16, top], [0.52, 1.0, zd, top - 0.1]]) {
    D.box('grained_wood', WALNUT_DK, a - 0.02, f, zf - 0.03, b + 0.02, f + 0.1, zf);                          // the base mould
    D.box('grained_wood', WALNUT_LT, a - 0.02, f + 0.1, zf - 0.02, b + 0.02, f + 0.13, zf);
    D.box('grained_wood', WALNUT_LT, a - 0.03, t - 0.07, zf - 0.04, b + 0.03, t, zf, true);                   // the cornice
    const n = b - a > 0.6 ? 2 : 1, w = (b - a) / n;
    for (let i = 0; i < n; i++) archFace(D, 'grained_wood', WALNUT_DK, a + i * w + 0.08, a + (i + 1) * w - 0.08, f + 0.2, t - 0.36, t - 0.14, zf - 0.006, true);
  }
  for (const x of [-0.52, 0.52]) D.cyl('grained_wood', WALNUT_LT, 'y', [x, zd - 0.16], 0.035, f + 0.13, top - 0.07, 8, false);   // the colonnettes at its corners
  D.box('textile', [150, 34, 40], -0.46, top, zd - 0.13, 0.46, top + 0.07, zd + 0.42, false);
}

function insideRoom([x, z], poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
