/**
 * life_capture.js: the page half of life_export.mjs.
 *
 * Imported INTO the running web town, it asks the town's own day who is out of doors, has the town's own crowd
 * (crowd.js) stand and walk them, and has its own figures (humans.js) stand, talk and walk in each dress. Nobody is
 * placed, dressed or moved here. No file of the web is changed for it: the crowd below is a second one, made with the
 * page's own module and from the page's own list, which nobody sees.
 *
 * What makes two captures of the same data the same:
 *  - the page's clock is held before the first figure steps out of its door;
 *  - the second crowd starts at nought and goes on in equal steps, and so does every recorded figure;
 *  - a dress is worn by nobody, on level ground, with nobody near to look at.
 */
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { createCrowd, buildCrowdBody, dressSlots, PACE_M_S, TURN_S } from '/renderers/web/js/crowd.js';
import { personVariation } from '/renderers/web/js/human-variation.js';
import { COMPLEXION_TINT } from '/renderers/web/js/human-looks.js';
import { HAIR_COLOURS } from '/renderers/web/js/human-hair-styles.js';
import { wornDress } from '/renderers/web/js/human-wear.js';
import { CARDS } from '/renderers/web/js/human-hair.js';
import { materialPort, readDraw } from '/__tiles/tile_capture.js';
import { fromLine, watch, loop, thin } from '/__tiles/life_walk.mjs';

const r = (v, k = 1e4) => Math.round(v * k) / k;
const town = () => window.__chicago4d;
const SEE_M = 590;        // the crowd draws to 600 m: nobody is looked at from farther than this
const STEP_S = 0.5;       // shorter than a turn, so every turn is seen
const FPS = 30;
const WALKED = new Set(['terrain', 'streets', 'yard-ground', 'frontage', 'working_bank', 'wharves', 'crossings']);   // the web's layers a foot can stand on
const APART_M = 0.65, ASIDE_M = 2;      // how near two may stand, middle to middle, and how far one may be moved for it
const SHOE_M = 0.06, UP_M = 0.3;      // half a shoe, and the most that what is drawn may lie over the web's own height for a foot
// Where the shoes of who stands are, [to the right, ahead] of their middle: both shoes' heels, middles and balls, for the shortest and the tallest;
// and the whole of both with what lies between them, for a spot somebody is moved to.
const SOLES = [0.87, 1, 1.18].flatMap((k) => [-0.11, 0.11].flatMap((x) => [-0.05, 0.04, 0.12].map((y) => [k * x, k * y])));
const STAND = [-0.18, -0.115, -0.05, 0, 0.05, 0.115, 0.18].flatMap((x) => [-0.12, -0.04, 0.04, 0.12, 0.2].map((y) => [x, y]));
const FLOOR_M = 0.045;      // a shoe farther than this over or under what is drawn there has no floor

/** The ground a figure of the page is stood on (main.js figureGround), asked of a figure. */
function footing(a) {
  const f = a.humans.createActor(instance('life:ground', 'mahoney_patrick_1835', a.year));
  const at = f.heightAt; f.dispose(); return at;
}
const instance = (id, asset, year, lod = { policy: 'auto' }) => ({ id, contract_version: 1, display: 'shown', scene: String(year), appearance: { asset_id: asset },
  placement: { local_e: 0, local_n: 0, heading_deg: 0, anchor: 'terrain' }, behaviour: { state: 'standing' }, animation: { clip: 'idle', loop: true, phase: 0 }, lod,
  interaction: { opens: 'none', selectable: false, radius_m: 0 }, review_required: false, provenance: null });

/* ------------------------------------------------------------------ who is out */

/** Everybody the web has out of doors whose place or way comes within `reach` of the route, and who was left out. */
export function outdoors(route, reach) {
  const a = town(), rows = new Map(), stops = [];
  for (let i = 1; i < route.length; i++) { const [p, q] = [route[i - 1], route[i]], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 20)); for (let k = 0; k <= n; k++) stops.push([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]); }
  // The day's list is asked from all along the route, and for the whole town: a way of several legs is drawn by the leg nearest the visitor.
  for (const [e, n] of stops) for (const o of a.days.outdoors({ e, n }, 1e5, 1e9)) { const old = rows.get(o.person); if (!old || o.d < old.d - 1e-9) rows.set(o.person, o); }
  const way = (o) => (o.activity === 'walk' && o.to ? [[o.at.e, o.at.n], [o.to.e, o.to.n]] : [[o.at.e, o.at.n], [o.at.e, o.at.n]]);
  const near = (o) => { const w = way(o), n = Math.ceil(Math.hypot(w[1][0] - w[0][0], w[1][1] - w[0][1])) + 1; for (let k = 0; k <= n; k++) if (fromLine([w[0][0] + (w[1][0] - w[0][0]) * k / n, w[0][1] + (w[1][1] - w[0][1]) * k / n], route) <= reach) return true; return false; };
  // Whole figures stand already and are on no list: the day's own book says what each of them is out for.
  const with_a_team = [];
  for (const f of a.humans.actors) {
    if (!f || f.disposed || f.indoors) continue;
    const id = f.personId ?? f.id, span = a.days.people.find((p) => p.actor === f)?.span ?? null, to = span?.activity === 'walk' ? span.to_point : null;
    if (a.humans.external?.(f.personId) === f || (f.personId && a.humans.transferred?.(f.personId))) { if (fromLine([f.e, f.n], route) <= reach) with_a_team.push(id); continue; }
    rows.set(id, { person: id, asset_id: f.instance.appearance.asset_id, at: { e: f.e, n: f.n, heading_deg: f.heading }, activity: span?.activity ?? 'stand', to: to ? { e: to.local_e, n: to.local_n } : null, whole_figure: true });
  }
  return { town: [...rows.values()], chosen: [...rows.values()].filter(near).map((o) => o.person).sort(), with_a_team: with_a_team.sort(), when: a.days.when };
}

