/** Numeric span floors, shared by walking, routing, anchors and human roots.
 * Scalar-only decks retain the previous descriptor and height exactly. */
const EPS = 1e-8;
const finite = Number.isFinite;

export function insideDeck(e, n, pts) {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [x, y] = pts[i], [a, b] = pts[j];
    if ((y > n) !== (b > n) && e < (a - x) * (n - y) / (b - y) + x) hit = !hit;
  }
  return hit;
}

/**
 * T-4107 (the low-end PC, 2026-12-11): placing 1871's townspeople asked the ground under
 * each of them of every deck in the town in turn (thousands: the city's walks and wharves,
 * the frontage's, the stairs), one 6 s task on that PC. The decks a point can be inside are
 * the ones whose box holds it, so each list of decks gets a grid of DECK_CELL_M cells over
 * their boxes, built once and extended as decks are appended (the lists only grow). A deck
 * whose box would take more than WIDE_CELLS cells is asked everywhere, as before. Answers are
 * the same: only decks that could not contain the point are skipped.
 */
const DECK_CELL_M = 32;
const WIDE_CELLS = 4096;
const deckGrids = new WeakMap();
const NONE = Object.freeze([]);
function decksNear(decks, e, n) {
  if (!Array.isArray(decks) || decks.length < 32) return decks;
  let grid = deckGrids.get(decks);
  if (!grid) deckGrids.set(decks, grid = { count: 0, cells: new Map(), wide: [] });
  for (; grid.count < decks.length; grid.count++) {
    const d = decks[grid.count];
    const pts = d?.pts;
    if (!Array.isArray(pts) || !pts.length) { grid.wide.push(d); continue; }
    let e0 = Infinity, e1 = -Infinity, n0 = Infinity, n1 = -Infinity;
    for (const [x, y] of pts) { if (x < e0) e0 = x; if (x > e1) e1 = x; if (y < n0) n0 = y; if (y > n1) n1 = y; }
    const i0 = Math.floor(e0 / DECK_CELL_M), i1 = Math.floor(e1 / DECK_CELL_M);
    const j0 = Math.floor(n0 / DECK_CELL_M), j1 = Math.floor(n1 / DECK_CELL_M);
    if (!((i1 - i0 + 1) * (j1 - j0 + 1) <= WIDE_CELLS)) { grid.wide.push(d); continue; }
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const key = i * 1048576 + j;
      const cell = grid.cells.get(key);
      if (cell) cell.push(d); else grid.cells.set(key, [d]);
    }
  }
  const cell = grid.cells.get(Math.floor(e / DECK_CELL_M) * 1048576 + Math.floor(n / DECK_CELL_M)) ?? NONE;
  return grid.wide.length ? cell.concat(grid.wide) : cell;
}

/** Version1 is a bounded closed rise, not arbitrary terrain or an operating leaf. */
export function validateSpanProfile(profile, base, poly = null) {
  const fail = () => { throw new Error('Invalid declared walk-surface span profile'); };
  if (!profile || Object.keys(profile).some(k => !['version', 'axis', 'stations_m'].includes(k))
      || profile.version !== 1 || profile.axis !== 'local_x' || !finite(base)
      || !Array.isArray(profile.stations_m) || profile.stations_m.length < 2) fail();
  const stations = profile.stations_m;
  let last = -Infinity;
  for (const point of stations) {
    if (!Array.isArray(point) || point.length !== 2 || !point.every(finite)
        || point[0] <= last || point[1] < base - EPS || point[1] > base + 3 + EPS) fail();
    last = point[0];
  }
  if (Math.abs(stations[0][0]) > EPS || !(last > 0)
      || Math.abs(stations[0][1] - base) > EPS || Math.abs(stations.at(-1)[1] - base) > EPS) fail();
  if (poly && (!Array.isArray(poly) || poly.length < 3
      || poly.some(vertex => !Array.isArray(vertex) || vertex.length !== 2 || !vertex.every(finite))
      || Math.abs(Math.min(...poly.map(vertex => vertex[0]))) > EPS
      || Math.abs(Math.max(...poly.map(vertex => vertex[0])) - last) > EPS)) fail();
  return profile;
}

export function deckFromSidecar(id, sidecar) {
  const p = sidecar?.placement ?? {}, h = p.walk_surface_m;
  const declared = p.walk_surface_profile != null;
  if (declared && (!finite(h) || p.vertical_anchor !== 'water')) {
    throw new Error('Invalid declared profile: finite water-anchored floor required');
  }
  if (typeof h !== 'number' || p.vertical_anchor !== 'water') return null;
  const raw = sidecar.footprint;
  const poly = Array.isArray(raw) ? raw : raw?.polygon;
  if (!Array.isArray(poly) || poly.length < 3) {
    if (declared) throw new Error('Invalid declared profile footprint');
    return null;
  }
  if (declared) validateSpanProfile(p.walk_surface_profile, h, poly);
  const th = (p.rotation_deg ?? 0) * (Math.PI / 180);
  const cos = Math.cos(th), sin = Math.sin(th);
  const e0 = p.local_e ?? 0, n0 = p.local_n ?? 0;
  const deck = { id, y: h, pts: poly.map(([u, v]) => [e0 + u * cos + v * sin, n0 - u * sin + v * cos]) };
  if (declared) {
    if (![e0, n0, th].every(finite) || !deck.pts.every(point => point.every(finite))) {
      throw new Error('Invalid profile coordinate frame');
    }
    deck.profile = p.walk_surface_profile;
    deck.profileFrame = { e0, n0, cos, sin };
  }
  return deck;
}

