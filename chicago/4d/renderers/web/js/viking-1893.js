// SPDX-License-Identifier: GPL-3.0-or-later
// T-4398. The Viking, the Norwegian copy of the Gokstad ship, at anchor off the paved lake shore.
//
// Official Views, plate 70 ("The Viking Ship"): moored a few boat lengths off the paved shore with
// the brick Battleship Illinois to the north. The plate shows a square sail of broad vertical
// stripes set on one mast, a pennant at the masthead, a cross flag at the bow and the United
// States flag at the stern, a striped awning abaft the mast, a row of round shields in two tones
// along each side, a carved head on the stem and two rowing boats alongside. The ship was
// welcomed at Chicago on 12 July 1893; the owner, 2026-12-18: "Include the Viking ship on July 8
// as a liberty", so the calendar shows it from 8 July (fair-calendar-1893.js, L-1893-fair-day).
// Hull length and beam are the Gokstad find's, about 23.8 by 5.1 m; the berth, rigging, sail
// size, colours and carving are our reconstruction.
import { sculpture } from './basin-mesh.js';

// T-4407: she lies beside a plank landing stage from the paved shore, a little in from plate 70's
// anchorage, so that visitors can board her (lake-craft-1893.js).
export const VIKING = Object.freeze({ e: 4977, n: -11060, bearing: 0, length: 23.8, beam: 5.1 });
const tar = '#2f241b', oak = '#5b4129', strake = '#6e4e31', deck = '#8b6a48', gold = '#c99a3e';
const red = '#a8322b', cream = '#eee4cf', ink = '#1f1d1a', blue = '#253a66', rope = '#7a6a52';
const signs = [-1, 1];

export const VIKING_SITE = Object.freeze({
  id: 'viking_ship', label: 'The Viking',
  note: 'A Norwegian copy of the Gokstad ship, sailed across the Atlantic for the fair. '
    + 'Plate 70 of Official Views shows it at anchor off this paved shore, sail set and shields along its sides. '
    + 'It was welcomed at Chicago on 12 July; here it is shown from 8 July as a liberty. '
    + 'Here it lies beside a plank landing stage and its crew row it out and back; you can ride along or take the steering oar. '
    + 'Its berth, landing stage, trips, rigging, colors and carving are reconstructions.',
  confidence: 'reconstructed', source_ids: Object.freeze(['official_views_columbian_1893']),
});

