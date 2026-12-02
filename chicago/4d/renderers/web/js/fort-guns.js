// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-3553: the first Fort Dearborn's guns, run out of their blockhouse ports while a jaunt stop
 * plays (a stage's `guns`, jaunt-stage.js).
 *
 * The owner, 2026-11-30, on the battle jaunt's council stop: "you talk about how cannons are
 * pointed and I don't see cannons". The stop's words are Wau-Bun's (ch. XVIII): the officers
 * "took command of the block-houses which overlooked the esplanade on which the council was held,
 * opened the port-holes, and pointed the cannon so as to command the whole assembly". So the guns
 * are drawn while that happens: each port's lid swings up, the gun runs out through it and is
 * laid on the gathering.
 *
 * What is recorded: Quaife (1913, ch. VI, after Cooper and Whistler's draught), "Two
 * blockhouses, one containing two small cannon, the other containing one, stood at the
 * northwestern and southeastern corners"; Whistler's own index lists "2 Port Holes for Cannon";
 * and Robert Dickson, at Chicago in March 1813, found "two brass cannon, one dismounted, the other
 * on wheels but in the river" (Quaife, ch. IX). So the guns are small and brass. Their size, a
 * light three-pounder's, the truck carriage, which port each stands at, the port's size and its
 * lid hinged at the top are reconstruction (docs/LIBERTIES.md L-1812-fort-guns): no drawing of
 * either blockhouse shows a port. The guns are drawn only while a stage asks for them; at other
 * times the ports stay shut and are not drawn (the blockhouse's own loopholes are the archetype's).
 *
 * A stage's gun: { structure, face: 'n'|'e'|'s'|'w', along, aim: [e, n], t, lay_m? }:
 *   structure  the blockhouse (a structure of the scene, with a jettied upper storey)
 *   face       the upper storey's wall it stands at
 *   along      metres along that wall's outer face, from its west end (n, s) or its south end (e, w)
 *   aim        the place it is laid on (local ENU metres), `lay_m` above the ground there (1.2)
 *   t          seconds into the stop when its port opens; it runs out and is laid after (GUN_TIMING)
 *
 *   createFortGuns({ parent, registry, buildings, groundAt }) -> { show(specs) -> { update(t), clear() } }
 *   gunPlan(sidecar, face, along)   the port in the structure's own frame (pure, for the tests)
 *   gunPose(t, spec)                lid, run and lay shares at stage time t (pure)
 */
import * as THREE from 'three';

/** A light brass three-pounder of the period, metres (reconstructed: no gun of the fort is described). */
export const GUN = Object.freeze({
  length_m: 1.37,          // base ring to muzzle face
  trunnion_m: 0.59,        // from the base ring
  bore_m: 0.037,           // radius
  carriage_floor_m: 0.68,  // bore above the floor on its truck carriage
  out_m: 0.36,             // how far the muzzle stands out of the wall's face, run out
  in_m: 0.3,               // ...and how far inside it, run in behind the shut lid
});
/** The port (reconstructed): an opening low in the upper storey's wall, a plank lid hinged at its top. */
export const PORT = Object.freeze({ width_m: 0.56, height_m: 0.52, lid_open_deg: 72, max_traverse_deg: 32, max_depress_deg: 14, max_elevate_deg: 4 });
/** Seconds after `t`: the lid swings up over `lid`, the gun runs out over `run` from `run_at`, is laid over `lay` from `lay_at`. */
export const GUN_TIMING = Object.freeze({ lid: 1.6, run_at: 2.2, run: 2.6, lay_at: 5.4, lay: 3.2 });
// Brass kept bright, as a garrison kept its guns (linear); the carriage's wood and the lid's planks.
const BRASS = [0.62, 0.42, 0.16], WOOD = 0x5c4a36, PLANK = 0x8a7a63, DARK = 0x0b0a09;

const ease = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

/** The lid's opening, the run out and the lay, each 0..1, at stage time `t` for a gun opened at `spec.t`. */
export function gunPose(t, spec) {
  const s = t - (Number.isFinite(spec?.t) ? spec.t : 0);
  return { lid: ease(s / GUN_TIMING.lid), run: ease((s - GUN_TIMING.run_at) / GUN_TIMING.run), lay: ease((s - GUN_TIMING.lay_at) / GUN_TIMING.lay) };
}

const value = (v) => (v && typeof v === 'object' && 'value' in v ? v.value : v);

/**
 * The port in the structure's own frame (glTF: x east, y up, z south; origin the footprint's
 * south-west corner at the foot of its walls): its centre on the upper storey's outer face, and
 * which way that face looks (a unit plan vector, x east, z south). Null where the structure has
 * no storey a gun could stand in.
 */
export function gunPlan(sidecar, face, along) {
  const pts = sidecar?.footprint?.polygon;
  if (!Array.isArray(pts) || pts.length < 3 || !['n', 'e', 's', 'w'].includes(face) || !Number.isFinite(along)) return null;
  const attrs = sidecar.attributes ?? {};
  const stories = Number(value(attrs.stories)) || 1, wall = Number(value(attrs.wall_height_m)) || 0;
  if (stories < 2 || !(wall > 0)) return null;
  const w = Math.max(...pts.map((p) => p[0])), d = Math.max(...pts.map((p) => p[1]));
  const o = value(attrs.kind) === 'blockhouse' ? Number(value(attrs.upper_overhang_m)) || 0 : 0;
  const floor = wall / stories + 0.18;                      // the jetty's floor plate (fort_structure.py)
  const y = floor + GUN.carriage_floor_m;
  const length = (face === 'n' || face === 's' ? w : d) + 2 * o;
  if (along < PORT.width_m / 2 || along > length - PORT.width_m / 2) return null;
  const u = -o + along;
  const plan = { w: [-o, u, -1, 0], e: [w + o, u, 1, 0], s: [u, -o, 0, -1], n: [u, d + o, 0, 1] }[face];
  // plan (east, north) -> glTF (x, z = -north)
  return { x: plan[0], y, z: -plan[1], out: [plan[2], plan[3] ? -plan[3] : 0], floor };
}

let parts = null;
function shared() {
  if (parts) return parts;
  // The barrel, turned about its axis (+x toward the muzzle), from the cascabel's knob to the
  // muzzle face and back down the bore: base ring, first and second reinforce, chase, the swell
  // of the muzzle, each step a small ring.
  const L = GUN.length_m, prof = [
    [0, -0.14], [0.03, -0.138], [0.042, -0.125], [0.044, -0.11], [0.03, -0.09], [0.026, -0.065], [0.06, -0.04], [0.1, -0.012],
    [0.116, 0], [0.116, 0.03], [0.106, 0.035], [0.104, 0.2], [0.1, 0.44], [0.104, 0.445], [0.104, 0.47], [0.094, 0.475],
    [0.091, 0.74], [0.096, 0.745], [0.096, 0.77], [0.084, 0.775], [0.078, 1.0], [0.072, 1.2], [0.069, 1.23], [0.074, 1.25],
    [0.086, 1.3], [0.088, 1.345], [0.084, L], [GUN.bore_m + 0.004, L], [GUN.bore_m, L - 0.01], [GUN.bore_m, L - 0.5], [0.0, L - 0.5]];
  const lathe = new THREE.LatheGeometry(prof.map(([r, x]) => new THREE.Vector2(r, x)), 20);
  lathe.rotateZ(-Math.PI / 2);                       // lathe axis +y -> +x
  lathe.computeVertexNormals();
  const trunnion = new THREE.CylinderGeometry(0.036, 0.036, 0.3, 12);
  trunnion.rotateX(Math.PI / 2);                      // across the barrel (z)
  const brass = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...BRASS, THREE.LinearSRGBColorSpace), metalness: 0.55, roughness: 0.42 });
  const bore = new THREE.MeshStandardMaterial({ color: DARK, roughness: 1 });
  const wood = new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.9 });
  const plank = new THREE.MeshStandardMaterial({ color: PLANK, roughness: 0.92 });
  const dark = new THREE.MeshBasicMaterial({ color: DARK });
  // A truck carriage: two stepped cheeks, two axletrees, four small wheels (trucks).
  const cheek = new THREE.BoxGeometry(0.95, 0.5, 0.08);
  const axle = new THREE.CylinderGeometry(0.04, 0.04, 0.5, 8).rotateX(Math.PI / 2);
  const truck = new THREE.CylinderGeometry(0.15, 0.15, 0.07, 14).rotateX(Math.PI / 2);
  const muzzleHole = new THREE.CircleGeometry(GUN.bore_m, 14).rotateY(Math.PI / 2);
  const port = new THREE.PlaneGeometry(PORT.width_m, PORT.height_m);
  const lid = new THREE.BoxGeometry(PORT.width_m + 0.1, PORT.height_m + 0.08, 0.05).translate(0, -(PORT.height_m + 0.08) / 2, 0.025);
  parts = { lathe, trunnion, cheek, axle, truck, muzzleHole, port, lid, brass, bore, wood, plank, dark };
  return parts;
}

