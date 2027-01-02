// SPDX-License-Identifier: GPL-3.0-or-later
// What a hoof or a wheel meets at a point of the drawn streets, read off the same
// records the streets, yards and trails are drawn from. `dust` is how much of it is
// loose dry earth (0 on planks, stone, asphalt, wood block and grass), `pool`
// whether rain-wet.js lets puddles lie there, `film` whether a wet shoe marks it.

const DUST_1835 = { graded_earth:1, worn_earth:1, light_worn_earth:.65, unworn_prairie:0 };
const YARD = { worn_earth:.85, trodden_earth:.7, road_earth:1 };
const DUST_1904 = { macadam:.45, earth_and_cinders:.8 };
const CELL = 32, SQUARE = 64;
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x-a)/(b-a))); return t*t*(3-2*t); };

/** Road lines filed on a grid. Each row { a, b, half, kind } in local E/N metres. */
export function roadIndex(rows) {
  const cells = new Map(), key = (i, j) => (i+32768)*65536 + j+32768;
  for (const r of rows) {
    const pad = r.half + 1, de = r.b[0]-r.a[0], dn = r.b[1]-r.a[1], len = Math.hypot(de, dn);
    if (!(len > 0) || !(r.half > 0)) continue;
    // Walk the line, rather than fill the whole box of a long diagonal.
    const seen = new Set();
    for (let s = 0; ; s = Math.min(len, s + CELL/2)) {
      const e = r.a[0] + de*s/len, n = r.a[1] + dn*s/len;
      for (let i = Math.floor((e-pad)/CELL); i <= Math.floor((e+pad)/CELL); i++)
        for (let j = Math.floor((n-pad)/CELL); j <= Math.floor((n+pad)/CELL); j++) {
          const k = key(i, j);
          if (seen.has(k)) continue;
          seen.add(k);
          const list = cells.get(k);
          if (list) list.push(r); else cells.set(k, [r]);
        }
      if (s >= len) break;
    }
  }
  return (e, n, hit) => {
    const list = cells.get(key(Math.floor(e/CELL), Math.floor(n/CELL)));
    if (list) for (const r of list) {
      const de = r.b[0]-r.a[0], dn = r.b[1]-r.a[1];
      const u = Math.min(1, Math.max(0, ((e-r.a[0])*de + (n-r.a[1])*dn) / (de*de + dn*dn)));
      const d = Math.hypot(e - r.a[0] - u*de, n - r.a[1] - u*dn);
      if (d <= r.half + .5) hit(r, 1 - ease(r.half-.5, r.half+.5, d));
    }
  };
}

const inside = (ring, e, n) => {
  let yes = false;
  for (let i = 0, j = ring.length-1; i < ring.length; j = i++) {
    const [ae, an] = ring[i], [be, bn] = ring[j];
    if ((an > n) !== (bn > n) && e < (be-ae)*(n-an)/(bn-an) + ae) yes = !yes;
  }
  return yes;
};

/**
 * @param {object} o each drawn source the scene has, or nothing
 * @param {object[]} [o.streets] data/streets records (1835)
 * @param {object} [o.yards] yards.js (treatmentAt, trailCover): 1812's fort road is a trail
 * @param {() => object[]} [o.cityRows] city-context.js streetRows (1871)
 * @param {object} [o.grid] @param {object} [o.surfaces] street-grid.js (1904)
 * @param {(e:number, n:number) => boolean} [o.decked] a bridge, a plank floor or a tunnel there
 * @param {(i:number, j:number) => {a,b,width_m}[]|null} [o.boards] the board crossings over the
 *   roadway that touch the 64 m square (i, j); null until they are in (city-context.js crossingsIn)
 * @returns {(e:number, n:number) => {dust:number, pool:boolean, film:boolean}} the same object each call
 */
export function createStreetEarth({ streets = [], yards = null, cityRows = null, grid = null, surfaces = null, decked = () => false, boards = null } = {}) {
  const out = { dust:0, pool:false, film:false };
  const lines = [];
  for (const s of streets) {
    const path = s.path_local_enu_m ?? [];
    for (let i = 1; i < path.length; i++) lines.push({ a:path[i-1], b:path[i], half:s.track_width_m/2, dust:DUST_1835[s.surface] ?? 0, kind:'earth' });
  }
  const town = lines.length ? roadIndex(lines) : null;
  let city = null;
  // Both filed while the year loads, not at a team's first step; asked again if they are not in yet.
  const fileCity = () => { const rows = cityRows?.(); if (rows?.length) city = roadIndex(rows.map(r => ({ a:r.a, b:r.b, half:r.width_m/2, surface:r.surface }))); };
  fileCity();
  boards?.(0, 0);
  const ways = [];
  for (const c of grid?.carriageways ?? []) ways.push({ rings:c.quads_local_m ?? [], m:surfaces?.carriageways?.[c.id]?.material });
  for (const a of grid?.alleys ?? []) ways.push({ rings:a.quads_local_m ?? [], m:surfaces?.alleys?.[a.id]?.material, alley:true });
  for (const w of ways) {
    const p = w.rings.flat();
    w.box = [Math.min(...p.map(q => q[0])), Math.max(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[1]))];
  }
  // The crossings, asked for once for each square a team comes to, and the last few kept.
  const squares = new Map();
  const onBoards = (e, n) => {
    const i = Math.floor(e/SQUARE), j = Math.floor(n/SQUARE), key = (i+32768)*65536 + j+32768;
    let list = squares.get(key);
    if (!list) {
      if (!(list = boards(i, j))) return false;
      if (squares.size >= 24) squares.clear();
      squares.set(key, list);
    }
    for (const { a, b, width_m } of list) {
      const de = b[0]-a[0], dn = b[1]-a[1], len = Math.hypot(de, dn) || 1;
      const u = ((e-a[0])*de + (n-a[1])*dn)/len, v = ((e-a[0])*dn - (n-a[1])*de)/len;
      if (u > 0 && u < len && Math.abs(v) < (width_m ?? 1.22)/2) return true;
    }
    return false;
  };
  let paved = false;
  const onTown = (r, k) => { if (r.dust > 0 && k > .3) { out.pool = out.film = true; out.dust = Math.max(out.dust, r.dust*k); } };
  const onCity = (r, k) => {
    if (!(k > .5)) return;
    out.film = true;
    if (r.surface === 'dirt') { out.pool = true; out.dust = 1; } else paved = true;
  };
  return (e, n) => {
    out.dust = 0; out.pool = out.film = false; paved = false;
    if (decked(e, n)) return out;
    if (yards) {
      const y = YARD[yards.treatmentAt?.(e, n)], t = yards.trailCover?.(e, n) ?? 0;
      if (y || t > .2) { out.pool = out.film = true; out.dust = Math.max(y ?? 0, Math.min(1, 1.3*t)); }
    }
    town?.(e, n, onTown);
    if (cityRows) {
      if (!city) fileCity();
      if (!city) return out;
      city(e, n, onCity);
      // The laid paving is drawn over the earth where two roadways cross.
      if (paved) { out.dust = 0; out.pool = false; }
    }
    for (const w of ways) {
      if (e < w.box[0] || e > w.box[1] || n < w.box[2] || n > w.box[3] || !w.rings.some(r => inside(r, e, n))) continue;
      out.film = true; out.pool ||= !w.alley;
      out.dust = Math.max(out.dust, DUST_1904[w.m] ?? 0);
    }
    if (boards && (out.dust > 0 || out.pool) && onBoards(e, n)) { out.dust = 0; out.pool = false; }
    return out;
  };
}
