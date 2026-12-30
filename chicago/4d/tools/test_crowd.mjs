// SPDX-License-Identifier: GPL-3.0-or-later
// T-3555: the town at a distance (renderers/web/js/crowd.js, traffic-cards.js, and the day's
// `outdoors` reader in human-days.js). Checks, on the real modules:
//  - every distance has a tier, with no gap and no double: a person not built is drawn from
//    beside the visitor out to the far edge (inside the near edge only until handed over), the middle body and the card handed
//    over at one boundary, held across it by the hysteresis; a built figure is a card only
//    past its own drawing range;
//  - the eased weights are complementary (never both whole, never summing past one);
//  - a templated town's span read one at a time (templateSpanAt) is the span its whole day
//    (`entry.day`) gives, for every 1835 townsperson at every half hour, and makes no day;
//  - `outdoors` returns only people out, not built, nearest first, inside the reach asked for;
//  - a shared body merged from a stand-in figure: one point per cell, inner layers folded
//    under outer ones, a walk texture of WALK_FRAMES + 1 frames, and an idle frame at rest;
//  - a team's card kind is its vehicle file (light on a coarse device) and its horse.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const threeURL = process.env.C4D_THREE_MODULE
  ? pathToFileURL(process.env.C4D_THREE_MODULE).href
  : new URL('../renderers/web/vendor/three-0.185.1/three.module.js', import.meta.url).href;
const { register } = await import('node:module');
register('data:text/javascript,' + encodeURIComponent(`
  import { readFile } from 'node:fs/promises';
  export async function resolve(s,c,n) {
    if(s==='three') return {url:${JSON.stringify(threeURL)},shortCircuit:true};
    if(s.startsWith('three/addons/')) return {url:${JSON.stringify(new URL('./addons/', threeURL).href)}+s.slice(13),shortCircuit:true};
    return n(s,c);
  }
  export async function load(u,c,n) {
    if(u.startsWith('file:')&&u.endsWith('.js'))
      return {format:'module',source:await readFile(new URL(u),'utf8'),shortCircuit:true};
    return n(u,c);
  }
`), import.meta.url);

const THREE = await import(threeURL);
const crowd = await import(new URL('../renderers/web/js/crowd.js', import.meta.url).href);
const days = await import(new URL('../renderers/web/js/human-days.js', import.meta.url).href);
const traffic = await import(new URL('../renderers/web/js/traffic-cards.js', import.meta.url).href);
const { MID, FAR, HYST_M, tierTargets, tierWeights, buildCrowdBody, WALK_FRAMES, MERGE_M } = crowd;
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

// T-4337: real storefront layout and path integration, with only the skins and
// speech gestures stubbed. Eastbound on the south sidewalk, facing the windows.
{
  const { streetLife } = await import('../renderers/web/js/street-life.js');
  const { shopWindows } = await import('../renderers/web/js/city-fronts.js');
  const { postGrid, windowFinder } = await import('../renderers/web/js/town-crowd-1871.js');
  const { HumanActor } = await import('../renderers/web/js/humans.js');
  const windows = shopWindows([{ r: { id: 'shop', t: { shop: true, front_bays: 3 } },
    bays: 3, bw: 3, centre: [3, -2], out: [0, 1] }]);
  const street = windowFinder(windows);
  const at = { heading: 90, e: 0, n: 0 };
  ok(street(at)?.e === 0 && !street({ ...at, e: 3 }), 'window present, centre door clear');
  ok(!street({ ...at, n: -4 }) && !street({ ...at, heading: 270 }) && !street({ ...at, n: 3 }),
    'no stopping inside a building, on a different walk or out in the road');
  ok(!windowFinder(windows, postGrid([{ ...at, r: 0.45 }]))(at), 'a packing case keeps the passage clear');

  function fixture() {
    const held = new Map(), scene = streetLife(held, a => a.engaged);
    function add(e, phase = 0.15, lookup = street) {
      const actor = { ...at, e, root: new THREE.Group(), distance: 6, body: { clips: new Map() }, state: 'walking',
        path: { pts: [{ e, n: 0, y: null }, { e: 30, n: 0, y: null }], leg: 0, t: 0, speed: 1.4 },
        place() {}, setState(state) { this.state = state; },
        life: { nod() { actor.nods++; }, attend(p) { actor.focus = p; } }, nods: 0,
        actions: { setTalk(on) { actor.talking = on; } } };
      const w = { actor, since: 3, source: { sightAt: lookup, phase, kind: 'errand' },
        route: [[-10,-3], [-10,-2], [-10,0], [30,0], [30,-2], [30,-3]] };
      held.set(actor, w);
      return w;
    }
    function tick(count) {
      for (let i = 0; i < count; i++) {
        scene.update(0.05);
        for (const a of held.keys()) HumanActor.prototype.followPath.call(a, 0.05);
      }
    }
    return { add, tick, scene };
  }
  {
    const { add, tick } = fixture();
    const sight = () => ({ e: 0, n: -30, height: 25 });
    const [visitor, passing, edge] = [0, 2, -8].map(e => {
      const w = add(e, 0.7, sight);
      w.source.kind = 'stroll';
      w.source.interest = 0.2;
      w.route = [[-10, 0], [30, 0]];
      return w;
    });
    tick(32);
    ok(visitor.actor.state === 'standing' && visitor.actor.focus?.y === 25, 'looks up from a two-point promenade');
    ok(!passing.pause && !visitor.pause.other && !edge.pause, 'no chats across lanes or stops in the fade');
    tick(120);
    ok(!visitor.pause && visitor.actor.state === 'walking' && visitor.actor.e > 1, 'walks on after sightseeing');
  }
  {
    const { add, tick, scene } = fixture();
    const shopper = add(-0.4), a = shopper.actor, path = a.path;
    tick(5);
    ok(path.speed > 0 && path.speed < 1.4, 'slows down before stopping');
    tick(22);
    const progress = path.t;
    scene.update(0);
    tick(15);
    ok(a.state === 'standing' && path.t === progress && a.focus?.x === 0 && Math.abs(a.heading - 180) < 8,
      'turns to face the glass, holding the same point on the path');
    tick(70);
    ok(a.path === path && path.speed === 1.4 && path.t > progress && a.heading === 90 && !a.focus,
      'resumes the same leg at the original pace');
  }
  {
    const { add, tick } = fixture();
    const a = add(-1).actor, b = add(0.45).actor, passing = add(-1.9);
    tick(42);
    ok(!passing.pause && passing.actor.e > 0, 'a third person keeps walking past the pair');
    ok(a.heading === 90 && b.heading === 270 && b.talking && !a.talking, 'two walkers turn to face each other');
    tick(40);
    ok(a.talking && !b.talking && a.nods === 1, 'listener nods then answers');
    tick(65);
    ok(b.nods === 1 && !a.talking && !b.talking && a.e > 1 && b.e > 2, 'both depart after the reply');
  }
  for (const interrupt of ['visitor', 'handoff', 'fire']) {
    const { add, tick, scene } = fixture();
    const a = add(-1), b = add(0.45);
    tick(40);
    if (interrupt === 'visitor') a.actor.engaged = true;
    if (interrupt === 'handoff') scene.release(a);
    if (interrupt === 'fire') a.source.ending = true;
    tick(1);
    ok(!a.pause && !b.pause && !b.actor.talking && b.actor.state === 'walking', interrupt + ' releases both people');
  }
  {
    const { add, tick } = fixture();
    const passer = add(-1, 0.8), other = add(0.5, 0.1, null);
    tick(10);
    ok(passer.actor.focus && !passer.pause && !other.pause && !other.actor.focus,
      'a passing glance without stopping, other sources keep walking');
  }
}

// Feed measured frame windows independently of the speed of the test runner.
const budget = { triangles: 5615000, drawCalls: 7800 };
function windowOf(target, { dt = 0.02, native = true, ultra = false, triangles = 4000000, calls = 3000 } = {}) {
  for (let i = 0; i < Math.round(1 / dt); i++) target(dt, triangles, calls, budget, native, ultra);
}
{
  const h = crowd.crowdHeadroom();
  windowOf(h.observe);
  ok(h.level === 0, 'one good second cannot raise detail');
  windowOf(h.observe);
  ok(h.level === 1, 'two good seconds earn one step');
  for (let i = 0; i < 10; i++) windowOf(h.observe);
  ok(h.level === 2, 'Full tops out at two steps');
  for (let i = 0; i < 6; i++) windowOf(h.observe, { ultra: true });
  ok(h.level === 4, 'Ultra earns two more steps on a fast machine');
  h.observe(10, 0, 0, budget, false, false);
  ok(h.level === 4, 'a sleeping tab is not a slow machine');
  for (const options of [{ dt: 0.05 }, { native: false }, { triangles: 5500000 }, { calls: 7700 }]) {
    const was = h.level;
    windowOf(h.observe, { ...options, ultra: true });
    ok(h.level === was - 1, 'slow frames, reduced resolution and either budget can shed detail');
  }
  for (let i = 0; i < 3; i++) windowOf(h.observe, { triangles: budget.triangles - 100000 });
  ok(h.level === 0, 'leave a reserve for a shadow pass');
}

// ── tiers: no gap, no double, held across each boundary ────────────────────────────────────
for (const tier of ['full', 'balanced', 'light']) {
  const [m0, m1] = MID[tier], f1 = FAR[tier];
  ok(m0 < m1 && m1 < f1, `${tier}: near < middle's far edge < far edge`);
  let was = { v: 0, t: 0 };
  for (let d = 0; d <= f1 + 20; d += 0.25) {
    const g = tierTargets(d, tier, { was: null });
    // Nobody dissolves for the visitor coming up to them (T-3555, owner 2026-11-17): inside the
    // near edge they are drawn until handed over to a whole figure.
    if (d < f1) ok(g.v === 1, `${tier}: someone at ${d} m is drawn`);
    else ok(g.v === 0, `${tier}: nobody drawn past the far edge (${d} m)`);
    if (g.v) ok(g.t === (d > m1 + HYST_M ? 1 : 0), `${tier}: at ${d} m, coming from nowhere, ${d > m1 + HYST_M ? 'a card' : 'the middle body'}`);
    was = tierTargets(d, tier, { was });
  }
  // Held: a card stays a card until HYST_M inside the boundary, and a body a body until past it.
  ok(tierTargets(m1 - HYST_M + 0.5, tier, { was: { v: 1, t: 1 } }).t === 1, `${tier}: a card is held just inside the boundary`);
  ok(tierTargets(m1 + HYST_M - 0.5, tier, { was: { v: 1, t: 0 } }).t === 0, `${tier}: a body is held just past the boundary`);
  ok(tierTargets(m0 - HYST_M - 0.5, tier, { was: { v: 1, t: 0 } }).v === 1, `${tier}: someone drawn is still drawn inside the near edge`);
  ok(tierTargets(0.5, tier, { was: { v: 1, t: 0 } }).v === 1 && tierTargets(0.5, tier, { was: { v: 1, t: 0 } }).t === 0, `${tier}: someone close by is the middle body, not nothing`);
  // Built figures: only a card, and only past their own range.
  // T-3553 (owner, 2026-11-23, on a jaunt: people "looked terrible relatively close up"): one a
  // jaunt holds out of the scene is never the coarse middle body up close; still drawn far off.
  ok(tierTargets(6, tier, { was: { v: 1, t: 0 }, held: true }).v === 0, `${tier}: a held person up close is not drawn here`);
  ok(tierTargets(m0 - HYST_M + 0.5, tier, { was: { v: 1, t: 0 }, held: true }).v === 1, `${tier}: a held person drawn is held just inside the near edge`);
  ok(tierTargets(m0 + 5, tier, { was: null, held: true }).v === 1, `${tier}: a held person past the near edge is drawn`);
  ok(tierTargets(100, tier, { built: true, drawM: 140 }).v === 0, `${tier}: a built figure in its range is humans.js's`);
  const b = tierTargets(150, tier, { built: true, drawM: 140 });
  ok(b.v === 1 && b.t === 1, `${tier}: a built figure past its range is a card`);
}
// T-3553 (owner, 2026-11-23, flying: a maid "appears and disappears on her route"): a built
// figure counts as drawn only once its body is made; one drawn stays drawn a little past its
// range (humans.js DRAW_HYST_M), so a walker along the edge is not drawn and let go each frame.
ok(crowd.figureDrawn({ inRange: true, body: {} }) && !crowd.figureDrawn({ inRange: true, body: null })
  && !crowd.figureDrawn({ inRange: false, body: {} }), 'a built figure is drawn only in range with its body made');
{
  const humansMod = await import(new URL('../renderers/web/js/humans.js', import.meta.url).href);
  const { chooseHumanLod, DRAW_M, DRAW_HYST_M } = humansMod;
  ok(chooseHumanLod(DRAW_M + 1, 'full', -1) === -1, 'not drawn: one just past the range is not taken in');
  ok(chooseHumanLod(DRAW_M + DRAW_HYST_M - 0.5, 'full', 3) >= 0, 'drawn: one just past the range is kept');
  ok(chooseHumanLod(DRAW_M + DRAW_HYST_M + 0.5, 'full', 3) === -1, 'drawn: one past the margin is let go');
}
for (let v = 0; v <= 1; v += 0.125) for (let t = 0; t <= 1; t += 0.125) {
  const w = tierWeights(v, t);
  ok(w.mid >= 0 && w.far >= 0 && w.mid + w.far <= v + 1e-9, `weights at v ${v} t ${t} never sum past v`);
}

