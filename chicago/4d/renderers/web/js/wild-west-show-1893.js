// SPDX-License-Identifier: GPL-3.0-or-later
// T-4489. The May 8 Tribune describes a grand review and a four-way race.
// The two ranks, salute, colours and compressed loop are our staging. See
// L-1893-wild-west-show-4489. None of the riders depicts a named performer.
import * as THREE from 'three';
import { WILD_WEST_ORIGIN } from './west-grounds-1893.js';
import { WILD_WEST_SHOWS, minutes } from './wild-west-audience-1893.js';

export function performanceAt(hhmm, date) {
  const d = String(date ?? '').slice(0, 10), t = minutes(hhmm);
  const { season, afternoon, evening } = WILD_WEST_SHOWS;
  if (!/^1893-\d\d-\d\d$/.test(d) || d < season[0] || d > season[1]) return null;
  for (const [, open, close] of [afternoon, evening]) {
    if (open <= t && t < close) return d + '/' + open;
  }
  return null;
}

const TAU = 2 * Math.PI;
export const PERIOD = 72;
const smooth = t => (t = Math.max(0, Math.min(1, t)), t * t * (3 - 2 * t));
// Integral of a trapezoid velocity profile. Horses ease out of the salute,
// canter in review, then race a second lap and pull up facing the grandstand.
function laps(t) {
  if (t < 4) return t * t / 288;
  if (t < 36) return (t - 2) / 36;
  if (t < 40) return (t - 2) / 36 + (t - 36) ** 2 / 576;
  if (t < 61) return (t - 38) / 24 + 1;
  if (t < 63) return 2 - (63 - t) ** 2 / 96;
  return 2;
}

export function rideAt(i, t) {
  const lane = i % 4, rear = i >= 4;
  const review = smooth((t - 2) / 5) - smooth((t - 31) / 6);
  const race = smooth((t - 38) / 12) - smooth((t - 55) / 8);
  const r = 52 + lane * 4.5;
  const angle = TAU * laps(t) + (rear ? -.18 : .09)
    + (.5 - lane / 3) * .26 * review
    + (rear ? -.18 : [0, .21, -.10, .08][lane]) * race;
  // The northern bend clears the coach by the painted mountains.
  return { x: r * Math.sin(angle), z: 9 + .9 * r * Math.cos(angle),
    yaw: Math.atan2(.9 * Math.sin(angle), Math.cos(angle)),
    salute: smooth((t - 63) / 2) - smooth((t - 69) / 2) };
}

// Use the fair's working figure, also fitted to the saddle for the fire scenes.
// Keep each rider's key stable so the shared photograph library gives him the
// same face, hair and build each visit. The colours let an eye follow the race.
const ASSET = 'anonymous_working_driver_1904';
const SILKS = [[.035, .094, .19], [.45, .21, .053], [.31, .036, .018], [.035, .145, .106]];
const HATS = [[.43, .29, .15], [.09, .055, .033], [.60, .45, .26], [.19, .104, .066]];

function rider(humans, i, lod) {
  const id = 'wild-west-rider-' + i;
  const instance = {
    id, contract_version: 1, display: 'shown', scene: '1893', appearance: { asset_id: ASSET },
    placement: { local_e: 0, local_n: 0, heading_deg: 180, anchor: 'terrain' },
    behaviour: { state: 'seated' }, animation: { clip: 'idle', loop: true, phase: 0 },
    lod: { policy: 'fixed', fixed: lod }, interaction: { opens: 'none', selectable: false },
    provenance: { grade: 'reconstructed', basis: 'Anonymous mounted performer in the review and race.',
      liberty: 'L-1893-wild-west-show-4489' },
  };
  return humans.createActor(instance, {
    identity: { kind: 'anonymous', personId: null, person: null, profile: null, role: null },
    variationRecord: {
      sex: 'male', age: { years: [31, 24, 39, 28, 42, 33, 26, 36][i] },
      dress: {
        colours: { garment_outer__waistcoat_wool: SILKS[i % 4] },
        hat: { kind: 'round', rgb: HATS[(i + (i >> 2)) % 4], band: [.074, .036, .018],
          crown_m: .125, brim_m: .112, roll: .7, taper: .85, droop: .18 },
      },
    },
  });
}

