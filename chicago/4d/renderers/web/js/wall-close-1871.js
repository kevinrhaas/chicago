/**
 * wall-close-1871.js — the 1871 town's walls close to, and wear that does not repeat.
 *
 * The owner, 2026-12-25, on a corner wall at Lake and LaSalle streets: "it honestly looks dreary and
 * the weathering is so regular in many places it makes the whole city look fake, even when there are
 * nice surfaces ... I walk up to many of these and they are fake blurry". Two causes:
 *
 *   BLUR. A generic building's wall is one cell of the kit's facade sheet, 256 px for a bay about
 *   three metres wide (half that on a phone): a brick course is five pixels. The pale stone of the
 *   detailed fronts is a soft scan at 170 px a metre.
 *   REGULARITY. Those cells, the fronts' one-metre brick and board maps and the wear tile all begin
 *   again every one to twelve metres, in step, on every wall of the city.
 *
 * SHARP. `CLOSE_FRAG` lays the photographed strip the landmark massings already wear
 * (photo-surfaces-1871.js, one grey array the page holds anyway: brick, dressed stone, lap siding
 * and boards at 170 to 640 px a metre) on the wall itself, in the wall's own plane and at the
 * surface's real size, in place of the sheet's soft picture; the building's own colour stays. The
 * sheet keeps its windows, doors, hoods and boards (`CLOSE_OPENINGS`, from the generator's own
 * rectangles). Far off, where a pixel covers more than a course, the sheet is drawn as before.
 *
 * NOT IN STEP. A strip or a front's own map is slid along the wall by an amount drawn afresh every
 * course or few courses (a stone course its own, a lap board its own, brick every few), always at a
 * joint, so no bond is cut and no patch of wall comes round again beside itself. It costs no second
 * fetch.
 *
 * RUNS. `cwRunsAt` places a wall's rain and soot runs one by one: a few to a wall, each its own
 * place, width, length and strength, wandering a little and fading out below; most of a wall has none.
 *
 * No geometry, no draw and no texture is added, and nothing is fetched. A reconstruction
 * (L-1871-photo-surfaces-3951, L-1871-city-weathering-4025): the photographs show the kinds, not
 * which brick or run is where.
 */
import * as THREE from 'three';
import { PHOTO_LAYER, PHOTO_TILE_M, photoStrip } from './photo-surfaces-1871.js';
import { resolveBases } from './scene-loader.js';

/**
 * The four wall layers of the strip in the facade sheet's row order (brick, frame, stone, bare
 * boards): the metres a tile covers, the courses in it, where the first joint lies (as a share of a
 * course, read off the scan), how many courses are slid together (0: none, the boards stand upright),
 * and how strongly the photograph shades the colour.
 */
export const CLOSE_LAYERS = Object.freeze([
  { layer: PHOTO_LAYER.brick, tile: PHOTO_TILE_M[PHOTO_LAYER.brick], courses: 20, first: 0.914, band: 3, strength: 0.8 },
  { layer: PHOTO_LAYER.clapboard, tile: PHOTO_TILE_M[PHOTO_LAYER.clapboard], courses: 8, first: 0.047, band: 1, strength: 0.6 },
  { layer: PHOTO_LAYER.stone, tile: PHOTO_TILE_M[PHOTO_LAYER.stone], courses: 5, first: 0.99, band: 1, strength: 0.42 },
  { layer: PHOTO_LAYER.boards, tile: PHOTO_TILE_M[PHOTO_LAYER.boards], courses: 1, first: 0, band: 0, strength: 0.75 },
]);
/** The facade sheet's own mean wall colours by row (linear light; kit.glb facade_basecolor, first column). */
export const CLOSE_MEAN = Object.freeze([[0.368, 0.207, 0.133], [0.682, 0.644, 0.564], [0.477, 0.432, 0.324], [0.176, 0.15, 0.1]]);
/** The pale stone fronts' map's mean (kit.glb fronts_stone_basecolor), which the strip replaces outright. */
export const FRONT_STONE_MEAN = Object.freeze([0.35, 0.291, 0.217]);
/** The detail fronts' own maps that are slid by course: courses to a tile, first joint, courses slid together. */
export const FRONT_COURSES = Object.freeze({
  brick: { courses: 14, first: 0.2, band: 2 }, painted: { courses: 14, first: 0.2, band: 2 },
  clapboard: { courses: 8, first: 0.047, band: 1 },
});
/** Metres a screen pixel covers where the strip starts to give way to the sheet, and where it has. */
export const CLOSE_PX_M = Object.freeze([0.05, 0.13]);

