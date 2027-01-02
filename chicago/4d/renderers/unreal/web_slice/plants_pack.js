/**
 * plants_pack.js: the ground plants of one tile as a packed file (T-4699), and the way back.
 *
 * A year has tens of millions of plants, so an engine is given them this way and stands up only
 * those near the visitor (Source/Chicago4D/ChicagoPlants.cpp reads the same bytes). Places, turns
 * and sizes are the web's own, in the web's axes: metres east, north and up. Little endian:
 *
 *   u32 'CHPL', u32 2; i32 east, north of the south-west corner; i32 cells to a side, metres to a cell;
 *   u32 bands, u32 shapes; f32 reach of each band, metres;
 *   a shape:  u32 length, its name in UTF-8; f32 spread least, most; f32 height least, most; f32 tint most; u32 1 it leans, 2 it has a ring
 *   a patch (band by band, then row by row from the south-west):  u32 where, u32 bytes, u32 plants
 *   a patch's bytes:  f32 its lowest foot, u32 runs; a run: u16 shape, u16 plants; then the plants, run by run:
 *     u16 east, u16 north in the cell; u16 millimetres over the lowest foot; the turn (u8 round the upright,
 *     or u32 where the shape leans); u8 spread, u8 height between the shape's least and most; 3 x u8 tint, as its root;
 *     where the shape has a ring, u8 metres to which it shows and u8 metres from which
 */
const MAGIC = 0x4C504843, PLACE = 65535;
export const TILE_M = 200, SIDE = 10, CELL_M = TILE_M / SIDE;

/*
 * The far prairie. Past its near tufts the web stands a clump here and there that turns its face to the visitor, each on a ring of
 * its own: it shows from `inner` + `in_m` x its rank to `outer` - `out_m` x its rank (flora.js, TUNE.far.bands and farSlot). The
 * first of the web's three bands is left out: one wide clump to 11.6 m2 among some twenty cards, and no few eyes see all of it. The numbers are
 * the web's and every card's ring is held against them: one that fits none stops the export.
 */
export const FAR = 'flora-far';
export const FAR_BANDS = [{ inner: 16, in_m: 10, outer: 62, out_m: 30 }, { kin: 'wide', inner: 44, in_m: 24, outer: 175, out_m: 92 }, { kin: 'between', inner: 22, in_m: 12, outer: 88, out_m: 36 }];
/** Metres over which a card comes and goes. */
export const FAR_FADE_M = 8;
/** An eye has every card of a band, whatever its rank, only between these two distances; eyes this far apart leave no spot unseen. */
export const FAR_EYES_M = 32, farSeen = (b) => [b.inner + b.in_m + 0.1, b.outer - b.out_m - 0.1];
/** Which band a card's ring belongs to, and its rank there. */
export function farBand([outer, fade, inner, fadeIn]) {
  for (const b of FAR_BANDS) { const rank = (inner - b.inner) / b.in_m; if (rank > -1e-4 && rank < 1 + 1e-4 && Math.abs(b.outer - b.out_m * rank - outer) < 1e-2 && fade === FAR_FADE_M && fadeIn === FAR_FADE_M) return [b, rank]; }
  throw new Error(`the web stands a far card from ${inner} to ${outer} m, which is none of its bands as we know them`);
}

/*
 * The middle cards. Among its tufts the web stands a lattice of cards that turn to the visitor; the tufts end at the middle ring's
 * ragged edge and the cards go on alone. `tufts` and `cards`: metres to which they show, and over how many they fade; `ragged`, by
 * how much one card's edge may lie off that; `plain_m`, where the card's fine form has half gone over to its plain one.
 */
export const MID = 'flora-mid';
/** These distances out of flora.js itself: each is there once, or the export stops. */
export function midRings(text) {
  const from = text.indexOf('\nconst TUNE = {'), own = text.slice(from, text.indexOf('\n};', from)); if (from < 0) throw new Error('flora.js: no TUNE');
  const one = (what, where, re) => { const m = [...where.matchAll(re)]; if (m.length !== 1) throw new Error(`flora.js: ${what} is there ${m.length} times, not once`); return m[0].slice(1).map(Number); }, n = '([\\d.]+)', say = (s) => new RegExp(s.replaceAll('#', n), 'gm');
  const [radius, cell, perCell, band, fringe] = one('the middle ring', own, say('^  mid: \\{ inner: [\\d.]+, radius: #, cell: #, perCell: #, band: #, innerBand: [\\d.]+, fringe: #,')), [step] = one('the step of the rings', own, say('^  step: \\{ near: #,'));
  const [last] = one('the first far band', own, say('^    bands: \\[\\n +\\{ inner: [\\d.]+, innerRamp: [\\d.]+, radius: #,')), [, less, near, mid] = one('the fade of what is carried on', text, say('band: Math\\.min\\((radius) - #, kind === \'near\' \\? # : #\\)')), [most] = one('the ragged edge of what is carried on', text, say('const carryFringe = Math\\.min\\(#, original\\.fringe\\);'));
  one('how far each is carried on', text, /const radius = kind === 'near' \? tune\.mid\.radius \+ tune\.mid\.fringe : tune\.far\.bands\[0\]\.radius;/g);
  const tufts = radius + fringe; return { tufts: { to_m: tufts, over_m: Math.min(tufts - less, near) }, cards: { to_m: last, over_m: Math.min(last - less, mid), ragged_m: Math.min(most, fringe), plain_m: radius - step - band / 2, per_m2: perCell / cell ** 2 } };
}

