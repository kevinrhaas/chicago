// T-4115: the rooms' surfaces drawn from the materials library (interiors/materials/library.json,
// written to assets/textures/interiors_cc0/ by tools/interior_materials.py).
//
// Every material class the page draws (assemble.mjs MATERIAL_CLASSES) reads its base colour, normal
// and roughness from one layer of the library's three array textures, by the class's own UVs, which
// assemble.mjs writes in metres: a layer repeats every `tile_m` (the manifest's). `textile` (a
// window's blind and curtains) is drawn as linen, the manifest's `classes` says so.
//
// THE TEXTURES. The KTX2 arrays (interiors_{basecolor,normal,roughness}_array.ktx2) through the
// page's one KTX2 loader (renderers/web/js/ktx2.js loadCompressed), which drops the top mip on the
// `light` texture tier, as it does the exterior's sheets. Where that path cannot serve (no loader,
// ?ktx2=0, no block format, a file that did not arrive), the image fallback: the library's own
// masters (JPEG), decoded and packed into RGBA8 array textures at half the arrays' size, and a
// quarter on the light tier, so the fallback stays inside T-4056's kit allowance as the compressed
// path does (`textureBytes`). Where neither serves, the page keeps its flat finishes.
//
// THE SHADER. A MeshStandardMaterial patched (onBeforeCompile) to sample the class's layer: the base
// colour multiplies the diffuse colour (the material's colour is white, so the library's calibrated
// albedo is what is drawn), the roughness the roughness (1), and the normal perturbs the normal in a
// tangent frame from the screen derivatives (three's getTangentFrame, the batches carry no
// tangents). lit.mjs chains this patch before its own (`material.interiorSurface`), so the rooms'
// light, read with the perturbed normal, and the reflection probe's ray follow the surface's relief.
//
// THE GLASS (`GLASS`). Period window glass from inside: a slight green tint in what it lets through
// (the library glass layer's mean colour, its brightest channel taken as 1), a waviness (the glass
// layer's normal map) that moves the room's reflection in it, and the room's box-projected
// reflection probe (lit.mjs) seen in it undimmed by the glass's coverage: the pane is drawn over the
// street with the street's share (1 - opacity) tinted (a constant blend colour) and the room's
// diffuse light on its film at `opacity`, as before (light.mjs GLASS_OPACITY, the window guard).
// The street seen through it is not refracted: there is no refraction pass.
//
// THE BOARDS (`BOARDS`). The pine scan is thirteen boards across two metres, each running the whole
// tile, so a floor laid from it repeated the same thirteen boards, knot for knot, every two metres
// each way. The shader now deals every board of a floor or a wall its own: it counts the boards
// across the grain, and for each takes one of the scan's thirteen at its own start along the
// grain, so no patch of floor is the patch beside it. The joints stay where they were. The colour,
// the relief and the roughness move together, and are read with the unshuffled UVs' gradients
// (textureGrad), so no seam of coarse texels runs along a joint.
//
// THE BOARDS' LENGTHS (`LENGTHS`). A dealt board still ran the whole floor, and the scan came
// round on it every two metres: the same knot at every other stride down a hall. A floor's boards
// (a face of a room that looks up; never a wall's, a ceiling's or a placed piece's) are now cut
// to lengths: a butt joint about every `every` of the scan's tile, each moved up to `jitter` of
// it either way, so no length is longer than the scan and none repeats itself; each length is
// dealt its own board of the scan and its own start, and the joint is drawn as a dark line
// `joint_m` to each side. The lengths (1.2 to 2 m at the pine's two-metre tile) are short of a
// period floor's ten to sixteen feet: the scan holds two metres of any board, and a longer
// length would show the same grain twice.
//
// A PLACED PIECE (an instanced draw, furniture-draw.mjs). Every copy of a model carries the same
// UVs, so twelve chairs round a table were twelve copies of one piece of wood. Each instance now
// starts at its own place in the scan (from where it stands), a whole number of boards across the
// grain so a member centred on a board stays on one (models.mjs `board`). A piece of cloth (the
// `textile` class: a rug, a table cover) is scaled to its slot, so its UVs are too: its weave keeps
// its real size on a rug of any size.
//
// three.js is handed in (no bare imports, as batched.mjs and lit.mjs).

