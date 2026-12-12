// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fire-ruins.js — T-3863: what lies in and about the ruins in the days after the Great Fire.
 *
 * city-fire.js draws the buildings burnt: frame houses down to their heaps (grey ash by the
 * Tuesday), stone and brick blocks as smoked shells, a third of them fallen. This adds, in the
 * after-fire free roam only (after-fire.js), what the accounts and the pictures of those days put
 * among them (data/fire/1871_after.json, each cited there):
 *
 *   RUBBLE  heaps of the ruin's own brick or stone: over the whole footprint where the walls came
 *           down, and spilled out toward the street where they stand, as the Tribune building's
 *           ruins are drawn with brick and stone heaped before them (Andreas vol. 2 p. 492), and
 *           the streets "strewn with fallen bricks and stones" (Colbert and Chamberlin p. 389);
 *   SAFES   iron safes among the South Division's ruins, "two or three score to every block"
 *           (C&C p. 394);
 *   COAL    a mile of coal heaps along the South Branch, still alight, "a mountain-range of flame
 *           along the river" at the Tuesday's dawn and burning for nearly a week (C&C pp. 282-283,
 *           324): low mounds grey with ash and glowing red in their crevices, and their smoke,
 *           through city-fire.js's `alight` (T-4136: the glow in the heap, no flame on top;
 *           heap-surfaces-1871.js);
 *   GROUND  every burnt lot black with soot and charcoal, grey ash drifted in it, ragged past the
 *           lot's edge (the owner, 2026-11-29: "more soot ... blacker covered with soot"; the
 *           photographs of the burnt district show no yard or lawn left);
 *   KERFOOT W. D. Kerfoot's board shanty in Washington Street, 12 by 16 feet, "W.D. KERFOOT'S
 *           BLOCK - FIRST IN THE BURNT DISTRICT" along its roof, built to the engraving of it
 *           (Andreas vol. 3 p. 62), up from the Tuesday morning.
 *
 * Rubble is smoked (its brick or stone a third to two thirds showing through the soot).
 * Rubble, safes and ground are instanced (one draw each), within a radius of the visitor by detail
 * (`ruins.radius_m`), placed again when they have walked a stretch or the clock has moved an hour.
 * The shanty is a handful of meshes and three painted signs. Nothing here is solid to walk into
 * (left over). How big, where and how many is reconstructed (L-1871-after-fire-3863).
 */
import * as THREE from 'three';
import { hash01, minutesOf } from './fire-map.js';
import { kerfootUp } from './after-fire.js';
import { coalMound, HEAP, patchHeapSurface } from './heap-surfaces-1871.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/** Rubble tones (linear), the two the downtown was built of: red brick, and buff limestone ("Athens marble"). */
const BRICK = [0.3, 0.14, 0.095], STONE = [0.52, 0.47, 0.38];
const COAL = [0.03, 0.029, 0.03];
const SAFE = [0.06, 0.058, 0.055];
/** The places are placed again when the eye has moved this far (m), or the clock an hour. */
export const REPLACE_M = 50;
export const CAP = Object.freeze({ rubble: 700, safes: 260, coal: 24, ground: 900 });
/** The share of a ruin's own colour its smoked rubble keeps, least to most (the rest is soot). */
const RUBBLE_SOOT = [0.32, 0.62];
/** How far past its lot a ruin's ground is sooted, as a share of its sides. */
export const GROUND_SPREAD = 1.22;

/** The ground of a burnt lot: soot and charcoal black at the middle, ash in grey drifts, ragged to
 *  nothing at its edge (the photographs of the burnt district: every lot black, the ash blown into
 *  the angles of the walls). A canvas: alpha in the edge, the drifts in its colour. */
