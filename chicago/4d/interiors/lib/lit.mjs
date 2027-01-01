// T-4072: a building's rooms lit by their own light on the page (light.mjs bakes it).
//
// three.js is handed in (no bare imports, as batched.mjs). Each prepared building gets its own
// copy of the rooms' materials, patched (onBeforeCompile) so that:
//   - the street's direct lights (the sun, the moon's key) do not reach them: the walls keep the
//     town's light out, and the sun comes in only where its patches fall (below);
//   - the street's sky fill (the environment map) does not reach them either: their diffuse
//     light is read from the building's probe grid instead, in its plan frame, by three's own
//     LightProbeGrid maths (lightprobes_pars_fragment), so the shading is three's and only the
//     source is ours; no LightProbeGrid is put in the scene, which would light every material
//     in the town and recompile them all;
//   - their specular light is read from the room's box-projected reflection probe, blended
//     toward the diffuse light as the finish roughens.
// A material surfaced from the materials library (surfaces.mjs, T-4115) keeps its patch, which runs
// first: the light is read with the relief's normal, so the probe's reflection follows it.
// A4 (finish.mjs, 1871): a face that carries a finish byte (`ipFinish`: clear glass, polished metal,
// painted iron, a silvered plate, a glaze) answers the eye by it: its roughness and metalness, how far
// past the room's mean light the probe's reflection may go, a highlight from the way most of the
// room's light comes (the grid's first-order terms, so it slides as the eye moves and costs no
// lookup), and for glass the room behind it read off the same probe along the bent line of sight
// (no refraction pass). A face without the byte is shaded exactly as before.
// The tone mapper is the street's (renderer.toneMapping, ACES Filmic) and the exposure the
// street's eased by world.js setIndoor; nothing here keeps a tone mapper or a LUT of its own.
//
// THE SUN'S PATCHES (daylight.mjs sunPatches, T-4071) are drawn as their own meshes, one a
// material class and level, lying on the surfaces they fall on: the same patched material with the sun's
// light on the patch added to the grid's (its irradiance times the cosine on the surface, through
// the glass), drawn over the surface (a polygon offset toward the eye) so the patch is the
// surface lit, tone-mapped once, not a second layer added after the tone mapper.

import { FINISH, RESPONSE, MIRROR_RGB, MIRROR_HAZE } from './finish.mjs';
export { FINISH, RESPONSE };

/** The program key of the patched materials: one program a class, whichever building. */
export const LIT_KEY = 't4191-probe-grid-10';
const SUN_KEY = 't4191-probe-grid-sun-10';
/**
 * A4: the highlight's source is not a point: a window or a row of gas flames in their shades fills
 * a good part of the room, and the kit's turned pieces have six or eight sides, so the lobe is never
 * tighter than `source_n` (about 33 degrees to half): a soft sheen on the side of a piece that
 * faces the light, there from most places, not a spark that is there from one. And a glass:
 * `body` of its own colour kept as a body (dust, thickness), the line of sight bent `bend` of the
 * way into it, and `edge` of the light left where the eye looks along its wall. What lies below
 * the horizon behind a glass is what it stands on, a cloth, a marble slab or a scrubbed board,
 * which the probe does not hold (it holds the floor there, and a goblet on a white cloth read as
 * a brown cup, T-4529): the eye is shown a stand of albedo `stand`, lit as the glass is.
 */
export const GLINT = Object.freeze({ source_n: 4, body: 0.12, bend: 0.35, stand: 0.7, edge: 0.55 });
// T-4877. The glass finish covers both dark bottles and clear table glass.
// Use the vertex tint before the plaster or textile stand-in darkens it.
export const GOBLET = Object.freeze({ clearMin: 0.5 });

/**
 * T-4075's dark in a room's corners and along its edges (ipCorner below): within M metres of two
 * of the room box's faces a surface's light is cut by up to K. T-4191 deepens it (it was K 0.38
 * over 0.55 m) so the joins of floor and wall read, and stops it at the room's toe (light.mjs
 * compose `toe`, the light its darkest finish needs to show), so no corner clips to black.
 */
export const CORNER = Object.freeze({ k: 0.55, m: 0.75 });
/**
 * T-4632 (the walkthrough audit, 2026-12-24: "sunlit floors blown out to pure white"): the sun
 * on a floor is some two hundred times the room's own light, and the eye inside is open for the
 * room, so a patch of sun drew pure white: no boards, no carpet. A patch is therefore held to
 * `over` times the light its face has from the room (the sun's own colour kept), so it reads
 * `over` + 1 times its surroundings, a bright patch with its boards in it, in a dim hall and by
 * a parlour's bay alike. Ours, a rendering choice: an eye in a room sees the grain of a sunlit
 * floor, which a sum of the true lights on a screen cannot show.
 */
export const SUN_PATCH = Object.freeze({ over: 3 });
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
/** ipCorner's factor in JS, for the tests: p a point, bmin and bmax its room's box (plan frame). */
export function cornerOf(p, bmin, bmax) {
  const d = [0, 1, 2].map((i) => Math.max(0, Math.min(p[i] - bmin[i], bmax[i] - p[i]))).sort((x, y) => x - y);
  const near = (1 - smooth(0, CORNER.m, d[0])) * (1 - smooth(0, CORNER.m, d[1]));
  return 1 - CORNER.k * near * (0.75 + 0.25 * (1 - smooth(0, CORNER.m, d[2])));
}
/** The occluded irradiance (rgb) as the shader takes it: cut by the corner, never under the toe. */
export function occluded(e, corner, toe) {
  return e.map((v) => Math.max(v * corner, Math.min(v, toe)));
}