/* ------------------------------------------------------- where the crowd has them */

/** A second crowd of the page's own kind, over `rows`, seen from [e, n]. */
function crowdAt(a, rows, [e, n], ground) {
  const camera = new THREE.PerspectiveCamera(60, 1.6, 0.1, 1000), list = rows.map((o) => ({ ...o, d: Math.hypot(o.at.e - e, o.at.n - n) })).sort((p, q) => p.d - q.d), problems = [];
  camera.position.set(e, (ground(e, n) || 0) + 1.7, -n); camera.updateMatrixWorld(true);
  const crowd = createCrowd({ humans: { actors: [], shown: true, season: a.humans.season }, days: { when: a.days.when, outdoors: (v, within, limit) => list.filter((o) => o.d <= within).slice(0, limit) },
    renderer: null, tier: 'full', scene: String(a.year), heightAt: ground, standable: a.standPlace ? (x, y) => a.standPlace.clear({ e: x, n: y }) : null, problems });
  crowd.setHeld(true); crowd.update(0, camera, { e, n });
  return { crowd, problems, step: (dt) => crowd.update(dt, camera, { e, n }) };
}
const seenBy = (crowd, t, e, n, far) => { const on = new Map(); for (const p of crowd.near(e, n, far)) { const at = crowd.placeOf(p.key); if (at) on.set(p.key, { t, e: at.e, n: at.n, heading: at.heading_deg, walk: p.walk }); } return on; };

/**
 * The height for a foot, [e, n] => metres, over the ground as the tiles draw it. The web stands a figure by a table of heights and
 * hides what lies a little over it (a street's earth, the boards of a walk) by drawing one after the other; the tiles hold some
 * of these `sheets` `lift_m` higher still. So it is the top of what is drawn under the shoe, and never less than `ground`. `spots`: every [e, n] that will be asked.
 * Its `drawn` says the top of what is drawn and nothing else, within `reach` of a spot: -Infinity where that is nothing.
 */
function asLaid(a, ground, spots, { sheets, lift_m }) {
  const cells = new Map(), M = new THREE.Matrix4(), shoe = [[0, 0], [SHOE_M, 0], [-SHOE_M, 0], [0, SHOE_M], [0, -SHOE_M]], cell = (x, z) => `${Math.floor(x)},${Math.floor(z)}`;
  for (const [e, n] of spots) for (const [d, c] of shoe) cells.set(cell(e + d, c - n), []);
  const take = (d, up) => { for (let t = 0; d && t < d.I.length; t += 3) {
    const T = [0, 1, 2].map((k) => { const i = d.I[t + k] * 3; return [d.P[i], d.P[i + 1] + up, d.P[i + 2]]; }), [x0, x1, z0, z1] = [0, 2].flatMap((k) => [Math.floor(Math.min(T[0][k], T[1][k], T[2][k])), Math.floor(Math.max(T[0][k], T[1][k], T[2][k]))]);
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > cells.size) { for (const [k, c] of cells) { const [x, z] = k.split(',').map(Number); if (x >= x0 && x <= x1 && z >= z0 && z <= z1) c.push(T); } continue; }
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) cells.get(`${x},${z}`)?.push(T);
  } };
  for (const top of a.scene3d.children) if (WALKED.has(top.name)) top.traverse((o) => {
    if (!o.isMesh || /water|base|(^|-)far-/i.test(o.name)) return;      // the river, the coarse land under the measured ground, and what stands in for a walk far off
    const up = sheets.includes(top.name) ? lift_m : 0, plain = { vertexColors: false };
    if (o.isBatchedMesh) { o._instanceInfo.forEach((x, i) => { if (!x.active || (top.name !== 'terrain' && !o.getVisibleAt(i))) return; o.getMatrixAt(i, M); take(readDraw(o, M.premultiply(o.matrixWorld), plain, { range: o.getGeometryRangeAt(o.getGeometryIdAt(i)) }), up); }); return; }
    for (let i = 0; i < (o.isInstancedMesh ? o.count : 1); i++) { if (o.isInstancedMesh) o.getMatrixAt(i, M); else M.identity(); take(readDraw(o, M.premultiply(o.matrixWorld), plain), up); }
  });
  const drawn = (e, n, reach = SHOE_M, low = ground(e, n)) => {
    let best = -Infinity;
    for (const [d, c] of shoe) { const x = e + d * reach / SHOE_M, z = c * reach / SHOE_M - n; for (const [p, q, r_] of cells.get(cell(x, z)) ?? []) {
      const det = (q[2] - r_[2]) * (p[0] - r_[0]) + (r_[0] - q[0]) * (p[2] - r_[2]); if (Math.abs(det) < 1e-9) continue;
      const u = ((q[2] - r_[2]) * (x - r_[0]) + (r_[0] - q[0]) * (z - r_[2])) / det, v = ((r_[2] - p[2]) * (x - r_[0]) + (p[0] - r_[0]) * (z - r_[2])) / det, y = u * p[1] + v * q[1] + (1 - u - v) * r_[1];
      if (Math.min(u, v, 1 - u - v) >= -1e-6 && y > best && y <= low + UP_M) best = y;
    } }
    return best;
  };
  return Object.assign((e, n) => { const low = ground(e, n); return Math.max(low, drawn(e, n, SHOE_M, low)); }, { drawn, ground });
}

