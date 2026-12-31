// T-4089. A hotel's guest floor generated from its street windows: a range of chambers along the
// front and a range along the side street, each partitioned between windows, with a corridor behind
// each range. The corner chamber is entered through its neighbour on the front, as a suite.
// The sources give the hotels' room counts, not their plans; every partition, door and corridor
// here is reconstructed (L-1871-hotel-guest-floors-4089).
//
// Plan frame: the front wall is z = F (windows along x), the side-street wall is x = X (windows
// along z); the front range runs from x = x0 to the corner, the side range from the corner to z = z1.

// What a first-class house put in a chamber and along its corridors (T-4089 review round): a
// carpeted chamber with its bedstead, bureau, washstand, wardrobe and chairs; a corridor with a
// settle and a hall table, dressed as a house's hall (runner, prints, glass, clock).
const CHAMBER_USE = { furnishing: ['bedstead', 'bureau', 'washstand', 'wardrobe', 'rocking_chair', 'chair'], dressing: 'chamber' };
const HALL_USE = { furnishing: ['hall_settle', 'hall_table'], dressing: 'house_hall' };

/** A room's gas: on the guest floors it burns for a visit, as the auditorium's house lights do
 * (light.mjs), so a chamber's globes are seen alight by day (Kevin, 2026-12-19). */
export const guestLampTags = (id) => (id.startsWith('guest_') ? ['gas', 'house_lights'] : ['gas']);

const r3 = (n) => Math.round(n * 1000) / 1000;
const rect = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]].map((p) => p.map(r3));

/** Cut points between groups of `per` windows: midway between the last of one group and the first
 * of the next. `centres` run in increasing order. */
function cuts(centres, per) {
  const out = [];
  for (let i = per; i < centres.length; i += per) out.push((centres[i - 1] + centres[i]) / 2);
  return out;
}

/** The deepest corner that falls between windows: the midway point nearest `want` from the wall. */
function cornerDepth(centres, wall, want) {
  const mids = [];
  for (let i = 1; i < centres.length; i++) mids.push((centres[i - 1] + centres[i]) / 2);
  return r3(mids.map((m) => Math.abs(wall - m)).reduce((best, d) => (Math.abs(d - want) < Math.abs(best - want) ? d : best)));
}

/**
 * @param o.level        the guest floor's level index
 * @param o.F, o.X       the front wall's z and the side wall's x
 * @param o.x0, o.z1     the front range's far end (x) and the side range's far end (z)
 * @param o.front        window centres on the front (x), o.side window centres on the side (z)
 * @param o.perFront, o.perSide  windows to a chamber
 * @param o.depth        wanted chamber depth (m); the corner is set between windows nearest it
 * @param o.corridor     corridor width (m)
 * @param o.room(id, kind, label, polygon, use)   adds a room
 * @param o.door(a, b, edge, kind)                adds a portal between two rooms
 * @returns {{ hall: string, hallZ: number, rooms: string[] }} the front corridor's id and its back edge
 */
