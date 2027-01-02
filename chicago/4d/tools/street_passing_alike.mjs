// SPDX-License-Identifier: GPL-3.0-or-later
// T-4740. Who passes whom on the walks, and whether they look like the same person: the 1871 street
// crowd's real deal of bodies, dress, colours and hats (town-crowd-1871.js, the 1871 person table,
// human-wear.js wornDress) on its real routes (streets, doors, posts), walked by the real crowd layer
// (crowd.js), its whole-figure walkers and human-spacing.js, past a visitor standing on the walk.
// Every half second, each pair of people of different parties within NEAR_M of each other is asked
// whether a glance would take them for one (crowd-glance.js `alike`), and every pair how near their
// bodies are. Node only, nothing drawn. test_street_alike.mjs asserts on it.
//
//   node tools/street_passing_alike.mjs [--seconds 120] [--stand state|lake|clark] [--hour 16] [--date 1871-10-08]
//   STREET_BASE=<dir>   town-crowd-1871.js, crowd.js, group-pace.js and human-spacing.js from <dir> (a before run)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'renderers/web'), jsDir = path.join(web, 'js');
const BASE = process.env.STREET_BASE ? path.resolve(process.env.STREET_BASE) : null;
const threeDir = pathToFileURL(path.join(web, 'vendor/three-0.185.1') + '/');
const swapped = new Set(BASE ? fs.readdirSync(BASE).filter((f) => f.endsWith('.js')) : []);
registerHooks({
  resolve(spec, ctx, next) {
    if (spec === 'three') return { url: new URL('three.module.js', threeDir).href, shortCircuit: true };
    if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), threeDir).href, shortCircuit: true };
    if (BASE && spec.startsWith('./') && ctx.parentURL?.includes('/js/') | ctx.parentURL?.startsWith(pathToFileURL(BASE + '/').href)) {
      const name = spec.slice(2);
      return { url: pathToFileURL(path.join(swapped.has(name) ? BASE : jsDir, name)).href, shortCircuit: true };
    }
    return next(spec, ctx);
  },
});
const mod = (name) => import(pathToFileURL(path.join(swapped.has(name) ? BASE : jsDir, name)).href);
export const THREE = await import(new URL('three.module.js', threeDir).href);
export const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
const tc = await mod('town-crowd-1871.js'), crowdMod = await mod('crowd.js');
const { createHumanSpacing } = await mod('human-spacing.js');
const { createStreetDoors } = await mod('street-doors-1871.js');
const { CityPlacement } = await mod('city-footprints-1871.js');
const fc = await mod('fire-crowd.js');
const { wornDress } = await mod('human-wear.js');
const { dressInSeason } = await mod('human-looks.js');
export const glance = await import(pathToFileURL(path.join(jsDir, 'crowd-glance.js')).href);

export const NEAR_M = 4;
export const STANDS = Object.freeze({ state: { e: 815, n: -520 }, stateMid: { e: 835, n: -440 }, lake: { e: 361, n: -123 }, clark: { e: 470, n: -330 } });
/** Seen abreast, the widest of a body at hand or hem height either side (m; measured on the walk clip, half-widths). */
export const HALF_M = Object.freeze({ trousers: 0.34, skirts: 0.36, boy: 0.23, girl: 0.22, small: 0.17 });

