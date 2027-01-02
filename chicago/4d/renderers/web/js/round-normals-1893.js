/**
 * round-normals-1893.js — round 1893 pieces shade round (T-4452).
 *
 * The owner, 2026-12-20: "anything that's supposed to be rounded and is faceted blocky, please
 * improve the fidelity of it". Most 1893 builders emit triangle soups with one normal per face,
 * so a drum, a dome, a column, an urn or the balloon is lit facet by facet and reads as a
 * polygon however many sides it has. This pass gives every vertex of such a piece the normal of
 * the surface it approximates: the mean of the face normals that meet at its position and lie
 * within CREASE of its own, only where the faces are small enough to be a curve (ROUND_M).
 *
 * The smoothed normals go in their own attribute (`aRoundNormal`, three signed bytes) and are
 * read only for lighting (`beginnormal_vertex`): the `normal` attribute stays the face's, because
 * the fair's finish coats classify faces by it (fair-materials-1893.js FAIR_STONE, FAIR_ADMIN,
 * the halls' planar grain) and fair-photo-1893.js lays its photographs in the face's plane.
 * A geometry with no round faces gets no attribute; a missing attribute reads zero and keeps
 * the face normal. Deliberately polygonal forms keep their edges: CREASE passes curves of
 * ten sides or more, so an octagonal kiosk's 45 degrees stays a corner; only a piece under
 * SMALL_M across its curve is smoothed from six sides up.
 *
 * Cost: three bytes a vertex on the geometries that have curves, nothing a frame.
 */
import * as THREE from 'three';

export const CREASE_DEG = 37;          // 360/37 ≈ 9.7: ten sides and up read as round
export const ROUND_M = 14;             // a curve's radius at most this (m): domes yes, roof ridges of long halls no
// A small piece turned on six or eight sides (a baluster, an urn, a lamp post, a column's
// necking, a globe) is a round thing drawn cheaply, never a deliberate octagon: those are
// buildings and kiosks, metres across. Up to SMALL_DEG when the curve is that tight.
export const SMALL_DEG = 61;
export const SMALL_M = 1.2;
const COS = Math.cos(SMALL_DEG * Math.PI / 180), WIDE = CREASE_DEG * Math.PI / 180;
const Q = 200;                          // positions joined at 5 mm

/** Never smoothed: people, plants, water, flags and cloth (their own shading), and ground. */
const SKIP = /(^|[:_-])(figures?|attendants?|people|crowd|visitors?|trees?|palms?|flowers?|hedges?|grass|lawns?|plants?|flags?|us_flag|bunting|banners?|water|ripples|wake|spray|jets?|glow|lamp-light|illumination|fireworks?|smoke|steam|shadows?|sky|name-cards|streets|midway|grade|terrain)([:_-]|$)/i;

/**
 * Smoothed normals for `geometry`, or null when nothing in it is round. Exported for the test.
 * Each vertex's face is the triangle it belongs to (its first, when indexed); two faces at one
 * position are joined when their normals are within CREASE and the curve they make is tight:
 * centroid spacing / angle ≤ ROUND_M.
 * `corner`: a turn sharper than this many degrees stays an edge (a canted bay, in city-kit-1893.js).
 */
export function roundNormals(geometry, { corner = SMALL_DEG } = {}) {
  const steps = roundNormalsSteps(geometry, Math.cos(corner * Math.PI / 180));
  let r = steps.next();
  while (!r.done) r = steps.next();
  return r.value;
}

