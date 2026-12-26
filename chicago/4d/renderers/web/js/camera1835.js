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
  let current = null;
  // T-4527. The descriptor is new each frame, but a controller can be reused
  // for another horse, vessel or team. Never cycle the next occupant's view.
  const subjectOf = cam => cam.horse ?? cam.craft ?? cam.actor ?? cam.aboard?.id ?? cam;
  const matches = ride => current && current.cam === ride?.cam &&
    current.subject === subjectOf(ride.cam) && current.seat === ride.seat;
  function choose(cam, view) {
    for (let n = 0; n < 3 && cam.view !== view; n++) if (!cam.cycleView?.()) break;
  }
  function restore() {
    if (!current || current.native || current.paused || !current.original) return;
    const { cam, subject, original } = current;
    if (subject !== subjectOf(cam) || cam.stepping) return;
    if (cam.view !== 'helm') { current.native = true; return; }
    choose(cam, original);
    // A menu can disable the experiment between draws, before riding.hold
    // next recalculates whether the rider is far enough from the eye.
    const rider = cam.horse?.built?.rider?.actor?.root;
    if (rider) rider.visible = cam.view !== 'helm';
  }
  function release() {
    restore();
    current = null;
  }
  return {
    release,
    suspend(ride) {
      if (!matches(ride)) { release(); return; }
      if (current.paused) return;
      restore();
      current.paused = true;
      current.pausedView = current.cam.view;
    },
    resolve(ride, mode) {
      const cam = ride?.cam;
      if (!cam) { release(); return null; }
      if (!matches(ride)) {
        if (current?.cam !== cam) release();
        current = { cam, seat: ride.seat, subject: subjectOf(cam), native: false };
      }
      const { subject, seat } = current;
      if (cam.stepping) return { subject, seat, deferToRide: true };
      // An explicit V/bar selection survives menus, even when the user
      // cycles all the way back to the native first-person seat.
      const expected = current.paused ? current.pausedView : 'helm';
      if (current.requested && cam.view !== expected) current.native = true;
      if (current.requested !== mode || (current.paused && !current.native)) {
        if (!current.original || current.native) current.original = cam.view;
        current.requested = mode;
        current.native = false;
        choose(cam, 'helm');
      }
      current.paused = false;
      const horse = ride.seat === 'saddle' ? cam.horse : null;
      return {
        subject, seat,
        deferToRide: current.native || cam.view !== 'helm',
        scale: horse ? 1.28 : ride.seat === 'helm' ? clamp((cam.craft?.length ?? 8) / 4, 1.6, 5) : 1.7,
        rider: horse?.built?.rider?.actor?.root,
        speed: Math.abs(cam.speed ?? 0),
      };
    },
  };
}

// T-4522. The guide still decides the route, bearings and dwell time. A manual
// look ends the shot for the rest of this tour or journey.
export function createShots() {
  let active = false, cancelled = false, time = 0, lastMode = null;
  return (input, dt, travel, touring, manual) => {
    const moving = travel.phase !== 'idle';
    if (!input.cinematic || input.reduced || (!moving && !touring)) {
      active = cancelled = false;
      time = 0;
      return null;
    }
    if (manual || (active && lastMode !== input.mode)) cancelled = true;
    lastMode = input.mode;
    active = true;
    if (cancelled) return null;
    time += dt;
    const arriving = !moving || (Number.isFinite(travel.dist_m) && travel.dist_m < 9);
    return arriving ? { mode: 'shoulder', turn: 0 } :
      time < 2.5 ? { mode: 'high', turn: 0 } : { mode: 'follow', turn: Math.sin((time - 2.5) * 0.24) * 0.32 };
  };
}

