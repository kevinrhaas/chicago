/**
 * fair-photo-1893.js — photographed surfaces for the 1893 pieces still drawn in flat colour (T-4450).
 *
 * The owner, 2026-12-20: "Do a sweep of the textures in 1893 anything that is solid color those
 * things don't seem very real", and "any solid surface would have a texture". The White City's
 * halls, Peristyle, Administration, Ferris Wheel and furnishings wear the 1893 finish coat
 * (fair-materials-1893.js); an in-app inventory found about forty more groups that were one
 * vertex colour per face: the Intramural Railway and its stations and trains, the hotels and the
 * Woodlawn and Hyde Park houses and yards, the University halls, the island bridges, the Basin's
 * statues and fountains, the lake pier, boats and landings, the Midway's smaller attractions,
 * the rolling chairs, the cable cars, the edge stands and fences, the villages and the streets.
 *
 * Each of them now takes one of the CC0 photographed surfaces already shipped for 1871
 * (photo-surfaces-1871.js, assets/textures/photo_1871_cc0: brick, ashlar, clapboard, boards,
 * shingle, slate, painted iron, dirt), laid in the face's own plane at the surface's real size.
 * The paint stays the record's own: the photograph is a mean-grey high-pass that modulates it,
 * and its slope bends the light, so brick courses, laps, board joints and shingle butts read.
 *
 * Which surface a face wears is chosen in the fragment shader from what the piece IS (its
 * family, one byte a vertex, `aFairFamily`, from the mesh's name: a frame house, a brick
 * hotel, an iron bridge, a coach) and what the face is (its colour and which way it faces: a
 * roof slope takes shingle or slate, a deck boards, a red wall brick). A geometry built later
 * without the byte (a house's near copy) reads 0 and falls back to the colour rules alone, so
 * nothing ever reads a wrong layer. Glass, foliage-green and glowing faces are left alone.
 * Coordinates are the piece's own (object space), so a moving coach or boat carries its boards.
 *
 * Cost: no new draws or textures (the 1871 strip, 0.8 MB fetched once), one byte a vertex, one
 * texture fetch and some ALU a fragment. `light` detail keeps the colour and drops the relief.
 *
 * What is ours: which surface each piece and face wears and its scale; the photographs are
 * modern scans and evidence of nothing in 1893 (L-1893-photo-surfaces-4450).
 */
import * as THREE from 'three';
import { photoStrip, PHOTO_LAYER as L, PHOTO_TILE_M, PHOTO_STRENGTH, PHOTO_RELIEF } from './photo-surfaces-1871.js';
import { paneQuads, paneVertex, paneProject, paneHead, paneGlsl } from './fair-openings-1893.js';
import { treadGlsl, treadLibrary } from './fair-paving-1893.js';

export const FAMILY = Object.freeze({ mixed: 0, wood: 1, iron: 2, stone: 3, staff: 4, ground: 5, vehicle: 6, brick: 7, frame: 8, cloth: 9, signpaint: 10, carved: 11,
  // the city buildings' own (city-kit-1893.js): windows whose vertex colour is the sash paint and whose pane the
  // kit measures itself (one sash over one, one fixed light, two over two), smooth pressed brick, rock-faced stone
  sash: 12, light: 13, sash4: 14, pressed: 15, rock: 16 });

/** Mesh name → family, first match wins. The record's own material where it states one
 *  (data/context/1893.json: the Grand "buff brick", Hotel Ingram "brick", the Epworth "staff"),
 *  the kind of thing otherwise. */
