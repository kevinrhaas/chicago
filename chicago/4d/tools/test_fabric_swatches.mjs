// SPDX-License-Identifier: GPL-3.0-or-later
// T-4309 (People H24): wool, cotton, silk, felt and leather under one identical moving light.
//
// The ticket's remaining work: "Use identical moving light on wool, cotton, silk, felt and leather.
// Two reviewers must each distinguish at least four. Verify dark lapels, brass and slow-pan
// flicker." Two reviewers are people and stay open. What a cloud worker can do honestly is this:
// draw the five swatches with the SHIPPED material response, numerically, and say how far apart
// they are, whether a black silk lapel can still be told from its black wool coat, whether brass
// reads as a metal, and how much the distance filter lets the weave shimmer in a slow pan.
//
// The shipped response, not a lookalike:
//  - the five materials are the real ones, by name and roughness, from the exported figures
//    (assets/humans/web: Glessner's frock coat, silk tie and boots, his derby; a working driver's
//    trousers; Peck's gilt buttons), and fabric.js's own patchFabric/metalHuman set their numbers;
//  - the shader is the one three compiles: patchFabric's onBeforeCompile is run on three's own
//    standard program, and every GLSL statement of fabric.js's plain-cloth path (weave, heather,
//    rumple, wear, slubs, the roughness clamps, the tipped normal and the sheen) must be one this
//    file evaluates. A statement added, removed or changed there fails this test until the port
//    below is brought along (MIRROR), so the numbers cannot quietly go stale;
//  - three r185's own lighting: F_Schlick, D_GGX, V_GGX_SmithCorrelated, BRDF_GGX_Multiscatter,
//    its DFG table (read out of the vendored module, half floats and all), the indirect split,
//    ACES filmic at the scene's exposure and the sRGB transfer, quantised to 8 bits.
//
// What is NOT the shipped picture, and is said so in the output: the sky is a two-tone
// hemisphere (the scene's measured fill and ground bounce, world.js), not its PMREM cube; the
// sun is the scene's own colour and intensity but on an orbit chosen to sweep the swatches; no
// shadows, no fog, no MSAA; GLSL runs in float32 and this in float64, so the noise is the same
// field but not the same bits. These are fixtures for separation, not a render.
//
// Gates (numbers in the output):
//  1. Five swatches at equal albedo, mid and dark: every pair apart by at least SEPARATE.min
//     (an RMS lightness difference, CIE L*, over the sweep: profile across the swatch plus texture).
//  2. Black lapels: Glessner's black silk facing against his black wool frock coat, both as
//     shipped: told apart by at least LAPEL.delta L* on LAPEL.frames of the sweep, and the coat's
//     own surface spans at least LAPEL.codes 8-bit codes (its folds and nap not crushed).
//  3. Brass: a gilt button reads as metal: its highlight carries the brass's hue (chroma at the
//     peak at least BRASS.chroma of the body's), and the body is dark under the highlight.
//  4. Slow pan: each cloth on a coat front at 0.5 to 12 mm a pixel, panned a quarter pixel a
//     frame: the frame-to-frame change that is aliasing (point sampled, against a 3x3
//     supersampled reference) stays under FLICKER.rms L* and FLICKER.p99 L*.
// `--json <file>` writes every number for the evidence bundle.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const here = new URL('../', import.meta.url);
const threeURL = new URL('renderers/web/vendor/three-0.185.1/three.module.js', here).href;
const THREE = await import(threeURL);
registerHooks({ resolve: (specifier, context, next) => (specifier === 'three' ? { url: threeURL, shortCircuit: true } : next(specifier, context)) });
const { foldMaterial } = await import(new URL('renderers/web/js/human-folds.js', here));
const F = await import(new URL('renderers/web/js/fabric.js', here));
const { LAPEL: TRIM_LAPEL } = await import(new URL('renderers/web/js/human-trim.js', here));
const { FACING } = await import(new URL('renderers/web/js/human-frockcoat.js', here));
const argv = process.argv.slice(2);
const jsonOut = argv.includes('--json') ? argv[argv.indexOf('--json') + 1] : null;
const ONLY = argv.includes('--only') ? argv[argv.indexOf('--only') + 1] : null;

export const SEPARATE = Object.freeze({ min: 2.0, albedo: { mid: 0.2, dark: 0.06, black: 0.015 } });
export const LAPEL = Object.freeze({ delta: 2.0, share: 0.25, codes: 6 });
export const BRASS = Object.freeze({ chroma: 1.0, body: 0.5 });
export const FLICKER = Object.freeze({ rms: 0.5, p99: 2.0, mm: [0.5, 1, 2, 4, 8, 12, 20], step_px: 0.25 });

// ---------------------------------------------------------------------------------------------
// The shipped materials, read from the exported figures.
const glbMaterials = async (asset) => {
  const bytes = await fs.readFile(new URL(`assets/humans/web/${asset}.lod0.glb`, here));
  const n = bytes.readUInt32LE(12);
  return JSON.parse(bytes.subarray(20, 20 + n)).materials;
};
const SOURCES = Object.freeze({
  wool: ['glessner_john_j_1904', 'garment_outer__frock_coat_black'],
  sleeve: ['billings_august_1904_stable_helper', 'garment_upper__shirt_striped_1904'],
  cotton: ['anonymous_working_driver_1904', /^garment_lower__/],
  silk: ['glessner_john_j_1904', 'accessory__silk_tie_black'],
  felt: ['glessner_john_j_1904', 'headwear__derby_felt'],
  leather: ['glessner_john_j_1904', 'footwear__black_boots'],
  lapel: ['glessner_john_j_1904', 'accessory__silk_tie_black'],
  brass: ['peck_philip_1835', 'accessory__gilt_buttons'],
});
async function shippedMaterial(key) {
  const [asset, want] = SOURCES[key];
  const m = (await glbMaterials(asset)).find((x) => (typeof want === 'string' ? x.name === want : want.test(x.name)));
  assert(m, `${asset} has ${want}`);
  const p = m.pbrMetallicRoughness ?? {};
  const c = p.baseColorFactor ?? [1, 1, 1, 1];
  const mat = new THREE.MeshStandardMaterial({ roughness: p.roughnessFactor ?? 1, metalness: p.metallicFactor ?? 1 });
  mat.color.setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace);   // glTF factors are linear
  // a frock coat's lapel facings are split from the tie at load under this name (human-menswear.js)
  mat.name = key === 'lapel' ? m.name.replace('silk_tie', 'lapel_silk') : m.name;
  // human-trim.js's frock-coat lapels face the coat in the tie's silk at a faille's roughness
  if (key === 'lapel') mat.roughness = Math.max(mat.roughness, TRIM_LAPEL.silkRoughness);
  return mat;
}

// ---------------------------------------------------------------------------------------------
// Run fabric.js's own hook on three's own program; read back the uniforms it bound.
const squash = (s) => s.replace(/\/\/[^\n]*/g, '').replace(/\s+/g, ' ').trim();
function compiled(material) {
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  material.onBeforeCompile(shader, null);
  return shader;
}
const statements = (code) => squash(code).split(/(?<=[;{}])/).map((s) => s.trim()).filter((s) => s && s !== '{' && s !== '}');
const between = (text, a, b) => { const i = text.indexOf(a), j = text.indexOf(b, i + a.length); assert(i >= 0 && j > i, `found ${a} .. ${b}`); return text.slice(i, j); };

