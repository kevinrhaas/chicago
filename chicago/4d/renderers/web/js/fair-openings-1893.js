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
 * Behind the glass (T-4621, second round: "nothing shows behind glass"): a room. The ray from
 * the eye through the pane is carried into a box the size of a room (`ROOM`), and what it meets
 * is drawn: the far wall with its paper, dado and door, the side walls, the ceiling, the floor
 * and one piece of furniture standing in the room, lit by the window and dimmer with depth.
 * The glass still mirrors the sky, more as the view grows oblique. A hotel, a flat building or
 * a university hall gets that furnished room (`ROOM_FAMILIES`); a stand, a car, a cabin or a
 * pier pavilion gets a shallow boarded one with the opposite window's daylight in its far wall.
 * `roomHit` is the same sum in JavaScript, for the test.
 *
 * The district halls draw their own glass (fair-materials-1893.js); behind their wall glass
 * the same trick shows a hall (`HALL_BEHIND`, `hallBehindGlsl`, `hallHit`): the floor, the
 * far wall with daylight in its windows, the roof with its skylight and trusses, and one bay
 * in a gallery front on its columns (L-1893-hall-behind-glass-4621).
 *
 * Cost: eight bytes a vertex on the geometries that have such a window and nothing on the
 * others (an absent attribute reads zero: no pane); no draw, texture or uniform. Every detail
 * level draws it, phones too: at `light` the attribute is 356 thousand vertices on 233
 * geometries, 2.8 MB against the scene's 246 MB of vertex data (measured 2026-12-25).
 *
 * What is ours: the sash layout from the pane's size, the paint, and which windows have a
 * blind or curtains. No source fixes the windows of these buildings pane by pane
 * (L-1893-window-panes-4621). The rooms are ours too, every one of them
 * (L-1893-rooms-behind-glass-4621).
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

/**
 * The room behind a pane (m). The floor lies `sill` below the pane's foot (`sill_tall` under a
 * pane taller than `tall_h`: a shop window or a glazed door); the ceiling is `ceiling` above
 * the floor, or `over` above the pane's head if that is higher, and up to `ceiling_more`
 * higher still; the room runs `depth` to `depth + depth_more` back and `side` to
 * `side + side_more` beyond each jamb. `plain_depth` is the depth behind the window of a
 * stand, a car or a cabin. `dado` is the height of the dark wainscot, `door_w` by `door_h` the
 * door in the far wall, `piece_*` the furniture (a card standing `piece_at` of the way back),
 * `drop` how far the gas fitting hangs from the middle of the ceiling and `arms` its span,
 * `plants` the share of windows with a plant in a pot standing just inside, `pictures` the
 * share of rooms with a framed picture on the far wall.
 * `dim` is how bright the room is beside the day outside, and `fall_m` the distance over
 * which the window's light halves.
 */
export const ROOM = Object.freeze({
  sill: 0.8, sill_tall: 0.25, tall_h: 2.4, ceiling: 3.0, ceiling_more: 0.5, over: 0.35,
  depth: 3.4, depth_more: 1.8, side: 0.5, side_more: 1.6, plain_depth: 2.4,
  dado: 0.95, door_w: 0.9, door_h: 2.1, piece_at: 0.45, piece_w: 1.0, piece_w_more: 0.7,
  piece_h: 1.0, piece_h_more: 0.9, drop: 0.95, arms: 0.8, plants: 0.3, pictures: 0.6, dim: 0.8, fall_m: 2.0,
});
/**
 * The hall behind the wall glass of a district hall (fair-materials-1893.js draws it; m).
 * The floor is at `floor` and the roof at `roof` in the hall's own heights (`over` above the
 * glass if that is higher); the far wall is `depth` back, with a window `window_w` by
 * `window_h` centred `window_mid` up in every bay of `bay`; a skylight `skylight` wide runs
 * down the middle of the roof over trusses at every bay; one bay in stands the gallery front:
 * columns `column` thick at every bay and a deck `deck` deep at `gallery`, a rail above it.
 * `dim` is how bright the hall is beside the day outside.
 */
export const HALL_BEHIND = Object.freeze({
  floor: 0.6, roof: 19, over: 4, depth: 36, bay: 7.3, window_w: 3.6, window_h: 9, window_mid: 8,
  skylight: 12, column: 0.4, gallery: 7.3, deck: 0.9, rail: 1.1, dim: 0.85,
});
/**
 * Where the ray through a hall's wall glass ends: the shader's sum, for the test. `from` is
 * [metres along the wall, height], `ray` [along the wall, up, into the hall]. Returns the
 * surface ('far', 'roof' or 'floor'), the point, and whether the gallery front (its columns
 * or its deck) stands in the way.
 */
