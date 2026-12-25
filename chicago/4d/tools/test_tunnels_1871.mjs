/**
 * test_tunnels_1871.mjs — T-3887: the 1871 river tunnels, the Lake Tunnel and the crib are
 * walked as the sources build them (renderers/web/js/tunnels-1871-walk.js on
 * data/tunnels/1871.json). Run from chicago/4d: node tools/test_tunnels_1871.mjs
 *
 * Checks that a visitor:
 *   - goes down an open approach on its ramp from the street, at the documented grade, and is
 *     kept off its railing from the street beside it;
 *   - walks the covered way below the street while the street over it stays the street's;
 *   - walks the Lake Tunnel under its crown, rides its railway from the shore shaft to the crib's
 *     and back, and rides a cage up the crib's shaft onto its deck, and off the deck no further;
 * that the fire night's crowd goes through the LaSalle Street tunnel northward under the
 * river on a path that carries its own floor; and that the team whose round runs through both
 * tunnels keeps the right-hand roadway of each covered way, its wheels and hooves on the
 * roadway's ramps and floor (the whole route's rendered-ground preflight passes on them).
 */
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTunnelWalk, profileAt, roadwayAt, tunnelCrowd, crowdShare, fireMinute, insidePoly } from '../renderers/web/js/tunnels-1871-walk.js';
import { routeFor, preflightTransportRouteAsync } from '../renderers/web/js/transport-loop.js';
import { teamSupportAt } from '../renderers/web/js/transport-support.js';
import { resolveHumanIdentity, humanRoleCard } from '../renderers/web/js/human-identity.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const doc = JSON.parse(readFileSync(path.join(HERE, '../data/tunnels/1871.json'), 'utf8'));
let failed = 0;
const ok = (cond, msg) => { if (!cond) { failed++; console.log(`FAIL ${msg}`); } else console.log(`ok   ${msg}`); };
const near = (a, b, tol = 0.02) => Math.abs(a - b) <= tol;

const walk = createTunnelWalk(doc);
const street = doc.street_y;
const [wash, lasalle] = walk.rivers;
ok(wash.t.id === 'washington_street_tunnel_1871' && lasalle.t.id === 'lasalle_street_tunnel_1871', 'both river tunnels are read');

/** Walk a visitor from (e, n) by (de, dn) a frame for `frames` frames, as walker.js does. */
function stroll(e, n, de, dn, frames, y0) {
  let y = y0;
  for (let i = 0; i < frames; i++) {
    const e0 = e, n0 = n;
    e += de; n += dn;
    const held = walk.clamp(e, n, y, 0.34, e0, n0);
    if (held) { e = held.e; n = held.n; }
    const f = walk.floorAt(e, n, y);
    y = f ?? street;
  }
  return { e, n, y };
}