let city = null;
/** The 1871 streets, people, doors, posts and person table, read once. */
export function readCity() {
  if (city) return city;
  const ctx = readJson('data/context/1871.json'), inside = readJson('data/humans/inside_1871.json');
  const streets = ctx.streets.filter((r) => !Array.isArray(r) && r.width_m > 0);
  const kit = new Map(readJson('data/context/1871/kit.json').templates.map((t) => [t.id, t]));
  const CELL = 64, cells = new Map();
  const put = (r, e, n, rad) => {
    for (let i = Math.floor((e - rad) / CELL); i <= Math.floor((e + rad) / CELL); i++) for (let k = Math.floor((n - rad) / CELL); k <= Math.floor((n + rad) / CELL); k++) {
      const q = `${i},${k}`;
      if (!cells.has(q)) cells.set(q, []);
      cells.get(q).push(r);
    }
  };
  for (const b of ctx.buildings) {
    const r = new CityPlacement(b, kit.get(b.kit), b.e, b.n, b.width_m, b.depth_m, b.eave_m, b.base_m, b.bearing_deg ?? 0, b.id, b.district);
    put(r, r.e, r.n, r.radius);
  }
  for (const l of readJson('data/landmarks/1871.json').landmarks) {
    const es = l.pts.map((p) => p[0]), ns = l.pts.map((p) => p[1]);
    const e = (Math.min(...es) + Math.max(...es)) / 2, n = (Math.min(...ns) + Math.max(...ns)) / 2;
    put({ id: `landmark:${l.id}`, pts: l.pts, landmark: true }, e, n, Math.max(Math.max(...es) - e, Math.max(...ns) - n));
  }
  const doors = createStreetDoors({ near: (e, n) => cells.get(`${Math.floor(e / CELL)},${Math.floor(n / CELL)}`) ?? [], along: fc.alongChain });
  const dir = path.join(root, 'data/sidecars/1871');
  const sidecars = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))).filter((sc) => sc.archetype === 'landmark_1871');
  const f = readJson('data/street_furniture/1871.json');
  const posts = [...tc.porchPosts(sidecars), ...tc.furniturePosts(f.items.map((it) => ({ ...f.item_defaults, ...f.kind_defaults[it.kind], ...it })))];
  const persons = { ...readJson('assets/humans/web/hm08_variation_persons_1871.json').persons, ...readJson('assets/humans/web/hm08_variation_persons.json').persons };
  return (city = { streets, people: inside.people, doors, posts, persons, cells });
}
/** The source, as main.js makes it (no railway: none at these stands). */
export const townOf = ({ hour, date, persons = true, ...over }) => {
  const c = readCity();
  return tc.createTownCrowd({ streets: c.streets, hour: () => hour, date: () => date, people: c.people, tier: () => 'full', doors: c.doors, posts: c.posts,
    ...(persons ? { dresses: () => c.persons } : {}), ...over });
};
/** What a glance takes in of a source row, in the clothes crowd.js draws them in. */
export function glanceOfRow(o, season = 'fall', scene = '1871', persons = readCity().persons) {
  const dressOf = o.dress_of ?? o.person;
  const worn = wornDress(persons[dressOf]?.dress ?? null, { personId: o.person, instance: { scene, appearance: { asset_id: o.asset_id, ...(scene === '1893' || scene === '1933' ? { dress_of: dressOf } : {}),
    ...(o.look1933 ? { look1933: o.look1933 } : {}), ...(o.wear ? { wear: o.wear } : {}) } } });
  return glance.glanceOf(o.asset_id, worn ? dressInSeason(worn, season) ?? worn : null);
}
/** A stand-in whole figure that walks its path at its speed and spacing's slowing (as test_crowd_parties.mjs). */
export function actorOf(instance, made) {
  const a = { id: instance.id, instance, e: instance.placement.local_e, n: instance.placement.local_n, heading: instance.placement.heading_deg,
    body: null, frames: 0, disposed: false, root: new THREE.Object3D(), path: null, state: 'walking', yields: true, paceK: 1, strideK: 1, steer: 0, inRange: true,
    place() {}, setState(s) { this.state = s; }, setTask() {},
    walkPath(pts, { speed }) { this.path = { pts, speed, leg: 0, arrived: false }; this.e = pts[0].e; this.n = pts[0].n; this.state = 'walking'; return true; }, turnTo(h) { this.heading = h; },
    update(dt) {
      if (++this.frames >= 3) this.body = {};
      const p = this.path;
      if (!p || p.arrived) return;
      let left = p.speed * (this.paceK ?? 1) * dt;
      while (left > 0 && p.leg < p.pts.length - 1) {
        const b = p.pts[p.leg + 1], d = Math.hypot(b.e - this.e, b.n - this.n);
        if (d > 1e-6) this.heading = (Math.atan2(b.e - this.e, b.n - this.n) * 180) / Math.PI;
        if (d <= left) { this.e = b.e; this.n = b.n; left -= d; p.leg++; } else { this.e += (b.e - this.e) * left / d; this.n += (b.n - this.n) * left / d; left = 0; }
      }
      if (p.leg >= p.pts.length - 1) { p.arrived = true; this.state = 'standing'; }
    },
    dispose() { this.disposed = true; this.root.removeFromParent(); } };
  made?.push(a);
  return a;
}
export const partyOf = (key) => String(key).replace(/~\d+$/, '');

