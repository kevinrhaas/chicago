// SPDX-License-Identifier: GPL-3.0-or-later
// What the town's horses, wheels and cars do to the street they are on: dust
// behind them on dry earth, spray and hoof marks when it is wet. One reading of
// the nearest few movers a frame (street-contacts.js) feeds both; each is one
// pooled draw, made the first time it is needed and idle the rest.
import { createStreetContacts } from './street-contacts.js';
import { createStreetEarth } from './street-earth.js';
import { CLAY_ALBEDO, createStreetDust } from './street-dust.js';
import { createWetCarriage } from './wet-carriage-1904.js';
import { clothWindAt, townWindScene } from './wind-gust.js';

/** The air at a hoof moves at about this share of the wind overhead. */
const NEAR_GROUND = .24;

/**
 * The sun's share at a point among the town's buildings, 0 or 1 (`near(e, n)` lists their
 * footprints). Read only when a puff rises, and once for each patch of road the size of a horse
 * until the sun has moved. The step is half a narrow alley.
 */
export function sunAmong(near, sun) {
  const known = new Map(), at = { x:0, y:0, z:0 };
  return (x, z) => {
    const s = sun();
    if (!near || !(s?.y > .02)) return 1;
    if (known.size > 64 || s.x*at.x + s.y*at.y + s.z*at.z < .9999) { known.clear(); at.x = s.x; at.y = s.y; at.z = s.z; }
    const key = (Math.floor(x/1.5)+65536)*262144 + Math.floor(z/1.5)+65536;
    let lit = known.get(key);
    if (lit === undefined) known.set(key, lit = reaches(x, z, s));
    return lit;
  };
  function reaches(x, z, s) {
    const flat = Math.hypot(s.x, s.z), climb = s.y / Math.max(flat, 1e-3), ue = s.x / flat, un = -s.z / flat;
    for (let d = 1.5; d <= 48 && d*climb < 30; d += 2.5) {
      const e = x + ue*d, n = -z + un*d;
      for (const b of near(e, n)) {
        if (b.isTree || !(b.h > d*climb)) continue;
        const de = e - b.e, dn = n - b.n;
        if (Math.abs(b.cos*de + b.sin*dn) < b.w/2 && Math.abs(b.sin*de - b.cos*dn) < b.d/2) return 0;
      }
    }
    return 1;
  }
}

const CORNERS = [[-1,-1], [1,-1], [-1,1], [1,1]];
/**
 * Everything that walks or rolls in the streets, as street-contacts.js movers, in one list
 * reused every frame: the driven teams, the 1871 horse cars and omnibuses, the saddle horses
 * and riders, the 1933 cars. Each getter may answer null until its layer is in.
 */
export function streetMovers({ teams = () => null, hauled = () => null, riding = () => null, cars = () => null }) {
  const list = [], kept = new WeakMap();
  const of = (id, root) => { let m = kept.get(root); if (!m) kept.set(root, m = { id, root }); list.push(m); };
  const car = v => {
    let m = kept.get(v);
    if (!m) kept.set(v, m = { id:`car:${v.id}`, car:true, rails:v.kind === 'streetcar', x:0, z:0, yaw:0, at:CORNERS.map(c => [0, 0, c[0]]) });
    const { e, n, u, v:w } = v.drawn;
    m.x = e; m.z = -n; m.y = v.y; m.yaw = Math.atan2(u, -w);
    for (let i = 0; i < 4; i++) {
      // Left of the way it goes is +x in its own frame, as for a team.
      const a = CORNERS[i][1]*v.length*.32, b = CORNERS[i][0]*(v.half-.16);
      m.at[i][0] = e + a*u - b*w; m.at[i][1] = -(n + a*w + b*u);
    }
    list.push(m);
  };
  return () => {
    list.length = 0;
    const t = teams();
    if (t) for (const a of t) if (a.visible && a.assembly?.root) of(a.id, a.assembly.root);
    hauled()?.hauled(list);
    const r = riding();
    if (r) {
      for (const h of r.horses) if (h.built) of(h.row.id, h.built.root);
      for (const h of r.riders) if (h.built) of(h.row.id, h.built.root);
    }
    const c = cars();
    if (c) for (const v of c) if (v.lod === 'near' && !v.parked) car(v);
    return list;
  };
}

/**
 * @param {object} o
 * @param {string} o.year
 * @param {THREE.Object3D} o.scene
 * @param {(e:number, n:number) => number} o.heightAt
 * @param {object} o.ground street-earth.js createStreetEarth's sources
 * @param {() => object[]} o.movers street-contacts.js
 * @param {object} o.world world.js (light, skyFill)
 * @param {(e:number, n:number) => object[]} [o.buildings]
 * @param {'full'|'balanced'|'light'} [o.tier] @param {boolean} [o.coarse] a phone, or a device saving memory
 */
export function createStreetTraces({ year, scene, heightAt, ground, movers, world, buildings = null, tier = 'full', coarse = false }) {
  const earth = createStreetEarth(ground), lit = { light:world.light, fill:world.skyFill, fillK:1 };
  const way = { x:0, y:1, z:0 };
  const sun = () => { const p = world.light.position, t = world.light.target.position, l = Math.hypot(p.x-t.x, p.y-t.y, p.z-t.z) || 1;
    way.x = (p.x-t.x)/l; way.y = (p.y-t.y)/l; way.z = (p.z-t.z)/l; return way; };
  const air = (x, z, out) => { const v = NEAR_GROUND*clothWindAt(x, z); out.x = v*townWindScene.x; out.z = v*townWindScene.y; };
  // Light draws no dust. Its teams still throw the little water they did.
  const dust = tier === 'light' ? null : createStreetDust({ albedo:String(year) === '1871' ? CLAY_ALBEDO : undefined, group:scene, heightAt, earth, coarse, air, sunAt:sunAmong(buildings, sun) });
  const spray = createWetCarriage({ group:scene, heightAt, earth, coarse, hoofSpray:String(year) !== '1904' });
  let raising = false, wetting = false, was = '';
  const contacts = createStreetContacts({ cap:coarse ? 2 : 4,
    hoof(...at) { if (raising) dust.hoof(...at); else if (wetting) spray.hoof(...at); },
    wheel(...at) { if (raising) dust.wheel(...at); else if (wetting) spray.wheel(...at); },
  });
  const state = { wet:0, puddles:0, snow:0, rain:0 };
  return {
    dust, spray, earth, contacts,
    /** Once a frame, after everything that moves has moved. */
    update(dt, eye, { wet = 0, puddles = 0, snow = 0, rain = 0, paused = false, hidden = false, reducedMotion = false } = {}) {
      if (hidden || reducedMotion) {
        if (was !== 'off') { dust?.clear(); contacts.reset(); spray.begin(0, { hidden:true }); was = 'off'; }
        return;
      }
      if (paused || !(dt > 0)) return; // what is in the air hangs there
      was = '';
      state.wet = wet; state.puddles = puddles; state.snow = snow; state.rain = rain;
      raising = dust?.begin(dt, state) ?? false;
      wetting = spray.begin(dt);
      if (raising || wetting) contacts.sync(dt, eye, movers(), raising ? dust.reach_m : spray.reach_m);
      else if (contacts.tracked) contacts.reset();
      if (dust) { lit.fillK = scene.environmentIntensity ?? 1; dust.finish(lit); }
      spray.finish(eye);
    },
    dispose() { contacts.reset(); dust?.dispose(); spray.dispose(); },
  };
}
