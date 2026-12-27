/**
 * build_goto_places.mjs — the places Go to lists that no structure record carries (T-3993).
 *
 * Kevin, 2026-12-04: "I want to make sure that we have all of the notable stops in the go to
 * list, like the [tunnel] entrances, and other general ones like the docks north of the River,
 * the train station, etc".
 *
 * Go to (destinations.js) lists the scene's viewpoints, corners, structure records, people,
 * firms and photo views. 1812, 1835 and 1904 draw their notable places as structure records, so
 * they are listed already; 1871 draws most of its city through LAYERS — the skyline landmarks,
 * the railway's depots, the river tunnels and the Lake Tunnel, the swing bridges, the quays the
 * hulls lie at, the lumber slips, the parks — and none of those was a row. This tool reads those
 * layers and writes one row per place, with the spot Go to sets the visitor down on:
 *
 *   data/goto/<scene>.json   { places: [{ id, label, title, sub, glyph, e, n, yaw_deg,
 *                              pitch_deg, of: [e, n], from }] }
 *
 * A STAND IS NEVER IN A BUILDING OR THE WATER (Kevin 2026-11-13, "Find/Follow never lands
 * inside a house"). Every stand is on dry modelled ground (or on a deck: a quay, a bridge),
 * inside the scene's box, and at least CLEAR_M outside every footprint the town draws there:
 * the structure records (navigation.js outlines), the 1871 city's generated lots and its named
 * street walls, the landmark footprints, and the tunnels' walls above the street. Where the
 * place fronts a street the stand is on the nearest sidewalk, facing it; else the nearest free
 * ring point round it.
 *
 *   node tools/build_goto_places.mjs            write data/goto/<scene>.json for every scene
 *   node tools/build_goto_places.mjs --check    re-derive and compare; refuse a bad stand
 *   … --scene 1871                              one scene
 */
import { pavingData } from '../renderers/web/js/paving-data.js';
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { loadHeightfield, sceneOutlines, inPolygon } from './measure_anchors.mjs';
import { createTunnelWalk, frameOf } from '../renderers/web/js/tunnels-1871-walk.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** Metres a stand keeps from any wall. */
export const CLEAR_M = 1.2;
/** How far from a place a sidewalk stand may be before the ring search is tried too. */
const WALK_REACH_M = 160;
const EYE_M = 1.7;
const r2 = (x) => Math.round(x * 100) / 100;
const r1 = (x) => Math.round(x * 10) / 10;
const DEG = 180 / Math.PI;
const bearing = (from, to) => (((Math.atan2(to[0] - from[0], to[1] - from[1]) * DEG) % 360) + 360) % 360;
const CARD = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const cardinal = (deg) => CARD[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
const CARD4 = ['north', 'east', 'south', 'west'];
const cardinal4 = (deg) => CARD4[Math.round((((deg % 360) + 360) % 360) / 90) % 4];

const readJson = async (rel) => JSON.parse(await readFile(path.join(ROOT, rel), 'utf8'));
const readMaybe = async (rel) => (existsSync(path.join(ROOT, rel)) ? readJson(rel) : null);

// ---- geometry ---------------------------------------------------------------------------
function closestOnSeg(p, a, b) {
  const de = b[0] - a[0], dn = b[1] - a[1], L2 = de * de + dn * dn;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * de + (p[1] - a[1]) * dn) / L2)) : 0;
  return [a[0] + de * t, a[1] + dn * t];
}
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
function polyEdgeDist(p, poly) {
  let m = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) m = Math.min(m, dist(p, closestOnSeg(p, poly[j], poly[i])));
  return m;
}
/** Distance from p to the place: 0 inside its outline, else to its edge (or its centre). */
const placeDist = (p, place) => (place.poly ? (inPolygon(p, place.poly) ? 0 : polyEdgeDist(p, place.poly)) : dist(p, place.at));
function centroid(poly) {
  let e = 0, n = 0;
  for (const [x, y] of poly) { e += x; n += y; }
  return [e / poly.length, n / poly.length];
}
/** The 1871 city's lot rectangle (city-context.js placement). */
function rect1871(e, n, w, d, bearingDeg) {
  const rad = -bearingDeg * Math.PI / 180, c = Math.cos(rad), s = Math.sin(rad);
  return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, z]) => [e + c * x + s * z, n + s * x - c * z]);
}
/** The 1904 context's rectangle (context.js corners). */
function rect1904(e, n, w, d, bearingDeg) {
  const t = bearingDeg * Math.PI / 180, u = [Math.sin(t), Math.cos(t)], v = [u[1], -u[0]];
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [e + v[0] * a * w / 2 + u[0] * b * d / 2, n + v[1] * a * w / 2 + u[1] * b * d / 2]);
}

/** A grid of obstacle polygons and wall segments, for "is this spot clear". */
function obstacleIndex(cell = 40) {
  const grid = new Map();
  const key = (i, j) => `${i},${j}`;
  const add = (o) => {
    const xs = o.poly.map((p) => p[0]), ys = o.poly.map((p) => p[1]);
    o.box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    for (let i = Math.floor((o.box[0] - CLEAR_M) / cell); i <= Math.floor((o.box[2] + CLEAR_M) / cell); i++) {
      for (let j = Math.floor((o.box[1] - CLEAR_M) / cell); j <= Math.floor((o.box[3] + CLEAR_M) / cell); j++) {
        const k = key(i, j);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(o);
      }
    }
  };
  /** The first obstacle within CLEAR_M of p (a wall segment counts its own half-width), or null. */
  const hit = (p, clear = CLEAR_M) => {
    for (const o of grid.get(key(Math.floor(p[0] / cell), Math.floor(p[1] / cell))) ?? []) {
      if (p[0] < o.box[0] - clear - (o.half ?? 0) || p[0] > o.box[2] + clear + (o.half ?? 0)
        || p[1] < o.box[1] - clear - (o.half ?? 0) || p[1] > o.box[3] + clear + (o.half ?? 0)) continue;
      if (o.seg) { if (dist(p, closestOnSeg(p, o.poly[0], o.poly[1])) < o.half + clear) return o; continue; }
      if (inPolygon(p, o.poly) || polyEdgeDist(p, o.poly) < clear) return o;
    }
    return null;
  };
  /** Whether p is inside any obstacle but `own` (a sightline's test: no clearance). */
  const inOther = (p, own) => {
    for (const o of grid.get(key(Math.floor(p[0] / cell), Math.floor(p[1] / cell))) ?? []) {
      if (o.id === own || p[0] < o.box[0] - (o.half ?? 0) || p[0] > o.box[2] + (o.half ?? 0) || p[1] < o.box[1] - (o.half ?? 0) || p[1] > o.box[3] + (o.half ?? 0)) continue;
      if (o.seg ? dist(p, closestOnSeg(p, o.poly[0], o.poly[1])) < o.half : inPolygon(p, o.poly)) return true;
    }
    return false;
  };
  return { add, hit, inOther, addSeg: (a, b, half, id) => add({ id, poly: [a, b], seg: true, half }) };
}

/** Sidewalk centrelines near a point, as [a, b] pairs. */
function lineIndex(lines, cell = 100) {
  const grid = new Map();
  for (const ln of lines) {
    const [a, b] = ln;
    const i0 = Math.floor(Math.min(a[0], b[0]) / cell), i1 = Math.floor(Math.max(a[0], b[0]) / cell);
    const j0 = Math.floor(Math.min(a[1], b[1]) / cell), j1 = Math.floor(Math.max(a[1], b[1]) / cell);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = `${i},${j}`;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(ln);
    }
  }
  return (p, reach) => {
    const out = new Set();
    for (let i = Math.floor((p[0] - reach) / cell); i <= Math.floor((p[0] + reach) / cell); i++) {
      for (let j = Math.floor((p[1] - reach) / cell); j <= Math.floor((p[1] + reach) / cell); j++) {
        for (const ln of grid.get(`${i},${j}`) ?? []) out.add(ln);
      }
    }
    return [...out];
  };
}

