#!/usr/bin/env node
// Route the parity pilots on the actual scene footprints, gates, bridge decks and heightfields.
// Run with node tools/test_trek_routes.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
import { createTrekRun, planTrekWalk, readRecords, recordFinish } from '../renderers/web/js/trek.js';
import { createGuide } from '../renderers/web/js/guide-me.js';
import { mountTrekBanner } from '../renderers/web/js/trek-view.js';
import { HUNT_PHOTOS } from '../renderers/web/js/photo-hunt.js';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { footprintsFrom, decksFrom, WALK, HEADROOM_MARGIN_M } = await import('../renderers/web/js/walker.js');
const { createFortGates, gatesOnRoute } = await import('../renderers/web/js/fort-gates.js');
const { createRouter } = await import('../renderers/web/js/route.js');
const { Heightfield } = await import('../renderers/web/js/terrain.js');
const data = new URL('../data/', import.meta.url);
const read = path => JSON.parse(fs.readFileSync(new URL(path, data)));
const position = ([e, n]) => ({ e, n });
function ground(year, epoch, points) {
  const dir = `terrain/epochs/${epoch}/`;
  const meta = read(dir + 'heightfield.json');
  const buf = fs.readFileSync(new URL(dir + meta.bin, data));
  const field = new Heightfield();
  field.adopt(meta, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  for (const [e, n] of points) assert(field.contains(e, n), year + ' on terrain');
  const x = points.map(p => p[0]), y = points.map(p => p[1]);
  const box = v => Math.max(...v) - Math.min(...v) + 200;
  // Keep the grid around this walk only, as on a phone.
  const heightfield = { loaded: true, originE: Math.floor(Math.min(...x)) - 100, originN: Math.floor(Math.min(...y)) - 100,
    widthM: Math.ceil(box(x)), depthM: Math.ceil(box(y)) };
  const isWater = (e, n) => field.sample(e, n) < -0.10;
  return { heightfield, isWater, surfaceHeight: (e, n) => field.sample(e, n),
    walkHeight: (e, n) => isWater(e, n) ? 10000 : field.sample(e, n) };
}
const records = new Map();
const storage = { getItem: k => records.get(k), setItem: (k, v) => records.set(k, v) };
for (const [year, id] of [['1812', 'a-note-for-the-wharf'], ['1835', 'parcel-at-the-forks'], ['1904', 'two-doors-on-eighteenth']]) {
  const scene = read(`scenes/${year}.json`);
  const registry = new Map();
  const dir = `sidecars/${year}/`;
  for (const f of fs.readdirSync(new URL(dir, data))) {
    if (!f.endsWith('.json') || f === 'index.json') continue;
    const sidecar = read(dir + f);
    registry.set(sidecar.id, { id: sidecar.id, sidecar });
  }
  const footprints = footprintsFrom(registry);
  const gates = year === '1812' ? createFortGates({ registry, footprints, buildings: { matrixOf: () => new THREE.Matrix4() }, problems: [] }).gates : [];
  const decks = decksFrom(registry);
  const streetGrid = year === '1904' ? read('street_grid/1904.json') : null;
  const trek = read(`treks/${year}.json`).treks.find(t => t.id === id);
  const points = [trek.start, ...trek.goals].map(g => g.at);
  const terrain = ground(year, scene.terrain_epoch, points);
  const streets = year === '1835' ? { records: read(dir + 'index.json').streets
    .filter(r => r.opened !== false && (r.track_width_m ?? 6) > 0)
    .map(r => ({ ...r, path: r.path_local_enu_m, drawn: r.drawn_track_local_enu_m })) } : null;
  const router = createRouter({ terrain, footprints, decks, streets, streetGrid, radius: WALK.radius, stepUp: WALK.stepUp,
    passageNeed: WALK.eyeHeight + HEADROOM_MARGIN_M, cell: 1, inflate: 0.1 });
  let metres = 0;
  const poses = [];
  for (const [index, g] of [trek.start, ...trek.goals].entries()) {
    const anchor = scene.anchors.find(a => a.id === g.anchor);
    assert.deepEqual(g.at, [anchor.local_e, anchor.local_n]);
    if (!index) continue;
    const path = planTrekWalk(router, position(points[index - 1]), position(g.at), g);
    assert(path?.points?.length, g.anchor);
    for (let i = 1; i < path.points.length; i++) {
      assert(router.clearSegment(...path.points[i - 1], ...path.points[i]), g.anchor + ' clears buildings and water');
    }
    if (year === '1812' && index === 1) assert.equal(gatesOnRoute(gates, path.points).length, 2);
    if (year === '1835' && index !== 2) {
      const crosses = path.points.some(([e, n], i) => i && Math.abs(n + 175) < 5 && (e - 32) * (path.points[i - 1][0] - 32) <= 0);
      assert(crosses, 'both crossings take the South Branch bridge');
    }
    metres += path.length_m;
    poses.push({ ...position(g.at), bearingDeg: anchor.yaw_deg, seconds: metres / 4.47 });
  }
  assert(metres / 4.47 < trek.par_s, 'actual walking route fits the clock');
  for (const attempt of [1, 2]) {
    let time = 0;
    const run = createTrekRun(trek, { from: position(attempt === 1 ? trek.start.at : trek.goals[0].at), now: () => time });
    if (attempt === 2) {
      assert.equal(run.phase, 'getting-there', 'a nearby restart must still find the actual start');
      assert.equal(run.sense(position(trek.start.at)).type, 'started');
    }
    for (const p of poses) {
      time = p.seconds;
      assert.equal(run.sense({ ...p, flying: true }), null);
      if (run.goal.kind === 'look') assert.equal(run.sense({ ...p, bearingDeg: p.bearingDeg + 180 }), null);
      assert(run.sense(p), 'the scene anchor and its own heading meet the goal');
    }
    assert.equal(run.phase, 'complete');
    assert.deepEqual(run.pack, []);
    recordFinish(storage, trek.id, run.result);
    assert.equal(readRecords(storage)[trek.id].times, attempt);
  }
  if (year === '1835') {
    let here = position(trek.start.at), plans = 0;
    const guide = createGuide({ where: () => here, plan: (from, to) => {
      plans++;
      return planTrekWalk(router, from, to, trek.goals[0]);
    } });
    guide.start(position(trek.goals[0].at));
    const wrongTurn = scene.anchors.find(a => a.id === 'lake_at_canal');
    here = { e: wrongTurn.local_e, n: wrongTurn.local_n };
    for (let i = 0; i < 16; i++) guide.update(0.25);
    assert.equal(plans, 2, 'straying redraws the path');
    assert.equal(guide.view.straight, false);
    assert.deepEqual(guide.points.at(-1), trek.goals[0].at);
  }
  if (year === '1904') {
    const compare = trek.goals.find(g => g.picture);
    assert.equal(HUNT_PHOTOS[compare.picture], 'glessner_house');
    assert(compare.how && compare.kind === 'look');
  }
  console.log(year, trek.title, Math.round(metres), 'm planned, completed and replayed');
}

// A minimal DOM for the quit confirmation, credit and written fallback.
const nodes = new Map();
function element() {
  return { classList: { add() {}, remove() {}, toggle() {} }, dataset: {}, style: { setProperty() {} },
    addEventListener(k, fn) { this[k] = fn; }, setAttribute() {},
    querySelector(s) {
      if (!nodes.has(s)) nodes.set(s, element());
      return nodes.get(s);
    } };
}
let ended = 0;
const banner = mountTrekBanner({ doc: { createElement: element }, onEnd: () => ended++ });
const picture = { title: 'Corner', image: 'https://example.test/corner.jpg', credit: 'Taylor', date: 'c. 1887–1889' };
banner.paint({ picture, how: 'Find the corner.' });
assert.equal(nodes.get('img').src, picture.image);
assert.match(nodes.get('figcaption').textContent, /Taylor.*1887/);
nodes.get('img').onerror();
assert(nodes.get('.tb-picture').hidden && !nodes.get('.tb-how').hidden);
nodes.get('.tb-end').click();
assert(banner.asking && !ended);
nodes.get('.tb-no').click();
assert(!banner.asking && !ended);
nodes.get('.tb-end').click();
nodes.get('.tb-yes').click();
assert.equal(ended, 1);