/** One gun at its port: { root (on the wall, facing out), lid pivot, gun (runs and is laid) }. */
function makeGun() {
  const p = shared();
  const root = new THREE.Group();
  root.name = 'fort-gun';
  // The opening, a hair proud of the logs (as the archetype's loopholes are), and its lid.
  const hole = new THREE.Mesh(p.port, p.dark);
  hole.position.z = 0.03;
  root.add(hole);
  const hinge = new THREE.Group();
  hinge.position.set(0, PORT.height_m / 2 + 0.04, 0.035);
  const lid = new THREE.Mesh(p.lid, p.plank);
  hinge.add(lid);
  root.add(hinge);
  // The gun: laid about the port's centre; +x of `gun` is toward the muzzle.
  const lay = new THREE.Group();
  lay.rotation.y = -Math.PI / 2;      // the barrel's +x looks out of the wall (+z of root)
  root.add(lay);
  const gun = new THREE.Group();
  lay.add(gun);
  const barrel = new THREE.Mesh(p.lathe, p.brass);
  barrel.position.x = -GUN.trunnion_m;
  gun.add(barrel);
  const hole2 = new THREE.Mesh(p.muzzleHole, p.bore);
  hole2.position.x = GUN.length_m - GUN.trunnion_m - 0.004;
  gun.add(hole2);
  gun.add(new THREE.Mesh(p.trunnion, p.brass));
  const floor = -GUN.carriage_floor_m;
  for (const side of [-1, 1]) {
    const c = new THREE.Mesh(p.cheek, p.wood);
    c.position.set(-0.3, floor + 0.4, side * 0.17);
    gun.add(c);
  }
  for (const [x] of [[0.05], [-0.6]]) {
    const a = new THREE.Mesh(p.axle, p.wood);
    a.position.set(x, floor + 0.15, 0);
    gun.add(a);
    for (const side of [-1, 1]) {
      const t = new THREE.Mesh(p.truck, p.wood);
      t.position.set(x, floor + 0.15, side * 0.25);
      gun.add(t);
    }
  }
  root.traverse((o) => { if (o.isMesh) { o.castShadow = o.material !== p.dark && o.material !== p.bore; o.receiveShadow = true; } });
  return { root, hinge, lay, gun };
}