const NAMED = [
  [/^context:fair:(streets|midway)$|:grade$|^fair_1893_cottage_grove_cable_(north|south)$|^context:fair:cliff-dwellers-1893$/, FAMILY.ground],
  [/^context:fair:basin:|^context:fair:furnishing:urn/, FAMILY.staff],
  [/crossing:iron|^context:fair:rail:intramural$|^context:fair:rail:intramural-gates|^context:fair:rail:structure|wheels|casters|windmill|fair_pails_1893|furnishing:lantern|eiffel_model|naval1893/, FAMILY.iron],
  [/rail:intramural-train|rail:alley-train|rail:exhibit|cottage_grove_cable_(north|south):train|rolling-chairs$|ice-railway-sleds/, FAMILY.vehicle],
  [/hotel_59th|hotel_ingram|yards:brick|neighbors:[^:]+:\d+:\d+:brick/, FAMILY.brick],
  [/neighbors:[^:]+:\d+:\d+:frame|neighbors:cottage|yards:frame|worlds_inn/, FAMILY.frame],
  [/cobb_lecture_hall|divinity_hall|graduate_hall|hotel_epworth/, FAMILY.stone],
  // T-4619: the Ferris Wheel car's inside is painted joinery seen from an arm's length; by colour
  // alone its cream posts took clapboard and its ochre lining coursed stone, magnified.
  [/fair_directions_1893|tea_boards_1893|midway_services_1893|basin_lawn_notice_1893|ferris-wheel-1893:cabin$/, FAMILY.signpaint],
  // The Service Building's plaster and painted trim are smooth close to in the plate of its court
  // (Johnson 1897, vol. I, p. 376): no courses, no laps.
  [/^context:fair:service-building-1893:plaster$/, FAMILY.signpaint],
  [/wild_west_1893:camp$/, FAMILY.cloth],
  [/crossing:timber|context:fair:boat:|gondola|viking|landing|context:fair:lake:|edges1893:(stands|fence|gate)|yards:shed|villages1893|australian|rolling-chair-stations|rolling_chair_office|terminal-sheds|intramural-stations|wild_west|siam/, FAMILY.wood],
  [/captive-balloon/, FAMILY.cloth],
];
/** Never patched: people, plants, cloth, flags, water, light and effects; and (T-4619) the Ice
 *  Railway's sheet of ice and its snow, which are no building material. */
const SKIP = /(^|[:_-])(figures?|attendants?|people|crowd|visitors?|trees?|palms?|flowers?|hedges?|grass|lawns?|plants?|flags?|us_flag|bunting|banners?|rope|cloth|awnings?|water|ripples|wake|spray|jets?|glow|lamp-light|illumination|fireworks?|smoke|steam|shadows?|sky|name-cards|ice-floor)([:_-]|$)/i;

export function familyOf(name) {
  for (const [re, family] of NAMED) if (re.test(name)) return family;
  return FAMILY.mixed;
}

const HALL_KEY = /fair-finish-1893-\d+:(?:\w+:)?FAIR_HALL(?!\w)/;   // fair-materials-1893.js coat(); test_surfaces_4621.mjs holds the two together
function hallCoat(material) {
  try { return HALL_KEY.test(String(material.customProgramCacheKey?.() ?? '')); } catch { return false; }
}

/** May this mesh's material take the patch? An untextured, lit, opaque standard material that
 *  wears no other finish of its own. */
function eligible(mesh) {
  if (!mesh.isMesh || mesh.isSkinnedMesh || !mesh.geometry?.attributes?.position) return false;
  const name = mesh.name || '';
  if (!(name.startsWith('context:fair:') || name.startsWith('fair_1893')) || SKIP.test(name)) return false;
  const m = mesh.material;
  if (!m || Array.isArray(m) || !(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial)) return false;
  if (m.normalMap || m.transparent || m.userData?.photo1871 || m.userData?.fairPhoto1893) return false;
  let key = '';
  try { key = String(m.customProgramCacheKey?.() ?? ''); } catch { key = ''; }
  // The district halls' coat draws staff joints, glazing, doors and gilt but leaves roofs and
  // painted (non-staff) walls flat: those take a surface too, under the coat (HALL_KEY).
  if (HALL_KEY.test(key)) return true;
  if (m.map) return false;
  return !/fair-finish-1893|livery-finish|vessel-v4|1933-finish|photo-3951/.test(key);
}

const floats = (a) => a.map((v) => v.toFixed(3)).join(', ');
/** T-4621, close up: the least the relief falls to once a texel covers many pixels, and how
 *  strongly the surface's own fine grain (1 to 3 mm) then shows. */
export const NEAR_RELIEF_FLOOR = 0.16;
export const NEAR_GRAIN = 0.22;
const N = PHOTO_TILE_M.length;

