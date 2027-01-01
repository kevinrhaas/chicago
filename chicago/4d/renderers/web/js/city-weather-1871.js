/**
 * city-weather-1871.js — T-4025: the generic 1871 city's walls and roofs, weathered building by
 * building, as the period's photographs show them.
 *
 * The owner, 2026-12-06: "improve the quality texture appearance of anything that looks off or bad
 * not photographic perfect". The context city (city-context.js: some sixty thousand placements of
 * seventeen kit forms, and the detail fronts round the stops, city-fronts.js) wore its atlas's
 * photographed brick, stone and clapboard under one flat tint a building: every frame house the
 * same clean white with the same dark shutters, every flat roof the same black. Carbutt's, Lovejoy
 * & Foster's and Copelin's views of Lake, Clark, State and Randolph streets show otherwise: paint
 * chalked and worn, the boards greyed where it has gone; stone and brick streaked under their
 * sills and darkened by soft-coal smoke; the lowest few feet of every wall splashed with the
 * street's mud; tin, gravel and tar roofs of many tones.
 *
 * ONE PATCH, NO BYTES. `weatherCity(material, opts)` wraps the kit atlas material (the near
 * instanced forms and the far merged tiles), the facade-row clones and the detail fronts' wall
 * materials. It reads the shared wear tile weathering.js already makes on the page (grimeTexture:
 * R blotches, G grain, B streaks long in v, A spots) in each face's own plane, at the scale of a
 * building, and wears the colour the face already has:
 *
 *   every wall   a broad blotch of age and repair; rain and soot runs down it; the street's mud
 *                splashed up its lowest metre (the walks and roadways of 1871 were planks and dirt)
 *   masonry      darkened by the city's coal smoke, more on an older front
 *   frame        the paint chalked toward a dull grey-white, worn through to grey boards in places
 *   roofs        tar, gravel or painted tin on a flat roof; silvered or brown shingles; blue, purple
 *                or green slate, each building its own, mottled
 *   shutters     a frame front's blinds painted green, black-green, bottle green or brown, building
 *                by building, and on about a third of them none at all (a plain sash instead)
 *
 * Each building's draw is seeded by its own colour (city-context.js gives every placement its tint
 * from its tone and place), so the near form and the far tile of one building wear the same roof
 * and the same age; a detail front, which wears another tint, takes its age from a smooth noise
 * along the street instead, so a ring's fronts carry no seam. No geometry, no attribute, no texture
 * is added: two taps of the shared 256 px tile and some forty operations a fragment.
 *
 * T-4144 (Kevin's 1871 walk, 2026-12-11: "no soot, staining or weathering, the glazing is flat
 * black"): the wear is set to what ICHi-050225 and Carbutt's street views show of a front a few
 * winters old under soft-coal smoke. Each detail front now takes its age from its own tint (its
 * wall colour over the family's `match`, the very colour its stand-in wears), so neighbours differ
 * and a front keeps its age across the ring's edge; the smoke darkens a masonry front more the
 * higher it stands, its rain runs are stronger, painted brick chalks and flakes to the brick
 * under it. `weatherParts` wears the fronts' parts sheet (cast iron, cornices, trim, canvas,
 * boards) the same way and turns its panes into glazing: a polished surface that takes the sky
 * and street (the scene's environment), behind it a shop's goods, a holland blind let part way
 * down, lace or a dark room, pane by pane. The far forms' dark panes are polished too. Still no
 * geometry and no texture: a few more operations a fragment on the same two taps.
 *
 * T-4179 (the critic's 1871 walk, 2026-12-12: "facades look freshly painted with no soot or
 * grime"): coal soot is laid by DISTRICT and by HEIGHT. A coarse soot field (`setSootField`, one
 * byte a cell of about 170 m, built at load from the placements' own districts and blurred, a few
 * kilobytes) makes the business district and the river's yards darker than the residential
 * streets; on every wall the grime is heaviest in the street's band (the lowest two or three
 * metres: the mud and dust of the roadway and the smoke that lies in it), the old masonry greys
 * and loses its colour under the soot, and what faces up (sills, string courses, a cornice's
 * crown, the step) holds a black deposit. The fronts' cream stone trim, which read new white
 * on a brick front, wears the same soot and rain runs as the walls.
 *
 * T-4180 (the critic's mobile frames, 2026-12-13: "corners and wall feet lack contact darkening;
 * window glass is flat"): two more terms, still no geometry and no texture. CONTACT: the light
 * the sky sends a wall (its indirect light, and a little of the sun's) falls off toward its foot,
 * where the street and the wall shut out half the sky, and in the reveal round a pane set back in
 * its wall, in a shop door's recess and under a soffit (`cwAo`, applied after three's own
 * ambient-occlusion step). REFLECTION: a pane takes, by Fresnel, the fronts across the street and
 * the roadway below them where its mirrored ray meets them (`cwStreetRefl`: a facade of storeys
 * and windows some 20 m off, lit by the light the pane itself receives); where the ray clears
 * their cornices the environment's sky stays. Nothing is clamped: a lamplit room behind the glass
 * still shows, and from inside a room the street may still go white (the owner's rule).
 *
 * Everything here is a reconstruction (L-1871-city-weathering-4025): which building is how old,
 * which roof is tin and which gravel, the blinds' colours. The photographs show the kinds; they do
 * not record these buildings.
 */
import * as THREE from 'three';
import { grimeTexture } from './weathering.js';
// T-4077: the rooms behind the glass (fake-rooms-1871.js)
import { FR, FR_VERT_DECL, FR_VERT_BODY, FR_FRAG_DECL, FR_FRAG_NEAR, FAKE_ROOMS_PATCH, ROOM, PANE_KINDS, PANE_NONE } from './fake-rooms-1871.js';
// T-4180: a shop window's goods by its trade (shop-windows-1871.js)
import { SW_FRAG, SHOW_BINS } from './shop-windows-1871.js';
import { CLOSE_FRAG, FRONT_COURSES, closeBody, closeNormal, closeUniforms, slideFrontMap } from './wall-close-1871.js';
/** T-4077: a far form's lit pane at night, as a share of the lamp's radiance (a room's mean over its window). */
const FAR_GLOW = 0.09;

/** Atlas rows of the kit's wall families (city_context_emit.py): brick, frame, stone, boards. */
const ROW = { brick: 0, timber: 1, stone: 2, weathered: 3, roofs: 4 };
/** The kit atlas's frame row: the window cells with and without blinds. */
const FRAME_SHUTTERED_COL = 6, FRAME_PLAIN_COL = 1;
/** Share of frame fronts drawn with a plain sash and no blinds. */
export const PLAIN_SASH_SHARE = 0.35;
const FAMILY = { brick: 0, frame: 1, clapboard: 1, timber: 1, stone: 2, painted: 2, weathered: 3, boards: 3 };
/** T-4144: a detail front's painted brick chalks and flakes (its own family in the front shader). */
const FRONT_FAMILY = { ...FAMILY, painted: 4 };
/** T-4144: the fronts' parts sheet (city_context_emit.py, 4 x 4): which cells are glazed, which are worn. */
export const PARTS_GLASS = { shop_glass: [0, 0], shop_door: [1, 0], sash: [2, 0] };

/**
 * T-4179: how much coal smoke a district's walls take, 0 to 1: the business district and the river's
 * yards and elevators most, the mixed shop-and-dwelling streets and the West Division's working
 * neighbourhoods less, the residential avenues and the outskirts least. A reconstruction
 * (L-1871-city-weathering-4025): the photographs show the kinds, not these numbers.
 */
export const DISTRICT_SOOT = Object.freeze({
  central_business: 1, river_industry: 1, mixed_neighborhood: 0.62, west_residential: 0.5,
  north_residential: 0.32, south_residential: 0.28, outer_settlement: 0.15, city: 0.5,
});
/**
 * T-4627: how hard a district's frame houses are kept, 0 to 1. The owner's walk (2026-12-24, finding
 * 71-09) found the working streets "a freshly painted village": clean white clapboard on every house.
 * The streets by the river's yards and the West Division's working blocks wear most ("one-story frame
 * dwellings, cow-stables, pig-sties, corn-cribs, sheds innumerable", colbert_chamberlin_1871 pp.
 * 226-227), the avenues least. It rides the soot field's second channel and sets, house by house,
 * how many stand in bare weathered boards, how far the paint has gone and how many boards are
 * patched (fragmentBody's frame branch). A reconstruction (L-1871-working-streets-4627): the
 * photographs show the kinds, not these numbers.
 */
export const DISTRICT_WEAR = Object.freeze({
  central_business: 0.6, river_industry: 1, mixed_neighborhood: 0.85, west_residential: 0.8,
  north_residential: 0.5, south_residential: 0.3, outer_settlement: 0.7, city: 0.6,
});

/**
 * T-4626: a masonry wall's rain and soot runs. Before it, every masonry wall wore them from end to end
 * at up to 0.62 of its light, which read as weathered boards. They are placed one by one now
 * (wall-close-1871.js cwRunsAt), a few to a wall, at most `max` of the wall's light; the rest of the
 * soot lies as a mottled `wash`. A reconstruction (L-1871-city-weathering-4025): the photographs show
 * the kind, not these numbers.
 */
export const CW_RUNS = Object.freeze({ max: 0.2, wash: 0.1 });
/**
 * How far the smoke dims a masonry wall (`soot`, its most at the top of an old front in the business
 * district), how far it takes the wall's own colour (`grey`), and the street's band at its foot
 * (`band`). The owner, 2026-12-25: "it honestly looks dreary ... tone it down". They stood at 0.58,
 * 0.72 and 0.8, one over another, so a front in the business district kept under half its light and a
 * quarter of its colour, and every front there the same. A reconstruction
 * (L-1871-city-weathering-4025).
 */
