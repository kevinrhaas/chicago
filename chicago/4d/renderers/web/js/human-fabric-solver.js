// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * A short-range cloth simulation in metres. Each particle has a moving
 * attachment (its skinned position) and an allowance for motion around it.
 * The fitted shape and the long swing of the skirt are already in that pose.
 * Neighbour and diagonal links resist stretching and shearing. Longer links
 * across folds resist bending. Only the anchors travel rigidly with the pose.
 *
 * Distances use extended position-based dynamics (XPBD, Macklin et al.,
 * 2016). These settings are reconstructed for the game meshes, in units of a
 * particle of inverse mass 1. They are not measured historical fabric data.
 */

// Stretch and bend compliance, restoring frequency (rad/s), damping ratio,
// air resistance (/s). A heavy coat keeps its cut and trails a little longer.
const CLOTH = {
  cotton:  [3e-6, 1.5e-4, 15, 0.60, 1.2],
  linen:   [2e-6, 8.0e-5, 16, 0.62, 1.6],
  wool:    [5e-6, 4.0e-5, 18, 0.48, 0.6],
  silk:    [4e-6, 3.0e-4, 12, 0.65, 2.5],
  leather: [1e-6, 1.5e-5, 23, 0.55, 0.4],
};
const GRAVITY = 9.81;
const HZ = 120;

function links(pairs, rest, compliance, give) {
  const count = pairs.length / 2;
  if (!Number.isInteger(count)) throw new RangeError('Expected pairs of fabric particle indices');
  for (let i = 0; i < pairs.length; i++) {
    if (!Number.isInteger(pairs[i]) || pairs[i] < 0 || pairs[i] >= rest.length / 3) {
      throw new RangeError('Fabric link outside the garment');
    }
  }
  const lengths = new Float32Array(count);
  for (let k = 0; k < count; k++) {
    const a = pairs[2 * k] * 3, b = pairs[2 * k + 1] * 3;
    lengths[k] = Math.hypot(rest[a] - rest[b], rest[a + 1] - rest[b + 1], rest[a + 2] - rest[b + 2]);
  }
  return { pairs, lengths, compliance, give, preferred: new Float32Array(count), lambda: new Float32Array(count) };
}

// Prevent a stretched elbow or a bent knee from pulling cloth through the
// body in an attempt to recover the bind pose. Keep the cut length while it
// is close to the posed one, and follow larger changes with a little give.
function project(links, p, target, mass, invH2, first) {
  const { lengths, pairs, compliance, give, preferred, lambda } = links;
  const alpha = compliance * invH2;
  for (let k = 0; k < lengths.length; k++) {
    const i = pairs[2 * k], j = pairs[2 * k + 1];
    const wi = mass[i], wj = mass[j];
    if (wi + wj === 0) continue;
    const a = i * 3, b = j * 3;
    if (first) {
      const u = target[a] - target[b], v = target[a + 1] - target[b + 1], w = target[a + 2] - target[b + 2];
      const posed = Math.sqrt(u * u + v * v + w * w);
      preferred[k] = Math.min(posed * (1 + give), Math.max(posed * (1 - give), lengths[k]));
      lambda[k] = 0;
    }
    let x = p[a] - p[b], y = p[a + 1] - p[b + 1], z = p[a + 2] - p[b + 2];
    const dist = Math.sqrt(x * x + y * y + z * z);
    let norm = dist;
    // A contact may have collapsed two neighbours onto exactly the same point.
    if (norm < 1e-8) {
      x = target[a] - target[b]; y = target[a + 1] - target[b + 1]; z = target[a + 2] - target[b + 2];
      norm = Math.sqrt(x * x + y * y + z * z);
      if (norm < 1e-8) continue;
    }
    const delta = (preferred[k] - dist - alpha * lambda[k]) / (wi + wj + alpha);
    lambda[k] += delta;
    const da = delta * wi / norm, db = delta * wj / norm;
    p[a] += x * da; p[a + 1] += y * da; p[a + 2] += z * da;
    p[b] -= x * db; p[b + 1] -= y * db; p[b + 2] -= z * db;
  }
}