const vertex = /* glsl */`
attribute float aFairFamily;
varying float vFairFamily;
varying vec3 vFairP;
varying vec3 vFairPN;
varying vec3 vFairWN;
` + paneVertex;
const project = /* glsl */`
  vFairFamily = aFairFamily;
  vFairP = transformed;
  // the face's own normal (the attribute): a lighting-only smoothed normal (round-normals-1893.js)
  // would fold the plane's axes on a curve
  vFairPN = normal;
  {
    vec3 fairN = normal;
    #ifdef USE_BATCHING
      fairN = mat3(batchingMatrix) * fairN;
    #endif
    #ifdef USE_INSTANCING
      fairN = mat3(instanceMatrix) * fairN;
    #endif
    vFairWN = mat3(modelMatrix) * fairN;
  }
` + paneProject;
const fragmentHead = paneHead + /* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray uPhotoStrip;
uniform float uPhotoOn;
varying float vFairFamily;
varying vec3 vFairP;
varying vec3 vFairPN;
varying vec3 vFairWN;
const float FAIR_TILE[${N}] = float[${N}](${floats(PHOTO_TILE_M)});
const float FAIR_STRENGTH[${N}] = float[${N}](${floats(PHOTO_STRENGTH)});
const float FAIR_RELIEF[${N}] = float[${N}](${floats(PHOTO_RELIEF)});
// How much each layer's tone wanders over metres (weathering, batches of brick, paint wear),
// which is what still reads once the courses are too fine to resolve; and its rain streaks.
const float FAIR_MOTTLE[${N}] = float[${N}](0.24, 0.2, 0.12, 0.26, 0.24, 0.16, 0.2, 0.26, 0.2, 0.16, 0.2);
const float FAIR_STREAK[${N}] = float[${N}](0.2, 0.24, 0.12, 0.2, 0.0, 0.0, 0.22, 0.0, 0.0, 0.0, 0.0);
// The photographs' joints vanish into the mip chain past a few tens of metres; a period surface
// still reads there by its lines. Each is drawn as a groove whose width never goes under a
// pixel: past that it fades to its true share of the face, so the wall's tone is unchanged.
float fpRepeat(float p, float pitch) { return mod(p + pitch * 0.5, pitch) - pitch * 0.5; }
float fpGroove(float d, float radius, float pixel) {
  float width = max(pixel * 0.66, 1e-4);
  return (1.0 - smoothstep(max(0.0, radius - width), radius + width, abs(d))) * min(1.0, radius / width);
}
float fpHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float fpNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(fpHash(i), fpHash(i + vec2(1.0, 0.0)), u.x), mix(fpHash(i + vec2(0.0, 1.0)), fpHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
// A quarry face: broad hollows meeting in sharp arrises, smaller breaks in them, then the grain.
// Metres in, height about 0 to 1 out, with its slope. The slope is worked out, not read back from
// neighbouring pixels: that came in blocks two pixels square and showed as a weave close up. The
// breaks run through the block itself (x, y and z), so they carry on round an arris and line up
// with no course. Each size goes flat as it nears a pixel (m), so a distant wall is even stone and
// not speckle.
vec3 fpLean(vec3 i) { vec3 h = fract(i * vec3(0.1031, 0.1030, 0.0973)); h += dot(h, h.yxz + 33.33); return fract((h.xxy + h.yxx) * h.zyx) * 2.0 - 1.0; }
// leaning noise on a lattice of tetrahedra, about -1 to 1: its slope, then its value
vec4 fpBreak(vec3 p) {
  vec3 i = floor(p + dot(p, vec3(1.0 / 3.0))), a = p - i + dot(i, vec3(1.0 / 6.0));
  vec3 g = step(a.yzx, a.xyz), l = 1.0 - g, i1 = min(g.xyz, l.zxy), i2 = max(g.xyz, l.zxy);
  vec3 b = a - i1 + 1.0 / 6.0, c = a - i2 + 1.0 / 3.0, d = a - 0.5;
  vec3 ga = fpLean(i), gb = fpLean(i + i1), gc = fpLean(i + i2), gd = fpLean(i + 1.0);
  vec4 w = max(0.6 - vec4(dot(a, a), dot(b, b), dot(c, c), dot(d, d)), 0.0), v = vec4(dot(ga, a), dot(gb, b), dot(gc, c), dot(gd, d));
  vec4 w3 = w * w * w, w4 = w3 * w, k = -8.0 * w3 * v;
  return 36.0 * vec4(w4.x * ga + w4.y * gb + w4.z * gc + w4.w * gd + k.x * a + k.y * b + k.z * c + k.w * d, dot(w4, v));
}
vec4 fairRockFace(vec3 p, float px) {
  vec4 a = fpBreak(p * 1.9 + 5.3), b = fpBreak(p * 5.1 + 1.7), c = fpBreak(p * 15.0);
  float ra = sqrt(a.w * a.w + 0.004), rb = sqrt(b.w * b.w + 0.01);
  a = vec4(-a.xyz * a.w / ra * 1.9, 0.27 - ra); b = vec4(b.xyz * b.w / rb * 5.1, rb - 0.27);
  c.xyz *= 15.0;
  return vec4(0.0, 0.0, 0.0, 0.5) + 0.75 * a * (1.0 - smoothstep(0.03, 0.14, px)) + 0.3 * b * (1.0 - smoothstep(0.012, 0.05, px)) + 0.08 * c * (1.0 - smoothstep(0.005, 0.02, px));
}
float fairPhotoHeight = 0.5;
vec2 fairRockDh = vec2(0.0);
float fairRockOn = 0.0;
float fairPhotoRelief = 0.0;
${treadLibrary}
// The face's own plane: u level along it, v up it (up the slope on a roof).
vec2 fairPhotoPlane(vec3 p, vec3 n) {
  vec3 t = abs(n.y) > 0.97 ? vec3(1.0, 0.0, 0.0) : normalize(cross(vec3(0.0, 1.0, 0.0), n));
  vec3 b = abs(n.y) > 0.97 ? vec3(0.0, 0.0, -1.0) : normalize(cross(n, t));
  return vec2(dot(p, t), dot(p, b));
}
// Which photograph this face wears, and how strongly: -1 for none.
int fairPhotoLayer(int family, vec3 c, float ny, out float k) {
  k = 1.0;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
  float sat = (hi - lo) / max(hi, 1e-4);
  bool green = c.g > c.r * 1.12 && c.g > c.b * 1.12 && sat > 0.2;
  bool glass = c.b > c.r * 1.12 && lum < 0.14;
  bool dark = lum < 0.016;
  bool brick = c.r > c.g * 1.45 && c.r > c.b * 1.7 && lum < 0.3;
  bool brown = c.r > c.g * 1.08 && c.g >= c.b * 0.95 && lum < 0.26;
  bool pale = lum > 0.3 && sat < 0.35;
  bool roof = ny > 0.22 && ny < 0.96;
  bool top = ny >= 0.96;
  if (family >= 12 && family <= 14) return -1;
  if (family == 15) { k = 0.5; return ${L.brick}; }
  if (family == 16) { k = 0.4; return ${L.stone}; }
  if (green) return -1;
  if (family == 5) return ${L.dirt};
  if (family == 4) {
    k = 0.55;
    if (c.r > 0.3 && c.b < c.r * 0.35) return ${L.metal};
    return ${L.stone};
  }
  if (family == 2) {
    if (top && brown) return ${L.boards};
    return ${L.metal};
  }
  if (family == 11) {
    // Carved staff (T-4570): a faint wander over the modelling and no masonry courses,
    // which a curved figure cannot carry; the pool floor and the steps' treads keep their stone.
    if (top || (c.g > c.r * 1.12 && c.b > c.r)) return ${L.stone};
    k = 0.16;
    return ${L.metal};
  }
  if (family == 10) {
    // Smooth painted timber. Retain the faint surface variation of enamel
    // without projecting clapboard joints or masonry courses through the type.
    k = 0.14;
    return ${L.metal};
  }
  if (family == 9) {
    // varnished silk: a soft sheen and wander, no courses
    if (top && brown) return ${L.boards};
    k = 0.45;
    return ${L.metal};
  }
  if (glass) return -1;
  if (family == 6) {
    if (dark) return ${L.metal};
    k = 0.75;
    return ${L.boards};
  }
  if (roof) return family == 3 || lum < 0.05 ? ${L.slate} : ${L.shingle};
  if (family == 1) {
    if (top) return ${L.boards};
    if (dark) return ${L.metal};
    return pale || sat > 0.45 ? ${L.clapboard} : ${L.boards};
  }
  if (family == 8) {
    if (top) return ${L.boards};
    if (brick) return ${L.brick};
    if (dark) return ${L.metal};
    return ${L.clapboard};
  }
  if (family == 7) {
    if (top) return lum < 0.1 ? ${L.slate} : ${L.stone};
    if (dark) return ${L.metal};
    if (lum > 0.45 && sat < 0.25) return ${L.stone};
    return ${L.brick};
  }
  if (family == 3) {
    if (brick) return ${L.brick};
    if (dark) return ${L.metal};
    return ${L.stone};
  }
  // Mixed: the colour alone says.
  if (top) return brown ? ${L.boards} : lum < 0.05 ? ${L.slate} : ${L.stone};
  if (brick) return ${L.brick};
  if (dark) return ${L.metal};
  if (brown) return ${L.boards};
  if (pale) return ${L.clapboard};
  return ${L.stone};
}
`;
const colour = /* glsl */`
  {
    // derivatives in uniform control flow, before any branch
    vec3 fairN = normalize(vFairPN);
    vec2 fairUv = fairPhotoPlane(vFairP, fairN);
    vec2 fairGx = dFdx(fairUv), fairGy = dFdy(fairUv);
    vec2 fairPanePx = fwidth(vFairPane.xy);
    vec2 fairEn = vec2(vFairP.x, -vFairP.z);
    vec2 fairEnPx = fwidth(fairEn);
    float fairK;
    int fairLayer = fairPhotoLayer(int(vFairFamily + 0.5), diffuseColor.rgb, normalize(vFairWN).y, fairK);
    #ifdef FAIR_HALL
      // Under the halls' own coat: not its glazing, doors or gilt, and not its staff walls,
      // which already carry their joints. Roofs, decks and painted walls take a surface.
      {
        float hallLum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        float hallHi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
        float hallSat = (hallHi - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b))) / max(hallHi, 1e-4);
        bool hallWall = abs(normalize(vFairWN).y) <= 0.22;
        fairK *= (1.0 - vFairFinish.y) * (1.0 - vFairFinish.z) * (1.0 - vFairFinish.w);
        // T-4615: a staff hall's wall is plaster whatever its tone (staff-halls-1893.js).
        if (fairK < 0.05 || (hallWall && hallLum > 0.3 && hallSat < 0.35) || (hallWall && vFairStaffHall > 0.5)) fairLayer = -1;
        // a pale hall roof is painted tin, not shingle; a green one (no foliage under this
        // coat) is painted or weathered metal too
        else if (fairLayer == ${L.shingle} && hallLum > 0.3) fairLayer = ${L.metal};
        else if (fairLayer < 0 && !hallWall && vFairFinish.y < 0.5 && diffuseColor.g > diffuseColor.r * 1.12) fairLayer = ${L.metal};
      }
    #endif
    // T-4621: a window tagged by fair-openings-1893.js is drawn as a window, not a surface
${paneGlsl}
    if (fairPaneOn > 0.5) fairLayer = -1;
    if (uPhotoOn > 0.5 && fairLayer >= 0) {
      float tile = FAIR_TILE[fairLayer];
      vec2 fairPx = abs(fairGx) + abs(fairGy);
      // T-4621: at arm's length one texel of the photograph (about 6 mm of wall) covers many
      // pixels. Read it through a smooth step between texels, so its slope has no facets, and
      // let the relief go as the texel grows: the slope a scan implies is not that of a
      // 6 mm block, and the facets were what sparkled. The surface's own fine grain takes over.
      float fairTexels = float(textureSize(uPhotoStrip, 0).x);
      float fairNear = max(0.0, tile / (fairTexels * max(max(fairPx.x, fairPx.y), 1e-6)) - 1.0);
      vec2 fairTx = fairUv / tile * fairTexels - 0.5;
      vec2 fairTf = fract(fairTx);
      vec2 fairUs = (floor(fairTx) + fairTf * fairTf * (3.0 - 2.0 * fairTf) + 0.5) / fairTexels;
      fairPhotoHeight = textureGrad(uPhotoStrip, vec3(fairUs, float(fairLayer)), fairGx / tile, fairGy / tile).r;
      // Keep fine pigment in the colour only. Differentiating it as
      // displacement made close trim glitter with pixels of deep shadow.
      float fairTone = fairPhotoHeight;
      if (fairNear > 0.0 && fairLayer != ${L.metal}) {
        float fairGrain = fpNoise(fairUv * 310.0) * 0.65 + fpNoise(fairUv * 720.0 + 9.3) * 0.35 - 0.5;
        fairTone += fairGrain * ${NEAR_GRAIN.toFixed(2)} * min(1.0, fairNear * 0.5);
      }
      // the scan's own joints would read as cuts across a quarry-faced block
      if (vFairFamily > 15.5) fairTone = mix(0.5, fairTone, smoothstep(0.006, 0.03, max(fairPx.x, fairPx.y)));
      diffuseColor.rgb *= clamp(1.0 + (fairTone - 0.5) * 2.6 * FAIR_STRENGTH[fairLayer] * fairK, 0.3, 1.7);
      float fairLine = 0.0;
      if (fairLayer == ${L.clapboard}) {
        // the shadow under each lap, about 4.5 in to the weather
        fairLine = 0.5 * fpGroove(fpRepeat(fairUv.y, 0.115) + 0.004, 0.009, fairPx.y);
      } else if (fairLayer == ${L.boards}) {
        float board = floor(fairUv.x / 0.19 + 0.5);
        fairLine = 0.55 * fpGroove(fpRepeat(fairUv.x, 0.19), 0.006, fairPx.x);
        diffuseColor.rgb *= 0.9 + 0.2 * fpHash(vec2(board, 7.0));
      } else if (fairLayer == ${L.shingle} || fairLayer == ${L.slate}) {
        float pitch = fairLayer == ${L.shingle} ? 0.14 : 0.16;
        float course = floor(fairUv.y / pitch);
        float u = fairUv.x + 0.5 * mod(course, 2.0) * (pitch * 1.6);
        fairLine = 0.45 * fpGroove(fpRepeat(fairUv.y, pitch), 0.008, fairPx.y)
          + 0.3 * fpGroove(fpRepeat(u, pitch * 1.6), 0.005, fairPx.x);
        diffuseColor.rgb *= 0.88 + 0.24 * fpHash(vec2(floor(u / (pitch * 1.6)), course));
      } else if (fairLayer == ${L.stone} && vFairFamily < 15.5) {
        float course = floor(fairUv.y / 0.56);
        float u = fairUv.x + 0.55 * mod(course, 2.0);
        fairLine = 0.4 * (fpGroove(fpRepeat(fairUv.y, 0.56), 0.006, fairPx.y) + fpGroove(fpRepeat(u, 1.1), 0.006, fairPx.x));
        diffuseColor.rgb *= 0.92 + 0.16 * fpHash(vec2(floor(u / 1.1), course));
      } else if (fairLayer == ${L.metal} && vFairFamily < 9.5 && abs(fairN.y) > 0.22 && abs(fairN.y) < 0.96) {
        // standing seams down a tin roof, about 20 in apart
        fairLine = 0.35 * fpGroove(fpRepeat(fairUv.x, 0.5), 0.012, fairPx.x);
      } else if (fairLayer == ${L.brick}) {
        float course = floor(fairUv.y / 0.0762);
        fairLine = 0.3 * fpGroove(fpRepeat(fairUv.y, 0.0762), 0.005, fairPx.y);
        diffuseColor.rgb *= 0.9 + 0.2 * fpHash(vec2(floor((fairUv.x + 0.1 * mod(course, 2.0)) / 0.2), course));
      }
      diffuseColor.rgb *= 1.0 - clamp(fairLine, 0.0, 0.7) * fairK;
      // Measure relief in metres per scan texel. A fixed 35 mm scale
      // made a single bright texel on a baluster deeper than the trim.
      float fairPitch = tile / fairTexels;
      fairPhotoRelief = min(0.035, 0.6 * fairPitch) * FAIR_RELIEF[fairLayer] * fairK
        * max(${NEAR_RELIEF_FLOOR.toFixed(2)}, 1.0 / (1.0 + fairNear));
      if (vFairFamily > 15.5) {
        // rock-faced work: the builder draws the joints, this breaks the face
        vec4 fairRock = fairRockFace(vFairP, max(fairPx.x, fairPx.y));
        float rock = fairRock.w;
        fairRockDh = vec2(dot(fairRock.xyz, dFdx(vFairP)), dot(fairRock.xyz, dFdy(vFairP))); fairRockOn = 1.0;
        fairPhotoRelief = 0.085;
        diffuseColor.rgb *= 0.86 + 0.28 * rock;
      }
      // the broad wander, two octaves (about 6 m and 1.5 m), and on walls the runs of wash and
      // grime down from sills and cornices: long up the face, narrow along it
      float fairWander = fpNoise(fairUv * 0.17 + 3.1) * 0.6 + fpNoise(fairUv * 0.7 + 7.7) * 0.4;
      diffuseColor.rgb *= 1.0 + (fairWander - 0.5) * 2.0 * FAIR_MOTTLE[fairLayer] * fairK;
      if (abs(fairN.y) < 0.5 && FAIR_STREAK[fairLayer] > 0.0) {
        float fairRun = fpNoise(vec2(fairUv.x * 1.7, fairUv.y * 0.09)) * 0.65 + fpNoise(vec2(fairUv.x * 5.3, fairUv.y * 0.31)) * 0.35;
        diffuseColor.rgb *= 1.0 - FAIR_STREAK[fairLayer] * fairK * smoothstep(0.4, 0.85, fairRun);
      }
    }
    // T-4621: the Midway's roadway and the streets are rolled stone: their aggregate at its own
    // size underfoot, and the crowd's tread where it is thickest (fair-paving-1893.js)
    if (int(vFairFamily + 0.5) == 5 && abs(normalize(vFairWN).y) > 0.9) {
${treadGlsl('macadam', false, 'fairEn', 'fairEnPx')}
    }
  }
`;
const relief = /* glsl */`
  {
    // the photograph's own slope bends the light, as a bump map would (three's perturbNormalArb)
    vec2 fairDh = mix(vec2(dFdx(fairPhotoHeight), dFdy(fairPhotoHeight)), fairRockDh, fairRockOn);
    vec3 fairSx = dFdx(-vViewPosition), fairSy = dFdy(-vViewPosition);
    if (fairPhotoRelief > 0.0) {
      vec2 fairD = fairDh * fairPhotoRelief;
      vec3 fairR1 = cross(fairSy, normal), fairR2 = cross(normal, fairSx);
      float fairDet = dot(fairSx, fairR1) * faceDirection;
      vec3 fairGrad = sign(fairDet) * (fairD.x * fairR1 + fairD.y * fairR2);
      normal = normalize(abs(fairDet) * normal - fairGrad);
    }
  }
`;

