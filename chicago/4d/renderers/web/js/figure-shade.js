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