/** Depth of the strip's relief, black to white (m). */
export const CLOSE_RELIEF_M = 0.006;

const f = (v) => v.toFixed(3);
const list = (key) => CLOSE_LAYERS.map((l) => f(l[key])).join(', ');
const vec = (a) => `vec3(${a.map(f).join(', ')})`;

/** Uniforms of the shared strip (loaded once a page, whoever asks first). */
export function closeUniforms() {
  let base = null;
  try { base = resolveBases().assetBase; } catch { /* no page (a test): the patch stays the identity */ }
  return photoStrip(base);
}

/**
 * Where a facade cell is wall and where it is drawn work, in the cell's own frame (u right, v down):
 * the generator's rectangles (city_context_emit.py make_atlas, front_cell) with their frames, hoods
 * and sills. 1 on the wall, 0 on the work.
 */
const OPENINGS = `
float cwIn(vec2 l, float x0, float y0, float x1, float y1) { return step(x0, l.x) * step(l.x, x1) * step(y0, l.y) * step(l.y, y1); }
float cwOval(vec2 l, vec2 c, vec2 r) { vec2 d = (l - c) / r; return step(dot(d, d), 1.0) * step(l.y, c.y); }
float cwWallAt(float row, float col, vec2 l) {
  bool masonry = row < 0.5 || abs(row - 2.0) < 0.5;
  if (col < 0.5) return 1.0;
  if (col < 1.5) return masonry
    ? 1.0 - max(max(cwIn(l, 0.25, 0.19, 0.765, 0.8), cwIn(l, 0.232, 0.775, 0.795, 0.87)), cwOval(l, vec2(0.508, 0.245), vec2(0.292, 0.185)))
    : 1.0 - cwIn(l, 0.25, 0.155, 0.755, 0.825);
  if (col < 2.5) return 1.0 - cwIn(l, 0.25, 0.2, 0.755, 1.0);
  if (col < 3.5) return masonry ? 0.0 : 1.0 - cwIn(l, 0.085, 0.095, 0.915, 0.945);
  if (col < 4.5) return 1.0 - max(cwIn(l, 0.075, 0.02, 0.93, 0.175), cwIn(l, 0.115, 0.175, 0.89, 1.0));
  if (col < 5.5) return masonry ? 1.0 : 0.0;
  if (col < 6.5) return row < 0.5
    ? 1.0 - max(max(cwIn(l, 0.195, 0.075, 0.81, 0.335), cwIn(l, 0.255, 0.3, 0.755, 0.82)), cwIn(l, 0.235, 0.8, 0.77, 0.87))
    : masonry ? 1.0 - max(max(cwIn(l, 0.27, 0.27, 0.735, 0.82), cwIn(l, 0.25, 0.8, 0.76, 0.865)), cwOval(l, vec2(0.498, 0.32), vec2(0.265, 0.3)))
    : 1.0 - cwIn(l, 0.18, 0.105, 0.83, 0.825);
  return 1.0 - cwIn(l, 0.185, 0.05, 0.815, 1.0);
}`;

