/**
 * landmark-openings.js — the windows, doors and trim of a landmark's walls (Kevin 2026-12-06).
 *
 * The owner, 2026-12-06, on the 1871 Metropolitan Hall at LaSalle and Randolph seen from Couch
 * Place: "this does not look right it is a big block prevent those kinds of things from
 * happening". The context cities' landmarks (landmarks.js) were drawn as their plain masses:
 * a hall, a hotel, a mill or a church stood as a box of brick with no window, door or sill, and
 * a visitor walking up to one met a blank wall twenty metres high.
 *
 * So every wall of a landmark is opened at load, here, from two things the builder
 * (tools/build_landmarks.py) writes on its record:
 *
 *  * `facade` — a front read from a picture of it (Metropolitan Hall from Hesler's 1858 view
 *    from the Court House cupola): its storeys, the style of each, its bays on each face and
 *    which faces show which storeys.
 *  * `wall_class` — for every other landmark, the period's common pattern for its kind: a
 *    business block or hotel (sash windows in even rows over a ground storey of shop fronts), a
 *    house, a church (tall windows down the nave, a door in the front), a works (segmental
 *    windows, freight doors), a shed (doors and a high row of lights), an elevator, an ice house
 *    (loading hatches). Reconstructed: L-landmark-openings, recorded in docs/LIBERTIES.md.
 *
 * Each opening is a few thin boxes laid a little proud of the wall (frame, glass, meeting rail,
 * lintel, sill; a shop front's iron frame and transom; a door's leaf and fanlight), so the parts
 * are the landmarks' own [shape, dx, dz, y0, w, h, d, material] and burn, pick and fade with the
 * landmark. A thin box is drawn by its two broad faces alone (landmarks.js), four triangles.
 * At `light` only the glass and the doors are laid; their sashes and stone trim are left off.
 *
 * Pure: no three.js, so the gate (tools/test_landmark_bare_walls.mjs) runs the same code.
 */

/** Materials a wall is built of: a face of one of these must show openings (the gate). */
export const WALL_MATS = new Set(['brick', 'brick_red', 'brick_dark', 'brick_cream', 'stone_pale', 'stone_grey', 'stone_dark', 'frame_white', 'timber_grey']);
/** Materials an opening is drawn in: glass, a door's leaf. */
export const OPENING_MATS = new Set(['glass_dark', 'glass_church', 'door_wood']);
/** Pieces left off at `light`: the sash frames and bars, the stone and painted trim, the shop fronts' iron. */
export const TRIM_MATS = new Set(['sash', 'trim_stone', 'trim_grey', 'trim_white', 'trim_dark', 'iron_shop', 'lead']);
/** T-4147: materials the openings wear that the builder's palette (data/landmarks/<scene>.json
 *  `materials`) does not carry: a church's leaded glass, seen from outside by day (grey-green,
 *  not the black of an unlit sash), and its lead and saddle bars. landmarks.js reads these after
 *  the record's own palette. Reconstructed (L-church-lights-4147). */
export const OPENING_PALETTE = Object.freeze({ glass_church: '#4a5855', lead: '#34373a' });

/** A face the gate holds to: this wide and this tall at least. */
export const BARE_FACE_MIN_SPAN_M = 8;
export const BARE_FACE_MIN_H_M = 4;
/** Along a face the gate holds to, no stretch wider than this without an opening. */
export const BARE_RUN_MAX_M = 14;
/** A face taller than this must have openings in its upper half as well as at its foot. */
export const BARE_TALL_M = 9;

const PIECE_SHAPES = new Set(['box', 'arch', 'parch']);
const T = 0.1;                                   // every opening piece's thickness off the wall
const OFF = { ring: 0.045, frame: 0.06, trim: 0.07, glass: 0.1, bar: 0.145 };   // how far out its middle stands

/** The trim a wall wears round its openings. */
function trimOf(mat) {
  if (mat === 'frame_white') return 'trim_white';
  if (mat === 'timber_grey') return 'trim_dark';
  if (mat.startsWith('stone')) return 'trim_grey';
  return 'trim_stone';
}

/** The four upright faces of a box part, in the landmark's frame: outward axis and sign, the
 *  plane, the centre along it, its span, its foot and its height. */
export function boxFaces(p) {
  const [, dx, dz, y0, w, h, d] = p;
  return [
    { side: '+x', axis: 'x', sign: 1, plane: dx + w / 2, c: dz, span: d, y0, h },
    { side: '-x', axis: 'x', sign: -1, plane: dx - w / 2, c: dz, span: d, y0, h },
    { side: '+z', axis: 'z', sign: 1, plane: dz + d / 2, c: dx, span: w, y0, h },
    { side: '-z', axis: 'z', sign: -1, plane: dz - d / 2, c: dx, span: w, y0, h },
  ];
}

/*
 * The low-power PC, 2026-12-17: the 1904 stock-yard pens (thousands of parts) took 1 s here in the
 * cloud and 3-20 s on the PC, in one task, because every face and every opening scanned every part.
 * Parts are found through a grid of their footprints instead (same answers, same order).
 */