function groundTexture() {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d');
  g.fillStyle = '#121110'; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 160; i++) {
    const r = (k) => hash01(`ground:${i}:${k}`);
    const v = r('v') < 0.7 ? Math.round(8 + r('d') * 22) : Math.round(70 + r('d') * 60);
    g.fillStyle = `rgba(${v},${v - 2},${Math.max(0, v - 5)},${0.25 + r('a') * 0.5})`;
    g.beginPath(); g.ellipse(r('x') * N, r('y') * N, 4 + r('w') * 30, 2 + r('h') * 12, r('t') * Math.PI, 0, Math.PI * 2); g.fill();
  }
  // The ragged edge: alpha falls off from the middle, broken by noise.
  const img = g.getImageData(0, 0, N, N), d = img.data;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x + 0.5) / N * 2 - 1, v = (y + 0.5) / N * 2 - 1;
    const edge = Math.max(Math.abs(u), Math.abs(v)) + 0.14 * (hash01(`ge:${x >> 3},${y >> 3}`) - 0.5);
    d[(y * N + x) * 4 + 3] = Math.round(255 * clamp((0.98 - edge) / 0.2, 0, 1));
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** A low irregular heap, unit footprint (radius 1) and height 1, its base at y = 0. */
function heapGeometry(seed, detail = 2) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 0.78 + 0.44 * hash01(`${seed}:${Math.round(x * 7)},${Math.round(y * 7)},${Math.round(z * 7)}`);
    x *= n; z *= n;
    y = Math.max(0, y) * (0.7 + 0.5 * hash01(`${seed}:y:${Math.round(x * 5)},${Math.round(z * 5)}`));
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

/** T-4136: a coal heap's mound, its outline radius 1 (scaled per heap), `H` metres high (its own
 *  height share rides the embers' pattern), its spill a tenth of its radius past the outline. */
function coalHeapGeometry(H, light = false) {
  // its outline ragged where carts tipped it and men dug into it
  const rag = (t) => 1 + 0.1 * Math.sin(3 * t + 0.7) + 0.06 * Math.sin(5 * t + 2.1) + 0.04 * Math.sin(9 * t + 4.0);
  const m = coalMound({ R: rag, H: 1, ridge: 0.3, seed: 'after-fire-coal', rings: light ? 4 : 7, segs: light ? 14 : 28, skirtRings: light ? 1 : 2, skirt: 0.12 });
  for (let i = 1; i < m.heap.length; i += 2) if (m.heap[i - 1] === HEAP.coal) m.heap[i] *= H;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(m.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(m.nor, 3));
  g.setAttribute('aHeap', new THREE.Float32BufferAttribute(m.heap, 2));
  g.setIndex(m.idx);
  return g;
}

