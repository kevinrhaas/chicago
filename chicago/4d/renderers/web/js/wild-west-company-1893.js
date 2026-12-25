// SPDX-License-Identifier: GPL-3.0-or-later
// T-4633. The rest of Buffalo Bill's company at Chicago in 1893, on foot and in the camp.
//
//  - Annie Oakley. The Chicago Tribune, 8 May 1893 (data/sources/tribune_wild_west_1893.json):
//    after the grand review "Miss Annie Oakley had broken a basket full of glass bulbs with her
//    rifle"; the glass balls were "tossed into the air as targets". An undated poster of her,
//    reproduced on the page that record transcribes from, draws a small woman in a wide hat,
//    her hair loose down her back, a light blouse and a skirt to below the knee, with a table
//    of guns and a man throwing for her. So she stands by her gun table with a rifle, a man
//    tosses a ball up every few seconds, and she follows it and breaks it.
//  - The women and children. The photograph "Indians with Buffalo Bill – Chicago 1893"
//    (data/sources/wild_west_indians_chicago_1893_photo.json) shows Lakota women and children
//    among the men before the grandstand, the women in long dresses, their hair parted and
//    braided. The print is small and black and white: the cloth's colours, the blankets and
//    the leggings are the lakes' Potawatomi dress recoloured, and ours. They are in the camp
//    among the tipis, where the advertisement's plan puts the camp, while the men ride.
//  - The buffalo (bison-1893.js), in a pen at the camp's south-east corner.
//
// Each woman and child is her or his own: no two share a dress, an age or a face (the ids
// were picked so the shared photograph library gives each woman a different face of her age). None is a
// named person. The figure standing for Annie Oakley wears a stand-in's face, not hers. Where
// each stands, the cloth's colours, the pen and how the act is timed against the riders are
// ours (L-1893-wild-west-company-4633).
import * as THREE from 'three';
import { WILD_WEST_ORIGIN } from './west-grounds-1893.js';
import { WILD_WEST_SHOWS, minutes } from './wild-west-audience-1893.js';
import { createBisonHerd } from './bison-1893.js';
import { rifleGeometry, gunTableGeometry, glassBallGeometry, propMaterial, RIFLE_HOLD_M } from './wild-west-props-1893.js';

export const LIBERTY = 'L-1893-wild-west-company-4633';
const smooth = (t) => (t = Math.max(0, Math.min(1, t)), t * t * (3 - 2 * t));

// ---- the shooting act ---------------------------------------------------------------------
/** Arena metres (x east, z south): Annie Oakley, her table, the man who throws, the ball's rise. */
export const ACT = Object.freeze({
  shooter: Object.freeze({ x: -20, z: -12 }), table: Object.freeze({ x: -21.6, z: -11.3, yaw: .5 }),
  thrower: Object.freeze({ x: -14.5, z: -18.5 }), toward: Object.freeze({ x: -9, z: -24 }),
  from: 8, every: 3.4, until: 61, shot: .98, rise_mps: 10.6, out_mps: 3.2, hand_m: 1.55,
});
const G = 9.81;

/** The ball in the air `u` seconds after its toss: arena metres and height, or null. */
export function ballAt(u) {
  if (!(u >= 0 && u < ACT.shot)) return null;
  const d = Math.hypot(ACT.toward.x - ACT.thrower.x, ACT.toward.z - ACT.thrower.z);
  const ux = (ACT.toward.x - ACT.thrower.x) / d, uz = (ACT.toward.z - ACT.thrower.z) / d;
  return { x: ACT.thrower.x + ux * (.35 + ACT.out_mps * u), z: ACT.thrower.z + uz * (.35 + ACT.out_mps * u), y: ACT.hand_m + ACT.rise_mps * u - G * u * u / 2 };
}
/** Which toss the loop is in at `t` seconds, and how far into it: { k, u } or null between acts. */
export function tossAt(t) {
  if (!(t >= ACT.from && t < ACT.until)) return null;
  const k = Math.floor((t - ACT.from) / ACT.every);
  return { k, u: t - ACT.from - k * ACT.every };
}

