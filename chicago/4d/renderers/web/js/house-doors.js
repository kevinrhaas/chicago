/**
 * house-doors.js — a house's front door hung to swing, and the way up its steps (T-3442).
 *
 * The owner, 2026-11-07: *"maybe interacting at the front door of buildings would allow you
 * to ask for someone to come to the door and then they can come to the door and open it and
 * interact with you ... you will need to be able to handle steps and allowing people to
 * interact and walk up the steps to the door"*. This is the foundation that asks for: one
 * door that opens on its hinges, a visitor who can climb to it, and a path a drawn person
 * can walk from the sidewalk up the steps to just inside it. Calling at the door and the
 * person who answers it are later work, and drive what this module hands them.
 *
 * WHICH DOOR. Glessner House's front door, on Prairie Avenue. Richardson's office titled
 * the leaf's sheet "Main Entrance Door" (No. 95, `artic_glessner_sheet_95_main_entrance_door`)
 * and drew 1800 in its grille; the record carries it as `openings_prairie` → "front door".
 * The great arch on 18th Street is a recessed porch to a stair and a side door
 * (`v4_detail.north_entry_alcove`); it is not this door.
 *
 * WHAT IS THE RECORD'S, read here exactly as the generator builds it (masonry_house_params.py
 * frame, masonry_house_v4_front_door.py leaf, masonry_house_v4_entry.py threshold):
 *   - the doorway, S 30.4-35.4 by 7.50 ft over the door datum (`openings_prairie`), its sill
 *     0.74 ft over the walk (`frame_ft`);
 *   - the leaf, inset 0.025 m in the opening and standing 0.246-0.305 m behind the wall face;
 *   - the threshold, 0.6 ft proud of the face to 0.95 ft inside it, 9.1 ft wide
 *     (`v4_detail.prairie_entry`), at the sill;
 *   - the approach paving between the lawns, S 28.1-37.7 out to the walk join
 *     (`prairie_frontage`), at its 0.21 ft over north grade.
 *
 * WHAT IS OURS, docs/LIBERTIES.md L-glessner-front-door-swing-3442: that the leaf is hung on
 * its north (right-hand) jamb — inferred, because sheet 95 puts the latch plate and drop ring
 * at its left end and a latch is on the free edge; that it swings inward, through 90 degrees,
 * in 1.6 s; and the dark vestibule behind it, 1.9 m deep, which nothing records (HABS draws
 * the hall, not its finish) and which is there so the opening reads as a room, never as
 * daylight through the house.
 *
 * HOW IT IS DRAWN. The baked leaf is the photo-matched one, so it is not redrawn: the
 * buildings layer lifts its triangles (oak, iron, the grille's pane) out of the structure's
 * batch as it loads (`takeDoorLeaf`, buildings.js) and this layer hangs them on a pivot at
 * the hinge. Shut, the door is the triangles it always was; open, they have turned.
 *
 * HOW IT IS WALKED (walker.js § doorways). Three things:
 *   - the steps are DECKS — the approach paving and the threshold, each at the height it is
 *     drawn — so the walker's own step rule climbs them (and its step ease smooths them);
 *   - the footprint gets a DOORWAY: inside a small zone round the door, the walker reads an
 *     outline with the doorway's reveal cut into the façade (to the leaf while it is shut,
 *     on into the vestibule while it is open), so a visitor can stand on the threshold at
 *     the leaf, and through it once it is open;
 *   - Interact (interact.js) offers the door within DOOR_REACH_M on foot: Open door, Close
 *     door. Close is refused while someone stands where the leaf would swing.
 *
 * THE API LATER WORK CALLS (main.js exposes it as `api.houseDoors`):
 *   houseDoors.open(id) / close(id)     start the swing (through interact.js); { ok, why }
 *   houseDoors.get(id)                  the door thing: state 'closed' | 'open', running
 *   houseDoors.path(id, { from, inside, groundAt })
 *                                       [{ e, n, y }] local ENU metres and world height,
 *                                       from the sidewalk up every tread to `inside` metres
 *                                       past the leaf, a rise eased over each riser; reverse
 *                                       it to come out. `path.outward` is the bearing that
 *                                       faces the street.
 *   actor.walkPath(points, { endHeading, onArrive })   humans.js: a person walks it.
 */
import * as THREE from 'three';
import { footprintToWorld } from './walker.js';
import { createHouseBarriers } from './house-barriers.js';

/** The doors a visitor works, per structure. Only these. */
export const HOUSE_DOORS = Object.freeze({
  glessner_house: { front: 'Front door' },
});

/** How far the leaf swings from shut, and how long it takes. Ours (the header). */
export const DOOR_OPEN_DEG = 90;
export const DOOR_SWING_S = 1.6;
/** Within this far of the door, on foot, the Interact key offers it. */
export const DOOR_REACH_M = 3.5;
/** The dark vestibule behind the leaf: how deep, and how far its ceiling clears the head. */
export const VESTIBULE_DEPTH_M = 1.9;
const VESTIBULE_HEADROOM_M = 0.5;
/** The doorway zone reaches this far round the door, so the walker's notched outline and
 *  the plain one agree everywhere a capsule can touch either (> WALK.radius). */
const ZONE_MARGIN_M = 0.8;
/** Over a riser a path's height rises across this run each side of it, so a figure's feet
 *  step up the tread rather than gliding up a ramp from the last one. */
const RISER_EASE_M = 0.12;
/** Where the path starts: this far out on the public walk past the approach's join (the
 *  middle of Prairie Avenue's six-foot walk, T-1728). */
const SIDEWALK_IN_M = 0.91;

const FT = 0.3048;
// masonry_house_v4_front_door.py: the leaf's back and its border's face, metres behind the
// wall plane, and its inset in the opening (Door.__init__: a + .025, z0 + .02).
const LEAF_BACK_M = 0.305;
const LEAF_FRONT_M = 0.246;
const LEAF_INSET_M = 0.025;
const LEAF_FOOT_M = 0.02;
/** The materials a door leaf is drawn in. The grille's pane is glass; its dark backing,
 *  0.6 m behind the leaf, is dropped (the vestibule is what lies behind the grille now). */
const LEAF_MATERIALS = new Set(['oak', 'iron', 'glass', 'glass_dark']);

/** One of the record's attributes, its value where it is graded ({ value, confidence }). */
function val(sidecar, name, dflt = null) {
  const attrs = sidecar?.attributes ?? {};
  const graded = attrs[name];
  const v = graded && typeof graded === 'object' && !Array.isArray(graded) && 'value' in graded ? graded['value'] : graded;
  return v === undefined || v === null ? dflt : v;
}

/**
 * Glessner's front door in the structure's own frame (metres; plan [u, v], +u east and +v
 * north; heights y over the structure's base, which is the walk), read from its record as
 * masonry_house_params.py frames it. Null when the record does not carry what it needs.
 */
export function glessnerFrontPlan(sidecar) {
  const frame = val(sidecar, 'frame_ft');
  const frontage = val(sidecar, 'prairie_frontage');
  const entry = val(sidecar, 'v4_detail', {})?.['prairie_entry'];
  const items = val(sidecar, 'openings_prairie', {})?.['items'] ?? [];
  const door = items.find((o) => o?.['style'] === 'prairie_front_door');
  if (!frame || !frontage || !entry || !door) return null;
  const L = Number(frame['length_ft']), D = Number(frame['depth_ft']);
  const datums = { door: Number(frame['door_datum_above_grade_ft'] ?? 0),
    ng: Number(val(sidecar, 'grade_datum', {})?.['north_grade_above_grade_ft'] ?? 0) };
  const x = (w) => (L - Number(w)) * FT;            // _Frame.x
  const y = (s) => (D - Number(s)) * FT;            // _Frame.y
  const z = (spec) => (Array.isArray(spec) ? (Number(spec[0]) + datums[spec[1]]) : (Number(spec) + datums.ng)) * FT;
  const face = x(0);                                 // the Prairie face, W 0
  const jambs = door['at'].map(y).sort((a, b) => a - b);
  const [sill, head] = door['z'].map((h) => z([h, 'door']));
  const mid = (jambs[0] + jambs[1]) / 2;
  const recess = Number(entry['recess_base_width_ft']) * FT;
  const tFront = x(entry['threshold_front_W']) - face, tBack = x(entry['threshold_back_W']) - face;
  const entryS = frontage['entry_S'].map(y).sort((a, b) => a - b);
  const join = x(frontage['walk_join_W']) - face;
  return {
    id: 'glessner_house:front',
    structureId: sidecar.id,
    name: HOUSE_DOORS.glessner_house.front,
    // The face's plane and its frame: d outward from the wall, s along it to the right of
    // someone standing outside looking at the door (north, on this east face).
    origin: [face, 0], outward: [1, 0], along: [0, 1],
    jambs, sill, head,
    leaf: { front: -LEAF_FRONT_M, back: -LEAF_BACK_M, s: [jambs[0] + LEAF_INSET_M, jambs[1] - LEAF_INSET_M],
      foot: sill + LEAF_FOOT_M, top: head - LEAF_FOOT_M },
    // Sheet 95's latch is at the leaf's left end, so it hangs on its right (north) jamb.
    hinge: 'right',
    revealBack: tBack,
    treads: [
      { id: 'approach', d: [tFront, join], s: entryS, y: z(frontage['walk_z']) },
      { id: 'threshold', d: [tBack, tFront], s: [mid - recess / 2, mid + recess / 2], y: sill },
    ],
    sidewalk: join + SIDEWALK_IN_M,
    grades: { leaf: 'attested', hinge: 'inferred', swing: 'reconstructed', vestibule: 'reconstructed', treads: 'reconstructed' },
  };
}