/** The ship in its own frame: x from stern (−) to bow (+), y up from the waterline, z across. */
export function vikingGeometry(light = false) {
  const s = sculpture();
  const L = VIKING.length / 2, B = VIKING.beam / 2;
  const n = light ? 10 : 22;
  const half = (t) => B * Math.pow(Math.max(0, 1 - t * t), 0.62);
  const sheer = (t) => 1.05 + 1.05 * Math.pow(Math.abs(t), 5);
  const keel = (t) => -0.95 * (1 - 0.55 * t * t);
  const sections = [];
  for (let i = 0; i <= n; i++) {
    const t = -1 + 2 * i / n, x = t * L * 0.985, w = Math.max(0.05, half(t)), h = sheer(t), k = keel(t);
    sections.push([[x, h, -w], [x, h * 0.62, -w * 0.99], [x, 0.15, -w * 0.86], [x, k * 0.7, -w * 0.48], [x, k, 0],
      [x, k * 0.7, w * 0.48], [x, 0.15, w * 0.86], [x, h * 0.62, w * 0.99], [x, h, w]]);
  }
  // Clinker strakes: the upper two lighter where the paint and tar wear.
  const tones = [strake, oak, tar, tar, tar, tar, oak, strake];
  for (let i = 1; i < sections.length; i++) {
    const p = sections[i - 1], q = sections[i];
    for (let j = 1; j < p.length; j++) s.quad(p[j - 1], p[j], q[j], q[j - 1], tones[j - 1]);
    // The floor boards inside, at the rowers' benches.
    const a = p[2], b = q[2];
    s.quad([a[0], 0.42, a[2] * 0.9], [b[0], 0.42, b[2] * 0.9], [b[0], 0.42, -b[2] * 0.9], [a[0], 0.42, -a[2] * 0.9], deck);
  }
  // Stem and stern posts sweeping up; a carved head on the stem, a curled tail on the stern.
  for (const end of signs) {
    const x0 = end * L * 0.985;
    const pts = [[x0, sheer(1) - 0.2, 0], [x0 + end * 0.45, 2.7, 0], [x0 + end * 0.62, 3.4, 0], [x0 + end * 0.5, 4.05, 0]];
    for (let i = 1; i < pts.length; i++) s.rod(pts[i - 1], pts[i], 0.17, 0.15, i < 2 ? tar : gold, light ? 5 : 8);
    if (end > 0) {
      s.oval([x0 + 0.7, 4.25, 0], [0.42, 0.26, 0.2], gold, light ? 6 : 10, 5);             // the head
      s.rod([x0 + 0.95, 4.2, 0], [x0 + 1.35, 4.12, 0], 0.12, 0.05, gold, 6);               // the snout
      for (const z of signs) s.rod([x0 + 0.55, 4.4, z * 0.1], [x0 + 0.3, 4.75, z * 0.16], 0.05, 0.02, gold, 4);   // the ears
    } else s.oval([x0 - 0.42, 4.2, 0], [0.3, 0.3, 0.12], gold, light ? 6 : 8, 4);
  }
  // Shields along each side, hung on the shield rail in two tones.
  const count = light ? 12 : 16;
  for (const z of signs) for (let i = 0; i < count; i++) {
    const t = -0.55 + 1.1 * (i + 0.5) / count, x = t * L, w = half(t) + 0.06;
    // T-4576: a shield's rim is the oval's stacks, and four of them drew it as an octagon; ten turn
    // it into a circle from the landing stage (eight sides round its thin axis are plenty)
    s.oval([x, sheer(t) - 0.28, z * w], [0.46, 0.46, 0.05], i % 2 ? ink : cream, 8, light ? 4 : 10);
    if (!light) s.oval([x, sheer(t) - 0.28, z * (w + 0.05)], [0.09, 0.09, 0.05], gold, 6, 6);   // the boss
  }
  // Mast, yard and the striped square sail, bellied a little forward.
  const mx = 0.6, top = 12.4, yard = 10.6, foot = 3.6, width = 10.2;
  s.rod([mx, 0.3, 0], [mx, top, 0], 0.17, 0.11, oak, light ? 6 : 8);
  s.rod([mx + 0.22, yard, -width / 2 - 0.3], [mx + 0.22, yard, width / 2 + 0.3], 0.09, 0.09, oak, 6, false);
  const bands = 8, rows = light ? 3 : 6;
  for (let b = 0; b < bands; b++) for (let r = 0; r < rows; r++) {
    const z0 = -width / 2 + width * b / bands, z1 = z0 + width / bands;
    const y0 = yard - (yard - foot) * r / rows, y1 = yard - (yard - foot) * (r + 1) / rows;
    const belly = (z, y) => mx + 0.3 + 0.75 * Math.sin(Math.PI * (z + width / 2) / width) * Math.sin(Math.PI * (yard - y) / (yard - foot));
    s.quad([belly(z0, y0), y0, z0], [belly(z1, y0), y0, z1], [belly(z1, y1), y1, z1], [belly(z0, y1), y1, z0], b % 2 ? cream : red);
  }
  // Stays and sheets.
  if (!light) {
    s.rod([mx, top - 0.4, 0], [L * 0.94, 2.5, 0], 0.025, 0.025, rope, 4, false);
    s.rod([mx, top - 0.4, 0], [-L * 0.94, 2.5, 0], 0.025, 0.025, rope, 4, false);
    for (const z of signs) {
      s.rod([mx, top - 0.6, 0], [mx - 1.2, 1.2, z * half(0.05)], 0.02, 0.02, rope, 4, false);
      s.rod([mx + 0.3, foot, z * width / 2], [-L * 0.55, 1.15, z * half(-0.55)], 0.02, 0.02, rope, 4, false);
    }
  }
  // The striped awning abaft the mast, a ridge tent over the after benches.
  const a0 = -L * 0.62, a1 = -0.6, ridge = 2.65, eave = 1.35, ew = half(-0.3) * 0.86;
  const strips = light ? 4 : 10;
  for (let i = 0; i < strips; i++) {
    const x0 = a0 + (a1 - a0) * i / strips, x1 = a0 + (a1 - a0) * (i + 1) / strips, c = i % 2 ? cream : red;
    for (const z of signs) s.quad([x0, ridge, 0], [x1, ridge, 0], [x1, eave, z * ew], [x0, eave, z * ew], c);
  }
  for (const x of [a0, a1]) s.rod([x, 0.4, 0], [x, ridge + 0.1, 0], 0.05, 0.05, oak, 5);
  // Flags: the pennant at the masthead, a cross flag at the bow, the Stars and Stripes at the stern.
  const flag = (px, py, w, h, paint) => paint((u0, u1, v0, v1, c, dz = 0) =>
    s.quad([px - w * u0, py - h * v0, dz], [px - w * u1, py - h * v0, dz], [px - w * u1, py - h * v1, dz], [px - w * u0, py - h * v1, dz], c));
  flag(mx, top + 0.05, 2.4, 0.7, (q) => q(0, 1, 0, 1, red));
  const bowPole = L * 0.86, sternPole = -L * 0.88;
  s.rod([bowPole, 1.6, 0], [bowPole, 5.0, 0], 0.04, 0.03, oak, 5);
  s.rod([sternPole, 1.6, 0], [sternPole, 5.4, 0], 0.04, 0.03, oak, 5);
  flag(bowPole, 4.95, 1.6, 1.15, (q) => {
    q(0, 1, 0, 1, red);
    q(0.3, 0.46, 0, 1, cream, 0.01); q(0, 1, 0.4, 0.6, cream, 0.01);
    q(0.34, 0.42, 0, 1, blue, 0.02); q(0, 1, 0.45, 0.55, blue, 0.02);
  });
  flag(sternPole, 5.35, 1.7, 1.0, (q) => {
    for (let k = 0; k < 7; k++) q(0, 1, k * 2 / 13, (k * 2 + 1) / 13, red);
    for (let k = 0; k < 6; k++) q(0, 1, (k * 2 + 1) / 13, (k * 2 + 2) / 13, cream);
    q(0, 0.4, 0, 7 / 13, blue, 0.01);
  });
  // The steering oar on the starboard quarter. T-4576: a round loom and a blade broadening to
  // its foot, where one plank-shaped box stood; the same place and reach.
  { const ox = -L * 0.78, oz = half(-0.78) + 0.2;
    s.rod([ox, 1.5, oz], [ox, 0.25, oz], 0.055, 0.07, oak, light ? 5 : 8);
    s.oval([ox - 0.03, -0.3, oz], [0.2, 0.82, 0.05], oak, light ? 6 : 10, light ? 4 : 6); }
  // Two rowing boats alongside, as on the plate. T-4576: each was a six-sided trough; they are
  // boats now, on a round bilge with a sharp stem, a transom, a floor, three thwarts and a capped
  // gunwale, the same 4.6 m by 1.2 m and lying where they lay.
  const form = [[1, 0.5], [0.97, 0.3], [0.82, 0.1], [0.45, -0.04], [0, -0.1]];
  const m = light ? 5 : 10;
  for (const [x, z] of [[-3.5, -B - 2.2], [-9.5, -B - 2.6]]) {
    const wide = (t) => 0.6 * (t < -0.2 ? 1 - 0.3 * Math.pow((-0.2 - t) / 0.8, 2) : Math.pow(Math.max(0, 1 - Math.pow((t + 0.2) / 1.2, 2.2)), 0.7)) + 0.015;
    const frames = [];
    for (let i = 0; i <= m; i++) {
      const t = -1 + 2 * i / m, w = wide(t), up = 0.12 * t * t + (t > 0.5 ? 0.5 * Math.pow(t - 0.5, 2) : 0);
      const half = form.map(([a, b]) => [x + 0.1 + t * 2.3, b + up * (1.3 - b), a * w]);
      frames.push([...half, ...half.slice(0, -1).reverse().map(([px, py, pz]) => [px, py, -pz])].map(([px, py, pz]) => [px, py, z + pz]));
    }
    for (let i = 0; i < m; i++) {
      const p = frames[i], q = frames[i + 1];
      for (let j = 0; j + 1 < p.length; j++) s.quad(p[j], q[j], q[j + 1], p[j + 1], [strake, oak, oak, tar, tar, oak, oak, strake][j]);
      s.quad([p[6][0], p[6][1] + 0.05, p[6][2]], [q[6][0], q[6][1] + 0.05, q[6][2]], [q[2][0], q[2][1] + 0.05, q[2][2]], [p[2][0], p[2][1] + 0.05, p[2][2]], deck);
      for (const j of [0, 8]) { const k = j ? 1 : -1;
        s.quad(p[j], q[j], [q[j][0], q[j][1], q[j][2] + k * 0.06], [p[j][0], p[j][1], p[j][2] + k * 0.06], strake); }
    }
    const stern = frames[0];
    for (let j = 0; j < 4; j++) s.quad(stern[j], stern[j + 1], stern[7 - j], stern[8 - j], oak);   // the transom
    for (const t of [-0.55, -0.05, 0.42]) {
      const w = wide(t) * 0.95, tx = x + 0.1 + t * 2.3, y = 0.36 + 0.12 * t * t;
      s.quad([tx - 0.11, y, z - w], [tx + 0.11, y, z - w], [tx + 0.11, y, z + w], [tx - 0.11, y, z + w], deck);
    }
  }
  return s.geometry();
}