for (const r of walk.rivers) {
  const name = r.t.name;
  // Down the ramp from the street end: the floor follows the documented grade.
  const s = 40, [e, n] = r.f.world(s, 0);
  ok(near(walk.floorAt(e, n, street), street - s / r.t.grade, 0.01), `${name}: ${s} m down the approach the floor is 1 in ${r.t.grade} below the street`);
  // Walked in from the street end, a visitor reaches the portal's foot below the street.
  const [ea, na] = r.f.world(-3, 0.5), [eb, nb] = r.f.world(r.p0 - 3, 0.5);
  const k = 600;
  const end = stroll(ea, na, (eb - ea) / k, (nb - na) / k, k, street);
  ok(end.y < street - 4, `${name}: walked down the approach from the street, the visitor stands ${(street - end.y).toFixed(1)} m below it at the portal`);
  // ... and on through the arch, under the river, and up the other side to the street.
  const [ec, nc] = r.f.world(r.L + 3, r.lanes[1] * 0.0 + r.lanes[0]);
  const [ed, nd] = r.f.world(r.p0 + 1, r.lanes[0]);
  const deep = stroll(end.e, end.n, (ed - end.e) / 200, (nd - end.n) / 200, 200, end.y);
  const through = stroll(deep.e, deep.n, (ec - deep.e) / 4000, (nc - deep.n) / 4000, 4000, deep.y);
  const { s: sEnd } = r.f.local(through.e, through.n);
  ok(sEnd > r.L - 1 && near(through.y, street, 0.15), `${name}: through the covered way and up the far approach to the street (s ${sEnd.toFixed(1)} of ${r.L.toFixed(1)})`);
  // The lowest floor walked is the documented floor under the river.
  ok(near(profileAt(r.t.profile, (r.p0 + r.p1) / 2), r.t.floor_y, 0.01), `${name}: the floor under the river is ${r.t.floor_y.toFixed(2)} m (${((street - r.t.floor_y) / 0.3048).toFixed(0)} ft under the street)`);
  // The street over the covered way stays the street's.
  const [eo, no] = r.f.world((r.p0 + r.p1) / 2 - 40, 0);
  ok(walk.floorAt(eo, no, street) === null, `${name}: a visitor on the street over the covered way stays on the street`);
  ok(near(walk.floorAt(eo, no, street - 8), profileAt(r.t.profile, (r.p0 + r.p1) / 2 - 40), 0.01), `${name}: one below it walks the covered way's floor`);
  // T-4153 (the owner, 2026-12-11: walking LaSalle Street toward the river "i mysterously dropped
  // into the tunnel"): ground running low over the covered way (the river's bank, a dock, the water)
  // is still the surface. Walked down a bank from the street to the water over the arch, every
  // height on the way keeps the visitor on the ground under them; the ramp is the only way in.
  {
    const sMid = (r.p0 + r.p1) / 2, floorMid = profileAt(r.t.profile, sMid);
    let fell = null;
    for (let y = street; y >= -0.5; y -= 0.05) {
      for (const x of [-3, 0, 3]) {
        const [eb, nb] = r.f.world(sMid, x);
        const f = walk.floorAt(eb, nb, y);
        if (f !== null && fell === null) fell = { y, f };
      }
    }
    ok(fell === null, `${name}: down the bank to the water over the covered way, never dropped into it${fell ? ` (at ${fell.y.toFixed(2)} m to ${fell.f.toFixed(2)} m)` : ''}`);
    const [eb, nb] = r.f.world(sMid, 0);
    ok(!walk.insideAt(eb, nb, 1.4 + 1.6, 1.6) && !walk.insideAt(eb, nb, 0 + 1.6, 1.6) && walk.insideAt(eb, nb, floorMid + 1.6, 1.6),
      `${name}: on the bank over it the eye is outside the tunnel (the river's water still drawn); on its floor, inside`);
    ok(near(walk.floorAt(eo, no, floorMid + 2), profileAt(r.t.profile, sMid - 40), 0.01) || floorMid + 2 >= street - 1.5,
      `${name}: one standing under the crown still walks the covered way's floor`);
  }
  // From the street beside the cut, the railing keeps the visitor out.
  const [es, ns] = r.f.world(r.p0 / 2, r.t.passage_w + 4), [et, nt] = r.f.world(r.p0 / 2, 0);
  const side = stroll(es, ns, (et - es) / 300, (nt - ns) / 300, 300, street + 0.15);
  const { x: xs } = r.f.local(side.e, side.n);
  ok(Math.abs(xs) > doc.dress.clear_w / 2 + doc.dress.wall && side.y === street, `${name}: walking at the cut from the street beside it stops at the railing (${xs.toFixed(2)} m off the line)`);
  // Inside, the walls keep the visitor in the cut.
  const [ei, ni] = r.f.world(r.p0 * 0.6, 0), [ej, nj] = r.f.world(r.p0 * 0.6, 20);
  const yIn = walk.floorAt(ei, ni, street);
  const wall = stroll(ei, ni, (ej - ei) / 300, (nj - ni) / 300, 300, yIn);
  ok(Math.abs(r.f.local(wall.e, wall.n).x) < doc.dress.clear_w / 2, `${name}: walking at the wall from inside the cut stays in it`);
  // The figures' ground follows the ramp in an open approach and not elsewhere.
  ok(near(walk.figureFloor(e, n), street - s / r.t.grade, 0.01) && walk.figureFloor(eo, no) === null, `${name}: the town's people stand on the ramp's paving, not over the cut`);
}