/**
 * Whether somebody at `x` who looks to `heading` has a floor under all of `parts` of their shoes (SOLES, STAND). Boards have gaps narrower than a
 * shoe, so a part rests on the highest thing within 3 cm. Who stands on a building's own steps, which are not among what `foot` reads, is held to the web's height for them.
 */
function floored(foot, x, heading, parts) {
  const y = foot(...x), h = heading * Math.PI / 180, [s, c] = [Math.sin(h), Math.cos(h)], steps = y - foot.drawn(...x) > FLOOR_M;
  return parts.every(([right, ahead]) => { const at = [x[0] + right * c + ahead * s, x[1] - right * s + ahead * c]; return Math.abs((steps ? foot.ground(...at) : foot.drawn(...at, 0.03)) - y) <= FLOOR_M; });
}

/**
 * Room for everybody: the day may set two people on one spot, or a worker in the middle of a ring of talkers. On the web they come apart
 * when a visitor is near, since one works, steps up or goes aside; a list that is played back cannot do that. So whoever would stand nearer than
 * `APART_M` to another, or to a walker's way, goes to the nearest free spot: a worker before a talker, whose ring stays whole, and nobody twice.
 * So does whoever has a shoe over an edge, such as that of a plank walk: on the web nobody sees it, where the walk has no thickness to a foot.
 * Every new spot has a floor under both shoes. `found`: who was found where; `foot`: the height for a foot, within ASIDE_M of who stands.
 * Changes the spot of those who move, keeps the web's in `web`, and says `why`.
 */
const aside = ([e, n]) => { const out = []; for (let k = 1; k <= ASIDE_M / 0.1; k++) for (let i = 0; i < 24; i++) out.push([e + k * 0.1 * Math.cos(i * Math.PI / 12), n + k * 0.1 * Math.sin(i * Math.PI / 12)]); return out; };
const crowded = (found) => {
  const still = found.filter((f) => !f.path), ways = found.filter((f) => f.path), pairs = [];
  still.forEach((f, i) => { const near = (d, other) => { if (d < APART_M) pairs.push({ d, f, other }); }; for (const g of still.slice(i + 1)) near(Math.hypot(f.spots[0][0] - g.spots[0][0], f.spots[0][1] - g.spots[0][1]), g); for (const w of ways) near(fromLine(f.spots[0], [w.path.from, w.path.to]), w); });
  return pairs.sort((p, q) => p.d - q.d || (p.f.key < q.f.key ? -1 : 1));
};
function spread(found, foot, a) {
  const fits = (x) => a.standPlace.clear({ e: x[0], n: x[1] }) && !a.terrain.isWater(...x);
  const move = (goes, why, said) => {
    const from = goes.spots[0], up = foot(...from), free = (x) => found.every((g) => g === goes || (g.path ? fromLine(x, [g.path.from, g.path.to]) : Math.hypot(x[0] - g.spots[0][0], x[1] - g.spots[0][1])) >= APART_M);
    // Not through a wall, and not up or down more than a step.
    const open = (x) => !fits(from) || Array.from({ length: 15 }, (_, i) => (i + 1) / 15).every((k) => fits([from[0] + (x[0] - from[0]) * k, from[1] + (x[1] - from[1]) * k]));
    const to = aside(from).find((x) => free(x) && fits(x) && open(x) && Math.abs(foot(...x) - up) < 0.25 && floored(foot, x, goes.rows[0].heading, STAND));
    if (!to) throw new Error(`${said}, and there is no free spot with a floor within ${ASIDE_M} m of ${goes.key}`);
    Object.assign(goes, { web: from, spots: [to], why });
  };
  for (const f of found) if (!f.path && !floored(foot, f.spots[0], f.rows[0].heading, SOLES)) move(f, 'floor', `${f.key} has a shoe over an edge`);
  for (let pairs; (pairs = crowded(found)).length;) {
    const { f, other } = pairs[0], rank = (p) => (p.path || p.web ? 9 : p.o.activity === 'work' ? 0 : 1), goes = rank(f) < rank(other) || (rank(f) === rank(other) && f.key > other.key) ? f : other;
    if (rank(goes) === 9) throw new Error(`${f.key} and ${other.key} stand in one another and both have moved`);
    move(goes, 'room', `${f.key} and ${other.key} stand ${pairs[0].d.toFixed(2)} m apart`);
  }
  return found.filter((f) => f.web);
}

