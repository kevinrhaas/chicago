// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-3905: the short04 cap keeps its person's scalp palette at every level.
 *
 * The apparent holes in Charles's side view were pale cards over a near-black
 * cap: an ID render found no exposed skin in the affected interior. Filling
 * texture alpha or growing the skull would change the wrong surface. Normalize
 * the cap's opaque pigment into the existing card palette instead, retaining a
 * little of its drawn strand variation. The original mask, fringe, positions,
 * skinning, texture, draw count and every other person's shared material stay
 * intact. An authored likeness, bald cut or explicitly tinted cap keeps its own
 * treatment. The baseline cap keeps that same palette when Light or distance
 * removes the cards. These are rendering choices, not historical evidence.
 */
import * as THREE from 'three';
import { chainPatch } from './human-skin.js';

const KEY = 'chicago-scalp-undercoat-v1';
export const SCALP_COVERAGE = Object.freeze({ sample_px: 128, undercoat: .8, detail_min: .85, detail_max: 1.15, direct_sheen: .5, fringe_inset_cm: 1.1,
  // T-4302: a bald cut's undercoat ends strand by strand over `feather_cm` past its inset, in strokes
  // `stroke_cm` wide and long, not on a ruled line; and it is as light as the thin hair it stands for.
  fringe_feather_cm: 1.9, fringe_stroke_cm: Object.freeze([.05, 1.3]), fringe_undercoat: 1 });
const tones = new WeakMap(), dressed = new WeakMap();
/** A number as GLSL writes a float. */
const glf = v => (Number.isInteger(v) ? v.toFixed(1) : String(v));
const linear = x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4;

/** Median opaque pigment; invisible RGB must never become the undercoat. */
export function opaqueScalpTone(data, srgb = true) {
  if (!data || data.length % 4) return null;
  const channels = [[], [], []];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 240) continue;
    for (let k = 0; k < 3; k++) {
      const value = data[i + k] / 255;
      channels[k].push(srgb ? linear(value) : value);
    }
  }
  if (channels[0].length < 16) return null;
  const result = channels.map(values => values.sort((a, b) => a - b)[values.length >> 1]);
  return result.every(value => Number.isFinite(value) && value > .0001) ? result : null;
}

function mapTone(map) {
  const image = map?.image;
  if (!image || typeof image !== 'object') return null;
  if (tones.has(image)) return tones.get(image);
  let data = image.data;
  try {
    if (!data) {
      const size = SCALP_COVERAGE.sample_px;
      const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(size, size)
        : typeof document !== 'undefined' ? document.createElement('canvas') : null;
      if (!canvas) return null;
      canvas.width = canvas.height = size;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) return null;
      context.drawImage(image, 0, 0, size, size);
      data = context.getImageData(0, 0, size, size).data;
    }
    const tone = opaqueScalpTone(data, map.colorSpace === THREE.SRGBColorSpace);
    tones.set(image, tone);
    return tone;
  } catch { return null; } // An unreadable image keeps its original material.
}

/**
 * Own only a cap material. No geometry, sampler, image or facial card is added.
 *
 * T-4302 (H16): a bald cut's cap is never drawn, so its fringe's cards lay over bare skin and
 * the scalp showed between them all round. Given `fringe` ({ R: the cap's rest matrix into
 * the figure, f: the face's frame, inset_cm }), the cap is drawn as the same undercoat but only
 * `inset_cm` and more inside the cut's line (keepsHair): the cards, thinning out over the last
 * centimetres to the line (human-hair.js EDGE), hide its edge, and no skin shows under them.
 */