const FAWN = [.42, .32, .19], CREAM = [.6, .54, .42];
const OAKLEY = Object.freeze({
  id: 'wild-west-annie-oakley-9', asset: 'nelson_christine_1904_errand', look: 'recorded',
  basis: 'Stands for Annie Oakley in her shooting act (Chicago Tribune, 8 May 1893). Dress from the show’s poster of her; the face is a stand-in, not her likeness.',
  record: Object.freeze({ sex: 'female', age: { years: 32 },
    looks: { hair: { drawn: 'dark_brown', cut: 'drawn_back_bun_1904' }, grade: 'reconstructed', basis: 'Dark hair worn loose down her back, as the show’s poster of her draws it.' },
    dress: { colours: { garment_lower__errand_skirt_navy: FAWN, garment_upper__errand_shirtwaist_white: CREAM, garment_outer__errand_belt_black: [.16, .09, .04],
      garment_outer__errand_tie_black: [.3, .04, .03], footwear__errand_shoes_black: [.03, .025, .02] },
      hide: ['headwear_errand_boater', 'headwear_errand_boater_ribbon', 'market_basket', 'basket_cloth'],
      hat: { kind: 'picture', rgb: [.5, .42, .28], band: [.16, .09, .04], crown_m: .075, brim_m: .1, perch_m: .004, finish: .4 },
      regalia: { key: 'wild-west-annie-oakley-9', locks: { rgb: [.05, .03, .018], length_m: .42 } } } }),
});
const THROWER = Object.freeze({
  id: 'wild-west-ball-thrower', asset: 'anonymous_working_driver_1904',
  basis: 'Anonymous cowboy tossing the glass balls for the shooting act (Chicago Tribune, 8 May 1893: "tossed into the air as targets").',
  record: Object.freeze({ sex: 'male', age: { years: 26 },
    dress: { colours: { garment_outer__waistcoat_wool: [.2, .13, .07] },
      hat: { kind: 'round', rgb: [.36, .26, .15], band: [.074, .036, .018], crown_m: .125, brim_m: .11, roll: .6, taper: .85, droop: .15 } } }),
});