const PARS = /* glsl */ `
#undef RE_Direct
#ifdef IP_CELL
flat varying float vIPCell;
#endif
#ifdef IP_FLOORS
uniform vec3 uIPFloorMin[IP_FLOORS];
uniform vec4 uIPFloorMax[IP_FLOORS];
#endif
uniform highp sampler3D uIPGrid;
uniform vec3 uIPMin;
uniform vec3 uIPMax;
uniform vec3 uIPRes;
uniform highp sampler2D uIPRefl;
uniform vec2 uIPReflSize;
uniform float uIPFace;
uniform mat4 uIPWorldToPlan;
uniform vec3 uIPFire;     // T-4097: the fire's light in the room, from every way at once
uniform float uIPChar;    // T-4097: how far the room's surfaces are charred (0..1)
uniform vec3 uIPBalance;  // T-4529: the eye's white balance indoors (light.mjs BALANCE), on all the room lights
#define IP_REFL_MAX 1.5
#ifdef IP_FINISH
flat varying float vIPFinish;
// the way most of a point's light comes, times its strength: the grid's first-order terms (luma)
vec3 ipLight;
#ifdef USE_COLOR
bool ipCrystal;
vec3 ipCloth;
#endif
#endif
#define IP_CORNER_K ${CORNER.k.toFixed(3)}
#define IP_CORNER_M ${CORNER.m.toFixed(3)}
#define IP_SUN_OVER ${SUN_PATCH.over.toFixed(3)}
#ifdef IP_SUN
uniform vec3 uIPSunDir;
uniform vec3 uIPSunE;
#endif
// three's getLightProbeGridIrradiance (0.185), on our grid, in the plan's frame; and the room
// of the receiving surface if known, else the nearest probe's (packed in its spare slot). The probe
// is found from the surface's own normal (ng), not the relief's: a normal map moved the lookup
// across a probe's edge grain by grain and drew the room's edge torn (T-4075).
vec3 ipIrradiance( vec3 p, vec3 n, vec3 ng, out float room ) {
	vec3 rm1 = uIPRes - 1.0;
	vec3 range = uIPMax - uIPMin;
	vec3 q = p + ng * ( range / rm1 ) * 0.5;
	#ifdef IP_FLOORS
	// Room batches know their cell. Shared furniture uses the plan position
	// of the surface instead, so a chair leg and the floor beneath agree.
	for ( int i = 0; i < IP_FLOORS; ++i ) {
		vec4 hi = uIPFloorMax[i];
		#ifdef IP_CELL
		bool here = vIPCell == hi.w;
		#else
		bool here = all( greaterThanEqual( p, uIPFloorMin[i] ) ) && all( lessThanEqual( p.xz, hi.xz ) );
		#endif
		if ( here ) q.y = max( q.y, hi.y );
	}
	#endif
	vec3 uvw = clamp( ( q - uIPMin ) / range, 0.0, 1.0 );
	float pz = uIPRes.z + 2.0;
	#ifdef IP_CELL
	room = vIPCell;
	#else
	ivec3 ni = ivec3( floor( uvw * rm1 + 0.5 ) );
	room = texelFetch( uIPGrid, ivec3( ni.x, ni.y, int( 6.0 * pz ) + ni.z + 1 ), 0 ).w - 1.0;
	#endif
	uvw = uvw * rm1 / uIPRes + 0.5 / uIPRes;
	float atlasDepth = 7.0 * pz;
	float zb = uvw.z * uIPRes.z + 1.0;
	vec4 s0 = texture( uIPGrid, vec3( uvw.xy, zb / atlasDepth ) );
	vec4 s1 = texture( uIPGrid, vec3( uvw.xy, ( zb + pz ) / atlasDepth ) );
	vec4 s2 = texture( uIPGrid, vec3( uvw.xy, ( zb + 2.0 * pz ) / atlasDepth ) );
	vec4 s3 = texture( uIPGrid, vec3( uvw.xy, ( zb + 3.0 * pz ) / atlasDepth ) );
	vec4 s4 = texture( uIPGrid, vec3( uvw.xy, ( zb + 4.0 * pz ) / atlasDepth ) );
	vec4 s5 = texture( uIPGrid, vec3( uvw.xy, ( zb + 5.0 * pz ) / atlasDepth ) );
	vec4 s6 = texture( uIPGrid, vec3( uvw.xy, ( zb + 6.0 * pz ) / atlasDepth ) );
	vec3 c0 = s0.xyz, c1 = vec3( s0.w, s1.xy ), c2 = vec3( s1.zw, s2.x ), c3 = s2.yzw;
	vec3 c4 = s3.xyz, c5 = vec3( s3.w, s4.xy ), c6 = vec3( s4.zw, s5.x ), c7 = s5.yzw, c8 = s6.xyz;
	#ifdef IP_FINISH
	ipLight = vec3( dot( c3, vec3( 0.2126, 0.7152, 0.0722 ) ), dot( c1, vec3( 0.2126, 0.7152, 0.0722 ) ), dot( c2, vec3( 0.2126, 0.7152, 0.0722 ) ) );
	#ifdef USE_COLOR
	// The support below a glass faces up. Evaluate the same harmonics at (0,1,0).
	if ( ipCrystal ) ipCloth = max( c0 * 0.886227 + c1 * 1.023328 - c6 * 0.247708 - c8 * 0.429043, vec3( 0.0 ) ) + uIPFire;
	#endif
	#endif
	float x = n.x, y = n.y, z = n.z;
	vec3 e = c0 * 0.886227 + c1 * 1.023328 * y + c2 * 1.023328 * z + c3 * 1.023328 * x
		+ c4 * 0.858086 * x * y + c5 * 0.858086 * y * z + c6 * ( 0.743125 * z * z - 0.247708 )
		+ c7 * 0.858086 * x * z + c8 * 0.429043 * ( x * x - y * y );
	return max( e, vec3( 0.0 ) );
}
// T-4075: the dark in a room's corners and along its edges, which the probe grid (a probe a metre)
// cannot hold: the two nearest of the room box's faces, each counting within IP_CORNER_M of it, so
// a wall darkens toward the ceiling, the floor and the next wall, and a floor toward its walls.
// T-4191: toe is the room's toe (light.mjs), which the dark never takes the light under.
float ipCorner( vec3 p, float room, out float toe ) {
	toe = 0.0;
	if ( room < -0.5 ) return 1.0;
	float F = uIPFace;
	float row = floor( room + 0.5 ) * F;
	vec4 bmin4 = texelFetch( uIPRefl, ivec2( int( 6.0 * F ), int( row ) ), 0 );
	vec3 bmin = bmin4.xyz;
	toe = bmin4.w;
	vec3 bmax = texelFetch( uIPRefl, ivec2( int( 6.0 * F ) + 1, int( row ) ), 0 ).xyz;
	vec3 d = max( min( p - bmin, bmax - p ), vec3( 0.0 ) );
	float a = min( d.x, min( d.y, d.z ) ), c = max( d.x, max( d.y, d.z ) ), b = d.x + d.y + d.z - a - c;
	float near = ( 1.0 - smoothstep( 0.0, IP_CORNER_M, a ) ) * ( 1.0 - smoothstep( 0.0, IP_CORNER_M, b ) );
	return 1.0 - IP_CORNER_K * near * ( 0.75 + 0.25 * ( 1.0 - smoothstep( 0.0, IP_CORNER_M, c ) ) );
}
// the room's reflection probe: the reflected ray carried to the room's box, read off its face
vec3 ipReflect( vec3 p, vec3 r, float room, vec3 fallback ) {
	if ( room < -0.5 ) return fallback;
	float F = uIPFace;
	float row = floor( room + 0.5 ) * F;
	vec3 bmin = texelFetch( uIPRefl, ivec2( int( 6.0 * F ), int( row ) ), 0 ).xyz;
	vec3 bmax = texelFetch( uIPRefl, ivec2( int( 6.0 * F ) + 1, int( row ) ), 0 ).xyz;
	vec3 rr = sign( r ) * max( abs( r ), vec3( 1e-4 ) );
	vec3 tf = max( ( bmax - p ) / rr, ( bmin - p ) / rr );
	float t = max( 0.0, min( min( tf.x, tf.y ), tf.z ) );
	vec3 h = p + r * t;
	vec3 u = clamp( ( h - bmin ) / max( bmax - bmin, vec3( 1e-3 ) ), 0.0, 1.0 );
	float face;
	vec2 st;
	if ( tf.x <= tf.y && tf.x <= tf.z ) { face = r.x > 0.0 ? 1.0 : 0.0; st = u.zy; }
	else if ( tf.y <= tf.z ) { face = r.y > 0.0 ? 3.0 : 2.0; st = u.xz; }
	else { face = r.z > 0.0 ? 5.0 : 4.0; st = u.xy; }
	vec2 texel = vec2( face * F, row ) + clamp( st * F, vec2( 0.5 ), vec2( F - 0.5 ) );
	return texture( uIPRefl, texel / uIPReflSize ).rgb;
}
`;

