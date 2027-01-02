#!/usr/bin/env node
// T-3910: a repeating picture's positions near nought look the same and keep every triangle in its place.
import { stepOf, nearNought, oneCorner, strayed, toHorizon, colourUnderCut } from './texture_positions.js';
let bad = 0; const check = (what, ok) => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`); if (!ok) bad++; };
const R = 10497, M = 33648, CLAMP = 33071;
check('a plain repeat moves by one', stepOf([{ scale: 1, wrap: R }]).step === 1);
check('a picture laid a quarter as close moves by four', stepOf([{ scale: 0.25, wrap: R }, { scale: 1, wrap: R }]).step === 4);
check('a mirrored picture moves by two', stepOf([{ scale: 1, wrap: M }]).step === 2);
check('a picture that does not repeat is not moved', stepOf([{ scale: 1, wrap: CLAMP }]) === null);
check('a picture laid 0.833333 as close moves by one of its own repeats', Math.abs(stepOf([{ scale: 0.833333, wrap: R }]).step * 0.833333 - 1) < 1e-12);
check('two pictures that never repeat together are not moved', stepOf([{ scale: Math.PI, wrap: R }, { scale: 1, wrap: R }]) === null);
// A walk of 200 quads, three repeats each, from 4,000 repeats out, as 1871's plank walks lie.
const n = 201, d = { P: new Float32Array(n * 6), N: new Float32Array(n * 6), UV: new Float32Array(n * 4), UV1: null, C: new Uint16Array(n * 8), I: new Uint32Array((n - 1) * 6) };
for (let i = 0; i < n; i++) for (const s of [0, 1]) { const v = i * 2 + s; d.P.set([i, 0, s], v * 3); d.N.set([0, 1, 0], v * 3); d.UV.set([4000 + i * 3 + 0.25, 900 + s], v * 2); d.C.set([v, 0, 0, 65535], v * 4); }
for (let i = 0; i < n - 1; i++) { const v = i * 2; d.I.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], i * 6); }
const half = (x) => { if (!x) return 0; const e = Math.floor(Math.log2(Math.abs(x))), u = 2 ** (Math.max(e, -14) - 10); return Math.round(x / u) * u; };
const worst = (m) => { let w = 0; for (let q = 0; q < m.I.length; q++) for (const c of [0, 1]) { const want = d.UV[d.I[q] * 2 + c], got = half(m.UV[m.I[q] * 2 + c]), off = Math.abs(want - got); w = Math.max(w, Math.abs(off - Math.round(off))); } return w; };
const one = { step: 1, scale: 1 }, o = nearNought(d, [one, one]);
check('as it was, 16 bits lose a quarter of a repeat', worst(d) >= 0.24);
check('near nought they keep it to a hundredth', worst(o) < 0.01);
check('every triangle is near nought, and none was', strayed(o, [one, one]) === 0 && strayed(d, [one, one]) === d.I.length / 3);
check('every corner stays in its place, with its colour', d.I.length === o.I.length && [...d.I].every((v, q) => [0, 1, 2].every((c) => d.P[v * 3 + c] === o.P[o.I[q] * 3 + c]) && d.C[v * 4] === o.C[o.I[q] * 4]));
check('few corners are written twice', o.P.length < d.P.length * 1.5);
check('a mesh already near nought is the same object', nearNought(o, [one, one]) === o);
const u = nearNought(d, [null, one]); check('an axis that does not repeat stays', u.UV[u.I[0] * 2] === d.UV[0]);
const close = { step: 1 / 0.833333, scale: 0.833333 }, w = nearNought(d, [close, close]);
check('a scaled picture lies on the same place of itself', [...d.I].every((v, q) => [0, 1].every((c) => { const off = (d.UV[v * 2 + c] - w.UV[w.I[q] * 2 + c]) * 0.833333; return Math.abs(off - Math.round(off)) < 1e-3; })) && strayed(w, [close, close]) === 0);
// A sheet of 200 by 400 m, one side 2 m high, carried to the horizon.
const sheet = { P: [], N: [], UV: [], I: [] };
for (let z = 0; z < 3; z++) for (let x = 0; x < 3; x++) { sheet.P.push(x * 100 - 50, z ? 0 : 2, z * 200); sheet.N.push(0, 1, 0); sheet.UV.push(x / 2, z / 2); }
for (let z = 0; z < 2; z++) for (let x = 0; x < 2; x++) { const v = z * 3 + x; sheet.I.push(v, v + 3, v + 1, v + 1, v + 3, v + 4); }
const carried = (heights) => {
  const P = Float32Array.from(sheet.P); heights.forEach((y, i) => { P[i * 3 + 1] = y; });
  const h = toHorizon({ P, N: Float32Array.from(sheet.N), UV: Float32Array.from(sheet.UV), I: Uint32Array.from(sheet.I) }); let area = 0, over = 0;
  for (let t = 0; t < h.I.length; t += 3) { const [p, q, r] = [0, 1, 2].map((c) => h.I[t + c] * 3), up = (h.P[q + 2] - h.P[p + 2]) * (h.P[r] - h.P[p]) - (h.P[q] - h.P[p]) * (h.P[r + 2] - h.P[p + 2]); area += up / 2; if (up <= 0) over++; }
  return { h, over, area }; };
const whole = 400e3 * 800e3 - 200 * 400, near = (x, want) => Math.abs(x - want) < 1e6;
const hills = carried([2, 2, 2, 0, 0, 0, 0, 0, 0]), lake = carried([0, 0, 0, 0, 0, 0, 0, 0, 0]), shore = carried([1, 1, 1, 1, 1, -3, 1, 1, -3]);
check('the way to the horizon closes round the sheet, faces up and leaves the sheet itself free', hills.over === 0 && near(hills.area, whole));
check('it keeps the height of the rim it starts from', Math.max(...hills.h.P.filter((_, i) => i % 3 === 1)) === 2 && Math.min(...hills.h.P.filter((_, i) => i % 3 === 1)) === 0);
check('a level sheet goes on from its four corners', lake.over === 0 && near(lake.area, whole) && lake.h.I.length < hills.h.I.length);
check('ground under water at the rim is not carried', shore.over === 0 && shore.area < whole * 0.9 && Math.min(...shore.h.P.filter((_, i) => i % 3 === 1)) === -3);
// Two rings of a garden's ridge lie in one another; a cornice's do too, and its shader is told by aCorn which of them goes out.
const list = (...rows) => ({ itemSize: rows[0].length, getComponent: (i, k) => rows[i][k] });
const ridge = { position: list([1, 0, 0], [1, 0, 0]), normal: list([1, 0, 0], [1, 0, 0]), color: list([.2, .1, 0], [.3, .2, .1]), aGardenWind: list([0], [0]) };
check('two corners alike in all but their colour are one, and no shader parts them', oneCorner(ridge, 0, 1));
check('a number of its own is enough to part them', !oneCorner({ ...ridge, aCorn: list([0, 0], [0, 1]) }, 0, 1) && !oneCorner({ ...ridge, aGardenWind: list([0], [1]) }, 0, 1));
check('corners in two places are two', !oneCorner({ ...ridge, position: list([1, 0, 0], [1, 0.001, 0]) }, 0, 1));
// A made-up cut-out picture, 8 x 4, black where it does not show, with two smaller copies that keep their colour: only what does not show may change.
{
  const W = 8, H = 4, leaf = new Uint8Array(W * H * 4), put = (px, w, x, y, v) => px.set(v, (y * w + x) * 4), at = (px, w, x, y) => [...px.slice((y * w + x) * 4, (y * w + x) * 4 + 4)].join();
  put(leaf, W, 0, 0, [90, 120, 40, 255]); put(leaf, W, 1, 0, [0, 0, 0, 1]); put(leaf, W, 5, 3, [80, 110, 30, 200]);
  const half = { w: 4, h: 2, px: new Uint8Array(4 * 2 * 4) }, least = { w: 2, h: 1, px: Uint8Array.of(70, 100, 20, 60, 60, 90, 10, 50) }; put(half.px, 4, 0, 0, [88, 118, 38, 130]); put(half.px, 4, 1, 0, [9, 9, 9, 0]);
  const kept = leaf.slice(), filled = colourUnderCut(leaf, W, H, [half, least]), pixels = Array.from({ length: W * H }, (_, i) => i * 4);
  check('a pixel that does not show takes the colour of the finest copy that has something there', at(filled, W, 1, 1) === '88,118,38,0');
  check('a copy with nothing to show there is passed over, whatever colour it has', at(filled, W, 2, 0) === '70,100,20,0' && at(filled, W, 7, 0) === '60,90,10,0');
  check('no alpha changes, and no pixel that shows, be it ever so faint', pixels.every((i) => filled[i + 3] === kept[i + 3] && (!kept[i + 3] || [0, 1, 2].every((c) => filled[i + c] === kept[i + c]))) && at(filled, W, 1, 0) === '0,0,0,1');
  check('the picture that was read is left as it was', leaf.every((v, i) => v === kept[i]));
  check('without a copy that shows anything the picture is handed back itself', colourUnderCut(leaf, W, H, []) === leaf && colourUnderCut(leaf, W, H, [{ w: 1, h: 1, px: Uint8Array.of(5, 5, 5, 0) }]) === leaf);
}
process.exit(bad ? 1 : 0);
