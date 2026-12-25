// SPDX-License-Identifier: GPL-3.0-or-later
// T-4489, T-4633. The riding show, restaged from the 1893 programme and photographs.
// The programme (data/sources/wild_west_programme_1893.json) opens with the Grand Review,
// runs a race "between Indian boys on bareback horses" (item 14) and ends with the Salute
// (item 19). The photograph "Indians with Buffalo Bill – Chicago 1893" shows how the Lakota
// performers dressed for it (human-regalia-1893.js). Twelve riders give those three moments
// in a loop of a little over a minute: three older Lakota men in eagle-feather bonnets lead
// the review in single file, four young Lakota riders follow and then race, five cowboys
// close the file, and the company draws up in line before the grandstand to salute. Who
// rode where, the colours and the compression are ours (L-1893-wild-west-show-4489,
// L-1893-wild-west-lakota-4633). No rider depicts a named performer.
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
export const PERIOD = 78, CAST = 12;
const smooth = t => (t = Math.max(0, Math.min(1, t)), t * t * (3 - 2 * t));

// The file: riders 0-2 the bonnets, 3-6 the racers, 7-11 the cowboys, 7 m apart on one
// track round the arena. A rider's place in the line before the stand is his place in the
// file, counted from the line's east end, so no rider crosses another forming or leaving it.
const GAP = .125, RACERS = [3, 4, 5, 6], RACE_FROM = 29, RACE_RATE = 1 / 27;
const LANE = [-4.5, 0, 4.5, 9], CLOSE = [0, .07, .135, .2], JOCKEY = [0, .05, -.02, .04];
const LINE = { z: 40, spacing: 4.2 };
// Leaving the line, the review's turn in at the west side, and the racers' finish.
const OUT = { first: .5, stagger: .5, takes: 10, lead: 6 };
const HOME = { review: 28, takes: 11, race: 55.5, stagger: .3, raceTakes: 9.5, lead: 14 };
const EASE = 1.7, SALUTE = 66;

// Laps ridden by a time: a canter in review; the racers gallop from the west side on.
function laps(t, racer) {
  if (t < 4) return t * t / 288;
  if (!racer || t < RACE_FROM) return (t - 2) / 36;
  if (t < RACE_FROM + 4) return (t - 2) / 36 + (RACE_RATE - 1 / 36) * (t - RACE_FROM) ** 2 / 8;
  return (RACE_FROM + 2) / 36 + (RACE_RATE - 1 / 36) * 2 + (t - RACE_FROM - 4) * RACE_RATE;
}
const slot = i => ({ x: (5.5 - i) * LINE.spacing, z: LINE.z });
// The northern bend clears the coach by the painted mountains.
function track(i, t) {
  const q = RACERS.indexOf(i), racer = q >= 0;
  const r = 58 + (racer ? LANE[q] * smooth((t - RACE_FROM - 1) / 6) : 0);
  const a = TAU * laps(t, racer) + .3 - i * GAP + (racer ? CLOSE[q] * smooth((t - RACE_FROM - 2) / 10)
    + JOCKEY[q] * Math.sin(Math.PI * smooth((t - RACE_FROM - 4) / 15)) : 0);
  return { x: r * Math.sin(a), z: 9 + .9 * r * Math.cos(a) };
}
function velocity(i, t) {
  const a = track(i, t - .02), b = track(i, t + .02);
  return { x: (b.x - a.x) / .04, z: (b.z - a.z) / .04 };
}
function bezier(p, u) {
  const v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u;
  return { x: a * p[0].x + b * p[1].x + c * p[2].x + d * p[3].x, z: a * p[0].z + b * p[1].z + c * p[2].z + d * p[3].z };
}
// Each rider's two curves: out of the line onto the track, and off the track into the line,
// leaving and joining the track at its own speed and coming to the line from the north, so
// he halts facing the grandstand's closed end.
const PLAN = Array.from({ length: CAST }, (_, i) => {
  const s = slot(i), q = RACERS.indexOf(i);
  const t0 = OUT.first + i * OUT.stagger, t1 = t0 + OUT.takes, join = track(i, t1), jv = velocity(i, t1);
  const t2 = q >= 0 ? HOME.race + q * HOME.stagger : HOME.review + i * GAP / (TAU / 36);
  const takes = q >= 0 ? HOME.raceTakes : HOME.takes, leave = track(i, t2), lv = velocity(i, t2);
  return { t0, t1, t2, t3: t2 + takes,
    out: [s, { x: s.x, z: s.z + OUT.lead }, { x: join.x - jv.x * OUT.takes / (3 * EASE), z: join.z - jv.z * OUT.takes / (3 * EASE) }, join],
    home: [leave, { x: leave.x + lv.x * takes / (3 * EASE), z: leave.z + lv.z * takes / (3 * EASE) }, { x: s.x, z: s.z - HOME.lead }, s] };
});
function place(i, t) {
  const p = PLAN[i];
  if (t <= p.t0 || t >= p.t3) return slot(i);
  if (t < p.t1) return bezier(p.out, ((t - p.t0) / OUT.takes) ** EASE);
  if (t <= p.t2) return track(i, t);
  return bezier(p.home, 1 - (1 - (t - p.t2) / (p.t3 - p.t2)) ** EASE);
}