// T-3963: inspect the renderer's triangles, including the low-detail portal shape.
{
  const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url);
  const hooks = registerHooks({ resolve(specifier, context, next) {
    if (specifier === 'three') return { url: new URL('three.module.js', vendor).href, shortCircuit: true };
    if (specifier.startsWith('three/addons/')) return { url: new URL(specifier.slice(6), vendor).href, shortCircuit: true };
    return next(specifier, context);
  } });
  const { createTunnels1871 } = await import('../renderers/web/js/tunnels-1871.js');
  const fetch = globalThis.fetch, document = globalThis.document;
  const context = new Proxy({}, { get: (target, key) => target[key] ?? (() => {}) });
  globalThis.fetch = async () => Response.json(doc);
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  try {
    for (const detail of ['full', 'light']) {
      const layer = await createTunnels1871({ dataBase: 'https://example.test/data/', detail });
      for (const r of layer.walk.rivers) {
        const coords = (material) => {
          const mesh = layer.group.getObjectByName(`tunnels-1871:${material}`);
          const pos = mesh.geometry.getAttribute('position');
          const points = [];
          for (const { id, from, to } of mesh.userData.spans) {
            if (id !== r.t.id) continue;
            for (let i = from * 3; i < to * 3; i++) {
              const e = pos.getX(i), y = pos.getY(i), n = -pos.getZ(i);
              points.push({ ...r.f.local(e, n), xyz: `${e},${y},${n}` });
            }
          }
          return points;
        };
        const stone = new Set(coords('stone').map(({ xyz }) => xyz));
        const eps = 0.001;
        for (const [material, minEdgePoints] of [['brickIn', 4], ['pavingIn', 2]]) {
          const lining = coords(material);
          for (const xc of r.lanes) {
            const lane = lining.filter(({ x }) => Math.abs(x - xc) <= r.t.passage_w / 2 + eps);
            for (const [inner, dir] of [[r.p0 + 0.9, 1], [r.p1 - 0.9, -1]]) {
              const edge = new Set(lane.filter(({ s }) => near(s, inner, eps)).map(({ xyz }) => xyz));
              ok(lane.every(({ s }) => (s - inner) * dir >= -eps) &&
                edge.size >= minEdgePoints && [...edge].every((point) => stone.has(point)),
              `${r.t.name} (${detail}): ${material} meets the stone at s=${inner.toFixed(2)}, lane ${xc.toFixed(2)}`);
            }
          }
        }
      }
      // The 1871 smooth sweep (2026-12-24): from inside, a vault, the Lake Tunnel's bore and a shaft read
      // round (no joint of the section turns more than MAX_TURN), and all of it draws no triangle more
      // than before on Light, whose railings' rail ends (buried in their posts) pay for it.
      {
        const at = (name, id) => {
          const mesh = layer.group.getObjectByName(`tunnels-1871:${name}`), pos = mesh.geometry.getAttribute('position'), P = [];
          for (const sp of mesh.userData.spans) if (sp.id === id) for (let i = sp.from * 3; i < sp.to * 3; i++) P.push([pos.getX(i), -pos.getZ(i), pos.getY(i)]);
          return P;
        };
        /** The largest turn (degrees) between neighbouring points of a round section about (0, c). */
        const turn = (pts, r, c) => {
          const a = [...new Set(pts.filter(([x, y]) => Math.abs(Math.hypot(x, y - c) - r) < 0.004).map(([x, y]) => Math.round(Math.atan2(Math.abs(y - c) < 1e-3 ? 0 : y - c, x) * 1800 / Math.PI)))].sort((p, q) => p - q);
          return Math.max(...a.slice(1).map((v, i) => v - a[i])) / 10;
        };
        const most = detail === 'light' ? 9.1 : 5.7, lake = layer.walk.lake, lt = doc.lake_tunnel;
        const w = layer.walk.rivers[0], pass = layer.walk.passages[0], sm = w.t.profile[1][0], st = pass.stairs[0];
        const brick = at('brickIn', w.t.id).map(([e, n, y]) => ({ ...w.f.local(e, n), y }));
        const foot = turn(brick.filter(({ s, x }) => near(s, sm, 0.01) && x * pass.side > doc.dress.clear_w / 2).map(({ x, y }) => [x - pass.side * pass.xc, y - pass.floor(sm)]).filter(([, y]) => y > pass.h - (pass.x1 - pass.x0) / 2 - 0.01), (pass.x1 - pass.x0) / 2, pass.h - (pass.x1 - pass.x0) / 2);
        const s0 = w.p0 + 0.9, road = turn(brick.filter(({ s, x }) => near(s, s0, 0.01) && Math.abs(x - w.lanes[0]) < w.t.passage_w / 2 + 0.01).map(({ x, y }) => [x - w.lanes[0], y - profileAt(w.t.profile, s0)]).filter(([, y]) => y > w.t.passage_h - w.t.passage_w / 2 - 0.01), w.t.passage_w / 2, w.t.passage_h - w.t.passage_w / 2);
        const gap = Math.sqrt((lt.shaft_d / 2) ** 2 - (lt.inside_w / 2) ** 2);
        const bore = at('brickIn', lt.id).map(([e, n, y]) => ({ ...lake.frame.local(e, n), y })).filter(({ s }) => near(s, gap, 0.02));
        const ring = turn(bore.map(({ x, y }) => [x, y - lake.invert(gap)]).filter(([, y]) => y >= lt.inside_h - lt.inside_w / 2 - 0.01), lt.inside_w / 2, lt.inside_h - lt.inside_w / 2);
        const sh = layer.walk.shafts[0], well = turn(at('brickIn', lt.id).filter(([, , y]) => near(y, sh.top + 0.05, 0.002)).map(([e, n]) => [e - sh.at[0], n - sh.at[1]]), sh.r, 0);
        for (const [what, v, lim] of [['the roadway vault', road, most], ['the foot passage', foot, most], ['the Lake Tunnel', ring, detail === 'light' ? 11.4 : 7.6], ['the shore shaft', well, detail === 'light' ? 11.4 : 9.1]]) ok(v > 0 && v <= lim, `(${detail}) ${what} turns at most ${v} degrees a joint`);
        // where the passage runs into a stair's round shaft it stops on the shaft's wall, all round its arch
        const ends = brick.filter(({ s, x }) => s < st.s + st.R + 0.01 && s >= st.s - 0.01 && x * pass.side > doc.dress.clear_w / 2 + 0.3 && Math.abs(x - pass.side * pass.xc) < st.R + 0.01);
        ok(ends.length > 60 && ends.every(({ s, x }) => near(Math.hypot(s - st.s, x - pass.side * pass.xc), st.R, 0.01)), `(${detail}) the foot passage meets the round wall of its stair (${ends.length} corners)`);
        // the crib's fog bell is turned, in the 0.32 m by 0.5 m it had as a box
        const bell = layer.walk.house.frame.world(layer.walk.house.d / 2 + 0.46, 0), by = doc.crib.top_y + doc.crib.house.eave_m - 0.2;
        const lip = at('iron', doc.crib.id).filter(([e, n, y]) => near(y, by, 1e-3) && Math.hypot(e - bell[0], n - bell[1]) < 0.17);
        ok(new Set(lip.filter(([e, n]) => near(Math.hypot(e - bell[0], n - bell[1]), 0.16, 2e-3)).map(([e, n]) => Math.round(Math.atan2(n - bell[1], e - bell[0]) * 90 / Math.PI))).size >= 12, `(${detail}) the crib's fog bell has a round lip (${lip.length} corners)`);
        // a phone lets a painted canvas go at its first upload, so two textures of one canvas leave the second black
        const pics = new Map(); layer.group.traverse((o) => { const t = o.material?.map; if (t?.image) (pics.get(t.image) ?? pics.set(t.image, new Set()).get(t.image)).add(t); });
        ok(pics.size > 6 && [...pics.values()].every((v) => v.size === 1), `(${detail}) one texture for each painted canvas (${pics.size})`);
        ok(layer.stats.triangles <= (detail === 'light' ? 16797 : 18400), `(${detail}) ${layer.stats.triangles} triangles in all`);
      }
      // T-4172 (L15): the railing twists once the fire has passed it, and stands straight before.
      {
        const rail = layer.group.getObjectByName('tunnels-1871:railIron').geometry.getAttribute('position');
        const straight = Float32Array.from(rail.array);
        const moved = () => { let d = 0; for (let i = 0; i < rail.array.length; i++) d = Math.max(d, Math.abs(rail.array[i] - straight[i])); return d; };
        ok(layer.stats.railRuns >= 4, `(${detail}) every open cut's railing is a run of its own (${layer.stats.railRuns})`);
        layer.setClock({ minute: () => 100, catchAt: () => 200 });
        layer.update(1.1, null);
        ok(moved() === 0, `(${detail}) before the fire reaches a cut its railing stands straight`);
        layer.setClock({ minute: () => 300, catchAt: () => 200 });
        layer.update(1.1, null);
        const bent = moved();
        ok(bent > 0.05 && bent < 0.8 && layer.stats.railTwisted === layer.stats.railRuns, `(${detail}) after it, the railing is twisted (${bent.toFixed(2)} m at most)`);
        layer.setClock({ minute: () => null });
        layer.update(1.1, null);
        ok(moved() === 0, `(${detail}) the fire put back, it stands straight again`);
        // The keeper works and brands fall only on the fire night, from the fire map's hours at the shore.
        const [b0, b1] = layer.brandHours(() => 200);
        ok(b0 === 170 && b1 === 200 + 8 * 60, `(${detail}) brands come down on the crib from half an hour before the fire reaches the water works`);
        layer.setClock({ minute: () => 400, catchAt: () => 200 });
        layer.update(1.1, null);
        ok(layer.keeperAtWork() && layer.group.getObjectByName('tunnels-1871:crib-brands').visible, `(${detail}) on the fire night the keeper is at work among the brands`);
        layer.setClock({ minute: () => 1200, catchAt: () => 200 });
        layer.update(1.1, null);
        ok(!layer.keeperAtWork() && !layer.group.getObjectByName('tunnels-1871:crib-brands').visible, `(${detail}) by the next afternoon they are done`);
        layer.setClock({ minute: () => null });
        ok(!layer.keeperAtWork(), `(${detail}) and on any other night he stands by his door`);
      }
      layer.dispose();
    }
  } finally {
    globalThis.fetch = fetch;
    globalThis.document = document;
    hooks.deregister();
  }
}