async function ridingLayer(options) {
  const { mountRiding } = await import('./riding.js');
  return mountRiding(options);
}

export function wildWestShow({ ground = () => 0, detail, confidence, mount = ridingLayer } = {}) {
  const { e, n } = WILD_WEST_ORIGIN;
  const group = new THREE.Group();
  group.name = 'Buffalo Bill’s Wild West · mounted review and race';
  group.position.set(e, ground(e, n) + .04, -n);
  group.visible = false;
  const lod = detail === 'light' ? 2 : 1;
  const eyeLocal = new THREE.Vector3();
  let source, active, key, elapsed = 0, disposed = false;

  // One set of shared templates. The stage owns the horses, we own the
  // actors borrowed by stageHorse.seat. Never return a still-seated actor.
  function clear(cast) {
    if (!cast) return;
    for (const { horse, actor } of cast.pairs.splice(0)) {
      horse.dispose();
      actor.dispose();
    }
    cast.layer?.dispose();
  }

  async function load(cast) {
    const { humans, dataBase, moduleBase } = source;
    const layer = cast.layer = await mount({ sceneId: '1893', dataBase, moduleBase,
      ground: () => 0, coarse: lod === 2, detail: () => detail });
    if (!layer) throw Error('1893 has no stage saddle');
    if (active !== cast) return clear(cast);
    // The city builds each body over several frames. Show each mounted pair
    // at its mark as soon as it is ready. Wait for both ranks to start.
    group.add(layer.group);
    for (let i = 0; i < 8; i++) {
      const horse = await layer.stageHorse({ id: 'wild-west-' + i });
      if (active !== cast) { horse.dispose(); return; }
      horse.visible = false;
      let actor;
      try {
        actor = rider(humans, i, lod);
        actor.distance = 0;
        actor.inRange = true;
        if (!await horse.seat(actor, { asset: ASSET, lod })) throw Error('rider could not be seated');
      } catch (error) {
        horse.dispose();
        actor?.dispose();
        throw error;
      }
      if (active !== cast) { horse.dispose(); actor.dispose(); return; }
      cast.pairs.push({ horse, actor });
      cast.lastFrame = null;
    }
    cast.loaded = true;
  }

  return {
    group,
    attach(options) { if (options?.humans?.createActor && !disposed) source = options; },
    get ready() { return active?.pending; },
    update(dt, hhmm, date, eye, paused = false) {
      if (disposed || !source) return;
      const now = performanceAt(hhmm, date);
      if (now !== key) { key = now; elapsed = 0; }
      const distance = eye.distanceToSquared(group.position);
      group.visible = false;
      if (!now || distance > 320 ** 2) {
        const old = active;
        active = null;
        clear(old);
        return;
      }
      if (confidence?.hidden?.reconstructed || distance >= 250 ** 2) return;
      if (!active) {
        const cast = active = { pairs: [], loaded: false };
        cast.pending = load(cast).catch(error => {
          clear(cast);
          if (active === cast) source.problems?.push('Wild West: ' + error.message);
        });
      }
      if (!active.pairs.length) return;
      group.visible = true;
      if (active.loaded && !paused) elapsed = (elapsed + dt) % PERIOD;
      eyeLocal.subVectors(eye, group.position);
      group.updateWorldMatrix(true, false);
      for (const [i, { horse, actor }] of active.pairs.entries()) {
        const p = rideAt(i, elapsed);
        const d = Math.hypot(eyeLocal.x - p.x, eyeLocal.y, eyeLocal.z - p.z);
        actor.distance = d;
        if (active.lastFrame === elapsed && active.lastKey === key) {
          horse.observe(eye);
          continue;
        }
        const next = rideAt(i, (elapsed + .01) % PERIOD);
        const speed = Math.hypot(next.x - p.x, next.z - p.z) * 100;
        horse.move({ e: p.x, n: -p.z, bearing: 90 - p.yaw * 180 / Math.PI, speed, eye, salute: p.salute },
          paused || !active.loaded ? 0 : Math.min(dt, .25));
        horse.visible = true;
      }
      active.lastFrame = elapsed;
      active.lastKey = key;
    },
    dispose() {
      disposed = true;
      const old = active;
      active = source = null;
      clear(old);
      group.removeFromParent();
    },
  };
}
