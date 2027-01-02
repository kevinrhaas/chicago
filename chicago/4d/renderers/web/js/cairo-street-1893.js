// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * cairo-street-1893.js — the ground of the Street in Cairo (T-4618).
 *
 * The walks compiled for the fair leave the lane and the court between the Cairo buildings as
 * lawn, so the street ran as a strip of grass between two paths. The photographs the buildings
 * were drawn from (the parade lantern slide and the procession view cited in CAIRO-DETAIL.md)
 * show the whole width between the house fronts open, without a kerb. This lays that ground
 * over the lane and the court, inside the concession's own walls and clear of its four
 * registered buildings. Its extent between the fronts and its colour are ours
 * (L-1893-cairo-street-4618).
 *
 * T-4953: the view down the street in Picturesque Chicago shows it paved in small oblong blocks,
 * laid in courses across the walk with their joints broken, each block a little lighter or darker
 * than the next. The blocks are drawn as a repeating tile; their size is read beside the people.
 */
import * as THREE from 'three';
import { lettering } from './fair-signs-1893.js';

// Four-sided stretches of ground, each from its south-west corner round by the east, metres: the
// street as the coloured ground plan of 1893 bends it between the registered outlines
// (data/context/1893.json, midway_18), from the west gate to the south-east one.
export const CAIRO_STREET = Object.freeze({
  // Above the fair's own walks (WALK_LIFT .082), whose gravel and brick edging cross the lane:
  // the photograph shows one pavement from wall to wall.
  lift: .125, cell: 4, tint: '#d3b795',
  strips: Object.freeze([
    // the west gate and the narrow way in between the temple and the wedge
    [[3245.9, -11070.9], [3256.5, -11070.85], [3256.5, -11060.9], [3245.9, -11060.9]],
    [[3245.9, -11060.9], [3256.5, -11060.9], [3256.5, -11055.27], [3245.4, -11055.35]],
    [[3245.4, -11055.3], [3256.5, -11055.3], [3256.5, -11049.1], [3245.4, -11049.1]],
    [[3256.5, -11060.85], [3266.9, -11057.7], [3266.9, -11049.1], [3256.5, -11049.1]],
    [[3266.9, -11057.7], [3279.2, -11053.9], [3279.2, -11047.95], [3267, -11050.5]],
    // the street widening as it turns east, and the lane north of the shops
    [[3279.2, -11053.9], [3306.5, -11045.75], [3306.5, -11043.45], [3279.2, -11043.3]],
    [[3266.9, -11043.3], [3294.1, -11043.5], [3294.1, -11035.8], [3266.7, -11036]],
    [[3294.1, -11043.5], [3311.9, -11043.64], [3311.9, -11038.4], [3294.1, -11038.55]],
    [[3311.9, -11043.64], [3322.85, -11043.72], [3322.85, -11039.95], [3311.9, -11040.05]],
    // past the mosque, then south beside the stables to the other gate
    [[3322.85, -11043.72], [3348, -11043.4], [3346.2, -11035.4], [3322.85, -11035.56]],
    [[3333.5, -11053.3], [3350.3, -11053.2], [3348, -11043.4], [3333.5, -11043.5]],
    [[3348.1, -11070.1], [3354.35, -11070.1], [3350.35, -11053.2], [3344.05, -11053.2]],
    // the passage between the wedge and the mosque, closed on the street by the dark corner house
    [[3312.5, -11070.35], [3313.9, -11070.35], [3313.8, -11050.9], [3307.6, -11050.9]],
    [[3306, -11044.4], [3313.8, -11044.4], [3313.8, -11043.6], [3306, -11043.4]],
  ]),
  /** The paved margin before each row's shops, on the row's own low step: [from, to] along its wall, `deep` metres in. */
  margins: Object.freeze([
    { from: [3266.7, -11035.98], to: [3294.1, -11035.78], deep: 1.5, lift: .128 },
    { from: [3322.9, -11035.56], to: [3346.2, -11035.37], deep: 1.5, lift: .128 },
    { from: [3294.15, -11038.685], to: [3311.9, -11038.545], deep: 1.7, lift: .128 },
    { from: [3311.9, -11040.185], to: [3322.8, -11040.105], deep: 2.2, lift: .128 },
    { from: [3306.1, -11045.76], to: [3256.6, -11060.81], deep: 1.42, lift: .128 },
    { from: [3313.7, -11044.2], to: [3306.55, -11044.2], deep: 2.6, lift: .128 },
    { from: [3333.3, -11043.575], to: [3313.8, -11043.72], deep: 4.7, lift: .128 },
  ]),
});