// The Lake Tunnel.
const lt = doc.lake_tunnel, lf = walk.lake.frame;
ok(near(lt.length_m, 2 * 1609.344, 1), 'the Lake Tunnel is two miles long');
const mid = lf.world(1600, 0);
const yMid = walk.floorAt(mid[0], mid[1], walk.lake.floor(1600));
ok(near(yMid, walk.lake.floor(1600), 0.01), 'the Lake Tunnel has a floor two thirds of a mile out');
ok(walk.eyeCap(mid[0], mid[1], yMid) <= lt.inside_h - 0.25, 'the eye stoops under the crown (5 ft 2 in inside)');
ok(walk.floorAt(mid[0], mid[1], 3.2) === null, 'over the Lake Tunnel, at the surface, is not the tunnel');
ok([0, -1, -2, -5, -10].every((y) => walk.floorAt(mid[0], mid[1], y) === null), 'nor from the water or the lake bed over it (T-4153)');
const keyS = lt.keystone_s;
ok(near(keyS, 1.5 * 1609.344, 2), 'the marble block is a mile and a half out');
// Down the shore shaft by its cage, then the ride out and the cage up onto the crib.
const shore = walk.shaftOf('shore'), cribShaft = walk.shaftOf('crib');
let guard = 0;
while (!walk.stepCage(shore, shore.bottom, 0.1) && guard++ < 2000);
ok(near(shore.cage.y, shore.bottom, 1e-6), `the shore cage goes down ${(shore.top - shore.bottom).toFixed(1)} m (about ${((shore.top - shore.bottom) / 0.3048).toFixed(0)} ft)`);
ok(near(walk.floorAt(shore.at[0], shore.at[1], shore.bottom), shore.bottom, 1e-6), 'a visitor in the cage at the foot stands in it');
walk.startRide('shore');
let t = 0;
while (walk.stepRide(0.1) && t < 3000) t += 0.1;
ok(!walk.ride.active && walk.ride.at === 'crib', `the tunnel railway rides out to the crib in ${(t / 60).toFixed(1)} minutes`);
const off = walk.alight();
ok(Math.hypot(off.e - cribShaft.at[0], off.n - cribShaft.at[1]) < cribShaft.r, 'off the car, the visitor stands at the foot of the crib’s shaft');
cribShaft.cage.y = cribShaft.bottom;
guard = 0;
while (!walk.stepCage(cribShaft, cribShaft.top, 0.1) && guard++ < 2000);
ok(near(walk.floorAt(cribShaft.at[0], cribShaft.at[1], cribShaft.top), doc.crib.top_y, 1e-6), 'the crib’s cage comes up level with the deck');
// On the deck, and kept on it.
const deck = [doc.crib.at[0] + 6, doc.crib.at[1] - 6];
ok(near(walk.floorAt(deck[0], deck[1], doc.crib.top_y), doc.crib.top_y, 1e-6), `the crib's deck stands ${(doc.crib.top_y / 0.3048).toFixed(0)} ft over the water`);
const toLake = stroll(deck[0], deck[1], 0.05, -0.05, 800, doc.crib.top_y);
ok(insidePoly(toLake.e, toLake.n, walk.pent), 'walking off the crib’s edge is stopped at its edge');
walk.startRide('crib');
t = 0;
while (walk.stepRide(0.1) && t < 3000) t += 0.1;
ok(walk.ride.at === 'shore', 'and back to the shore');