/** Every chosen person's place, and a walker's round, as the crowd was seen to have them. `laid`: what the tiles lay higher than the web does, and by how much. */
export function places(list, route, laid) {
  const a = town(), ground = footing(a), by = new Map(list.town.map((o) => [o.person, o])), chosen = new Set(list.chosen), seen = new Map(), problems = [];
  const walks = list.chosen.map((k) => by.get(k)).filter((o) => o.activity === 'walk' && o.to).map((o) => Math.hypot(o.to.e - o.at.e, o.to.n - o.at.n));
  const long = 2.2 * 2 * (Math.max(0, ...walks) / PACE_M_S + 10);      // two rounds of the longest walk, with the longest rests the crowd gives
  const ends = [route.reduce((p, q) => (q[0] < p[0] ? q : p)), route.reduce((p, q) => (q[0] > p[0] ? q : p))], stops = [ends[0], [(ends[0][0] + ends[1][0]) / 2, (ends[0][1] + ends[1][1]) / 2], ends[1]];
  const from = (o) => stops.map((s, i) => [Math.hypot(o.at.e - s[0], o.at.n - s[1]), i]).sort((p, q) => p[0] - q[0])[0][1];
  stops.forEach((s, i) => {
    const mine = new Set(list.chosen.filter((k) => from(by.get(k)) === i)), c = crowdAt(a, list.town, s, ground);
    for (let t = 0; t <= long; t += STEP_S) { if (t) c.step(STEP_S); for (const [k, v] of seenBy(c.crowd, t, ...s, SEE_M)) if (mine.has(k)) { if (!seen.has(k)) seen.set(k, []); seen.get(k).push(v); } }
    problems.push(...c.problems);
  });
  const found = [], people = [], lost = [], raised = [];
  for (const key of chosen) {
    const o = by.get(key), rows = seen.get(key); if (!rows) { lost.push(key); continue; }
    let path = null; if (o.activity === 'walk' && o.to) { try { path = watch(rows, { start: [o.at.e, o.at.n], pace: PACE_M_S, turn_s: TURN_S }); } catch (e) { throw new Error(`${key}: ${e.message}`); } }
    const n = path ? Math.ceil(path.length_m / 0.05) : 0;      // closer than a shoe is long, so that a foot is up before it comes to the edge of a board
    found.push({ key, o, rows, path, spots: path ? Array.from({ length: n + 1 }, (_, i) => path.from.map((v, k) => v + (path.to[k] - v) * i / n)) : [[rows[0].e, rows[0].n]] });
  }
  const round = Array.from({ length: 11 }, (_, i) => i / 2 - 2.5), about = ([e, n]) => round.flatMap((d) => round.map((c) => [e + d, n + c]));      // ASIDE_M and a shoe more
  const foot = asLaid(a, ground, found.flatMap((f) => (f.path ? f.spots : about(f.spots[0]))), laid), moved = spread(found, foot, a).map((f) => ({ why: f.why, m: Math.hypot(f.spots[0][0] - f.web[0], f.spots[0][1] - f.web[1]) }));
  for (const { key, o, rows, path, spots, web, why } of found) {
    const heights = spots.map(([e, n]) => foot(e, n)), up = Math.max(...spots.map(([e, n], i) => heights[i] - ground(e, n))); if (up > 0.005) raised.push(up);
    const heading = path ? ((Math.atan2(path.to[0] - path.from[0], path.to[1] - path.from[1]) * 180) / Math.PI + 360) % 360 : rows[0].heading;
    if (path) {
      path.ground = thin(heights.map((h, i) => [i / (spots.length - 1) * path.length_m, h])).map(([s, h]) => [r(s), r(h)]);
      for (const k of ['length_m', 'rest_at_to_s', 'rest_at_from_s', 'round_s', 'start_s']) path[k] = r(path[k], 1e6);
      path.from = path.from.map((v) => r(v)); path.to = path.to.map((v) => r(v));
    }
    people.push({ id: key, dress: o.asset_id, does: path ? 'walk' : o.activity === 'walk' ? 'stand' : o.activity, place: [r(spots[0][0]), r(spots[0][1]), r(heights[0])], ...(web ? { web_place: web.map((v) => r(v)), moved_for: why } : {}), heading_deg: r(heading, 1e3), ...(o.load ? { carries: { what: o.load, only: o.laden === 'out' ? 'from -> to' : 'both ways' } } : {}), ...(path ? { path } : {}) });
  }
  return { people, lost, problems, pace_m_s: PACE_M_S, raised: { people: raised.length, most_m: r(Math.max(0, ...raised)) }, apart: { least_m: APART_M, moved: moved.length, for_a_floor: moved.filter((x) => x.why === 'floor').length, most_m: r(Math.max(0, ...moved.map((x) => x.m))) } };
}

