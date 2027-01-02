// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * rookery-figures.js — the Rookery's fine carving, ironwork, glass and marble, painted once each
 * from the plates of July 1888 and the street views of 1891 and 1912, for kit.figure to repeat.
 *
 * Sizes are metres, y down. Relief is painted as it reads from the street: a dark ground, a
 * shadow below and right of each strand, its own tone, and a light along the upper edge.
 */
const TAU = 2 * Math.PI;

/** Brown terra cotta, red granite, gilt marble: [ground, shadow, tone, light]. */
export const TONES = {
  tc: ['#5a4336', '#402e24', '#9c7c6c', '#c4a292'], brick: ['#6d5446', '#554136', '#927260', '#a68471'],
  // the small work seen from across the street is shallower than the great arches' carving
  soft: ['#705647', '#544032', '#9c7c6c', '#ba9a8a'],
  granite: ['#5f473e', '#3f2d28', '#8a6b60', '#ac897b'], gilt: ['#7b6132', '#8d7342', '#cfc6b0', '#e6dfcd'],
  oak: ['#2b1b12', '#1c110b', '#4a3021', '#6d4b36'],
  iron: ['#201c18', '#14110f', '#4a4239', '#7d7364'], girder: ['#5d564c', '#4b453d', '#9a9284', '#b9b1a2'],
};

/** Seeded, so every visitor gets the same building. */
const seeded = (k) => () => { k = (k * 16807 + 11) % 2147483647; return k / 2147483647; };
const ground = (g, w, h, c) => { g.fillStyle = c; g.fillRect(-0.1, -0.1, w + 0.2, h + 0.2); };
/** Strokes laid as rounded relief. `draw` traces the strands on g; `w` is their width. */
function relief(g, t, w, draw, { shade = true } = {}) {
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const [dx, dy, c, k] of [...(shade ? [[0.22, 0.3, t[1], 1.25]] : []), [0, 0, t[2], 1], [-0.16, -0.2, t[3], 0.34]]) {
    g.save(); g.translate(dx * w, dy * w); g.strokeStyle = c; g.lineWidth = w * k; g.beginPath(); draw(g); g.stroke(); g.restore();
  }
}
/** Filled forms (leaves, buds) in the same light. `draw` adds closed shapes. */
function bulge(g, t, d, draw) {
  for (const [dx, dy, c] of [[d, d * 1.3, t[1]], [0, 0, t[2]]]) { g.save(); g.translate(dx, dy); g.fillStyle = c; g.beginPath(); draw(g); g.fill(); g.restore(); }
  g.save(); g.beginPath(); draw(g); g.clip(); g.translate(-d * 0.9, -d); g.strokeStyle = t[3]; g.lineWidth = d * 1.1; g.beginPath(); draw(g); g.stroke(); g.restore();
}
/** A scroll that curls in from its outer end: centre, radius, start angle, turns (sign is the way round). */
const spiral = (g, x, y, r, a0, turns, move = true) => { const n = 22; for (let i = 0; i <= n; i++) { const q = i / n, a = a0 + turns * TAU * q, d = r * (1 - 0.82 * q); (i || !move ? g.lineTo : g.moveTo).call(g, x + d * Math.cos(a), y + d * Math.sin(a)); } };
/** A pointed leaf from (x,y) toward angle a, length l, half width b. */
const leaf = (g, x, y, a, l, b) => { const c = Math.cos(a), s = Math.sin(a), p = (u, v) => [x + c * u - s * v, y + s * u + c * v]; g.moveTo(x, y); g.quadraticCurveTo(...p(l * 0.35, b * 1.5), ...p(l, 0)); g.quadraticCurveTo(...p(l * 0.35, -b * 1.5), x, y); g.closePath(); };
const dot = (g, x, y, r) => { g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); g.closePath(); };

/** Running foliage that fills any field: crossing stems, curled and leafed on both sides, closed on itself all round. */
function foliage(g, w, h, t, { cell = 0.3, stem = 0.03 } = {}) {
  if (t[0]) ground(g, w, h, t[0]);
  const nx = 2 * Math.max(1, Math.round(w / cell / 2)), ny = Math.max(1, Math.round(h / cell)), p = w / nx, q = h / ny;
  const each = (f) => { for (let j = -1; j <= ny; j++) for (let i = -1; i <= nx; i++) f((i + 0.5) * p, (j + 0.5) * q, (i + j) & 1 ? 1 : -1); };
  bulge(g, t, stem * 0.28, (k) => each((x, y, d) => { const out = d > 0 ? 0 : Math.PI; for (const [a, r] of [[-0.75, 0.3], [0, 0.34], [0.75, 0.3]]) leaf(k, x + d * p * 0.16, y + q * 0.3, out + a, p * r, p * 0.085); for (const [a, r] of [[-0.7, 0.27], [0.1, 0.3], [0.9, 0.25]]) leaf(k, x - d * p * 0.17, y - q * 0.3, out + Math.PI + a, p * r, p * 0.08); }));
  relief(g, t, stem, (k) => each((x, y, d) => { k.moveTo(x - d * p * 0.5, y + q * 0.5); k.bezierCurveTo(x - d * p * 0.55, y - q * 0.1, x + d * p * 0.5, y + q * 0.25, x + d * p * 0.5, y - q * 0.5); spiral(k, x + d * p * 0.13, y - q * 0.16, p * 0.24, d > 0 ? 2.4 : 0.7, d * 1.15); spiral(k, x - d * p * 0.2, y + q * 0.2, p * 0.19, d > 0 ? 5.6 : 3.8, d * 1.05); }));
  bulge(g, t, stem * 0.25, (k) => each((x, y, d) => { dot(k, x + d * p * 0.13, y - q * 0.16, p * 0.05); dot(k, x - d * p * 0.2, y + q * 0.2, p * 0.045); dot(k, x + d * p * 0.5, y, p * 0.03); }));
}