// ---- the scene's ground ------------------------------------------------------------------
async function sceneGround(scene) {
  const sceneFile = await readJson(`data/scenes/${scene}.json`);
  const hf = await loadHeightfield(sceneFile.terrain_epoch, sceneFile.terrain_apron ?? null);
  const water = hf.meta.water_surface_m ?? 0;
  const obstacles = obstacleIndex();
  const outlines = await sceneOutlines(scene);
  const decks = [];
  const registry = new Set();
  for (const o of outlines) {
    registry.add(o.id);
    if (Number.isFinite(o.walk_surface_m) || o.deck_surface) { decks.push(o.poly); continue; }
    if (o.ground) continue;
    obstacles.add({ id: o.id, poly: o.poly });
  }
  const titles = new Map();
  for (const id of registry) {
    try {
      const s = await readJson(`data/sidecars/${scene}/${id}.json`);
      titles.set(id, String(s.title ?? s.attributes?.title?.value ?? ''));
    } catch { /* an outline without a readable record is still an obstacle */ }
  }
  return { sceneFile, hf, water, obstacles, decks, registry, titles };
}

/** Whether a visitor may be set down at p: in the box, on dry ground or a deck, clear of walls. */
function makeFree(ground) {
  const { hf, water, obstacles, decks } = ground;
  const onDeck = (p) => decks.some((d) => inPolygon(p, d));
  const why = (p) => {
    if (!hf.contains(p[0], p[1])) return 'outside the box';
    if (!(hf.sample(p[0], p[1]) > water + 0.15) && !onDeck(p)) return 'in the water';
    const o = obstacles.hit(p);
    return o ? `in or against ${o.id}` : null;
  };
  return { why, ok: (p) => why(p) === null };
}

/**
 * T-4137 (the owner's 1871 walk, 2026-12-11): Go to the north pier, an Illinois Central slip or a
 * lumber canal set the visitor down "in a pit with the ground drawn overhead" or "standing on the
 * water". Those stands were dry by the heightfield, but on the cut's bank: the slope from the town's
 * grade down to the water, 0.2-0.5 m above it, where the drawn grounds and streets stay at grade
 * over the visitor's head. A waterside stand is on the quay instead: ground at least
 * QUAY_ABOVE_WATER_M over the water, as high as the ground round it (no bank under the feet), and
 * the water in view ahead.
 */
export const QUAY_ABOVE_WATER_M = 2.0;
/** How much lower than the highest ground within QUAY_LEVEL_R_M a quay stand may be. */
const QUAY_LEVEL_M = 0.35, QUAY_LEVEL_R_M = 12;
/** The water a waterside stand looks at: within this cone of its facing and this far out. */
const QUAY_VIEW_DEG = 35, QUAY_VIEW_M = 60;
function quayTests(ground) {
  const { hf, water } = ground;
  const level = (p) => {
    const h = hf.sample(p[0], p[1]);
    if (!(h >= water + QUAY_ABOVE_WATER_M)) return `${(h - water).toFixed(2)} m over the water, on the bank`;
    let top = h;
    for (let r = 4; r <= QUAY_LEVEL_R_M; r += 4) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * 2 * Math.PI;
        top = Math.max(top, hf.sample(p[0] + r * Math.sin(a), p[1] + r * Math.cos(a)));
      }
    }
    return top - h > QUAY_LEVEL_M ? `${(top - h).toFixed(2)} m under the ground beside it, on a slope` : null;
  };
  const seesWater = (p, yaw) => {
    for (let da = -QUAY_VIEW_DEG; da <= QUAY_VIEW_DEG; da += 5) {
      const a = ((yaw + da) * Math.PI) / 180;
      for (let r = 2; r <= QUAY_VIEW_M; r += 2) if (!(hf.sample(p[0] + r * Math.sin(a), p[1] + r * Math.cos(a)) > water)) return true;
    }
    return false;
  };
  return { level, seesWater };
}
/** The nearest quay stand to `anchor` that is free, level and looks along `yaw` at the water. */
function quayStand({ anchor, yaw, reach = 90 }, { free, quay }) {
  if (free.ok(anchor) && !quay.level(anchor) && quay.seesWater(anchor, yaw)) return anchor;
  for (let r = 1.5; r <= reach; r += 1.5) {
    const steps = Math.max(16, Math.ceil(2 * Math.PI * r / 1.5));
    for (let k = 0; k < steps; k++) {
      const a = 2 * Math.PI * k / steps;
      const p = [anchor[0] + r * Math.sin(a), anchor[1] + r * Math.cos(a)];
      if (free.ok(p) && !quay.level(p) && quay.seesWater(p, yaw)) return p;
    }
  }
  return null;
}

/** Whether the lines from p to the footprint's nearest wall and to its centre reach it through
 *  nothing else. */
function seesWhole(p, place, obstacles) {
  let near = null;
  for (let i = 0; i < place.poly.length; i++) {
    const c = closestOnSeg(p, place.poly[i], place.poly[(i + 1) % place.poly.length]);
    if (!near || dist(p, c) < dist(p, near)) near = c;
  }
  return clearTo(p, near, place, obstacles) && clearTo(p, place.at, place, obstacles);
}
function clearTo(p, to, place, obstacles) {
  const L = dist(p, to), steps = Math.max(1, Math.ceil(L / 1.5));
  for (let k = 1; k < steps; k++) {
    const q = [p[0] + (to[0] - p[0]) * k / steps, p[1] + (to[1] - p[1]) * k / steps];
    if (inPolygon(q, place.poly)) return true;
    if (obstacles.inOther(q, place.own)) return false;
  }
  return true;
}

/** The best stand for a place: the nearest clear sidewalk point, else the nearest clear ring point.
 *  A building (`view`) is stood back from: across its street, far enough to see its front whole,
 *  with nothing between (Go to's arrival at the Michigan Southern depot was a walk along its wall,
 *  2026-12-04); where no such point is clear, the nearest. */
function standFor(place, { free, walksNear, obstacles }) {
  if (place.view && place.poly && obstacles) {
    const back = standFor({ ...place, view: false, minDist: place.view, sees: (p) => seesWhole(p, place, obstacles) }, { free, walksNear });
    if (back) return back;
  }
  let best = null;
  const consider = (q, how) => {
    // T-4183: the point the row will carry (to the centimetre), so rounding never sets it inside
    // a footprint's clearance
    const p = [r2(q[0]), r2(q[1])];
    if (place.inside === false && place.poly && inPolygon(p, place.poly)) return;
    if (!free.ok(p)) return;
    const d = placeDist(p, place);
    if (d < (place.minDist ?? 0)) return;
    if (place.sees && !place.sees(p)) return;
    if (!best || d < best.d - 1e-6) best = { p, d, how };
  };
  const centre = place.at;
  if (walksNear) {
    const reach = (place.reach ?? 0) + WALK_REACH_M;
    for (const [a, b] of walksNear(centre, reach)) {
      const L = dist(a, b), steps = Math.max(1, Math.ceil(L / 2));
      for (let k = 0; k <= steps; k++) consider([a[0] + (b[0] - a[0]) * k / steps, a[1] + (b[1] - a[1]) * k / steps], 'walk');
    }
  }
  if (!best || best.d > 25) {
    const r0 = place.poly ? Math.max(...place.poly.map((q) => dist(q, centre))) : 0;
    for (let r = Math.max(2, r0 * 0.3); r <= r0 + 120; r += 2) {
      const steps = Math.max(24, Math.ceil(2 * Math.PI * r / 3));
      for (let k = 0; k < steps; k++) {
        const a = 2 * Math.PI * k / steps;
        consider([centre[0] + r * Math.sin(a), centre[1] + r * Math.cos(a)], 'ring');
      }
      if (best && best.how === 'ring') break;
    }
  }
  return best;
}

/** How far back from a footprint to stand to see it: two-thirds of its reach, 8 m to the 16 m
 *  of a 66 ft street's far walk. */
const viewBack = (poly, at) => Math.max(8, Math.min(16, Math.max(...poly.map((q) => dist(q, at))) * 0.66));

function row(place, stand) {
  const look = place.look ?? place.at;
  const yaw = place.yaw ?? bearing(stand, look);
  const far = Math.max(1, dist(stand, look));
  const pitch = place.pitch ?? Math.max(-10, Math.min(12, Math.atan2((place.top ?? 0) * 0.5 - EYE_M, far) * DEG));
  return {
    id: place.id, label: place.label, ...(place.title && place.title !== place.label ? { title: place.title } : {}),
    sub: place.sub, glyph: place.glyph, e: r2(stand[0]), n: r2(stand[1]), yaw_deg: r1(yaw), pitch_deg: r1(Math.max(0, pitch)),
    of: [r2(place.at[0]), r2(place.at[1])], from: place.from,
  };
}

// ---- 1871 --------------------------------------------------------------------------------
const LANDMARK_KEEP_MASSING = new Set(['douglas_tomb_1871', 'canal_entrance_bridgeport_1871']);
/** The landmarks the skyline draws that are one place among many ("A lumber yard"), parts of
 *  another (the Union Depot's shed, the breakwater's south line) or fences: not rows. */