// ── the day, read one span at a time ───────────────────────────────────────────────────────
const inside = JSON.parse(fs.readFileSync(new URL('../data/humans/inside_1835.json', import.meta.url), 'utf8'));
const routines = inside.routines;
const sample = inside.people.filter((x, i) => x.routine && i % 7 === 0);
ok(sample.length > 300, `a sample of 1835's templated townspeople (${sample.length})`);
const raw = new Set(sample.map((x) => Object.prototype.hasOwnProperty.call(x, 'day')));
ok(!raw.has(true), 'the file holds no day (they are templates)');
const dates = ['1835-07-01', '1835-01-15', '1835-10-01'];
let compared = 0;
// The whole-day path, on copies, so the originals keep no day.
const copies = JSON.parse(JSON.stringify({ routines, people: sample }));
days.expandInside(copies);
for (const [i, x] of sample.entries()) {
  for (const date of dates) for (let h = 0; h < 24; h += 0.5) {
    const one = days.templateSpanAt(routines[x.routine], x, date, h);
    const whole = days.spanAt(days.dayOn(copies.people[i], date, x.person), h);
    assert.deepEqual(one, whole, `${x.person} ${date} ${h}h: one span read alone is its day's`);
    compared++;
  }
}
checks++;
ok(compared === sample.length * dates.length * 48, `compared ${compared} spans`);
ok(sample.every((x) => !Object.prototype.hasOwnProperty.call(x, 'day')), 'reading one span made no day on the entry');

// `outdoors`: out, not built, nearest first, in reach.
{
  const town = JSON.parse(JSON.stringify({ routines, people: inside.people.slice(0, 600) }));
  const humansStub = { shown: true, actors: [], crowdKept: null, keeps: () => true, isHeld: () => false };
  const layer = days.createHumanDays({ humans: humansStub, hour: () => 12.5, date: () => '1835-07-01', inside: town, doors: { structures: [] } });
  const v = { e: 500, n: -190 };
  const out = layer.outdoors(v, 300, 5000);
  ok(out.length > 0, `someone of the town is out at half past noon (${out.length})`);
  ok(out.every((o, i) => i === 0 || o.d >= out[i - 1].d), 'nearest first');
  ok(out.every((o) => o.d <= 300 && o.asset_id && Number.isFinite(o.at.e)), 'each within reach, with a dress and a place');
  for (const o of out.slice(0, 40)) {
    const x = town.people.find((p) => p.person === o.person);
    const s = days.templateSpanAt(routines[x.routine], x, '1835-07-01', 12.5);
    ok(s && !s.indoors && !s.away, `${o.person} is out by their own day`);
  }
  ok(layer.outdoors(v, 300, 5).length === 5, 'a limit keeps the nearest only');
  // T-3553 (owner, 2026-11-30, 1729 Prairie: Henry Windish, the Pullmans' coachman, drawn in
  // shards by the steps for as long as one stood there): one handed to a vehicle (on its box) is
  // not listed at their day's place, where the hand-over could never build them.
  {
    const driver = out[0].person;
    const boxed = days.createHumanDays({ humans: { ...humansStub, transferred: (id) => id === driver }, hour: () => 12.5,
      date: () => '1835-07-01', inside: town, doors: { structures: [] }, spawn: () => { throw new Error('humans: already stands in this scene'); } });
    const listed = boxed.outdoors(v, 300, 5000);
    ok(!listed.some((o) => o.person === driver) && listed.length === out.length - 1, 'a driver on his box is not also out at his day\'s place');
    ok(boxed.materialize(driver, out[0].at) === null, 'and is never asked to be built there');
    boxed.dispose?.();
  }

  // The hand-over (owner, 2026-11-17: far people "dissolve like ghosts and i cant get to them"):
  // someone the crowd draws is built where it draws them, leaves the crowd's list, at most
  // `crowdNear` at once, and goes back to the crowd once the visitor has left them far behind.
  const made = [];
  const stubActor = (entry, door) => {
    const a = { id: `hi_inside_${entry.person}`, personId: entry.person, e: door.leaf.local_e, n: door.leaf.local_n,
      heading: door.outward_deg, indoors: false, instance: { scene: '1835', appearance: { asset_id: entry.asset_id } },
      setIndoors(f) { this.indoors = !!f; }, place() {}, setState() {}, stopPath() {}, turnTo() {}, actions: {},
      dispose() { this.disposed = true; } };
    made.push(a); return a;
  };
  let at = { ...v };
  const handLayer = days.createHumanDays({ humans: { ...humansStub, shown: true }, hour: () => 12.5, date: () => '1835-07-01',
    inside: JSON.parse(JSON.stringify(town)), doors: { structures: [] }, spawn: stubActor, crowdNear: 3, visitor: () => at });
  const near = handLayer.outdoors(v, 300, 50);
  const first = near[0];
  const actor = handLayer.materialize(first.person, { e: first.at.e + 0.4, n: first.at.n, heading_deg: 77 });
  ok(!!actor && !actor.indoors, 'a far person handed over is built, out of doors');
  ok(actor && Math.abs(actor.e - (first.at.e + 0.4)) < 1e-9 && Math.abs(actor.n - first.at.n) < 1e-9, 'built where the crowd drew them');
  ok(!handLayer.outdoors(v, 300, 5000).some((o) => o.person === first.person), 'once built, the crowd no longer lists them');
  ok(handLayer.materialize(first.person, first.at) === null, 'nobody is built twice');
  for (const o of near.slice(1, 3)) handLayer.materialize(o.person, o.at);
  ok(made.length === 3, `three built (${made.length})`);
  ok(handLayer.materialize(near[3].person, near[3].at) === null, 'past crowdNear, none of the three far enough off to let go: nobody more');
  at = { e: v.e + 2000, n: v.n };
  const back = handLayer.handedBack;
  handLayer.update(0.1);
  ok(handLayer.handedBack > back, `left far behind, they go back to the crowd (${handLayer.handedBack - back})`);
  ok(handLayer.outdoors(v, 300, 5000).some((o) => o.person === first.person), 'and the crowd lists them again');
  // T-3553: drawn on from where the figure stood, and the figure kept one frame more, so for no
  // frame is nobody there.
  const lastSpot = handLayer.lastOut(first.person);
  ok(lastSpot && Math.abs(lastSpot.e - (first.at.e + 0.4)) < 1e-9, `let go, their last spot is the crowd's to draw them on from (${JSON.stringify(lastSpot)})`);
  ok(!made[0].disposed, 'the figure let go stands one frame more');
  handLayer.update(0.1);
  ok(made[0].disposed, 'and is taken away on the next');
  handLayer.dispose?.();
  humansStub.shown = false;
  ok(layer.outdoors(v, 300).length === 0, 'Show › People hidden: nobody is read');
}