export function createCamera1835({ camera, walker, scene, humans, person, pick, selected,
  obstacles, onDisable, motionReduced, year = '1835', initialMode, onMode, controls = createCameraControls, avatarFactory = createAvatar, roomFigures = null }) {
  const course = createCourse(), seat = createSeat(), shots = createShots();
  const rig = createRig(obstacles), avatar = avatarFactory({ scene, humans, person, year, roomFigures });
  const ui = controls({ onDisable, initialMode, onMode, onRetry: () => avatar.retry() });
  // T-4526. The module exists only after opt-in. Use the time spent
  // closing Settings to start building the actual selected visitor.
  if (ui.wantsVisitor) avatar.prepare();
  let waiting = false;
  let input = null, tracked = null, held = false, shot = null, mount = null;
  let lastE = null, lastN = null, dormant = true;
  function suspend(ride) {
    seat.suspend(ride);
    mount = null;
    if (!dormant) {
      rig.reset();
      course.clear();
      avatar.update({ state: walker.state, dt: 0, visible: false });
      walker.apply();
      dormant = true;
    }
    tracked = null;
    held = false;
    input = null;
    waiting = false;
    ui.visitorStatus?.(null);
    lastE = lastN = null;
  }
  return {
    cycle: ui.cycle,
    before({ dt, intent, paused, ride, travelling, touring, following }) {
      const state = walker.state;
      const skip = paused || state.flying || intent.flying;
      const cmd = ui.read(dt, skip);
      if (skip) { suspend(ride); return; }
      dormant = false;
      input = { ...cmd, reduced: cmd.reduced || motionReduced() };
      const previous = mount;
      mount = seat.resolve(ride, input.mode);
      if (previous?.subject !== mount?.subject || previous?.seat !== mount?.seat ||
          previous?.deferToRide !== mount?.deferToRide) {
        // An offset, target or speed from the old seat is never input to
        // the next one. A held focus key needs a new press on the new ride.
        rig.reset();
        course.clear();
        tracked = null;
        held = input.focus;
        lastE = lastN = null;
      }
      waiting = false;
      if (mount?.deferToRide) {
        ui.visitorStatus?.('ride');
        held = input.focus;
        return;
      }
      const manual = !!(intent.yawDelta || intent.pitchDelta || input.yawDelta || input.pitchDelta
        || input.recenter || input.focus || Number.isFinite(input.angle));
      if (manual || input.reduced) {
        if (input.orbit) ui.stopOrbit();
        input.orbit = false;
      }
      if (input.focus && !held) {
        const chosen = selected();
        tracked = focusPoint(camera, chosen?.actor ? null : pick(), chosen);
      }
      if (!input.focus) tracked = null;
      held = input.focus;
      shot = shots(input, dt, travelling, touring, manual || !!ride);
      const outside = (shot?.mode ?? input.mode) !== 'first' || !!tracked;
      const status = !mount && outside ? avatar.prepare?.(dt) : null;
      ui.visitorStatus?.(status);
      waiting = !!status && status !== 'ready';
      if (waiting) {
        // No empty exterior view. Leave native look and walking inputs
        // alone, even if a change of clothes starts another build.
        rig.reset();
        course.clear();
        return;
      }
      course.steer(state, intent, input, !!ride || following || travelling.phase !== 'idle' || touring);
    },
    after({ dt, carried, showPeople }) {
      if (!input) return;
      const state = walker.state;
      const distance = lastE === null ? 0 : Math.hypot(state.e - lastE, state.n - lastN);
      lastE = state.e; lastN = state.n;
      if (distance > Math.max(4, dt * 40)) {
        course.clear(); rig.reset(); tracked = null;
      }
      // drive-view keeps an above-ground offset while its native arm
      // glides back to the seat. Don't add our own arm on top of that.
      const returning = mount && !input.reduced && state.altitude > 0;
      if (mount?.deferToRide || returning || carried !== !!mount || state.flying) {
        avatar.update({ state, dt, visible: false });
        rig.reset();
        return;
      }
      if (waiting) {
        avatar.update({ state, dt, visible: false });
        // Prime the transition at this frame's eye, without carrying over
        // the previous visitor's zoom or a camera offset from a seat.
        rig.update({ camera, dt: 0, mode: 'first', yaw: state.yaw, pitch: state.pitch });
        return;
      }
      const focus = tracked?.() ?? null;
      if (!focus) tracked = null;
      const { yaw, pitch } = course.angles(state);
      const mode = shot?.mode ?? input.mode;
      const result = rig.update({ camera, dt, mode, yaw: yaw + (shot?.turn ?? 0), pitch,
        speed: mount?.speed ?? (dt > 0 ? Math.min(distance / dt, 9) : 0),
        zoom: input.zoom, reduced: input.reduced, focus, scale: mount?.scale ?? 1,
        orbit: input.orbit && !shot && !focus });
      course.drawn(result.yaw);
      if (mount?.rider) mount.rider.visible = result.visible && showPeople;
      avatar.update({ state, dt, viewer: camera.position, visible: result.visible && !carried && showPeople });
      camera.updateMatrixWorld();
    },
    dispose() { suspend(); seat.release(); ui.dispose(); avatar.dispose(); },
  };
}
