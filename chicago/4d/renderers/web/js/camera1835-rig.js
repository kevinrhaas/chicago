// SPDX-License-Identifier: GPL-3.0-or-later
// T-4512..4514, T-4517..4518. Walk camera framing and obstruction checks.
// The walker supplies an eye each frame. Never feed the rendered pose back to the walker.
import { deckGroundHeight, insideDeck } from './deck-surface.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
const turn = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const mix = (a, b, k) => a + (b - a) * k;

// Length behind the eye (m), side offset (m), elevation of the arm (rad),
// downward framing adjustment (rad), change from the visitor's vertical FOV (deg).
const VIEWS = {
  first:    [0,    0,    0,    0,     0],
  shoulder: [2.10, 0.56, 0.04, 0.12, -4],
  close:    [3.15, 0.25, 0.14, 0.10, -3],
  follow:   [5,    0,    0.25, 0.06, -2],
  high:     [8,    0,    0.51, 0.04, -5],
  orbit:    [6,    0,    0.30, 0.08, -6],
};

function nearEdge(e, n, a, b, radius) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const x = e - a[0], y = n - a[1];
  const t = clamp((x * dx + y * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return (x - t * dx) ** 2 + (y - t * dy) ** 2 < radius * radius;
}

function obstructs(fp, e, n, y, radius) {
  if (fp.ground || (fp.clearAbove && y > fp.top + radius)) return false;
  // A context town's building (city-context.js) is passed over above its ridge.
  if (fp.t && fp.h > 0 && y > fp.base + fp.h * (1 + (fp.t.rise_m || 0) / Math.max(fp.t.eave_m || fp.h, 0.1)) + radius) return false;
  // A fort's footprint is the whole enclosure. Its gates publish live wall segments.
  if (fp.walls) {
    return fp.walls.some(w => w.blocks?.() !== false && nearEdge(e, n, w.a, w.b, radius + (w.half ?? 0)));
  }
  const door = fp.doorways?.find(d => insideDeck(e, n, d.zone));
  const pts = door ? (door.isOpen?.() ? door.open : door.shut) : fp.pts;
  if (!pts?.length) return false;
  if (insideDeck(e, n, pts)) return true;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    if (nearEdge(e, n, pts[j], pts[i], radius)) return true;
  }
  return false;
}