const MAPS = /* glsl */ `
{
	vec3 ipW = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
	vec3 ipP = ( uIPWorldToPlan * vec4( ipW, 1.0 ) ).xyz;
	vec3 ipN = normalize( mat3( uIPWorldToPlan ) * ( vec4( geometryNormal, 0.0 ) * viewMatrix ).xyz );
	vec3 ipNg = normalize( mat3( uIPWorldToPlan ) * ( vec4( nonPerturbedNormal, 0.0 ) * viewMatrix ).xyz );
	float ipRoom;
	#if defined( IP_FINISH ) && defined( USE_COLOR )
		ipCrystal = ipFin == ${FINISH.glass} && all( greaterThan( vColor.rgb, vec3( ${GOBLET.clearMin.toFixed(3)} ) ) );
	#endif
	irradiance = ipIrradiance( ipP, ipN, ipNg, ipRoom ) + uIPFire;
	float ipToe;
	float ipC = ipCorner( ipP, ipRoom, ipToe );
	irradiance = max( irradiance * ipC, min( irradiance, vec3( ipToe ) ) );
	material.diffuseColor *= 1.0 - 0.88 * uIPChar;
	#ifdef IP_SUN
		// T-4632: the sun's patch, held to IP_SUN_OVER times the room's light on the face (SUN_PATCH)
		vec3 ipSunIn = uIPSunE * max( dot( ipN, uIPSunDir ), 0.0 );
		const vec3 ipLuma = vec3( 0.2126, 0.7152, 0.0722 );
		irradiance += ipSunIn * min( 1.0, IP_SUN_OVER * dot( irradiance, ipLuma ) / max( dot( ipSunIn, ipLuma ), 1e-6 ) );
	#endif
	#if defined( RE_IndirectSpecular )
		iblIrradiance = irradiance;
		vec3 ipE = ( uIPWorldToPlan * vec4( cameraPosition, 1.0 ) ).xyz;
		vec3 ipV = normalize( ipP - ipE );
		vec3 ipR = reflect( ipV, ipN );
		vec3 ipDiffuse = irradiance * RECIPROCAL_PI;
		// the reflection held to IP_REFL_MAX times the room's mean light: the probe's face holds the
		// street through the glass, stops over the room, and laid a milky sheen on matt boards (T-4075).
		// A4: a finished face (glass, metal, a glaze) may show the window in it, as far as its finish says
		#ifdef IP_FINISH
			float ipCap = ipReflects;
		#else
			float ipCap = IP_REFL_MAX;
		#endif
		vec3 ipSeen = min( ipReflect( ipP, ipR, ipRoom, ipDiffuse ), ipDiffuse * ipCap );
		radiance = mix( ipSeen, ipDiffuse, smoothstep( 0.25, 1.0, material.roughness ) );
		#ifdef IP_FINISH
		// a looking glass is never a view: part of what it shows is the room's own even light (finish.mjs MIRROR_HAZE)
		if ( ipFin == ${FINISH.mirror} ) radiance = mix( radiance, ipDiffuse * ${MIRROR_HAZE.level.toFixed(3)}, ${MIRROR_HAZE.share.toFixed(3)} );
		if ( ipGlint > 0.0 ) {
			// the highlight: the light's directed share (a directional light of irradiance E has
			// first-order terms 0.4886 E) seen in the finish's lobe about the reflected ray
			float ipLm = length( ipLight );
			float ipA = material.roughness * material.roughness;
			float ipNn = 1.0 / ( ipA * ipA / max( 2.0 - 2.0 * ipA * ipA, 1e-3 ) + 1.0 / IP_GLINT_N );
			float ipLobe = ( ipNn + 1.0 ) * 0.159155 * pow( max( dot( ipR, ipLight / max( ipLm, 1e-6 ) ), 0.0 ), ipNn );
			vec3 ipHue = irradiance / max( dot( irradiance, vec3( 0.2126, 0.7152, 0.0722 ) ), 1e-6 );
			radiance += min( ipHue * ( ipLm / 0.4886 ) * ipLobe * ipGlint, ipDiffuse * 4.0 * ipReflects );
		}
		if ( ipThrough > 0.0 ) {
			// glass: what stands behind it, read off the room's probe along the line of sight bent a
			// little into the glass, tinted by the glass; its own body keeps a little of its colour
			float ipNV = clamp( dot( - ipV, ipN ), 0.0, 1.0 );
			vec3 ipT = normalize( ipV + IP_GLASS_BEND * ( refract( ipV, ipN, 0.667 ) - ipV ) );
			vec3 ipBehind = min( ipReflect( ipP, ipT, ipRoom, ipDiffuse ), ipDiffuse * ipCap );
			ipBehind = mix( IP_GLASS_STAND * ipDiffuse, ipBehind, smoothstep( - 0.6, 0.0, ipT.y ) );
			// the glass takes light out by its colour: more where it is dark (a green bottle passes a
			// quarter of what a goblet does) and toward its edge, where the eye looks along its wall
			vec3 ipBody = material.diffuseContribution;
			float ipTop = max( max( ipBody.r, ipBody.g ), max( ipBody.b, 1e-3 ) );
			vec3 ipTint = pow( ipBody / ipTop, vec3( mix( 3.0, 1.0, ipNV ) ) ) * clamp( ipTop * 1.6, 0.25, 1.0 ) * mix( IP_GLASS_EDGE, 1.0, ipNV );
			float ipFres = 0.04 + 0.96 * pow( 1.0 - ipNV, 5.0 );
			#ifdef USE_COLOR
			if ( ipCrystal ) {
				// Looking down, the linen is behind the bowl even where its
				// sloped wall bends the ray toward the floor or the far wall.
				vec3 cloth = max( ipCloth * ipC, min( ipCloth, vec3( ipToe ) ) ) * RECIPROCAL_PI;
				ipBehind = mix( ipBehind, IP_GLASS_STAND * cloth, smoothstep( 0.0, 0.35, -ipV.y ) );
				ipTint = mix( vec3( 0.98, 0.99, 1.0 ), ipTint, 0.08 );
				// The turned bowl straightens toward the lip. Give its nearly
				// vertical edge and the stem a fine reflection of the room.
				// The thicker rolled rim attenuates the linen below it.
				// Keep the reflected streak narrower than that dark edge.
				float lip = 1.0 - smoothstep( 0.04, 0.105, abs( ipN.y ) );
				ipTint *= 1.0 - 0.62 * lip;
				float edge = 1.0 - smoothstep( 0.04, 0.30, ipNV );
				totalEmissiveRadiance += ( 0.78 * lip * lip + 0.42 * edge ) * min( radiance, cloth * 2.0 );
			}
			#endif
			totalEmissiveRadiance += ipThrough * ( 1.0 - ipFres ) * ipTint * ipBehind;
			material.diffuseContribution *= IP_GLASS_BODY;
		}
		#endif
	#endif
}
`;

