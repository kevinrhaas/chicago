// Prove the stream detector on made-up frames: it must flag each kind of bad frame,
// name it, and stay quiet on fast camera motion, dark doorways and letterboxing.
//   node test_frame_faults.mjs
import assert from 'node:assert/strict';
import { FrameJudge } from './frame_faults.js';

const W = 1280, H = 720;
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
// A street of sharp-edged houses with windows, doors (black) and a sky, 4000 px wide.
const town = new Uint8Array(4000 * H).fill(205);
const box = (x, y, w, h, v) => { for (let j = Math.max(0, y); j < Math.min(H, y + h); j++) town.fill(v, j * 4000 + Math.max(0, x), j * 4000 + Math.min(4000, x + w)); };
box(0, 520, 4000, 200, 110);
for (let x = 0; x < 3900;) {
  const w = 90 + Math.floor(rnd() * 200), h = 120 + Math.floor(rnd() * 260), top = 540 - h, wall = 60 + Math.floor(rnd() * 130);
  box(x, top, w, h, wall);
  for (let wy = top + 20; wy < 480; wy += 55) for (let wx = x + 14; wx < x + w - 24; wx += 41) box(wx, wy, 17, 29, 35 + Math.floor(rnd() * 40));
  box(x + (w >> 1), 487, 32, 53, 12);
  x += w + Math.floor(rnd() * 40);
}
for (let i = 0; i < town.length; i++) town[i] += Math.floor(rnd() * 7);

const view = (at) => { const f = new Uint8Array(W * H); for (let j = 0; j < H; j++) f.set(town.subarray(j * 4000 + at, j * 4000 + at + W), j * W); return f; };
const fill = (f, x, y, w, h, v) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) f[j * W + i] = typeof v === 'function' ? v(i, j) : v; };
const pan = (n, speed) => Array.from({ length: n }, (_, i) => view(Math.round(200 + (Math.sin(i / 25) * 0.5 + 0.5) * speed * 25)));
const run = (frames) => { const j = new FrameJudge(W, H), v = []; for (const f of frames) { const r = j.push(f, W); if (r) v.push(r); } v.push(j.finish()); return v; };
const faultsOf = (v) => v.map((r, i) => [i, r.fault]).filter((r) => r[1]);

for (const speed of [0, 6, 40, 100]) assert.deepEqual(faultsOf(run(pan(90, speed))), [], `clean pan at ${speed} px a frame`);

// A dark roof edge dropping 1 px in 38 looks like a sideways jump on every line it crosses,
// or on every third line when the game draws small and scales up.
for (const rise of [1, 3]) {
  const roofs = pan(60, 40); roofs.forEach((f, k) => { for (let i = 0; i < W; i++) { const top = 200 + rise * Math.floor((i + 37 * k) % 1300 / (38 * rise)); for (let j = top; j < top + 60; j++) f[j * W + i] = 45; } });
  assert.deepEqual(faultsOf(run(roofs)), [], `a shallow roof edge in ${rise} px steps is not a tear`);
}

// The shadow under an eave as it comes into view for one frame: long and black, but its edge slants.
const eaves = pan(60, 40); for (const at of [20, 41]) for (let i = 300; i < 900; i++) for (let j = 0; j < 7 + (i - 300) / 100; j++) eaves[at][j * W + i] = 16;
assert.deepEqual(faultsOf(run(eaves)), [], 'a shadow under an eave is not a black strip');

const letterboxed = pan(60, 40); for (const f of letterboxed) { fill(f, 0, 0, W, 60, 16); fill(f, 0, H - 60, W, 60, 16); }
const boxed = run(letterboxed);
assert.deepEqual(faultsOf(boxed), [], 'steady letterboxing is not a fault');
assert.deepEqual(boxed[30].letterbox, { top: 60, bottom: 60, left: 0, right: 0 });

const noise = () => 16 + Math.floor(rnd() * 220);
const bad = {
  bars: (f) => fill(f, 0, 0, W, 96, 16),
  black: (f) => fill(f, 320, 160, 384, 64, 16),
  strip: (f) => { fill(f, 624, 304, 192, 16, 16); for (let k = 0; k < 14; k++) fill(f, 624 + 8 * Math.floor(rnd() * 24), 304 + 4 * Math.floor(rnd() * 4), 8, 4, noise()); }, // as photographed on this Mac
  static: (f) => fill(f, 0, 200, W, 160, noise),
  blank: (f) => f.fill(16),
  seams: (f) => { const other = view(2300); for (let k = 0; k < 24; k++) fill(f, 32 * Math.floor(rnd() * 38), 32 * Math.floor(rnd() * 20), 64, 32, (i, j) => other[j * W + i]); },
};
const torn = pan(60, 40); for (const at of [20, 41]) torn[at].set(view(1100).subarray(0, 352 * W), 0) || torn[at].set(view(1130).subarray(352 * W), 352 * W);
for (const at of [20, 41]) for (const near of [at - 1, at + 1]) torn[near] = view(1130);
assert.deepEqual(faultsOf(run(torn)), [[20, 'tear'], [41, 'tear']], 'a frame whose lower part is 30 px further on');
for (const [kind, spoil] of Object.entries(bad)) for (const speed of [0, 40]) {
  const frames = pan(60, speed); for (const at of [20, 41]) spoil(frames[at]);
  assert.deepEqual(faultsOf(run(frames)), [20, 41].map((at) => [at, kind === 'strip' ? 'black' : kind]), `${kind} at pan speed ${speed}`);
}
console.log('frame faults: clean pans, letterboxing and 7 kinds of bad frame all judged right');