// ── a shared body, merged ──────────────────────────────────────────────────────────────────
{
  // A stand-in figure: a body (skin) and a coat over it 1 cm out, one bone, a walk that sways.
  const bone = new THREE.Bone(); bone.name = 'root';
  const mk = (name, mat, r, color) => {
    const g = new THREE.CylinderGeometry(r, r, 1.6, 24, 16).translate(0, 0.8, 0);
    const n = g.attributes.position.count;
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
    const w = new Float32Array(n * 4); for (let i = 0; i < n; i++) w[i * 4] = 1;
    g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
    const m = new THREE.MeshStandardMaterial({ color }); m.name = mat;
    const mesh = new THREE.SkinnedMesh(g, m); mesh.name = name;
    return mesh;
  };
  const body = mk('fig_body_lod3', 'skin', 0.2, 0xd0a080);
  const coat = mk('fig_coat_lod3', 'garment_outer__coat', 0.21, 0x202840);
  const scene = new THREE.Group();
  scene.add(bone, body, coat);
  const skeleton = new THREE.Skeleton([bone]);
  body.bind(skeleton); coat.bind(skeleton);
  const walk = new THREE.AnimationClip('walk', 1, [new THREE.VectorKeyframeTrack('root.position', [0, 0.5, 1], [0, 0, 0, 0.1, 0, 0, 0, 0, 0])]);
  const idle = new THREE.AnimationClip('idle', 1, [new THREE.VectorKeyframeTrack('root.position', [0, 1], [0, 0, 0, 0, 0, 0])]);
  const made = buildCrowdBody({ scene, animations: [walk, idle] }, { cell: 0.07 });
  ok(made && made.reps > 0 && made.triangles > 0, `a body is made (${made?.reps} points, ${made?.triangles} triangles)`);
  const all = body.geometry.attributes.position.count + coat.geometry.attributes.position.count;
  ok(made.reps < all / 3, `clustered: ${made.reps} of ${all} points`);
  // aRegion is region + 4 x (slot + 1) (T-3553); the region is its remainder.
  const region = [...made.geometry.attributes.aRegion.array].map((x) => x % 4);
  const skinShare = region.filter((r) => r === 1).length / region.length;
  ok(skinShare < 0.15, `the body under the coat is folded into it (skin points ${(skinShare * 100).toFixed(1)}%, MERGE_M ${MERGE_M} m)`);
  ok(made.vat.image.width * made.vat.image.height >= made.reps * (WALK_FRAMES + 1), 'the walk texture holds every frame');
  const half = (i) => THREE.DataUtils.fromHalfFloat(made.vat.image.data[i]);
  // Frame 4 of 8 is the walk's half: swayed 0.1 m in x from its idle place.
  const p0 = made.geometry.attributes.position.array;
  const dx = half((4 * made.reps + 0) * 4) - p0[0];
  ok(Math.abs(dx - 0.1) < 0.01, `the walk's middle frame is swayed by the clip (${dx.toFixed(3)} m)`);
  ok(Math.abs(made.height - 1.6) < 0.05, `its height is the figure's (${made.height.toFixed(2)} m)`);

  // T-3553 (owner 2026-11-19: dresses black far off, coloured up close): the body's cloth is its
  // slots, and a person's own dress record reaches them as the whole figure's dressCloth does.
  const { dressSlots, CROWD_SLOTS, CARD_SLOTS } = crowd;
  ok(made.slots.length === 1 && made.slots[0].material === 'garment_outer__coat', 'the coat is the body\'s one cloth slot');
  ok(made.slots[0].under === '#skin', `what lies under the coat is skin (${made.slots[0].under})`);
  const slotAttr = made.slotOf, maskAttr = made.geometry.attributes.aMask.array;
  ok(!made.geometry.attributes.aSlot, 'no attribute of its own for the slot: a phone has 16 (T-3553)');
  ok([...made.geometry.attributes.aRegion.array].every((x, r) => Math.floor(x / 4) - 1 === slotAttr[r]),
    'aRegion carries region + 4 x (slot + 1)');
  for (let r = 0; r < made.reps; r++) {
    const cloth = region[r] === 0;
    if (cloth !== (slotAttr[r] === 0)) { ok(false, `point ${r}: cloth ${cloth}, slot ${slotAttr[r]}`); break; }
    if ((maskAttr[r * 4] === 1) !== cloth) { ok(false, `point ${r}: the card mask follows its slot`); break; }
  }
  ok(CARD_SLOTS <= 4 && CROWD_SLOTS >= CARD_SLOTS, 'the card carries at most one RGBA mask of slots');
  const white = [0.74, 0.73, 0.69];
  const rec = { colours: { garment_outer__coat: white }, hide: [],
    seasons: { winter: { colours: { garment_outer__coat: [0.07, 0.045, 0.1] } } } };
  const summer = dressSlots(made, rec, { season: 'summer' });
  ok(summer && summer.length === CROWD_SLOTS * 4 && summer[3] === 1 && Math.abs(summer[0] - white[0]) < 1e-6, 'their own colour, not the body\'s black coat');
  const winter = dressSlots(made, rec, { season: 'winter' });
  ok(winter && Math.abs(winter[0] - 0.07) < 1e-6, 'and the season\'s, as the figure dresses for it');
  ok(dressSlots(made, null) === null && dressSlots(made, { colours: { other_material: white } }) === null, 'nothing of theirs: the body\'s own colours');
  const ground = dressSlots(made, { finery: { garment_outer__coat: { ground: [0.3, 0.2, 0.1] } } });
  ok(ground && Math.abs(ground[0] - 0.3) < 1e-6, 'a finery ground colours its garment where the record gives no colour');
  const checked = dressSlots(made, { colours: { garment_outer__coat: [0.62, 0.6, 0.55] }, finery: { garment_outer__coat: { pattern: { kind: 'check', rgb: [0.2, 0.12, 0.06], contrast: 0.9 } } } });
  ok(checked && Math.abs(checked[0] - (0.62 + (0.2 - 0.62) * 0.45)) < 1e-6, 'a checked cloth is its mean from afar, as fabric.js fades it');
  const tint = [0.5, 0.5, 0.5];
  const off = dressSlots(made, { colours: { garment_outer__coat: white }, hide: ['coat'] }, { skin: tint });
  ok(off && Math.abs(off[0] - made.skinBase[0] * 0.5) < 1e-6, 'a coat not worn today is drawn as what it covers (skin, by complexion)');
  const hatted = { ...made, slots: [{ material: 'headwear__lady_hat_black', meshes: ['x_headwear_lady_hat_lod3'], base: [0.01, 0.01, 0.01], under: '#hair' }] };
  const hat = dressSlots(hatted, { hide: ['headwear_lady_hat'], hat: { kind: 'picture', rgb: [0.62, 0.58, 0.48] } });
  ok(hat && Math.abs(hat[0] - 0.62) < 1e-6, 'a body\'s hat put by for their own is drawn in their hat\'s colour');
  const bare = dressSlots(hatted, { hide: ['headwear_lady_hat'] }, { hair: [0.1, 0.05, 0.02] });
  ok(bare && Math.abs(bare[0] - 0.1) < 1e-6, 'and with no hat of their own, as their hair');

  // A delayed dress, a full middle tier and a turn in a crowd large enough for
  // half-rate cards. Exercise real instance counts with a no-op atlas renderer.
  const renderer = { getRenderTarget: () => null, getClearColor: (c) => c, getClearAlpha: () => 0,
    setRenderTarget() {}, setClearColor() {}, render() {} };
  let deliver;
  const pending = new Promise((resolve) => { deliver = resolve; });
  const assets = { acquire: () => pending, release() {} };
  const spots = Array.from({ length: 620 }, (_, i) => {
    const at = { e: (i % 20) - 10, n: (i < 180 ? 50 : i < 360 ? -42 : 180) + Math.floor((i % 180) / 20), heading_deg: 0 };
    return { person: String(i), asset_id: 'coat', at, d: Math.hypot(at.e, at.n) };
  });
  const layer = crowd.createCrowd({ renderer, humans: { actors: [], assets }, days: { outdoors: () => spots }, tier: 'full' });
  const camera = new THREE.PerspectiveCamera(60, 1.6);
  const step = () => layer.update(0.05, camera);
  const samples = () => layer.sample(spots.length);
  for (let i = 0; i < 18; i++) step();
  ok(!layer.census().mid && !layer.census().far, 'nothing drawn while waiting for the source model');
  deliver({ scene, animations: [walk, idle] });
  await new Promise((resolve) => setImmediate(resolve));
  step();
  ok(layer.census().mid && layer.census().far && samples().every(p => p.wm + p.wf > 0 && p.wm + p.wf < 0.2),
    'both representations begin their fade on the first drawable frame even after a long load');
  for (let i = 0; i < 18; i++) step();
  ok(samples().filter(p => p.n > 0 && p.n < 60 && p.wm === 1).length === 180, 'Full keeps a crowded street ahead in 3D even with a closer crowd behind');
  camera.rotation.y = Math.PI;
  let blended = false;
  for (let i = 0; i < 48; i++) {
    step();
    const ps = samples(), c = layer.census();
    blended ||= ps.some(p => p.wm > 0 && p.wf > 0);
    if (i === 2) ok(ps.filter(p => p.n < 0 && p.wm > 0).length === 180,
      'the turn starts bringing the whole street into 3D within 150 ms');
    ok(ps.length === spots.length && ps.every(p => Math.abs(p.wm + p.wf - 1) < 0.02), 'a turn keeps everyone whole');
    ok(ps.filter(p => p.wm > 0).length <= 224 && c.mid === ps.filter(p => p.n < 0 && p.wm > 0).length && c.far <= 1400, 'bodies and cards stay within budget throughout the hand-off');
  }
  ok(blended && samples().filter(p => p.n < 0 && p.wm === 1).length === 180, 'the new view takes over smoothly');
  ok(crowd.CAPS.full.total === 1560 && crowd.CAPS.light.mid === 60 && crowd.CLUSTER_M.light === 0.1,
    'Full has the same population and Light keeps its original geometry budget');
  const meshes = layer.group.children.filter(o => o.name === 'crowd_mid');
  for (let i = 0; i < 8; i++) { windowOf(layer.observeFrame, { ultra: true }); step(); }
  for (let i = 0; i < 22; i++) step();
  ok(layer.census().detailStep === 4 && samples().filter(p => p.wm === 1).length === 336,
    'Ultra keeps 128 more people in 3D, ready for the next turn');
  for (let i = 0; i < 4; i++) { windowOf(layer.observeFrame, { dt: 0.05 }); step(); }
  for (let i = 0; i < 28; i++) {
    step();
    ok(samples().every(p => Math.abs(p.wm + p.wf - 1) < 0.02), 'dropping back to Full does not drop people');
  }
  ok(layer.census().detailStep === 0 && samples().filter(p => p.wm === 1).length === 208
    && meshes.length && meshes.every(m => m.parent === layer.group), 'same warm meshes throughout');
  for (const tier of ['balanced', 'light']) {
    layer.setTier(tier); step();
    for (let i = 0; i < 4; i++) windowOf(layer.observeFrame, { ultra: true });
    ok(layer.census().detailStep === 0, tier + ' never requests extra slots');
  }
  layer.dispose();

  // Use the same coat on the second atlas row. A render target allocates
  // its mip chain on first bind and regenerates it after a flagged draw.
  for (const tier of ['full', 'light']) {
    const outer = {}, draws = [], targets = new Set(), problems = [];
    const clear = new THREE.Color(0x123456);
    let target = outer, face = 2, mip = 1, alpha = 0.75, released = 0;
    const recorder = {
      autoClear: false, getRenderTarget: () => target, getActiveCubeFace: () => face,
      getActiveMipmapLevel: () => mip, getClearColor: c => c.copy(clear), getClearAlpha: () => alpha,
      setClearColor(c, a) { clear.set(c); alpha = a; },
      setRenderTarget(t, f = 0, m = 0) {
        target = t; face = f; mip = m;
        if (t === outer || targets.has(t)) return;
        targets.add(t);
        ok(t.texture.generateMipmaps, 'each atlas allocates with its mip chain');
        t.addEventListener('dispose', () => { released++; });
      },
      render(s) {
        const { texture, viewport, scissor, scissorTest } = target;
        const { uFrame, uMaskPass } = s.children[0].material.userData;
        ok(scissorTest && scissor.equals(viewport), 'only this atlas cell is cleared');
        draws.push([texture.name, uMaskPass.value, uFrame.value, ...viewport.toArray(), texture.generateMipmaps]);
        if (!problems.length && draws.length === 4) throw Error('interrupted mask draw');
      },
    };
    const far = crowd.createCrowd({ renderer: recorder, humans: { actors: [], assets }, tier,
      assetIds: ['reserved', 'coat'], days: { outdoors: () => [spots[360]] }, problems });
    const update = () => far.update(0.05, new THREE.PerspectiveCamera(60, 1.6));
    const restored = () => target === outer && face === 2 && mip === 1 && !recorder.autoClear
      && clear.getHex() === 0x123456 && alpha === 0.75 && targets.size === 2
      && [...targets].every(t => t.texture.generateMipmaps && !t.scissorTest
        && t.viewport.equals(new THREE.Vector4(0, 0, t.width, t.height)) && t.scissor.equals(t.viewport));
    update();
    await new Promise(resolve => setImmediate(resolve));
    update();
    ok(restored() && problems[0]?.includes('interrupted mask draw') && !far.stats.baked && !far.stats.far,
      'failed mask pass restores both targets and keeps a partial row off screen');
    draws.length = 0;
    update();
    // T-4319: Full's row is the idle and eight phases of the walk; Light's the three it always had.
    const lay = crowd.cardLayout(tier), cells = lay.poses * 8;
    ok(tier === 'full' ? lay.frames.join() === [WALK_FRAMES, 0, 1, 2, 3, 4, 5, 6, 7].join() : lay.frames.join() === [WALK_FRAMES, 1, 1 + WALK_FRAMES / 2].join(),
      `${tier} bakes ${lay.frames.join(', ')}`);
    const expected = [];
    // T-4319 (round 6): and Full's seated picture after them, from the body's seated frame; this test
    // body has no legs to sit (no contract skeleton), so its seated picture is its idle.
    for (const frame of lay.seat ? [...lay.frames, WALK_FRAMES] : lay.frames) {
      for (let k = 0; k < 8; k++) {
        const col = expected.length / 2;
        for (const mask of [0, 1]) {
          const [w, h] = crowd.CARD_CELL[tier].map(v => v >> mask);
          expected.push([mask ? 'crowd_atlas_mask' : 'crowd_atlas', mask, frame, col * w, h, w, h, col === cells - 1]);
        }
      }
    }
    assert.deepEqual(draws, expected, `${tier} draws all ${cells * 2} cells, finishing one mip chain per atlas`);
    ok(restored() && far.stats.baked === 1 && far.stats.far === 1, 'the retried row is ready for a distant card');
    update();
    ok(draws.length === cells * 2, 'a complete row is reused without regenerating any mip levels');
    far.dispose();
    ok(released === 2, 'both atlas targets are disposed exactly once');
  }
}

// ── teams ──────────────────────────────────────────────────────────────────────────────────
{
  const row = { vehicle_file: 'a/near.glb', vehicle_file_light: 'a/mid.glb', horse_model: 'h' };
  ok(traffic.teamKind(row) === 'a/mid.glb|h', 'a team kind is its lighter vehicle and its horse');
  ok(traffic.teamKind({ vehicle_file: 'a/near.glb', horse_model: 'h' }) === 'a/near.glb|h', 'or its only vehicle');
  ok(traffic.teamKind({}) === null, 'no vehicle, no kind');
  // Kevin, 2026-12-11: a far team's card comes in by distance, not whole at the reach's edge
  for (const tier of ['full', 'balanced', 'light']) {
    ok(traffic.farFade(0, tier) === 1 && traffic.farFade(traffic.FAR_M[tier] + 1, tier) === 0, `${tier}: a card is whole near and gone past FAR_M`);
    let worst = 0; for (let d = 0; d < 900; d += 1) worst = Math.max(worst, Math.abs(traffic.farFade(d + 1, tier) - traffic.farFade(d, tier)));
    ok(worst < 1 / 60, `${tier}: and comes in gradually (${worst.toFixed(4)} a metre at most)`);
  }
  // Out of reach: town transport's own list where it gives one; else its loaded teams beyond reach.
  const given = [{ id: 'x', e: 1, n: 2, heading_deg: 0, moving: true }];
  const both = traffic.distantTeams({ distant: () => given, actors: [{ id: 'x', disposed: false, visible: false, mode: 'route', pose: { e: 0, n: 0 } },
    { id: 'y', disposed: false, visible: false, mode: 'route', state: 'moving', heading_deg: 0, pose: { e: 5, n: 5 } }] }, null);
  ok(both.map((t) => t.id).join() === 'x,y' && both[0] === given[0], "distant()'s unbuilt teams, and the built ones out of reach it does not list, once each");
  const actor = (id, o = {}) => ({ id, disposed: false, visible: false, mode: 'route', state: 'moving', heading_deg: 90, pose: { e: 10, n: -20 }, ...o });
  const teams = traffic.distantTeams({ actors: [actor('far'), actor('drawn', { visible: true }), actor('driven', { mode: 'reins' }),
    actor('gone', { disposed: true }), actor('night'), actor('waiting', { state: 'stopped' })] }, null,
    { hour: 23, rows: new Map([['night', { hours: [6, 19] }]]) });
  ok(teams.map((t) => t.id).join() === 'far,waiting', `only teams on their round out of reach and in their hours (${teams.map((t) => t.id)})`);
  ok(teams[0].e === 10 && teams[0].n === -20 && teams[0].heading_deg === 90 && teams[0].moving && !teams[1].moving, 'each at its vehicle root, heading, moving or not');
  const loops = JSON.parse(fs.readFileSync(new URL('../data/transport/driven/loops.json', import.meta.url), 'utf8'));
  for (const r of loops.rows) {
    ok(!!traffic.teamKind(r), `${r.id} has a card kind`);
    ok(!r.horse_model || loops.horse_models[r.horse_model]?.file, `${r.id}'s horse has a file to bake from`);
  }
}