const f3 = (v) => v.toFixed(3);
const finishCase = (name) => {
  const r = RESPONSE[name];
  return `if ( ipFin == ${FINISH[name]} ) { roughnessFactor = ${r.flat ? f3(r.roughness) : `min( roughnessFactor, ${f3(r.roughness)} )`}; metalnessFactor = ${f3(r.metalness)}; `
    + `ipFlat = ${r.flat}; ipReflects = ${f3(r.reflects)}; ipGlint = ${f3(r.glint)}; ipThrough = ${f3(r.through)}; }`;
};
// after the metalness is read: the face's finish (its byte, or the material's own for a class that is
// one metal throughout), which sets the response the lights chunk then builds its material from
const FINISH_SURFACE = /* glsl */ `
#ifdef IP_FINISH_ALL
	int ipFin = IP_FINISH_ALL;
#else
	int ipFin = int( vIPFinish + 0.5 );
#endif
float ipReflects = IP_REFL_MAX, ipGlint = 0.0, ipThrough = 0.0;
bool ipFlat = false;
${Object.keys(RESPONSE).map(finishCase).join('\n\telse ')}
#ifdef IP_FINISH_SCAN
// a finished face drawn in a stand-in class (brass and glass as tinted linen or plaster) loses the
// stand-in's weave: its colour is the tint over the layer's mean (its smallest mip), its relief none
if ( ipFlat ) {
	vec3 ipMean = textureLod( uIMBase, imUvw, 16.0 ).rgb;
	#ifdef IP_PLASTER_PRINT
		if ( ipFin == ${FINISH.glazed} ) ipMean *= ipPrint;
	#endif
	#ifdef USE_COLOR
		diffuseColor.rgb = diffuse * vColor.rgb * ipMean;
	#else
		diffuseColor.rgb = diffuse * ipMean;
	#endif
}
#endif
if ( ipFin == ${FINISH.mirror} ) diffuseColor.rgb = vec3( ${MIRROR_RGB.map(f3).join(', ')} );
`;
const FINISH_NORMAL = /* glsl */ `
if ( ipFlat ) normal = nonPerturbedNormal;
`;
/**
 * A4: the finishes, patched into a whole standard material's shaders (a stub without the chunks,
 * as the tests hand in, is left: its faces are plain).
 */