// ---- the camp ------------------------------------------------------------------------------
const WOMAN = 'potawatomi_woman_1812', GIRL = 'potawatomi_girl_1812', BOY = 'potawatomi_boy_1812';
const NAVY = [.025, .04, .1], RED = [.36, .035, .025], WHITE = [.6, .58, .52], BLACK = [.02, .02, .024], HIDE = [.46, .35, .2];
const GREEN = [.04, .12, .06], CALICO = [.45, .2, .2], SKY = [.24, .33, .45], OCHRE = [.5, .36, .1], FUR = [.14, .08, .04];
const hair = (cut) => ({ hair: { drawn: 'black', cut }, grade: 'reconstructed', basis: 'Black hair, parted and braided, as the 1893 photograph shows.' });
const woman = (upper, skirt, hem, legs, blanket, regalia, id) => ({
  colours: { garment_upper__calico_shirt_1812: upper, garment_lower__strouding_skirt_blue_1812: skirt, garment_lower__strouding_selvage_white_1812: hem,
    garment_lower__cloth_leggings_red_1812: legs, footwear__moccasins_smoked_1812: HIDE, ...(blanket ? { garment_outer__trade_blanket_white_1812: blanket } : {}) },
  hide: ['silver_brooches', ...(blanket ? [] : ['trade_blanket'])], regalia: { key: id, ...regalia },
});
/** The women and children of the camp: arena metres, the way each faces (x east, z south). */
export const CAMP = Object.freeze([
  { id: 'wild-west-camp-woman-0-2', asset: WOMAN, x: -105.2, z: -43.6, face: [1, .35], age: 34, looks: hair('centre_part_low_1812'),
    dress: woman(NAVY, NAVY, RED, RED, [.5, .1, .08], { braids: { wrap: RED } }, 'wild-west-camp-woman-0-2') },
  { id: 'wild-west-camp-girl-0', asset: GIRL, x: -104.1, z: -42.5, face: [1, .1], age: 9, looks: hair('girl_plait_1812'),
    dress: { colours: { garment_upper__calico_blouse_rose_1812: SKY, garment_lower__stroud_skirt_blue_1812: RED, garment_lower__stroud_selvage_white_1812: WHITE,
      garment_lower__stroud_leggings_red_1812: NAVY, footwear__moccasins_smoked_1812: HIDE } } },
  { id: 'wild-west-camp-woman-1-4', asset: WOMAN, x: -106.2, z: -15.4, face: [.9, -.45], age: 58, sit: true, looks: hair('centre_part_low_1812'),
    dress: woman(CALICO, BLACK, OCHRE, NAVY, null, { braids: { wrap: FUR }, breastplate: { beads: RED, drop: .8 } }, 'wild-west-camp-woman-1-4') },
  { id: 'wild-west-camp-boy-0', asset: BOY, x: -104.2, z: -17.6, face: [-.6, .8], age: 7, looks: hair('centre_part_low_1812'),
    dress: { colours: { garment_upper__calico_shirt_madder_1812: WHITE, garment_lower__stroud_leggings_blue_1812: NAVY, footwear__moccasins_smoked_1812: HIDE } } },
  { id: 'wild-west-camp-woman-2-3', asset: WOMAN, x: 110.4, z: -6.6, face: [-1, .2], age: 26, looks: hair('centre_part_low_1812'),
    dress: woman(GREEN, RED, WHITE, NAVY, null, { braids: {}, kerchief: BLACK }, 'wild-west-camp-woman-2-3') },
  { id: 'wild-west-camp-girl-1', asset: GIRL, x: 109.5, z: -5.5, face: [-1, -.3], age: 6, looks: hair('girl_plait_1812'),
    dress: { colours: { garment_upper__calico_blouse_rose_1812: OCHRE, garment_lower__stroud_skirt_blue_1812: NAVY, garment_lower__stroud_selvage_white_1812: RED,
      garment_lower__stroud_leggings_red_1812: RED, footwear__moccasins_smoked_1812: HIDE } } },
  { id: 'wild-west-camp-woman-3-5', asset: WOMAN, x: 105.6, z: 35.8, face: [-.5, -.85], age: 45, looks: hair('centre_part_low_1812'),
    dress: woman(WHITE, NAVY, OCHRE, BLACK, [.08, .1, .2], { braids: { wrap: RED } }, 'wild-west-camp-woman-3-5') },
  { id: 'wild-west-camp-boy-1', asset: BOY, x: 104.6, z: 33.4, face: [.4, .9], age: 11, looks: hair('centre_part_low_1812'),
    dress: { colours: { garment_upper__calico_shirt_madder_1812: RED, garment_lower__stroud_leggings_blue_1812: BLACK, footwear__moccasins_smoked_1812: HIDE } } },
]);

function campRecord(c) {
  return { sex: c.asset === BOY ? 'male' : 'female', age: { years: c.age }, photo_pool: 'native_metis', looks: c.looks, dress: c.dress };
}
const heading = ([dx, dz]) => Math.atan2(dx, -dz) * 180 / Math.PI;

function person(humans, { id, asset, x, z, face, record, basis, phase = 0, look = null }, groundY) {
  const e = WILD_WEST_ORIGIN.e + x, n = WILD_WEST_ORIGIN.n - z, heading_deg = heading(face);
  const actor = humans.createActor({
    id, contract_version: 1, scene: '1893', display: 'shown', review_required: false, // `look`: her dress is worn as recorded, not dealt from the fair's wardrobe (human-wear.js).
    appearance: { asset_id: asset, ...(look ? { look } : {}) },
    placement: { local_e: e, local_n: n, heading_deg, anchor: 'terrain' },
    behaviour: { state: 'standing' }, animation: { clip: 'idle', loop: true, phase }, lod: { policy: 'auto' },
    interaction: { opens: 'none', selectable: false, radius_m: 0 },
    provenance: { grade: 'reconstructed', liberty: LIBERTY, basis },
  }, { identity: { kind: 'anonymous', personId: null, person: null, profile: null, role: null }, variationRecord: record });
  actor.e = e; actor.n = n; actor.heading = heading_deg;
  actor.standY = groundY;
  actor.heightAt = () => groundY;
  actor.setState('standing');
  actor.place();
  humans.group.add(actor.root);
  return actor;
}