// Every statement of fabric.js's plain-cloth path, as this file evaluates it (whitespace and
// comments aside). The finery block between chiFinGloss and the roughness step is identity for
// all five swatches (asserted below from their uniforms) and is not mirrored.
const MIRROR = Object.freeze({
  color: [
    'float chiFabricH = 0.0;', 'vec2 chiFabricDH = vec2( 0.0 );', 'float chiFabricGloss = 0.0;', 'vec3 p = vChiFabricP;', 'vec3 nb = normalize( vChiFabricN );', 'vec3 an = abs( nb );',
    'float side = smoothstep( -0.2, 0.2, an.x - an.z );', 'vec2 uv = vec2( mix( p.x, p.z, side ), p.y );', 'if ( an.y > 0.75 ) uv = p.xz;',
    // T-4309 round 11: the weave in three planes, blended by the face's turn (chiWeave, by each wave's own rate)
    'float top = smoothstep( 0.65, 0.85, an.y );', 'vec3 wp = vec3( ( 1.0 - side ) * ( 1.0 - top ), side * ( 1.0 - top ), top );',
    'vec3 sn = vec3( nb.x < 0.0 ? -1.0 : 1.0, nb.y < 0.0 ? -1.0 : 1.0, nb.z < 0.0 ? -1.0 : 1.0 );',
    'vec3 q = p / chiFabric.x, qx = dFdx( p ) / chiFabric.x, qy = dFdy( p ) / chiFabric.x;',
    'vec3 wv = chiWeave( vec2( q.x * sn.z, q.y ), vec2( qx.x, qy.x ) * sn.z, vec2( qx.y, qy.y ), chiFabricWear.y ) * wp.x + chiWeave( vec2( q.z * sn.x, q.y ), vec2( qx.z, qy.z ) * sn.x, vec2( qx.y, qy.y ), chiFabricWear.y ) * wp.y + chiWeave( vec2( q.x, q.z * sn.y ), vec2( qx.x, qy.x ), vec2( qx.z, qy.z ) * sn.y, chiFabricWear.y ) * wp.z;',
    'float weave = wv.x;',
    'chiFabricDH = wv.yz * chiFabric.y * chiFabric.x * chiFabricWear.z;',
    'float hpx = length( fwidth( p ) );',
    'float heather = mix( 0.5, chiFabricNoise( p * 160.0 ), clamp( 2.0 - hpx * 400.0, 0.0, 1.0 ) ) * 0.45 + mix( 0.5, chiFabricNoise( p * 41.0 ), clamp( 2.0 - hpx * 102.5, 0.0, 1.0 ) ) * 0.35 + chiFabricNoise( p * 9.0 ) * 0.2;',
    'float rumple = chiFabricNoise( p * 13.0 + 7.1 ) * 0.65 + chiFabricNoise( p * 31.0 + 3.7 ) * 0.35;',
    'float worn = smoothstep( 0.62, 0.9, chiFabricNoise( p * 5.5 + 1.9 ) );',
    'float slub = mix( 0.5, chiFabricNoise( vec3( uv.x * 9.0, uv.y * 260.0, 0.5 ) ), chiBand( fwidth( uv.y * 260.0 ) ) );',
    'diffuseColor.rgb *= 1.0 + chiFabric.z * ( heather - 0.5 ) * 2.0 + chiFabric.y * 0.035 * weave + ( 1.0 - chiFabricWear.y ) * ( slub - 0.5 ) * 0.14;',
    'diffuseColor.rgb = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) ) * 1.12, worn * 0.18 );',
    'chiFabricH = ( rumple - 0.5 ) * chiFabric.w * 0.6;',
    'chiFabricGloss = worn;',
    `chiSilkW = clamp( chiLustre + chiFin.w * ${F.SILK_LOOK.finery.toFixed(1)}, 0.0, 1.0 );`,
    // T-4309 round 12: a silk's crisp creases (SILK_LOOK)
    'float chiCr = chiCrisp + chiFin.w;', 'if ( chiCr > 0.0 ) {',
    `float crisp = 1.0 - abs( 2.0 * chiFabricNoise( p * vec3( ${F.SILK_LOOK.across.toFixed(1)}, ${F.SILK_LOOK.down.toFixed(1)}, ${F.SILK_LOOK.across.toFixed(1)} ) + 2.9 ) - 1.0 );`,
    `chiFabricH += chiCr * smoothstep( ${F.SILK_LOOK.ridge.toFixed(2)}, 1.0, crisp ) * ${F.SILK_LOOK.height.toFixed(4)} * clamp( 2.0 - hpx * ${F.SILK_LOOK.fade.toFixed(1)}, 0.0, 1.0 );`,
    // T-4309: the hide block (identity for a cloth: chiHide all zeros)
    'if ( chiHide.x + chiHide.y + chiHide.z + chiHide.w > 0.0 ) {',
    'float pebble = mix( 0.5, chiFabricNoise( p * 700.0 + 5.1 ), clamp( 2.0 - hpx * 1750.0, 0.0, 1.0 ) );',
    'float dressing = mix( 0.5, chiFabricNoise( p * 150.0 + 2.3 ), clamp( 2.0 - hpx * 375.0, 0.0, 1.0 ) );',
    'float shod = step( 1e-6, chiHideBox.z );',
    'float along = clamp( ( p.z - chiHideBox.y ) * chiHideBox.z, 0.0, 1.0 );',
    'float above = ( p.y - chiHideBox.x ) * chiHideBox.z;',
    'float low = 1.0 - smoothstep( 0.36, 0.5, above );',
    'float bend = shod * smoothstep( 0.46, 0.58, along ) * ( 1.0 - smoothstep( 0.72, 0.84, along ) ) * smoothstep( 0.05, 0.11, above ) * low;',
    'float ankle = shod * smoothstep( 0.26, 0.34, above ) * ( 1.0 - smoothstep( 0.52, 0.7, above ) );',
    'float cap = shod * max( smoothstep( 0.80, 0.90, along ) * low, ( 1.0 - smoothstep( 0.08, 0.18, along ) ) * ( 1.0 - smoothstep( 0.18, 0.3, above ) ) );',
    'float cz = chiFabricNoise( vec3( p.x * 14.0, p.y * 30.0, p.z * 120.0 ) );',
    'float cy = chiFabricNoise( vec3( p.x * 16.0, p.y * 120.0, p.z * 16.0 ) + 3.3 );',
    'float creased = ( bend * smoothstep( 0.72, 0.98, 1.0 - abs( 2.0 * cz - 1.0 ) ) + ankle * smoothstep( 0.72, 0.98, 1.0 - abs( 2.0 * cy - 1.0 ) ) ) * chiHide.y * clamp( 2.0 - hpx * 300.0, 0.0, 1.0 );',
    'float worked = ( bend + 0.7 * ankle ) * min( chiHide.y, 1.0 );',
    'float scuff = smoothstep( 0.56, 0.84, chiFabricNoise( p * 37.0 + 9.7 ) + 0.2 * cap - 0.3 * chiHide.z ) * step( 1e-6, chiHide.x ) * ( 1.0 - chiHide.w );',
    'float lay = chiFabricNoise( p * 21.0 + 4.4 );',
    'diffuseColor.rgb *= 1.0 - 0.10 * chiHide.x * ( 0.5 - pebble ) * 2.0 - 0.3 * creased - 0.06 * worked + chiHide.w * 0.14 * ( lay - 0.5 ) * 2.0;',
    'diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * 1.7 + vec3( 0.035, 0.03, 0.024 ), scuff * 0.42 );',
    'chiFabricH += ( pebble - 0.5 ) * chiHide.x * 0.0002 - creased * 0.0005;',
    'chiHideRough = ( dressing - 0.5 ) * 0.1 * step( 1e-6, chiHide.x ) + 0.18 * worked + 0.3 * creased + 0.3 * scuff - chiHide.z * ( 0.03 + 0.09 * cap ) + chiHide.w * 0.5;',
  ],
  folds: [
    'if ( chiFolds > 0.5 ) {',
    'vec3 grain = p * vec3( 19.0, 3.2, 19.0 );',
    'float strength = 1.0;',
    'if ( chiFolds > 2.5 ) {',
    'float arm = smoothstep( 0.19, 0.33, abs( p.x ) );',
    'grain += arm * vec3( -14.0 * ( p.x - sign( p.x ) * 0.26 ), 20.8 * ( p.y - 0.54 ), 5.0 * p.z );',
    'strength = 0.55 + arm * 0.35;',
    'else if ( chiFolds > 1.5 ) {',
    'grain.xz *= 1.35;',
    'strength = 0.76;',
    'float valley = chiFabricNoise( grain + vec3( 0.7, 0.0, -0.4 ) * rumple );',
    'float relief = ( 1.0 - smoothstep( 0.1, 0.7, valley ) ) * strength * ( 1.0 - smoothstep( 0.009, 0.021, hpx ) );',
    'diffuseColor.rgb *= 1.0 - 0.30 * relief;',
    'chiFabricH -= 0.0035 * relief;',
    'if ( chiFoldEnd > 0.0 && hpx < 0.012 ) {',
    'bool sleeve = chiFolds > 2.5;',
    'float along = sleeve ? abs( p.x ) - 0.48 : -p.y - 0.38;',
    'float across = sleeve ? p.y - 0.58 : abs( p.x ) - 0.12;',
    'float depth = p.z + ( sleeve ? 0.035 : 0.060 );',
    'float start = sleeve ? -0.22 : -0.46;',
    'float panel = smoothstep( start, start + 0.08, along ) * ( 1.0 - smoothstep( chiFoldEnd - 0.04, chiFoldEnd, along ) );',
    'float bias = ( rumple - 0.5 ) * 0.030 + 0.007 * sign( p.x );',
    'float bend = along + bias + 2.8 * across * across + 0.12 * depth;',
    'float slope = 0.32 + 0.13 * sign( p.x ) + depth;',
    'vec3 crease = vec3( bend + slope * across, bend + ( slope - 0.76 ) * across - 0.050, bend + 0.23 * across - chiFoldEnd + 0.070 );',
    'vec3 taper = vec3( smoothstep( -0.060, 0.025, across ), 1.0 - smoothstep( -0.012, 0.065, across ), smoothstep( -0.085, 0.012, across ) );',
    'float tucked = dot( 1.0 - smoothstep( vec3( 0.0 ), vec3( 0.023, 0.017, 0.019 ), abs( crease ) ), taper );',
    'float lip = dot( 1.0 - smoothstep( vec3( 0.0 ), vec3( 0.024 ), abs( crease + 0.023 ) ), taper );',
    'float face = smoothstep( 0.014, 0.060, abs( depth ) );',
    'float hanging = 1.0 - smoothstep( 0.0, 0.023, abs( across - 0.021 + bias + along * 0.055 ) );',
    'float seam = 1.0 - smoothstep( 0.0, 0.009, abs( depth + bias * 0.18 ) );',
    'float gather = 1.0 - smoothstep( 0.03, 0.17, abs( along ) );',
    'float fine = panel * ( 1.0 - smoothstep( 0.004, 0.012, hpx ) );',
    'float compression = 0.61 + 0.30 * smoothstep( -0.06, 0.06, sleeve ? depth : -depth );',
    'float hip = sleeve ? 0.0 : ( 1.0 - smoothstep( 0.0, 0.026, abs( bend + 0.295 - across * 0.46 ) ) ) * ( 1.0 - smoothstep( -0.025, 0.085, across ) );',
    'float furrow = fine * ( face * ( compression * ( tucked - 0.29 * lip ) + 0.60 * hanging * ( 1.0 - gather ) + 0.68 * hip ) + 0.32 * seam );',
    'diffuseColor.rgb *= 1.0 - 0.18 * furrow;',
    'chiFabricH -= 0.0023 * furrow;',
  ],
  roughness: [
    'roughnessFactor = clamp( roughnessFactor - chiFabricGloss * 0.12, 0.35, 1.0 );',
    'roughnessFactor = clamp( roughnessFactor * ( 1.0 - 0.6 * chiFin.w ) - chiFinGloss * 0.3, 0.16, 1.0 );',
    'roughnessFactor = clamp( roughnessFactor + chiHideRough, 0.16, 1.0 );',
  ],
  // T-4309: a silk's lustre, after the sheen
  lustre: ['float chiLus = 1.0 + chiLustre + chiFin.w * 2.2;', 'reflectedLight.directSpecular *= chiLus;', 'reflectedLight.indirectSpecular *= 1.0 + 0.5 * ( chiLus - 1.0 );', 'float chiHideRough = 0.0;',
    // T-4309 round 12: a silk's highlight tinted by its own hue (SILK_LOOK)
    'vec3 chiHue = diffuseColor.rgb / max( max( diffuseColor.r, diffuseColor.g ), max( diffuseColor.b, 1e-4 ) );',
    `vec3 chiTint = mix( vec3( 1.0 ), chiHue, ${F.SILK_LOOK.tint.toFixed(2)} * clamp( chiLustre + chiFin.w * ${F.SILK_LOOK.finery.toFixed(1)}, 0.0, 1.0 ) );`,
    'reflectedLight.directSpecular *= chiTint;', 'reflectedLight.indirectSpecular *= chiTint;'],
  // T-4309 round 12: a silk's sun lobe drawn out across its warp (SILK_LOOK along, athwart)
  lobe: ['vChiWarp = normalize( ( modelViewMatrix * vec4( chiUp, 0.0 ) ).xyz );',
    'vec3 t = vChiWarp - geometryNormal * dot( geometryNormal, vChiWarp );',
    'vec3 b = cross( geometryNormal, t ), h = normalize( directLight.direction + geometryViewDir );',
    'float a = pow2( material.roughness ), a2 = pow2( a );',
    `float at = a * mix( 1.0, ${F.SILK_LOOK.along.toFixed(2)}, chiSilkW ), ab = a * mix( 1.0, ${F.SILK_LOOK.athwart.toFixed(2)}, chiSilkW );`,
    'float nh = saturate( dot( geometryNormal, h ) ), di = nh * nh * ( a2 - 1.0 ) + 1.0;',
    'float k = pow2( dot( t, h ) / at ) + pow2( dot( b, h ) / ab ) + nh * nh;',
    'reflectedLight.directSpecular = spec0 + ( reflectedLight.directSpecular - spec0 ) * pow2( di ) / max( a2 * at * ab * pow2( k ), 1e-12 );',
    '#define RE_Direct chiSilkDirect'],
  normal: ['normal = chiFabricPerturb( - vViewPosition, normal, vec2( dFdx( chiFabricH ), dFdy( chiFabricH ) ) + chiFabricDH, faceDirection );'],
  sheen: [
    'float chiRim = pow( 1.0 - clamp( abs( dot( normalize( vViewPosition ), normal ) ), 0.0, 1.0 ), 3.0 );',
    'float chiShe = chiFabricWear.x + chiFin.w * 0.35 + chiFinPat.w * 0.9;',
    'reflectedLight.indirectDiffuse += ( diffuseColor.rgb * 2.0 + 0.035 ) * chiShe * chiRim;',
    'reflectedLight.directDiffuse *= 1.0 + chiShe * chiRim;',
  ],
  functions: [
    'return 1.0 - smoothstep( 0.200000, 0.400000, w );',
    // chiWeave (T-4309 round 11)
    'float ws = t.x + t.y, wd = t.x - t.y;', 'vec2 dws = dtx + dty, dwd = dtx - dty;', 'float fs = length( dws ), fd = length( dwd );',
    'float bs = chiBand( fs ), b2 = chiBand( 2.0 * fs ), bd = chiBand( fd );',
    'float twill = sin( 6.2831853 * ws ) * bs + 0.35 * sin( 12.566371 * ws + 1.3 ) * b2;',
    'float plain = 0.5 * ( cos( 6.2831853 * wd ) * bd - cos( 6.2831853 * ws ) * bs );',
    'float twillS = 6.2831853 * cos( 6.2831853 * ws ) * bs + 4.3982297 * cos( 12.566371 * ws + 1.3 ) * b2;',
    'float plainS = 3.1415927 * sin( 6.2831853 * ws ) * bs, plainD = -3.1415927 * sin( 6.2831853 * wd ) * bd;',
    'return vec3( mix( plain, twill * 0.75, twl ), mix( plainS, twillS * 0.75, twl ) * dws + ( 1.0 - twl ) * plainD * dwd );',
    'p = fract( p * 0.3183099 + vec3( 0.71, 0.113, 0.419 ) );', 'p *= 17.0;', 'return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) );',
    'vec3 i = floor( x ), f = fract( x );', 'f = f * f * ( 3.0 - 2.0 * f );',
    'vec3 sx = dFdx( surfPos ), sy = dFdy( surfPos );', 'vec3 r1 = cross( sy, surfNorm ), r2 = cross( surfNorm, sx );',
    'float det = dot( sx, r1 ) * faceDir;', 'vec3 grad = sign( det ) * ( dHdxy.x * r1 + dHdxy.y * r2 );',
    'return normalize( abs( det ) * surfNorm - grad );',
  ],
});
function checkMirror(fragment, folds, vertex = "") {
  const color = statements(between(fragment, 'float chiFabricH = 0.0;', 'float chiFinGloss = 0.0;'));
  const rough = statements(between(fragment, '#include <roughnessmap_fragment>', '#include <metalnessmap_fragment>').slice('#include <roughnessmap_fragment>'.length));
  assert(squash(THREE.ShaderChunk.roughnessmap_fragment).startsWith('float roughnessFactor = roughness;'), 'three r185 reads roughness');
  const sheen = statements(between(fragment, 'float chiRim', 'reflectedLight.directDiffuse *= 1.0 + chiShe * chiRim;') + 'reflectedLight.directDiffuse *= 1.0 + chiShe * chiRim;');
  const same = (got, want, what) => {
    const w = want.map(squash);
    const extra = got.filter((s) => !w.includes(s)), missing = w.filter((s) => !got.includes(s));
    assert.deepEqual({ extra, missing }, { extra: [], missing: [] }, `${what}: fabric.js changed; bring tools/test_fabric_swatches.mjs's port along`);
  };
  same(color, folds ? MIRROR.color.concat(MIRROR.folds) : MIRROR.color, 'plain cloth colour and relief');
  same(rough, MIRROR.roughness, 'roughness');
  same(sheen, MIRROR.sheen, 'sheen');
  for (const s of [...MIRROR.normal, ...MIRROR.functions, ...MIRROR.lustre, ...MIRROR.lobe]) assert(squash(fragment + vertex).includes(squash(s)), `fabric.js no longer reads: ${s}`);
  // three's own lighting, as ported below
  assert.equal(THREE.REVISION, '185');
  const chunks = squash(THREE.ShaderChunk.common + THREE.ShaderChunk.lights_physical_pars_fragment + THREE.ShaderChunk.lights_physical_fragment
    + THREE.ShaderChunk.envmap_physical_pars_fragment + THREE.ShaderChunk.tonemapping_pars_fragment);
  for (const s of ['float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );', 'return RECIPROCAL_PI * a2 / pow2( denom );',
    'float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );', 'vec3 Fms = FssEss_V * FssEss_L * Favg / ( 1.0 - Ems_V * Ems_L * Favg + EPSILON );',
    'material.roughness = max( roughnessFactor, 0.0525 );material.roughness += geometryRoughness;',
    'material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );',
    'vec3 diffuse = material.diffuseContribution * ( 1.0 - totalScatteringDielectric );', 'reflectVec = normalize( mix( reflectVec, normal, pow4( roughness ) ) );',
    'color *= toneMappingExposure / 0.6;', 'vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;']) assert(chunks.includes(squash(s)), `three r185 reads: ${s}`);
}