// The first draw, even before pictures arrive, must stay off the town
// target and release both temporary resources. Keep the program itself.
for (const fail of [false, true]) {
  const outer = {};
  let target = outer, face = 2, level = 1, draws = 0, disposed = 0, material;
  const renderer = {
    isWebGLRenderer: true,
    getRenderTarget: () => target, getActiveCubeFace: () => face, getActiveMipmapLevel: () => level,
    setRenderTarget(t, f = 0, m = 0) { target = t; face = f; level = m; },
    render(scene) {
      draws++;
      material = scene.children[0].material;
      const texture = material.uniforms.map.value;
      target.addEventListener('dispose', () => disposed++);
      texture.addEventListener('dispose', () => disposed++);
      if (fail) throw new Error('warm-up unavailable');
    },
  };
  for (let i = 0; i < 2; i++) {
    const layer = crowd.createCrowd({ renderer, humans: { actors: [], shown: true } });
    ok(target === outer && face === 2 && level === 1, 'sampler restores render target, face and mip');
    ok(draws === 1 && disposed === 2 && material.uniforms.map.value === null,
      'sampler warms once per renderer and drops the temporary texel even after failure');
    layer.dispose();
  }
}

// ── a material warming is never disposed under it (T-3643's compileAsync) ─────────────────
{
  // A renderer that warms the way three r185 does: compile, then poll each material's program
  // on a timer, reading it from the material's properties; a disposed material has none, and
  // the poll throws outside any promise. Thrown errors are caught by the timer stub here.
  const props = new Map();
  let thrown = null, target = 'screen';
  const renderer = {
    getRenderTarget: () => target,
    setRenderTarget: (t) => { target = t; },
    compileAsync(object, camera, scene) {
      const mats = new Set();
      object.traverse((o) => { for (const m of [o.material].flat()) if (m) { mats.add(m); props.set(m, { currentProgram: { polls: 0, isReady() { return ++this.polls > 2; } } }); } });
      return new Promise((resolve) => {
        const check = () => {
          try {
            for (const m of mats) if ((props.get(m) ?? {}).currentProgram.isReady()) mats.delete(m);
          } catch (err) { thrown = err; return; }
          if (!mats.size) resolve(object); else setTimeout(check, 1);
        };
        setTimeout(check, 1);
      });
    },
  };
  const mat = (name) => ({ name, disposed: 0, dispose() { this.disposed++; props.delete(this); } });
  const mesh = (m) => ({ material: m, traverse(f) { f(this); } });
  const { warm, release } = crowd.createWarmer(renderer, {}, () => null);
  const a = mat('card'), b = mat('idle');
  const warmed = warm(mesh(a), 'atlas');
  ok(target === 'screen', 'the warm compiles for its target and puts the renderer back');
  release(a);
  ok(a.disposed === 0, 'a material still warming is not disposed at once');
  release(b);
  ok(b.disposed === 1, 'one not warming is disposed at once');
  await warmed;
  await new Promise((r) => setTimeout(r, 5));
  ok(!thrown, `the warm's poll never reads a disposed material (${thrown?.message ?? 'nothing thrown'})`);
  ok(a.disposed === 1, 'the warming one is disposed once its warm has settled');
  release(mat('again'));
  const c = mat('later');
  await warm(mesh(c));
  release(c);
  ok(c.disposed === 1, 'after its warm, a material is disposed at once');
  ok(crowd.createWarmer(null, {}).warm(mesh(mat('x'))) instanceof Promise, 'without a renderer the warm settles at once');
}

// T-4721: unequal legs must use the reversed distances after a turn.
// Sample the walker through a whole lap in each direction.
{
  const humans = { actors: [], assets: { acquire: () => new Promise(() => {}), release() {} }, shown: true };
  const layer = crowd.createCrowd({ humans, scene: '1893', tier: 'full' });
  const path = [[0,0],[2,.6],[7,1],[10,0]];
  const row = {person:'bend', asset_id:'glessner_frances_m_1904', at:{e:0,n:0,heading_deg:70},
    path, returnPath:[...path].reverse(), phase:0, pace:1, d:2, minute:600, far:true};
  layer.addSource({ outdoors: () => [row] });
  const camera = { position:new THREE.Vector3(5,1.6,6) };
  let prev, returned=false;
  for(let i=0; i<30*25; i++){
    layer.update(1/30,camera);
    const [p]=layer.near(5,0,40);
    if(prev) ok(Math.hypot(p.e-prev.e,p.n-prev.n)<=1/30+.001,'steady through unequal return legs');
    if(i>30*18 && p.e<.04) returned=true;
    prev=p;
  }
  ok(returned,'returned along the bent promenade');
  layer.dispose();
}

// ── T-3553 (owner, 2026-11-29): the near figures, as the crowd draws them while they wait ──
{
  const acquired = [], released = [];
  const store = { acquire(id, lod) { acquired.push(`${id}.${lod}`); return new Promise(() => {}); }, release(id, lod) { released.push(`${id}.${lod}`); } };
  const fig = (id, e, n, more = {}) => ({ id, personId: id, e, n, heading: 0, state: 'standing', inRange: true, body: null, disposed: false, indoors: false,
    instance: { appearance: { asset_id: `dress_${id}` } }, ...more });
  // Henry's day stands him on Miss Robinson's spot; the spacing pass has stepped him aside.
  const robinson = fig('robinson', 0, 6, { body: {} });
  const henry = fig('henry', 0, 6, { spaceE: 0.7, spaceN: 0 });
  const far = fig('far', 0, 80, { inRange: false });
  const humans = { actors: [robinson, henry, far], assets: store, shown: true };
  const layer = crowd.createCrowd({ humans, days: { outdoors: () => [] }, tier: 'full' });
  const camera = { position: new THREE.Vector3(0, 1.6, 0), getWorldPosition(v) { return v.copy(this.position); } };
  layer.update(0.1, camera, { e: 0, n: 0 });
  const near = layer.sample(10);
  const h = near.find((p) => p.key === 'henry');
  ok(h && Math.abs(h.e - 0.7) < 1e-6, `one waiting for his body is drawn where the spacing stands him, not inside the figure on his spot (${JSON.stringify(h)})`);
  ok(!near.some((p) => p.key === 'robinson'), 'a figure drawn is not drawn again here');
  ok(acquired.includes('dress_henry.3'), `the dress of one waiting near has its coarsest level kept loaded (${acquired})`);
  ok(!acquired.includes('dress_robinson.3'), 'not the dress of one already drawn whole');
  // Miss Robinson walks out of her figure's range: drawn here at once, not after the next read.
  robinson.inRange = false; robinson.n = 150;
  layer.update(0.5, camera, { e: 0, n: 0 });
  ok(layer.sample(10).some((p) => p.key === 'robinson'), 'a figure going out of range is drawn here at once');
  // T-3553 (owner, 2026-12-04: "people disappearing"): Ada, built 35 m off and inside her figure's
  // drawing range, whose figure has not looked again yet (not in range, no body): drawn here.
  const ada = fig('ada', 0, 35, { inRange: false });
  humans.actors.push(ada);
  for (let i = 0; i < 40; i++) layer.update(0.1, camera, { e: 0, n: 0 });   // past the next read (READ_S)
  const ad = layer.sample(20).find((p) => p.key === 'ada');
  ok(ad && ad.wm + ad.wf > 0.99, `a built figure inside its range that its figure does not draw yet is drawn here (${JSON.stringify(ad)})`);
  humans.actors.pop();
  // Henry's figure stands, and he walks far off: the level kept for him is let go.
  henry.body = {}; henry.n = 200;
  for (let i = 0; i < 4; i++) layer.update(0.5, camera, { e: 0, n: 0 });
  ok(released.includes('dress_henry.3'), `the level kept is let go once no one in that dress is near (${released})`);
  layer.dispose();
}

// T-4370: an open promenade has no doorway to hide an end-of-lap fade.
// Follow a real fair visitor through both turns and repeated source reads.
{
  const { createFairPeople } = await import('../renderers/web/js/fair-people-1893.js');
  const fair = createFairPeople(() => 9.25, {survey:true});
  const walks = fair.outdoors({ e: 3199, n: -11086 }, 10000, 1000).filter(o => o.path);
  const length = o => Math.hypot(o.path[1][0] - o.path[0][0], o.path[1][1] - o.path[0][1]);
  const woman = walks.filter(o => o.asset_id === 'glessner_frances_m_1904').sort((a, b) => length(a) - length(b))[0];
  const [[e, n], [x, y]] = woman.path;
  for (const moving of [false, true]) {
    const humans = { actors: [], assets: { acquire: () => new Promise(() => {}), release() {} }, shown: true };
    const layer = crowd.createCrowd({ humans, scene: '1893', tier: 'full' });
    layer.addSource({ outdoors: (...args) => fair.outdoors(...args).filter(o => o.person === woman.person) });
    const camera = { position: new THREE.Vector3() };
    const dt = 1 / 30;
    let previous, gap = 0, minWeight = 1, start = false, end = false;
    for (let frame = 0; frame < (2.5 * length(woman) / woman.pace + 4) / dt; frame++) {
      camera.position.set(e + (moving ? 7 * Math.sin(frame * dt / 4) : 0), 1.6, -n - 8);
      layer.update(dt, camera);
      if (frame < 30) continue;
      const [p] = layer.near(e, n, 100);
      const [s] = layer.sample(1);
      assert.equal(p?.key, woman.person);
      minWeight = Math.min(minWeight, s.wm + s.wf, p.fade);
      if (previous) gap = Math.max(gap, Math.hypot(p.e - previous.e, p.n - previous.n));
      start ||= Math.hypot(p.e - e, p.n - n) < 0.05;
      end ||= Math.hypot(p.e - x, p.n - y) < 0.05;
      previous = p;
    }
    ok(start && end && minWeight >= 0.99 && gap <= woman.pace * dt + 0.001,
      JSON.stringify({ visitor: woman.person, moving, start, end, minWeight, gap }));
    layer.dispose();
  }
  ok(walks.length === 237 && walks.every(o => o.returnPath?.[0] === o.path[1] && o.returnPath[1] === o.path[0]),
    'every fair walk returns on its own surveyed stretch');
}

// ── T-3553 (owner, 2026-11-29, the flowers jaunt: people "just appear ... they should walk out the
// front door"): in and out by the door, on from a figure let go, and everyone in place at a cut ──
{
  const store = { acquire() { return new Promise(() => {}); }, release() {} };
  const humans = { actors: [], assets: store, shown: true };
  let listed = [], hour = 10, handedBack = 0;
  const last = new Map();
  const doorOf = { a: { step: { e: 15, n: 20 }, leaf: { e: 18, n: 20 } }, b: { step: { e: 15, n: 30 }, leaf: { e: 18, n: 30 } }, c: { step: { e: -15, n: 30 }, leaf: { e: -18, n: 30 } } };
  const days = {
    outdoors: () => listed.map((o) => ({ ...o, asset_id: `dress_${o.person}`, d: Math.hypot(o.at.e, o.at.n), activity: 'stand', to: null })),
    get when() { return { date: '1904-04-15', hour }; },
    get handedBack() { return handedBack; },
    doorFor: (person) => doorOf[person] ?? null,
    lastOut: (person) => last.get(person) ?? null,
  };
  const layer = crowd.createCrowd({ humans, days, tier: 'full' });
  const camera = { position: new THREE.Vector3(0, 1.6, 0), getWorldPosition(v) { return v.copy(this.position); } };
  const run = (seconds) => { for (let t = 0; t < seconds; t += 0.25) layer.update(0.25, camera, { e: 0, n: 0 }); };
  const at = (key) => layer.sample(50).find((p) => p.key === key) ?? null;
  // The first read is a cut: Ada is where her hour has her.
  listed = [{ person: 'a', at: { e: 2, n: 20, heading_deg: 0 } }];
  run(1);
  ok(at('a') && Math.abs(at('a').e - 2) < 0.01, `at the first read, everyone is where their hour has them (${JSON.stringify(at('a'))})`);
  // Ben's hour takes him out while the visitor looks on: out of his door, down its step, to his place.
  listed.push({ person: 'b', at: { e: 5, n: 30, heading_deg: 0 } });
  run(2.75);
  const out = at('b');
  ok(out && out.e > 9 && out.e <= 18.01, `one whose hour takes him out comes from his own door (${JSON.stringify(out)})`);
  run(15);
  ok(at('b') && Math.abs(at('b').e - 5) < 0.05 && Math.abs(at('b').n - 30) < 0.05, `and walks on to his place (${JSON.stringify(at('b'))})`);
  ok(layer.placeOf('b') && Math.abs(layer.placeOf('b').e - 5) < 0.05, 'placeOf: where the crowd draws him, for a figure built for him');
  // Ada's hour takes her in: she walks to her door and is gone in its doorway.
  listed = listed.filter((o) => o.person !== 'a');
  run(2.75);
  const going = at('a');
  ok(going && going.e > 2.5, `one whose hour takes her in walks toward her door, still drawn (${JSON.stringify(going)})`);
  ok(layer.placeOf('a') === null, 'one on her way in is not handed a figure');
  run(20);
  ok(!at('a'), 'and is gone once in at it');
  // A figure let go out of doors: drawn on from where it stood, at once, not dissolved in.
  last.set('d', { e: 3, n: 40, heading_deg: 90 }); handedBack++;
  listed.push({ person: 'd', at: { e: 6, n: 40, heading_deg: 0 } });
  run(0.25);
  const d0 = at('d');
  ok(d0 && Math.abs(d0.e - 3) < 0.4 && d0.wm + d0.wf > 0.99, `one let go by their figure is drawn on from its spot, whole at once (${JSON.stringify(d0)})`);
  // A clock set (a cut): Cal is simply where his new hour has him.
  hour = 15;
  listed.push({ person: 'c', at: { e: -5, n: 30, heading_deg: 0 } });
  run(2.75);
  ok(at('c') && Math.abs(at('c').e + 5) < 0.01, `at a cut (the hour set), one newly out is where his hour has him (${JSON.stringify(at('c'))})`);
  // T-3553: the hour set again (a jaunt stop's), read on that frame, not READ_S later.
  hour = 17;
  listed.push({ person: 'f', at: { e: -7, n: 33, heading_deg: 0 } });
  layer.update(0.05, camera, { e: 0, n: 0 });
  ok(at('f') && Math.abs(at('f').e + 7) < 0.01, `a clock set is read on the frame it lands (${JSON.stringify(at('f'))})`);
  // T-3553 (owner, 2026-12-04: "people disappearing"): Eve, with no door to walk in at, is no
  // longer listed (a jaunt holds the town back): she dissolves out where she stands, never in a frame.
  listed.push({ person: 'e', at: { e: 8, n: 45, heading_deg: 0 } });
  run(5);
  ok(at('e') && at('e').wm + at('e').wf > 0.99, `one with no door is out and whole (${JSON.stringify(at('e'))})`);
  listed = listed.filter((o) => o.person !== 'e');
  let fell = 0, prevW = 1, sawPart = false, place = null;
  for (let t = 0; t < 6; t += 0.05) {
    layer.update(0.05, camera, { e: 0, n: 0 });
    const q = at('e'), w = q ? q.wm + q.wf : 0;
    if (q && w > 0.01) place = place ?? { e: q.e, n: q.n };
    if (w > 0.01 && w < 0.99) sawPart = true;
    fell = Math.max(fell, prevW - w); prevW = w;
  }
  ok(sawPart && fell < 0.5, `one no longer listed with no door dissolves out, not in one frame (largest step ${fell.toFixed(2)})`);
  ok(place && Math.abs(place.e - 8) < 0.05 && Math.abs(place.n - 45) < 0.05, `and where she stood (${JSON.stringify(place)})`);
  ok(!at('e') || at('e').wm + at('e').wf < 0.01, 'and is gone after');
  // Listed again: back where she is, drawn again.
  listed.push({ person: 'e', at: { e: 8, n: 45, heading_deg: 0 } });
  run(5);
  ok(at('e') && at('e').wm + at('e').wf > 0.99, `listed again, she is drawn again (${JSON.stringify(at('e'))})`);
  layer.dispose();
}

