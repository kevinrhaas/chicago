/**
 * walker.js — a person on foot. No physics engine.
 *
 * A capsule sliding on the heightfield sampler, and that is the whole model. It
 * is enough because there is nothing to simulate: no jumping, no vehicles, no
 * ragdolls, and — by standing instruction in `AGENTS.md` — no other people.
 * Importing a physics engine to walk across a prairie would cost a megabyte and
 * a build step to reproduce what forty lines of arithmetic already do.
 *
 * The one rule that is not arbitrary: a **0.35 m step-up limit**. That is a
 * little over a foot, which is what a plank walk stands above the mud and what a
 * person steps onto without thinking. Below it you step up; above it you are
 * looking at a wall and you stop. Downhill is free — you can always step down.
 *
 * The one thing that is not the heightfield: **bridge decks** (T-0001). A deck is
 * a surface the visitor stands on that the terrain knows nothing about, so the
 * floor is `surfaceAt()` rather than `terrain.walkHeight()` and every path in this
 * module asks it. Getting ONTO a deck from the bank asks nothing of this module:
 * the approach earthworks (T-0046) grade the terrain itself to meet each deck at
 * its ends, so the walk up is ordinary heightfield walking and the step from
 * earth to planks is millimetres. See docs/LIBERTIES.md L147.
 *
 * The one hole in a wall: **a passage** (T-2943). A footprint is solid, but a sidecar
 * may declare `footprint.passages` — an opening the model really has through the
 * building (Glessner's carriage passage from Prairie Avenue to the court): its plan in
 * the footprint's frame, which edges are its open ends, and its clear height. Where
 * that height clears the eye (WALK.eyeHeight, the seat included, + HEADROOM_MARGIN_M),
 * the capsule inside the passage is held off its two side walls instead of being
 * pushed out of the building, so a visitor on foot walks through and a rider who would
 * strike the soffit does not. The open ends run LANE_REACH_M past the façade, so the
 * passage takes over before the façade's own push-out would turn you back.
 *
 * The one footprint that is not solid: **an enclosure** (T-3319). A stockade's
 * footprint is the ground it closes in, not a wall, so a footprint may carry `walls` —
 * segments in world metres, each with a half-thickness and, for a gate, a `blocks()`
 * that says whether it stands across the way right now. The capsule is held off every
 * wall that blocks and may never step across one; inside the enclosure the walk is
 * ordinary ground. And a footprint marked `ground` (a fort's parade, six centimetres of
 * trodden earth) is no obstruction at all. Both stay in the array whole, so the planters,
 * the router and the framing read the same polygon they always did.
 *
 * The one hole in a façade: **a doorway** (T-3442). A footprint may carry `doorways` —
 * a hung door's zone (a small polygon round it, house-doors.js) and two outlines of the
 * footprint with its reveal cut into the face: `shut`, to the leaf, and `open`, on into
 * the vestibule. Inside the zone the capsule is pushed out of whichever outline the door's
 * `isOpen()` names instead of the plain polygon, so a visitor stands on the threshold at
 * the leaf and walks through it once it is open. The outlines agree with the polygon
 * everywhere outside the notch, and the zone reaches past the notch by more than the
 * capsule's radius, so walking past a door along the façade feels nothing.
 *
 * And people are solid (T-3553, owner 2026-11-14, walking into a man on Prairie Avenue and
 * seeing the inside of his head: *"you should not see inside people's heads and bodies"*).
 * The header's "no other people" predates the town's figures. A drawn person is a standing
 * disc (`bodies`, set by main.js once the people layer is up, `setBodies`), and the capsule
 * is held WALK.radius off it the way it is held off a wall: walk into someone and you slide
 * round them, stand still and someone walking is stepped round you (human-spacing.js keeps
 * walking figures clear of the visitor first). A step that would pass through a person's
 * middle in one frame is put back on the side it came from (`clearOfBodies`), so even a
 * slow phone sprinting cannot tunnel through anyone. Figures only ever push in the plane;
 * a wall still wins over a person, so nobody shoves the visitor into a building.
 *
 * And a step is a step, not a jolt (T-3442): where the floor jumps between two frames (a
 * stair tread, a threshold, a deck's edge — anything within the step-up rule) the camera
 * eases the jump out over STEP_EASE_S. `eyeY` stays the honest standing height the eye
 * smoke reads; the ease rides beside `bob`, in apply() only, and is never on in the air.
 */

import * as THREE from 'three';
import { deckFromSidecar, deckHeightAt } from './deck-surface.js';
import { occupiedPolygons } from './occupied-footprints.js';
import { enuToWorld, bearingToYaw, yawToBearing } from './terrain.js';

const DEG = Math.PI / 180;

/**
 * The walk numbers, and the fly numbers, both live in travel-settings.js: they are
 * the one definition travel.js writes and the pure estimates read, and neither needs
 * a renderer to be read. Re-exported here because this is the module that walks by
 * them.
 */
import { WALK, FLY } from './travel-settings.js';
export { WALK, FLY };