// ---------------------------------------------------------------------------------------------
// Three r185's DFG table, read out of the vendored module (16x16 RG half floats, linear, clamped).
const DFG = await (async () => {
  const src = await fs.readFile(new URL('renderers/web/vendor/three-0.185.1/three.module.js', here), 'utf8');
  const at = src.indexOf('Precomputed DFG LUT');
  const m = /const DATA = new Uint16Array\( \[([\s\S]*?)\] \);/.exec(src.slice(at));
  assert(at > 0 && m, 'three r185 ships its DFG table');
  const v = m[1].split(',').map((s) => s.trim()).filter(Boolean).map((h) => THREE.DataUtils.fromHalfFloat(parseInt(h, 16)));
  assert.equal(v.length, 512);
  return v;
})();
function dfg(rough, dotNV) {
  const fx = Math.min(Math.max(rough * 16 - 0.5, 0), 15), fy = Math.min(Math.max(dotNV * 16 - 0.5, 0), 15);
  const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(x0 + 1, 15), y1 = Math.min(y0 + 1, 15), ax = fx - x0, ay = fy - y0;
  const at = (x, y, c) => DFG[(y * 16 + x) * 2 + c];
  const lerp = (c) => (at(x0, y0, c) * (1 - ax) + at(x1, y0, c) * ax) * (1 - ay) + (at(x0, y1, c) * (1 - ax) + at(x1, y1, c) * ax) * ay;
  return [lerp(0), lerp(1)];
}