/** Nominal plank top; callers retain polygon, highest-deck and ground policy.
 * Bridges8mm board gaps and omits55mm proud thresholds; not a mesh/IK raycast. */
export function deckHeightAt(deck, e, n) {
  // A house's stoop and porch tops (house-floors.js): a grid, null off its cells.
  if (deck.heightAt) return deck.heightAt(e, n);
  if (!deck.profile) return deck.y;
  validateSpanProfile(deck.profile, deck.y);
  const f = deck.profileFrame;
  if (!f || ![e, n, f.e0, f.n0, f.cos, f.sin].every(finite)
      || Math.abs(f.cos * f.cos + f.sin * f.sin - 1) > EPS) {
    throw new Error('Invalid profile sample frame');
  }
  const x = (e - f.e0) * f.cos - (n - f.n0) * f.sin;
  const s = deck.profile.stations_m;
  if (x < -EPS || x > s.at(-1)[0] + EPS) return null;
  const u = Math.max(0, Math.min(s.at(-1)[0], x));
  for (let i = 1; i < s.length; i++) {
    if (u <= s[i][0]) {
      const [a, z] = s[i - 1], [b, w] = s[i];
      return z + (w - z) * ((u - a) / (b - a));
    }
  }
  return s.at(-1)[1];
}

/** A merged stair polygon can enclose water between its real treads. */
export function hasLandingDeck(decks, e, n) {
  return decksNear(decks, e, n).some(deck => !deck.wall && insideDeck(e, n, deck.pts)
    && Number.isFinite(deckHeightAt(deck, e, n)));
}

/** Existing human root sampler; unrelated ground and all scalar decks unchanged. */
export function profiledGroundHeight(terrain, decks, e, n) {
  const near = decksNear(decks, e, n);
  if (!near.some(d => d.profile && insideDeck(e, n, d.pts))) return terrain.surfaceHeight(e, n);
  let height = null;
  for (const d of near) {
    if (d.wall || !insideDeck(e, n, d.pts)) continue;
    const y = deckHeightAt(d, e, n);
    if (typeof y === 'number' && (height === null || y > height)) height = y;
  }
  if (height === null) return terrain.surfaceHeight(e, n);
  return terrain.isWater(e, n) ? height : Math.max(height, terrain.surfaceHeight(e, n));
}

/**
 * T-3456 (owner, 2026-11-07: "mr glessners feet are sinking into the walk"). Where a person
 * stands: the highest deck under the point, scalar or profiled, over the terrain. The
 * walker climbs every deck (walker.js surfaceAt), so a figure on 1800 Prairie's approach
 * paving or threshold (house-doors.js treads) stands on it rather than on the lawn's
 * heightfield under it. Over water a deck wins; with no deck the terrain's own surface
 * answers (not walkHeight's wading barrier: nobody is placed standing in the river).
 */
export function deckGroundHeight(terrain, decks, e, n, visibleBase = null, forFigure = false) {
  let height = null;
  for (const d of decksNear(decks, e, n)) {
    // T-4562: a road spanning an explicitly lower pedestrian route is
    // overhead for its crowd. Keep the ordinary upper deck for the camera.
    if (forFigure && d.figuresBelow) continue;
    // A house floor's walls (house-floors.js) turn the visitor back; nobody is stood on one.
    if (d.wall || !insideDeck(e, n, d.pts)) continue;
    const y = deckHeightAt(d, e, n);
    if (typeof y === 'number' && (height === null || y > height)) height = y;
  }
  if (height === null) return visibleBase ?? terrain.surfaceHeight(e, n);
  return terrain.isWater(e, n) ? height : Math.max(height, visibleBase ?? terrain.surfaceHeight(e, n));
}

/** Existing field/deck/yard policy, with one explicitly mask-admitted street base.
 * A positive yard lift still names a real laid surface over the raw field; zero
 * lift names no extra surface and must not put discarded terrain back under a shoe.
 * Navigation's water barrier and explicit actor stair/path heights are not involved. */
export function figureGroundHeight(terrain, decks, e, n, yardLift = 0, maskedStreetHeight = null) {
  if (!finite(maskedStreetHeight) || terrain.isWater(e, n)) {
    return Math.max(deckGroundHeight(terrain, decks, e, n, null, true), terrain.surfaceHeight(e, n) + yardLift);
  }
  const floor = deckGroundHeight(terrain, decks, e, n, maskedStreetHeight, true);
  return Math.max(floor, yardLift > 0 ? terrain.surfaceHeight(e, n) + yardLift : maskedStreetHeight);
}