/** A number drawn from a cell, and the runs placed by it (also structure-wear-1871.js's). */
export const RAND_FRAG = `
float cwRand(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`;
export const RUNS = `
/** Rain and soot runs, placed one by one: p is metres along the wall and above the street. */
float cwRunsAt(vec2 p, float seed, float age, float grain) {
  float lane = floor(p.x / 2.3 + seed * 17.0);
  float drop = cwRand(vec2(lane, floor(seed * 211.0))) * 6.0;
  vec2 cell = vec2(lane, floor((p.y + drop) / 6.0));
  float pick = cwRand(cell + floor(seed * 73.0) + 0.5);
  if (pick > 0.1 + 0.3 * age) return 0.0;
  float a = cwRand(cell + 41.3), b = cwRand(cell + 87.1), c = cwRand(cell + 133.7);
  vec2 q = vec2((fract(p.x / 2.3 + seed * 17.0) - 0.22 - 0.56 * a) * 2.3, (1.0 - fract((p.y + drop) / 6.0)) * 6.0 - 1.2 * b);
  float len = 1.0 + 3.4 * c;
  float width = mix(0.05, 0.24, b * b) * (1.0 + 0.5 * q.y / len);
  q.x += 0.05 * sin(q.y * (1.3 + a) + 9.0 * b);
  float body = exp(-(q.x * q.x) / (width * width)) * smoothstep(0.0, 0.12, q.y) * (1.0 - smoothstep(0.25 * len, len, q.y));
  return body * (0.55 + 0.45 * grain) * (0.5 + 0.5 * c);
}
`;

/**
 * The kit sheet's windows by row and form: the opening in the cell (x0, spring line, x1, foot), the
 * rise of its head (a share of the cell; 0 flat), its panes across and down a sash pair, and how far
 * the sash stands back in the wall (m): a brick's width in masonry, a board's in a frame front.
 * Read off the generator's own drawing (city_context_emit.py italianate_window, front_cell).
 */
export const CLOSE_WINDOWS = Object.freeze({
  window: [
    { box: [0.266, 0.203, 0.734, 0.797], rise: 0.0703, panes: [2, 2], back: 0.11 },
    { box: [0.273, 0.18, 0.734, 0.789], rise: 0, panes: [2, 2], back: 0.05 },
    { box: [0.266, 0.203, 0.734, 0.797], rise: 0.0703, panes: [2, 2], back: 0.11 },
    { box: [0.273, 0.18, 0.734, 0.789], rise: 0, panes: [2, 2], back: 0.05 },
  ],
  window2: [
    { box: [0.266, 0.242, 0.734, 0.82], rise: 0, panes: [2, 2], back: 0.11 },
    { box: [0.344, 0.219, 0.656, 0.781], rise: 0, panes: [3, 4], back: 0.05 },
    { box: [0.281, 0.297, 0.719, 0.82], rise: 0.2188, panes: [2, 2], back: 0.11 },
    { box: [0.344, 0.32, 0.656, 0.641], rise: 0, panes: [2, 2], back: 0.05 },
  ],
});
const winList = (fn) => [...CLOSE_WINDOWS.window, ...CLOSE_WINDOWS.window2].map(fn).join(', ');
/**
 * A window of the sheet close to: the picture is a flat pane with soft bars, so a walker saw
 * windows pasted on the wall. Here the sash is drawn at its true sizes, back in its opening, so the
 * jamb, the head and the sill show as the eye moves; the pane behind keeps its blind, lace or room.
 */