const CELL = 4;
let grids = new WeakMap(); // parts array -> { boxes: Map cell -> [part index], pieces: Map, n }
function gridOf(parts) {
  let g = grids.get(parts);
  if (!g) { g = { boxes: new Map(), pieces: new Map(), n: 0 }; grids.set(parts, g); }
  // `out` grows as openings are laid: index what was added since the last look
  for (; g.n < parts.length; g.n += 1) {
    const q = parts[g.n];
    const [shape, qx, qz, , qw, , qd, mat] = q;
    if (shape === 'box' && !OPENING_MATS.has(mat) && !TRIM_MATS.has(mat) && mat !== 'sash') {
      for (let i = Math.floor((qx - qw / 2) / CELL); i <= Math.floor((qx + qw / 2) / CELL); i += 1) {
        for (let j = Math.floor((qz - qd / 2) / CELL); j <= Math.floor((qz + qd / 2) / CELL); j += 1) {
          const k = `${i},${j}`; let a = g.boxes.get(k); if (!a) g.boxes.set(k, a = []); a.push(g.n);
        }
      }
    }
    if (PIECE_SHAPES.has(shape) && OPENING_MATS.has(mat)) {
      const k = `${Math.floor(qx / CELL)},${Math.floor(qz / CELL)}`; let a = g.pieces.get(k); if (!a) g.pieces.set(k, a = []); a.push(g.n);
    }
  }
  return g;
}
/** Indices of a grid's entries in the cells over x0..x1, z0..z1, in part order. */
function near(cells, x0, x1, z0, z1) {
  const found = [];
  for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i += 1) {
    for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j += 1) {
      const a = cells.get(`${i},${j}`); if (a) found.push(...a);
    }
  }
  return found.length > 1 ? [...new Set(found)].sort((m, n) => m - n) : found;
}

/** Is the point (x, y, z) of the landmark's frame inside a box part other than `skip`? */
function inside(parts, skip, x, y, z) {
  for (const i of near(gridOf(parts).boxes, x, x, z, z)) {
    const q = parts[i];
    if (q === skip) continue;
    const [, qx, qz, qy, qw, qh, qd] = q;
    if (Math.abs(x - qx) < qw / 2 && Math.abs(z - qz) < qd / 2 && y > qy && y < qy + qh) return true;
  }
  return false;
}

/** A thin piece on a face: `a` along it from its centre line, `y` its foot, w x h its size.
 *  `shape` is 'box', or an arch's head over its springing line: 'arch' (round, `h` its rise)
 *  or 'parch' (pointed). An arch's record ends with the way out of its wall along its thin axis
 *  (+1 or -1): landmarks.js draws the curve's outward face alone, in ARCH_FINE's chords. A box's
 *  ends with +-1 out along x or +-2 along z where its wall is proved behind it (wayOut). */
function piece(out, f, a, y, w, h, off, mat, shape = 'box') {
  if (w <= 0.01 || h <= 0.01) return;
  const n = f.plane + f.sign * off;
  const r = (v) => Math.round(v * 1000) / 1000;
  const rec = f.axis === 'x' ? [shape, r(n), r(f.c + a), r(y), T, r(h), r(w), mat] : [shape, r(f.c + a), r(n), r(y), r(w), r(h), T, mat];
  rec.push(shape !== 'box' || f.axis === 'x' ? f.sign : 2 * f.sign);   // a box's is kept only where wayOut proves it
  out.push(rec);
}

/**
 * The chords of an arch head: `round` across the whole half circle, `pointed` up each of the two
 * arcs. ARCH_PLAIN is the outline both of a head's faces were drawn in (a round head on five
 * chords, 36 degrees a chord). The owner, 2026-12-20: "anything that's supposed to be rounded and
 * is faceted blocky, please improve the fidelity of it": a head's back face lies against its wall,
 * a few centimetres off it and never seen, so landmarks.js draws the outward face alone and the
 * triangles the back took go to the curve. ARCH_FINE is that outline: a round head's one face on
 * nine chords is the eight triangles its two faces on five were; a pointed head's on five chords a
 * side is nine where its two on three were ten. No triangle more at any tier.
 */
export const ARCH_PLAIN = Object.freeze({ round: 5, pointed: 3 });
export const ARCH_FINE = Object.freeze({ round: 9, pointed: 5 });

/** An ARCH_FINE head's triangles, its far form's (every second chord) first, `far` of them; the rest
 *  fill in the curve and are drawn near alone (landmarks.js OPENING_NEAR_M). */
const FAR_HEAD = Object.fromEntries([['arch', [0, 2, 4, 5, 7, 9]], ['parch', [0, 2, 4, 5, 6, 8, 10]]].map(([shape, keep]) => [shape, {
  far: keep.length - 2,
  tris: [...keep.slice(2).map((k, i) => [0, keep[i + 1], k]), ...keep.slice(1).flatMap((k, i) => (k - keep[i] > 1 ? [[keep[i], keep[i] + 1, k]] : []))],
}]));
export const farHead = (shape) => FAR_HEAD[shape];