// ---------------------------------------------------------------------------------------------
// GLSL helpers (float64).
const fract = (x) => x - Math.floor(x);
const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
function hash(x, y, z) {
  x = fract(x * 0.3183099 + 0.71) * 17; y = fract(y * 0.3183099 + 0.113) * 17; z = fract(z * 0.3183099 + 0.419) * 17;
  return fract(x * y * z * (x + y + z));
}
function noise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let fx = x - ix, fy = y - iy, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const m = (a, b, t) => a + (b - a) * t;
  return m(m(m(hash(ix, iy, iz), hash(ix + 1, iy, iz), fx), m(hash(ix, iy + 1, iz), hash(ix + 1, iy + 1, iz), fx), fy),
    m(m(hash(ix, iy, iz + 1), hash(ix + 1, iy, iz + 1), fx), m(hash(ix, iy + 1, iz + 1), hash(ix + 1, iy + 1, iz + 1), fx), fy), fz);
}

// ---------------------------------------------------------------------------------------------
// The scene's light (world.js): the sun 0xfff2dc at 3.0, the sky's measured fill on a level
// surface, a ground of 0x7a6b4e lit by both; ACES at the base exposure.
const SUN = new THREE.Color(0xfff2dc).multiplyScalar(3.0);
const FILL_UP = [0.3663, 0.7916, 1.5492];
const GROUND = new THREE.Color(0x7a6b4e);
const EXPOSURE = 0.95;
const SUN_ELEVATION = 30 * Math.PI / 180;
const SKY_L = FILL_UP.map((e) => e / Math.PI);
const GROUND_L = [GROUND.r, GROUND.g, GROUND.b].map((r, i) => r * ([SUN.r, SUN.g, SUN.b][i] * Math.sin(SUN_ELEVATION) + FILL_UP[i]) / Math.PI);
const envRadiance = (d, w) => { const k = smooth(-w, w, d[1]); return [0, 1, 2].map((i) => GROUND_L[i] + (SKY_L[i] - GROUND_L[i]) * k); };
const envIrradiance = (n) => { const k = (1 + n[1]) / 2; return [0, 1, 2].map((i) => Math.PI * (GROUND_L[i] + (SKY_L[i] - GROUND_L[i]) * k)); };
const sunDir = (azDeg) => { const a = azDeg * Math.PI / 180; return [Math.sin(a) * Math.cos(SUN_ELEVATION), Math.sin(SUN_ELEVATION), Math.cos(a) * Math.cos(SUN_ELEVATION)]; };

function aces(c) {
  const k = EXPOSURE / 0.6; c = c.map((x) => x * k);
  const i = [0.59719 * c[0] + 0.35458 * c[1] + 0.04823 * c[2], 0.07600 * c[0] + 0.90834 * c[1] + 0.01566 * c[2], 0.02840 * c[0] + 0.13383 * c[1] + 0.83777 * c[2]];
  const r = i.map((v) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081));
  return [1.60475 * r[0] - 0.53108 * r[1] - 0.07367 * r[2], -0.10208 * r[0] + 1.10813 * r[1] - 0.00605 * r[2], -0.00327 * r[0] - 0.07276 * r[1] + 1.07602 * r[2]].map((v) => clamp(v, 0, 1));
}
const oetf = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const code = (v) => Math.round(clamp(oetf(v), 0, 1) * 255);
const decode = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lstar = (Y) => (Y > 216 / 24389 ? 116 * Math.cbrt(Y) - 16 : Y * 24389 / 27);
/** a display pixel (8-bit sRGB codes) as CIE L*a*b* (D65) */
function lab(codes) {
  const [r, g, b] = codes.map(decode);
  const X = 0.4124 * r + 0.3576 * g + 0.1805 * b, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = 0.0193 * r + 0.1192 * g + 0.9505 * b;
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const fx = f(X / 0.95047), fy = f(Y), fz = f(Z / 1.08883);
  return [lstar(Y), 500 * (fx - fy), 200 * (fy - fz)];
}

// ---------------------------------------------------------------------------------------------
// One material, as fabric.js left it: its uniforms and base values.
function prepare(material, albedo = null, { runtime = true } = {}) {
  const m = material.clone(); m.name = material.name; m.userData = { ...material.userData };
  if (albedo != null) m.color.setRGB(albedo, albedo, albedo, THREE.LinearSRGBColorSpace);
  const cloth = F.patchFabric(m);
  if (cloth) foldMaterial(m);
  if (runtime) F.metalFor(m);
  const out = { name: m.name, cloth, color: [m.color.r, m.color.g, m.color.b], roughness: m.roughness, metalness: m.metalness };
  if (cloth) {
    const shader = compiled(m);
    checkMirror(shader.fragmentShader, shader.uniforms.chiFolds, shader.vertexShader);
    const u = shader.uniforms;
    out.fabric = u.chiFabric.value.toArray(); out.wear = u.chiFabricWear.value.toArray(); out.folds = u.chiFolds?.value ?? 0;
    out.foldEnd = u.chiFoldEnd?.value ?? 0;
    out.fin = u.chiFin.value.toArray(); out.pat = u.chiFinPat.value.toArray();
    out.hide = u.chiHide.value.toArray(); out.hideBox = u.chiHideBox.value.toArray(); out.lustre = u.chiLustre.value; out.crisp = u.chiCrisp.value;
    assert(out.pat.every((v) => v === 0) && u.chiFinBand.value.every((b) => b.z === 0), `${m.name}: no pattern or trims, so the finery block is identity`);
  }
  return out;
}

/**
 * Shade an image of a surface. `geom(ix, iy, ox, oy)` gives, for a screen sample (pixel ix, iy at
 * offset ox, oy in it), the view-space position P, the geometric normal N, and the bind-pose
 * (object) position p and normal n. Samples are shaded in 2x2 quads with derivatives taken across
 * the quad, as a GPU's coarse dFdx/dFdy; `sub` > 1 shades every pixel at sub x sub offsets, each
 * offset its own grid with its own derivatives (a supersampled reference). W and H are even.
 * Returns, for each pixel, its shaded samples for `light()`.
 */
