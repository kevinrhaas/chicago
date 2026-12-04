// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-3553 (the owner, 2026-12-04, the people-movement leftovers): a drawn figure
 *
 *   - steps up a kerb and down off it over a pace, never a 0.5 m pop in one frame (the 1871
 *     Sherman House stop's raised plank walk); unseen, or moved far at once, it stands on the
 *     ground where it is;
 *   - never turns more than TURN_FRAME_MAX_DEG in one frame, however long the frame (a far
 *     figure came round 55 degrees in a quarter-second frame); unseen, it loses no time;
 *   - ending a walk out of a door on open ground stands on the ground again (not at a held path
 *     height, which human-spacing.js never moves: children walked into each other at the 1812
 *     garrison door);
 *   - pushed apart beside a wall, slides along it rather than not moving (human-spacing.js);
 *   - drawn in the crowd, turns at the walk's rate and no more than TURN_FRAME_DEG a frame, and
 *     goes up and down a kerb at a step's pace (the fire night's walkers at the plank walks).
 *
 *   node tools/test_human_kerbs.mjs
 */
import assert from 'node:assert/strict';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);
const { HumanActor, TURN_FRAME_MAX_DEG, PATH_TURN_DEG_S, STEP_RUN_M } = await import('../renderers/web/js/humans.js');
const { createHumanSpacing, MIN_M } = await import('../renderers/web/js/human-spacing.js');
const crowdSrc = await import('node:fs').then((fs) => fs.readFileSync(new URL('../renderers/web/js/crowd.js', import.meta.url), 'utf8'));

let checks = 0;
const ok = (cond, msg) => { assert(cond, msg); checks += 1; };

const actorAt = (e, n, heightAt) => {
  const instance = { id: 'hi_test', person_id: 'test', appearance: { asset_id: 'none' },
    placement: { local_e: e, local_n: n, heading_deg: 90 }, behaviour: { state: 'standing' }, animation: { clip: 'idle' } };
  const a = new HumanActor({ instance, assets: {}, heightAt });
  a.walkSpeed = 1.3;
  return a;
};

// ------------------------------------------------------------- a kerb up and a kerb down
{
  const KERB = 0.5, EDGE = 10, BACK = 14;           // a raised walk from e = 10 to e = 14
  const ground = (e) => (e >= EDGE && e < BACK ? KERB : 0);
  const a = actorAt(5, 0, (e) => ground(e));
  a.root.visible = true; a.inRange = true;
  a.place();
  a.walkPath([{ e: 5, n: 0, y: null }, { e: 19, n: 0, y: null }], {});
  const trail = [];
  for (let i = 0; i < 400 && a.path; i++) { a.walk(1 / 20); trail.push({ e: a.e, y: a.root.position.y }); }
  const jumps = trail.slice(1).map((q, i) => Math.abs(q.y - trail[i].y));
  ok(Math.max(...jumps) < 0.15, `drawn, no frame steps more than 15 cm up or down (most ${Math.max(...jumps).toFixed(3)} m)`);
  ok(trail.every((q) => q.y >= ground(q.e) - 1e-9), 'the feet are never below the ground under them');
  const atEdge = trail.find((q) => q.e >= EDGE);
  ok(Math.abs(atEdge.y - KERB) < 1e-6, 'up on the walk by the time the edge is reached (the rise is taken before it)');
  const upFrom = trail.find((q) => q.y > 0.01);
  ok(upFrom.e > EDGE - STEP_RUN_M - 0.15, `and only in the last pace before it (from e ${upFrom.e.toFixed(2)})`);
  const down = trail.find((q) => q.e >= BACK + STEP_RUN_M + 0.15);
  ok(down && Math.abs(down.y) < 1e-6, 'down on the ground again a pace past the far edge');
  const b = actorAt(5, 0, (e) => ground(e));
  b.root.visible = false; b.inRange = false;
  b.place(); b.e = 11; b.place();
  ok(Math.abs(b.root.position.y - KERB) < 1e-9, 'unseen, it stands on the ground where it is at once');
  const c = actorAt(5, 0, (e) => ground(e));
  c.root.visible = true; c.inRange = true;
  c.place(); c.e = 11; c.place();
  ok(Math.abs(c.root.position.y - KERB) < 1e-9, 'moved further than a walk at once, likewise');
}