// The fire night's crowd.
ok(fireMinute('1871-10-09T02:00') === 1560, 'the fire clock counts from midnight before the fire');
ok(crowdShare(lasalle.t.fire, fireMinute('1871-10-08T22:00')) === 0 && crowdShare(lasalle.t.fire, 1560) === 1, 'the LaSalle Street tunnel fills toward 2 a.m. and is empty before the fire crosses the river');
const v = { e: lasalle.t.a[0], n: lasalle.t.a[1] + 200 };
const crowd = tunnelCrowd(walk, { minute: 1560, v, within: 400, wearers: [{ person: 'p1', asset_id: 'man_a' }, { person: 'p2', asset_id: 'woman_a' }] });
const north = crowd.filter((p) => p.person.includes('lasalle'));
ok(north.length > 40, `${north.length} people go through the LaSalle Street tunnel at 2 a.m.`);
ok(north.every((p) => p.path.every((q) => q.length === 3) && p.path[p.path.length - 1][1] > p.path[0][1]), 'every one of them northward, on a path that carries its own floor');
ok(north.every((p) => Math.min(...p.path.map((q) => q[2])) < lasalle.t.floor_y + 0.01), 'and under the river on the covered way’s floor');
ok(north.every((p) => lasalle.f.local(p.path[3][0], p.path[3][1]).x < 0), 'keeping to the right (the east roadway)');
ok(tunnelCrowd(walk, { minute: null, v, within: 400, wearers: [{ person: 'p', asset_id: 'a' }] }).length === 0, 'nobody before the fire');

