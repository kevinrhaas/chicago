// SPDX-License-Identifier: GPL-3.0-or-later
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { HumanActor } from './humans.js';
import { resolveHumanIdentity } from './human-identity.js';
import { disposeLoadedAsset } from './scene-loader.js';
import { createDrivenAssembly, createTeamsterAssembly } from './town-transport.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { fitHorseSupport, roughHorseSupport } from './transport-support.js';
import { createDriverLife } from './driver-life.js';
import { clothHuman } from './fabric.js';
import { weatherGarments } from './garment-weather.js';
import { loadLivery, dressInLivery } from './driver-livery.js';
import { acquireDraftHorse, draftHorseTextureCap } from './draft-horse-assets.js';
import { createHorseGait, attachHorseLods, loadGaitClip, LEGS_M_S } from './horse-rig.js';
import { applyHorseAppearance } from './horse-appearance.js';
import { applyCoachwork } from './coachwork.js';
import { lightFigure } from './figure-light.js';
import { createCabDoor, showCabInside } from './cab-door.js';
import { seatInCab, passengerRoot, pressOnCushion } from './cab-passenger.js';
import { plainTransmissiveGlass } from './glass.js';
import { createCheckpoint } from './boot-phases.js';


/** T-3557: hoof support over an admitted carriage drive (a kerb ramp, a coach-house floor):
 *  the same nine samples as fitHorseSupport, their plane, with no standing bound (it is a
 *  step up or down, walked, not stood on); the hoofs rest on its highest sample. */
function rampSupport({ e, n, yaw, heightAt, half_width_m = .35, half_length_m = .89 }) {
  const c = Math.cos(yaw), s = Math.sin(yaw), samples = [];
  for (const x of [-half_width_m, 0, half_width_m]) for (const z of [-half_length_m, 0, half_length_m]) {
    const h = heightAt(e + c * x + s * z, n + s * x - c * z);
    if (!Number.isFinite(h)) throw Error('driven assembly: no ground under the team on the drive');
    samples.push({ x, z, h });
  }
  const mean = samples.reduce((a, p) => a + p.h, 0) / samples.length;
  const a = samples.reduce((t, p) => t + p.x * (p.h - mean), 0) / samples.reduce((t, p) => t + p.x * p.x, 0);
  const b = samples.reduce((t, p) => t + p.z * (p.h - mean), 0) / samples.reduce((t, p) => t + p.z * p.z, 0);
  const top = Math.max(...samples.map(p => p.h - (mean + a * p.x + b * p.z)));
  const length = Math.hypot(a, 1, b);
  return { height_m: mean + top, normal_local_xyz: [-a / length, 1 / length, -b / length], ramp: true };
}

let nextHoofAssembly = 0;