// Filter once per arm, then sample a little closer together than the camera radius.
// The padding covers the gaps between samples even at a zero-thickness fence.
// Static bounds are cached by footprint. Gate state and moving people stay live.
// `around(e, n)` is the context town's own footprints near a point (its own spatial index), and
// `rooms` the prepared interiors (camera1835-rooms.js): an eye in a room is held by that alone.
function clearanceProbe({ terrain, decks = [], footprints = [], occluders, bodies, around, rooms }) {
  const boxes = new WeakMap();
  const nearby = [], posts = [];
  function overlaps(fp, e, n, reach) {
    if (fp.walls || !fp.pts?.length) return true;
    let box = boxes.get(fp);
    if (!box || box.pts !== fp.pts) {
      let minE = Infinity, maxE = -Infinity, minN = Infinity, maxN = -Infinity;
      for (const [x, y] of fp.pts) {
        minE = Math.min(minE, x); maxE = Math.max(maxE, x);
        minN = Math.min(minN, y); maxN = Math.max(maxN, y);
      }
      box = { minE, maxE, minN, maxN, pts: fp.pts };
      boxes.set(fp, box);
    }
    return e + reach >= box.minE && e - reach <= box.maxE && n + reach >= box.minN && n - reach <= box.maxN;
  }

  function clearLength(eye, dx, dy, dz, radius, mounted) {
    const length = Math.hypot(dx, dy, dz);
    if (length < 0.001) return length;
    const arm = rooms?.from(eye);
    clearLength.indoors = !!arm;
    if (arm) return arm(dx, dy, dz, length, 0.14, radius);
    const centreE = eye.x + dx / 2, centreN = -eye.z - dz / 2, reach = length / 2 + radius;
    nearby.length = posts.length = 0;
    for (const fp of footprints) if (!fp.ground && overlaps(fp, centreE, centreN, reach)) nearby.push(fp);
    if (around) {
      const seen = new Set();
      // The index hands back whole cells. Ask at the eye and at the far end of the arm.
      for (const list of [around(eye.x, -eye.z), around(eye.x + dx, -eye.z - dz)]) for (const fp of list ?? []) {
        // A doorway set back in its front stands inside the outline: that one is held by its rooms below.
        if (seen.has(fp) || fp.ground || !overlaps(fp, centreE, centreN, reach) || (fp.pts && insideDeck(eye.x, -eye.z, fp.pts))) continue;
        seen.add(fp);
        nearby.push(fp);
      }
    }
    for (const p of occluders?.() ?? []) {
      if (Math.abs(p.e - centreE) <= reach + p.r && Math.abs(p.n - centreN) <= reach + p.r) posts.push(p);
    }
    const people = bodies?.(centreE, centreN, reach + 1,
      eye.y + Math.min(dy, 0) - radius, eye.y + Math.max(dy, 0) + radius) ?? [];
    const steps = Math.ceil(length / 0.14);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, e = eye.x + dx * t, n = -eye.z - dz * t, y = eye.y + dy * t;
      const before = length * (i - 1) / steps;
      if (terrain && y < Math.max(0, deckGroundHeight(terrain, decks, e, n)) + radius) return before;
      if (rooms?.holds({ x: e, y, z: -n })) return before;
      for (const fp of nearby) if (obstructs(fp, e, n, y, radius)) return before;
      for (const p of posts) if ((p.e - e) ** 2 + (p.n - n) ** 2 < (p.r + radius) ** 2) return before;
      for (const p of people) {
        // A rider or driver can share the original seat. Pulling in to that
        // very seat would place the lens inside the body we are avoiding.
        if (mounted && (p.e - eye.x) ** 2 + (p.n + eye.z) ** 2 <= (p.r + radius) ** 2) continue;
        if ((p.e - e) ** 2 + (p.n - n) ** 2 >= (p.r + radius) ** 2) continue;
        // A high arm can pass over a pedestrian's head.
        const atHeight = bodies(e, n, 1 + radius, y - radius, y + radius);
        if (atHeight?.some(b => b.id === p.id)) return before;
      }
    }
    return length;
  }
  return clearLength;
}

