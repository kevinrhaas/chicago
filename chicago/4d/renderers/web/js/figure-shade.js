// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * figure-shade.js — T-4323 (People H38): a person takes the sun's shade where they stand, at
 * every distance they are drawn, built figure or crowd alike.
 *
 * BEFORE. A built figure (humans.js) took the sun's shadow only within SHADOW_M (30 m), the
 * distance it also stops CASTING one; the crowd's middle bodies, cards and carried loads
 * (crowd.js) never took it. So a person walking away down a shaded street lit up at 30 m, the
 * moment their casting was let go, and every crowd figure from 28 m out stood in full sun under
 * an eave, an awning or a tree: the abrupt shadow cutoff and the actor-to-crowd mismatch the
 * 2026-12-15 people audit names (H38: "No detached shadow, lit underside or abrupt shadow cutoff
 * in matched views"; "Match actor and crowd lighting at transitions").
 *
 * AFTER. TAKING the shadow is decoupled from CASTING it. Casting is what costs (a draw in the
 * sun's shadow pass for every caster, budgeted in world.js), and it stays exactly as it was:
 * within humanShadowM, at the levels humanShadowLod allows, and never for the crowd. Taking it
 * is a uniform in three r185 (`receiveShadow`, lights_pars_begin), not a program define, so it
 * compiles nothing new and allocates nothing: a figure that takes it reads the sun's existing
 * map in its own fragments (a few pixels for a far figure), and past the map's box three reads
 * the point as lit, as it does for the ground. Every figure within SUN_SHADE_M takes it.
 *
 * Night is unchanged: the lamps', windows' and fire's light on the figures is figure-light.js's
 * map, which every built figure and every crowd tier already reads alike.
 */

/**
 * How far from the eye a figure takes the sun's shadow (m): the sun's widest shadow box
 * (world.js SHADOW_REACH_M; main.js DETAIL shadowReachM 240 at Full and Balanced, 120 at Light,
 * where three reads everything past the box as lit). Past every person a scene draws as a body
 * (humans.js DRAW_M 140, crowd.js MID 110); the cards beyond it take it out to the box's edge.
 */
export const SUN_SHADE_M = 240;

/** Whether a figure `distance` metres from the eye takes the sun's shadow. */
export function figureTakesShade(distance) {
  return Number.isFinite(distance) && distance >= 0 && distance < SUN_SHADE_M;
}

/**
 * The crowd's pieces (crowd.js): its middle bodies, its cards and the loads its people carry.
 * Each takes the sun's shadow; none casts one (a cast is a draw in the shadow pass apiece).
 */
export const CROWD_SHADE = Object.freeze({
  mid: Object.freeze({ cast: false, receive: true }),
  card: Object.freeze({ cast: false, receive: true }),
  load: Object.freeze({ cast: false, receive: true }),
});

/** Set a crowd piece's shadow flags by its kind ('mid', 'card' or 'load'). */
export function shadeCrowdMesh(mesh, kind) {
  const s = CROWD_SHADE[kind];
  if (!mesh || !s) return mesh;
  mesh.castShadow = s.cast;
  mesh.receiveShadow = s.receive;
  return mesh;
}

// Each piece's own wish to cast, read the first time it is shaded (a hat casts, hair cards and
// teeth do not), so a figure letting its casting go takes the hat's with it and gives it back.
const ownCast = new WeakMap();

/**
 * Set a built figure's shadows (a humans.js body: { scene, meshes, extras }): its body pieces
 * (meshes, extras) cast when `cast`; every other piece put on after the body (hair cards,
 * brows, a headcloth, a hat, spectacles) casts only when `cast` AND it casts by its own make;
 * every mesh of it takes the sun's shadow when `receive`.
 *
 * Before T-4323 those later pieces were never in the body's lists, so they kept the values
 * they were made with whatever the figure's distance: they never took the shade (in a
 * building's shadow the hat and hair stood sunlit over a shaded face), and a hat cast its own
 * shadow out to the drawing range (140 m) after the body had let its shadow go at 30 m, a hat's
 * shadow on the road with no figure's under it. Returns how many meshes were set.
 */
export function shadeFigure(body, cast, receive) {
  const listed = new Set([...(body?.meshes ?? []), ...(body?.extras ?? [])]);
  let n = 0;
  body?.scene?.traverse?.((o) => {
    if (!o.isMesh) return;
    n++;
    o.receiveShadow = !!receive;
    if (listed.has(o)) { o.castShadow = !!cast; return; }
    if (!ownCast.has(o)) ownCast.set(o, !!o.castShadow);
    o.castShadow = !!cast && ownCast.get(o);
  });
  return n;
}

/**
 * T-4297 / T-4309 (People H11, H24; round 9): a figure's shadow ON ITSELF, on a stage that lights
 * it with a shadow map of its own.
 *
 * BEFORE. Every person's materials are double-sided (the exports say `doubleSided`), so three r185
 * draws both faces of each into a shadow map (WebGLShadowMap: a DoubleSide material casts
 * DoubleSide), and the lit front of a face, a coat or a hat is itself in the map it is tested
 * against. A raster stores one depth per texel; a surface lit at a slant runs `texel * tan(angle)`
 * deeper than that inside one texel, and PCF reaches a texel or two further. With too little
 * allowance the surface finds itself behind its own stored depth and draws stripes of its own
 * shadow (acne), as rings round a sleeve and bands across a bodice or a face. The town's sun
 * carries a large allowance (world.js T-3054: 0.045 m along the normal at an 11.7 cm texel) and
 * no lamp in the town casts a shadow on people (figure-light.js), so the town never showed it.
 * The review stages did: tools/people_match_stage.html's sun (2048 over 6 m, a 2.9 mm texel) and
 * tools/human_fabric_sheet.html's (1024 over 4 m, 3.9 mm) had a depth bias and no normal bias, and
 * the review's own lamp (a point light, 1024 a cube face) had neither.
 *
 * AFTER. A light that shadows a close figure keeps at least `texels` of ITS OWN texel at the
 * figure as normal bias (three's `normalBias`, world units along the receiver's normal), which
 * clears any slope (bias * cos + normalBias >= reach * texel * sin for every angle when
 * normalBias >= reach * texel), and never more than `max_m` (1 cm), so a hat brim's or a
 * collar's shadow moves by less than a centimetre. Directional: the texel is the shadow camera's
 * box over its map, the same everywhere; PCF reaches 0.9 of its radius (1) by its Vogel disc plus
 * the hardware's 2x2, so `dir_texels` 2. Point: a cube face spans 90 degrees, so its texel grows
 * with distance, 2 * d / size along the face's axis; PCF reaches half a texel (radius 1 over a
 * face two units wide) plus the 2x2, so `point_texels` 1.6 of the texel `figure_m` beyond `at` (a
 * lamp placed by the head lights the coat's skirts too). Only ever raised, never lowered.
 * tools/test_figure_shadow_acne.mjs measures both stages.
 */
export const FIGURE_SHADOW = Object.freeze({ dir_texels: 2, point_texels: 1.6, figure_m: 0.6, max_m: 0.01 });

/** The world size (m) of one texel of `light`'s shadow map at the point `at` ({x, y, z}), or for a
 *  point light `beyondM` further along its face's axis; null if it casts none. */
export function figureShadowTexel(light, at = null, beyondM = 0) {
  const s = light?.shadow, size = s?.mapSize;
  if (!light?.castShadow || !s || !size) return null;
  if (light.isDirectionalLight) {
    const c = s.camera;
    return Math.max((c.right - c.left) / size.x, (c.top - c.bottom) / size.y);
  }
  if (light.isPointLight && at) {
    const p = light.getWorldPosition ? light.getWorldPosition(light.position.clone()) : light.position;
    const d = Math.max(Math.abs(at.x - p.x), Math.abs(at.y - p.y), Math.abs(at.z - p.z));
    return 2 * (d + beyondM) / size.x;
  }
  return null;
}

/** The normal bias (m) a figure at `at` needs under `light` (FIGURE_SHADOW), or null. */
export function figureShadowBias(light, at = null) {
  const texel = figureShadowTexel(light, at, light?.isPointLight ? FIGURE_SHADOW.figure_m : 0);
  if (!(texel > 0)) return null;
  const reach = light.isPointLight ? FIGURE_SHADOW.point_texels : FIGURE_SHADOW.dir_texels;
  return Math.min(FIGURE_SHADOW.max_m, reach * texel);
}

/** Raise `light`'s normal bias to what a figure at `at` needs (never lower it). Returns the bias it has. */
export function calibrateFigureShadow(light, at = null) {
  const need = figureShadowBias(light, at);
  if (need === null) return light?.shadow?.normalBias ?? null;
  if (!(light.shadow.normalBias >= need)) light.shadow.normalBias = need;
  return light.shadow.normalBias;
}