const WINDOWS = `
const vec4 CW_WIN[8] = vec4[8](${winList((w) => `vec4(${w.box.map(f).join(', ')})`)});
const vec4 CW_WINF[8] = vec4[8](${winList((w) => `vec4(${f(w.rise)}, ${f(w.panes[0])}, ${f(w.panes[1])}, ${f(w.back)})`)});
float cwEdgeAt(float d, float px) { return clamp(0.5 + d / px, 0.0, 1.0); }
/** Metres inside an ellipse's upper half (negative outside): p from its middle, r its radii (m). */
float cwArchIn(vec2 p, vec2 r) { float a = length(p / r), c = length(p / (r * r)); return a < 1e-3 ? min(r.x, r.y) : a * (1.0 - a) / max(c, 1e-4); }
/** The pixel's share inside the opening drawn in by 'ins' m. m: metres a cell; px: metres a pixel, along and down. */
float cwCover(vec2 l, vec4 b, float rise, vec2 m, vec2 px, float ins) {
  float c = cwEdgeAt((b.w - l.y) * m.y - ins, px.y);
  if (rise > 0.001 && l.y < b.y) return c * cwEdgeAt(cwArchIn((l - vec2(0.5 * (b.x + b.z), b.y)) * m, vec2(0.5 * (b.z - b.x), rise) * m) - ins, max(px.x, px.y));
  c *= cwEdgeAt(min(l.x - b.x, b.z - l.x) * m.x - ins, px.x);
  return rise > 0.001 ? c : c * cwEdgeAt((l.y - b.y) * m.y - ins, px.y);
}
/**
 * The dressed stone round a masonry window, in place of the sheet's: a hood on an arched head with
 * its keystone, a corniced lintel on a flat one, and the sill. Answers its share of the pixel;
 * lit: its shading, and under it the shadow it throws on the wall.
 */
float cwStoneAt(vec2 l, vec4 b, float rise, vec2 m, vec2 px, out float lit) {
  vec2 q = vec2(abs(l.x - 0.5 * (b.x + b.z)) * m.x, (l.y - b.y) * m.y);
  float hw = 0.5 * (b.z - b.x) * m.x, foot = (l.y - b.w) * m.y, a = 0.0;
  lit = 1.0;
  // the sill: 10 cm deep, 8 cm past the jambs, a dark line under it
  float side = cwEdgeAt(hw + 0.08 - q.x, px.x);
  a = side * cwEdgeAt(foot, px.y) * cwEdgeAt(0.1 - foot, px.y);
  if (foot > 0.1) lit = 1.0 - 0.42 * side * (1.0 - smoothstep(0.1, 0.17, foot));
  if (rise > 0.001) {
    vec2 r = vec2(hw, rise * m.y);
    float d = q.y < 0.0 ? -cwArchIn(vec2(q.x, q.y), r) : q.x - hw;
    float p = max(px.x, px.y);
    float hood = cwEdgeAt(d, p) * cwEdgeAt(0.14 - d, p) * cwEdgeAt(0.1 - q.y, px.y);
    float top = -q.y - r.y;
    hood = max(hood, cwEdgeAt(0.09 - q.x, px.x) * cwEdgeAt(top + 0.015, px.y) * cwEdgeAt(0.19 - top, px.y));
    if (hood > 0.0) lit = 0.84 + 0.2 * smoothstep(0.0, 0.09, d);
    a = max(a, hood);
  } else {
    float up = -q.y;
    float frieze = cwEdgeAt(hw + 0.12 - q.x, px.x) * cwEdgeAt(up, px.y) * cwEdgeAt(0.36 - up, px.y);
    float cap = cwEdgeAt(hw + 0.2 - q.x, px.x) * cwEdgeAt(up - 0.36, px.y) * cwEdgeAt(0.47 - up, px.y);
    if (max(frieze, cap) > 0.0) lit = up > 0.36 ? 1.04 : 0.95 - 0.35 * smoothstep(0.27, 0.36, up);
    a = max(a, max(frieze, cap));
  }
  return a;
}
/**
 * l: the point in the cell; m: metres a cell, signed (frMetric); px: metres a pixel. Answers the
 * wood's and the reveal's colour and how much of the pixel is opening (a); 'pane' the glass's
 * share, 'at' the point of the cell the glass shows.
 */
vec4 cwWindowAt(int i, vec2 l, vec2 m, vec3 N, vec3 P, vec2 px, vec3 wall, float seed, out float pane, out vec2 at) {
  vec4 b = CW_WIN[i], w = CW_WINF[i];
  vec2 am = max(abs(m), vec2(0.1));
  pane = 0.0; at = l;
  float open = cwCover(l, b, w.x, am, px, 0.0);
  if (open <= 0.0) return vec4(0.0);
  vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N) + vec3(1e-6, 0.0, 0.0));
  vec3 V = normalize(P - cameraPosition);
  float into = w.w / max(-dot(V, N), 0.12);
  at = l + vec2(dot(V, T), V.y) * into / (sign(m + 1e-6) * am);
  // the jambs in the wall's own stuff, the head in its own shadow, the sill's top pale with dust
  vec3 reveal = at.y > b.w ? vec3(0.34, 0.31, 0.26) : wall * (at.x < b.x || at.x > b.z ? 0.62 : 0.34);
  // the sash: stiles and rails 6 cm, the meeting rail 5, the bars 2.5; white lead, fresher or dingier
  vec2 q = vec2((at.x - b.x) / (b.z - b.x), (at.y - b.y + w.x) / (b.w - b.y + w.x));
  vec2 s = vec2((b.z - b.x) * am.x, (b.w - b.y + w.x) * am.y);
  vec2 bars = abs(fract(q * w.yz + 0.5) - 0.5) / w.yz * s;
  float wood = 1.0 - cwCover(at, b, w.x, am, px, 0.06);
  wood = max(wood, cwEdgeAt(0.026 - abs(q.y - 0.5) * s.y, px.y));
  if (q.x * w.y > 0.5 && q.x * w.y < w.y - 0.5) wood = max(wood, cwEdgeAt(0.0125 - bars.x, px.x));
  if (q.y * w.z > 0.5 && q.y * w.z < w.z - 0.5) wood = max(wood, cwEdgeAt(0.0125 - bars.y, px.y));
  vec3 paint = vec3(0.6, 0.575, 0.51) * (0.72 + 0.28 * cwRand(vec2(floor(seed * 811.0), 5.0)));
  // the lower sash stands a board's thickness further back, under the meeting rail's shadow; the
  // head shades the top of the whole
  float shade = 1.0 - 0.3 * step(0.5, q.y) * (1.0 - smoothstep(0.026, 0.1, (q.y - 0.5) * s.y));
  shade *= 0.55 + 0.45 * cwCover(at, b, w.x, am, vec2(0.3), 0.02);
  float sash = cwCover(at, b, w.x, am, px, 0.0);
  pane = open * sash * (1.0 - wood);
  return vec4(mix(reveal, paint * shade, sash), open);
}`;

