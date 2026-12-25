// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * cairo-street-1893.js — the ground of the Street in Cairo (T-4618).
 *
 * The walks compiled for the fair leave the lane and the court between the Cairo buildings as
 * lawn, so the street ran as a strip of grass between two paths. The photographs the buildings
 * were drawn from (the parade lantern slide and the procession view cited in CAIRO-DETAIL.md)
 * show the whole width between the house fronts as bare trodden ground. This lays that ground
 * over the lane and the court, inside the concession's own walls and clear of its four
 * registered buildings. Its extent between the fronts and its colour are ours
 * (L-1893-cairo-street-4618).
 */
import * as THREE from 'three';

// [west, east, south, north], metres: the lane between the two rows, and the court round the
// mosque. The registered outlines (data/context/1893.json, midway_18) bound each strip.
export const CAIRO_STREET = Object.freeze({
  lift: .06, cell: 4, tint: '#c9b48f',
  strips: Object.freeze([
    [3286.4, 3356.6, -11047.3, -11041.7],
    [3231.6, 3286.4, -11048, -11041.9],
    [3231.6, 3242.9, -11065.2, -11048],
    [3256.1, 3286.4, -11065.2, -11048],
  ]),
});

export function addCairoStreet(out, ground, confidence, detail) {
  const { lift, tint, strips } = CAIRO_STREET, cell = CAIRO_STREET.cell * (detail === 'light' ? 2 : 1);
  const positions = [], colors = [], c = new THREE.Color(tint);
  for (const [w, e, s, n] of strips) {
    const nx = Math.max(1, Math.round((e - w) / cell)), ny = Math.max(1, Math.round((n - s) / cell));
    const at = (i, j) => { const x = w + (e - w) * i / nx, y = s + (n - s) * j / ny; return [x, ground(x, y) + lift, -y]; };
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
        positions.push(...at(i + u, j + v));
        colors.push(c.r, c.g, c.b);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(positions.length / 3).fill(.5), 1));
  geo.computeVertexNormals();
  // The depth bias of the street ribbons and board walks: it lies on the lawn without flicker.
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .96,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  confidence?.patch(material);
  const piece = new THREE.Mesh(geo, material);
  piece.name = 'context:fair:cairo-street-1893:grade';
  piece.receiveShadow = true;
  const record = { id: 'cairo_street_1893', label: 'Street in Cairo', e: 3264, n: -11045, confidence: 'reconstructed',
    source_ids: ['union_news_jackson_park_1893'],
    note: 'The street between the Cairo house fronts was bare trodden ground, as the photographs of its processions show. Its extent here follows the registered outlines of the four buildings.' };
  out.pieces.push({ piece, pick: () => record });
}