export function dressScalpCoverage(cap, { root, cut, colour, scalp = 0, baseline = false, fringe = null } = {}) {
  if (!cap?.visible || !cap.isSkinnedMesh || root?.userData?.chiLikenessSkin || !cut
      || (cut.bald && !(fringe?.R && fringe.f && scalp > 0)) || cut.scalp_cards === false || cut.cap_tint || !(scalp > 0 || baseline)
      || !/^hair__makehuman_short04$/.test(cap.material?.name ?? '')
      || !Array.isArray(colour) || colour.length !== 3 || !colour.every(value => Number.isFinite(value) && value >= 0 && value <= 1)) return null;
  const existing = dressed.get(cap);
  if (existing) return existing;
  const source = cap.material, tone = mapTone(source.map);
  if (!source.isMeshStandardMaterial || !tone) return null;
  const material = source.clone();
  material.onBeforeCompile = source.onBeforeCompile;
  material.customProgramCacheKey = source.customProgramCacheKey;
  const uniforms = {
    chiScalpPigment: { value: new THREE.Vector3(...tone) },
    chiScalpUndercoat: { value: new THREE.Vector3(...colour).multiplyScalar(cut.bald && fringe ? SCALP_COVERAGE.fringe_undercoat : SCALP_COVERAGE.undercoat) },
  };
  const bald = cut.bald && fringe ? cut.bald : null;
  if (bald) Object.assign(uniforms, {
    chiFringeRest: { value: fringe.R.clone() },
    chiFringeO: { value: fringe.f.o.clone() }, chiFringeY: { value: fringe.f.y.clone() }, chiFringeZ: { value: fringe.f.z.clone() },
    chiFringe: { value: new THREE.Vector4(bald.side_cm, bald.back_cm, bald.front_z_cm, fringe.inset_cm ?? SCALP_COVERAGE.fringe_inset_cm) },
  });
  chainPatch(material, bald ? `${KEY}|fringe` : KEY, uniforms, shader => {
    if (bald) {
      shader.vertexShader = 'uniform mat4 chiFringeRest;\nuniform vec3 chiFringeO;\nuniform vec3 chiFringeY;\nuniform vec3 chiFringeZ;\nvarying vec2 vChiFringe;\n'
        + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          {
            vec3 chiRestP = ( chiFringeRest * vec4( position, 1.0 ) ).xyz - chiFringeO;
            vChiFringe = vec2( dot( chiRestP, chiFringeY ), dot( chiRestP, chiFringeZ ) ) * 100.0;
          }`);
      // keepsHair's line, in the face's centimetres: below side_cm at the temples rising to
      // back_cm behind, and nothing forward of front_z_cm; the undercoat stops inset_cm short.
      shader.fragmentShader = `uniform vec4 chiFringe;
varying vec2 vChiFringe;
float chiFringeHash( vec2 c ) { return fract( sin( dot( c, vec2( 41.31, 289.17 ) ) ) * 43758.5453 ); }
` + shader.fragmentShader
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          {
            float chiBehind = clamp( ( -vChiFringe.y - 4.0 ) / 8.0, 0.0, 1.0 );
            float chiIn = min( chiFringe.z - vChiFringe.y, chiFringe.x + ( chiFringe.y - chiFringe.x ) * chiBehind - vChiFringe.x );
            // Strokes lying as the side hair is combed, down and back: each stands or not by its own
            // draw, the more of them the farther inside the line. Finer than a pixel, their mean is
            // the plain half-way line, so a far head keeps a still edge.
            vec2 chiLie = vec2( vChiFringe.x * 0.42 + vChiFringe.y * 0.91, vChiFringe.x * 0.91 - vChiFringe.y * 0.42 )
              / vec2( ${glf(SCALP_COVERAGE.fringe_stroke_cm[0])}, ${glf(SCALP_COVERAGE.fringe_stroke_cm[1])} );
            float chiAcross = floor( chiLie.x ), chiShift = chiFringeHash( vec2( chiAcross, 7.0 ) );
            float chiDraw = chiFringeHash( vec2( chiAcross, floor( chiLie.y + chiShift ) ) );
            chiDraw = mix( chiDraw, 0.5, smoothstep( 0.6, 1.4, fwidth( chiLie.x ) ) );
            if ( smoothstep( chiFringe.w, chiFringe.w + ${glf(SCALP_COVERAGE.fringe_feather_cm)}, chiIn ) <= chiDraw ) discard;
          }`);
    }
    shader.fragmentShader = 'uniform vec3 chiScalpPigment;\nuniform vec3 chiScalpUndercoat;\n' + shader.fragmentShader
      // This anchor precedes the native hair hook's chiHairTint assignment.
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 relativePigment = diffuseColor.rgb / max( chiScalpPigment * diffuse, vec3( 0.0001 ) );
          float strandValue = dot( relativePigment, vec3( 0.2126, 0.7152, 0.0722 ) );
          diffuseColor.rgb = chiScalpUndercoat * clamp( strandValue, ${SCALP_COVERAGE.detail_min}, ${SCALP_COVERAGE.detail_max} );
        }`)
      // Cards use half the cap's strand lobes (CARDS.sheen). Its undercoat
      // shares that response, so a broad cap highlight cannot expose the grid.
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.directSpecular *= ${SCALP_COVERAGE.direct_sheen};`);
  });
  cap.material = material;
  const record = { palette: colour.slice(), opaque_tone: tone.slice(), addedTriangles: 0, addedDraws: 0, addedTextures: 0 };
  cap.userData.chiScalpCoverage = record;
  let disposed = false;
  const result = { material, record, dispose() {
    if (disposed) return;
    disposed = true;
    if (cap.material === material) cap.material = source;
    if (cap.userData.chiScalpCoverage === record) delete cap.userData.chiScalpCoverage;
    dressed.delete(cap);
    material.dispose();
  } };
  dressed.set(cap, result);
  return result;
}