/** The same, in slices: yields every few thousand cells so a caller can hand the frame back. */
function* roundNormalsSteps(geometry, sharp = COS) {
  const pos = geometry.attributes.position, nrm = geometry.attributes.normal;
  if (!pos || !nrm || pos.itemSize !== 3) return null;
  const n = pos.count, index = geometry.index;
  const flat = (a) => (a.isInterleavedBufferAttribute || a.itemSize !== 3 || a.normalized || !(a.array instanceof Float32Array)) ? null : a.array;
  let P = flat(pos), N = flat(nrm);
  if (!P) { P = new Float32Array(n * 3); for (let i = 0; i < n; i++) { P[3 * i] = pos.getX(i); P[3 * i + 1] = pos.getY(i); P[3 * i + 2] = pos.getZ(i); } }
  if (!N) { N = new Float32Array(n * 3); for (let i = 0; i < n; i++) { N[3 * i] = nrm.getX(i); N[3 * i + 1] = nrm.getY(i); N[3 * i + 2] = nrm.getZ(i); } }
  // Vertices grouped by position: a chained hash table on 5 mm cells.
  let size = 1; while (size < n * 2) size <<= 1;
  const mask = size - 1;
  const head = new Int32Array(size).fill(-1), next = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const k = (Math.imul(Math.round(P[3 * i] * Q), 73856093) ^ Math.imul(Math.round(P[3 * i + 1] * Q), 19349663) ^ Math.imul(Math.round(P[3 * i + 2] * Q), 83492791)) & mask;
    next[i] = head[k]; head[k] = i;
  }
  // The centroid of each vertex's face, wanted only where two faces meet at an angle.
  let C = null;
  const centroids = () => {
    C = new Float32Array(n * 3);
    const seen = new Uint8Array(n), idx = index?.array;
    const faces = index ? index.count / 3 : n / 3;
    for (let f = 0; f < faces; f++) {
      const a = idx ? idx[3 * f] : 3 * f, b = idx ? idx[3 * f + 1] : 3 * f + 1, c = idx ? idx[3 * f + 2] : 3 * f + 2;
      const cx = (P[3 * a] + P[3 * b] + P[3 * c]) / 3, cy = (P[3 * a + 1] + P[3 * b + 1] + P[3 * c + 1]) / 3, cz = (P[3 * a + 2] + P[3 * b + 2] + P[3 * c + 2]) / 3;
      if (!seen[a]) { seen[a] = 1; C[3 * a] = cx; C[3 * a + 1] = cy; C[3 * a + 2] = cz; }
      if (!seen[b]) { seen[b] = 1; C[3 * b] = cx; C[3 * b + 1] = cy; C[3 * b + 2] = cz; }
      if (!seen[c]) { seen[c] = 1; C[3 * c] = cx; C[3 * c + 1] = cy; C[3 * c + 2] = cz; }
    }
  };
  let out = null;
  let smoothed = 0;
  for (let k = 0; k < size; k++) {
    if ((k & 65535) === 65535) yield;
    const first = head[k];
    if (first < 0 || next[first] < 0) continue;          // one vertex alone in its cell
    for (let i = first; i >= 0; i = next[i]) {
      const nx = N[3 * i], ny = N[3 * i + 1], nz = N[3 * i + 2];
      const px = P[3 * i], py = P[3 * i + 1], pz = P[3 * i + 2];
      let sx = nx, sy = ny, sz = nz, joined = 0;
      for (let j = first; j >= 0; j = next[j]) {
        if (j === i) continue;
        if (Math.abs(px - P[3 * j]) > 0.004 || Math.abs(py - P[3 * j + 1]) > 0.004 || Math.abs(pz - P[3 * j + 2]) > 0.004) continue;
        const d = nx * N[3 * j] + ny * N[3 * j + 1] + nz * N[3 * j + 2];
        if (d < sharp || d > 0.99985) continue;          // a corner, or the same face's twin
        if (!C) centroids();
        const angle = Math.acos(d);
        const gap = Math.hypot(C[3 * i] - C[3 * j], C[3 * i + 1] - C[3 * j + 1], C[3 * i + 2] - C[3 * j + 2]);
        if (gap / angle > (angle > WIDE ? SMALL_M : ROUND_M)) continue;   // a broad crease, not a curve
        sx += N[3 * j]; sy += N[3 * j + 1]; sz += N[3 * j + 2]; joined++;
      }
      if (!joined) continue;
      if (!out) out = new Int8Array(n * 3);
      const l = Math.hypot(sx, sy, sz) || 1;
      out[3 * i] = Math.round(sx / l * 127); out[3 * i + 1] = Math.round(sy / l * 127); out[3 * i + 2] = Math.round(sz / l * 127);
      smoothed++;
    }
  }
  if (!smoothed) return null;
  // Vertices not joined to anything keep their own normal.
  for (let i = 0; i < n; i++) {
    if (out[3 * i] || out[3 * i + 1] || out[3 * i + 2]) continue;
    out[3 * i] = Math.round(N[3 * i] * 127); out[3 * i + 1] = Math.round(N[3 * i + 1] * 127); out[3 * i + 2] = Math.round(N[3 * i + 2] * 127);
  }
  return { normals: out, smoothed };
}

const vertex = /* glsl */`
attribute vec3 aRoundNormal;
`;
const lighting = /* glsl */`
#include <beginnormal_vertex>
  if (dot(aRoundNormal, aRoundNormal) > 0.25) objectNormal = normalize(aRoundNormal);
`;

function patch(material) {
  material.userData.roundNormals1893 = true;
  const prior = material.onBeforeCompile;
  let priorKey = '';
  try { priorKey = String(material.customProgramCacheKey()); } catch { priorKey = ''; }
  material.onBeforeCompile = function (shader, renderer) {
    if (typeof prior === 'function') prior.call(this, shader, renderer);
    shader.vertexShader = vertex + shader.vertexShader.replace('#include <beginnormal_vertex>', lighting);
  };
  material.customProgramCacheKey = () => `${priorKey}|round-normals-1893-1`;
  material.needsUpdate = true;
}

/**
 * Smooth the round pieces under `root` (context.js addFairMassing, once the fair is assembled).
 * Returns what it did, for a test.
 */
export async function smoothRoundPieces1893(root, { sliceMs = 8 } = {}) {
  const meshes = [];
  root.traverse((mesh) => {
    if (!mesh.isMesh || mesh.isSkinnedMesh) return;
    const name = mesh.name || '';
    if (!(name.startsWith('context:fair:') || name.startsWith('fair_1893')) || SKIP.test(name)) return;
    const g = mesh.geometry;
    if (!g?.attributes?.normal || g.morphAttributes?.position) return;
    meshes.push(mesh);
  });
  // Hand the frame back every sliceMs: the whole fair is a few seconds of work on a phone,
  // and the loading screen keeps drawing meanwhile.
  let t = performance.now();
  const breathe = async () => {
    if (performance.now() - t < sliceMs) return;
    await new Promise((resolve) => setTimeout(resolve, 0));
    t = performance.now();
  };
  const done = new Map();
  let geometries = 0, vertices = 0, materials = 0;
  for (const mesh of meshes) {
    const g = mesh.geometry;
    let round = done.get(g);
    if (round === undefined) {
      round = !!g.attributes.aRoundNormal;
      if (!round) {
        const steps = roundNormalsSteps(g);
        let r = steps.next();
        while (!r.done) { await breathe(); r = steps.next(); }
        if (r.value) {
          g.setAttribute('aRoundNormal', new THREE.BufferAttribute(r.value.normals, 3, true));
          geometries++; vertices += r.value.smoothed; round = true;
        }
        await breathe();
      }
      done.set(g, round);
    }
    if (!round) continue;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (!m || m.userData?.roundNormals1893 || m.flatShading || !(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial)) continue;
      patch(m); materials++;
    }
  }
  return { geometries, vertices, materials };
}