/** Where another crowd, in other steps, has everybody at some later times: the test holds the file's rounds against it. */
export function timeline(list, [e, n], dt = 0.13, every = 53, rows = 24) {
  const a = town(), c = crowdAt(a, list.town, [e, n], footing(a)), chosen = new Set(list.chosen), out = []; let t = 0;
  for (let i = 1; out.length < rows; i++) { c.step(dt); t += dt; if (i % every) continue; out.push({ t, at: [...seenBy(c.crowd, t, e, n, SEE_M)].filter(([k]) => chosen.has(k)).map(([id, v]) => [id, v.e, v.n, v.heading, v.walk]) }); }
  return out;
}

/** What the running page itself draws, for the test to hold the file against: its own crowd and figures, seen from along the route. */
export async function drawn(route, within = 300) {
  const a = town(), out = [], wait = (ms) => new Promise((k) => setTimeout(k, ms));
  for (const [e, n] of route) {
    a.setAnimationHold(false); a.walker.teleport({ local_e: e, local_n: n, yaw_deg: 90 }); let was = -1, still = 0;
    for (let i = 0; i < 150 && still < 10; i++) { await wait(200); const now = a.crowd.near(e, n, within).length; still = now && now === was ? still + 1 : 0; was = now; }
    a.setAnimationHold(true); await wait(200);
    out.push({ from: [e, n], within_m: within, listed: a.days.outdoors({ e, n }, within + 50, 1e9).map((o) => o.person), crowd: a.crowd.near(e, n, within).map((p) => ({ id: p.key, e: p.e, n: p.n, walk: p.walk, heading_deg: a.crowd.placeOf(p.key)?.heading_deg ?? null })).sort((p, q) => (p.id < q.id ? -1 : 1)),
      figures: a.humans.actors.filter((f) => f && !f.disposed && !f.indoors && Math.hypot(f.e - e, f.n - n) < within).map((f) => ({ id: f.personId ?? f.id, e: f.e, n: f.n })) });
  }
  return out;
}

/** Who of these [{ id, points: [[e, n], ...] }] has a point in a wall (by the web's own rule for where people may stand) or in water. */
export function amiss(rows) {
  const a = town(), wall = [], water = [];
  for (const { id, points } of rows) { if (points.some(([e, n]) => !a.standPlace.clear({ e, n }))) wall.push(id); if (points.some(([e, n]) => a.terrain.isWater(e, n) && !(footing.at ??= footing(a))(e, n) > a.terrain.surfaceHeight(e, n) + 0.05)) water.push(id); }
  return { in_a_wall: wall.sort(), in_water: water.sort() };
}

/* ------------------------------------------------------------- what they look like */

/** The mean colour of a picture, linear, where it is not a hole. */
function meanOf({ px }) {
  const sum = [0, 0, 0], light = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); let n = 0;
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 127) { n++; for (let k = 0; k < 3; k++) sum[k] += light(px[i + k] / 255); }
  return sum.map((v) => v / n);
}

/** Each person's own colours, height and build, as crowd.js and human-variation.js have them, and each dress's own colours to hold them against. */
export async function looks(people) {
  const a = town(), { assets } = a.humans, kit = await assets.variation(), season = a.humans.season, out = {}, dresses = {}, { port } = materialPort(a.renderer, { shaderPatched: new Set() });
  for (const dress of [...new Set(people.map((p) => p.dress))].sort()) {
    const gltf = await assets.acquire(dress, 3), pictured = new Set(), measured = new Map(); gltf.scene.traverse((o) => { for (const m of [o.material].flat()) if (m?.map) pictured.add(m); });
    // A piece with a picture has the picture's mean in its colour, as crowd.js has it (measureTextures): without it the piece would pass for white.
    for (const m of pictured) { const { json, textures } = await port(m, false); measured.set(m.map, meanOf(textures[json.pbrMetallicRoughness.baseColorTexture.index])); }
    const body = buildCrowdBody(gltf, { measured });
    // The dress itself goes out with the head of hair most of its wearers have.
    const worn = {}; for (const p of people) if (p.dress === dress) { const h = kit?.persons?.[p.id]?.looks?.hair; if (h?.drawn) { const k = JSON.stringify({ drawn: h.drawn, cut: h.cut, facial: [] }); worn[k] = (worn[k] ?? 0) + 1; } }
    const most = Object.entries(worn).sort(([k, n], [l, m]) => m - n || (k < l ? -1 : 1))[0];
    dresses[dress] = { hair: most ? JSON.parse(most[0]) : null, colours: Object.fromEntries(body.slots.map((s) => [s.material, s.base.map((v) => r(v, 1e6))])), skin: body.skinBase.map((v) => r(v, 1e6)) };
    for (const p of people) if (p.dress === dress) {
      const record = kit?.persons?.[p.id] ?? null, own = record?.looks ?? null, skin = COMPLEXION_TINT[own?.complexion?.drawn] ?? [1, 1, 1], hair = HAIR_COLOURS[own?.hair?.drawn] ?? null;
      const worn = wornDress(record?.dress ?? null, { personId: p.id, instance: { scene: String(a.year), appearance: { asset_id: dress } } }), slots = dressSlots(body, worn, { season, ...(own?.complexion?.drawn ? { skin } : {}), ...(hair ? { hair } : {}) });
      const colours = {}, without = []; if (slots) body.slots.forEach((s, i) => { const flag = slots[i * 4 + 3]; if (flag > 1.5) without.push(s.material); else if (flag > 0.5) colours[s.material] = [...slots.slice(i * 4, i * 4 + 3)].map((v) => r(v)); });
      const v = personVariation({ kit: kit.kit, key: p.id, record, assetId: dress, sceneYear: Number(a.year) || null });
      out[p.id] = { height: r(v.height), age: r(v.age, 10), sex: v.sex, build: Object.fromEntries(['weight', 'muscle', 'belly', 'neck_width'].filter((k) => k in v.values).map((k) => [k, r(v.values[k])])),
        skin_tint: skin.map((x) => r(x)), hair: hair ? hair.map((x) => r(x)) : null, ...(own?.hair?.cut ? { hair_cut: own.hair.cut } : {}), colours, ...(without.length ? { without } : {}), ...(worn?.hide?.length ? { not_worn: worn.hide } : {}) };
    }
    body.geometry?.dispose?.(); body.vat?.dispose?.(); assets.release(dress, 3);
  }
  return { people: out, dresses };
}