export const CW_WEAR = Object.freeze({ soot: 0.24, grey: 0.3, band: 0.42 });
/** Cells a side of the soot field over the context's extent (about 170 m a cell). */
export const SOOT_CELLS = 64;

/**
 * The soot field as bytes (`cells` x `cells`, row 0 at the extent's south): each cell the mean of its
 * placements' DISTRICT_SOOT, an empty cell filled from its neighbours, then blurred twice over 3 x 3
 * so a district's edge is a street or two wide, not a line. `rows` are {e, n, district}.
 */
export function sootGrid(rows, extent, cells = SOOT_CELLS, weights = DISTRICT_SOOT) {
  const [e0, e1] = extent?.e ?? [-1, 1], [n0, n1] = extent?.n ?? [-1, 1];
  const sum = new Float32Array(cells * cells), count = new Float32Array(cells * cells);
  for (const r of rows ?? []) {
    const k = weights[r?.district];
    if (k === undefined || !Number.isFinite(r.e) || !Number.isFinite(r.n)) continue;
    const i = Math.floor((r.e - e0) / (e1 - e0) * cells), j = Math.floor((r.n - n0) / (n1 - n0) * cells);
    if (i < 0 || j < 0 || i >= cells || j >= cells) continue;
    sum[j * cells + i] += k; count[j * cells + i] += 1;
  }
  let v = new Float32Array(cells * cells).fill(-1);
  for (let c = 0; c < v.length; c++) if (count[c] > 0) v[c] = sum[c] / count[c];
  // an empty cell (the lake, a park, the prairie) takes its built neighbours' mean, outward ring by ring
  for (let pass = 0; pass < cells; pass++) {
    let empty = 0;
    const next = v.slice();
    for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
      if (v[j * cells + i] >= 0) continue;
      let s = 0, n = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const x = i + di, y = j + dj;
        if (x < 0 || y < 0 || x >= cells || y >= cells || v[y * cells + x] < 0) continue;
        s += v[y * cells + x]; n++;
      }
      if (n) next[j * cells + i] = s / n; else empty++;
    }
    v = next;
    if (!empty) break;
  }
  for (let c = 0; c < v.length; c++) if (v[c] < 0) v[c] = weights.city;
  for (let pass = 0; pass < 2; pass++) {
    const next = new Float32Array(v.length);
    for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
      let s = 0, n = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const x = i + di, y = j + dj;
        if (x < 0 || y < 0 || x >= cells || y >= cells) continue;
        s += v[y * cells + x]; n++;
      }
      next[j * cells + i] = s / n;
    }
    v = next;
  }
  return Uint8Array.from(v, (x) => Math.round(255 * Math.min(1, Math.max(0, x))));
}
/** T-4627: the wear field, laid as the soot field is, from DISTRICT_WEAR. */
export function wearGrid(rows, extent, cells = SOOT_CELLS) {
  return sootGrid(rows, extent, cells, DISTRICT_WEAR);
}

/** The shader's soot field: a one-texel default (the mixed districts' value) until the city sets it. */
const sootDefault = new THREE.DataTexture(new Uint8Array([Math.round(255 * DISTRICT_SOOT.city), Math.round(255 * DISTRICT_WEAR.city)]), 1, 1, THREE.RGFormat, THREE.UnsignedByteType);
sootDefault.needsUpdate = true;
const sootField = { value: sootDefault };
/** The field's frame: e0, n0 and 1 / the extent's width and depth, so uv = ((e, n) - (e0, n0)) * (1/de, 1/dn). */
const sootBox = { value: new THREE.Vector4(0, 0, 0, 0) };
export const sootState = { field: sootField, box: sootBox };

/**
 * T-4179: lay the soot field from the city's placements (city-context.js, after the rows are read).
 * Returns the texture for the caller to own and dispose (a few kilobytes on the GPU).
 */
export function setSootField(rows, extent, cells = SOOT_CELLS) {
  const [e0, e1] = extent?.e ?? [0, 0], [n0, n1] = extent?.n ?? [0, 0];
  if (!(e1 > e0) || !(n1 > n0)) return null;
  // red the soot, green the wear (T-4627)
  const soot = sootGrid(rows, extent, cells), wear = wearGrid(rows, extent, cells);
  const both = new Uint8Array(cells * cells * 2);
  for (let c = 0; c < cells * cells; c++) { both[2 * c] = soot[c]; both[2 * c + 1] = wear[c]; }
  const texture = new THREE.DataTexture(both, cells, cells, THREE.RGFormat, THREE.UnsignedByteType);
  texture.name = 'city-1871-soot-field';
  texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearFilter; texture.generateMipmaps = false;
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  sootField.value = texture;
  sootBox.value.set(e0, n0, 1 / (e1 - e0), 1 / (n1 - n0));
  return texture;
}

/**
 * T-4180: contact darkening, the share of the sky's light left: at a wall's foot, under a soffit, in
 * the reveal at a pane's edge, and (a factor more) in a shop door's recess. Reconstructed by eye
 * from the period's street views (the dark line where every front meets its walk), not measured.
 */
export const CW_AO = Object.freeze({ foot: 0.58, soffit: 0.55, reveal: 0.6, door: 0.75 });
/** T-4180: how far across the street the fronts a pane mirrors stand (m): Lake and State streets' 80 ft less a walk. */
export const CW_ACROSS_M = 20;
/** T-4180: the share of the sun's light on a wall that the contact term also takes (most is the sky's). */
export const CW_AO_DIRECT = 0.3;
/**
 * The light a shaded wall takes is not the sky's alone: the sunlit street and the fronts across it
 * send back their own, warm, and so does the smoke between (coal-smoke-1871.js SMOKE.tint). The
 * scene's fill is the clear sky's, so every shaded wall in the town read slate blue whatever it was
 * built of. Its colour on an upright face, chosen by eye.
 */
export const CW_BOUNCE = Object.freeze([1.5, 1.13, 0.86]);
/** T-4180: the light pass, after three's own ambient-occlusion step (standard materials only). */
const LIGHT_BODY = `
  #if defined( STANDARD ) && defined( RE_IndirectDiffuse )
  {
    reflectedLight.indirectDiffuse *= cwAo * mix(vec3(1.0), vec3(${CW_BOUNCE.map((v) => v.toFixed(2)).join(', ')}), 1.0 - smoothstep(0.45, 0.7, abs(vCwN.y)));
    reflectedLight.directDiffuse *= mix(1.0, cwAo, ${CW_AO_DIRECT.toFixed(2)});
    if (cwGlass > 0.0) {
      vec3 cwNw = normalize(vCwN);
      float cwHit;
      vec3 streetIrr = irradiance + iblIrradiance;
      #if defined(CHI_WINDOW_GLASS) && NUM_DIR_LIGHTS > 0
        // Sun on the opposite wall can brighten a shaded shop window.
        if (uCwGlass) {
          vec3 facing = mat3(viewMatrix) * -cwNw;
          streetIrr += directionalLights[0].color * max(dot(facing, directionalLights[0].direction), 0.0);
        }
      #endif
      vec3 cwRefl = cwStreetRefl(vCwP, cwNw, streetIrr, cwHit);
      float cwFr = 0.04 + 0.96 * pow(1.0 - clamp(dot(normalize(cameraPosition - vCwP), cwNw), 0.0, 1.0), 5.0);
      #ifdef CHI_WINDOW_GLASS
        if (uCwGlass) {
          // T-4715. Both faces of a clear sheet return light. Sum successive
          // internal bounces, then let only the remainder reach the room.
          cwFr = 2.0 * cwFr / (1.0 + cwFr);
          float pass = 1.0 - cwGlass * cwFr;
          reflectedLight.indirectDiffuse *= pass;
          reflectedLight.directDiffuse *= pass;
          totalEmissiveRadiance *= pass;
        }
      #endif
      reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, cwRefl * cwFr, cwHit * cwGlass);
    }
    reflectedLight.indirectSpecular *= mix(1.0, cwAo, 0.6);
  }
  #endif`;

const patched = new WeakSet();

const VERT = `
varying vec3 vCwP;
varying vec3 vCwN;
varying vec4 vCwId;
varying vec2 vCwO;   // T-4632: where the face's building is anchored (an instance's origin), far off for what is no instance
uniform float uCwGround;
uniform vec3 uCwMatch;
float cwHash(vec3 q) { return fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
`;

