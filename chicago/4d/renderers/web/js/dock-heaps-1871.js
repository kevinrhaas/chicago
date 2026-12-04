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
 */
import * as THREE from 'three';
import { weather } from './weathering.js';

// Display (sRGB) values, converted once to the linear values a vertex colour must be.
const lin = (v) => (Array.isArray(v) ? v.map(lin) : v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const COL = Object.fromEntries(Object.entries({
  coal: [0.12, 0.115, 0.11], coalTop: [0.16, 0.15, 0.14],
  wood: [0.42, 0.31, 0.2], woodEnd: [0.62, 0.5, 0.36], woodDark: [0.26, 0.2, 0.14],
  lumber: [0.66, 0.54, 0.37], stick: [0.3, 0.24, 0.17], cap: [0.42, 0.4, 0.36],
}).map(([k, v]) => [k, lin(v)]));

function rnd(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909); return ((h >>>= 0) % 100000) / 100000; };
}

export function buildDockHeaps({ doc, groundH, detail = 'full', confidence = null } = {}) {
  const heaps = (doc?.grounds ?? []).filter((g) => /heaps/.test(g.id ?? ''));
  if (!heaps.length) return null;
  const pos = [], nor = [], col = [], idx = [];
  const tri = (a, b, c, colour) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const L = Math.hypot(nx, ny, nz) || 1;
    nx /= L; ny /= L; nz /= L;
    if (ny < -0.01) { [b, c] = [c, b]; nx = -nx; ny = -ny; nz = -nz; }
    const v = pos.length / 3;
    for (const p of [a, b, c]) { pos.push(p[0], p[1], p[2]); nor.push(nx, ny, nz); col.push(colour[0], colour[1], colour[2]); }
    idx.push(v, v + 1, v + 2);
  };
  // an oriented box on the ground: centre (e, n), unit u along (e, n), sizes along u, across, up
  const box = (e, n, y0, u, L, W, H, colour, endColour = colour) => {
    const v = [-u[1], u[0]];
    const P = (a, b, y) => [e + u[0] * a + v[0] * b, y0 + y, -(n + u[1] * a + v[1] * b)];
    const x = L / 2, z = W / 2;
    const quad = (a, b, c, d, c0) => { tri(a, b, c, c0); tri(a, c, d, c0); };
    const face = (a, b, c, d, out, c0) => {
      // a wall facing `out` (world x, z), wound counter-clockwise as seen from that side
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const flip = (uy * vz - uz * vy) * out[0] + (ux * vy - uy * vx) * out[1] < 0;
      const v0 = pos.length / 3;
      for (const p of [a, b, c, d]) { pos.push(p[0], p[1], p[2]); nor.push(out[0], 0, out[1]); col.push(c0[0], c0[1], c0[2]); }
      if (flip) idx.push(v0, v0 + 2, v0 + 1, v0, v0 + 3, v0 + 2); else idx.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3);
    };
    quad(P(-x, -z, H), P(x, -z, H), P(x, z, H), P(-x, z, H), colour);
    const wu = [u[0], -u[1]], wv = [v[0], -v[1]];
    face(P(x, -z, 0), P(x, z, 0), P(x, z, H), P(x, -z, H), wu, endColour);
    face(P(-x, z, 0), P(-x, -z, 0), P(-x, -z, H), P(-x, z, H), [-wu[0], -wu[1]], endColour);
    face(P(x, z, 0), P(-x, z, 0), P(-x, z, H), P(x, z, H), wv, colour);
    face(P(-x, -z, 0), P(x, -z, 0), P(x, -z, H), P(-x, -z, H), [-wv[0], -wv[1]], colour);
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
        // a heap on the patch's outline shrunk in a little, its flanks up to a ridge
        const H = 1.8 + r() * 1.8;
        const ring = pts.map(([e, n]) => [ce + (e - ce) * 0.9, cn + (n - cn) * 0.9]);
        const half = len / 2 * 0.55;
        for (let i = 0; i < ring.length; i++) {
          const p = ring[i], q = ring[(i + 1) % ring.length];
          const near = (s) => { const t = Math.max(-1, Math.min(1, ((s[0] - mc[0]) * u[0] + (s[1] - mc[1]) * u[1]) / (len / 2))); return [mc[0] + u[0] * t * half, mc[1] + u[1] * t * half]; };
          const rp = near(p), rq = near(q);
          const P = (s, y) => [s[0], y, -s[1]];
          const mid = (s, t) => [(s[0] + t[0]) / 2, (s[1] + t[1]) / 2];
          // a shoulder halfway up, so the flank bellies as a tipped heap does
          const sp = mid(p, rp), sq = mid(q, rq);
          const shoulder = H * 0.72;
          tri(P(p, y0), P(q, y0), P(sq, y0 + shoulder), COL.coal);
          tri(P(p, y0), P(sq, y0 + shoulder), P(sp, y0 + shoulder), COL.coal);
          tri(P(sp, y0 + shoulder), P(sq, y0 + shoulder), P(rq, y0 + H), COL.coalTop);
          tri(P(sp, y0 + shoulder), P(rq, y0 + H), P(rp, y0 + H), COL.coalTop);
        }
      } else if (poly.kind === 'cordwood') {
        // ricks along the long axis, a passage between each pair
        const rows = Math.max(1, Math.floor(wid / 2.6));
        for (let i = 0; i < rows; i++) {
          const b = -wid / 2 + (i + 0.5) * wid / rows;
          const H = 1.15 + r() * 0.35;
          const L = len * (0.7 + r() * 0.3);
          const c = [mc[0] + v[0] * b, mc[1] + v[1] * b];
          box(c[0], c[1], y0, u, L, 1.2, H, COL.wood, COL.woodEnd);
        }
      } else if (poly.kind === 'lumber') {
        const piles = Math.max(1, Math.round(len / 5.5));
        for (let i = 0; i < piles; i++) {
          const a = -len / 2 + (i + 0.5) * len / piles;
          const c = [mc[0] + u[0] * a, mc[1] + u[1] * a];
          const H = 2.6 + r() * 2.4, PL = len / piles - 1.4, PW = Math.min(wid, 4.8);
          box(c[0], c[1], y0, u, PL * 0.9, PW * 0.9, 0.35, COL.woodDark);
          box(c[0], c[1], y0 + 0.35, u, PL, PW, H - 0.35, COL.lumber, COL.lumber);
          if (detail !== 'light') {
            for (let yy = 1.1; yy < H - 0.3; yy += 0.8) box(c[0], c[1], y0 + yy, u, PL + 0.04, PW + 0.04, 0.06, COL.stick);
          }
          box(c[0], c[1], y0 + H, u, PL + 0.3, PW + 0.3, 0.12, COL.cap);
        }
      }
      count++;
    }
  }
  if (!pos.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geometry.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3).fill(1), 1));
  geometry.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  geometry.computeBoundingSphere(); geometry.computeBoundingBox();
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.96, metalness: 0, name: 'context-1871-dock-heaps' });
  weather(material, 'heap');      // the heaps' grime and soot, blotched (weathering.js)
  confidence?.patch(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `dock-heaps:${doc.scene}`;
  mesh.castShadow = detail !== 'light'; mesh.receiveShadow = true;
  mesh.userData = { layer: 'context', confidence: 'reconstructed', triangles: idx.length / 3, heaps: count, liberty: 'L-1871-river-front-3947' };
  return { meshes: [mesh], census: { heaps: count, triangles: idx.length / 3 }, dispose: () => { geometry.dispose(); material.dispose(); } };
}