/**
 * The 1871 smooth sweep, round 3: WHAT IS NEVER SEEN IS NOT DRAWN. An opening's flat piece was drawn
 * by both broad faces, the back one centimetres off its wall and turned to it. Its back is left off
 * where one wall box is proved behind the whole of it: the wall's face within BACK_GAP_M of the
 * piece's back, and the wall running on BACK_MARGIN_M past the piece on every side (but the ground),
 * so no eye outside the wall looks in behind it. A piece the proof fails (one past its wall's edge)
 * loses its way out here and keeps both faces.
 */
export const BACK_GAP_M = 0.1;
export const BACK_MARGIN_M = 0.3;
export function wayOut(parts, q) {
  const [, x, z, y, w, h, d, , way] = q; const alongX = Math.abs(way) === 1; const sign = Math.sign(way);
  const [c, a, len] = alongX ? [x, z, d] : [z, x, w];
  return near(gridOf(parts).boxes, x - 0.3, x + 0.3, z - 0.3, z + 0.3).some((i) => {
    const b = parts[i]; if (!WALL_MATS.has(b[7])) return false;
    const [bc, bh, ba, bl] = alongX ? [b[1], b[4] / 2, b[2], b[6] / 2] : [b[2], b[6] / 2, b[1], b[4] / 2];
    return bh > 0.1 && Math.abs(c - sign * T / 2 - (bc + sign * bh)) <= BACK_GAP_M + 1e-6
      && Math.abs(a - ba) + len / 2 + BACK_MARGIN_M <= bl && y + h + BACK_MARGIN_M <= b[3] + b[5]
      && (b[3] < 0.5 || y - BACK_MARGIN_M >= b[3]);
  });
}

/**
 * The faces of a landmark's own boxes that no eye can see, a bit mask a part (1 top, 2 foot, 4 -z,
 * 8 +z, 16 -x, 32 +x): a face lying wholly inside, or flat against, one other solid box (a rail's end
 * in its post, a window slot's back in its wall), and the lid under a gable of its own size. Never a
 * stone or brick mass's walls: after the fire a ruin's are broken off, and one stands open to another.
 */
export function hiddenFaces(parts) {
  const g = gridOf(parts).boxes; const E = 0.001;
  const gables = parts.filter((q) => q[0] === 'gable');
  return parts.map((p) => {
    if (p[0] !== 'box') return 0;
    const [, x, z, y, w, h, d, mat] = p;
    let out = gables.some((q) => Math.abs(q[1] - x) < E && Math.abs(q[2] - z) < E && Math.abs(q[3] - y - h) < E && q[4] >= w - E && q[6] >= d - E
      && q[4] / 2 > 0.55 * Math.hypot(q[4] / 2, q[5])) ? 1 : 0;
    if (/^(brick|stone)/.test(mat) || /^(lumber_pile|stock_goods)/.test(mat)) return out;
    const X = [x - w / 2, x + w / 2]; const Y = [y, y + h]; const Z = [z - d / 2, z + d / 2];
    const beside = near(g, X[0] - E, X[1] + E, Z[0] - E, Z[1] + E).map((i) => parts[i]).filter((b) => b !== p && !NOT_A_BOX.test(b[7]));
    const inOne = (x0, x1, y0, y1, z0, z1) => beside.some((b) => x0 >= b[1] - b[4] / 2 - 1e-6 && x1 <= b[1] + b[4] / 2 + 1e-6
      && z0 >= b[2] - b[6] / 2 - 1e-6 && z1 <= b[2] + b[6] / 2 + 1e-6 && y0 >= b[3] - 1e-6 && y1 <= b[3] + b[5] + 1e-6);
    if (inOne(...X, Y[1], Y[1] + E, ...Z)) out |= 1;
    if (inOne(...X, Y[0] - E, Y[0], ...Z)) out |= 2;
    if (inOne(...X, ...Y, Z[0] - E, Z[0])) out |= 4;
    if (inOne(...X, ...Y, Z[1], Z[1] + E)) out |= 8;
    if (inOne(X[0] - E, X[0], ...Y, ...Z)) out |= 16;
    if (inOne(X[1], X[1] + E, ...Y, ...Z)) out |= 32;
    return out;
  });
}
/** Parts that hide nothing: landmarks.js sets them out as something other than their own box, leaves them off at Light (the stock), or a fire empties them. */
const NOT_A_BOX = /^(lumber_pile|stock_|glass_|timber_slide|iron_slide_track)/;

/** An arch head's outline across its width (s, -w/2..w/2) and up its rise (t, 0..h), as a convex
 *  polygon from one springing point over the crown to the other: a round head on `chords.round`
 *  chords, a pointed one as two arcs struck from the opposite springing points, `chords.pointed`
 *  chords each. */
export function archOutline(shape, w, h, chords = ARCH_PLAIN) {
  const half = w / 2; const pts = [];
  if (shape === 'parch') {
    // each side an arc of radius w about the opposite springing point, scaled to the rise
    const n = chords.pointed;
    const at = (k) => { const t = (Math.PI / 3) * (k / n); return [w * (1 - Math.cos(t)), (Math.sin(t) / Math.sin(Math.PI / 3)) * h]; };
    for (let k = 0; k < n; k++) { const [x, y] = at(k); pts.push([half - x, y]); }
    pts.push([0, h]);
    for (let k = n - 1; k >= 0; k--) { const [x, y] = at(k); pts.push([-half + x, y]); }
    return pts;
  }
  const n = chords.round;
  for (let k = 0; k <= n; k++) { const t = (Math.PI * k) / n; pts.push([half * Math.cos(t), h * Math.sin(t)]); }
  return pts;
}