// ---------------------------------------------------------------- passages (T-3524)
//
// The owner, 2026-11-08: *"when people enter the glessner house from the rear they just kind
// of disappear at the staircase i think the door should work and the stairs and they should
// come up and down the stairs"*. Two more of Glessner's doors are hung, for the household
// rather than the visitor: the court's service entrance at the head of the north court
// service stair, and the servants' side door up the stair inside the Eighteenth Street
// alcove. A PASSAGE is a door a drawn person opens: its baked leaf lifted and hung as the
// front door's is, a dark vestibule behind it, and the way up its steps — every tread the
// generator lays, at its own height — from the ground outside to just inside the leaf.
// human-days.js walks people along it (`passage(id).way()`), holding the door open while
// they pass (`hold`/`release`); this layer swings it (`update`). Visitors can work the
// same leaf from Nearby. Ask for and Knock remain the household's own actions.
//
// WHAT IS THE RECORD'S, read as masonry_house_params.py frames it and the generator builds it:
//   - the court door, `openings_court_north` "service entrance into the courtyard", W 100-104
//     at S 26.83, 6.0-14.5 ft over north grade; its leaf is the generic door of
//     masonry_house_v4_detail.py `opening` (a slab 0.24-0.29 m behind the face, stiles to
//     0.18 m, its iron latch to 0.15 m, the latch at the opening's east end);
//   - the stair to it, `v4_detail.north_court_service_stair` as masonry_house_v4_service.py
//     `build_stair` lays it: ten treads up the flight (W 108.2-112.1, S 41.1 to 32.2), each
//     a tenth of the landing's 6 ft, onto the landing (W 98.7-112.9, S 32.2-26.83);
//   - the side door, `v4_detail.north_entry_alcove` as `north_entry` lays it: three front
//     steps out over the walk up to the alcove's landing (1.5 ft), eight treads east up to the
//     threshold (6.0 ft), and the door on the alcove's east wall (W 93.5, S 1.8-5.2), its
//     latch at the north end.
// WHAT IS OURS, docs/LIBERTIES.md L-glessner-passages-3524: the hinge on the jamb away from
// each latch (inferred, as the front door's); the inward swing through PASSAGE_OPEN_DEG in
// PASSAGE_SWING_S; the vestibule behind; and the line walked up each stair (its middle).

/** How far a passage door swings, and how long it takes (ours, the header). */
export const PASSAGE_OPEN_DEG = 90;
export const PASSAGE_SWING_S = 1.2;
/**
 * T-4321 (People H36): a plain door's doorway (house-doors layer `doorway`): its dark drawn this far
 * proud of the leaf's middle (a drawn leaf is a few cm thick), this much in from each jamb, this
 * high; the place before the leaf where one going in waits for it, how far in they are when they
 * are indoors, and how far beyond the answering place the way starts. All ours (reconstructed).
 */
export const DOORWAY = Object.freeze({ proud_m: 0.06, inset_m: 0.03, head_m: 2.05, before_m: 0.4, in_m: 0.6, foot_m: 0.8,
  // A reconstructed entrance on a bare wall (bareEntrance): its dark this far proud of the
  // footprint's edge (the 1812 and 1835 walls measured there stand 0.0 to 0.067 m out of it, a log's
  // bulge the most), this wide where the row gives no width, and its head this far under the
  // record's wall_height_m where that is lower than head_m allows.
  bare_proud_m: 0.08, bare_width_m: 0.9, bare_head_under_m: 0.1,
  // Where the house's barrier cells (house-barriers.js: what its model builds there, 1904's) stand
  // over a bare entrance's front, its doorway is moved out of them, in steps of this much, at most
  // this far, until its dark stands this far clear of every cell across its width.
  bare_shift_step_m: 0.01, bare_shift_most_m: 1, bare_clear_m: 0.02 });
/**
 * T-4321 (H36): how far out along its outward bearing a bare entrance's front must move so its
 * dark (`proud` m out of the front, `half` m to each side) stands clear of `fence`'s cells
 * (createHouseBarriers): 0 where it already does, null where nothing within bare_shift_most_m does.
 */
export function bareShiftOut(fence, leaf, outwardDeg, half, proud) {
  if (!fence?.near) return 0;
  const rad = (outwardDeg * Math.PI) / 180, o = { e: Math.sin(rad), n: Math.cos(rad) }, side = { e: -o.n, n: o.e };
  const clear = (d) => {
    for (let s = -half; s <= half + 1e-9; s += 0.05) {
      if (fence.near(leaf.e + o.e * (d + proud) + side.e * s, leaf.n + o.n * (d + proud) + side.n * s, DOORWAY.bare_clear_m)) return false;
    }
    return true;
  };
  for (let k = 0; k * DOORWAY.bare_shift_step_m <= DOORWAY.bare_shift_most_m + 1e-9; k += 1) {
    const d = +(k * DOORWAY.bare_shift_step_m).toFixed(3);
    if (clear(d)) return d;
  }
  return null;
}
/** T-4321: whether a doors-file row is a plain door whose leaf its model draws (not hung as a
 *  passage, its width read off the leaf, and no reconstructed entrance on a bare wall). */
export function doorwayDrawn(row) {
  return !!row?.id && !row.passage && !row.reconstructed && Number.isFinite(row.width_m) && row.width_m > 0.4
    && Number.isFinite(row.leaf?.local_e) && Number.isFinite(row.leaf?.local_n) && Number.isFinite(row.step?.local_e)
    && Number.isFinite(row.step?.local_n) && Number.isFinite(row.outward_deg);
}
/**
 * T-4321 (H36): whether a doors-file row is a reconstructed entrance on a bare wall (the model draws
 * no leaf there: derive_doors_1812.py `edge_door`, derive_doors_scene.py `street_door`), not hung,
 * and not on a bridge, a palisade or a tower, which have no wall to open a doorway in.
 */
export function bareEntrance(row) {
  return !!row?.id && !!row.reconstructed && !row.passage && !row.plan && !/bridge|palisade|lighthouse/i.test(String(row.id))
    && Number.isFinite(row.leaf?.local_e) && Number.isFinite(row.leaf?.local_n) && Number.isFinite(row.step?.local_e)
    && Number.isFinite(row.step?.local_n) && Number.isFinite(row.outward_deg);
}
/** T-3553: how far proud of the wall's face a doorway's mouth stands (plan.mouth). */
const MOUTH_PROUD_M = 0.004;
/** A way starts this far out from the foot of the first step (derive_doors_scene.py STEP_M). */
const PASSAGE_STEP_M = 0.7;
/** The point a person stops at before the leaf, out from the wall face, and how far in they
 *  are when they are indoors. */
const PASSAGE_BEFORE_M = 0.45;
const PASSAGE_IN_M = 0.6;
// masonry_house_v4_detail.py `opening` for a plain door: the slab's back, the latch's face.
const PLAIN_LEAF_BACK_M = 0.29;
const PLAIN_LEAF_FRONT_M = 0.15;

/** The record's frame, as house-doors' front plan and masonry_house_params.py read it. */
function frameOf(sidecar) {
  const frame = val(sidecar, 'frame_ft');
  if (!frame) return null;
  const L = Number(frame['length_ft']), D = Number(frame['depth_ft']);
  const datums = { door: Number(frame['door_datum_above_grade_ft'] ?? 0),
    ng: Number(val(sidecar, 'grade_datum', {})?.['north_grade_above_grade_ft'] ?? 0) };
  return {
    x: (w) => (L - Number(w)) * FT,
    y: (s) => (D - Number(s)) * FT,
    z: (spec) => (Array.isArray(spec) ? (Number(spec[0]) + datums[spec[1] ?? 'ng']) : (Number(spec) + datums.ng)) * FT,
  };
}
const span2 = (a, b) => [Math.min(a, b), Math.max(a, b)];
const box2 = (u, v, y) => ({ u: span2(...u), v: span2(...v), y });

/** A plain-door leaf's numbers in a plan whose jambs are known (the header). */
function plainLeaf(plan, latchAtHighS) {
  plan.leaf = { front: -PLAIN_LEAF_FRONT_M, back: -PLAIN_LEAF_BACK_M, s: [plan.jambs[0] + 0.04, plan.jambs[1] - 0.04],
    foot: plan.sill + 0.02, top: plan.head - 0.04 };
  plan.hinge = latchAtHighS ? 'left' : 'right';
  plan.openDeg = PASSAGE_OPEN_DEG;
  plan.revealBack = plan.leaf.back - 0.01;
  // Only the leaf is lifted: nothing deeper than its back is in the box.
  plan.leafBoxBack = plan.leaf.back - 0.03;
  plan.leafMaterials = ['oak', 'iron'];
  return plan;
}

/**
 * The court's service entrance and the way up the north court service stair to it, in the
 * structure frame (as glessnerFrontPlan). Null when the record does not carry them.
 */
export function glessnerCourtPlan(sidecar) {
  const f = frameOf(sidecar);
  const stair = val(sidecar, 'v4_detail', {})?.['north_court_service_stair'];
  const court = val(sidecar, 'openings_court_north', {});
  const door = (court?.['items'] ?? []).find((o) => o?.['kind'] === 'door');
  if (!f || !stair || !door) return null;
  const face = f.y(court['at']);
  // d out of the wall into the court (south, -v); s along it, to the right of one outside
  // facing the door (east, +u).
  const plan = {
    id: 'glessner_house:service_stair', structureId: sidecar.id, name: 'Service entrance', passage: true,
    origin: [0, face], outward: [0, -1], along: [1, 0],
    jambs: span2(f.x(door['at'][0]), f.x(door['at'][1])),
    sill: f.z([door['z'][0], court['datum'] ?? 'ng']), head: f.z([door['z'][1], court['datum'] ?? 'ng']),
    grades: { leaf: 'attested', hinge: 'inferred', swing: 'reconstructed', vestibule: 'reconstructed', treads: 'attested' },
  };
  // The latch is at the opening's high-u end (east); s is u here.
  plainLeaf(plan, true);
  const landingZ = f.z(stair['landing_z']);
  const n = Number(stair['steps']);
  const fu = span2(...stair['flight_W'].map(f.x)), fv = span2(...stair['flight_S'].map(f.y));
  const lu = span2(...stair['landing_W'].map(f.x)), lv = span2(...stair['landing_S'].map(f.y));
  const run = (fv[1] - fv[0]) / n;
  const treads = [];
  // masonry_house_v4_service.py build_stair: tread i from the foot, its top a tenth higher.
  for (let i = 0; i < n; i += 1) treads.push({ id: `flight_${i + 1}`, ...box2(fu, [fv[0] + run * i, fv[0] + run * (i + 1)], landingZ * (i + 1) / n) });
  treads.push({ id: 'landing', ...box2(lu, lv, landingZ) });
  const mid = (plan.jambs[0] + plan.jambs[1]) / 2;
  const fuMid = (fu[0] + fu[1]) / 2;
  const onLanding = (lv[0] + lv[1]) / 2;
  plan.treads = treads;
  plan.route = [
    [fuMid, fv[0] - PASSAGE_STEP_M],         // in the court, before the first step
    [fuMid, onLanding],                       // up the flight onto the landing
    [mid, onLanding],                         // along the landing to the door
    [mid, face - PASSAGE_BEFORE_M],           // before the leaf
  ];
  return plan;
}

