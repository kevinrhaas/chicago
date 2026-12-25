// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fair-openings-1893.js — the windows of the 1893 pieces that were one flat pane (T-4621).
 *
 * The walkthrough audit of 2026-12-24 (finding 93-11): "every window flat navy, so no building
 * shows anything inside". The district halls draw their sash from an atlas
 * (fair-materials-1893.js) and the Woodlawn houses model theirs (neighbor-1893.js); the hotels,
 * the university halls, the stands, the steamer and the smaller pieces carried each window as
 * one dark blue rectangle.
 *
 * `paneQuads` finds those rectangles in a finished geometry: two triangles in a row that make
 * one upright rectangle of one glass colour (the same test the surface shader uses for glass),
 * of a window's size, sharing no vertex with another face. Each of its vertices then carries
 * where it is in the pane and the pane's size, in millimetres (`aFairPane`, four int16), and
 * `paneGlsl` draws the window inside the rectangle from that alone: the sash frame, the meeting
 * rail of a double-hung window (or a grid of lights in a large one), the shadow of the head and
 * jambs on glass set back in the wall, each light catching the sky a little differently, and
 * behind some of them a roller blind drawn part of the way down or curtains parted at the sides.
 *
 * Cost: eight bytes a vertex on the geometries that have such a window and nothing on the
 * others (an absent attribute reads zero: no pane); no draw, texture or uniform. `light`
 * detail leaves it out (fair-photo-1893.js).
 *
 * What is ours: the sash layout from the pane's size, the paint, and which windows have a
 * blind or curtains. No source fixes the windows of these buildings pane by pane
 * (L-1893-window-panes-4621).
 */
import * as THREE from 'three';

/** A window is at least this wide and tall and at most this (m); narrower than 1:6. */
export const PANE = Object.freeze({
  min_w: 0.4, min_h: 0.6, max_w: 5, max_h: 6, max_aspect: 6,
  /** The sash frame's face, the meeting rail's and a glazing bar's half width (m). */
  frame: 0.045, rail: 0.022, bar: 0.011,
  /** A pane wider than this is two lights across; wider than `grid_w` or taller than `grid_h`
   *  it is a grid of lights about `light_w` by `light_h`. */
  pair_w: 0.72, grid_w: 1.7, grid_h: 2.9, light_w: 0.62, light_h: 0.8,
  /** The share of windows with a blind part drawn, and with curtains. */
  blinds: 0.62, curtains: 0.55,
  /** A drawn blind: a rectangle this dark or darker that is the size of at least this many
   *  of the geometry's glass panes (to 5 mm). */
  shut_lum: 0.2, shut_like: 3,
});

/** The surface shader's own test for glass (fair-photo-1893.js fairPhotoLayer), linear colour. */
export function isGlass(r, g, b) {
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return b > r * 1.12 && lum < 0.14;
}

/** How a pane of this size is divided: lights across and up. */
export function paneLights(w, h) {
  const across = w > PANE.grid_w ? Math.round(w / PANE.light_w) : w > PANE.pair_w ? 2 : 1;
  const up = h > PANE.grid_h ? Math.round(h / PANE.light_h) : 2;
  return { across, up };
}

const EPS = 2e-3;

/**
 * Tag the window rectangles of `geometry` (see the header). `tint` is the material's colour,
 * which multiplies the vertex colour. Returns how many panes it found; writes `aFairPane`
 * only when there is one. A rectangle of another dark colour that is exactly the size of the
 * geometry's glass (at least `PANE.shut_like` panes of it) is a window with its blind drawn:
 * it is tagged too, with a negative width, and keeps its own colour behind the sash.
 */
