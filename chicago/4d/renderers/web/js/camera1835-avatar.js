// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4511, T-4516. The optional walk camera's on-foot visitor. As for a rider,
 * visitorActor gives us a detached HumanActor. Never add it to the residents'
 * index, selection proxies or bodiesNear. The walker alone owns its collision.
 */
import { visitorActor } from './visitor-person.js';
import { DEG, yawToBearing } from './angles.js';

export function createAvatar({ humans, person, scene, year = '1835', roomFigures = null }) {
  let layer, me, tier, unsubscribe, actor, loading, disposed = false;
  let revision = 0, retryIn = 0, placed = false, prepared = false;
  const target = { e: 0, n: 0, heading: 0 };

  function invalidate() {
    revision++;
    loading = false;
    retryIn = 0;
    placed = false;
    if (actor) roomFigures?.()?.forget(actor);
    actor?.dispose();
    actor = null;
  }

  function sync() {
    const people = humans(), choice = person();
    if (people === layer && me === choice && tier === people?.tier) return;
    unsubscribe?.();
    invalidate();
    layer = people;
    tier = people?.tier;
    me = choice;
    unsubscribe = me?.onChange(invalidate);
  }

  // T-4526. Own the actor as soon as it exists. A change while setLod is
  // waiting can then retire it immediately, including its queued build.
  async function build(version) {
    loading = true;
    try {
      const lod = layer.peopleBudget?.allowedLods?.[0] ?? 1;
      if (!me.asset(year)) throw new Error('No visitor asset selected for ' + year);
      const next = await visitorActor(layer, me, year, { id: `visitor:${year}:on-foot`, lod });
      if (version !== revision) { next?.dispose(); return; }
      if (!next) throw new Error('No visitor actor available');
      actor = next;
      next.root.visible = false;
      // THREE.Raycaster also supports whole-scene queries. Skip this subtree.
      next.root.raycast = () => false;
      next.tow = () => target;
      // Use the same person's already cached coarser level if available.
      // The actor swaps in the requested level on the same root when ready.
      next.interimFor?.(lod);
      await next.setLod(lod);
      if (version === revision && !next.body) throw new Error('No visitor body loaded');
    } catch (error) {
      if (version === revision) {
        invalidate();
        retryIn = 10;
        console.warn('[4D Chicago] ' + year + ' walking visitor:', error);
      }
    } finally {
      if (version === revision) loading = false;
    }
  }

  function hide() {
    if (!placed) return;
    actor.root.visible = false;
    actor.inRange = false;
    actor.emotion?.release();
    placed = false;
  }

  // Preparation never attaches a body to the town. Only update knows the
  // current stance and whether the chosen view has room to show the visitor.
  function ensureBody(dt) {
    if (disposed) return 'hidden';
    sync();
    if (layer?.shown === false) { hide(); return 'hidden'; }
    if (!layer?.createActor || !me) return 'loading';
    if (actor?.body) return 'ready';
    if (retryIn > 0 && dt > 0) retryIn = Math.max(0, retryIn - dt);
    if (!loading && !retryIn) void build(revision);
    return retryIn ? 'failed' : 'loading';
  }

  function prepare(dt = 0) {
    prepared = true;
    return ensureBody(dt);
  }

  function retry() {
    retryIn = 0;
    return prepare();
  }

  function update({ state, dt, visible, viewer }) {
    if (disposed) return;
    // Standalone callers may use update without prepare. Count the retry
    // interval only once when the camera checks readiness first.
    const elapsed = prepared ? 0 : dt;
    prepared = false;
    if (!visible || state.flying) { sync(); hide(); return; }
    if (ensureBody(elapsed) !== 'ready') return;
    if (actor.root.parent !== scene) scene.add(actor.root);

    // HumanActor.walk samples tow() *inside* update, so its gait sees actual
    // horizontal displacement, including a partial step when sliding along a
    // wall. walker.speed is requested speed and can stay high at a blocked gate.
    const de = state.e - target.e, dn = state.n - target.n;
    const distance = Math.hypot(de, dn);
    target.e = state.e;
    target.n = state.n;
    actor.standY = state.groundY;
    const reset = !placed || distance > Math.max(0.5, 15 * dt);
    const walking = !reset && dt > 0 && distance > 1e-5;
    if (reset) {
      // Resume after riding, hiding or a jump without walking across town.
      target.heading = yawToBearing(state.yaw);
      actor.e = target.e;
      actor.n = target.n;
      actor.heading = target.heading;
      actor.stepped = null;
    } else if (walking) {
      const desired = Math.atan2(de, dn) / DEG;
      const turn = (desired - target.heading + 540) % 360 - 180;
      const limit = 540 * dt;
      target.heading = (target.heading + Math.max(-limit, Math.min(limit, turn)) + 360) % 360;
    }
    const pose = walking ? 'walking' : 'standing';
    if (pose !== actor.state) actor.setState(pose);
    actor.update(dt, viewer ?? actor.root.position);
    // Indoors the body takes the room's light, as the people of the house have it (room-figures.js).
    roomFigures?.()?.light(actor);
    // And the shade at their feet that everyone else standing has (figure-contact.js).
    layer.ground?.(actor);
    placed = true;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    unsubscribe?.();
    invalidate();
  }

  return { prepare, retry, update, dispose };
}