export function guestFloor(o) {
  const { level, F, X, x0, z1, perFront, perSide, corridor: c } = o;
  const front = [...o.front].filter((x) => x > x0 && x < X).sort((a, b) => a - b);
  const side = [...o.side].filter((z) => z > F && z < z1).sort((a, b) => a - b);
  const dS = cornerDepth(front, X, o.depth);       // the side range's depth, from x = X
  const dF = cornerDepth(side, F, o.depth);        // the front range's depth, from z = F
  const xc = r3(X - dS), zc = r3(F + dF);          // the corner chamber's inner corner
  const hallF = 'guest_hall', hallS = 'guest_hall_side';
  const n0 = level * 100;
  let n = 0;
  const label = () => `Room ${n0 + ++n}`;
  const chambers = [];
  const chamber = (poly) => {
    const id = `guest_${n0 + n + 1}`;
    o.room(id, 'chamber', label(), poly, CHAMBER_USE);
    chambers.push(id);
    return id;
  };
  // the front range, from the far end to the corner; doors midway on the corridor side
  const fx = [x0, ...cuts(front.filter((x) => x < xc), perFront).filter((x) => x > x0 + 2.2 && x < xc - 2.2), xc];
  let last = null;
  for (let i = 0; i < fx.length - 1; i++) {
    const a = r3(fx[i]), b = r3(fx[i + 1]), id = chamber(rect(a, F, b, zc)), m = r3((a + b) / 2);
    o.door(id, hallF, [[m - 0.45, zc], [m + 0.45, zc]], 'doorway');
    last = id;
  }
  const corner = chamber(rect(xc, F, X, zc));
  o.door(corner, last, [[xc, r3(F + dF / 2 - 0.45)], [xc, r3(F + dF / 2 + 0.45)]], 'doorway');
  // the corridors: along the front, then down the side; they meet in the corner square
  o.room(hallF, 'hotel_hall', 'Guest corridor', rect(x0, zc, xc, r3(zc + c)), HALL_USE);
  o.room(hallS, 'hotel_hall', 'Guest corridor', rect(r3(xc - c), r3(zc + c), xc, z1), HALL_USE);
  o.door(hallF, hallS, [[r3(xc - c), r3(zc + c)], [xc, r3(zc + c)]], 'archway');
  // the side range, from the corner to the far end; doors on x = xc, clear of the corridors' join
  const sz = [zc, ...cuts(side.filter((z) => z > zc), perSide).filter((z) => z > zc + 2.2 && z < z1 - 2.2), z1];
  for (let i = 0; i < sz.length - 1; i++) {
    const a = r3(sz[i]), b = r3(sz[i + 1]), id = chamber(rect(xc, a, X, b));
    // the first chamber may face the front corridor's end; the rest open on the side corridor
    const join = zc + c, m = b - 1.05 > join + 0.6 ? Math.max((a + b) / 2, join + 0.6) : zc + c / 2;
    o.door(id, m < join ? hallF : hallS, [[xc, r3(m - 0.45)], [xc, r3(m + 0.45)]], 'doorway');
  }
  return { hall: hallF, hallZ: r3(zc + c), rooms: chambers, corner: { xc, zc } };
}

// --- chambers that differ (T-4089 follow-up, Kevin 2026-12-24) --------------------------------
//
// Every chamber used to take the same six pieces wherever the furnisher's longest wall put them.
// Here each is set out by hand of rule: where the bedstead stands (its head to a side wall by the
// window or mid-room, to the pier beside or between the windows, to the corridor wall beside the
// door, or two single bedsteads), which side, wardrobe or bureau or both, a trunk at the bed's foot,
// a small table and chair by the window, a rocker; and the drapes' colour and the paper's ground.
// All of it is drawn from the room's number, so a chamber is the same on every visit, and a
// neighbour never repeats it. No inventory of any of these chambers survives: every piece and its
// place is reconstructed (L-1871-hotelguest-interiors).

/** A chamber's paper is the house's print on one of these grounds (multipliers on the ivory, of 255). */
export const GUEST_PAPERS = [[255, 255, 255], [208, 240, 214], [255, 214, 218], [206, 222, 255]];
// rep and damask in the colours the trade sold for chambers: crimson, green, blue, gold, plum, tobacco
const DRAPES = [[128, 44, 46], [44, 86, 60], [50, 66, 112], [150, 112, 54], [98, 50, 86], [112, 74, 48]];
const numberOf = (id) => { const n = Number(/^guest_(\d+)$/.exec(String(id ?? ''))?.[1]); return Number.isFinite(n) ? n : null; };

/** A chamber's drapes and paper by its number: { drape: [r, g, b], paper: index into GUEST_PAPERS }. */
export function guestScheme(id) {
  const n = numberOf(id);
  return n === null ? null : { drape: DRAPES[(n * 5) % DRAPES.length], paper: (n * 3) % GUEST_PAPERS.length };
}

/** Where a chamber's open leaf folds back along its door's wall: [from, to] on the wall's axis
 * (hotel-guest-decor.mjs draws it there; the furniture keeps clear of it), or null. */
export function leafSpan(edge, polygon, gap = 0.1) {
  const [[ax, az], [bx, bz]] = edge, k = Math.abs(az - bz) < 1e-6 ? 0 : 1;
  const [a, b] = [edge[0][k], edge[1][k]].sort((p, q) => p - q), along = polygon.map((p) => p[k]);
  const lo = Math.min(...along), hi = Math.max(...along), W = b - a, low = a - lo, high = hi - b;
  if (Math.max(low, high) < W + gap + 0.15) return null;
  return low >= high ? [a - gap - W, a - gap] : [b + gap, b + gap + W];
}