/* ------------------------------------------------------------- the dresses, moving */

const pose = (bones) => bones.map((b) => [...b.position.toArray(), ...b.quaternion.toArray(), ...b.scale.toArray()]);

/** A closed movement as a clip. A bone part that never moves keeps two keys. */
function clip(name, bones, frames, seconds) {
  const tracks = [], times = frames.map((_, i) => i / (frames.length - 1) * seconds);
  bones.forEach((b, i) => { for (const [what, at, size, Track] of [['position', 0, 3, THREE.VectorKeyframeTrack], ['quaternion', 3, 4, THREE.QuaternionKeyframeTrack], ['scale', 7, 3, THREE.VectorKeyframeTrack]]) {
    const rows = frames.map((f) => f[i].slice(at, at + size)), still = rows.every((q) => q.every((v, k) => Math.abs(v - rows[0][k]) < 1e-6));
    tracks.push(still ? new Track(`${b.name}.${what}`, [0, seconds], [...rows[0], ...rows[0]]) : new Track(`${b.name}.${what}`, times, rows.flat()));
  } });
  return new THREE.AnimationClip(name, seconds, tracks);
}

/** One bind pose for the whole figure, the one it holds now: export_web_slice.mjs has the why. Returns what puts it back. */
function bindAsItStands(scene) {
  const back = [], v = new THREE.Vector3(), n = new THREE.Vector3(), all = new THREE.Matrix4(), one = new THREE.Matrix4(), turn = new THREE.Matrix3();
  scene.traverse((o) => {
    if (!o.isSkinnedMesh || !o.visible) return;
    o.skeleton.update(); const g = o.geometry, { bones, boneInverses } = o.skeleton, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, count = g.attributes.position.count;
    const P = new THREE.BufferAttribute(new Float32Array(count * 3), 3), N = new THREE.BufferAttribute(new Float32Array(count * 3), 3), now = bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, boneInverses[i]));
    for (let i = 0; i < count; i++) {
      all.elements.fill(0); for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w) for (let e = 0; e < 16; e++) all.elements[e] += now[si.getComponent(i, k)].elements[e] * w; }
      o.getVertexPosition(i, v); P.setXYZ(i, v.x, v.y, v.z);
      n.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(turn.setFromMatrix4(one.multiplyMatrices(o.bindMatrixInverse, all).multiply(o.bindMatrix))).normalize(); N.setXYZ(i, n.x, n.y, n.z);
    }
    const own = g.clone(); own.morphAttributes = {}; own.deleteAttribute('tangent'); own.setAttribute('position', P); own.setAttribute('normal', N);
    back.push([o, g, o.skeleton, o.bindMatrix.clone()]); o.geometry = own; o.bind(new THREE.Skeleton(bones), o.matrixWorld);
  });
  return () => { for (const [o, g, s, m] of back) { o.geometry.dispose(); o.geometry = g; o.bind(s, m); } };
}

/** The web's material with no more than a glTF file holds: its colour, its picture, how rough it is. `mean` is the colour the picture shall have on the whole. */
async function plain(port, m, mean = null) {
  const { json, textures } = await port(m, false), pbr = json.pbrMetallicRoughness;
  if (json.normalTexture || pbr.metallicRoughnessTexture) throw new Error(`${m.name}: it has a picture of its bumps or its shine, which the joined figure has no place for`);
  const s = new THREE.MeshStandardMaterial({ name: m.name, roughness: pbr.roughnessFactor, metalness: pbr.metallicFactor, side: m.side, alphaTest: m.alphaTest ?? 0 }); s.color.setRGB(...pbr.baseColorFactor.slice(0, 3));
  if (pbr.baseColorTexture) {
    const { w, h, px } = textures[pbr.baseColorTexture.index], c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px), w, h), 0, 0);
    if (mean) { const is = meanOf({ px }); s.color.setRGB(...mean.map((v, k) => v / is[k])); }
    s.map = new THREE.CanvasTexture(c); s.map.flipY = false; s.map.colorSpace = THREE.SRGBColorSpace; s.map.userData = { mimeType: 'image/png' };
  }
  return s;
}