function vertexBody(atlas) {
  return `
  {
    vec4 cwW = vec4(transformed, 1.0);
    vec3 cwNo = objectNormal;
    vCwO = vec2(1.0e9);
    #ifdef USE_INSTANCING
      cwW = instanceMatrix * cwW;
      cwNo = mat3(instanceMatrix) * cwNo;
      vCwO = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
    #endif
    cwW = modelMatrix * cwW;
    vCwP = cwW.xyz;
    vCwN = normalize(mat3(modelMatrix) * cwNo);
    // the building's own seed: its tint, as the near and far tiers both carry it (bytes); a detail
    // front's wall wears that tint times its family's match, so it divides the match back out (T-4144)
    vec3 cwC = vec3(0.5);
    #if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)
      cwC = clamp(vColor.rgb / uCwMatch, 0.0, 1.0);
    #endif
    float cwSeed = cwHash(floor(cwC * 255.0 + 0.5));
    float cwRow = -1.0, cwCol = -1.0, cwRoof = 0.0;
    ${atlas ? `
    #ifdef USE_MAP
      vec2 cwCell = floor(vMapUv * 8.0);
      cwRow = cwCell.y; cwCol = cwCell.x;
      if (cwRow > 3.5 && cwRow < 4.5 && cwCol < 2.5) cwRoof = cwCol + 1.0;
      // a frame front with no blinds: its shuttered window cell becomes the plain sash
      if (abs(cwRow - ${ROW.timber}.0) < 0.5 && abs(cwCol - ${FRAME_SHUTTERED_COL}.0) < 0.5 && fract(cwSeed * 13.7) < ${PLAIN_SASH_SHARE.toFixed(3)}) {
        float cwShift = (${FRAME_PLAIN_COL}.0 - ${FRAME_SHUTTERED_COL}.0) * 0.125;
        vMapUv.x += cwShift;
        #ifdef USE_NORMALMAP
          vNormalMapUv.x += cwShift;
        #endif
        #ifdef USE_AOMAP
          vAoMapUv.x += cwShift;
        #endif
        #ifdef USE_METALNESSMAP
          vMetalnessMapUv.x += cwShift;
        #endif
        #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv.x += cwShift;
        #endif
        cwCol = ${FRAME_PLAIN_COL}.0;
      }
    #endif` : ''}
    vCwId = vec4(cwSeed, cwRow, cwCol, cwRoof);
    ${atlas ? FR_VERT_BODY : ''}
  }`;
}

/**
 * T-4075: the held interiors' ground floors. The kit's business blocks stand on a stone base whose
 * top (0.3 m up in commercial_3) covers the whole footprint, so a ground floor laid at the base
 * (interiors/lib/door.mjs) was drawn over by it: the shop's boards under a sunlit slab, white at
 * the room's exposure. While a building is held (interior-entry.js groundCut), every flat face of
 * the town's buildings a hand's breadth to half a metre over its ground floor, inside its walls,
 * is dropped. Its walls and the street's step stay, as do sills higher up.
 * A neighbour's stone plinth stands 4 cm proud of its own outline (generators/city_context_emit.py),
 * so across a party line it stood a centimetre inside the room's party wall, drawn 3 cm in
 * (interiors/lib/assemble.mjs PARTY_INSET_M), and read as a pale skirting along it. So the town's
 * walls are dropped too where they stand more than HOLD_WALL.in_m inside a held building's outline,
 * in HOLD_WALL.band_m over its ground floor: the cut's outline (inset GROUND_CUT_INSET_M, 5 cm)
 * grown by HOLD_WALL.grow_m, and only a wall facing into the room from the side it is nearest. The
 * building's own walls stand on its outline, and its reveals face along it: they stay.
 * T-4632 (the walkthrough audit, 2026-12-24: a white "table top" in a Michigan Avenue house, and the
 * sky in its kitchen's corner): a neighbour is not only its plinth. The rowhouse next door laid its
 * stone steps 0.4 m through the house's wall, 0.8 to 0.97 m over its floor, sunlit and white at the
 * room's exposure; the stable behind stood a centimetre inside the kitchen's back wall, its painted
 * window where the plaster should be, from 1.2 m up. No band or facing tells such a piece from the
 * held building's own (a shop kit's recessed front stands half a metre inside its outline), but
 * where it is anchored does: every kit building is an instance set down at its plan's middle, which
 * is the cut's. So a face of an instance anchored more than HOLD_OTHER.own_m from a cut's middle is
 * another building's, and is dropped wherever it stands inside the held outline or within 2 mm
 * of it (HOLD_OTHER.in_m: a wall with a window in it is drawn on the outline itself, and a
 * neighbour's wall 3 mm inside it still showed, a hand's breadth of sky by the corner; the cut's
 * outline grown by HOLD_OTHER.grow_m), whichever way it faces, from the walls'
 * band's foot up to the cut's `top_y` (interior-entry.js: the held building's eave).
 * A neighbour's wall further outside the line stays, the wall a window there looks at; the held
 * building's own shell and the detailed fronts (not instances) are cut as before, but for one
 * thing: a raised house (the timber house's floor 0.51 m up, a rowhouse's 1.36 m) stands on a slab
 * whose top is its ground floor's own height, which the band, from a hand's breadth up, left; level
 * with the boards, it won the depth test in steps a few metres from the eye (the same audit's white
 * kitchen floor, seen through a doorway). The band starts 2 cm under the floor.
 */
export const HOLD_CUT_MAX = 4;
export const HOLD_CUT_BAND_M = [-0.02, 0.5];
export const HOLD_WALL = { in_m: 0.02, grow_m: -0.018, band_m: [-0.1, 1.2] };
/** T-4632: another building's faces inside a held outline (see above), in metres. */
export const HOLD_OTHER = { in_m: -0.002, grow_m: 0.004, own_m: 0.5 };
/** T-4075 (critic round 1, a white line along the shop's skirting): a flat face is dropped out to the
 *  building's outline, the cut's outline (inset GROUND_CUT_INSET_M) grown back by this much. At the
 *  inset alone (then 5 cm) the base's top kept a band round the room, standing out past the skirting. */
export const HOLD_FLAT_GROW_M = 0.002;
/** T-4529 (a white line along the skirting again, in the Second Presbyterian and the Water Works): the
 *  town's yard and ground sheets are pulled to the eye, by more the flatter they are seen, so the strip
 *  just outside a held wall drew over its skirting's foot. They go this far beyond the outline too (m). */
export const HOLD_GROUND_GROW_M = 0.2;
/** Whether the point `q` is inside the cut a.xy, a.zw, b.xy, b.zw or within HOLD_GROUND_GROW_M of it
 *  (GLSL, for the ground sheets' own materials: street-surfaces-1871.js, landmarks.js). */
export const HOLD_GROUND_GLSL = `bool chiInHeld(vec4 a, vec4 b, vec2 q) {
  float s = (a.z - a.x) * (b.y - a.w) - (a.w - a.y) * (b.x - a.z) >= 0.0 ? 1.0 : -1.0;
  vec2 e1 = a.zw - a.xy, e2 = b.xy - a.zw, e3 = b.zw - b.xy, e4 = a.xy - b.zw;
  vec4 d = s * vec4(
    (e1.x * (q.y - a.y) - e1.y * (q.x - a.x)) / max(length(e1), 1e-4),
    (e2.x * (q.y - a.w) - e2.y * (q.x - a.z)) / max(length(e2), 1e-4),
    (e3.x * (q.y - b.y) - e3.y * (q.x - b.x)) / max(length(e3), 1e-4),
    (e4.x * (q.y - b.w) - e4.y * (q.x - b.z)) / max(length(e4), 1e-4));
  return min(min(d.x, d.y), min(d.z, d.w)) >= -${HOLD_GROUND_GROW_M.toFixed(3)};
}`;
const holdCut = {
  quads: { value: Array.from({ length: HOLD_CUT_MAX * 2 }, () => new THREE.Vector4()) },
  floors: { value: new Array(HOLD_CUT_MAX).fill(0) },
  tops: { value: new Array(HOLD_CUT_MAX).fill(0) },
  count: { value: 0 },
};
/**
 * `cuts` as interior-entry.js groundCut hands them: { pts: four [e, n], floor_y, top_y? }, [] for
 * none. Without a `top_y` a cut reaches no higher than the walls' first band (as before T-4632).
 */
export function setHoldCut(cuts = []) {
  const use = (Array.isArray(cuts) ? cuts : []).filter((c) => c?.pts?.length === 4 && Number.isFinite(c.floor_y)).slice(0, HOLD_CUT_MAX);
  use.forEach((c, i) => {
    const xz = c.pts.map(([e, n]) => [e, -n]);
    holdCut.quads.value[2 * i].set(xz[0][0], xz[0][1], xz[1][0], xz[1][1]);
    holdCut.quads.value[2 * i + 1].set(xz[2][0], xz[2][1], xz[3][0], xz[3][1]);
    holdCut.floors.value[i] = c.floor_y;
    holdCut.tops.value[i] = Math.max(c.floor_y + HOLD_WALL.band_m[1], Number.isFinite(c.top_y) ? c.top_y : -Infinity);
  });
  holdCut.count.value = use.length;
  return use.length;
}
export const holdCutState = holdCut;

const FRAG = `
uniform vec4 uCwHoldCut[${HOLD_CUT_MAX * 2}];
uniform float uCwHoldY[${HOLD_CUT_MAX}];
uniform float uCwHoldTop[${HOLD_CUT_MAX}];
uniform float uCwHoldN;
uniform sampler2D uCwGrime;
uniform sampler2D uCwSoot;
uniform vec4 uCwSootBox;
uniform float uCwGround;
uniform float uCwFamily;
varying vec3 vCwP;
varying vec3 vCwN;
varying vec4 vCwId;
varying vec2 vCwO;   // T-4632: where the face's building is anchored (an instance's origin), far off for what is no instance
float cwNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  vec2 k = vec2(127.1, 311.7);
  float a = fract(sin(dot(i, k)) * 43758.5453), b = fract(sin(dot(i + vec2(1.0, 0.0), k)) * 43758.5453);
  float c = fract(sin(dot(i + vec2(0.0, 1.0), k)) * 43758.5453), d = fract(sin(dot(i + vec2(1.0, 1.0), k)) * 43758.5453);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
/** T-4179: the district's smoke at a point, 0.5 (the outskirts) to 1.3 (the business district). */
float cwSmokeAt(vec3 p) {
  float d = uCwSootBox.z > 0.0 ? texture2D(uCwSoot, (vec2(p.x, -p.z) - uCwSootBox.xy) * uCwSootBox.zw).r : 0.5;
  return 0.42 + 0.88 * d;
}
/** T-4627: how hard the district's frame houses are kept at a point, 0.3 (the avenues) to 1. */
float cwWearAt(vec3 p) {
  return uCwSootBox.z > 0.0 ? texture2D(uCwSoot, (vec2(p.x, -p.z) - uCwSootBox.xy) * uCwSootBox.zw).g : ${DISTRICT_WEAR.city.toFixed(2)};
}
/** T-4180: what a pane mirrors where its reflected ray meets the street: the fronts across it (about
 *  CW_ACROSS_M off, storeys of windows to a ragged cornice) or the roadway; hit 0 where it clears
 *  them (the sky, left to the environment). irr is the light the pane itself receives. */