// ------------------------------------------------------------- a turn on a long frame
{
  const flat = () => 0;
  const seen = actorAt(0, 0, flat);
  seen.root.visible = true; seen.inRange = true;
  seen.heading = 90;
  seen.walkPath([{ e: 0, n: 0, y: null }, { e: 0, n: 10, y: null }], {});   // due north: a 90 degree turn
  const h0 = seen.heading;
  seen.walk(0.25);
  const d = Math.abs(((seen.heading - h0 + 540) % 360) - 180);
  ok(d <= TURN_FRAME_MAX_DEG + 1e-9 && d > 0, `drawn, a quarter-second frame turns ${d.toFixed(1)} degrees (at most ${TURN_FRAME_MAX_DEG}, not ${PATH_TURN_DEG_S * 0.25})`);
  for (let i = 0; i < 20; i++) seen.walk(0.25);
  ok(Math.abs(((seen.heading + 540) % 360) - 180) < 1, 'and comes round over the frames after');
  const unseen = actorAt(0, 0, flat);
  unseen.root.visible = false; unseen.inRange = false;
  unseen.heading = 90;
  unseen.walkPath([{ e: 0, n: 0, y: null }, { e: 0, n: 10, y: null }], {});
  unseen.walk(0.25);
  ok(Math.abs(((unseen.heading - 90 + 540) % 360) - 180) >= PATH_TURN_DEG_S * 0.25 - 1e-6, 'unseen, the turn loses no time');
}

// ------------------------------------------------------------- out of a door onto the ground
{
  const a = actorAt(0, 0, () => 0.2);
  a.walkPath([{ e: 0, n: 0, y: 0.35 }, { e: 0, n: 0.4, y: 0.35 }, { e: 0, n: 0.5, y: 0.2 }, { e: 0, n: 3, y: 0.2 }], {});
  for (let i = 0; i < 200 && !a.path?.arrived; i++) a.walk(1 / 20);
  ok(a.standY == null, 'a walk out of a door that ends on the ground leaves the figure on the ground, not held at a path height');
  const b = actorAt(0, 0, () => 0.2);
  b.walkPath([{ e: 0, n: 0, y: 0.2 }, { e: 0, n: 2, y: 0.2 }, { e: 0, n: 2.3, y: 0.6 }], {});
  for (let i = 0; i < 200 && !b.path?.arrived; i++) b.walk(1 / 20);
  ok(Math.abs(b.standY - 0.6) < 1e-9, 'one that ends on a step stays on it');
}

// ------------------------------------------------------------- pushed apart beside a wall
{
  const wall = (e) => e < 0;                         // a wall along e = 0, the open side e >= 0
  const mk = (id, e, n) => ({ id, e, n, state: 'standing', heading: 0, root: {}, spaceE: 0, spaceN: 0, place() {} });
  const a = mk('a', 0.05, 0), b = mk('b', 0.35, 0.05);   // b, on a step (never moved), presses a into the wall
  b.standY = 0.15;
  const sp = createHumanSpacing({ humans: { actors: [a, b] }, blockedAt: (e) => wall(e) });
  for (let i = 0; i < 60; i++) sp.update?.(1 / 20) ?? sp.step?.(1 / 20);
  const d = Math.hypot(a.e + a.spaceE - b.e - b.spaceE, a.n + a.spaceN - b.n - b.spaceN);
  ok(d >= MIN_M - 0.02, `a figure pressed against a wall slides along it, out of the other's way (${d.toFixed(2)} m)`);
  ok(!wall(a.e + a.spaceE) && !wall(b.e + b.spaceE), 'and neither steps into it');
}

// ------------------------------------------------------------- the crowd's drawn turn
ok(/export const TURN_FRAME_DEG = 14;/.test(crowdSrc) && /Math\.min\(TURN_DEG_S \* step, TURN_FRAME_DEG\)/.test(crowdSrc),
  'the crowd turns its drawn walkers at the walk\'s rate, at most TURN_FRAME_DEG a frame');

ok(/export const KERB_RISE = 1\.5;/.test(crowdSrc) && /w3\.set\(p\.e, p\.yd, -p\.n\)/.test(crowdSrc) && /cardAttrs\.pos\.setXYZW\(i, p\.e, p\.yd, -p\.n, yaw\)/.test(crowdSrc)
  && /Math\.max\(moved \* KERB_RISE, KERB_CREEP_M\)/.test(crowdSrc),
  'the crowd draws its walkers at a height eased over a kerb at a step\'s pace (bodies and cards alike)');

console.log(`human kerbs, turns, doorways and walls: ${checks} checks PASS`);