/** Actual portable assets, never an identity/wardrobe or idle-only fallback. */
export function createDrivenAssemblyLoader({ sceneId, people, profiles = [], humanAssets,
  confidence, heightAt, horseSpec, horseSupportDomain, coatRecipe = null, makeHitch, adoptPerson = () => () => {},
  moduleBase = new URL('../', import.meta.url), driverLod = 0, prepareFigure = null, createWalker = null, rampHeightAt = null }) {
  if (!humanAssets || typeof makeHitch !== 'function') throw Error('driven assembly: portable humans and actual visible hitch loader required');
  const horseSpecCopy = { ...horseSpec };
  if (!Number.isFinite(horseSpecCopy.stride_m) || horseSpecCopy.stride_m <= 0 || !horseSpecCopy.walk_clip) throw Error('driven assembly: explicit in-place WALK travel contract required');
  if (!['source_native', 'organic_dielectric_v1'].includes(horseSpecCopy.material_variant)) throw Error('driven assembly: explicit reviewed horse material variant required');
  if (horseSpecCopy.support_domain && (!horseSupportDomain
    || horseSupportDomain.half_width_m !== horseSpecCopy.support_domain.half_width_m
    || horseSupportDomain.half_length_m !== horseSpecCopy.support_domain.half_length_m)) {
    throw Error('driven assembly: same validated support domain as route preflight required');
  }
  const horseLeases = [];
  // T-3497: the photographic farm wagon ships meshopt-compressed (EXPORT-RECEIPT.json).
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const assetURL = file => new URL(file, moduleBase).href;
  // T-3559: the horse's mid and far levels (horse-rig.js), leased with the near one. A device
  // whose horse maps are capped (a phone saving memory) takes only the far level: its near maps
  // are already the mid level's size, and the far level is where its triangles are saved.
  const lodLevels = () => Object.keys(horseSpecCopy.lods ?? {}).filter(level => level === 'far' || !draftHorseTextureCap());
  const acquireHorse = async () => {
    const levels = lodLevels();
    const settled = await Promise.allSettled([horseSpecCopy, ...levels.map(level => horseSpecCopy.lods[level])]
      .map(spec => acquireDraftHorse({ url: assetURL(spec.file), sha256: spec.sha256,
        materialVariant: horseSpecCopy.material_variant, loader })));
    const failed = settled.find(r => r.status === 'rejected');
    if (failed) { for (const r of settled) if (r.status === 'fulfilled') r.value.release(); throw failed.reason; }
    const [near, ...rest] = settled.map(r => r.value);
    const lease = { asset: near.asset, lods: Object.fromEntries(levels.map((level, i) => [level, rest[i].asset])),
      release() { near.release(); for (const r of rest) r.release(); } };
    horseLeases.push(lease);
    return lease.asset;
  };
  const lodsOf = template => horseLeases.find(lease => lease.asset === template)?.lods ?? {};
  // T-3559: the trot, and T-3560 the canter and gallop (tools/horse_walk_v2.mjs), when the
  // horse's spec carries them: a team the visitor drives can be urged on (team-drive.js).
  const fastClips = {};
  const acquireGaitClip = g => horseSpecCopy[`${g}_clip_file`] ? (fastClips[g] ??= loadGaitClip(assetURL(horseSpecCopy[`${g}_clip_file`]), {
    sha256: horseSpecCopy[`${g}_clip_sha256`], name: horseSpecCopy[`${g}_clip`], modelSha256: horseSpecCopy.sha256, cycle_m: horseSpecCopy[`${g}_stride_m`],
  }).catch(error => { delete fastClips[g]; throw error; })) : Promise.resolve(null);
  const acquireFastClips = async () => {
    const [trot, canter, gallop] = await Promise.all(['trot', 'canter', 'gallop'].map(acquireGaitClip));
    return { trot, canter: trot && canter, gallop: trot && canter && gallop };
  };
  // T-2803: a walk generated for this GLB (tools/horse_walk_v2.mjs), bound by its
  // bytes, played by travelled metres exactly as the embedded careful walk is.
  let walkClip = null;
  const acquireWalkClip = () => (walkClip ??= (async () => {
    const response = await fetch(assetURL(horseSpecCopy.walk_clip_file));
    if (!response.ok) throw Error(`driven assembly: horse walk HTTP${response.status}`);
    const bytes = await response.arrayBuffer();
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
      .map(n => n.toString(16).padStart(2, '0')).join('');
    if (hash !== horseSpecCopy.walk_clip_sha256) throw Error('driven assembly: horse walk clip differs from its binding');
    const clip = JSON.parse(new TextDecoder().decode(bytes));
    if (clip.schema !== 'chicago4d_inplace_walk_clip_v1' || clip.name !== horseSpecCopy.walk_clip
      || clip.model_sha256 !== horseSpecCopy.sha256 || clip.cycle_m !== horseSpecCopy.stride_m
      || !(clip.duration_s > 0) || !Array.isArray(clip.tracks) || !clip.tracks.length) throw Error('driven assembly: horse walk clip lacks the in-place travel contract');
    return new THREE.AnimationClip(clip.name, clip.duration_s, clip.tracks.map(t => t.type === 'quaternion'
      ? new THREE.QuaternionKeyframeTrack(t.name, t.times, t.values) : new THREE.VectorKeyframeTrack(t.name, t.times, t.values)));
  })().catch(error => { walkClip = null; throw error; }));
  // T-3398/T-3409: a driver's draped wardrobe (tools/human_wardrobe.py), bound by its bytes.
  const liveries = new Map();
  const acquireLivery = row => {
    if (!row.driver_livery_file) return null;
    const key = `${row.driver_livery_file}|${row.driver_livery_sha256}`;
    if (!liveries.has(key)) liveries.set(key, loadLivery(assetURL(row.driver_livery_file), row.driver_livery_sha256)
      .catch(error => { liveries.delete(key); throw error; }));
    return liveries.get(key);
  };
  const releaseHorse = template => {
    const index = horseLeases.findIndex(lease => lease.asset === template);
    if (index < 0) return;
    horseLeases.splice(index, 1)[0].release();
  };
  // The two-horse team, its distance-driven walk and its support on the ground (T-2803).
  const makeTeam = (row, template, walk, { trot = null, canter = null, gallop = null } = {}) => {
    const group = new THREE.Group(); group.name = `team:${row.id}`;
    const horses = [];
    const hoofAssembly = ++nextHoofAssembly; let hoofEpoch = 0;
    const retireHorse = horse => {
      horse.appearance?.dispose();
      horse.lods?.dispose();
      horse.mixer?.stopAllAction(); horse.mixer?.uncacheRoot(horse.root);
      const skeletons = new Set(); horse.root.traverse(node => { if (node.isSkinnedMesh) skeletons.add(node.skeleton); });
      for (const skeleton of skeletons) skeleton.dispose();
      horse.root.removeFromParent();
    };
    try { for (const side of [-1, 1]) {
      const root = cloneSkinned(template.scene), horse = { root };
      horses.push(horse); // Error cleanup owns this skeleton before decoration.
      root.traverse(node => { if (node.isMesh) node.frustumCulled = false; });
      // T-3559: the mid and far levels ride the near clone's own bones (horse-rig.js).
      horse.lods = attachHorseLods(root, lodsOf(template), { sourceSha256: horseSpecCopy.sha256 });
      // T-3557: a row may wear another's coats (the Glessner team, driven, is the parked pair).
      horse.appearance = applyHorseAppearance(root, { recipe: coatRecipe,
        sourceSha: horseSpecCopy.sha256, scene: sceneId, row: row.horse_coat_row ?? row.id,
        individual: side === 1 ? 'left' : 'right', confidence });
      root.position.set(side * row.team_half_spacing_m, 0, 0);
      group.add(root);
      const savedHorse = row.initial_assembly_state?.horse?.[side === -1 ? 0 : 1];
      // T-3559: the walk and (where the spec has them) the trot, canter and gallop, blended by
      // pace (horse-rig.js).
      const gaits = horse.gaits = createHorseGait(root, { walk, walkCycle_m: horseSpecCopy.stride_m,
        trot, trotCycle_m: horseSpecCopy.trot_stride_m ?? null, canter, canterCycle_m: horseSpecCopy.canter_stride_m ?? null,
        gallop, gallopCycle_m: horseSpecCopy.gallop_stride_m ?? null, gait_m: savedHorse?.distance_m ?? 0 });
      const mixer = horse.mixer = gaits.mixer, action = gaits.walkAction;
      horse.audioId = side === 1 ? 'left' : 'right';
      horse.hoofNodes = Object.fromEntries(['fore_l', 'hind_r', 'fore_r', 'hind_l']
        .map(foot => [foot, root.getObjectByName(`${foot}_hoof`)]));
      Object.assign(horse, { action, distance: savedHorse?.distance_m ?? 0, prior: null, x: root.position.x });
    } } catch (error) { for (const horse of horses) retireHorse(horse); throw error; }
    let teamDisposed = false;
    return {
      root: group, horses,
      poseVehicle(pose) {
        if (teamDisposed) return;
        // The team's group may be swung with the fore-carriage (town-transport.js): each
        // horse heads where its own place on the turning vehicle is going, less that swing.
        const turn = group.rotation.y, c = Math.cos(turn), s = Math.sin(turn);
        for (const horse of horses) {
          const x = group.position.x + c * horse.x, lead = pose.rootAhead + group.position.z - s * horse.x;
          horse.root.rotation.y = Math.atan2(pose.curvature * lead, 1 - pose.curvature * x) - turn;
          group.updateWorldMatrix(true, true);
          const current = horse.root.getWorldPosition(new THREE.Vector3());
          const localYaw = horse.root.rotation.y;
          const at = { e: current.x, n: -current.z, yaw: pose.yaw + turn + localYaw };
          let support;
          try {
            // T-3917: a team the stage stands in the lake: its horses on the same depth as its wheels.
            if (pose.given) support = { height_m: pose.height, normal_local_xyz: [0, 1, 0], staged: true };
            else if (pose.ramp) {
              // T-3557: on the coach house's drive the team walks over the kerb ramp.
              const ground = (x, y) => { const h = heightAt(x, y); return Number.isFinite(h) ? h : rampHeightAt?.(x, y); };
              try { support = fitHorseSupport({ ...at, heightAt: ground, ...horseSupportDomain }); }
              catch { support = rampSupport({ ...at, heightAt: ground, ...horseSupportDomain }); }
            } else if (pose.rough) {
              // T-3558: a rutted earth street (1835): the certified plane where the ground gives
              // one, else the hooves walk the ruts, bedded no deeper than the drawn street.
              try { support = fitHorseSupport({ ...at, heightAt, ...horseSupportDomain }); }
              catch { support = roughHorseSupport({ ...at, heightAt, ...horseSupportDomain }); }
            } else support = fitHorseSupport({ ...at, heightAt, ...horseSupportDomain });
          } catch (error) {
            // T-3553: a team a jaunt's stage walks off its certified road (the 1812 column on
            // the beach) stands upright on the ground beneath it rather than not at all.
            if (!pose.staged) throw error;
            const ground = heightAt(current.x, -current.z);
            support = { height_m: Number.isFinite(ground) ? ground : pose.height, normal_local_xyz: [0, 1, 0], staged: true };
          }
          const tilt = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0),
            new THREE.Vector3().fromArray(support.normal_local_xyz));
          if (pose.rough && (pose.pitch || pose.roll)) {
            // T-3558: the wagon leans in the ruts, its team does not lean with it. Each horse is
            // set in the leaning frame so that its world height is its own support's, and it
            // heads level: the wagon's lean is taken off before its own heading and tilt.
            const m = group.matrixWorld.elements, { x: hx, z: hz } = horse.root.position;
            horse.root.position.y = (support.height_m - m[13] - m[1] * hx - m[9] * hz) / m[5];
            const unlean = new THREE.Quaternion().setFromEuler(new THREE.Euler(-(pose.pitch ?? 0), 0, -(pose.roll ?? 0), 'ZXY'));
            const swingY = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn);
            horse.root.quaternion.copy(swingY.clone().invert()).multiply(unlean).multiply(swingY)
              .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), localYaw)).multiply(tilt);
          } else {
            horse.root.position.y = support.height_m - pose.height;
            horse.root.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), localYaw).multiply(tilt);
          }
          horse.support = support;
          group.updateWorldMatrix(true, true);
          horse.root.getWorldPosition(current);
          // T-3557: a team backed under the visitor's reins steps backwards. The heard hoof
          // distance only grows (audio reads it as metres walked); the gait's own phase is signed.
          const step = horse.prior ? current.distanceTo(horse.prior) : 0;
          // no quicker than a hard gallop's beat, however fast the visitor drives it (horse-rig.js)
          horse.distance += step * Math.min(1, LEGS_M_S / Math.max(Math.abs(pose.speed_m_s) || 0, 1e-6));
          const signed = pose.reversing ? -step : step;
          horse.gait = (horse.gait ?? horse.distance) + signed;
          horse.prior = current;
          // The pace (for the trot's share) on the journey's own clock: the tick that moved the
          // team says how long it took and how fast it went (transport-loop.js `clocked`). A pose
          // no tick moved keeps the blend where it is (T-3553: read off the wall clock, the walk
          // and the trot flickered, and the legs, rump and tail with them).
          const clocked = Number.isFinite(pose.tick_s) && pose.tick_s > 0 && Number.isFinite(pose.speed_m_s);
          if (clocked) horse.pace = pose.speed_m_s;
          horse.gaits.advance(signed, horse.pace ?? 0, clocked ? pose.tick_s : 0, { hold: !clocked && horse.pace != null });
        }
      },
      audioHoofState() {
        // T-3587: every year's driven team is heard hoof by hoof (was 1812 only).
        if (teamDisposed || !group.visible || horses.some(h => !h.support)) return null;
        group.updateWorldMatrix(true, true);
        return { epoch: `${hoofAssembly}:${hoofEpoch}`, horses: horses
          .filter(h => h.root.visible && Object.values(h.hoofNodes).every(n => n?.isBone))
          .map(h => ({ id: h.audioId, distanceM: h.distance, strideM: horseSpecCopy.stride_m,
            modelSha256: horseSpecCopy.sha256, clipSha256: horseSpecCopy.walk_clip_sha256,
            hooves: Object.fromEntries(Object.entries(h.hoofNodes).map(([foot, node]) => {
              const p = node.getWorldPosition(new THREE.Vector3());
              return [foot, { x: p.x, y: p.y, z: p.z }];
            })),
          })) };
      },
      stop() { hoofEpoch++; }, // Keep the gait phase; a hold invalidates audio crossings.
      /** T-3559: each horse at the level its distance from the viewer calls for. */
      updateLod(viewer) {
        if (teamDisposed || !viewer) return;
        const at = new THREE.Vector3();
        for (const horse of horses) horse.lods?.update(horse.root.getWorldPosition(at).distanceTo(viewer));
      },
      snapshot() { return horses.map(horse => ({ distance_m: horse.distance, support: horse.support, ...(horse.appearance.identity ? { appearance: horse.appearance.identity } : {}) })); },
      dispose() {
        if (teamDisposed) return;
        teamDisposed = true;
        for (const horse of horses) retireHorse(horse);
        releaseHorse(template);
      },
    };
  };
  // Kevin, 2026-11-16: "we should have a lot of them running on loops around the city". A
  // teamster's wagon is one photographic GLB shared by every team that draws it: parsed once,
  // each team a clone of its scene (the same geometry, materials and maps), the parse let go
  // when the last team using it is put away. Each team used to fetch and parse its own copy,
  // its six maps and all, which a town of wagons cannot afford on a phone.
  const wagons = new Map();
  const acquireWagon = async row => {
    const key = `${row.vehicle_file}|${row.vehicle_glb_sha256}`;
    let entry = wagons.get(key);
    if (!entry) {
      entry = { users: 0, gltf: (async () => {
        const response = await fetch(assetURL(row.vehicle_file));
        if (!response.ok) throw Error(`driven assembly: vehicle HTTP${response.status}`);
        const bytes = await response.arrayBuffer();
        const sha256 = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(n => n.toString(16).padStart(2, '0')).join('');
        if (sha256 !== row.vehicle_glb_sha256) throw Error('driven assembly: actual vehicle differs from its row');
        return loader.parseAsync(bytes, new URL('.', assetURL(row.vehicle_file)).href)
          .then((gltf) => { plainTransmissiveGlass(gltf.scene); return gltf; });
      })() };
      wagons.set(key, entry);
    }
    entry.users++;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      if (--entry.users > 0 || wagons.get(key) !== entry) return;
      wagons.delete(key);
      entry.gltf.then(gltf => disposeLoadedAsset(gltf), () => {});
    };
    try {
      const gltf = await entry.gltf;
      return { scene: gltf.scene.clone(true), release };
    } catch (error) {
      if (wagons.get(key) === entry) wagons.delete(key);
      release(); throw error;
    }
  };
  // T-3497: a team led by a teamster on foot (an 1812 army wagon). The vehicle and team are
  // loaded exactly as a driven row's; the teamster is the scene's own figure of that person,
  // made by the humans layer (his looks, his walk), towed beside the near horse's head.
  const makeTeamster = async row => {
    if (typeof createWalker !== 'function') throw Error('driven assembly: a teamster on foot needs the scene humans layer');
    if (!Array.isArray(row.driver_local_m) || row.driver_local_m.length !== 3 || !row.driver_local_m.every(Number.isFinite)) throw Error('driven assembly: teamster place beside the team required');
    const instance = { ...row.driver_instance,
      id: row.replace_human_instance ?? `hi_driver_${row.id}`, contract_version: 1, display: 'shown', scene: sceneId,
      placement: { local_e: 0, local_n: 0, heading_deg: 180, anchor: 'terrain' },
      appearance: { asset_id: row.driver_asset }, behaviour: { state: 'standing' },
      animation: { clip: 'idle', loop: true, phase: 0 }, lod: { policy: 'auto' },
    };
    const identity = resolveHumanIdentity(instance, { sceneId, people, profiles });
    let vehicle = null, walker = null, template = null, team = null, hitch = null, restore = null;
    try {
      const acquired = await Promise.allSettled([acquireWagon(row), acquireHorse()]);
      if (acquired[0].status === 'fulfilled') vehicle = acquired[0].value;
      if (acquired[1].status === 'fulfilled') template = acquired[1].value;
      const failed = acquired.find(result => result.status === 'rejected');
      if (failed) throw failed.reason;
      walker = createWalker(instance, identity);
      if (!walker?.root || walker.personId !== instance.person_id) throw Error('driven assembly: teamster identity differs');
      const walk = horseSpecCopy.walk_clip_file ? await acquireWalkClip()
        : template.animations.find(a => a.name === horseSpecCopy.walk_clip);
      if (!walk) throw Error('driven assembly: selected in-place WALK is missing');
      team = makeTeam(row, template, walk, await acquireFastClips());
      // His lead runs from his right hand (the inside one, toward the horse) to the near
      // horse's bit; the hand is read off his bones each frame, after he has walked.
      const hitchRow = { ...row };
      const hand = () => {
        let bone = null;
        walker.body?.scene?.traverse(node => { if (!bone && node.isBone && node.name === 'hand_r') bone = node; });
        return bone;
      };
      hitchRow.driver_palm_points_m = { l: [0, 1, 0], r: [0, 1, 0] };
      const lead = { root: walker.root };
      hitch = await makeHitch({ row: hitchRow, vehicle: vehicle.scene, driver: lead, horses: team.horses });
      if (!hitch?.root || typeof hitch.update !== 'function' || typeof hitch.dispose !== 'function') throw Error('driven assembly: visible fitted hitch required');
      const updateHitch = hitch.update.bind(hitch);
      hitch.update = pose => {
        const bone = hand();
        if (bone) {
          walker.root.updateWorldMatrix(true, true);
          const p = walker.root.worldToLocal(bone.getWorldPosition(new THREE.Vector3())).toArray();
          hitchRow.driver_palm_points_m = { l: p, r: p };
        }
        return updateHitch(pose);
      };
      vehicle.scene.add(hitch.root);
      // T-4030: the wagon, its harness and team catch the night's lamp and window light.
      lightFigure(vehicle.scene); lightFigure(team.root);
      for (const part of [vehicle.scene, team.root]) part.traverse(node => {
        if (!node.isMesh || node.material?.visible === false) return;
        const geometry = node.geometry;
        if (!geometry.hasAttribute('_confidence')) geometry.setAttribute('_confidence',
          new THREE.Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count).fill(1), 1));
      });
      const assembly = createTeamsterAssembly({ root: new THREE.Group(), vehicle: vehicle.scene, walker, horse: team, hitch,
        confidence, walkerLocal_m: row.driver_local_m, horseOffset_m: row.horse_offset_m,
        disposeVehicle: () => vehicle.release() });
      restore = adoptPerson(instance, walker);
      const dispose = assembly.dispose;
      assembly.dispose = () => { dispose(); walker.dispose(); if (restore) { restore(); restore = null; } };
      const ray = new THREE.Raycaster();
      assembly.pickDriverAt = (ndc, camera) => {
        if (walker.disposed || !walker.body) return null;
        for (let node = walker.root; node; node = node.parent) if (!node.visible) return null;
        walker.root.updateWorldMatrix(true, true); ray.setFromCamera(ndc ?? new THREE.Vector2(), camera);
        const hit = ray.intersectObject(walker.proxy, false)[0];
        return hit ? { actor: walker, personId: walker.personId, instanceId: walker.id, state: walker.state,
          identityKind: walker.identity.kind, person: walker.person, opens: 'resident_card',
          distance: hit.distance, point: hit.point.clone() } : null;
      };
      return assembly;
    } catch (error) {
      hitch?.dispose(); team?.dispose(); walker?.dispose();
      if (template && !team) releaseHorse(template);
      vehicle?.release();
      restore?.(); throw error;
    }
  };
  /**
   * T-3557: a passenger in the cab, from their own record (`spec.person_id`, `spec.asset_id`,
   * `spec.instance_id`: the scene's standing figure, withheld while they ride). The coachman's
   * seated clip (`clip`) is played on their own body and moved to the cab seat; the figure is
   * bent to fit the cab there (cab-passenger.js); a driver-life layer breathes and looks.
   */
  // Kevin, 2026-11-17, beside Mr. Glessner in the cab on a lighter detail: "he does not have
  // glasses or moustache or much if any hair". A passenger sits within arm's reach of the
  // visitor's eye, so he is drawn at a near level wherever the coachman on the box is not: the
  // nearest on a full machine, the next (still his hair, beard and spectacles, human-hair.js,
  // human-spectacles.js) on a phone or Light, never the far body the box takes there.
  const riderLod = Math.min(driverLod, 1);
  const makeRider = async (row, spec, clip, clipName) => {
    if (!clip || !spec?.person_id || !spec.asset_id || !spec.instance_id) throw Error('driven assembly: a passenger needs a person, figure, standing instance and the seated clip');
    const instance = { id: spec.instance_id, contract_version: 1, display: 'shown', scene: sceneId,
      person_id: spec.person_id, appearance: { asset_id: spec.asset_id },
      placement: { local_e: 0, local_n: 0, heading_deg: 180, anchor: 'terrain' }, behaviour: { state: 'seated' },
      animation: { clip: clipName, loop: true, phase: 0 }, lod: { policy: 'fixed', fixed: riderLod },
      interaction: { opens: 'resident_card', selectable: true },
      provenance: { grade: 'reconstructed', basis: spec.basis ?? '', liberty: spec.liberty ?? row.liberty } };
    const identity = resolveHumanIdentity(instance, { sceneId, people, profiles });
    const rider = new HumanActor({ instance, identity, person: identity.person, assets: humanAssets, heightAt: () => 0,
      tier: 'full', variation: 'face', clipLibrary: [clip] });
    // T-4328: inside the closed cab, out of the rain (garment-weather.js keeps their clothes dry).
    rider.sheltered = true;
    try {
      await rider.setLod(riderLod);
      if (!rider.body || !rider.play(clipName, { fade: 0, time: 0 })) throw Error('driven assembly: the passenger cannot take the seated clip');
      rider.root.position.fromArray(passengerRoot({ seat_local_m: spec.seat_local_m, clip_seat_local_m: row.driver_seat_node_m, sink_m: spec.sink_m ?? 0 }));
      rider.body.mixer.update(0); rider.root.updateMatrixWorld(true);
      const seat = seatInCab(rider.body.scene, spec.pose ?? undefined, rider.root);
      seat.apply(); rider.root.updateMatrixWorld(true);
      for (const mesh of rider.body.meshes) mesh.skeleton.update();
      const bounds = new THREE.Box3().setFromObject(rider.body.scene, true);
      const size = bounds.getSize(new THREE.Vector3()), centre = bounds.getCenter(new THREE.Vector3());
      rider.proxy.scale.set(size.x / .6, size.y, size.z / .45);
      rider.proxy.position.set(centre.x - rider.root.position.x, bounds.min.y - rider.root.position.y, centre.z - rider.root.position.z);
      clothHuman(rider.body.scene);
      // T-4311: his underside and the cloth under him lie on the cushion, not in it (cab-passenger.js).
      const cushion = pressOnCushion({ meshes: rider.body.meshes, frame: () => rider.root.parent, cushion: row.cab_cushion, root: rider.body.scene });
      cushion?.update();
      const life = createDriverLife({ root: rider.root, scene: rider.body.scene, id: spec.person_id,
        faces: rider.body.faces ?? [], gaitCycle_m: horseSpecCopy.stride_m });
      return { root: rider.root, actor: rider, instance, seat,
        update(dt, viewer, pose, moving) {
          if (rider.disposed || !rider.body) return;
          seat.restore(); rider.body.mixer.update(dt); seat.apply();
          life?.apply(dt, { distance_m: pose?.totalDistance ?? null, curvature: pose?.curvature ?? 0, moving: !!moving }, viewer);
          cushion?.update();
        },
        dispose() { cushion?.dispose(); rider.dispose(); } };
    } catch (error) { rider.dispose(); throw error; }
  };
  return async row => {
    if (row.scene !== sceneId) throw Error('driven assembly: wrong scene');
    if (row.driver_mode === 'on_foot') return makeTeamster(row);
    const driverClip = row.driver_clip ?? 'sit_drive';
    if (!['sit_drive', 'sit_drive_look_v2'].includes(driverClip)) throw Error('driven assembly: explicit qualified seated driver clip required');
    const instance = { ...row.driver_instance,
      id: row.replace_human_instance ?? `hi_driver_${row.id}`, contract_version: 1, display: 'shown', scene: sceneId,
      placement: { local_e: 0, local_n: 0, heading_deg: 180, anchor: 'terrain' },
      // T-3553: under a livery's top hat, no cap of his body's own wear (human-wear.js).
      appearance: { asset_id: row.driver_asset, ...(row.driver_livery_file ? { wear_hat: false } : {}) }, behaviour: { state: 'seated' },
      animation: { clip: driverClip, loop: true, phase: 0 }, lod: { policy: 'fixed', fixed: driverLod },
    };
    const identity = resolveHumanIdentity(instance, { sceneId, people, profiles });
    let vehicle = null, actor = null, template = null, team = null, hitch = null, restore = null, inspectionLease = false, coachwork = null, undress = null, inside = null;
    let door = null; const riders = [], restores = [];
    try {
      const binding = row.driver_binding;
      // T-3558: a binding may carry more than the one vehicle its driver was fitted on: the
      // plate-matched brougham (V20) at each level keeps V19's box, seat and footboard to the
      // byte (tools/transport/brougham_v20/check.py), so `fitted_on` names V19 and
      // `also_carries` lists the other levels this row may load.
      const fitted = binding?.fitted_on ?? binding;
      const carried = binding ? [{ file: binding.vehicle_file, sha256: binding.vehicle_glb_sha256 }, ...(binding.also_carries ?? [])] : [];
      const carriedNow = carried.find(v => v.file === row.vehicle_file);
      if (!binding || binding.scene !== sceneId || binding.asset_id !== row.driver_asset
        || !carriedNow || binding.root_offset_m?.some(n => n !== 0)) throw Error('driven assembly: exact seated driver/vehicle binding required');
      // Independent portable assets start only after route/binding validation.
      // Settle every job before a failure is thrown so late successful leases
      // enter the same disposal owners as a completely successful acquisition.
      const acquired = await Promise.allSettled([
        (async () => {
          const response = await fetch(assetURL(row.vehicle_file));
          if (!response.ok) throw Error(`driven assembly: vehicle HTTP${response.status}`);
          const bytes = await response.arrayBuffer();
          const sha256 = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(n => n.toString(16).padStart(2, '0')).join('');
          if (sha256 !== carriedNow.sha256) throw Error('driven assembly: actual vehicle differs from the seated binding');
          const parsed = await loader.parseAsync(bytes, new URL('.', assetURL(row.vehicle_file)).href);
          // T-3728: the cabin glass drawn thin, not as transmission (glass.js).
          plainTransmissiveGlass(parsed.scene);
          return { vehicle: parsed, sha256 };
        })(),
        (async () => humanAssets.acquire(row.driver_asset, driverLod))(),
        acquireHorse(),
        (async () => acquireLivery(row))(),
      ]);
      if (acquired[0].status === 'fulfilled') vehicle = acquired[0].value.vehicle;
      if (acquired[1].status === 'fulfilled') inspectionLease = true;
      if (acquired[2].status === 'fulfilled') template = acquired[2].value;
      const failed = acquired.find(result => result.status === 'rejected');
      if (failed) throw failed.reason;
      const sha256 = acquired[0].value.sha256, inspected = acquired[1].value;
      // The human store releases parser scratch after decoding. GLTFLoader keeps
      // these source scene extras on userData for the lifetime of the asset.
      const extras = inspected.scenes?.[0]?.userData;
      const metadata = extras?.chicago4d_human;
      const study = JSON.parse(extras?.driver_study_json ?? 'null');
      // Kevin, 2026-11-13: more coachmen on the same brougham. A row may name the person its
      // seated export (and so its seat, reins and livery fit) was proved for; the driver is
      // still this row's own person, with his own face, looks and card.
      const exportedFor = row.driver_export_person_id ?? instance.person_id;
      if (metadata?.person_reference_scene !== sceneId || metadata.person_reference_id !== exportedFor
        || study?.scene !== sceneId || study.person_reference_id !== exportedFor
        || study.vehicle_sidecar_sha256 !== fitted.vehicle_sidecar_sha256
        || (study.vehicle_glb_sha256 && study.vehicle_glb_sha256 !== (binding.fitted_on ? fitted.vehicle_glb_sha256 : sha256))) throw Error('driven assembly: actual exported driver identity/date/vehicle metadata differs');
      // T-3412: a driver's own face; his body stays the one his seat, reins and livery were fitted to.
      actor = new HumanActor({ instance, identity, person: identity.person, assets: humanAssets, heightAt: () => 0, tier: 'full', variation: 'face' });
      await actor.setLod(driverLod);
      humanAssets.release(row.driver_asset, driverLod); inspectionLease = false;
      if (!actor.body?.clips.has(driverClip) || !actor.play(driverClip, { fade: 0, time: 0 })) throw Error('driven assembly: real seated export absent');
      actor.body.mixer.update(0); actor.root.updateMatrixWorld(true);
      for (const mesh of actor.body.meshes) mesh.skeleton.update();
      const seatedBounds = new THREE.Box3().setFromObject(actor.body.scene, true);
      const size = seatedBounds.getSize(new THREE.Vector3()), centre = seatedBounds.getCenter(new THREE.Vector3());
      actor.proxy.scale.set(size.x / .6, size.y, size.z / .45);
      actor.proxy.position.set(centre.x, seatedBounds.min.y, centre.z);
      // Source identity/vehicle contact proofs are explicit inputs. The loader
      // refuses a mismatched scene or asset instead of changing pose/scale to fit.
      const walk = horseSpecCopy.walk_clip_file ? await acquireWalkClip()
        : template.animations.find(a => a.name === horseSpecCopy.walk_clip);
      if (!walk) throw Error('driven assembly: selected in-place WALK is missing');
      const travel = template.parser.json.asset?.extras?.inplace_walk_source?.contract;
      if (!horseSpecCopy.walk_clip_file && (travel?.kind !== 'IN_PLACE_EXTERNAL_ACTOR_TRAVEL_REQUIRED_ONCE'
        || travel.intendedCycleDistanceM !== horseSpecCopy.stride_m
        || travel.rootZInClipM?.join(',') !== '0,0'
        || Math.abs(travel.serializedClipDurationSeconds - walk.duration) > 1e-12)) throw Error('driven assembly: actual horse clip lacks the exact external-travel-once contract');
      team = makeTeam(row, template, walk, await acquireFastClips());
      if (Number.isFinite(row.initial_assembly_state?.driver?.time_s)) actor.body.mixer.setTime(row.initial_assembly_state.driver.time_s);
      // T-3398/T-3409: the driver's loose garments, skinned to his own bones; their spring
      // tails swing each frame after the clip and the driver-life layer have moved him.
      const livery = acquired[3].value;
      if (livery && (livery.asset_id !== row.driver_asset || livery.body_master_sha256 !== row.driver_livery_body_sha256)) throw Error('driven assembly: livery was draped on another body');
      undress = livery && actor.body ? dressInLivery(actor.body, livery, { colours: row.driver_livery_colours ?? null }) : null;
      if (undress?.prepareHands) await undress.prepareHands(createCheckpoint({ budgetMs: 6 }));
      // T-4328 (People H43): the livery's coat and hat, and his own dyed copies of the body's
      // garments, take his own weather as the rest of his clothes do (no more the town's one wet).
      if (actor.body?.scene) weatherGarments(actor.body.scene, actor.body.looked ??= [], actor);
      // T-1790: breathing, the ride, weight shifts, looking around and hands on the
      // reins, layered over the seated clip each frame (driver-life.js). Bound to the
      // clip's first pose; a rig that is not the contract skeleton is left as it was.
      // T-2804: the driver's plain garments read as cloth (a shader patch, no texture).
      if (actor.body?.scene) clothHuman(actor.body.scene);
      const life = actor.body?.scene && createDriverLife({ root: actor.root, scene: actor.body.scene, id: instance.person_id ?? row.id,
        faces: actor.body.faces ?? [], gaitCycle_m: horseSpecCopy.stride_m });
      let motion = { distance_m: null, curvature: 0, moving: false };
      const driver = { root: actor.root,
        update(dt, viewer = null) { actor.body?.mixer.update(dt); life?.apply(dt, motion, viewer); undress?.update?.(dt); },
        move(pose, moving) { motion = { distance_m: pose.totalDistance, curvature: pose.curvature ?? 0, moving }; },
        snapshot() { return { clip: driverClip, time_s: actor.body?.mixer.time ?? 0, life: life?.snapshot() ?? null }; },
        dispose() { undress?.(); actor.dispose(); } };
      if (driverClip === 'sit_drive_look_v2') driver.updateVisual = driver.update;
      // T-3557: the cab's door (cab-door.js), cut from this assembly's own parse of the vehicle.
      if (row.cab_door) door = createCabDoor(vehicle.scene, row.cab_door);
      // T-3557: people riding inside (Mr. Glessner, from his own record and figure), seated by
      // the coachman's own clip moved onto the cab seat and bent there (cab-passenger.js).
      for (const spec of row.passengers ?? []) riders.push(await makeRider(row, spec, actor.body.clips.get(driverClip), driverClip));
      const hitchRow = { ...row };
      const palmBindings = row.driver_palm_bindings_by_lod?.[String(driverLod)];
      const updatePalms = () => {
        if (!palmBindings) return;
        actor.root.updateWorldMatrix(true, true);
        const points = {};
        for (const side of ['l', 'r']) {
          const b = palmBindings[side], mesh = actor.body.meshes.find(node => node.name === b?.actual_body_mesh);
          if (!mesh || !Array.isArray(b.barycentric) || b.barycentric.length !== 3
            || !b.barycentric.every(Number.isFinite) || Math.abs(b.barycentric.reduce((a, n) => a + n, 0) - 1) > 1e-7
            || !Array.isArray(b.actual_triangle_indices) || b.actual_triangle_indices.length !== 3
            || !b.actual_triangle_indices.every(i => Number.isInteger(i) && i >= 0 && i < mesh.geometry.attributes.position.count)) throw Error('driven assembly: actual selected-LOD palm surface binding is invalid');
          mesh.skeleton.update();
          const point = new THREE.Vector3();
          b.actual_triangle_indices.forEach((index, i) => point.addScaledVector(
            mesh.getVertexPosition(index, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld), b.barycentric[i]));
          points[side] = actor.root.worldToLocal(point).toArray();
        }
        hitchRow.driver_palm_points_m = points;
      };
      updatePalms();
      hitch = await makeHitch({ row: hitchRow, vehicle: vehicle.scene, driver: actor, horses: team.horses });
      if (!hitch?.root || typeof hitch.update !== 'function' || typeof hitch.dispose !== 'function') throw Error('driven assembly: visible fitted hitch required');
      const updateHitch = hitch.update.bind(hitch);
      hitch.update = pose => { updatePalms(); return updateHitch(pose); };
      // Kevin, 2026-11-13: each carriage its own paint, wear and marks (coachwork.js), on this
      // assembly's own parse of the vehicle, before the hitch joins it.
      coachwork = row.vehicle_finish ? applyCoachwork(vehicle.scene, row.vehicle_finish, {
        wheelRadius_m: row.wheel_radii_m[0],
        // town-transport-scene selects the lighter vehicle on phones. Keep its shader unchanged.
        weatherClearcoat: row.vehicle_file !== row.vehicle_file_light,
      }) : null;
      // T-4311: from inside a cab, its shell is seen from within, lined, and its quarters glazed so
      // a passenger is seen from the walk (cab-door.js showCabInside, the row's cab_inside).
      if (row.cab_door) inside = showCabInside(vehicle.scene, row.cab_inside ?? null);
      vehicle.scene.add(hitch.root);
      // T-4030: the vehicle, its harness and team catch the night's lamp, window and fire light.
      lightFigure(vehicle.scene); lightFigure(team.root);
      vehicle.scene.traverse(node => {
        if (!node.isMesh || node.material?.visible === false) return;
        const geometry = node.geometry;
        if (!geometry.hasAttribute('_confidence')) geometry.setAttribute('_confidence',
          new THREE.Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count).fill(1), 1));
      });
      // The separately owned horse/driver children are attached by the assembly.
      for (const part of [actor.root, team.root]) part.traverse(node => {
        if (!node.isMesh || node.material?.visible === false) return;
        const geometry = node.geometry;
        if (!geometry.hasAttribute('_confidence')) geometry.setAttribute('_confidence',
          new THREE.Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count).fill(1), 1));
      });
      for (const rider of riders) rider.root.traverse(node => {
        if (!node.isMesh || node.material?.visible === false) return;
        if (!node.geometry.hasAttribute('_confidence')) node.geometry.setAttribute('_confidence',
          new THREE.Float32BufferAttribute(new Float32Array(node.geometry.getAttribute('position').count).fill(1), 1));
      });
      const assembly = createDrivenAssembly({ vehicle: vehicle.scene, driver, horse: team, hitch,
        confidence, driverSeat_m: row.driver_seat_node_m, driverRootOffset_m: [0, 0, 0],
        horseOffset_m: row.horse_offset_m, disposeVehicle: () => { inside?.dispose(); coachwork?.dispose(); disposeLoadedAsset(vehicle); },
        passengers: riders, door });
      // Seated figures bypass the pedestrian loader. Prepare their final cloth and
      // confidence materials before the carriage takes their place on the street.
      if (prepareFigure) {
        for (const occupant of [actor, ...riders.map(rider => rider.actor)]) {
          try { await prepareFigure(occupant.body.scene); } catch { /* fall back to first visible draw */ }
        }
      }
      restore = adoptPerson(instance, actor);
      for (const rider of riders) restores.push(adoptPerson(rider.instance, rider.actor));
      const dispose = assembly.dispose;
      assembly.dispose = () => { dispose(); if (restore) { restore(); restore = null; } for (const r of restores.splice(0)) r?.(); };
      const ray = new THREE.Raycaster();
      assembly.pickDriverAt = (ndc, camera) => {
        if (actor.disposed || !actor.body) return null;
        for (let node = actor.root; node; node = node.parent) if (!node.visible) return null;
        ray.setFromCamera(ndc ?? new THREE.Vector2(), camera);
        let best = null;
        // T-3557: Mr. Glessner in the cab is picked as the driver is, to his own card.
        for (const who of [actor, ...riders.map(r => r.actor)]) {
          if (who.disposed || !who.body) continue;
          who.root.updateWorldMatrix(true, true);
          const hit = ray.intersectObject(who.proxy, false)[0];
          if (hit && (!best || hit.distance < best.hit.distance)) best = { who, hit };
        }
        if (!best) return null;
        const { who, hit } = best;
        return { actor: who, personId: who.personId, instanceId: who.id, state: who.state,
          identityKind: who.identity.kind, person: who.person, opens: 'resident_card',
          distance: hit.distance, point: hit.point.clone() };
      };
      return assembly;
    } catch (error) {
      for (const rider of riders) rider.dispose();
      door?.dispose();
      for (const r of restores.splice(0)) r?.();
      if (inspectionLease) humanAssets.release(row.driver_asset, driverLod);
      inside?.dispose();
      coachwork?.dispose();
      undress?.();
      hitch?.dispose(); team?.dispose(); actor?.dispose();
      if (template && !team) releaseHorse(template);
      if (vehicle) disposeLoadedAsset(vehicle);
      restore?.(); throw error;
    }
  };
}