const PAINT = {
  // ------------------------------------------------------------------ terra cotta and brick
  /** Smooth pressed brick in running bond: fine joints, an even tone (the 1888 plate of the gable). */
  brick: [1.64, 1.52, (g, w, h) => { const r = seeded(31), c = h / 20, b = w / 8; ground(g, w, h, '#705747'); for (let j = -1; j < 21; j++) for (let i = -1; i < 9; i++) { const v = (Math.sin((((j + 20) % 20) * 8 + ((i + 8) % 8)) * 12.9898) * 43758.5453) % 1, k = Math.round(130 + 4 * v), x = (i + (j & 1) / 2) * b; g.fillStyle = `rgb(${k},${Math.round(k * 0.779)},${Math.round(k * 0.656)})`; g.fillRect(x + 0.002, j * c + 0.0025, b - 0.004, c - 0.005); } void r; }, 120],
  /** Panels of the attic parapet: seven rows of small brick ends, close set, with shadows between. */
  attic: [0.86, 1.26, (g, w, h, t = TONES.brick) => { ground(g, w, h, '#82675a'); for (let j = 0; j < 7; j++) for (let i = -1; i < 3; i++) { const x = (i + (j & 1) / 2) * w / 2 + 0.09, y = (j + 0.25) * h / 7; g.fillStyle = '#35261e'; g.fillRect(x, y + 0.02, 0.27, 0.085); g.fillStyle = '#7d6254'; g.fillRect(x - 0.01, y, 0.255, 0.05); g.fillStyle = t[3]; g.fillRect(x - 0.01, y - 0.004, 0.255, 0.014); } }],
  /** The raised chequer of brick above the top arches. */
  chequer: [0.64, 0.612, (g, w, h, t = TONES.brick) => { ground(g, w, h, '#82675a'); for (let j = 0; j < 8; j++) for (let i = -1; i < 3; i++) { const x = (i + (j & 1) / 2) * w / 2, y = j * h / 8; g.fillStyle = '#54402f'; g.fillRect(x + 0.03, y + 0.05, 0.25, 0.02); g.fillStyle = t[3]; g.fillRect(x + 0.03, y + 0.008, 0.25, 0.008); } }],
  /** Diaper of close-set studs between the office windows. */
  diaper: [0.42, 0.42, (g, w, h, t = TONES.soft) => { ground(g, w, h, t[0]); const n = 3, p = w / n; for (let j = -1; j <= 2 * n; j++) for (let i = -1; i <= n; i++) bulge(g, t, 0.012, (k) => { const x = (i + 0.5 + (j & 1) / 2) * p, y = (j + 0.5) * p / 2, a = p * 0.4, b = p * 0.21; k.moveTo(x - a, y); k.lineTo(x, y - b); k.lineTo(x + a, y); k.lineTo(x, y + b); k.closePath(); }); }],
  /** Little arches on posts, each with its drop: the panels under the fourth storey on the side streets. */
  arches: [0.3, 0.77, (g, w, h, t = TONES.soft) => { ground(g, w, h, t[2]); const cut = (d, c, k) => { g.fillStyle = c; g.beginPath(); g.moveTo(0.045 + d, h); g.lineTo(0.045 + d, 0.19 + d); g.arc(w / 2 + d, 0.19 + d, w / 2 - 0.045, Math.PI, 0); g.lineTo(w - 0.045 + d, h); g.closePath(); g.fill(); void k; }; cut(-0.006, t[3]); cut(0, t[1]); g.fillStyle = t[0]; g.fillRect(0.075, 0.25, w - 0.12, h); bulge(g, t, 0.008, (k) => { k.moveTo(w / 2 - 0.045, 0.1); k.lineTo(w / 2 + 0.045, 0.1); k.lineTo(w / 2 + 0.02, 0.36); k.lineTo(w / 2 - 0.02, 0.36); k.closePath(); dot(k, w / 2, 0.39, 0.034); }); }],
  /** The narrow leaf run of the string courses. */
  run: [0.6, 0.3, (g, w, h, t = TONES.soft) => { ground(g, w, h, t[0]); relief(g, t, 0.032, (k) => { for (let i = -1; i < 3; i++) { const x = i * w / 2; k.moveTo(x, h); k.bezierCurveTo(x + 0.02, h * 0.2, x + 0.13, h * 0.1, x + 0.15, h * 0.4); spiral(k, x + 0.1, h * 0.42, 0.06, 0, 1.1); k.moveTo(x + 0.15, 0); k.bezierCurveTo(x + 0.18, h * 0.8, x + 0.27, h * 0.9, x + 0.29, h * 0.6); spiral(k, x + 0.235, h * 0.6, 0.055, 0, -1.1); } }); }],
  /** Foliage of the broad bands between the arches and the belts round the shafts. */
  band: [1.2, 1.26, (g, w, h) => foliage(g, w, h, TONES.tc, { cell: 0.3, stem: 0.034 })],
  narrow: [0.64, 0.34, (g, w, h) => foliage(g, w, h, TONES.soft, { cell: 0.32, stem: 0.034 })],
  /** The frieze under the attic: a strand dips from one pair of volutes to the next, with an arch and three eyes in each dip. */
  frieze: [0.677, 0.56, (g, w, h, t = TONES.tc) => {
    ground(g, w, h, t[0]);
    bulge(g, t, 0.01, (k) => { for (const x of [0, w]) { k.moveTo(x - 0.1, h * 0.72); k.lineTo(x, h * 0.3); k.lineTo(x + 0.1, h * 0.72); k.closePath(); } });
    relief(g, t, 0.056, (k) => { for (const x of [-w, 0, w]) { k.moveTo(x + 0.03, h * 0.16); k.bezierCurveTo(x + 0.12, h * 0.3, x + 0.06, h * 0.88, x + w / 2, h * 0.9); k.bezierCurveTo(x + w - 0.06, h * 0.88, x + w - 0.12, h * 0.3, x + w - 0.03, h * 0.16); } });
    relief(g, t, 0.036, (k) => { for (const x of [0, w]) { spiral(k, x - 0.065, h * 0.15, 0.05, 0, -1); spiral(k, x + 0.065, h * 0.15, 0.05, Math.PI, 1); k.moveTo(x - 0.06, h * 0.8); k.lineTo(x + 0.06, h * 0.8); } k.moveTo(w / 2 - 0.15, h * 0.34); k.quadraticCurveTo(w / 2, h * 0.02, w / 2 + 0.15, h * 0.34); });
    bulge(g, t, 0.01, (k) => { dot(k, w / 2, h * 0.36, 0.036); dot(k, w / 2 - 0.055, h * 0.6, 0.033); dot(k, w / 2 + 0.055, h * 0.6, 0.033); });
  }],
  /** The flat border round the great window of the centre: small overlapping waves. */
  waves: [0.27, 0.42, (g, w, h, t = TONES.tc) => { ground(g, w, h, t[2]); g.lineCap = 'round'; for (const [d, c, l] of [[0.011, t[1], 0.026], [-0.008, t[3], 0.012]]) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); for (let j = 0; j < 3; j++) for (let i = -1; i < 3; i++) { const x = (i + (j & 1) / 2) * w, y = (j + 0.68) * h / 3 + d; g.moveTo(x + 0.02, y); g.quadraticCurveTo(x + w * 0.25, y - 0.035, x + w / 2, y - 0.07); g.quadraticCurveTo(x + w * 0.75, y - 0.035, x + w - 0.02, y); g.moveTo(x + w * 0.3, y + 0.012); g.quadraticCurveTo(x + w / 2, y - 0.045, x + w * 0.7, y + 0.012); } g.stroke(); } }],
  /** The row of turned pegs under the frieze. */
  peg: [0.536, 0.34, (g, w, h, t = TONES.tc) => { ground(g, w, h, t[2]); const x = w / 2, y = h * 0.58; g.fillStyle = t[1]; g.beginPath(); dot(g, x + 0.012, y + 0.016, 0.105); g.rect(x - 0.05, y + 0.06, 0.12, h); g.fill(); g.fillStyle = t[3]; g.beginPath(); dot(g, x, y, 0.075); g.fill(); g.fillStyle = t[2]; g.beginPath(); dot(g, x + 0.008, y + 0.01, 0.062); g.fill(); }],
  /** Vine behind the street names. */
  vine: [0.3, 0.6, (g, w, h) => foliage(g, w, h, TONES.soft, { cell: 0.15, stem: 0.02 })],
  /** Pierced front of the balcony: rosettes between leafy bars. */
  rosette: [0.6, 0.84, (g, w, h, t = TONES.tc) => { ground(g, w, h, t[0]); relief(g, t, 0.05, (k) => { dot(k, w / 2, h / 2, 0.235); for (const x of [0, w]) { k.moveTo(x, 0); k.lineTo(x, h); } }); bulge(g, t, 0.012, (k) => { for (let i = 0; i < 8; i++) leaf(k, w / 2, h / 2, i * TAU / 8, 0.19, 0.05); for (const y of [0.1, h - 0.1]) { leaf(k, w / 2, y, 0, 0.24, 0.045); leaf(k, w / 2, y, Math.PI, 0.24, 0.045); } }); bulge(g, t, 0.01, (k) => dot(k, w / 2, h / 2, 0.05)); }],
  /** The leafy pendants under the shafts, wrapped round in `n` of these. */
  pendant: [1.1, 1.72, (g, w, h) => foliage(g, w, h, TONES.soft, { cell: 0.43, stem: 0.058 })],
  /** Leaf and vine of the spandrel over the great window, its right half; clear below the arch. */
  spandrel: [3.72, 2.0, (g, w, h, t = TONES.tc) => foliage(g, w, h, t, { cell: 0.52, stem: 0.06 })],
  /** One flute of a turret, hollow between its fillets, with a round head and foot. */
  flute: [0.22, 3.28, (g, w, h, t = TONES.brick) => { ground(g, w, h, t[2]); const r = w * 0.36, c = w / 2, s = g.createLinearGradient(c - r, 0, c + r, 0); for (const [q, v] of [[0, '#3f2f26'], [0.3, '#5e493c'], [0.62, '#77604f'], [1, '#8f7363']]) s.addColorStop(q, v); g.fillStyle = s; g.beginPath(); g.arc(c, 0.06 + r, r, Math.PI, 0); g.lineTo(c + r, h - 0.06 - r); g.arc(c, h - 0.06 - r, r, 0, Math.PI); g.closePath(); g.fill(); g.strokeStyle = '#35261e'; g.lineWidth = 0.014; g.beginPath(); g.arc(c, 0.064 + r, r, Math.PI, 0); g.stroke(); }, 130],
  /** The necking of the centre turrets: pointed buds between curled leaves. */
  neck: [0.46, 0.33, (g, w, h, t = TONES.tc) => { // a pointed leaf between each pair of capped bosses on spread wings
    ground(g, w, h, t[2]); const c = w / 2;
    for (const x of [0, w]) { g.fillStyle = t[1]; g.beginPath(); g.moveTo(x - 0.035, 0); g.lineTo(x + 0.035, 0); for (const d of [1, -1]) { const y = d > 0 ? [0, h * 0.35, h * 0.62, h * 0.9] : [h * 0.9, h * 0.62, h * 0.35, 0], q = d > 0 ? [0.035, 0.05, 0.13, 0.135] : [0.135, 0.13, 0.05, 0.035]; g.bezierCurveTo(x + d * q[1], y[1], x + d * q[2], y[2], x + d * q[3], y[3]); if (d > 0) g.lineTo(x - 0.135, h * 0.9); } g.fill();
      g.fillStyle = t[2]; g.beginPath(); g.moveTo(x, h * 0.1); g.bezierCurveTo(x + 0.02, h * 0.4, x + 0.1, h * 0.55, x + 0.108, h * 0.96); g.lineTo(x - 0.108, h * 0.96); g.bezierCurveTo(x - 0.1, h * 0.55, x - 0.02, h * 0.4, x, h * 0.1); g.fill(); }
    g.fillStyle = t[1]; g.beginPath(); g.moveTo(c - 0.066, h * 0.5); g.bezierCurveTo(c - 0.07, h * 0.22, c + 0.07, h * 0.22, c + 0.066, h * 0.5); g.quadraticCurveTo(c + 0.03, h * 0.42, c, h * 0.56); g.quadraticCurveTo(c - 0.03, h * 0.42, c - 0.066, h * 0.5); g.fill();
    g.beginPath(); g.moveTo(c, h * 0.68); for (const [a, b, e, f] of [[0.05, 0.78, 0.125, 0.76], [0.14, 0.84, 0.135, 0.95], [0.1, 0.86, 0, 0.88], [-0.1, 0.86, -0.135, 0.95], [-0.14, 0.84, -0.125, 0.76], [-0.05, 0.78, 0, 0.68]]) g.quadraticCurveTo(c + a, h * b, c + e, h * f); g.fill();
    g.fillStyle = t[2]; g.fillRect(0, h * 0.95, w, h * 0.05);
  }],
  /** One leaf of the parapet: a shallow drop with a bossed foot, in the tone of the wall. */
  crest: [0.615, 0.94, (g, w, h) => { const t = ['#745b4d', '#614b3e', '#82675a', '#92776a'], c = w / 2; ground(g, w, h, t[2]); g.strokeStyle = t[1]; g.lineWidth = 0.02; g.beginPath(); for (const x of [0, w]) { g.moveTo(x, 0); g.lineTo(x, h * 0.72); } g.stroke(); relief(g, t, 0.05, (k) => { k.moveTo(c - 0.2, 0.05); k.bezierCurveTo(c - 0.27, h * 0.6, c - 0.16, h * 0.92, c, h * 0.93); k.bezierCurveTo(c + 0.16, h * 0.92, c + 0.27, h * 0.6, c + 0.2, 0.05); }); bulge(g, t, 0.012, (k) => { dot(k, c, h * 0.76, 0.075); leaf(k, c, h * 0.6, -Math.PI / 2, h * 0.46, 0.05); }); g.fillStyle = t[1]; g.beginPath(); for (const d of [-1, 1]) dot(g, c + d * 0.105, h * 0.42, 0.028); g.fill(); }],
  // ------------------------------------------------------------------ granite
  /** Split faces of red granite, broken by the wedge: bright upper arrises, hollows in shadow. */
  split0: [1.3, 0.62, (g, w, h) => splitStone(g, w, h, 11, [114, 91, 81])], split1: [1.3, 0.62, (g, w, h) => splitStone(g, w, h, 37, [105, 83, 74])], split2: [1.3, 0.62, (g, w, h) => splitStone(g, w, h, 83, [119, 95, 84])], split3: [1.3, 0.62, (g, w, h) => splitStone(g, w, h, 59, [127, 103, 92])],
  /** One eye of the entrance cornices, with its curling brows. */
  eye: [0.585, 0.44, (g, w, h, t = TONES.granite) => {
    ground(g, w, h, t[0]); const c = w / 2, y = h * 0.54;
    bulge(g, t, 0.012, (k) => { k.moveTo(c - 0.25, y - 0.02); k.quadraticCurveTo(c - 0.06, y - 0.19, c + 0.27, y - 0.06); k.quadraticCurveTo(c + 0.05, y + 0.25, c - 0.25, y - 0.02); k.closePath(); });
    relief(g, t, 0.042, (k) => { k.moveTo(c - 0.3, y + 0.16); k.bezierCurveTo(c - 0.3, y - 0.18, c - 0.05, y - 0.22, c + 0.14, y - 0.12); k.bezierCurveTo(c + 0.22, y - 0.08, c + 0.2, y - 0.2, c + 0.27, y - 0.19); k.moveTo(c + 0.3, y - 0.06); k.bezierCurveTo(c + 0.2, y + 0.2, c + 0.05, y + 0.24, c - 0.1, y + 0.16); k.bezierCurveTo(c - 0.18, y + 0.1, c - 0.2, y + 0.16, c - 0.26, y + 0.17); });
    for (const [r, q] of [[0.1, t[1]], [0.083, t[3]], [0.058, t[1]], [0.044, t[3]], [0.016, t[1]]]) { g.fillStyle = q; g.beginPath(); dot(g, c, y - 0.005, r); g.fill(); }
  }],
  /** The roll below the eyes: plump tongues parted by drilled slots. */
  tongue: [0.31, 0.44, (g, w, h, t = TONES.granite) => { const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, t[2]); s.addColorStop(0.35, t[3]); s.addColorStop(1, t[0]); g.fillStyle = s; g.fillRect(-0.1, -0.1, w + 0.2, h + 0.2); g.fillStyle = t[1]; for (const x of [0, w]) { g.fillRect(x - 0.013, h * 0.2, 0.026, h * 0.55); g.beginPath(); dot(g, x, h * 0.2, 0.026); g.fill(); } }],
  /** Carved blocks of the LaSalle arch: a heart of two scrolls, and an oval on a stalk, by turns. */
  heart: [0.48, 0.68, (g, w, h, t = TONES.granite) => { ground(g, w, h, t[0]); relief(g, t, 0.05, (k) => { for (const d of [-1, 1]) { const x = w / 2; k.moveTo(x, h * 0.95); k.bezierCurveTo(x + d * 0.04, h * 0.7, x + d * 0.24, h * 0.6, x + d * 0.215, h * 0.28); k.bezierCurveTo(x + d * 0.2, h * 0.06, x + d * 0.03, h * 0.05, x + d * 0.03, h * 0.28); spiral(k, x + d * 0.115, h * 0.3, 0.085, d > 0 ? Math.PI : 0, d * -1.1, false); } }); bulge(g, t, 0.01, (k) => { leaf(k, w / 2, h * 0.86, -Math.PI / 2, 0.27, 0.05); for (const d of [-1, 1]) { leaf(k, w / 2 + d * 0.06, h * 0.9, d > 0 ? -0.5 : Math.PI + 0.5, 0.2, 0.045); leaf(k, w / 2 + d * 0.2, h * 0.02, d > 0 ? 2.4 : 0.74, 0.12, 0.03); } }); }],
  oval: [0.48, 0.68, (g, w, h, t = TONES.granite) => { ground(g, w, h, t[0]); relief(g, t, 0.06, (k) => { k.moveTo(0.02, h); k.bezierCurveTo(0.02, h * 0.1, w * 0.3, 0.05, w / 2, 0.05); k.bezierCurveTo(w * 0.7, 0.05, w - 0.02, h * 0.1, w - 0.02, h); }); bulge(g, t, 0.014, (k) => { k.ellipse(w / 2, h * 0.47, 0.12, 0.18, 0, 0, TAU); k.closePath(); }); relief(g, t, 0.028, (k) => { k.moveTo(w / 2, h); k.lineTo(w / 2, h * 0.36); for (const d of [-1, 1]) for (const y of [0.5, 0.66]) { k.moveTo(w / 2, h * (y + 0.12)); k.lineTo(w / 2 + d * 0.09, h * y); } }); bulge(g, t, 0.01, (k) => { for (const d of [-1, 1]) leaf(k, w / 2, h * 0.96, d > 0 ? -0.35 : Math.PI + 0.35, 0.2, 0.05); }); }],
  /** A tile of the pierced screen over the LaSalle arch. */
  screen: [0.41, 0.58, (g, w, h, t = TONES.granite) => {
    ground(g, w, h, t[2]); g.fillStyle = t[3]; g.globalAlpha = 0.35; g.fillRect(0, 0, w, 0.01); g.globalAlpha = 1;
    const cut = (f) => { g.fillStyle = t[3]; g.save(); g.translate(0.007, 0.008); g.beginPath(); f(g); g.fill(); g.restore(); g.fillStyle = '#281b17'; g.beginPath(); f(g); g.fill(); }, heartAt = (k, x, y, r, d) => { k.moveTo(x, y + d * r); k.bezierCurveTo(x - r * 1.5, y, x - r * 0.9, y - d * r * 1.3, x, y - d * r * 0.45); k.bezierCurveTo(x + r * 0.9, y - d * r * 1.3, x + r * 1.5, y, x, y + d * r); k.closePath(); };
    cut((k) => { for (const x of [0, w]) { for (const y of [-1, 1]) k.rect(x - 0.026, h / 2 + y * 0.078 - 0.052, 0.052, 0.104); for (const y of [0, h]) dot(k, x, y + (y ? -0.045 : 0.045), 0.026); } for (const y of [-1, 1]) { heartAt(k, w / 2, h / 2 + y * 0.145, 0.04, -y); for (const d of [-1, 1]) { heartAt(k, w / 2 + d * 0.086, h / 2 + y * 0.072, 0.045, y); dot(k, w / 2 + d * 0.125, h / 2 + y * 0.18, 0.02); } } });
    for (const [c, o] of [[t[3], 0.009], ['#281b17', 0]]) { g.strokeStyle = c; g.lineWidth = 0.036; g.lineCap = 'butt'; g.beginPath(); for (const y of [-1, 1]) { const m = h / 2 + y * 0.18; g.moveTo(w / 2 - 0.085, m + o); g.quadraticCurveTo(w / 2, m + y * 0.11 + o, w / 2 + 0.085, m + o); } g.stroke(); }
    g.fillStyle = t[1]; g.fillRect(-0.02, h - 0.007, w + 0.04, 0.008);
  }],
  /** Carved leaves of a capital: two tiers of lobed acanthus under curled corners. Goes round in several. */
  acanthus: [0.42, 0.5, (g, w, h, t = TONES.granite) => {
    ground(g, w, h, t[0]);
    const one = (x, y, r, b) => { bulge(g, t, 0.009, (k) => { for (const d of [-1, 1]) for (const [q, a, l] of [[0.02, 1.0, 0.8], [0.2, 0.92, 1], [0.4, 0.8, 1], [0.58, 0.62, 0.8]]) leaf(k, x, y - r * q, -Math.PI / 2 + d * a, b * l * 1.3, b * 0.3); leaf(k, x, y - r * 0.5, -Math.PI / 2, r * 0.58, b * 0.36); }); relief(g, t, 0.014, (k) => { k.moveTo(x, y); k.lineTo(x, y - r * 0.9); }); };
    relief(g, t, 0.034, (k) => { for (const d of [-1, 1]) { k.moveTo(w / 2 + d * 0.02, h * 0.6); k.quadraticCurveTo(w / 2 + d * 0.03, h * 0.3, w / 2 + d * 0.06, h * 0.2); spiral(k, w / 2 + d * 0.1, h * 0.16, 0.066, d > 0 ? Math.PI : 0, d * 1.3); } });
    for (const x of [0, w]) one(x, h, h * 0.84, w * 0.3); one(w / 2, h, h * 0.66, w * 0.3);
  }],
  leafy: [0.64, 0.56, (g, w, h) => foliage(g, w, h, TONES.granite, { cell: 0.3, stem: 0.04 })],
  /** The roundel of the Adams Street arch: a ring, and a square cut cornerwise in a disc. */
  medal: [0.36, 0.36, (g, w, h, t = TONES.granite) => { ground(g, w, h, t[0]); const c = w / 2; relief(g, t, 0.022, (k) => dot(k, c, c, 0.158)); g.fillStyle = t[1]; g.beginPath(); dot(g, c, c, 0.14); g.fill(); bulge(g, t, 0.009, (k) => { for (let i = 0; i < 4; i++) { const a = i * TAU / 4, b = a + TAU / 4; if (!i) k.moveTo(c + 0.135 * Math.cos(a - 0.16), c + 0.135 * Math.sin(a - 0.16)); k.lineTo(c + 0.135 * Math.cos(a + 0.16), c + 0.135 * Math.sin(a + 0.16)); k.quadraticCurveTo(c + 0.05 * Math.cos(a + TAU / 8), c + 0.05 * Math.sin(a + TAU / 8), c + 0.135 * Math.cos(b - 0.16), c + 0.135 * Math.sin(b - 0.16)); } k.closePath(); }); g.fillStyle = t[1]; g.beginPath(); for (let i = 0; i < 4; i++) { const a = i * TAU / 4; (i ? g.lineTo : g.moveTo).call(g, c + 0.045 * Math.cos(a), c + 0.045 * Math.sin(a)); } g.fill(); }],
  /** One cap of the leaf crest and half the drop on each side of it: a stem under the cap that spreads at the foot. */
  crest: [0.79, 1.03, (g, w, h, t = TONES.tc) => {
    ground(g, w, h, t[2]); const c = w / 2, X = (q) => c + q * c, Y = (b) => h * (1 - b / 0.87);
    const fade = g.createLinearGradient(0, 0, 0, h * 0.42); fade.addColorStop(0, 'rgba(40,28,22,0.6)'); fade.addColorStop(0.35, 'rgba(40,28,22,0.18)'); fade.addColorStop(1, 'rgba(40,28,22,0)'); g.fillStyle = fade; g.fillRect(0, 0, w, h * 0.42);
    g.fillStyle = t[0]; g.beginPath(); g.moveTo(X(-0.07), Y(0.8)); g.bezierCurveTo(X(-0.1), Y(0.4), X(-0.2), Y(0.16), X(-0.56), Y(-0.01)); g.lineTo(X(0.56), Y(-0.01)); g.bezierCurveTo(X(0.2), Y(0.16), X(0.1), Y(0.4), X(0.07), Y(0.8)); g.closePath(); g.fill();
    for (const [col, wide, off] of [['#2a1e18', 0.026, 0], [t[3], 0.013, 0.06]]) for (const k of [-1, 1]) for (const [foot, top] of [[0.54, 0.8], [0.36, 0.6], [0.18, 0.44]]) { g.strokeStyle = col; g.lineWidth = wide; g.beginPath(); g.moveTo(X(k * 0.03), Y(top)); g.quadraticCurveTo(X(k * (foot * 0.22 + off * 0.5)), Y(0.16), X(k * (foot - off)), Y(-0.01)); g.stroke(); }
    g.fillStyle = t[3]; g.beginPath(); leaf(g, c, Y(-0.01), -TAU / 4, h * 0.3, 0.02); g.fill();
    for (const k of [-1, 1]) { const line = (d) => { g.moveTo(X(k * 1.02), Y(0.02)); g.lineTo(X(k * (0.8 - d)), Y(0.03)); g.quadraticCurveTo(X(k * (0.53 - d)), Y(0.08), X(k * (0.56 - d)), Y(0.27)); g.lineTo(X(k * (0.95 - d)), Y(0.86)); g.lineTo(X(k * 1.02), Y(0.87)); g.closePath(); };
      g.fillStyle = t[1]; g.beginPath(); line(0.1); g.fill(); g.fillStyle = t[3]; g.beginPath(); line(0); g.fill();
      g.fillStyle = '#1d1511'; g.beginPath(); g.arc(X(k), Y(0.17), 0.105, 0, TAU / 2); g.fill(); g.fillStyle = t[3]; g.beginPath(); g.arc(X(k), Y(0.185), 0.062, 0, TAU); g.fill(); }
  }],
  /** The close cut leaves of the cushions beside the window over the Adams door. */
  cushion: [0.32, 0.3, (g, w, h) => foliage(g, w, h, TONES.soft, { cell: 0.1, stem: 0.016 })],
  /** The oak porches at the street doors: carved leaves, square rosettes, a pierced grille, and the band over the doors. */
  oakleaf: [0.42, 0.4, (g, w, h) => foliage(g, w, h, TONES.oak, { cell: 0.14, stem: 0.022 })],
  oakrose: [0.2, 0.19, (g, w, h, t = TONES.oak) => { ground(g, w, h, t[0]); relief(g, t, 0.014, (k) => { k.rect(0.015, 0.015, w - 0.03, h - 0.03); }); relief(g, t, 0.016, (k) => { spiral(k, w * 0.34, h * 0.5, 0.045, 0, 1.3); spiral(k, w * 0.66, h * 0.5, 0.045, Math.PI, -1.3); }); }],
  oakgrid: [0.09, 0.07, (g, w, h, t = TONES.oak) => { ground(g, w, h, t[2]); g.fillStyle = t[1]; g.fillRect(0.02, 0.016, w - 0.036, h - 0.03); g.fillStyle = t[3]; g.fillRect(0.02, h - 0.014, w - 0.036, 0.006); }],
  oakband: [0.3, 0.2, (g, w, h) => foliage(g, w, h, TONES.oak, { cell: 0.1, stem: 0.016 })],
  /** The dressed ledge over an iron bay: a row of ringed piercings under a row of short cuts. */
  pierced: [0.17, 0.24, (g, w, h, t = TONES.granite) => { ground(g, w, h, t[3]); g.fillStyle = t[1]; g.fillRect(w * 0.18, 0.012, w * 0.64, 0.022); g.strokeStyle = t[1]; g.lineWidth = 0.022; g.beginPath(); g.ellipse(w / 2, h * 0.6, 0.036, 0.046, 0, 0, TAU); g.stroke(); }],
  /** Linked bars and eyes over the low window on Adams Street. */
  links: [0.28, 0.32, (g, w, h, t = TONES.granite) => { ground(g, w, h, t[1]); relief(g, t, 0.04, (k) => { k.moveTo(-0.05, h * 0.3); k.lineTo(w + 0.05, h * 0.3); k.moveTo(w / 2, 0.01); k.lineTo(w / 2, h * 0.6); }); relief(g, t, 0.03, (k) => { dot(k, 0, h * 0.62, 0.062); dot(k, w, h * 0.62, 0.062); k.moveTo(w / 2 - 0.07, h * 0.94); k.quadraticCurveTo(w / 2, h * 0.7, w / 2 + 0.07, h * 0.94); }); }],
  /** Mullions over the Adams door: ringed crosses between leaves. */
  cross: [0.24, 0.44, (g, w, h, t = TONES.soft) => { ground(g, w, h, t[1]); const c = w / 2, y = h * 0.36; bulge(g, t, 0.008, (k) => { for (const a of [0.35, 1.0, 1.57, 2.14, 2.79]) leaf(k, c, h * 0.68, a, 0.16, 0.035); }); relief(g, t, 0.026, (k) => { dot(k, c, y, 0.088); k.moveTo(c - 0.07, y); k.lineTo(c + 0.07, y); k.moveTo(c, y - 0.07); k.lineTo(c, y + 0.07); }); }],
  // jamb stones of the LaSalle arch, foot to head
  jamb0: [0.6, 0.57, (g, w, h) => strap(g, w, h, 0.15)], jamb1: [0.6, 0.57, (g, w, h) => strap(g, w, h, 0.2)],
  jamb2: [0.6, 0.57, (g, w, h, t = TONES.granite) => { ground(g, w, h, t[0]); frame(g, w, h, t); relief(g, t, 0.04, (k) => { for (const d of [-1, 1]) { k.moveTo(w / 2 + d * 0.24, h * 0.3); k.bezierCurveTo(w / 2 + d * 0.25, h * 0.85, w / 2 + d * 0.05, h * 0.95, w / 2 + d * 0.02, h * 0.62); spiral(k, w / 2 + d * 0.1, h * 0.56, 0.075, d > 0 ? Math.PI : 0, -d * 1.2, false); } }); bulge(g, t, 0.01, (k) => { for (const a of [-0.3, -0.9, -1.57, -2.24, -2.84]) leaf(k, w / 2, h * 0.42, a, 0.21, 0.045); }); }],

  // ------------------------------------------------------------------ iron, cut out where it is open
  /** A panel of the court's wrought balustrades: scrolls springing from a stem, and filled between. */
  lace: [0.56, 0.56, (g, w, h) => { const t = ['', '#2a2520', '#4d443a', '#756b5d']; foliage(g, w, h, t, { cell: 0.28, stem: 0.03 }); g.strokeStyle = t[2]; g.lineWidth = 0.022; g.strokeRect(0.005, 0.008, w - 0.01, h - 0.016); }, 200],
  /** The same work, closed in front of a dark ground: strings and fronts of the stairs. */
  string: [0.72, 0.4, (g, w, h) => foliage(g, w, h, DARK, { cell: 0.2, stem: 0.022 })],
  /** Great scrolls in low relief on the apron under the grand stair. */
  scroll: [1.2, 0.6, (g, w, h) => foliage(g, w, h, DARK, { cell: 0.6, stem: 0.04 })],
  /** Close stippled relief of the stair's side, the gallery posts and the lamps' drums. */
  stipple: [0.3, 0.3, (g, w, h) => { ground(g, w, h, DARK[0]); for (let j = 0; j < 5; j++) for (let i = -1; i < 5; i++) bulge(g, DARK, 0.005, (k) => dot(k, (i + 0.5 + (j & 1) / 2) * w / 5, (j + 0.5) * h / 5, 0.02)); }],
  /** Upright reeds and leaves of the iron frieze under the roof. */
  reed: [0.24, 0.47, (g, w, h) => { ground(g, w, h, DARK[0]); bulge(g, DARK, 0.008, (k) => { leaf(k, w / 2, h * 0.97, -Math.PI / 2, h * 0.9, 0.06); for (const x of [0, w]) leaf(k, x, h * 0.97, -Math.PI / 2, h * 0.66, 0.045); }); }],
  /** Pierced web of the ribs that carry the upper roof: round holes, and small ones between. */
  web: [0.42, 0.42, (g, w, h) => { ground(g, w, h, '#5d564c'); g.globalCompositeOperation = 'destination-out'; g.beginPath(); for (const [x, y, r] of [[w / 2, h / 2, 0.13], [0, h * 0.24, 0.045], [w, h * 0.24, 0.045], [0, h * 0.76, 0.045], [w, h * 0.76, 0.045]]) dot(g, x, y, r); g.fill(); g.globalCompositeOperation = 'source-over'; g.strokeStyle = '#8a8274'; g.lineWidth = 0.012; g.beginPath(); dot(g, w / 2, h / 2, 0.138); g.stroke(); }],
  /** Pierced lattice of the stair risers. */
  riser: [0.3, 0.15, (g, w, h) => { ground(g, w, h, '#2b2621'); g.strokeStyle = '#8a816f'; g.lineWidth = 0.011; g.beginPath(); for (let i = -4; i < 9; i++) { g.moveTo(i * 0.0375, 0); g.lineTo(i * 0.0375 + h, h); g.moveTo(i * 0.0375 + h, 0); g.lineTo(i * 0.0375, h); } g.stroke(); g.fillStyle = '#9a917e'; g.fillRect(-0.02, 0, w + 0.04, 0.014); g.fillRect(-0.02, h - 0.014, w + 0.04, 0.02); }, 220],
  /** Crossed bars of the screen under the grand stair, clear between. */
  grille: [0.36, 0.36, (g, w, h) => { g.strokeStyle = '#3b342c'; g.lineWidth = 0.02; g.beginPath(); for (let i = -3; i < 7; i++) { g.moveTo(i * 0.09, 0); g.lineTo(i * 0.09 + h, h); g.moveTo(i * 0.09 + h, 0); g.lineTo(i * 0.09, h); } g.stroke(); g.fillStyle = '#5a5044'; g.beginPath(); for (let j = 0; j <= 8; j++) for (let i = 0; i <= 8; i++) if (!((i + j) & 1)) dot(g, i * 0.045, j * 0.045, 0.017); g.fill(); }],
  /** Fascia of the gallery and the head of the walls: upright leaves in two heights. */
  fascia: [0.34, 0.3, (g, w, h, t = ['#4f483e', '#3c362e', '#766d5e', '#8f8675']) => { ground(g, w, h, t[0]); bulge(g, t, 0.009, (k) => { for (const x of [0, w]) leaf(k, x, h * 0.96, -Math.PI / 2, h * 0.86, 0.055); leaf(k, w / 2, h * 0.96, -Math.PI / 2, h * 0.62, 0.05); }); relief(g, t, 0.016, (k) => { for (const x of [0, w / 2, w]) for (const d of [-1, 1]) spiral(k, x + d * 0.045, h * 0.3, 0.032, d > 0 ? 2.6 : 0.5, d * 1.1); }); }],
  // ------------------------------------------------------------------ glass, floors and marble
  /** Leaded roof glass: the lines only, clear between. Squares set cornerwise in squares. */
  leads: [0.9, 0.9, (g, w, h) => { const n = 6, p = w / n; g.strokeStyle = '#f2eee4'; g.lineWidth = 0.013; g.beginPath(); for (let i = 0; i <= n; i++) { g.moveTo(i * p, 0); g.lineTo(i * p, h); g.moveTo(0, i * p); g.lineTo(w, i * p); } g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 0.009; g.beginPath(); for (let j = 0; j < n; j++) for (let i = (j & 1); i < n; i += 2) { const x = (i + 0.5) * p, y = (j + 0.5) * p; g.moveTo(x - p / 2, y); g.lineTo(x, y - p / 2); g.lineTo(x + p / 2, y); g.lineTo(x, y + p / 2); g.closePath(); } g.stroke(); }, 210],
  /** The court floor: small marble mosaic, mottled, worn paler in the walks. */
  mosaic: [1.8, 1.8, (g, w, h) => { const r = seeded(77), n = 72, p = w / n; ground(g, w, h, '#98917f'); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = Math.sin(TAU * i / n) * Math.cos(TAU * j / n) * 7 + Math.sin(TAU * (2 * i + j) / n) * 5 + Math.cos(TAU * (i - 3 * j) / n) * 5, k = Math.round(176 + a + (r() - 0.5) * 46); g.fillStyle = r() < 0.06 ? '#8b8272' : `rgb(${k},${Math.round(k * 0.965)},${Math.round(k * 0.9)})`; g.fillRect(i * p + 0.0015, j * p + 0.0015, p - 0.003, p - 0.003); } }, 130],
  carpet: [1.5, 1.5, (g, w, h) => { const r = seeded(19), n = 60, p = w / n; ground(g, w, h, '#47413a'); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = Math.round(82 + (r() - 0.5) * 34); g.fillStyle = `rgb(${k},${Math.round(k * 0.93)},${Math.round(k * 0.82)})`; g.fillRect(i * p + 0.002, j * p + 0.002, p - 0.004, p - 0.004); } }, 110],
  slab0: [1.1, 1.4, (g, w, h) => marble(g, w, h, 5), 110], slab1: [1.1, 1.4, (g, w, h) => marble(g, w, h, 23), 110], slab2: [1.1, 1.4, (g, w, h) => marble(g, w, h, 61), 110],
  /** A gathered muslin half curtain, hung on a rod. */
  curtain: [0.9, 1.3, (g, w, h) => { const r = seeded(7); ground(g, w, h, '#6b6558'); let x = -0.02; while (x < w) { const b = 0.045 + r() * 0.06, s = g.createLinearGradient(x, 0, x + b, 0), k = Math.round(112 + r() * 34); s.addColorStop(0, '#4d483e'); s.addColorStop(0.45, `rgb(${k},${Math.round(k * 0.95)},${Math.round(k * 0.84)})`); s.addColorStop(1, '#575145'); g.fillStyle = s; g.fillRect(x, 0, b + 0.002, h); x += b; } const d = g.createLinearGradient(0, 0, 0, h); d.addColorStop(0, 'rgba(30,26,20,0.45)'); d.addColorStop(0.12, 'rgba(30,26,20,0)'); d.addColorStop(1, 'rgba(30,26,20,0.3)'); g.fillStyle = d; g.fillRect(0, 0, w, h); }, 110],
  /** Fine gilt and marble mosaic of the vestibule borders. */
  gilt: [0.84, 0.42, (g, w, h) => { // close-set curling leaves that fill the whole band, no two alike
    const r = seeded(19), t = ['#614b25', '#4d3a1b', '#cdc4ae', '#ebe5d5'], nx = 8, ny = 4, C = []; ground(g, w, h, t[0]);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) C.push([(i + 0.5 + (j & 1) * 0.5 + (r() - 0.5) * 0.4) * w / nx, (j + 0.5 + (r() - 0.5) * 0.36) * h / ny, 0.046 + r() * 0.016, r() * TAU, r() < 0.5 ? 1 : -1]);
    const each = (f) => { for (const a of [-w, 0, w]) for (const b of [-h, 0, h]) for (const [x, y, q, e, d] of C) if (x + a > -0.15 && x + a < w + 0.15 && y + b > -0.15 && y + b < h + 0.15) f(x + a, y + b, q, e, d); };
    for (const [c, off] of [[t[1], 0.005], [t[2], 0]]) { g.fillStyle = c; each((x, y, q, e, d) => { // a leaf that swells and winds into an eye, with two lobes at its back
      const N = 16, L = [], R = []; for (let k = 0; k <= N; k++) { const v = k / N, a = e + d * v * 4.6, m = q * (1.15 - v * 0.82), b = 0.014 * Math.sin(Math.PI * Math.min(1, v * 1.15 + 0.08)) ** 0.7 + 0.002; L.push([x + off + (m + b) * Math.cos(a), y + off + (m + b) * Math.sin(a)]); R.push([x + off + (m - b) * Math.cos(a), y + off + (m - b) * Math.sin(a)]); }
      g.beginPath(); [...L, ...R.reverse()].forEach((p, k) => (k ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.fill(); g.beginPath(); dot(g, x + off, y + off, q * 0.24); g.fill();
      g.beginPath(); for (const v of [0.05, 0.9]) { const a = e + d * v; leaf(g, x + off + q * 1.1 * Math.cos(a), y + off + q * 1.1 * Math.sin(a), a - d * 0.9, q * 0.95, q * 0.26); } g.fill(); }); }
  }, 200],
};
/** Low relief in the court's dark iron. */
const DARK = ['#2f2923', '#241f1a', '#3d362e', '#4f473c'];
/** The broken face of a granite block: a rough height, lit from the upper left, with fine grit over it. */
function splitStone(g, w, h, seed, [R, G, B]) { // flat chips that meet at sharp edges, a pale pitched top and a dark foot
  const r = seeded(seed), N = 64, T = Array.from({ length: N * N }, r), at = (x, y) => T[((y % N + N) % N) * N + ((x % N + N) % N)], ease = (t) => t * t * (3 - 2 * t);
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j); return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };
  const chips = (size) => { const nx = Math.ceil(w / size) + 1, ny = Math.ceil(h / size) + 1, c = Array.from({ length: nx * ny }, (_, i) => [((i % nx) + r() - 0.3) * size, (Math.floor(i / nx) + r() - 0.3) * size, r() * 2 - 1]);
    return (x, y) => { const X = Math.floor(x / size), Y = Math.floor(y / size); let b = 9, v = 0; for (let j = Y - 1; j <= Y + 1; j++) for (let i = X - 1; i <= X + 1; i++) { if (i < 0 || j < 0 || i >= nx || j >= ny) continue; const q = c[j * nx + i], e = Math.hypot((q[0] - x) * 0.75 + (q[1] - y) * 0.3, q[1] - y); if (e < b) { b = e; v = q[2] * 0.55 + Math.max(-1, Math.min(1, (q[1] - y) / size * 1.5)) * 0.75; } } return v; }; };
  const big = chips(0.24), mid = chips(0.1), small = chips(0.04), d = 1 / 150;
  for (let y = 0; y < h; y += d) for (let x = 0; x < w; x += d) {
    const a = (noise(x * 14, y * 14) - 0.5) * 0.07, b = (noise(x * 14 + 31, y * 14 + 17) - 0.5) * 0.07, e = (noise(x * 6 + 3, 4) - 0.5) * 0.1, q = y / h;
    const edge = q < 0.16 + e ? 0.2 : q > 0.8 + e ? -0.34 * Math.min(1, (q - 0.8 - e) / 0.1) : 0;
    const k = Math.max(0.42, Math.min(1.5, 1 + big(x + a, y + b) * 0.1 + mid(x + a, y + b) * 0.14 + small(x + a * 0.5, y + b * 0.5) * 0.1 + edge + (noise(x * 5, y * 5) - 0.5) * 0.16)) * (0.91 + 0.18 * r());
    g.fillStyle = `rgb(${Math.min(255, Math.round(R * k))},${Math.min(255, Math.round(G * k))},${Math.min(255, Math.round(B * k))})`; g.fillRect(x, y, d * 1.05, d * 1.05); }
}
function frame(g, w, h, t) { g.strokeStyle = t[2]; g.lineWidth = 0.05; g.strokeRect(0.02, 0.02, w - 0.04, h - 0.04); g.strokeStyle = t[1]; g.lineWidth = 0.008; g.strokeRect(0.003, 0.003, w - 0.006, h - 0.006); }
/** A carved stone with an oval boss in crossing straps. */
function strap(g, w, h, ry, t = TONES.granite) {
  ground(g, w, h, t[0]); frame(g, w, h, t); const c = w / 2, y = h / 2;
  relief(g, t, 0.046, (k) => { k.moveTo(c + 0.14, y); k.ellipse(c, y, 0.14, ry, 0, 0, TAU); for (const a of [-1, 1]) for (const b of [-1, 1]) { k.moveTo(c + a * 0.05, y + b * (ry + 0.01)); k.lineTo(c + a * 0.12, y + b * 0.25); k.moveTo(c + a * 0.14, y + b * 0.05); k.bezierCurveTo(c + a * 0.26, y + b * 0.05, c + a * 0.16, y + b * 0.2, c + a * 0.27, y + b * 0.25); } });
  bulge(g, t, 0.014, (k) => { k.ellipse(c, y, 0.08, ry * 0.62, 0, 0, TAU); k.closePath(); }); bulge(g, t, 0.008, (k) => { for (const a of [-1, 1]) for (const b of [-1, 1]) dot(k, c + a * 0.235, y + b * 0.12, 0.03); });
}
/** One slab of veined white marble with its joint. */
function marble(g, w, h, seed) {
  const r = seeded(seed); ground(g, w, h, '#c6c0b3');
  for (let i = 0; i < 26; i++) { const x = r() * w, y = r() * h, a = 0.1 + r() * 0.35; const s = g.createRadialGradient(x, y, 0, x, y, a); const v = r() < 0.5 ? '236,232,222' : '158,152,142'; s.addColorStop(0, `rgba(${v},0.12)`); s.addColorStop(1, `rgba(${v},0)`); g.fillStyle = s; g.fillRect(0, 0, w, h); }
  const lean = 0.5 + r() * 0.7;
  for (let i = 0; i < 15; i++) { let x = r() * w * 1.5 - w * 0.25, y = -0.05; g.strokeStyle = `rgba(${i % 4 ? '112,107,100' : '86,80,74'},${0.07 + 0.2 * r()})`; g.lineWidth = 0.003 + 0.006 * r() ** 3; g.beginPath(); g.moveTo(x, y); while (y < h + 0.05) { x += (r() - 0.5) * 0.11 + lean * 0.03; y += 0.05 + r() * 0.05; g.lineTo(x, y); } g.stroke(); }
  g.strokeStyle = '#8d877b'; g.lineWidth = 0.009; g.strokeRect(0, 0, w, h); g.strokeStyle = 'rgba(240,236,226,0.6)'; g.lineWidth = 0.004; g.strokeRect(0.008, 0.008, w - 0.016, h - 0.016);
}

/** The ornaments, each painted the first time it is asked for. */
export function figures(kit) {
  const done = {}, out = { size: {} };
  for (const [name, [w, h, paint, res]] of Object.entries(PAINT)) {
    out.size[name] = [w, h];
    Object.defineProperty(out, name, { get: () => (name in done ? done[name] : (done[name] = kit.figure(w, h, (g, a, b) => paint(g, a, b), res && !kit.light ? { res } : undefined))) });
  }
  return out;
}