/** Point-in-polygon, ray casting. `pts` is [[e, n], ...]. */
function inside(e, n, pts) {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if ((yi > n) !== (yj > n)
        && e < ((xj - xi) * (n - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** Nearest point on a polygon's boundary. */
function nearestOnBoundary(e, n, pts) {
  // T-4009: read by index, one object made at the end: the walker asks this of every wall near, every frame
  let be = 0, bn = 0, bd = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const ax = pts[j][0], ay = pts[j][1], bx = pts[i][0], by = pts[i][1];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy || 1e-9;
    const t = Math.max(0, Math.min(1, ((e - ax) * dx + (n - ay) * dy) / len2));
    const px = ax + dx * t;
    const py = ay + dy * t;
    const d = Math.hypot(e - px, n - py);
    if (d < bd) { be = px; bn = py; bd = d; }
  }
  return pts.length ? { e: be, n: bn, d: bd } : null;
}

/**
 * T-3553: the capsule (radius `r`) at (e, n), moved there from (e0, n0), held clear of
 * every body disc `{ e, n, r }`. Outside a disc it is untouched; inside, it is moved out
 * along the line from the disc's centre, so walking into someone slides round them. A move
 * that reached or passed a disc's centre in one step (a long frame at a sprint) is put back
 * out on the side it came from, never through to the far side. A few passes, so a capsule
 * between two people is pushed clear of both where it can be.
 */
export function clearOfBodies(e, n, e0, n0, bodies, r) {
  if (!bodies || !bodies.length) return { e, n, hit: false };
  let hit = false;
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const b of bodies) {
      const R = r + (b.r ?? 0);
      let de = e - b.e, dn = n - b.n;
      let d = Math.hypot(de, dn);
      // The swept test, for a step that ended clear on the far side: did it go through the
      // middle (not merely graze the rim, which a slide along it does)?
      let swept = false;
      if (d >= R) {
        const se = e - e0, sn = n - n0, L2 = se * se + sn * sn;
        if (pass > 0 || L2 < 1e-12) continue;
        const t = ((b.e - e0) * se + (b.n - n0) * sn) / L2;
        if (!(t > 0 && t < 1)) continue;
        if (Math.hypot(e0 + se * t - b.e, n0 + sn * t - b.n) >= R * 0.6) continue;
        swept = true;
      }
      // Came from the near side and is now at or past the middle: back out the near side.
      const be = e0 - b.e, bn = n0 - b.n;
      if (swept || d < 1e-6 || de * be + dn * bn < 0) {
        de = be; dn = bn; d = Math.hypot(de, dn);
        if (d < 1e-6) { de = 1; dn = 0; d = 1; }
      }
      e = b.e + (de / d) * R;
      n = b.n + (dn / d) * R;
      // From here on the step starts where it now stands.
      e0 = e; n0 = n;
      hit = moved = true;
    }
    if (!moved) break;
  }
  return { e, n, hit };
}

/**
 * Turn each sidecar's footprint into a world-space polygon in local ENU metres.
 * Tolerates both shapes seen in the wild: a bare `[[u, v], ...]` array and a
 * `{ polygon, confidence, note }` object.
 */
/** T-2943: the eye must clear a passage's soffit by this much to walk through it. */
export const HEADROOM_MARGIN_M = 0.1;
/** T-2943: how far a passage's open ends reach past the walls, so its lane takes over
 * from the façade's push-out (more than WALK.radius, with room to spare). */
export const LANE_REACH_M = 1.0;

/**
 * T-2943: a passage as the walker uses it — its plan in world metres, its open ends
 * pushed LANE_REACH_M outward along the side walls, and those side walls as segments.
 * `toWorld` maps a footprint-frame [u, v] to [e, n]. Returns null for a malformed one.
 */
export function passageLane(passage, toWorld = (p) => p) {
  const plan = passage?.polygon;
  if (!Array.isArray(plan) || plan.length < 3 || !Number.isFinite(passage.clear_m)) return null;
  const pts = plan.map(toWorld);
  const n = pts.length;
  const open = new Set((passage.open_edges ?? []).map(([a, b]) => `${Math.min(a, b)}:${Math.max(a, b)}`));
  const edge = (i) => [i, (i + 1) % n];
  const isOpen = ([a, b]) => open.has(`${Math.min(a, b)}:${Math.max(a, b)}`);
  const lane = pts.map((p) => [...p]);
  for (let i = 0; i < n; i++) {
    const touchesOpen = isOpen(edge(i)) || isOpen(edge((i - 1 + n) % n));
    if (!touchesOpen) continue;
    // The wall edge that meets this corner: run outward along it.
    const wall = [edge(i), edge((i - 1 + n) % n)].find((ed) => !isOpen(ed));
    if (!wall) continue;
    const other = wall[0] === i ? wall[1] : wall[0];
    const dx = pts[i][0] - pts[other][0], dy = pts[i][1] - pts[other][1];
    const len = Math.hypot(dx, dy) || 1;
    lane[i] = [pts[i][0] + (dx / len) * LANE_REACH_M, pts[i][1] + (dy / len) * LANE_REACH_M];
  }
  const walls = [];
  for (let i = 0; i < n; i++) if (!isOpen(edge(i))) walls.push([lane[i], lane[(i + 1) % n]]);
  const centre = lane.reduce((c, p) => [c[0] + p[0] / n, c[1] + p[1] / n], [0, 0]);
  return { kind: passage.kind ?? 'passage', clear: passage.clear_m, floor: passage.floor_m ?? 0, pts, lane, walls, centre };
}

export function footprintsFrom(registry, { camps = false } = {}) {
  const out = [];
  for (const record of registry.values()) {
    const raw = record.sidecar?.footprint;
    const polygons = occupiedPolygons(raw);
    if (!polygons.length) continue;

    const p = record.sidecar.placement ?? {};
    // A water-anchored structure's footprint is a DECK, not a wall, so it is not
    // an obstruction: treating a bridge as one would put an invisible barrier
    // across the river with nothing visible at head height to explain it. The
    // same polygon is a SURFACE instead — see decksFrom() below, which reads it
    // as the thing you stand on rather than the thing you are kept out of.
    if (p.vertical_anchor === 'water') continue;
    // And a record drawn by another layer is not an obstruction either. The
    // estray pen's footprint is now a fence line rather than a wall (T-0051),
    // and enclosures.js is explicit that a visitor walks THROUGH a fence — so
    // keeping the polygon here would leave an invisible box on the public
    // square with nothing at head height to explain it, which is the same bug
    // the water clause above exists to prevent.
    if (record.sidecar?.drawn_by) continue;
    // Nor is a camp's ground (T-1803). Its footprint is the strip of bank the tents
    // stand on, open between every pitch, and a polygon the length of a row of tents
    // would be an invisible wall across the riverfront with gaps in plain view. It IS
    // ground nothing grows through, though, so the planting keep-out asks for the
    // camps alone with `{ camps: true }` and gets exactly those.
    // T-3342: the 1812 Potawatomi camp's grounds (`lodge_camp`) are camp grounds too.
    if (['camp', 'lodge_camp'].includes(record.sidecar?.archetype) !== camps) continue;
    const th = (p.rotation_deg ?? 0) * DEG;
    const cos = Math.cos(th);
    const sin = Math.sin(th);
    const e0 = p.local_e ?? 0;
    const n0 = p.local_n ?? 0;

    // Compass-bearing rotation, matching bearingToYaw(): clockwise from north.
    const toWorld = ([u, v]) => [e0 + u * cos + v * sin, n0 - u * sin + v * cos];
    for (const [index, poly] of polygons.entries()) {
      const fp = { id: record.id, pts: poly.map(toWorld) };
      // Preserve the native parade-ground floor flag on its original core.
      // T-3689: open ground (a square, a cemetery) is walked on as a parade is: its
      // footprint keeps the context city's buildings off it, never the visitor.
      if (index === 0 && ['parade', 'open_ground'].includes(record.sidecar?.attributes?.kind?.value)) fp.ground = true;
      // Existing passages belong to the core, not a separate annex component.
      const lanes = index === 0
        ? (Array.isArray(raw?.passages) ? raw.passages : []).map((p) => passageLane(p, toWorld)).filter(Boolean)
        : [];
      if (lanes.length) fp.passages = lanes;
      out.push(fp);
    }
  }
  return out;
}

/** A structure's footprint frame [u, v] to local ENU [e, n] — the same compass-bearing
 * rotation footprintsFrom() places every footprint with (T-3319 shares it). */
export function footprintToWorld(placement = {}) {
  const th = (placement.rotation_deg ?? 0) * DEG;
  const cos = Math.cos(th), sin = Math.sin(th);
  const e0 = placement.local_e ?? 0, n0 = placement.local_n ?? 0;
  return ([u, v]) => [e0 + u * cos + v * sin, n0 - u * sin + v * cos];
}

/** T-3319: does the segment p0-p1 cross the segment a-b (touching counts)? */
export function segmentsCross(p0, p1, a, b) {
  const d = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = d(a, b, p0), d2 = d(a, b, p1), d3 = d(p0, p1, a), d4 = d(p0, p1, b);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0) || d1 === 0 || d2 === 0)
    && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0) || d3 === 0 || d4 === 0)
    && !(d1 === 0 && d2 === 0 && d3 === 0 && d4 === 0);
}

