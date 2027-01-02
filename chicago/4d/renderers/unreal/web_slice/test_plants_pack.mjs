/** The packed plants of a tile, there and back (T-4699): node test_plants_pack.mjs [<export dir> <tile>] */
import fs from 'node:fs'; import path from 'node:path';
import { pack, unpack, TILE_M, FAR_BANDS, FAR_EYES_M, farBand, farSeen, midRings } from './plants_pack.js';
let bad = 0; const check = (what, ok) => { console.log(`${ok ? 'ok   ' : 'FAIL '} ${what}`); bad += !ok; };
const refuses = (what, f) => { let said = null; try { f(); } catch (e) { said = e.message; } check(`${what} is refused${said ? `: ${said}` : ''}`, said); };
const unit = (q) => { const l = Math.hypot(...q); return q.map((v) => v / l); };
let seed = 7; const r = (a, b) => { seed = (seed * 48271) % 2147483647; return a + (b - a) * seed / 2147483647; };
const shapes = [{ id: 'reed', band: 0 }, { id: 'never', band: 0 }, { id: 'head é', band: 1 }, { id: 'far', band: 1 }];
const made = Array.from({ length: 4000 }, (_, i) => { const a = r(0, Math.PI), head = i % 4 === 0, far = i % 5 === 1 && !head; return { ...(far ? { ring: [r(60, 175), r(54, 68)] } : {}), shape: head ? 2 : far ? 3 : 0, e: r(-200, 0), n: r(400, 600), up: r(-3, 9), turn: head ? unit([r(-1, 1), r(-1, 1), r(-1, 1), r(-1, 1)]) : [0, Math.sin(a), 0, Math.cos(a)], spread: r(0.1, 2), height: r(0.02, 3), tint: [r(0, 1.4), r(0, 1.4), 0] }; });