/** Rider `i` at `t` seconds into the loop: arena metres (x east, z south), heading, pace, salute. */
export function rideAt(i, t) {
  t = ((t % PERIOD) + PERIOD) % PERIOD;
  const p = place(i, t), a = place(i, Math.max(0, t - .05)), b = place(i, Math.min(PERIOD, t + .05));
  const vx = b.x - a.x, vz = b.z - a.z, speed = Math.hypot(vx, vz) / .1;
  return { x: p.x, z: p.z, yaw: speed > .01 ? Math.atan2(-vz, vx) : -Math.PI / 2, speed,
    salute: smooth((t - SALUTE) / 2) - smooth((t - SALUTE - 6.5) / 2) };
}

// The Lakota riders wear the trade-cloth dress of the lakes' Potawatomi body (shirt,
// breechcloth, leggings, moccasins: the same garments, in the cloth of the 1890s) under
// their own regalia. The cowboys keep the fair's working figure in a wide hat. Each key is
// stable, so the shared photograph library gives a rider the same face each visit; the
// Lakota keys were picked so the seven draw seven different faces, each of the rider's age.
const LAKOTA = 'potawatomi_man_1812', HAND = 'anonymous_working_driver_1904';
const SHIRT = 'garment_upper__shirt_check_blue_1812', CLOUT = 'garment_lower__breechcloth_broadcloth_blue_1812';
const LEGS = 'garment_lower__leggings_stroud_scarlet_1812', EDGE = 'garment_lower__leggings_selvage_white_1812';
const MOCS = 'footwear__moccasins_smoked_1812', METAL = 'accessory__silver_1812', BELT = 'accessory__belt_leather_1812';
const OFF = ['blanket_wrap', 'blanket_stripes', 'silver_brooches', 'garters'];
const HIDE = [.46, .35, .2], NAVY = [.025, .04, .1], RED = [.36, .035, .025], WHITE = [.6, .58, .52], BLACK = [.02, .02, .024];
const BRASS = [.5, .34, .08], FUR = [.14, .08, .04], BEAD_BLUE = [.05, .14, .42], OCHRE = [.5, .36, .1];
export const LAKOTA_RIDERS = Object.freeze([
  { id: 'wild-west-lakota-0-3', age: 66, shirt: HIDE, clout: RED, legs: HIDE, edge: BEAD_BLUE,
    regalia: { bonnet: { feathers: 32, trail_m: .62 }, breastplate: {}, braids: { wrap: FUR } } },
  { id: 'wild-west-lakota-1-5', age: 56, shirt: NAVY, clout: RED, legs: NAVY, edge: WHITE,
    regalia: { bonnet: { feathers: 28, beads: [BEAD_BLUE, OCHRE], cap: RED }, breastplate: { beads: RED }, kerchief: [.3, .03, .03], braids: { wrap: RED } } },
  { id: 'wild-west-lakota-2-4', age: 47, shirt: WHITE, clout: NAVY, legs: RED, edge: OCHRE,
    regalia: { bonnet: { feathers: 30, beads: [RED, [.04, .2, .08]] }, breastplate: {}, kerchief: BLACK, braids: { wrap: FUR } } },
  { id: 'wild-west-lakota-3-3', age: 22, bare: true, shirt: RED, clout: NAVY, legs: HIDE, edge: WHITE,
    regalia: { roach: { feathers: 1 }, breastplate: { drop: .7 }, braids: {} } },
  { id: 'wild-west-lakota-4', age: 27, shirt: [.24, .33, .45], clout: RED, legs: NAVY, edge: OCHRE,
    regalia: { feathers: 2, breastplate: {}, kerchief: BLACK, braids: { wrap: RED } } },
  { id: 'wild-west-lakota-5', age: 30, shirt: OCHRE, clout: NAVY, legs: RED, edge: WHITE,
    regalia: { feathers: 1, breastplate: { beads: RED, drop: .85 }, kerchief: NAVY, braids: { wrap: FUR } } },
  { id: 'wild-west-lakota-6-3', age: 40, bare: true, shirt: WHITE, clout: RED, legs: HIDE, edge: BEAD_BLUE,
    regalia: { roach: { feathers: 2, inner: OCHRE }, breastplate: { drop: .7 }, braids: { wrap: RED } } },
]);
const SILKS = [[.035, .094, .19], [.45, .21, .053], [.31, .036, .018], [.035, .145, .106]];
const HATS = [[.43, .29, .15], [.09, .055, .033], [.60, .45, .26], [.19, .104, .066]];
const HAND_AGES = [31, 24, 39, 28, 42];