function surface(mat, W, H, geom, sub = 1) {
  const S = Array.from({ length: W * H }, () => []);
  for (let a = 0; a < sub; a++) for (let b = 0; b < sub; b++) {
    const ox = (a + 0.5) / sub, oy = (b + 0.5) / sub;
    const G = [];
    for (let iy = 0; iy < H; iy++) for (let ix = 0; ix < W; ix++) G.push(geom(ix, iy, ox, oy));
    const q0 = (i) => { const x = (i % W) & ~1, y = Math.floor(i / W) & ~1; return y * W + x; };
    const dxy = (arr, i, f) => { const o = q0(i); return [f(arr[o + 1]) - f(arr[o]), f(arr[o + W]) - f(arr[o])]; };
    const geo = G.map((g, i) => { const o = q0(i); return geoRough([G[o], G[o + 1], G[o + W]]); });
    if (!mat.cloth) { G.forEach((g, i) => S[i].push({ diffuse: mat.color, roughness: mat.roughness, normal: g.N, P: g.P, metal: mat.metalness, geoRough: geo[i] })); continue; }
    // the bind-pose position's rates across the quad (T-4309 round 11: dFdx( p ), dFdy( p ), whence
    // each plane's phases' rates in chiWeave), and the slub's cells' (fwidth = |dFdx| + |dFdy|)
    const T = G.map((g) => fabricTerms(mat, g));
    const fwq = (i, f) => { const [dx, dy] = dxy(T, i, f); return Math.abs(dx) + Math.abs(dy); };
    const rate = T.map((_, i) => {
      const d = [0, 1, 2].map((c) => dxy(G, i, (u) => u.p[c]));
      return { dpx: d.map((v) => v[0]), dpy: d.map((v) => v[1]), slub: fwq(i, (u) => u.uv[1] * 260) };
    });
    // the bind-pose position's rate, length( fwidth( p ) ), for the heather's fade
    const hpx = G.map((g, i) => Math.hypot(...[0, 1, 2].map((c) => { const [dx, dy] = dxy(G, i, (u) => u.p[c]); return Math.abs(dx) + Math.abs(dy); })));
    const C = G.map((g, i) => colourAndHeight(mat, g, rate[i], hpx[i]));
    G.forEach((g, i) => {
      const here = C[i];
      // roughness: fabric.js's two clamps (no finery gloss on these swatches)
      let r = clamp(mat.roughness - here.gloss * 0.12, 0.35, 1);
      r = clamp(r * (1 - 0.6 * mat.fin[3]) - 0, 0.16, 1);
      r = clamp(r + here.hideRough, 0.16, 1);
      // the tipped normal: chiFabricPerturb( -vViewPosition, normal, dH, faceDirection = 1 )
      const o = q0(i);
      const sx = G[o + 1].P.map((v, k) => v - G[o].P[k]), sy = G[o + W].P.map((v, k) => v - G[o].P[k]);
      // dFdx( chiFabricH ) once a quad, plus the weave's slope by hand (chiFabricDH)
      const dH = dxy(C, i, (c) => c.H).map((v, k) => v + here.dH[k]);
      const r1 = cross(sy, g.N), r2 = cross(g.N, sx), det = dot(sx, r1);
      const grad = r1.map((v, k) => Math.sign(det) * (dH[0] * v + dH[1] * r2[k]));
      const normal = norm(g.N.map((v, k) => Math.abs(det) * v - grad[k]));
      // T-4309 round 12: the highlight's tint by the colour's hue (SILK_LOOK)
      const top = Math.max(here.diffuse[0], here.diffuse[1], here.diffuse[2], 1e-4), tk = F.SILK_LOOK.tint * clamp(mat.lustre + mat.fin[3] * F.SILK_LOOK.finery, 0, 1);
      const tint = here.diffuse.map((c) => 1 + (c / top - 1) * tk);
      // T-4309 round 12: the silk's share of a lobe drawn out across its warp, the body's up (SILK_LOOK)
      const silkW = clamp(mat.lustre + mat.fin[3] * F.SILK_LOOK.finery, 0, 1);
      S[i].push({ diffuse: here.diffuse, roughness: r, normal, P: g.P, metal: mat.metalness, geoRough: geo[i], sheen: mat.wear[0] + mat.fin[3] * 0.35 + mat.pat[3] * 0.9, lustre: 1 + mat.lustre + mat.fin[3] * 2.2, tint, silkW, warp: [0, 1, 0] });
    });
  }
  return S;
}
function fabricTerms(mat, g) {
  // fabric.js COLOR (plain path) for one sample: the slub's coordinate (the old blended one)
  const p = g.p, an = g.n.map(Math.abs);
  const side = smooth(-0.2, 0.2, an[0] - an[2]);
  let uv = [p[0] + (p[2] - p[0]) * side, p[1]];
  if (an[1] > 0.75) uv = [p[0], p[2]];
  return { uv };
}
// fabric.js chiBand: whole to FILTER.full cycles a pixel, none from FILTER.zero
const band = (w) => 1 - smooth(F.FILTER.full, F.FILTER.zero, w);
/** fabric.js chiWeave: one plane's weave colour and its relief's slope a pixel. */
function chiWeave(t, dtx, dty, twl) {
  const TAU = 6.2831853, ws = t[0] + t[1], wd = t[0] - t[1];
  const dws = [dtx[0] + dty[0], dtx[1] + dty[1]], dwd = [dtx[0] - dty[0], dtx[1] - dty[1]];
  const fs = Math.hypot(...dws), fd = Math.hypot(...dwd);
  const bs = band(fs), b2 = band(2 * fs), bd = band(fd);
  const twill = Math.sin(TAU * ws) * bs + 0.35 * Math.sin(12.566371 * ws + 1.3) * b2;
  const plain = 0.5 * (Math.cos(TAU * wd) * bd - Math.cos(TAU * ws) * bs);
  const twillS = TAU * Math.cos(TAU * ws) * bs + 4.3982297 * Math.cos(12.566371 * ws + 1.3) * b2;
  const plainS = 3.1415927 * Math.sin(TAU * ws) * bs, plainD = -3.1415927 * Math.sin(TAU * wd) * bd;
  const sS = plainS + (twillS * 0.75 - plainS) * twl, sD = (1 - twl) * plainD;
  return [plain + (twill * 0.75 - plain) * twl, sS * dws[0] + sD * dwd[0], sS * dws[1] + sD * dwd[1]];
}
function colourAndHeight(mat, g, rate, hpx) {
  const p = g.p, { uv } = fabricTerms(mat, g);
  const [fx, wv, hz, rw] = mat.fabric, [, twl, relief] = mat.wear;
  // T-4309 round 11: three planes, blended by the face's turn, each across turned by its face's side
  const nb = norm(g.n), an = nb.map(Math.abs), side = smooth(-0.2, 0.2, an[0] - an[2]), top = smooth(0.65, 0.85, an[1]);
  const wp = [(1 - side) * (1 - top), side * (1 - top), top], sn = nb.map((v) => (v < 0 ? -1 : 1));
  const q = p.map((v) => v / fx), qx = rate.dpx.map((v) => v / fx), qy = rate.dpy.map((v) => v / fx);
  const A = chiWeave([q[0] * sn[2], q[1]], [qx[0] * sn[2], qy[0] * sn[2]], [qx[1], qy[1]], twl);
  const B = chiWeave([q[2] * sn[0], q[1]], [qx[2] * sn[0], qy[2] * sn[0]], [qx[1], qy[1]], twl);
  const Cw = chiWeave([q[0], q[2] * sn[1]], [qx[0], qy[0]], [qx[2] * sn[1], qy[2] * sn[1]], twl);
  const wvv = [0, 1, 2].map((k) => A[k] * wp[0] + B[k] * wp[1] + Cw[k] * wp[2]);
  const weave = wvv[0];
  const dH = [wvv[1], wvv[2]].map((v) => v * wv * fx * relief);
  const fade = (k) => clamp(2 - hpx * k, 0, 1);
  const heather = (0.5 + (noise(p[0] * 160, p[1] * 160, p[2] * 160) - 0.5) * fade(400)) * 0.45
    + (0.5 + (noise(p[0] * 41, p[1] * 41, p[2] * 41) - 0.5) * fade(102.5)) * 0.35 + noise(p[0] * 9, p[1] * 9, p[2] * 9) * 0.2;
  const rumple = noise(p[0] * 13 + 7.1, p[1] * 13 + 7.1, p[2] * 13 + 7.1) * 0.65 + noise(p[0] * 31 + 3.7, p[1] * 31 + 3.7, p[2] * 31 + 3.7) * 0.35;
  const worn = smooth(0.62, 0.9, noise(p[0] * 5.5 + 1.9, p[1] * 5.5 + 1.9, p[2] * 5.5 + 1.9));
  const slub = 0.5 + (noise(uv[0] * 9, uv[1] * 260, 0.5) - 0.5) * band(rate.slub);
  const k = 1 + hz * (heather - 0.5) * 2 + wv * 0.035 * weave + (1 - twl) * (slub - 0.5) * 0.14;
  let d = mat.color.map((c) => c * k);
  const grey = (d[0] * 0.3 + d[1] * 0.59 + d[2] * 0.11) * 1.12;
  d = d.map((c) => c + (grey - c) * worn * 0.18);
  let H = (rumple - 0.5) * rw * 0.6;
  // T-4309 round 12: a silk's crisp creases (SILK_LOOK)
  const cr = (mat.crisp ?? 0) + mat.fin[3], SL = F.SILK_LOOK;
  if (cr > 0) {
    const crisp = 1 - Math.abs(2 * noise(p[0] * SL.across + 2.9, p[1] * SL.down + 2.9, p[2] * SL.across + 2.9) - 1);
    H += cr * smooth(SL.ridge, 1, crisp) * SL.height * clamp(2 - hpx * SL.fade, 0, 1);
  }
  const folds = mat.folds;
  if (folds > 0.5) {
    let grain = [19 * p[0], 3.2 * p[1], 19 * p[2]], strength = 1;
    if (folds > 2.5) {
      const arm = smooth(0.19, 0.33, Math.abs(p[0]));
      grain[0] -= arm * 14 * (p[0] - Math.sign(p[0]) * 0.26);
      grain[1] += arm * 20.8 * (p[1] - 0.54);
      grain[2] += arm * 5 * p[2];
      strength = 0.55 + arm * 0.35;
    } else if (folds > 1.5) {
      grain[0] *= 1.35; grain[2] *= 1.35;
      strength = 0.76;
    }
    const valley = noise(grain[0] + 0.7 * rumple, grain[1], grain[2] - 0.4 * rumple);
    const relief = (1 - smooth(0.1, 0.7, valley)) * strength * (1 - smooth(0.009, 0.021, hpx));
    d = d.map(v => v * (1 - 0.30 * relief));
    H -= 0.0035 * relief;
    const end = mat.foldEnd;
    if (end > 0 && hpx < .012) {
      const sleeve = folds > 2.5;
      const along = sleeve ? Math.abs(p[0]) - .48 : -p[1] - .38;
      const across = sleeve ? p[1] - .58 : Math.abs(p[0]) - .12;
      const depth = p[2] + (sleeve ? .035 : .060);
      const start = sleeve ? -.22 : -.46;
      const panel = smooth(start, start + .08, along) * (1 - smooth(end - .04, end, along));
      const bias = (rumple - .5) * .030 + .007 * Math.sign(p[0]);
      const bend = along + bias + 2.8 * across * across + .12 * depth;
      const slope = .32 + .13 * Math.sign(p[0]) + depth;
      const a = bend + slope * across, b = bend + (slope - .76) * across - .050, c = bend + .23 * across - end + .070;
      const ta = smooth(-.060, .025, across), tb = 1 - smooth(-.012, .065, across), tc = smooth(-.085, .012, across);
      const tucked = (1 - smooth(0, .023, Math.abs(a))) * ta + (1 - smooth(0, .017, Math.abs(b))) * tb
        + (1 - smooth(0, .019, Math.abs(c))) * tc;
      const lip = (1 - smooth(0, .024, Math.abs(a + .023))) * ta + (1 - smooth(0, .024, Math.abs(b + .023))) * tb
        + (1 - smooth(0, .024, Math.abs(c + .023))) * tc;
      const face = smooth(.014, .060, Math.abs(depth));
      const hanging = 1 - smooth(0, .023, Math.abs(across - .021 + bias + along * .055));
      const seam = 1 - smooth(0, .009, Math.abs(depth + bias * .18));
      const gather = 1 - smooth(.03, .17, Math.abs(along));
      const fine = panel * (1 - smooth(.004, .012, hpx));
      const compression = .61 + .30 * smooth(-.06, .06, sleeve ? depth : -depth);
      const hip = sleeve ? 0 : (1 - smooth(0, .026, Math.abs(bend + .295 - across * .46))) * (1 - smooth(-.025, .085, across));
      const furrow = fine * (face * (compression * (tucked - .29 * lip) + .60 * hanging * (1 - gather) + .68 * hip) + .32 * seam);
      d = d.map(v => v * (1 - .18 * furrow));
      H -= .0023 * furrow;
    }
  }
  // T-4309: the hide block
  let hideRough = 0;
  const [hg, hc, hp, hn] = mat.hide;
  if (hg + hc + hp + hn > 0) {
    const mixf = (a, b, t) => a + (b - a) * t, step = (e, x) => (x >= e ? 1 : 0);
    const pebble = mixf(0.5, noise(p[0] * 700 + 5.1, p[1] * 700 + 5.1, p[2] * 700 + 5.1), clamp(2 - hpx * 1750, 0, 1));
    const dressing = mixf(0.5, noise(p[0] * 150 + 2.3, p[1] * 150 + 2.3, p[2] * 150 + 2.3), clamp(2 - hpx * 375, 0, 1));
    const [by, bz, bk] = mat.hideBox;
    const shod = step(1e-6, bk);
    const along = clamp((p[2] - bz) * bk, 0, 1), above = (p[1] - by) * bk;
    const low = 1 - smooth(0.36, 0.5, above);
    const bend = shod * smooth(0.46, 0.58, along) * (1 - smooth(0.72, 0.84, along)) * smooth(0.05, 0.11, above) * low;
    const ankle = shod * smooth(0.26, 0.34, above) * (1 - smooth(0.52, 0.7, above));
    const cap = shod * Math.max(smooth(0.80, 0.90, along) * low, (1 - smooth(0.08, 0.18, along)) * (1 - smooth(0.18, 0.3, above)));
    const cz = noise(p[0] * 14, p[1] * 30, p[2] * 120);
    const cy = noise(p[0] * 16 + 3.3, p[1] * 120 + 3.3, p[2] * 16 + 3.3);
    const creased = (bend * smooth(0.72, 0.98, 1 - Math.abs(2 * cz - 1)) + ankle * smooth(0.72, 0.98, 1 - Math.abs(2 * cy - 1))) * hc * clamp(2 - hpx * 300, 0, 1);
    const worked = (bend + 0.7 * ankle) * Math.min(hc, 1);
    const scuff = smooth(0.56, 0.84, noise(p[0] * 37 + 9.7, p[1] * 37 + 9.7, p[2] * 37 + 9.7) + 0.2 * cap - 0.3 * hp) * step(1e-6, hg) * (1 - hn);
    const lay = noise(p[0] * 21 + 4.4, p[1] * 21 + 4.4, p[2] * 21 + 4.4);
    const kh = 1 - 0.10 * hg * (0.5 - pebble) * 2 - 0.3 * creased - 0.06 * worked + hn * 0.14 * (lay - 0.5) * 2;
    d = d.map((c) => c * kh);
    const bare = [0.035, 0.03, 0.024];
    d = d.map((c, i) => mixf(c, c * 1.7 + bare[i], scuff * 0.42));
    H += (pebble - 0.5) * hg * 0.0002 - creased * 0.0005;
    hideRough = (dressing - 0.5) * 0.1 * step(1e-6, hg) + 0.18 * worked + 0.3 * creased + 0.3 * scuff - hp * (0.03 + 0.09 * cap) + hn * 0.5;
  }
  return { diffuse: d, H, dH, gloss: worn, hideRough };
}
function geoRough(quad) {
  const dx = quad[1].N.map((v, i) => Math.abs(v - quad[0].N[i])), dy = quad[2].N.map((v, i) => Math.abs(v - quad[0].N[i]));
  return Math.max(...dx.map((v, i) => Math.max(v, dy[i])));
}