function patchFinish(shader) {
  const f = shader.fragmentShader, v = shader.vertexShader;
  const metal = '#include <metalnessmap_fragment>', phys = '#include <lights_physical_fragment>', begin = '#include <begin_vertex>';
  if (!v || !v.includes(begin) || !f.includes(metal) || !f.includes(phys)) return false;
  shader.vertexShader = 'attribute float ipFinish; flat varying float vIPFinish;\n' + v.replace(begin, `${begin}\n vIPFinish = ipFinish;`);
  shader.fragmentShader = `#define IP_FINISH\n#define IP_GLINT_N ${GLINT.source_n.toFixed(1)}\n#define IP_GLASS_BODY ${f3(GLINT.body)}\n#define IP_GLASS_BEND ${f3(GLINT.bend)}\n#define IP_GLASS_STAND ${f3(GLINT.stand)}\n#define IP_GLASS_EDGE ${f3(GLINT.edge)}\n`
    + (f.includes('uIMBase') && f.includes('imUvw') ? '#define IP_FINISH_SCAN\n' : '')
    + f.replace(metal, `${metal}\n${FINISH_SURFACE}`).replace(phys, `${FINISH_NORMAL}\n${phys}`);
  return true;
}

/** The patch applied to a MeshStandardMaterial's shader (exported for the tests). */
export function patchShader(shader, uniforms, { sun = false, room = false } = {}) {
  Object.assign(shader.uniforms, uniforms);
  const pars = '#include <lights_physical_pars_fragment>';
  const maps = '#include <lights_fragment_maps>';
  if (!shader.fragmentShader.includes(pars) || !shader.fragmentShader.includes(maps)) {
    throw Error('lit.mjs: the standard material\'s fragment shader has no lights chunks to patch');
  }
  patchFinish(shader);   // first: it reads the chunks the surface's patch left, and defines IP_FINISH for what follows
  shader.fragmentShader = (sun ? '#define IP_SUN\n' : '') + shader.fragmentShader
    .replace(pars, `${pars}\n${PARS}`)
    .replace(maps, MAPS)
    .replace('#include <opaque_fragment>', 'outgoingLight *= uIPBalance;\n#include <opaque_fragment>');
  if (room) {
    // T-4088: a hotel probe can stand over three metres from the next.
    // Using its room to choose the dark corners switches boxes in the
    // middle of a floor or ceiling. The diffuse grid remains continuous.
    shader.vertexShader = 'attribute float ipCell; flat varying float vIPCell;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vIPCell = ipCell;');
    shader.fragmentShader = '#define IP_CELL\n' + shader.fragmentShader;
  }
  return shader;
}

/** The sun shafts' brightness: what the air of a shaft's side adds to a black picture at its
 * brightest, a linear value before the display's encoding (0.03 is about 0.19 of white on the
 * screen). The shafts are not tone mapped: the eye's exposure inside opens by stops for a dim
 * room, and air scaled by it burned out. Summed plainly, 0.05 stacked a row of windows to white
 * and 0.02 still milked a pale wall seen through three shafts (SHAFT_SCREEN). */
export const SHAFT_OUT = 0.03;
/** How far a shaft's light is screened and not summed: a side adds its light times
 * (1 - SHAFT_SCREEN x the picture behind it), so lit air shows in full against a dark dado or a
 * shadowed nave, at about a third over sunlit plaster (a soft band, where the sum clipped to
 * white), and a window's own view of the street is not lost behind its beam. */
export const SHAFT_SCREEN = 0.75;

/** The sun shafts' material: unlit, both sides, its colour the air's own (stageShaft). A side
 * fades in from the glass and out where the light lands, to nothing at its two long edges and
 * where it is seen edge on, so a shaft reads as soft air and never as a box; it thins at the eye
 * (no veil over the room from inside a shaft) and far off (a long row's shafts do not pile up).
 * It is laid on part screened (SHAFT_SCREEN): the blend keeps the picture behind less the side's
 * alpha, which the shader sets from the side's own light. Summed, a row of windows' sides
 * stacked over a pale wall to a milk that hid the windows themselves (the Chamber's stair hall,
 * 2026-12-24). */
