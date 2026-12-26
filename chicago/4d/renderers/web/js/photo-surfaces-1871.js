/**
 * photo-surfaces-1871.js — photographed surfaces for flat-coloured faces (T-3951).
 *
 * The owner, 2026-12-01, on the Illinois Central depot yard from Michigan and Randolph: "this
 * whole area is crazy low res you need to really improve it with better texture", and on the
 * whole 1871 city: "Like better surfaces on everything." The landmark massings
 * (landmarks.js: elevators, depots, sheds, works) and the working grounds under them were one
 * vertex colour per face, with no texture at all.
 *
 * This lays a photographed surface over such a face WITHOUT new UVs, new draws or new
 * geometry: each vertex carries a layer (`aPhoto`, -1 for none) and the fragment shader
 * samples that layer of one grey array texture (assets/textures/photo_1871_cc0/detail/
 * surfaces_strip.jpg, built by tools/photo_1871_textures.py from CC0 Poly Haven and
 * ambientCG scans) in the face's own plane, at the surface's real size: brick courses run
 * level along a wall, boards and stone courses too, shingles along a roof's eave, dirt in the
 * plane of the ground. The face's colour stays its own (the record's paint, stone or brick);
 * the photograph only modulates it (a high-pass, mean grey), and its slope bends the light
 * as a bump does, so mortar joints, board laps and stone beds read in a raking sun.
 * Masonry also takes soft-coal smoke in uneven washes, with a run of it here and there (the 1860s
 * photographs show the stone fronts darkened under their sills and cornices), procedural and free.
 *
 * Cost: one R8 array texture (eleven 512 px layers, about 3.8 MB of GPU memory with its
 * mipmaps, 0.8 MB to fetch) shared by every material it patches, one texture fetch and a few
 * ALU per fragment. Until the strip arrives the patch is the identity, so nothing is ever
 * missing; the surfaces simply sharpen once. `light` detail keeps the colour detail and
 * leaves out the bump (no derivatives).
 *
 * What is ours: which surface each material wears, its scale and the soot; the photographs
 * are modern scans and evidence of nothing in 1871 (L-1871-photo-surfaces-3951).
 */
import * as THREE from 'three';

/** Layer order of surfaces_strip.jpg (tools/photo_1871_textures.py STRIP). */
export const PHOTO_LAYER = Object.freeze({ brick: 0, stone: 1, clapboard: 2, boards: 3, shingle: 4, slate: 5, metal: 6, dirt: 7,
  cinders: 8, fill: 9, riprap: 10 });
/** Metres one tile of each layer covers (the source scans' stated size; the last three are the
 *  project's own rail-yard grounds, prairie_1904_rail, drawn at 4 m). */
const TILE_M = [1.4, 3.0, 0.8, 2.0, 3.0, 1.25, 1.0, 1.3, 4.0, 4.0, 4.0];
/** How strongly each layer modulates the colour, and its relief (bump) scale. */
const STRENGTH = [0.85, 0.7, 0.55, 0.75, 0.8, 0.7, 0.35, 0.75, 0.8, 0.36, 0.85];
const RELIEF = [1.0, 0.8, 0.9, 0.8, 1.0, 0.8, 0.3, 0.7, 0.8, 0.7, 1.0];
/** Masonry layers that take soot. */
const SOOTY = [1, 1, 0, 0.4, 0, 0, 0.5, 0, 0, 0, 0];
const LAYERS = TILE_M.length;
/** T-4630: a ground's triangle at the water's edge carries its shore on top of its own layer (the
 *  layer plus one of these): tipped stone, or a beach's wet sand. The layer under it draws as ever;
 *  the ground's own shader (landmarks.js) lays the stone or the wet over it by the fragment's height
 *  over the water, read from `photoShore` (0 none, 1 stone, 2 beach). */
export const PHOTO_SHORE = Object.freeze({ stone: 32, beach: 64 });
const STRIP = 'textures/photo_1871_cc0/detail/surfaces_strip.jpg';

