/**
 * dock-heaps-1871.js — T-3947: the goods on the 1871 docks stand up off their ground.
 *
 * tools/build_landmarks.py lays the docks' heaps (`river_dock_heaps_1871`: coal, cord wood and
 * lumber, Colbert & Chamberlin 1871 p. 175) as coloured patches of ground. The pre-fire river
 * views (Copelin & Melander's "71. Chicago River, North from Randolph St.", LOC
 * LC-DIG-stereo-1s12616; Carbutt's "188. Chicago River from Rush Street Bridge", Art Institute
 * of Chicago 198675) show what stood on such docks: lumber in square piles capped with boards,
 * cord wood stacked in long ricks, and coal in heaps. Each patch is raised here into its goods:
 *
 *  * COAL: a heap on the patch's own outline, its sides at the angle coal lies at, a ridge along it.
 *  * CORD WOOD: ricks a little over a metre high and deep, in rows along the patch's long axis.
 *  * LUMBER: square piles of boards on bunks, their courses parted by cross-sticks, a pitch of
 *    boards on top.
 *
 * Heights, rows and pile sizes are ours (L-1871-river-front-3947); the heap's spot, size and
 * goods are the patch's, drawn by lot in build_landmarks.py. One merged mesh, a few thousand
 * triangles; it is part of the landmarks' group and shows and hides with it.
 *
 * T-4136 (the owner's 1871 walkthrough, 2026-12-11: "Like for example the coal piles"): the coal is
 * a smooth lumpy mound with its spill fraying into the planks, the lumber a pile in lifts of boards
 * with the stickers showing between them under a pitch of boards, the cord wood ricks of split log
 * ends between their stakes, each face drawn as its goods (heap-surfaces-1871.js, L-1871-heaps-4136).
 *
 * The 1871 smooth sweep, round 3 (Kevin, 2026-12-20: "anything that's supposed to be rounded and is
 * faceted blocky, please improve the fidelity of it"): on Full and Balanced a mound near the eye is
 * turned finely enough that its crest is a curve (COAL_NEAR_M), and all of it is cut into tiles the
 * view culls, where one mesh ten kilometres long was drawn whole at every stand.
 */
import * as THREE from 'three';
import { weather } from './weathering.js';
import { HEAP, coalMound, lumberLifts, patchHeapSurface } from './heap-surfaces-1871.js';

// Display (sRGB) values, converted once to the linear values a vertex colour must be.
const lin = (v) => (Array.isArray(v) ? v.map(lin) : v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const COL = Object.fromEntries(Object.entries({
  coal: [0.12, 0.115, 0.11], coalTop: [0.16, 0.15, 0.14],
  wood: [0.42, 0.31, 0.2], woodEnd: [0.62, 0.5, 0.36], woodDark: [0.26, 0.2, 0.14],
  lumber: [0.66, 0.54, 0.37], lumberCore: [0.36, 0.29, 0.2], stick: [0.3, 0.24, 0.17], cap: [0.42, 0.4, 0.36],
  cord: [0.5, 0.4, 0.28], stake: [0.3, 0.24, 0.17],
}).map(([k, v]) => [k, lin(v)]));

function rnd(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909); return ((h >>>= 0) % 100000) / 100000; };
}

const TILE_M = 500, COAL_TILE_M = 200;
/** A tile's coal is turned fine while the eye is within this of the tile's edge (metres). */
const COAL_NEAR_M = 60;

