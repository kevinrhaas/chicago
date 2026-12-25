#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The skin's pores and furrows, as one seamless tile (T-3553, Kevin 2026-12-24: "make people
 * photographic perfect" from Humanoit, the skin pass).
 *
 * A port of Humanoit's offline micro-relief synthesis (scripts/skin/micro.mjs in
 * github.com/azakhary/humanoit, MIT License, Copyright (c) 2026 Avetis Zakharyan and Humanoit
 * contributors; notice kept in
 * assets/LICENSES.md beside this tile). No scan and no picture goes in: broken furrows between
 * irregular skin islands, then offset pits each with a raised lip (3,100 here, its
 * twelve thousand scaled to our quarter of the area), all from a
 * fixed seed. Ours is a quarter of its area (512 texels square at the same 50 micrometres a texel,
 * 25.6 mm), its furrow grids and noise lattices scaled to suit, and it keeps only what our skin
 * shader reads (human-skin.js SKIN_COLOR):
 *
 *   R  height: PORES.zero = the mean surface, one byte = PORES.um_per_byte micrometres (pits
 *      run deeper than lips stand, so the mean sits high in the byte)
 *   G  cavity: how far into a pit or furrow (0..1), for its shade and its matte
 *
 * Writes assets/humans/web/skin/pores.bin (raw RG bytes, row 0 first). tools/test_human_skin.mjs,
 * in the gate, rebuilds it in memory with `synthesise` and fails if the committed file differs.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PORES = Object.freeze({ texels: 512, tile_mm: 25.6, seed: 912811, um_per_byte: 0.5, zero: 168 });
const HERE = dirname(fileURLToPath(import.meta.url));
export const OUT = resolve(HERE, '../assets/humans/web/skin/pores.bin');

function random(seed) {
  return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
}

export function synthesise() {
  const N = PORES.texels, rand = random(PORES.seed);
  const height = new Float32Array(N * N), cavity = new Float32Array(N * N);
  const index = (x, y) => (x & (N - 1)) + N * (y & (N - 1));
  const lerp = (a, b, t) => a + t * (b - a);
  const curve = (t) => t * t * (3 - 2 * t);
  function noise(n) {
    const points = Float32Array.from({ length: n * n }, () => rand() - 0.5);
    const read = (i, j) => points[((i % n) + n) % n + n * (((j % n) + n) % n)];
    return (x, y) => {
      const u = x * n / N, v = y * n / N, i = Math.floor(u), j = Math.floor(v), a = curve(u - i), b = curve(v - j);
      return lerp(lerp(read(i, j), read(i + 1, j), a), lerp(read(i, j + 1), read(i + 1, j + 1), a), b);
    };
  }
  // Broken furrows between irregular islands, stretched one way and warped, so no honeycomb shows.
  function furrows(nx, ny, width, depth) {
    const grid = Array.from({ length: nx * ny }, () => [0.02 + 0.96 * rand(), 0.02 + 0.96 * rand(), 0.22 + 0.78 * rand()]);
    const sx = N / nx, sy = N / ny, ox = noise(9), oy = noise(10), grain = noise(63);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x + 24 * ox(x, y) + 1.2 * grain(x, y), v = y + 15 * oy(x, y) + 1.5 * grain(y, x);
      const cx = Math.floor(u / sx), cy = Math.floor(v / sy);
      let a = Infinity, b = Infinity, weight = 0;
      for (let j = cy - 1; j <= cy + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
        const point = grid[((i % nx) + nx) % nx + nx * (((j % ny) + ny) % ny)];
        const d = ((i + point[0]) * sx - u) ** 2 + ((j + point[1]) * sy - v) ** 2;
        if (d < a) { b = a; a = d; weight = point[2]; } else if (d < b) b = d;
      }
      const dist = (Math.sqrt(b) - Math.sqrt(a)) / width;
      const cut = Math.exp(-dist * dist) * weight, k = index(x, y);
      height[k] -= depth * cut;
      cavity[k] += 0.93 * depth * cut;
    }
  }
  furrows(33, 49, 2.8, 0.165);
  furrows(70, 58, 1.65, 0.068);
  const field = noise(23), coarse = noise(9), fine = noise(104), bands = noise(43);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    height[index(x, y)] += 0.19 * field(x, y) + 0.155 * bands(x, y) + 0.09 * fine(x, y) + 0.027 * (rand() - 0.5);
  }
  // Offset pits: a depression, an asymmetric raised lip and a soft basin round it.
  for (let i = 0; i < 3100; i++) {
    const px = rand() * N, py = rand() * N;
    const scale = 1 + 0.58 * field(px, py) + 0.51 * coarse(px, py);
    const r = (1.08 + 2.09 * rand() ** 2) * scale, stretch = 0.83 + 0.87 * rand();
    const depth = (0.19 + 0.64 * rand()) * Math.sqrt(r / 2);
    const angle = 1.11 + 1.8 * coarse(px, py) + 0.76 * (rand() - 0.5), c = Math.cos(angle), s = Math.sin(angle);
    const radius = Math.ceil(2.65 * r);
    for (let j = -radius; j <= radius; j++) for (let l = -radius; l <= radius; l++) {
      const x = Math.round(px) + l, y = Math.round(py) + j, dx = x - px, dy = y - py;
      const u = (dx * c + dy * s) / r, v = (dy * c - dx * s) * stretch / r;
      const d = Math.sqrt(u * u + v * v), k = index(x, y);
      const pit = Math.exp(-1.75 * d * d), rim = Math.exp(-(((d - 1.13) * 2.3) ** 2));
      height[k] += depth * (rim * (0.13 + 0.055 * v) - pit - 0.077 * Math.exp(-0.41 * d * d));
      cavity[k] += depth * (1.79 * pit + 0.17 * Math.exp(-0.36 * d * d) - 0.12 * rim);
    }
  }
  // Heights are in texels (50 um): centre on the mean, one byte = um_per_byte um.
  let mean = 0;
  for (const h of height) mean += h;
  mean /= height.length;
  const perByte = PORES.um_per_byte / (PORES.tile_mm * 1000 / N);
  const bytes = new Uint8Array(N * N * 2);
  const byte = (x) => Math.min(255, Math.max(0, Math.round(x)));
  for (let k = 0; k < N * N; k++) {
    bytes[k * 2] = byte(PORES.zero + (height[k] - mean) / perByte);
    bytes[k * 2 + 1] = byte(255 * cavity[k]);
  }
  return bytes;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const bytes = synthesise();
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, bytes);
  let lo = 255, hi = 0, clip = 0, cav = 0;
  for (let k = 0; k < bytes.length; k += 2) { lo = Math.min(lo, bytes[k]); hi = Math.max(hi, bytes[k]); clip += bytes[k] === 0 || bytes[k] === 255; cav += bytes[k + 1]; }
  console.log(`skin_pores: wrote ${OUT} (${bytes.length} bytes); height bytes ${lo}..${hi}, clipped ${clip}, mean cavity ${(cav / (bytes.length / 2) / 255).toFixed(3)}`);
}