let shared = null;           // { texture, uniforms, promise }

function sharedStrip(assetBase) {
  if (shared) return shared;
  const texture = new THREE.DataArrayTexture(new Uint8Array(4 * 4 * LAYERS).fill(128), 4, 4, LAYERS);
  texture.format = THREE.RedFormat; texture.type = THREE.UnsignedByteType;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.NoColorSpace; texture.needsUpdate = true;
  const uniforms = { uPhotoStrip: { value: texture }, uPhotoOn: { value: 0 } };
  shared = { texture, uniforms, promise: null };
  if (!assetBase || typeof document === 'undefined') return shared;
  const url = new URL(STRIP, assetBase).href;
  shared.promise = new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      try {
        const px = img.width, n = Math.min(LAYERS, Math.floor(img.height / px));
        const canvas = document.createElement('canvas'); canvas.width = px; canvas.height = px * n;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        const rgba = ctx.getImageData(0, 0, px, px * n).data;
        const data = new Uint8Array(px * px * LAYERS).fill(128);
        for (let i = 0, j = 0; i < px * px * n; i++, j += 4) data[i] = rgba[j];
        const next = new THREE.DataArrayTexture(data, px, px, LAYERS);
        next.format = THREE.RedFormat; next.type = THREE.UnsignedByteType;
        next.wrapS = next.wrapT = THREE.RepeatWrapping;
        next.minFilter = THREE.LinearMipmapLinearFilter; next.magFilter = THREE.LinearFilter;
        next.generateMipmaps = true; next.anisotropy = 4;
        next.colorSpace = THREE.NoColorSpace; next.needsUpdate = true;
        shared.texture.dispose();
        shared.texture = next; uniforms.uPhotoStrip.value = next; uniforms.uPhotoOn.value = 1;
      } catch { /* keep the identity patch */ }
      resolve(shared.texture);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
  return shared;
}

const glslFloats = (a) => a.map((v) => v.toFixed(3)).join(', ');

/**
 * Patch a MeshStandardMaterial whose geometry carries `aPhoto` (float, layer or -1).
 * `scale` multiplies every layer's tile (a ground reads its dirt larger than a wall its brick);
 * `bump` false leaves out the relief (the light tier).
 */
export function patchPhotoSurface(material, { assetBase = null, scale = 1, bump = true, soot = true } = {}) {
  if (!material || material.userData?.photo1871) return material;
  const s = sharedStrip(assetBase);
  material.userData.photo1871 = true;
  const prior = material.onBeforeCompile;
  const priorKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey')
    ? String(material.customProgramCacheKey()) : String(prior);
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prior === 'function') prior.call(material, shader, renderer);
    shader.uniforms.uPhotoStrip = s.uniforms.uPhotoStrip;
    shader.uniforms.uPhotoOn = s.uniforms.uPhotoOn;
    shader.vertexShader = 'attribute float aPhoto;\nvarying float vPhotoLayer;\nvarying vec3 vPhotoW;\nvarying vec3 vPhotoN;\n'
      + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vPhotoLayer = aPhoto;
  vPhotoW = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vPhotoN = normalize(mat3(modelMatrix) * objectNormal);`);
    shader.fragmentShader = `precision highp sampler2DArray;