/** One repeat of the paving: `metres` across, blocks of `block` metres in broken courses. */
export const CAIRO_PAVING = Object.freeze({ metres: [1.6, 1.2], block: [0.32, 0.15] });
let paving;
function pavingTile() {
  if (paving) return paving;
  const [mw, mh] = CAIRO_PAVING.metres, [bw, bh] = CAIRO_PAVING.block, W = 256, H = 192, data = new Uint8Array(W * H * 4);
  const noise = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const across = Math.round(mw / bw), down = Math.round(mh / bh);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const row = Math.floor(y / H * down), fy = y / H * down - row, u = x / W * across + (row % 2) / 2, col = Math.floor(u) % across, fx = u - Math.floor(u);
    const joint = fy < 0.1 || fx < 0.05, k = joint ? 0.66 : 0.84 + 0.16 * noise(col, row) - 0.06 * noise(x, y);
    const i = 4 * (y * W + x);
    data[i] = 255 * k; data[i + 1] = 255 * k * (joint ? 0.97 : 0.985); data[i + 2] = 255 * k * (joint ? 0.94 : 0.97); data[i + 3] = 255;
  }
  paving = new THREE.DataTexture(data, W, H);
  paving.colorSpace = THREE.SRGBColorSpace;
  paving.wrapS = paving.wrapT = THREE.RepeatWrapping;
  paving.magFilter = THREE.LinearFilter; paving.minFilter = THREE.LinearMipmapLinearFilter;
  paving.generateMipmaps = true; paving.anisotropy = 8; paving.needsUpdate = true;
  return paving;
}

export function addCairoStreet(out, ground, confidence, detail) {
  const { lift, tint, strips } = CAIRO_STREET, cell = CAIRO_STREET.cell * (detail === 'light' ? 2 : 1);
  const positions = [], colors = [], uvs = [], c = new THREE.Color(tint);
  for (const [a, b, d, f] of strips) {
    const span = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]);
    const nx = Math.max(1, Math.round(Math.max(span(a, b), span(f, d)) / cell)), ny = Math.max(1, Math.round(Math.max(span(a, f), span(b, d)) / cell));
    const at = (i, j) => {
      const u = i / nx, v = j / ny, [x, y] = [0, 1].map((k) => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (f[k] * (1 - u) + d[k] * u) * v);
      return [x, ground(x, y) + lift, -y];
    };
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
        const p = at(i + u, j + v);
        positions.push(...p);
        // courses run across the street, from house to house
        uvs.push(p[2] / CAIRO_PAVING.metres[0] - 6900, p[0] / CAIRO_PAVING.metres[1] - 2700);
        colors.push(c.r, c.g, c.b);
      }
    }
  }
  for (const { from: [e0, n0], to: [e1, n1], deep, lift: up } of CAIRO_STREET.margins) {
    const l = Math.hypot(e1 - e0, n1 - n0), dx = (e1 - e0) / l, dn = (n1 - n0) / l, nx = Math.round(l / cell);
    const at = (i, j) => { const u = l * i / nx, d = .03 + deep * j, x = e0 + dx * u - dn * d, y = n0 + dn * u + dx * d; return [x, ground(x, y) + up, -y]; };
    for (let i = 0; i < nx; i++) for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      const p = at(i + u, v);
      positions.push(...p); uvs.push(p[2] / CAIRO_PAVING.metres[0] - 6900, p[0] / CAIRO_PAVING.metres[1] - 2700); colors.push(c.r, c.g, c.b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(positions.length / 3).fill(.5), 1));
  geo.computeVertexNormals();
  // The depth bias of the street ribbons and board walks: it lies on the lawn without flicker.
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, map: pavingTile(), roughness: .96,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -4 });
  confidence?.patch(material);
  const piece = new THREE.Mesh(geo, material);
  piece.name = 'context:fair:cairo-street-1893:grade';
  piece.receiveShadow = true;
  const record = { id: 'cairo_street_1893', label: 'Street in Cairo', e: 3300, n: -11041, confidence: 'reconstructed',
    source_ids: ['union_news_jackson_park_1893'],
    note: 'The street between the Cairo house fronts was paved with small blocks, as a view of its procession shows. Their colour is a guess. The extent follows the ground plan of 1893.' };
  out.pieces.push({ piece, pick: () => record });
  out.pieces.push({ piece: marquee(ground, confidence, detail), pick: () => record });
}

/**
 * The striped canopy before the south-east gate (T-4953). Official Views plate 103 shows a ridged
 * awning on thin poles, open at its south end so that the dark underside shows, widening to the gate, its valance cut in tabs, and a banner lettered CAIRO STREET on a mast
 * with a crescent. Place and size come from that plate's camera. Its colours are ours.
 */