/**
 * The servants' side door off Eighteenth Street and the way up the alcove's steps and stair
 * to it, in the structure frame. Null when the record does not carry them.
 */
export function glessnerNorthEntryPlan(sidecar) {
  const f = frameOf(sidecar);
  const a = val(sidecar, 'v4_detail', {})?.['north_entry_alcove'];
  if (!f || !a) return null;
  const east = f.x(a['inner_east_W']);
  // d out of the east wall into the alcove (west, -u); s along it, to the right of one in
  // the alcove facing the door (south, -v).
  const doorV = span2(...a['door_S'].map(f.y));
  const plan = {
    id: 'glessner_house:north_entry', structureId: sidecar.id, name: 'North entry door', passage: true,
    origin: [east, 0], outward: [-1, 0], along: [0, -1],
    jambs: [-doorV[1], -doorV[0]],
    sill: f.z(a['threshold_z']), head: f.z(a['door_top']),
    grades: { leaf: 'attested', hinge: 'inferred', swing: 'reconstructed', vestibule: 'reconstructed', treads: 'attested' },
  };
  // The latch is at the opening's north end (high v), which is low s here.
  plainLeaf(plan, false);
  const landing = f.z(a['landing_z']), threshold = plan.sill;
  const ou = span2(...a['opening_W'].map(f.x));
  const yf = f.y(0), yb = f.y(a['back_S']);
  const cheek = span2(...a['cheek_W'].map(f.x));
  const nf = Number(a['front_steps']), frontRun = Number(a['front_run_ft']) * FT / nf;
  const ns = Number(a['stair_steps']);
  const su = span2(...a['stair_W'].map(f.x)), sv = span2(...a['stair_S'].map(f.y));
  const run = (su[1] - su[0]) / ns;
  const treads = [];
  // masonry_house_v4_detail.py north_entry: the front steps out over the walk, outermost
  // lowest, on the arch's west half; the alcove's floor at the landing; the stair rising east.
  const stepU = [ou[0] - 0.12, cheek[0] + 0.05];
  for (let i = 0; i < nf; i += 1) {
    treads.push({ id: `front_${i + 1}`, ...box2(stepU, [yf + frontRun * (nf - i - 1), yf + frontRun * (nf - i)], landing * (i + 1) / nf) });
  }
  treads.push({ id: 'landing', ...box2([ou[0], east], [yb, yf], landing) });
  for (let i = 0; i < ns; i += 1) {
    treads.push({ id: `stair_${i + 1}`, ...box2([su[0] + run * i, su[0] + run * (i + 1)], sv, landing + (threshold - landing) * (i + 1) / ns) });
  }
  const stepMid = (stepU[0] + stepU[1]) / 2;
  const mid = -(plan.jambs[0] + plan.jambs[1]) / 2;   // the door's middle, in v
  plan.treads = treads;
  plan.route = [
    [stepMid, yf + frontRun * nf + PASSAGE_STEP_M],   // on the walk, before the front steps
    [stepMid, mid],                                    // up them into the alcove, to the stair's line
    [east - Math.min(PASSAGE_BEFORE_M, run / 2), mid], // up the stair onto its top tread, before the leaf
  ];
  return plan;
}

// ---------------------------------------------------------------- the coach house (T-3557)
//
// Glessner's coach-house doors on Eighteenth Street, the two diagonal-boarded leaves the owner
// ruled from his photographs 10-11 (T-3564), with the man door in the viewer's left leaf. This
// layer only reads them and lets the buildings layer lift their baked triangles (takeDoorLeaf);
// coach-house.js hangs and swings them. WHAT IS THE RECORD'S, read as masonry_house_params.py
// frames it and masonry_house_v4_north.py `boarded_leaves` builds it:
//   - the doorway, `openings_stable_doors` W 134.9-147.0 on the north face, 0-12.6 ft over north
//     grade; the casing `casing_m` inside it; the leaves from the casing to the middle, 0.012 m
//     over the sill to the casing's head, their stiles 0.245-0.30 m behind the face and their
//     iron latch to 0.205 m;
//   - the man door, `carriage_leaves.man_door`: `width_share` of the east leaf (u runs to the
//     viewer's left on this face, so the viewer's left leaf is the high-u, east one) from its
//     jamb edge, up to `head_m` over the sill, its latch on its free (west) edge.
// WHAT IS OURS (docs/LIBERTIES.md L-glessner-coach-house-3557): each leaf hung on its own jamb
// and swinging inward, the man door hung on the jamb side of its leaf — read off the photographs
// (inferred) — and how far and how fast they swing (reconstructed).
export const COACH_LEAF_BACK_M = 0.30;
export const COACH_LEAF_FRONT_M = 0.205;
export const COACH_OPEN_DEG = 90;
const COACH_LEAF_FOOT_M = 0.012;

/**
 * The coach-house doors in the structure frame (as glessnerFrontPlan; d out of the north face,
 * s along it to the right of someone outside facing the doors, i.e. west, s = -u). A PAIR: the
 * east leaf (k 0) hangs on the east jamb, the west leaf (k 1) on the west. Null when the record
 * does not carry them.
 */
export function glessnerCoachPlan(sidecar) {
  const f = frameOf(sidecar);
  const leaves = val(sidecar, 'v4_detail', {})?.['north_stable_fabric']?.['carriage_leaves'];
  const block = val(sidecar, 'openings_stable_doors', {});
  const door = (block?.['items'] ?? []).find((o) => o?.['style'] === 'stable_carriage_doors');
  if (!f || !leaves || !door || (block['face'] ?? 'north') !== 'north') return null;
  const face = f.y(block['at'] ?? 0);
  const [u0, u1] = span2(f.x(door['at'][0]), f.x(door['at'][1]));
  const datum = block['datum'] ?? 'ng';
  const sill = f.z([door['z'][0], datum]), head = f.z([door['z'][1], datum]);
  const cas = Number(leaves['casing_m']);
  const la = u0 + cas, lc = u1 - cas, centre = (la + lc) / 2;
  const man = leaves['man_door'];
  // boarded_leaves: on this face the man door runs from the east leaf's jamb edge (lc) in by
  // width_share of the leaf, up to head_m over the sill.
  const manIn = man ? lc - (lc - centre) * Number(man['width_share']) : null;
  return {
    id: 'glessner_house:coach', structureId: sidecar.id, name: 'Coach-house doors', coach: true, pair: true,
    origin: [0, face], outward: [0, 1], along: [-1, 0],
    jambs: [-u1, -u0], sill, head, casing: cas,
    leaf: { front: -COACH_LEAF_FRONT_M, back: -COACH_LEAF_BACK_M, s: [-lc, -la],
      foot: sill + COACH_LEAF_FOOT_M, top: head - cas },
    hinge: 'left', openDeg: COACH_OPEN_DEG,
    revealBack: -COACH_LEAF_BACK_M - 0.01,
    leafBoxBack: -COACH_LEAF_BACK_M - 0.03,
    leafMaterials: ['painted_wood', 'glass_dark', 'iron'],
    man: man ? { s: [-lc, -manIn], foot: sill + COACH_LEAF_FOOT_M, head: sill + Number(man['head_m']), hinge: 'left',
      latch: -(manIn + 0.11) } : null,
    grades: { leaf: 'reconstructed', hinge: 'inferred', swing: 'inferred', angle: 'reconstructed', room: 'reconstructed' },
  };
}

/** T-3554: passages a doors file carries (derive_doors_scene.py), by structure id. */
const registered = new Map();

/**
 * T-3554 (owner, 2026-11-12: *"make sure they are openable and closeable for a person to enter
 * and make sure that people can walk up the stairs instead of vanishing into the staircase"*).
 * The passages a scene's doors file (data/humans/doors_<scene>.json) carries as plans: a 1904
 * house's built front leaf, hung to swing, with the way up its stoop read off the model
 * (derive_doors_scene.py stoop_way). Called before the buildings load, so their leaves are
 * lifted out of the batches. Replaces what an earlier call registered; returns how many.
 */
export function registerDoorPlans(doorsFile) {
  registered.clear();
  let n = 0;
  for (const row of doorsFile?.structures ?? []) {
    const plans = (row.doors ?? []).filter((d) => d?.passage && d.plan?.way?.length >= 2 && d.plan.leaf)
      .map((d) => ({ treads: [], ...d.plan, id: d.id, structureId: row.structure, passage: true }));
    if (plans.length) registered.set(row.structure, plans);
    n += plans.length;
  }
  return n;
}

/**
 * T-4583: a hung door (the Glessner House's Prairie Avenue door: its photo-matched leaf, swung by
 * Interact) as interior-entry.js binds a passage: the rooms behind it open when it does. Its
 * leaf stands at the thing's `at`, 0.4 m before the face. One adapter a door, so a binding keeps it.
 */
const asPassage = new WeakMap();
export function doorAsPassage(thing) {
  if (!thing?.id || !Array.isArray(thing.at)) return null;
  let p = asPassage.get(thing);
  if (!p) {
    p = { id: thing.id, structureId: thing.structureId, name: thing.name, hung: true,
      get swing() { return thing.swing ?? 0; },
      isOpen: () => thing.state === 'open' && !thing.running,
      way: () => Object.assign([], { leaf: { e: thing.at[0], n: thing.at[1] } }),
      outline: () => thing.outline?.() ?? [] };
    asPassage.set(thing, p);
  }
  return p;
}

/** The door plans a record carries: HOUSE_DOORS' own, and the registered ones. */
export function doorPlansOf(record) {
  if (!record?.sidecar) return [];
  const extra = registered.get(record.id) ?? [];
  if (!HOUSE_DOORS[record.id]) return extra;
  if (record.id === 'glessner_house') {
    return [glessnerFrontPlan(record.sidecar), glessnerCourtPlan(record.sidecar), glessnerNorthEntryPlan(record.sidecar),
      glessnerCoachPlan(record.sidecar), ...extra].filter(Boolean);
  }
  return extra;
}

/** A plan's leaves, each { s: [s0, s1], hinge }: one, or a pair meeting in the middle, each
 *  hung at its own jamb, for an opening wider than one leaf (plan.pair). */
export function leavesOf(plan) {
  const [s0, s1] = plan.leaf.s;
  if (!plan.pair) return [{ s: [s0, s1], hinge: plan.hinge }];
  const mid = (s0 + s1) / 2;
  return [{ s: [s0, mid], hinge: 'left' }, { s: [mid, s1], hinge: 'right' }];
}