const LANDMARK_SKIP = /^(?:lake_park_fence_|ic_yard_|ic_depot_|michigan_row_back_yards|union_depot_train_shed|breakwater_south|michigan_central_freight_2|fort_wayne_freight_house_south)/;
function landmarkWords(l) {
  const id = l.id, name = l.name;
  if (/depot/.test(id) && !/freight/.test(id)) return ['Railway station', 'train'];
  if (l.kind === 'shed' || /freight/.test(id)) return ['Railway freight house', 'train'];
  if (l.kind === 'tower_building' && /depot/.test(id)) return ['Railway station', 'train'];
  if (l.kind === 'church') return ['Church', 'church'];
  if (l.kind === 'pier') return ['Harbour pier', 'pier'];
  if (l.kind === 'pens') return ['Stock yards', 'stable'];
  if (l.kind === 'gasworks') return ['Gas works', 'works'];
  if (l.kind === 'yard') return ['Lumber yard', 'wharf'];
  if (l.kind === 'works' || /mill/i.test(name)) return ['Works', 'works'];
  if (id === 'douglas_tomb_1871') return ['Monument', 'view'];
  if (id === 'canal_entrance_bridgeport_1871') return ['Canal', 'wharf'];
  return ['Landmark', 'street'];
}

/** A slip's centreline head first: the end with more land round it (the other is its mouth). */
function slipHeadFirst(points, ground) {
  const landAround = (p) => {
    let dry = 0;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * 2 * Math.PI;
      if (ground.hf.sample(p[0] + 40 * Math.sin(a), p[1] + 40 * Math.cos(a)) > ground.water) dry++;
    }
    return dry;
  };
  return landAround(points.at(-1)) > landAround(points[0]) ? [...points].reverse() : points;
}
/** A pier's two ends on its centreline: `root` the one nearer dry ground, `tip` the other. */
function pierEnds(l, ground) {
  const t = (l.bearing * Math.PI) / 180, u = [Math.sin(t), Math.cos(t)], half = (l.d ?? 0) / 2;
  const a = [l.e - u[0] * half, l.n - u[1] * half], b = [l.e + u[0] * half, l.n + u[1] * half];
  const toLand = (p) => {
    for (let r = 0; r <= 400; r += 4) {
      for (let k = 0; k < 16; k++) {
        const ang = (k / 16) * 2 * Math.PI;
        if (ground.hf.sample(p[0] + r * Math.sin(ang), p[1] + r * Math.cos(ang)) >= ground.water + QUAY_ABOVE_WATER_M) return r;
      }
    }
    return Infinity;
  };
  return toLand(a) <= toLand(b) ? { root: a, tip: b } : { root: b, tip: a };
}