/**
 * One opening of a style at (a, y), w x h, on face f.
 *   sash    a sash window: frame, glass, meeting rail, lintel, sill
 *   arched  the same under a round head (its glass stepped in to the crown)
 *   tall    a church's tall window under a pointed head
 *   shop    a shop front: iron frame, plate glass over a stall riser, transom lights
 *   door    a door: its frame, panelled leaf and fanlight, a lintel
 *   freight a freight or carriage door: frame and boarded leaves
 *   hatch   an ice house's loading hatch: its boarded leaf in a frame
 *   light   a small light high in a shed's wall
 */
function opening(out, f, a, y, w, h, style, trim, light) {
  const keep = (m) => !light || !TRIM_MATS.has(m);
  const put = (aa, yy, ww, hh, off, mat) => { if (keep(mat)) piece(out, f, aa, yy, ww, hh, off, mat); };
  if (style === 'shop') {
    put(a, y, w + 0.2, h + 0.1, OFF.frame, 'iron_shop');
    put(a, y + h * 0.24, w - 0.12, h * 0.56, OFF.glass, 'glass_dark');
    put(a, y + h * 0.84, w - 0.12, h * 0.12, OFF.glass, 'glass_dark');
    put(a, y + h * 0.8, w, 0.08, OFF.bar, 'iron_shop');
    return;
  }
  if (style === 'door') {
    put(a, y, w + 0.24, h + 0.12, OFF.frame, 'sash');
    put(a, y, w - 0.08, h * 0.8, OFF.glass, 'door_wood');
    put(a, y + h * 0.83, w - 0.14, h * 0.14, OFF.glass, 'glass_dark');
    put(a, y + h + 0.12, w + 0.4, 0.26, OFF.trim, trim);
    return;
  }
  if (style === 'freight') {
    put(a, y, w + 0.3, h + 0.15, OFF.frame, trim);
    put(a - w / 4, y, w / 2 - 0.06, h - 0.04, OFF.glass, 'door_wood');
    put(a + w / 4, y, w / 2 - 0.06, h - 0.04, OFF.glass, 'door_wood');
    return;
  }
  if (style === 'hatch') {
    put(a, y, w + 0.2, h + 0.2, OFF.frame, trim);
    put(a, y + 0.04, w - 0.06, h - 0.08, OFF.glass, 'door_wood');
    return;
  }
  if (style === 'lancet') { lancet(out, f, a, y, w, h, trim, light); return; }
  if (style === 'belfry') { belfry(out, f, a, y, w, h, trim, light); return; }
  // a window: frame, glass, rail, sill (and a lintel on the square-headed ones)
  if (style === 'arched' || style === 'tall') {
    const pointed = style === 'tall'; const head = pointed ? 'parch' : 'arch';
    const rise = w * (pointed ? 0.7 : 0.5);
    const spring = h - rise;
    // the frame to the springing line, and its own arched head over it
    put(a, y - 0.07, w + 0.14, spring + 0.07, OFF.frame, 'sash');
    if (keep('sash')) piece(out, f, a, y + spring, w + 0.14, rise + 0.07, OFF.frame, 'sash', head);
    // the arch's ring of brick or stone, behind the frame and standing proud of it all round
    if (keep(trim)) piece(out, f, a, y + spring, w + 0.5, rise + 0.25, OFF.ring, trim, head);
    put(a, y, w - 0.1, spring, OFF.glass, 'glass_dark');
    piece(out, f, a, y + spring, w - 0.1, rise - 0.05, OFF.glass, 'glass_dark', head);
    put(a, y + spring * 0.5, w - 0.1, 0.06, OFF.bar, 'sash');
  } else {
    put(a, y - 0.07, w + 0.14, h + 0.14, OFF.frame, 'sash');
    put(a, y, w - 0.1, h - 0.1, OFF.glass, 'glass_dark');
    put(a, y + h * 0.48, w - 0.1, 0.06, OFF.bar, 'sash');
    if (style !== 'light') put(a, y + h + 0.08, w + 0.32, 0.24, OFF.trim, trim);
  }
  if (style !== 'light') put(a, y - 0.2, w + 0.26, 0.12, OFF.trim, trim);
}

/**
 * T-4147 (the owner's 1871 walk, 2026-12-11, St. James' on Prairie Avenue: "blocky with flat black
 * window holes"). A church's own window, as the Gothic revival of the 1850s and 60s glazed one: a
 * pointed light in a stone (or, on a frame church, painted wood) surround, split by a mullion into
 * two lights whose own pointed heads meet under a small third light in the head (Y-tracery), each
 * light glazed in leaded panes held by iron saddle bars. The tracery is the surround's material,
 * laid flat behind the glass: what shows between the lights IS the stonework. The common pattern of
 * the period's churches, not a reading of this one (L-church-lights-4147).
 */