// what stands in a chamber: [period-kit piece, width, depth, height, tags]
const KIT = {
  bed: ['bedstead', 1.4, 1.95, 1.2, ['bed', 'bedstead', 'walnut']],
  single: ['bedstead', 1.0, 1.95, 1.2, ['bed', 'bedstead', 'walnut']],
  washstand: ['washstand', 0.8, 0.45, 0.8, ['washstand', 'surface']],
  bureau: ['bureau', 1.0, 0.5, 1.1, ['bureau', 'walnut', 'surface']],
  wardrobe: ['wardrobe', 1.2, 0.6, 2.1, ['wardrobe']],
  trunk: ['trunk', 0.9, 0.5, 0.6, ['trunk', 'leather']],
  table: ['sewing_table', 0.6, 0.45, 0.75, ['table', 'walnut', 'surface']],
  chair: ['chair', 0.45, 0.45, 0.9, ['chair', 'wood']],
  rocker: ['rocking_chair', 0.6, 0.9, 1.0, ['chair', 'rocker']],
};
const WALL_GAP = 0.03, STEP_M = 0.1, HOLD_M = 0.33, CELL_M = 0.1;
// where the bedstead goes, in corridor order: [mode, side]. No two neighbours share a row.
const BEDS = [['side_far', 0], ['far', 1], ['side_mid', 1], ['door', 0], ['side_far', 1], ['twin', 0], ['side_mid', 0], ['far', 0], ['side_far', 1], ['door', 1]];
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

/**
 * One chamber set out. Works in the chamber's own frame: u along the wall its door is in, v into
 * the room from that wall (the window is usually at v = V). Walls: D (the door's), F (far), and
 * the two sides S0 (u = 0) and S1 (u = U). Answers { seats, fittings }.
 */