/** three r185's physical lighting for one shaded sample, the sun at `L`; then fabric.js's sheen. Linear RGB. */
function light(s, L) {
  const n = s.normal, P = s.P;
  let vx = -P[0], vy = -P[1], vz = -P[2]; { const l = Math.hypot(vx, vy, vz); vx /= l; vy /= l; vz /= l; }
  const rough = Math.min(Math.max(s.roughness, 0.0525) + s.geoRough, 1);
  const alpha = rough * rough, a2 = alpha * alpha, metal = s.metal, dc = s.diffuse;
  const dotNVr = n[0] * vx + n[1] * vy + n[2] * vz, dotNV = clamp(dotNVr, 0, 1);
  // direct (RE_Direct_Physical)
  const dotNL = clamp(n[0] * L[0] + n[1] * L[1] + n[2] * L[2], 0, 1);
  let hx = L[0] + vx, hy = L[1] + vy, hz = L[2] + vz; { const l = Math.hypot(hx, hy, hz); hx /= l; hy /= l; hz /= l; }
  const dotNH = clamp(n[0] * hx + n[1] * hy + n[2] * hz, 0, 1), dotVH = clamp(vx * hx + vy * hy + vz * hz, 0, 1);
  const fres = 2 ** ((-5.55473 * dotVH - 6.98316) * dotVH);
  const gv = dotNL * Math.sqrt(a2 + (1 - a2) * dotNV * dotNV), gl = dotNV * Math.sqrt(a2 + (1 - a2) * dotNL * dotNL);
  const VD = (0.5 / Math.max(gv + gl, 1e-6)) * (a2 / (Math.PI * (dotNH * dotNH * (a2 - 1) + 1) ** 2));
  const [fvx, fvy] = dfg(rough, dotNV), [flx, fly] = dfg(rough, dotNL);
  // T-4309 round 12: a silk's lobe drawn out across its warp (chiSilkDirect; three's roughness, geometry's included)
  let aniso = 1;
  if (s.silkW > 0) {
    const w = s.warp, wn = dot(n, w), t0 = w.map((v, k) => v - n[k] * wn), tl = Math.hypot(...t0);
    if (tl > 1e-3) {
      const t = t0.map((v) => v / tl), b = cross(n, t), h = [hx, hy, hz];
      const at = alpha * (1 + (F.SILK_LOOK.along - 1) * s.silkW), ab = alpha * (1 + (F.SILK_LOOK.athwart - 1) * s.silkW);
      const di = dotNH * dotNH * (a2 - 1) + 1, k = (dot(t, h) / at) ** 2 + (dot(b, h) / ab) ** 2 + dotNH * dotNH;
      aniso = (di * di) / Math.max(a2 * at * ab * k * k, 1e-12);
    }
  }
  const EssV = fvx + fvy, EssL = flx + fly;
  // indirect (RE_IndirectSpecular_Physical, the environment as a two-tone sky)
  let rx = 2 * dotNVr * n[0] - vx, ry = 2 * dotNVr * n[1] - vy, rz = 2 * dotNVr * n[2] - vz;
  const r4 = rough ** 4; rx += (n[0] - rx) * r4; ry += (n[1] - ry) * r4; rz += (n[2] - rz) * r4;
  { const l = Math.hypot(rx, ry, rz); ry /= l; }
  const kR = smooth(-(0.08 + rough), 0.08 + rough, ry), kI = (1 + n[1]) / 2;
  const ms = (F0) => { const FssEss = F0 * fvx + fvy, Favg = F0 + (1 - F0) * 0.047619; return [FssEss, FssEss * Favg / (1 - (1 - EssV) * Favg) * (1 - EssV)]; };
  const [sdie, mdie] = ms(0.04);
  const rim = s.sheen != null ? (1 - clamp(Math.abs(dotNVr), 0, 1)) ** 3 : 0;
  const sun = [SUN.r, SUN.g, SUN.b], out = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const f0 = 0.04 + (dc[i] - 0.04) * metal, diffC = dc[i] * (1 - metal);
    const Fd = f0 * (1 - fres) + fres;
    const Favg = f0 + (1 - f0) * 0.047619;
    const Fms = (f0 * fvx + fvy) * (f0 * flx + fly) * Favg / (1 - (1 - EssV) * (1 - EssL) * Favg + 1e-6);
    const spec = Fd * VD + Fms * (1 - EssV) * (1 - EssL);
    let directDiffuse = dotNL * sun[i] * diffC / Math.PI;
    const lus = s.lustre ?? 1;
    const tnt = s.tint?.[i] ?? 1;
    const directSpecular = dotNL * sun[i] * spec * aniso * lus * tnt;
    const radiance = GROUND_L[i] + (SKY_L[i] - GROUND_L[i]) * kR, irr = Math.PI * (GROUND_L[i] + (SKY_L[i] - GROUND_L[i]) * kI);
    const [smet, mmet] = ms(dc[i]);
    const indirectSpecular = (radiance * (sdie + (smet - sdie) * metal) + (mdie + (mmet - mdie) * metal) * irr / Math.PI) * (1 + 0.5 * (lus - 1)) * tnt;
    let indirectDiffuse = diffC * (1 - (sdie + mdie)) * irr / Math.PI;
    if (s.sheen != null) { indirectDiffuse += (dc[i] * 2 + 0.035) * s.sheen * rim; directDiffuse *= 1 + s.sheen * rim; }
    out[i] = directDiffuse + indirectDiffuse + directSpecular + indirectSpecular;
  }
  return out;
}
const display = (rgb) => aces(rgb).map(code);

