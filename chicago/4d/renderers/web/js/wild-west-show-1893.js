// SPDX-License-Identifier: GPL-3.0-or-later
// T-4489, T-4633. The riding show, restaged from the 1893 programme and photographs.
// The programme (data/sources/wild_west_programme_1893.json) opens with the Grand Review,
// runs a race "between Indian boys on bareback horses" (item 14) and ends with the Salute
// (item 19). The photograph "Indians with Buffalo Bill – Chicago 1893" shows how the Lakota
// performers dressed for it (human-regalia-1893.js). Seventeen riders give those three
// moments in a loop of a little over a minute: three older Lakota men in eagle-feather
// bonnets lead the review in single file, their lances upright; four young Lakota riders
// follow and then race, in paint; five cowboys; four of the "dozen Cossacks mounted on yellow
// ponies ... those red-gowned Cossacks" of the Chicago Tribune of 8 May 1893; and last
// Col. Cody in his "broad white hat", who draws up before the line for the Salute. Miss Annie
// Oakley breaks glass balls with her rifle before the stand meanwhile (wild-west-company-
// 1893.js). Who rode where, the colours and the compression are ours (L-1893-wild-west-show-
// 4489, L-1893-wild-west-lakota-4633, L-1893-wild-west-company-4633). Cody and Annie Oakley
// are named; no other figure depicts a named performer.
import * as THREE from 'three';
import { WILD_WEST_ORIGIN } from './west-grounds-1893.js';
import { WILD_WEST_SHOWS, minutes } from './wild-west-audience-1893.js';
import { lanceGeometry, propMaterial } from './wild-west-props-1893.js';
import { createCompany } from './wild-west-company-1893.js';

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
export const PERIOD = 78, CAST = 17;
/** Where the Cossacks begin in the file, and Cody's place at its end. */
export const COSSACKS_FROM = 12, CODY = 16;
const smooth = t => (t = Math.max(0, Math.min(1, t)), t * t * (3 - 2 * t));

// The file: riders 0-2 the bonnets, 3-6 the racers, 7-11 the cowboys, 12-15 the Cossacks,
// 16 Cody, 7 m apart on one track round the arena. A rider's place in the line before the
// stand is his place in the file, counted from the line's east end, so no rider crosses
// another forming or leaving it; the line opens at its middle, and Cody rides through the
// opening to halt before it.
const GAP = .125, RACERS = [3, 4, 5, 6], RACE_FROM = 29, RACE_RATE = 1 / 27;
const LANE = [-4.5, 0, 4.5, 9], CLOSE = [0, .07, .135, .2], JOCKEY = [0, .05, -.02, .04];
const LINE = { z: 40, spacing: 4.2, before: 7, open: 1.5, lead: 45 };
// Cody rides last and apart, so far behind the file's last Cossack that the line has formed
// when he turns in behind it and rides through its opening.
const LAG = 9, FIRST = 9;
const file = i => (i === CODY ? CODY + LAG : i);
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
const slot = i => (i === CODY ? { x: 0, z: LINE.z + LINE.before }
  : { x: i < 8 ? (8 - i) * LINE.spacing + LINE.open : (7 - i) * LINE.spacing - LINE.open, z: LINE.z });