// Broad phase once a frame, sweeping along the hanging direction. Two
// far-apart parts of one pattern can meet on a folded sleeve or skirt.
// Ignore immediate neighbours in the flat cloth. At a contact preserve
// the ordering in the animated pose and share the push by inverse mass.
function foldContacts(rest, radius, mass, thickness) {
  const order = Uint32Array.from(mass.keys()), pairs = [];
  let reach = thickness;
  for (const r of radius) reach = Math.max(reach, 2 * r + thickness);
  function collect(target) {
    pairs.length = 0;
    // Neighbouring frames are almost sorted. Restore the order in place
    // without a comparison callback or a temporary array on every frame.
    for (let i = 1; i < order.length; i++) {
      const id = order[i], y = target[3 * id + 1];
      let j = i;
      while (j > 0 && target[3 * order[j - 1] + 1] > y) {
        order[j] = order[j - 1];
        j--;
      }
      order[j] = id;
    }
    for (let i = 0; i < order.length; i++) {
      const u = order[i], a = 3 * u;
      for (let j = i + 1; j < order.length; j++) {
        const w = order[j], b = 3 * w;
        const y = target[b + 1] - target[a + 1];
        if (y > reach) break;
        if (!mass[u] && !mass[w]) continue;
        const x = target[b] - target[a], z = target[b + 2] - target[a + 2];
        const reachPair = thickness + radius[u] + radius[w];
        if (x * x + y * y + z * z > reachPair * reachPair) continue;
        if ((rest[a] - rest[b]) ** 2 + (rest[a + 1] - rest[b + 1]) ** 2 +
            (rest[a + 2] - rest[b + 2]) ** 2 < (4 * thickness) ** 2) continue;
        pairs.push(u, w);
      }
    }
  }
  function separate(p, target) {
    for (let k = 0; k < pairs.length; k += 2) {
      const u = pairs[k], w = pairs[k + 1], a = 3 * u, b = 3 * w;
      const x = target[b] - target[a], y = target[b + 1] - target[a + 1], z = target[b + 2] - target[a + 2];
      const d2 = x * x + y * y + z * z;
      if (d2 < 1e-10) continue;
      const projected = x * (p[b] - p[a]) + y * (p[b + 1] - p[a + 1]) + z * (p[b + 2] - p[a + 2]);
      const gap = Math.min(thickness * Math.sqrt(d2), d2) - projected;
      if (gap <= 0) continue;
      const push = gap / (d2 * (mass[u] + mass[w])), da = mass[u] * push, db = mass[w] * push;
      p[a] -= da * x; p[a + 1] -= da * y; p[a + 2] -= da * z;
      p[b] += db * x; p[b + 1] += db * y; p[b + 2] += db * z;
    }
  }
  return { collect, separate };
}

/**
 * rest and targets are xyz triples in the same, preferably nearby, world
 * frame. Give the solver the real first pose with reset(targets) when it
 * differs from rest. Weights are inverse masses, limits are radii in metres.
 * Reuse the input topology and the returned positions for the solver's life.
 * collide(positions, fraction) projects body, layer and ground contacts in
 * place at the given fraction of this frame. Do not retain its arguments.
 */