const part = (v, lo, hi) => (hi > lo ? Math.round(255 * Math.min(1, Math.max(0, (v - lo) / (hi - lo)))) : 0);
function turnOf([x, y, z, w]) {   // unit quaternion -> largest part, and the other three
  const q = [x, y, z, w], k = q.reduce((m, v, i) => (Math.abs(v) > Math.abs(q[m]) ? i : m), 0), s = q[k] < 0 ? -1 : 1; let v = k, shift = 20, out = 0;
  for (let i = 0; i < 4; i++) { if (i === k) continue; out |= Math.round((Math.min(1, Math.max(-1, q[i] * s * Math.SQRT2)) + 1) / 2 * 1023) << shift; shift -= 10; }
  return ((v << 30) | out) >>> 0;
}

/** plants: [{ shape, e, n, up, turn: [x, y, z, w], spread, height, tint: [r, g, b] }], all inside the tile.
 *  shapes: [{ id, band }]; reach: metres for each band. Returns the file's bytes; the same plants in any order give the same bytes. */
export function pack({ east, north, reach, shapes, plants }) {
  const list = shapes.map((s, i) => ({ ...s, was: i, spread: [Infinity, -Infinity], height: [Infinity, -Infinity], tint: 0, leans: 0, ring: null, plants: 0 }));
  const cells = new Map();
  for (const p of plants) {
    const s = list[p.shape], x = Math.min(SIDE - 1, Math.floor((p.e - east) / CELL_M)), y = Math.min(SIDE - 1, Math.floor((p.n - north) / CELL_M));
    if (!s || x < 0 || y < 0 || p.e > east + TILE_M || p.n > north + TILE_M) throw new Error(`a plant at ${p.e}, ${p.n} does not belong to the tile at ${east}, ${north}`);
    s.plants++; s.spread = [Math.min(s.spread[0], p.spread), Math.max(s.spread[1], p.spread)]; s.height = [Math.min(s.height[0], p.height), Math.max(s.height[1], p.height)];
    s.tint = Math.max(s.tint, ...p.tint); if (Math.abs(p.turn[0]) > 1e-4 || Math.abs(p.turn[2]) > 1e-4) s.leans = 1;
    if (s.ring !== null && s.ring !== !!p.ring) throw new Error(`${s.id} stands both with a ring and without one`); s.ring = !!p.ring;
    const k = (s.band * SIDE + y) * SIDE + x; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(p);
  }
  const used = list.filter((s) => s.plants).sort((a, b) => (a.id < b.id ? -1 : 1)), at = new Map(used.map((s, i) => [s.was, i])), text = new TextEncoder(), names = used.map((s) => text.encode(s.id));
  const patches = reach.length * SIDE * SIDE, head = 32 + reach.length * 4 + names.reduce((n, b) => n + 4 + b.length + 24, 0) + patches * 12;
  const sorted = new Map([...cells].map(([k, v]) => { const f = v.map((p) => [at.get(p.shape), p]); f.sort((a, b) => a[0] - b[0] || a[1].e - b[1].e || a[1].n - b[1].n || a[1].up - b[1].up); return [k, f]; }));
  let size = head; for (const v of sorted.values()) size += 8 + 4 * new Set(v.map((x) => x[0])).size + v.reduce((n, [s]) => n + (used[s].leans ? 15 : 12) + (used[s].ring ? 2 : 0), 0);
  const out = new Uint8Array(size), d = new DataView(out.buffer); let o = 0; const u32 = (v) => { d.setUint32(o, v, true); o += 4; }, i32 = (v) => { d.setInt32(o, v, true); o += 4; }, f32 = (v) => { d.setFloat32(o, v, true); o += 4; }, u16 = (v) => { d.setUint16(o, v, true); o += 2; }, u8 = (v) => { out[o++] = v; };
  u32(MAGIC); u32(2); i32(east); i32(north); i32(SIDE); i32(CELL_M); u32(reach.length); u32(used.length); reach.forEach(f32);
  used.forEach((s, i) => { u32(names[i].length); out.set(names[i], o); o += names[i].length; f32(s.spread[0]); f32(s.spread[1]); f32(s.height[0]); f32(s.height[1]); f32(s.tint); u32(s.leans | (s.ring ? 2 : 0)); });
  let table = o; o = head;
  for (let k = 0; k < patches; k++) {
    const v = sorted.get(k), from = o;
    if (v) {
      const foot = Math.fround(Math.min(...v.map((x) => x[1].up)) - 0.0005), runs = []; for (const [s] of v) { if (runs.at(-1)?.[0] !== s || runs.at(-1)[1] === 65535) runs.push([s, 0]); runs.at(-1)[1]++; }
      if (runs.length !== new Set(v.map((x) => x[0])).size) throw new Error(`more than 65,535 plants of one shape in one cell of the tile at ${east}, ${north}`);
      f32(foot); u32(runs.length); for (const [s, n] of runs) { u16(s); u16(n); }
      const x = east + (k % SIDE) * CELL_M, y = north + (Math.floor(k / SIDE) % SIDE) * CELL_M;
      for (const [i, p] of v) {
        const s = used[i], up = Math.round((p.up - foot) * 1000); if (up > PLACE) throw new Error(`the ground falls more than 65 m within a cell of the tile at ${east}, ${north}`);
        u16(Math.round((p.e - x) / CELL_M * PLACE)); u16(Math.round((p.n - y) / CELL_M * PLACE)); u16(Math.max(0, up));
        if (s.leans) u32(turnOf(p.turn)); else u8(Math.round(2 * Math.atan2(p.turn[1], p.turn[3]) / (2 * Math.PI) * 256) & 255);
        u8(part(p.spread, ...s.spread)); u8(part(p.height, ...s.height)); for (const c of p.tint) u8(Math.round(255 * Math.sqrt(s.tint > 0 ? Math.max(0, c) / Math.fround(s.tint) : 0)));
        if (s.ring) for (const v of p.ring) { if (!(v >= 0 && v <= 255)) throw new Error(`a ring of ${v} m does not fit`); u8(Math.round(v)); }
      }
    }
    d.setUint32(table, v ? from : 0, true); d.setUint32(table + 4, o - from, true); d.setUint32(table + 8, v?.length ?? 0, true); table += 12;
  }
  if (o !== size) throw new Error(`${o} bytes written of ${size}`); return out;
}