// The northern bend clears the coach by the painted mountains.
function track(i, t) {
  const q = RACERS.indexOf(i), racer = q >= 0;
  const r = 58 + (racer ? LANE[q] * smooth((t - RACE_FROM - 1) / 6) : 0);
  const a = TAU * laps(t, racer) + .3 - file(i) * GAP + (racer ? CLOSE[q] * smooth((t - RACE_FROM - 2) / 10)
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
  const t0 = i === CODY ? FIRST : OUT.first + i * OUT.stagger, t1 = t0 + OUT.takes, join = track(i, t1), jv = velocity(i, t1);
  const t2 = q >= 0 ? HOME.race + q * HOME.stagger : HOME.review + file(i) * GAP / (TAU / 36);
  const takes = q >= 0 ? HOME.raceTakes : HOME.takes, leave = track(i, t2), lv = velocity(i, t2);
  return { t0, t1, t2, t3: t2 + takes,
    out: [s, { x: s.x, z: s.z + OUT.lead }, { x: join.x - jv.x * OUT.takes / (3 * EASE), z: join.z - jv.z * OUT.takes / (3 * EASE) }, join],
    home: [leave, { x: leave.x + lv.x * takes / (3 * EASE), z: leave.z + lv.z * takes / (3 * EASE) }, { x: s.x, z: s.z - (i === CODY ? LINE.lead : HOME.lead) }, s] };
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
  { id: 'wild-west-lakota-0-3', age: 66, shirt: HIDE, clout: RED, legs: HIDE, edge: BEAD_BLUE, lance: { kind: 'staff', length_m: 2.6, feathers: 8 },
    regalia: { bonnet: { feathers: 32, trail_m: .62 }, breastplate: {}, braids: { wrap: FUR } } },
  { id: 'wild-west-lakota-1-5', age: 56, shirt: NAVY, clout: RED, legs: NAVY, edge: WHITE, lance: { kind: 'lance', length_m: 2.5, feathers: 3 },
    regalia: { bonnet: { feathers: 28, beads: [BEAD_BLUE, OCHRE], cap: RED }, breastplate: { beads: RED }, kerchief: [.3, .03, .03], braids: { wrap: RED } } },
  { id: 'wild-west-lakota-2-4', age: 47, shirt: WHITE, clout: NAVY, legs: RED, edge: OCHRE, lance: { kind: 'lance', length_m: 2.65, feathers: 2, cloth: BEAD_BLUE },
    regalia: { bonnet: { feathers: 30, beads: [RED, [.04, .2, .08]] }, breastplate: {}, kerchief: BLACK, braids: { wrap: FUR } } },
  { id: 'wild-west-lakota-3-3', age: 22, bare: true, paint: 'red_bars', shirt: RED, clout: NAVY, legs: HIDE, edge: WHITE,
    regalia: { roach: { feathers: 1 }, breastplate: { drop: .7 }, braids: {} } },
  { id: 'wild-west-lakota-4', age: 27, paint: 'red_brow', shirt: [.24, .33, .45], clout: RED, legs: NAVY, edge: OCHRE,
    regalia: { feathers: 2, breastplate: {}, kerchief: BLACK, braids: { wrap: RED } } },
  { id: 'wild-west-lakota-5', age: 30, paint: 'red_streaked', shirt: OCHRE, clout: NAVY, legs: RED, edge: WHITE,
    regalia: { feathers: 1, breastplate: { beads: RED, drop: .85 }, kerchief: NAVY, braids: { wrap: FUR } } },
  { id: 'wild-west-lakota-6-3', age: 40, bare: true, paint: 'red_eyes', shirt: WHITE, clout: RED, legs: HIDE, edge: BEAD_BLUE,
    regalia: { roach: { feathers: 2, inner: OCHRE }, breastplate: { drop: .7 }, braids: { wrap: RED } } },
]);
const SILKS = [[.035, .094, .19], [.45, .21, .053], [.31, .036, .018], [.035, .145, .106]];
const HATS = [[.43, .29, .15], [.09, .055, .033], [.60, .45, .26], [.19, .104, .066]];
const HAND_AGES = [31, 24, 39, 28, 42];

// The Cossacks: Georgian riders, "red-gowned" and on "yellow ponies" (Chicago Tribune, 8 May
// 1893); "black bearded", in belted coats and sheepskin caps (the London press of 1892, when
// they joined the show). They wear the 1904 gentleman's long coat in red with a tall fur cap.
// Four of the dozen are drawn. The reds, the caps' fur and each man's age are ours.
const GENT = 'glessner_john_j_1904', COAT = 'garment_outer__frock_coat_black', TROUSERS = 'garment_lower__trousers_grey_1904';
const LINEN = 'garment_upper__shirt_linen_1904', BOOTS = 'footwear__black_boots', PLAIN = ['four_in_hand_tie', 'headwear_derby'];
export const COSSACKS = Object.freeze([
  { id: 'wild-west-cossack-0-1', age: 25, coat: [.4, .03, .025], trousers: [.02, .02, .024], cap: [.03, .025, .02], beard: ['moustache_full', 'beard_short'] },
  { id: 'wild-west-cossack-1', age: 21, coat: [.33, .025, .03], trousers: [.03, .035, .06], cap: [.2, .18, .15], beard: ['moustache_full', 'beard_short'] },
  { id: 'wild-west-cossack-2', age: 24, coat: [.44, .05, .03], trousers: [.02, .02, .024], cap: [.06, .045, .03], beard: ['moustache_full', 'beard_short'] },
  { id: 'wild-west-cossack-3', age: 19, coat: [.36, .02, .02], trousers: [.05, .03, .02], cap: [.03, .025, .02], beard: ['moustache'] },
]);
// Col. W. F. Cody, as the 1893 programme's cover draws him and the Tribune saw him: long hair
// to the shoulders, a moustache and chin beard, a "broad white hat", a buckskin coat.
// (The key was picked so the shared photograph library gives him a face of about his age.)
const CODY_ID = 'wild-west-cody-12', BUCKSKIN = [.34, .225, .095];