export function hallHit(from, ray) {
  const H = HALL_BEHIND;
  const d = [ray[0], ray[1], Math.max(ray[2], 0.03)];
  const roof = Math.max(H.roof, from[1] + H.over);
  const ty = d[1] > 0 ? (roof - from[1]) / (d[1] + 1e-4) : (H.floor - from[1]) / (d[1] - 1e-4);
  const tz = H.depth / d[2];
  const t = Math.min(ty, tz);
  const at = [from[0] + d[0] * t, from[1] + d[1] * t, d[2] * t];
  const surface = tz < ty ? 'far' : d[1] > 0 ? 'roof' : 'floor';
  const tg = H.bay / d[2];
  const repeat = (p, pitch) => ((((p + pitch / 2) % pitch) + pitch) % pitch) - pitch / 2;
  let gallery = false;
  if (tg < t) {
    const gx = from[0] + d[0] * tg, gy = from[1] + d[1] * tg;
    gallery = Math.abs(repeat(gx, H.bay)) < H.column / 2 || Math.abs(gy - H.gallery) < H.deck / 2;
  }
  return { surface, at, gallery };
}
/** The same in GLSL: sets `tint` (fair-materials-1893.js, inside its glass branch, where `st`,
 *  `h`, `v`, `n`, `px`, `oblique` and `tint` are in scope). */
export const hallBehindGlsl = (() => {
  const H = HALL_BEHIND, f = (x) => x.toFixed(2);
  return /* glsl */`
        vec3 hallUp=viewMatrix[1].xyz;
        vec3 hallAlong=normalize(cross(hallUp,n));
        vec3 hallRay=vec3(-dot(v,hallAlong),-dot(v,hallUp),max(dot(v,n),.03));
        float hallRoof=max(${f(H.roof)},h+${f(H.over)});
        float hallTy=hallRay.y>0. ? (hallRoof-h)/(hallRay.y+1e-4) : (${f(H.floor)}-h)/(hallRay.y-1e-4);
        float hallTz=${f(H.depth)}/hallRay.z;
        float hallT=min(hallTy,hallTz);
        vec3 hallAt=vec3(st.x,h,0.)+hallRay*hallT;
        vec3 hallIn;
        if(hallTz<hallTy) {
          // the far wall: its own windows bay by bay, and the day behind them
          vec2 w=vec2(abs(fairRepeat(hallAt.x,${f(H.bay)}))-${f(H.window_w / 2)},abs(hallAt.y-${f(H.window_mid)})-${f(H.window_h / 2)});
          hallIn=mix(vec3(.24,.22,.19),vec3(.62,.66,.68),step(max(w.x,w.y),0.));
        } else if(hallRay.y>0.) {
          // the roof: a skylight down the middle, the trusses bay by bay
          float sky=step(abs(hallAt.z-${f(H.depth / 2)}),${f(H.skylight / 2)});
          float truss=step(abs(fairRepeat(hallAt.x,${f(H.bay)})),.22);
          hallIn=mix(vec3(.15,.14,.13),vec3(.66,.70,.72),sky*(1.-truss));
        } else {
          // the floor, brightest under the skylight
          float under=(hallAt.z-${f(H.depth / 2)})/${f(H.skylight * 0.7)};
          hallIn=vec3(.24,.20,.15)*(.55+.75*exp(-under*under));
        }
        // one bay in: the gallery front, its columns and its rail
        float hallTg=${f(H.bay)}/hallRay.z;
        if(hallTg<hallT) {
          vec2 g=vec2(st.x,h)+hallRay.xy*hallTg;
          float column=step(abs(fairRepeat(g.x,${f(H.bay)})),${f(H.column / 2)})*step(g.y,hallRoof);
          float deck=step(abs(g.y-${f(H.gallery)}),${f(H.deck / 2)});
          float rail=step(${f(H.gallery)},g.y)*step(g.y,${f(H.gallery + H.rail)});
          hallIn=mix(hallIn,vec3(.17,.16,.14),rail*.4);
          hallIn=mix(hallIn,vec3(.46,.43,.35),max(column,deck));
        }
        // too far to resolve: its mean; and the glass mirrors the sky more as the view grows oblique
        float hallSeen=1.-smoothstep(.08,.45,max(px.x,px.y));
        hallIn=mix(vec3(.22,.215,.2),hallIn,hallSeen)*${f(H.dim)};
        float hallMirror=.12+.88*oblique*oblique*oblique;
        tint=mix(hallIn+tint*.45,tint*1.2,hallMirror);
`;
})();

