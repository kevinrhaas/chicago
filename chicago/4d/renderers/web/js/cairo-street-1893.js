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

// [west, east, south, north], metres: the lane between the two rows, and the court round the
// mosque. The registered outlines (data/context/1893.json, midway_18) bound each strip.
export const CAIRO_STREET = Object.freeze({
  // Above the fair's own walks (WALK_LIFT .082), whose gravel and brick edging cross the lane:
  // the photograph shows one pavement from wall to wall.
  lift: .125, cell: 4, tint: '#d3b795',
  strips: Object.freeze([
    // a little under the low steps of both rows, so no lawn shows along the walls
    [3286.4, 3356.6, -11047.7, -11040.9],
    [3231.6, 3286.4, -11048, -11041.2],
    [3231.6, 3242.9, -11065.2, -11048],
    [3256.1, 3286.4, -11065.2, -11048],
  ]),
  /** The paved margin before each row's shops, on the row's own low step: [from, to] along its wall, `deep` metres in. */
  margins: Object.freeze([
    { from: [3232, -11041.53], to: [3356.6, -11040.67], deep: 1.5, lift: .128 },
    { from: [3356.6, -11047.2], to: [3286.4, -11047.68], deep: 1.42, lift: .128 },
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
  for (const [w, e, s, n] of strips) {
    const nx = Math.max(1, Math.round((e - w) / cell)), ny = Math.max(1, Math.round((n - s) / cell));
    const at = (i, j) => { const x = w + (e - w) * i / nx, y = s + (n - s) * j / ny; return [x, ground(x, y) + lift, -y]; };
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
  const record = { id: 'cairo_street_1893', label: 'Street in Cairo', e: 3264, n: -11045, confidence: 'reconstructed',
    source_ids: ['union_news_jackson_park_1893'],
    note: 'The street between the Cairo house fronts was paved with small blocks, as a view of its procession shows. Their colour is a guess. The extent follows the registered outlines of the four buildings.' };
  out.pieces.push({ piece, pick: () => record });
}