function lancet(out, f, a, y, w, h, trim, light) {
  const keep = (m) => !light || !TRIM_MATS.has(m);
  const rise = Math.min(h * 0.45, w * 0.8); const spring = h - rise;
  const mw = Math.max(0.1, w * 0.08); const lw = (w - mw) / 2 - 0.07;
  const lc = (lw + mw) / 2;
  // the surround: jambs and the pointed head, standing proud of the wall all round
  if (keep(trim)) {
    piece(out, f, a, y - 0.06, w + 0.34, spring + 0.06, OFF.ring, trim);
    piece(out, f, a, y + spring, w + 0.34, rise + 0.2, OFF.ring, trim, 'parch');
  }
  // the tracery: the whole opening in the surround's stuff, the glass laid over it
  piece(out, f, a, y, w, spring, OFF.frame, trim);
  piece(out, f, a, y + spring, w, rise, OFF.frame, trim, 'parch');
  for (const s of [-1, 1]) {
    const c = a + s * lc;
    piece(out, f, c, y + 0.07, lw, spring - 0.07, OFF.glass, 'glass_church');
    piece(out, f, c, y + spring, lw, rise * 0.5, OFF.glass, 'glass_church', 'parch');
    // the saddle bars across the light, a pane's height apart
    if (keep('lead')) for (let yy = y + 0.55; yy < y + spring - 0.25; yy += 0.55) piece(out, f, c, yy, lw, 0.035, OFF.bar, 'lead');
    // and its lead, a came down the middle of the light
    if (keep('lead')) piece(out, f, c, y + 0.07, 0.03, spring - 0.07, OFF.bar, 'lead');
  }
  // the small light in the head, over the two
  const hw = w * 0.32;
  piece(out, f, a, y + spring + rise * 0.42, hw, 0.12, OFF.glass, 'glass_church');
  piece(out, f, a, y + spring + rise * 0.42 + 0.12, hw, Math.min(rise * 0.4, hw), OFF.glass, 'glass_church', 'parch');
  // the sill
  if (keep(trim)) piece(out, f, a, y - 0.22, w + 0.44, 0.16, OFF.trim, trim);
}

/** T-4147: a belfry's opening, one to a face of the tower: a pointed opening in its surround, the
 *  dark of the bell chamber behind louvre boards set to throw the rain out. */
function belfry(out, f, a, y, w, h, trim, light) {
  const keep = (m) => !light || !TRIM_MATS.has(m);
  const rise = Math.min(h * 0.4, w * 0.7); const spring = h - rise;
  if (keep(trim)) {
    piece(out, f, a, y - 0.06, w + 0.3, spring + 0.06, OFF.ring, trim);
    piece(out, f, a, y + spring, w + 0.3, rise + 0.18, OFF.ring, trim, 'parch');
  }
  piece(out, f, a, y, w, spring, OFF.frame, 'glass_dark');
  piece(out, f, a, y + spring, w, rise, OFF.frame, 'glass_dark', 'parch');
  if (keep('trim_dark')) for (let yy = y + 0.2; yy < y + spring - 0.1; yy += 0.3) piece(out, f, a, yy, w - 0.08, 0.13, OFF.glass, 'trim_dark');
  if (keep(trim)) piece(out, f, a, y - 0.2, w + 0.4, 0.14, OFF.trim, trim);
}

/**
 * T-4147: a church's own lights, as tools/build_landmarks.py's church_parts lays them: dark slots
 * in the nave's side walls (`windows`) and the belfry's openings through the tower. Each is found
 * on the wall face(s) it lies in, and `openingParts` draws it there as a lancet or a belfry
 * opening; landmarks.js leaves the slot itself undrawn (`index`).
 * @returns {{ index: number, f: object, a: number, y: number, w: number, h: number, belfry: boolean }[]}
 */
export function churchLights(L) {
  if (L.dress || (L.wall_class ?? 'block') !== 'church') return [];
  const parts = L.parts ?? [];
  const walls = wallBoxes(parts);
  const out = [];
  parts.forEach((q, index) => {
    if (q[0] !== 'box' || q[7] !== 'glass_dark') return;
    const [, qx, qz, qy, qw, qh, qd] = q;
    for (const box of walls) {
      if (qy >= box[3] + box[5] || qy + qh <= box[3]) continue;
      for (const f of boxFaces(box)) {
        const across = f.axis === 'x' ? [qx, qw] : [qz, qd];
        const along = f.axis === 'x' ? [qz, qd] : [qx, qw];
        if (Math.abs(across[0] - f.plane) > across[1] / 2 + 0.05) continue;
        if (Math.abs(along[0] - f.c) > f.span / 2 - along[1] / 2 + 0.05) continue;
        out.push({ index, f, a: along[0] - f.c, y: qy, w: along[1], h: qh, belfry: across[1] > 0.4 });
      }
    }
  });
  return out;
}

/** Bay centres along a span: `n` bays, each centred in its share. */
function bays(span, n) {
  return Array.from({ length: n }, (_, k) => -span / 2 + (span * (k + 0.5)) / n);
}

/**
 * The rows of openings the period's common pattern of a kind gives a wall `h` tall:
 * [{ y, h, w, style, pitch }], from the wall's foot. `front` is the face a building is entered by.
 */