/** The exporter packs its pictures as each is ready, in another order every time: packed again in their own order, the same dress is the same file. */
function inOrder(glb) {
  const head = new DataView(glb), n = head.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, n))), bin = new Uint8Array(glb, 28 + n), pictures = (j.images ?? []).map((i) => i.bufferView);
  const order = [...j.bufferViews.keys()].filter((i) => !pictures.includes(i)).concat(pictures), parts = []; let at = 0;
  const views = order.map((i) => { const { byteOffset = 0, ...v } = j.bufferViews[i], full = Math.ceil(v.byteLength / 4) * 4, b = new Uint8Array(full); b.set(bin.subarray(byteOffset, byteOffset + v.byteLength)); parts.push(b); at += full; return { ...v, byteOffset: at - full }; });
  for (const x of [...j.accessors, ...(j.images ?? [])]) x.bufferView = order.indexOf(x.bufferView);
  const text = new TextEncoder().encode(JSON.stringify({ ...j, bufferViews: views, buffers: [{ byteLength: at }] })), long = Math.ceil(text.length / 4) * 4, out = new Uint8Array(28 + long + at), to = new DataView(out.buffer);
  out.fill(32, 20, 20 + long); out.set(text, 20); [0x46546C67, 2, out.length, long, 0x4E4F534A].forEach((v, i) => to.setUint32(i * 4, v, true)); to.setUint32(20 + long, at, true); to.setUint32(24 + long, 0x004E4942, true);
  let k = 28 + long; for (const b of parts) { out.set(b, k); k += b.length; }
  return out;
}

const put = async (name, bytes) => { const res = await fetch(`/__tiles/put/${name}`, { method: 'POST', body: bytes }); if (!res.ok) throw new Error(`${name} was not taken: ${res.status}`); };

/** A figure of the page's own at one level of detail, as the page has tailored it (humans.js does that in the browser, for every level: the files hold the cloth as it came). */
async function figure(asset, level, hair) {
  const a = town(), f = a.humans.createActor(instance(`life:${asset}`, asset, a.year, { policy: 'fixed', fixed: level }), { identity: { kind: 'extra', personId: null, person: null, profile: null, role: null }, variationRecord: hair ? { looks: { hair } } : null });
  f.hairBudget?.unregister(f); f.hairBudget = null;      // its strips of hair are drawn whatever the page can afford just now
  f.heightAt = () => 0; f.variationScope = 'none'; f.standY = null;      // level ground, and the body as it was drawn: nobody's own height or build
  // Its age and sex it must have: a child of three walks as one, and not on a man's stride.
  const body = (await a.humans.assets.variation()).kit.header.assets[asset]; f.variation = { age: body.base_age_years, sex: body.sex === 'either' ? undefined : body.sex, values: {}, option: {} };
  const stage = new THREE.Group(); stage.add(f.root); f.place();
  await f.setLod(level); await f.whenSettled(); const until = performance.now() + 120_000; while (!f.body && performance.now() < until) await new Promise((k) => setTimeout(k, 50));
  if (f.body?.lod !== level) throw new Error(`${asset}: its figure never came at detail ${level}`);
  const scene = f.body.scene, bones = []; scene.traverse((o) => { if (o.isBone) bones.push(o); });
  return { f, scene, bones };
}

/** What of a figure is drawn, by its own rule of what shows: [mesh, whether]. */
const drawnOf = (scene) => { const out = []; scene.traverse((o) => { if (!o.isMesh) return; let on = o.isSkinnedMesh === true; for (let p = o; p && p !== scene.parent; p = p.parent) on &&= p.visible; out.push([o, on]); }); return out; };

/** A figure as a .glb in the pose it holds now, each piece in what `material` gives for its own. */
async function packed(name, asset, scene, animations, material) {
  const holder = new THREE.Group(), info = scene.userData.chicago4d_human;
  for (const [o, on] of drawnOf(scene)) { if (!on) { o.visible = false; continue; } const m = [o.material].flat(); if (m.length > 1) throw new Error(`${asset}: ${o.name} wears ${m.length} materials`); o.material = await material(m[0]); }
  holder.name = name; holder.add(scene); scene.position.set(0, 0, 0); scene.quaternion.identity(); scene.scale.set(1, 1, 1);
  scene.userData = { chicago4d_human: info }; scene.updateMatrixWorld(true); bindAsItStands(scene);
  return inOrder(await new GLTFExporter().parseAsync(holder, { binary: true, animations, maxTextureSize: 2048, onlyVisible: true }));
}

/**
 * One dress: its figure at detail `level`, and its stand, talk and walk, as life/dresses/figure_<dress>.glb; and the same dress at the `farther` levels, in
 * the same pose and with the names of its materials only (the joiner gives them the first one's pictures), as figure_<dress>.lod<k>.glb.
 */