// Washington Street's foot passage and its winding stairs (Colbert and Chamberlin p. 153).
{
  ok(walk.passages.length === 1 && walk.passages[0].r === wash && walk.passages[0].stairs.length === 2, 'Washington Street has its foot passage, with a stair at each end');
  const p = walk.passages[0];
  ok(wash.f.world(p.s0, p.side * p.xc)[1] < wash.t.a[1], 'on the south side of the covered way');
  /** One frame of a walk toward (e, n) at 1.4 m/s, as walker.js steps it. */
  const step = (v, e, n, dt = 1 / 30) => {
    const de = e - v.e, dn = n - v.n, d = Math.hypot(de, dn) || 1, k = Math.min(d, 1.4 * dt) / d;
    const e0 = v.e, n0 = v.n;
    v.e += de * k; v.n += dn * k;
    const held = walk.clamp(v.e, v.n, v.y, 0.34, e0, n0);
    if (held) { v.e = held.e; v.n = held.n; }
    const f = walk.floorAt(v.e, v.n, v.y);
    if (f !== null && Math.abs(f - v.y) > 0.45) v.jump = Math.max(v.jump ?? 0, Math.abs(f - v.y));
    v.y = f ?? doc.walk_y;
  };
  const ang = (st, a, rad) => { const c = Math.cos(a), sn = Math.sin(a), f = wash.f;
    return [st.at[0] + (c * f.ue + sn * f.we) * rad, st.at[1] + (c * f.un + sn * f.wn) * rad]; };
  /** In by a stair's door, down (or up) its winding stair, out by the other end. */
  const wind = (v, st, down) => {
    let a = st.door;
    const total = st.turns * 2 * Math.PI + 1.2;
    for (let t = 0; t < total; t += 0.02) { a += (down ? st.hand : -st.hand) * 0.02; const [e, n] = ang(st, a, 1.05); for (let i = 0; i < 2; i++) step(v, e, n); }
  };
  const [east, west] = p.stairs;
  // From the walk outside the Market Street stair's door.
  const [eo, no] = ang(east, east.door, east.R + 1.2), [ei, ni] = ang(east, east.door, 1.05);
  const v = { e: eo, n: no, y: doc.walk_y };
  for (let i = 0; i < 120; i++) step(v, ei, ni);
  ok(near(v.y, east.yTop, 0.05), 'in at the Market Street stair\'s door, on its landing at the walk');
  wind(v, east, true);
  ok(near(v.y, east.yBot, 0.05) && !v.jump, `down the winding stair to the passage, ${(east.yTop - east.yBot).toFixed(1)} m in ${east.turns} turns, never a drop`);
  // Out through the stair's foot and along the passage to the Canal Street stair.
  for (const s of [east.s + 3, (p.s0 + p.s1) / 2, west.s - 3]) { const [e, n] = wash.f.world(s, p.side * p.xc); for (let i = 0; i < 9000 && Math.hypot(v.e - e, v.n - n) > 0.05; i++) step(v, e, n); }
  const mid = wash.f.local(v.e, v.n);
  ok(mid.s > west.s - 3.2 && v.y < street - 5, `along the passage under the river to the Canal Street stair's foot (${(street - v.y).toFixed(1)} m under the street)`);
  const [ew, nw] = ang(west, west.mouth + Math.PI, 1.05);
  for (let i = 0; i < 300; i++) step(v, ew, nw);
  // Up: round to the last step's foot, then climb against the stair's hand.
  let a = Math.atan2((v.e - west.at[0]) * wash.f.we + (v.n - west.at[1]) * wash.f.wn, (v.e - west.at[0]) * wash.f.ue + (v.n - west.at[1]) * wash.f.un);
  for (let t = 0; t < (west.turns + 1.2) * 2 * Math.PI; t += 0.02) { a -= west.hand * 0.02; const [e, n] = ang(west, a, 1.05); for (let i = 0; i < 2; i++) step(v, e, n); if (near(v.y, west.yTop, 0.02)) break; }
  ok(near(v.y, west.yTop, 0.05) && !v.jump, 'and up the Canal Street stair to its landing, never a drop');
  const [eu, nu] = ang(west, west.door, west.R + 1.5);
  for (let i = 0; i < 200; i++) step(v, eu, nu);
  ok(Math.hypot(v.e - eu, v.n - nu) < 0.1 && near(v.y, doc.walk_y, 0.01), 'out of its door onto the walk');
  // The stair's well is walled: from the walk beside it the visitor is held off its wall.
  const [eb2, nb2] = ang(east, east.door + Math.PI, east.R + 1), [eb3, nb3] = ang(east, east.door + Math.PI, 0.5);
  const v2 = { e: eb2, n: nb2, y: doc.walk_y };
  for (let i = 0; i < 200; i++) step(v2, eb3, nb3);
  ok(Math.hypot(v2.e - east.at[0], v2.n - east.at[1]) > east.R, 'and kept out of the well everywhere but its door');
  ok(walk.floorAt(...wash.f.world((p.s0 + p.s1) / 2, p.side * p.xc), street) === null, 'the street over the passage stays the street\'s');
}