/** The program key of a surfaced material: one program for every class (the layer is a uniform). */
export const SURFACE_KEY = 't4115-surface-2';
const GLASS_KEY = 't4115-surface-glass-1';
/** The library's directory under the asset base. */
export const LIBRARY_DIR = 'textures/interiors_cc0/';
/** The page-bound arrays (the manifest's `layers`): base colour, normal, roughness. */
export const FILES = {
  base: 'interiors_basecolor_array.ktx2', normal: 'interiors_normal_array.ktx2', rough: 'interiors_roughness_array.ktx2',
};
/** The library map each array is written from (library.json `maps`). */
export const MAP_OF = { base: 'basecolor', normal: 'normal_gl', rough: 'roughness' };
/** The image fallback's size against the arrays' (each side), at Full; the light tier halves it again. */
export const FALLBACK_SCALE = 0.5;
/** The relief's strength (three's normalScale). */
export const NORMAL_SCALE = 1;
/** Window glass: near-polished, with the waviness of its normal map, its film at the street's GLASS_OPACITY. */
export const GLASS = { roughness: 0.05, normalScale: 1, film_srgb: 0xcfe2dc };

/**
 * The boards of a scan laid in boards: `count` across its tile, the first joint `phase` of a board
 * up from v = 0 (measured on the scan's relief: joints every 78.8 of 1024 rows, the first 35 rows
 * from the top). models.mjs centres a narrow member on a board by the same two numbers.
 */
export const BOARDS = { pine_boards: { count: 13, phase: 0.556 } };
/**
 * A floor's boards cut to lengths, in shares of the scan's tile along the grain: a butt joint every
 * `every`, moved up to `jitter` either way (so a length is `every` less or more twice `jitter`, and
 * never over the tile); the joint's dark line `joint_m` to each side, taking `dark` of the colour.
 */
export const LENGTHS = { every: 0.8, jitter: 0.1, joint_m: 0.0015, dark: 0.55 };
/**
 * The length a point of a board lies in (the shader's rule, for the tests): `along` in tiles from
 * the board's own start, `jitterOf(k)` a joint's draw in 0..1. Answers { piece, from, to }.
 */
export function lengthAt(along, jitterOf) {
  const at = (k) => (k + LENGTHS.jitter * (2 * jitterOf(k) - 1)) * LENGTHS.every;
  const k = Math.floor(along / LENGTHS.every + 0.5), piece = along < at(k) ? k - 1 : k;
  return { piece, from: at(piece), to: at(piece + 1) };
}
/** The classes whose instanced pieces scale their UVs with the piece (cloth laid to a slot's size). */
export const FITTED = new Set(['textile']);

const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const hexLinear = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255].map((v) => srgbToLinear(v / 255));

/** The material a class is drawn in (`classes` maps a class the library has no material of its own for). */
export function materialOf(manifest, cls) {
  return manifest?.classes?.[cls] ?? cls;
}
/** The class's layer in the page-bound arrays, or -1. */
export function layerOf(manifest, cls) {
  return (manifest?.layers ?? []).indexOf(materialOf(manifest, cls));
}
/** The class's tile in metres [u, v]. */
export function tileOf(manifest, cls) {
  return manifest?.materials?.[materialOf(manifest, cls)]?.tile_m ?? [1, 1];
}
/** The class's boards [count across its tile, the first joint's phase], or [0, 0] where its scan is not laid in boards. */
export function boardsOf(manifest, cls) {
  const b = BOARDS[materialOf(manifest, cls)];
  return b ? [b.count, b.phase] : [0, 0];
}
/** The glass's tint (linear RGB, its brightest channel 1): the library glass layer's mean colour. */
export function glassTint(manifest) {
  const rgb = manifest?.materials?.glass?.measured?.mean_linear_rgb;
  if (!rgb) return [1, 1, 1];
  const top = Math.max(...rgb);
  return rgb.map((c) => c / top);
}
/**
 * The glass film's colour (linear): the street's 0xcfe2dc film (light.mjs's glass model) over the
 * glass layer's mean, so the film averages to what the light's model holds.
 */