/**
 * The fort's guns for the stages that run them out. `registry` (id -> { sidecar }) and
 * `buildings.matrixOf(id)` place each port where its blockhouse is drawn; `groundAt(e, n)` is the
 * ground's height at the place a gun is laid on.
 */
export function createFortGuns({ parent = null, registry = null, buildings = null, groundAt = () => 0 } = {}) {
  const group = new THREE.Group();
  group.name = 'fort-guns';
  parent?.add?.(group);
  return {
    group,
    show(specs) {
      const guns = [];
      for (const spec of Array.isArray(specs) ? specs : []) {
        const rec = registry?.get?.(spec?.structure);
        const m = buildings?.matrixOf?.(spec?.structure);
        const plan = rec && m ? gunPlan(rec.sidecar, spec.face, Number(spec.along)) : null;
        if (!plan) continue;
        const holder = new THREE.Group();
        holder.matrixAutoUpdate = false;
        holder.matrix.copy(m);
        const g = makeGun();
        g.root.position.set(plan.x, plan.y, plan.z);
        g.root.rotation.y = Math.atan2(plan.out[0], plan.out[1]);   // root +z along the face's outward plan vector
        holder.add(g.root);
        group.add(holder);
        // The lay: the place aimed at, in the root's own frame, as a turn and a dip from straight out.
        group.updateMatrixWorld(true);
        let yaw = 0, pitch = 0;
        const aim = Array.isArray(spec.aim) && spec.aim.length === 2 ? spec.aim : null;
        if (aim) {
          const lay = Number.isFinite(spec.lay_m) ? spec.lay_m : 1.2;
          const tgt = new THREE.Vector3(aim[0], groundAt(aim[0], aim[1]) + lay, -aim[1]);
          const local = g.root.worldToLocal(tgt);
          const flat = Math.hypot(local.x, local.z);
          const lim = (PORT.max_traverse_deg * Math.PI) / 180;
          yaw = Math.max(-lim, Math.min(lim, Math.atan2(local.x, local.z)));
          pitch = Math.max((-PORT.max_depress_deg * Math.PI) / 180, Math.min((PORT.max_elevate_deg * Math.PI) / 180, Math.atan2(local.y, flat)));
        }
        guns.push({ spec, g, holder, yaw, pitch });
      }
      const pose = (t) => {
        for (const x of guns) {
          const k = gunPose(t, x.spec);
          x.g.hinge.rotation.x = (-PORT.lid_open_deg * Math.PI / 180) * k.lid;
          // Run out along the barrel's line, laid only once out (the port allows no turn before).
          x.g.gun.position.x = -(GUN.length_m - GUN.trunnion_m) - GUN.in_m + (GUN.in_m + GUN.out_m) * k.run;
          x.g.lay.rotation.set(0, -Math.PI / 2 + x.yaw * k.lay, 0);
          x.g.gun.rotation.z = x.pitch * k.lay;
        }
      };
      pose(0);
      return {
        get count() { return guns.length; },
        /** Stage time `t` (s): each gun's lid, run and lay. */
        update(t) { pose(Number.isFinite(t) ? t : 0); },
        set visible(v) { for (const x of guns) x.holder.visible = !!v; },
        /** Where each gun is now: lid open, run out, laid (0..1), for snapshots and the tests. */
        state(t) { return guns.map((x) => ({ structure: x.spec.structure, face: x.spec.face, ...gunPose(t, x.spec),
          yaw_deg: +((x.yaw * 180) / Math.PI).toFixed(1), pitch_deg: +((x.pitch * 180) / Math.PI).toFixed(1) })); },
        clear() { for (const x of guns) x.holder.removeFromParent(); guns.length = 0; },
      };
    },
  };
}