export function classRows(cls, h, face) {
  const front = face.side === '-z';
  const rows = [];
  if (cls === 'church') {
    if (h < 4) return rows;
    const long = face.long;
    if (long) rows.push({ y: h * 0.25, h: h * 0.55, w: 1.5, style: 'lancet', pitch: 5.5 });
    else {
      rows.push({ y: h * 0.3, h: h * 0.5, w: 1.6, style: 'lancet', pitch: Math.max(4, face.span / 2.2), flank: true });
      if (front) rows.push({ y: 0.15, h: Math.min(3.4, h * 0.5), w: 1.8, style: 'door', pitch: 1e9 });
    }
    return rows;
  }
  if (cls === 'house') {
    const n = Math.max(1, Math.round(h / 3.3)); const sh = h / n;
    for (let k = 0; k < n; k++) rows.push({ y: k * sh + sh * 0.25, h: Math.min(2.0, sh * 0.56), w: 0.95, style: 'sash', pitch: 3.0 });
    if (front) rows[0] = { ...rows[0], door: { w: 1.1, h: Math.min(2.6, sh * 0.8), y: 0.1 } };
    return rows;
  }
  if (cls === 'works' || cls === 'elevator') {
    const lofty = cls === 'elevator';
    if (h <= 9.5 && !lofty) {
      rows.push({ y: Math.max(1.0, h * 0.28), h: Math.min(3.2, h * 0.45), w: 1.5, style: 'arched', pitch: 3.8, freight: face.long ? 4 : 0 });
      return rows;
    }
    const sh = lofty ? 6 : 4.2; const n = Math.max(1, Math.floor(h / sh));
    for (let k = 0; k < n; k++) rows.push({ y: k * (h / n) + (h / n) * (lofty ? 0.45 : 0.3), h: lofty ? 1.3 : Math.min(2.6, (h / n) * 0.55), w: lofty ? 0.9 : 1.4, style: lofty ? 'light' : 'arched', pitch: lofty ? 8 : 3.6, freight: k === 0 && face.long ? (lofty ? 2 : 4) : 0 });
    return rows;
  }
  if (cls === 'shed') {
    rows.push({ y: 0.05, h: Math.min(4.2, h * 0.55), w: 3.6, style: 'freight', pitch: 12 });
    if (h > 5) rows.push({ y: h * 0.72, h: Math.min(1.2, h * 0.14), w: 1.2, style: 'light', pitch: 6 });
    return rows;
  }
  if (cls === 'icehouse') {
    const n = Math.max(1, Math.floor(h / 3.5));
    for (let k = 0; k < n; k++) rows.push({ y: k * (h / n) + 0.3, h: 1.6, w: 1.4, style: k ? 'hatch' : 'freight', pitch: 8 });
    return rows;
  }
  // a business block, hotel, hall, college or convent: a taller ground storey (shop fronts on a
  // block's front), then storeys of sash windows to a frieze under the cornice
  if (h < 7) {
    rows.push({ y: h * 0.28, h: h * 0.45, w: 1.1, style: 'sash', pitch: 2.9 });
    if (front) rows[0] = { ...rows[0], door: { w: 1.4, h: Math.min(2.8, h * 0.7), y: 0.1 } };
    return rows;
  }
  const g = Math.min(4.8, Math.max(3.8, h * 0.26)); const top = h - 0.9;
  const n = Math.max(1, Math.round((top - g) / 3.9)); const sh = (top - g) / n;
  const shops = front && cls === 'shops';
  rows.push(shops ? { y: 0.25, h: g - 0.8, w: 2.4, style: 'shop', pitch: 2.9, door: { w: 1.4, h: g - 1.0, y: 0.1, style: 'door' } }
    : { y: g * 0.3, h: g * 0.5, w: 1.2, style: 'sash', pitch: 2.9, door: front ? { w: 1.6, h: Math.min(3.4, g - 0.6), y: 0.1 } : null });
  for (let k = 0; k < n; k++) rows.push({ y: g + k * sh + sh * 0.24, h: Math.min(2.6, sh * 0.6), w: 1.15, style: k === n - 1 && n > 2 ? 'arched' : 'sash', pitch: 2.9 });
  return rows;
}

/** The wall boxes of a landmark: its upright masses of a wall material. */
function wallBoxes(parts) {
  return parts.filter((p) => p[0] === 'box' && WALL_MATS.has(p[7]) && p[5] >= 2.4 && p[4] >= 1 && p[6] >= 1);
}

/** Does face f already have an opening laid on it (a landmark's own windows, as church_parts lays them)? */
function faceOpenings(parts, f) {
  // a piece on this face stands within 0.5 m of its plane (thin, at most 0.4 m, and 0.3 m off) and
  // its centre within the face's span: only the cells over that strip can hold one
  const lo = f.plane - 0.5, hi = f.plane + 0.5, a0 = f.c - f.span / 2, a1 = f.c + f.span / 2;
  const g = gridOf(parts);
  const cand = f.axis === 'x' ? near(g.pieces, lo, hi, a0, a1) : near(g.pieces, a0, a1, lo, hi);
  return cand.map((i) => parts[i]).filter((q) => {
    const [, qx, qz, qy, qw, qh, qd] = q;
    // a piece on this face is thin across it and stands at its plane
    const across = f.axis === 'x' ? qw <= 0.4 && Math.abs(qx - f.plane) <= qw / 2 + 0.3 : qd <= 0.4 && Math.abs(qz - f.plane) <= qd / 2 + 0.3;
    const along = f.axis === 'x' ? qz - f.c : qx - f.c;
    return across && Math.abs(along) < f.span / 2 && qy < f.y0 + f.h && qy + qh > f.y0;
  });
}