function patch(material, uniforms, bump) {
  material.userData.fairPhoto1893 = true;
  const prior = material.onBeforeCompile;
  let priorKey = '';
  try { priorKey = String(material.customProgramCacheKey()); } catch { priorKey = ''; }
  material.onBeforeCompile = function (shader, renderer) {
    if (typeof prior === 'function') prior.call(this, shader, renderer);
    shader.uniforms.uPhotoStrip = uniforms.uPhotoStrip;
    shader.uniforms.uPhotoOn = uniforms.uPhotoOn;
    shader.vertexShader = vertex + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + project);
    let frag = fragmentHead + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>' + colour);
    if (bump) frag = frag.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + relief);
    shader.fragmentShader = frag;
  };
  material.customProgramCacheKey = () => `${priorKey}|fair-photo-1893-5:${bump ? 1 : 0}`;
  material.needsUpdate = true;
}

// The Grand is one mesh. Its buff brick, painted trim, shaped stone and
// flashings have separate tints in drawHotel (hotel-1893.js). Course lines
// from the walls must not cross the 10 cm balusters or the window bars.
function grandFinishes(geometry, families) {
  const { color: colour, position } = geometry.attributes;
  const tints = [
    ['#efdab1', FAMILY.signpaint], ['#dac49d', FAMILY.carved],
    ['#91816d', FAMILY.stone], ['#666b67', FAMILY.iron],
    ['#704c32', FAMILY.signpaint], ['#b59978', FAMILY.cloth]
  ];
  for (const [tint, kind] of tints) {
    const [r, g, b] = new THREE.Color(tint).toArray().map(Math.fround);
    for (let i = 0; i < colour.count; i++) {
      if (colour.getX(i) === r && colour.getY(i) === g && colour.getZ(i) === b) families[i] = kind;
    }
  }
  // Broad panels of the same stone keep their masonry. The builder
  // gives each face its own vertices, so this cannot cross an edge.
  const index = geometry.index.array;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < index.length; i += 3) {
    const u = index[i], v = index[i+1], w = index[i+2];
    if (families[u] !== FAMILY.carved && families[u] !== FAMILY.stone) continue;
    a.fromBufferAttribute(position, u);
    b.fromBufferAttribute(position, v);
    c.fromBufferAttribute(position, w);
    if (Math.min(a.distanceToSquared(b), b.distanceToSquared(c), c.distanceToSquared(a)) > 0.8 ** 2)
      families[u] = families[v] = families[w] = FAMILY.stone;
  }
}