export function glassFilm(manifest) {
  const film = hexLinear(GLASS.film_srgb);
  const rgb = manifest?.materials?.glass?.measured?.mean_linear_rgb;
  return rgb ? film.map((f, c) => Math.min(1, f / Math.max(rgb[c], 1e-3))) : film;
}

/**
 * What the page-bound arrays hold on the GPU, bytes: `compressed` (the KTX2s, at most a byte a
 * texel, ETC1S and UASTC transcoding to BC7 or ASTC 4x4; BC1 or ETC1 is half that), every level kept
 * (`light` drops the top one); or the image fallback's RGBA8 at FALLBACK_SCALE, mips generated.
 */
export function textureBytes(manifest, { light = false, fallback = false } = {}) {
  let bytes = 0;
  for (const name of Object.values(FILES)) {
    const f = manifest?.files?.[name];
    if (!f) continue;
    let px = f.px * (fallback ? FALLBACK_SCALE : 1) * (light ? 0.5 : 1);
    const per = fallback ? 4 : 1;
    let level = 0;
    for (; px >= 1; px /= 2, level++) bytes += Math.max(px, fallback ? 1 : 4) ** 2 * f.layers * per;
  }
  return Math.round(bytes);
}

const VERT_PARS = /* glsl */ `
varying vec2 vIMUv;
varying float vIMLaid;
#ifdef USE_INSTANCING
uniform vec2 uIMTile;
uniform float uIMFitted;
#endif
`;
// a placed piece: its cloth's UVs at the piece's size, and its own start in the scan
const VERT_UV = /* glsl */ `
	vIMUv = uv;
	// a floor's boards are cut to lengths (LENGTHS): a room's face that looks up, never a placed piece
	vIMLaid = normal.y;
	#ifdef USE_INSTANCING
	vIMLaid = 0.0;
	{
		if ( uIMFitted > 0.5 ) {
			vec3 imSize = vec3( length( instanceMatrix[0].xyz ), length( instanceMatrix[1].xyz ), length( instanceMatrix[2].xyz ) );
			vec3 imFace = abs( normal );
			// laid flat, its plan's two sides; standing, its girth's mean (a turned side's facets must agree) and its height
			vIMUv *= imFace.y >= imFace.x && imFace.y >= imFace.z ? imSize.xz : vec2( 0.5 * ( imSize.x + imSize.z ), imSize.y );
		}
		vec3 imAt = instanceMatrix[3].xyz;
		vec2 imPick = fract( sin( vec2( dot( imAt, vec3( 12.9898, 78.233, 37.719 ) ), dot( imAt, vec3( 39.346, 11.135, 83.155 ) ) ) ) * 43758.5453 );
		vIMUv += vec2( imPick.x, floor( imPick.y * 13.0 ) / 13.0 ) * uIMTile;
	}
	#endif`;