async function places1871(ground) {
  const out = [];
  const ctx = await readJson('data/context/1871.json');
  const plan = await readJson('data/context/1871/plan.json');
  const walls = await readMaybe('data/context/1871/street_walls.json');
  const lms = (await readJson('data/landmarks/1871.json')).landmarks;
  const tunnels = await readJson('data/tunnels/1871.json');
  const vessels = (await readJson('data/boats/vessels_1871.json')).vessels;
  const railway = await readJson('data/railway/1871.json');
  const transit = await readMaybe('data/transport/horse_railways_1871.json');
  const tw = createTunnelWalk(tunnels);

  // Obstacles: every lot the city draws, the named street walls, the landmarks' footprints, and
  // the tunnels' walls that stand above the street (the cuts' sides, the pump house).
  for (const b of ctx.buildings) ground.obstacles.add({ id: b.id, poly: rect1871(b.e, b.n, b.width_m, b.depth_m, b.bearing_deg ?? 0) });
  for (const f of walls?.fill ?? []) ground.obstacles.add({ id: f[0], poly: rect1871(f[1], f[2], f[3], f[4], f[6] ?? 0) });
  for (const l of lms) if (Array.isArray(l.pts) && l.pts.length >= 3 && l.kind !== 'pier') ground.obstacles.add({ id: l.id, poly: l.pts });
  for (const s of tw.segs) if (s.y1 > tunnels.street_y + 0.3) ground.obstacles.addSeg(s.a, s.b, s.half, 'tunnel_wall');
  for (const d of ctx.walk_decks) ground.decks.push(d.pts);
  const free = makeFree(ground);
  const walks = ctx.walk_surfaces.filter((w) => w.kind === 'walk').map((w) => [w.a, w.b]);
  const walksNear = lineIndex(walks);
  const junctions = ctx.junctions;
  const corner = (p) => {
    let best = null;
    const short = (s) => String(s).replace(/ and bridge approaches$/, '').replace(/^(?:North|South|West) (?=\w+ Street$)/, '');
    for (const [e, n, a, b] of junctions) {
      if (!a || !b || short(a) === short(b)) continue;
      const d = Math.hypot(e - p[0], n - p[1]);
      if (!best || d < best.d) best = { d, a, b };
    }
    if (!best || best.d > 220) return null;
    return `${short(best.a)} and ${short(best.b)}`;
  };
  const quay = quayTests(ground);
  const put = (place) => {
    const stand = place.quay ? (() => { const p = quayStand(place.quay, { free, quay }); return p && { p, how: 'quay' }; })()
      : place.stand && free.ok(place.stand) ? { p: place.stand, how: 'given' } : standFor(place, { free, walksNear, obstacles: ground.obstacles });
    if (!stand) throw new Error(`${place.id}: no clear, dry stand within reach`);
    const near = place.near === false ? null : corner(stand.p);
    out.push(row({ ...place, sub: [place.sub, near].filter(Boolean).join(' · ') }, stand.p));
  };
  const registryNames = new Set([...ground.titles.values()].map((t) => t.toLowerCase()));

  // The river tunnels: an entrance at each end of each, standing on the street at the top of the
  // cut and looking down it; Washington Street's foot passage, at each stair's door.
  for (const r of tw.rivers) {
    const t = r.t;
    for (const [end, s, look] of [['a', 0, 1], ['b', r.L, -1]]) {
      const top = r.f.world(s, 0), dir = [r.f.ue * look, r.f.un * look];
      const stand = [top[0] - dir[0] * 9, top[1] - dir[1] * 9];
      const way = cardinal(bearing(r.f.world(r.L / 2, 0), top));
      put({ id: `${t.id}:${way.replace(/-/g, '_')}_entrance`, label: `${t.name}, ${way} entrance`, sub: 'Tunnel entrance', glyph: 'tunnel',
        at: top, look: r.f.world(s + look * 40, 0), stand, pitch: 4, from: `tunnels:${t.id}` });
    }
  }
  for (const pass of tw.passages) {
    for (const st of pass.stairs) {
      const out1 = [pass.r.f.we * pass.side, pass.r.f.wn * pass.side];
      const stand = [st.at[0] + out1[0] * (st.R + 1.6), st.at[1] + out1[1] * (st.R + 1.6)];
      put({ id: `${pass.r.t.id}:foot_passage_${st.end}`, label: `${pass.r.t.name}, foot passage stair at ${st.street ?? 'the street'}`,
        title: `The stair down to ${pass.r.t.name}'s foot passage, at ${st.street ?? 'the street'}`,
        sub: 'Tunnel entrance', glyph: 'tunnel', at: st.at, stand, pitch: 0, near: false, from: `tunnels:${pass.r.t.id}` });
    }
  }
  // The Lake Tunnel's shore shaft: its cage goes down to the bore and the ride out to the crib.
  const lt = tunnels.lake_tunnel;
  {
    const sh = tw.shaftOf('shore'), sf = frameOf(sh.at, lt.u);
    // At the curb's gate (on the frame's left, tunnels-1871.js), inside the shaft's reach
    // (tunnels-1871-walk.js shaftNear, 3 m) and between the headframe's posts, facing the shaft.
    let stand = null;
    for (const [s, x] of [[0, 2.8], [-2.8, 0], [2.8, 0], [0, -2.8]]) {
      const p = sf.world(s, x);
      if (!stand && free.ok(p)) stand = p;
    }
    put({ id: `${lt.id}:shore_shaft`, label: 'Lake Tunnel shaft, to the crib', title: 'The Lake Tunnel\'s shore shaft, where the cage goes down to the ride out to the crib',
      sub: 'Tunnel entrance', glyph: 'tunnel', at: sh.at, stand, pitch: 0, from: `tunnels:${lt.id}` });
    // The crib itself is not a row: it stands two miles out, past the ground the router walks, and
    // the visitor reaches it the way its keepers did, down this shaft and out on the tunnel's railway.
  }

  // The depots (the railway's stations) and every named landmark the skyline draws.
  const stationOf = new Map();
  for (const s of railway.stations) for (const id of s.structure_ids) stationOf.set(id, s);
  const seenStation = new Set();
  for (const l of lms) {
    if (ground.registry.has(l.id) || LANDMARK_SKIP.test(l.id)) continue;
    // Past the scene's modelled ground (the stock yards, the Hough House): drawn on the
    // skyline, with nowhere to stand.
    if (!ground.hf.contains(l.e, l.n)) continue;
    if (l.kind === 'massing' && !LANDMARK_KEEP_MASSING.has(l.id)) continue;
    if (/^A /.test(l.name) || /^lumber_district_yard_/.test(l.id)) continue;
    const st = stationOf.get(l.id);
    if (st) { if (seenStation.has(st.id)) continue; seenStation.add(st.id); }
    if (registryNames.has(String(l.name).toLowerCase())) continue;
    const [sub, glyph] = landmarkWords(l);
    const poly = Array.isArray(l.pts) && l.pts.length >= 3 ? l.pts : null;
    // T-4137: a pier is stood at on the quay by its root, facing out along it to its far end
    const pier = l.kind === 'pier' && poly ? pierEnds(l, ground) : null;
    put({ id: `landmark:${l.id}`, label: st?.name ?? l.name, title: st ? `${st.name} (${st.company})` : null, sub, glyph, at: [l.e, l.n], poly,
      ...(pier ? { quay: { anchor: pier.root, yaw: bearing(pier.root, pier.tip) }, yaw: bearing(pier.root, pier.tip), pitch: 0 } : {}),
      reach: poly ? Math.max(...poly.map((q) => dist(q, [l.e, l.n]))) : 0, top: l.kind === 'church' ? l.top : Math.min(l.top ?? 0, 20),
      inside: false, own: l.id, view: poly ? viewBack(poly, [l.e, l.n]) : 0, from: `landmarks:${l.id}` });
  }
  // T-4118 (Kevin, 2026-12-09: "I was trying to navigate to one of the marked chicago city
  // railway stops at the end of the line and could not find the line, and it would be good to
  // have those stops for all lines in your go to"): every transit stop the city draws. Each
  // horse railway line's ends (one row where lines meet), Edwards' departure points the map
  // marks, and each Parmelee omnibus run's two stands, the hotel door and the depot. Each is
  // named with its line and its street, and set down on the sidewalk beside it, facing it.
  if (transit) for (const stop of transitStops(transit, { contains: (p) => ground.hf.contains(p[0], p[1]), corner, stationOf, titles: ground.titles })) put(stop);
  // The lumber district: its yards as one place, by the slips Mitchell names.
  const yards = lms.filter((l) => /^lumber_district_yard_/.test(l.id));
  if (yards.length) {
    const c = centroid(yards.map((l) => [l.e, l.n]));
    put({ id: 'landmark:lumber_district_1871', label: 'The lumber district', sub: 'Lumber yards', glyph: 'wharf', at: c, near: true, from: 'landmarks:lumber_district_yard_*' });
  }
  // T-4137: each slip from the quay at its head, the end cut into the land (the lumber canals
  // draw it first, the Illinois Central's slips last), facing down the slip to its mouth.
  for (const s of plan.slips ?? []) {
    const pts = slipHeadFirst(s.points, ground);
    const [head, next] = pts;
    put({ id: `slip:${s.id}`, label: s.name, sub: 'Lumber slip', glyph: 'wharf', at: head, look: next,
      quay: { anchor: head, yaw: bearing(head, next) }, yaw: bearing(head, next), pitch: 0, from: `plan:slips:${s.id}` });
  }

  // The swing bridges: from the street at one end, looking across.
  for (const b of ctx.bridges) {
    const deck = ctx.walk_decks.find((d) => d.id === b.id);
    if (!deck?.axis_endpoints) continue;
    const [p, q] = deck.axis_endpoints;
    let done = false;
    for (const [from, to] of [[p, q], [q, p]]) {
      const u = [from[0] - to[0], from[1] - to[1]], L = Math.hypot(...u) || 1;
      const stand = [from[0] + u[0] / L * 7, from[1] + u[1] / L * 7];
      if (!free.ok(stand)) continue;
      const river = { main_stem: 'the main river', north_branch: 'the North Branch', south_branch: 'the South Branch',
        west_fork_south_branch: 'the West Fork', north_branch_canal: 'the North Branch Canal' }[(plan.bridges.find((x) => x.id === b.id) ?? {}).river_id] ?? 'the river';
      put({ id: `bridge:${b.id}`, label: b.name, sub: `Swing bridge over ${river}`, glyph: 'bridge', at: b.center, look: b.center, stand, pitch: 0, near: false, from: `context:bridges:${b.id}` });
      done = true;
      break;
    }
    if (!done) put({ id: `bridge:${b.id}`, label: b.name, sub: 'Swing bridge', glyph: 'bridge', at: b.center, from: `context:bridges:${b.id}` });
  }

  // The docks: on each bank of each reach, the quay with the most hulls lying at it, standing on
  // the quay by its land edge and looking out at them. The main river's north bank is the docks
  // north of the river Kevin named.
  const quays = new Map(ctx.walk_decks.filter((d) => d.kind === 'quay').map((d) => [d.id, d]));
  const groups = new Map();
  for (const v of vessels) {
    if (v.state !== 'moored' || !v.quay || !quays.has(v.quay)) continue;
    const side = /_left_/.test(v.quay) ? 'left' : 'right';
    const k = `${v.reach}:${side}`;
    if (!groups.has(k)) groups.set(k, new Map());
    const g = groups.get(k);
    if (!g.has(v.quay)) g.set(v.quay, []);
    g.get(v.quay).push(v);
  }
  const REACH = { main_stem: 'the main river', north_branch: 'the North Branch', south_branch: 'the South Branch', south_fork: 'the South Fork',
    north_branch_canal: 'the North Branch Canal', west_fork_south_branch: 'the West Fork' };
  for (const [k, g] of [...groups].sort()) {
    const [reach] = k.split(':');
    // The quay in the middle of the bank's moored hulls: on the main river's north bank, the
    // North Water Street wharves between Clark and Rush, where most of its hulls lie.
    const all = [...g.values()].flat();
    const mid = [all.map((v) => v.e).sort((x, y) => x - y)[all.length >> 1], all.map((v) => v.n).sort((x, y) => x - y)[all.length >> 1]];
    const [qid, hulls] = [...g].sort((x, y) => dist([x[1][0].e, x[1][0].n], mid) - dist([y[1][0].e, y[1][0].n], mid) || x[0].localeCompare(y[0]))[0];
    const q = quays.get(qid);
    const land = q.land_edge ? centroid(q.land_edge) : centroid(q.pts);
    const c = centroid(q.pts);
    const toRiver = [c[0] - land[0], c[1] - land[1]], L = Math.hypot(...toRiver) || 1;
    const hull = [hulls[0].e, hulls[0].n];
    const side = cardinal4(bearing(hull, hulls[0].bank ?? land));
    const label = reach === 'main_stem' && side === 'north' ? 'Docks north of the river'
      : reach === 'main_stem' && side === 'south' ? 'Docks south of the river'
        : `Docks on ${REACH[reach] ?? reach.replace(/_/g, ' ')}, ${side} bank`;
    put({ id: `docks:${k.replace(':', '_')}`, label, sub: `Docks · ${all.length} hulls moored`,
      glyph: 'wharf', at: hull, look: hull, stand: [land[0] + toRiver[0] / L * 2.5, land[1] + toRiver[1] / L * 2.5], pitch: 0, from: `quays:${qid}` });
  }

  // The parks: from the sidewalk at their edge, looking in.
  const parks = [...(plan.parks ?? []).filter((p) => !/cemetery/.test(p.id) && Array.isArray(p.polygon)).map((p) => ({ id: p.id, name: p.name.replace(/ \(historical West Side park\)/, ''), polygon: p.polygon })),
    ...(ctx.unbuilt_ground ?? []).map((p) => ({ id: p.id, name: p.name.split(',')[0], polygon: p.polygon }))];
  for (const p of parks) {
    if (registryNames.has(p.name.toLowerCase())) continue;
    const c = centroid(p.polygon);
    put({ id: `park:${p.id}`, label: p.name, sub: 'Park', glyph: 'park', at: c, poly: p.polygon, inside: false, minDist: 0, pitch: 0,
      reach: Math.max(...p.polygon.map((q) => dist(q, c))), from: `park:${p.id}` });
  }
  return out;
}