#ifdef CHI_WINDOW_GLASS
uniform bool uCwGlass;
#endif
vec3 cwStreetRefl(vec3 p, vec3 n, vec3 irr, out float hit) {
  hit = 0.0;
  vec3 v = normalize(p - cameraPosition);
  vec3 r = reflect(v, n);
  #ifdef CHI_WINDOW_GLASS
    if (uCwGlass && abs(n.y) < 0.5) {
      // Small, world-locked variations in sheet slope bend the reflected
      // street, leaving the view through the glass and all geometry alone.
      vec3 tangent = vec3(n.z, 0.0, -n.x);
      float x = dot(p, tangent);
      vec2 slope = sin(vec2(8.2 * x + 1.4 * p.y, 4.2 * p.y - 1.5 * x))
                 + 0.27 * sin(vec2(21.0 * x - p.y, 15.0 * p.y + 3.1 * x));
      float strength = 0.0035 * (1.0 - smoothstep(6.0, 18.0, distance(p, cameraPosition)));
      r = reflect(v, normalize(n + strength * (slope.x * tangent + vec3(0.0, slope.y, 0.0))));
    }
  #endif
  float away = dot(r, n);
  if (away < 0.02 || abs(n.y) > 0.5) return vec3(0.0);
  float tf = ${CW_ACROSS_M.toFixed(1)} / max(away, 0.06);
  float tg = r.y < -0.001 ? (uCwGround - p.y) / r.y : 1e6;
  if (tg > 0.0 && tg < tf) {
    // the roadway: mud and planks, darker for the street's own shadow
    hit = 1.0;
    vec2 g = (p + r * tg).xz;
    return vec3(0.075, 0.062, 0.048) * (0.75 + 0.5 * cwNoise(g * 0.4)) * irr * RECIPROCAL_PI;
  }
  vec3 h = p + r * tf;
  vec2 side = vec2(-n.z, n.x);
  float along = dot(h.xz, side), up = h.y - uCwGround;
  float bay = floor(along / 7.5);
  float top = 9.0 + 9.0 * cwNoise(vec2(bay * 1.7, 3.1));
  // the cornice's ragged line, softened so the sky does not cut in a stair
  hit = 1.0 - smoothstep(top - 0.6, top + 0.6, up);
  if (hit <= 0.0) return vec3(0.0);
  float tone = cwNoise(vec2(bay * 2.3, 0.7));
  vec3 wall = mix(vec3(0.15, 0.085, 0.06), vec3(0.2, 0.18, 0.15), step(0.6, tone)) * (0.8 + 0.3 * cwNoise(vec2(along, up) * 0.5));
  // windows: storeys about 4 m, sash about every 2.5 m; the shops' wide glass below 4 m
  float fx = fract(along / 2.5), fy = fract(up / 4.0);
  float win = up < 4.0 ? step(0.08, fx) * step(0.25, fy) * step(fy, 0.92)
    : step(0.3, fx) * step(fx, 0.7) * step(0.25, fy) * step(fy, 0.85);
  vec3 c = mix(wall, vec3(0.012, 0.012, 0.014), win * 0.9);
  #ifdef CHI_WINDOW_GLASS
    if (uCwGlass) {
      // Give the existing stand-in fronts a cornice, sills and recesses.
      // Their rooms use the town's current lamp tint and occupancy share.
      float sill = abs(fy - 0.23);
      float trim = max(1.0 - smoothstep(0.008, 0.034, sill), smoothstep(top - 0.65, top - 0.3, up));
      float jamb = min(fx, 1.0 - fx);
      c *= 1.0 + 0.7 * trim - 0.42 * (1.0 - smoothstep(0.012, 0.055, jamb));
      vec2 opening = floor(vec2(along / 2.5, up / 4.0));
      float lit = 1.0 - step(uFrShare, frHash(vec3(opening, 31.0)));
      // The clear openings of the opposing shopfronts are brighter than
      // the whole-window average used for far buildings.
      float roomLight = mix(0.24, ${FAR_GLOW.toFixed(3)}, step(4.0, up));
      vec3 glow = uFrLamp * (uFrOn * uFrGlow * lit * win * roomLight);
      return c * irr * RECIPROCAL_PI * 1.3 + glow;
    }
  #endif
  return c * irr * RECIPROCAL_PI * 1.3;
}
/** T-4144: what a pane shows: goods on shelves, a blind part way down, lace, or the dark room. */
vec3 cwDarkRoom(vec2 l, float s2) {
  // the room behind: dark, warmer toward the floor
  return mix(vec3(0.012, 0.012, 0.013), vec3(0.03, 0.02, 0.013), l.y) * (0.7 + 0.6 * s2);
}
/** T-4077: and over the room behind it (fake-rooms-1871.js), the pane's dressing as before.
 *  T-4855: clear glass passes the light of the room. Goods catch a little of it on their faces. */