const FRAG_PARS = /* glsl */ `
uniform highp sampler2DArray uIMBase;
uniform highp sampler2DArray uIMNormal;
uniform highp sampler2DArray uIMRough;
uniform float uIMLayer;
uniform vec2 uIMTile;
uniform float uIMNormalScale;
uniform vec2 uIMBoards;
varying vec2 vIMUv;
varying float vIMLaid;
// three's getTangentFrame (normalmap_pars_fragment, 0.185): the batches carry no tangents. The UVs'
// screen gradients are handed in: the unshuffled ones, where the boards are dealt (BOARDS).
mat3 imTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 st0, vec2 st1 ) {
	vec3 q0 = dFdx( eye_pos.xyz );
	vec3 q1 = dFdy( eye_pos.xyz );
	vec3 N = surf_norm;
	vec3 q1perp = cross( q1, N );
	vec3 q0perp = cross( N, q0 );
	vec3 T = q1perp * st0.x + q0perp * st1.x;
	vec3 B = q1perp * st0.y + q0perp * st1.y;
	float det = max( dot( T, T ), dot( B, B ) );
	float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
	return mat3( T * scale, B * scale, N );
}
`;
const FRAG_MAP = /* glsl */ `
vec3 imUvw = vec3( vIMUv / uIMTile, uIMLayer );
vec2 imDx = dFdx( imUvw.xy ), imDy = dFdy( imUvw.xy );
float imJoint = 1.0;
if ( uIMBoards.x > 0.5 ) {
	// every board its own: one of the scan's boards, at its own start along the grain
	float imRow = imUvw.y * uIMBoards.x - uIMBoards.y;
	float imBoard = floor( imRow );
	vec2 imDeal = fract( sin( vec2( imBoard * 12.9898 + 4.1, imBoard * 78.233 + 1.7 ) ) * 43758.5453 );
	float imAlong = imUvw.x + imDeal.x;
	if ( vIMLaid > 0.9 ) {
		// a floor's board cut to lengths (LENGTHS): the nearest butt joint, the length this side of
		// it, and that length's own board of the scan and start
		float imK = floor( imAlong / ${LENGTHS.every.toFixed(3)} + 0.5 );
		float imAt = ( imK + ${LENGTHS.jitter.toFixed(3)} * ( 2.0 * fract( sin( imBoard * 91.3458 + imK * 47.9898 + 2.3 ) * 43758.5453 ) - 1.0 ) ) * ${LENGTHS.every.toFixed(3)};
		float imPiece = imAlong < imAt ? imK - 1.0 : imK;
		imDeal = fract( sin( vec2( imBoard * 12.9898 + imPiece * 63.7264 + 4.1, imBoard * 78.233 + imPiece * 10.873 + 1.7 ) ) * 43758.5453 );
		// the joint's dark line, a pixel's width counted so it neither crawls nor thickens far off
		float imPx = max( ( abs( imDx.x ) + abs( imDy.x ) ) * uIMTile.x, 1e-6 );
		float imOff = abs( imAlong - imAt ) * uIMTile.x;
		imJoint = 1.0 - ${LENGTHS.dark.toFixed(3)} * clamp( ( ${LENGTHS.joint_m.toFixed(4)} - imOff ) / imPx + 0.5, 0.0, 1.0 ) * min( 1.0, ${(2 * LENGTHS.joint_m).toFixed(4)} / imPx );
		imAlong = imUvw.x + imDeal.x;
	}
	imUvw.xy = vec2( imAlong, ( floor( imDeal.y * uIMBoards.x ) + imRow - imBoard + uIMBoards.y ) / uIMBoards.x );
}
diffuseColor.rgb *= textureGrad( uIMBase, imUvw, imDx, imDy ).rgb * imJoint;
`;
const FRAG_ROUGH = /* glsl */ `
roughnessFactor *= textureGrad( uIMRough, imUvw, imDx, imDy ).g;
`;
const FRAG_NORMAL = /* glsl */ `
{
	mat3 imTbn = imTangentFrame( - vViewPosition, normal, imDx, imDy );
	#ifdef DOUBLE_SIDED
		imTbn[0] *= faceDirection;
		imTbn[1] *= faceDirection;
	#endif
	vec3 imN = textureGrad( uIMNormal, imUvw, imDx, imDy ).xyz * 2.0 - 1.0;
	imN.xy *= uIMNormalScale;
	normal = normalize( imTbn * imN );
}
`;
const OUTGOING = 'vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;';