const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), P = new THREE.Vector3(), M = new THREE.Matrix4();

/**
 * The company about the arena. `parent` is the show's group (the arena's frame). `update` takes
 * the day, the clock, the eye (world) and `loop`: seconds into the riders' loop while a
 * performance is on, or null.
 */
export function createCompany({ parent, detail = 'full' } = {}) {
  const light = detail === 'light', NEAR = light ? 170 : 250, HERD_NEAR = light ? 220 : 330;
  const local = new THREE.Vector3();
  let humans = null, herd = null, camp = null, act = null, clock = 0, disposed = false;

  const inSeason = (date) => { const d = String(date ?? '').slice(0, 10); return /^1893-\d\d-\d\d$/.test(d) && d >= WILD_WEST_SHOWS.season[0] && d <= WILD_WEST_SHOWS.season[1]; };
  const drop = (list) => { for (const a of list ?? []) { a.root.removeFromParent(); a.dispose(); } };

  function endAct() {
    if (!act) return;
    drop([act.shooter, act.thrower]);
    for (const m of [act.rifle, act.table, act.balls]) { m.removeFromParent(); m.geometry.dispose(); }
    act.material.dispose(); act.glass.dispose(); act.balls.dispose();
    act = null;
  }
  function startAct(groundY) {
    const material = propMaterial(), glass = new THREE.MeshStandardMaterial({ name: 'wild-west-1893-glass-ball', color: 0x9fc4d8, roughness: .08, metalness: 0, transparent: true, opacity: .8 });
    const rifle = new THREE.Mesh(rifleGeometry(), material), table = new THREE.Mesh(gunTableGeometry(), material);
    const balls = new THREE.InstancedMesh(glassBallGeometry(), glass, 7);
    rifle.name = 'wild-west-1893:rifle'; table.name = 'wild-west-1893:gun-table'; balls.name = 'wild-west-1893:glass-balls';
    rifle.castShadow = table.castShadow = !light;
    balls.frustumCulled = rifle.frustumCulled = false;
    balls.count = 0;
    table.position.set(ACT.table.x, 0, ACT.table.z);
    table.rotation.y = ACT.table.yaw;
    parent.add(rifle, table, balls);
    const aim = [ACT.toward.x - ACT.shooter.x, ACT.toward.z - ACT.shooter.z];
    const shooter = person(humans, { ...OAKLEY, ...ACT.shooter, face: aim, phase: .2 }, groundY);
    const thrower = person(humans, { ...THROWER, ...ACT.thrower, face: [ACT.shooter.x - ACT.thrower.x + 9, ACT.shooter.z - ACT.thrower.z - 6], phase: .6 }, groundY);
    act = { shooter, thrower, rifle, table, balls, material, glass, aim: Math.atan2(aim[0], -aim[1]) };
  }

  // Her hands on the rifle and the rifle in them, for a moment of the loop.
  function poseAct(loop, dt, eye) {
    const { shooter, thrower, rifle, balls } = act, toss = loop === null ? null : tossAt(loop), ball = toss ? ballAt(toss.u) : null;
    const up = toss ? smooth((toss.u - .12) / .4) * (1 - smooth((toss.u - ACT.shot - .3) / .55)) : 0;
    // The line from her shoulder to the ball, in her own frame (+x her left, +y up, +z ahead).
    const target = ballAt(Math.min(ACT.shot - .01, Math.max(.2, toss?.u ?? .6))), c = Math.cos(act.aim), s = Math.sin(act.aim);
    const de = target.x - ACT.shooter.x, dn = -(target.z - ACT.shooter.z), ahead = de * s + dn * c, left = -de * c + dn * s;
    const kick = toss ? Math.max(0, 1 - Math.abs(toss.u - ACT.shot - .05) / .09) : 0;
    const hi = new THREE.Vector3(left, target.y - 1.36, ahead).normalize(), lo = new THREE.Vector3(.42, -.22, .88).normalize();
    const axis = lo.clone().lerp(hi, up).normalize();
    axis.y += .05 * kick; axis.normalize();
    const butt = new THREE.Vector3(-.15, 1.02, .1).lerp(new THREE.Vector3(-.13, 1.345, .07), up).addScaledVector(axis, -.025 * kick);
    const at = (m) => butt.clone().addScaledVector(axis, m).toArray();
    shooter.handsOn = { r: at(RIFLE_HOLD_M.r), l: at(RIFLE_HOLD_M.l), axis: axis.toArray() };
    if (ball && up > .2) shooter.life?.attend(parent.localToWorld(P.set(ball.x, ball.y, ball.z)).clone(), .6);
    shooter.update(dt, eye);
    thrower.update(dt, eye);
    // The rifle: its butt at her shoulder, its barrel along the line, its top up.
    const o = shooter.spotPoint(butt.x, butt.y, butt.z, new THREE.Vector3()), tip = shooter.spotPoint(butt.x + axis.x, butt.y + axis.y, butt.z + axis.z, new THREE.Vector3());
    parent.worldToLocal(o); parent.worldToLocal(tip);
    Z.subVectors(tip, o).normalize(); X.crossVectors(Y.set(0, 1, 0), Z).normalize(); Y.crossVectors(Z, X);
    rifle.position.copy(o);
    rifle.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z));
    // The ball in the air, then its pieces falling for a third of a second.
    let n = 0;
    const put = (x, y, z, size) => { M.makeScale(size, size, size).setPosition(x, y, z); balls.setMatrixAt(n++, M); };
    if (ball) put(ball.x, ball.y, ball.z, 1);
    else if (toss && toss.u < ACT.shot + .4) {
      const b = ballAt(ACT.shot - .001), w = toss.u - ACT.shot;
      for (let k = 0; k < 6; k++) {
        const a = k * 1.047 + toss.k, r = (.6 + .25 * (k % 3)) * w * 4;
        put(b.x + Math.cos(a) * r, b.y + (.8 - .5 * (k % 2)) * w * 3 - G * w * w / 2, b.z + Math.sin(a) * r, .45 - .6 * w);
      }
    }
    balls.count = n;
    balls.visible = n > 0;
    if (n) balls.instanceMatrix.needsUpdate = true;
  }

  return {
    attach(h) { if (h?.createActor && !disposed) humans = h; },
    get herd() { return herd; },
    get people() { return [...(camp ?? []), ...(act ? [act.shooter, act.thrower] : [])]; },
    update({ dt = 0, eye, date, hhmm, loop = null, paused = false, hidden = false } = {}) {
      if (disposed || !eye) return;
      local.copy(eye); parent.worldToLocal(local);
      const season = inSeason(date) && !hidden, dist = Math.hypot(local.x, local.z), step = paused ? 0 : dt;
      clock += step;
      // The buffalo: there day and night through the season.
      if (season && dist < HERD_NEAR) {
        if (!herd) { herd = createBisonHerd({ detail }); parent.add(herd.group); }
        herd.update(clock, loop);
      } else if (herd && (!season || dist > HERD_NEAR + 20)) { herd.dispose(); herd = null; }
      const shown = season && humans?.shown !== false && !!humans, groundY = parent.position.y;
      // The women and children: about the tipis by day.
      const m = minutes(hhmm), awake = m >= 7 * 60 && m < 22 * 60;
      if (shown && awake && dist < NEAR) {
        if (!camp) {
          camp = CAMP.map((c, i) => {
            const a = person(humans, { ...c, record: campRecord(c), phase: (i * .37) % 1,
              basis: `Anonymous Lakota ${c.asset === WOMAN ? 'woman' : 'child'} of the Wild West’s camp, as the 1893 photograph shows them among the company.` }, groundY);
            if (c.sit) a.setPosture('sit', { seconds: 0 });
            return a;
          });
        }
        for (const a of camp) a.update(step, eye);
      } else if (camp && (!shown || !awake || dist > NEAR + 15)) { drop(camp); camp = null; }
      // The shooting act: while a performance is on.
      if (shown && loop !== null && dist < NEAR) {
        if (!act) startAct(groundY);
        poseAct(loop, step, eye);
      } else if (act && (!shown || loop === null || dist > NEAR + 15)) endAct();
    },
    dispose() {
      disposed = true;
      herd?.dispose(); herd = null;
      drop(camp); camp = null;
      endAct();
    },
  };
}