export function shaftMaterial(THREE) {
  const m = new THREE.MeshBasicMaterial({ color: 0x000000, name: 'interior_sun_shaft', transparent: true,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
  // Both sides in ONE draw. Left to three, a see-through two-sided material is drawn twice (its
  // back faces, then its front), and the page counted a shaft once: a phone's stair hall drew 63
  // of its 60 draws inside (the interior-memory gate, 2026-12-25). A side's light is the same seen
  // from either face (ipFace is |n.v|) and is laid on screened, so the order of the two is not seen.
  m.forceSinglePass = true;
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute vec3 ipShaft;\nvarying vec3 vIPShaft;\nvarying vec3 vIPN;\nvarying vec3 vIPEye;\nvoid main() {')
      .replace('#include <project_vertex>', '#include <project_vertex>\n\tvIPShaft = ipShaft;\n\tvIPN = normalize( normalMatrix * normal );\n\tvIPEye = -mvPosition.xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'varying vec3 vIPShaft;\nvarying vec3 vIPN;\nvarying vec3 vIPEye;\nvoid main() {')
      .replace('#include <opaque_fragment>', `float ipFace = abs( dot( normalize( vIPN ), normalize( vIPEye ) ) );
\tfloat ipEnds = smoothstep( 0.0, 0.3, vIPShaft.x ) * ( 1.0 - smoothstep( 0.55, 1.0, vIPShaft.x ) );
\tfloat ipSide = sin( 3.14159265 * clamp( vIPShaft.y, 0.0, 1.0 ) );
\tfloat ipFar = length( vIPEye );
\tfloat ipReach = smoothstep( 0.6, 3.0, ipFar ) * mix( 1.0, 0.4, smoothstep( 8.0, 24.0, ipFar ) );
\toutgoingLight *= ipFace * ipEnds * ipSide * vIPShaft.z * ipReach;
\t#include <opaque_fragment>`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
\tgl_FragColor.a = ${SHAFT_SCREEN.toFixed(3)} * dot( gl_FragColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );`);
  };
  m.customProgramCacheKey = () => 'interior-sun-shaft-7';
  return m;
}

/**
 * A building's light on the page.
 *   THREE, group (the building's group: its local frame is the plan's), batches (batched.mjs's)
 * Answers { apply(value, layout), setSun(buffers, keyPlan, keyRgb) (or stageSun() a buffer at a
 * time, then commitSun(); stageShaft() the sun's shafts with them), showSun(visible), uniforms, lit, bytes, dispose() }.
 * apply() takes light.mjs relighting()'s value: the first call puts the patched materials on the
 * batches; later ones only re-upload the two textures.
 */
export function createEntryLight({ THREE, group, batches, glassT = 0.85 }) {
  const uniforms = {
    uIPGrid: { value: null }, uIPMin: { value: new THREE.Vector3() }, uIPMax: { value: new THREE.Vector3() },
    uIPRes: { value: new THREE.Vector3(2, 2, 2) },
    uIPRefl: { value: null }, uIPReflSize: { value: new THREE.Vector2(1, 1) }, uIPFace: { value: 4 },
    uIPWorldToPlan: { value: new THREE.Matrix4() },
    uIPFire: { value: new THREE.Vector3() }, uIPChar: { value: 0 },   // T-4097
    uIPBalance: { value: new THREE.Vector3(1, 1, 1) },                 // T-4529
  };
  const own = new Map();          // batch -> { street (its material before), lit }
  const sunMeshes = [], staged = [];
  const shaftParts = [];          // the hour's shafts as staged, a level each, until commitSun() makes them one mesh
  let shaftMat = null, shaftRgb = null;
  /** Whether a sun mesh is drawn for `levels` (all of them without), and a shaft mesh's run of its index for them. */
  function sunOn(m, levels) {
    const s = m.userData.interiorSun;
    if (!s.runs) return !levels || levels.has(s.level);
    let a = Infinity, b = -Infinity;
    for (const r of s.runs) if (!levels || levels.has(r.level)) { a = Math.min(a, r.start); b = Math.max(b, r.start + r.count); }
    if (!(b > a)) return false;
    m.geometry.setDrawRange(a, b - a);
    return true;
  }
  /**
   * The staged shafts as ONE mesh, their levels in order along its index (`runs`: { level, start,
   * count }), so every level's shafts are a single draw and showSun() draws the run from the lowest
   * level in view to the highest. A mesh a level was a draw a level, three in a stair hall that
   * sees three floors, of a phone's 60 inside.
   */
  function shaftMesh() {
    if (!shaftParts.length) return null;
    const parts = shaftParts.splice(0).sort((p, q) => p.level - q.level);
    let nv = 0, ni = 0;
    for (const g of parts) { nv += g.position.length / 3; ni += g.index.length; }
    const position = new Float32Array(nv * 3), normal = new Float32Array(nv * 3), both = new Float32Array(nv * 3);
    const index = new Uint32Array(ni), runs = [];
    let v = 0, at = 0;
    for (const g of parts) {
      const n = g.position.length / 3;
      position.set(g.position, v * 3);
      normal.set(g.normal, v * 3);
      for (let i = 0; i < n; i++) { const o = (v + i) * 3; both[o] = g.along[i]; both[o + 1] = g.across[i]; both[o + 2] = g.gain?.[i] ?? 1; }
      for (let i = 0; i < g.index.length; i++) index[at + i] = g.index[i] + v;
      runs.push({ level: g.level, start: at, count: g.index.length });
      v += n; at += g.index.length;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    geo.setAttribute('ipShaft', new THREE.BufferAttribute(both, 3));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    const m = shaftMat.clone();
    m.onBeforeCompile = shaftMat.onBeforeCompile;
    m.customProgramCacheKey = shaftMat.customProgramCacheKey;
    m.color.setRGB(shaftRgb[0], shaftRgb[1], shaftRgb[2]);
    const mesh = new THREE.Mesh(geo, m);
    mesh.name = 'interior_shaft';
    mesh.userData.interiorSun = { cls: 'shaft', runs };
    mesh.renderOrder = 10;
    mesh.castShadow = false; mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    mesh.visible = false;
    group.add(mesh);
    return mesh;
  }
  let grid = null, refl = null, lit = false, sunShown = true, sunLevels = null;

  let hotel, cellBytes = 0;
  const roomBuffer = count => hotel.roomIndex.size <= 256 ? new Uint8Array(count) : new Uint16Array(count);
  function litMaterial(base, { sun = false, patterned = false, room = false }) {
    const m = base.clone();
    m.name = `${base.name}_lit${sun ? '_sun' : ''}`;
    const u = sun ? { ...uniforms, uIPSunDir: { value: new THREE.Vector3(0, 1, 0) }, uIPSunE: { value: new THREE.Vector3() } } : uniforms;
    m.userData.ipUniforms = u;
    if (hotel?.floors?.length) m.defines = { ...m.defines, IP_FLOORS: hotel.floors.length };
    // A4: a class that is one metal throughout (a hotel's brass gas fittings) says so on the material
    if (base.userData?.ipFinish) m.defines = { ...(m.defines ?? {}), IP_FINISH_ALL: base.userData.ipFinish | 0 };
    // T-4115: a surfaced material (surfaces.mjs: the library's layer) keeps its patch, first;
    // clone() copies neither it nor the program key
    // A plain sun patch can share a class with a patterned floor on another level.
    // Keep the building's repeat shader only when its layer attribute is present.
    const surface = (sun && !patterned && base.interiorSurface && 'scan' in base.interiorSurface
      ? base.interiorSurface.scan : base.interiorSurface) ?? null;
    if (surface) m.interiorSurface = surface;
    m.onBeforeCompile = (shader) => { surface?.patch(shader); patchShader(shader, u, { sun, room }); };
    m.customProgramCacheKey = () => (sun ? SUN_KEY : LIT_KEY) + (room ? '+cell' : '') + (surface ? `+${surface.key}` : '');
    if (sun) {
      m.vertexColors = false;   // T-4086: sun patches have no vertex tints, even over a tinted batch.
      m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -4;
      m.depthWrite = false;
    }
    return m;
  }

  function upload(value) {
    const g = value.grid, r = value.refl;
    if (!grid || grid.image.width !== g.width || grid.image.height !== g.height || grid.image.depth !== g.depth) {
      grid?.dispose();
      grid = new THREE.Data3DTexture(g.data, g.width, g.height, g.depth);
      grid.format = THREE.RGBAFormat; grid.type = THREE.HalfFloatType;
      grid.minFilter = grid.magFilter = THREE.LinearFilter;
      grid.wrapS = grid.wrapT = grid.wrapR = THREE.ClampToEdgeWrapping;
      grid.generateMipmaps = false; grid.unpackAlignment = 1;
    } else grid.image.data = g.data;
    grid.needsUpdate = true;
    if (!refl || refl.image.width !== r.width || refl.image.height !== r.height) {
      refl?.dispose();
      refl = new THREE.DataTexture(r.data, r.width, r.height, THREE.RGBAFormat, THREE.HalfFloatType);
      refl.minFilter = refl.magFilter = THREE.LinearFilter;
      refl.generateMipmaps = false; refl.unpackAlignment = 1;
    } else refl.image.data = r.data;
    refl.needsUpdate = true;
    uniforms.uIPGrid.value = grid;
    uniforms.uIPRefl.value = refl;
    uniforms.uIPReflSize.value.set(r.width, r.height);
    uniforms.uIPFace.value = r.faceTexels;
  }

  return {
    uniforms,
    get lit() { return lit; },
    // Each body owns its copies. A dress can also be worn on the street or in another
    // building, and all three need different light even when they share a shader program.
    lightFigure(root, owned) {
      const copies = new Map();
      function roomMaterial(base) {
        if (!base?.isMeshStandardMaterial) return base;
        if (copies.has(base)) return copies.get(base);
        const m = base.clone();
        const prior = base.onBeforeCompile, key = base.customProgramCacheKey();
        m.onBeforeCompile = function (shader, renderer) {
          // Keep the face, hair and weave hooks. Skin and hair redefine RE_Direct
          // after the physical chunk, so turn it off just before the light loop.
          prior.call(this, shader, renderer);
          patchShader(shader, uniforms);
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <lights_fragment_begin>', '#undef RE_Direct\n#include <lights_fragment_begin>');
          // The skin shader gives the soft edge of a face a constant outdoor fill.
          // Indoors that edge sees the same irradiance as the rest of the face.
          if (shader.uniforms.chiSkinSheen) shader.fragmentShader = shader.fragmentShader.replace(
            'chiSkinSheen.y * chiRim * 3.0', 'chiSkinSheen.y * chiRim * irradiance');
          // Scale the cloth's sheen by the room's diffuse brightness as well.
          if (shader.uniforms.chiFabricWear) shader.fragmentShader = shader.fragmentShader.replace(
            /float chiShe = [^;]+;/, '$&\n    chiShe *= dot( irradiance, vec3( 0.2126, 0.7152, 0.0722 ) ) * RECIPROCAL_PI;');
          // Some shared materials have already been worn under street lamps.
          if (shader.uniforms.uFigK) shader.uniforms.uFigK = { value: 0 };
        };
        m.customProgramCacheKey = () => key + '|' + LIT_KEY + '|figure';
        copies.set(base, m);
        owned.push(m);
        return m;
      }
      root.traverse((o) => {
        if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(roomMaterial) : roomMaterial(o.material);
      });
    },
    /** What the two textures and room attributes hold on the GPU (bytes). */
    get bytes() {
      let bytes = (grid?.image.data.byteLength ?? 0) + (refl?.image.data.byteLength ?? 0) + cellBytes;
      for (const m of [...sunMeshes, ...staged]) bytes += m.geometry.attributes.ipCell?.array.byteLength ?? 0;
      return bytes;
    },
    apply(value, layout) {
      const work = this.applying(value, layout);
      while (!work.next().done) { /* synchronous callers */ }
    },
    * applying(value, layout) {
      if (!lit) {
        hotel = layout.hotel;
        if (hotel?.floors?.length) {
          uniforms.uIPFloorMin = { value: hotel.floors.map(f => new THREE.Vector3(...f.min)) };
          uniforms.uIPFloorMax = { value: hotel.floors.map(f => new THREE.Vector4(...f.max, f.room)) };
        }
        // Prepare clones in small batches. Keep the street materials
        // visible until the complete set and the textures are ready.
        let count = 0;
        for (const b of batches) {
          if (!b.material?.isMeshStandardMaterial) continue;
          // A coalesced draw can span rooms. Store the cell per vertex,
          // never by draw id. Furniture and moving objects keep the grid.
          const parts = hotel && b.isBatchedMesh && b.userData.interior?.levels;
          const room = !!parts && parts.every(p => p.room >= 0 && p.room < hotel.roomIndex.size);
          if (room) {
            const cell = roomBuffer(b.geometry.attributes.position.count);
            for (const p of parts) {
              const { vertexStart, vertexCount } = b.getGeometryRangeAt(b.getGeometryIdAt(p.instance));
              cell.fill(p.room, vertexStart, vertexStart + vertexCount);
            }
            cellBytes += cell.byteLength;
            b.geometry.setAttribute('ipCell', new THREE.BufferAttribute(cell, 1));
          }
          own.set(b, { street: b.material, lit: litMaterial(b.material, { room }) });
          if (++count % 4 === 0) yield;
        }
        yield;
      }
      uniforms.uIPMin.value.fromArray(layout.min);
      uniforms.uIPMax.value.fromArray(layout.max);
      uniforms.uIPRes.value.fromArray(layout.res);
      group.updateWorldMatrix(true, false);
      uniforms.uIPWorldToPlan.value.copy(group.matrixWorld).invert();
      upload(value);
      if (!lit) {
        for (const [b, pair] of own) b.material = pair.lit;
        lit = true;
      }
    },
    /**
     * The sun's patches for the hour, as daylight.mjs patchBuffers gives them (one { cls, level,
     * position, normal, uv, index } a class and level, in the plan frame), lit by the key light:
     * keyPlan the way toward it in the plan frame, keyRgb its irradiance square to it (world.js
     * interiorDaylight's key). [] takes them away.
     */
    setSun(buffers, keyPlan, keyRgb) {
      for (const g of buffers ?? []) this.stageSun(g, keyPlan, keyRgb);
      return this.commitSun();
    },
    /** One class and level of the next hour's patches, built hidden (a page builds one a frame). */
    stageSun(g, keyPlan, keyRgb) {
      if (!lit) return null;
      const b = batches.find((x) => x.userData?.interior?.material === g.cls);
      const base = b ? own.get(b)?.street : null;
      if (!base) return null;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(g.position, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(g.normal, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2));
      geo.setIndex(new THREE.BufferAttribute(g.index, 1));
      if (g.pattern) geo.setAttribute('pattern', new THREE.BufferAttribute(g.pattern, 1));
      const room = !!hotel && !!g.ranges?.length && g.ranges.every(r => hotel.roomIndex.has(r.room));
      if (room) {
        const cell = roomBuffer(g.position.length / 3);
        g.ranges.forEach((r, i) => cell.fill(hotel.roomIndex.get(r.room), r.start, g.ranges[i + 1]?.start));
        geo.setAttribute('ipCell', new THREE.BufferAttribute(cell, 1));
      }
      const m = litMaterial(base, { sun: true, patterned: !!g.pattern, room });
      m.userData.ipUniforms.uIPSunDir.value.fromArray(keyPlan).normalize();
      m.userData.ipUniforms.uIPSunE.value.fromArray(keyRgb.map((v) => v * glassT * (1 - (hotel?.scatter ?? 0))));
      const mesh = new THREE.Mesh(geo, m);
      mesh.name = `interior_sun:${g.cls}:${g.level}`;
      mesh.userData.interiorSun = { cls: g.cls, level: g.level };
      mesh.renderOrder = b.renderOrder;
      mesh.castShadow = false; mesh.receiveShadow = false;
      mesh.visible = false;
      group.add(mesh);
      staged.push(mesh);
      return mesh;
    },
    /**
     * One level of the hour's sun shafts (daylight.mjs sunShafts), staged with the patches and
     * shown with them: faint air lit by the key light (keyRgb, square to it) through the glass,
     * added over the room, fading in from the glass and out where it lands, and thinning where a
     * side is seen edge on, so the prism reads as a soft beam rather than a box. Every level
     * staged for an hour shares its key, and commitSun() makes them one mesh (shaftMesh).
     */
    stageShaft(g, keyRgb, sunK = 1) {
      if (!lit || !g?.index?.length) return null;
      shaftMat ??= shaftMaterial(THREE);
      // the key light's hue at the shafts' own brightness, less what the glass and a hotel's blinds keep
      const top = Math.max(keyRgb[0], keyRgb[1], keyRgb[2], 1e-6);
      const k = SHAFT_OUT * Math.max(0, Math.min(1, sunK)) * glassT * (1 - (hotel?.scatter ?? 0)) / top;
      shaftRgb = [keyRgb[0] * k, keyRgb[1] * k, keyRgb[2] * k];
      shaftParts.push(g);
      return g;
    },
    /** The staged patches take the place of the last hour's, all at once. Answers how many. */
    commitSun() {
      for (const m of sunMeshes) { group.remove(m); m.geometry.dispose(); m.material.dispose(); }
      sunMeshes.length = 0;
      const shafts = shaftMesh();
      if (shafts) staged.push(shafts);
      for (const m of staged) { m.visible = sunOn(m, sunLevels) && sunShown; sunMeshes.push(m); }
      staged.length = 0;
      return sunMeshes.length;
    },
    /** T-4097: the fire in the building: its light in the rooms (rgb irradiance) and how charred they are (0..1). */
    /** T-4529: the eye's white balance (light.mjs balanceOf), on everything this building's light draws. */
    setBalance(rgb) { uniforms.uIPBalance.value.fromArray(rgb); },
    get balance() { return uniforms.uIPBalance.value.toArray(); },
    setFire(rgb, char) { uniforms.uIPFire.value.fromArray(rgb); uniforms.uIPChar.value = Math.max(0, Math.min(1, char)); },
    get fire() { return { rgb: uniforms.uIPFire.value.toArray(), char: uniforms.uIPChar.value }; },
    /** Show or hide the sun's patches with the rooms (nothing drawn from the street with the doors shut),
     * only on `levels` where given (T-4075: a patch is a draw). Answers how many are shown, which is
     * the draws they make: a patch one, and every level's shafts one between them (shaftMesh). */
    showSun(visible, levels = null) {
      sunShown = visible; sunLevels = levels;
      let n = 0;
      for (const m of sunMeshes) { m.visible = sunOn(m, levels) && visible; if (m.visible) n++; }
      return n;
    },
    dispose() {
      for (const m of [...sunMeshes, ...staged]) { group.remove(m); m.geometry.dispose(); m.material.dispose(); }
      sunMeshes.length = 0; staged.length = 0; shaftParts.length = 0;
      for (const [b, o] of own) { if (b.material === o.lit) b.material = o.street; o.lit.dispose(); }
      own.clear();
      shaftMat?.dispose(); shaftMat = null;
      grid?.dispose(); refl?.dispose(); grid = refl = null;
      cellBytes = 0; lit = false;
    },
  };
}