// ---- T-4118: the transit stops ---------------------------------------------------------------
/** "North Clinton Street" → "Clinton Street": a line is named by its streets, not their sides. */
const bareStreet = (s) => String(s).replace(/^(?:North|South|East|West) (?=.+ (?:Street|Avenue|Road)$)/, '').replace(/ road$/i, ' Road');
/** "State Street line", "Twenty-second Street and Cottage Grove Avenue line". */
function lineName(section) {
  const streets = [...new Set((section.streets ?? []).map(bareStreet))];
  if (!streets.length) return section.name.split(',')[0];
  return `${streets.join(' & ')} line`;
}
const listWords = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : xs[0] ?? '');
/** Metres along a polyline to its nearest point to p (and that distance off it). */
function along(pts, p) {
  let best = { d: Infinity, s: 0 }, s = 0;
  for (let i = 1; i < pts.length; i++) {
    const c = closestOnSeg(p, pts[i - 1], pts[i]), d = dist(p, c);
    if (d < best.d) best = { d, s: s + dist(pts[i - 1], c) };
    s += dist(pts[i - 1], pts[i]);
  }
  return { ...best, length: s };
}
/** The point `s` metres along a closed loop. */
function atAlong(loop, s) {
  let run = 0;
  for (let i = 1; i < loop.length; i++) {
    const L = dist(loop[i - 1], loop[i]);
    if (run + L >= s) { const k = L > 0 ? (s - run) / L : 0; return [loop[i - 1][0] + (loop[i][0] - loop[i - 1][0]) * k, loop[i - 1][1] + (loop[i][1] - loop[i - 1][1]) * k]; }
    run += L;
  }
  return loop.at(-1);
}
/** The places Go to lists for the 1871 transit network (data/transport/horse_railways_1871.json). */
function transitStops(doc, { contains, corner, stationOf, titles }) {
  const out = [];
  const companies = doc.companies ?? {};
  const sections = (doc.sections ?? []).filter((s) => (s.centre?.length ?? 0) > 1);
  const MEET_M = 40;
  // The horse railways: each line's two ends, gathered where lines meet, and Edwards' departures.
  const ends = [];
  for (const sec of sections) for (const at of [sec.centre[0], sec.centre.at(-1)]) {
    const near = ends.find((c) => dist(c.at, at) <= MEET_M);
    if (near) { if (!near.sections.includes(sec)) near.sections.push(sec); } else ends.push({ at, sections: [sec] });
  }
  const departures = (doc.departures ?? []).filter((d) => Array.isArray(d.at));
  const points = [...ends.map((c) => ({ ...c, dep: departures.find((d) => dist(d.at, c.at) <= MEET_M) ?? null })),
    ...departures.filter((d) => !ends.some((c) => dist(d.at, c.at) <= MEET_M)).map((d) => ({ at: d.at, sections: [], dep: d }))];
  for (const pt of points) {
    if (!contains(pt.at)) continue;
    // Every line that runs through the stop, not only those that end at it.
    const through = sections.filter((sec) => !pt.sections.includes(sec) && along(sec.centre, pt.at).d <= MEET_M);
    const lines = [...pt.sections, ...through];
    const ops = [...new Set([...lines.map((sec) => sec.operator), ...(pt.dep?.operators ?? [])])].filter((op) => companies[op]);
    const names = [...new Set(lines.map(lineName))];
    const place = pt.dep?.name ? pt.dep.name.replace(/^the /, 'The ') : corner(pt.at);
    if (!place && !names.length) continue;
    const end = pt.sections.length === 1 && !through.length && !pt.dep;
    const what = end ? 'Horse car stop, end of the line' : pt.dep ? 'Horse car stop, where the cars leave (Edwards, 1871)' : 'Horse car stop';
    const label = names.length ? `${listWords(names)}: ${place ?? 'the end of the line'}` : place;
    const key = pt.dep?.id ?? `${(pt.sections[0] ?? lines[0]).id}_${pt.sections[0] && dist(pt.sections[0].centre[0], pt.at) <= MEET_M ? 'a' : 'b'}`;
    out.push({ id: `stop:horse:${key}`, label, title: `${label} (${listWords(ops.map((op) => companies[op].name))})`,
      sub: [what, listWords(ops.map((op) => companies[op].name))].filter(Boolean).join(' · '), glyph: 'wagon',
      at: pt.at, look: pt.at, pitch: 0, near: !!pt.dep && !!names.length, from: `transit:${pt.dep ? `departures:${pt.dep.id}` : `sections:${pt.sections.map((sec) => sec.id).join('+')}`}` });
  }
  // The omnibus: each of Parmelee's runs, at its hotel's door (the loop's start) and at its depot
  // (the turn, cusp_m), named for the house and the depot.
  const bus = doc.omnibus;
  const nameOf = (id) => {
    const station = stationOf.get(id)?.name;
    if (station) return station;
    const title = (titles.get(id) || '').split(/\s+—\s+|\s*\(/)[0].trim();
    return title || id.replace(/_1871$/, '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  };
  for (const run of bus?.runs ?? []) {
    if (!Array.isArray(run.loop) || run.loop.length < 2) continue;
    const cusp = Array.isArray(run.cusp_m) ? run.cusp_m[1] : run.cusp_m;
    const owner = bus.proprietor?.name ?? 'The omnibus';
    for (const [end, at, of] of [['hotel', run.loop[0], run.hotel], ['depot', atAlong([...run.loop, run.loop[0]], cusp ?? 0), run.depot]]) {
      if (!contains(at)) continue;
      const label = `${owner}: ${nameOf(of)}`;
      out.push({ id: `stop:omnibus:${run.id}:${end}`, label, title: `${label} (${run.name})`,
        sub: `Omnibus stand · ${run.board}`, glyph: 'wagon', at, look: at, pitch: 0, from: `transit:omnibus:${run.id}` });
    }
  }
  return out;
}

// ---- 1904 --------------------------------------------------------------------------------
async function places1904(ground) {
  const out = [];
  const ctx = await readJson('data/context/1904.json');
  const F = Object.fromEntries(ctx.fields.buildings.map((k, i) => [k, i]));
  for (const b of ctx.buildings) ground.obstacles.add({ id: 'context1904', poly: rect1904(b[F.e], b[F.n], b[F.width_m], b[F.depth_m], b[F.bearing_deg]) });
  const lms = (await readJson('data/landmarks/1904.json')).landmarks;
  for (const l of lms) if (Array.isArray(l.pts)) ground.obstacles.add({ id: l.id, poly: l.pts });
  const free = makeFree(ground);
  const SF = Object.fromEntries(ctx.fields.streets.map((k, i) => [k, i]));
  const walksNear = lineIndex(ctx.streets.map((s) => [[s[SF.e0], s[SF.n0]], [s[SF.e1], s[SF.n1]]]));
  const registryNames = new Set([...ground.titles.values()].map((t) => t.toLowerCase()));
  for (const l of lms) {
    if (!ground.hf.contains(l.e, l.n) || ground.registry.has(l.id) || registryNames.has(String(l.name).toLowerCase())) continue;
    const [sub, glyph] = landmarkWords(l);
    const poly = Array.isArray(l.pts) && l.pts.length >= 3 ? l.pts : null;
    const place = { id: `landmark:${l.id}`, label: l.name, sub, glyph, at: [l.e, l.n], poly, inside: false, top: l.top,
      own: l.id, view: poly ? viewBack(poly, [l.e, l.n]) : 0,
      reach: poly ? Math.max(...poly.map((q) => dist(q, [l.e, l.n]))) : 0, from: `landmarks:${l.id}` };
    const stand = standFor(place, { free, walksNear, obstacles: ground.obstacles });
    if (!stand) throw new Error(`${l.id}: no clear, dry stand within reach`);
    out.push(row(place, stand.p));
  }
  return out;
}

// ---- 1933 --------------------------------------------------------------------------------
// The fair lives in context.js. Keep one destination for each inspectable
// site, independent of the photographs or the camera matches it may have.
async function places1933(ground) {
  const ctx = await readJson('data/context/1933.json');
  // The south batch also carries off-site city buildings. Give them
  // their own district labels in the menu, away from the model homes.
  const district = {
    western_bank_note_1933: 'Indiana Avenue and Cullerton Street',
    indiana_service_1933: 'Indiana Avenue', indiana_lofts_1933: 'Indiana Avenue and 18th Street',
    e18th_flats_1933: 'East 18th Street', mercy_hospital_1933: 'Prairie Avenue at 26th Street',
    soldiers_home_1933: 'East 35th Street', calumet_factory_1933: 'Calumet Avenue at 21st Street',
    cullerton_block_1933: 'Prairie Avenue and Cullerton Street',
    lakeside_press_1933: 'Calumet Avenue at 22nd Street', quinn_chapel_1933: 'Wabash Avenue at 24th Street',
    olivet_baptist_1933: 'South Park Way at 31st Street', eighth_regiment_armory_1933: 'Giles Avenue at 35th Street',
    victory_monument_1933: 'South Park Way at 35th Street', overton_hygienic_1933: 'State Street at 36th Street',
    chicago_bee_1933: 'State Street at 36th Place', binga_arcade_1933: 'State Street at 35th Street',
  };
  const entries = ctx.fair_districts.flatMap(d => d.buildings.map(b => ({ ...b, sub: district[b.id] ?? d.label })));
  // The adopted houses have a single ground plan. Edge 1 is the +X
  // frontage in adopt-1933.js, including the stable behind Field's house.
  const streets = ctx.batches.find(b => b.id === 'streets');
  for (const house of ctx.reused_structures) {
    const stable = house.id.endsWith('_coach_house');
    const parent = house.id.replace(/_coach_house$/, '');
    const avenue = parent.endsWith('_calumet') ? 'Calumet Avenue' :
      parent.endsWith('_indiana') ? 'Indiana Avenue' : 'Prairie Avenue';
    const center = centroid(house.pts.slice(1, 3));
    // Stand just beyond the opposite edge of the carriageway. The stable
    // opens into the yard and needs a closer view from inside the lot.
    // Two garage rows face each other across the six-metre service lane.
    // Behind Hanford the house also confines the view into its yard.
    const lane = ['house_2011_prairie_coach_house', 'mayer_house_2009_prairie_coach_house',
      'hanford_house_2008_calumet_coach_house'].includes(house.id);
    const back = lane ? 4.6 : stable ? 10 : streets.width_m / 2 + 1 + Math.min(...streets.rows
      .filter(r => r[5].endsWith(avenue))
      .map(([e, n, x, y]) => dist(center, closestOnSeg(center, [e, n], [x, y]))));
    if (!Number.isFinite(back)) throw new Error(house.id + ': missing street frontage');
    entries.push({ ...house, parts: [house], sub: avenue, glyph: stable ? 'stable' : 'mansion', back, entry: [0, 1] });
  }
  const science = ctx.fair_landmark;
  entries.push({ ...science, parts: science.footprints, sub: 'Mainland lagoon bank' });
  const bridges = [ctx.north_bridge, ...ctx.lagoon_bridges];
  const { obstacles, hf, water } = ground;
  const shape = m => m.pts ?? rect1904(m.e, m.n, m.w, m.d, m.bearing_deg);
  for (const site of entries) {
    for (const part of site.parts) obstacles.add({ id: site.id, poly: shape(part) });
  }
  for (const m of ctx.background_massing.masses) obstacles.add({ id: 'city', poly: shape(m) });
  // Keep clear of trees and kiosks even in Light. Low beds and pools
  // exclude a stand but do not screen the view across a planted court.
  const beds = obstacleIndex();
  for (const [kind, e, n, h, angle, , width, depth] of ctx.fair_furnishings) {
    const low = ['flowerbed', 'hedge', 'border', 'pool', 'bench', 'planter', 'shrub'].includes(kind);
    const span = ['kiosk', 'awning'].includes(kind) ? h : kind === 'bench' ? 2.4 : 1;
    (low ? beds : obstacles).add({ id: kind, poly: rect1904(e, n, width || span, depth || span, angle) });
  }

  // Use the rendered promenade and court triangles, in centimetres, to
  // prefer a paved stand. The narrow border strips carry no new destinations.
  const paving = obstacleIndex();
  for (const walk of ctx.fair_walks) {
    if (walk.finish === 'edging') continue;
    const {coords:xy,indices:ix} = pavingData(walk);
    for (let i = 0; i < ix.length; i += 3) {
      paving.add({ id: 'walk', poly: ix.slice(i, i + 3).map(k => [xy[2 * k] / 100, xy[2 * k + 1] / 100]) });
    }
  }
  const free = makeFree(ground);
  const dry = p => free.ok(p) && !beds.hit(p) &&
    [[2, 0], [-2, 0], [0, 2], [0, -2]].every(([x, y]) => hf.sample(p[0] + x, p[1] + y) > water + .15);
  const offset = (p, to, m) => p.map((v, i) => v + m * (v - to[i]) / dist(p, to));
  const out = [];
  // Keep the approaches and their rails clear. Stand on a bank and
  // face along the first span, including on the curved Venetian Bridge.
  for (const b of bridges) {
    const a = b.axis, ends = b.ends_m ?? [offset(a[0], a[1], b.apron_m[0]), offset(a.at(-1), a.at(-2), b.apron_m[1])];
    const path = [ends[0], ...a, ends[1]];
    for (let i = 1; i < path.length; i++) {
      const u = path[i - 1], v = path[i];
      obstacles.add({ id: b.id, poly: rect1904(...centroid([u, v]), b.width_m + 1, dist(u, v) + 1, bearing(u, v)) });
    }
    let stand;
    for (const [p, end] of [[ends[0], a[0]], [ends[1], a.at(-1)]]) {
      for (let m = 7; m <= 28; m++) {
        const pt = offset(p, end, m).map(r2);
        if (!dry(pt)) continue;
        stand = { ...row({ id: b.id, label: b.label, sub: 'Lagoon crossing', glyph: 'bridge',
          at: end, from: 'fair:' + b.id }, pt), pitch_deg: -4 };
        break;
      }
      if (stand) break;
    }
    if (!stand) throw new Error(b.id + ': no dry approach');
    out.push(stand);
  }

  // Favour the visitor entrances over the long blank side walls. These
  // are approximate approach bearings, independent of period camera fits.
  const approach = {
    north_entrance_booths: 160, south_entrance: 330, sinclair_exhibit: 225,
    midway_miniature_village: 90, dance_ship_1933: 95,
    midway_games: 250, ride_booths: 250, wigwam_1933: 135, rutledge_tavern_1933: 70,
    lincoln_group_cabins: 70, flying_turns_entrance: 155, pageant_stage: 70,
  };
  // Gates, show fronts and the ride entrance have short fronts. Prefer
  // their actual part and edge over the larger side or backstage walls.
  // At Illinois Host House use the gap between the Greyhound lane fences.
  const entry = { western_bank_note_1933: [0, 1], indiana_service_1933: [0, 0],
    indiana_lofts_1933: [0, 0], e18th_flats_1933: [1, 3], illinois_host_house: [0, 8],
    midway_miniature_village: [5, 4], pageant_stage: [0, 6],
    midway_show_fronts: [1, 3], flying_turns_entrance: [0, 3], lindy_loop_1933: [1, 0] };
  // Aim at the Sky Ride loading deck and the low stage. The dinosaurs
  // in the Sinclair garden also sit below their building's roofline.
  const aim = { sky_ride_1933: 3, pageant_stage: -4, sinclair_exhibit: 4, havoline_thermometer: 20,
    lindy_loop_1933: 8, bozo_1933: 10 };
  // Try the long faces of the principal buildings first. Aim at a point
  // on a real wall, since a group's centroid can fall in the lake.
  const area = poly => Math.abs(poly.reduce((s, [x, y], i) => {
    const q = poly[(i + 1) % poly.length];
    return s + x * q[1] - y * q[0];
  }, 0));
  // T-4437: a stand chosen by hand, on the State Street walk across from the arcade's front. The search set
  // the visitor on the lawn behind the Binga Arcade, facing its blank rear wall.
  // T-4445 (round-5 audit item 15): four more, each set back on a walk or lawn with the front, or
  // Firestone's fountain garden, in view (`look`, the point faced) instead of a wall 2-3 m off.
  const fixed = { binga_arcade_1933: { part: 0, stand: [907.3, -6166.0] },
    // T-4502. Face the TOILETS board from the existing approach. Facing
    // the closest spot on the wall left the doorway outside the view.
    foods_agriculture_toilet: { part: 0, stand: [2497.79, -2609.48], look: [2485.45, -2600.79] },
    north_entrance_comfort_rooms: { part: 0, stand: [2019.34, -2293.79], look: [2023.89, -2303.79] },
    planning_toilets: { part: 0, stand: [2324.10, -5065.73], look: [2313.32, -5062.43] },
    pageant_toilets_north: { part: 0, stand: [2577.52, -5670.92], look: [2585.72, -5669.45] },
    rail_display_toilets: { part: 0, stand: [2661.86, -6002.91], look: [2643.70, -6004.14] },
    south_gate_services: { part: 0, stand: [2888.35, -6397.76], look: [2900.41, -6387.44] },
    infant_incubators_1933: { part: 0, stand: [2134.2, -3790.22], look: [2148.0, -3814.0] },
    firestone_1933: { part: 0, stand: [1972.0, -3700.0], look: [1991.3, -3696.3] },
    federal_building: { part: 3, stand: [2320.0, -2745.0], look: [2366.0, -2742.0] },
    house_of_tomorrow: { part: 0, stand: [2342.0, -4850.0], look: [2365.0, -4851.0] },
    time_fortune_1933: { part: 0, stand: [1993.0, -3211.0], look: [2011.0, -3209.0] },
    // T-4575 (round-7 audit item 24). The search set the visitor east of the lot, 10 m from the
    // blank back of the outdoor sets. Stand north-west of the Sound Stage instead, by the fountain
    // lawn, where the drum's lettering, its canopy and the long block's roof letters are in view.
    hollywood_1933: { part: 0, stand: [2386.0, -3590.0], look: [2411.7, -3600.7] },
    // T-4592. The Electrical court's stand faced a blank glass wall: turn it to the fountain.
    electrical_court: { part: 12, stand: [2322.0, -3190.0], look: [2362.5, -3181.5] },
    // T-4606. Every stand was pictured from the built scene (tools/check_goto_stands_1933.mjs).
    // These faced a blank side or the back of their building; each now looks at its front.
    adler_planetarium: { part: 0, stand: [2522.0, -2279.0], look: [2553.0, -2279.5] },
    dairy_exhibit: { part: 0, stand: [2338.0, -2461.0], look: [2327.5, -2437.5] },
    states_building: { part: 0, stand: [2424.0, -2745.0], look: [2457.1, -2711.9] },
    foods_agriculture: { part: 0, stand: [2388.0, -2480.0], look: [2403.3, -2492.9] },
    illinois_host_house: { part: 0, stand: [1936.0, -2660.0], look: [1918.07, -2647.65] },
    general_exhibits: { part: 5, stand: [1976.5, -3222.0], look: [1957.4, -3215.0] },
    american_radiator: { part: 0, stand: [1946.0, -3515.0], look: [1929.0, -3515.0] },
    midway_funhouse: { part: 0, stand: [2161.0, -4349.6], look: [2148.4, -4352.3] },
    lincoln_group_cabins: { part: 0, stand: [2305.4, -4585.3], look: [2294.1, -4589.2] },
    scout_camp_1933: { part: 0, stand: [2462.0, -2942.0], look: [2486.0, -2942.0] },
    egyptian_temple_1933: { part: 0, stand: [2393.0, -3568.5], look: [2406.0, -3568.5] },
    maya_temple: { part: 0, stand: [2344.3, -5262.0], look: [2344.0, -5281.0] },
    johns_manville: { part: 0, stand: [2254.0, -4722.0], look: [2239.6, -4720.2] },
    travel_rail_exhibit_1933: { part: 0, stand: [2537.6, -5815.4], look: [2534.5, -5830.0] },
    italian_pavilion: { part: 0, stand: [1992.0, -2788.4], look: [2012.0, -2788.1] },
    japanese_pavilion: { part: 0, stand: [1788.0, -2960.0], look: [1788.0, -2979.0] },
    christian_science_pavilion: { part: 0, stand: [1987.0, -3355.0], look: [2003.0, -3352.2] },
    hall_of_science_1933: { part: 30, stand: [1970.5, -2878.0], look: [1970.0, -2960.0] },
    seminole_grounds_1933: { part: 0, stand: [2262.0, -4635.0], look: [2255.5, -4628.5] },
    fort_dearborn_1933: { part: 2, stand: [2292.0, -4512.0], look: [2286.0, -4507.0] },
    // From across the walk, where the portico or the colonnade is in view whole.
    field_museum_natural_history: { part: 2, stand: [1719.0, -2186.0], look: [1718.7, -2224.0] },
    soldier_field: { part: 1, stand: [1880.0, -2706.0], look: [1853.0, -2692.0] },
    // Off the grounds: the street fronts, where the search had taken a rear or a party wall.
    chicago_bee_1933: { part: 0, stand: [894.0, -6515.2], look: [909.5, -6515.2] },
    // T-4623: from the street corner, where the tower, the gable and the side are in view together.
    olivet_baptist_1933: { part: 1, stand: [1676.0, -5355.0], look: [1707.0, -5386.0] },
    quinn_chapel_1933: { part: 1, stand: [996.0, -4153.0], look: [1023.0, -4178.0] },
    // T-4623: the lettered porch between the splayed wings, the view of its postcard.
    michael_reese_hospital_1933: { part: 0, stand: [1893.0, -4957.0], look: [1914.0, -4934.0] },
    // T-4635: the Shedd's west portico up both flights, and the Administration Building's entrance front.
    john_g_shedd_aquarium: { part: 0, stand: [1876.0, -2134.5], look: [1920.7, -2134.4] },
    administration_1933: { part: 0, stand: [1974.0, -2446.0], look: [1991.1, -2428.4] },
    eighth_regiment_armory_1933: { part: 0, stand: [1490.0, -6271.0], look: [1511.0, -6271.0] },
    // Round 9's two villages: the Moroccan gate from the drive, the Belgian market square.
    moroccan_village_1933: { part: 4, stand: [2121.0, -3882.5], look: [2111.0, -3884.0] },
    belgian_village_1933: { part: 13, stand: [2070.5, -3974.0], look: [2057.0, -3936.0] },
    // T-4658: the Panthéon's street pylon from the drive, and the lettered side of the Gettysburg drum.
    pantheon_guerre_1933: { part: 1, stand: [2114.5, -4150.0], look: [2134.6, -4162.6] },
    battle_gettysburg_1933: { part: 0, stand: [2126.0, -4263.5], look: [2118.6, -4291.3] },
    // T-4661: down the drive to the north entrance, where the 1934 colour plate was taken from.
    travel_and_transport: { part: 0, stand: [2478.0, -5615.0], look: [2502.0, -5693.5] },
    // T-4661: Carlson's three fronts look on the shows' street, with the fence and the drive behind them.
    carlsons_restaurant: { part: 0, stand: [2111.0, -4184.5], look: [2103.1, -4185.7] },
    carlsons_amenities: { part: 0, stand: [2112.3, -4209.6], look: [2104.4155, -4210.902] },
    carlsons_kiosk: { part: 0, stand: [2113.5, -4233.2], look: [2105.35, -4236.5] },
    // T-4661: the village's gateway arcade and its domes, from across the drive.
    oriental_village_1933: { part: 4, stand: [2113.0, -4236.0], look: [2130.2, -4244.8] },
    soldiers_home_1933: { part: 0, stand: [2441.0, -6172.0], look: [2447.6, -6188.0] } };
  for (const site of entries) {
    if (fixed[site.id]) {
      const { part, stand, look } = fixed[site.id], poly = shape(site.parts[part]);
      const at = poly.map((a, i) => closestOnSeg(stand, a, poly[(i + 1) % poly.length]))
        .sort((a, b) => dist(stand, a) - dist(stand, b))[0];
      const place = { id: site.id, label: site.label, sub: site.sub, glyph: site.glyph ?? 'arch',
        own: site.id, poly, top: site.parts[part].height_m, at: look ?? at, from: 'fair:' + site.id };
      if (!dry(stand) || !clearTo(stand, at, place, obstacles) || (look && !clearTo(stand, look, place, obstacles)))
        throw new Error(site.id + ': the given stand is not clear');
      out.push(row(place, stand));
      continue;
    }
    const [primary, edge] = site.entry ?? entry[site.id] ?? [];
    const parts = site.parts.filter(p => !p.base_m && !p.walkable).map(part => ({
      poly: shape(part), top: part.height_m, preferred: part === site.parts[primary],
    })).sort((a, b) => b.preferred - a.preferred || area(b.poly) - area(a.poly));
    let best;
    for (const [rank, { poly, top, preferred }] of parts.entries()) {
      if (rank >= 4 && best) break;
      const back = site.back ?? Math.max(viewBack(poly, centroid(poly)), Math.min(42, 1.35 * top));
      const front = approach[site.id];
      const place = { id: site.id, label: site.label, sub: site.sub, glyph: site.glyph ?? 'arch',
        own: site.id, poly, top, from: 'fair:' + site.id };
      for (const [i, a] of poly.entries()) {
        const b = poly[(i + 1) % poly.length], len = dist(a, b);
        if (len < .1) continue;
        const normal = [(b[1] - a[1]) / len, (a[0] - b[0]) / len];
        for (const t of [.5, .25, .75]) {
          const at = a.map((v, k) => v + (b[k] - v) * t);
          for (const side of [-1, 1]) {
            const point = m => at.map((v, k) => r2(v + normal[k] * side * m));
            if (inPolygon(point(.1), poly)) continue;
            for (const factor of [1, 1.4, 2, .72, .5, .3]) {
              const p = point(back * factor);
              if (!dry(p) || !clearTo(p, at, place, obstacles)) continue;
              // Keep enough space to see the nearest wing of a group.
              const near = parts.some(part => polyEdgeDist(p, part.poly) < 4);
              const angle = front == null ? 0 : 1 - Math.cos((front - bearing(p, at)) / DEG);
              const score = (preferred && i === edge ? -4 : 0) + angle * 2 + (near ? 2 : 0) +
                Math.abs(Math.log(factor)) + rank * .34 + Math.abs(.5 - t) +
                (paving.inOther(p, null) ? 0 : 1.2) + 4 / Math.max(len, 2);
              if (!best || score < best.score) best = { score, target: row({ ...place, at }, p) };
            }
          }
        }
      }
    }
    if (!best) throw new Error(site.id + ': no clear visitor stand');
    if (site.id in aim) best.target.pitch_deg = aim[site.id];
    out.push(best.target);
  }
  // The picnic grounds and water stops have no building outline. Bind each
  // view to a real piece of furniture and apply the same arrival checks.
  const survey = await readJson('data/traces/fairgrounds/1933/wayfinding.json');
  for (const { id, label, sub, kind, at, stand } of survey.visits) {
    const item = ctx.fair_furnishings.find(([k,e,n]) => k === kind && e === at[0] && n === at[1]);
    const place = { id, label, sub, at, glyph: 'park', from: 'fair:' + id,
      poly: rect1904(...at, 1, 1, item?.[4] ?? 0) };
    if (!item || !dry(stand) || !clearTo(stand, at, place, obstacles))
      throw new Error(id + ': expected a clear view of the mapped ' + kind);
    out.push({ ...row(place, stand), pitch_deg: kind === 'table' ? -3 : -10 });
  }
  // T-4610. The lakefront drives, each from its own walk, looking along the roadway.
  for (const [id, label, sub, stand, look, keywords] of [
    ['outer_drive_1933', 'Outer Drive (Lake Shore Drive today)', 'Grant Park, by the lake', [1702.5, -1990], [1714, -1940],
      'lake shore drive lakeshore lsd east drive leif eriksen ericson boulevard'],
    ['inner_drive_1933', 'Inner Drive at 31st Street', 'The motorists\u2019 way round the fair', [2280.4, -5274], [2288, -5326],
      'lake shore drive lakeshore lsd leif eriksen ericson boulevard through traffic'],
    // T-4636: the bathing beach north of the planetarium, which has no building to list it by.
    ['jantzens_beach_1933', 'Jantzen\u2019s Beach', 'Lake shore, Northerly Island', [2604, -2424], [2602.9, -2416],
      'beach bathing swimming swim sand lake shore jantzen'],
  ]) {
    const place = { id, label, sub, at: look, glyph: 'arch', from: 'fair:' + id, poly: rect1904(...look, 1, 1, 0) };
    if (!dry(stand) || !clearTo(stand, look, place, obstacles)) throw new Error(id + ': the given stand is not clear');
    out.push({ ...row(place, stand), pitch_deg: -2, keywords });
  }
  const byId = new Map(out.map(p => [p.id, p]));
  for (const { terms, sites } of survey.search_groups) {
    for (const id of sites) {
      const place = byId.get(id);
      if (!place) throw new Error('Unknown visitor service ' + id);
      place.keywords = [place.keywords, terms].filter(Boolean).join(' ');
    }
  }
  return out;
}

// ---- the file ----------------------------------------------------------------------------
const INPUTS = {
  1812: ['data/scenes/1812.json'],
  1835: ['data/scenes/1835.json'],
  1871: ['data/scenes/1871.json', 'data/context/1871.json', 'data/context/1871/plan.json', 'data/context/1871/street_walls.json',
    'data/landmarks/1871.json', 'data/tunnels/1871.json', 'data/boats/vessels_1871.json', 'data/railway/1871.json',
    'data/transport/horse_railways_1871.json', 'renderers/web/js/tunnels-1871-walk.js'],
  1933: ['data/scenes/1933.json', 'data/context/1933.json', 'data/traces/fairgrounds/1933/wayfinding.json', 'renderers/web/js/paving-data.js'],
  1904: ['data/scenes/1904.json', 'data/context/1904.json', 'data/landmarks/1904.json'],
};

export async function derive(scene) {
  const ground = await sceneGround(scene);
  const places = scene === '1871' ? await places1871(ground) : scene === '1904' ? await places1904(ground)
    : scene === '1933' ? await places1933(ground) : [];
  // A stand the rules refuse is a bug in this tool, never a row.
  const free = makeFree(ground);
  const bad = places.map((p) => [p.id, free.why([p.e, p.n])]).filter(([, w]) => w);
  // T-4137: a pier's or a slip's stand is on the quay, level with it, looking at the water
  const quay = quayTests(ground);
  for (const p of places.filter(isWaterside)) {
    const why = quay.level([p.e, p.n]) ?? (quay.seesWater([p.e, p.n], p.yaw_deg) ? null : 'facing away from the water');
    if (why) bad.push([p.id, why]);
  }
  const ids = new Set();
  for (const p of places) { if (ids.has(p.id)) bad.push([p.id, 'listed twice']); ids.add(p.id); }
  const inputs = {};
  const sceneInputs = INPUTS[scene] ?? [`data/scenes/${scene}.json`];
  for (const rel of [...sceneInputs, 'tools/build_goto_places.mjs']) {
    inputs[rel] = createHash('sha256').update(await readFile(path.join(ROOT, rel))).digest('hex').slice(0, 16);
  }
  const doc = {
    _doc: 'GENERATED by tools/build_goto_places.mjs (T-3993) — do not hand-edit. Go to\'s places that no structure record carries: each row is where Go to sets the visitor down (e, n, facing yaw_deg), on dry ground or a deck and clear of every footprint, looking at `of`.',
    ticket: 'T-3993', scene, inputs_sha256: inputs, count: places.length, places,
  };
  return { doc, bad };
}

/** The Go to places that are a pier, a slip or a canal (T-4137); the browser check walks the same. */
export const isWaterside = (p) => /^landmarks:/.test(p.from) ? p.glyph === 'pier' : /^plan:slips:/.test(p.from);

const stable = (doc) => JSON.stringify(doc);
async function main() {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  const only = args.includes('--scene') ? [args[args.indexOf('--scene') + 1]]
    : (await readdir(path.join(ROOT, 'data/scenes'))).filter(name => name.endsWith('.json'))
      .sort().map(name => name.slice(0, -5));
  let failed = false;
  for (const scene of only) {
    const { doc, bad } = await derive(scene);
    for (const [id, why] of bad) { console.error(`goto places ${scene}: ${id}: stand ${why}`); failed = true; }
    const rel = `data/goto/${scene}.json`;
    const text = `${stable(doc)}\n`;
    if (check) {
      const was = existsSync(path.join(ROOT, rel)) ? await readFile(path.join(ROOT, rel), 'utf8') : null;
      if (was !== text) { console.error(`goto places ${scene}: ${rel} is stale — run node tools/build_goto_places.mjs`); failed = true; }
      else console.log(`goto places ${scene}: ${doc.count} places, current`);
    } else {
      await mkdir(path.join(ROOT, 'data/goto'), { recursive: true });
      await writeFile(path.join(ROOT, rel), text);
      console.log(`goto places ${scene}: wrote ${doc.count} places`);
    }
  }
  if (failed) process.exit(1);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