/**
 * The way through a passage, in the structure frame: [{ u, v, y }] from the ground outside
 * (y null: the caller's ground) up every tread, through the leaf, to PASSAGE_IN_M inside it;
 * `door` is the index of the point before the leaf. At each riser the height changes over
 * RISER_EASE_M each side of it, so the figure steps up rather than gliding (doorPathPlan).
 */
export function passagePlan(plan) {
  const inner = planPoint(plan, plan.leaf.back - PASSAGE_IN_M, (plan.jambs[0] + plan.jambs[1]) / 2);
  if (plan.way) {
    // T-3554: a way read off the built stoop (derive_doors_scene.py), its risers eased there.
    const out = plan.way.map(([u, v, y]) => ({ u, v, y: y ?? null }));
    out.door = out.length - 1;
    // T-3553: a door built into its model (a frame house's) does not open: in and out on its
    // landing, where one going in is taken in and one coming out is first drawn.
    if (plan.leafless) return out;
    for (const [u, v] of [planPoint(plan, 0, (plan.jambs[0] + plan.jambs[1]) / 2), inner]) out.push({ u, v, y: plan.sill });
    return out;
  }
  const route = [...plan.route, planPoint(plan, 0, (plan.jambs[0] + plan.jambs[1]) / 2), inner];
  const doorAt = plan.route.length - 1;
  const reveal = (u, v) => {
    const [ox, oy] = plan.origin;
    const d = (u - ox) * plan.outward[0] + (v - oy) * plan.outward[1];
    const s = (u - ox) * plan.along[0] + (v - oy) * plan.along[1];
    return d <= 1e-6 && s >= plan.jambs[0] - 0.05 && s <= plan.jambs[1] + 0.05;
  };
  const heightAt = (u, v) => {
    if (reveal(u, v)) return plan.sill;
    let y = null;
    for (const t of plan.treads) {
      if (u >= t.u[0] - 1e-6 && u <= t.u[1] + 1e-6 && v >= t.v[0] - 1e-6 && v <= t.v[1] + 1e-6) y = y === null ? t.y : Math.max(y, t.y);
    }
    return y;
  };
  const out = [];
  const push = (u, v, y) => {
    const last = out.at(-1);
    if (last && Math.hypot(last.u - u, last.v - v) < 1e-4) return;
    out.push({ u, v, y });
  };
  let door = 0;
  for (let i = 0; i < route.length - 1; i += 1) {
    const [u0, v0] = route[i], [u1, v1] = route[i + 1];
    const len = Math.hypot(u1 - u0, v1 - v0);
    push(u0, v0, heightAt(u0, v0));
    if (i === doorAt) door = out.length - 1;
    // Each change of height along the leg, found to a centimetre, eased either side.
    const steps = Math.max(1, Math.ceil(len / 0.01));
    let prev = heightAt(u0, v0);
    for (let k = 1; k <= steps; k += 1) {
      const t = k / steps;
      const y = heightAt(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t);
      if (y === prev || (y !== null && prev !== null && Math.abs(y - prev) < 1e-4)) continue;
      const at = len * (k - 0.5) / steps;
      const ease = Math.max(0, Math.min(RISER_EASE_M, at - 0.02, len - at - 0.02));
      for (const [dd, yy] of [[-ease, prev], [ease, y]]) {
        const tt = (at + dd) / len;
        push(u0 + (u1 - u0) * tt, v0 + (v1 - v0) * tt, yy);
      }
      prev = y;
    }
  }
  const [ue, ve] = route.at(-1);
  push(ue, ve, heightAt(ue, ve));
  out.door = door;
  return out;
}

/** A plan point at (d out from the face, s along it) to the structure frame's [u, v]. */
export function planPoint(plan, d, s) {
  return [plan.origin[0] + plan.outward[0] * d + plan.along[0] * s,
    plan.origin[1] + plan.outward[1] * d + plan.along[1] * s];
}

/** The hinge (d, s) and the leaf's direction from it, shut, in (d, s); `k` the leaf of a pair. */
function hingeOf(plan, k = 0) {
  const leaf = plan.pair ? leavesOf(plan)[k] : { s: plan.leaf.s, hinge: plan.hinge };
  const right = leaf.hinge === 'right';
  return { d: plan.leaf.back, s: right ? leaf.s[1] : leaf.s[0], toFree: right ? -1 : 1,
    width: leaf.s[1] - leaf.s[0] };
}

/**
 * The leaf at swing fraction t (0 shut, 1 open) in (d, s): its hinge, the direction to its
 * free edge, and the direction its outer face looks. Inward is -d.
 */
export function leafPose(plan, t, k = 0) {
  const h = hingeOf(plan, k);
  const a = ((plan.openDeg ?? DOOR_OPEN_DEG) * Math.PI / 180) * Math.max(0, Math.min(1, t));
  // Shut the free edge lies along s (toFree); it turns toward -d (into the house).
  const dir = [-Math.sin(a), h.toFree * Math.cos(a)];
  const face = [Math.cos(a), h.toFree * Math.sin(a)];
  return { hinge: [h.d, h.s], dir, face, width: h.width };
}

/**
 * The box (structure frame: x = u, y up, z = -v) the baked leaf stands in, and how deep
 * behind it the pane's backing reaches. buildings.js lifts what lies inside.
 */
export function leafBox(plan) {
  const p0 = planPoint(plan, plan.leafBoxBack ?? plan.leaf.back - 0.7, plan.jambs[0] + 0.004);
  const p1 = planPoint(plan, plan.leaf.front + 0.07, plan.jambs[1] - 0.004);
  return {
    x: [Math.min(p0[0], p1[0]), Math.max(p0[0], p1[0])],
    y: [Math.min(plan.sill + 0.003, plan.leaf.foot - 0.003), plan.head + 0.015],
    z: [-Math.max(p0[1], p1[1]), -Math.min(p0[1], p1[1])],
    // A triangle wholly behind this depth is the pane's backing, not the leaf.
    keepD: plan.leaf.back - 0.05,
  };
}

/**
 * T-3442, called by buildings.js for each of a structure's meshes as it loads: lift a
 * hung door's leaf out of the batch. `matrix` takes the mesh into the structure's frame
 * (metres). The leaf's triangles are cut from the mesh's index and returned as a geometry
 * of their own in that frame; the pane's backing is cut and dropped. Returns
 * [{ doorId, geometry }] (empty for every mesh that has none). Idempotent per geometry.
 */
export function takeDoorLeaf(record, mesh, matrix) {
  const plans = doorPlansOf(record);
  if (!plans.length || !mesh?.geometry) return [];
  const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  if (!LEAF_MATERIALS.has(material?.name) && !plans.some((p) => p.leafMaterials?.includes(material?.name))) return [];
  const geo = mesh.geometry;
  if (geo.userData.doorLeaves) return geo.userData.doorLeaves;
  const pos = geo.getAttribute('position');
  if (!pos) return [];
  const index = geo.getIndex();
  const count = index ? index.count : pos.count;
  const at = (i) => (index ? index.getX(i) : i);
  // Every vertex in the structure's frame, once.
  const world = new Float32Array(pos.count * 3);
  const vec = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 1) {
    vec.fromBufferAttribute(pos, i).applyMatrix4(matrix);
    world[3 * i] = vec.x; world[3 * i + 1] = vec.y; world[3 * i + 2] = vec.z;
  }
  const out = [];
  const lifted = new Uint8Array(count / 3);
  for (const plan of plans) {
    // A plan lifts only its own materials (LEAF_MATERIALS unless it names others): T-3557's
    // painted coach leaves must not let the front door's box take painted wood.
    if (!(plan.leafMaterials ?? [...LEAF_MATERIALS]).includes(material?.name)) continue;
    const box = leafBox(plan);
    const inBox = (k) => world[3 * k] >= box.x[0] && world[3 * k] <= box.x[1]
      && world[3 * k + 1] >= box.y[0] && world[3 * k + 1] <= box.y[1]
      && world[3 * k + 2] >= box.z[0] && world[3 * k + 2] <= box.z[1];
    // Depth out from the face, for the plan's outward axis (x is u, z is -v).
    const depth = (k) => (world[3 * k] - plan.origin[0]) * plan.outward[0] + (-world[3 * k + 2] - plan.origin[1]) * plan.outward[1];
    // Along the face (s), to tell a pair's two leaves apart by where a triangle's middle is.
    const along = (k) => (world[3 * k] - plan.origin[0]) * plan.along[0] + (-world[3 * k + 2] - plan.origin[1]) * plan.along[1];
    const mid = plan.pair ? (plan.leaf.s[0] + plan.leaf.s[1]) / 2 : null;
    const tris = [[], []];
    for (let t = 0; t < count / 3; t += 1) {
      if (lifted[t]) continue;
      const a = at(3 * t), b = at(3 * t + 1), c = at(3 * t + 2);
      if (!(inBox(a) && inBox(b) && inBox(c))) continue;
      lifted[t] = 1;
      if (Math.min(depth(a), depth(b), depth(c)) < box.keepD) continue;
      tris[mid !== null && (along(a) + along(b) + along(c)) / 3 > mid ? 1 : 0].push(a, b, c);
    }
    tris.forEach((list, leaf) => {
      if (list.length) out.push({ doorId: plan.id, leaf, geometry: subGeometry(geo, list, matrix) });
    });
  }
  if (lifted.some(Boolean)) {
    const keep = [];
    for (let t = 0; t < count / 3; t += 1) if (!lifted[t]) keep.push(at(3 * t), at(3 * t + 1), at(3 * t + 2));
    const Arr = pos.count > 65535 ? Uint32Array : Uint16Array;
    geo.setIndex(new THREE.BufferAttribute(new Arr(keep), 1));
    geo.clearGroups();
  }
  geo.userData.doorLeaves = out;
  return out;
}

/** The triangles `tris` (vertex indices) of `geo` as a float geometry in the frame `matrix`
 *  takes it to: position, normal and every uv set, indexed over the vertices they use. */
