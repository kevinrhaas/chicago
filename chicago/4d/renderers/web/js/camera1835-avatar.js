// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4511, T-4516. The optional 1835 camera's on-foot visitor. As for a rider,
 * visitorActor gives us a detached HumanActor. Never add it to the residents'
 * index, selection proxies or bodiesNear. The walker alone owns its collision.
 */
import { visitorActor } from './visitor-person.js';
import { DEG, yawToBearing } from './angles.js';

export function createAvatar({ humans, person, scene }) {
  let layer, me, tier, unsubscribe, actor, loading, disposed = false;
  let revision = 0, retryIn = 0, placed = false;
  const target = { e: 0, n: 0, heading: 0 };

  function invalidate() {
    revision++;
    loading = null;
    retryIn = 0;
    placed = false;
    actor?.dispose();
    actor = null;
  }

  // Clothing changes and leaving the experiment can overtake both asynchronous
  // steps. Dispose a stale build through the actor so it returns its photo lease.
  async function build(version) {
    const lod = layer.peopleBudget?.allowedLods?.[0] ?? 1;
    let next;
    try {
      next = await visitorActor(layer, me, '1835', { id: 'visitor:1835:on-foot', lod });
      if (!next || version !== revision) return;
      await next.setLod(lod);
      if (version !== revision) return;
      if (!next.body) throw new Error('No visitor body loaded');
      next.root.visible = false;
      // THREE.Raycaster also supports whole-scene queries. Skip this subtree.
      next.root.raycast = () => false;
      next.tow = () => target;
      scene.add(next.root);
      actor = next;
    } catch (error) {
      if (version === revision) {
        retryIn = 10;
        console.warn('[4D Chicago] 1835 walking visitor:', error);
      }
    } finally {
      if (next && next !== actor) next.dispose();
      if (version === revision) loading = null;
    }
  }

  function update({ state, dt, visible, viewer }) {
    if (disposed) return;
    const people = humans(), choice = person();
    if (people !== layer || me !== choice || tier !== people?.tier) {
      unsubscribe?.();
      invalidate();
      layer = people;
      tier = people?.tier;
      me = choice;
      unsubscribe = me?.onChange(invalidate);
    }
    if (!visible || state.flying || layer?.shown === false) {
      if (placed) {
        actor.root.visible = false;
        actor.inRange = false;
        actor.emotion?.release();
        placed = false;
      }
      return;
    }
    if (!actor) {
      retryIn -= dt;
      if (!loading && retryIn <= 0 && layer?.createActor && me?.asset('1835')) loading = build(revision);
      return;
    }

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
    placed = true;
  }

  function dispose() {
    disposed = true;
    unsubscribe?.();
    invalidate();
  }

  return { update, dispose };
}