export function createFabricSolver({ rest, weights, limits, edges = [], bends = [], material = 'cotton', thickness = 0 }) {
  const n = weights.length;
  if (rest.length !== 3 * n || limits.length !== n) throw new RangeError('Inconsistent fabric particle counts');
  const [stretch, flex, omega, damping, air] = Object.hasOwn(CLOTH, material) ? CLOTH[material] : CLOTH.cotton;
  const weave = links(edges, rest, stretch, 0.045), folds = links(bends, rest, flex, 0.08);
  const mass = new Float32Array(n), stiffness = new Float32Array(n), friction = new Float32Array(n);
  const radius = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (!(limits[i] > 0 && weights[i] > 0)) continue;
    mass[i] = weights[i];
    radius[i] = limits[i];
    // Leave some travel in reserve even when a small patch hangs unsupported.
    stiffness[i] = Math.max(omega * omega, 2 * GRAVITY / radius[i]);
    friction[i] = 2 * damping * Math.sqrt(stiffness[i]);
  }
  const foldsTouch = thickness > 0 ? foldContacts(rest, radius, mass, thickness) : null;
  const positions = new Float32Array(rest), velocity = new Float32Array(rest.length);
  const frameStart = new Float32Array(rest), target = new Float32Array(rest), previous = new Float32Array(rest.length);

  function reset(targets = rest) {
    if (targets.length !== positions.length) throw new RangeError('Fabric pose changed size');
    positions.set(targets); target.set(targets); frameStart.set(targets); velocity.fill(0);
    return positions;
  }

  // Move the origin of a long walk without losing inertia. The next
  // step overwrites the integration scratch array before reading it.
  function translate(x, y, z) {
    for (const data of [positions, target, frameStart]) {
      for (let i = 0; i < data.length; i += 3) {
        data[i] += x; data[i + 1] += y; data[i + 2] += z;
      }
    }
  }

  function step(dt, targets, collide) {
    if (targets.length !== positions.length) throw new RangeError('Fabric pose changed size');
    // Do not integrate a long stall, a seek, a teleport or a change of origin.
    if (!(dt >= 0 && dt <= 0.125)) return reset(targets);
    const paused = dt < 1e-6;
    const snap = paused ? 0 : 0.6 + 8 * dt;
    for (let j = 0; j < targets.length; j++) {
      if (Math.abs(targets[j] - frameStart[j]) > snap) return reset(targets);
    }
    if (paused) return positions;
    foldsTouch?.collect(targets);
    const steps = Math.ceil(dt * HZ), h = dt / steps, invH = 1 / h;
    const p = positions;
    for (let s = 1; s <= steps; s++) {
      const fraction = s / steps;
      previous.set(p);
      // Implicit integration of gravity, air drag and damped attachment to
      // the moving cloth. The relative damping term uses the target's travel,
      // so a constant walking speed produces very little drag on a cuff.
      for (let i = 0; i < n; i++) {
        const k = stiffness[i] * h * h, drag = friction[i] * h;
        const scale = 1 / (1 + k + drag + air * h);
        for (let j = 3 * i; j < 3 * i + 3; j++) {
          const q = frameStart[j] + (targets[j] - frameStart[j]) * fraction;
          const travel = q - target[j];
          target[j] = q;
          p[j] = mass[i] ? p[j] + scale * (velocity[j] * h + k * (q - p[j]) + drag * travel) : q;
        }
        if (mass[i]) p[3 * i + 1] -= GRAVITY * h * h * scale;
      }
      for (let pass = 0; pass < 2; pass++) {
        project(weave, p, target, mass, invH * invH, pass === 0);
        project(folds, p, target, mass, invH * invH, pass === 0);
        foldsTouch?.separate(p, target);
        if (collide) collide(p, fraction);
        // Keep seams exact even if a contact projects a whole patch. Tether
        // distances also cap the energy that an abrupt change can inject.
        for (let i = 0, j = 0; i < n; i++, j += 3) {
          if (!mass[i]) {
            p[j] = target[j]; p[j + 1] = target[j + 1]; p[j + 2] = target[j + 2];
            continue;
          }
          const x = p[j] - target[j], y = p[j + 1] - target[j + 1], z = p[j + 2] - target[j + 2];
          const d2 = x * x + y * y + z * z;
          if (d2 > radius[i] * radius[i]) {
            const t = radius[i] / Math.sqrt(d2);
            p[j] = target[j] + x * t; p[j + 1] = target[j + 1] + y * t; p[j + 2] = target[j + 2] + z * t;
          }
        }
      }
      for (let j = 0; j < p.length; j++) velocity[j] = (p[j] - previous[j]) * invH;
    }
    frameStart.set(targets);
    return positions;
  }

  return { positions, reset, step, translate };
}