function setOut(plan, room, salt) {
  const n = numberOf(room.id), floor = plan.levels[room.level].floor_m;
  const xs = room.polygon.map((p) => p[0]), zs = room.polygon.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const byId = new Map(plan.rooms.map((r) => [r.id, r]));
  const mine = plan.portals.filter((p) => p.rooms.includes(room.id));
  const doors = mine.filter((p) => p.kind !== 'window');
  const entry = doors.find((p) => byId.get(p.rooms.find((id) => id !== room.id))?.kind === 'hotel_hall') ?? doors[0];
  if (!entry || room.polygon.length !== 4) return { seats: [], fittings: [] };
  // the frame: origin on the door's wall, U along it, N into the room
  const [[ax, az], [bx, bz]] = entry.edge, alongX = Math.abs(az - bz) < 1e-6;
  const inFromLow = alongX ? Math.abs(az - z0) < 1e-3 : Math.abs(ax - x0) < 1e-3;
  const O = alongX ? [x0, inFromLow ? z0 : z1] : [inFromLow ? x0 : x1, z0];
  const Uv = alongX ? [1, 0] : [0, 1], Nv = alongX ? [0, inFromLow ? 1 : -1] : [inFromLow ? 1 : -1, 0];
  const U = alongX ? x1 - x0 : z1 - z0, V = alongX ? z1 - z0 : x1 - x0;
  const world = (u, v) => [r3(O[0] + Uv[0] * u + Nv[0] * v), r3(O[1] + Uv[1] * u + Nv[1] * v)];
  const local = ([x, z]) => [(x - O[0]) * Uv[0] + (z - O[1]) * Uv[1], (x - O[0]) * Nv[0] + (z - O[1]) * Nv[1]];
  const facing = (fu, fv) => r3(((Math.atan2(Uv[1] * fu + Nv[1] * fv, Uv[0] * fu + Nv[0] * fv) * 180 / Math.PI) + 360) % 360);

  // what stays clear: [u0, v0, u1, v1, least height it stops (0: everything)]
  const keeps = [];
  const onWall = (p) => {
    const [[ua, va], [ub, vb]] = p.edge.map(local), e = 1e-3;
    const wall = Math.abs(va) < e && Math.abs(vb) < e ? 'D' : Math.abs(va - V) < e && Math.abs(vb - V) < e ? 'F'
      : Math.abs(ua) < e && Math.abs(ub) < e ? 'S0' : 'S1';
    const t = wall === 'D' || wall === 'F' ? [ua, ub] : [va, vb];
    return { wall, lo: Math.min(...t), hi: Math.max(...t) };
  };
  // a strip against a wall, from t0 to t1 along it and `depth` out from it
  const strip = (wall, t0, t1, depth) => (wall === 'D' ? [t0, 0, t1, depth] : wall === 'F' ? [t0, V - depth, t1, V]
    : wall === 'S0' ? [0, t0, depth, t1] : [U - depth, t0, U, t1]);
  const hungClear = { D: [], F: [], S0: [], S1: [] };   // spans of each wall nothing may hang on
  const windows = [];
  for (const p of mine) {
    const w = onWall(p);
    if (p.kind === 'window') {
      windows.push(w);
      keeps.push([...strip(w.wall, w.lo - 0.12, w.hi + 0.12, 0.62), (p.sill_m ?? 0) - 0.02]);   // the glass, to what stands over its sill
      keeps.push([...strip(w.wall, w.lo - 0.05, w.hi + 0.05, 0.28), 0]);                         // the drapes' fall
      hungClear[w.wall].push([w.lo - 0.35, w.hi + 0.35]);
    } else {
      keeps.push([...strip(w.wall, w.lo - 0.2, w.hi + 0.2, 1.15), 0]);                           // the way in
      keeps.push([...strip(w.wall, w.lo, w.hi, 2.3), 0]);                                       // and on into the room
      hungClear[w.wall].push([w.lo - 0.3, w.hi + 0.3]);
      const leaf = byId.get(p.rooms.find((id) => id !== room.id))?.kind === 'hotel_hall' ? leafSpan(p.edge, room.polygon) : null;
      if (leaf) {
        const k = alongX ? 0 : 1, t = leaf.map((c) => c - O[k]);    // u runs with the world axis on the door's wall
        keeps.push([...strip(w.wall, t[0] - 0.05, t[1] + 0.05, 0.5), 0]);
        hungClear[w.wall].push([t[0] - 0.1, t[1] + 0.1]);
      }
    }
  }
  const doorMid = (() => { const w = onWall(entry), m = (w.lo + w.hi) / 2; return w.wall === 'D' ? [m, 0.5] : w.wall === 'S0' ? [0.5, m] : [U - 0.5, m]; })();

  // --- placing: a box fits when it is in the room, off every keep and piece, and leaves a way
  // from the door to the front of every piece set so far and to itself
  const boxes = [];   // { key, u0, v0, u1, v1, h, at: [u, v], f: [fu, fv], w, d, piece, tags }
  const hits = (a, b, gap = 0) => a[0] < b[2] + gap && a[2] > b[0] - gap && a[1] < b[3] + gap && a[3] > b[1] - gap;
  const cols = Math.ceil(U / CELL_M), rows = Math.ceil(V / CELL_M);
  const reached = (list) => {
    const blocked = new Uint8Array(cols * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const u = (i + 0.5) * CELL_M, v = (j + 0.5) * CELL_M;
      if (u < HOLD_M || u > U - HOLD_M || v < HOLD_M || v > V - HOLD_M
        || list.some((b) => u > b.u0 - HOLD_M && u < b.u1 + HOLD_M && v > b.v0 - HOLD_M && v < b.v1 + HOLD_M)) blocked[j * cols + i] = 1;
    }
    const seen = new Uint8Array(cols * rows), at = (u, v) => Math.min(rows - 1, Math.max(0, Math.floor(v / CELL_M))) * cols + Math.min(cols - 1, Math.max(0, Math.floor(u / CELL_M)));
    const start = at(...doorMid), queue = [start];
    if (blocked[start]) return null;
    seen[start] = 1;
    while (queue.length) {
      const c = queue.pop(), i = c % cols, j = (c - i) / cols;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di, b = j + dj, q = b * cols + a;
        if (a < 0 || b < 0 || a >= cols || b >= rows || seen[q] || blocked[q]) continue;
        seen[q] = 1; queue.push(q);
      }
    }
    return (u, v) => !!seen[at(u, v)];
  };
  // where one stands to use a piece: before its front; a bedstead, at either side
  const stands = (b) => (b.bed
    ? [[b.at[0] - b.f[1] * (b.w / 2 + 0.4), b.at[1] + b.f[0] * (b.w / 2 + 0.4)], [b.at[0] + b.f[1] * (b.w / 2 + 0.4), b.at[1] - b.f[0] * (b.w / 2 + 0.4)]]
    : [[b.at[0] + b.f[0] * (b.d / 2 + 0.4), b.at[1] + b.f[1] * (b.d / 2 + 0.4)]]);
  const tryBox = (key, at, f, turn = 0, gap = 0.06, low = false) => {
    const [piece, w, d, h, tags] = KIT[key];
    // the footprint's bounds in the frame; a turned piece (a rocker) takes its turned bounds
    const a = Math.atan2(f[1], f[0]) + turn * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    const hu = (d * c + w * s) / 2, hv = (d * s + w * c) / 2;
    const b = { key, piece, tags, w, d, h, at, f: [Math.cos(a), Math.sin(a)], bed: piece === 'bedstead',
      u0: at[0] - hu, v0: at[1] - hv, u1: at[0] + hu, v1: at[1] + hv };
    const e = 1e-6, box = [b.u0, b.v0, b.u1, b.v1];
    if (b.u0 < WALL_GAP - e || b.v0 < WALL_GAP - e || b.u1 > U - WALL_GAP + e || b.v1 > V - WALL_GAP + e) return null;
    // a bedstead's headboard stands well over any sill
    if (keeps.some((k) => (low ? 0.01 : b.bed ? 2.3 : h) > k[4] && hits(box, k, -e))) return null;
    if (boxes.some((o) => hits(box, [o.u0, o.v0, o.u1, o.v1], gap))) return null;
    const can = reached([...boxes, b]);
    if (!can) return null;
    for (const o of [...boxes, b]) if (o.key !== 'chair' && o.key !== 'rocker' && !stands(o).some(([u, v]) => can(u, v))) return null;
    boxes.push(b);
    return b;
  };
  // against a wall, its back to it: `t` along the wall, `off` out from it
  const against = (key, wall, t, off = 0, low = false) => {
    const d = KIT[key][2], g = WALL_GAP + off + d / 2;
    return wall === 'D' ? tryBox(key, [t, g], [0, 1], 0, 0.06, low) : wall === 'F' ? tryBox(key, [t, V - g], [0, -1], 0, 0.06, low)
      : wall === 'S0' ? tryBox(key, [g, t], [1, 0], 0, 0.06, low) : tryBox(key, [U - g, t], [-1, 0], 0, 0.06, low);
  };
  const lengthOf = (wall) => (wall === 'D' || wall === 'F' ? U : V);
  /** Slide a piece along a wall from `from` toward `to` (fractions of the wall) to the first place it fits. */
  const slide = (key, wall, from, to, off = 0, low = false) => {
    const w = KIT[key][1], L = lengthOf(wall), lo = WALL_GAP + w / 2, hi = L - WALL_GAP - w / 2;
    if (hi < lo) return null;
    const a = Math.min(hi, Math.max(lo, from * L)), b = Math.min(hi, Math.max(lo, to * L)), steps = Math.ceil(Math.abs(b - a) / STEP_M);
    for (let i = 0; i <= steps; i++) {
      const got = against(key, wall, steps ? a + (b - a) * i / steps : a, off, low);
      if (got) return got;
    }
    return null;
  };

  // --- the arrangement, from the number ---------------------------------------------------
  const h = hash(`${salt}/${room.id}`), bit = (k, m) => (h >>> k) % m;
  const [mode0, side0] = BEDS[(n + salt.length) % BEDS.length];
  const S = (k) => (k ? 'S1' : 'S0');
  // a side wall runs from the door's end (0) to the far end (1); the door's and far walls from
  // the bed's side (0) to the other (1)
  const across = (side, t) => (side ? 1 - t : t);
  const small = U * V < 16, large = U * V > 34, narrow = U < 3.2;
  const beds = [];
  const bedBy = (mode, side) => {
    const key = small ? 'single' : 'bed';
    if (mode === 'side_far') return slide(key, S(side), 1, 0.35);
    if (mode === 'side_mid') return slide(key, S(side), 0.5, 0.8) ?? slide(key, S(side), 0.5, 0.3);
    // its head to the far wall: between the windows where the pier takes it, else in the corner
    if (mode === 'far') return slide(key, 'F', 0.5, across(side, 0)) ?? slide('single', 'F', across(side, 0), 0.5);
    if (mode === 'door') return slide(key, 'D', across(side, 0), 0.5) ?? slide('single', 'D', across(side, 0), 0.5);
    // where no pier takes it: in the far corner, stood off the wall clear of the drapes
    if (mode === 'far_off') return slide('single', 'F', across(side, 0), 0.5, 0.3, true);
    if (mode === 'twin') {
      const first = slide('single', S(side), 1, 0.3);
      if (!first) return null;
      beds.push(first);
      // the second beside it down the same wall, a table's width off; else across the room
      const t = first.at[1] / V;
      return slide('single', S(side), t - 1.75 / V, 0.2) ?? slide('single', S(1 - side), 1, 0.3) ?? first;
    }
    return null;
  };
  let mode = mode0, side = side0, bed = null;
  // a narrow chamber takes its bed along a side wall, never across the room
  const ways = [[mode0, side0], [mode0, 1 - side0], ['side_far', side0], ['side_far', 1 - side0], ['side_mid', side0], ['door', side0], ['door', 1 - side0]];
  for (const [m, s] of narrow ? [[n % 2 ? 'far' : 'door', side0], ['far', 1 - side0], ['door', side0], ['door', 1 - side0], ['far_off', side0], ['far_off', 1 - side0]] : [...ways, ['far_off', side0]]) {
    beds.length = 0;
    bed = bedBy(m, s);
    if (bed) { mode = m; side = s; if (!beds.includes(bed)) beds.push(bed); break; }
  }
  if (!bed) return { seats: [], fittings: [] };
  const twin = beds.length === 2;
  const other = S(1 - side), same = S(side);
  // the washstand: by the bed, across from it, or in a corner of the far or the door's wall
  const washAt = [
    () => slide('washstand', same, 1, 0) ?? slide('washstand', other, 1, 0),
    () => slide('washstand', other, 1, 0),
    () => slide('washstand', 'F', across(side, 1), across(side, 0)) ?? slide('washstand', other, 1, 0),
    () => slide('washstand', other, 0, 1) ?? slide('washstand', same, 0, 1),
  ];
  const wash = washAt[bit(0, 4)]() ?? slide('washstand', other, 0.5, 1) ?? slide('washstand', same, 0, 1);
  // a wardrobe, a bureau, or in a large chamber both
  const want = large ? 2 : small ? 3 : bit(2, 3);   // 0 wardrobe, 1 bureau, 2 both, 3 a bureau if it fits
  let wardrobe = null, bureau = null;
  if (want === 0 || want === 2) {
    // not hard by the door, where it would be the first thing met
    wardrobe = [() => slide('wardrobe', other, 0.4, 1), () => slide('wardrobe', 'D', across(side, 1), across(side, 0)) ?? slide('wardrobe', other, 0.4, 1),
      () => slide('wardrobe', same, 0.4, 1) ?? slide('wardrobe', other, 0.4, 1)][bit(4, 3)]() ?? slide('wardrobe', other, 0.4, 0);
  }
  if (want !== 0) {
    bureau = [() => slide('bureau', other, 0.55, 1) ?? slide('bureau', other, 0.55, 0), () => slide('bureau', 'F', 0.5, across(side, 1)) ?? slide('bureau', other, 1, 0),
      () => slide('bureau', same, 0, 1) ?? slide('bureau', other, 0.5, 0)][bit(6, 3)]();
  }
  if (!wardrobe && !bureau) bureau = slide('bureau', other, 0, 1) ?? slide('bureau', same, 0, 1);
  // a trunk: at the foot of the bed, or along a wall by the door
  let trunk = null;
  if (bit(8, 3) !== 0 || large) {
    const b = beds[0], foot = [b.at[0] + b.f[0] * (b.d / 2 + 0.33), b.at[1] + b.f[1] * (b.d / 2 + 0.33)];
    trunk = (bit(10, 2) ? tryBox('trunk', foot, b.f) : null) ?? slide('trunk', other, 0, 0.6) ?? slide('trunk', same, 0, 0.6) ?? slide('trunk', 'D', across(side, 1), across(side, 0));
  }
  // a small table: between two beds, by the window, or beside the bed; and its chair
  let table = null, chair = null;
  if (twin && beds[0].f[0] === beds[1].f[0] && beds[0].at[0] === beds[1].at[0]) {
    table = against('table', same, (beds[0].at[1] + beds[1].at[1]) / 2);
  }
  const tableWay = bit(11, 3);
  if (!table && (tableWay !== 0 || large)) {
    // in the light of a window, clear of its drapes; or against the wall across from the bed
    const light = () => { for (const w of windows) { const t = against('table', w.wall, (w.lo + w.hi) / 2, 0.28); if (t) return t; } return null; };
    table = tableWay === 1 ? light() ?? slide('table', other, 0.8, 0.3) : slide('table', other, 0.75, 0.3) ?? light();
  }
  if (table && !twin) {
    // the chair drawn up at the table's side, turned to it
    const t = table, su = -t.f[1], sv = t.f[0];
    for (const k of bit(13, 2) ? [1, -1] : [-1, 1]) {
      chair = tryBox('chair', [t.at[0] + su * k * (t.w / 2 + 0.32), t.at[1] + sv * k * (t.w / 2 + 0.32)], [-su * k, -sv * k]);
      if (chair) break;
    }
  }
  chair ??= slide('chair', other, 0.45, 0.9) ?? slide('chair', same, 0.3, 0.9) ?? slide('chair', 'D', across(side, 1), across(side, 0));
  // a rocker turned to the window, where there is floor for it
  let rocker = null;
  if (!small && (bit(14, 2) || large)) {
    const turn = bit(15, 2) ? 28 : -28;
    for (const [fu, fv] of [[across(side, 0.72), 0.72], [across(side, 0.3), 0.7], [across(side, 0.7), 0.5], [0.5, 0.55]]) {
      rocker = tryBox('rocker', [fu * U, fv * V], [0, 1], turn, 0.3);
      if (rocker) break;
    }
  }
  // a large chamber takes a second chair by the door's wall
  if (large) slide('chair', 'D', across(side, 0), across(side, 1));

  // --- written out: the seats, then what lies and stands on them ---------------------------
  const rec = { grade: 'reconstructed', sources: [], basis: 'reconstructed' };
  const count = new Map();
  const seats = boxes.map((b) => {
    const k = (count.get(b.piece) ?? 0) + 1;
    count.set(b.piece, k);
    b.id = `${room.id}_${b.piece}${k}`;
    return { id: b.id, room: room.id, group: 'authored', piece: b.piece, anchor: b.key === 'rocker' ? 'centre' : 'wall', at: world(...b.at), floor_m: floor,
      facing_deg: facing(...b.f), footprint: [b.w, b.d], height_m: b.h, blocks: true, tags: [...b.tags], ...rec };
  });
  const fittings = [];
  const fit = (piece, layer, place, host, at, base_m, footprint, height_m, tags, material, more = {}) => fittings.push({
    id: `${room.id}_d_${piece}${fittings.filter((x) => x.piece === piece).length + 1}`, room: room.id, layer, piece, place, at: world(...at), floor_m: floor,
    base_m, facing_deg: facing(...(more.f ?? host.f)), footprint, height_m, ...(host ? { on: host.id } : {}), blocks: false, tags, ...rec, material, ...(more.also ? { also: more.also } : {}) });
  const off = (b, along, out) => [b.at[0] - b.f[1] * along + b.f[0] * out, b.at[1] + b.f[0] * along + b.f[1] * out];
  const glass = (b) => fit('looking_glass', 'wall', 'over', b, off(b, 0, -b.d / 2), b.h + 0.15, [0.5, 0.03], 0.7, ['looking_glass', 'glass', 'frame'], 'grained_wood', { also: ['mirror_glass'] });
  for (const b of beds) {
    fit('coverlet', 'textile', 'cover', b, b.at, 0.6, [r3(b.w - 0.1), 1.85], 0.02, ['coverlet', 'wool', 'textile'], 'wool_ingrain');
    // a rug where one steps out: on the side with the more floor
    if (bit(16, 2) && !twin) {
      const k = [1, -1].map((s) => off(b, s * (b.w / 2 + 0.42), 0.1)).find(([u, v]) => u > 0.5 && u < U - 0.5 && v > 0.5 && v < V - 0.5
        && !boxes.some((o) => o !== b && hits([u - 0.3, v - 0.3, u + 0.3, v + 0.3], [o.u0, o.v0, o.u1, o.v1])));
      if (k) fit('bedside_rug', 'textile', 'front', b, k, 0, [0.6, 1.1], 0.01, ['rug', 'wool', 'textile'], 'wool_ingrain');
    }
  }
  if (wash) {
    fit('pitcher_basin', 'small', 'on', wash, off(wash, 0.12, -0.02), wash.h, [0.4, 0.35], 0.3, ['pitcher', 'basin', 'earthenware'], 'earthenware');
    fit('towel', 'textile', 'cover', wash, off(wash, -0.26, 0), wash.h, [0.28, 0.35], 0.01, ['towel', 'linen', 'textile'], 'linen');
    if (!bureau) glass(wash);
  }
  if (bureau) {
    glass(bureau);
    fit('candlestick', 'small', 'on', bureau, off(bureau, bit(17, 2) ? 0.33 : -0.33, 0.05), bureau.h, [0.12, 0.12], 0.3, ['candlestick', 'candle', 'brass'], 'brass');
  }
  if (table) fit('candlestick', 'small', 'on', table, off(table, 0.12, 0), table.h, [0.12, 0.12], 0.3, ['candlestick', 'candle', 'brass'], 'brass');
  // a print or two on wall nothing stands against: clear of windows, doors, the leaf and tall pieces
  const taken = { D: [...hungClear.D], F: [...hungClear.F], S0: [...hungClear.S0], S1: [...hungClear.S1] };
  for (const b of boxes) {
    const tall = b.bed || b.h > 1.0 || b === wash || b === bureau;
    if (!tall) continue;
    if (b.v0 < 0.8) taken.D.push([b.u0 - 0.2, b.u1 + 0.2]);
    if (b.v1 > V - 0.8) taken.F.push([b.u0 - 0.2, b.u1 + 0.2]);
    if (b.u0 < 0.8) taken.S0.push([b.v0 - 0.2, b.v1 + 0.2]);
    if (b.u1 > U - 0.8) taken.S1.push([b.v0 - 0.2, b.v1 + 0.2]);
  }
  let prints = 0;
  for (const wall of bit(18, 2) ? [other, same, 'D'] : [same, other, 'D']) {
    if (prints >= 2) break;
    const L = lengthOf(wall), wants = [0.5, 0.35, 0.65, 0.22, 0.78].map((t) => t * L);
    const t = wants.find((c) => c > 0.5 && c < L - 0.5 && !taken[wall].some(([a, b]) => c + 0.3 > a && c - 0.3 < b));
    if (t === undefined) continue;
    const [at, f] = wall === 'D' ? [[t, 0.025], [0, 1]] : wall === 'S0' ? [[0.025, t], [1, 0]] : [[U - 0.025, t], [-1, 0]];
    fit('framed_print', 'wall', 'wall', null, at, 1.35, [0.5, 0.03], 0.6, ['print', 'frame', 'paper'], 'grained_wood', { f, also: ['paper_print'] });
    taken[wall].push([t - 0.6, t + 0.6]);
    prints++;
  }
  return { seats, fittings };
}

/**
 * Sets out every guest chamber of a hotel's plan (rooms `guest_<number>` of kind `chamber`): their
 * furniture into `plan.seats`, what lies and stands on it into `plan.fittings`. A chamber with
 * seats is left alone by the furnisher (furnish.mjs), and its `use` names the dressing family
 * whose rooms bring their own dressing (dress.mjs `audience`), so nothing is laid twice.
 */
export function setOutGuestChambers(plan) {
  for (const room of plan.rooms) {
    if (room.kind !== 'chamber' || numberOf(room.id) === null) continue;
    const { seats, fittings } = setOut(plan, room, plan.building ?? '');
    if (!seats.length) continue;
    room.use = { furnishing: [], dressing: 'audience' };
    plan.seats.push(...seats);
    plan.fittings.push(...fittings);
  }
  return plan;
}