// ---------------------------------------------------------------------------------------------
// Fixtures. A swatch is a 3 cm round of cloth (a toe cap, a crown's edge, a rolled lapel) 1.5 m
// off, seen as a swatch is, close: half a millimetre a pixel, so a weave's wales show. It is seen
// from 27 degrees below its middle to 44 above and out to its limb either side (80 degrees, where
// a cloth's sheen shows). The sun, 30 degrees up, sweeps from 70 degrees left of the viewer to 70
// right. `street` repeats the mid albedo at 2 mm a pixel on a 6 cm round, for the record only.
const SWATCH = Object.freeze({ radius: 0.03, distance: 1.5, mm: 0.5, limb: 0.985, y: [-0.45, 0.7], block: 6, sweep: [-70, 70], frames: 13, street: { mm: 2, radius: 0.06 } });
function dome(mm = SWATCH.mm, tilt = 0, R = SWATCH.radius) {
  const px = mm / 1000;
  const W = 2 * Math.floor(SWATCH.limb * R / px), H = 2 * Math.floor((SWATCH.y[1] - SWATCH.y[0]) * R / px / 2);
  const geom = (ix, iy, ox, oy) => {
    const x = (ix + ox) * px - W * px / 2, y = SWATCH.y[0] * R + (iy + oy) * px;
    const inside = Math.hypot(x, y) <= SWATCH.limb * R;
    const z = Math.sqrt(Math.max(R * R - x * x - y * y, (R * Math.sqrt(1 - SWATCH.limb ** 2)) ** 2));
    let N = norm([x, y, z]);
    // a lapel's facing is turned up FACING.tilt as it rolls over the chest (human-frockcoat.js)
    if (tilt) N = norm([N[0], N[1] + tilt, N[2]]);
    return { P: [x, y, -SWATCH.distance + z], N, p: [x, 1.2 + y, z], n: N, inside };
  };
  const mask = [];
  for (let iy = 0; iy < H; iy++) for (let ix = 0; ix < W; ix++) mask.push(geom(ix, iy, 0.5, 0.5).inside);
  return { W, H, geom, mask };
}
function sweep(mat, fixture = dome()) {
  const S = surface(mat, fixture.W, fixture.H, fixture.geom);
  const frames = [];
  for (let k = 0; k < SWATCH.frames; k++) {
    const L = sunDir(SWATCH.sweep[0] + (SWATCH.sweep[1] - SWATCH.sweep[0]) * k / (SWATCH.frames - 1));
    frames.push(S.map((subs) => display(light(subs[0], L))));
  }
  return { W: fixture.W, H: fixture.H, frames, mask: fixture.mask };
}
const mean = (a) => { let s = 0; for (const x of a) s += x; return s / a.length; };
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
/** a swept swatch read as a viewer would: L* in blocks of SWATCH.block pixels (frames x blocks), the texture within them, its highlight and rim */
function features(sw) {
  const { W, H, frames, mask } = sw, B = SWATCH.block, bw = Math.floor(W / B), bh = Math.floor(H / B);
  // blocks at least two thirds on the cloth, the same for every swatch
  const cells = [];
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    const idx = [];
    for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) { const i = (by * B + y) * W + bx * B + x; if (!mask || mask[i]) idx.push(i); }
    if (idx.length >= B * B * 2 / 3) cells.push({ bx, by, idx });
  }
  const blocks = [], texture = [];
  for (const f of frames) {
    const L = f.map((c) => lab(c)[0]);
    blocks.push(cells.map((c) => mean(c.idx.map((i) => L[i]))));
    for (const c of cells) texture.push(sd(c.idx.map((i) => L[i])));
  }
  const peak = Math.max(...blocks.map((b) => Math.max(...b) - median(b)));
  // the highlight's size: blocks within half the brightest excess over the frame's median, at that frame, as a share of the swatch
  let size = 0, best = -1;
  for (const b of blocks) { const med = median(b), top = Math.max(...b); if (top - med > best) { best = top - med; size = b.filter((v) => v - med >= (top - med) / 2).length / b.length; } }
  // the rim: the outer columns of blocks against the middle ones
  // the rim: the blocks nearest the limb against those in the middle
  const r = cells.map((c) => Math.hypot((c.bx + 0.5) * B - W / 2, (c.by + 0.5) * B + SWATCH.y[0] * W / 2 / SWATCH.limb) / (W / 2));
  const outer = cells.map((_, i) => i).filter((i) => r[i] > 0.85), inner = cells.map((_, i) => i).filter((i) => r[i] < 0.35);
  const rim = mean(blocks.map((b) => mean(outer.map((i) => b[i])) - mean(inner.map((i) => b[i]))));
  const means = blocks.map(mean);
  return { blocks, mean: mean(means), swing: Math.max(...means) - Math.min(...means), peak, highlight_share: size, rim, texture: mean(texture) };
}
/** how far apart two swatches read: RMS and 90th-percentile L* between their blocks over the sweep, with their texture */
function distance(a, b) {
  const d = a.blocks.flat().map((v, i) => Math.abs(v - b.blocks.flat()[i]));
  const prof = Math.sqrt(mean(d.map((x) => x * x)));
  return { profile: prof, p90: [...d].sort((x, y) => x - y)[Math.floor(d.length * 0.9)], texture: Math.abs(a.texture - b.texture), d: Math.hypot(prof, a.texture - b.texture) };
}

// ---------------------------------------------------------------------------------------------
const report = { ticket: 'T-4309', three: THREE.REVISION, fixture: { SWATCH, SUN_ELEVATION_DEG: 30, EXPOSURE, SEPARATE, LAPEL, BRASS, FLICKER }, limitations: [
  'two-tone hemisphere sky in place of the scene PMREM cube; sun colour and intensity from world.js on a test orbit; no shadow, fog or MSAA',
  'float64 here, float32 on a GPU: the noise is the same field but not the same bits; derivatives are coarse 2x2-quad differences',
  'a lapel facing is the coat patch turned up FACING.tilt, not the cut lapel geometry of human-trim.js',
  'numbers separate the materials and measure filtering; they are not a human review and not a device capture'] };
const shipped = {};
for (const k of Object.keys(SOURCES)) shipped[k] = await shippedMaterial(k);
const FIVE = ['wool', 'cotton', 'silk', 'felt', 'leather'];
const clothName = (c) => (c ? Object.entries({ ...F.CLOTHS, ...F.HATS, neck_silk: F.NECK_SILK }).find(([, v]) => v === c)?.[0] : null);
report.materials = Object.fromEntries(Object.entries(shipped).map(([k, m]) => { const p = prepare(m); return [k, { name: p.name, cloth: clothName(p.cloth), roughness: +p.roughness.toFixed(3), metalness: p.metalness, colour: p.color.map((c) => +c.toFixed(4)), fabric: p.fabric, wear: p.wear }]; }));
console.log('materials (as the runtime leaves them):');
for (const [k, m] of Object.entries(report.materials)) console.log(`  ${k.padEnd(8)} ${m.name.padEnd(34)} ${String(m.cloth).padEnd(10)} rough ${m.roughness.toFixed(2)} metal ${m.metalness} sheen ${m.wear?.[0] ?? '-'}`);

const run = (k) => !ONLY || ONLY === k;
// 1. separation at equal albedo
let worst = { d: Infinity };
if (run('separation')) {
report.separation = {};
for (const [level, albedo] of Object.entries(SEPARATE.albedo)) {
  const feats = Object.fromEntries(FIVE.map((k) => [k, features(sweep(prepare(shipped[k], albedo)))]));
  const pairs = [];
  for (let i = 0; i < FIVE.length; i++) for (let j = i + 1; j < FIVE.length; j++) pairs.push({ a: FIVE[i], b: FIVE[j], ...distance(feats[FIVE[i]], feats[FIVE[j]]) });
  report.separation[level] = { albedo, swatches: Object.fromEntries(FIVE.map((k) => { const f = feats[k]; return [k, { mean_L: +f.mean.toFixed(2), swing_L: +f.swing.toFixed(2), highlight_L: +f.peak.toFixed(2), highlight_share: +f.highlight_share.toFixed(3), rim_L: +f.rim.toFixed(2), texture_L: +f.texture.toFixed(3), curve: f.blocks.map(mean).map((v) => +v.toFixed(2)) }]; })),
    pairs: pairs.map((p) => ({ a: p.a, b: p.b, rms_L: +p.profile.toFixed(2), p90_L: +p.p90.toFixed(2), texture_L: +p.texture.toFixed(3), d: +p.d.toFixed(2) })) };
  console.log(`\nequal albedo ${level} (${albedo}):  mean L*  swing  highlight L*  share   rim  texture`);
  for (const k of FIVE) { const f = feats[k]; console.log(`  ${k.padEnd(8)} ${f.mean.toFixed(1).padStart(7)} ${f.swing.toFixed(1).padStart(6)} ${f.peak.toFixed(1).padStart(10)} ${f.highlight_share.toFixed(2).padStart(7)} ${f.rim.toFixed(1).padStart(6)} ${f.texture.toFixed(2).padStart(7)}`); }
  console.log('  pairs: RMS L*, p90 L*, texture -> d');
  for (const p of pairs) console.log(`    ${(p.a + '-' + p.b).padEnd(16)} ${p.profile.toFixed(2).padStart(6)} ${p.p90.toFixed(2).padStart(6)} ${p.texture.toFixed(2).padStart(6)} -> ${p.d.toFixed(2)}`);
  if (level !== 'black') for (const p of pairs) if (p.d < worst.d) worst = { ...p, level };
}
report.separation.closest_mid_dark = { a: worst.a, b: worst.b, level: worst.level, d: +worst.d.toFixed(2) };
{
  const { mm, radius } = SWATCH.street, feats = Object.fromEntries(FIVE.map((k) => [k, features(sweep(prepare(shipped[k], SEPARATE.albedo.mid), dome(mm, 0, radius)))]));
  const pairs = [];
  for (let i = 0; i < FIVE.length; i++) for (let j = i + 1; j < FIVE.length; j++) { const p = distance(feats[FIVE[i]], feats[FIVE[j]]); pairs.push({ a: FIVE[i], b: FIVE[j], rms_L: +p.profile.toFixed(2), texture_L: +p.texture.toFixed(3), d: +p.d.toFixed(2) }); }
  report.separation.street = { mm, radius, albedo: SEPARATE.albedo.mid, pairs };
  console.log(`\nfor the record, mid albedo at ${mm} mm a pixel on a ${radius * 100} cm round: ` + pairs.map((p) => `${p.a}-${p.b} ${p.d}`).join(', '));
}

}
// 2. black lapels: the silk facing against its wool coat, both as shipped, the facing as flat and as rolled
if (run('lapel')) {
  const coat = sweep(prepare(shipped.wool)), cf = features(coat);
  const apart = (tilt) => {
    const ff = features(sweep(prepare(shipped.lapel), dome(SWATCH.mm, tilt)));
    const d = cf.blocks.flat().map((v, i) => Math.abs(v - ff.blocks.flat()[i]));
    return { facing_mean_L: +ff.mean.toFixed(2), share_apart: +(d.filter((v) => v >= LAPEL.delta).length / d.length).toFixed(3), median_L: +median(d).toFixed(2), p90_L: +[...d].sort((x, y) => x - y)[Math.floor(d.length * 0.9)].toFixed(2) };
  };
  const g = coat.frames.flatMap((f) => f.filter((_, i) => coat.mask[i]).map((c) => c[1])).sort((a, b) => a - b);
  report.lapel = { coat: shipped.wool.name, facing: shipped.lapel.name, facing_roughness: +prepare(shipped.lapel).roughness.toFixed(3), tilt: FACING.tilt, coat_mean_L: +cf.mean.toFixed(2),
    flat: apart(0), rolled: apart(FACING.tilt), coat_code_span: g[Math.floor(g.length * 0.98)] - g[Math.floor(g.length * 0.02)], coat_texture_L: +cf.texture.toFixed(3) };
  const r = report.lapel;
  console.log(`\nblack lapel: coat L* ${r.coat_mean_L}; silk facing (rough ${r.facing_roughness}) flat L* ${r.flat.facing_mean_L}, apart by >= ${LAPEL.delta} on ${(r.flat.share_apart * 100).toFixed(0)}% (p90 ${r.flat.p90_L}); rolled ${r.tilt}: L* ${r.rolled.facing_mean_L}, ${(r.rolled.share_apart * 100).toFixed(0)}% (p90 ${r.rolled.p90_L}); coat spans ${r.coat_code_span} codes (2-98%), texture ${r.coat_texture_L} L*`);
}