${SW_FRAG}
vec3 cwPaneContent(vec2 l, float s1, float s2, float shop, float grain, vec3 room, float lamp, inout vec3 night) {
  vec3 c = room, spill = vec3(0.0);
  float keep = 1.0;
  // T-4180: a shop window is dressed for its trade (shop-windows-1871.js): its show rides s1's bins
  // (a detail front's green from its trade, a stand-in's from its seed); show 0, an office's, keeps a blind
  float swKind = floor(clamp(s1, 0.0, 0.999) * ${SHOW_BINS}.0);
  if (shop > 0.5 && swKind > 0.5) {
    c = swShow(l, swKind > 9.5 ? 1.0 : swKind, s2, grain, room, lamp, keep, spill);
  } else if (s1 < 0.72) {
    // a holland blind let part way down, its lath and pull at the foot
    float down = 0.18 + 0.62 * s2;
    float b = fract(s2 * 5.3 + s1 * 3.1);
    vec3 blind = b < 0.35 ? vec3(0.3, 0.25, 0.16) : b < 0.6 ? vec3(0.07, 0.11, 0.065) : b < 0.8 ? vec3(0.34, 0.33, 0.29) : vec3(0.2, 0.13, 0.07);
    blind *= 0.85 + 0.15 * sin(l.y * 60.0) * 0.5 + 0.1 * grain;
    float on = 1.0 - step(down, l.y);
    float lath = step(down - 0.025, l.y) * (1.0 - step(down + 0.005, l.y));
    c = mix(room, blind, on);
    c = mix(c, vec3(0.05, 0.035, 0.02), lath);
    keep = (1.0 - on) * (1.0 - lath);
  } else if (shop < 0.5 && s1 < 0.88) {
    // lace at an upper window: pale panels either side, patterned
    float side = smoothstep(0.42, 0.3, abs(l.x - 0.5)) ;
    float lace = 0.6 + 0.4 * step(0.5, fract(l.x * 40.0 + floor(l.y * 30.0) * 0.5)) * step(0.4, fract(l.y * 30.0));
    c = mix(vec3(0.34, 0.33, 0.3) * lace, room, side);
    keep = side + (1.0 - side) * 0.25;
  }
  night = night * keep + spill;
  return c;
}
`;

function fragmentBody(atlas, front, family, bump) {
  return `
  {
    vec3 cwN = normalize(vCwN);
    float cwUp = abs(cwN.y);
    float cwWall = 1.0 - smoothstep(0.45, 0.7, cwUp);
    ${atlas ? `
    // T-4077: an opening's size in metres, from the cell's own derivatives (taken here, where every
    // fragment of a quad runs, before any branch)
    vec2 frM = vec2(1.0);
    #ifdef USE_MAP
      frM = frMetric(vCwP, fract(vMapUv * 8.0), cwN);
    #endif` : ''}
    if (uCwHoldN > 0.5) {
      bool cwFlat = cwUp > 0.9;
      // a wall counts a few centimetres nearer the outline than a flat face (HOLD_WALL)
      float cwGrow = cwFlat ? ${HOLD_FLAT_GROW_M.toFixed(3)} : ${HOLD_WALL.grow_m.toFixed(3)};
      for (int i = 0; i < ${HOLD_CUT_MAX}; i++) {
        if (float(i) >= uCwHoldN) break;
        float cwHh = vCwP.y - uCwHoldY[i];
        // T-4632: another building's face (an instance anchored away from this cut's middle) goes whole
        // inside the outline, from the walls' band's foot to the cut's top
        bool cwOther = vCwO.x < 1.0e8 && distance(vCwO, 0.25 * (uCwHoldCut[2 * i].xy + uCwHoldCut[2 * i].zw + uCwHoldCut[2 * i + 1].xy + uCwHoldCut[2 * i + 1].zw)) > ${HOLD_OTHER.own_m.toFixed(2)}
          && cwHh > ${HOLD_WALL.band_m[0].toFixed(2)} && vCwP.y < uCwHoldTop[i];
        if (!cwOther && cwFlat && (cwHh < ${HOLD_CUT_BAND_M[0].toFixed(2)} || cwHh > ${HOLD_CUT_BAND_M[1].toFixed(2)})) continue;
        if (!cwOther && !cwFlat && (cwHh < ${HOLD_WALL.band_m[0].toFixed(2)} || cwHh > ${HOLD_WALL.band_m[1].toFixed(2)})) continue;
        vec4 cwAB = uCwHoldCut[2 * i]; vec4 cwCD = uCwHoldCut[2 * i + 1];
        vec2 cwQ = vCwP.xz;
        float k1 = (cwAB.z - cwAB.x) * (cwQ.y - cwAB.y) - (cwAB.w - cwAB.y) * (cwQ.x - cwAB.x);
        float k2 = (cwCD.x - cwAB.z) * (cwQ.y - cwAB.w) - (cwCD.y - cwAB.w) * (cwQ.x - cwAB.z);
        float k3 = (cwCD.z - cwCD.x) * (cwQ.y - cwCD.y) - (cwCD.w - cwCD.y) * (cwQ.x - cwCD.x);
        float k4 = (cwAB.x - cwCD.z) * (cwQ.y - cwCD.w) - (cwAB.y - cwCD.w) * (cwQ.x - cwCD.z);
        // each corner's turn gives the outline's sense; a point's distance in from each side, signed
        float cwS = (cwAB.z - cwAB.x) * (cwCD.y - cwAB.w) - (cwAB.w - cwAB.y) * (cwCD.x - cwAB.z) >= 0.0 ? 1.0 : -1.0;
        vec2 cwE1 = cwAB.zw - cwAB.xy, cwE2 = cwCD.xy - cwAB.zw, cwE3 = cwCD.zw - cwCD.xy, cwE4 = cwAB.xy - cwCD.zw;
        vec4 cwD = cwS * vec4(k1 / max(length(cwE1), 1e-4), k2 / max(length(cwE2), 1e-4), k3 / max(length(cwE3), 1e-4), k4 / max(length(cwE4), 1e-4));
        float cwIn = min(min(cwD.x, cwD.y), min(cwD.z, cwD.w));
        if (cwOther && cwIn >= ${(-HOLD_OTHER.grow_m).toFixed(3)}) discard;
        if (cwIn < -cwGrow) continue;
        if (cwFlat) discard;
        // a wall only where it faces into the room from its nearest side: a neighbour's plinth across
        // the party line, never the reveal of a doorway or a shop's recess, which face along it
        vec2 cwE = cwIn == cwD.x ? cwE1 : cwIn == cwD.y ? cwE2 : cwIn == cwD.z ? cwE3 : cwE4;
        vec2 cwInward = cwS * vec2(-cwE.y, cwE.x) / max(length(cwE), 1e-4);
        if (dot(normalize(cwN.xz + 1e-5), cwInward) > 0.7) discard;
      }
    }
    // the face's own plane: along it and up it on a wall, the ground plane on a roof
    vec2 cwPl = cwUp > 0.7 ? vCwP.xz : vec2(abs(cwN.x) > abs(cwN.z) ? vCwP.z : vCwP.x, vCwP.y);
    // Snapped: a varying the same at every corner still comes back a few parts in ten million apart
    // from pixel to pixel, and a hash of it is then a different number at each: the shop windows'
    // goods and the frame walls' boards broke up into black and white specks.
    float cwSeed = floor(vCwId.x * 4096.0 + 0.5) / 4096.0;
    // the wear tile is 256 px and comes round again: each tap is turned off the wall's own axes and
    // starts elsewhere on every building, so it never falls in step with the bays or the next front
    vec2 cwOff = vec2(fract(cwSeed * 57.31), fract(cwSeed * 23.93));
    vec4 cwB = texture2D(uCwGrime, mat2(0.8, 0.6, -0.6, 0.8) * cwPl * 0.061 + cwOff);
    vec4 cwF = texture2D(uCwGrime, mat2(0.6, -0.8, 0.8, 0.6) * cwPl * 0.47 + cwOff.yx);
    vec4 cwS = texture2D(uCwGrime, cwPl * vec2(0.17, 0.083) + cwOff.yx * 3.0 + 0.71);
    // most fronts are kept, a few are old: the square leans the draw to the clean end
    float cwAge = fract(cwSeed * 7.31);
    cwAge = 0.12 + 0.88 * cwAge * cwAge;
    float cwFam = ${front ? 'uCwFamily' : 'vCwId.y < 3.5 ? vCwId.y : -1.0'};
    // T-4179: the district's coal smoke, and the street's band (heaviest at the foot, gone by 2.5 to 4 m)
    float cwSmoke = cwSmokeAt(vCwP);
    float cwHt = vCwP.y - uCwGround;
    float cwBand = 1.0 - smoothstep(0.25, 0.7 + 2.6 * cwB.r * cwB.r, cwHt);
    // T-4180: contact: the sky's light falls off toward a wall's foot (half the sky shut out by the
    // street and the wall), more where the wall stands taller over it; a soffit sees no sky at all
    cwAo = cwWall > 0.0 ? mix(${CW_AO.foot.toFixed(2)}, 1.0, smoothstep(0.0, 1.2 + 0.4 * cwB.r, cwHt) * (0.85 + 0.15 * smoothstep(0.0, 3.0, cwHt))) : 1.0;
    cwAo *= mix(1.0, ${CW_AO.soffit.toFixed(2)}, smoothstep(0.6, 0.9, -cwN.y));
    vec3 cwT = diffuseColor.rgb;
    vec3 cwTint = vec3(1.0);
    #if defined(USE_COLOR)
      cwTint = max(vColor.rgb, vec3(0.04));
    #endif
    ${closeBody({ atlas, family, bump })}
    ${atlas ? `
    if (vCwId.w > 0.5) {
      // a roof: its own material and colour, not the walls' tint
      vec3 cwR = cwT / cwTint;
      float v = fract(cwSeed * 5.17);
      vec3 k = vec3(1.0);
      if (vCwId.w > 2.5) {
        float lum = dot(cwR, vec3(0.2126, 0.7152, 0.0722));
        if (v < 0.4) k = vec3(3.1, 3.05, 3.15);                    // tar and gravel, the gravel's grey
        else if (v < 0.68) k = vec3(1.55, 1.5, 1.45);              // tar, gone brown-black
        else if (v < 0.86) { cwR = vec3(lum) * vec3(3.0, 1.7, 1.0); }  // tin, red-oxide paint under soot (T-4613: was a clean red, crimson from the air)
        else { cwR = vec3(lum) * vec3(3.2, 3.25, 3.25); }           // tin, grey paint or bare
      } else if (vCwId.w > 1.5) {
        k = mix(vec3(0.9, 0.88, 0.84), vec3(1.32, 1.3, 1.28), v);  // shingles: brown to silvered grey
      } else {
        k = v < 0.34 ? vec3(0.92, 0.97, 1.08) : v < 0.67 ? vec3(1.04, 0.95, 1.03) : vec3(0.95, 1.01, 0.95);
      }
      cwR *= k * (0.84 + 0.32 * cwB.r) * (0.94 + 0.12 * cwF.g);
      diffuseColor.rgb = cwR;
    } else` : ''} if (cwWall > 0.0) {
      vec3 cwC = cwT;
      ${atlas ? `
      // a frame front's blinds, painted building by building
      if (abs(vCwId.y - ${ROW.timber}.0) < 0.5 && abs(vCwId.z - ${FRAME_SHUTTERED_COL}.0) < 0.5) {
        #ifdef USE_MAP
          vec2 cwL = fract(vMapUv * 8.0);
          float cwInX = step(0.19, cwL.x) * step(cwL.x, 0.31) + step(0.69, cwL.x) * step(cwL.x, 0.81);
          float cwInY = step(0.2, cwL.y) * step(cwL.y, 0.8);
          vec3 cwTx = cwT / cwTint;
          float cwLum = dot(cwTx, vec3(0.2126, 0.7152, 0.0722));
          if (cwInX * cwInY > 0.5 && cwLum < 0.2) {
            float s = fract(cwSeed * 3.71);
            vec3 cwPaint = s < 0.3 ? vec3(0.035, 0.07, 0.04) : s < 0.5 ? vec3(0.022, 0.027, 0.022)
              : s < 0.7 ? vec3(0.02, 0.06, 0.035) : s < 0.85 ? vec3(0.07, 0.04, 0.025) : vec3(0.08, 0.09, 0.075);
            cwC = cwPaint * (cwLum / 0.07) * (0.85 + 0.3 * cwF.g);
          }
        #endif
      }` : ''}
      float cwLumC = dot(cwC, vec3(0.2126, 0.7152, 0.0722));
      // a broad blotch of age and repair
      cwC *= 1.0 + (cwB.r - 0.5) * 0.2 * cwAge;
      float cwH = vCwP.y - uCwGround;
      if (cwFam > 0.5 && cwFam < 1.5) {
        // frame: the paint keeps its colour (a little more of it than the kit's pale tint shows) and
        // chalks paler with age; here and there, low down most, it has worn thin to the grey boards
        cwC = max(mix(vec3(cwLumC), cwC, 1.3), vec3(0.0));
        cwC = mix(cwC, mix(cwC, vec3(cwLumC), 0.45) * 1.05, 0.28 * cwAge);
        float cwWear = smoothstep(0.74 - 0.07 * cwAge, 0.82 - 0.07 * cwAge, cwF.r * 0.45 + cwS.a * 0.35 + cwS.g * 0.2)
          * (0.3 + 0.7 * cwAge) * (0.45 + 0.55 * (1.0 - smoothstep(0.5, 4.0, cwH)));
        cwC = mix(cwC, cwC * vec3(0.74, 0.7, 0.63) * (0.9 + 0.2 * cwF.g), cwWear * 0.55);
        cwC *= 1.0 - 0.16 * cwRunsAt(vec2(cwPl.x, cwH), cwSeed, cwAge, cwF.g) * cwSmoke;
        // T-4179: the white lead greys under the smoke, in blotches, more where the district burns more coal
        cwC = mix(cwC, vec3(dot(cwC, vec3(0.2126, 0.7152, 0.0722))) * vec3(0.84, 0.82, 0.78), clamp(0.24 * (0.4 + 0.6 * cwAge) * cwSmoke * (0.5 + 0.5 * cwB.r), 0.0, 0.5));
        // T-4627: the working streets. What is painted here (the boards and the trim, not the glass,
        // the blinds or the door) is told by the sheet's own lightness under the tint.
        float cwPoor = cwWearAt(vCwP);
        float cwPainted = smoothstep(0.3, 0.5, dot(cwT / cwTint, vec3(0.2126, 0.7152, 0.0722)));
        // the boards, course by course (about 10 cm to the weather, the photographed siding's own), each its own grey, broken at the butts
        float cwCourse = floor((uCwGround - vCwP.y) * 10.0 - 0.047);
        float cwBoard = frHash(vec3(cwCourse, floor(cwPl.x * 0.3 + 5.0 * frHash(vec3(cwCourse, 3.0, 7.0))), 11.0));
        // (linear light: about 125, 115, 100 of 255 on the screen)
        vec3 cwGrey = vec3(0.2, 0.172, 0.14) * (0.7 + 0.5 * cwBoard) * (0.82 + 0.36 * cwS.g) * (1.0 - 0.25 * smoothstep(0.45, 0.85, cwS.b));
        // one house in a few here never had paint, or lost it years since: bare boards gone grey
        float cwBare = step(fract(cwSeed * 23.17), 0.4 * cwPoor - 0.16);
        // on the rest the white lead is dingy, and gone in broad patches to the grey boards: low down,
        // under the eaves' drip, and where the weather beats
        float cwGone = smoothstep(0.62 - 0.2 * cwPoor * cwAge, 0.74 - 0.2 * cwPoor * cwAge, cwB.g * 0.5 + cwF.r * 0.3 + cwS.a * 0.2 + 0.16 * (cwBoard - 0.5))
          * clamp(1.7 * cwPoor - 0.45, 0.0, 1.0) * (0.35 + 0.65 * cwAge);
        cwC = mix(cwC, vec3(dot(cwC, vec3(0.2126, 0.7152, 0.0722))) * vec3(0.5, 0.47, 0.41), cwPainted * clamp(0.5 * cwPoor - 0.15, 0.0, 0.4) * (0.45 + 0.55 * cwAge));
        cwC = mix(cwC, cwGrey, cwPainted * max(cwBare * 0.92, cwGone * 0.6));
        // a board or two let in new where the old rotted: raw pine, not yet painted or greyed
        vec2 cwPatchAt = cwPl * vec2(0.42, 1.75) + vec2(cwSeed * 37.0, cwSeed * 11.0);
        vec2 cwPatchIn = fract(cwPatchAt);
        float cwPatch = step(1.0 - 0.035 * cwPoor, frHash(vec3(floor(cwPatchAt), cwSeed * 91.0)))
          * step(0.12, cwPatchIn.x) * step(cwPatchIn.x, 0.88) * step(0.1, cwPatchIn.y) * step(cwPatchIn.y, 0.9) * step(0.45, cwPoor);
        cwC = mix(cwC, vec3(0.34, 0.25, 0.15) * (0.85 + 0.3 * cwBoard), cwPainted * cwPatch * 0.7);
      } else if (cwFam > -0.5 && cwFam < 2.5 || cwFam > 3.5) {
        // no two yards burned the same clay: a brick front leans to the red, the salmon or the brown
        if (cwFam < 0.5) cwC *= mix(vec3(1.16, 0.9, 0.8), vec3(0.92, 1.02, 1.04), fract(cwSeed * 19.7)) * (0.86 + 0.3 * fract(cwSeed * 41.3));
        // masonry: soft-coal smoke, heavier the higher the wall stands (T-4144), and its runs down the face
        // T-4179: the smoke greys and dulls the masonry's own colour (the red brick most), by district
        float cwSoot = clamp(cwSmoke * (0.25 + 0.75 * cwAge) * (0.13 + 0.09 * smoothstep(3.0, 16.0, cwH)) * (0.35 + 1.3 * smoothstep(0.3, 0.8, cwB.r)), 0.0, ${CW_WEAR.soot.toFixed(2)});
        cwC = mix(cwC, vec3(dot(cwC, vec3(0.2126, 0.7152, 0.0722))) * vec3(1.02, 0.97, 0.9), clamp(0.27 * cwSmoke * (0.3 + 0.7 * cwAge), 0.0, ${CW_WEAR.grey.toFixed(2)}));
        if (cwFam > 1.5) cwC = mix(cwC, cwC * vec3(0.9, 0.86, 0.76), 0.5 * cwAge); // pale stone yellows and greys
        if (cwFam > 3.5) {
          // painted brick: the paint chalks, and flakes where the weather beats, the red brick showing
          float cwFlake = smoothstep(0.74 - 0.12 * cwAge, 0.8 - 0.12 * cwAge, cwF.r * 0.45 + cwF.a * 0.2 + cwB.g * 0.15 + cwB.r * 0.2);
          cwC = mix(cwC, vec3(cwLumC) * 1.04, 0.25 * cwAge);
          cwC = mix(cwC, vec3(0.3, 0.13, 0.08) * (0.8 + 0.4 * cwF.g), cwFlake * (0.15 + 0.6 * cwAge));
        }
        cwC *= 1.0 - cwSoot;
        // T-4626 (the walkthrough audit, 2026-12-24: "stone and brick fronts carry heavy vertical
        // streaks that read as weathered barn boards"): the photographs (ICHi-050225, Carbutt's Lake
        // Street) show a front's stone and brick whole, the smoke lying on it in broad washes, and a
        // run only here and there: below a sill, a leaking gutter or a cornice's end.
        cwC *= 1.0 - ${CW_RUNS.wash.toFixed(2)} * (0.4 + 0.6 * cwAge) * cwSmoke * (0.35 + 0.65 * cwB.g) * (0.7 + 0.3 * cwF.r);
        cwC *= 1.0 - ${CW_RUNS.max.toFixed(2)} * cwSmoke * cwRunsAt(vec2(cwPl.x, cwH), cwSeed, cwAge, cwF.g);
      } else {
        cwC *= 1.0 - 0.12 * cwRunsAt(vec2(cwPl.x, cwH), cwSeed, cwAge, cwF.g);
      }
      // T-4179: the street's band: road dust, mud and the smoke that lies low, heaviest at the foot,
      // ragged at its top edge, and a blotched film of it a storey up
      cwC = mix(cwC, cwC * vec3(0.6, 0.54, 0.46) * (0.85 + 0.3 * cwF.g), clamp(cwBand * (0.3 + 0.3 * cwAge) * cwSmoke, 0.0, ${CW_WEAR.band.toFixed(2)}) * (0.5 + 0.5 * cwB.g));
      // the street's mud, splashed up the lowest metre
      float cwMud = (1.0 - smoothstep(0.04, 0.2 + 0.7 * cwF.r * cwB.r + 0.25 * cwF.g, cwH)) * (0.4 + 0.35 * cwAge);
      cwC = mix(cwC, cwC * vec3(0.48, 0.42, 0.34), cwMud);
      ${atlas ? `
      // T-4144: a dark pane of the kit's windows is glass, polished to take the sky
      if (vCwId.y < 3.5 || (vCwId.y > 4.5 && vCwId.y < 6.5)) {
        vec3 cwTx = cwT / cwTint;
        cwGlass = (1.0 - smoothstep(0.035, 0.06, dot(cwTx, vec3(0.2126, 0.7152, 0.0722)))) * step(cwTx.r, cwTx.b * 1.15);
        // close to, the glass is the drawn sash's own (wall-close-1871.js cwWindowAt)
        if (cwWin1 > 0.0) cwGlass = mix(cwGlass, cwPane1, cwWin1);
        #ifdef USE_MAP
          // the shop window bay's plate glass (the sheet's fourth column, its four facade rows) is furnished
          vec2 cwA = fract(vMapUv) * 8.0, cwAl = mix(fract(cwA), clamp(cwPaneAt, 0.0, 1.0), step(1e-4, cwWin1));
          float cwColA = floor(cwA.x);
          float cwShop = step(2.5, cwColA) * step(cwColA, 3.5);
          // T-4077: and every window of the near forms (the window, second window and shop cells)
          // shows the room its form's plans put behind it, lamplit at night (fake-rooms-1871.js)
          float cwWin = uFrOn > 0.5 ? step(0.5, cwColA) * step(cwColA, 1.5) + step(5.5, cwColA) * step(cwColA, 6.5) : 0.0;
          if (cwA.y < 4.0 && cwGlass > 0.0 && cwShop + cwWin > 0.5) {
            vec2 cwPaneL = cwShop > 0.5 ? vec2((cwAl.x - 0.1) / 0.8, clamp((cwAl.y - 0.2) / 0.6, 0.0, 1.0))
              : clamp(vec2((cwAl.x - 0.29) / 0.42, (cwAl.y - 0.19) / 0.6), 0.0, 1.0);
            // T-4180: the reveal's shadow on a pane set back in its wall
            float cwEdge = min(min(cwPaneL.x, 1.0 - cwPaneL.x), min(cwPaneL.y, 1.0 - cwPaneL.y));
            cwAo *= mix(1.0, mix(${CW_AO.reveal.toFixed(2)}, 1.0, smoothstep(0.0, 0.14, cwEdge)), cwGlass);
            float cwS1 = cwShop > 0.5 ? fract(cwSeed * 3.71) * 0.72 : 0.4 + 0.6 * fract(cwSeed * 3.71);
            float cwS2 = fract(cwSeed * 11.3);
            vec3 cwRoom = cwDarkRoom(cwPaneL, cwS2), frNight = vec3(0.0);
            float frLit = 0.0;
            if (uFrOn > 0.5) {
              float frWid;
              float frK = frNearKind(frWid);
              float frWs = frHash(vec3(cwSeed * 97.0, frWid, 3.1));
              if (frK < 0.0) { frK = frFallback(cwShop, floor(cwA.y), cwSeed); 
                // the draw is the window's, taken at its cell's middle: a grid laid on the wall cut
                // through windows, which showed half a blind beside half a lace curtain
                vec3 cwMid = vCwP + normalize(vec3(cwN.z, 0.0, -cwN.x) + vec3(1e-6, 0.0, 0.0)) * (0.5 - cwCellL.x) * frM.x + vec3(0.0, (0.5 - cwCellL.y) * frM.y, 0.0);
                frWs = frHash(vec3(cwSeed * 97.0, floor(cwMid.xz * 0.65 + 0.31)) + vec3(0.0, floor(cwMid.y * 0.65 + 0.31), 0.0)); }
              float frW = max(abs(frM.x) * ${ROOM.nearW.toFixed(3)}, ${ROOM.minW.toFixed(3)});
              float frLamp;
              vec3 frIn = frRoom(cwAl, frM, cwN, vCwP, vec4((frW - abs(frM.x)) * 0.5, 0.0, frW, abs(frM.y)), frK, step(0.5, fract(frWs * 7.7)), frLamp);
              cwRoom = frIn * uFrDay;
              frLit = uFrGlow * step(frWs, uFrShare);
              frNight = frIn * frLamp * uFrLamp * frLit;
              cwS1 = cwShop > 0.5 ? cwS1 : 0.4 + 0.6 * fract(frWs * 5.3);
              cwS2 = fract(frWs * 13.7);
            }
            vec3 cwIn = cwPaneContent(cwPaneL, cwS1, cwS2, cwShop, cwF.g, cwRoom, frLit, frNight);
            cwT = mix(cwT, cwIn * cwTint * 2.0, cwGlass);
            cwC = mix(cwC, cwIn * cwTint * 2.0, cwGlass);
            frEmit += frNight * cwGlass;
          } else if (uFrOn > 0.5 && vCwId.y > 4.5 && cwGlass > 0.0) {
            // a far form's pane: a lamplit room's mean glow at night, window by window
            frEmit += uFrLamp * (${FAR_GLOW.toFixed(3)} * cwGlass * uFrGlow * step(frHash(vec3(floor(vMapUv * 96.0), cwSeed)), uFrShare));
          }
        #endif
      }` : ''}
      diffuseColor.rgb = mix(cwT, cwC, cwWall);
    } else if (cwN.y > 0.6) {
      // T-4179: what faces up on a wall (a sill's top, a plinth's, a ledge's) holds the soot that falls
      // and the dust that blows, near black in the business district, and the street's mud at the foot
      vec3 cwC = mix(cwT, vec3(0.03, 0.026, 0.022) * (0.8 + 0.4 * cwF.g), clamp(0.5 * cwSmoke * (0.5 + 0.5 * cwB.r), 0.0, 0.8));
      diffuseColor.rgb = mix(cwC, cwC * vec3(0.55, 0.48, 0.38), cwBand * 0.5);
    }
  }`;
}

/** T-4144: the fronts' parts sheet: its panes glazed and furnished, the rest worn as the walls are. */
function partsBody() {
  return `
  {
    vec3 cwN = normalize(vCwN);
    float cwUp = abs(cwN.y);
    vec2 cwPl = cwUp > 0.7 ? vCwP.xz : vec2(abs(cwN.x) > abs(cwN.z) ? vCwP.z : vCwP.x, vCwP.y);
    vec4 cwB = texture2D(uCwGrime, mat2(0.8, 0.6, -0.6, 0.8) * cwPl * 0.061);
    vec4 cwF = texture2D(uCwGrime, mat2(0.6, -0.8, 0.8, 0.6) * cwPl * 0.47 + 0.37);
    vec4 cwS = texture2D(uCwGrime, cwPl * vec2(0.17, 0.083) + 0.71);
    float cwH = vCwP.y - uCwGround;
    vec2 cwCell = vec2(-1.0);
    vec2 cwL = vec2(0.0);
    #ifdef USE_MAP
      cwCell = floor(vMapUv * 4.0);
      cwL = fract(vMapUv * 4.0);
    #endif
    vec3 cwT = diffuseColor.rgb;
    vec3 cwK = vec3(1.0);
    #if defined(USE_COLOR)
      cwK = max(vColor.rgb, vec3(0.002));
    #endif
    float cwAge = cwNoise(vCwP.xz * 0.11 + 7.3);
    cwAge = 0.15 + 0.85 * cwAge * cwAge;
    float cwSmoke = cwSmokeAt(vCwP);
    float cwBand = 1.0 - smoothstep(0.25, 0.7 + 2.6 * cwB.r * cwB.r, cwH);
    // T-4077: a pane's size in metres, from the cell's own derivatives (before any branch)
    vec2 frM = frMetric(vCwP, cwL, cwN);
    if (cwCell.y < 0.5 && cwCell.x < 2.5) {
      // glazing: a pane's own two seeds ride its vertex colour's green and blue over its red (the
      // red is the front's char, city-fire.js, which scales all three alike)
      float cwChar = cwK.r;
      vec3 cwTx = cwT / cwK;
      float cwLum = dot(cwTx, vec3(0.2126, 0.7152, 0.0722));
      float cwPane = (1.0 - smoothstep(0.06, 0.1, cwLum)) * step(cwTx.r, cwTx.b * 1.1);
      float s1 = clamp((cwK.g / cwChar - 0.5) * 2.0, 0.0, 1.0), s2 = clamp((cwK.b / cwChar - 0.5) * 2.0, 0.0, 1.0);
      // (snapped, as the walls' seed is: these are hashed for the goods, the blind and the room;
      // the front writes them in steps of 1/1023, city-fronts.js glassColor)
      s1 = floor(s1 * 2046.0 + 0.5) / 2046.0; s2 = floor(s2 * 2046.0 + 0.5) / 2046.0;
      float cwShopP = step(cwCell.x, 0.5);
      vec3 cwRoom = cwDarkRoom(cwL, s2), frNight = vec3(0.0);
      float frLit = 0.0;
      if (uFrOn > 0.5) {
        // T-4077: the blue carries the room kind its form's table puts behind the pane (city-fronts.js
        // paneBlue), the blind's seed comes from the green's
        float frK = floor(s2 * ${PANE_KINDS}.0);
        float frWs = frHash(vec3(s1 * 131.0, s2 * 57.0, 1.0));   // the pane's own seeds: a grid on the wall cut through it
        if (frK > ${PANE_NONE}.0 - 0.5) frK = frFallback(1.0 - step(1.5, cwCell.x), uCwFamily, fract(s1 * 7.31));
        s2 = fract(s1 * 91.7 + 0.13);
        float frDoorish = step(0.5, cwCell.x) * step(cwCell.x, 1.5);
        float ow = abs(frM.x), oh = abs(frM.y);
        vec4 frBox = cwCell.x > 1.5
          ? vec4(0.0, ${ROOM.sashSill.toFixed(3)}, max(ow * ${ROOM.sashW.toFixed(3)}, ${ROOM.minW.toFixed(3)}), max(oh + ${ROOM.sashOver.toFixed(3)}, ${ROOM.minH.toFixed(3)}))
          : vec4(0.0, ${ROOM.shopSill.toFixed(3)} * (1.0 - frDoorish), max(ow + 1.2, 3.5), max(oh + ${ROOM.shopOver.toFixed(3)}, ${ROOM.shopMinH.toFixed(3)}));
        frBox.x = (frBox.z - ow) * 0.5;
        float frLamp;
        vec3 frIn = frRoom(cwL, frM, cwN, vCwP, frBox, frK, step(0.5, fract(frWs * 7.7)), frLamp);
        cwRoom = frIn * uFrDay;
        frLit = uFrGlow * step(frWs, uFrShare);
        frNight = frIn * frLamp * uFrLamp * frLit;
      }
      vec3 c = cwPaneContent(cwL, s1, s2, cwShopP, cwF.g, cwRoom, frLit, frNight);
      // T-4855. The diagonal reflections painted on fronts_parts are bright
      // enough to trip the dark-pane test. Backlit they became black stripes.
      // Recover transmission inside the two lights, clear of rails and stile.
      float transmission = cwPane;
      if (frLit > 0.0 && cwShopP > 0.5) {
        vec2 inset = abs(vec2(fract(cwL.x * 2.0), cwL.y) - vec2(0.5, 0.47));
        float clear = (1.0 - smoothstep(0.46, 0.49, inset.x)) * (1.0 - smoothstep(0.284, 0.30, inset.y));
        transmission = max(cwPane, clear * (1.0 - smoothstep(0.13, 0.2, cwLum)));
      }
      frEmit += frNight * transmission * cwChar;
      // T-4180: the reveal round a pane, and a shop door's recess, deeper still
      float cwEdge = min(min(cwL.x, 1.0 - cwL.x), min(cwL.y, 1.0 - cwL.y));
      cwAo = mix(1.0, mix(${CW_AO.reveal.toFixed(2)}, 1.0, smoothstep(0.0, 0.14, cwEdge)), cwPane) * (cwCell.x > 0.5 && cwCell.x < 1.5 ? ${CW_AO.door.toFixed(2)} : 1.0);
      cwGlass = cwPane;
      diffuseColor.rgb = mix(cwTx * cwChar, c * cwChar * 2.1, cwPane);
      // T-4776–79. Follow the actual lights of fronts_parts, including the
      // transom. The lower panel has a projecting bed and a sloping return.
      // Use the existing glass and grime samples and fade before the fine
      // lines alias. Preserve the char multiplier and night emission.
      float cwNear = 1.0 - smoothstep(7.0, 18.0, length(vViewPosition));
      if (cwNear > 0.0) {
        vec2 lightUV = vec2(fract(cwL.x * 2.0), cwL.y);
        vec2 rails = cwCell.x < 0.5 ? vec2(.168, .775) :
                     cwCell.x < 1.5 ? vec2(.26, .68) : vec2(.49, 1.0);
        vec2 borders = min(lightUV, 1.0 - lightUV);
        float bar = min(abs(cwL.y - rails.x), abs(cwL.y - rails.y));
        float shadow = (1.0 - smoothstep(.035, .14, min(borders.x, min(borders.y, bar) * 2.0))) * cwPane;
        float band = fract(cwL.x - .23 * cwL.y + .018 * cwF.g + .28 * s1);
        float glint = (1.0 - smoothstep(.03, .14, abs(band - .42))) * cwPane;
        vec3 cwLeaf = diffuseColor.rgb * (1.0 - .61 * shadow) + vec3(.015, .023, .031) * glint * cwChar;
        if (cwCell.x < 1.5) {
          // Dirt on the kick panel, deeper at grade. A cross-grained,
          // stepped rail between the glass and the recessed panel.
          float dirt = 1.0 - smoothstep(.02, .19 + .32 * cwF.r, cwH);
          cwLeaf *= mix(vec3(1.0), vec3(.52, .44, .36), dirt);
          float bead = cwL.y - rails.y;
          cwLeaf *= 1.0 + .58 * (1.0 - smoothstep(.002, .009, abs(bead - .01)))
                        - .43 * (1.0 - smoothstep(.003, .023, abs(bead - .026)));
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, cwLeaf, cwNear);
      }
    } else if (cwCell.y > 0.5 && cwCell.y < 1.5 && cwCell.x < 2.5 || cwCell.y > 2.5 && cwCell.y < 3.5 && cwCell.x < 1.5) {
      // iron, cornice and trim, canvas and boards: grime, soot higher up, rain runs, the street's mud
      float cwWall = 1.0 - smoothstep(0.45, 0.7, cwUp);
      vec3 c = cwT;
      float canvas = step(2.5, cwCell.y) * step(cwCell.x, 0.5);
      // T-4180: contact at the foot, and the underside of a hood or a cornice
      cwAo = mix(1.0, mix(${CW_AO.foot.toFixed(2)}, 1.0, smoothstep(0.0, 1.2 + 0.4 * cwB.r, cwH)), cwWall) * mix(1.0, ${CW_AO.soffit.toFixed(2)}, smoothstep(0.6, 0.9, -cwN.y));
      c *= 1.0 + (cwB.r - 0.5) * 0.35 * cwAge;
      // T-4179: the cream trim and the painted iron grey under the smoke like the walls they stand on
      c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))) * vec3(0.98, 0.95, 0.88), clamp(0.27 * cwSmoke * (0.3 + 0.7 * cwAge), 0.0, ${CW_WEAR.grey.toFixed(2)}) * (1.0 - canvas));
      c *= 1.0 - clamp(cwSmoke * (0.25 + 0.75 * cwAge) * (0.13 + 0.09 * smoothstep(3.0, 16.0, cwH)) * (0.35 + 1.3 * smoothstep(0.3, 0.8, cwB.r)), 0.0, ${CW_WEAR.soot.toFixed(2)}) * (1.0 - 0.5 * canvas);
      // T-4626: the trim's runs are placed one by one, as the walls' are
      c *= 1.0 - ${CW_RUNS.max.toFixed(2)} * cwSmoke * cwRunsAt(vec2(cwPl.x, cwH), 0.37, cwAge, cwF.g) * cwWall;
      // a sill's, a hood's, a cornice's top holds black soot; a soffit is in its own smoke-shadow
      c = mix(c, vec3(0.03, 0.026, 0.022) * (0.8 + 0.4 * cwF.g), clamp(smoothstep(0.6, 0.9, cwN.y) * 0.6 * cwSmoke * (0.5 + 0.5 * cwB.r), 0.0, 0.85) * (1.0 - canvas));
      c *= 1.0 - 0.3 * cwSmoke * smoothstep(0.6, 0.9, -cwN.y) * (1.0 - canvas);
      c = mix(c, c * vec3(0.6, 0.54, 0.46), clamp(cwBand * (0.3 + 0.3 * cwAge) * cwSmoke, 0.0, ${CW_WEAR.band.toFixed(2)}) * (1.0 - canvas));
      // a season's sun and soot on the duck: stains and a darker hem
      c = mix(c, c * vec3(0.8, 0.74, 0.62), canvas * cwAge * (0.35 * smoothstep(0.4, 0.8, cwF.r) + 0.25 * cwS.a));
      float cwMud = (1.0 - smoothstep(0.04, 0.2 + 0.7 * cwF.r * cwB.r + 0.25 * cwF.g, cwH)) * (0.4 + 0.35 * cwAge);
      c = mix(c, c * vec3(0.56, 0.5, 0.42), cwMud);
      diffuseColor.rgb = c;
    }
  }`;
}

/**
 * Weather a MeshStandardMaterial of the 1871 context city.
 * `atlas`: the kit atlas (roof cells, the frame row's blinds) and seeded by the vertex or instance
 * colour; otherwise a detail front's wall of `family` (brick, stone, clapboard, painted), seeded by
 * place. `groundY` is the city's ground height (data/context/1871.json surface_heights_m.ground).
 */
export function weatherCity(material, { atlas = true, family = null, groundY = 3.2, match: match3 = null, parts = false, bump = true } = {}) {
  if (!material || patched.has(material)) return material;
  patched.add(material);
  const front = !atlas && !parts;
  const glass = parts && !!globalThis.__chicago4d?.streetRealism?.windowGlass;
  const prior = material.onBeforeCompile;
  const priorKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey')
    ? String(material.customProgramCacheKey()) : (typeof prior === 'function' && prior !== THREE.Material.prototype.onBeforeCompile ? String(prior) : '');
  const grime = { value: grimeTexture() }, ground = { value: groundY }, fam = { value: FAMILY[family] ?? -1 };
  const match = { value: new THREE.Vector3(...(front && match3 ? match3 : [1, 1, 1])) };
  if (front) fam.value = FRONT_FAMILY[family] ?? -1;
  // Only the course spacing differs in the brick, painted and clapboard
  // shaders. Keep it with the material's tint and family. Stone has its
  // own close-up code and still needs a different program.
  const layout = front && FRONT_COURSES[family];
  const courses = layout && { value: new THREE.Vector3(layout.courses, layout.first, layout.band) };
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prior === 'function' && prior !== THREE.Material.prototype.onBeforeCompile) prior.call(material, shader, renderer);
    if (!shader.fragmentShader.includes('#include <color_fragment>') || !shader.vertexShader.includes('#include <project_vertex>')) return;
    shader.uniforms.uCwGrime = grime; shader.uniforms.uCwSoot = sootField; shader.uniforms.uCwSootBox = sootBox; shader.uniforms.uCwGround = ground; shader.uniforms.uCwFamily = fam; shader.uniforms.uCwMatch = match;
    Object.assign(shader.uniforms, FR, closeUniforms());
    if (glass) {
      shader.fragmentShader = '#define CHI_WINDOW_GLASS\n' + shader.fragmentShader;
      shader.uniforms.uCwGlass = { get value() {
        return !shader.uniforms.uConfMode?.value && !renderer?.xr?.isPresenting;
      } };
    }
    shader.uniforms.uCwHoldCut = holdCut.quads; shader.uniforms.uCwHoldY = holdCut.floors; shader.uniforms.uCwHoldTop = holdCut.tops; shader.uniforms.uCwHoldN = holdCut.count;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${VERT}${atlas ? FR_VERT_DECL : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>${vertexBody(atlas)}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${FR_FRAG_DECL}${atlas ? FR_FRAG_NEAR : ''}${CLOSE_FRAG}${FRAG}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n  float cwGlass = 0.0;\n  float cwAo = 1.0;\n  vec3 frEmit = vec3(0.0);${parts ? partsBody() : fragmentBody(atlas, front, family, bump)}`)
      // T-4077: the rooms' lamplight at night (fake-rooms-1871.js)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += frEmit;')
      // T-4144: glass is polished: it takes the environment's sky and street at a glancing look
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.06, cwGlass);')
      // T-4180: contact darkening on the light the sky gives, and the street in the glass
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>${LIGHT_BODY}`);
    // the walls close to: their own maps slid by course, or the photographed strip's relief
    if (courses) {
      shader.uniforms.uCwCourses = courses;
      shader.fragmentShader = slideFrontMap(shader.fragmentShader, family);
    }
    if (atlas || (front && family === 'stone')) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${closeNormal(bump)}`);
    }
    // T-4537. Only the detail fronts distinguish panes from their frames
    // explicitly. Keep the coarser atlas's estimated glass on its old path.
    // The parts program and the number of sun maps are already keyed.
    if (parts && shader.numDirLightShadows === 2 && !material.transparent && !material.transmission) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        #include <opaque_fragment>
        #if defined(OPAQUE) && defined(USE_MAP) && !defined(CHICAGO_GHOST_PASS)
          if (cwGlass > 0.5) gl_FragColor.a = 0.5;
        #endif
      `);
    }
  };
  const kind = parts ? 'parts' : atlas ? 'atlas' : `front:${family}`;
  material.customProgramCacheKey = () => `${priorKey}|chicago4d-city-weather-4179-4180-4627-wall:${courses ? 'courses' : kind}${bump ? '' : ':flat'}|${FAKE_ROOMS_PATCH}${glass ? '|window-glass' : ''}`;
  material.userData.cityWeather = kind;
  material.needsUpdate = true;
  return material;
}

/** T-4144: weather the detail fronts' parts sheet (fronts_parts): glazing furnished and polished, the rest worn. */
export function weatherParts(material, { groundY = 3.2 } = {}) {
  return weatherCity(material, { atlas: false, parts: true, groundY });
}