/** The asset and saddle of rider `i`. */
export function castOf(i) {
  return i < LAKOTA_RIDERS.length ? { asset: LAKOTA, tack: 'potawatomi', id: LAKOTA_RIDERS[i].id }
    : { asset: HAND, tack: null, id: 'wild-west-rider-' + (i - LAKOTA_RIDERS.length) };
}

function record(i) {
  const L = LAKOTA_RIDERS[i];
  if (!L) {
    const k = i - LAKOTA_RIDERS.length;
    return { sex: 'male', age: { years: HAND_AGES[k] },
      dress: { colours: { garment_outer__waistcoat_wool: SILKS[k % 4] },
        hat: { kind: 'round', rgb: HATS[(k + (k >> 2)) % 4], band: [.074, .036, .018], crown_m: .125, brim_m: .112, roll: .7, taper: .85, droop: .18 } } };
  }
  return { sex: 'male', age: { years: L.age }, photo_pool: 'native_metis',
    looks: { hair: { drawn: 'black', cut: 'centre_part_low_1812' }, grade: 'reconstructed', basis: 'Black hair, parted and braided, as the 1893 photograph shows.' },
    dress: { colours: { [SHIRT]: L.shirt, [CLOUT]: L.clout, [LEGS]: L.legs, [EDGE]: L.edge, [MOCS]: HIDE, [METAL]: BRASS, [BELT]: [.12, .06, .03] },
      hide: [...OFF, ...(L.bare ? ['trade_shirt', 'trade_shirt_skirt'] : ['silver_arm_bands'])],
      regalia: { key: L.id, ...L.regalia } } };
}

function rider(humans, i, lod) {
  const { asset, id } = castOf(i), lakota = asset === LAKOTA;
  const instance = {
    id, contract_version: 1, display: 'shown', scene: '1893', appearance: { asset_id: asset },
    placement: { local_e: 0, local_n: 0, heading_deg: 180, anchor: 'terrain' },
    behaviour: { state: 'seated' }, animation: { clip: 'idle', loop: true, phase: 0 },
    lod: { policy: 'fixed', fixed: lod }, interaction: { opens: 'none', selectable: false },
    provenance: { grade: 'reconstructed', basis: lakota ? 'Anonymous Lakota performer in the review, the race and the salute.'
      : 'Anonymous mounted performer in the review and the salute.',
      liberty: lakota ? 'L-1893-wild-west-lakota-4633' : 'L-1893-wild-west-show-4489' },
  };
  return humans.createActor(instance, {
    identity: { kind: 'anonymous', personId: null, person: null, profile: null, role: null },
    variationRecord: record(i),
  });
}

async function ridingLayer(options) {
  const { mountRiding } = await import('./riding.js');
  return mountRiding(options);
}

export function wildWestShow({ ground = () => 0, detail, confidence, mount = ridingLayer } = {}) {
  const { e, n } = WILD_WEST_ORIGIN;
  const group = new THREE.Group();
  group.name = 'Buffalo Bill’s Wild West · Grand Review, race and Salute';
  group.position.set(e, ground(e, n) + .04, -n);
  group.visible = false;
  const lod = detail === 'light' ? 2 : 1;
  const eyeLocal = new THREE.Vector3();
  let source, active, key, elapsed = 0, disposed = false, held = false;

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
    for (let i = 0; i < CAST; i++) {
      const { asset, tack } = castOf(i);
      const horse = await layer.stageHorse({ id: 'wild-west-' + i, tack });
      if (active !== cast) { horse.dispose(); return; }
      horse.visible = false;
      let actor;
      try {
        actor = rider(humans, i, lod);
        actor.distance = 0;
        actor.inRange = true;
        if (!await horse.seat(actor, { asset, lod })) throw Error('rider could not be seated');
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
    /**
     * Open the loop at a moment, seconds into it (a film's cut, a picture, a test); `hold`
     * keeps it there until the next seek.
     */
    seek(seconds, { hold = false } = {}) {
      elapsed = ((Number(seconds) || 0) % PERIOD + PERIOD) % PERIOD;
      held = !!hold;
      if (active) active.lastFrame = null;
    },
    update(dt, hhmm, date, eye, paused = false) {
      if (disposed || !source) return;
      const now = performanceAt(hhmm, date);
      if (now !== key) { key = now; elapsed = 0; held = false; }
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
      if (active.loaded && !paused && !held) elapsed = (elapsed + dt) % PERIOD;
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
        horse.move({ e: p.x, n: -p.z, bearing: 90 - p.yaw * 180 / Math.PI, speed: p.speed, eye, salute: p.salute },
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