export function buildDockHeaps({ doc, groundH, detail = 'full', confidence = null } = {}) {
  const heaps = (doc?.grounds ?? []).filter((g) => /heaps/.test(g.id ?? ''));
  if (!heaps.length) return null;
  const light = detail === 'light';
  // the goods by tile (Light: all in one, which landmarks.js cuts into its own cells)
  const tiles = new Map();
  let pos, nor, col, idx, hp;
  const into = (kind, e, n, size) => {
    const i = light ? 0 : Math.floor(e / size), j = light ? 0 : Math.floor(n / size), key = light ? 'all' : `${kind}:${i},${j}`;
    let t = tiles.get(key);
    if (!t) tiles.set(key, t = { kind, i, j, pos: [], nor: [], col: [], idx: [], hp: [] });
    ({ pos, nor, col, idx, hp } = t);
  };
  // T-4790. The unused second component of a timber top counts whole
  // pieces across it. Start at one to leave zero for unmarked surfaces.
  // Carry it with the point when a triangle reverses its winding.
  const tri = (a, b, c, colour, code) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const L = Math.hypot(nx, ny, nz) || 1;
    nx /= L; ny /= L; nz /= L;
    if (ny < -0.01) { [b, c] = [c, b]; nx = -nx; ny = -ny; nz = -nz; }
    const v = pos.length / 3;
    for (const p of [a, b, c]) { pos.push(p[0], p[1], p[2]); nor.push(nx, ny, nz); col.push(colour[0], colour[1], colour[2]); hp.push(code, p[3]); }
    idx.push(v, v + 1, v + 2);
  };
  // an oriented box on the ground: centre (e, n), unit u along (e, n), sizes along u, across, up;
  // `codes` the surface of its top, its long sides and its ends (heap-surfaces-1871.js)
  const box = (e, n, y0, u, L, W, H, colour, endColour = colour, codes = [HEAP.none, HEAP.none, HEAP.none]) => {
    const v = [-u[1], u[0]];
    const P = (a, b, y) => [e + u[0] * a + v[0] * b, y0 + y, -(n + u[1] * a + v[1] * b)];
    const x = L / 2, z = W / 2;
    const face = (a, b, c, d, out, c0, k) => {
      // a wall facing `out` (world x, z), wound counter-clockwise as seen from that side
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const flip = (uy * vz - uz * vy) * out[0] + (ux * vy - uy * vx) * out[1] < 0;
      const v0 = pos.length / 3;
      for (const p of [a, b, c, d]) { pos.push(p[0], p[1], p[2]); nor.push(out[0], 0, out[1]); col.push(c0[0], c0[1], c0[2]); hp.push(k, 0); }
      if (flip) idx.push(v0, v0 + 2, v0 + 1, v0, v0 + 3, v0 + 2); else idx.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3);
    };
    // The logs lie across a rick. Boards lie along a lift.
    const logs = codes[0] === HEAP.cordTop;
    const count = Math.max(1, Math.round(logs ? L / .165 : W / .21));
    const top = (a,b) => [...P(a,b,H), codes[0] === HEAP.none ? 0 :
      1 + ((logs ? a : b) > 0 ? count : 0)];
    const lo = top(-x,-z), hi = top(x,z);
    tri(lo, top(x,-z), hi, colour, codes[0]);
    tri(lo, hi, top(-x,z), colour, codes[0]);
    const wu = [u[0], -u[1]], wv = [v[0], -v[1]];
    face(P(x, -z, 0), P(x, z, 0), P(x, z, H), P(x, -z, H), wu, endColour, codes[2]);
    face(P(-x, z, 0), P(-x, -z, 0), P(-x, -z, H), P(-x, z, H), [-wu[0], -wu[1]], endColour, codes[2]);
    face(P(x, z, 0), P(-x, z, 0), P(-x, z, H), P(x, z, H), wv, colour, codes[1]);
    face(P(-x, -z, 0), P(x, -z, 0), P(x, -z, H), P(-x, -z, H), [-wv[0], -wv[1]], colour, codes[1]);
  };
  // a pitch of boards over a pile: two slopes and its gable ends, a little over its sides
  const pitch = (e, n, y0, u, L, W, rise, colour) => {
    const v = [-u[1], u[0]];
    const P = (a, b, y) => [e + u[0] * a + v[0] * b, y0 + y, -(n + u[1] * a + v[1] * b)];
    const x = L / 2, z = W / 2;
    // The ridge is a joint shared by both courses of cover boards.
    const half = Math.max(1, Math.round(Math.hypot(z, rise) / .21));
    const top = (a,s) => [...P(a,s*z,s ? 0 : rise), 1 + (s+1)*half];
    for (const s of [-1,1]) {
      tri(top(-x,s), top(x,s), top(x,0), colour, HEAP.lumberTop);
      tri(top(-x,s), top(x,0), top(-x,0), colour, HEAP.lumberTop);
    }
  };
  /** A heap of coal: its mound laid into its tile, and on Full and Balanced its near form beside it. */
  const coal = (c) => {
    const levels = light ? [['coal', [3, 10, 1]]] : [['coal', [4, 16, 2]], ['near', [9, 40, 3]]];
    for (const [kind, [rings, segs, skirtRings]] of levels) mound(c, kind, rings, segs, skirtRings);
  };
  const mound = ({ mc, u, edge, H, ridge, seed, base, skirt }, kind, rings, segs, skirtRings) => {
    into(kind, mc[0], mc[1], COAL_TILE_M);
    const v = [-u[1], u[0]], r = rnd(`${seed}:tone`);
    const m = coalMound({ R: edge, H, ridge, seed, rings, segs, skirtRings, skirt });
    const v0 = pos.length / 3;
    for (let i = 0; i < m.pos.length; i += 3) {
      const a = m.pos[i], y = m.pos[i + 1], b = m.pos[i + 2];
      const e = mc[0] + u[0] * a + v[0] * b, n = mc[1] + u[1] * a + v[1] * b;
      // the skirt lies on the dock (the ground under it), the mound on its own foot, never under
      // the ground its spill starts from (its rim dipped 2 cm and a bare ring showed round it)
      const g = groundH(e, n);
      pos.push(e, m.heap[(i / 3) * 2] === HEAP.spill ? g + y : Math.max(base + 0.03 + y, g + 0.05), -n);
      const na = m.nor[i], nb = m.nor[i + 2];
      nor.push(u[0] * na + v[0] * nb, m.nor[i + 1], -(u[1] * na + v[1] * nb));
      const shade = 0.85 + 0.3 * r();
      col.push(COL.coal[0] * shade, COL.coal[1] * shade, COL.coal[2] * shade);
      hp.push(m.heap[(i / 3) * 2], m.heap[(i / 3) * 2 + 1]);
    }
    // the frame (a, y, b) -> (e, up, -n) may mirror: wind each triangle to face up
    for (let i = 0; i < m.idx.length; i += 3) {
      const A = v0 + m.idx[i], B = v0 + m.idx[i + 1], C = v0 + m.idx[i + 2];
      const ux = pos[B * 3] - pos[A * 3], uz = pos[B * 3 + 2] - pos[A * 3 + 2], vx = pos[C * 3] - pos[A * 3], vz = pos[C * 3 + 2] - pos[A * 3 + 2];
      if (uz * vx - ux * vz >= 0) idx.push(A, B, C); else idx.push(A, C, B);
    }
  };
  let count = 0;
  for (const g of heaps) {
    for (const [k, poly] of (g.polys ?? []).entries()) {
      const pts = poly.pts;
      if (!pts || pts.length < 3) continue;
      const r = rnd(`${g.id}:${k}`);
      const ce = pts.reduce((s, p) => s + p[0], 0) / pts.length, cn = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      // the patch's long axis (principal axis of its points)
      let sxx = 0, syy = 0, sxy = 0;
      for (const [e, n] of pts) { sxx += (e - ce) ** 2; syy += (n - cn) ** 2; sxy += (e - ce) * (n - cn); }
      const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
      const u = [Math.cos(ang), Math.sin(ang)], v = [-u[1], u[0]];
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const [e, n] of pts) {
        const a = (e - ce) * u[0] + (n - cn) * u[1], b = (e - ce) * v[0] + (n - cn) * v[1];
        a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b);
      }
      const len = (a1 - a0) * 0.82, wid = (b1 - b0) * 0.78;
      const mc = [ce + u[0] * (a0 + a1) / 2 + v[0] * (b0 + b1) / 2, cn + u[1] * (a0 + a1) / 2 + v[1] * (b0 + b1) / 2];
      const y0 = groundH(mc[0], mc[1]) - 0.05;
      if (poly.kind === 'coal') {
        // T-4136: a mound on the patch's own outline (its radius each way round, shrunk in a little),
        // a ridge along its long axis, its spill fraying out over the dock
        const ring = pts.map(([e, n]) => {
          const a = (e - mc[0]) * u[0] + (n - mc[1]) * u[1], b = (e - mc[0]) * v[0] + (n - mc[1]) * v[1];
          return [Math.atan2(b, a), Math.hypot(a, b) * 0.86];
        }).sort((p, q) => p[0] - q[0]);
        const edge = (t0) => {
          // the outline's radius at t, read between its two nearest corners round the ring
          const t = t0 > Math.PI ? t0 - Math.PI * 2 : t0;
          let i = ring.findIndex((p) => p[0] > t); if (i < 0) i = 0;
          const p = ring[(i - 1 + ring.length) % ring.length], q = ring[i];
          let span = q[0] - p[0]; if (span <= 0) span += Math.PI * 2;
          let at = t - p[0]; if (at < 0) at += Math.PI * 2;
          const f = Math.min(1, at / span), s = f * f * (3 - 2 * f);
          return Math.max(0.8, p[1] + (q[1] - p[1]) * s);
        };
        const H = 1.8 + r() * 1.6;
        coal({ mc, u, edge, H, ridge: Math.min(0.7, Math.max(0, 1 - wid / Math.max(len, 0.1))), seed: `${g.id}:${k}`, base: y0, skirt: 0.9 + r() * 0.6 });
      } else if (poly.kind === 'cordwood') {
        into('goods', mc[0], mc[1], TILE_M);
        // ricks along the long axis, a passage between each pair: each rick a run of cords (eight
        // feet or so, a shade different in height), its faces the split logs' ends, a stake at each end
        const rows = Math.max(1, Math.floor(wid / 2.6));
        for (let i = 0; i < rows; i++) {
          const b = -wid / 2 + (i + 0.5) * wid / rows;
          const H = 1.15 + r() * 0.35;
          const L = len * (0.7 + r() * 0.3);
          const c = [mc[0] + v[0] * b, mc[1] + v[1] * b];
          // (a few cords to a rick, each a little higher or lower; one box on Light)
          const cords = light ? 1 : Math.max(1, Math.min(3, Math.round(L / 2.44)));
          const step = L / cords;
          for (let j = 0; j < cords; j++) {
            const a = -L / 2 + (j + 0.5) * step;
            const h = H + (r() - 0.5) * 0.16;
            box(c[0] + u[0] * a, c[1] + u[1] * a, y0, u, step - 0.03, 1.22 + (r() - 0.5) * 0.06, h, COL.cord, COL.cord,
              [HEAP.cordTop, HEAP.cordFace, HEAP.cordEnd]);
          }
          if (!light) {
            for (const [sg, sb] of [[-1, -1], [1, 1]]) {
              const a = sg * (L / 2 + 0.06), bb = sb * 0.5;
              box(c[0] + u[0] * a + v[0] * bb, c[1] + u[1] * a + v[1] * bb, y0, u, 0.1, 0.1, H + 0.2, COL.stake);
            }
          }
        }
      } else if (poly.kind === 'lumber') {
        into('goods', mc[0], mc[1], TILE_M);
        // T-4136: square piles of boards on their bunks, in lifts with the stickers between them,
        // a pile in three under a pitch of boards (the boards run along the pile, u)
        const piles = Math.max(1, Math.round(len / 5.5));
        for (let i = 0; i < piles; i++) {
          const a = -len / 2 + (i + 0.5) * len / piles;
          const c = [mc[0] + u[0] * a, mc[1] + u[1] * a];
          const H = 2.6 + r() * 2.4, PL = len / piles - 1.4, PW = Math.min(wid, 4.8);
          box(c[0], c[1], y0, u, PL * 0.9, PW * 0.9, 0.35, COL.woodDark);
          for (const [x, y, z, w, h, d, core] of lumberLifts(r, PW, H - 0.35, PL, light)) {
            // the frame's x is across the boards (v), z along them (u)
            const e = c[0] + v[0] * x + u[0] * z, n = c[1] + v[1] * x + u[1] * z;
            const k = core ? 1 : 0.84 + r() * 0.26;
            const side = core ? COL.lumberCore : COL.lumber.map((x) => x * k), end = core ? COL.lumberCore : COL.woodEnd.map((x) => x * k);
            box(e, n, y0 + 0.35 + y, u, d, w, h, side, end,
              [HEAP.lumberTop, HEAP.lumberSide, HEAP.lumberEnd]);
          }
          // T-4136: a cover of boards on a pile in three; the rest stand open, their top course showing
          if (r() < 0.34) pitch(c[0], c[1], y0 + H, u, PL + 0.3, PW + 0.3, Math.min(0.5, PW * 0.1), COL.cap);
        }
      }
      count++;
    }
  }
  if (!tiles.size) return null;
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.96, metalness: 0, name: 'context-1871-dock-heaps' });
  weather(material, 'heap');      // the heaps' grime and soot, blotched (weathering.js)
  patchHeapSurface(material, { bump: !light });   // T-4136: the coal's lumps, the boards, the log ends
  confidence?.patch(material);
  const geometries = [];
  const lay = (t, name, [ox, oz] = [0, 0]) => {
    if (ox || oz) for (let i = 0; i < t.pos.length; i += 3) { t.pos[i] -= ox; t.pos[i + 2] -= oz; }
    const geometry = new THREE.BufferGeometry(), n = t.pos.length / 3;
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(t.pos, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(t.nor, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(t.col, 3));
    geometry.setAttribute('aHeap', new THREE.Float32BufferAttribute(t.hp, 2));
    geometry.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(n).fill(1), 1));
    geometry.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(t.idx, 1) : new THREE.Uint16BufferAttribute(t.idx, 1));
    geometry.computeBoundingSphere(); geometry.computeBoundingBox();
    geometries.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = !light; mesh.receiveShadow = true;
    mesh.userData = { layer: 'context', confidence: 'reconstructed', triangles: t.idx.length / 3, liberty: 'L-1871-river-front-3947' };
    return mesh;
  };
  const meshes = []; let triangles = 0;
  for (const [key, t] of tiles) {
    if (t.kind === 'near') continue;
    triangles += t.idx.length / 3;
    const name = `dock-heaps:${doc.scene}:${key}`;
    if (light || t.kind === 'goods') { meshes.push(lay(t, name)); continue; }
    // the coal: two forms of the one tile about its middle, three's LOD taking the one for the eye's distance
    const at = [(t.i + 0.5) * COAL_TILE_M, -(t.j + 0.5) * COAL_TILE_M], lod = new THREE.LOD();
    lod.name = name; lod.position.set(at[0], 0, at[1]);
    lod.addLevel(lay(tiles.get(key.replace('coal', 'near')), `${name}:near`, at), 0);
    lod.addLevel(lay(t, `${name}:far`, at), COAL_NEAR_M + COAL_TILE_M * Math.SQRT1_2, 0.04);
    meshes.push(lod);
  }
  // T-4009: the build lists (3.8 MB) are in the geometry now; `dispose` below kept them
  tiles.clear(); pos = nor = col = idx = hp = null;
  return { meshes, census: { heaps: count, triangles }, dispose: () => { for (const g of geometries) g.dispose(); material.dispose(); } };
}