/** Walk `source` past `at` for `seconds`; what was seen within `radius` m of the visitor. */
export function passBy({ source, at, seconds = 120, radius = 30, fps = 20, scene = '1871', date = '1871-10-08', hour = 16, look = (o) => glanceOfRow(o), partyKey = (k, o) => o?.party?.id ?? partyOf(k), each = null, reciprocal = null, town = null }) {
  const rows = new Map();
  const made = [];
  const humans = { actors: [], shown: true, assets: { acquire() { return new Promise(() => {}); }, release() {} }, createActor: (i) => actorOf(i, made) };
  // `town` (people_review_60s.mjs dayOf): its residents out too, in their own dress.
  const days = { outdoors: (v, within, limit) => { const r = town ? town.outdoors(v, Math.min(within, 90), limit) : []; for (const o of r) rows.set(String(o.person), o); return r; }, get when() { return { date, hour }; }, get handedBack() { return 0; } };
  const layer = crowdMod.createCrowd({ humans, days, tier: 'full', scene, heightAt: () => 0 });
  layer.addSource({ outdoors: (v, within, limit) => { const r = source.outdoors(v, Math.min(within, 90), limit); for (const o of r) rows.set(o.person, o); return r; } });
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 2000);
  camera.position.set(at.e, 1.6, -at.n); camera.lookAt(at.e, 1.6, -at.n - 30); camera.updateMatrixWorld();
  const spacing = createHumanSpacing({ humans, visitor: () => at, crowd: () => layer.spacingActors(), ...(reciprocal ? { reciprocal } : {}) });
  const looks = new Map();
  const lookOf = (k) => { if (!looks.has(k)) { const o = rows.get(k); looks.set(k, o ? look(o) : null); } return looks.get(k); };
  const seen = new Set(), pairs = new Map(), near = new Map(), own = new Map();
  let samples = 0, nearPairS = 0, alikePairS = 0, people = 0, packed = 0;
  const dt = 1 / fps, every = Math.round(fps / 4);
  for (let f = 0; f < seconds * fps; f++) {
    layer.update(dt, camera, at); spacing.update(dt);
    if (f % every || f < 5 * fps) continue;
    samples++;
    const step = dt * every;
    const list = [];
    for (const p of layer.sample(100000, { exact: true })) if (p.walker !== 'shown' && !p.gone && p.wm + p.wf > 0.99 && (p.fade ?? 1) >= 1) list.push({ key: p.key, e: p.e, n: p.n });
    for (const a of made) if (!a.disposed && a.body) list.push({ key: a.id.replace(/^(walker|stander):/, ''), e: a.e + (a.spaceE ?? 0), n: a.n + (a.spaceN ?? 0) });
    const here = list.filter((p) => Math.hypot(p.e - at.e, p.n - at.n) < radius);
    people += here.length;
    const twins = new Set();
    for (let i = 0; i < here.length; i++) {
      seen.add(here[i].key);
      for (let j = i + 1; j < here.length; j++) {
        const a = here[i], b = here[j], d = Math.hypot(a.e - b.e, a.n - b.n);
        if (d > NEAR_M) continue;
        const k = a.key < b.key ? `${a.key}|${b.key}` : `${b.key}|${a.key}`;
        const ga = lookOf(a.key), gb = lookOf(b.key), same = partyKey(a.key, rows.get(a.key)) === partyKey(b.key, rows.get(b.key));
        const twin = glance.alike(ga, gb);
        // Abreast or nearly: how far their bodies' widths reach into one another.
        const into = (HALF_M[ga?.form] ?? 0.34) + (HALF_M[gb?.form] ?? 0.34) - d;
        const book = same ? own : near;
        const r = book.get(k) ?? book.set(k, { s: 0, twin, into: -9, intoS: 0, torsoS: 0, min: 9 }).get(k);
        r.s += step; r.min = Math.min(r.min, d); r.into = Math.max(r.into, into);
        if (into > 0.02) r.intoS += step;
        if (d < 0.55) r.torsoS += step;
        if (!same) { nearPairS += step; if (twin) { alikePairS += step; twins.add(a.key); twins.add(b.key); } }
      }
    }
    if (twins.size > 2) packed += step;
    each?.(f * dt, here, rows);
  }
  layer.dispose?.();
  const all = [...near.values()], mine = [...own.values()];
  const q = (list, x) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * x))] : null; };
  return { people: seen.size, meanInView: samples ? people / samples : 0, listed: rows.size, nearPairs: all.length, alikePairs: all.filter((r) => r.twin).length, nearPairS, alikePairS, packedS: packed,
    alikeShare: nearPairS ? alikePairS / nearPairS : 0, partyPairs: mine.length, partyAlike: mine.filter((r) => r.twin).length,
    partyTouchS: mine.reduce((s, r) => s + r.intoS, 0), partyS: mine.reduce((s, r) => s + r.s, 0), partyTorsoS: mine.reduce((s, r) => s + r.torsoS, 0), partyMin: q(mine.map((r) => r.min), 0), partyMinP10: q(mine.map((r) => r.min), 0.1),
    strangersTouchS: all.reduce((s, r) => s + r.intoS, 0), strangersTorsoS: all.reduce((s, r) => s + r.torsoS, 0), strangersMin: q(all.map((r) => r.min), 0), own, near, rows, looks };
}
export const brief = ({ own, near, rows, looks, ...r }) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(3) : v]));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const opt = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
  const seconds = +opt('--seconds', 120), hour = +opt('--hour', 16), date = opt('--date', '1871-10-08');
  for (const name of (opt('--stand', 'state,lake,clark')).split(',')) {
    const t0 = Date.now(), source = townOf({ hour, date });
    const r = passBy({ source, at: STANDS[name], seconds, hour, date });
    console.log(name, date, hour, JSON.stringify(brief(r)), `${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
}