/** Lay `rows` along face f of wall box `box`; skip an opening whose place another mass covers. */
function layFace(out, parts, box, f, rows, nBays, trim, light, onlyRows = null, doorBays = null) {
  // openings the landmark already has on this face (a church's or a shop's own windows): a new
  // one that would fall on one of them is not laid
  const had = faceOpenings(parts, f).map((q) => opAt(q, f));
  const clash = (a, y, w, h) => had.some((o) => Math.abs(o.a - a) < (o.w + w) / 2 + 0.3 && o.y < y + h && o.top > y);
  const lay = (a, y, w, h, style) => { if (!clash(a, y, w, h)) opening(out, f, a, y, w, h, style, trim, light); };
  rows.forEach((row, ri) => {
    if (onlyRows && !onlyRows.includes(ri)) return;
    const n = nBays ?? (row.flank ? (f.span >= 10 ? 2 : 1) : Math.max(1, Math.floor((f.span - 1.2) / row.pitch)));
    if (row.pitch >= 1e9) {
      // one opening at the face's middle
      if (!covered(parts, box, f, 0, f.y0 + row.y + row.h / 2)) lay(0, f.y0 + row.y, row.w, row.h, row.style);
      return;
    }
    const at = row.flank && n === 2 ? [-f.span / 4, f.span / 4] : bays(f.span, n);
    const mid = Math.floor((at.length - 1) / 2);
    at.forEach((a, k) => {
      const yMid = f.y0 + row.y + row.h / 2;
      if (covered(parts, box, f, a, yMid)) return;
      const door = row.door && (doorBays ? doorBays.includes(k) : k === mid);
      if (door) { lay(a, f.y0 + row.door.y, row.door.w, row.door.h, row.door.style ?? 'door'); return; }
      if (row.freight && k % row.freight === Math.floor(row.freight / 2) && f.y0 < 0.5) {
        lay(a, f.y0 + 0.05, Math.min(3.2, row.pitch * 0.8), Math.min(3.8, f.h * 0.5), 'freight');
        return;
      }
      lay(a, f.y0 + row.y, row.w, row.h, row.style);
    });
  });
}

/** Where an opening piece stands on face f: along it, its foot, top and width. */
function opAt(q, f) {
  return { a: f.axis === 'x' ? q[2] - f.c : q[1] - f.c, y: q[3], top: q[3] + q[5], w: f.axis === 'x' ? q[6] : q[4] };
}

/**
 * How face f of wall box `box` reads: the 1 m stations along it another mass does not hide
 * (`seen`), the longest run of them with no opening (`run`), and whether a tall face has an
 * opening in its upper half (`upper`). `parts` is everything the landmark draws.
 */
function faceReport(parts, box, f) {
  const seen = [];
  for (let a = -f.span / 2 + 0.5; a <= f.span / 2 - 0.5; a += 1) {
    const ys = [f.y0 + Math.min(2, f.h / 2), f.y0 + f.h * 0.6];
    if (ys.some((y) => !covered(parts, box, f, a, y))) seen.push(a);
  }
  const ops = faceOpenings(parts, f).map((q) => opAt(q, f));
  let run = 0; let worst = 0;
  for (const a of seen) {
    const near = ops.some((o) => Math.abs(o.a - a) <= o.w / 2 + 0.6);
    run = near ? 0 : run + 1; worst = Math.max(worst, run);
  }
  return { seen: seen.length, ops: ops.length, run: worst, upper: ops.some((o) => o.top > f.y0 + f.h * 0.5) };
}

/** What is wrong with face f by the gate's rule, or null. */
function faceFault(parts, box, f) {
  if (f.span < BARE_FACE_MIN_SPAN_M || f.h < BARE_FACE_MIN_H_M) return null;
  const r = faceReport(parts, box, f);
  if (r.seen < BARE_FACE_MIN_SPAN_M) return null;
  if (!r.ops) return 'no opening';
  if (r.run > BARE_RUN_MAX_M) return `${r.run} m with no opening`;
  if (f.h > BARE_TALL_M && !r.upper) return 'no opening in its upper half';
  return null;
}

function covered(parts, box, f, a, y) {
  const x = f.axis === 'x' ? f.plane + f.sign * 0.3 : f.c + a;
  const z = f.axis === 'x' ? f.c + a : f.plane + f.sign * 0.3;
  return inside(parts, box, x, y, z);
}

/**
 * The opening parts of landmark L (not its own parts): an authored `facade` first, then the
 * pattern of its `wall_class` on every wall face of a mass that has none yet. A dressed landmark
 * (landmark-dress.js) makes its own.
 * @param {object} L          a landmark record (data/landmarks/<scene>.json)
 * @param {object} [o]
 * @param {boolean} [o.light] leave the trim off (detail `light`)
 */