// 3. brass
function brassReading(m, runtime) {
  const sw = sweep(prepare(m, null, { runtime }));
  const px = [];
  sw.frames.forEach((f) => f.forEach((c, i) => { if (sw.mask[i]) { const l = lab(c); px.push([l[0], Math.hypot(l[1], l[2])]); } }));
  px.sort((a, b) => a[0] - b[0]);
  // the reflection: the brightest twentieth of what is seen, short of the tone curve's white
  const lit = px.filter((p) => p[0] < 95).slice(-Math.ceil(px.length / 20));
  const body = px[px.length >> 1], top = px[Math.floor(px.length * 0.99)];
  const bodyC = mean(px.filter((p) => Math.abs(p[0] - body[0]) < 3).map((p) => p[1]));
  const litC = mean(lit.map((p) => p[1]));
  return { metalness: prepare(m, null, { runtime }).metalness, reflection_L: +mean(lit.map((p) => p[0])).toFixed(1), reflection_chroma: +litC.toFixed(1),
    body_L: +body[0].toFixed(1), body_chroma: +bodyC.toFixed(1), top_L: +top[0].toFixed(1),
    chroma_ratio: +(litC / Math.max(bodyC, 1e-6)).toFixed(2), body_over_peak: +(body[0] / top[0]).toFixed(2) };
}
const brassMetal = (b) => b.chroma_ratio >= BRASS.chroma && b.body_over_peak <= BRASS.body;
if (run('brass')) {
report.brass = { exported: brassReading(shipped.brass, false), runtime: brassReading(shipped.brass, true) };
for (const [k, b] of Object.entries(report.brass)) console.log(`${k === 'exported' ? '\nbrass' : '     '} (${shipped.brass.name}, ${k}) metalness ${b.metalness}: reflection C* ${b.reflection_chroma} at L* ${b.reflection_L} against body C* ${b.body_chroma} (x${b.chroma_ratio}), body/top L* ${b.body_over_peak} -> ${brassMetal(b) ? 'metal' : 'NOT metal'}`);
}

// 4. slow pan
function plane(mm, shift, zone) {
  const px = mm / 1000, W = 32, H = 16, tilt = 25 * Math.PI / 180;
  const N = [Math.sin(tilt), 0, Math.cos(tilt)];
  const geom = (ix, iy, ox, oy) => {
    const sx = (ix + ox - W / 2) * px, sy = (iy + oy - H / 2) * px;
    // a coat's front, turned 25 degrees, 1.5 m off; it moves `shift` pixels right
    const u = (sx - shift * px) / Math.cos(tilt);
    // Also pan across the two new creases, where the original patch
    // high on the coat cannot exercise the workwear relief.
    const p = zone === 'sleeve' ? [.48 + u, .58 + sy, .039]
      : zone === 'knee' ? [.12 + u, -.38 + sy, .04] : [u, 1.2 + sy, 0];
    return { P: [sx, sy, -SWATCH.distance - u * Math.sin(tilt)], N, p, n: N };
  };
  return { W, H, geom };
}
let flickerWorst = { rms: 0, p99: 0 };
if (run('flicker')) {
report.flicker = {};
const PAN = 10, Lpan = sunDir(-35);
const Ydisp = (rgb) => { const d = display(rgb).map(decode); return 0.2126 * d[0] + 0.7152 * d[1] + 0.0722 * d[2]; };
const patches = [...FIVE, 'sleeve', 'knee'];
for (const k of patches) {
  const m = prepare(shipped[k === 'knee' ? 'cotton' : k], SEPARATE.albedo.mid);
  report.flicker[k] = {};
  for (const mm of FLICKER.mm) {
    const pt = [], ref = [];
    for (let f = 0; f < PAN; f++) {
      const fx = plane(mm, f * FLICKER.step_px, k);
      pt.push(surface(m, fx.W, fx.H, fx.geom, 1).map((s) => lstar(Ydisp(light(s[0], Lpan)))));
      // the reference pixel: the mean displayed luminance of its 3x3 samples
      ref.push(surface(m, fx.W, fx.H, fx.geom, 3).map((ss) => lstar(mean(ss.map((s) => Ydisp(light(s, Lpan)))))));
    }
    const dd = [];
    for (let f = 1; f < PAN; f++) for (let i = 0; i < pt[f].length; i++) dd.push(Math.abs((pt[f][i] - pt[f - 1][i]) - (ref[f][i] - ref[f - 1][i])));
    dd.sort((a, b) => a - b);
    const rms = Math.sqrt(mean(dd.map((x) => x * x))), p99 = dd[Math.floor(dd.length * 0.99)];
    report.flicker[k][mm] = { alias_rms_L: +rms.toFixed(3), alias_p99_L: +p99.toFixed(3) };
    flickerWorst = { rms: Math.max(flickerWorst.rms, rms), p99: Math.max(flickerWorst.p99, p99) };
  }
}
console.log(`\nslow pan (${FLICKER.step_px} px a frame, ${PAN} frames), aliasing change RMS/p99 L* by mm a pixel:`);
console.log('  ' + 'swatch'.padEnd(9) + FLICKER.mm.map((mm) => `${mm}mm`.padStart(12)).join(''));
for (const k of patches) console.log('  ' + k.padEnd(9) + FLICKER.mm.map((mm) => `${report.flicker[k][mm].alias_rms_L.toFixed(2)}/${report.flicker[k][mm].alias_p99_L.toFixed(2)}`.padStart(12)).join(''));
}

if (jsonOut) { await fs.writeFile(jsonOut, JSON.stringify(report, null, 1)); console.log(`\nwrote ${jsonOut}`); }

// ---------------------------------------------------------------------------------------------
if (run('separation')) assert(worst.d >= SEPARATE.min, `every pair of the five apart by >= ${SEPARATE.min} L* at mid and dark albedo (closest ${worst.a}-${worst.b} ${worst.level} ${worst.d.toFixed(2)})`);
if (run('lapel')) assert(report.lapel.rolled.share_apart >= LAPEL.share, `a black silk lapel told from its wool coat on >= ${LAPEL.share * 100}% of the sweep (${report.lapel.rolled.share_apart})`);
if (run('lapel')) assert(report.lapel.coat_code_span >= LAPEL.codes, `a black coat keeps >= ${LAPEL.codes} codes of detail (${report.lapel.coat_code_span})`);
if (run('brass')) assert(!brassMetal(report.brass.exported), 'the exported brass is not metal (else metalFor is no longer needed)');
if (run('brass')) assert(brassMetal(report.brass.runtime), `brass reads as metal at runtime (${JSON.stringify(report.brass.runtime)})`);
if (run('flicker')) assert(flickerWorst.rms <= FLICKER.rms && flickerWorst.p99 <= FLICKER.p99, `slow-pan aliasing under ${FLICKER.rms}/${FLICKER.p99} L* (worst ${flickerWorst.rms.toFixed(2)}/${flickerWorst.p99.toFixed(2)})`);
console.log('\ntest_fabric_swatches: ok');