// ── T-3553 (owner, 2026-12-04: people "walking through objects or walls"): a company out at one
// point (1835's soldiers at their barracks) stands in a ring about it, never inside the building ──
{
  const store = { acquire() { return new Promise(() => {}); }, release() {} };
  const humans = { actors: [], assets: store, shown: true };
  const point = { e: 10, n: 20, heading_deg: 90 };
  const company = Array.from({ length: 14 }, (_, i) => ({ person: `s${i}`, at: point }));
  const days = { outdoors: () => company.map((o) => ({ ...o, asset_id: `dress_${o.person}`, d: 20, activity: 'stand', to: null })), get when() { return { date: '1835-07-01', hour: 10 }; } };
  const wall = 11.2;   // the barracks front, 1.2 m east of the point
  const camera = { position: new THREE.Vector3(10, 1.6, -15), getWorldPosition(v) { return v.copy(this.position); } };
  for (const standable of [null, (e) => e < wall - 0.3]) {
    const layer = crowd.createCrowd({ humans, days, tier: 'full', standable });
    for (let t = 0; t < 1; t += 0.25) layer.update(0.25, camera, { e: 10, n: 15 });
    const got = layer.sample(50).filter((p) => p.key.startsWith('s'));
    ok(got.length === company.length, `the company is drawn (${got.length})`);
    let apart = Infinity;
    for (let i = 0; i < got.length; i++) for (let j = i + 1; j < got.length; j++) apart = Math.min(apart, Math.hypot(got[i].e - got[j].e, got[i].n - got[j].n));
    ok(apart > 0.6, `no two of them in one another (${apart.toFixed(2)} m)`);
    if (standable) {
      const inside = got.filter((p) => p.e > wall - 0.3);
      ok(!inside.length, `none of them inside the building (${inside.map((p) => p.e.toFixed(2))})`);
      const me = got.reduce((s, p) => s + p.e, 0) / got.length, mn = got.reduce((s, p) => s + p.n, 0) / got.length;
      const r = got.map((p) => Math.hypot(p.e - me, p.n - mn));
      ok(Math.max(...r) - Math.min(...r) < 0.1, `they stand back from it in their ring, not in a heap (${Math.min(...r).toFixed(2)}..${Math.max(...r).toFixed(2)} m)`);
    } else ok(got.some((p) => p.e > wall - 0.3), 'with nothing to say where the building is, the ring is about the point (the test sees the wall)');
    layer.dispose();
  }
}

// ── T-3553 (owner, 2026-11-29, the Great Fire: "mid distance people materializing out of thin air";
// at the fire's edge: "materialize and fade in and out in front of me"): a source's walkers keep
// their lap, finish it when no longer listed, start a new one at its start, dissolve only over
// their stretch's ends, and are drawn however near ──
{
  const store = { acquire() { return new Promise(() => {}); }, release() {} };
  const humans = { actors: [], assets: store, shown: true };
  const days = { outdoors: () => [], get when() { return { date: '1871-10-09', hour: 1 }; }, get handedBack() { return 0; } };
  // A street along n = 0; their stretches begin and end 1.2 m inside the building line at n = -10.
  const lane = (e0, e1) => [[e0, -10], [e0, -8.8], [e1, -8.8], [e1, -10]];
  let minute = 200, listed = [];
  const paths = { r1: lane(-60, 60), r2: lane(-40, 80), r3: lane(-200, 200) };
  const entry = (person, path = paths[person]) => ({ person, asset_id: `dress_${person}`, d: 9, far: true, path, ends_m: 1.2, minute, pace: 1.5 });
  const layer = crowd.createCrowd({ humans, days, tier: 'full' });
  layer.addSource({ outdoors: () => listed });
  const camera = { position: new THREE.Vector3(0, 1.6, 0), getWorldPosition(v) { return v.copy(this.position); } };
  const step = (dt = 0.25) => layer.update(dt, camera, { e: 0, n: 0 });
  const run = (seconds) => { for (let t = 0; t < seconds; t += 0.25) step(); };
  const at = (key) => layer.sample(50).find((p) => p.key === key) ?? null;
  // The first read is a cut: r1 is along their stretch where their phase has them.
  listed = [entry('r1')];
  run(1);
  const r1a = at('r1');
  ok(r1a && Math.abs(r1a.n + 8.8) < 0.01 && r1a.wm + r1a.wf > 0.99, `at a cut a walker is along their lane, whole (${JSON.stringify(r1a)})`);
  // r2 newly listed between cuts: from their stretch's start, inside the building line, dissolving in there.
  listed = [entry('r1'), entry('r2')];
  for (let t = 0; t < 3 && !at('r2'); t += 0.25) step();
  const r2a = at('r2');
  ok(r2a && r2a.e === -40 && r2a.n < -9 && r2a.wm + r2a.wf < 0.99, `one newly listed comes out of the building line at their stretch's start (${JSON.stringify(r2a)})`);
  run(3);
  const r2b = at('r2');
  ok(r2b && r2b.n >= -8.81 && r2b.wm + r2b.wf > 0.99, `and is whole once at its face, out on the walk (${JSON.stringify(r2b)})`);
  // Nobody fades walking past the visitor: drawn whole however near (r3's lane passes 8.8 m off).
  // r1 given a new stretch while out: taken at the end of their lap, no jump now.
  let prev = at('r1');
  listed = [entry('r1', lane(-30, 30)), entry('r2')];
  let jump = 0, minW = 1;
  for (let t = 0; t < 120; t += 0.25) {
    step();
    const q = at('r1');
    if (!q || !prev) { prev = q; continue; }
    const d = Math.hypot(q.e - prev.e, q.n - prev.n);
    // (begun again at its start inside the building, faded out at its end: the wrap is in the wall.)
    if (d > 1 && (prev.n > -8.81 || q.n > -8.81)) jump = Math.max(jump, d);
    if (Math.abs(q.n + 8.8) < 0.01) minW = Math.min(minW, q.wm + q.wf);
    prev = q;
  }
  ok(jump === 0, `a walker given a new stretch keeps their lap, with no jump in sight (${jump.toFixed(2)} m)`);
  ok(minW >= 0.98, `and is never faded on the walk, close to the visitor or not (${minW})`);
  // r2 no longer listed: walks their lap out and is gone at its end, in the building.
  listed = [entry('r1', lane(-30, 30))];
  step();
  const r2c = at('r2');
  ok(r2c && r2c.wm + r2c.wf > 0.99, `one no longer listed is still out, walking on (${JSON.stringify(r2c)})`);
  let lastSeen = null;
  for (let t = 0; t < 120 && at('r2'); t += 0.25) { step(); const q = at('r2'); if (q && q.wm + q.wf > 0.01) lastSeen = q; }
  ok(!at('r2') && lastSeen && lastSeen.e > 79 && lastSeen.n < -8.8, `and is gone at its end, inside the building line (${JSON.stringify(lastSeen)})`);
  // The source's clock set (a jump of more than ROUTE_CUT_MIN): a cut, r3 simply placed along.
  minute = 260;
  listed = [entry('r1', lane(-30, 30)), entry('r3')];
  run(3);
  const r3a = at('r3');
  ok(r3a && Math.abs(r3a.n + 8.8) < 0.01 && r3a.wm + r3a.wf > 0.99, `at a jump of the source's clock, a walker is simply placed (${JSON.stringify(r3a)})`);
  layer.dispose();
}


// A whole walker keeps moving behind the visitor. Each camera tests its own view of
// the walking envelope, including after a change to a quantised level.
{
  const { createCrowdWalkers } = await import('../renderers/web/js/crowd-walkers.js');
  const root = new THREE.Group(), geometry = new THREE.BoxGeometry();
  const actor = { root, update() { root.position.x += 0.1; } };
  const walkers = createCrowdWalkers({ humans: { createActor: () => actor } });
  walkers.stand({ key: 'test', assetId: 'test', e: 0, n: 0 });
  const eye = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  const light = new THREE.OrthographicCamera(-4, 4, 4, -4, 0.1, 100);
  light.position.z = 20;
  function sees(camera, mesh) {
    camera.updateMatrixWorld();
    root.updateMatrixWorld();
    return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4()
      .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).intersectsObject(mesh);
  }
  for (const scale of [1, 0.001]) {
    const mesh = new THREE.SkinnedMesh(geometry);
    mesh.frustumCulled = false;
    mesh.scale.setScalar(scale);
    mesh.position.set(1, 0, -2);
    root.clear().add(mesh);
    root.position.set(0, 0, 10);
    root.rotation.y = 0.7;
    actor.body = { meshes: [mesh] };
    walkers.update(0.1, eye.position);
    ok(mesh.frustumCulled && !sees(eye, mesh) && sees(light, mesh), 'offscreen walker still in the shadow camera');
    const sphere = mesh.boundingSphere;
    walkers.update(0.1, eye.position);
    ok(root.position.x === 0.2 && mesh.boundingSphere === sphere, 'walking continues without rebuilding the bound');
    root.position.set(6.5, 0, -10);
    ok(sees(eye, mesh), 'a limb at the edge keeps the whole walker drawn');
    root.position.set(0, 0, -10);
    ok(sees(eye, mesh) && geometry.boundingSphere === null, 'in view again with shared geometry untouched');
  }
}

