/** The packed plants of a tile, there and back (T-4699): node test_plants_pack.mjs [<export dir> <tile>] */
import fs from 'node:fs'; import path from 'node:path';
import { pack, unpack, TILE_M } from './plants_pack.js';
let bad = 0; const check = (what, ok) => { console.log(`${ok ? 'ok   ' : 'FAIL '} ${what}`); bad += !ok; };
const refuses = (what, f) => { let said = null; try { f(); } catch (e) { said = e.message; } check(`${what} is refused${said ? `: ${said}` : ''}`, said); };
const unit = (q) => { const l = Math.hypot(...q); return q.map((v) => v / l); };
let seed = 7; const r = (a, b) => { seed = (seed * 48271) % 2147483647; return a + (b - a) * seed / 2147483647; };
const shapes = [{ id: 'reed', band: 0 }, { id: 'never', band: 0 }, { id: 'head é', band: 1 }];
const made = Array.from({ length: 4000 }, (_, i) => { const a = r(0, Math.PI), head = i % 4 === 0; return { shape: head ? 2 : 0, e: r(-200, 0), n: r(400, 600), up: r(-3, 9), turn: head ? unit([r(-1, 1), r(-1, 1), r(-1, 1), r(-1, 1)]) : [0, Math.sin(a), 0, Math.cos(a)], spread: r(0.1, 2), height: r(0.02, 3), tint: [r(0, 1.4), r(0, 1.4), 0] }; });

/** Each plant against the nearest of its shape; the worst difference of each kind. */
function compare(name, tile, bytes) {
  const back = unpack(bytes), left = new Map(), key = (id, e, n) => `${id},${Math.round(e * 4)},${Math.round(n * 4)}`; for (const p of back.plants) { const k = key(back.shapes[p.shape].id, p.e, p.n); if (!left.has(k)) left.set(k, []); left.get(k).push(p); }
  const worst = { place_m: 0, turn_deg: 0, spread: 0, height: 0, tint: 0, band: 0 }; let missing = 0;
  for (const p of tile.plants) {
    const id = tile.shapes[p.shape].id; let best = null, far = 0.004, of = null;
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (const q of left.get(key(id, p.e + x / 4, p.n + y / 4)) ?? []) { const dot = Math.min(1, Math.abs(p.turn.reduce((s, v, i) => s + v * q.turn[i], 0))), d = Math.hypot(p.e - q.e, p.n - q.n, p.up - q.up) + (1 - dot) * 1e-3 + Math.abs(p.height - q.height) * 1e-3; if (d < far) { far = d; best = q; of = left.get(key(id, p.e + x / 4, p.n + y / 4)); } }
    if (!best) { missing++; continue; } of.splice(of.indexOf(best), 1); const s = back.shapes[best.shape];
    worst.place_m = Math.max(worst.place_m, Math.hypot(p.e - best.e, p.n - best.n, p.up - best.up)); worst.turn_deg = Math.max(worst.turn_deg, 360 / Math.PI * Math.acos(Math.min(1, Math.abs(p.turn.reduce((t, v, i) => t + v * best.turn[i], 0)))));
    worst.spread = Math.max(worst.spread, Math.abs(p.spread - best.spread) / (s.spread[1] - s.spread[0] || 1)); worst.height = Math.max(worst.height, Math.abs(p.height - best.height) / (s.height[1] - s.height[0] || 1)); worst.tint = Math.max(worst.tint, ...p.tint.map((c, i) => Math.abs(c - best.tint[i]))); worst.band = Math.max(worst.band, Math.abs(best.band - tile.shapes[p.shape].band));
  }
  check(`${name}: ${tile.plants.length} plants in, ${back.plants.length} out, ${missing} not found, ${(bytes.length / tile.plants.length).toFixed(1)} bytes a plant`, !missing && back.plants.length === tile.plants.length);
  check(`${name}: at worst ${(worst.place_m * 1000).toFixed(2)} mm, ${worst.turn_deg.toFixed(2)} degrees, ${(worst.spread * 100).toFixed(2)}% and ${(worst.height * 100).toFixed(2)}% of the shape's range, ${worst.tint.toFixed(4)} of tint`, worst.place_m < 0.0012 && worst.turn_deg < 0.75 && worst.spread < 0.003 && worst.height < 0.003 && worst.tint < 0.008 && !worst.band);
}
const tile = { east: -200, north: 400, reach: [62, 25], shapes, plants: made }, bytes = pack(tile);
compare('made up', tile, bytes);
check('a shape nobody uses is left out', unpack(bytes).shapes.map((s) => s.id).join() === 'head é,reed');
check('the same plants in another order give the same bytes', Buffer.compare(Buffer.from(bytes), Buffer.from(pack({ ...tile, plants: [...made].reverse() }))) === 0);
refuses('a plant of another tile', () => pack({ ...tile, plants: [{ ...made[0], e: 12 }] }));
refuses('a file cut short', () => unpack(bytes.subarray(0, bytes.length - 9)));
refuses('another kind of file', () => unpack(new Uint8Array(64)));
const [dir, name] = process.argv.slice(2);
if (dir) {
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'MANIFEST.json'))), [i, j] = name.match(/^e(-?\d+)_n(-?\d+)$/).slice(1).map(Number), at = m.tiles[name].origin, reach = [62, 28, 140], real = { east: i * TILE_M, north: j * TILE_M, reach, shapes: [], plants: [] };
  for (const g of JSON.parse(fs.readFileSync(path.join(dir, 'tiles', name, 'instances.json'))).instances) { if (g.layer !== 'flora') continue; const gone = m.prototypes[g.prototype].gone_beyond_m; real.shapes.push({ id: g.prototype, band: gone > 100 ? 2 : gone > 28 ? 0 : 1 });
    for (const q of g.rows) real.plants.push({ shape: real.shapes.length - 1, e: at[0] + q[0], up: at[1] + q[1], n: -(at[2] + q[2]), turn: unit(q.slice(3, 7)), spread: q[7], height: q[8], tint: q.slice(10, 13) }); }
  compare(`${name} of ${path.basename(dir)}`, real, pack(real));
}
process.exit(bad ? 1 : 0);