/** The patch applied to a MeshStandardMaterial's shaders (exported for the tests). */
export function patchSurface(shader, uniforms, { glass = false } = {}) {
  Object.assign(shader.uniforms, uniforms);
  const need = (src, chunk, what) => {
    if (!src.includes(chunk)) throw Error(`surfaces.mjs: the standard material's ${what} shader has no ${chunk}`);
  };
  const v = shader.vertexShader, f = shader.fragmentShader;
  need(v, '#include <uv_pars_vertex>', 'vertex');
  need(v, '#include <uv_vertex>', 'vertex');
  for (const c of ['#include <map_fragment>', '#include <roughnessmap_fragment>', '#include <normal_fragment_maps>',
    '#include <clipping_planes_pars_fragment>']) need(f, c, 'fragment');
  if (glass) need(f, OUTGOING, 'fragment');
  shader.vertexShader = v
    .replace('#include <uv_pars_vertex>', `#include <uv_pars_vertex>\n${VERT_PARS}`)
    .replace('#include <uv_vertex>', `#include <uv_vertex>${VERT_UV}`);
  let out = f
    .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${FRAG_PARS}`)
    .replace('#include <map_fragment>', `#include <map_fragment>\n${FRAG_MAP}`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${FRAG_ROUGH}`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${FRAG_NORMAL}`);
  // the glass's reflection is not dimmed by its coverage: the blend weighs the source by its alpha
  if (glass) out = out.replace(OUTGOING, 'vec3 outgoingLight = totalDiffuse + totalSpecular / max( diffuseColor.a, 1e-3 ) + totalEmissiveRadiance;');
  shader.fragmentShader = out;
  return shader;
}

/**
 * The page's surfaces from loaded textures.
 *   THREE, manifest (the library's manifest.json), textures { base, normal, rough } (array textures),
 *   kind ('ktx2' or 'image'), bytes (what they hold on the GPU)
 * Answers { manifest, kind, bytes, has(cls), apply(material, cls), dispose() }.
 */
export function createSurfaces({ THREE, manifest, textures, kind = 'ktx2', bytes = 0 }) {
  const byClass = new Map();
  const uniformsOf = (cls) => {
    if (!byClass.has(cls)) {
      const glass = cls === 'glass';
      byClass.set(cls, {
        uIMBase: { value: textures.base }, uIMNormal: { value: textures.normal }, uIMRough: { value: textures.rough },
        uIMLayer: { value: layerOf(manifest, cls) }, uIMTile: { value: new THREE.Vector2(...tileOf(manifest, cls)) },
        uIMNormalScale: { value: glass ? GLASS.normalScale : NORMAL_SCALE },
        uIMBoards: { value: new THREE.Vector2(...boardsOf(manifest, cls)) },
        uIMFitted: { value: FITTED.has(cls) ? 1 : 0 },
      });
    }
    return byClass.get(cls);
  };
  return {
    manifest, kind, bytes, textures,
    /** Does the library draw this class? */
    has(cls) { return layerOf(manifest, cls) >= 0; },
    /** Put the class's layer on a MeshStandardMaterial; answers it (unchanged where the library lacks the class). */
    apply(material, cls) {
      if (!this.has(cls)) return material;
      const glass = cls === 'glass';
      const u = uniformsOf(cls);
      if (glass) {
        material.color.setRGB(...glassFilm(manifest), THREE.LinearSRGBColorSpace);
        material.roughness = GLASS.roughness;
        // the street through the pane, tinted: dst x (1 - opacity) x tint; the pane's own light at its alpha
        const t = glassTint(manifest), keep = 1 - material.opacity;
        material.blending = THREE.CustomBlending;
        material.blendEquation = THREE.AddEquation;
        material.blendSrc = THREE.SrcAlphaFactor;
        material.blendDst = THREE.ConstantColorFactor;
        material.blendColor = new THREE.Color().setRGB(t[0] * keep, t[1] * keep, t[2] * keep, THREE.LinearSRGBColorSpace);
        material.blendAlpha = 1 - material.opacity;
      } else {
        material.color.setRGB(1, 1, 1, THREE.LinearSRGBColorSpace);
        material.roughness = 1;
      }
      const key = glass ? GLASS_KEY : SURFACE_KEY;
      const patch = (shader) => patchSurface(shader, u, { glass });
      material.interiorSurface = { cls, key, patch, uniforms: u };
      material.onBeforeCompile = patch;
      material.customProgramCacheKey = () => key;
      material.needsUpdate = true;
      return material;
    },
    dispose() { for (const t of Object.values(textures)) t?.dispose?.(); },
  };
}