/** Declarations: the strip, its courses, the windows, the runs. `cwClose` is how much of the pixel the strip drew. */
export const CLOSE_FRAG = `
${RAND_FRAG}precision highp sampler2DArray;
uniform sampler2DArray uPhotoStrip;
uniform float uPhotoOn;
float cwClose = 0.0;
vec2 cwCloseD = vec2(0.0);   // the strip's slope along and down the wall, per metre
const float CW_LAYER[4] = float[4](${list('layer')});
const float CW_TILE[4] = float[4](${list('tile')});
const float CW_COURSES[4] = float[4](${list('courses')});
const float CW_FIRST[4] = float[4](${list('first')});
const float CW_BAND[4] = float[4](${list('band')});
const float CW_STRENGTH[4] = float[4](${list('strength')});
const vec3 CW_MEAN[4] = vec3[4](${CLOSE_MEAN.map(vec).join(', ')});
/** A course's own slide along the wall, a share of the tile: the same for every pixel of the band. */
float cwSlide(float course, float band, float seed) { return cwRand(vec2(floor(course / band) + 0.5, floor(seed * 509.0) + 0.5)); }
/** The strip on a wall: w (m along the wall, m down it), its derivatives, the sheet row k. */
float cwStrip(vec2 w, vec2 gx, vec2 gy, int k, float seed) {
  float t = CW_TILE[k];
  vec2 uv = w / t;
  if (CW_BAND[k] > 0.5) uv.x += cwSlide(floor(uv.y * CW_COURSES[k] - CW_FIRST[k]), CW_BAND[k], seed);
  else uv += vec2(seed * 7.0, cwRand(vec2(floor(seed * 509.0), 3.0)));
  return textureGrad(uPhotoStrip, vec3(uv, CW_LAYER[k]), gx / t, gy / t).r;
}
/**
 * The strip's grey as the wall's colour. Brick: each brick its own burning (a little redder, browner
 * or darker than its neighbours) and pale lime joints; stone: each block a shade of its own.
 */
vec3 cwCloseColor(vec3 mean, float h, int k, vec2 w, float seed) {
  vec3 c = mean * clamp(1.0 + (h - 0.5) * 2.0 * CW_STRENGTH[k], 0.3, 1.7);
  float course = floor(w.y / CW_TILE[k] * CW_COURSES[k] - CW_FIRST[k]);
  if (k == 0) {
    float burn = cwRand(vec2(floor(w.x / 0.23 + 0.5 * mod(course, 2.0) + 3.0 * seed), course));
    c *= mix(vec3(0.86, 0.8, 0.8), vec3(1.12, 1.1, 1.06), burn);
    c = mix(c, vec3(dot(mean, vec3(0.45, 0.35, 0.2))) * vec3(1.5, 1.42, 1.25), 0.6 * smoothstep(0.66, 0.86, h));
  } else if (k == 2) {
    c *= 0.94 + 0.12 * cwRand(vec2(floor(w.x / 1.1 + 5.0 * cwRand(vec2(course, 7.0))), course + 11.0));
  }
  return c;
}
${RUNS}
${OPENINGS}
${WINDOWS}
`;