// ── T-3553 (the owner, 2026-12-05, 1871 after the fire: "TONS of blurry people walking around in
// all of the free roam"): a source's walker near the visitor is a whole figure walking their
// stretch (crowd-walkers.js), drawn by the crowd only until it stands and from where it got to ──
{
  const walkersMod = await import(new URL('../renderers/web/js/crowd-walkers.js', import.meta.url).href);
  const { routeProgress, routeRest, CAP, BACK_M } = walkersMod;
  const route = [[0, 0], [10, 0], [10, 20]], cum = Float32Array.from([0, 10, 30]);
  ok(Math.abs(routeProgress(route, cum, 4, 0.3) - 4) < 1e-6 && Math.abs(routeProgress(route, cum, 9.7, 12) - 22) < 1e-6, 'routeProgress: the ground covered to the nearest point');
  const rest = routeRest(route, cum, 15);
  ok(rest && rest.length === 2 && Math.abs(rest[0].n - 5) < 1e-6 && rest[1].n === 20, `routeRest: the rest of the stretch from where they are (${JSON.stringify(rest)})`);
  ok(routeRest(route, cum, 30) === null, 'routeRest: nothing left at the end');

  const store = { acquire() { return new Promise(() => {}); }, release() {} };
  const made = [];
  // A figure as the layer makes one: walks its path at the speed asked; its body stands after a few frames.
  const createActor = (instance, { identity }) => {
    const a = { id: instance.id, instance, identity, e: instance.placement.local_e, n: instance.placement.local_n, heading: instance.placement.heading_deg,
      body: null, frames: 0, disposed: false, root: new THREE.Object3D(), path: null, place() {},
      walkPath(pts, { speed }) { this.path = { pts, speed, leg: 0, arrived: false }; this.e = pts[0].e; this.n = pts[0].n; return true; },
      update(dt) {
        if (++this.frames >= 3) this.body = {};
        const p = this.path;
        if (!p || p.arrived) return;
        let left = p.speed * dt;
        while (left > 0 && p.leg < p.pts.length - 1) {
          const b = p.pts[p.leg + 1], d = Math.hypot(b.e - this.e, b.n - this.n);
          if (d <= left) { this.e = b.e; this.n = b.n; left -= d; p.leg++; } else { this.e += (b.e - this.e) * left / d; this.n += (b.n - this.n) * left / d; left = 0; }
          this.heading = 90;
        }
        if (p.leg >= p.pts.length - 1) p.arrived = true;
      },
      dispose() { this.disposed = true; this.root.removeFromParent(); } };
    made.push(a);
    return a;
  };
  const humans = { actors: [], assets: store, shown: true, createActor };
  const days = { outdoors: () => [], get when() { return { date: '1871-10-11', hour: 10 }; }, get handedBack() { return 0; } };
  // Forty walkers along one street at n = -6, eastward from about e = -20 to 140, at 1.4 m/s.
  const listed = Array.from({ length: 40 }, (_, i) => ({ person: `w${i}`, asset_id: `dress_${i % 3}`, dress_of: `res_${i}`, d: 6, far: true,
    path: [[-20 - i * 0.3, -6 - (i % 4) * 0.4], [140, -6 - (i % 4) * 0.4]], minute: 600, pace: 1.4, load: i === 0 ? 'bundle' : null }));
  const layer = crowd.createCrowd({ humans, days, tier: 'full', scene: '1871' });
  layer.addSource({ outdoors: () => listed });
  const camera = { position: new THREE.Vector3(0, 1.6, 0), getWorldPosition(v) { return v.copy(this.position); } };
  const step = (dt = 0.1) => layer.update(dt, camera, { e: camera.position.x, n: -camera.position.z });
  let neither = 0, both = 0, worst = '';
  const check = () => {
    for (const p of layer.sample(60)) {
      if (p.d > 25) continue;
      const crowdW = p.wm + p.wf, fig = p.walker === 'shown', dNow = Math.hypot(p.e, p.n);
      if (dNow > 25) continue;
      if (!fig && crowdW < 0.99 && (p.fade ?? 1) >= 1) { neither++; worst = JSON.stringify(p); if (process.env.DBG) console.error('N', JSON.stringify(p)); }
      if (fig && crowdW > 0.01) both++;
    }
  };
  // (the first second is the layer's own first fade in, everyone new to it: not a hand-over)
  for (let t = 0; t < 4; t += 0.1) { step(); if (t > 1) check(); }
  const c = layer.census();
  ok(c.walkersNow > 0 && c.walkersNow <= CAP.full, `walkers near the visitor are whole figures, within the cap (${c.walkersNow} of ${CAP.full})`);
  ok(made.every((a) => a.identity.kind === 'extra' && a.instance.appearance.asset_id.startsWith('dress_')), 'each made in their own dress, nobody named');
  ok(made.length && made.every((a) => a.instance.appearance.dress_of === `res_${a.id.slice(8)}`), `with the looks of the person the dress is cut for (${JSON.stringify(made.map((a) => [a.id, a.instance.appearance.dress_of]))})`);
  const live = made.filter((a) => !a.disposed);
  const nearFigs = live.filter((a) => Math.hypot(a.e, a.n) < 15);
  const nearCrowd = layer.sample(60).filter((p) => p.d < 15 && p.wm + p.wf > 0);
  ok(nearFigs.length > 0 && nearFigs.every((a) => a.body) && nearCrowd.length === 0, `those near are drawn by their figure alone (${nearFigs.length} figures; crowd ${JSON.stringify(nearCrowd)})`);
  // Walk off with them: the visitor stands, they walk on east past BACK_M and are given back.
  let returns = 0;
  for (let t = 0; t < 30; t += 0.1) {
    const before = made.filter(a => !a.disposed && a.body);
    step(); check();
    for (const a of before) if (a.disposed) {
      const p = layer.sample(60).find(x => x.key === a.id.slice(7));
      if (!p || p.walker || a.e > 130) continue;
      // sample rounds to 0.1 m. The released rig stopped at the previous
      // tick. The crowd should have walked the next 0.14 m on this one.
      ok(Math.abs(p.e - a.e - .14) <= .051, 'a returned walker covers the release tick');
      returns++;
    }
  }
  ok(returns > 0, 'observed the first frame back on the shared mesh');
  ok(neither === 0, `no near walker is drawn by neither, at any frame (${neither}: ${worst})`);
  ok(both === 0, `nor by both (${both})`);
  const back = layer.sample(60).filter((p) => p.key.startsWith('w') && p.d > BACK_M + 2 && p.e < 130 && p.fade >= 1);
  ok(back.length && back.every((p) => !p.walker && p.wm + p.wf > 0.99), `past ${BACK_M} m they are the crowd's again, whole at once (${back.length})`);
  const gone = made.filter((a) => a.disposed).length;
  ok(gone > 0, 'and their figures let go');
  // Given back where the figure had got to: the crowd's place for each is on their lane, eastward of the visitor.
  ok(back.every((p) => p.e > BACK_M), `drawn on from where the figure got to, not back at the stretch's start (${JSON.stringify(back.slice(0, 3).map((p) => p.e))})`);
  layer.dispose();
  ok(made.every((a) => a.disposed), 'every figure let go with the layer');
  // At a phone's cap, the nearest are the whole ones: the visitor walks up the street and the
  // figures go to those now nearest, the furthest given back.
  made.length = 0;
  const light = crowd.createCrowd({ humans, days, tier: 'light', scene: '1871' });
  light.addSource({ outdoors: () => listed });
  const stepL = () => light.update(0.1, camera, { e: camera.position.x, n: -camera.position.z });
  camera.position.set(0, 1.6, 0);
  for (let t = 0; t < 6; t += 0.1) stepL();
  for (let t = 0; t < 12; t += 0.1) { camera.position.x += 0.25; stepL(); }
  for (let t = 0; t < 4; t += 0.1) stepL();
  const eyeE = camera.position.x;
  const liveL = made.filter((a) => !a.disposed);
  const spaced = light.spacingActors();
  ok(liveL.length && liveL.every((a) => spaced.includes(a)), 'whole walkers join the residents for spacing');
  ok(spaced.length > liveL.length && new Set(spaced.map((a) => a.id)).size === spaced.length,
    'nearby walkers beyond the figure cap also join, each once');
  const coarseNear = light.sample(60).filter((p) => Math.hypot(p.e - eyeE, p.n) < 12 && p.wm > 0.5 && (p.fade ?? 1) >= 1);
  const furthest = Math.max(...liveL.map((a) => Math.hypot(a.e - eyeE, a.n)));
  ok(liveL.length <= CAP.light, `a phone's cap holds (${liveL.length} of ${CAP.light})`);
  ok(coarseNear.every((p) => Math.hypot(p.e - eyeE, p.n) > furthest - walkersMod.SWAP_M - 0.5), `nobody coarse much nearer than a figure (${coarseNear.length} coarse within 12 m; furthest figure ${furthest.toFixed(1)} m)`);
  light.dispose();
  camera.position.set(0, 1.6, 0);

  // T-4562: more people in one Midway bay than there are rigs, including
  // somebody about to turn. No proxy while a skin loads or after a turn.
  for (const tier of ['full', 'balanced', 'light']) {
    const fair = crowd.createCrowd({ humans, days, tier, scene: '1893' });
    const rows = Array.from({ length: 45 }, (_, i) => {
      const n = -3 - i / 6;
      const path = [[-5, n], [5, n]];
      return { person: 'fair1893-crowd-' + i, asset_id: 'dress_0', wholeNear: true, far: true,
        d: -n, minute: 600, phase: .9, pace: 1.4, path, returnPath: [path[1], path[0]] };
    });
    rows.push({ person: 'fair1893-party-1', asset_id: 'dress_0', wholeNear: true,
      d: 11, at: { e: 0, n: -11, heading_deg: 0 }, far: true });
    rows.push({ ...rows[0], person: 'distant', d: 54, path: [[-5,-54],[5,-54]], returnPath: [[5,-54],[-5,-54]] });
    fair.addSource({ outdoors: () => rows });
    const start = made.length;
    for (let i = 0; i < 120; i++) {
      // An actor can clear a completed path between two crowd sorts.
      for (const a of made.slice(start)) if (a.path?.arrived) a.path = null;
      fair.update(.1, camera, { e: 0, n: 0 });
      const near = fair.sample(60).filter(p => p.d < 14);
      ok(near.length && near.every(p => p.wm === 0 && p.wf === 0), tier + ' no foreground proxies');
      ok(fair.census().walkersNow <= CAP[tier], tier + ' fair respects the rig limit');
      if (i === 15) ok(made[start]?.e < 4.9 && !made[start].disposed, tier + ' first walker turns back');
    }
    const live = made.slice(start).filter(a => !a.disposed);
    ok(live.length === CAP[tier] && live.every(a => a.body), tier + ' fills the foreground with detailed figures');
    ok(!fair.draws('fair1893-party-1') && !fair.placeOf('fair1893-party-1'), tier + ' hidden extras cannot be picked');
    ok(live.includes(made[start]) && made[start].e > -2, tier + ' keeps the same walker through both returns');
    ok(fair.sample(60).some(p => p.key === 'distant' && p.wm + p.wf > .9), tier + ' keeps the background crowd');
    ok(fair.spacingActors().length === CAP[tier], tier + ' no invisible walkers pushing the crowd');
    fair.dispose();
  }

  // A 1933 fair outing or South Side stroll doubles back without leaving the
  // pavement. The same actor walks through the turn even when first seen near
  // the endpoint. A later handoff must use the reversed segment lengths.
  for (const scene of ['1933', '1893']) for (const tier of ['full', 'balanced', 'light']) {
    const fair = crowd.createCrowd({ humans, days, tier, scene });
    const path = [[-5, -4], [2, -4], [5, -4]];
    const row = { person: 'fair' + scene + '-stroll', wholeNear: scene === '1893', asset_id: 'dress_0', kind: 'stroll', far: true,
      d: 4, minute: 600, phase: .9, pace: 1, path, returnPath: [...path].reverse() };
    fair.addSource({ outdoors: () => [row] });
    const start = made.length;
    for (let i = 0; i < 57; i++) {
      if (made[start]?.path?.arrived) made[start].path = null;
      fair.update(.1, camera, { e: 0, n: 0 });
      if (i === 9) ok(made[start]?.body && made[start].e > 4, tier + ' whole figure on the last metre');
    }
    const a = made[start];
    ok(made.length === start + 1 && !a.disposed && a.e < 1, tier + ' same whole figure on the return');
    const before = a.e;
    camera.position.set(50, 1.6, 0);
    for (let i = 0; i < 4; i++) fair.update(.1, camera, { e: 50, n: 0 });
    const returned = fair.sample().find(p => p.key === row.person);
    ok(a.disposed && returned && Math.abs(returned.e - before) < .7, tier + ' handoff after the turn stays on the same step');
    camera.position.set(0, 1.6, 0);
    fair.dispose();
  }

  // T-4614 (the owner's walkthrough audit, 2026-12-24: "people fade in as checkerboard ghost
  // figures at mid-distance, in every 1893 crowd"; "crowd clones stand side by side").
  {
    // The thinning ring is crossed in time: whoever stands in it is whole or gone, never between.
    ok(crowd.coarseGoal(-0.1) === 0 && crowd.coarseGoal(3.1) === 1, 'gone inside the ring, whole beyond it');
    ok(crowd.coarseGoal(1.6, 0) === 0 && crowd.coarseGoal(1.4, 1) === 1, 'in the ring, as they were');
    ok(!/float\[16\]/.test(crowd.DITHER_GLSL) && /0\.1031/.test(crowd.DITHER_GLSL) && /33\.33/.test(crowd.DITHER_GLSL) && /uCrowdGrain/.test(crowd.DITHER_GLSL),
      'the fades\' threshold is a hash of the pixel, dealt by the frame\'s grain, not a 4x4 matrix');
    {
      // At half weight the pixels kept must show no cell and no line: a pixel and its neighbour
      // (across, down, both diagonals, and two away) are kept together about as often as chance.
      const N = 96, kept = (x, y, g = 0) => (crowd.crowdGrainAt(x + 300, y + 200, g) < 0.5 ? 1 : 0);
      let sum = 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) sum += kept(x, y);
      const mean = sum / (N * N);
      ok(Math.abs(mean - 0.5) < 0.03, `half the pixels kept at half weight (${mean.toFixed(3)})`);
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1], [2, 0], [0, 2], [2, 2], [4, 0], [0, 4]]) {
        let both = 0, n = 0;
        for (let y = 4; y < N - 4; y++) for (let x = 4; x < N - 4; x++) { both += kept(x, y) === kept(x + dx, y + dy) ? 1 : 0; n++; }
        ok(Math.abs(both / n - 0.5) < 0.05, `no pattern ${dx},${dy} pixels apart (${(both / n).toFixed(3)} alike)`);
      }
      // The matrix it replaced, and interleaved gradient noise, both fail that: across, a pixel
      // and its neighbour are hardly ever alike (a check).
      const ign = (x, y) => { const f = (v) => v - Math.floor(v); return f(52.9829189 * f(0.06711056 * x + 0.00583715 * y)) < 0.5 ? 1 : 0; };
      let alike = 0, n = 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N - 1; x++) { alike += ign(x, y) === ign(x + 1, y) ? 1 : 0; n++; }
      ok(alike / n < 0.2, `interleaved gradient noise is a check across (${(alike / n).toFixed(3)} alike), so it is not used`);
      // And the next frame's grain is another deal of it.
      let moved = 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) moved += kept(x, y, 0) !== kept(x, y, 1) ? 1 : 0;
      ok(Math.abs(moved / (N * N) - 0.5) < 0.05, `a frame on, half the pixels have changed (${(moved / (N * N)).toFixed(3)})`);
    }
    const fair = crowd.createCrowd({ humans, days, tier: 'light', scene: '1893' });
    // A phone: the ring begins 18 + 9 * phase m out. Thirty standing across it, a quarter metre apart
    // in distance (the nearest few are made whole figures, CAP.light; the rest are the shared bodies).
    const ring = Array.from({ length: 30 }, (_, i) => ({ person: 'ring-' + i, asset_id: 'dress_0', wholeNear: true, far: true, phase: .5,
      d: 20 + i / 4, at: { e: (i % 5) - 2, n: -Math.sqrt((20 + i / 4) ** 2 - ((i % 5) - 2) ** 2), heading_deg: 0 } }));
    fair.addSource({ outdoors: () => ring });
    let between = 0, seen = 0;
    const part = () => fair.sample(80).filter((p) => !p.walker && p.key.startsWith('ring-') && p.wm + p.wf > 0.01 && p.wm + p.wf < 0.99).map((p) => p.key);
    for (let i = 0; i < 60; i++) {
      fair.update(.1, camera, { e: 0, n: 0 });
      if (i < 12) continue;
      seen += fair.sample(80).filter((p) => !p.walker && p.key.startsWith('ring-')).length; between += part().length;
    }
    ok(seen > 500 && between === 0, `standing in the ring, nobody is half dissolved (${between} of ${seen} samples)`);
    const drawn = () => fair.sample(80).filter((p) => !p.walker && p.key.startsWith('ring-') && p.wm + p.wf > 0.99).length;
    const gone = () => fair.sample(80).filter((p) => !p.walker && p.key.startsWith('ring-') && p.wm + p.wf === 0).length;
    ok(drawn() > 3 && gone() > 3, `whole past the ring (${drawn()}), gone inside it (${gone()})`);
    // The visitor steps four metres back: those the ring has passed over dissolve in, in FADE_S and
    // no longer, though nobody moves again.
    const before = drawn();
    camera.position.z -= 4;
    const frames = new Map();
    for (let i = 0; i < 20; i++) {
      fair.update(.1, camera, { e: 0, n: 4 });
      for (const k of part()) frames.set(k, (frames.get(k) ?? 0) + 1);
    }
    ok(frames.size > 3 && [...frames.values()].every((n) => n <= Math.ceil(crowd.FADE_S / .1)), `the ring passing over them, each dissolves in over FADE_S (${frames.size} people, ${Math.max(0, ...frames.values())} frames of 0.1 s at most)`);
    ok(part().length === 0 && drawn() > before, `and then stands whole (${before} -> ${drawn()})`);
    // T-4811: approach a packed Midway crowd on a phone. Keep each visible
    // visitor until a whole figure takes over, even with no free rigs.
    const view = new THREE.PerspectiveCamera(62, .5, .1, 1000);
    view.position.set(0, 1.6, -4);
    view.lookAt(0, 1.6, 25);
    const watched = () => fair.sample(80).filter(p => p.key.startsWith('ring-') && (p.walker || p.wm + p.wf > .99));
    const ids = new Set(watched().map(p => p.key));
    ok(ids.size > 10, 'the approach starts with a visible crowd');
    for (let i = 0; i < 90; i++) {
      view.position.z += .1;
      view.updateMatrixWorld();
      fair.update(.1, view, { e: 0, n: -view.position.z });
    }
    const kept = watched().filter(p => ids.has(p.key)).length;
    ok(kept === ids.size, `walking toward the crowd keeps ${kept} of ${ids.size} in view`);
    view.lookAt(0, 1.6, -30);
    view.updateMatrixWorld();
    for (let i = 0; i < 20; i++) fair.update(.1, view, { e: 0, n: -view.position.z });
    ok(watched().length < kept, 'thinning resumes behind the camera');
    camera.position.z += 4;
    fair.dispose();

    // Of those alike at a glance, one is a whole figure at a time; the next nearest is made instead.
    const twins = crowd.createCrowd({ humans, days, tier: 'full', scene: '1893' });
    const mk = (i, alike) => ({ person: 'alike-' + i, asset_id: 'dress_0', wholeNear: true, far: true, phase: .5, pace: 1.2, minute: 600, alike,
      d: 4 + i * 0.6, path: [[-4, -4 - i * 0.6], [4, -4 - i * 0.6]], returnPath: [[4, -4 - i * 0.6], [-4, -4 - i * 0.6]] });
    const rows = [mk(0, 'white waist and sailor'), mk(1, 'white waist and sailor'), mk(2, 'white waist and sailor'), mk(3, 'pink waist'), mk(4, 'a brown derby'), mk(5, null), mk(6, null)];
    twins.addSource({ outdoors: () => rows });
    const start = made.length;
    let most = 0;
    const wholeNow = () => made.slice(start).filter((a) => !a.disposed).map((a) => String(a.instance?.id ?? a.id).replace(/^walker:/, ''));
    for (let i = 0; i < 80; i++) {
      for (const a of made.slice(start)) if (a.path?.arrived) a.path = null;
      twins.update(.1, camera, { e: 0, n: 0 });
      most = Math.max(most, wholeNow().filter((k) => ['alike-0', 'alike-1', 'alike-2'].includes(k)).length);
    }
    const whole = wholeNow();
    ok(most === 1, `of three alike side by side, one is a whole figure (${most})`);
    ok(['alike-3', 'alike-4', 'alike-5', 'alike-6'].every((k) => whole.includes(k)), `everyone else near is whole (${whole.join(' ')})`);
    // Alone on a quiet walk with a rig to spare, and well apart from their double, one alike is made after all.
    rows.push({ ...mk(0, 'white waist and sailor'), person: 'alike-far', d: 16, path: [[-4, -16], [4, -16]], returnPath: [[4, -16], [-4, -16]] });
    for (let i = 0; i < 60; i++) {
      for (const a of made.slice(start)) if (a.path?.arrived) a.path = null;
      twins.update(.1, camera, { e: 0, n: 0 });
    }
    ok(wholeNow().includes('alike-far') && wholeNow().filter((k) => ['alike-0', 'alike-1', 'alike-2'].includes(k)).length === 1,
      `one alike but ${crowd.ALIKE_APART_M} m and more from their double is made, the two beside them still not (${wholeNow().join(' ')})`);
    twins.dispose();
  }
}

