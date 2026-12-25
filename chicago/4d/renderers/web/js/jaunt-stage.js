// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * jaunt-stage.js — a jaunt stop's history, played by its people (T-3553).
 *
 * The owner, 2026-11-14, of the 1812 jaunts: *"place all the right people at the right scenes
 * from history so we can witness the events, the attack on lees, them fleeing, the people at
 * the murder site, etc. you should be able to watch the event unfold, like the argument
 * between la lime and kiznie, you should see the column coming down the shore and they can
 * come from the distance and pass you, for the natives they can be in groups collected,
 * laying down or kneeling in preparation for the attack"*. And, picked on a card the same day
 * for an audience of students, **"Build-up and aftermath"**: a scene plays up to the moment and
 * shows the fallen lying still after it; no blow, no shot, no blood is staged.
 *
 * So a stop may carry a `stage` (data/jaunts/schema.json): its `cast`, each a person of the
 * scene (`person`, their own carded figure, face and dress) or an unnamed figure (`extra`,
 * with the dress it wears), standing `at` a mark, turned to a `heading`, in a `pose` (stand,
 * kneel, kneel2, crouch, sit, prone, lie: human-life.js POSTURES), and `beats`: from `t`
 * seconds after the visitor arrives, walk a way (`walk`, at `pace` m/s), turn (`heading`) or
 * face a mark or a castmate (`face`), take a pose (`pose`, over `ease` s), talk with the hand
 * (`talk`), greet, go out of sight (`hide`: into a house, a boat) and come back (`show`), or
 * be found somewhere else (`place`, out of sight: across the river after a crossing). The stage is built at
 * the beginning (t = 0) while the visitor travels to the stop and plays when they arrive;
 * Watch again plays it from the beginning. A castmate who `mount`s is on a saddle horse
 * (Kevin, 2026-11-17: "maybe during the battle of fort Dearborn they would have had horses"):
 * the horse goes where the castmate's own walks take them, at their pace (a gallop where they
 * hurry), with them seated in the saddle and their coat laid over it (riding.js stageHorse,
 * handed in as `horses`), until a `dismount` beat sets them down on its near side and the horse
 * stands. With no horses handed in, they walk their way on foot. A stage may also take the town's horse teams
 * (`teams`: a team by its row id in data/transport/driven/loops.json, with its own mark and
 * walking beats, its vehicle root walked along them): the 1812 column's wagons, driven by the
 * men who drive them every day, and castmates who `ride` one sit at a seat on it (vehicle-local
 * metres) and go where it goes. A `tier: "desktop"` castmate is left out at the
 * Light tier (phones), so a phone keeps the scene with fewer of its crowd (the owner,
 * 2026-11-10: people are never dropped on phones; fewer is not none).
 *
 * The staged figures are not the town's: each is a figure made as the people layer makes its
 * own (humans.createActor, its looks, ground and tier), driven only here, while the jaunt
 * holds the person's everyday figure out of the scene (jaunts.js keeps no castmate in the
 * crowd), so a person is never drawn twice. Nothing here says a word: the words are the
 * stop's text; the hand that talks is the only speech.
 *
 * An adults jaunt (the owner, 2026-11-15: "targeted at adults and shows everything incredibly
 * graphically") also stages the fighting the student jaunts leave to their text: a castmate holds
 * a weapon (`arm`: a tomahawk, a war club, a knife, a pistol, a musket) and makes its motions
 * (`act`: strike, stab, aim, fire, lower; `struck` when hit), turned to whoever `face` names;
 * the fallen go down (kneel2, then lie or `fallen`, face down). The weapons, the motions and the
 * smoke are human-fight.js's, handed in as `fight` (none: nothing is held, as in the gate's
 * harness). The compiler refuses `arm` and `act` in any jaunt not for adults. Each shot is heard
 * too, where it is fired (`hear`: battle-audio.js, `prepare()` when a gun is put in a hand and
 * `shot(at, eye)` as it goes off; none: silent, as in the gate's harness).
 *
 * And what the blows do: a `wound` beat (body, head, neck, shoulder, scalp) on the one hit, at
 * the moment it lands, throws the blood, stains the body there and, once they are down, pools
 * under them (human-blood.js, handed in as `blood`). The compiler refuses `wound` outside an
 * adults jaunt too, and the gate refuses one on a child.
 *
 * And the burning of the fort (the owner, 2026-11-16: "witness and also join the party and help
 * light Fort Dearborn on fire"): a stop's `fire` names the buildings that burn (`burns`) and any
 * that stand through it (`stands`, smoked); a castmate takes up a firebrand (`torch` beat) and
 * puts it to a building (`ignite`: the structure id), where the fire catches as the torch
 * touches it; the heat carries to the buildings near it; and where `fire.visitor` is set the
 * visitor holds a torch too and may put it to the nearest building (`kindle`). The fire, its
 * smoke and the buildings' burning down are fort-fire.js's, handed in as `fire`. Burning
 * empty buildings is not a blow: students see it as adults do.
 *
 *   sync(stop, { arrived })  build `stop`'s stage (or keep it), and play it once arrived
 *   replay()                 from the beginning again
 *   release()                take every staged figure away
 *   update(dt)               one frame
 *   kindle(at)               the visitor's torch, put to the nearest building of the fire
 *   ids                      the person ids the stage plays now
 *   pick(raycaster)          T-3553: the castmate a ray from the eye meets first, or null
 *   meet(hit, visitor)       T-3553: one the visitor picked turns to them and greets, if free to
 *
 * Doors (the owner, 2026-11-16: "people appear outside doors the doors don't open and close ... they
 * vanish through the door"): a castmate whose walk ends at a door that is hung to swing
 * (house-doors.js passages, handed in as `doors`) walks on through it, and the door opens before
 * them and shuts behind them; one shown at such a door comes out of it, the door opening first.
 * A stage's `open_gates` (fort-gates.js ids, `<structure>:<side>`) stand open while it plays,
 * through `gates.open(ids)`, which gives back how to shut them again.
 * A stage's `guns` (the owner, 2026-11-30: "you talk about how cannons are pointed and I don't see
 * cannons") are the fort's, run out of their blockhouse ports while it plays (`guns.show(specs)`,
 * fort-guns.js): each port's lid swings up at its `t`, the gun runs out and is laid on its `aim`.
 * A `cross` beat seats a castmate in a drawn boat that crosses on its own (`boats.carry(id)`,
 * crossings.js), and they stand up on the far bank; a `borne` beat lays the dead on a bier
 * (`bier()`, stage-props.js) carried at the hands of the castmates named, front pair first, and
 * `borne: false` sets it down. Both are laid back or taken away when the stop is let go.
 *
 * The Great Fire (T-3814; the owner, 2026-11-27: "crowds running around existing buildings carrying
 * things or dumping things into wagons"): a castmate may `carry` a thing (goods, stage-props.js
 * GOODS: a bundle on the shoulder, a bolt of cloth, a bird cage or a basket in the hand, a feather
 * bed on the back, a trunk dragged on a cord), from the start or from a beat (`carry` a kind, or
 * null to put it down: it is gone, into the wagon or the house); the arm holds it (human-actions.js
 * setCarry). One borne (`borne`) with `bier: "mattress"` is carried in a doubled mattress, not on a
 * bier. A stage team may carry a `load` on its bed, and a stage's `props` stand on the ground
 * (chairs, trunks, bundles), all handed in as `goods`.
 *
 * The owner, 2026-11-16: "make sure there are interactive people". A castmate is picked as anyone
 * of the town is: a person opens their own card, an unnamed figure says who it stands for. One
 * standing free (not posed, armed, walking or talking) turns to the visitor and greets them; the
 * scene's next beat takes them on as written.
 */

/**
 * A beat's `pace`, m/s (`walk`: the figure's own). T-3553 (the owner, 2026-11-16: "make sure they
 * can run accurately ... there may be different speeds"): past about 2 m/s the people layer's
 * gait runs (human-gait.js), so `hurry` is the slowest jog; `jog`, `run` and `flee` are the
 * running dataset's own speeds (2.5-4.5 m/s, rounded), and `sprint` a flat-out dash past them.
 */
/** T-3560: how far from the horse's spine a castmate who gets down stands, on its near side. */
export const DISMOUNT_M = 1.0;
/** ... and how fast a ridden horse turns to a new heading, degrees a second. */
export const HORSE_TURN_DEG_S = 90;
export const PACES = Object.freeze({ walk: null, brisk: 1.75, hurry: 2.2, slow: 0.9, jog: 2.6, run: 3.6, flee: 4.5, sprint: 5.6 });
export const POSES = Object.freeze(['stand', 'kneel', 'kneel2', 'crouch', 'sit', 'bench_feet', 'prone', 'lie', 'fallen']);
/** How far beyond the people layer's animation range a posed figure keeps its pose drawn. */
export const STAGE_ANIMATE_M = 160;
/** T-3553: a stand with a run beginning within this many seconds of it is a spring up into the run. */
export const SPRING_S = 6;
/** A walk's end (or a figure shown) this near a hung door's way goes through that door. */
export const DOOR_NEAR_M = 1.8;
/** The door stands open while its castmate is this near its leaf, outside. */
export const DOOR_HOLD_M = 3.0;
/** T-3553: a stage let go (drain) is gone once each of its people is hidden, past this (m) or behind the view ... */
export const DRAIN_SIGHT_M = 90;
/** ... more than this off the way the visitor looks (the cosine of about 70 degrees) ... */
export const DRAIN_COS = 0.34;
/** ... or after this long (s). */
export const DRAIN_MAX_S = 240;
/** One coming out waits this long at most for the door to open. */
const EMERGE_WAIT_S = 1.6;
/** T-4321: ... and this long at most behind it for their body to be built before it opens. */
export const EMERGE_BODY_S = 12;
/** A castmate in a boat: from the seat's eye point (crossings.js) down to where their feet go. */
const SEAT_EYE_TO_FEET_M = 0.92;
/** T-3917: the lake's and the river's surface (terrain.js WATER_Y), for a castmate or a team standing in it. */
const WATER_Y = 0;
/** A bier carried at the bearers' hands, and set down on the ground; half a body's length. */
export const BIER_Y = 0.8;
const BIER_DOWN_Y = 0.1, BODY_HALF_M = 0.86;
/** T-3814: the cord a trunk is dragged on, hand to handle (m). */
export const CORD_M = 1.3;
/** T-3814: a team's load stands on its bed: the farm-box wagon's bed top (vehicle-local metres:
 *  the planks' top 0.955 m, the bed's middle a little behind the seat; loops.json passenger_basis). */
export const LOAD_SEAT = Object.freeze([0, 0.955, 0]);
/** T-3830: how a fireman's hands are on a branch pipe ('pipe') or on a line of hose ('line'):
 *  each fist in the figure's frame (+x its left, y up from its ground, +z ahead), the axis between. */
const HANDS = Object.freeze({
  pipe: Object.freeze({ r: [-0.1, 0.98, 0.24], l: [0.0, 1.08, 0.56], axis: [0.1, 0.1, 0.32] }),
  line: Object.freeze({ r: [-0.08, 0.92, 0.26], l: [0.04, 0.97, 0.52], axis: [0.12, 0.05, 0.26] }),
  // T-4171 (PR 2419's leftover: "the mattress bearers' hands do not grip the mattress"): the two who
  // bear a doubled mattress take its side edges, the one in front with his hands back at his sides
  // and the one behind with his hands before him, at its top edge (BIER_Y, less the drop it is laid at).
  bier_front: Object.freeze({ r: [-0.29, 0.76, -0.22], l: [0.29, 0.76, -0.22], axis: [0, 0, 1] }),
  bier_rear: Object.freeze({ r: [-0.29, 0.76, 0.22], l: [0.29, 0.76, 0.22], axis: [0, 0, 1] }),
});
/** T-3830: a suction hose's radius (m): the hard hose an engine draws its water through. */
const SUCTION_R = 0.065;
/** T-3815: where a burning load's flames stand (vehicle-local metres: over the heaped goods). */
export const BURNING_LOAD = Object.freeze([[-0.2, 1.65, 0.55], [0.2, 1.75, -0.3], [0, 1.85, 0.1]].map((p) => Object.freeze(p)));

const bearing = (de, dn) => ((Math.atan2(de, dn) * 180) / Math.PI + 360) % 360;
const pt = (p) => (Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) ? { e: p[0], n: p[1] } : null);
/** T-3830: a point given as `{ e, n }` (a hose's aim, a suction's end), or as `[e, n]`. */
const ptOf = (p) => (Array.isArray(p) ? pt(p) : p && Number.isFinite(p.e) && Number.isFinite(p.n) ? { e: p.e, n: p.n } : null);

/** The person ids a stop's stage casts (its unnamed figures have none). */
export function stageIds(stop) {
  return (Array.isArray(stop?.stage?.cast) ? stop.stage.cast : []).map((c) => c?.person).filter((id) => typeof id === 'string' && id);
}

/** The cast a tier draws: a `tier: "desktop"` castmate is left out at Light. */
export function castFor(stop, tier = 'full') {
  return (Array.isArray(stop?.stage?.cast) ? stop.stage.cast : []).filter((c) => c && pt(c.at) && (tier !== 'light' || c.tier !== 'desktop'));
}

/**
 * Where a castmate stands, and how, `t` seconds into the stage, by its beats alone (no
 * figure): { e, n, heading, pose, hidden, talk }. A walk under way is placed along its way
 * at its pace (the figure's own walk where none is given: `walkSpeed`). For the harness and
 * the gate, and to put a figure where a replay or a late arrival finds it.
 */
export function castAt(c, t, { walkSpeed = 1.3 } = {}) {
  const at = pt(c.at);
  const s = { e: at.e, n: at.n, heading: Number.isFinite(c.heading) ? c.heading : 0, pose: c.pose ?? 'stand', hidden: !!c.hidden, talk: !!c.talk,
    arm: c.arm ?? 'none', act: null, mounted: !!c.mount, horse: null, speed: 0, carry: typeof c.carry === 'string' ? c.carry : null,
    up: Number.isFinite(c.up) ? c.up : 0, hands: typeof c.hands === 'string' ? c.hands : null, ...(Number.isFinite(c.wade) ? { wade: c.wade } : {}) };
  for (const b of sortedBeats(c)) {
    if (b.t > t) break;
    const to = pt(b.place);
    if (to) { s.e = to.e; s.n = to.n; }
    if (b.dismount && s.mounted) {
      // T-3560: down on the horse's near (left) side; the horse stands where it is.
      s.mounted = false; s.horse = { e: s.e, n: s.n, heading: s.heading };
      const h = ((s.heading - 90) * Math.PI) / 180;
      s.e += Math.sin(h) * DISMOUNT_M; s.n += Math.cos(h) * DISMOUNT_M;
    }
    if (to || b.dismount) s.speed = 0;
    if (Array.isArray(b.walk)) {
      s.speed = 0;
      const way = [{ e: s.e, n: s.n }, ...b.walk.map(pt).filter(Boolean)];
      const speed = Number.isFinite(b.pace) ? b.pace : PACES[b.pace] ?? walkSpeed;
      let left = Math.max(0, t - b.t) * speed;
      for (let i = 0; i < way.length - 1; i++) {
        const a = way[i], z = way[i + 1], len = Math.hypot(z.e - a.e, z.n - a.n);
        if (len > 1e-9) s.heading = bearing(z.e - a.e, z.n - a.n);
        if (left >= len) { s.e = z.e; s.n = z.n; left -= len; continue; }
        s.e = a.e + ((z.e - a.e) * left) / len; s.n = a.n + ((z.n - a.n) * left) / len; left = 0; s.speed = speed; break;
      }
      if (Number.isFinite(b.heading) && left > 0) s.heading = b.heading;
    } else if (Number.isFinite(b.heading)) s.heading = b.heading;
    if (b.pose) s.pose = b.pose;
    if (b.hide) s.hidden = true;
    if (b.show) s.hidden = false;
    if (typeof b.talk === 'boolean') s.talk = b.talk;
    if (b.arm) s.arm = b.arm;
    if (b.act) s.act = { act: b.act, t: b.t };
    if (b.carry !== undefined) s.carry = typeof b.carry === 'string' ? b.carry : null;
    if (b.hands !== undefined) s.hands = typeof b.hands === 'string' ? b.hands : null;
  }
  return s;
}

/** The town teams a stop's stage takes (each by its row id, with a mark and beats); a
 *  `tier: "desktop"` team is left out at Light, as a castmate is. */
export function teamsFor(stop, tier = 'full') {
  return (Array.isArray(stop?.stage?.teams) ? stop.stage.teams : []).filter((c) => c && typeof c.team === 'string' && pt(c.at) && (tier !== 'light' || c.tier !== 'desktop'));
}

/** A seat on a team posed at (e, n) facing `heading` (deg): vehicle-local [x, y, z] -> ENU, the
 *  same turn as transport-loop.js localToEnu (+z ahead, +x to the left). */
export function seatAt(pose, seat) {
  const yaw = Math.PI - (pose.heading * Math.PI) / 180, [x, y, z] = seat;
  return { e: pose.e + Math.cos(yaw) * x + Math.sin(yaw) * z, n: pose.n + Math.sin(yaw) * x - Math.cos(yaw) * z,
    y: (Number.isFinite(pose.height) ? pose.height : 0) + y };
}

function sortedBeats(c) {
  return (Array.isArray(c?.beats) ? c.beats : []).filter((b) => b && Number.isFinite(b.t)).slice().sort((a, b) => a.t - b.t);
}

/** How long a stage runs: its last beat, and the longest walk at a walking pace after it. */
export function stageLength(stop, { walkSpeed = 1.3 } = {}) {
  let end = 0;
  for (const c of [...castFor(stop), ...teamsFor(stop)]) {
    let here = pt(c.at);
    for (const b of sortedBeats(c)) {
      let t = b.t;
      if (Array.isArray(b.walk)) {
        const speed = Number.isFinite(b.pace) ? b.pace : PACES[b.pace] ?? walkSpeed;
        for (const p of b.walk.map(pt).filter(Boolean)) { t += Math.hypot(p.e - here.e, p.n - here.n) / speed; here = p; }
      }
      end = Math.max(end, t);
    }
  }
  return end;
}

/**
 * `humans` the people layer (createActor, get, shown, tier); `parent` the three.js group the
 * staged figures stand in; `resolve(personId)` -> { instance, person } for a person of the
 * scene not drawn in town (a gathering's inside-only resident), or null; `tier()` the people
 * tier now; `eye()` the eye (a world Vector3) each figure is updated from.
 */
const GUNS = new Set(['musket', 'rifle', 'pistol']);

export function createJauntStage({ humans, parent = null, resolve = () => null, tier = () => 'full', eye = () => null, teams = null, fight = null, blood = null, fire = null, view = () => null,
  doors = () => null, gates = null, boats = null, bier = null, horses = null, goods = null, burning = null, hear = null, guns = null, engines = null } = {}) {
  let stopKey = null, stop = null, cast = [], clock = 0, playing = false;
  // T-3553: let go as its people go (drain): nobody shown again, the stage gone once all are in or out of sight.
  let draining = null;
  // T-3553: the hung doors' ways (house-doors.js passages), read once a build; the gates a stage opened.
  let ways = new Map(), shutGates = null;
  // T-3553: the boats castmates crossed in (crossings.js carry handles), laid back on their
  // banks when the stop is let go or watched again; and the biers the dead are carried on.
  let crossed = [], biers = [];
  // T-3814: the stage's still things (props on the ground, the teams' loads), let go with it.
  let stills = [];
  // The burning of the fort (fort-fire.js createFortFire): made the first time a stop has a `fire`.
  let burn = null;
  // T-3553: the fort's guns a stage runs out of their ports (fort-guns.js), let go with it.
  let gunPlay = null;
  // Adults jaunts: the guns' flash and smoke (human-fight.js createFightFx), made once.
  const fx = fight?.createFightFx && parent ? fight.createFightFx(parent) : null;
  // ... and their blood (human-blood.js createBloodFx), made once too.
  const gore = blood?.createBloodFx && parent ? blood.createBloodFx(parent) : null;
  // T-3553: the town teams this stage has taken: { c, actor, heading } (actor once loaded).
  let wagons = [], askedLoad = -Infinity;
  // T-3917: the props a stage takes away at a second (`until`), and the houses it blows up (`blasts`).
  let timed = [], blasts = [], lit = [];
  const TURN_DEG_S = 30;
  // T-3830: the fire department at work: lines of hose from a dressed engine (fire-engines.js) to a
  // pipe in a pipeman's hands and its stream; suction hoses from an engine to the plug or the river.
  let lines = [], suctions = [];

  function instanceFor(c, i) {
    const at = pt(c.at);
    const placement = { local_e: at.e, local_n: at.n, heading_deg: Number.isFinite(c.heading) ? c.heading : 0, anchor: 'terrain' };
    const base = { contract_version: 1, scene: null, animation: { clip: 'idle', loop: true, phase: ((i * 0.618) % 1) },
      behaviour: { state: 'standing' }, interaction: { selectable: false, radius_m: 0, opens: 'none' }, lod: { policy: 'auto' },
      display: 'shown', review_required: false };
    if (c.person) {
      // T-3557: never a second of someone a vehicle has (riding in a carriage, on its box).
      if (humans?.external?.(c.person)) return null;
      const real = humans?.get?.(c.person);
      const own = real?.instance ?? resolve(c.person)?.instance ?? null;
      if (!own) return null;
      // T-3553 (the owner, 2026-12-04: "some guys in the column in solid white"): a person may
      // stand in another man's dress for this stop (`dress` the body, `dress_of` whose dress): the
      // men at their chores in fatigue linen march out with the company in its coats.
      const wears = c.dress && c.dress_of ? { asset_id: c.dress, dress_of: c.dress_of } : {};
      return { instance: { ...own, ...base, id: `stage:${stopKey}:${i}:${c.person}`, scene: own.scene, person_id: c.person, placement,
        appearance: { ...own.appearance, ...wears, ...(c.paint ? { paint: c.paint } : {}) } }, person: real?.person ?? resolve(c.person)?.person ?? null };
    }
    if (c.extra && c.dress) {
      return { instance: { ...base, id: `stage:${stopKey}:${i}:${c.extra}`, scene: String(c.scene ?? ''), placement,
        appearance: { asset_id: c.dress, ...(c.dress_of ? { dress_of: c.dress_of } : {}), ...(c.wear !== undefined ? { wear: c.wear } : {}),
          ...(c.look ? { look: c.look } : {}), ...(c.paint ? { paint: c.paint } : {}) }, provenance: null }, person: null };
    }
    return null;
  }

  /** The hung doors, each with its way: [{ p, w }] (w: outside to in, `door` before the leaf);
   *  T-4321 (H36): and the doorways of plain doors whose leaf the model draws (house-doors.js). */
  function doorWays() {
    const out = [];
    const layer = doors?.();
    for (const p of [...(layer?.passages ?? []), ...(layer?.doorways ?? [])]) {
      if (!ways.has(p.id)) { let w = null; try { w = p.way?.() ?? null; } catch { w = null; } ways.set(p.id, w); }
      const w = ways.get(p.id);
      if (w?.length >= 2 && w.leaf && Number.isInteger(w.door)) out.push({ p, w });
    }
    return out;
  }
  /** The hung door whose way (its foot, the place before its leaf, the leaf) is nearest (e, n),
   *  within DOOR_NEAR_M, or null. */
  function doorAt(e, n) {
    let best = null;
    for (const x of doorWays()) {
      const d = Math.min(...[x.w[0], x.w[x.w.door], x.w.leaf].map((q) => Math.hypot(q.e - e, q.n - n)));
      if (d <= DOOR_NEAR_M && (!best || d < best.d)) best = { ...x, d };
    }
    return best;
  }
  const doorKey = (m) => `jaunt-stage:${stopKey}:${cast.indexOf(m)}`;
  /**
   * T-4321 (People H36: "preload castmates at the previous tour stop"; T-3553 P3: "staged
   * castmates who are shown build their bodies only once shown. On a slow device they can appear
   * a moment after the door opens"). One who comes out of a door waits behind it out of doors but
   * undrawn (`m.behind`), where the leaf and the wall hide them, so their body is built (a figure
   * indoors builds none); the door opens once it is (or after EMERGE_BODY_S). One who begins out
   * of sight and is first shown at a door is put there when the stage is built: on the way to its
   * stop, which is where the jaunt builds the next stop's stage, so they are ready on arrival.
   */
  function behind(m, door, to) {
    const a = m.actor, inner = door.w.at(-1);
    a.path = null; a.e = inner.e; a.n = inner.n; a.standY = Number.isFinite(inner.y) ? inner.y : null;
    a.setIndoors?.(false);
    a.place?.();
    m.behind = { door, to };
  }
  function prestage(m) {
    if (!m.c.hidden) return;
    const first = m.beats.find((b) => b.show || b.hide || Array.isArray(b.walk) || pt(b.place) || typeof b.cross === 'string');
    if (!first?.show || pt(first.place)) return;
    const s = castAt(m.c, 0);
    const door = doorAt(s.e, s.n);
    if (door) behind(m, door, { e: s.e, n: s.n });
  }
  /** A castmate done with their door lets it go. */
  function leaveDoor(m) { if (m.door) { m.door.p.release?.(doorKey(m)); m.door = null; } }
  /** Out of a door: shown once it is open (or after EMERGE_WAIT_S), walking out by its way, then
   *  on to where the scene has them (or the walk that came while they waited). */
  function emerge(m) {
    const a = m.actor, x = m.emerging, w = x.w;
    m.emerging = null;
    m.behind = null;
    a.setIndoors?.(false);
    const out = w.slice(w.door).reverse().map((q) => ({ e: q.e, n: q.n }));
    const b = x.queued;
    const on = b ? b.walk.map(pt).filter(Boolean) : Math.hypot(x.to.e - out.at(-1).e, x.to.n - out.at(-1).n) > 0.3 ? [x.to] : [];
    const speed = b && Number.isFinite(b.pace) ? b.pace : PACES[b?.pace] ?? null;
    const end = b ? (Number.isFinite(b.heading) ? b.heading : null) : x.heading;
    a.walkPath?.([...out, ...on], { speed, endHeading: end, onArrive: () => { if (m.hideAtEnd) a.setIndoors?.(true); } });
    m.hideAtEnd = !!b?.hide;
    m.door = { p: x.p, leaf: w.leaf, until: -Infinity };
  }

  function begin(c, actor) {
    const s = castAt(c, 0);
    actor.path = null;
    actor.e = s.e; actor.n = s.n; actor.heading = s.heading; actor.standY = null;
    actor.setState?.('standing');
    // (T-3830: one riding a team sits on it unless their `pose` says otherwise.)
    actor.setPosture?.(c.ride && !c.pose && !(c.beats ?? []).some((b) => b.t <= 0 && b.pose) ? 'sit' : s.pose, { seconds: 0 });
    actor.actions?.setTalk?.(s.talk);
    actor.setIndoors?.(s.hidden);
    // T-4171: a castmate at work (a human-tasks.js kind, its tool in the hand and its heap before
    // them) works where they stand, as a townsman at his work does.
    if (c.task && actor.setTask) { actor.setTask(c.task); actor.setState?.('working'); }
    actor.place?.();
  }

  /** What the castmate's right hand holds: the weapon drawn in it, and the hand told. */
  function arm(m, kind) {
    m.arm = kind && kind !== 'none' ? kind : 'none';
    if (m.weapon) { m.weapon.removeFromParent(); m.weapon = null; }
    if (m.arm !== 'none' && fight?.weaponGroup) {
      // The owner, 2026-11-30: a gun put in a hand readies the shot's sound (battle-audio.js),
      // so the first shot of a stop is heard as well as seen.
      if (GUNS.has(m.arm)) hear?.prepare?.();
      m.weapon = fight.weaponGroup(m.arm);
      if (m.weapon) { m.weapon.visible = false; parent?.add?.(m.weapon); }
    }
    m.actor.actions?.wield?.(m.arm);
  }

  /** After the figure's frame: its weapon where its hand is, a soldier's own slung musket out of
   *  sight while he holds one, and a shot's flash and smoke. */
  function wieldFrame(m) {
    const a = m.actor, actions = a.actions;
    if (!actions?.wield) return;
    if (actions.fight?.arm !== m.arm) actions.wield(m.arm);
    if (m.pendingAct && actions.act) { actions.act(m.pendingAct); m.pendingAct = null; }
    const gun = m.arm === 'musket' || m.arm === 'rifle';
    if (gun !== !!m.slungHidden) {
      a.root.traverse((o) => { if (o.name === 'garrison_musket') o.visible = !gun; });
      m.slungHidden = gun;
    }
    if (m.weapon) {
      const frame = a.root.visible && !a.indoors ? actions.gripFrame?.('r') : null;
      m.weapon.visible = !!frame;
      if (frame) fight.placeWeapon(m.weapon, frame);
      // A torch burns at its head.
      if (frame && m.arm === 'torch' && burn?.active && m.weapon.userData.tip) {
        m.weapon.updateMatrixWorld(true);
        tipAt ??= m.weapon.position.clone();
        burn.flameNow(m.weapon.userData.tip.getWorldPosition(tipAt), { w: 0.34, h: 0.62, heat: 1, seed: m.seed ?? 1 });
      }
    }
    const shots = actions.takeShot?.() ?? 0;
    if (shots && m.weapon && fx) {
      const z = fight.muzzleOf(m.weapon);
      if (z) { for (let i = 0; i < shots; i++) fx.shoot(z.at, z.dir); hear?.shot?.(z.at, eye?.()); }
    }
  }

  let tipAt = null; // (this module imports nothing: vectors are the figures' own kind, cloned)
  /** Where `m` puts their torch: its head, or before them at a hand's height. */
  function torchPoint(m) {
    if (m.weapon?.visible && m.weapon.userData.tip) { m.weapon.updateMatrixWorld(true); return m.weapon.userData.tip.getWorldPosition(m.weapon.position.clone()); }
    const r = m.actor.root.position, h = (m.actor.heading ?? 0) * Math.PI / 180;
    return r.clone().set(r.x + Math.sin(h) * 0.7, r.y + 1.0, r.z - Math.cos(h) * 0.7);
  }

  /** Where the blow that wounds `m` came from: the nearest castmate with a weapon in hand. */
  function woundFrom(m) {
    let best = null, far = Infinity;
    for (const x of cast) {
      if (x === m || !x.arm || x.arm === 'none') continue;
      const d = Math.hypot(x.actor.e - m.actor.e, x.actor.n - m.actor.n);
      if (d < far) { far = d; best = x; }
    }
    return best && far < 60 ? best.actor.root.position.clone() : null;
  }

  /** `m` is hit: its blood, now if its figure is drawn, else once it is. */
  function wound(m, kind) {
    if (!gore) return;
    if (m.actor.body && m.actor.root.visible) gore.wound(m.actor, kind, { from: woundFrom(m) });
    else (m.pendingWounds ??= []).push(kind);
  }

  function build(next, again = false) {
    teardown(again);
    stop = next;
    const list = castFor(next, tier());
    cast = [];
    list.forEach((c, i) => {
      const made = instanceFor(c, i);
      if (!made || !humans?.createActor) return;
      let actor;
      try {
        actor = humans.createActor(made.instance, { person: made.person,
          identity: c.person ? { kind: 'person', personId: c.person, person: made.person, profile: null, role: null }
            : { kind: 'extra', personId: null, person: null, profile: null, role: null },
          // T-4175: an extra may carry its own looks row (a named ball player's complexion and eyes).
          ...(!c.person && c.record && typeof c.record === 'object' ? { variationRecord: c.record } : {}) });
      } catch { return; }
      actor.jauntStage = true;
      actor.stageName = c.person ? null : c.name ?? null;
      // (T-3830: a rider sits unless told to stand: posed, as one whose `pose` says sit.)
      const posed = c.pose && c.pose !== 'stand' || (c.ride && !c.pose) || sortedBeats(c).some((b) => b.pose && b.pose !== 'stand');
      if (posed) actor.animateM = STAGE_ANIMATE_M;
      parent?.add?.(actor.root);
      const m = { c, actor, beats: sortedBeats(c), next: 0, seed: (i * 7.31) % 97 };
      if (c.ride && typeof c.ride.team === 'string' && Array.isArray(c.ride.seat) && c.ride.seat.length === 3) {
        m.ride = c.ride;
        actor.setPosture?.(c.pose ?? 'sit', { seconds: 0 });
      }
      if (c.mount && typeof c.mount.horse === 'string' && horses?.create) m.mount = { spec: c.mount, handle: null, loading: false, seating: false, failed: false, heading: null, face: null };
      begin(c, actor);
      prestage(m);
      upFrame(m);
      arm(m, castAt(c, 0).arm);
      take(m, castAt(c, 0).carry);
      handsOn(m, castAt(c, 0).hands);
      cast.push(m);
    });
    wagons = teamsFor(next, tier()).map((c) => ({ c, actor: null, heading: castAt(c, 0).heading, pose: null, load: still(c.load), out: null, hidden: !!c.hidden, dress: null }));
    if (engines) {
      lines = (Array.isArray(next.stage?.hoses) ? next.stage.hoses : []).filter((h) => h && typeof h.team === 'string' && Array.isArray(h.path))
        .map((h) => ({ h, hose: null, stream: null, laid: 0, pipe: null, tip: null, dir: null }));
      suctions = (Array.isArray(next.stage?.suction) ? next.stage.suction : []).filter((x) => x && typeof x.team === 'string' && ptOf(x.to))
        .map((x) => ({ x, hose: null }));
    }
    for (const p of Array.isArray(next.stage?.props) ? next.stage.props : []) {
      const g = pt(p?.at) ? still(p.kind) : null;
      if (!g) continue;
      const at = pt(p.at), h = ((Number.isFinite(p.heading) ? p.heading : 0) * Math.PI) / 180;
      g.position.set(at.e, groundAt(at.e, at.n) + (Number.isFinite(p.y) ? p.y : 0), -at.n);
      g.rotation.set(0, Math.PI - h, 0);
      g.userData.groundAt = at;
      if (Number.isFinite(p.until)) timed.push({ g, until: p.until });
      // T-3917: a pile of goods alight on the ground (Judge Tree on the lake shore: "the piles of
      // household stuff, which covered the ground everywhere, began to burn"), drawn by the fire.
      if ((p.burning === true || Number.isFinite(p.burning)) && burning?.add) {
        const from = Number.isFinite(p.burning) ? p.burning : 0, y0 = g.position.y, seed = 3.1 + 1.7 * lit.length;
        const fn = () => {
          if (clock < from || humans?.shown === false || !g.visible) return null;
          const x = g.position.x, z = g.position.z;
          return { flames: [{ x, y: y0 + 0.15, z, w: 1.0, h: 1.5, heat: 0.85, seed }, { x: x + 0.3, y: y0 + 0.1, z: z - 0.25, w: 0.7, h: 1.1, heat: 0.75, seed: seed + 5.3 }],
            top: { x, y: y0 + 2.2, z }, foot: { x, y: y0 + 0.05, z } };
        };
        try { const out = burning.add(fn); if (out) lit.push(out); } catch { /* no fire drawn */ }
      }
    }
    blasts = (Array.isArray(next.stage?.blasts) ? next.stage.blasts : [])
      .filter((b) => Number.isFinite(b?.t) && typeof b.building === 'string').map((b) => ({ t: b.t, building: b.building, done: false }));
    const open = Array.isArray(next.stage?.open_gates) ? next.stage.open_gates.filter((id) => typeof id === 'string') : [];
    if (open.length && gates?.open) { try { shutGates = gates.open(open); } catch { shutGates = null; } }
    if (Array.isArray(next.stage?.guns) && next.stage.guns.length && guns?.show) { try { gunPlay = guns.show(next.stage.guns); gunPlay.update(0); } catch { gunPlay = null; } }
    askedLoad = -Infinity;
    if (next.stage?.fire && fire?.create) {
      try { burn ??= fire.create(); burn.start(next.stage.fire, { camera: view() }); } catch { burn = null; }
    }
  }

  /** Let the stage go. A boat crossed in is left on the bank it was going to (the story goes on
   *  from there), or laid back where it set out when the stop is watched `again`. */
  function teardown(again = false) {
    for (const m of cast) {
      leaveDoor(m); if (m.emerging) m.emerging.p.release?.(doorKey(m)); m.weapon?.removeFromParent?.();
      if (m.mount) { m.mount.gone = true; try { m.mount.handle?.dispose(); } catch { /* gone already */ } }
      try { m.actor.dispose(); } catch { /* gone already */ }
    }
    ways = new Map();
    for (const h of crossed) { try { if (again) h.restore(); else h.settle?.(); } catch { /* gone already */ } }
    crossed = [];
    for (const b of biers) b.removeFromParent?.();
    biers = [];
    for (const m of cast) { m.goods?.removeFromParent?.(); m.cord?.removeFromParent?.(); }
    for (const g of stills) g.removeFromParent?.();
    for (const out of lit) { try { out(); } catch { /* out already */ } }
    stills = []; timed = []; blasts = []; lit = [];
    try { shutGates?.(); } catch { /* gone already */ }
    shutGates = null;
    try { gunPlay?.clear(); } catch { /* gone already */ }
    gunPlay = null;
    fx?.clear();
    gore?.clear();
    burn?.clear();
    letTeamsGo();
    for (const l of lines) { try { l.hose?.dispose(); l.stream?.dispose(); l.pipe?.removeFromParent(); } catch { /* gone already */ } }
    for (const x of suctions) { try { x.hose?.dispose(); } catch { /* gone already */ } }
    lines = []; suctions = [];
    cast = []; wagons = []; stop = null; playing = false; clock = 0; draining = null;
  }

  /** T-3553: whether castmate `m` is out of the visitor's sight: hidden, far off, or behind the view. */
  function outOfSight(m, at, cam) {
    const a = m.actor;
    if (!a || a.disposed || a.indoors || a.root?.visible === false) return true;
    if (!at) return true;
    const de = a.e - at.x, dn = a.n + at.z, d = Math.hypot(de, dn);
    if (d > DRAIN_SIGHT_M) return true;
    const el = cam?.matrixWorld?.elements;
    if (!el || d < 1) return false;
    const fe = -el[8], fn = el[10], fl = Math.hypot(fe, fn) || 1;
    return (de * fe + dn * fn) / (d * fl) < DRAIN_COS;
  }

  /** The teams back to the town: a burning load put out, an engine undressed, the team let go. */
  function letTeamsGo() {
    for (const w of wagons) {
      try { w.out?.(); } catch { /* out already */ }
      try { w.dress?.undress(); } catch { /* undressed already */ }
      w.dress = null;
      try { w.actor?.unstage?.(); } catch { /* gone already */ }
      try { teams?.release?.(w.c.team); } catch { /* gone already */ }
    }
  }

  /** T-3830: castmate `m` takes both hands to a branch pipe ('pipe') or a line of hose ('line'), or lets go (null). */
  function handsOn(m, kind) {
    const spec = kind ? HANDS[kind] ?? null : null;
    m.hands = spec ? kind : null;
    m.actor.handsOn = spec;
  }

  /** Take each team once it is loaded, and stand it where the stage has it now. */
  function driveTeams(step) {
    if (!wagons.length) return;
    let missing = false;
    for (const w of wagons) {
      if (!w.actor || w.actor.disposed || w.actor.mode !== 'staged') {
        const actor = teams?.get?.(w.c.team) ?? null;
        if (!actor || !actor.stage?.()) { w.actor = null; missing = true; continue; }
        try { w.dress?.undress(); } catch { /* undressed already */ }
        w.dress = null;
        w.actor = actor; w.heading = castAt(w.c, clock).heading; w.pose = null;
      }
      // T-3830: a team the stage has as a fire engine or a hose carriage is dressed as one.
      if (!w.dress && typeof w.c.body === 'string' && engines?.dress) { try { w.dress = engines.dress(w.actor, w.c.body); } catch { w.dress = null; } }
      const s = castAt(w.c, clock);
      // T-3816: out of sight between its passes (a loop's `hide` and `show`), and put back at the
      // head of its way facing along it, not swung round there.
      const back = w.hidden && !s.hidden;
      w.hidden = s.hidden;
      w.actor.stageHide?.(s.hidden);
      // The team swings round a bend at a horse's pace, not on the spot.
      const d = ((s.heading - w.heading + 540) % 360) - 180, most = TURN_DEG_S * step;
      w.heading = (w.heading + (w.pose && !back && !s.hidden ? Math.max(-most, Math.min(most, d)) : d) + 360) % 360;
      // T-3917: a team driven into the lake stands `wade` metres down in it, on the lake's bed.
      w.actor.stageTo({ e: s.e, n: s.n, heading_deg: w.heading, dt: step, height: Number.isFinite(w.c.wade) ? WATER_Y - w.c.wade : null });
      // T-3815: a runaway: from its `loose` second the team has got away from its teamster.
      if (Number.isFinite(w.c.loose)) w.actor.loose?.(clock >= w.c.loose);
      const p = w.actor.pose;
      w.pose = { e: s.e, n: s.n, heading: w.heading, height: p?.height ?? null };
    }
    // Asked again every two seconds of the page's own time (a held stage's frames carry none).
    const now = Date.now();
    if (missing && now - askedLoad >= 2000) { askedLoad = now; try { teams?.load?.(wagons.filter((w) => !w.actor).map((w) => w.c.team)); } catch { /* asked again later */ } }
  }

  /**
   * T-3560: a castmate on a saddle horse. The horse is asked for once; until it comes the
   * castmate walks their way on foot. Up, the horse goes where the castmate's beats have them
   * (castAt: the same place a late arrival or a replay finds), turning at a horse's rate, with
   * the castmate seated; at their `dismount` they are stood beside it and walk on from there.
   * Returns whether the castmate's own figure is held by the horse this frame.
   */
  function mountFrame(m, step, shown, eyeAt) {
    const M = m.mount, a = m.actor;
    // Asked again every two seconds of the page's own time while the riding layer is not up.
    if (!M.handle && !M.loading && !M.failed && Date.now() >= (M.askAt ?? 0)) {
      M.loading = true; M.askAt = Date.now() + 2000;
      Promise.resolve(horses.create({ id: `${stopKey}:${m.c.person ?? m.c.extra}`, coat_row: M.spec.horse, tack: M.spec.tack ?? null }))
        .then((h) => { if (M.gone) h?.dispose?.(); else if (h) M.handle = h; }, () => { M.failed = true; })
        .finally(() => { M.loading = false; });
    }
    const h = M.handle;
    if (!h) return false;
    // T-3816: the horse goes out of sight with its rider (a loop's `hide`, out of the visitor's view).
    h.visible = shown && !a.indoors;
    const s = castAt(m.c, clock);
    if (s.mounted) {
      const want = M.face ?? s.heading;
      M.heading ??= s.heading;
      const d = ((want - M.heading + 540) % 360) - 180, most = HORSE_TURN_DEG_S * step;
      M.heading = (M.heading + Math.max(-most, Math.min(most, d)) + 360) % 360;
      h.move({ e: s.e, n: s.n, bearing: M.heading, speed: s.speed, eye: eyeAt }, step);
      if (!h.seated && !M.seating && !M.failed) {
        M.seating = true;
        h.seat(a, { asset: a.instance?.appearance?.asset_id }).catch(() => { M.failed = true; }).finally(() => { M.seating = false; });
      }
      if (!h.seated) return false;
      a.path = null; a.e = s.e; a.n = s.n; a.heading = M.heading;
      return true;
    }
    // T-4307: the rider first lets the reins go onto the neck (unseat is false till then), held up meanwhile.
    const up = h.seated, letting = up && h.unseat(parent) === false;
    if (up && !letting) {
      a.path = null; a.e = s.e; a.n = s.n; a.heading = s.heading; a.standY = null; a.place?.();
    }
    const at = s.horse ?? { e: s.e, n: s.n, heading: s.heading };
    h.move({ e: at.e, n: at.n, bearing: M.heading ?? at.heading, speed: 0, eye: eyeAt }, step);
    return letting;
  }

  /** A rider sits where their seat on the team is now. */
  function seatRider(m) {
    // T-3830: one who rides only so far (`ride.until`, a fireman jumping down at the fire) is on
    // their feet from then, where the beat at that second places them.
    if (Number.isFinite(m.ride.until) && clock >= m.ride.until) {
      m.ride = null;
      m.actor.standY = null; m.actor.setPosture?.('stand', { seconds: 0.3 }); m.actor.place?.();
      return;
    }
    const w = wagons.find((x) => x.c.team === m.ride.team);
    if (!w?.pose || !Number.isFinite(w.pose.height)) return;
    const at = seatAt(w.pose, m.ride.seat), a = m.actor;
    a.path = null; a.e = at.e; a.n = at.n; a.standY = at.y;
    a.heading = (w.pose.heading + (Number.isFinite(m.ride.heading) ? m.ride.heading : 0) + 360) % 360;
    a.place?.();
  }

  function faceOf(m, b) {
    const to = typeof b.face === 'string' ? cast.find((x) => x.c.person === b.face || x.c.extra === b.face)?.actor : pt(b.face);
    return to ? bearing(to.e - m.actor.e, to.n - m.actor.n) : null;
  }

  /** The dead carried on a bier by the castmates `by` (two in front, two behind), or set down. */
  function bear(m, by) {
    if (by === false) {
      if (m.borne) {
        m.borne.lifted = false; m.borne.since = clock;
        // T-4171: set down, the bearers let go of the mattress.
        for (const x of m.borne.by) if (x.hands === 'bier_front' || x.hands === 'bier_rear') handsOn(x, null);
      }
      return;
    }
    const list = by.map((id) => cast.find((x) => x.c.person === id || x.c.extra === id)).filter(Boolean);
    if (list.length < 2) return;
    // T-4171: the mattress is borne in its bearers' hands (the dead's bier keeps its own carry).
    if (m.c.bier === 'mattress') {
      const half = Math.ceil(list.length / 2);
      list.forEach((x, i) => handsOn(x, i < half ? 'bier_front' : 'bier_rear'));
    }
    let prop = m.borne?.prop ?? null;
    // T-3814: a sick man or woman "half concealed in a mattress doubled up and borne by two men".
    const make = m.c.bier === 'mattress' && goods?.mattress ? goods.mattress : bier;
    if (!prop && make) { try { prop = make(); parent?.add?.(prop); biers.push(prop); } catch { prop = null; } }
    m.borne = { by: list, lifted: true, since: clock, y: BIER_Y, heading: m.actor.heading, e: m.actor.e, n: m.actor.n, prop };
    m.actor.path = null;
  }
  function carryFrame(m, step) {
    const a = m.actor, k = m.borne;
    if (k.lifted) {
      const half = Math.ceil(k.by.length / 2), mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
      const front = k.by.slice(0, half).map((x) => x.actor), rear = k.by.slice(half).map((x) => x.actor);
      const fe = mean(front.map((x) => x.e)), fn = mean(front.map((x) => x.n)), re = mean(rear.map((x) => x.e)), rn = mean(rear.map((x) => x.n));
      if (Math.hypot(fe - re, fn - rn) > 0.3) k.heading = bearing(fe - re, fn - rn);
      k.e = (fe + re) / 2; k.n = (fn + rn) / 2;
      k.y = Math.min(BIER_Y, k.y + step * 0.8);
    } else k.y = Math.max(BIER_DOWN_Y, k.y - step * 0.6);
    const h = (k.heading * Math.PI) / 180, ground = a.heightAt?.(k.e, k.n) ?? 0;
    // Lying, a figure is tipped about its feet with its head to its heading: the feet go behind.
    a.path = null; a.heading = k.heading; a.e = k.e - Math.sin(h) * BODY_HALF_M; a.n = k.n - Math.cos(h) * BODY_HALF_M;
    a.standY = ground + k.y; a.place?.();
    if (k.prop) {
      // T-3814: the bier or mattress only once the one on it is drawn (never an empty mattress
      // going along the street while the figures load).
      k.prop.visible = !!a.body && !a.indoors && humans?.shown !== false;
      k.prop.position.set(k.e, ground + k.y - 0.02, -k.n); k.prop.rotation.set(0, Math.PI - h, 0);
    }
  }
  function boatFrame(m) {
    const a = m.actor, h = m.boat;
    if (h.done) { const [e, n] = h.stand(); a.e = e; a.n = n; a.standY = null; m.boat = null; a.setPosture?.('stand', { seconds: 0.6 }); a.place?.(); return; }
    const s = h.seat();
    a.path = null; a.e = s.e; a.n = s.n; a.heading = s.bearing; a.standY = s.y - SEAT_EYE_TO_FEET_M; a.place?.();
  }

  function play(m, b) {
    const a = m.actor;
    const to = pt(b.place);
    if (to && m.boat) { m.boat = null; a.setPosture?.('stand', { seconds: 0 }); }
    if (typeof b.cross === 'string') {
      // Into a drawn boat and across in it (crossings.js), sitting; with no boat drawn, gone
      // from sight as before. The beat after it places them on the far bank.
      const h = boats?.carry?.(b.cross, { near: [a.e, a.n] }) ?? null;
      // T-3754: the walk down to it ends here: still 'walking', the walk clip and the gait layer
      // stayed on under the seated legs and took the body down through the hull.
      if (h) { crossed.push(h); m.boat = h; a.path = null; if (a.state === 'walking') a.setState?.('standing'); a.setIndoors?.(false); a.setPosture?.('sit', { seconds: 0.8 }); }
      else a.setIndoors?.(true);
    }
    if (Array.isArray(b.borne) || b.borne === false) bear(m, b.borne);
    // T-3816: placed afresh, a dragged trunk comes along behind them (not left where they were).
    if (to) { m.dragAt = null; a.path = null; a.e = to.e; a.n = to.n; a.standY = null; if (Number.isFinite(b.heading) && !Array.isArray(b.walk)) a.heading = b.heading; a.place?.(); }
    if (b.show) {
      // Shown at a hung door: they come out of it, once it has opened (T-4321: and once they are
      // drawn behind it, see `behind`).
      const ready = m.behind && !to ? m.behind : null;
      const door = ready?.door ?? (a.indoors ? doorAt(a.e, a.n) : null);
      if (door) {
        leaveDoor(m);
        m.emerging = { p: door.p, w: door.w, to: ready?.to ?? { e: a.e, n: a.n }, heading: Number.isFinite(b.heading) ? b.heading : a.heading, since: clock, queued: null, heldAt: null };
        behind(m, door, m.emerging.to);
      } else { m.behind = null; a.setIndoors?.(false); }
    }
    if (Array.isArray(b.walk) && m.emerging) {
      m.emerging.queued = b;                 // taken up as they come out
    } else if (Array.isArray(b.walk)) {
      const pts = [{ e: a.e, n: a.n }, ...b.walk.map(pt).filter(Boolean)];
      // Still in a doorway they came out of: out by its way first.
      if (m.door && Math.hypot(a.e - m.door.leaf.e, a.n - m.door.leaf.n) < 1.2) {
        const w = ways.get(m.door.p.id);
        if (w) pts.splice(1, 0, { e: w[w.door].e, n: w[w.door].n });
      }
      // Into a hung door: on through it, the door opening before them (update()).
      const door = b.hide ? doorAt(pts.at(-1).e, pts.at(-1).n) : null;
      if (door) {
        leaveDoor(m);
        for (const q of door.w.slice(door.w.door)) pts.push({ e: q.e, n: q.n });
        m.door = { p: door.p, leaf: door.w.leaf, until: Infinity };
      }
      const speed = Number.isFinite(b.pace) ? b.pace : PACES[b.pace] ?? null;
      // (One getting up off the ground runs once up: humans.js holds the walk for it.)
      if (a.posture && !a.rising) a.setPosture?.('stand', { seconds: 0 });
      a.walkPath?.(pts, { speed, endHeading: Number.isFinite(b.heading) ? b.heading : null, onArrive: () => {
        if (!m.hideAtEnd) return;
        a.setIndoors?.(true);
        if (m.door) m.door.until = clock + 0.4;
      } });
      m.hideAtEnd = !!b.hide;
    } else {
      if (b.face != null) { const h = faceOf(m, b); if (h !== null) a.turnTo?.(h); }
      else if (Number.isFinite(b.heading)) a.turnTo?.(b.heading);
      // T-3553 (the owner, 2026-12-04: "people disappearing"): one standing at a hung door who goes
      // out of sight goes in through it, the door opening before them, as a walk that ends in a
      // hide does; they used to vanish where they stood on the step (a doctor on the Kimball
      // stoop, the Field butler at his door). Away from any door, out of sight at once, as before.
      const door = b.hide && !a.indoors && !m.emerging ? doorAt(a.e, a.n) : null;
      if (door) {
        const pts = [{ e: a.e, n: a.n }, ...door.w.slice(door.w.door).map((q) => ({ e: q.e, n: q.n }))];
        leaveDoor(m);
        m.door = { p: door.p, leaf: door.w.leaf, until: Infinity };
        if (a.posture && !a.rising) a.setPosture?.('stand', { seconds: 0 });
        m.hideAtEnd = true;
        if (!a.walkPath?.(pts, { speed: PACES.slow, onArrive: () => {
          if (!m.hideAtEnd) return;
          a.setIndoors?.(true);
          if (m.door) m.door.until = clock + 0.4;
        } })) { m.hideAtEnd = false; a.setIndoors?.(true); }
      } else if (b.hide) a.setIndoors?.(true);
    }
    // T-3553: up off the ground into a run that follows at once (a walk at a jog or faster within
    // SPRING_S): driven up leaning into the stride, not stood up and then set off (human-motions.js).
    const spring = b.pose === 'stand' && m.beats.some((x) => x !== b && x.t >= b.t && x.t - b.t <= SPRING_S && Array.isArray(x.walk)
      && (Number.isFinite(x.pace) ? x.pace : PACES[x.pace] ?? 0) >= PACES.jog);
    if (b.pose) a.setPosture?.(b.pose, { seconds: Number.isFinite(b.ease) ? b.ease : 0.9, spring });
    if (typeof b.talk === 'boolean') a.actions?.setTalk?.(b.talk);
    if (b.greet) a.actions?.greet?.();
    if (b.arm) arm(m, b.arm);
    // The burning of the fort: a torch taken up or thrown down, and put to a building.
    if (b.torch === true) arm(m, 'torch');
    if (b.torch === false) arm(m, 'none');
    if (typeof b.ignite === 'string') {
      if (a.actions?.act) { a.actions.wield?.(m.arm); a.actions.act('kindle'); } else m.pendingAct = 'kindle';
      m.pendingIgnite = { id: b.ignite, at: b.t + (fight?.MOTIONS?.kindle?.hit ?? 0.6) };
    }
    // A motion is begun on the hands once they are there (a figure still loading takes it then).
    if (b.act) { if (a.actions?.act) { a.actions.wield?.(m.arm); a.actions.act(b.act); } else m.pendingAct = b.act; }
    if (b.wound) wound(m, b.wound);
    if (b.carry !== undefined) take(m, typeof b.carry === 'string' ? b.carry : null);
    if (b.hands !== undefined) handsOn(m, typeof b.hands === 'string' ? b.hands : null);
  }

  /** T-3817: a castmate `up` metres over the ground (a man on a roof) stands there, wherever their
   *  mark is; they do not walk (compile_jaunts.py refuses a walk), so nothing else sets their height. */
  function upFrame(m) {
    const a = m.actor;
    if (a.path) return;
    // T-3917: a castmate standing in the lake (`wade`: how deep the water is where they stand, to
    // the knee or the waist; less than 0 up out of it, on a wagon's bed) stands on that depth.
    const y = Number.isFinite(m.c.wade) ? WATER_Y - m.c.wade : Number.isFinite(m.c.up) ? groundAt(a.e, a.n, a) + m.c.up : null;
    if (y === null) return;
    if (a.standY !== y) { a.standY = y; a.place?.(); }
  }

  /** T-3814: the ground's height at (e, n), as the figures stand on it. */
  function groundAt(e, n, a = null) {
    const f = a?.heightAt ?? humans?.heightAt ?? cast.find((x) => x.actor.heightAt)?.actor.heightAt;
    try { return f ? f.call(a ?? null, e, n) : 0; } catch { return 0; }
  }

  /** T-3814: a still thing (a ground prop or a team's load) of `kind`, added to the stage, or null. */
  function still(kind) {
    if (typeof kind !== 'string' || !goods?.create) return null;
    let g = null;
    try { g = goods.create(kind, { still: true, light: tier() === 'light' }); } catch { g = null; }
    if (!g) return null;
    parent?.add?.(g); stills.push(g);
    return g;
  }

  /** T-3814: `m` takes up a thing of `kind` to carry (null: puts it down, out of sight). */
  function take(m, kind) {
    const spec = kind ? goods?.spec?.(kind) ?? null : null;
    if (m.goods) { m.goods.removeFromParent(); m.goods = null; }
    if (m.cord) { m.cord.removeFromParent(); m.cord = null; }
    m.load = spec ? { kind, spec } : null;
    if (spec && goods?.create) {
      try { m.goods = goods.create(kind, { light: tier() === 'light' }); } catch { m.goods = null; }
      if (m.goods) { m.goods.visible = false; parent?.add?.(m.goods); }
      if (m.goods && spec.mode === 'drag' && goods.cord) { m.cord = goods.cord(); m.cord.visible = false; parent?.add?.(m.cord); }
      m.dragAt = null;
    }
    m.held = undefined; // the hold is told to the hands once they are there (goodsFrame)
  }

  /** T-3814: after the figure's frame, what it carries where its hand, shoulder or back is. */
  function goodsFrame(m) {
    const a = m.actor, want = m.load?.spec?.hold ?? null;
    if (a.actions?.setCarry && m.held !== want) { a.actions.setCarry(want); m.held = want; }
    // T-4316: the trunk balances what is carried, on the back too (human-life.js loadPosture).
    const lifeLoad = m.load ?? null;
    if (a.life?.carry && m.lifeLoad !== lifeLoad) { a.life.carry(lifeLoad ? { kind: lifeLoad.kind, mode: lifeLoad.spec.mode, hold: lifeLoad.spec.hold ?? null } : null); m.lifeLoad = lifeLoad; }
    const g = m.goods;
    if (!g) return;
    const mode = m.load.spec.mode;
    const down = !!a.posture?.kind?.match?.(/lie|prone|fallen/);
    const on = a.root.visible && !a.indoors && !!a.body && !(down && mode !== 'drag');
    g.visible = on;
    if (m.cord) m.cord.visible = false;
    if (!on) return;
    // Whoever dragged it lies down: it stays where it was let go, on the ground.
    if (down) { g.visible = !!m.dragAt; return; }
    const h = ((a.heading ?? 0) * Math.PI) / 180, yaw = Math.PI - h;
    const bone = (name) => {
      if (m.bonesOf !== a.body) { m.bonesOf = a.body; m.bones = {}; }
      if (!(name in m.bones)) m.bones[name] = a.body?.scene?.getObjectByName?.(name) ?? null;
      return m.bones[name];
    };
    const side = m.load.spec.hold?.side ?? 'r';
    if (mode === 'hand') {
      const f = a.actions?.gripFrame?.(side);
      if (!f) { g.visible = false; return; }
      g.position.copy(f.pos); g.rotation.set(0, yaw, 0);
    } else if (mode === 'shoulder' || mode === 'back') {
      const b = bone(mode === 'back' ? 'spine_03' : `upperarm_${side}`);
      if (!b) { g.visible = false; return; }
      b.getWorldPosition(g.position);
      g.rotation.set(0, yaw, 0);
      // The shoulder's top, over the joint; the back's middle, behind the spine.
      if (mode === 'shoulder') g.position.y += 0.05;
    } else if (mode === 'drag') {
      // Pulled along on its cord: it stays where it is until the cord is taut, then follows the
      // hand, its front toward it, on the ground.
      const f = a.actions?.gripFrame?.(side);
      if (!f) { g.visible = false; return; }
      const he = f.pos.x, hn = -f.pos.z;
      if (!m.dragAt) m.dragAt = { e: a.e - Math.sin(h) * CORD_M, n: a.n - Math.cos(h) * CORD_M, heading: a.heading };
      const d = m.dragAt, de = he - d.e, dn = hn - d.n, L = Math.hypot(de, dn);
      if (L > CORD_M) { d.e = he - (de / L) * CORD_M; d.n = hn - (dn / L) * CORD_M; d.heading = bearing(de, dn); }
      const ground = groundAt(d.e, d.n, a);
      const th = (d.heading * Math.PI) / 180;
      g.position.set(d.e, ground, -d.n); g.rotation.set(0, Math.PI - th, 0);
      if (m.cord) {
        // From the hand to the handle, 0.32 m up the trunk's front.
        const hx = d.e, hy = ground + 0.32, hz = -d.n;
        const dx = f.pos.x - hx, dy = f.pos.y - hy, dz = f.pos.z - hz, len = Math.hypot(dx, dy, dz);
        if (len > 0.05) {
          m.cord.visible = true;
          m.cord.position.set((f.pos.x + hx) / 2, (f.pos.y + hy) / 2, (f.pos.z + hz) / 2);
          m.cord.scale.set(0.012, len, 0.012);
          // The cylinder stands along +y: turn +y onto the cord.
          const ux = dx / len, uy = dy / len, uz = dz / len;
          m.cord.quaternion.set(uz, 0, -ux, 1 + uy).normalize();
          if (1 + uy < 1e-6) m.cord.quaternion.set(1, 0, 0, 0);
        }
      }
    }
  }

  /** T-3815: a burning load's flames over its bed, where the bed is now (city-fire.js draws them). */
  function lightLoad(w) {
    if (!w.c.burning || w.out || !burning?.add) return;
    const flames = BURNING_LOAD.map((p, i) => ({ p, w: 1.15 + 0.25 * (i % 2), h: 2.2 + 0.4 * i, seed: 13.7 * (i + 1) + w.c.team.length }));
    const fn = () => {
      if (!w.pose || !Number.isFinite(w.pose.height) || w.hidden || humans?.shown === false || clock < (Number.isFinite(w.c.burning) ? w.c.burning : 0)) return null;
      const at = (p) => { const s = seatAt(w.pose, p); return { x: s.e, y: s.y, z: -s.n }; };
      return { flames: flames.map((f) => ({ ...at(f.p), w: f.w, h: f.h, heat: 0.95, seed: f.seed })),
        top: at([0, LOAD_SEAT[1] + 3.0, 0.1]), foot: at([0, 0.05, 0]) };
    };
    try { w.out = burning.add(fn) ?? null; } catch { w.out = null; }
  }

  /** T-3814: a team's load on its bed, where the bed is now. */
  function loadFrame(w) {
    lightLoad(w);
    const g = w.load;
    if (!g) return;
    // T-3817: from its `unload` second the load is gone off the bed (the prisoners "emptied it").
    const emptied = Number.isFinite(w.c.unload) && clock >= w.c.unload;
    g.visible = !!w.pose && Number.isFinite(w.pose.height) && !w.hidden && !emptied && humans?.shown !== false;
    if (!g.visible) return;
    const at = seatAt(w.pose, LOAD_SEAT);
    g.position.set(at.e, at.y, -at.n);
    g.rotation.set(0, Math.PI - (w.pose.heading * Math.PI) / 180, 0);
  }

  /** T-3830: whether team `w` is a fire engine at work now (from its `working` second). */
  // T-3830: `working` is the second the engine's steam is up (to `done`), or its spells of work,
  // [[from, to], ...] (No. 5 broke down and went again until its coal was out; a spell's `to` may be null).
  function working(w) {
    if (!w.dress) return false;
    const W = w.c.working;
    if (Array.isArray(W)) return W.some((s) => Array.isArray(s) && Number.isFinite(s[0]) && clock >= s[0] && (!Number.isFinite(s[1]) || clock < s[1]));
    return Number.isFinite(W) && clock >= W && (!Number.isFinite(w.c.done) || clock < w.c.done);
  }

  /** T-3830: where castmate `m` holds a pipe or a line: the right fist, the left and the way along it (world). */
  function heldLine(m) {
    const a = m.actor, spec = m.hands ? HANDS[m.hands] : null;
    if (!spec || !a.spotPoint || a.indoors || a.root?.visible === false) return null;
    const r = a.spotPoint(...spec.r), l = a.spotPoint(...spec.l);
    const dir = l.clone().sub(r).normalize();
    return { r, l, dir };
  }

  /** T-3830: the lines of hose and the streams, the pipes in the pipemen's hands, and the suctions. */
  function hoseFrame(step, shown) {
    const find = (id) => cast.find((x) => x.c.extra === id || x.c.person === id) ?? null;
    const ground = (e, n) => groundAt(e, n);
    for (const L of lines) {
      const { h } = L;
      // Made once the engines' kit is up (it is loaded with the first stage that has an engine).
      L.hose ??= engines.hose?.({ path: h.path, groundAt: ground }) ?? null;
      if (!L.stream && ptOf(h.aim)) L.stream = engines.stream?.() ?? null;
      const w = wagons.find((x) => x.c.team === h.team);
      const from = w?.dress && !w.hidden ? w.dress.at(w.dress.body.outlet?.[h.side === 'r' ? 'r' : 'l']) : null;
      const pm = typeof h.pipe === 'string' ? find(h.pipe) : null;
      const held = pm && pm.hands === 'pipe' ? heldLine(pm) : null;
      const on = shown && !!from && (!Number.isFinite(h.from) || clock >= h.from);
      // The pipe in the pipeman's hands, its butt a hand's breadth behind his right fist.
      if (held && on) {
        L.pipe ??= engines.pipe?.() ?? null;
        const butt = held.r.clone().addScaledVector(held.dir, -0.14);
        if (L.pipe) {
          L.pipe.visible = true;
          L.pipe.position.copy(butt);
          L.pipe.lookAt(butt.clone().add(held.dir));
          // (lookAt points an Object3D's +z at the target.)
        }
        L.tip = butt.clone().addScaledVector(held.dir, engines.PIPE_M ?? 1.05); L.dir = held.dir; L.butt = butt;
        // Laid out as he goes: the line is down as far along its way as he has come.
        L.laid = Math.max(L.laid, L.hose?.project?.(pm.actor.e, pm.actor.n) ?? 0);
      } else { if (L.pipe) L.pipe.visible = false; L.tip = null; L.butt = null; }
      const via = [];
      for (const id of Array.isArray(h.holders) ? h.holders : []) {
        const hm = find(id), q = hm && hm.hands === 'line' ? heldLine(hm) : null;
        if (q) via.push(q.r, q.l);
      }
      L.hose?.frame({ from, to: L.butt, via, laid: h.laid === 'all' ? Infinity : L.laid, shown: on });
      const aim = ptOf(h.aim);
      const ay = aim ? (Number.isFinite(h.aim.y) ? groundAt(aim.e, aim.n) + h.aim.y : groundAt(aim.e, aim.n) + 4) : 0;
      L.stream?.frame(step, { tip: L.tip, dir: L.dir, aim: aim ? { x: aim.e, y: ay, z: -aim.n } : null,
        running: on && !!L.tip && working(w) && (!Number.isFinite(h.stream) || clock >= h.stream), shown: on });
    }
    for (const S of suctions) {
      const { x } = S;
      S.hose ??= engines.hose?.({ path: [], radius: SUCTION_R, groundAt: ground }) ?? null;
      const w = wagons.find((y) => y.c.team === x.team);
      const from = w?.dress && !w.hidden ? w.dress.at(w.dress.body.inlet?.[x.side === 'r' ? 'r' : 'l']) : null;
      const to = ptOf(x.to);
      const y = to ? (Number.isFinite(x.to.y) ? x.to.y : groundAt(to.e, to.n) + 0.5) : 0;
      S.hose?.frame({ from, to: to ? { x: to.e, y, z: -to.n } : null, shown: shown && !!from && (!Number.isFinite(x.from) || clock >= x.from) });
    }
  }

  const api = {
    pick(raycaster) {
      if (!raycaster || humans?.shown === false) return null;
      const proxies = cast.filter((m) => m.actor.root.visible && m.actor.body && !m.actor.indoors && m.actor.proxy).map((m) => m.actor.proxy);
      if (!proxies.length) return null;
      parent?.updateMatrixWorld?.(true);
      const hit = raycaster.intersectObjects(proxies, false)[0];
      const m = hit && cast.find((x) => x.actor.proxy === hit.object);
      if (!m) return null;
      return { actor: m.actor, personId: m.c.person ?? null, person: m.actor.person ?? null,
        name: m.c.person ? (m.actor.person?.name ?? null) : (m.c.name ?? 'An unnamed figure'), about: m.c.person ? null : (m.c.about ?? null),
        distance: hit.distance, point: hit.point };
    },
    meet(hit, visitor = null) {
      const m = cast.find((x) => x.actor === hit?.actor);
      if (!m) return false;
      const a = m.actor;
      const free = (a.posture?.kind ?? 'stand') === 'stand' && !a.path && !m.ride && !m.mount?.handle?.seated && (!m.arm || m.arm === 'none') && !a.actions?.talking && !m.c?.task;
      if (!free) return false;
      if (visitor && Number.isFinite(visitor.e)) a.turnTo?.(bearing(visitor.e - a.e, visitor.n - a.n));
      a.actions?.greet?.();
      return true;
    },
    get ids() { return stageIds(stop); },
    get playing() { return playing; },
    /** T-3753: how many of the cast are still being drawn (asked for, no figure yet): the stop's
     *  scene is loading while any are, and the key that brought the visitor spins. */
    get loading() { let n = 0; for (const m of cast) if (!m.actor.disposed && !m.actor.body && (m.actor.pending || m.actor.inRange)) n++; return n; },
    get clock() { return clock; },
    /** The owner, 2026-11-16: how long the stage plays, to its last beat (the stop's meter). */
    get length() { let end = 0; for (const m of cast) for (const b of m.beats ?? []) if (Number.isFinite(b.t) && b.t > end) end = b.t; return end; },
    get cast() { return cast.map((m) => m.actor); },
    /** T-3553 (the owner, 2026-12-04: the card should say what he is shown in): whose dress a
     *  person of this stop stands in, when it is not his own (`dress_of`), else null. */
    dressOf(personId) {
      const m = personId ? cast.find((x) => x.c.person === personId && x.c.dress && x.c.dress_of) : null;
      return m ? m.c.dress_of : null;
    },
    /** T-3614: the castmates the name cards name: a person by their own name, an extra by the cast's. */
    get named() {
      // An extra stands in no record of their own: reconstructed.
      return cast.map((m) => ({ key: m.actor.id, actor: m.actor, personId: m.c.person ?? null, staged: true,
        name: m.c.person ? (m.actor.person?.name ?? null) : (m.c.name ?? null),
        grade: m.c.person ? (m.actor.person?.grade ?? null) : 'reconstructed' }));
    },
    sync(next, { arrived = false } = {}) {
      // (T-3816: a free-roam street's stage may be its traffic alone, teams and no cast.)
      const key = next?.stage?.cast?.length || next?.stage?.teams?.length ? String(next.id ?? '') : null;
      if (!key) { if (stop) teardown(); stopKey = null; return api; }
      if (key !== stopKey || !stop) { stopKey = key; build(next); }
      if (arrived && !playing) { playing = true; clock = 0; }
      return api;
    },
    replay() {
      if (!stop) return false;
      const again = stop;
      build(again, true);
      playing = true; clock = 0;
      return true;
    },
    release() { teardown(); stopKey = null; },
    /**
     * T-3553 (the owner, 2026-11-29: people at the fire's edge "materialize and fade in and out in
     * front of me"): let the stage go as its people go: nobody is shown or placed again, those out
     * walk on to where they are hidden, and the stage is gone once everyone is in or out of the
     * visitor's sight (or after DRAIN_MAX_S). Its teams go back to the town at once.
     */
    drain() {
      if (!stop || !cast.length) { teardown(); stopKey = null; return api; }
      if (draining) return api;
      draining = { t: 0 };
      letTeamsGo();
      for (const l of lines) { try { l.hose?.dispose(); l.stream?.dispose(); l.pipe?.removeFromParent(); } catch { /* gone already */ } }
      for (const x of suctions) { try { x.hose?.dispose(); } catch { /* gone already */ } }
      lines = []; suctions = [];
      for (const m of cast) m.actor.handsOn = null;
      wagons = [];
      return api;
    },
    /** T-3553: whether the stage is let go (draining) or gone. */
    get draining() { return !!draining; },
    get active() { return !!stop; },
    /** The visitor puts their torch to the nearest building of the stop's fire within reach of
     *  `at` (world): { lit, name } or { none }; null where the stop has no fire for them. */
    kindle(at) {
      if (!burn?.active || !stop?.stage?.fire?.visitor || !playing || !at) return null;
      return burn.kindle(at);
    },
    get fire() { return burn?.active ? burn : null; },
    update(dt) {
      if (!cast.length && !wagons.length && !burn?.active) return;
      const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
      const shown = humans?.shown !== false;
      if (playing) {
        clock += step;
        // T-4175 (P6): a stage that loops (`loop_s`: the ball game's innings) begins again at
        // `loop_from` (0: its beginning) when it reaches its end, where every castmate stands as
        // they stood then and holds what they held: the beats before it (the players coming out
        // to their benches) are played once.
        const loop = Number(stop?.stage?.loop_s);
        if (Number.isFinite(loop) && loop > 1 && clock >= loop && !draining) {
          const from = Math.max(0, Math.min(loop - 1, Number(stop.stage.loop_from) || 0));
          clock = from + (clock - loop);
          for (const m of cast) { m.next = 0; while (m.next < m.beats.length && m.beats[m.next].t < from) m.next++; }
          api.laps = (api.laps ?? 0) + 1;
        }
        for (const m of cast) {
          while (m.next < m.beats.length && m.beats[m.next].t <= clock) {
            const b = m.beats[m.next++];
            // T-3553: a stage let go shows nobody again; those out finish what they are doing.
            if (draining && (b.show || b.place)) continue;
            // T-3560: on a horse, a beat that faces someone turns the horse; a walk ends it.
            if (m.mount) { if (Array.isArray(b.walk)) m.mount.face = null; else if (b.face != null) m.mount.face = faceOf(m, b) ?? m.mount.face; else if (Number.isFinite(b.heading)) m.mount.face = b.heading; }
            play(m, b);
          }
          if (m.pendingIgnite && clock >= m.pendingIgnite.at) { burn?.ignite(m.pendingIgnite.id, torchPoint(m)); m.pendingIgnite = null; }
        }
      }
      driveTeams(step);
      for (const w of wagons) { loadFrame(w); w.dress?.frame(step, { working: working(w), shown: shown && !w.hidden }); }
      // T-3917: the powder goes off at its second (city-fire.js blastNow), and its kegs go with it.
      for (const b of blasts) if (!b.done && clock >= b.t) { b.done = true; try { burning?.blast?.(b.building); } catch { /* no fire drawn */ } }
      // The doors: held open for whoever is coming out or going in, let go behind them.
      for (const m of cast) {
        if (m.emerging) {
          const x = m.emerging;
          // T-4321: the door is opened for them once they are drawn behind it, not before.
          if (x.heldAt === null && (m.actor.body || !shown || clock - x.since >= EMERGE_BODY_S)) { x.heldAt = clock; x.p.hold?.(doorKey(m)); }
          if (x.heldAt !== null && (x.p.isOpen?.() || clock - x.heldAt >= EMERGE_WAIT_S)) emerge(m);
        }
        if (!m.door) continue;
        const a = m.actor, near = Math.hypot(a.e - m.door.leaf.e, a.n - m.door.leaf.n) < DOOR_HOLD_M;
        if (a.indoors ? clock >= m.door.until : !a.path) { leaveDoor(m); continue; }
        if (a.indoors ? clock < m.door.until : near) m.door.p.hold?.(doorKey(m));
        else m.door.p.release?.(doorKey(m));
      }
      for (const m of cast) {
        if (m.boat) boatFrame(m);
        if (m.borne) carryFrame(m, step);
      }
      const at = eye();
      for (const m of cast) {
        if (m.ride) seatRider(m);
        const up = m.mount ? mountFrame(m, step, shown, at) : false;
        if (!shown) { m.actor.root.visible = false; if (m.weapon) m.weapon.visible = false; if (m.goods) m.goods.visible = false; if (m.cord) m.cord.visible = false; continue; }
        if (up) { m.actor.root.visible = !m.actor.indoors; continue; }
        upFrame(m);
        if (at) m.actor.update(step, at, step);
        // T-4321: waiting behind a door, built but not drawn (nor picked) till it opens.
        if (m.behind) m.actor.root.visible = false;
        // T-4323: the ground under one on their feet (figure-contact.js); a rider's or a boat's seat is not it.
        else if (!m.ride && !m.boat && !m.borne) humans?.ground?.(m.actor);
        wieldFrame(m);
        goodsFrame(m);
        if (m.pendingWounds && m.actor.body && m.actor.root.visible) { const due = m.pendingWounds; m.pendingWounds = null; for (const k of due) wound(m, k); }
      }
      for (const g of stills) if (!wagons.some((w) => w.load === g)) g.visible = shown && !timed.some((p) => p.g === g && clock >= p.until);
      if (lines.length || suctions.length) hoseFrame(step, shown);
      // T-3553: let go, and everyone in or out of sight (or the wait run out): gone.
      if (draining) {
        draining.t += step;
        const cam = view();
        if (draining.t > DRAIN_MAX_S || cast.every((m) => outOfSight(m, at, cam))) { teardown(); stopKey = null; return; }
      }
      gunPlay?.update(clock);
      fx?.update(step);
      if (gore) { gore.visible = shown; gore.update(step); }
      if (burn?.active) { burn.holdTorch(!!stop?.stage?.fire?.visitor && playing); burn.update(playing ? step : 0, view()); }
    },
    snapshot() {
      return { stop: stopKey, playing, clock: +clock.toFixed(2), cast: cast.map((m) => ({ person: m.c.person ?? null, extra: m.c.extra ?? null,
        e: +m.actor.e.toFixed(2), n: +m.actor.n.toFixed(2), heading: +m.actor.heading.toFixed(1), posture: m.actor.posture?.kind ?? 'stand',
        hidden: !!m.actor.indoors || !!m.behind, drawn: !!m.actor.root.visible, lod: m.actor.lod, ...(m.ride ? { ride: m.ride.team } : {}),
        ...(Number.isFinite(m.c.wade) ? { wade: m.c.wade } : {}),
        ...(Number.isFinite(m.c.up) ? { up: m.c.up, standY: Number.isFinite(m.actor.standY) ? +m.actor.standY.toFixed(2) : null } : {}),
        ...(m.mount ? { mount: m.mount.handle ? (m.mount.handle.seated ? 'up' : 'down') : m.mount.failed ? 'failed' : 'coming' } : {}),
        ...(m.arm && m.arm !== 'none' ? { arm: m.arm, armed: !!m.weapon?.visible, act: m.actor.actions?.fight?.act ?? null } : {}),
        ...(m.load ? { carry: m.load.kind, carried: !!m.goods?.visible, held: m.actor.actions?.carrying ?? null } : {}),
        ...(m.hands ? { hands: m.hands } : {}) })),
        props: stills.length,
        ...(timed.length ? { gone: timed.filter((p) => clock >= p.until).length } : {}),
        ...(lit.length ? { alight: lit.length } : {}),
        ...(blasts.length ? { blasts: blasts.map((b) => ({ building: b.building, t: b.t, done: b.done })) } : {}),
        ...(gunPlay ? { guns: gunPlay.state(clock) } : {}),
        smoke: fx?.count ?? 0,
        doors: cast.filter((m) => m.door || m.emerging).map((m) => ({ door: (m.door ?? m.emerging).p.id, swing: +((m.door ?? m.emerging).p.swing ?? 0).toFixed(2),
          who: m.c.person ?? m.c.extra, out: !!m.emerging })),
        ...(gore ? { blood: gore.counts } : {}),
        ...(burn?.active ? { fire: burn.snapshot() } : {}),
        teams: wagons.map((w) => ({ team: w.c.team, ...(w.c.mover ? { mover: w.c.mover } : {}), taken: !!w.actor, e: w.pose ? +w.pose.e.toFixed(2) : null,
          n: w.pose ? +w.pose.n.toFixed(2) : null, heading: w.pose ? +w.pose.heading.toFixed(1) : null, hidden: !!w.hidden, ...(Number.isFinite(w.c.loose) ? { loose: clock >= w.c.loose } : {}), ...(w.c.load ? { load: w.c.load, loaded: !!w.load?.visible } : {}), ...(w.c.burning ? { burning: !!w.out } : {}),
          ...(w.c.body ? { body: w.c.body, dressed: !!w.dress, working: working(w) } : {}) })),
        ...(lines.length ? { hoses: lines.map((l) => ({ team: l.h.team, pipe: l.h.pipe ?? null, laid: +l.laid.toFixed(1), of: +(l.hose?.total ?? 0).toFixed(1), held: !!l.tip, stream: !!l.stream,
          tip: l.tip ? [+l.tip.x.toFixed(2), +l.tip.y.toFixed(2), +l.tip.z.toFixed(2)] : null })) } : {}),
        ...(suctions.length ? { suction: suctions.map((x) => ({ team: x.x.team, to: x.x.to })) } : {}) };
    },
  };
  return api;
}