/** The plants of a packed file, for a check: { east, north, reach, shapes, plants }. */
export function unpack(bytes) {
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); let o = 0; const u32 = () => { o += 4; return d.getUint32(o - 4, true); }, i32 = () => { o += 4; return d.getInt32(o - 4, true); }, f32 = () => { o += 4; return d.getFloat32(o - 4, true); }, u16 = () => { o += 2; return d.getUint16(o - 2, true); }, u8 = () => d.getUint8(o++);
  if (u32() !== MAGIC || u32() !== 2) throw new Error('not a plants file of version 2');
  const east = i32(), north = i32(), side = i32(), cell = i32(), bands = u32(), n = u32(), reach = Array.from({ length: bands }, f32);
  const shapes = Array.from({ length: n }, () => { const l = u32(), id = new TextDecoder().decode(bytes.subarray(o, o + l)); o += l; return { id, spread: [f32(), f32()], height: [f32(), f32()], tint: f32(), ...((how) => ({ leans: how & 1, ring: how >> 1 }))(u32()) }; });
  const table = Array.from({ length: bands * side * side }, () => [u32(), u32(), u32()]), plants = [];
  table.forEach(([at, size, count], k) => {
    if (!count) return; o = at; const foot = f32(), runs = Array.from({ length: u32() }, () => [u16(), u16()]), x = east + (k % side) * cell, y = north + (Math.floor(k / side) % side) * cell; let seen = 0;
    for (const [i, m] of runs) for (let j = 0; j < m; j++, seen++) {
      const s = shapes[i], e = x + u16() / PLACE * cell, north_ = y + u16() / PLACE * cell, up = foot + u16() / 1000; let turn;
      if (s.leans) { const v = u32(), most = v >>> 30; let shift = 20, rest = 1; turn = [0, 0, 0, 0]; for (let q = 0; q < 4; q++) { if (q === most) continue; turn[q] = (((v >>> shift) & 1023) / 1023 * 2 - 1) * Math.SQRT1_2; rest -= turn[q] ** 2; shift -= 10; } turn[most] = Math.sqrt(Math.max(0, rest)); }
      else { const a = u8() / 256 * Math.PI; turn = [0, Math.sin(a), 0, Math.cos(a)]; }
      const grade = (r) => r[0] + (r[1] - r[0]) * u8() / 255, spread = grade(s.spread), height = grade(s.height); plants.push({ shape: i, band: Math.floor(k / (side * side)), e, n: north_, up, turn, spread, height, tint: [0, 0, 0].map(() => (u8() / 255) ** 2 * s.tint), ...(s.ring ? { ring: [u8(), u8()] } : {}) });
    }
    if (seen !== count || o !== at + size) throw new Error(`patch ${k} does not hold what its table says`);
  });
  return { east, north, reach, shapes, plants };
}
