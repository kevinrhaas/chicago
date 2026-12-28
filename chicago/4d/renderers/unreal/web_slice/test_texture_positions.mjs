#!/usr/bin/env node
// T-3910: a repeating picture's positions near nought look the same and keep every triangle in its place.
import { stepOf, nearNought, strayed } from './texture_positions.js';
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
process.exit(bad ? 1 : 0);
