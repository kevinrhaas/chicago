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
export const SCALP_COVERAGE = Object.freeze({ sample_px: 128, undercoat: .62, detail_min: .85, detail_max: 1.15, direct_sheen: .5 });
const tones = new WeakMap(), dressed = new WeakMap();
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

/** Own only a cap material. No geometry, sampler, image or facial card is added. */
export function dressScalpCoverage(cap, { root, cut, colour, scalp = 0, baseline = false } = {}) {
  if (!cap?.visible || !cap.isSkinnedMesh || root?.userData?.chiLikenessSkin || !cut
      || cut.bald || cut.scalp_cards === false || cut.cap_tint || !(scalp > 0 || baseline)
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
    chiScalpUndercoat: { value: new THREE.Vector3(...colour).multiplyScalar(SCALP_COVERAGE.undercoat) },
  };
  chainPatch(material, KEY, uniforms, shader => {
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