// ── T-4185 (Kevin 2026-12-13: "Crowd extras still can't tell stories"): a source's standing people
// (the ball grounds' crowd, the fire's refugees) near the visitor are whole figures standing where
// they are, nobody named but each someone to greet (an `extra:` id), given back as the visitor goes ──
{
  const walkersMod = await import(new URL('../renderers/web/js/crowd-walkers.js', import.meta.url).href);
  const { CAP, BACK_M } = walkersMod;
  const store = { acquire() { return new Promise(() => {}); }, release() {} };
  const made = [];
  const createActor = (instance, { identity }) => {
    const a = { id: instance.id, instance, identity, e: instance.placement.local_e, n: instance.placement.local_n, heading: instance.placement.heading_deg,
      body: null, frames: 0, disposed: false, root: new THREE.Object3D(), path: null, place() {},
      walkPath() { throw new Error('a standing figure is never walked'); },
      update() { if (++this.frames >= 3) this.body = {}; },
      dispose() { this.disposed = true; this.root.removeFromParent(); } };
    made.push(a);
    return a;
  };
  const humans = { actors: [], assets: store, shown: true, createActor };
  const days = { outdoors: () => [], get when() { return { date: '1871-09-29', hour: 15.5 }; }, get handedBack() { return 0; } };
  // Thirty on a stand's rows a few metres off, facing the field, a metre and a half up its rows.
  const stand = Array.from({ length: 30 }, (_, i) => ({ person: `ball:${i}`, asset_id: `dress_${i % 3}`, dress_of: `res_${i}`, far: true, kind: 'spectator',
    at: { e: 4 + (i % 10) * 0.8, n: 6 + Math.floor(i / 10) * 0.9, heading_deg: 180 } }));
  const layer = crowd.createCrowd({ humans, days, tier: 'full', scene: '1871', heightAt: () => 1.5 });
  layer.addSource({ outdoors: (v) => stand.map((o) => ({ ...o, d: Math.hypot(o.at.e - v.e, o.at.n - v.n) })) });
  const camera = { position: new THREE.Vector3(0, 1.6, 0), getWorldPosition(v) { return v.copy(this.position); } };
  const step = (dt = 0.1) => layer.update(dt, camera, { e: camera.position.x, n: -camera.position.z });
  let neither = 0, both = 0;
  const check = () => {
    for (const p of layer.sample(60)) {
      if (p.d > 20) continue;
      const crowdW = p.wm + p.wf, fig = p.walker === 'shown';
      if (!fig && crowdW < 0.99 && (p.fade ?? 1) >= 1) neither++;
      if (fig && crowdW > 0.01) both++;
    }
  };
  for (let t = 0; t < 4; t += 0.1) { step(); if (t > 1.5) check(); }
  const live = made.filter((a) => !a.disposed);
  ok(live.length > 0 && live.length <= CAP.full, `standing people near the visitor are whole figures, within the cap (${live.length} of ${CAP.full})`);
  ok(live.every((a) => a.identity.kind === 'extra' && /^extra:(m|f)c?:ball:\d+$/.test(a.extraId ?? '')), 'each someone of the crowd to greet, nobody named');
  ok(live.every((a) => a.standY === 1.5 && a.instance.animation.clip === 'idle' && a.instance.behaviour.state === 'standing'), 'stood on the ground the crowd gave them (a stand\'s row), at rest');
  ok(live.every((a) => { const o = stand.find((x) => `stander:${x.person}` === a.id); return o && Math.hypot(a.e - o.at.e, a.n - o.at.n) < 1e-6 && a.heading === 180; }), 'where they stand, facing as they face');
  // A busy street behind the stand. A fast machine can afford closer rigs,
  // which return to the shared tier one at a time under pressure.
  stand.push(...Array.from({ length: 260 }, (_, i) => ({ person: 'distant' + i, asset_id: 'dress_0', far: true,
    at: { e: i % 20, n: 80 + Math.floor(i / 20), heading_deg: 0 } })));
  for (let i = 0; i < 32; i++) step();
  for (let i = 0; i < 4; i++) { windowOf(layer.observeFrame); step(); }
  for (let i = 0; i < 18; i++) { step(); check(); }
  ok(layer.census().walkersNow === CAP.full + 4, 'extra nearby slots fill on a busy street');
  for (let i = 0; i < 2; i++) windowOf(layer.observeFrame, { native: false });
  for (let i = 0; i < 26; i++) {
    const count = layer.census().walkersNow;
    step(); check();
    ok(layer.census().walkersNow >= count - 1, 'retire at most one extra at a time');
  }
  ok(layer.census().walkersNow === CAP.full, 'return to the original rig cap');
  // The visitor walks off west: past BACK_M every figure is given back, drawn by the crowd where they stand.
  for (let t = 0; t < 12; t += 0.1) { camera.position.x -= 0.5; step(); check(); }
  ok(neither === 0 && both === 0, `none drawn by neither or by both at any frame (${neither}, ${both})`);
  ok(made.every((a) => a.disposed), `past ${BACK_M} m they are the crowd's again`);
  layer.dispose();
  camera.position.set(0, 1.6, 0);

  // Fill every figure slot, then turn toward other spectators. A displaced
  // figure must rejoin the shared mesh list in the exact frame of the swap.
  made.length = 0;
  const rows = Array.from({ length: 48 }, (_, i) => ({ person: `row${i}`, asset_id: 'dress', far: true,
    at: { e: i % 12 - 6, n: (i < 24 ? 1 : -1) * (19 + Math.floor((i % 24) / 12)), heading_deg: 0 } }));
  let talking;
  const turn = crowd.createCrowd({ humans, days, tier: 'full', heightAt: () => 0, engaged: actor => actor === talking });
  turn.addSource({ outdoors: () => rows });
  const view = new THREE.PerspectiveCamera(60, 1.6);
  for (let i = 0; i < 80; i++) turn.update(0.1, view);
  ok(made.filter(a => !a.disposed && a.n > 0).length === CAP.full, 'the facing stand has the detailed figures');
  talking = made.find(a => !a.disposed);
  view.rotation.y = Math.PI;
  for (let i = 0; i < 80; i++) {
    if (i === 64) {
      ok(!talking.disposed && made.filter(a => !a.disposed && a.n < 0).length === CAP.full - 1, 'a turn preserves the person in the open menu');
      talking = null;
    }
    turn.update(0.1, view);
    const figures = made.filter(a => !a.disposed && a.body).map(a => a.id.slice('stander:'.length));
    const shared = turn.sample(50).filter(p => p.wm + p.wf > 0.99).map(p => p.key);
    ok(figures.length + shared.length === rows.length && new Set([...figures, ...shared]).size === rows.length,
      'each spectator drawn exactly once during a full-budget turn');
  }
  ok(made.filter(a => !a.disposed && a.n < 0).length === CAP.full, 'the new stand gains the detailed figures');
  turn.dispose();
}