/** The asset, saddle and coat row of rider `i`. */
export function castOf(i) {
  if (i < LAKOTA_RIDERS.length) return { asset: LAKOTA, tack: 'potawatomi', id: LAKOTA_RIDERS[i].id, coat: 'wild-west-' + i };
  if (i < COSSACKS_FROM) return { asset: HAND, tack: null, id: 'wild-west-rider-' + (i - LAKOTA_RIDERS.length), coat: 'wild-west-' + i };
  if (i < CODY) return { asset: GENT, tack: null, id: COSSACKS[i - COSSACKS_FROM].id, coat: 'wild-west-cossack-' + (i - COSSACKS_FROM) };
  return { asset: GENT, tack: null, id: CODY_ID, coat: 'wild-west-cody' };
}

/** A rider's own record: sex, age, looks and dress (the gate reads which riders leave the shirt off). */
export function riderRecord(i) { return record(i); }
function record(i) {
  const L = LAKOTA_RIDERS[i];
  if (i === CODY) {
    return { sex: 'male', age: { years: 47 },
      looks: { hair: { drawn: 'grey_brown', cut: 'swept_back_wavy_1904', facial: ['moustache_full', 'imperial_1893'], keep_facial: true }, grade: 'reconstructed',
        basis: 'Long hair, a moustache and a chin beard, as the 1893 programme’s cover draws Col. Cody.' },
      dress: { colours: { [COAT]: BUCKSKIN, [TROUSERS]: [.05, .04, .035], [LINEN]: [.42, .06, .05], [BOOTS]: [.02, .018, .016] },
        hide: [...PLAIN, 'frock_coat_skirts'],
        hat: { kind: 'round', rgb: [.74, .72, .65], band: [.5, .46, .38], crown_m: .13, brim_m: .13, roll: .3, taper: .86, droop: .06, stuff: 'felt' },
        regalia: { key: CODY_ID, locks: { rgb: [.17, .135, .1], length_m: .3 } } } };
  }
  if (i >= COSSACKS_FROM) {
    const K = COSSACKS[i - COSSACKS_FROM];
    return { sex: 'male', age: { years: K.age },
      looks: { hair: { drawn: 'black', cut: 'short_side_part_1904', facial: K.beard, keep_facial: true }, grade: 'reconstructed', basis: 'Black hair and beard, as the London press of 1892 describes the Cossacks.' },
      dress: { colours: { [COAT]: K.coat, [TROUSERS]: K.trousers, [LINEN]: K.coat.map((v) => v * .7), [BOOTS]: [.02, .018, .016] }, hide: PLAIN,
        hat: { kind: 'round', rgb: K.cap, crown_m: .17, brim_m: 0, taper: 1.05, stuff: 'plush' } } };
  }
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
  const { asset, id } = castOf(i), lakota = asset === LAKOTA, paint = LAKOTA_RIDERS[i]?.paint;
  const instance = {
    id, contract_version: 1, display: 'shown', scene: '1893', // A Cossack's and Cody's dress is worn as recorded (`look`), not dealt from the fair's wardrobe.
    appearance: { asset_id: asset, ...(paint ? { paint } : {}), ...(i >= COSSACKS_FROM ? { look: 'recorded' } : {}) },
    placement: { local_e: 0, local_n: 0, heading_deg: 180, anchor: 'terrain' },
    behaviour: { state: 'seated' }, animation: { clip: 'idle', loop: true, phase: 0 },
    lod: { policy: 'fixed', fixed: lod }, interaction: { opens: 'none', selectable: false },
    provenance: { grade: 'reconstructed', basis: lakota ? 'Anonymous Lakota performer in the review, the race and the salute.'
      : i === CODY ? 'Stands for Col. W. F. Cody, who closed the review and led the Salute. The face is a stand-in, not his likeness.'
      : i >= COSSACKS_FROM ? 'Anonymous Georgian rider, one of the show’s Cossacks, in the review and the salute.'
      : 'Anonymous mounted performer in the review and the salute.',
      liberty: lakota ? 'L-1893-wild-west-lakota-4633' : i >= COSSACKS_FROM ? 'L-1893-wild-west-company-4633' : 'L-1893-wild-west-show-4489' },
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
  // The riders' ring is shown while a performance is on; the camp's people, the buffalo and
  // the shooting act (wild-west-company-1893.js) keep their own hours beside it.
  const ring = new THREE.Group();
  ring.name = 'wild-west-1893:riders';
  ring.visible = false;
  group.add(ring);
  const company = createCompany({ parent: group, detail });
  const lod = detail === 'light' ? 2 : 1;
  const eyeLocal = new THREE.Vector3(), hand = new THREE.Vector3();
  let props = null;
  let source, active, key, elapsed = 0, disposed = false, held = false;

  // One set of shared templates. The stage owns the horses, we own the
  // actors borrowed by stageHorse.seat. Never return a still-seated actor.
  function clear(cast) {
    if (!cast) return;
    for (const { horse, actor, lance } of cast.pairs.splice(0)) {
      horse.dispose();
      actor.dispose();
      if (lance) { lance.removeFromParent(); lance.geometry.dispose(); }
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
    ring.add(layer.group);
    for (let i = 0; i < CAST; i++) {
      const { asset, tack, coat } = castOf(i);
      const horse = await layer.stageHorse({ id: 'wild-west-' + i, coat_row: coat, tack });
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
      // T-4633: the lance a Lakota rider carries upright in his right hand.
      let lance = null;
      const carried = LAKOTA_RIDERS[i]?.lance;
      if (carried) {
        lance = new THREE.Mesh(lanceGeometry(carried), props ??= propMaterial());
        lance.name = 'wild-west-1893:lance';
        lance.castShadow = lod < 2;
        lance.frustumCulled = false;
        lance.visible = false;
        ring.add(lance);
      }
      cast.pairs.push({ horse, actor, lance });
      cast.lastFrame = null;
    }
    cast.loaded = true;
  }

  return {
    group,
    attach(options) { if (options?.humans?.createActor && !disposed) { source = options; company.attach(options.humans); } },
    /** The camp's people, the buffalo and the shooting act (wild-west-company-1893.js). */
    company,
    /** The riders' ring: shown while a performance is on and the cast is in the saddle. */
    riders: ring,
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
      ring.visible = false;
      company.update({ dt, eye, date, hhmm, paused, hidden: !!confidence?.hidden?.reconstructed,
        loop: now && active?.loaded && distance < 250 ** 2 ? elapsed : null });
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
      ring.visible = true;
      if (active.loaded && !paused && !held) elapsed = (elapsed + dt) % PERIOD;
      eyeLocal.subVectors(eye, group.position);
      group.updateWorldMatrix(true, false);
      for (const [i, { horse, actor, lance }] of active.pairs.entries()) {
        const p = rideAt(i, elapsed);
        const d = Math.hypot(eyeLocal.x - p.x, eyeLocal.y, eyeLocal.z - p.z);
        actor.distance = d;
        if (active.lastFrame === elapsed && active.lastKey === key) {
          horse.observe(eye);
          continue;
        }
        horse.move({ e: p.x, n: -p.z, bearing: 90 - p.yaw * 180 / Math.PI, speed: p.speed, eye, salute: p.salute, carry: lance ? 1 : 0 },
          paused || !active.loaded ? 0 : Math.min(dt, .25));
        horse.visible = true;
        // The lance stands in the rider's right hand, a little forward and out, as he rides.
        const fist = lance && actor.body?.scene?.getObjectByName('hand_r');
        if (fist) {
          group.worldToLocal(fist.getWorldPosition(hand));
          lance.position.copy(hand);
          lance.rotation.set(.12 + .25 * p.salute, p.yaw + Math.PI / 2, .07, 'YXZ');
          lance.visible = true;
        }
      }
      active.lastFrame = elapsed;
      active.lastKey = key;
    },
    dispose() {
      disposed = true;
      const old = active;
      active = source = null;
      clear(old);
      company.dispose();
      props?.dispose();
      ring.removeFromParent();
      group.removeFromParent();
    },
  };
}