/** T-3442: a floor jump the camera eases out (more than this, within the step-up rule),
 *  and how fast: the time constant of the ease, seconds (most of a step in ~0.2 s). */
export const STEP_EASE_MIN_M = 0.02;
export const STEP_EASE_S = 0.07;
/** Kevin 2026-12-17 (the Palmer guest stair, filmed): on a flight the eye followed every riser,
 *  a jump at each step, and the wall's lines jumped with it. The eye now rides the mean of the
 *  floor over RAMP_HALF_M behind and ahead along the way it walks (RAMP_SAMPLES a side), so a
 *  flight reads as the line of its nosings, a curb as a short rise. Only floors within a step of
 *  the feet count; it never lags behind the stair, so the near plane stays clear of the treads. */
export const RAMP_HALF_M = 0.15;
export const RAMP_SAMPLES = 4;

/** T-3442: the outline the walker keeps a capsule out of at (e, n): a doorway's notched
 *  footprint inside its zone (open or shut as its door is), else the footprint's own. */
export function outlineAt(fp, e, n) {
  if (fp.doorways) {
    for (const d of fp.doorways) if (inside(e, n, d.zone)) return d.isOpen?.() ? d.open : d.shut;
  }
  return fp.pts;
}

/** T-3319: whether an enclosure's wall stands in the way now (a gate may be open). */
export const wallBlocks = (w) => (typeof w.blocks === 'function' ? w.blocks() !== false : true);

/**
 * The surfaces a visitor may stand ON TOP OF, as opposed to the ground, THAT THE
 * STRUCTURE REGISTRY CARRIES.
 *
 * In the registry that means bridge decks and nothing else, and the dataset says so: the
 * sidecar carries `placement.walk_surface_m` — the height of the deck above the
 * structure's own anchor — and it is `null` on all 327 structures that are not a
 * crossing. The number is the generator's `deck_height_m`, carried through by
 * `tools/compile_scene.py`, so the plank a visitor's boot is on and the plank the
 * mesh draws are one number rather than two that agree until they do not.
 *
 * The plan outline is the FOOTPRINT, which for a bridge record is documented as
 * the deck outline rather than a placeholder — so the surface ends exactly where
 * the drawn deck ends, and stepping off the side of one is stepping off the side
 * of what you can see.
 *
 * ONLY water-anchored structures are read. A deck's world height is its anchor
 * plus `walk_surface_m`, and a `water` anchor is a literal zero by the definition
 * of the vertical datum (docs/GLB-CONTRACT.md); resolving a terrain anchor would
 * mean re-deriving the lowest ground under the footprint, which is buildings.js's
 * job and not a calculation to keep a second copy of. Nothing in the dataset needs
 * it, and skipping is visible — the deck simply is not walkable — where guessing
 * would put a floating surface in the air.
 *
 * IT IS NOT THE ONLY SOURCE OF DECKS. The street edge's plank walks publish
 * their own (T-0119), and since T-0058 so do the river wharves: a wharf stands
 * over the water with no structure record at all, so it can carry neither a
 * sidecar nor a `walk_surface_m`, and its layer hands over the deck it drew and
 * every tread of its boarding stair in this same shape. `main.js` puts every
 * lot in the one array `createWalker` is given. What this function owns is the
 * REGISTRY'S half, and the return shape below is the contract between them.
 *
 * @param {Map} registry the loaded structure registry
 * @returns {Array<{id:string, y:number, pts:number[][]}>}
 */
export function decksFrom(registry) {
  const out = [];
  for (const record of registry.values()) {
    const deck = deckFromSidecar(record.id, record.sidecar);
    if (deck) out.push(deck);
  }
  return out;
}

/**
 * @param {object} o
 * @param {THREE.PerspectiveCamera} o.camera
 * @param {{height:(e:number,n:number)=>number}} o.terrain
 * @param {Array<{id:string, pts:number[][]}>} o.footprints
 * @param {Array<{id:string, y:number, pts:number[][]}>} o.decks
 * @param {{local_e:number, local_n:number, yaw_deg:number}} o.spawn
 */