uniform sampler2DArray uPhotoStrip;
uniform float uPhotoOn;
varying float vPhotoLayer;
varying vec3 vPhotoW;
varying vec3 vPhotoN;
const float PHOTO_TILE[${LAYERS}] = float[${LAYERS}](${glslFloats(TILE_M.map((t) => t * scale))});
const float PHOTO_STRENGTH[${LAYERS}] = float[${LAYERS}](${glslFloats(STRENGTH)});
const float PHOTO_RELIEF[${LAYERS}] = float[${LAYERS}](${glslFloats(RELIEF)});
const float PHOTO_SOOT[${LAYERS}] = float[${LAYERS}](${glslFloats(soot ? SOOTY : SOOTY.map(() => 0))});
float photoHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float photoNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(photoHash(i), photoHash(i + vec2(1.0, 0.0)), u.x), mix(photoHash(i + vec2(0.0, 1.0)), photoHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
// The face's own plane: u level along it, v up it (up the slope on a roof, north on the ground).
vec2 photoPlane(vec3 w, vec3 n) {
  vec3 t = abs(n.y) > 0.97 ? vec3(1.0, 0.0, 0.0) : normalize(cross(vec3(0.0, 1.0, 0.0), n));
  vec3 b = abs(n.y) > 0.97 ? vec3(0.0, 0.0, -1.0) : normalize(cross(n, t));
  return vec2(dot(w, t), dot(w, b));
}
float photoHeight = 0.5;
float photoLayerK = -1.0;
float photoShore = 0.0;
` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  // T-4630: a layer of ${PHOTO_SHORE.stone} or more is a ground's own layer with its shore on top (PHOTO_SHORE)
  photoShore = vPhotoLayer > ${PHOTO_SHORE.stone}.0 - 0.5 ? floor((vPhotoLayer + 0.5) / ${PHOTO_SHORE.stone}.0) : 0.0;
  float photoLayerV = vPhotoLayer - ${PHOTO_SHORE.stone}.0 * photoShore;
  // derivatives in uniform control flow, before any branch
  int photoK = int(clamp(photoLayerV + 0.5, 0.0, ${LAYERS - 1}.0));
  vec2 photoUv = photoPlane(vPhotoW, normalize(vPhotoN));
  vec2 photoTu = photoUv / PHOTO_TILE[photoK];
  vec2 photoGx = dFdx(photoTu), photoGy = dFdy(photoTu);
  // T-4025: made land's stones and rubble, a finer layer under the fill
  // (on the ground's own plan, world x and z: a sloped facet's plane coordinates jump at its edges)
  vec2 photoTs = vPhotoW.xz / 0.85;
  vec2 photoTsx = dFdx(photoTs), photoTsy = dFdy(photoTs);
  // T-4136: a layer past the strip's is a heap's own surface (heap-surfaces-1871.js), not a photograph
  if (uPhotoOn > 0.5 && photoLayerV > -0.5 && photoLayerV < ${LAYERS}.0 - 0.5) {
    photoLayerK = float(photoK);
    photoHeight = textureGrad(uPhotoStrip, vec3(photoTu, float(photoK)), photoGx, photoGy).r;
    diffuseColor.rgb *= clamp(1.0 + (photoHeight - 0.5) * 2.0 * PHOTO_STRENGTH[photoK], 0.35, 1.6);
    if (photoK == ${PHOTO_LAYER.fill}) {
      // T-4025 (the owner's survey, 2026-12-06: the lake edge "blotchy grey"): the made land as the
      // depot grounds' sources draw it, pale sand and earth, with the yard's cinders spilled over it in
      // drifts and the fill's stones and brickbats showing through; the beach's sand (brighter) takes
      // no cinders
      vec3 fillBase = diffuseColor.rgb;
      #ifdef USE_COLOR
        fillBase = vColor.rgb;  // the ground's own colour: fill #8b7c66 against the beach's #b49f78
      #endif
      float fillLum = dot(fillBase, vec3(0.2126, 0.7152, 0.0722));
      float fillCinder = smoothstep(0.56, 0.72, photoNoise(vPhotoW.xz * 0.11 + 4.7) * 0.7 + photoNoise(vPhotoW.xz * 0.9) * 0.3) * (1.0 - smoothstep(0.27, 0.31, fillLum));
      float fillSand = smoothstep(0.55, 0.8, photoNoise(vPhotoW.xz * 0.06 + 9.1));
      diffuseColor.rgb *= vec3(1.1, 1.05, 0.94) * (1.0 + 0.16 * fillSand);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.048, 0.046) * (0.8 + 0.5 * photoHeight), fillCinder * 0.75);
      float fillStone = textureGrad(uPhotoStrip, vec3(photoTs, ${PHOTO_LAYER.riprap}.0), photoTsx, photoTsy).r;
      diffuseColor.rgb *= 1.0 + (fillStone - 0.5) * 0.7 * (1.0 - fillCinder);
    }
    float photoSoot = PHOTO_SOOT[photoK];
    if (photoSoot > 0.0 && abs(vPhotoN.y) < 0.5) {
      // the smoke in broad uneven washes, and a run of it only here and there (the owner,
      // 2026-12-25: "the weathering is so regular in many places it makes the whole city look fake":
      // runs a hand wide lay side by side over the whole of every wall)
      float photoWash = photoNoise(photoUv * vec2(0.21, 0.16) + 3.7) * 0.6 + photoNoise(photoUv * vec2(0.83, 0.57)) * 0.4;
      diffuseColor.rgb *= 1.0 - photoSoot * 0.13 * smoothstep(0.35, 0.8, photoWash);
      float photoLane = floor(photoUv.x / 2.6), photoDrop = photoHash(vec2(photoLane, 5.0)) * 7.0;
      vec2 photoCell = vec2(photoLane, floor((photoUv.y + photoDrop) / 7.0));
      if (photoHash(photoCell + 0.5) < 0.26) {
        float ra = photoHash(photoCell + 41.3), rb = photoHash(photoCell + 87.1);
        vec2 q = vec2((fract(photoUv.x / 2.6) - 0.22 - 0.56 * ra) * 2.6, (1.0 - fract((photoUv.y + photoDrop) / 7.0)) * 7.0 - 1.4 * rb);
        float len = 1.2 + 3.6 * photoHash(photoCell + 133.7), wide = mix(0.06, 0.26, rb * rb) * (1.0 + 0.5 * q.y / len);
        q.x += 0.05 * sin(q.y * (1.3 + ra) + 9.0 * rb);
        diffuseColor.rgb *= 1.0 - photoSoot * 0.18 * exp(-(q.x * q.x) / (wide * wide)) * smoothstep(0.0, 0.12, q.y) * (1.0 - smoothstep(0.25 * len, len, q.y));
      }
    }
  }`);
    if (bump) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  // the photograph's own slope bends the light, as a bump map would (three's perturbNormalArb)
  vec2 photoDh = vec2(dFdx(photoHeight), dFdy(photoHeight));
  vec3 photoSx = dFdx(-vViewPosition), photoSy = dFdy(-vViewPosition);
  if (photoLayerK > -0.5) {
    int photoK2 = int(photoLayerK + 0.5);
    vec2 photoD = photoDh * 0.035 * PHOTO_RELIEF[photoK2];
    vec3 photoR1 = cross(photoSy, normal), photoR2 = cross(normal, photoSx);
    float photoDet = dot(photoSx, photoR1) * faceDirection;
    vec3 photoGrad = sign(photoDet) * (photoD.x * photoR1 + photoD.y * photoR2);
    normal = normalize(abs(photoDet) * normal - photoGrad);
  }`);
    }
  };
  material.customProgramCacheKey = () => `${priorKey}|chicago4d-photo-3951-runs:${scale}:${bump ? 1 : 0}:${soot ? 1 : 0}`;
  material.needsUpdate = true;
  return material;
}

/** The shared strip and its uniforms ({ uPhotoStrip, uPhotoOn }), for a patch of another
 *  year's own (fair-photo-1893.js, T-4450) that lays the same photographs by its own rules. */
export function photoStrip(assetBase) { return sharedStrip(assetBase).uniforms; }
/** Layer sizes (m), strengths and reliefs, in strip order, for such a patch. */
export const PHOTO_TILE_M = Object.freeze([...TILE_M]);
export const PHOTO_STRENGTH = Object.freeze([...STRENGTH]);
export const PHOTO_RELIEF = Object.freeze([...RELIEF]);

/** The strip's load, for a caller that wants to wait for it (a screenshot tool). */
export function photoSurfacesReady() { return shared?.promise ?? Promise.resolve(null); }