/**
 * Lay the photographed surfaces over every eligible 1893 piece under `root`. Call once the
 * fair's pieces are assembled (context.js addFairMassing). Returns what it did, for a test.
 */
export function finishPhotoSurfaces1893(root, { assetBase = null, detail = 'full' } = {}) {
  const uniforms = photoStrip(assetBase);
  const bump = detail !== 'light';
  const materials = new Set();
  const counts = {};
  let panes = 0;
  root.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const material = mesh.material;
    if (!materials.has(material) && !material?.userData?.fairPhoto1893) {
      if (!eligible(mesh)) return;
      materials.add(material);
      patch(material, uniforms, bump);
    }
    // A geometry without the byte reads 0: the colour rules alone.
    const family = familyOf(mesh.name || '');
    counts[family] = (counts[family] ?? 0) + 1;
    const geometry = mesh.geometry;
    if (family && !geometry.attributes.aFairFamily) {
      const n = geometry.attributes.position.count;
      const families = new Uint8Array(n).fill(family);
      if (mesh.name === 'context:fair:hotel_59th_1893' && geometry.attributes.color) grandFinishes(geometry, families);
      // T-4792. The vehicle coat would run board joints across the
      // Intramural's brass, black iron and glass. These faces take just the
      // fine metallic grain of the smooth finish, including the trailer.
      if (/^context:fair:rail:intramural-train(?:-trailers)?$/.test(mesh.name) && geometry.attributes.color) {
        const colour = geometry.attributes.color;
        for (const tint of ['#c4944d', '#f7ebc9', '#b4925f', '#292428']) {
          const [r,g,b] = new THREE.Color(tint).toArray().map(Math.fround);
          for (let i = 0; i < n; i++) {
            if (colour.getX(i) === r && colour.getY(i) === g && colour.getZ(i) === b) families[i] = FAMILY.signpaint;
          }
        }
      }
      geometry.setAttribute('aFairFamily', new THREE.BufferAttribute(families, 1));
    }
    // T-4621: the flat windows of the pieces outside the halls' own coat (which draws its sash
    // from the atlas) become windows, at every detail level, phones too: eight bytes a vertex
    // where there is one (fair-openings-1893.js gives the measured cost).
    if (!mesh.isBatchedMesh && material?.userData?.fairPhoto1893 && !hallCoat(material)) {
      panes += paneQuads(geometry, material.color);
    }
  });
  return { materials: materials.size, meshes: counts, panes };
}