/**
 * Load the page's surfaces: the KTX2 arrays, else the image fallback, else null (the page keeps its
 * flat finishes; `problems` says why).
 *   THREE, base (URL of the library's directory), loadCompressed and countSheet (ktx2.js's),
 *   light (the light texture tier), fetch (for the manifest and the masters), decode(blob, w, h)
 *   (an image's RGBA8 texels, bottom row first, at w x h; the page's uses createImageBitmap and an
 *   OffscreenCanvas), problems
 */
export async function loadSurfaces({ THREE, base, loadCompressed = null, countSheet = null, light = false,
  fetch: fetchImpl = globalThis.fetch, decode = decodeImage, problems = [] }) {
  const at = (p) => new URL(p, base).href;
  let manifest;
  try {
    const r = await fetchImpl(at('manifest.json'), { cache: 'no-cache' });
    if (!r.ok) throw Error(`${r.status}`);
    manifest = await r.json();
  } catch (error) {
    problems.push(`interior surfaces: no manifest (${error.message})`);
    return null;
  }
  const keys = Object.keys(FILES);
  // the KTX2 arrays, all three or none
  if (loadCompressed) {
    const got = await Promise.all(keys.map((k) => loadCompressed(at(FILES[k]), { srgb: k === 'base' })));
    if (got.every(Boolean)) {
      const textures = Object.fromEntries(keys.map((k, i) => [k, got[i]]));
      for (const t of got) arrayWrap(THREE, t);
      for (const t of got) countSheet?.(t);
      const bytes = got.reduce((s, t) => s + (t.mipmaps ?? []).reduce((a, m) => a + (m.data?.byteLength ?? 0), 0), 0);
      return createSurfaces({ THREE, manifest, textures, kind: 'ktx2', bytes });
    }
    for (const t of got) t?.dispose?.();
  }
  // the image fallback: the masters, packed at FALLBACK_SCALE (and half that on the light tier)
  try {
    const textures = {}, scale = FALLBACK_SCALE * (light ? 0.5 : 1);
    let bytes = 0;
    for (const k of keys) {
      const f = manifest.files[FILES[k]];
      const px = Math.max(4, Math.round(f.px * scale));
      const data = new Uint8Array(px * px * 4 * manifest.layers.length);
      await Promise.all(manifest.layers.map(async (id, i) => {
        const url = masterUrl(base, manifest, id, MAP_OF[k]);
        const r = await fetchImpl(url);
        if (!r.ok) throw Error(`${r.status} ${url}`);
        data.set(await decode(await r.blob(), px, px), i * px * px * 4);
      }));
      const t = new THREE.DataArrayTexture(data, px, px, manifest.layers.length);
      t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
      t.colorSpace = k === 'base' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.generateMipmaps = true;
      arrayWrap(THREE, t);
      t.needsUpdate = true;
      t.userData.interiorFallback = true;
      textures[k] = t;
      bytes += Math.round(data.byteLength * 4 / 3);
    }
    return createSurfaces({ THREE, manifest, textures, kind: 'image', bytes });
  } catch (error) {
    problems.push(`interior surfaces: neither the KTX2 arrays nor the masters (${error.message})`);
    return null;
  }
}

/**
 * A master's address: the manifest names each under assets/ (`maps`, as library.json does); the
 * library's directory is assets/textures/interiors_cc0/, so the assets' root is two up from it.
 */
export function masterUrl(base, manifest, id, map) {
  const rel = manifest?.materials?.[id]?.maps?.[map];
  if (!rel) throw Error(`the manifest names no ${map} master for ${id}`);
  return new URL(`../../${rel}`, base).href;
}

function arrayWrap(THREE, t) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
}

/** The page's decoder: an image's texels at w x h, bottom row first (as the KTX2 layers, and GL's rows). */
export async function decodeImage(blob, w, h) {
  const bmp = await createImageBitmap(blob, { imageOrientation: 'flipY', resizeWidth: w, resizeHeight: h, resizeQuality: 'high' });
  const canvas = new OffscreenCanvas(w, h);
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0);
  bmp.close?.();
  return new Uint8Array(g.getImageData(0, 0, w, h).data.buffer);
}