export function createWalker({ camera, terrain, footprints = [], decks = [], spawn = {}, bodies = null, maxFlyAltitude = FLY.maxAltitude }) {
  /** T-3553: `(e, n, y0, y1) => [{ e, n, r }]`, the drawn people near a point whose bodies
   *  reach the band of heights y0..y1 (the visitor's feet to eye). Null: nobody is solid. */
  let bodiesNear = typeof bodies === 'function' ? bodies : null;
  let contextFootprints = null;
  // T-4086: a held landmark's rooms take over at its entrance.
  let skipFootprint = null;
  let contextFloor = null;
  let onTeleport = null;
  /**
   * T-3887: ground UNDER the ground — the 1871 river tunnels' covered ways and the Lake
   * Tunnel, below the street and the lake. A plan point there has two floors (the street and
   * the tunnel), so the floor depends on which one the visitor is on: `floorAt(e, n, refY)`
   * answers the tunnel's floor, or null to leave the point to everything else, given the
   * floor the visitor stands on now. `clamp(e, n, refY, radius, e0, n0)` keeps them inside
   * the tunnel's walls (and off its railings from the street); `eyeCap(e, n, refY)`, the most
   * the eye may stand over the floor there (a 5 ft bore); `ride()`, a seat that holds them.
   */
  let subsurface = null;
  const state = {
    e: spawn.local_e ?? 0,
    n: spawn.local_n ?? 0,
    yaw: bearingToYaw(spawn.yaw_deg ?? 0),
    pitch: 0,
    groundY: 0,
    eyeY: 0,
    speed: 0,
    /** Set when the last move was blocked by the step-up rule. */
    blocked: false,
    /** Free-fly mode. The walker owns the transition; the intent owns the wish. */
    flying: false,
    /** Metres above local ground, 0 on foot. What the HUD reports. */
    altitude: 0,
    /**
     * The gait's vertical head movement, metres, written by travel.js and added
     * to the camera in apply() ONLY. `eyeY` stays the honest standing eye height
     * — the eye-height smoke reads it — so a rider's bob is a camera offset, not
     * a change of stature. Zero on foot, in the air, and under reduced motion.
     */
    bob: 0,
    /** T-3442: what is left of the last floor jump, metres, eased out in apply() only. */
    stepEase: 0,
    /** Seconds since the last eased floor jump, and the time constant easing it. */
    rampY: NaN,
    rampE: 0,
    rampN: 0,
    /** T-3553: set when the last frame held the visitor off a person. */
    bumped: false,
  };
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const world = new THREE.Vector3();
  /** A turn under way to face something (faceToward): from, by how much, how far along. */
  let turn = null;

  /**
   * The floor, and the ONLY thing in this module that answers "how high is the
   * surface here". Every path — walking, stepping, teleporting, landing out of
   * free-fly — goes through it, because a walker that agreed with itself only on
   * some of them is how you end up standing on a bridge and falling through it
   * when you stop moving.
   *
   * `decks` carries the bridges the registry declares (`decksFrom`), the street
   * edge's boards, and the wharf decks and stair treads their layer publishes at
   * the height it drew them. Nothing here cares which is which: a deck is an id,
   * a height and a plan outline, and every route hands over exactly that. The
   * HIGHEST deck covering a point wins, which is what makes a flight of treads
   * behave as a stair rather than as one ambiguous slab.
   *
   * `terrain.walkHeight()` is the answer wherever no deck covers the point, wading
   * barrier and all. Where a deck does:
   *
   * - **Over water the deck wins outright.** The barrier is a navigation rule
   *   about a river you have no boat for (terrain.js's header), and a bridge is
   *   precisely the thing that answers it. It also sits at 4.0 m, ABOVE every deck
   *   in the dataset, so a plain max() would leave the visitor hovering 1.8 m over
   *   the planks — which is the float docs/LIBERTIES.md L9 records.
   * - **Over land the higher surface wins.** A deck may run BELOW the ground it
   *   crosses: the slough this bridge spans is not modelled in this terrain epoch,
   *   so its deck lies about 0.4 m inside the prairie. Letting the deck win there
   *   would sink a visitor into a hill to walk a bridge over a stream that is not
   *   drawn. The ground is what they can see, so the ground is what they walk.
   */
  /**
   * THE DECKS NEAR A POINT (weak PC, 2026-11-24). `surfaceAt` tested every deck in
   * the scene with a point-in-polygon for every point it was asked, and the route
   * planner asks it for every cell of a new walking grid: on 1871, after a Go to,
   * that was 20 s of a 52 s profile and single freezes of 4-10 s on an i5-10400.
   * The decks are filed once by the grid cells their bounds touch, and again
   * whenever layers have added more (they are only ever pushed); a point then
   * tests only its own cell's decks, in the same order, so the answer is the same.
   */
  const DECK_CELL_M = 32;
  const NO_DECKS = [];
  let deckGrid = null;
  let deckGridLength = -1;
  // A deck with a non-finite corner has no bounds to file it by, yet the
  // point-in-polygon can still say yes for it; then every point asks every deck,
  // exactly as before. No dataset deck is like that.
  let deckGridAll = false;
  let guardedSteps = false;
  const deckKey = (ix, iy) => (ix + 32768) * 65536 + (iy + 32768);
  function decksNear(e, n) {
    if (deckGridLength !== decks.length) {
      deckGrid = new Map();
      deckGridAll = false;
      guardedSteps = decks.some(d => d?.noFall);
      for (const d of decks) {
        if (!d?.pts?.length) continue;
        let w = Infinity, s = Infinity, east = -Infinity, north = -Infinity;
        for (const [x, y] of d.pts) {
          if (!Number.isFinite(x) || !Number.isFinite(y)) { deckGridAll = true; break; }
          if (x < w) w = x; if (x > east) east = x;
          if (y < s) s = y; if (y > north) north = y;
        }
        if (deckGridAll) break;
        for (let ix = Math.floor(w / DECK_CELL_M); ix <= Math.floor(east / DECK_CELL_M); ix++) {
          for (let iy = Math.floor(s / DECK_CELL_M); iy <= Math.floor(north / DECK_CELL_M); iy++) {
            const k = deckKey(ix, iy);
            const cell = deckGrid.get(k);
            if (cell) cell.push(d); else deckGrid.set(k, [d]);
          }
        }
      }
      deckGridLength = decks.length;
    }
    if (deckGridAll) return decks;
    return deckGrid.get(deckKey(Math.floor(e / DECK_CELL_M), Math.floor(n / DECK_CELL_M))) ?? NO_DECKS;
  }

  // An elevated station can stand over another public walk. Match its
  // floor and guards to the visitor's current level. Near a stair foot,
  // where the space beneath cannot clear the visitor, retain both.
  function overhead(deck,e,n) {
    if (!deck?.allowUnder) return false;
    const reference = state.flying ? state.eyeY-WALK.eyeHeight : state.groundY;
    return deckHeightAt(deck,e,n) > reference+WALK.eyeHeight+.5;
  }
  function surfaceAt(e, n) {
    if (subsurface) {
      const y = subsurface.floorAt(e, n, state.groundY);
      if (Number.isFinite(y)) return y;
    }
    let deckY = null;
    // A context city's rendered roads/boardwalks are real walk surfaces too.
    // The optional spatial lookup leaves every earlier scene's path unchanged.
    if (contextFloor) {
      // T-3944: from where the walker stands, so a deck overhead is not stepped onto
      const y=contextFloor(e,n,state.groundY);
      if (Number.isFinite(y)) deckY=y;
    }
    for (const d of decksNear(e, n)) {
      if (!inside(e, n, d.pts) || overhead(d,e,n)) continue;
      const y = deckHeightAt(d, e, n);
      if (typeof y === 'number' && (deckY === null || y > deckY)) deckY = y;
    }
    if (deckY === null) return terrain.walkHeight(e, n);
    return terrain.isWater(e, n) ? deckY : Math.max(deckY, terrain.surfaceHeight(e, n));
  }

  /** Kevin 2026-12-17: the mean floor over RAMP_HALF_M either side of (e, n) along the way
   *  last walked; a sample more than a step from the feet counts as the feet's own floor. */
  function rampAt(e, n, y) {
    if (!state.rampE && !state.rampN) return y;
    let sum = 0;
    for (let k = -RAMP_SAMPLES; k <= RAMP_SAMPLES; k++) {
      if (!k) continue;
      const t = RAMP_HALF_M * k / RAMP_SAMPLES;
      const d = surfaceAt(e + state.rampE * t, n + state.rampN * t) - y;
      if (Number.isFinite(d) && Math.abs(d) <= WALK.stepUp + 0.05) sum += d;
    }
    return y + sum / (2 * RAMP_SAMPLES + 1);
  }

  state.groundY = surfaceAt(state.e, state.n);
  state.eyeY = state.groundY + WALK.eyeHeight;

  /** T-2943: the passage of `fp` whose lane holds this point and clears the eye, or null. */
  function laneAt(fp, e, n) {
    if (!fp.passages) return null;
    const need = WALK.eyeHeight + HEADROOM_MARGIN_M;
    return fp.passages.find((l) => l.clear >= need && inside(e, n, l.lane)) ?? null;
  }

  /** T-2943: inside a passage, held WALK.radius off its side walls (and nothing else of it). */
  function keepInLane(lane, e, n) {
    for (const [a, b] of lane.walls) {
      const near = nearestOnBoundary(e, n, [a, b]);
      if (!near || near.d >= WALK.radius) continue;
      let dx = e - near.e, dy = n - near.n;
      let len = Math.hypot(dx, dy);
      if (len < 1e-6) { dx = lane.centre[0] - near.e; dy = lane.centre[1] - near.n; len = Math.hypot(dx, dy) || 1; }
      e = near.e + (dx / len) * WALK.radius;
      n = near.n + (dy / len) * WALK.radius;
    }
    return { e, n };
  }

  /** T-3319: held WALK.radius (plus the wall's own half-thickness) off every wall of
   *  an enclosure that blocks. Never crossed (tryStep), so the side it is on is the
   *  side it stays on, and the push is straight away from the nearest point. */
  function keepOffWalls(walls, e, n) {
    for (const w of walls) {
      if (!wallBlocks(w)) continue;
      const near = nearestOnBoundary(e, n, [w.a, w.b]);
      const r = WALK.radius + (w.half ?? 0);
      if (!near || near.d >= r) continue;
      let dx = e - near.e, dy = n - near.n;
      let len = Math.hypot(dx, dy);
      if (len < 1e-6) { dx = -(w.b[1] - w.a[1]); dy = w.b[0] - w.a[0]; len = Math.hypot(dx, dy) || 1; }
      e = near.e + (dx / len) * r;
      n = near.n + (dy / len) * r;
    }
    return { e, n };
  }

  /** T-3319: the enclosures among the footprints (the array may grow, so re-read on change). */
  // A layer that gives a footprint walls after the walker exists bumps
  // `footprints.wallsVersion` (fort-gates.js), so the list is read again.
  let walledCount = -1, walledVersion = -1;
  let walled = [];
  function enclosures() {
    if (footprints.length !== walledCount || (footprints.wallsVersion ?? 0) !== walledVersion) {
      walled = footprints.filter((fp) => Array.isArray(fp.walls));
      walledCount = footprints.length;
      walledVersion = footprints.wallsVersion ?? 0;
    }
    return walled;
  }

  /** T-3319: does a step from (e0, n0) to (e1, n1) pass through a wall that blocks? */
  function crossesWall(e0, n0, e1, n1, barriers) {
    for (const fp of barriers) {
      for (const w of fp.walls) {
        if (wallBlocks(w) && segmentsCross([e0, n0], [e1, n1], w.a, w.b)) return true;
      }
    }
    return false;
  }

  /** T-3553: held off the drawn people, coming from (e0, n0). */
  function clearOfPeople(e, n, e0, n0) {
    if (!bodiesNear) { state.bumped = false; return { e, n }; }
    let list;
    try { list = bodiesNear(e, n, state.groundY, state.groundY + WALK.eyeHeight); } catch { list = null; }
    const out = clearOfBodies(e, n, e0, n0, list, WALK.radius);
    state.bumped = out.hit;
    // Body separation comes after the walking step. A passer-by can push
    // the visitor onto a tread, but cannot lift them onto a stair rail.
    if (out.hit && !canStep(e, n, out, surfaceAt(e, n))) return { e: e0, n: n0 };
    return out;
  }

  /** Slide the capsule out of any footprint it has ended up inside. */
  function pushOut(e, n) {
    const candidates = contextFootprints ? footprints.concat(contextFootprints(e, n)) : footprints;
    for (const fp of candidates) {
      // T-3319: a parade is ground; an enclosure is its walls, not its plan.
      // Low railway posts may share their plan with a separate high
      // platform. Keep the post solid to visitors on the ground.
      if (fp.ground || (fp.clearAbove && state.groundY > fp.top) || overhead(fp.guardDeck,e,n)) continue;
      if (skipFootprint?.(fp.id, e, n)) continue;
      if (fp.walls) { ({ e, n } = keepOffWalls(fp.walls, e, n)); continue; }
      const lane = laneAt(fp, e, n);
      if (lane) { ({ e, n } = keepInLane(lane, e, n)); continue; }
      // T-3442: at a hung door the façade has its doorway cut in.
      const pts = outlineAt(fp, e, n);
      const near = nearestOnBoundary(e, n, pts);
      if (!near) continue;
      const within = inside(e, n, pts);
      // T-4445: a tall façade holds the eye `standoff` further off its wall than the shoulders,
      // when the eye faces it (within about 35°): walking past it, or along a walk that runs
      // close by, keeps the shoulders' clearance alone.
      const off = fp.standoff > 0 && pts === fp.pts && facing(near, e, n)
        && (!fp.standoffAt || fp.standoffAt(e, n)) ? fp.standoff : 0;
      if (!within && near.d >= WALK.radius + off) continue;

      let dx = e - near.e;
      let dy = n - near.n;
      const len = Math.hypot(dx, dy);
      if (len < 1e-6) { dx = 1; dy = 0; }     // standing exactly on an edge
      else { dx /= len; dy /= len; }
      // Inside, that vector points into the building; outside, away from it.
      if (within) { dx = -dx; dy = -dy; }
      if (off && standOffClear(fp, candidates, e, n, near, near.e + dx * (WALK.radius + off), near.n + dy * (WALK.radius + off))) {
        e = near.e + dx * (WALK.radius + off);
        n = near.n + dy * (WALK.radius + off);
        continue;
      }
      if (!within && near.d >= WALK.radius) continue;
      e = near.e + dx * WALK.radius;
      n = near.n + dy * WALK.radius;
    }
    // T-4445: two tall plans that overlap can hand the eye back and forth between them, each
    // pushing it into the other, so it rests inside their walls. Out of such a plan, to the
    // nearest point clear of every plan.
    if (candidates.some((fp) => fp.standoff > 0 && solidAt(fp, e, n) && inside(e, n, fp.pts))) ({ e, n } = nearestClear(candidates, e, n));
    return { e, n };
  }

  /** T-4445: whether the eye looks at the wall point `near` (from outside its plan). */
  function facing(near, e, n) {
    if (!(near.d > 1e-6)) return false;
    return ((near.e - e) * -Math.sin(state.yaw) + (near.n - n) * Math.cos(state.yaw)) / near.d > 0.82;
  }
  /** T-4445: whether pushOut holds the visitor out of `fp` here at all (its own skips). */
  function solidAt(fp, e, n) {
    return !(fp.ground || fp.walls || (fp.clearAbove && state.groundY > fp.top) || overhead(fp.guardDeck, e, n)
      || skipFootprint?.(fp.id, e, n) || laneAt(fp, e, n));
  }
  /** T-4445: the nearest point (rings 0.5 m apart, out to 60 m) inside no plan and WALK.radius off each. */
  function nearestClear(candidates, e, n) {
    const free = (x, y) => candidates.every((fp) => {
      if (!solidAt(fp, x, y)) return true;
      const pts = outlineAt(fp, x, y);
      if (inside(x, y, pts)) return false;
      return nearestOnBoundary(x, y, pts).d >= WALK.radius;
    });
    for (let r = 0.5; r <= 60; r += 0.5) {
      const steps = Math.max(12, Math.ceil(2 * Math.PI * r / 0.75));
      let best = null;
      for (let k = 0; k < steps; k++) {
        const a = (k / steps) * 2 * Math.PI, x = e + r * Math.sin(a), y = n + r * Math.cos(a);
        if (free(x, y) && (terrain.walkSegment?.(x, y, x, y, WALK.stepUp) ?? true)) { best = { e: x, n: y }; break; }
      }
      if (best) return best;
    }
    return { e, n };
  }

  /** T-4445: the stand-off only where it is free: on the same floor, out of every other plan. */
  function standOffClear(own, candidates, e, n, wall, te, tn) {
    // Not at a stoop, a stair or a ticket lane: a doorway is meant to be reached.
    if (own.passages || own.walls) return false;
    const onDeck = (x, y) => decksNear(x, y).some((d) => inside(x, y, d.pts) && !overhead(d, x, y))
      || surfaceAt(x, y) > terrain.walkHeight(x, y) + WALK.stepUp;
    // Every point from the stand-off in to the wall, so a step or lane inside the band counts.
    const band = Math.hypot(te - wall.e, tn - wall.n);
    // A ramp or stair foot beside the spot counts too (2.5 m either side).
    const ue = (wall.e - te) / band, un = (wall.n - tn) / band;
    for (let t = 0; t <= band; t += 0.4) {
      for (const side of [0, -1.25, 1.25, -2.5, 2.5]) {
        const x = te + ue * t - un * side, y = tn + un * t + ue * side;
        if (onDeck(x, y) || candidates.some((fp) => fp.passages && laneAt(fp, x, y))) return false;
      }
    }
    if (Math.abs(surfaceAt(te, tn) - surfaceAt(e, n)) > WALK.stepUp) return false;
    if (!(terrain.walkSegment?.(e, n, te, tn, WALK.stepUp) ?? true)) return false;
    for (const fp of candidates) {
      if (fp === own || fp.ground || fp.walls || fp.passages || (fp.clearAbove && state.groundY > fp.top)
          || overhead(fp.guardDeck, te, tn) || skipFootprint?.(fp.id, te, tn)) continue;
      const near = nearestOnBoundary(te, tn, fp.pts);
      // A walk between two tall walls keeps only the shoulders' clearance.
      const other = fp.standoffAt && !fp.standoffAt(te, tn) ? 0 : (fp.standoff || 0);
      if (near && (near.d < WALK.radius + other || inside(te, tn, fp.pts))) return false;
    }
    return true;
  }

  // On a marked flight, a fall beyond a single step is an edge.
  // Elsewhere the existing free downhill rule still applies.
  function canStep(e, n, to, here) {
    const rise = surfaceAt(to.e, to.n) - here;
    if (rise > WALK.stepUp) return false;
    if (rise < -WALK.stepUp) {
      if (subsurface?.noFallAt?.(e, n, here)) return false;
      if (guardedSteps) for (const d of decksNear(e, n)) if (d.noFall && inside(e, n, d.pts) && !overhead(d,e,n)) return false;
    }
    return true;
  }

  // At a sprint on a long frame one stride can span several narrow
  // treads. Test each rise without changing the visitor's overall speed.
  function walkStride(e, n, de, dn) {
    const length = Math.hypot(de, dn);
    const stairs = guardedSteps &&
        (decksNear(e,n).some(d => d.noFall) || decksNear(e+de,n+dn).some(d => d.noFall));
    // Context walls live in the city's spatial index. Collect them once
    // per stride near a stair, so even a long stride across a low tread
    // cannot finish on the other side of the aisle's rail. Check long
    // strides at the rear walls too, beyond the stair landing.
    let barriers = enclosures();
    if (guardedSteps && contextFootprints && (stairs || length >= WALK.radius)) {
      const walls = contextFootprints(e, n).filter(fp => !fp.ground && fp.walls && !overhead(fp.guardDeck,e,n));
      if (walls.length) barriers = barriers.concat(walls);
    }
    if (length > .10 && (stairs || subsurface?.noFallAt?.(e, n, state.groundY))) {
      const count = Math.ceil(length / .10);
      let ok = true;
      for (let i=0;i<count;i++) {
        const step = tryStep(e, n, de / count, dn / count, barriers);
        if (!step.ok) ok = false;
        e = step.e;
        n = step.n;
      }
      return {e,n,ok};
    }
    return tryStep(e, n, de, dn, barriers);
  }

  /** One axis at a time, so you slide along a slope instead of sticking to it. */
  function tryStep(e, n, de, dn, barriers) {
    let ok = true;
    const here = surfaceAt(e, n);
    let next = { e, n };

    // T-3319: and never through an enclosure's wall, or a gate that is shut.
    if (de !== 0) {
      const cand = { e: e + de, n };
      if (canStep(e, n, cand, here) && !crossesWall(e, n, cand.e, cand.n, barriers)
          && (terrain.walkSegment?.(e, n, cand.e, cand.n, WALK.stepUp) ?? true)) next = cand;
      else ok = false;
    }
    if (dn !== 0) {
      const cand = { e: next.e, n: n + dn };
      if (canStep(next.e, n, cand, here) && !crossesWall(next.e, n, cand.e, cand.n, barriers)
          && (terrain.walkSegment?.(next.e, n, cand.e, cand.n, WALK.stepUp) ?? true)) next = cand;
      else ok = false;
    }
    return { ...next, ok };
  }

  return {
    state,
    /** The walk surface (decks included) — exposed for the route planner. */
    surfaceAt,
    /** T-4956: the deck underfoot at (e, n), for the sound of a step: the top one at the height `y`
     *  the visitor stands at, or with no height the top one that nothing walks beneath. */
    deckAt(e, n, y = null) {
      let best = null, top = -Infinity;
      for (const d of decksNear(e, n)) {
        if (d.wall || (y === null && d.allowUnder) || !inside(e, n, d.pts)) continue;
        const h = deckHeightAt(d, e, n);
        if (Number.isFinite(h) && h > top && (y === null || Math.abs(h - y) < .2)) { best = d; top = h; }
      }
      return best;
    },
    /** T-3553: who is solid — `(e, n, y0, y1) => [{ e, n, r }]`, or null for nobody. */
    /** Spatially indexed context buildings, queried only around the current step. */
    setContextFootprints(fn) { contextFootprints = typeof fn === 'function' ? fn : null; },
    /** T-4086: `(id, e, n) => boolean`, where room walls replace a landmark footprint, or null. */
    setFootprintSkip(fn) { skipFootprint = typeof fn === 'function' ? fn : null; },
    /** Highest drawn context floor at (e,n), or null where none is present. */
    setContextFloor(fn) { contextFloor = typeof fn === 'function' ? fn : null; },
    /** T-3887: ground under the ground (see `subsurface` above); null removes it. */
    setSubsurface(provider) { subsurface = provider && typeof provider.floorAt === 'function' ? provider : null; },
    /** T-4232: prepare position-dependent layers before the first draw at a new stop. */
    setOnTeleport(fn) { onTeleport = typeof fn === 'function' ? fn : null; },
    setBodies(fn) { bodiesNear = typeof fn === 'function' ? fn : null; },
    get position() { return world.clone(); },
    get enu() { return { e: state.e, n: state.n, y: state.eyeY }; },
    get bearingDeg() { return yawToBearing(state.yaw); },

    /**
     * Put the visitor somewhere. `altitude_m` makes it an AERIAL arrival: the
     * mode flips to free-fly and the eye goes to that height, because an
     * overhead viewpoint you are dropped into on foot is just a viewpoint of
     * some grass.
     */
    teleport({ local_e = state.e, local_n = state.n, yaw_deg = null,
               altitude_m = null, pitch_deg = null, platformY = null } = {}) {
      turn = null;
      // A guided turn also calls teleport every frame, without moving the eye.
      const oldE = state.e, oldN = state.n, oldY = state.eyeY;
      state.e = local_e;
      state.n = local_n;
      if (yaw_deg !== null) state.yaw = bearingToYaw(yaw_deg);
      if (pitch_deg !== null) {
        state.pitch = Math.max(-WALK.pitchLimit,
          Math.min(WALK.pitchLimit, pitch_deg * DEG));
      } else if (altitude_m === null) {
        // Arriving on foot levels the view. Without this you keep whatever
        // angle you had, so stepping off an aerial viewpoint down to a street
        // corner lands you staring at the cobbles — and, less visibly, aims
        // every crosshair inspection at the ground instead of the building.
        state.pitch = 0;
      }
      // T-3887: an arrival below the street (a tunnel's floor) says which floor it means.
      // An explicit platform arrival chooses between two walkable levels.
      // surfaceAt still requires a real deck underfoot.
      if (Number.isFinite(platformY)) {
        state.groundY = platformY;
        state.eyeY = platformY + WALK.eyeHeight;
      }
      const below = subsurface?.arrive?.(state.e, state.n);
      if (Number.isFinite(below)) state.groundY = below;
      state.groundY = surfaceAt(state.e, state.n);
      state.stepEase = 0; state.rampY = NaN;
      if (altitude_m !== null) {
        this.setFlying(true);
        state.eyeY = state.groundY + Math.max(FLY.minClearance, altitude_m);
        state.altitude = state.eyeY - state.groundY;
      } else {
        this.setFlying(false);
        state.eyeY = state.groundY + WALK.eyeHeight;
        state.altitude = 0;
      }
      this.apply();
      if (oldE !== state.e || oldN !== state.n || oldY !== state.eyeY) onTeleport?.(camera);
    },

    /** Stand `distance` metres from a world point, looking at it. */
    /**
     * Put the eye back where the current WALK.eyeHeight says it belongs.
     *
     * Only meaningful on foot: in free-fly the eye height is an altitude the
     * visitor is flying, not a stature, and resettling would yank them to the
     * ground mid-flight. Called when the eye-height setting changes, so the
     * slider moves the view under you instead of on the next footstep.
     */
    resettle() {
      if (state.flying) return false;
      state.groundY = surfaceAt(state.e, state.n);
      state.eyeY = state.groundY + WALK.eyeHeight;
      state.stepEase = 0; state.rampY = NaN;
      this.apply();
      return true;
    },

    /**
     * Kevin 2026-12-09 ("when you click on the thing can you pivot the view to be facing the
     * thing you are clicking on?"): turn where the visitor stands to face a world point, over
     * `seconds` (0: at once), the yaw the short way round and the pitch only gently (never past
     * `pitchMaxDeg` up or down). Nothing moves the visitor; a look of their own ends it.
     * A guided turn can also end when its step is no longer active.
     * Returns the turn's size in degrees (0 when there is nothing to turn).
     */
    faceToward(target, { seconds = 0.4, pitchMaxDeg = 20, active = null } = {}) {
      if (!target || !Number.isFinite(target.x) || !Number.isFinite(target.z)) return 0;
      const de = target.x - state.e, dn = -target.z - state.n, flat = Math.hypot(de, dn);
      if (flat < 0.3) return 0;
      const yaw = bearingToYaw((Math.atan2(de, dn) / DEG + 360) % 360);
      const dYaw = Math.atan2(Math.sin(yaw - state.yaw), Math.cos(yaw - state.yaw));
      const lim = Math.min(WALK.pitchLimit, Math.max(0, pitchMaxDeg) * DEG);
      const rise = Number.isFinite(target.y) ? target.y - state.eyeY : 0;
      const pitch = Math.max(-lim, Math.min(lim, Math.atan2(rise, flat)));
      const dPitch = pitch - state.pitch;
      if (Math.abs(dYaw) < 0.5 * DEG && Math.abs(dPitch) < 0.5 * DEG) { turn = null; return 0; }
      if (!(seconds > 0)) {
        turn = null;
        state.yaw += dYaw; state.pitch = pitch;
        this.apply();
      } else turn = { yaw: state.yaw, pitch: state.pitch, dYaw, dPitch, t: 0, seconds, active };
      return Math.max(Math.abs(dYaw), Math.abs(dPitch)) / DEG;
    },
    /** Whether a faceToward turn is still under way. */
    get turning() { return !!turn; },

    lookAt(target, distance = 26, fromBearingDeg = null) {
      turn = null;
      const te = target.x;
      const tn = -target.z;
      const bearing = fromBearingDeg ?? 200;   // stand south-west of the subject
      const rad = bearing * DEG;
      state.e = te + Math.sin(rad) * distance;
      state.n = tn + Math.cos(rad) * distance;
      state.stepEase = 0; state.rampY = NaN;
      state.groundY = surfaceAt(state.e, state.n);
      state.eyeY = state.groundY + WALK.eyeHeight;

      const de = te - state.e;
      const dn = tn - state.n;
      state.yaw = bearingToYaw((Math.atan2(de, dn) / DEG + 360) % 360);
      const rise = (target.y || 4) - state.eyeY;
      state.pitch = Math.atan2(rise, Math.hypot(de, dn));
      this.apply();
    },

    /**
     * Enter or leave free-fly.
     *
     * Leaving SNAPS to the ground, which was not the first instinct. Letting
     * the walk path's existing ground-smoothing fly the eye down looked elegant
     * and is wrong at altitude: that term is exponential with a 14/s constant,
     * so it covers 87% of the drop in the first second — from 175 m that is a
     * 150 m/s plummet, and the remaining 13% then crawls for several seconds.
     * Both halves are bad. A rate-limited descent instead is a seven-second
     * cutscene nobody asked for. Snapping is honest and instant: you were
     * above this spot, now you are standing on it.
     */
    setFlying(on) {
      const next = !!on;
      if (next === state.flying) return next;
      state.flying = next;
      state.blocked = false;
      state.stepEase = 0; state.rampY = NaN;
      if (!next) {
        // Landing inside a building is possible — nothing pushed you out while
        // you were in the air — so clear the footprints before settling.
        const clear = pushOut(state.e, state.n);
        state.e = clear.e;
        state.n = clear.n;
        state.groundY = surfaceAt(state.e, state.n);
        state.eyeY = state.groundY + WALK.eyeHeight;
        state.altitude = 0;
        this.apply();
      }
      return state.flying;
    },

    /**
     * Free movement. Deliberately does NOT call tryStep or pushOut: the
     * step-up rule and the footprint capsule are the two things that make
     * walking honest, and they are exactly what you are asking to leave.
     * Terrain is still a floor — you may skim the prairie, not tunnel it.
     */
    updateFly(dt, intent) {
      let f = intent.forward;
      let s = intent.strafe;
      const mag = Math.hypot(f, s);
      if (mag > 1) { f /= mag; s /= mag; }

      state.groundY = surfaceAt(state.e, state.n);
      const gain = FLY.altitudeGain(state.eyeY - state.groundY);
      const base = intent.sprint ? FLY.sprintSpeed : FLY.speed;
      const speed = base * gain;

      // Forward follows the LOOK direction, pitch included — the whole point is
      // to nose up and rise away from the town, or dive back into it. Strafe
      // stays level, so sliding sideways for a better angle does not drift you
      // up or down without asking.
      const cosP = Math.cos(state.pitch);
      const sinY = Math.sin(state.yaw);
      const cosY = Math.cos(state.yaw);
      const fx = -sinY * cosP, fz = -cosY * cosP, fy = Math.sin(state.pitch);
      const rx = cosY, rz = -sinY;

      const dx = (fx * f + rx * s) * speed * dt;
      const dz = (fz * f + rz * s) * speed * dt;
      const dy = fy * f * speed * dt + intent.rise * FLY.riseSpeed * gain * dt;

      state.e += dx;
      state.n += -dz;                      // world -z is north
      state.eyeY += dy;

      const floor = surfaceAt(state.e, state.n) + FLY.minClearance;
      state.eyeY = Math.max(floor, Math.min(maxFlyAltitude, state.eyeY));
      state.groundY = surfaceAt(state.e, state.n);
      state.altitude = state.eyeY - state.groundY;
      state.speed = Math.hypot(dx, dz, dy) / Math.max(dt, 1e-6);

      this.apply();
    },

    /** Write the camera. The ONLY place the camera transform is authored. */
    apply(ridePitch = 0, rideRoll = 0) {
      let eye = state.eyeY + state.bob + (state.flying ? 0 : state.stepEase);
      // T-3887: in a low bore the eye stoops (or sits) under its crown; eyeY stays the stature.
      const cap = !state.flying && subsurface?.eyeCap ? subsurface.eyeCap(state.e, state.n, state.groundY) : null;
      if (Number.isFinite(cap)) eye = Math.min(eye, state.groundY + cap);
      enuToWorld(state.e, state.n, eye, world);
      camera.position.copy(world);
      euler.set(state.pitch + ridePitch, state.yaw, rideRoll, 'YXZ');
      camera.quaternion.setFromEuler(euler);
    },

    /**
     * @param {number} dt seconds
     * @param {object} intent  the shared intent object
     */
    update(dt, intent) {
      // A turn to face something eases on unless the visitor takes the look themselves.
      if (turn) {
        if (intent.yawDelta || intent.pitchDelta || (turn.active && !turn.active())) turn = null;
        else {
          turn.t = Math.min(1, turn.t + (dt > 0 ? dt / turn.seconds : 0));
          const k = turn.t * turn.t * (3 - 2 * turn.t);
          state.yaw = turn.yaw + turn.dYaw * k;
          state.pitch = turn.pitch + turn.dPitch * k;
          if (turn.t >= 1) turn = null;
        }
      }
      state.yaw += intent.yawDelta;
      state.pitch = Math.max(-WALK.pitchLimit,
        Math.min(WALK.pitchLimit, state.pitch + intent.pitchDelta));
      intent.clearLook();

      if (intent.flying !== state.flying) this.setFlying(intent.flying);
      if (state.flying) { this.updateFly(dt, intent); return; }

      let f = intent.forward;
      let s = intent.strafe;
      const mag = Math.hypot(f, s);
      if (mag > 1) { f /= mag; s /= mag; }
      const e0 = state.e, n0 = state.n;

      const speed = intent.sprint ? WALK.sprintSpeed : WALK.speed;
      state.speed = Math.hypot(f, s) * speed;

      if (state.speed > 0) {
        // Camera-relative, flattened to the ground plane.
        const sinY = Math.sin(state.yaw);
        const cosY = Math.cos(state.yaw);
        const fx = -sinY, fz = -cosY;       // forward in world XZ
        const rx = cosY, rz = -sinY;        // right in world XZ
        const dx = (fx * f + rx * s) * speed * dt;
        const dz = (fz * f + rz * s) * speed * dt;

        const step = walkStride(state.e, state.n, dx, -dz);   // world -z is north
        const way = Math.hypot(dx, dz);
        if (way > 1e-6) { state.rampE = dx / way; state.rampN = -dz / way; }
        state.blocked = !step.ok;
        state.e = step.e;
        state.n = step.n;
      } else {
        state.blocked = false;
      }

      // T-3553: off the people first (a walking figure may come into a standing visitor),
      // then the buildings, so a wall always wins and nobody shoves the visitor into one.
      const apart = clearOfPeople(state.e, state.n, e0, n0);
      state.e = apart.e;
      state.n = apart.n;
      // Every frame, not only while walking: a building whose placement moves
      // under a standing visitor should push them out, not swallow them.
      const clear = pushOut(state.e, state.n);
      state.e = clear.e;
      state.n = clear.n;
      // T-3887: and inside a tunnel's walls, or off its railings from the street; a seat holds.
      if (subsurface?.clamp) {
        const held = subsurface.clamp(state.e, state.n, state.groundY, WALK.radius, e0, n0);
        if (held) { state.e = held.e; state.n = held.n; }
      }

      // Walking is a constraint, not a camera animation: the eye stays exactly
      // WALK.eyeHeight above the SAME bilinear heightfield that built the mesh.
      // The old exponential easing lagged behind on every rise and fall, so the
      // visitor visibly entered a bank while climbing and floated while coming
      // down.  Bilinear sampling already makes ordinary terrain continuous;
      // the 0.35 m step rule above is the only place an actual step may occur.
      const wasGround = state.groundY;
      state.groundY = surfaceAt(state.e, state.n);
      state.eyeY = state.groundY + WALK.eyeHeight;
      state.altitude = 0;
      // T-3442: and where one does, the camera takes it over STEP_EASE_S, not in a frame.
      // Kevin 2026-12-17: the eye follows the floor's mean along the way walked (RAMP_HALF_M).
      const eased = wasGround + state.stepEase;
      // only while the walk carries the visitor on: stopped (or held at a wall or a shut leaf)
      // the eye settles back over its own floor
      const along = !state.blocked && Math.hypot(state.e - e0, state.n - n0) > 1e-4;
      const ramp = along ? rampAt(state.e, state.n, state.groundY) : state.groundY;
      const jump = ramp - state.rampY;
      let lag = 0;
      // T-4752. The raised sidewalks at Sherman House and Lake Street
      // stand about half a metre over the road. The ramp deliberately
      // ignores the lower street. Ease the eye down on leaving the curb,
      // with no change to the floor, permitted ascent or large relocations.
      const curbDown = along && jump < -(WALK.stepUp + 0.05)
        && jump >= -2 * WALK.stepUp && wasGround - state.groundY > WALK.stepUp;
      if (curbDown || (Number.isFinite(jump) && Math.abs(jump) <= WALK.stepUp + 0.05)) {
        // the ramp itself is the glide along a walk; anything else eases over STEP_EASE_S
        lag = curbDown || (Math.abs(jump) > STEP_EASE_MIN_M && !along) ? eased - ramp : eased + jump - ramp;
        lag = Math.abs(lag) < 1e-4 ? 0
          : Math.max(-0.5, Math.min(0.5, lag * Math.exp(-Math.max(0, dt) / STEP_EASE_S)));
      }
      state.rampY = ramp;
      state.stepEase = ramp + lag - state.groundY;

      this.apply();
    },
  };
}