/** Broken brick and stone: a speckle of chunks and their shadows, white-grey (tinted per instance). */
function rubbleTexture() {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d');
  g.fillStyle = '#8a8580'; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 1400; i++) {
    const r = (k) => hash01(`rubble:${i}:${k}`);
    const x = r('x') * N, y = r('y') * N, w = 3 + r('w') * 11, h = 2 + r('h') * 6, a = r('a') * Math.PI;
    const v = Math.round(110 + r('v') * 145);
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = 'rgba(20,18,16,0.55)'; g.fillRect(-w / 2 + 1.5, -h / 2 + 1.5, w, h);
    g.fillStyle = `rgb(${v},${v - 4},${v - 9})`; g.fillRect(-w / 2, -h / 2, w, h);
    g.restore();
  }
  // Soot and ash in streaks: the heaps came down blackened (the owner, 2026-11-29: "more soot").
  for (let i = 0; i < 260; i++) {
    const r = (k) => hash01(`soot:${i}:${k}`);
    g.fillStyle = `rgba(14,13,12,${0.3 + r('a') * 0.45})`;
    g.beginPath(); g.ellipse(r('x') * N, r('y') * N, 6 + r('w') * 26, 3 + r('h') * 10, r('t') * Math.PI, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

/** A sign painted as the engraving letters it: black capitals on a white board. */
function signTexture(lines, { w = 512, h = 96, bg = '#e9e4d6', ink = '#16130f' } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = ink; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6);
  g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  const total = lines.reduce((s, l) => s + l.size, 0);
  let y = (h - total) / 2;
  for (const l of lines) {
    g.font = `${l.weight ?? 700} ${l.size}px Georgia, 'Times New Roman', serif`;
    const width = g.measureText(l.text).width, max = w - 22;
    g.save(); g.translate(w / 2, y + l.size / 2);
    if (width > max) g.scale(max / width, 1);
    g.fillText(l.text, 0, 0); g.restore();
    y += l.size;
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Boards: horizontal planks of rough pine, their joints dark (the engraving's hatching). */
function boardTexture(seed = 'boards') {
  const W = 256, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const rows = 8;
  for (let i = 0; i < rows; i++) {
    const v = 150 + Math.round(hash01(`${seed}:${i}`) * 40);
    g.fillStyle = `rgb(${v},${v - 18},${v - 42})`; g.fillRect(0, (i * H) / rows, W, H / rows);
    for (let k = 0; k < 30; k++) {
      const r = (x) => hash01(`${seed}:${i}:${k}:${x}`);
      g.fillStyle = `rgba(70,52,34,${0.12 + r('a') * 0.18})`;
      g.fillRect(r('x') * W, (i * H) / rows + r('y') * (H / rows), 20 + r('w') * 60, 1);
    }
    g.fillStyle = 'rgba(40,30,20,0.85)'; g.fillRect(0, ((i + 1) * H) / rows - 2, W, 2);
  }
  // Vertical butt joints, staggered.
  for (let i = 0; i < rows; i++) {
    const x = Math.round(hash01(`${seed}:j:${i}`) * W);
    g.fillStyle = 'rgba(40,30,20,0.8)'; g.fillRect(x, (i * H) / rows, 2, H / rows);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

/** A sash of panes: dark glass behind white bars (the engraving's 3 by 4). */
function sashTexture() {
  const c = document.createElement('canvas'); c.width = 96; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#1c1f22'; g.fillRect(0, 0, 96, 128);
  for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(120,130,140,${0.08 + hash01(`pane:${i}`) * 0.12})`; g.fillRect(hash01(`px:${i}`) * 90, hash01(`py:${i}`) * 120, 30, 6); }
  g.fillStyle = '#d9d2c2';
  for (const x of [0, 31, 63, 92]) g.fillRect(x, 0, 4, 128);
  for (const y of [0, 31, 62, 64, 95, 124]) g.fillRect(0, y, 96, 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * THE RUINS. `engine` is city-fire.js (`ruins`, `alight`, `minute`), `doc` the after-fire data,
 * `rows()` the context's street rows (for which way a standing ruin spills), `groundAt(e, n)`,
 * `tier()` the detail ('full'|'balanced'|'light').
 */
export function createFireRuins({ parent, engine, doc, rows = () => [], groundAt = () => 0, tier = () => 'full' } = {}) {
  const group = new THREE.Group(); group.name = 'fire-ruins'; group.visible = false; parent?.add?.(group);
  const R = doc?.ruins ?? {}, COALD = doc?.coal_heaps ?? {}, K = doc?.kerfoot ?? null;
  const rubbleMap = rubbleTexture();
  // A brick's size, not a heap's: the chunks repeat round the heap (its UVs span it once).
  rubbleMap.repeat.set(10, 5);
  const rubbleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: rubbleMap, roughness: 0.97, metalness: 0 });
  const rubble = new THREE.InstancedMesh(heapGeometry('rubble', 2), rubbleMat, CAP.rubble);
  rubble.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP.rubble * 3), 3);
  rubble.name = 'fire-ruins:rubble'; rubble.count = 0; rubble.frustumCulled = false;
  const safeGeo = new THREE.BoxGeometry(0.85, 1.15, 0.75); safeGeo.translate(0, 0.575, 0);
  const safes = new THREE.InstancedMesh(safeGeo, new THREE.MeshStandardMaterial({ color: new THREE.Color(...SAFE), roughness: 0.6, metalness: 0.55 }), CAP.safes);
  safes.name = 'fire-ruins:safes'; safes.count = 0; safes.frustumCulled = false;
  // T-4136 (the owner's walkthrough, 2026-12-11: "faceted low-poly mound with flame cards on top"):
  // each heap a smooth lumpy mound with its spill (heap-surfaces-1871.js), its lumps grey with ash
  // and its crevices glowing (`glow`, while it burns), breathing as embers do (`time`)
  const coalGlow = { value: 0 }, coalTime = { value: 0 };
  const coalMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(...COAL), roughness: 0.88, metalness: 0.05 });
  patchHeapSurface(coalMat, { bump: tier() !== 'light', glow: coalGlow, time: coalTime });
  const coal = new THREE.InstancedMesh(coalHeapGeometry(COALD.height_m ?? 3.2, tier() === 'light'), coalMat, CAP.coal);
  coal.name = 'fire-ruins:coal'; coal.count = 0; coal.frustumCulled = false;
  // The burnt lots' ground (the owner, 2026-11-29): black under every ruin, frame or stone, so no
  // lawn or yard shows green in the burnt district.
  const groundGeo = new THREE.PlaneGeometry(1, 1); groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({ map: groundTexture(), color: 0xffffff, roughness: 1, metalness: 0,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  groundMat.name = 'fire-ruins:ground';
  const ground = new THREE.InstancedMesh(groundGeo, groundMat, CAP.ground);
  ground.name = 'fire-ruins:ground'; ground.count = 0; ground.frustumCulled = false; ground.renderOrder = 1; ground.receiveShadow = false;
  group.add(ground, rubble, safes, coal);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), scl = new THREE.Vector3();

  // The South Branch's east bank, read off the coal heaps' line (each 16 m east of it): a ruin east
  // of it and south of the main river is in the South Division, where the safes lay.
  const heaps = (COALD.at ?? []).filter((p) => Array.isArray(p) && p.every(Number.isFinite));
  function inSouth(e, n) {
    if (n > -40 || !heaps.length) return false;
    let best = heaps[0];
    for (const h of heaps) if (Math.abs(h[1] - n) < Math.abs(best[1] - n)) best = h;
    return e > best[0] - 6;
  }

  // Which side of a standing ruin faces the street: the side whose middle is nearest a street row.
  let streetRows = null;
  function streetSide(pts) {
    streetRows ??= (rows() ?? []).filter((r) => Array.isArray(r?.a) && Array.isArray(r?.b));
    let best = null;
    for (let i = 0; i < 4; i++) {
      const a = pts[i], b = pts[(i + 1) % 4], me = (a[0] + b[0]) / 2, mn = (a[1] + b[1]) / 2;
      let d = Infinity;
      for (const r of streetRows) {
        const [ax, ay] = r.a, [bx, by] = r.b, dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
        if (Math.max(ax, bx) < me - 80 || Math.min(ax, bx) > me + 80 || Math.max(ay, by) < mn - 80 || Math.min(ay, by) > mn + 80) continue;
        const t = clamp(((me - ax) * dx + (mn - ay) * dy) / L, 0, 1);
        d = Math.min(d, Math.hypot(ax + t * dx - me, ay + t * dy - mn) - (r.width_m ?? 10) / 2);
      }
      if (!best || d < best.d) best = { i, d, a, b, me, mn };
    }
    return best;
  }

  let placedAt = null, placedMin = null, on = false;
  const stats = { rubble: 0, safes: 0, coal: 0, ground: 0, ruins: 0 };
  function place(v) {
    const radius = (R.radius_m ?? {})[tier()] ?? (R.radius_m?.full ?? 320);
    const list = engine.ruins?.(v.e, v.n, radius) ?? [];
    let nr = 0, ns = 0, ng = 0;
    const col = new THREE.Color();
    for (const r of list) {
      if (ng < CAP.ground && Array.isArray(r.pts) && r.pts.length >= 4) {
        const P = r.pts, gl1 = Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]), gl2 = Math.hypot(P[2][0] - P[1][0], P[2][1] - P[1][1]);
        const ga = Math.atan2(P[1][1] - P[0][1], P[1][0] - P[0][0]);
        const gb = Number.isFinite(r.base) ? r.base : groundAt(r.e, r.n);
        pos.set(r.e, gb + 0.05, -r.n); q.setFromAxisAngle(up, ga); scl.set(gl1 * GROUND_SPREAD + 1, 1, gl2 * GROUND_SPREAD + 1);
        m4.compose(pos, q, scl); ground.setMatrixAt(ng++, m4);
      }
      if (r.kind !== 'masonry') continue;
      if (nr >= CAP.rubble - 2) break;
      const rr = (k) => hash01(`ruin:${r.key}:${k}`);
      const tone = rr('tone') < 0.62 ? BRICK : STONE;
      const pts = r.pts, ang = Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0]);
      const L1 = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]), L2 = Math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1]);
      const base = Number.isFinite(r.base) ? r.base : groundAt(r.e, r.n);
      const put = (e, n, sx, h, sz, yaw, k) => {
        pos.set(e, base - 0.15, -n); q.setFromAxisAngle(up, yaw); scl.set(sx, h, sz);
        m4.compose(pos, q, scl); rubble.setMatrixAt(nr, m4);
        const j = RUBBLE_SOOT[0] + (RUBBLE_SOOT[1] - RUBBLE_SOOT[0]) * rr(`j${k}`);
        col.setRGB(tone[0] * j, tone[1] * j, tone[2] * j); rubble.setColorAt(nr, col); nr++;
      };
      if (r.wallsFall) {
        // The walls down: the building in a heap over its cellar, highest in the middle.
        // The heap's outline swells to 1.22 of its radius: 0.42 keeps it on the lot, off the walk and the alley.
        put(r.e, r.n, L1 * 0.42, 1.2 + 1.8 * rr('h') * Math.min(1, (r.top - r.base) / 14), L2 * 0.42, ang, 'all');
      } else {
        // The walls standing: what fell outward lies along the street side, from the wall into the walk.
        const s = streetSide(pts);
        if (s) {
          const de = s.b[0] - s.a[0], dn = s.b[1] - s.a[1], len = Math.hypot(de, dn) || 1;
          const ox = dn / len, oy = -de / len;        // outward normal (the corners run counter-clockwise)
          const sgn = (s.me + ox - r.e) ** 2 + (s.mn + oy - r.n) ** 2 > (s.me - r.e) ** 2 + (s.mn - r.n) ** 2 ? 1 : -1;
          const pieces = len > 18 ? 2 : 1;
          for (let p = 0; p < pieces && nr < CAP.rubble - 1; p++) {
            const f = pieces === 1 ? 0.5 : 0.28 + 0.44 * p + (rr(`f${p}`) - 0.5) * 0.1;
            const e = s.a[0] + de * f + sgn * ox * 0.9, n = s.a[1] + dn * f + sgn * oy * 0.9;
            put(e, n, (len / pieces) * (0.32 + 0.12 * rr(`w${p}`)), 0.7 + 0.9 * rr(`hh${p}`), 2.2 + 1.2 * rr(`d${p}`), Math.atan2(dn, de), `s${p}`);
          }
        }
        // And inside, the floors and roof fallen into the cellar, seen through the openings.
        if (nr < CAP.rubble - 1) put(r.e, r.n, L1 * 0.36, 1.0 + rr('in') * 1.2, L2 * 0.36, ang, 'in');
      }
      // Safes among the South Division's ruins.
      if (inSouth(r.e, r.n)) {
        const want = (R.safes_per_ruin ?? 0.9), count = Math.floor(want) + (rr('safes') < want % 1 ? 1 : 0);
        for (let k = 0; k < count && ns < CAP.safes; k++) {
          const u = 0.2 + 0.6 * rr(`su${k}`), w = 0.2 + 0.6 * rr(`sv${k}`);
          const e = pts[0][0] + (pts[1][0] - pts[0][0]) * u + (pts[3][0] - pts[0][0]) * w;
          const n = pts[0][1] + (pts[1][1] - pts[0][1]) * u + (pts[3][1] - pts[0][1]) * w;
          const tilt = (rr(`st${k}`) - 0.5) * 0.5;
          pos.set(e, base + (r.wallsFall ? 0.9 : 0.4) * rr(`sy${k}`), -n);
          q.setFromEuler(new THREE.Euler(tilt, rr(`sa${k}`) * Math.PI * 2, tilt * 0.6));
          const big = 0.8 + 0.5 * rr(`sb${k}`); scl.set(big, big, big);
          m4.compose(pos, q, scl); safes.setMatrixAt(ns++, m4);
        }
      }
    }
    rubble.count = nr; safes.count = ns; ground.count = ng; ground.instanceMatrix.needsUpdate = true;
    rubble.instanceMatrix.needsUpdate = true; if (rubble.instanceColor) rubble.instanceColor.needsUpdate = true;
    safes.instanceMatrix.needsUpdate = true;
    stats.rubble = nr; stats.safes = ns; stats.ground = ng; stats.ruins = list.length;
  }

  // The coal heaps: each its mound, and its fire through the engine's `alight`.
  const coalUntil = typeof COALD.burn_until === 'string' ? minutesOf(COALD.burn_until) : Infinity;
  const coalR = COALD.radius_m ?? 9, coalH = COALD.height_m ?? 3.2;
  const coalHeaps = heaps.slice(0, CAP.coal).map(([e, n], i) => {
    const rr = (k) => hash01(`coal:${i}:${k}`);
    return { e, n, base: groundAt(e, n), r: coalR * (0.8 + 0.4 * rr('r')), h: coalH * (0.75 + 0.5 * rr('h')), yaw: rr('a') * Math.PI * 2, rr };
  });
  for (const [i, c] of coalHeaps.entries()) {
    pos.set(c.e, c.base + 0.02, -c.n); q.setFromAxisAngle(up, c.yaw); scl.set(c.r, c.h * 0.8, c.r * 0.8);   // T-4136: burnt down from its stacked height
    m4.compose(pos, q, scl); coal.setMatrixAt(i, m4);
  }
  coal.count = coalHeaps.length; coal.instanceMatrix.needsUpdate = true;
  const unAlight = [];
  function burning() {
    const m = engine.minute;
    return on && Number.isFinite(m) && m < coalUntil;
  }
  for (const c of coalHeaps) {
    const fn = () => {
      if (!burning()) return null;
      // Lower by the end of the week (C&C p. 324: "nearly a week before the great coal heaps ceased").
      const left = clamp((coalUntil - engine.minute) / (4 * 1440), 0.35, 1);
      // T-4136: no flame stands on the heap; it smoulders (its embers are in its surface) and smokes
      return { flames: [], top: { x: c.e, y: c.base + c.h * 0.7, z: -c.n }, sparks: 0,
        smoke: { rate: 1.4 * left, opts: { dark: 0.5, glow: 0.25, size: 3.2, up: 2.4, life: 16, spread: c.r * 0.45, glowLife: 1, thin: 0.03 } } };
    };
    unAlight.push(engine.alight?.(fn) ?? (() => {}));
  }

  // Kerfoot's shanty, 12 by 16 feet, built to the engraving (Andreas vol. 3 p. 62).
  const shanty = K && Number.isFinite(K.e) && Number.isFinite(K.n) ? buildShanty(K, groundAt) : null;
  if (shanty) group.add(shanty);

  return {
    group, stats,
    /** On (the after-fire roam) or off. */
    setOn(v) { on = !!v; group.visible = on; if (!on) { placedAt = null; placedMin = null; } },
    get on() { return on; },
    /** One frame: placed again about the visitor `v` ({ e, n }) when they have walked off, or the clock moved. */
    update(v) {
      if (!on || !v) return;
      const m = engine.minute;
      if (shanty) shanty.visible = Number.isFinite(m) && kerfootUp(K, m);
      coalGlow.value = burning() ? clamp((coalUntil - m) / (4 * 1440), 0.35, 1) : 0;
      coalTime.value = (performance.now() / 1000) % 3600;
      if (!placedAt || Math.hypot(v.e - placedAt.e, v.n - placedAt.n) > REPLACE_M || placedMin === null || Math.abs((m ?? 0) - placedMin) >= 60) {
        placedAt = { e: v.e, n: v.n }; placedMin = m ?? 0;
        place(v);
      }
    },
    /** Placed again now (the clock jumped, the visitor moved). */
    invalidate() { placedAt = null; },
    dispose() {
      for (const f of unAlight) { try { f(); } catch { /* gone */ } }
      group.removeFromParent();
      group.traverse((o) => { o.geometry?.dispose?.(); for (const m of [].concat(o.material ?? [])) { m.map?.dispose?.(); m.dispose?.(); } });
    },
    snapshot: () => ({ on, ...stats, coal: coal.count, kerfoot: !!shanty?.visible }),
  };
}

/** The shanty: board walls, a shed roof, a door and two sashes in its front, its three signs and the notice board. */
function buildShanty(K, groundAt) {
  const g = new THREE.Group(); g.name = 'fire-ruins:kerfoot';
  const W = K.width_m ?? 4.88, D = K.depth_m ?? 3.66, H = K.height_m ?? 3.0;
  const base = groundAt(K.e, K.n);
  g.position.set(K.e, base, -K.n);
  // The front faces `heading_deg` (a compass bearing); the group's +z is its front.
  g.rotation.y = Math.PI - ((K.heading_deg ?? 180) * Math.PI) / 180;
  const boards = boardTexture('kerfoot');
  const wallMat = (rx, ry) => { const t = boards.clone(); t.needsUpdate = true; t.repeat.set(rx, ry); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.92, side: THREE.DoubleSide }); };
  const front = new THREE.Mesh(new THREE.PlaneGeometry(W, H), wallMat(W / 2.4, H / 2.4)); front.position.set(0, H / 2, D / 2 + 0.001);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W, H * 0.92), wallMat(W / 2.4, H / 2.6)); back.position.set(0, H * 0.46, -D / 2); back.rotation.y = Math.PI;
  const sideShape = (sgn) => {
    const geo = new THREE.BufferGeometry();
    const hb = H * 0.92, z0 = -D / 2, z1 = D / 2;
    const v = [0, 0, z0, 0, 0, z1, 0, H, z1, 0, hb, z0];
    const uv = [0, 0, D / 2.4, 0, D / 2.4, H / 2.4, 0, hb / 2.4];
    geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(sgn > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, wallMat(1, 1)); m.position.x = (sgn * W) / 2; return m;
  };
  g.add(front, back, sideShape(1), sideShape(-1));
  // The roof: boards falling to the back, a little over the walls, battens along its front edge.
  const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 0.06, D + 0.25), new THREE.MeshStandardMaterial({ color: 0x5f554a, roughness: 0.95 }));
  roof.position.set(0, H * 0.96 + 0.03, 0); roof.rotation.x = Math.atan2(H * 0.08, D);
  g.add(roof);
  const dark = new THREE.MeshStandardMaterial({ color: 0x0d0c0b, roughness: 1 });
  // The door, open, at the middle of the front; the sashes either side of it.
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.05), dark); door.position.set(0.1, 1.03, D / 2 + 0.006); g.add(door);
  const sash = new THREE.MeshStandardMaterial({ map: sashTexture(), roughness: 0.4 });
  for (const x of [-1.45, 1.55]) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 1.4), sash); s.position.set(x, 1.55, D / 2 + 0.006); g.add(s);
  }
  // The signs (the engraving's lettering).
  const sign = (tex, w, h, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
    m.position.set(x, y, z); m.rotation.y = ry; g.add(m); return m;
  };
  sign(signTexture([{ text: "W.D. KERFOOT'S BLOCK", size: 56 }, { text: 'FIRST IN THE BURNT DISTRICT', size: 22 }], { w: 768, h: 110 }), 3.2, 0.46, 0, H + 0.26, D / 2 - 0.05);
  sign(signTexture([{ text: 'REAL ESTATE OFFICE W. D. KERFOOT', size: 44 }], { w: 768, h: 72 }), 2.5, 0.24, 0.1, 2.45, D / 2 + 0.012);
  sign(signTexture([{ text: '89 Washington Street', size: 52, weight: 600 }], { w: 512, h: 84 }), 1.6, 0.27, 0.1, 2.18, D / 2 + 0.014);
  // Kerfoot's own line on the board (Andreas v3 p. 61); where it hung is not drawn: on the side to the walk.
  sign(signTexture([{ text: 'W. D. KERFOOT.', size: 40 }, { text: 'Everything gone but', size: 30, weight: 500 }, { text: 'wife, children, and energy.', size: 30, weight: 500 }], { w: 512, h: 150 }),
    1.6, 0.47, W / 2 + 0.012, 1.85, 0, Math.PI / 2);
  // The long board of removal notices, leaning by the door.
  const notices = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 512; const x = c.getContext('2d');
    x.fillStyle = '#d8d0bd'; x.fillRect(0, 0, 64, 512);
    for (let i = 0; i < 26; i++) { x.fillStyle = 'rgba(30,26,22,0.75)'; x.fillRect(8, 14 + i * 19, 20 + hash01(`n${i}`) * 34, 3); x.fillRect(8, 20 + i * 19, 12 + hash01(`m${i}`) * 40, 2); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.34, 2.3, 0.03), [0, 0, 0, 0, 1, 1].map((k) => (k ? new THREE.MeshStandardMaterial({ map: notices, roughness: 0.85 }) : new THREE.MeshStandardMaterial({ color: 0x8a7458 }))));
  board.position.set(0.95, 1.12, D / 2 + 0.32); board.rotation.x = -0.16; g.add(board);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.userData.kerfoot = true;
  return g;
}
