// SPDX-License-Identifier: GPL-3.0-or-later
// T-4508. Only the opt-in in the development walkthrough imports this module.
// Nothing here owns a location, interaction, or ride. The ordinary walker writes
// the seat/eye each frame. The experiment only frames it for the current draw.
import { Vector3 } from 'three';
import { createRig } from './camera1835-rig.js';
import { createAvatar } from './camera1835-avatar.js';
import { createCameraControls } from './camera1835-controls.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

// T-4510. Looking while holding a course never turns the walker. A new press
// after releasing the stick adopts the new heading, except during auto orbit.
export function createCourse() {
  let moving = false, offset = 0, elevation = 0, auto = false, lastYaw = null;
  function clear() {
    moving = auto = false;
    offset = elevation = 0;
    lastYaw = null;
  }
  return {
    clear,
    drawn(yaw) { lastYaw = yaw; },
    steer(state, intent, input, guided) {
      const active = Math.hypot(intent.forward, intent.strafe) > 0.01;
      if (auto && !input.orbit && lastYaw !== null) offset = wrap(lastYaw - state.yaw);
      auto = input.orbit;
      if (input.recenter) offset = elevation = 0;
      if (Number.isFinite(input.angle)) offset = input.angle;
      if (input.mode === 'first' && !input.focus && !guided) {
        clear();
        intent.yawDelta += input.yawDelta;
        intent.pitchDelta += input.pitchDelta;
        return;
      }
      offset = wrap(offset + intent.yawDelta * input.sensitivity + input.yawDelta);
      elevation = clamp(elevation + intent.pitchDelta * input.sensitivity + input.pitchDelta, -1.2, 1.2);
      intent.clearLook();
      if (active && !moving && !guided && !auto && !input.focus) {
        intent.yawDelta = offset;
        offset = 0;
      }
      moving = active;
    },
    angles(state) { return { yaw: state.yaw + offset, pitch: clamp(state.pitch + elevation, -1.25, 1.25) }; },
  };
}

// T-4519. Resolve the inspection ray once on press. Track an actor by its
// live transform, never by the screen coordinates of a subsequent frame.
export function focusPoint(camera, picked, selected) {
  const actor = selected?.actor ?? picked?.hit?.actor;
  const point = new Vector3();
  if (actor?.root) return () => {
    if (actor.disposed || actor.indoors || !actor.root.visible) return null;
    actor.root.getWorldPosition(point);
    point.y += 1.35;
    return point;
  };
  const distance = picked?.hit?.distance;
  if (!Number.isFinite(distance) || distance <= 0) return null;
  camera.getWorldDirection(point).multiplyScalar(distance).add(camera.position);
  return () => point;
}

// T-4520, T-4521. The installed drive-view camera already handles the seat,
// chase and overhead. Work from the true seat only. V or the native drive bar
// can always take over without a second boom hanging off the first one.
export function createSeat() {
  let current = null, requested = null, original = null, native = false;
  function choose(cam, view) {
    for (let n = 0; n < 3 && cam.view !== view; n++) if (!cam.cycleView?.()) break;
  }
  function release() {
    if (current && !native && current.view === 'helm' && original) choose(current, original);
    current = requested = original = null;
    native = false;
  }
  return {
    release,
    resolve(ride, mode) {
      const cam = ride?.cam;
      if (cam !== current) {
        release();
        if (cam) { current = cam; original = cam.view; }
      }
      if (!cam) return null;
      if (cam.stepping) return { pass: true };
      if (requested !== mode) {
        requested = mode;
        native = false;
        choose(cam, 'helm');
      } else if (cam.view !== 'helm') native = true;
      const horse = ride.seat === 'saddle' ? cam.horse : null;
      return {
        pass: native || cam.view !== 'helm',
        scale: horse ? 1.28 : ride.seat === 'helm' ? clamp((cam.craft?.length ?? 8) / 4, 1.6, 5) : 1.7,
        rider: horse?.built?.rider?.actor?.root,
        speed: Math.abs(cam.speed ?? 0),
      };
    },
  };
}