function subGeometry(geo, tris, matrix) {
  const remap = new Map();
  const order = [];
  const index = tris.map((i) => {
    if (!remap.has(i)) { remap.set(i, order.length); order.push(i); }
    return remap.get(i);
  });
  const out = new THREE.BufferGeometry();
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix);
  const vec = new THREE.Vector3();
  for (const [name, attr] of Object.entries(geo.attributes)) {
    if (!['position', 'normal', 'uv', 'uv1'].includes(name)) continue;
    const size = attr.itemSize;
    const arr = new Float32Array(order.length * size);
    order.forEach((src, k) => {
      if (name === 'position' || name === 'normal') {
        vec.fromBufferAttribute(attr, src);
        if (name === 'position') vec.applyMatrix4(matrix); else vec.applyMatrix3(normalMatrix).normalize();
        arr[k * size] = vec.x; arr[k * size + 1] = vec.y; arr[k * size + 2] = vec.z;
      } else {
        for (let c = 0; c < size; c += 1) arr[k * size + c] = attr.getComponent(src, c);
      }
    });
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  out.setIndex(index);
  if (!out.getAttribute('normal')) out.computeVertexNormals();
  out.computeBoundingSphere();
  return out;
}

/**
 * The material a lifted leaf piece is drawn in: the GLB's own, copied before the batch
 * whitens it, painted `albedo` (the colour the batch would have given it). The grille's
 * transmissive pane becomes a dark pane, so twelve triangles cost no transmission pass.
 */
export function doorLeafMaterial(source, albedo = null) {
  if (source.transmission > 0 || source.isMeshPhysicalMaterial) {
    const pane = new THREE.MeshStandardMaterial({ name: source.name, color: source.color.clone().multiplyScalar(0.12),
      roughness: 0.12, metalness: 0, side: THREE.DoubleSide });
    pane.userData.doorLeaf = true;
    return pane;
  }
  const m = source.clone();
  if (albedo) m.color.setRGB(albedo[0], albedo[1], albedo[2]);
  // T-3773: a frame house's leaf is its face alone (k16_timber.py builds no back to it), so swung
  // open into its vestibule it is drawn from either side rather than vanishing from one.
  m.side = THREE.DoubleSide;
  // A lifted piece carries no vertex colour (subGeometry copies position, normal and uv): a K16
  // model's COLOR_0 tone, which the batch drops too, would otherwise draw the leaf black.
  m.vertexColors = false;
  m.userData = { doorLeaf: true };
  return m;
}

// ---------------------------------------------------------------- the walk