/**
 * After the sheet's (or front's) own colour is read: the strip over the wall. `cwT` is the material's
 * colour, `cwTint` the building's; leaves cwClose and cwCloseD for the relief.
 */
export function closeBody({ atlas, family, bump = true }) {
  if (!atlas && family !== 'stone') return '';
  return `
    vec3 cwAlong = vec3(cwN.z, 0.0, -cwN.x) / max(length(cwN.xz), 1e-3);
    vec2 cwWm = vec2(dot(vCwP, cwAlong), uCwGround - vCwP.y);
    vec2 cwWx = dFdx(cwWm), cwWy = dFdy(cwWm);
    ${atlas ? 'vec2 cwCellL = vec2(0.0);\n    #ifdef USE_MAP\n      cwCellL = fract(vMapUv * 8.0);\n    #endif\n    // a window cell of a masonry front: its stone and its sash are drawn whole below\n    float cwDrawn = (abs(vCwId.z - 1.0) < 0.5 || abs(vCwId.z - 6.0) < 0.5) && (abs(vCwId.y) < 0.5 || abs(vCwId.y - 2.0) < 0.5) ? 1.0 : 0.0;' : ''}
    // metres a pixel along the wall and down it; a wall seen edge on is long one way only, and the
    // strip is read with that in mind, so what counts is between the two
    vec2 cwPxs = max(vec2(length(vec2(cwWx.x, cwWy.x)), length(vec2(cwWx.y, cwWy.y))), vec2(1e-4));
    float cwNear = 1.0 - smoothstep(${f(CLOSE_PX_M[0])}, ${f(CLOSE_PX_M[1])}, sqrt(cwPxs.x * cwPxs.y) * 0.6 + 0.4 * max(cwPxs.x, cwPxs.y));
    if (uPhotoOn > 0.5 && cwWall > 0.5${atlas ? ' && vCwId.y > -0.5 && vCwId.y < 3.5' : ''}) {
      cwClose = cwNear;
      ${atlas ? 'if (cwClose > 0.0) cwClose *= cwDrawn > 0.5 ? 1.0 : cwWallAt(vCwId.y, vCwId.z, cwCellL);' : ''}
      if (cwClose > 0.0) {
        ${atlas ? `int cwK = int(vCwId.y + 0.5);
        vec3 cwMean = CW_MEAN[cwK];
        // a masonry front's trim cell (its sills, belts and plinth) is dressed stone
        if (abs(vCwId.z - 5.0) < 0.5) { cwK = 2; cwMean = CW_MEAN[2] * 1.2; }` : `int cwK = 2;
        vec3 cwMean = ${vec(FRONT_STONE_MEAN)};`}
        float cwH0 = cwStrip(cwWm, cwWx, cwWy, cwK, cwSeed);
        cwT = mix(cwT, cwCloseColor(cwMean, cwH0, cwK, cwWm, cwSeed) * cwTint, cwClose);
        ${bump ? `// its slope, from its neighbours a texel or a pixel off (screen derivatives of a photograph
        // come in two by two blocks and sparkle)
        float cwPx = max(length(cwWx), length(cwWy));
        if (cwPx < 0.02) {
          float cwE = max(CW_TILE[cwK] / 512.0, cwPx);
          cwCloseD = vec2(cwStrip(cwWm + vec2(cwE, 0.0), cwWx, cwWy, cwK, cwSeed), cwStrip(cwWm + vec2(0.0, cwE), cwWx, cwWy, cwK, cwSeed)) - cwH0;
          cwCloseD *= (1.0 - smoothstep(0.01, 0.02, cwPx)) / cwE;
        }` : ''}
      }
    }${atlas ? `
    // the sheet's windows close to
    float cwWin1 = 0.0, cwPane1 = 0.0;
    vec2 cwPaneAt = cwCellL;
    #ifdef USE_MAP
    if (cwWall > 0.5 && vCwId.y > -0.5 && vCwId.y < 3.5 && (abs(vCwId.z - 1.0) < 0.5 || abs(vCwId.z - 6.0) < 0.5)) {
      cwWin1 = cwNear;
      if (cwWin1 > 0.0) {
        int cwWk = int(vCwId.y + 0.5), cwWi = cwWk + (vCwId.z > 3.0 ? 4 : 0);
        if (cwDrawn > 0.5) {
          float cwLit;
          float cwSt = cwStoneAt(cwCellL, CW_WIN[cwWi], CW_WINF[cwWi].x, abs(frM), cwPxs, cwLit) * cwNear;
          cwT = mix(cwT * mix(1.0, cwLit, cwNear), (cwWk == 0 ? vec3(0.56, 0.5, 0.39) : vec3(0.52, 0.465, 0.35)) * cwLit * mix(vec3(1.0), cwTint, 0.5), cwSt);
          cwClose *= 1.0 - 0.7 * cwSt;
          cwCloseD *= 1.0 - cwSt;
        }
        vec4 cwWc = cwWindowAt(cwWi, cwCellL, frM, cwN, vCwP, cwPxs, CW_MEAN[cwWk] * cwTint, cwSeed, cwPane1, cwPaneAt);
        cwWin1 *= cwWc.a;
        cwT = mix(cwT, cwWc.rgb, cwWin1);
        cwCloseD *= 1.0 - cwWin1;
        cwClose = max(cwClose, cwWin1);
      }
    }
    #endif` : ''}`;
}