export const CAIRO_MARQUEE = Object.freeze({ west: 3341.2, east: 3347.3, eastN: 3349.5, south: -11085, north: -11071.6, eave: 2.18, ridge: 3.45 });
function marquee(ground, confidence, detail) {
  const M = CAIRO_MARQUEE, light = detail === 'light', position = [], colour = [], mid = (M.west + M.east) / 2, midN = (M.west + M.eastN) / 2;
  const base = Math.max(...[M.west, M.east].flatMap((e) => [M.south, M.north].map((n) => ground(e, n))));
  const tint = (c) => new THREE.Color(c), red = tint('#8f4a3d'), cream = tint('#efe6d0'), ink = tint('#2b2523'), iron = tint('#3a332e');
  const put = (c, ...p) => { for (const i of p.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) { const [e, n, y] = p[i]; position.push(e, base + y, -n); colour.push(c.r, c.g, c.b); } };
  const both = (c, ...p) => { put(c, ...p); put(c, ...p.slice().reverse()); };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const sw = [M.west, M.south, M.eave], se = [M.east, M.south, M.eave], ne = [M.eastN, M.north, M.eave], nw = [M.west, M.north, M.eave];
  const s = [mid, M.south, M.ridge], n = [midN, M.north, M.ridge], under = tint('#4b403b'), under2 = tint('#625349');
  // cloth in stripes down each slope, sagging a little between its supports
  const slope = (a, b, d, e, count) => {
    const rows = light ? 1 : 4, sag = (t) => -0.13 * Math.sin(Math.PI * t);
    for (let i = 0; i < count; i++) for (let j = 0; j < rows; j++) {
      const at = (u, v) => { const p = mix(mix(a, b, u), mix(e, d, u), v); return [p[0], p[1], p[2] + sag(v)]; };
      const q = [at(i / count, j / rows), at((i + 1) / count, j / rows), at((i + 1) / count, (j + 1) / rows), at(i / count, (j + 1) / rows)];
      put(i % 3 === 1 ? red : cream, ...q); put(i % 2 ? under : under2, ...q.slice().reverse());
    }
  };
  const k = light ? 1 : 2;
  slope(se, ne, n, s, 30 * k); slope(nw, sw, s, n, 30 * k);
  both(cream, nw, ne, n);
  // the valance: a band, then tabs of cloth
  for (const [a, b, c] of [[sw, se, 22], [se, ne, 44], [nw, sw, 44], [s, se, 15], [sw, s, 15]]) {
    const count = light ? c / 2 : c, drop = (p, d) => [p[0], p[1], p[2] - d];
    both(cream, drop(a, 0.14), drop(b, 0.14), b, a);
    for (let i = 0; i < count; i++) { const l = mix(a, b, (i + 0.08) / count), r = mix(a, b, (i + 0.92) / count); both(i % 2 ? red : cream, drop(l, 0.32), drop(r, 0.32), drop(r, 0.14), drop(l, 0.14)); }
  }
  const pole = (e, m, y0, y1, r, c = iron) => { const q = light ? 5 : 9; for (let i = 0; i < q; i++) { const p = (j, y) => [e + r * Math.cos(j * 2 * Math.PI / q), m + r * Math.sin(j * 2 * Math.PI / q), y]; put(c, p(i, y0), p(i + 1, y0), p(i + 1, y1), p(i, y1)); } };
  for (const e of [M.west + 0.05, M.east - 0.05]) for (const m of [M.south + 0.05, -11080.5, -11076, M.north + 0.15]) pole(e, m, -0.3, M.eave, 0.035);
  const mast = [M.east - 3, M.south + 1.5];
  pole(...mast, -0.3, 5.0, 0.03);
  // the crescent on the mast
  for (let i = 0, q = light ? 8 : 18; i < q; i++) {
    const p = (j, r, w) => { const a = Math.PI * (1.08 + 0.84 * j / q); return [mast[0] + r * Math.cos(a), mast[1] - 0.01, 5.2 + r * Math.sin(a) * w]; };
    both(iron, p(i, 0.2, 1), p(i + 1, 0.2, 1), p(i + 1, 0.19, 0.72), p(i, 0.19, 0.72));
  }
  // the banner, hung slack between the mast and a shorter pole
  pole(mast[0] + 1.95, mast[1], -0.3, 4.2, 0.022);
  const w = 1.85, rows = light ? 4 : 12, cloth = (u, v, o = 0) => [mast[0] + 0.05 + u, mast[1] - 0.02 - o, 3.52 + v + 0.1 * (2 * u / w - 1) ** 2 - 0.13 * u / w];
  for (let i = 0; i < rows; i++) both(ink, cloth(w * i / rows, 0), cloth(w * (i + 1) / rows, 0), cloth(w * (i + 1) / rows, 0.72), cloth(w * i / rows, 0.72));
  lettering((c, ...p) => put(cream, ...p.map(([x, y, z]) => cloth(x, y, 0.012 - z))), 'CAIRO STREET', w / 2, 0.16, 0, 1.68, 0.4, '#efe6d0', 'roman');
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  geo.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(position.length / 3).fill(.5), 1));
  geo.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 });
  confidence?.patch(material);
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'context:fair:cairo-street-1893:marquee';
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