// The Man at the Crib (Colbert and Chamberlin p. 351).
{
  const k = walk.keeperInstance();
  const profile = JSON.parse(readFileSync(path.join(HERE, '../data/humans/role_profiles/anonymous_adult_1871.json'), 'utf8'));
  const id = resolveHumanIdentity(k, { sceneId: '1871', profiles: [profile] });
  ok(id.kind === 'anonymous' && !k.person_id, 'the Man at the Crib is an anonymous figure, never a minted resident');
  ok(humanRoleCard(id, k).title === 'The Man at the Crib' && /p\. 351/.test(k.provenance.basis), 'his card is titled as the source names him, and cites it');
  ok(near(walk.figureFloor(k.placement.local_e, k.placement.local_n), doc.crib.top_y, 0.001), 'he stands on the crib\'s deck');
  ok(insidePoly(k.placement.local_e, k.placement.local_n, walk.pent) && !insidePoly(k.placement.local_e, k.placement.local_n, walk.house.corners), 'outside its house, by the door');
}

// The team through both tunnels (data/transport/driven/loops.json, tools/lay_driven_1871.mjs).
{
  const loops = JSON.parse(readFileSync(path.join(HERE, '../data/transport/driven/loops.json'), 'utf8'));
  const rows = loops.rows.filter((r) => r.scene === '1871' && r.tunnel_floor);
  ok(rows.length === 1 && rows[0].rough_road === true, 'one 1871 team drives through the tunnels, on the ramps\' grade');
  const row = rows[0], route = routeFor(row.route);
  const seen = new Map();
  let inLane = true, under = 0;
  for (let s = 0; s < route.length; s += 0.5) {
    const p = route.at(s), at = walk.riverAt(p.e, p.n);
    if (!at) continue;
    const dir = Math.sign(Math.sin(p.yaw) * at.r.f.ue - Math.cos(p.yaw) * at.r.f.un) || 1;   // forward is (sin yaw, -cos yaw)
    const key = `${at.r.t.id}:${-dir * Math.sign(at.x)}`;
    seen.set(key, (seen.get(key) ?? 0) + 1);
    if (!walk.isOpen(at.r, at.s)) {
      under++;
      // The covered way's roadway: the middle of the right-hand passage, clear of its pier and wall.
      const lane = at.r.t.pier_w / 2 + at.r.t.passage_w / 2;
      if (Math.abs(Math.abs(at.x) - lane) > 0.1) inLane = false;
    }
  }
  ok(row.tunnel_floor.every((id) => seen.get(`${id}:1`) > 100) && [...seen.keys()].every((k) => k.endsWith(':1')),
    'it drives each tunnel both ways, always in the right-hand roadway');
  ok(under > 1000 && inLane, `in the covered ways (${(under / 2).toFixed(0)} m) its wheels follow the roadway's middle`);
  const flat = (e, n) => walk.roadFloor(e, n) ?? street;
  let worst = 0;
  for (const r of walk.rivers) for (let s = 0; s <= r.L; s += 0.25) worst = Math.max(worst, Math.abs(roadwayAt(r.t.profile, s) - profileAt(r.t.profile, s)));
  ok(worst < 0.016, `the roadway it reads keeps within ${(worst * 1000).toFixed(0)} mm of the drawn floor`);
  const reading = await preflightTransportRouteAsync({ row, route, heightAt: flat, clear: () => true,
    support: (pose) => teamSupportAt(row, pose, flat, { half_width_m: 0.35, half_length_m: 0.89 }) }, { yieldEvery: 128 });
  ok(/PASS$/.test(reading.status), `its whole round passes the wheel and hoof support preflight on the ramps (${reading.status})`);
  const lowest = Math.min(...[...Array(Math.ceil(route.length))].map((_, s) => { const p = route.at(s); return flat(p.e, p.n); }));
  ok(lowest < lasalle.t.floor_y + 0.05, 'and goes down to the covered way\'s floor under the river');
}

if (failed) { console.log(`test_tunnels_1871: ${failed} FAILED`); process.exit(1); }
console.log('test_tunnels_1871: ok');