/** The strip's own relief on the light, in place of the sheet's soft one (as photo-surfaces does). */
export function closeNormal(bump) {
  return `
  if (cwClose > 0.0) {
    normal = normalize(mix(normal, nonPerturbedNormal, cwClose));
    ${bump ? `vec3 cwNw0 = normalize(vCwN), cwAl = vec3(cwNw0.z, 0.0, -cwNw0.x);
    vec3 cwPush = cwAl * cwCloseD.x - vec3(0.0, 1.0, 0.0) * cwCloseD.y;
    normal = normalize(normal - ${f(CLOSE_RELIEF_M)} * cwClose * (viewMatrix * vec4(cwPush, 0.0)).xyz);` : ''}
  }`;
}

/**
 * A detail front's own brick, painted brick or lap siding map, slid along the wall a few courses at
 * a time (FRONT_COURSES). Returns the fragment shader with the map and its normal read there.
 */
export function slideFrontMap(fragment, family) {
  const c = FRONT_COURSES[family];
  if (!c) return fragment;
  const at = '\n  vec2 cwMapUv = vMapUv + vec2(cwSlide(floor(vMapUv.y * ' + f(c.courses) + ' - ' + f(c.first) + '), ' + f(c.band) + ', floor(vCwId.x * 4096.0 + 0.5) / 4096.0), 0.0);';
  return fragment
    .replace('#include <map_fragment>', `#ifdef USE_MAP${at}\n#endif\n`
      + THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', 'textureGrad( map, cwMapUv, dFdx( vMapUv ), dFdy( vMapUv ) )'))
    .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps
      .replaceAll('texture2D( normalMap, vNormalMapUv )', 'textureGrad( normalMap, vNormalMapUv + cwMapUv - vMapUv, dFdx( vNormalMapUv ), dFdy( vNormalMapUv ) )'));
}