/** Point-in-polygon (ray casting) on [[x, y], ...]. */
function inside(x, y, pts) {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/**
 * The footprint outline with the doorway cut into the façade, in the structure frame: the
 * reveal to the leaf's face while shut; open, on through the opening into the vestibule,
 * kept off the open leaf. Null when the face's edge is not in the polygon.
 */
export function notchedOutline(plan, polygon, open) {
  const pt = (d, s) => planPoint(plan, d, s);
  const [s0, s1] = plan.jambs;
  const a = pt(0, s0), b = pt(0, s1);
  const n = polygon.length;
  const onSeg = (p, q, r) => {
    const dx = r[0] - q[0], dy = r[1] - q[1], len = Math.hypot(dx, dy) || 1;
    const cross = Math.abs((p[0] - q[0]) * dy - (p[1] - q[1]) * dx) / len;
    const t = ((p[0] - q[0]) * dx + (p[1] - q[1]) * dy) / (len * len);
    return cross < 0.02 && t > 0 && t < 1;
  };
  for (let i = 0; i < n; i += 1) {
    const q = polygon[i], r = polygon[(i + 1) % n];
    if (!onSeg(a, q, r) || !onSeg(b, q, r)) continue;
    // Along the edge's own direction, so the dent goes in in the polygon's winding.
    const forward = (b[0] - a[0]) * (r[0] - q[0]) + (b[1] - a[1]) * (r[1] - q[1]) > 0;
    // Open, the leaf stands along its hinge jamb, its thickness off the hinge's line.
    const thick = plan.leaf.front - plan.leaf.back + 0.01;
    const leafIn = plan.hinge === 'right' ? plan.leaf.s[1] - thick : plan.leaf.s[0] + thick;
    const back = plan.revealBack - VESTIBULE_DEPTH_M;
    let dent = open
      ? (plan.hinge === 'right'
        ? [pt(0, s0), pt(back, s0), pt(back, leafIn), pt(plan.revealBack, leafIn), pt(plan.revealBack, s1), pt(0, s1)]
        : [pt(0, s0), pt(plan.revealBack, s0), pt(plan.revealBack, leafIn), pt(back, leafIn), pt(back, s1), pt(0, s1)])
      : [pt(0, s0), pt(plan.leaf.front, s0), pt(plan.leaf.front, s1), pt(0, s1)];
    if (!forward) dent = dent.reverse();
    return [...polygon.slice(0, i + 1), ...dent, ...polygon.slice(i + 1)];
  }
  return null;
}

/**
 * A walk from the sidewalk up every tread to `inside` metres past the leaf, in the
 * structure frame: [{ d, s, u, v, y }] with y over the base (null on open ground, where
 * the caller's ground answers). At each riser the height changes over RISER_EASE_M each
 * side, so a figure steps up rather than gliding. `from` is an extra (u, v) start.
 */
export function doorPathPlan(plan, { inside: past = 0.6, from = null } = {}) {
  const s = (plan.jambs[0] + plan.jambs[1]) / 2;
  const end = plan.leaf.back - Math.max(0.1, Math.min(VESTIBULE_DEPTH_M - 0.3, past));
  const heightAt = (d) => {
    if (d < plan.revealBack) return plan.sill;        // the vestibule's floor, at the sill
    let y = null;
    for (const t of plan.treads) {
      if (d >= t.d[0] - 1e-6 && d <= t.d[1] + 1e-6 && s >= t.s[0] && s <= t.s[1]) y = y === null ? t.y : Math.max(y, t.y);
    }
    return y;
  };
  const out = [];
  const push = (d, y) => {
    const [u, v] = planPoint(plan, d, s);
    const last = out.at(-1);
    if (last && Math.abs(last.d - d) < 1e-4) return;
    out.push({ d, s, u, v, y });
  };
  // Every riser between the sidewalk and the end, walked inward.
  const edges = [...new Set(plan.treads.flatMap((t) => t.d).concat([plan.revealBack]))]
    .filter((d) => d < plan.sidewalk && d > end).sort((a, b) => b - a);
  push(plan.sidewalk, heightAt(plan.sidewalk));
  for (const d of edges) {
    const before = heightAt(d + 0.01), after = heightAt(d - 0.01);
    if (before === after) continue;
    push(d + RISER_EASE_M, before);
    push(d - RISER_EASE_M, after);
  }
  push(plan.leaf.front, heightAt(plan.leaf.front));
  push(end, heightAt(end));
  const path = out.sort((a, b) => b.d - a.d);
  if (from) path.unshift({ d: null, s: null, u: from[0], v: from[1], y: null });
  return path;
}

// ---------------------------------------------------------------- the vestibule

/** A dark box behind the opening, its faces turned inward, unlit: a room seen from the
 *  street, never daylight through the house. About 24 triangles. */
/** T-3553: the dark of a doorway the model does not cut, a hair proud of the wall's face. */
function mouthGeometry(plan) {
  const d = MOUTH_PROUD_M, y0 = plan.sill, y1 = plan.head;
  const P = (s, y) => { const [u, v] = planPoint(plan, d, s); return [u, y, -v]; };
  const [s0, s1] = plan.jambs;
  const a = P(s0, y0), b = P(s1, y0), c = P(s1, y1), e = P(s0, y1);
  // Facing out of the wall (+d): wound so its normal is the outward one.
  const out = planPoint(plan, 1, 0), at = planPoint(plan, 0, 0);
  const n = [out[0] - at[0], 0, -(out[1] - at[1])];
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ae = [e[0] - a[0], e[1] - a[1], e[2] - a[2]];
  const cr = [ab[1] * ae[2] - ab[2] * ae[1], ab[2] * ae[0] - ab[0] * ae[2], ab[0] * ae[1] - ab[1] * ae[0]];
  const tri = cr[0] * n[0] + cr[2] * n[2] > 0 ? [a, b, c, a, c, e] : [a, c, b, a, e, c];
  const pos = tri.flat(), col = [];
  for (const q of tri) { const k = (q[1] - y0) / Math.max(0.01, y1 - y0); const g = 0.012 + 0.012 * (1 - k); col.push(g, g * 0.86, g * 0.72); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  return geo;
}

function vestibuleGeometry(plan) {
  const back = plan.revealBack - VESTIBULE_DEPTH_M, front = plan.revealBack;
  const s0 = plan.jambs[0] - 0.02, s1 = plan.jambs[1] + 0.02;
  const y0 = plan.sill - 0.002, y1 = plan.head + VESTIBULE_HEADROOM_M;
  const pos = [], col = [];
  const P = (d, s, y) => { const [u, v] = planPoint(plan, d, s); return [u, y, -v]; };
  // Brightest at the door, nearly black at the back: what light the doorway lets in.
  const shade = (d) => 0.008 + 0.024 * Math.max(0, Math.min(1, (d - back) / (front - back)));
  const centre = P((front + back) / 2, (s0 + s1) / 2, (y0 + y1) / 2);
  const quad = (a, b, c, d4, ds) => {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ad = [d4[0] - a[0], d4[1] - a[1], d4[2] - a[2]];
    const nrm = [ab[1] * ad[2] - ab[2] * ad[1], ab[2] * ad[0] - ab[0] * ad[2], ab[0] * ad[1] - ab[1] * ad[0]];
    const mid = [0, 1, 2].map((k) => (a[k] + b[k] + c[k] + d4[k]) / 4 - centre[k]);
    // Faces turned to the box's middle (inward).
    const order = nrm[0] * mid[0] + nrm[1] * mid[1] + nrm[2] * mid[2] > 0 ? [[a, ds[0]], [d4, ds[3]], [c, ds[2]], [a, ds[0]], [c, ds[2]], [b, ds[1]]]
      : [[a, ds[0]], [b, ds[1]], [c, ds[2]], [a, ds[0]], [c, ds[2]], [d4, ds[3]]];
    for (const [p, d] of order) { pos.push(...p); const g = shade(d); col.push(g, g * 0.86, g * 0.72); }
  };
  const box = (d0, d1) => [d0, d1, d1, d0];
  quad(P(back, s0, y0), P(front, s0, y0), P(front, s1, y0), P(back, s1, y0), box(back, front));          // floor
  quad(P(back, s0, y1), P(front, s0, y1), P(front, s1, y1), P(back, s1, y1), box(back, front));          // ceiling
  quad(P(back, s0, y0), P(front, s0, y0), P(front, s0, y1), P(back, s0, y1), box(back, front));          // side
  quad(P(back, s1, y0), P(front, s1, y0), P(front, s1, y1), P(back, s1, y1), box(back, front));          // side
  quad(P(back, s0, y0), P(back, s1, y0), P(back, s1, y1), P(back, s0, y1), [back, back, back, back]);    // back
  // The front wall round the opening, seen from inside: over the head and the two slips.
  quad(P(front, s0, plan.head), P(front, s1, plan.head), P(front, s1, y1), P(front, s0, y1), [front, front, front, front]);
  quad(P(front, s0, y0), P(front, plan.jambs[0], y0), P(front, plan.jambs[0], plan.head), P(front, s0, plan.head), [front, front, front, front]);
  quad(P(front, plan.jambs[1], y0), P(front, s1, y0), P(front, s1, plan.head), P(front, plan.jambs[1], plan.head), [front, front, front, front]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  return geo;
}

// ---------------------------------------------------------------- the layer

/**
 * @param {object} o
 * @param {Map} o.registry            scene-loader's records
 * @param {object} o.buildings        the buildings layer (matrixOf, doorLeaves)
 * @param {Array} o.footprints        walker.js footprints — a hung door's gets `doorways`
 * @param {Array} o.decks             walker.js decks — the door's treads join it
 * @param {object} [o.interactions]   interact.js engine; each door is added to it
 * @param {() => ({e:number, n:number})|null} [o.visitor]  where the walker stands
 * @param {(e:number, n:number) => number} [o.groundAt]  the ground a path's off-step points stand on
 * @param {object} [o.confidence]
 * @param {string[]} [o.problems]
 */
export function createHouseDoors({ registry, buildings, footprints = [], decks = [], interactions = null,
  visitor = null, groundAt: ground = null, confidence = null, problems = [] } = {}) {
  const group = new THREE.Group();
  group.name = 'house-doors';
  const doors = [];
  const hung = new Map();       // door id -> { thing, plan, holder, pivot, matrix }
  const vestibuleMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.FrontSide });
  vestibuleMaterial.name = 'house-door-vestibule';

  /** A door's leaf pieces, from the buildings layer (which owns them), on the pivot. */
  function hangLeaf(entry, layer) {
    const pivots = entry.pivots ?? [entry.pivot];
    for (const pivot of pivots) for (const mesh of [...pivot.children]) pivot.remove(mesh);
    const pieces = layer?.doorLeaves?.get(entry.plan.id) ?? [];
    const conf = { attested: 0, inferred: 0.5, reconstructed: 1 }[entry.plan.grades.leaf] ?? 0;
    for (const piece of pieces) {
      const n = piece.geometry.getAttribute('position').count;
      if (!piece.geometry.getAttribute('_confidence')) {
        piece.geometry.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(n).fill(conf), 1));
      }
      if (confidence?.patch && !piece.material.userData.confidencePatched) {
        confidence.patch(piece.material);
        piece.material.userData.confidencePatched = true;
      }
      const mesh = new THREE.Mesh(piece.geometry, piece.material);
      // The pieces are in the structure's frame; the pivot stands at the hinge.
      const k = Math.min(piece.leaf ?? 0, pivots.length - 1);
      const h = hingeOf(entry.plan, k);
      const [hu, hv] = planPoint(entry.plan, h.d, h.s);
      mesh.position.set(-hu, 0, hv);
      mesh.name = `house-door-leaf:${entry.plan.id}:${piece.material.name}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.structure_id = entry.plan.structureId;
      pivots[k].add(mesh);
    }
    entry.holder.updateMatrixWorld(true);
    return pieces.length;
  }

  const passages = [];
  const passageKeys = new Map();
  const visitorHold = Symbol('visitor');

  function placePassageKey(key, passage) {
    const way = passage.way();
    key.at = way?.leaf ? [way.leaf.e, way.leaf.n] : null;
    key.spots = way?.map(({ e, n }) => [e, n]) ?? [];
  }

  function offerPassage(passage) {
    if (!interactions || passage.leafless) return;
    const open = [{ id: 'open', label: 'Open door', said: () => `${passage.name} open`,
      steps: [{ label: 'Opening', run(t) { if (t === 0) passage.hold(visitorHold); }, until: () => passage.swing === 1 }] }];
    const otherHolder = () => passage.holders.size > Number(passage.holders.has(visitorHold));
    const close = [{ id: 'close', label: 'Close door',
      refuse: () => otherHolder() ? 'Someone is using this door' : null,
      said: () => passage.swing === 0 ? `${passage.name} closed` : 'Someone is using this door',
      steps: [{ label: 'Closing', run(t) { if (t === 0) passage.release(visitorHold); },
        until: () => passage.swing === 0 || otherHolder() }] }];
    const key = { id: passage.id, kind: 'door', name: passage.name, structureId: passage.structureId,
      states: ['ready'], state: 'ready', reach: DOOR_REACH_M, outline: () => passage.outline?.() ?? [],
      actions: { get ready() { return passage.holders.size ? close : open; } } };
    placePassageKey(key, passage);
    passageKeys.set(passage, interactions.add(key));
  }
  /** T-3553: ways to doors built into their models (`plan.leafless`): { plan, matrix }. */
  const openWays = [];
  /**
   * T-3553: a door built into its house's model (a frame house's front: nothing to swing) still
   * has a way up its porch steps to it (derive_doors_scene.py leafless_plan), walked as a
   * passage's is; it is always "open", and hung with no leaf, vestibule or mouth.
   */
  function hangOpenWay(plan, record) {
    const m = buildings?.matrixOf?.(record.id);
    if (!m) { problems.push(`${plan.id}: a way up to its door, but its house was not drawn`); return; }
    const entry = { plan, matrix: m.clone() };
    openWays.push(entry);
    const v3 = new THREE.Vector3();
    const enu = (u, v, y = 0) => { v3.set(u, y, -v).applyMatrix4(entry.matrix); return { e: v3.x, n: -v3.z, y: v3.y }; };
    const holders = new Set();
    passages.push({
      id: plan.id, structureId: record.id, name: plan.name, kind: 'passage', plan, swing: 0, holders, leafless: true,
      get state() { return 'open'; },
      isOpen() { return true; },
      hold(key) { holders.add(key); return this; },
      release(key) { holders.delete(key); return this; },
      setSwing(t) { this.swing = t; },
      way() {
        const pts = passagePlan(plan);
        const out = pts.map((p) => { const w = enu(p.u, p.v, p.y ?? 0); return { e: w.e, n: w.n, y: p.y === null ? null : w.y }; });
        out.door = pts.door;
        const at = enu(...planPoint(plan, 0, (plan.jambs[0] + plan.jambs[1]) / 2));
        out.leaf = { e: at.e, n: at.n };
        const i0 = enu(...planPoint(plan, 1, 0)), i1 = enu(...planPoint(plan, 0, 0));
        out.inward = (Math.atan2(i1.e - i0.e, i1.n - i0.n) * 180 / Math.PI + 360) % 360;
        return out;
      },
    });
  }
  /** T-3524: a door a drawn person opens — hung, with its vestibule and its way (the header). */
  function hangPassage(plan, record) {
    if (plan.leafless) { hangOpenWay(plan, record); return; }
    const id = record.id;
    const m = buildings?.matrixOf?.(id);
    const pieces = buildings?.doorLeaves?.get(plan.id) ?? [];
    if (!m || !pieces.length) {
      if (!pieces.length && record.version && record.version.label !== 'v4') return;
      problems.push(`${plan.id}: a door to hang, but ${!m ? 'its house was not drawn' : 'its baked leaf was not found in the mesh'} — the door stays shut`);
      return;
    }
    const holder = new THREE.Group();
    holder.name = `house-door:${plan.id}`;
    holder.matrixAutoUpdate = false;
    holder.matrix.copy(m);
    group.add(holder);
    const pivots = leavesOf(plan).map((_, k) => {
      const h = hingeOf(plan, k);
      const [hu, hv] = planPoint(plan, h.d, h.s);
      const pivot = new THREE.Object3D();
      pivot.position.set(hu, 0, -hv);
      holder.add(pivot);
      return pivot;
    });
    // A built house's own dark backing stands behind its opening; others get the vestibule.
    if (plan.vestibule !== false) {
      const vestibule = new THREE.Mesh(vestibuleGeometry(plan), vestibuleMaterial);
      vestibule.name = `house-door-vestibule:${plan.id}`;
      vestibule.userData.structure_id = id;
      holder.add(vestibule);
    }
    // T-3553: a model whose leaf hangs on an uncut wall (1812's log buildings) shows the dark of
    // its doorway as a mouth over the wall's face while the leaf stands open (plan.mouth).
    const mouth = plan.mouth ? new THREE.Mesh(mouthGeometry(plan), vestibuleMaterial) : null;
    if (mouth) {
      mouth.name = `house-door-vestibule:${plan.id}:mouth`;
      mouth.userData.structure_id = id;
      mouth.visible = false;
      holder.add(mouth);
    }
    const entry = { plan, holder, pivot: pivots[0], pivots, matrix: m.clone() };
    hangLeaf(entry, buildings);
    const v3 = new THREE.Vector3();
    const enu = (u, v, y = 0) => { v3.set(u, y, -v).applyMatrix4(entry.matrix); return { e: v3.x, n: -v3.z, y: v3.y }; };
    const holders = new Set();
    const passage = {
      id: plan.id, structureId: id, name: plan.name, kind: 'passage', plan, swing: 0, holders,
      outline: () => pivots, // T-4034
      /** Shut, opening, open or shutting, as it swings now. */
      get state() { return this.swing <= 0 ? 'closed' : this.swing >= 1 ? 'open' : holders.size ? 'opening' : 'closing'; },
      /** Open wide enough to walk through. */
      isOpen() { return this.swing >= 0.9; },
      /** Someone (any key) wants it open; it shuts once nobody does. */
      hold(key) { holders.add(key); return this; },
      release(key) { holders.delete(key); return this; },
      /** The way through, outside to in: [{ e, n, y }] local ENU and world height (y null on
       *  open ground: the caller's ground); `door` the index of the point before the leaf,
       *  `leaf` where the leaf hangs (ENU), `inward` the bearing walked through it. */
      way() {
        const pts = passagePlan(plan);
        const out = pts.map((p) => { const w = enu(p.u, p.v, p.y ?? 0); return { e: w.e, n: w.n, y: p.y === null ? null : w.y }; });
        out.door = pts.door;
        const at = enu(...planPoint(plan, plan.leaf.back, (plan.jambs[0] + plan.jambs[1]) / 2));
        out.leaf = { e: at.e, n: at.n };
        const i0 = enu(...planPoint(plan, 1, 0)), i1 = enu(...planPoint(plan, 0, 0));
        out.inward = (Math.atan2(i1.e - i0.e, i1.n - i0.n) * 180 / Math.PI + 360) % 360;
        return out;
      },
    };
    passage.setSwing = (t) => {
      passage.swing = t;
      if (mouth) mouth.visible = t > 0.01;
      const eased = t * t * (3 - 2 * t);
      pivots.forEach((pivot, k) => {
        const pose = leafPose(plan, eased, k);
        const du = plan.outward[0] * pose.dir[0] + plan.along[0] * pose.dir[1];
        const dv = plan.outward[1] * pose.dir[0] + plan.along[1] * pose.dir[1];
        const shut0 = leafPose(plan, 0, k).dir;
        const su = plan.outward[0] * shut0[0] + plan.along[0] * shut0[1], sv = plan.outward[1] * shut0[0] + plan.along[1] * shut0[1];
        pivot.rotation.y = Math.atan2(dv, du) - Math.atan2(sv, su);
      });
      holder.updateMatrixWorld(true);
    };
    passage.setSwing(0);
    entry.thing = passage;
    hung.set(plan.id, entry);
    passages.push(passage);
    offerPassage(passage);
  }

  for (const id of new Set([...Object.keys(HOUSE_DOORS), ...registered.keys()])) {
    const sides = HOUSE_DOORS[id] ?? {};
    const record = registry.get(id);
    if (!record) continue;                            // not in this year's scene
    for (const plan of doorPlansOf(record)) {
      // T-3557: the coach-house doors are hung by coach-house.js (attached below).
      if (plan.coach) continue;
      if (plan.passage) { hangPassage(plan, record); continue; }
      const m = buildings?.matrixOf?.(id);
      const fp = footprints.find((f) => f.id === id);
      const pieces = buildings?.doorLeaves?.get(plan.id) ?? [];
      const polygon = Array.isArray(record.sidecar.footprint) ? record.sidecar.footprint : record.sidecar.footprint?.polygon;
      const shut = Array.isArray(polygon) ? notchedOutline(plan, polygon, false) : null;
      if (!m || !fp || !pieces.length || !shut || !sides[plan.id.split(':')[1]]) {
        // Another build of the house (a structure version) need not carry this leaf.
        if (!pieces.length && record.version && record.version.label !== 'v4') continue;
        problems.push(`${plan.id}: a door to hang, but ${!m ? 'its house was not drawn' : !fp ? 'it has no footprint'
          : !pieces.length ? 'its baked leaf was not found in the mesh' : 'its doorway is not on the footprint\'s face'} — the door stays shut`);
        continue;
      }
      const holder = new THREE.Group();
      holder.name = `house-door:${plan.id}`;
      holder.matrixAutoUpdate = false;
      holder.matrix.copy(m);
      group.add(holder);
      const h = hingeOf(plan);
      const [hu, hv] = planPoint(plan, h.d, h.s);
      const pivot = new THREE.Object3D();
      pivot.position.set(hu, 0, -hv);
      holder.add(pivot);
      const vestibule = new THREE.Mesh(vestibuleGeometry(plan), vestibuleMaterial);
      vestibule.name = `house-door-vestibule:${plan.id}`;
      vestibule.userData.structure_id = id;
      holder.add(vestibule);
      const entry = { plan, holder, pivot, matrix: m.clone() };
      hangLeaf(entry, buildings);

      // Structure frame to local ENU (and world height), through the drawn placement.
      const v3 = new THREE.Vector3();
      const enu = (u, v, y = 0) => { v3.set(u, y, -v).applyMatrix4(entry.matrix); return { e: v3.x, n: -v3.z, y: v3.y }; };
      const toWorld = footprintToWorld(record.sidecar.placement);
      // The treads: decks at the heights they are drawn, which the walker climbs; and the
      // vestibule's floor, level with the sill, for a visitor through the open door.
      const floor = { id: 'vestibule', d: [plan.revealBack - VESTIBULE_DEPTH_M, plan.revealBack + 0.01],
        s: [plan.jambs[0] - 0.02, plan.jambs[1] + 0.02], y: plan.sill };
      for (const t of [...plan.treads, floor]) {
        const corners = [[t.d[0], t.s[0]], [t.d[1], t.s[0]], [t.d[1], t.s[1]], [t.d[0], t.s[1]]]
          .map(([d, s]) => planPoint(plan, d, s)).map(([u, v]) => enu(u, v, t.y));
        decks.push({ id: `${plan.id}:${t.id}`, y: corners[0].y, pts: corners.map((c) => [c.e, c.n]) });
      }
      // The doorway: in its zone, the walker reads the façade with the reveal cut in.
      const back = plan.revealBack - VESTIBULE_DEPTH_M;
      const zone = [[back - ZONE_MARGIN_M, plan.jambs[0] - ZONE_MARGIN_M], [ZONE_MARGIN_M, plan.jambs[0] - ZONE_MARGIN_M],
        [ZONE_MARGIN_M, plan.jambs[1] + ZONE_MARGIN_M], [back - ZONE_MARGIN_M, plan.jambs[1] + ZONE_MARGIN_M]]
        .map(([d, s]) => toWorld(planPoint(plan, d, s)));
      const outlineOpen = notchedOutline(plan, polygon, true).map(toWorld);
      const outlineShut = shut.map(toWorld);
      // Where the leaf sweeps, in the world: someone standing there stops it closing.
      const sweep = [[plan.leaf.front + 0.05, plan.jambs[0]], [back + 0.2, plan.jambs[0]], [back + 0.2, plan.jambs[1]],
        [plan.leaf.front + 0.05, plan.jambs[1]]].map(([d, s]) => toWorld(planPoint(plan, d, s)));

      const at = enu(...planPoint(plan, 0.4, (plan.jambs[0] + plan.jambs[1]) / 2));
      const thing = {
        id: plan.id,
        kind: 'door',
        structureId: id,
        name: plan.name,
        states: ['closed', 'open'],
        state: 'closed',
        at: [at.e, at.n],
        reach: DOOR_REACH_M,
        swing: 0,
        plan,
        outline: () => entry.pivots ?? [entry.pivot], // T-4034: the use-outline draws the leaf
        actions: {
          closed: [{ id: 'open', label: 'Open door', to: 'open',
            steps: [{ label: 'Opening', seconds: DOOR_SWING_S, run: (t) => setSwing(t) }] }],
          open: [{ id: 'close', label: 'Close door', to: 'closed',
            refuse: () => (inSweep() ? 'Step out of the doorway first' : null),
            steps: [{ label: 'Closing', seconds: DOOR_SWING_S, run: (t) => setSwing(1 - t) }] }],
        },
      };
      const isOpen = () => thing.state === 'open' && !thing.running;
      fp.doorways = [...(fp.doorways ?? []), { id: plan.id, zone, shut: outlineShut, open: outlineOpen, isOpen }];
      footprints.wallsVersion = (footprints.wallsVersion ?? 0) + 1;
      function inSweep() {
        const here = visitor?.();
        return !!here && inside(here.e, here.n, sweep);
      }
      function setSwing(t) {
        thing.swing = t;
        const eased = t * t * (3 - 2 * t);
        // Plan (u, v) is glTF (x, -z): an inward turn of the free edge is a turn about +y of
        // the plan angle it makes. leafPose gives (d, s); this face's frame is (outward, along).
        const pose = leafPose(plan, eased);
        const du = plan.outward[0] * pose.dir[0] + plan.along[0] * pose.dir[1];
        const dv = plan.outward[1] * pose.dir[0] + plan.along[1] * pose.dir[1];
        const shut0 = leafPose(plan, 0).dir;
        const su = plan.outward[0] * shut0[0] + plan.along[0] * shut0[1], sv = plan.outward[1] * shut0[0] + plan.along[1] * shut0[1];
        pivot.rotation.y = Math.atan2(dv, du) - Math.atan2(sv, su);
        holder.updateMatrixWorld(true);
      }
      setSwing(0);
      thing.setSwing = setSwing;
      const span = planPoint(plan, plan.leaf.front, plan.jambs[0]), span1 = planPoint(plan, plan.leaf.front, plan.jambs[1]);
      thing.span = { a: toWorld(span), b: toWorld(span1) };
      /** The walk up to this door (house-doors.js header). */
      thing.path = ({ from = null, inside: past = 0.6, groundAt = ground } = {}) => {
        let fromUV = null;
        if (from) {
          // A start in ENU, back into the structure frame through the placement's inverse.
          v3.set(from[0], 0, -from[1]).applyMatrix4(new THREE.Matrix4().copy(entry.matrix).invert());
          fromUV = [v3.x, -v3.z];
        }
        const pts = doorPathPlan(plan, { inside: past, from: fromUV }).map((p) => {
          const w = enu(p.u, p.v, p.y ?? 0);
          return { e: w.e, n: w.n, y: p.y === null ? (groundAt ? groundAt(w.e, w.n) : w.y) : w.y };
        });
        // The bearing that looks out of the door to the street.
        const out0 = enu(...planPoint(plan, 0, 0)), out1 = enu(...planPoint(plan, 1, 0));
        pts.outward = (Math.atan2(out1.e - out0.e, out1.n - out0.n) * 180 / Math.PI + 360) % 360;
        return pts;
      };
      hung.set(plan.id, entry);
      entry.thing = thing;
      doors.push(thing);
      if (interactions) interactions.add(thing);
    }
  }

  // ── T-4321 (People H36): plain doors' doorways ────────────────────────────────────
  // Every 1835 building, and most of 1812's, draws its door leaf into its own model, and nothing
  // of ours swings it: a person going in walked up to the leaf, half through it, and was gone
  // there in plain sight (T-3553 P3, PR #2685: "a whole figure going in at a plain (unhung) door
  // disappears at its leaf"). Such a door is a passage here too: while anyone holds it, the dark
  // of its doorway opens over the drawn leaf from its hinge jamb (as a leaf swinging in would
  // uncover it; a 1812 log house's mouth is the same dark, plan.mouth), and its way goes from the
  // answering place, to before the leaf, through it and in (human-days.js walks it as any
  // passage's). Only a door whose leaf its model draws (a doors-file row with no `reconstructed`
  // entrance) is one; it has no Interact of its own (Ask for and Knock are the household's).
  // Leftover of H36 (#3113): 1812's and 1835's reconstructed entrances on bare walls (bareEntrance)
  // are doorways too where the caller says so (`bareDoors`): their dark opens over the bare wall.
  const doorways = [];
  const doorwayById = new Map();
  let doorwayMaterial = null;
  function doorwayFrom(row, { bare = false, fence = null } = {}) {
    const known = row?.id ? doorwayById.get(row.id) ?? null : null;
    const onWall = !doorwayDrawn(row) && bareEntrance(row) && (bare || !!known?.bare);
    if (!onWall && !doorwayDrawn(row)) return null;
    if (known) return known;
    const rad = (row.outward_deg * Math.PI) / 180;
    const o = { e: Math.sin(rad), n: Math.cos(rad) };
    const side = { e: -o.n, n: o.e };
    const width = onWall ? (Number.isFinite(row.width_m) && row.width_m > 0.4 ? row.width_m : DOORWAY.bare_width_m) : row.width_m;
    const half = Math.max(0.3, width / 2 - DOORWAY.inset_m);
    // (H36: a bare entrance whose front its house's barrier cells cover, 1904's draft fronts that
    //  stand inside what their models build there, is moved out of them; none stays where none can.)
    const leaf0 = { e: row.leaf.local_e, n: row.leaf.local_n };
    const shift = onWall && fence ? bareShiftOut(fence, leaf0, row.outward_deg, half, DOORWAY.bare_proud_m) : 0;
    if (shift == null) return null;
    const L = { e: leaf0.e + o.e * shift, n: leaf0.n + o.n * shift };
    const at = (d, s = 0) => ({ e: L.e + o.e * d + side.e * s, n: L.n + o.n * d + side.n * s });
    const stepOut = Math.max(DOORWAY.before_m + 0.2, (row.step.local_e - L.e) * o.e + (row.step.local_n - L.n) * o.n);
    const structureId = row.structure ?? String(row.id).split(':')[0];
    const wallH = onWall ? Number(val(registry?.get?.(structureId)?.sidecar, 'wall_height_m')) : NaN;
    const head = onWall && wallH > 1.6 ? Math.min(DOORWAY.head_m, wallH - DOORWAY.bare_head_under_m) : DOORWAY.head_m;
    const proud = onWall ? DOORWAY.bare_proud_m : DOORWAY.proud_m;
    const holders = new Set();
    let mesh = null, sill = null;
    const sillY = () => {
      if (sill === null) { const b = at(DOORWAY.before_m); sill = ground ? ground(b.e, b.n) : 0; if (!Number.isFinite(sill)) sill = 0; }
      return sill;
    };
    const way = {
      id: row.id, structureId, name: 'Door', kind: 'passage', doorway: true, bare: onWall, shifted_m: shift, swing: 0, holders,
      plan: { jambs: [-half, half], doorway: true, ...(onWall ? { bare: true } : {}) },
      get state() { return this.swing <= 0 ? 'closed' : this.swing >= 1 ? 'open' : holders.size ? 'opening' : 'closing'; },
      isOpen() { return this.swing >= 0.9; },
      hold(key) { holders.add(key); return this; },
      release(key) { holders.delete(key); return this; },
      /** From the answering place's foot, to before the leaf, through it and in: [{ e, n, y }]
       *  (y null outside: the caller's ground; inside, level with the doorway's own floor). */
      way() {
        const y = ground ? sillY() : null;
        const out = [{ ...at(stepOut + DOORWAY.foot_m), y: null }, { ...at(DOORWAY.before_m), y: null }, { ...at(0), y }, { ...at(-DOORWAY.in_m), y }];
        out.door = 1;
        out.leaf = at(0);
        out.inward = ((Math.atan2(-o.e, -o.n) * 180) / Math.PI + 360) % 360;
        return out;
      },
      /** The dark of the doorway, drawn over the leaf from its hinge jamb, as wide as it swings. */
      setSwing(t) {
        this.swing = t;
        if (!mesh && t > 0.01) {
          doorwayMaterial ??= new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
          doorwayMaterial.name = 'house-door-doorway';
          const W = 2 * half, H = head;
          const pos = [0, 0, 0, W, 0, 0, W, H, 0, 0, 0, 0, W, H, 0, 0, H, 0];
          const col = [];
          for (let i = 1; i < pos.length; i += 3) { const g = 0.012 + 0.012 * (1 - pos[i] / H); col.push(g, g * 0.86, g * 0.72); }
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
          geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
          geo.computeBoundingSphere();
          mesh = new THREE.Mesh(geo, doorwayMaterial);
          mesh.name = `house-door-doorway:${row.id}`;
          mesh.userData.structure_id = way.structureId;
          const hinge = at(proud, -half);
          mesh.position.set(hinge.e, sillY(), -hinge.n);
          // Its +z out of the wall: (sin θ, cos θ) = (o.e, -o.n) in three's x, z.
          mesh.rotation.y = Math.atan2(o.e, -o.n);
          group.add(mesh);
        }
        if (mesh) {
          const eased = t * t * (3 - 2 * t);
          mesh.visible = eased > 0.01;
          mesh.scale.x = Math.max(0.01, eased);
          mesh.updateMatrixWorld(true);
        }
      },
    };
    doorwayById.set(row.id, way);
    doorways.push(way);
    return way;
  }

  const get = (id) => doors.find((d) => d.id === id) ?? null;
  function act(id, action) {
    const thing = typeof id === 'string' ? get(id) : id;
    if (!thing) return { ok: false, why: 'no such door' };
    const want = action === 'open' ? 'open' : 'closed';
    if (thing.state === want && !thing.running) return { ok: true, already: true };
    if (interactions) return interactions.act(thing, action);
    // No engine (a test): straight to the end of the swing.
    thing.setSwing(want === 'open' ? 1 : 0);
    thing.state = want;
    return { ok: true, started: action };
  }

  /** T-3557: layers that hang doors of their own (coach-house.js), swung, rebound and freed with these. */
  const attached = [];

  return {
    group,
    doors,
    get,
    /** T-3557: another door layer rides this one's frame: its update(dt), rebind(layer), dispose(). */
    attach(layer) {
      if (layer && !attached.includes(layer)) attached.push(layer);
      return layer;
    },
    /** T-3524: the doors drawn people open (the header): by id, and all of them. */
    passages,
    passage: (id) => passages.find((x) => x.id === id) ?? null,
    /** T-4321 (H36): the doorways of plain doors whose leaf the model draws (doorwayDrawn), each a
     *  passage as `passages` are; `plainDoors(files)` makes those of the doors files given, and
     *  `doorway(row)` that of one row (or null where its model draws no leaf and `bareDoors` did
     *  not take it, or it is hung). */
    doorways,
    doorway: (row) => doorwayFrom(row),
    plainDoors(files) {
      for (const file of [files].flat()) for (const s of file?.structures ?? []) for (const d of s.doors ?? []) doorwayFrom({ ...d, structure: s.structure });
      return doorways.length;
    },
    /** T-4321 (H36 leftover): and the doorways of the reconstructed entrances on bare walls of the
     *  doors files given (bareEntrance; 1812's, 1835's and 1904's), which `doorway(row)` then finds
     *  too. Where the structure's row has barrier cells (1904's), a front inside them is moved out. */
    bareDoors(files) {
      for (const file of [files].flat()) for (const s of file?.structures ?? []) {
        let fence;
        for (const d of s.doors ?? []) {
          if (!bareEntrance(d) || doorwayDrawn(d)) continue;
          fence ??= s.barrier ? createHouseBarriers([s]) : null;
          doorwayFrom({ ...d, structure: s.structure }, { bare: true, fence });
        }
      }
      return doorways.filter((x) => x.bare).length;
    },
    /** T-4440: hide (or show again) a door's dark vestibule while the house's own rooms stand behind
     *  it (interior-entry.js, a 1904 Prairie Avenue house held to walk into). True if one was found. */
    setVestibule(id, shown) {
      let found = false;
      group.traverse((o) => {
        if (o.name === `house-door-vestibule:${id}`) { o.visible = !!shown; found = true; }
      });
      return found;
    },
    /** T-3554: passages another layer hangs (back-yards.js's back doors), swung and found here
     *  with these. Each needs id, swing, holders, setSwing, hold, release, isOpen and way. */
    adopt(list) {
      for (const x of list ?? []) if (x?.id && !passages.some((y) => y.id === x.id)) {
        passages.push(x);
        offerPassage(x);
      }
      return passages.length;
    },
    /** One frame: each passage swings toward open while anyone holds it, else shut. */
    update(dt) {
      if (!(dt > 0)) return;
      for (const layer of attached) layer.update?.(dt);
      for (const list of [passages, doorways]) {
        for (const x of list) {
          const want = x.holders.size ? 1 : 0;
          if (x.swing === want) continue;
          const step = dt / PASSAGE_SWING_S;
          x.setSwing(want > x.swing ? Math.min(1, x.swing + step) : Math.max(0, x.swing - step));
        }
      }
    },
    open: (id) => act(id, 'open'),
    close: (id) => act(id, 'close'),
    /** The walk up to a door: [{ e, n, y }] (house-doors.js header). */
    path: (id, options) => get(id)?.path(options) ?? null,
    /** After the buildings layer is rebuilt (a detail switch): hang its leaf instead. */
    rebind(layer) {
      for (const entry of hung.values()) {
        const m = layer?.matrixOf?.(entry.plan.structureId);
        if (m) { entry.matrix.copy(m); entry.holder.matrix.copy(m); }
        if (!hangLeaf(entry, layer)) problems.push(`${entry.plan.id}: the rebuilt house carries no leaf to hang`);
        entry.thing.setSwing(entry.thing.swing);
      }
      for (const entry of openWays) { const m = layer?.matrixOf?.(entry.plan.structureId); if (m) entry.matrix.copy(m); }
      for (const [passage, key] of passageKeys) placePassageKey(key, passage);
      for (const a of attached) a.rebind?.(layer);
    },
    /** The leaf's geometry and materials are the buildings layer's, freed with it. */
    dispose() {
      for (const [passage, key] of passageKeys) {
        passage.release(visitorHold);
        if (interactions.get(key.id) === key) interactions.remove(key.id);
      }
      passageKeys.clear();
      group.traverse((o) => { if (o.isMesh && (o.name.startsWith('house-door-vestibule') || o.name.startsWith('house-door-doorway'))) o.geometry.dispose(); });
      vestibuleMaterial.dispose();
      doorwayMaterial?.dispose();
      for (const layer of attached.splice(0)) layer.dispose?.();
    },
  };
}