export async function dress(asset, { level = 1, farther = [2, 3], hair = null, stand_s = 8, talk_s = 10, strides = 2 } = {}) {
  const { f, scene, bones } = await figure(asset, level, hair), eye = new THREE.Vector3(0, 1.6, 20), step = (dt) => { f.update(dt, eye, dt); };
  const record = (n, dt, before = () => {}) => { const out = [pose(bones)]; for (let i = 0; i < n; i++) { before(); step(dt); out.push(pose(bones)); } return out; };
  const clips = [], told = {};
  // Standing and talking go on for ever without coming round: a stretch of each, its first two seconds faded in from what came after its end.
  for (const [name, seconds] of [['stand', stand_s], ['talk', talk_s]]) {
    f.setState('standing'); f.actions?.setTalk?.(name === 'talk'); for (let i = 0; i < 5 * FPS; i++) step(1 / FPS);
    clips.push(clip(name, bones, loop(record((seconds + 2) * FPS, 1 / FPS), seconds * FPS, 2 * FPS), seconds)); told[name] = { seconds };
  }
  f.actions?.setTalk?.(false);
  // Walking: led over level ground at the crowd's pace, as a driver is by his team; the legs take the stride they take at that pace.
  const at = { e: 0, n: 0, heading: 0 }, hips = bones.findIndex((b) => b.name === 'pelvis'), stands = bones[hips].position.y; let dt = 1 / FPS; f.setState('walking'); f.tow = () => at; const on = () => { at.n += PACE_M_S * dt; eye.z = 20 - at.n; };
  for (let i = 0; i < 8 * FPS; i++) { on(); step(dt); }
  const stride = f.gait.strideNow, per = Math.round(stride / PACE_M_S * FPS); dt = stride / PACE_M_S / per;
  for (let i = 0; i < 400 && f.gait.phase > PACE_M_S * dt / stride; i++) { on(); step(dt); }      // the left heel comes down
  const phase = f.gait.phase, steps = per * strides, frames = record(steps + per, dt, on), slip = Math.abs(f.gait.strideNow - stride);
  if (slip > 1e-3) throw new Error(`${asset}: its stride was still changing (${slip} m)`);
  if (frames.some((q) => q[hips][1] < 0.85 * stands)) throw new Error(`${asset}: its hips fall: its legs are too short for ${PACE_M_S} m/s`);
  clips.push(clip('walk', bones, loop(frames, steps, per), steps * dt)); told.walk = { seconds: r(steps * dt, 1e6), strides, stride_m: r(stride, 1e6), speed_m_s: PACE_M_S, steps_a_minute: r(120 * PACE_M_S / stride, 10), own_speed_m_s: r(f.gait.speed, 1e6), starts: `left heel down, ${r(phase, 1e3)} of a stride on` };
  f.tow = null; f.setState('standing'); for (let i = 0; i < 5 * FPS; i++) step(1 / FPS);
  // The file: materials as glTF has them, one bind pose, the three movements.
  const { port } = materialPort(town().renderer, { shaderPatched: new Set() }), made = new Map(), shown = drawnOf(scene), left_out = shown.filter(([, on]) => !on).map(([o]) => o.name).sort();
  // Between the strips of hair the cap shows as the web has it under a photographed face (human-hair.js): the strips' own colour, near their roots.
  const strips = shown.find(([o]) => o.name === 'hair_cards')?.[0].material.color.toArray().map((v) => v * (0.5 + 0.5 * CARDS.cap_root));
  const glb = await packed(`figure_${asset}`, asset, scene, clips, async (m) => { if (!made.has(m)) made.set(m, await plain(port, m, /^hair__/.test(m.name) ? strips : null)); return made.get(m); });
  await put(`life/dresses/figure_${asset}.glb`, glb);
  const names = new Set([...made.values()].map((m) => m.name)), joints = (o) => { const out = []; o.traverse((x) => { if (!x.isMesh && x !== o) out.push(x); }); return out; }, stood = new Map(joints(scene).map((b) => [b.name, b])), levels = [];      // a joint no piece of a level hangs on is no bone there, and moves its children all the same
  for (const k of farther) {
    const g = await figure(asset, k, hair), blank = new Map();
    for (const b of joints(g.scene)) { const as = stood.get(b.name); if (!as) { if (!b.isBone) continue; throw new Error(`${asset}: its level ${k} has a bone the nearest has not, ${b.name}`); } b.position.copy(as.position); b.quaternion.copy(as.quaternion); b.scale.copy(as.scale); }
    const far = await packed(`figure_${asset}_lod${k}`, asset, g.scene, [], async (m) => { if (!names.has(m.name)) throw new Error(`${asset}: its level ${k} wears ${m.name}, which the nearest does not`); if (!blank.has(m.name)) blank.set(m.name, new THREE.MeshStandardMaterial({ name: m.name })); return blank.get(m.name); });
    for (const b of g.bones) if (b.matrixWorld.elements.some((v, i) => Math.abs(v - stood.get(b.name).matrixWorld.elements[i]) > 1e-4)) throw new Error(`${asset}: its level ${k} does not stand as the nearest does, by ${b.name}: ${b.getWorldPosition(new THREE.Vector3()).distanceTo(stood.get(b.name).getWorldPosition(new THREE.Vector3()))} m`);
    await put(`life/dresses/figure_${asset}.lod${k}.glb`, far); levels.push(`life/dresses/figure_${asset}.lod${k}.glb`); g.f.dispose();
  }
  f.dispose();
  return { file: `life/dresses/figure_${asset}.glb`, farther: levels, detail_level: level, parts: shown.length - left_out.length, ...(left_out.length ? { parts_not_shown: left_out } : {}), movements: told };
}