// ── T-4178: a held frame (a harness's clock stopped) draws the street a visitor stopped there
// sees, settled, and the same every time; without setHeld, held frames still change nothing ──
{
  const store = { acquire() { return new Promise(() => {}); }, release() {} };
  const spots = [
    { person: 'a', at: { e: 3, n: 40, heading_deg: 0 } }, { person: 'b', at: { e: -4, n: 60, heading_deg: 180 } },
    { person: 'c', at: { e: 600, n: 640, heading_deg: 90 } }, { person: 'd', at: { e: 610, n: 700, heading_deg: 270 } },
  ];
  const days = {
    outdoors: (v) => spots.map((o) => ({ ...o, asset_id: `dress_${o.person}`, d: Math.hypot(o.at.e - v.e, o.at.n - v.n), activity: 'stand', to: null })),
    get when() { return { date: '1871-10-08', hour: 15.75 }; },
  };
  const make = (held) => {
    const layer = crowd.createCrowd({ humans: { actors: [], assets: store, shown: true }, days, tier: 'full' });
    if (held) ok(layer.setHeld(true) === true, 'setHeld reports the mode it set');
    return layer;
  };
  const camera = { position: new THREE.Vector3(0, 1.6, 0), getWorldPosition(v) { return v.copy(this.position); } };
  const at = (layer, eye) => {
    camera.position.set(eye.e, 1.6, -eye.n);
    for (let i = 0; i < 3; i++) layer.update(0, camera, { e: eye.e, n: eye.n });
    return layer.sample(10).filter((p) => p.wm + p.wf > 0).map((p) => `${p.key}@${p.e},${p.n}:${(p.wm + p.wf).toFixed(2)}`).sort();
  };
  const first = { e: 0, n: 0 }, second = { e: 605, n: 660 };
  const plain = make(false);
  at(plain, first);
  ok(at(plain, second).every((s) => !s.startsWith('c@') && !s.startsWith('d@')), 'unheld-mode held frames still change nothing once drawn: the second station is not read');
  plain.dispose();
  const held = make(true);
  const one = at(held, first);
  ok(one.some((s) => s.startsWith('a@') && s.endsWith(':1.00')) && one.some((s) => s.startsWith('b@') && s.endsWith(':1.00')),
    `held, the first station's people are drawn whole at once, with no time passing (${one})`);
  const two = at(held, second);
  ok(two.some((s) => s.startsWith('c@') && s.endsWith(':1.00')) && two.some((s) => s.startsWith('d@') && s.endsWith(':1.00')),
    `held, a station the eye is set down at is read and drawn whole on held frames (${two})`);
  ok(held.census().waiting > 0, `while their bodies load, census().waiting says so (${held.census().waiting})`);
  const again = make(true);
  at(again, first);
  ok(JSON.stringify(at(again, second)) === JSON.stringify(two), 'and the same street, the same way, every time');
  held.dispose(); again.dispose();
}

// ── T-3553 (Kevin, 2026-12-25, South Water Street of 1871: "people in my view generate spawn in
// front of my eyes like fade in from nowehere"): on open ground nobody comes or goes in sight ──
{
  const ring = [[-4, 20], [-4, 60], [4, 60], [4, 20], [-4, 20]], line = [[-2, 20], [-2, 40]], house = [[6, 30], [6, 45]];
  const row = (person, path, more = {}) => ({ person, asset_id: `dress_${person}`, d: 20, activity: 'walk', far: true, phase: 0.1,
    at: { e: path[0][0], n: path[0][1], heading_deg: 0 }, path, minute: 600, pace: 2, ends_m: 1.2, ...more });
  let rows = [row('town', house, { housed: true })];
  const layer = crowd.createCrowd({ humans: { actors: [], shown: true }, days: { outdoors: () => [] }, tier: 'full', scene: '1871' });
  layer.addSource({ outdoors: () => rows });
  const camera = new THREE.PerspectiveCamera(60, 1.6, 0.1, 2000);
  const look = (north) => { camera.position.set(0, 1.7, 0); camera.lookAt(0, 1.7, north ? -10 : 10); camera.updateMatrixWorld(true); };
  const run = (s) => { for (let k = 0; k < s * 10; k++) layer.update(0.1, camera, { e: 0, n: 0 }); };
  const drawn = (key) => layer.sample(50).find((p) => p.key === key && p.fade > 0) ?? null;
  look(true); run(1);
  rows = [rows[0], row('round', ring, { returnPath: ring, circuit: true }), row('stay', line, { open: [true, true] })];
  run(6);
  ok(!drawn('round') && !drawn('stay'), 'one listed anew with no door to come out of is not drawn while the visitor looks');
  look(false); run(1);
  ok(drawn('round') && drawn('stay'), 'they are there once the visitor looks away');
  look(true);
  const round = [];
  for (let k = 0; k < 40; k++) { run(1.5); round.push(drawn('round')); }
  ok(round.every(Boolean), 'one going round has no end to go at');
  const steps = round.map((p, i) => (i ? Math.hypot(p.e - round[i - 1].e, p.n - round[i - 1].n) : 0));
  ok(Math.max(...steps) <= 3.2, `and never jumps (${Math.max(...steps).toFixed(2)} m in 1.5 s at 2 m/s)`);
  const stood = drawn('stay');
  ok(stood && Math.hypot(stood.e + 2, stood.n - 40) < 0.1, 'one whose way ends in the open stands at its end while looked at');
  rows = [rows[0]];
  run(6);
  ok(drawn('round') && drawn('stay'), 'no longer listed, they stay while they are looked at');
  look(false); run(6);
  ok(!drawn('round') && !drawn('stay'), 'and are gone once they are not');
  layer.dispose();
}

// T-4322: and so for one walking as their whole figure: made behind the visitor and now walking in
// front of them, they are looked for where the figure is, not where it was made.
{
  let actor = null;
  const createActor = (instance) => (actor = { id: instance.id, instance, e: instance.placement.local_e, n: instance.placement.local_n, heading: 0, body: {}, disposed: false,
    root: new THREE.Object3D(), path: null, place() {}, walkPath(pts, { speed }) { this.path = { pts, speed, leg: 0, arrived: false }; return true; },
    update(dt) { const b = this.path.pts.at(-1); this.n = Math.min(b.n, this.n + this.path.speed * dt); this.path.arrived = this.n >= b.n; },
    dispose() { this.disposed = true; this.root.removeFromParent(); } });
  let rows = [{ person: 'by', asset_id: 'dress_by', d: 14, activity: 'walk', far: true, phase: 0, at: { e: 2, n: -14, heading_deg: 0 }, path: [[2, -14], [2, 40]], open: [true, true], minute: 600, pace: 2, ends_m: 1.2 }];
  const layer = crowd.createCrowd({ humans: { actors: [], shown: true, assets: { acquire() { return new Promise(() => {}); }, release() {} }, createActor }, days: { outdoors: () => [] }, tier: 'full', scene: '1871' });
  layer.addSource({ outdoors: () => rows });
  const camera = new THREE.PerspectiveCamera(60, 1.6, 0.1, 2000);
  const look = (north) => { camera.position.set(0, 1.7, 0); camera.lookAt(0, 1.7, north ? -10 : 10); camera.updateMatrixWorld(true); };
  const run = (s) => { for (let k = 0; k < s * 10; k++) layer.update(0.1, camera, { e: 0, n: 0 }); };
  look(true);
  for (let k = 0; k < 200 && !(actor?.n > 8); k++) run(0.1);
  const made = actor;
  ok(made && made.instance.placement.local_n < 0 && made.n > 8 && !made.disposed, `made whole behind the visitor, they walk by into view (${made?.instance.placement.local_n.toFixed(1)} to ${made?.n.toFixed(1)} m)`);
  rows = [];
  run(4);
  ok(!made.disposed, 'no longer listed, their whole figure stays while it is looked at');
  look(false); run(4);
  ok(made.disposed, 'and goes once it is not');
  layer.dispose();
}

// And out of a door close by, handed to their whole figure while its body still loads, they are
// drawn whole from the doorway on, never left a ghost of themselves along the walk.
{
  const door = [[0, 12], [0, 9.8], [3, 9], [40, 9]];
  let actor = null, body = null;
  const createActor = (instance) => (actor = { id: instance.id, instance, e: instance.placement.local_e, n: instance.placement.local_n, heading: 0, body: null, disposed: false,
    root: new THREE.Object3D(), path: null, place() {}, walkPath(pts, { speed }) { this.path = { pts, speed, leg: 0, arrived: false }; return true; },
    update(dt) {
      this.body = body;
      let left = this.path.speed * dt;
      while (left > 0 && this.path.leg < this.path.pts.length - 1) {
        const b = this.path.pts[this.path.leg + 1], d = Math.hypot(b.e - this.e, b.n - this.n);
        if (d <= left) { this.e = b.e; this.n = b.n; left -= d; this.path.leg++; } else { this.e += (b.e - this.e) * left / d; this.n += (b.n - this.n) * left / d; left = 0; }
      }
      this.path.arrived = this.path.leg >= this.path.pts.length - 1;
    },
    dispose() { this.disposed = true; this.root.removeFromParent(); } });
  let rows = [];
  const layer = crowd.createCrowd({ humans: { actors: [], shown: true, assets: { acquire() { return new Promise(() => {}); }, release() {} }, createActor }, days: { outdoors: () => [] }, tier: 'full', scene: '1871' });
  layer.addSource({ outdoors: () => [...rows, { person: 'far', asset_id: 'dress_far', d: 300, activity: 'walk', far: true, at: { e: 0, n: 300, heading_deg: 0 }, path: [[0, 300], [90, 300]], minute: 600, pace: 1 }] });
  const camera = new THREE.PerspectiveCamera(60, 1.6, 0.1, 2000);
  camera.position.set(0, 1.7, 0); camera.lookAt(0, 1.7, -10); camera.updateMatrixWorld(true);
  const step = () => layer.update(0.1, camera, { e: 0, n: 0 });
  for (let k = 0; k < 10; k++) step();
  rows = [{ person: 'out', asset_id: 'dress_out', d: 10, activity: 'walk', far: true, at: { e: 0, n: 12, heading_deg: 180 }, path: door, housed: true, ends_m: 0.6, minute: 600, pace: 1.4 }];
  let ghost = 0, seen = 0, waited = 0;
  for (let k = 0; k < 120; k++) {
    if (k === 80) body = {};
    step();
    const p = layer.sample(10).find((x) => x.key === 'out');
    if (!p || p.walker === 'shown') continue;
    if (p.walker === 'waiting') waited++;
    if (p.n < 9.8) { seen++; if (!(p.fade >= 1)) ghost++; }
  }
  ok(waited > 10 && seen > 10 && ghost === 0, `out of a door they are whole while their figure loads (${ghost} of ${seen} frames faint, ${waited} waiting)`);
  ok(actor && !actor.disposed && actor.body, 'and their figure takes over once it stands');
  layer.dispose();
}

console.log(`test_crowd: PASS (${checks} checks)`);
