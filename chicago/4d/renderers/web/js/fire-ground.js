// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fire-ground.js — the Great Fire's streets: what the burnt district's ground looked like once
 * the front had passed (Kevin, 2026-12-11: "after the fire, the plank wood sidewalks and posts and
 * electrical lines and carriage posts and sidewalks and even the dirt road look fine, they would
 * at least be soot covered and dirty or melted or gone for most of that").
 *
 * WHAT THE PICTURES SHOW (docs/RESEARCH/fire-streets-2026-12-11/README.md). The stereographs made in the
 * days after the fire, looking along the burnt streets (W. D. Fry, "Corner Washington and La Salle
 * Sts.", LOC stereo 1s53970; P. B. Greene, "Booksellers' Row", LOC 3c37824; Lovejoy & Foster,
 * Fifth National Bank, LOC 3c37823; Copelin & Hine, "LaSalle St. from Randolph", LOC 3b04883;
 * Lovejoy & Foster/Barnard, Collins's shanty from Dearborn and Michigan, LOC 3b04879) agree:
 *   - the plank walks are GONE: the ground from the ruins' fronts to the roadway is one flat run of
 *     pale ash and dust, brick and stone spilled across it from the walls, a charred board here
 *     and there;
 *   - the roadways are pale, dusty, strewn with fallen bricks and stones (Colbert and Chamberlin
 *     p. 389: "fallen bricks and stones, tin roofing, telegraph wires ... street-railway rails");
 *   - stone (kerbs, the flagged walks before the finer fronts, the paved roadways) stays, smoked;
 *   - the wooden poles are gone or stand as bare charred sticks, some leaning, their arms burned
 *     off; the wires are down (street-furniture.js setFire).
 *
 * HOW. One small texture over the burnt district holds, every GROUND_CELL_M, the minute the fire
 * reached the place (city-fire.js catchAt, the same clock that burns the buildings) and whether it
 * burned at all; the street materials read it by their own world position and a shared minute.
 * So the ground goes with the front, at any fire time, in every roam and jaunt, at no cost before
 * the fire (one uniform test) and one texture read a pixel after it.
 */
import * as THREE from 'three';

/** Metres one cell of the burn texture covers. 16 m: a street front's own clump (fire-map.js
 *  jitters catch times in 45 m cells), under 100,000 cells for the whole district. */
export const GROUND_CELL_M = 16;
/** Minutes are stored from this minute (1871-10-08T20:00), so a half float keeps them to the minute. */
export const MINUTE_BASE = 1200;
/** Minutes after the front the ground takes to char, and the planks to burn through and go. */
export const CHAR_MIN = 12, GONE_MIN = 45;
/** The light burnt ground gives back, as a share of what it would: a darker colour alone leaves the
 *  sky's sheen, so soot and ash read blue-grey from the air (city-fire.js SOOT_LIGHT, the same). */
const SOOT_DIM = '0.5';
/** Minutes after the front by which the soot has dried to the pale ash of the photographs. */
export const ASH_MIN = 600;
/** The kinds of ground (which way each burns). */
export const KIND = Object.freeze({ plank: 0, stone: 1, road: 2, yard: 3, deck: 4, soot: 5, wire: 6, ruin: 7, cleared: 8 });

/** The uniforms every patched material shares: the fire's minute (from MINUTE_BASE; huge: off). */
export const FIRE_GROUND = {
  uFgMap: { value: null },
  uFgBox: { value: new THREE.Vector4(0, 0, 1, 1) },
  uFgMinute: { value: -1e6 },
  uFgOn: { value: 0 },
};

/**
 * The kind of ground a 1871 street mesh is, by its layers and its material's name; null for one
 * the fire leaves alone (a bridge's ironwork, the water, a mesh outside the streets).
 */
export function groundKind(layers = [], materialName = '') {
  const name = String(materialName ?? '').replace(/^1871_/, '');
  const has = (l) => layers.includes(l);
  // T-4625: the lots the Saturday night fire of 7 October cleared (the context city's own layer of
  // bare ground there): cinders, ash and what fell, from that night on.
  if (has('saturday_fire_clearance')) return KIND.cleared;
  // The river's decks (bridges, quays, tenders) are timber over water: smoked and charred, never ash.
  if (has('bridges') || has('quays') || has('tenders')) return KIND.deck;
  if (has('yard_ground') || name === 'yard') return KIND.yard;
  if (/plank|kerb_raised|^kerb$/.test(name) || has('walks') || has('crossings') || has('walk_edges') || has('raised_walks')) {
    if (/flags|kerbstone/.test(name)) return KIND.stone;
    return KIND.plank;
  }
  if (/flags|kerbstone|setts|samuels/.test(name)) return KIND.stone;
  // Nicholson's wood block burned where the fire passed over it, as the plank did not quite: it
  // charred in place (Andreas vol. 3 p. 66 on the blocks "burned out" of the streets is the only
  // mention found; read as charred, not gone).
  if (/woodblock/.test(name)) return KIND.deck;
  if (/dirt|gutter|worn/.test(name) || has('streets') || has('gutters') || has('worn_holes')) return KIND.road;
  return null;
}

const VERT_HEAD = 'varying vec2 vFgXZ;\n';
const VERT_BODY = `
  {
    vec4 fgW = vec4( transformed, 1.0 );
    #ifdef USE_INSTANCING
      fgW = instanceMatrix * fgW;
    #endif
    fgW = modelMatrix * fgW;
    vFgXZ = fgW.xz;
  }`;

const FRAG_HEAD = `
uniform sampler2D uFgMap;
uniform vec4 uFgBox;
uniform float uFgMinute;
uniform float uFgOn;
varying vec2 vFgXZ;
float fgHash( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float fgNoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( fgHash( i ), fgHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( fgHash( i + vec2( 0.0, 1.0 ) ), fgHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
}
// How far the fire has done its work here: x = burnt (0..1, the district's edge feathered),
// y = minutes since the front came through (negative before).
vec2 fgState() {
  vec2 uv = ( vFgXZ - uFgBox.xy ) * uFgBox.zw;
  if ( uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0 ) return vec2( 0.0, -1.0 );
  vec4 t = texture2D( uFgMap, uv );
  float edge = fgNoise( vFgXZ * 0.11 ) - 0.5;
  return vec2( smoothstep( 0.42, 0.58, t.g + edge * 0.35 ), uFgMinute - t.r - edge * 6.0 );
}
// A fallen brick, stone or slate under this place (rgb, and 1 where there is one), at a density.
vec4 fgLitter( float density ) {
  // broken brick, stone and charred wood lying about: pieces each in its own cell of a grid turned
  // a little patch by patch, a piece a quarter to a half of its cell at its own place in it, so
  // they lie scattered and never tile
  // (turned about each 6 m patch's own corner, so the grid's derivatives stay those of the ground)
  vec2 fgCell = floor( vFgXZ / 6.0 );
  float fgA = 6.2832 * fgHash( fgCell + 0.5 );
  vec2 q = mat2( cos( fgA ), sin( fgA ), -sin( fgA ), cos( fgA ) ) * ( vFgXZ - fgCell * 6.0 );
  vec2 p = q * vec2( 3.4, 5.2 ) + fgCell * 17.0;
  // a piece is a few pixels near the eye and a speck far off: past a pixel a cell, the litter
  // fades into the ground rather than sparkle
  vec2 fgW = fwidth( p );
  float fgSeen = 1.0 - smoothstep( 0.25, 0.7, max( fgW.x, fgW.y ) );
  if ( fgSeen <= 0.0 ) return vec4( 0.0 );
  vec2 c = floor( p ), f = fract( p );
  float h = fgHash( c );
  // heaps: the litter thickens in patches (bricks lie where a wall came down into the street)
  float fgPatch = smoothstep( 0.4, 0.9, fgNoise( vFgXZ * 0.18 + 7.3 ) );
  if ( h > density * ( 0.3 + 2.2 * fgPatch ) ) return vec4( 0.0 );
  float k = fgHash( c + 17.0 ), s = fgHash( c + 3.0 );
  // a charred board's end is long and thin; a brick or a stone is blocky
  vec2 fgHalf = k < 0.75 ? vec2( 0.14 + 0.2 * fgHash( c + 9.0 ), 0.1 + 0.16 * fgHash( c + 13.0 ) )
    : vec2( 0.42, 0.06 + 0.05 * fgHash( c + 13.0 ) );
  vec2 fgMid = fgHalf + ( 1.0 - 2.0 * fgHalf ) * vec2( fgHash( c + 21.0 ), fgHash( c + 29.0 ) );
  vec2 d = abs( f - fgMid ) - fgHalf;
  if ( max( d.x, d.y ) > 0.0 ) return vec4( 0.0 );
  // smoked: what fell from a burnt wall is as sooty as the wall
  vec3 brick = mix( vec3( 0.16, 0.06, 0.04 ), vec3( 0.26, 0.11, 0.07 ), s ) * ( 0.55 + 0.45 * fgHash( c + 5.0 ) );
  vec3 stone = vec3( 0.18, 0.17, 0.155 ) * ( 0.5 + 0.5 * s );
  vec3 char = vec3( 0.025, 0.022, 0.02 );
  return vec4( k < 0.5 ? brick : k < 0.75 ? stone : char, fgSeen );
}
`;

/** The fragment's work for each kind, on `diffuseColor` (linear), given fs = fgState(). */
function fragBody(kind) {
  const ash = 'vec3 fgAsh = mix( vec3( 0.065, 0.062, 0.058 ), vec3( 0.15, 0.142, 0.13 ), 0.5 + 0.5 * fgNoise( vFgXZ * 0.7 ) );';
  const common = `
    float fgBurnt = fs.x;
    float fgChar = fgBurnt * smoothstep( 0.0, ${CHAR_MIN.toFixed(1)}, fs.y );
    float fgDry = smoothstep( ${GONE_MIN.toFixed(1)}, ${ASH_MIN.toFixed(1)}, fs.y );
    fgDim = mix( 1.0, ${SOOT_DIM}, fgChar );
    ${ash}
    vec3 fgCinder = vec3( 0.045, 0.042, 0.04 );`;
  const bodies = {
    // plank walks, crossings, kerb boards: char, then gone to ash and dust over the old walk line,
    // a few charred boards left lying, brick and stone spilled over it
    [KIND.plank]: `
      float fgGone = fgBurnt * smoothstep( ${CHAR_MIN.toFixed(1)}, ${GONE_MIN.toFixed(1)}, fs.y );
      vec3 fgLeft = mix( fgCinder, fgAsh, fgDry * ( 0.55 + 0.45 * fgNoise( vFgXZ * 2.3 ) ) );
      diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * 0.12, fgChar );
      diffuseColor.rgb = mix( diffuseColor.rgb, fgLeft, fgGone );
      vec4 fgL = fgLitter( 0.12 );
      diffuseColor.rgb = mix( diffuseColor.rgb, fgL.rgb, fgL.a * fgGone );`,
    // stone kerbs, flags, setts: smoked, dusted with ash, littered
    [KIND.stone]: `
      diffuseColor.rgb *= mix( 1.0, 0.32 + 0.18 * fgNoise( vFgXZ * 0.9 ), fgChar );
      diffuseColor.rgb = mix( diffuseColor.rgb, fgAsh, fgChar * fgDry * 0.45 * fgNoise( vFgXZ * 0.35 + 3.0 ) );
      vec4 fgL = fgLitter( 0.035 );
      diffuseColor.rgb = mix( diffuseColor.rgb, fgL.rgb, fgL.a * fgChar );`,
    // the dirt roadways and gutters: blackened, then the pale dust of the photographs, strewn
    [KIND.road]: `
      float fgBlot = fgNoise( vFgXZ * 0.25 + 1.7 );
      diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * ( 0.28 + 0.3 * fgBlot ), fgChar );
      diffuseColor.rgb = mix( diffuseColor.rgb, fgAsh, fgChar * fgDry * ( 0.3 + 0.4 * fgBlot ) );
      vec4 fgL = fgLitter( 0.03 );
      diffuseColor.rgb = mix( diffuseColor.rgb, fgL.rgb, fgL.a * fgChar );`,
    // the backs of the lots: cinders and ash
    [KIND.yard]: `
      diffuseColor.rgb = mix( diffuseColor.rgb, mix( fgCinder, fgAsh, fgDry * 0.6 * fgNoise( vFgXZ * 0.5 ) ), fgChar );
      vec4 fgL = fgLitter( 0.06 );
      diffuseColor.rgb = mix( diffuseColor.rgb, fgL.rgb, fgL.a * fgChar );`,
    // T-4625: the lots of a burnt block with nothing left standing on them (the Saturday night
    // fire's four blocks): a bed of black cinders and charcoal, grey ash drifted over it in
    // patches a few metres across, burnt earth and brick dust showing through, strewn with what
    // fell. Mottled at the size of a lot, of a drift and of a man's foot, so from the air and
    // from the walk it reads as burnt ground and not as one flat tone.
    [KIND.cleared]: `
      float fgLot = fgNoise( vFgXZ * 0.045 + 9.0 );
      float fgDrift = fgNoise( vFgXZ * 0.23 + 4.1 );
      // the grain of cinders at a man's feet, only where a pixel is finer than it
      vec2 fgGW = fwidth( vFgXZ );
      // (two layers turned against each other and the streets, so the noise's own grid never shows)
      float fgG = 0.5 * fgNoise( mat2( 0.8, 0.6, -0.6, 0.8 ) * vFgXZ * 6.7 ) + 0.5 * fgNoise( mat2( 0.28, 0.96, -0.96, 0.28 ) * vFgXZ * 15.3 + 31.7 );
      float fgGrain = mix( 0.5, fgG, 1.0 - smoothstep( 0.03, 0.12, max( fgGW.x, fgGW.y ) ) );
      float fgFine2 = fgNoise( mat2( 0.6, 0.8, -0.8, 0.6 ) * vFgXZ * 1.7 );
      float fgOver = clamp( ( 0.15 + 0.85 * smoothstep( 0.25, 0.8, fgDrift ) ) * ( 0.45 + 0.55 * fgFine2 ), 0.0, 1.0 ) * fgDry;
      vec3 fgBed = mix( vec3( 0.045, 0.04, 0.036 ), vec3( 0.215, 0.195, 0.165 ), fgOver );
      // burnt earth and brick dust showing through in patches
      float fgEarth = smoothstep( 0.55, 0.85, fgNoise( vFgXZ * 0.13 + 21.0 ) ) * ( 0.5 + 0.5 * fgFine2 );
      fgBed = mix( fgBed, vec3( 0.13, 0.085, 0.06 ), 0.55 * fgEarth );
      fgBed *= ( 0.7 + 0.6 * fgGrain ) * ( 0.75 + 0.5 * fgLot );
      diffuseColor.rgb = mix( diffuseColor.rgb, fgBed, fgChar );
      // ash is paler than soot: it keeps more of the day's light than the Great Fire's black
      fgDim = mix( 1.0, 0.85, fgChar );
      vec4 fgL = fgLitter( 0.16 );
      diffuseColor.rgb = mix( diffuseColor.rgb, fgL.rgb, fgL.a * fgChar );`,
    // iron and stone things that stood through it (lamp posts, hydrants, hitching posts, carriage
    // blocks, alarm boxes): smoked, the tin and paint gone dark
    [KIND.soot]: `
      diffuseColor.rgb *= mix( 1.0, 0.22 + 0.2 * fgNoise( vFgXZ * 3.1 ), fgChar );`,
    // the wires: down where the fire went through (their poles burned under them)
    [KIND.wire]: `
      if ( fs.y > ${CHAR_MIN.toFixed(1)} && fgBurnt > 0.5 ) discard;`,
    // a bird's-eye landmark the fire has blackened (city-fire.js chars its vertex colour): the
    // structure weathering (weathering.js) reads a black wall as iron and dirt and lifts it to
    // rust and grime browns, so past it the fire's own black goes back on, matte. A landmark the
    // fire spared keeps its paint, and so its weathering: only a colour gone dark is taken back.
    [KIND.ruin]: `
      #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
        float fgDark = 1.0 - smoothstep( 0.03, 0.12, max( vColor.r, max( vColor.g, vColor.b ) ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, vColor.rgb, fgChar * fgDark );
        fgDim = mix( 1.0, ${SOOT_DIM}, fgChar * fgDark );
      #else
        fgDim = 1.0;
      #endif`,
    // timber that charred where it lay (the river's decks, the wood block): black, greying a little
    [KIND.deck]: `
      diffuseColor.rgb = mix( diffuseColor.rgb, mix( diffuseColor.rgb * 0.1, fgCinder * 1.6, fgDry ), fgChar );`,
  };
  return `
  float fgDim = 1.0;
  if ( uFgOn > 0.5 ) {
    vec2 fs = fgState();
    if ( fs.x > 0.001 && fs.y > 0.0 ) {
      ${common}
      ${bodies[kind]}
    }
  }`;
}

const patched = new WeakMap();
/**
 * Teach a street material to burn with the district (once a material; a material shared by two
 * kinds burns as the first). Chains the hooks it already carries and keys its program apart.
 */
export function patchFireGround(material, kind) {
  if (!material || kind === null || kind === undefined || patched.has(material)) return false;
  patched.set(material, kind);
  const prior = material.onBeforeCompile;
  const priorKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey')
    ? String(material.customProgramCacheKey()) : String(prior ?? '');
  material.onBeforeCompile = function fireGround(shader, renderer) {
    if (typeof prior === 'function') prior.call(this, shader, renderer);
    Object.assign(shader.uniforms, FIRE_GROUND);
    shader.vertexShader = VERT_HEAD + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>${VERT_BODY}`);
    // a ruin takes its black back after the weathering, which a structure wears at <roughnessmap_fragment>
    const anchor = kind === KIND.ruin && shader.fragmentShader.includes('#include <roughnessmap_fragment>') ? '#include <roughnessmap_fragment>'
      : shader.fragmentShader.includes('#include <alphamap_fragment>') ? '#include <alphamap_fragment>' : '#include <color_fragment>';
    shader.fragmentShader = FRAG_HEAD + shader.fragmentShader.replace(anchor, `${fragBody(kind)}\n${anchor}`)
      // soot and ash are matte: the sky's sheen off them goes too, or black reads mid-grey (SOOT_DIM)
      .replace('#include <opaque_fragment>', 'outgoingLight *= fgDim;\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => `${priorKey}|fire-ground-1211:${kind}`;
  material.needsUpdate = true;
  return true;
}

/**
 * The burn texture of a fire map (fire-map.js createFireMap): over the districts' bounds, per
 * GROUND_CELL_M, red the minute the fire reached the cell (from MINUTE_BASE; outside the district
 * the nearest burnt cell's, so a filtered read never jumps) and green 1 where it burned. Half
 * floats, filtered: the district's edge is feathered by the filter and the shader's noise.
 */
export function buildGroundMap(map, { cellM = GROUND_CELL_M } = {}) {
  const zones = map?.zones ?? [];
  if (!zones.length) return null;
  const pad = cellM * 2;
  const e0 = Math.min(...zones.map((z) => z.e0)) - pad, e1 = Math.max(...zones.map((z) => z.e1)) + pad;
  const n0 = Math.min(...zones.map((z) => z.n0)) - pad, n1 = Math.max(...zones.map((z) => z.n1)) + pad;
  // world x = e, world z = -n: the texture runs along x and z
  const x0 = e0, z0 = -n1, w = Math.ceil((e1 - e0) / cellM), h = Math.ceil((n1 - n0) / cellM);
  const minutes = new Float32Array(w * h).fill(NaN), burnt = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) {
    const z = z0 + (j + 0.5) * cellM;
    for (let i = 0; i < w; i++) {
      const x = x0 + (i + 0.5) * cellM;
      const m = map.catchAt(x, -z);
      if (m === null || !Number.isFinite(m)) continue;
      minutes[j * w + i] = m - MINUTE_BASE; burnt[j * w + i] = 1;
    }
  }
  // carry each burnt cell's minute out over its unburnt neighbours, a few rings
  for (let pass = 0; pass < 3; pass++) {
    const next = minutes.slice();
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if (!Number.isNaN(minutes[j * w + i])) continue;
      let s = 0, c = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= w || jj >= h) continue;
        const v = minutes[jj * w + ii];
        if (!Number.isNaN(v)) { s += v; c++; }
      }
      if (c) next[j * w + i] = s / c;
    }
    minutes.set(next);
  }
  const data = new Uint16Array(w * h * 2);
  let cells = 0;
  for (let k = 0; k < w * h; k++) {
    const m = Number.isNaN(minutes[k]) ? 60000 : minutes[k];
    data[k * 2] = THREE.DataUtils.toHalfFloat(m);
    data[k * 2 + 1] = THREE.DataUtils.toHalfFloat(burnt[k]);
    cells += burnt[k];
  }
  const texture = new THREE.DataTexture(data, w, h, THREE.RGFormat, THREE.HalfFloatType);
  texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false; texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  return { texture, box: new THREE.Vector4(x0, z0, 1 / (w * cellM), 1 / (h * cellM)), w, h, cells, bytes: data.byteLength };
}

/** Point the shared uniforms at a fire: its burn texture and minute (null: the city before it). */
export function setFireGround(ground, minute) {
  if (!ground || minute === null || minute === undefined || !Number.isFinite(minute)) { FIRE_GROUND.uFgOn.value = 0; return; }
  FIRE_GROUND.uFgMap.value = ground.texture;
  FIRE_GROUND.uFgBox.value.copy(ground.box);
  FIRE_GROUND.uFgMinute.value = minute - MINUTE_BASE;
  FIRE_GROUND.uFgOn.value = 1;
}

/** The ground's state at a place, as the shader reads it (for tests and readings): burnt 0/1 and minutes since. */
export function groundAt(map, e, n, minute) {
  const m = map.catchAt(e, n);
  if (m === null || minute === null) return { burnt: false, since: null };
  return { burnt: minute >= m, since: minute - m };
}