export function paneQuads(geometry, tint = { r: 1, g: 1, b: 1 }) {
  const pos = geometry?.attributes?.position, col = geometry?.attributes?.color, index = geometry?.index;
  if (!pos || !col || geometry.attributes.aFairPane) return 0;
  const corners = index ? index.count : pos.count;
  const at = index ? (k) => index.getX(k) : (k) => k;
  let uses = null;
  if (index) {
    uses = new Uint8Array(pos.count);
    for (let k = 0; k < corners; k++) { const i = at(k); if (uses[i] < 255) uses[i]++; }
  }
  const normal = geometry.attributes.normal;
  const found = [];
  const sizes = new Map();
  const ids = [0, 0, 0, 0, 0, 0];
  for (let k = 0; k + 5 < corners;) {
    let own = true;
    for (let j = 0; j < 6; j++) ids[j] = at(k + j);
    // one dark colour throughout: glass, or what may be a drawn blind
    const r = col.getX(ids[0]), g = col.getY(ids[0]), b = col.getZ(ids[0]);
    const lr = r * tint.r, lg = g * tint.g, lb = b * tint.b;
    const glass = isGlass(lr, lg, lb);
    if (!glass && 0.2126 * lr + 0.7152 * lg + 0.0722 * lb > PANE.shut_lum) { k += 3; continue; }
    let y0 = Infinity, y1 = -Infinity;
    for (let j = 0; j < 6 && own; j++) {
      const i = ids[j];
      if (Math.abs(col.getX(i) - r) + Math.abs(col.getY(i) - g) + Math.abs(col.getZ(i) - b) > 0.02) own = false;
      const y = pos.getY(i);
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (uses) {
        let mine = 0;
        for (let m = 0; m < 6; m++) if (ids[m] === i) mine++;
        if (uses[i] !== mine) own = false;
      }
    }
    const h = y1 - y0;
    if (!own || h < PANE.min_h || h > PANE.max_h) { k += 3; continue; }
    // the wall's level direction, as the shader lays its plane: cross(up, normal)
    const a = ids[0], c1 = ids[1], c2 = ids[2];
    const ux = pos.getX(c1) - pos.getX(a), uy = pos.getY(c1) - pos.getY(a), uz = pos.getZ(c1) - pos.getZ(a);
    const vx = pos.getX(c2) - pos.getX(a), vy = pos.getY(c2) - pos.getY(a), vz = pos.getZ(c2) - pos.getZ(a);
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (normal && nx * normal.getX(a) + ny * normal.getY(a) + nz * normal.getZ(a) < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const nl = Math.hypot(nx, ny, nz), flat = Math.hypot(nx, nz);
    if (!(nl > 0) || Math.abs(ny) > 0.05 * nl || !(flat > 0)) { k += 3; continue; }
    const tx = nz / flat, tz = -nx / flat;
    let u0 = Infinity, u1 = -Infinity;
    for (let j = 0; j < 6; j++) {
      const u = pos.getX(ids[j]) * tx + pos.getZ(ids[j]) * tz;
      if (u < u0) u0 = u;
      if (u > u1) u1 = u;
    }
    const w = u1 - u0;
    // a rectangle: every corner at an end both ways, all in one plane, and four of them
    let rect = w >= PANE.min_w && w <= PANE.max_w && h / w <= PANE.max_aspect && w / h <= PANE.max_aspect;
    let mask = 0;
    const d0 = (pos.getX(a) * nx + pos.getY(a) * ny + pos.getZ(a) * nz) / nl;
    for (let j = 0; j < 6 && rect; j++) {
      const i = ids[j], y = pos.getY(i), u = pos.getX(i) * tx + pos.getZ(i) * tz;
      const low = Math.abs(y - y0) < EPS, high = Math.abs(y - y1) < EPS;
      const left = Math.abs(u - u0) < EPS, right = Math.abs(u - u1) < EPS;
      if (!(low || high) || !(left || right)) rect = false;
      if (Math.abs((pos.getX(i) * nx + y * ny + pos.getZ(i) * nz) / nl - d0) > EPS) rect = false;
      mask |= 1 << ((high ? 2 : 0) + (right ? 1 : 0));
    }
    if (!rect || mask !== 15) { k += 3; continue; }
    const size = Math.round(w * 200) + ':' + Math.round(h * 200);
    if (glass) sizes.set(size, (sizes.get(size) ?? 0) + 1);
    found.push({ k, tx, tz, u0, y0, w, h, glass, size });
    k += 6;
  }
  let data = null, panes = 0;
  for (const { k, tx, tz, u0, y0, w, h, glass, size } of found) {
    if (!glass && (sizes.get(size) ?? 0) < PANE.shut_like) continue;
    data ??= new Int16Array(pos.count * 4);
    for (let j = 0; j < 6; j++) {
      const i = at(k + j), u = pos.getX(i) * tx + pos.getZ(i) * tz;
      data[4 * i] = Math.round((u - u0) * 1000);
      data[4 * i + 1] = Math.round((pos.getY(i) - y0) * 1000);
      data[4 * i + 2] = Math.round(w * 1000) * (glass ? 1 : -1);
      data[4 * i + 3] = Math.round(h * 1000);
    }
    panes++;
  }
  if (data) geometry.setAttribute('aFairPane', new THREE.BufferAttribute(data, 4));
  return panes;
}

export const paneVertex = /* glsl */`
attribute vec4 aFairPane;
varying vec4 vFairPane;
`;
export const paneProject = /* glsl */`
  vFairPane = aFairPane * 0.001;
`;
export const paneHead = /* glsl */`
varying vec4 vFairPane;
`;

/**
 * The window, drawn into `diffuseColor` where the fragment lies in a tagged pane. Uses the
 * surface shader's fpHash, fpNoise, fpGroove and fpRepeat and its `fairUv` (the face's plane,
 * whose level axis `paneQuads` measures along, so `fairUv - vFairPane.xy` is one value over the
 * whole pane: its seed). `fairPanePx` (the pane coordinate's footprint) is taken before any
 * branch. Sets `fairPaneOn` so the caller lays no photograph over the window.
 */
export const paneGlsl = /* glsl */`
    float fairPaneOn = 0.0;
    if (abs(vFairPane.z) > 0.25 && vFairPane.w > 0.25) {
      fairPaneOn = 1.0;
      float fairShut = step(vFairPane.z, 0.0);
      vec2 fairQ = vFairPane.xy, fairWH = vec2(abs(vFairPane.z), vFairPane.w);
      vec2 fairCorner = floor((fairUv - fairQ) * 8.0 + 0.5);
      float fairSeed = fpHash(fairCorner + 3.7), fairSeed2 = fpHash(fairCorner.yx + 41.3);
      vec2 fairIn = min(fairQ, fairWH - fairQ);
      float fairAcross = fairWH.x > ${PANE.grid_w.toFixed(2)} ? floor(fairWH.x / ${PANE.light_w.toFixed(2)} + 0.5) : (fairWH.x > ${PANE.pair_w.toFixed(2)} ? 2.0 : 1.0);
      float fairUp = fairWH.y > ${PANE.grid_h.toFixed(2)} ? floor(fairWH.y / ${PANE.light_h.toFixed(2)} + 0.5) : 2.0;
      vec2 fairPitch = fairWH / vec2(fairAcross, fairUp);
      float fairEdgePx = max(fairPanePx.x, fairPanePx.y);
      float fairFrame = 1.0 - smoothstep(${PANE.frame.toFixed(3)} - fairEdgePx, ${PANE.frame.toFixed(3)} + fairEdgePx, min(fairIn.x, fairIn.y));
      float fairBarX = fairAcross > 1.5 ? fpGroove(fpRepeat(fairQ.x, fairPitch.x), ${PANE.bar.toFixed(3)}, fairPanePx.x) : 0.0;
      float fairBarY = fpGroove(fpRepeat(fairQ.y, fairPitch.y), fairUp < 2.5 ? ${PANE.rail.toFixed(3)} : ${PANE.bar.toFixed(3)}, fairPanePx.y);
      float fairWood = max(fairFrame, max(fairBarX, fairBarY));
      // the glass: each light a little out of true with its neighbours, paler toward the sky
      vec2 fairLight = floor(fairQ / fairPitch);
      float fairTilt = fpHash(fairLight + fairSeed * 31.0) - 0.5;
      float fairUpIt = fairQ.y / fairWH.y;
      vec3 fairGlass = diffuseColor.rgb * (0.82 + 0.5 * fairTilt) + vec3(0.030, 0.044, 0.058) * smoothstep(0.15, 1.0, fairUpIt) * (0.7 + fairTilt);
      // behind it: a holland blind drawn part of the way, or curtains parted at the sides
      float fairBlind = fairSeed < ${PANE.blinds.toFixed(2)} ? 0.14 + 0.52 * fairSeed2 : 0.0;
      float fairDrawn = smoothstep(-0.006, 0.006, fairQ.y - fairWH.y * (1.0 - fairBlind)) * step(0.001, fairBlind);
      vec3 fairLinen = vec3(0.36, 0.31, 0.22) * (0.5 + 0.35 * fairSeed + 0.06 * fairTilt);
      fairGlass = mix(fairGlass, fairLinen, fairDrawn * 0.88);
      float fairHang = fairSeed2 < ${PANE.curtains.toFixed(2)} ? 1.0 - smoothstep(0.0, 1.0, (fairIn.x - ${PANE.frame.toFixed(3)}) / (fairWH.x * (0.16 + 0.12 * fairUpIt))) : 0.0;
      float fairFold = 0.62 + 0.38 * fpNoise(vec2(fairQ.x * 46.0 + fairSeed * 9.0, fairQ.y * 1.3));
      fairGlass = mix(fairGlass, vec3(0.40, 0.38, 0.33) * fairFold, fairHang * 0.7 * (1.0 - fairDrawn));
      // a blind drawn all the way: the builder's own cloth behind the sash, its hem a hand above the sill
      float fairHem = fpGroove(fairQ.y - 0.11 - 0.2 * fairSeed, 0.012, fairPanePx.y);
      fairGlass = mix(fairGlass, diffuseColor.rgb * (0.86 + 0.2 * fairSeed2 + 0.1 * fairTilt) * (1.0 - 0.3 * fairHem), fairShut);
      // set back in the wall: the head and the jambs shade it
      float fairHead = 1.0 - smoothstep(${PANE.frame.toFixed(3)}, ${(PANE.frame + 0.17).toFixed(3)}, fairWH.y - fairQ.y);
      float fairJamb = 1.0 - smoothstep(${PANE.frame.toFixed(3)}, ${(PANE.frame + 0.07).toFixed(3)}, fairIn.x);
      fairGlass *= 1.0 - 0.6 * max(fairHead, 0.55 * fairJamb);
      // the sash: painted, its lower edges in the shade of the rails above
      vec3 fairSash = vec3(0.56, 0.52, 0.42) * (0.78 + 0.22 * smoothstep(0.0, ${PANE.frame.toFixed(3)}, fairIn.y));
      diffuseColor.rgb = mix(fairGlass, fairSash, fairWood);
    }
`;