export function createRig(environment = {}) {
  const clearance = clearanceProbe(environment);
  let initialized = false, previousEye, length = 0, side = 0, elevation = 0, trim = 0;
  let heading = 0, tilt = 0, fieldDelta = 0, available = 0, spinning = false;
  let lens, baseFov, writtenFov, focusYaw = 0, focusPitch = 0;

  function applyFov(camera, value) {
    if (camera.fov === value) return;
    camera.fov = value;
    camera.updateProjectionMatrix();
  }

  function reset() {
    if (lens && lens.fov === writtenFov) applyFov(lens, baseFov);
    lens = null;
    initialized = spinning = false;
  }

  function update({ camera, dt, mode, yaw = 0, pitch = 0, speed = 0, zoom = 1,
    reduced = false, focus = null, scale = 1, orbit = false }) {
    if (lens !== camera) {
      reset();
      lens = camera;
      baseFov = camera.fov;
      previousEye = camera.position.clone();
    }
    // Settings and orientation changes can change FOV while the camera is in use.
    if (camera.fov !== writtenFov) baseFov = camera.fov;
    const eye = camera.position;
    const snap = reduced || !initialized || previousEye.distanceToSquared(eye) > 25;
    previousEye.copy(eye);
    const seconds = clamp(dt ?? 0, 0, 0.25);
    const blend = rate => snap ? 1 : 1 - Math.exp(-rate * seconds);
    const frame = blend(10);
    const aim = focus && focus.distanceToSquared(eye) > 0.04;
    const view = aim ? VIEWS.shoulder : VIEWS[mode] ?? VIEWS.first;
    const adapt = !reduced && (view === VIEWS.follow || view === VIEWS.high);
    const pace = adapt ? clamp(speed / 10, 0, 1) : 0;
    const multiplier = scale * (aim ? 1 : clamp(zoom, 0.35, 3));
    length = mix(length, view[0] * multiplier * (1 + 0.24 * pace), frame);
    side = mix(side, view[1] * scale, frame);
    elevation = mix(elevation, view[2] + 0.045 * pace, frame);
    trim = mix(trim, view[3], frame);
    fieldDelta = mix(fieldDelta, view[4] + 6 * pace, frame);
    if (view === VIEWS.first && length < 0.004) length = side = elevation = trim = fieldDelta = 0;
    const field = fieldDelta === 0 ? baseFov : clamp(baseFov + fieldDelta, 35, 105);
    writtenFov = field;
    applyFov(camera, field);

    let focusRange = 0;
    const spin = !aim && mode === 'orbit' && orbit && !reduced;
    if (aim) {
      const dx = focus.x - eye.x, dz = focus.z - eye.z, r = Math.hypot(dx, dz);
      focusRange = r;
      if (r > 0.001) yaw = Math.atan2(-dx, -dz);
      pitch = Math.atan2(focus.y - eye.y, r);
    }
    if (spin) {
      if (!spinning || snap) heading = yaw;
      heading = turn(heading + seconds * 0.39);
    } else {
      heading = turn(heading + turn(yaw - heading) * blend(aim ? 16 : 25));
    }
    spinning = spin;
    tilt = mix(tilt, pitch, blend(aim ? 16 : 25));
    // Rotate the arm about the current eye. Do not interpolate world positions
    // across a corner or follow the walker with an ever-growing lag.
    const angle = clamp(elevation - tilt, -1.47, 1.49);
    const sin = Math.sin(heading), cos = Math.cos(heading), back = length * Math.cos(angle);
    const dx = sin * back + cos * side, dy = length * Math.sin(angle), dz = cos * back - sin * side;
    const desired = Math.hypot(dx, dy, dz);
    const nearHalf = camera.near * Math.tan(field * Math.PI / 360);
    const radius = Math.max(0.21, Math.hypot(camera.near, nearHalf, nearHalf * camera.aspect) + 0.04);
    const clear = clearance(eye, dx, dy, dz, radius, scale > 1);
    // Obstructions pull in on this frame. Only the release is damped.
    available = clear < available ? clear : mix(available, clear, blend(13));
    const fraction = desired ? available / desired : 0;
    eye.x += dx * fraction; eye.y += dy * fraction; eye.z += dz * fraction;
    // Account for shoulder parallax, using the shortened arm. Ease this small
    // correction separately so releasing Focus cannot jerk the horizon.
    const along = focusRange + back * fraction;
    const across = side * fraction;
    const aimTilt = aim ? Math.atan2(focus.y - eye.y, Math.hypot(along, across)) : 0;
    focusYaw = mix(focusYaw, aim ? Math.atan2(across, along) : 0, frame);
    focusPitch = mix(focusPitch, aim ? aimTilt + angle + trim : 0, frame);
    if (!aim && !length) focusYaw = focusPitch = 0;
    camera.rotation.set(clamp(-angle - trim + focusPitch, -1.55, 1.55), heading + focusYaw, 0, 'YXZ');
    initialized = true;
    // Against a wall indoors the arm is often short, and a back a hand's breadth off fills the view.
    return { visible: available > (clearance.indoors ? 0.85 : 0.59) * scale, yaw: heading, pitch: tilt };
  }
  return { update, reset };
}