export function openingParts(L, { light = false } = {}) {
  if (L.dress) return [];
  grids = new WeakMap(); // fresh each call: a landmark's parts may have changed since
  const parts = L.parts ?? [];
  const out = [];
  const walls = wallBoxes(parts);
  if (!walls.length) return out;
  const fa = L.facade;
  let done = new Set();
  // T-4147: a church's own lights, drawn where its slots were
  for (const c of churchLights(L)) {
    const box = walls.find((b) => boxFaces(b).some((g) => g.side === c.f.side && g.plane === c.f.plane)) ?? walls[0];
    opening(out, c.f, c.a, c.y, c.w, c.h, c.belfry ? 'belfry' : 'lancet', trimOf(box[7]), light);
  }
  if (fa) {
    const box = walls[fa.mass ?? 0] ?? walls[0];
    const trim = fa.trim ?? trimOf(box[7]);
    for (const f of boxFaces(box)) {
      const spec = fa.faces?.[f.side];
      if (!spec) continue;
      const rows = fa.rows.map((r) => ({ ...r, pitch: 1, door: null }));
      // the ground row's doors stand in the bays the facade names, in its door style
      if (spec.doors?.length) rows[0] = { ...rows[0], door: { w: fa.door?.w ?? 1.5, h: fa.door?.h ?? rows[0].h, y: rows[0].y, style: 'door' } };
      // a face may give its ground storey its own row (an alley side's windows), or its own style
      if (spec.ground) rows[0] = typeof spec.ground === 'object' ? { ...spec.ground, pitch: 1, door: rows[0].door && { ...rows[0].door, h: Math.min(rows[0].door.h, spec.ground.h + 0.4) } } : { ...rows[0], style: spec.ground };
      layFace(out, parts, box, f, rows, spec.bays, trim, light, spec.rows ?? null, spec.doors ?? null);
      done.add(`${walls.indexOf(box)}${f.side}`);
    }
  }
  const cls = L.wall_class ?? 'block';
  const mainIdx = walls.reduce((best, p, i) => (p[4] * p[6] > walls[best][4] * walls[best][6] ? i : best), 0);
  walls.forEach((box, bi) => {
    const faces = boxFaces(box);
    const longSpan = Math.max(box[4], box[6]);
    for (const f of faces) {
      if (done.has(`${bi}${f.side}`)) continue;
      if (f.span < 3 || f.h < 2.4) continue;
      if (faceOpenings(out, f).length) continue;
      // a face that already reads as opened (its own windows, as church_parts lays them) is let be
      if (faceOpenings(parts, f).length && !faceFault(parts, box, f)) continue;
      f.long = f.span >= longSpan - 0.01 && box[4] !== box[6];
      // only the main mass is entered from its front; a tower or wing's front takes a door if it is the frontmost
      const rows = classRows(cls, f.h, bi === mainIdx || f.side !== '-z' ? f : { ...f, side: 'side' });
      layFace(out, parts, box, f, rows, null, trimOf(box[7]), light);
    }
  });
  // the frontmost mass at the ground takes a door if none was laid on its front
  const grounded = walls.filter((p) => p[3] < 0.5 && p[4] >= 2.5);
  if (grounded.length && cls !== 'shed') {
    const fm = grounded.reduce((a, b) => (b[2] - b[6] / 2 < a[2] - a[6] / 2 ? b : a));
    const f = boxFaces(fm)[3];
    const hasDoor = [...parts, ...out].some((q) => q[7] === 'door_wood' && Math.abs(q[2] - f.plane) < 0.5 && Math.abs(q[1] - f.c) < f.span / 2);
    if (!hasDoor && !covered(parts, fm, f, 0, 1.5)) {
      const dh = Math.min(3.2, fm[5] * 0.55);
      // clear any window laid over the door's place
      for (let i = out.length - 1; i >= 0; i--) {
        const q = out[i];
        if (Math.abs(q[2] - f.plane) < 0.5 && Math.abs(q[1] - f.c) < 1.3 && q[3] < dh + 0.5) out.splice(i, 1);
      }
      opening(out, f, 0, 0.1, Math.min(1.8, fm[4] * 0.4), dh, 'door', trimOf(fm[7]), light);
    }
  }
  for (const q of out) if (q[0] === 'box' && !wayOut(parts, q)) q.length = 8;
  return out;
}

/**
 * The gate's reading of a landmark: every upright face of a wall mass at least
 * BARE_FACE_MIN_SPAN_M wide and BARE_FACE_MIN_H_M tall, not hidden behind another of its masses,
 * with what is wrong with it: no opening at all, a stretch along it wider than BARE_RUN_MAX_M
 * with none, or (a face over BARE_TALL_M) none in its upper half. A face the record names
 * in `blank_faces` (with its reason) is let be.
 */
export function bareFaces(L, all) {
  const bad = [];
  if (L.dress) return bad;
  const parts = all ?? [...(L.parts ?? []), ...openingParts(L)];
  grids = new WeakMap();
  for (const box of wallBoxes(parts)) {
    for (const f of boxFaces(box)) {
      if (L.blank_faces?.[f.side]) continue;
      const why = faceFault(parts, box, f);
      if (why) bad.push({ side: f.side, span: f.span, h: f.h, why });
    }
  }
  return bad;
}