/** Each plant against the nearest of its shape; the worst difference of each kind. */
function compare(name, tile, bytes) {
  const back = unpack(bytes), left = new Map(), key = (id, e, n) => `${id},${Math.round(e * 4)},${Math.round(n * 4)}`; for (const p of back.plants) { const k = key(back.shapes[p.shape].id, p.e, p.n); if (!left.has(k)) left.set(k, []); left.get(k).push(p); }
  const worst = { place_m: 0, turn_deg: 0, spread: 0, height: 0, tint: 0, band: 0, ring_m: 0 }; let missing = 0;
  for (const p of tile.plants) {
    const id = tile.shapes[p.shape].id; let best = null, far = 0.004, of = null;
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (const q of left.get(key(id, p.e + x / 4, p.n + y / 4)) ?? []) { const dot = Math.min(1, Math.abs(p.turn.reduce((s, v, i) => s + v * q.turn[i], 0))), d = Math.hypot(p.e - q.e, p.n - q.n, p.up - q.up) + (1 - dot) * 1e-3 + Math.abs(p.height - q.height) * 1e-3; if (d < far) { far = d; best = q; of = left.get(key(id, p.e + x / 4, p.n + y / 4)); } }
    if (!best) { missing++; continue; } of.splice(of.indexOf(best), 1); const s = back.shapes[best.shape];
    worst.place_m = Math.max(worst.place_m, Math.hypot(p.e - best.e, p.n - best.n, p.up - best.up)); worst.turn_deg = Math.max(worst.turn_deg, 360 / Math.PI * Math.acos(Math.min(1, Math.abs(p.turn.reduce((t, v, i) => t + v * best.turn[i], 0)))));
    worst.spread = Math.max(worst.spread, Math.abs(p.spread - best.spread) / (s.spread[1] - s.spread[0] || 1)); worst.height = Math.max(worst.height, Math.abs(p.height - best.height) / (s.height[1] - s.height[0] || 1)); worst.tint = Math.max(worst.tint, ...p.tint.map((c, i) => Math.abs(c - best.tint[i]))); worst.ring_m = Math.max(worst.ring_m, ...(p.ring ?? best.ring ?? []).map((v, i) => Math.abs((p.ring?.[i] ?? 1e9) - (best.ring?.[i] ?? 1e9)))); worst.band = Math.max(worst.band, Math.abs(best.band - tile.shapes[p.shape].band));
  }
  check(`${name}: ${tile.plants.length} plants in, ${back.plants.length} out, ${missing} not found, ${(bytes.length / tile.plants.length).toFixed(1)} bytes a plant`, !missing && back.plants.length === tile.plants.length);
  check(`${name}: at worst ${(worst.place_m * 1000).toFixed(2)} mm, ${worst.turn_deg.toFixed(2)} degrees, ${(worst.spread * 100).toFixed(2)}% and ${(worst.height * 100).toFixed(2)}% of the shape's range, ${worst.tint.toFixed(4)} of tint`, worst.place_m < 0.0012 && worst.turn_deg < 0.75 && worst.spread < 0.003 && worst.height < 0.003 && worst.tint < 0.008 && !worst.band && worst.ring_m < 0.51);
}
const tile = { east: -200, north: 400, reach: [62, 25], shapes, plants: made }, bytes = pack(tile);
compare('made up', tile, bytes);
check('a shape nobody uses is left out', unpack(bytes).shapes.map((s) => s.id).join() === 'far,head é,reed');
check('the same plants in another order give the same bytes', Buffer.compare(Buffer.from(bytes), Buffer.from(pack({ ...tile, plants: [...made].reverse() }))) === 0);
refuses('a shape with a ring for some of its plants', () => pack({ ...tile, plants: [made[1], { ...made[1], ring: undefined }] }));
refuses('a plant of another tile', () => pack({ ...tile, plants: [{ ...made[0], e: 12 }] }));
refuses('a file cut short', () => unpack(bytes.subarray(0, bytes.length - 9)));
refuses('another kind of file', () => unpack(new Uint8Array(64)));
// The far prairie: every spot is seen by an eye that has all the cards there, and a ring tells its band and rank.
for (const b of FAR_BANDS.slice(1)) {
  const [lo, hi] = farSeen(b); let least = 99; for (let x = 0; x < FAR_EYES_M; x += 0.25) for (let y = 0; y < FAR_EYES_M; y += 0.25) { let n = 0; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const d = Math.hypot(i * FAR_EYES_M - x, j * FAR_EYES_M - y); n += d > lo + 0.01 && d < hi - 0.01; } least = Math.min(least, n); }
  check(`${b.kin}: each spot is seen by ${least} eyes or more, between ${lo} and ${hi} m`, least >= 2);
  const [got, rank] = farBand([b.outer - b.out_m * 0.3, 8, b.inner + b.in_m * 0.3, 8]); check(`${b.kin}: its ring tells it`, got === b && Math.abs(rank - 0.3) < 1e-6);
}
// The page keeps a ring as 32-bit numbers, so the last card of a band can come back a hair past it (1812 has one: 34 to 52.0000038 m).
for (const b of FAR_BANDS) for (const k of [0, 1]) { const ring = [...new Float32Array([b.outer - b.out_m * k + (k ? 4e-6 : 0), 8, b.inner + b.in_m * k, 8])]; check(`${b.kin ?? 'first'}: the ${k ? 'last' : 'first'} card of the band is one of it`, farBand(ring)[0] === b); }
// The middle cards: their distances are flora.js's own, and a text that says them otherwise, twice or not at all stops the export.
const web = fs.readFileSync(new URL('../../web/js/flora.js', import.meta.url), 'utf8'), rings = midRings(web), cell = 'cell: 1.55, perCell: 4';
check(`tufts go to ${rings.tufts.to_m} m and cards to ${rings.cards.to_m}, ${rings.cards.per_m2.toFixed(2)} to a square metre`, rings.tufts.to_m < rings.cards.to_m && rings.cards.plain_m < rings.tufts.to_m && Object.values({ ...rings.tufts, ...rings.cards }).every((v) => v > 0));
check('a finer lattice in flora.js is read as one', midRings(web.replace(cell, 'cell: 1.1, perCell: 4')).cards.per_m2 > rings.cards.per_m2 * 1.9);
refuses('a middle ring told otherwise', () => midRings(web.replace(cell, 'grid: 1.55, perCell: 4')));
refuses('a fade told twice', () => midRings(web + "\nband: Math.min(radius - 9.5, kind === 'near' ? 9 : 20)"));
refuses('a ring the web did not have', () => farBand([90, 8, 22, 8]));
refuses('a ring past the last card of its band', () => farBand([51.9, 8, 34.1, 8]));
const [dir, name] = process.argv.slice(2);
if (dir) {
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'MANIFEST.json'))), [i, j] = name.match(/^e(-?\d+)_n(-?\d+)$/).slice(1).map(Number), at = m.tiles[name].origin, reach = [62, 28, 140], real = { east: i * TILE_M, north: j * TILE_M, reach, shapes: [], plants: [] };
  for (const g of JSON.parse(fs.readFileSync(path.join(dir, 'tiles', name, 'instances.json'))).instances) { if (g.layer !== 'flora') continue; const gone = m.prototypes[g.prototype].gone_beyond_m; real.shapes.push({ id: g.prototype, band: gone > 100 ? 2 : gone > 28 ? 0 : 1 });
    for (const q of g.rows) real.plants.push({ shape: real.shapes.length - 1, e: at[0] + q[0], up: at[1] + q[1], n: -(at[2] + q[2]), turn: unit(q.slice(3, 7)), spread: q[7], height: q[8], tint: q.slice(10, 13) }); }
  compare(`${name} of ${path.basename(dir)}`, real, pack(real));
}
process.exit(bad ? 1 : 0);