/** The surface families (fair-photo-1893.js FAMILY) whose windows have a furnished room:
 *  stone, brick and frame buildings. */
export const ROOM_FAMILIES = Object.freeze([3, 7, 8]);

/**
 * Where the ray from the eye through a pane ends in the room behind it: the shader's sum.
 * `q` is the point on the pane [x, y] from its lower left corner, `wh` the pane's size,
 * `ray` the direction [along the wall, up, into the room] and `seed`, `seed2` the pane's two
 * random numbers in 0..1. Returns the surface ('back', 'side', 'floor' or 'ceiling'), the
 * point [x, y, z] in the pane's frame and the room's box.
 */
export function roomHit(q, wh, ray, seed = 0.5, seed2 = 0.5, furnished = true) {
  const sill = wh[1] > ROOM.tall_h ? ROOM.sill_tall : ROOM.sill;
  const top = Math.max(ROOM.ceiling, wh[1] + sill + ROOM.over) + ROOM.ceiling_more * seed - sill;
  const depth = furnished ? ROOM.depth + ROOM.depth_more * seed2 : ROOM.plain_depth;
  const lo = [-(ROOM.side + ROOM.side_more * seed), -sill, 0];
  const hi = [wh[0] + ROOM.side + ROOM.side_more * (1 - seed), top, depth];
  const d = [ray[0], ray[1], Math.max(ray[2], 0.03)];
  const o = [q[0], q[1], 0];
  const t = [0, 1, 2].map((i) => ((d[i] >= 0 ? hi[i] : lo[i]) - o[i]) / (d[i] + (d[i] >= 0 ? 1e-4 : -1e-4)));
  const near = Math.min(t[0], t[1], t[2]);
  const at = o.map((v, i) => v + d[i] * near);
  const surface = near === t[2] ? 'back' : near === t[0] ? 'side' : d[1] >= 0 ? 'ceiling' : 'floor';
  return { surface, at, lo, hi, t: near };
}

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
    if (abs(vFairPane.z) > 0.15 && vFairPane.w > 0.15) {
      fairPaneOn = 1.0;
      // a city building's window (fair-photo-1893.js FAMILY sash, light, sash4): its colour is the sash's paint
      float fairCity = step(11.5, vFairFamily) * step(vFairFamily, 14.5);
      vec3 fairPaint = diffuseColor.rgb;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.017, 0.032, 0.051), fairCity);
      float fairShut = step(vFairPane.z, 0.0);
      vec2 fairQ = vFairPane.xy, fairWH = vec2(abs(vFairPane.z), vFairPane.w);
      vec2 fairCorner = floor((fairUv - fairQ) * 8.0 + 0.5);
      float fairSeed = fpHash(fairCorner + 3.7), fairSeed2 = fpHash(fairCorner.yx + 41.3);
      vec2 fairIn = min(fairQ, fairWH - fairQ);
      float fairAcross = fairWH.x > ${PANE.grid_w.toFixed(2)} ? floor(fairWH.x / ${PANE.light_w.toFixed(2)} + 0.5) : (fairWH.x > ${PANE.pair_w.toFixed(2)} ? 2.0 : 1.0);
      float fairUp = fairWH.y > ${PANE.grid_h.toFixed(2)} ? floor(fairWH.y / ${PANE.light_h.toFixed(2)} + 0.5) : 2.0;
      if (fairCity > 0.5) { fairAcross = vFairFamily > 13.5 ? 2.0 : 1.0; fairUp = vFairFamily > 12.5 && vFairFamily < 13.5 ? 1.0 : 2.0; }
      vec2 fairPitch = fairWH / vec2(fairAcross, fairUp);
      float fairEdgePx = max(fairPanePx.x, fairPanePx.y);
      float fairFrame = 1.0 - smoothstep(${PANE.frame.toFixed(3)} - fairEdgePx, ${PANE.frame.toFixed(3)} + fairEdgePx, min(fairIn.x, fairIn.y));
      float fairBarX = fairAcross > 1.5 ? fpGroove(fpRepeat(fairQ.x, fairPitch.x), ${PANE.bar.toFixed(3)}, fairPanePx.x) : 0.0;
      float fairBarY = fairUp < 1.5 ? 0.0 : fpGroove(fpRepeat(fairQ.y, fairPitch.y), fairUp < 2.5 ? ${PANE.rail.toFixed(3)} : ${PANE.bar.toFixed(3)}, fairPanePx.y);
      float fairWood = max(fairFrame, max(fairBarX, fairBarY));
      // the glass: each light a little out of true with its neighbours, paler toward the sky
      vec2 fairLight = floor(fairQ / fairPitch);
      float fairTilt = fpHash(fairLight + fairSeed * 31.0) - 0.5;
      float fairUpIt = fairQ.y / fairWH.y;
      vec3 fairGlass = diffuseColor.rgb * (0.82 + 0.5 * fairTilt) + vec3(0.030, 0.044, 0.058) * smoothstep(0.15, 1.0, fairUpIt) * (0.7 + fairTilt);
      // T-4621: the room behind the glass (the header, ROOM, roomHit). The ray in the pane's
      // frame: along the wall, up, and into the room.
      {
        vec3 fairRd = normalize(-vViewPosition);
        vec3 fairNv = normalize(mat3(viewMatrix) * vFairWN);
        vec3 fairUpV = viewMatrix[1].xyz;
        vec3 fairTv = normalize(cross(fairUpV, fairNv));
        vec3 fairRay = vec3(dot(fairRd, fairTv), dot(fairRd, fairUpV), -dot(fairRd, fairNv));
        float fairInto = fairRay.z;
        fairRay.z = max(fairRay.z, 0.03);
        int fairFam = int(vFairFamily + 0.5);
        bool fairHome = fairFam == ${ROOM_FAMILIES[0]} || fairFam == ${ROOM_FAMILIES[1]} || fairFam == ${ROOM_FAMILIES[2]} || fairCity > 0.5;
        float fairSill = fairWH.y > ${ROOM.tall_h.toFixed(2)} ? ${ROOM.sill_tall.toFixed(2)} : ${ROOM.sill.toFixed(2)};
        float fairTop = max(${ROOM.ceiling.toFixed(2)}, fairWH.y + fairSill + ${ROOM.over.toFixed(2)}) + ${ROOM.ceiling_more.toFixed(2)} * fairSeed - fairSill;
        float fairDeep = fairHome ? ${ROOM.depth.toFixed(2)} + ${ROOM.depth_more.toFixed(2)} * fairSeed2 : ${ROOM.plain_depth.toFixed(2)};
        vec3 fairLo = vec3(-(${ROOM.side.toFixed(2)} + ${ROOM.side_more.toFixed(2)} * fairSeed), -fairSill, 0.0);
        vec3 fairHi = vec3(fairWH.x + ${ROOM.side.toFixed(2)} + ${ROOM.side_more.toFixed(2)} * (1.0 - fairSeed), fairTop, fairDeep);
        vec3 fairO = vec3(fairQ, 0.0);
        vec3 fairFwd = step(0.0, fairRay);
        vec3 fairT3 = (mix(fairLo, fairHi, fairFwd) - fairO) / (fairRay + (fairFwd * 2.0 - 1.0) * 1e-4);
        float fairT = min(fairT3.x, min(fairT3.y, fairT3.z));
        vec3 fairAt = fairO + fairRay * fairT;
        float fairFloorY = fairAt.y - fairLo.y;
        // paper, by the window: ochre, sage or a dusty rose; boards in a stand or a car
        vec3 fairPaper = mix(vec3(0.38, 0.32, 0.21), vec3(0.28, 0.31, 0.26), smoothstep(0.3, 0.5, fairSeed2));
        fairPaper = mix(fairPaper, vec3(0.38, 0.27, 0.24), smoothstep(0.72, 0.8, fairSeed2));
        if (!fairHome) fairPaper = vec3(0.30, 0.25, 0.18);
        vec3 fairRoom;
        if (fairT == fairT3.z) {
          // the far wall: a dado, the paper, a frieze above the picture rail, and a door
          fairRoom = fairPaper;
          if (fairHome) {
            fairRoom = mix(fairRoom, vec3(0.58, 0.55, 0.47), step(fairHi.y - fairLo.y - 0.42, fairFloorY));
            fairRoom = mix(fairRoom, vec3(0.15, 0.095, 0.055), step(fairFloorY, ${ROOM.dado.toFixed(2)}));
            float fairDoorX = fairAt.x - mix(fairLo.x + 0.3, fairHi.x - 0.3 - ${ROOM.door_w.toFixed(2)}, fpHash(fairCorner + 17.1));
            float fairDoor = step(0.0, fairDoorX) * step(fairDoorX, ${ROOM.door_w.toFixed(2)}) * step(fairFloorY, ${ROOM.door_h.toFixed(2)});
            float fairCase = step(-0.1, fairDoorX) * step(fairDoorX, ${(ROOM.door_w + 0.1).toFixed(2)}) * step(fairFloorY, ${(ROOM.door_h + 0.1).toFixed(2)});
            fairRoom = mix(fairRoom, vec3(0.30, 0.25, 0.17), fairCase);
            fairRoom = mix(fairRoom, vec3(0.12, 0.075, 0.045), fairDoor);
            // a framed picture hung from the rail, away from the door
            vec2 fairPic = abs(vec2(fairAt.x - mix(fairHi.x - 0.9, fairLo.x + 0.9, fpHash(fairCorner + 17.1)), fairFloorY - 1.75)) - vec2(0.36, 0.28);
            float fairHung = step(fpHash(fairCorner + 33.9), ${ROOM.pictures.toFixed(2)}) * (1.0 - fairCase);
            fairRoom = mix(fairRoom, vec3(0.42, 0.30, 0.12), step(max(fairPic.x, fairPic.y), 0.0) * fairHung);
            fairRoom = mix(fairRoom, vec3(0.16, 0.15, 0.13) + 0.1 * fpNoise(fairAt.xy * 9.0 + fairSeed * 5.0), step(max(fairPic.x, fairPic.y), -0.05) * fairHung);
          } else {
            // the window across the stand, the car or the cabin, and the day beyond it
            vec2 fairFar = abs(fairAt.xy - 0.5 * fairWH) - 0.5 * fairWH;
            fairRoom = mix(fairRoom, vec3(0.86, 0.9, 0.92), step(max(fairFar.x, fairFar.y), 0.0) * 0.8);
          }
        } else if (fairT == fairT3.x) {
          fairRoom = fairPaper * 0.82;
          if (fairHome) fairRoom = mix(fairRoom, vec3(0.13, 0.085, 0.05), step(fairFloorY, ${ROOM.dado.toFixed(2)}));
        } else {
          fairRoom = fairRay.y > 0.0 ? vec3(0.56, 0.54, 0.47)
            : mix(vec3(0.17, 0.11, 0.065), vec3(0.24, 0.07, 0.06), fairHome ? step(0.5, fairSeed) * 0.85 : 0.0);
        }
        // one piece of furniture standing in the room: a table, a chest or a bed's end
        if (fairHome) {
          float fairZp = fairDeep * ${ROOM.piece_at.toFixed(2)};
          float fairTp = fairZp / fairRay.z;
          vec2 fairP2 = fairO.xy + fairRay.xy * fairTp;
          float fairPw = ${ROOM.piece_w.toFixed(2)} + ${ROOM.piece_w_more.toFixed(2)} * fpHash(fairCorner + 5.3);
          float fairPh = ${ROOM.piece_h.toFixed(2)} + ${ROOM.piece_h_more.toFixed(2)} * fpHash(fairCorner + 9.9);
          float fairPx0 = mix(fairLo.x + 0.15, fairHi.x - 0.15 - fairPw, fpHash(fairCorner + 23.7));
          float fairPy = fairP2.y - fairLo.y;
          if (fairTp < fairT && fairP2.x > fairPx0 && fairP2.x < fairPx0 + fairPw && fairPy > 0.0 && fairPy < fairPh) {
            fairT = fairTp;
            fairAt = vec3(fairP2, fairZp);
            // dark wood; a white cover or cloth on the top of some
            fairRoom = mix(vec3(0.10, 0.065, 0.04), vec3(0.52, 0.5, 0.44), step(0.45, fairSeed) * step(fairPh - 0.16, fairPy));
          }
        }
        // and the gas fitting hanging from the middle of the ceiling: a rod, two arms, two globes
        if (fairHome) {
          float fairZg = fairDeep * 0.5;
          float fairTg = fairZg / fairRay.z;
          vec2 fairG = fairO.xy + fairRay.xy * fairTg - vec2(0.5 * (fairLo.x + fairHi.x), fairHi.y - ${ROOM.drop.toFixed(2)});
          if (fairTg < fairT) {
            float fairRod = step(abs(fairG.x), 0.028) * step(0.0, fairG.y);
            float fairArm = step(abs(fairG.x), ${(ROOM.arms / 2).toFixed(2)}) * step(abs(fairG.y), 0.03);
            float fairGlobe = step(length(vec2(abs(fairG.x) - ${(ROOM.arms / 2).toFixed(2)}, fairG.y - 0.12)), 0.11);
            fairRoom = mix(fairRoom, vec3(0.20, 0.15, 0.07), max(fairRod, fairArm) * step(fairG.y, ${ROOM.drop.toFixed(2)}));
            fairRoom = mix(fairRoom, vec3(0.74, 0.72, 0.64), fairGlobe);
          }
        }
        // and on a stand at some windows a plant in a pot, a hand's breadth behind the glass
        if (fairHome && fairCity < 0.5 && fpHash(fairCorner + 61.7) < ${ROOM.plants.toFixed(2)}) {
          float fairTs = 0.3 / fairRay.z;
          vec2 fairS = fairO.xy + fairRay.xy * fairTs - vec2(fairWH.x * (0.3 + 0.4 * fpHash(fairCorner + 77.3)), 0.0);
          float fairPot = step(abs(fairS.x), 0.085) * step(-0.02, fairS.y) * step(fairS.y, 0.15);
          float fairLeaf = step(length((fairS - vec2(0.0, 0.33)) * vec2(1.0, 0.85)) + 0.05 * fpNoise(fairS * 23.0 + fairSeed * 7.0), 0.2);
          if (fairPot + fairLeaf > 0.5) {
            fairAt = vec3(fairO.xy + fairRay.xy * fairTs, 0.3);
            fairRoom = fairPot > 0.5 ? vec3(0.36, 0.16, 0.09) : vec3(0.07, 0.16, 0.06) * (0.7 + 0.6 * fpNoise(fairS * 31.0));
          }
        }
        // lit by the window: less with every step away from it
        vec3 fairFrom = fairAt - vec3(0.5 * fairWH.x, 0.6 * fairWH.y, 0.0);
        float fairLit = 0.2 + 0.8 / (1.0 + dot(fairFrom, fairFrom) / ${(ROOM.fall_m * ROOM.fall_m).toFixed(2)});
        // and less again in the corners, where two of the room's faces meet
        vec3 fairEdge = min(fairAt - fairLo, fairHi - fairAt);
        float fairNook = max(min(fairEdge.x, fairEdge.y), min(max(fairEdge.x, fairEdge.y), fairEdge.z));
        fairRoom *= fairLit * ${ROOM.dim.toFixed(2)} * (0.7 + 0.3 * smoothstep(0.0, 0.5, fairNook));
        // the glass mirrors the sky over it, more as the view grows oblique
        float fairMirror = 0.1 + 0.9 * pow(1.0 - clamp(fairInto, 0.0, 1.0), 4.0);
        fairGlass = mix(fairRoom + fairGlass * 0.45, fairGlass * 1.35, fairMirror);
      }
      // behind it: a holland blind drawn part of the way, or curtains parted at the sides
      float fairBlind = fairSeed < ${PANE.blinds.toFixed(2)} ? 0.14 + 0.52 * fairSeed2 : 0.0;
      float fairDrawn = smoothstep(-0.006, 0.006, fairQ.y - fairWH.y * (1.0 - fairBlind)) * step(0.001, fairBlind);
      vec3 fairLinen = vec3(0.36, 0.31, 0.22) * (0.5 + 0.35 * fairSeed + 0.06 * fairTilt);
      fairGlass = mix(fairGlass, fairLinen, fairDrawn * 0.88);
      float fairHang = fairSeed2 < mix(${PANE.curtains.toFixed(2)}, 0.2, fairCity) ? 1.0 - smoothstep(0.0, 1.0, (fairIn.x - ${PANE.frame.toFixed(3)}) / (fairWH.x * (0.16 + 0.12 * fairUpIt))) : 0.0;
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
      vec3 fairSash = mix(vec3(0.56, 0.52, 0.42), fairPaint, fairCity) * (0.78 + 0.22 * smoothstep(0.0, ${PANE.frame.toFixed(3)}, fairIn.y));
      diffuseColor.rgb = mix(fairGlass, fairSash, fairWood);
    }
`;
