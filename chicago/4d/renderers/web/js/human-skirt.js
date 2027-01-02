// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-skirt.js — hanging cloth hangs over the legs on the walk, never trousers in small.
 *
 * T-3472 made a woman's skirt one bell; T-3553 (Kevin: "no one should have their legs break
 * through their clothing") makes every hanging garment one: a frock coat's or a greatcoat's
 * skirts, a coachman's livery, a tailcoat's or a soldier's tails, an 1812 capote or shirt
 * tail, a blanket, a breechcloth, a girl's frock, as well as the women's skirts, aprons and
 * basques. The exporter skins them all to the pelvis and to each thigh and calf. Standing
 * that is right. On the walk each half follows its own leg, so the cloth parts like
 * trousers and the other knee or shin comes through it. Hanging cloth hangs from the waist
 * as one piece: the leading knee and shin push it forward and out, the hem comes after
 * with a little delay, the back trails, and the whole rides and sways with the hips.
 *
 * Which cloth: `garmentKind` sorts each leg-weighted garment as 'tube' (trousers, breeches,
 * stockings, leggings, boots: it is on its leg and keeps its own weights), 'hang' (it hangs
 * clear of the legs below the hips: by its piece name, or by the share of its low vertices
 * further than FAR_M from both legs' axes) or 'edge' (weighted to the legs only at the
 * hips: a bodice's or a waistcoat's lower edge, which rides the waist). A figure with no
 * hanging garment gets no bell. A coat (COAT_PIECE) takes the COAT style below.
 *
 * At bind, every hanging or edge garment of the figure gets its own copy of its skin weights (the positions,
 * normals and the rest stay shared with every other figure in the asset) and a skeleton
 * with N_PANELS procedural panels added under the pelvis: a waist bone at the skirt's own
 * waist at that angle round the body, and a hem bone below it at the knee. The cloth's
 * leg weights are taken off the thighs and calves and laid on the panels, by each
 * vertex's angle round the body (the two nearest panels) and its height (pelvis to the
 * waist bone over the hips, waist bone to hem bone across the knee). Each frame, after the
 * clip, the gait and the arm layers have posed the legs, it reads where the thighs, calves
 * and feet are (any leg pose: the baked walk, the gait layer's stride, a pose set by hand),
 * measures on 48 rays round the body how far each leg reaches past the cloth's rest
 * surface, and opens the panels just enough to hold every leg inside with MARGIN_M to
 * spare: the knee is taken by the waist bone, the shin and the toe by the hem bone. On top
 * of that contact, which is never late, the panels follow with a critically damped spring
 * (the hem slower than the waist), a push spreads to the neighbouring panels and moves the
 * whole bell a little, the hem trails with the pace, the bell hangs to gravity against
 * most of the pelvis's tilt and swings as a damped pendulum from the pelvis's own motion.
 *
 * Two cuts the parse makes are read here (T-3553 round 4). Frances Glessner's close walking
 * skirt (human-gown.js names it in the body's report) takes the CLOSE style: the legs hold it
 * out exactly as far as they reach, and nothing more (no push carried round, no cone, no shift
 * of the whole skirt, a little trailing, a 2 degree sway, a quick return), so mid-stride its hem
 * breaks over the leading foot and drops back instead of swinging fore and aft as a bell. A
 * frock coat's skirts with a centre-back vent (human-frockcoat.js) hang on panels turned half a
 * step, one each side of the vent, and below the vent's top each lip is carried by its own
 * side's panel mostly (VENT_PART): a leg pressing the back parts the vent, standing it hangs as drawn, lapped
 * at the top. A vertex the panels carry keeps its own weights' total (a parse pass may leave
 * one a byte off 255), so at rest it is exactly where the asset draws it.
 *
 * Bounds. Standing, legs where the asset was drawn, every panel is exactly at rest and
 * the skirt is the asset as drawn (the panels are then rigid with the pelvis, which is
 * what the cloth's own weights give with the legs at rest). When the life layer settles
 * the weight onto one leg and softens the other knee, the bell keeps hanging (the asset's
 * own weights carried the hem a few cm with that knee: the trousers in small). Seated, or
 * with a thigh raised past SEATED_DEG, the asset's own leg weights come back (a lap is the
 * legs' job): going over and back the weights blend over BLEND_S, through at most four
 * influences a vertex, from the moment the thigh crossed the line within the frame. The panels
 * open at most MAX_WAIST_M at the knee and MAX_HEM_M at the hem, and a leg opens them no faster
 * than OPEN_MS (the bell after the lap, and a figure's first timed frame, at once); the pendulum
 * swings at most PENDULUM.maxDeg, and stops on a leg standing where it was drawn (SWAY_STOP)
 * rather than the leg opening it. Nothing else on the body moves. (T-4310, People H25: the same
 * motion at 30, 60 and 120 Hz, tools/qa_human_cloth_weight.mjs.)
 *
 * Cost: SAMPLES leg samples (the shin and the foot as three sections each, so a shin lying
 * across the hem is caught), each tested on the rays it covers only when it has moved from
 * where it was drawn, and 2 x N_PANELS + 1 bone rotations, a figure a frame on the CPU:
 * about 28 us walking and 10 us standing (node, one core). On the GPU each driven garment skins with 16
 * more bones in its skeleton, the same four influences a vertex. No draw calls, no textures;
 * a copy of the skin weights (8 bytes a vertex) for each driven garment of each figure.
 * `maxLod` leaves the levels past it as the asset draws them.
 *
 * Deterministic: no randomness, the state is springs only, and it carries across a LOD
 * swap (`bind(scene)`, the panels' displacements are in metres). Reconstructed motion:
 * how a given skirt moved is not recorded; the bell, the push, the lag and the sway are
 * modelled from how heavy wool and cotton skirts behave (liberty to be recorded by the
 * lead with this file).
 */
import * as THREE from 'three';
import { sameSkeleton } from './human-skeletons.js';

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

export const N_PANELS = 8;     // panels round the body
const RAYS = 48;               // azimuths the legs are measured on
const ROWS = 30;               // heights of the cloth's rest profile
export const MARGIN_M = 0.016; // the cloth kept off the leg
export const DEPTH_UNDER_M = 0.12; // T-3553: under the hem, down to the ground, still under the skirt (`depth`)
const HANG = 0.6;              // share of the pelvis's tilt the bell takes out (it hangs)
const SWING_MAX = 25 * DEG;    // the most pelvis tilt the hang answers
const T_HIPS = 0.2;            // share of the length (waist to hem) over which pelvis gives way to the panels
const T_KNEE = 0.13;           // half the share over which the waist bone gives way to the hem bone
const FLARE = 0.35;            // below the knee a pushed panel keeps this much of its cone
const SPREAD = 0.45;           // a panel's push carried to its neighbours
// A coat's skirts, a tailcoat's or a soldier's tails, a shirt's tail, a blanket or a
// breechcloth is not a bell: heavier and stiffer cloth, cut close, that a leg pushes aside
// where it presses and that falls straight back. It carries little of a push round the body,
// keeps no cone and follows quicker than a skirt, so a walking man's coat does not flare
// like a dress.
export const COAT = Object.freeze({ spread: 0.12, flare: 0, omega: Object.freeze({ waist: 26, hem: 18 }), trail: 0.4 });
const COAT_PIECE = /^(coat|tailcoat|tails?|livery|shirt|blanket|breechcloth|sash|turnbacks?)$/;
// T-3553 round 4. A close walking skirt of 1904 (Frances Glessner's gored skirt, taken in at
// parse by human-gown.js, which names it in its report on the body) is not a bell either: its
// cloth lies near the legs from the knee down, so a leg pushes it aside where it presses and it
// falls straight back with the leg, rather than standing out and swinging after it. The legs
// still hold it out exactly as far as they reach (the contact below is unchanged): what goes is
// what a bell adds to that, the push carried round to the next panels, the cone, the whole
// skirt following the mean push, most of the trailing and the pendulum's sway, and the slow
// return. In the Easter crowds on Fifth Avenue (1904) the women's hems break forward over the
// leading foot and drop back, without the bell's swing fore and aft.
export const CLOSE = Object.freeze({ spread: 0.12, flare: 0, omega: Object.freeze({ waist: 30, hem: 24 }), trail: 0.4, swingDeg: 2, backSpread: 0.85 });
// T-3553 (the owner, 2026-12-05, on iPhone, following Sarah Grey down Prairie Avenue: "when
// women walk away from you their butt cheeks flash in and out of their clothing"). Behind, the
// close skirt is drawn taut across the seat: a thigh swinging back under it pushes the whole back
// out, not the one panel over that thigh. With the close style's small spread each leg in turn
// stood one back panel out 10 to 20 degrees while its neighbour stayed in, and from behind the
// two read as cheeks rising and falling through the cloth, a crease between them. So between
// panels both behind the hips (BACK_COS: within 60 degrees of the middle of the back) a close
// skirt's waist bones carry `backSpread` of the push across; its hem bones keep the small spread,
// so the hem still breaks over each foot.
export const BACK_COS = -0.5;
// T-3553 round 4. A frock coat's skirts cut with a centre-back vent (human-frockcoat.js splits
// the skirts up the back at parse, lapped at the top, a little apart at the hem): the two halves
// are two panels at the vent, so a leg pressing the back parts them, as a frock coat's skirts
// part at the vent mid-stride, and standing they hang as drawn. For such a coat the panels are
// turned half a step round the body, so one hangs each side of the vent, and below the vent's
// top each lip is carried mostly by its own side's panel (VENT_PART of the way, fading in over
// VENT_FADE_M under the top, where the cloth is whole and lapped): the halves part, and each
// still keeps a little of the other's motion, as two lapped halves of one cloth do. Other coats' vents (lapped shut at parse by
// human-coat.js closeVents) are not cut and keep the panels as they were.
const VENT_SKIRT = /(^|_)frock_coat_skirts$/;
export const VENT_FADE_M = 0.08;  // under the vent's top, over which its lips come apart
export const VENT_PART = 0.7;     // how far each lip goes over to its own side's panel
const VENT_NEAR_M = 0.04;         // a vent's open edges lie this near the middle of the back
const SHIFT = 1.2;             // the whole bell follows the mean push this much (a closed one)
const OPEN_GAP = 140 * DEG;    // a garment with a gap wider than this round the body is open
const TRAIL = { perMS: 0.022, max: 0.035 }; // the hem trails with the pace (m per m/s)
const OMEGA = { waist: 16, hem: 9, pace: 4 }; // critically damped springs (1/s)
// T-4310 (People H25): a thigh raised onto a stair or a bench (45 to 70 degrees, short of SEATED_DEG)
// puts its knee 35 to 40 cm out in front of the hips, high on the cloth where the waist bone's share is
// small: at 0.32 / 0.45 the panels stopped short and the knee came 6 to 15 cm through the front of a
// skirt, a frock coat or a breechcloth (tools/qa_human_cloth_weight.mjs, stairs and bench). These are
// only the bounds; the legs still open the cloth no further than they reach. The waist bone's is where
// its line is aimed at Q's height, not how far Q goes: at 0.6 the Potawatomi man's front panels turned
// 59 degrees out at most, and sitting down the breechcloth came 5 cm through at 65 degrees
// of thigh (0.8 aims the line 64 degrees out at most).
export const MAX_WAIST_M = 0.8, MAX_HEM_M = 0.45;
// T-4310: how fast a leg may open the cloth (m/s, radially at the knee's and the hem's bone). Contact
// was never late, so a push that came on in one frame (a leg starting to move against cloth drawn
// close over it, the cloth swinging back onto a standing leg) moved the hem 3 to 5 cm in that frame
// at any rate: a pop. Now the cloth goes out as fast as a leg swings, a frame or two behind at most.
export const OPEN_MS = 3;
const OPEN_TURN_MAX = 4;      // T-4310: the most the waist bone's aim may outrun OPEN_MS for its turn (pose)
// T-4310: sitting down or standing up, the cloth goes over from the panels' weights to the asset's own
// (the lap) over this long, not in one frame (the hem jumped 20 to 35 cm in a frame at the switch).
export const BLEND_S = 0.4;
export const PENDULUM = Object.freeze({ omega: 4.2, zeta: 0.35, length: 0.7, maxDeg: 5, maxAccel: 6 });
// T-4862: a sudden halt can give the cloth up to one 30 Hz frame of
// braking at maxAccel. Deliver the same impulse over several shorter frames.
const STOP_IMPULSE = PENDULUM.maxAccel / 30;
export const SEATED_DEG = 70;  // a thigh raised past this: sitting, the asset's own weights
const STAND_DEG = 55;          // and back below this
// T-3553 round 10 (the people review of 27 December, six roles sat on boxes: John Glessner's frock
// coat skirts, Philip Peck's tails and the 1812 private's tails vanished seated). Sitting, the asset's
// own weights (the lap) carry everything below the hips with the thighs: a coat's back, weighted to
// the thighs, swings down and forward under the hips with them, 20 cm into the seat (the tails all
// but entirely, John's skirts half), and the front, weighted between the pelvis and a thigh turned 86
// degrees, folds in to the thigh (all 700 of John's front points come nearer the thigh's axis, 4 cm on
// the mean) and goes under the trousers. A woman's skirt went 58 cm into the seat behind her.
// Sat on a seat by a posture (human-life.js `bench`, `bench_feet`, `sit`), the cloth now drapes
// instead (`seat` in apply): what lies over the thighs (in front of LAP.z, round 11) rides each
// thigh and, below the knee, each shin, rigidly, so it stays on the lap and does not fold in; the rest
// (the back and the sides) hangs from the waist with the pelvis down to the seat, SEAT.under under the
// hip joints (crowd.js and fair-sitters-1933.js sit people with the hip that far over the seat), lies
// back along the seat (one turn for every panel, so neighbours never blend two turns), and past the
// seat's back edge, SEAT_REACH[kind] behind the hips, hangs straight down (squashed to stop short of
// the ground under the feet if it is longer than the seat is high). Bones: two more per panel under
// the pelvis (`skirt_lay_k`, `skirt_drop_k`), posed each frame while sitting; the weights for it are
// made the first time the figure sits (8 bytes a vertex). A figure seated with no posture (a driver
// on his box, a rider in the saddle, a passenger) keeps the asset's own lap: their seats are their
// vehicles'. Reconstructed drape: the seat's depth is not known, SEAT_REACH is a bench's or a box's.
// T-3553 round 12 (the people review of 27 December, dev with #3398, seen from the side and behind): the
// coat tails and backs lay 3 to 5 cm over the review's box and stood 7 to 15 cm out past its back edge, a
// flat tongue in the air, before they hung down. The box's back is 0.26 m behind the hips (its top is the
// town's seat, SEAT.under under them), so SEAT_REACH is 0.28 (was 0.31), and what stood off the fold's line
// is pressed to SEAT.press of it, over the seat and out from its back (poseSeat). Reconstructed: a real
// bench may be deeper; then the fall is inside it, out of sight.
export const SEAT = Object.freeze({ under: 0.09, cloth: 0.006, band: 0.03, crease: Object.freeze([0.03, -0.07]), knee: 0.04, press: 0.3 });
export const SEAT_REACH = Object.freeze({ bench: 0.28, bench_feet: 0.28, sit: Infinity });
// T-4743 (People H23 follow-up; reviews of rounds 10 to 13, clothing/six-roles-seated: Frances Glessner
// keeps her standing silhouette seated, the review's box showing beside her skirt from the front and
// the side). Every panel's cloth turned back along the seat: a skirt cut close at the hip (her gored
// skirt, the 1812 gowns, a girl's frock) lay back along the seat no wider than her hips and fell only
// past its back edge, so a narrow seat's sides and front corners stood bare beside it, 806 cm2 of the
// review's box seen beside her from the side (Node, tools/test_seated_skirt_spill_t4743.mjs). Now, on a
// seat that says where its side edges are (`seat` in apply as { reach, side }: the side edge `side`
// metres out from the middle of the hips; humans.js setPosture's `seat` option), a skirt's cloth (not a
// coat's: tails, a frock coat's skirts and a blanket keep turning back, as reviewed in round 12) lies
// out along the seat the way its panel faces, level and outward from the hips (the back panels straight
// back as before, the sides out to the side), and falls at whichever edge it meets first, the back
// (reach) or the side. A seat named only by its posture (`bench`, `bench_feet`: the town's benches and
// bleachers, long, with no edge beside the sitter) keeps the round 10 drape, which lies back along the
// seat and falls only past its back. Round 14's picture runs: starting the seat cloth at her sides further
// forward than LAP.z at every height pulled the cloth off the outside of the thigh by the hip, skin
// showing in six-roles-seated-frances-side-close; SEAT_SPILL.fwd moves only what hangs lower than the fall.
// The fall at a side edge hangs this far out past it (as SEAT_REACH stands 1 cm past the box's back).
export const SEAT_SIDE_CLEAR_M = 0.01;
// T-4743 round 14 (the review of run 53147207411): the drape above still left the box's side face bare in
// front of the side fall, under the thigh (a brown triangle in six-roles-seated-frances-side-close), tore
// at the seat's back corners and stood out in a shelf past the seat's sides (Mary Reynolds, seated-back).
// `least`: the shortest length the fall starts under the fold (seatPlan's Lg; at 5 cm, about the fall's band,
// the cloth between the seat and the fall stood in the air over the seat's back, the box showing through
// slits in Mary Reynolds's drape: run 53190789719, six-roles-seated-frances-back-quarter); `fwd`, `gate`: how much
// further forward than LAP.z the cloth at her sides is seat cloth, and over what height (at rest) that
// comes in, about where the fall starts (seatWeights); `ahead`: how far forward (against 1 out) a panel
// facing more out than forward lies (seatPlan): straight out, the fall at the seat's side began at the
// front-side panel's own place, short of the seat's front corner, and the box's side showed in a wedge
// between it and the cloth down the thigh (run 53190789719, six-roles-seated-frances-side-close); `corner`: a panel whose far edge is no more than
// this many times as far as its near one falls past the far one too (seatPlan). `lift`: how much higher the
// cloth lies on the seat (poseSeat; the lay's line over the seat): laid out this way, the cloth at the fold's
// ring lay 2 mm under the seat's top to 5 mm over it (dev: 3 to 12 over), and the box's top showed through
// in wedges behind her (Mary Reynolds, run 53207412722, six-roles-seated-frances-back-quarter).
export const SEAT_SPILL = Object.freeze({ least: 0.1, fwd: 0.3, gate: 0.08, corner: 1.35, ahead: 0.5, lift: 0.006 });
// T-4743 round 15 (the reviews of round 14's run 53207412722 against dev: the box no longer shows, but seated
// on it Frances Glessner is still a box wrapped in cloth: a squared block at her side at the seat's height
// from the front, and from behind a flat shelf at the seat's top, wider than her, with vertical sides). The
// cloth lay level out to the seat's edge and hung straight down from it (its own flare pressed to SEAT.press
// of it, 3 to 5 cm over the whole fall), so the seat's top corner and its straight sides were the skirt's.
// Now on a seat with side edges a skirt rounds over the edge and falls with its own flare:
// `round`: the cloth lies this much over the seat (in place of `lift`) and hangs this much out past the edge,
// and goes from the one to the other over twice that along the cloth (seatWeights), a rounded corner about
// the seat's edge rather than a square one on it; `flare`: the share of the skirt's own widening below the
// fall's top (its radius at rest, seatPlan) that the fall keeps, out from the edge (round 14: SEAT.press,
// 0.3). Frances at her finest level, 30 cm under the seat's top against 5 cm under it, the least of her sides
// and back: dev 21 mm further out, the first picture run (flare 1) 74, now 32 (tools/test_seated_skirt_spill_t4743.mjs, Node).
export const SEAT_ROUND = Object.freeze({ round: 0.03, flare: 0.35 });
// T-4743 round 15, the second picture run (the review of the first run, 53285713150: the fall's full flare made a bell
// below the knees from the front, wider than dev, and Mary Reynolds's skirt and apron a trapezoid, a shelf over
// a box from behind): the fall keeps SEAT_ROUND.flare of its own widening (round 14: 0.3; the first run: all of
// it), so it falls close to the seat below the rounded edge.
// And the fall's widening is taken back by a shear, not a squash: each panel's fall leans in by (1 - flare)
// of its slope at rest (plan.slope: how much further out its hem stands than its top, per metre down), so what
// lies at one height moves together. The squash along the way the cloth lies (round 14's SEAT.press, and the
// first run's) pressed the gap between the layers with it, an apron 7 to 10 mm over the skirt at rest within
// 3 mm of it at the seat's side, where the skirt came through the apron: the black slit and the grey flap at
// the back edge of Mary Reynolds's apron (six-roles-seated-frances-side-close, rounds 13 to 15) and a strip at
// its side (seated-above).
// T-3553 round 11 (the MacBook check of 27 December, John Glessner on the review's box: "standing, it
// reaches the knee; seated, it stops at the top of the thigh and flares out at the side"; the review:
// Frances Glessner keeps her standing silhouette, the box beside her skirt). Round 10's lap took the
// cloth within 65 degrees of the front on the thighs rigidly, so what stood in front of a thigh by d lay
// d over it: John's coat 7 to 9 cm over his thighs at the hem, a shelf, and Frances's skirt a tent 20 cm
// over her knees that fell from there as she stood. Between 65 and 85 degrees it blended that ride
// forward along the thigh with the seat's turn back, which put the coat's sides half way, sticking out
// level at the hip: the flare. Now (LAP):
// - the lap is what stands in front of the seat's line at rest (Z, the figure frame, over LAP.z), not an
//   angle: the coat's sides ride the thigh down its outer side to the seat, and the turn back along the
//   seat takes only what is behind the hips, where the two ways meet at the seat's height;
// - the cloth comes down onto the thighs: each point is lowered (two more bones a leg, the thigh's and
//   the shin's, set LAP.drop back at rest, so a share of them lowers it that share of LAP.drop) until the
//   innermost cloth there lies LAP.margin over the leg (its girth, trousers and all) where it is over the
//   thigh, and, past the thigh's side, falls off it at LAP.slope down to the seat; below the knee, the
//   shin's, by as much as at the knee, so a long skirt falls from the knees, as wide as it stood, and the
//   layers keep their order (an apron over a skirt is lowered with it, by the same);
// - what the lap shares (LAP.edge behind LAP.z) and reaches no more than LAP.over past the seat's edge
//   lies on along the seat rather than falling past the edge, so a coat's side at its hem, going forward
//   with the thigh and back on the seat at once, lies on the seat instead of cutting down through it.
// Reconstructed: how far cloth lies off a thigh and how a skirt falls from it is not recorded.
// T-4718: the knee's band (seatWeights): where the cloth has no row within SEAT.knee below the knee, the
// band reaches down to its first row below (up to `reach`), centred `shift` of that gap under the knee, so
// that row rides up over the knee's front (fully once the gap is `ease` past SEAT.knee); the cloth on the
// knee's half-bend bone stands `clear` further off the leg than the lap's.
// `front`, `side`: the rows looked at are those in front of the knee (Z over `front`) within `side` of it across.
export const LAP_KNEE = Object.freeze({ reach: 0.12, shift: 1.4, ease: 0.01, front: 0.15, side: 0.06, clear: 0.02 });
export const LAP = Object.freeze({ z: Object.freeze([-0.065, -0.035]), slope: 1, margin: 0.01, drop: 0.4, edge: 0.03, over: 0.1 });
const SEAT_LAY_M = 0.2;
export const SEAT_DEG = Object.freeze([30, 25]); // thigh raise onto a seat: the drape starts, and goes back
export const SEAT_BLEND_S = 0.7; // over this (the legs take about a second to sit)
const NEED_MIN = 0.002;        // a push under 2 mm is no push
// T-4310: a leg that has not moved and stands past this far into the swinging bell stops its swing
// rather than opening it, at up to SWAY_STOP (1/s), in full once it is SWAY_FULL_M further in (by
// how far, not whether, so the same swing stops alike at any rate).
const SWAY_HIT_M = 0.004, SWAY_STOP = 12, SWAY_FULL_M = 0.005;
// T-4456: solve()'s hand-off from the waist bone to the hem bone, by the hem's share of a sample
// over the waist's (it was a step at 0.5), and the least share a bone takes a sample with.
const HAND_OFF = Object.freeze([0.35, 0.65]);
const GAIN_MIN = 0.05;
// T-4456: how many times as far as a leg sample has moved from where it stood it may push the cloth
// (measure). 1 kept the coat tails too close on the stride (test_human_coat's vent); 8 does not.
const PUSH_PER_MOVED = 8;
const LEGS = ['thigh_l', 'thigh_r', 'calf_l', 'calf_r'];
const NEEDED = ['pelvis', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'];
const SIDES = ['l', 'r'];
// Where on each leg the cloth is tested: along the thigh, the shin and the foot.
const ALONG = Object.freeze({ thigh: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1], calf: [0.04, 0.15, 0.35, 0.55, 0.75, 0.92, 1], foot: [0.5, 1] });
// Each place on the shin and foot is tested as a ball, by three level sections of it: at its
// centre (the leg's whole girth) and above and below it (a shin swung back under a short
// skirt or a coat's skirts lies nearly level, and its calf reaches up into the cloth over it
// by its girth, where the cloth may be narrower). Offset up, share of radius. A thigh hangs
// near upright under the cloth, and its sections are its centre's.
const SECTIONS = Object.freeze([[0, 1], [0.6, 0.8], [-0.6, 0.8]]);
const CENTRE = Object.freeze([SECTIONS[0]]);
const SAMPLES = 2 * (ALONG.thigh.length + SECTIONS.length * (ALONG.calf.length + ALONG.foot.length));

const materialName = (m) => (Array.isArray(m.material) ? m.material[0] : m.material)?.name ?? '';
const isSkin = (m) => materialName(m).split('__')[0] === 'skin';
const isShoe = (m) => /^footwear/.test(materialName(m));

const legWeighted = new WeakMap(); // source geometry -> bool (shared by every figure in the asset)
const owned = new WeakMap();       // a driven mesh -> its record here (the asset's geometry, our copy)
function hasLegWeights(mesh) {
  const g = owned.get(mesh)?.origGeometry ?? mesh.geometry;
  if (legWeighted.has(g)) return legWeighted.get(g);
  const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, bones = (owned.get(mesh)?.origSkeleton ?? mesh.skeleton)?.bones ?? [];
  let found = false;
  if (si && sw) {
    const leg = new Set(bones.map((b, i) => (LEGS.includes(b?.name) ? i : -1)).filter((i) => i >= 0));
    for (let i = 0; i < si.count && !found; i++) for (let c = 0; c < 4; c++) if (leg.has(si.getComponent(i, c)) && sw.getComponent(i, c) > 0.01) { found = true; break; }
  }
  legWeighted.set(g, found);
  return found;
}

// T-3553: which garments hang from the waist and which follow a leg. A tube round one leg
// (trousers, breeches, pantaloons, overalls, stockings, leggings, garters, boot shafts) is
// the leg's own and stays on it, as the asset draws it. Cloth that hangs below the hips
// round or between the legs (a skirt, a petticoat, a frock or livery coat's skirts, a
// tailcoat's or a soldier's tails and turnbacks, a jacket's basque, an apron, a shirt's
// tail, a blanket, a breechcloth, a sash's ends) hangs from the waist and only gives way
// to the legs. Cloth weighted to the legs only at the hips (a coat's, waistcoat's,
// bodice's or shirt's lower edge, a belt) rides the waist with the hanging cloth sewn to
// it. The piece's name says it where it can; otherwise its shape: hanging cloth stands well
// off both legs, a tube never does (measured on every body in the town: tubes at most 5 %
// of their low vertices more than 13 cm from a leg's axis, hanging cloth 18 % or more).
const TUBE = /^(trouser|breech(es)?$|pantaloon|overall|stocking|legging|garter|boot|shaft|gaiter)/;
const HANGS = /^(skirt|tail|basque|apron|petticoat|blanket|breechcloth|turnback|gown|frock|sash|selvage|wrap|flap)/;
export const FAR_M = 0.13;      // a hanging vertex stands this far off both legs' axes (per 0.85 m of leg)
export const FAR_SHARE = 0.12;  // and this share of a garment's low vertices does
const LOW_M = 0.1;              // low: this far under the hips (per 0.85 m of leg)
const ADULT_LEG_M = 0.85;
const kinds = new WeakMap();    // source geometry -> { kind, low }

/** A garment's piece name, without the body's id and the level. */
function pieceName(mesh, assetId) {
  let n = mesh.name ?? '';
  if (assetId && n.startsWith(`${assetId}_`)) n = n.slice(assetId.length + 1);
  return n.replace(/_lod\d*$/, '');
}
const tokens = (name) => name.toLowerCase().split(/[_\s.-]+/).filter(Boolean);

/**
 * What a garment does over the legs: 'hang', 'tube', 'edge' (weighted to the legs only at the
 * hips), 'ride' (sewn on the hanging cloth below the hips, weighted to the pelvis alone), or
 * null (skin, a shoe, or nothing on the legs). Cached per shared geometry.
 */
export function garmentKind(mesh, assetId = null) {
  const rec = owned.get(mesh), g = rec?.origGeometry ?? mesh.geometry, sk = rec?.origSkeleton ?? mesh.skeleton;
  if (kinds.has(g)) return kinds.get(g);
  let out = { kind: null, low: Infinity, length: 0, count: 0 };
  if (sk && !isSkin(mesh) && !isShoe(mesh) && hasLegWeights(mesh)) out = classify(mesh, g, sk, assetId);
  else if (sk && /^garment/.test(materialName(mesh))) out = rides(g, sk, mesh.bindMatrix);
  kinds.set(g, out);
  return out;
}
function classify(mesh, g, sk, assetId) {
  const index = new Map(sk.bones.map((b, i) => [b?.name, i]));
  if (!NEEDED.every((n) => index.has(n))) return { kind: null, low: Infinity, length: 0, count: 0 };
  const Ip = sk.boneInverses[index.get('pelvis')];
  const at = (n) => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(Ip).multiply(sk.boneInverses[index.get(n)].clone().invert()));
  const hip = { l: at('thigh_l'), r: at('thigh_r') }, knee = { l: at('calf_l'), r: at('calf_r') }, ankle = { l: at('foot_l'), r: at('foot_r') };
  const O = hip.l.clone().add(hip.r).multiplyScalar(0.5);
  const U = O.clone().sub(ankle.l.clone().add(ankle.r).multiplyScalar(0.5));
  const leg = (hip.l.distanceTo(ankle.l) + hip.r.distanceTo(ankle.r)) / 2, scale = leg / ADULT_LEG_M;
  U.normalize();
  const M = new THREE.Matrix4().copy(Ip).multiply(mesh.bindMatrix);
  const pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const legIdx = new Set(LEGS.map((b) => index.get(b)));
  const v = new THREE.Vector3(), d = new THREE.Vector3(), ab = new THREE.Vector3();
  const segDist = (p, a, b) => { ab.subVectors(b, a); const t = clamp(d.subVectors(p, a).dot(ab) / ab.lengthSq(), 0, 1); return d.copy(a).addScaledVector(ab, t).distanceTo(p); };
  let low = 0, far = 0, least = Infinity, top = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(M);
    const h = d.subVectors(v, O).dot(U);
    least = Math.min(least, h);
    let w = 0; for (let c = 0; c < 4; c++) if (legIdx.has(si.getComponent(i, c))) w += sw.getComponent(i, c);
    if (w > 0.01) top = Math.max(top, h);
    if (w <= 0.01 || h > -LOW_M * scale) continue;
    low++;
    let near = Infinity;
    for (const s of SIDES) near = Math.min(near, segDist(v, hip[s], knee[s]), segDist(v, knee[s], ankle[s]));
    if (near > FAR_M * scale) far++;
  }
  const words = tokens(pieceName(mesh, assetId)), material = materialName(mesh);
  const tube = words.some((t) => TUBE.test(t));
  let kind;
  if (!low) kind = tube || /^garment_lower/.test(material) ? 'tube' : 'edge';
  else if (tube) kind = 'tube';
  else kind = words.some((t) => HANGS.test(t)) || far / low >= FAR_SHARE ? 'hang' : 'tube';
  return { kind, low: least, length: top - least, count: low };
}

// T-3553: cloth sewn onto the hanging cloth below the hips but skinned to the pelvis alone (a
// maid's apron bow and its tails, a cook's apron ties): standing it lies on the skirt, but on
// the walk the bell opens out under it and the skirt comes through it. It is 'ride': driven
// with the panels by where it lies, as the cloth under it is, but never a garment the legs
// are measured against. A rigid thing on a belt (a scabbard, a cartridge box) is an
// accessory, not a garment, and keeps its own weights.
function rides(g, sk, bindMatrix) {
  const none = { kind: null, low: Infinity, length: 0, count: 0 };
  const index = new Map(sk.bones.map((b, i) => [b?.name, i]));
  if (!NEEDED.every((n) => index.has(n))) return none;
  const Ip = sk.boneInverses[index.get('pelvis')];
  const at = (n) => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(Ip).multiply(sk.boneInverses[index.get(n)].clone().invert()));
  const hip = { l: at('thigh_l'), r: at('thigh_r') }, ankle = { l: at('foot_l'), r: at('foot_r') };
  const O = hip.l.clone().add(hip.r).multiplyScalar(0.5);
  const U = O.clone().sub(ankle.l.clone().add(ankle.r).multiplyScalar(0.5));
  const scale = ((hip.l.distanceTo(ankle.l) + hip.r.distanceTo(ankle.r)) / 2) / ADULT_LEG_M;
  U.normalize();
  const M = new THREE.Matrix4().copy(Ip).multiply(bindMatrix), pos = g.attributes.position, v = new THREE.Vector3();
  let low = 0, least = Infinity;
  for (let i = 0; i < pos.count; i++) {
    const h = v.fromBufferAttribute(pos, i).applyMatrix4(M).sub(O).dot(U);
    least = Math.min(least, h);
    if (h < -LOW_M * scale) low++;
  }
  return low ? { kind: 'ride', low: least, length: 0, count: low } : none;
}

/**
 * The hanging cloth of a figure, and every garment that must move with it, or null when
 * nothing hangs below its hips (trousers alone). `skirt` is the main hanging garment (the longest, waist to hem, and fullest),
 * `hanging` all of them (the legs are kept inside every one), `driven` those and the
 * garments sewn to them at the waist; `tubes` stay on the legs.
 */
export function skirtMeshes(scene) {
  return finish(skirtMeshSteps(scene));
}

// The close rig still binds synchronously. The crowd owns a private clone
// and may pause between garment pieces without exposing half a binding.
function finish(steps) {
  for (;;) { const step = steps.next(); if (step.done) return step.value; }
}

function* skirtMeshSteps(scene) {
  const all = [];
  scene?.traverse((o) => { if (o.isSkinnedMesh && o.skeleton) all.push(o); });
  const assetId = scene?.userData?.chicago4d_human?.asset_id ?? null;
  const kind = new Map();
  for (const m of all) { kind.set(m, garmentKind(m, assetId)); yield; }
  // T-3553: a blanket cut as a sheet hung from the shoulders (its export's mark, human-pattern.js
  // shapedAsWorn) goes with the shoulders and arms it was skinned to, not with a skirt's panels.
  for (const m of all) if (/^cut_worn/.test(m.userData?.pattern ?? '')) kind.set(m, { kind: null, low: Infinity, length: 0, count: 0 });
  const hanging = all.filter((m) => kind.get(m).kind === 'hang');
  if (!hanging.length) return null;
  // The longest (within a fifth) and the fullest of them: a coat's skirts, not its turnbacks.
  const longest = Math.max(...hanging.map((m) => kind.get(m).length));
  const skirt = hanging.filter((m) => kind.get(m).length >= 0.8 * longest).reduce((a, m) => (kind.get(m).count > kind.get(a).count ? m : a));
  const driven = all.filter((m) => ['hang', 'edge', 'ride'].includes(kind.get(m).kind));
  const tubes = all.filter((m) => kind.get(m).kind === 'tube');
  return { skirt, hanging, driven, tubes, body: all.find(isSkin) ?? null };
}

const bindings = new WeakMap(); // scene -> its binding (kept while the scene is parked)

/** A critically damped spring on x (and v) toward `target`. */
function spring(x, v, i, target, omega, dt) {
  const d = x[i] - target, e = Math.exp(-omega * dt), temp = (v[i] + omega * d) * dt;
  v[i] = (v[i] - omega * temp) * e;
  x[i] = target + (d + temp) * e;
}

/**
 * Build the panels on one body. Returns the binding, or null when the body has no skirt or
 * not the contract's leg bones.
 */
function* makeBindingSteps(scene, found) {
  if (!found) return null;
  const { skirt, hanging, driven, body } = found;
  const sk = skirt.skeleton, index = new Map(sk.bones.map((b, i) => [b.name, i]));
  if (!NEEDED.every((n) => index.has(n))) return null;
  const bone = (n) => sk.bones[index.get(n)];
  const pelvis = bone('pelvis');
  // The bind pose in the pelvis's own frame (P), from the inverse bind matrices: the
  // figure may already be posed by its clip.
  const Ip = sk.boneInverses[index.get('pelvis')];
  const inP = (n) => new THREE.Matrix4().copy(Ip).multiply(sk.boneInverses[index.get(n)].clone().invert());
  const at = (n) => new THREE.Vector3().setFromMatrixPosition(inP(n));
  const hip = { l: at('thigh_l'), r: at('thigh_r') }, knee = { l: at('calf_l'), r: at('calf_r') }, ankle = { l: at('foot_l'), r: at('foot_r') };
  const ball = { l: index.has('ball_l') ? at('ball_l') : null, r: index.has('ball_r') ? at('ball_r') : null };
  // The figure's frame in P: up from the ankles to the hips, left from the right hip to the left.
  const O = hip.l.clone().add(hip.r).multiplyScalar(0.5);
  const U = O.clone().sub(ankle.l.clone().add(ankle.r).multiplyScalar(0.5)).normalize();
  const Lf = hip.l.clone().sub(hip.r); Lf.addScaledVector(U, -Lf.dot(U)).normalize();
  const Fw = new THREE.Vector3().crossVectors(Lf, U).normalize();
  const toF = (p, out) => { const x = p.x - O.x, y = p.y - O.y, z = p.z - O.z; out[0] = x * Lf.x + y * Lf.y + z * Lf.z; out[1] = x * U.x + y * U.y + z * U.z; out[2] = x * Fw.x + y * Fw.y + z * Fw.z; return out; };
  const fromF = (X, y, Z) => O.clone().addScaledVector(Lf, X).addScaledVector(U, y).addScaledVector(Fw, Z);
  // The pelvis's bind rotation in its parent (for the hang).
  const parentIdx = pelvis.parent?.isBone ? index.get(pelvis.parent.name) : undefined;
  const pelvisBindQ = new THREE.Quaternion();
  if (parentIdx !== undefined) new THREE.Matrix4().copy(sk.boneInverses[parentIdx]).multiply(Ip.clone().invert()).decompose(new THREE.Vector3(), pelvisBindQ, new THREE.Vector3());
  else pelvisBindQ.copy(pelvis.quaternion);
  const upParent = U.clone().applyQuaternion(pelvisBindQ);

  // Each driven mesh's vertices in the figure frame, at bind.
  const meshes = [];
  for (const mesh of driven) {
    yield;
    const msk = mesh.skeleton, mIndex = new Map(msk.bones.map((b, i) => [b.name, i]));
    const Ipm = msk.boneInverses[mIndex.get('pelvis')];
    const M = new THREE.Matrix4().copy(Ipm).multiply(mesh.bindMatrix);
    const pos = mesh.geometry.attributes.position, n = pos.count, F = new Float32Array(n * 3), v = new THREE.Vector3(), f = [0, 0, 0];
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(M); toF(v, f); F[i * 3] = f[0]; F[i * 3 + 1] = f[1]; F[i * 3 + 2] = f[2]; }
    const si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight;
    const legW = new Float32Array(n);
    const legIdx = new Set(LEGS.map((b) => mIndex.get(b)));
    for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) if (legIdx.has(si.getComponent(i, c))) legW[i] += sw.getComponent(i, c);
    meshes.push({ mesh, F, legW, n, Ipm, mIndex });
  }
  yield;
  // The hanging cloth, every layer of it (a coat's skirts over a waistcoat's, an apron over
  // a skirt, a blanket over a shirt's tail and a breechcloth): the legs stay inside them all.
  // The longest of them sets the bell's length, from the top of the cloth the legs carried
  // to its hem, and where the panels hang.
  const hangs = meshes.filter((m) => hanging.includes(m.mesh)), S = meshes.find((m) => m.mesh === skirt);
  let yTop = -Infinity, yHem = Infinity;
  for (let i = 0; i < S.n; i++) { const y = S.F[i * 3 + 1]; if (S.legW[i] > 0.01) yTop = Math.max(yTop, y); yHem = Math.min(yHem, y); }
  const kneeY = (toF(knee.l, [0, 0, 0])[1] + toF(knee.r, [0, 0, 0])[1]) / 2;
  const len = yTop - yHem;
  if (!(len > 0.12)) return null;
  const tMid = clamp((yTop - kneeY) / len, 0.35, 0.7);
  const yMid = yTop - tMid * len;
  const tB0 = tMid - T_KNEE, tB1 = tMid + T_KNEE, tA = Math.min(T_HIPS, tB0 - 0.02);
  const wA = (t) => smooth(t / tA), wB = (t) => smooth((t - tB0) / (tB1 - tB0));

  // The cloth's rest surface: least and mean radius on RAYS x ROWS cells.
  const dy = len / (ROWS - 1), cells = RAYS * ROWS;
  // The cloth's rest surface at each cell: the longest garment's, or a layer worn under it
  // (a shirt's tail or a breechcloth under a blanket), whichever is innermost there, since
  // that is the one a leg would come through first. A layer over it (an apron) is left out.
  const rMin = new Float32Array(cells).fill(Infinity), rSum = new Float32Array(cells), rN = new Uint16Array(cells);
  const cellAt = (X, y, Z) => {
    const row = Math.round((y - yHem) / dy); if (row < 0 || row >= ROWS) return -1;
    return row * RAYS + ((Math.round(Math.atan2(X, Z) / TAU * RAYS) % RAYS) + RAYS) % RAYS;
  };
  const cellOf = (H, i) => cellAt(H.F[i * 3], H.F[i * 3 + 1], H.F[i * 3 + 2]);
  for (let i = 0; i < S.n; i++) {
    const c = cellOf(S, i); if (c < 0) continue;
    const r = Math.hypot(S.F[i * 3], S.F[i * 3 + 2]);
    rMin[c] = Math.min(rMin[c], r); rSum[c] += r; rN[c]++;
  }
  for (const H of hangs) {
    yield;
    if (H === S) continue;
    const own = new Float32Array(cells).fill(Infinity);
    for (let i = 0; i < H.n; i++) { const c = cellOf(H, i); if (c >= 0) own[c] = Math.min(own[c], Math.hypot(H.F[i * 3], H.F[i * 3 + 2])); }
    let under = 0, over = 0;
    for (let c = 0; c < cells; c++) if (own[c] < Infinity && rMin[c] < Infinity) { if (own[c] < rMin[c] - 0.002) under++; else over++; }
    if (!(under > over)) continue;
    // T-4310: a layer under is laid on the rest surface along its edges, not at its vertices alone. A
    // coarse one (the Potawatomi man's breechcloth, 461 points) has rows of cells it crosses with no
    // vertex in them, and there the surface read as the blanket over it, 9 cm further out: a thigh
    // raised onto a stair or a bench was held clear of the blanket and came 4 to 5 cm through the flap.
    yield* edgeCellsSteps(H, H.mesh.geometry.index, cellAt, 0.5 * dy, own);
    for (let c = 0; c < cells; c++) rMin[c] = Math.min(rMin[c], own[c]);
  }
  // Is the main garment closed round the body (a skirt, a petticoat, a buttoned frock coat)
  // or open (a tailcoat's tails, a soldier's coat skirts, a wrap): the widest gap in it round
  // the body, between a fifth and four fifths of its length. An open garment does not shift
  // as a whole with the legs' mean push: moving its edges sideways would slide them off the
  // leg beside them.
  yield;
  const around = [];
  for (let i = 0; i < S.n; i++) { const t = (yTop - S.F[i * 3 + 1]) / len; if (t > 0.2 && t < 0.8) around.push(Math.atan2(S.F[i * 3], S.F[i * 3 + 2])); }
  around.sort((p, q) => p - q);
  let gap = around.length ? TAU - (around[around.length - 1] - around[0]) : TAU;
  for (let i = 1; i < around.length; i++) gap = Math.max(gap, around[i] - around[i - 1]);
  const closed = gap <= OPEN_GAP;
  const assetId = scene.userData?.chicago4d_human?.asset_id;
  const coat = tokens(pieceName(skirt, assetId)).some((t) => COAT_PIECE.test(t));
  // The close walking skirt, where the gown's cut (human-gown.js) took it in; and a vented
  // frock coat, whose panels are turned half a step so the vent falls between two of them.
  const close = !coat && (scene.userData?.chicagoGown?.skirts ?? []).some((c) => c?.mesh === skirt.name);
  const vented = VENT_SKIRT.test(pieceName(skirt, assetId));
  const off = vented ? 0.5 : 0;
  const vent = vented ? findVent(S, skirt.geometry.index, { yTop, yHem, scale: len }) : null;
  const rMean = new Float32Array(cells).fill(NaN);
  for (let c = 0; c < cells; c++) { if (rN[c]) rMean[c] = rSum[c] / rN[c]; if (rMin[c] === Infinity) rMin[c] = NaN; }
  fillGrid(rMin); fillGrid(rMean);
  // T-3553 (the owner, 2026-11-30: "in 1904 i saw people holding brooms and they penetrated
  // through their dresses"): the cloth's OUTER surface, every hanging and sewn-on layer of it (an
  // apron over the skirt, a bodice's edge), which a tool in the hand must keep outside (`depth`).
  const rOut = new Float32Array(cells).fill(NaN);
  for (const H of meshes) for (let i = 0; i < H.n; i++) {
    const c = cellOf(H, i); if (c < 0) continue;
    const r = Math.hypot(H.F[i * 3], H.F[i * 3 + 2]);
    if (!(rOut[c] >= r)) rOut[c] = r;
  }
  yield;
  fillGrid(rOut);
  const rowAt = (y) => clamp((y - yHem) / dy, 0, ROWS - 1);
  const look = (grid, j, y) => { const f = rowAt(y), i0 = Math.min(ROWS - 2, Math.floor(f)), a = f - i0; return grid[i0 * RAYS + j] * (1 - a) + grid[(i0 + 1) * RAYS + j] * a; };
  const lookAngle = (grid, theta, y) => { const f = ((theta / TAU) * RAYS % RAYS + RAYS) % RAYS, j0 = Math.floor(f) % RAYS, a = f - Math.floor(f); return look(grid, j0, y) * (1 - a) + look(grid, (j0 + 1) % RAYS, y) * a; };

  // The legs' girth along each bone, from the body as drawn (or a woman's, without one).
  yield;
  const girth = yield* legGirthSteps(owned.get(skirt)?.origGeometry ?? skirt.geometry, [body, ...found.tubes].filter(Boolean), { hip, knee, ankle });
  // The legs as drawn: what the cloth already clears standing is never a push.
  const restExit = new Float32Array(cells).fill(-Infinity);
  const f3 = [0, 0, 0], c3 = new THREE.Vector3();
  for (const s of SIDES) {
    const segs = [[hip[s], knee[s], girth[s].thigh], [knee[s], ankle[s], girth[s].calf]];
    if (ball[s]) segs.push([ankle[s], ball[s], girth[s].foot]);
    for (const [a, b, g] of segs) {
      yield;
      const steps = Math.max(2, Math.ceil(a.distanceTo(b) / 0.015));
      for (let q = 0; q <= steps; q++) {
        const u = q / steps; toF(c3.copy(a).lerp(b, u), f3);
        const rho = girthAt(g, u) + MARGIN_M, row = Math.round((f3[1] - yHem) / dy);
        if (row < 0 || row >= ROWS) continue;
        for (let j = 0; j < RAYS; j++) {
          const e = rayExit(f3[0], f3[2], rho, (j / RAYS) * TAU);
          if (e > restExit[row * RAYS + j]) restExit[row * RAYS + j] = e;
        }
      }
    }
  }
  yield;
  const allow = new Float64Array(cells);
  for (let row = 0; row < ROWS; row++) for (let j = 0; j < RAYS; j++) {
    let e = -Infinity;
    for (let dr = 0; dr <= 0; dr++) for (let dj = 0; dj <= 0; dj++) {
      const r2 = row + dr; if (r2 < 0 || r2 >= ROWS) continue;
      e = Math.max(e, restExit[r2 * RAYS + ((j + dj + RAYS) % RAYS)]);
    }
    allow[row * RAYS + j] = Math.max(rMin[row * RAYS + j] - MARGIN_M, e);
  }

  // The panels: a waist bone on the cloth at the waist, a hem bone below it at the knee.
  const theta = Array.from({ length: N_PANELS }, (_, k) => ((k + off) / N_PANELS) * TAU);
  const dir = theta.map((t) => [Math.sin(t), Math.cos(t)]);
  const Wc = fromF(0, yTop, 0);
  const P = theta.map((t) => fromF(Math.sin(t) * lookAngle(rMean, t, yTop), yTop, Math.cos(t) * lookAngle(rMean, t, yTop)));
  const Q = theta.map((t) => fromF(Math.sin(t) * lookAngle(rMean, t, yMid), yMid, Math.cos(t) * lookAngle(rMean, t, yMid)));
  const H = theta.map((t) => fromF(Math.sin(t) * lookAngle(rMean, t, yHem), yHem, Math.cos(t) * lookAngle(rMean, t, yHem)));
  const hang = new THREE.Bone(); hang.name = 'skirt_hang'; hang.position.copy(Wc);
  const waist = [], hem = [];
  for (let k = 0; k < N_PANELS; k++) {
    const w = new THREE.Bone(); w.name = `skirt_waist_${k}`; w.position.copy(P[k]).sub(Wc); hang.add(w); waist.push(w);
    const h = new THREE.Bone(); h.name = `skirt_hem_${k}`; h.position.copy(Q[k]).sub(P[k]); w.add(h); hem.push(h);
  }
  pelvis.add(hang);
  hang.updateMatrixWorld(true);
  // T-3553 round 10: the seat's bones (SEAT), the pelvis itself until a seated figure poses them.
  const seatRoot = new THREE.Bone(); seatRoot.name = 'skirt_seat';
  const lay = [], drop = [];
  for (const [list, name] of [[lay, 'lay'], [drop, 'drop']]) for (let k = 0; k < N_PANELS; k++) {
    const s = new THREE.Bone(); s.name = `skirt_${name}_${k}`; s.matrixAutoUpdate = false; seatRoot.add(s); list.push(s);
  }
  // T-3553 round 11: the lap's lowering bones (LAP), the thighs and the shins, posed with them while sitting.
  // T-4718: and each knee's, half the bend between the thigh and the shin (LAP_KNEE), lowered and as drawn.
  const lap = [...['thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'knee_l', 'knee_r'].map((n) => [n, true]), ['knee_l', false], ['knee_r', false]].map(([n, low]) => {
    const s = new THREE.Bone(); s.name = `skirt_lap_${n}${low ? '' : '_bare'}`; s.matrixAutoUpdate = false;
    s.userData.lap = { of: n.replace('knee', 'calf'), low }; seatRoot.add(s); return s;
  });
  // T-4718: each shin's bind turn in its thigh, for the knee's half-bend bone (the shin's parent must be its thigh).
  const kneeQ0 = {};
  for (const s of SIDES) {
    if (bone(`calf_${s}`).parent !== bone(`thigh_${s}`)) continue;
    const q = new THREE.Quaternion();
    new THREE.Matrix4().copy(sk.boneInverses[index.get(`thigh_${s}`)]).multiply(sk.boneInverses[index.get(`calf_${s}`)].clone().invert()).decompose(new THREE.Vector3(), q, new THREE.Vector3());
    kneeQ0[s] = q;
  }
  pelvis.add(seatRoot);
  seatRoot.updateMatrixWorld(true);

  // Each driven mesh: its own skin weights on the panels, and a skeleton with them.
  const own = [];
  for (const m of meshes) {
    const opts = { waist, hem, lay, drop, lap, Fw, P, Q, yTop, yHem, len, wA, wB, off, vent: m === S ? vent : null, pelvisIndex: m.mIndex.get('pelvis') };
    own.push(yield* rebindSteps(m, opts));
  }
  yield;
  // T-3639: the pieces whose panel skeletons come out the same (one body skeleton under them,
  // the same panel binds) are bound to one, so the figure's panel bones upload once a frame.
  for (let i = 1; i < own.length; i++) {
    const same = own.slice(0, i).find((o) => o.skeleton !== own[i].skeleton && sameSkeleton(o.skeleton, own[i].skeleton));
    if (!same) continue;
    own[i].skeleton = same.skeleton;
    useBell(own[i], true);
  }
  // The ray weights: a ray's two panels, and how much of their push its cloth gets.
  const rayK = new Int32Array(RAYS * 2), rayGain = new Float64Array(RAYS), raySin = new Float64Array(RAYS), rayCos = new Float64Array(RAYS);
  const rowAllow = new Float64Array(ROWS).fill(Infinity);
  for (let row = 0; row < ROWS; row++) for (let j = 0; j < RAYS; j++) rowAllow[row] = Math.min(rowAllow[row], allow[row * RAYS + j]);
  for (let j = 0; j < RAYS; j++) {
    const f = (j / RAYS) * N_PANELS - off + N_PANELS, k0 = Math.floor(f) % N_PANELS, k1 = (k0 + 1) % N_PANELS, a = f - Math.floor(f), th = (j / RAYS) * TAU;
    rayK[j * 2] = k0; rayK[j * 2 + 1] = k1;
    rayGain[j] = (1 - a) * Math.cos(th - theta[k0]) + a * Math.cos(th - theta[k1]);
    raySin[j] = Math.sin(th); rayCos[j] = Math.cos(th);
  }
  // T-4310: how far the innermost cloth lies inside each ray's waist line (P to Q, drawn through the
  // mean cloth) at each row above Q, and each panel's rest slope. The waist bone turns that line about P;
  // cloth inside it turns with it and so comes out less than the line by its depth inside it, more the
  // further the line has turned (solve). A breechcloth under a blanket lies 6 to 7 cm inside it, and a
  // thigh raised onto a bench or a stair turns the front panels 50 degrees: 5 cm short at the knee.
  const panelPr = new Float64Array(N_PANELS), panelQr = new Float64Array(N_PANELS), panelCos0 = new Float64Array(N_PANELS), D = yTop - yMid;
  for (let k = 0; k < N_PANELS; k++) {
    panelPr[k] = lookAngle(rMean, theta[k], yTop); panelQr[k] = lookAngle(rMean, theta[k], yMid);
    panelCos0[k] = D / Math.hypot(panelQr[k] - panelPr[k], D);
  }
  const inset = new Float64Array(cells);
  for (let j = 0; j < RAYS; j++) {
    const th = (j / RAYS) * TAU, pr = lookAngle(rMean, th, yTop), qr = lookAngle(rMean, th, yMid);
    for (let row = 0; row < ROWS; row++) {
      const y = yHem + row * dy, c = row * RAYS + j;
      if (y < yMid || !Number.isFinite(rMin[c])) continue;
      inset[c] = Math.max(0, pr + (qr - pr) * (yTop - y) / D - rMin[c]);
    }
  }
  // The leg samples as drawn (the order sampleLegs makes them in): one that has not moved cannot push.
  const restS = new Float64Array(SAMPLES * 3);
  {
    let q = 0;
    const put = (a, b, along, g, secs) => {
      for (const u of along) {
        toF(c3.copy(a).lerp(b, u), f3);
        const rho = girthAt(g, u) + MARGIN_M;
        for (const [up] of secs) { restS[q++] = f3[0]; restS[q++] = f3[1] + up * rho; restS[q++] = f3[2]; }
      }
    };
    for (const s of SIDES) { put(hip[s], knee[s], ALONG.thigh, girth[s].thigh, CENTRE); put(knee[s], ankle[s], ALONG.calf, girth[s].calf, SECTIONS); put(ankle[s], ball[s] ?? ankle[s], ALONG.foot, girth[s].foot, SECTIONS); }
  }
  const binding = {
    scene, pelvis, restS, hang, waist, hem, own, bones: { thigh: {}, calf: {}, foot: {}, ball: {} },
    allowAt: (t, y) => lookAngle(allow, t, y),
    seatRoot, lay, drop, lap, kneeQ0, theta, kneeY, radiusAt: (t, y) => lookAngle(rMean, t, y), seat: null,
    innerAt: (t, y) => lookAngle(rMin, t, y), legF: { l: { hip: toF(hip.l, [0, 0, 0]), knee: toF(knee.l, [0, 0, 0]) }, r: { hip: toF(hip.r, [0, 0, 0]), knee: toF(knee.r, [0, 0, 0]) } },
    O, U, Lf, Fw, Wc, P, Q, H, dir, yTop, yHem, yMid, len, tMid, tA, tB0, tB1, wA, wB, allow, rMin, rMean, rOut, girth,
    rayK, rayGain, raySin, rayCos, rowAllow, inset, panelPr, panelQr, panelCos0, pelvisBindQ, upParent, hasParent: parentIdx !== undefined, lod: scene.userData?.chicago4d_human?.lod ?? null,
    mode: 'bell', freed: false, shift: closed && !coat && !close ? SHIFT : 0,
    spread: coat ? COAT.spread : close ? CLOSE.spread : SPREAD, flare: coat ? COAT.flare : close ? CLOSE.flare : FLARE,
    trail: coat ? COAT.trail : close ? CLOSE.trail : 1, omega: coat ? COAT.omega : close ? CLOSE.omega : OMEGA,
    swingMax: (close ? CLOSE.swingDeg : PENDULUM.maxDeg) * DEG, coat, close, vent, offset: off,
    backSpread: close ? CLOSE.backSpread : 0,
  };
  for (const s of SIDES) {
    binding.bones.thigh[s] = bone(`thigh_${s}`); binding.bones.calf[s] = bone(`calf_${s}`); binding.bones.foot[s] = bone(`foot_${s}`);
    binding.bones.ball[s] = index.has(`ball_${s}`) ? bone(`ball_${s}`) : null;
  }
  // A torn-down body disposes its meshes' skeletons (humans.js teardown): free ours with it.
  for (const o of own) for (const skel of [o.skeleton, o.origSkeleton]) {
    const base = skel.dispose.bind(skel);
    skel.dispose = () => { base(); free(binding); };
  }
  return binding;
}

/**
 * T-4310: a garment's least radius on the cells its triangles' edges cross (`grid`, min in place),
 * each edge walked in steps no longer than `step`, so a row it spans with no vertex in it is read too.
 */
function* edgeCellsSteps(H, index, cellAt, step, grid) {
  if (!index) return;
  const a = index.array, F = H.F;
  for (let t = 0; t < a.length; t += 3) {
    if ((t & 1023) === 0) yield;
    for (let e = 0; e < 3; e++) {
      const p = a[t + e] * 3, q = a[t + (e + 1) % 3] * 3;
      const dx = F[q] - F[p], dy = F[q + 1] - F[p + 1], dz = F[q + 2] - F[p + 2];
      const n = Math.min(32, Math.ceil(Math.sqrt(dx * dx + dy * dy + dz * dz) / step));
      for (let k = 1; k < n; k++) {
        const u = k / n, X = F[p] + dx * u, y = F[p + 1] + dy * u, Z = F[p + 2] + dz * u, c = cellAt(X, y, Z);
        if (c >= 0) { const r = Math.hypot(X, Z); if (r < grid[c]) grid[c] = r; }
      }
    }
  }
}

/** Fill the NaN cells of a RAYS x ROWS grid: round each row, then up and down the rows. */
function fillGrid(g) {
  for (let row = 0; row < ROWS; row++) {
    const have = [];
    for (let j = 0; j < RAYS; j++) if (Number.isFinite(g[row * RAYS + j])) have.push(j);
    if (!have.length || have.length === RAYS) continue;
    for (let j = 0; j < RAYS; j++) {
      if (Number.isFinite(g[row * RAYS + j])) continue;
      let a = have[have.length - 1], b = have[0];
      for (const h of have) { if (h < j) a = h; if (h > j) { b = h; break; } }
      const da = (j - a + RAYS) % RAYS, db = (b - j + RAYS) % RAYS, t = da / (da + db || 1);
      g[row * RAYS + j] = g[row * RAYS + a] * (1 - t) + g[row * RAYS + b] * t;
    }
  }
  for (let j = 0; j < RAYS; j++) {
    const have = [];
    for (let row = 0; row < ROWS; row++) if (Number.isFinite(g[row * RAYS + j])) have.push(row);
    if (!have.length) { for (let row = 0; row < ROWS; row++) g[row * RAYS + j] = 0.2; continue; }
    for (let row = 0; row < ROWS; row++) {
      if (Number.isFinite(g[row * RAYS + j])) continue;
      let a = -1, b = -1;
      for (const h of have) { if (h < row) a = h; if (h > row && b < 0) b = h; }
      g[row * RAYS + j] = a < 0 ? g[b * RAYS + j] : b < 0 ? g[a * RAYS + j] : g[a * RAYS + j] + (g[b * RAYS + j] - g[a * RAYS + j]) * (row - a) / (b - a);
    }
  }
}

/**
 * A vent up the middle of the back of a garment (figure frame F of its vertices): its two lips,
 * chains of open edges running down near the middle of the back from one top point. Returns
 * { top, hem, side, k0, fade } (side +1 left, -1 right, for every vertex behind the hips under
 * the vent's top: a lip's by its chain, the lip whose foot lies further left being the left one,
 * any other by the side of the middle it lies on), or null when the cloth is whole there.
 */
function findVent(S, index, { yTop, yHem }) {
  if (!index) return null;
  const a = index.array, F = S.F, n = S.n, near = VENT_NEAR_M;
  const uses = new Map(), key = (p, q) => (p < q ? p * n + q : q * n + p);
  for (let t = 0; t < a.length; t += 3) for (let e = 0; e < 3; e++) { const k = key(a[t + e], a[t + (e + 1) % 3]); uses.set(k, (uses.get(k) ?? 0) + 1); }
  // Open edges (one triangle's: the cut made a vent's lips separate points) behind the hips,
  // near the middle, running down.
  const adj = new Map(), link = (p, q) => { if (!adj.has(p)) adj.set(p, []); adj.get(p).push(q); };
  for (const [k, u] of uses) {
    if (u !== 1) continue;
    const p = Math.floor(k / n), q = k % n;
    const xp = F[p * 3], yp = F[p * 3 + 1], zp = F[p * 3 + 2], xq = F[q * 3], yq = F[q * 3 + 1], zq = F[q * 3 + 2];
    if (zp >= 0 || zq >= 0 || Math.abs(xp) > near || Math.abs(xq) > near) continue;
    if (Math.abs(yp - yq) < Math.max(0.01, 0.5 * Math.hypot(xp - xq, zp - zq))) continue; // across (a hem or a rim), not down
    link(p, q); link(q, p);
  }
  if (!adj.size) return null;
  // The two lips: the edges' two pieces, or, where the slit ends in one point both lips share,
  // the two pieces without it.
  const pieces = (without) => {
    const lip = new Map(); let count = 0;
    for (const p of adj.keys()) {
      if (p === without || lip.has(p)) continue;
      const stack = [p]; lip.set(p, count);
      while (stack.length) for (const q of adj.get(stack.pop())) if (q !== without && !lip.has(q)) { lip.set(q, count); stack.push(q); }
      count++;
    }
    return { lip, count };
  };
  let { lip, count } = pieces(-1), top = -1;
  for (const p of adj.keys()) if (top < 0 || F[p * 3 + 1] > F[top * 3 + 1]) top = p;
  if (count === 1) ({ lip, count } = pieces(top));
  if (count !== 2) return null;
  const foot = [null, null], high = [-Infinity, -Infinity];
  for (const [p, c] of lip) {
    if (!foot[c] || F[p * 3 + 1] < F[foot[c] * 3 + 1]) foot[c] = p;
    high[c] = Math.max(high[c], F[p * 3 + 1]);
  }
  const yt = F[top * 3 + 1], yl = Math.max(F[foot[0] * 3 + 1], F[foot[1] * 3 + 1]);
  if (!(yt - yl > 0.1 * (yTop - yHem)) || Math.min(high[0], high[1]) < yt - 0.1 * (yt - yl)) return null;
  const leftLip = F[foot[0] * 3] > F[foot[1] * 3] ? 0 : 1;
  const side = new Int8Array(n);
  for (let i = 0; i < n; i++) {
    if (F[i * 3 + 2] >= 0 || F[i * 3 + 1] >= yt || Math.abs(F[i * 3]) > 0.5 * Math.abs(F[i * 3 + 2]) + near) continue;
    side[i] = lip.has(i) ? (lip.get(i) === leftLip ? 1 : -1) : F[i * 3] > 0 ? 1 : -1;
  }
  // The panels' pair either side of the middle of the back (turned half a step: k0 left, k1 right).
  return { top: yt, hem: yl, side, k0: N_PANELS / 2 - 1, fade: VENT_FADE_M };
}

/** Where a ray from the body's axis at angle `theta` (0 front, + to the left) leaves a disc. */
function rayExit(X, Z, rho, theta) {
  const sx = Math.sin(theta), cz = Math.cos(theta);
  const along = X * sx + Z * cz, perp = X * cz - Z * sx, d = rho * rho - perp * perp;
  return d < 0 ? -Infinity : along + Math.sqrt(d);
}

const GIRTH_BINS = 8;
const DEFAULT_GIRTH = { thigh: [0.085, 0.08, 0.075, 0.07, 0.065, 0.06, 0.057, 0.055], calf: [0.055, 0.057, 0.058, 0.055, 0.05, 0.045, 0.04, 0.036], foot: [0.045, 0.045, 0.042, 0.04, 0.038, 0.035, 0.032, 0.03] };
const girthCache = new WeakMap(); // the hanging cloth's geometry -> girth (one per body and level)

/**
 * The leg's radius along each bone: the most of the body's own skin about it, or of a tube
 * worn over it (loose trousers, breeches, leggings stand off the skin), binned.
 */
function* legGirthSteps(key, meshes, { hip, knee, ankle }) {
  const fallback = { l: { ...DEFAULT_GIRTH }, r: { ...DEFAULT_GIRTH } };
  if (!meshes.length) return fallback;
  if (girthCache.has(key)) return girthCache.get(key);
  const out = { l: { thigh: new Array(GIRTH_BINS).fill(0), calf: new Array(GIRTH_BINS).fill(0), foot: DEFAULT_GIRTH.foot.slice() }, r: { thigh: new Array(GIRTH_BINS).fill(0), calf: new Array(GIRTH_BINS).fill(0), foot: DEFAULT_GIRTH.foot.slice() } };
  const v = new THREE.Vector3(), ab = new THREE.Vector3(), av = new THREE.Vector3();
  for (const mesh of meshes) {
    const rec = owned.get(mesh), sk = rec?.origSkeleton ?? mesh.skeleton, geo = rec?.origGeometry ?? mesh.geometry;
    const idx = new Map(sk.bones.map((b, i) => [b.name, i]));
    if (!NEEDED.every((n) => idx.has(n))) continue;
    const M = new THREE.Matrix4().copy(sk.boneInverses[idx.get('pelvis')]).multiply(mesh.bindMatrix);
    const pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
    const of = new Map();
    for (const s of SIDES) { of.set(idx.get(`thigh_${s}`), [s, 'thigh', hip[s], knee[s]]); of.set(idx.get(`calf_${s}`), [s, 'calf', knee[s], ankle[s]]); }
    for (let i = 0; i < pos.count; i++) {
      if ((i & 511) === 0) yield;
      let best = -1, bw = 0;
      for (let c = 0; c < 4; c++) { const w = sw.getComponent(i, c), b = si.getComponent(i, c); if (w > bw && of.has(b)) { bw = w; best = b; } }
      if (bw < 0.5) continue;
      const [s, part, a, b] = of.get(best);
      v.fromBufferAttribute(pos, i).applyMatrix4(M);
      ab.subVectors(b, a); av.subVectors(v, a);
      const u = av.dot(ab) / ab.lengthSq();
      if (u < 0 || u > 1.05) continue;
      const r = av.addScaledVector(ab, -clamp(u, 0, 1)).length();
      const bin = Math.min(GIRTH_BINS - 1, Math.floor(clamp(u, 0, 0.999) * GIRTH_BINS));
      if (r < 0.2) out[s][part][bin] = Math.max(out[s][part][bin], r);
    }
  }
  for (const s of SIDES) for (const part of ['thigh', 'calf']) {
    const g = out[s][part];
    for (let k = 0; k < GIRTH_BINS; k++) if (!(g[k] > 0.015)) g[k] = DEFAULT_GIRTH[part][k];
  }
  girthCache.set(key, out);
  return out;
}
/** A girth at `u` along its bone (the larger of the two bins about it). */
function girthAt(g, u) {
  const f = clamp(u, 0, 0.999) * GIRTH_BINS, k = Math.floor(f);
  return Math.max(g[k], g[Math.min(GIRTH_BINS - 1, k + (f - k > 0.5 ? 1 : 0))], g[Math.max(0, k - (f - k < 0.5 ? 1 : 0))]);
}

/** One garment on the panels: its own skin weights and a skeleton with the panel bones. */
function* rebindSteps(m, { waist, hem, lay, drop, lap, Fw, P, Q, yTop, len, wA, wB, off = 0, vent = null, pelvisIndex }) {
  const { mesh, F, legW, n, Ipm } = m;
  const src = mesh.geometry, osk = mesh.skeleton, nb = osk.bones.length;
  const total = nb + 4 * N_PANELS + lap.length;
  const si = src.attributes.skinIndex, sw = src.attributes.skinWeight;
  const IndexArray = total <= 256 ? Uint8Array : Uint16Array;
  const outI = new IndexArray(n * 4), outW = new Uint8Array(n * 4);
  const leg = new Set(LEGS.map((b) => m.mIndex.get(b)));
  const ids = [], ws = [];
  for (let i = 0; i < n; i++) {
    if ((i & 127) === 0) yield;
    const X = F[i * 3], y = F[i * 3 + 1], Z = F[i * 3 + 2], t = (yTop - y) / len;
    ids.length = 0; ws.length = 0;
    if (legW[i] <= 1e-4 && t <= 0) {
      for (let c = 0; c < 4; c++) { ids.push(si.getComponent(i, c)); ws.push(sw.getComponent(i, c)); }
    } else {
      // What is not leg (the pelvis, as drawn) holds the cloth over the hips.
      let base = 0;
      for (let c = 0; c < 4; c++) { const b = si.getComponent(i, c), w = sw.getComponent(i, c); if (w > 0 && !leg.has(b)) base += w; }
      const a = wA(t), b = wB(t), keep = 1 - a;
      if (base > 1e-3) { for (let c = 0; c < 4; c++) { const bi = si.getComponent(i, c), w = sw.getComponent(i, c); if (w > 0 && !leg.has(bi)) { ids.push(bi); ws.push(keep * w / base); } } }
      else { ids.push(pelvisIndex); ws.push(keep); }
      const f = (((Math.atan2(X, Z) / TAU) * N_PANELS - off) % N_PANELS + N_PANELS) % N_PANELS, k0 = Math.floor(f) % N_PANELS, k1 = (k0 + 1) % N_PANELS;
      let s = f - Math.floor(f);
      // A vent's lip is carried by the panel on its own side of the vent (left: k0, right: k1).
      if (vent && vent.side[i] && k0 === vent.k0) { const c = VENT_PART * smooth((vent.top - y) / vent.fade); s = vent.side[i] > 0 ? s * (1 - c) : s + (1 - s) * c; }
      ids.push(nb + k0, nb + k1, nb + N_PANELS + k0, nb + N_PANELS + k1);
      ws.push(a * (1 - b) * (1 - s), a * (1 - b) * s, a * b * (1 - s), a * b * s);
    }
    // The source's own total (a parse pass may leave a vertex a byte over or under 255): at rest
    // the panels are the pelvis, and the vertex lands exactly where the asset draws it.
    let total = 0; for (let c = 0; c < 4; c++) total += sw.getComponent(i, c);
    packWeights(ids, ws, outI, outW, i * 4, total > 0.5 ? Math.round(total * 255) : 255);
  }
  const g = new THREE.BufferGeometry();
  g.name = `${src.name || mesh.name}~skirt`;
  g.setIndex(src.index);
  for (const [k, a] of Object.entries(src.attributes)) if (k !== 'skinIndex' && k !== 'skinWeight') g.setAttribute(k, a);
  g.morphAttributes = src.morphAttributes;
  g.morphTargetsRelative = src.morphTargetsRelative;
  for (const grp of src.groups) g.addGroup(grp.start, grp.count, grp.materialIndex);
  g.setAttribute('skinIndex', new THREE.BufferAttribute(outI, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(outW, 4, true));
  g.boundingBox = src.boundingBox; g.boundingSphere = src.boundingSphere;
  // Each panel bone's inverse bind: its rest place in the pelvis frame, then the mesh's own
  // pelvis inverse (which carries the mesh's quantisation), so at rest it is the pelvis.
  const inv = [...waist.map((_, k) => new THREE.Matrix4().makeTranslation(-P[k].x, -P[k].y, -P[k].z).multiply(Ipm)),
    ...hem.map((_, k) => new THREE.Matrix4().makeTranslation(-Q[k].x, -Q[k].y, -Q[k].z).multiply(Ipm)),
    // The seat's bones (T-3553 round 10) are posed in the pelvis's own frame: at rest, the pelvis.
    ...lay.map(() => Ipm.clone()), ...drop.map(() => Ipm.clone()),
    // The lap's (T-3553 round 11): posed as their thigh or shin, their inverse that bone's own after a step
    // of LAP.drop back at rest (the pelvis frame's -Fw), so a share of one lowers the cloth that share of it.
    // T-4718: a knee's half-bend bone is bound as its shin (it is the shin at rest), lowered or as drawn.
    ...lap.map((b) => {
      const back = new THREE.Matrix4().copy(Ipm).invert().multiply(new THREE.Matrix4().makeTranslation(-LAP.drop * Fw.x, -LAP.drop * Fw.y, -LAP.drop * Fw.z)).multiply(Ipm);
      const inv = osk.boneInverses[m.mIndex.get(b.userData.lap.of)].clone();
      return b.userData.lap.low ? inv.multiply(back) : inv;
    })];
  const skeleton = new THREE.Skeleton([...osk.bones, ...waist, ...hem, ...lay, ...drop, ...lap], [...osk.boneInverses, ...inv]);
  const out = { mesh, geometry: g, skeleton, origGeometry: src, origSkeleton: osk, shared: false, Ipm, mIndex: m.mIndex, seat: null };
  owned.set(mesh, out);
  mesh.parent?.traverse?.((o) => { if (o !== mesh && o.isSkinnedMesh && o.skeleton === osk) out.shared = true; });
  useBell(out, true);
  return out;
}

/** Up to four (bone, weight) pairs, the largest, as bytes that sum to exactly `total` (255). */
function packWeights(ids, ws, outI, outW, o, total = 255) {
  const pairs = [];
  for (let k = 0; k < ids.length; k++) {
    if (!(ws[k] > 1e-6)) continue;
    const p = pairs.find((q) => q[0] === ids[k]);
    if (p) p[1] += ws[k]; else pairs.push([ids[k], ws[k]]);
  }
  pairs.sort((a, b) => b[1] - a[1]);
  pairs.length = Math.min(4, pairs.length);
  const sum = pairs.reduce((s, p) => s + p[1], 0) || 1;
  let left = total;
  for (let c = 0; c < 4; c++) {
    const p = pairs[c];
    const q = p ? Math.round((p[1] / sum) * total) : 0;
    outI[o + c] = p ? p[0] : 0; outW[o + c] = q; left -= q;
  }
  outW[o] += left; // the rounding goes to the largest
}

/**
 * T-3553 round 10: where the seat lies for each panel, for a seat whose back edge is `reach` behind
 * the hips (Infinity: the ground, no edge): the fold's height in the figure frame, each panel's fold
 * point (z, figure frame, at most 0) and how far the cloth lies along the seat to the edge (`L`).
 */
function seatPlan(b, reach, side = Infinity) {
  if (b.seat?.reach === reach && b.seat?.side === side) return b.seat;
  const yFold = -SEAT.under + SEAT.cloth;
  const z = new Float64Array(N_PANELS), x = new Float64Array(N_PANELS), L = new Float64Array(N_PANELS);
  const dx = new Float64Array(N_PANELS), dz = new Float64Array(N_PANELS);
  // T-4743 (seat edges): which way each panel's cloth lies along the seat (the figure frame's X, Z, level):
  // a skirt's out the way its panel faces, forward no more than SEAT_SPILL.ahead (a side panel straight out to its side), a
  // coat's, or any on the ground, straight back.
  const spill = !b.coat && Number.isFinite(side);
  for (let k = 0; k < N_PANELS; k++) {
    const sx = spill ? Math.sin(b.theta[k]) : 0, sz = spill ? Math.min(Math.abs(sx) > 0.5 ? SEAT_SPILL.ahead : 0, Math.cos(b.theta[k])) : -1, n = Math.hypot(sx, sz);
    if (n < 0.2) { dx[k] = 0; dz[k] = -1; } else { dx[k] = sx / n; dz[k] = sz / n; }
  }
  // The fold's line for a panel lies level at the cloth's innermost point along its way over the first
  // SEAT_LAY_M under the fold, so nothing it turns out comes out below the seat (cloth inside a turn's line
  // goes down by as much); a little outside it lies a little above. (Straight back: its most forward point.)
  for (let k = 0; k < N_PANELS; k++) {
    const th = b.theta[k], along = Math.sin(th) * dx[k] + Math.cos(th) * dz[k];
    let least = Infinity;
    for (let q = 0; q <= 6; q++) {
      const r = b.radiusAt(th, clamp(yFold - (q / 6) * SEAT_LAY_M, b.yHem, b.yTop));
      if (Number.isFinite(r)) least = Math.min(least, along * r);
    }
    const d = (Number.isFinite(least) ? least : 0) - 0.004;
    x[k] = dx[k] * d; z[k] = dz[k] * d;
    // To the seat's first edge along the way: its back (`reach` behind the hips) or its side (`side` out).
    const toBack = dz[k] < -1e-6 && Number.isFinite(reach) ? (reach + z[k]) / -dz[k] : Infinity;
    const toSide = Math.abs(dx[k]) > 1e-6 && Number.isFinite(side) ? (side + SEAT_SIDE_CLEAR_M - Math.abs(x[k])) / Math.abs(dx[k]) : Infinity;
    // T-4743 round 14: a panel that lies out at the seat's corner (both edges nearly as far) falls past
    // both, outside the corner: stopped at the nearer, the cloth from it to its neighbours' falls cut across
    // the corner inside the seat (the box's back corners showing from behind, widest at the seat's top).
    const near = Math.min(toBack, toSide), far = Math.max(toBack, toSide);
    const to = spill && Number.isFinite(far) && far < SEAT_SPILL.corner * near ? far : near;
    L[k] = Number.isFinite(to) ? Math.max(0.02, to) : Infinity;
  }
  // T-4743 round 14 (SEAT_SPILL): on a seat with side edges every panel's cloth starts to fall the same
  // length under the fold (Lg, the shortest way to an edge), and its lay is stretched along the seat
  // (S[k] = L[k] / Lg) so that it still reaches its own edge: with a length of its own, two neighbours
  // lying different ways (a side 8 cm out, a back corner 20) disagreed about where a point between them
  // falls, and the blend of one's lay with the other's fall lay inside the seat (the box through tears in
  // the cloth at its back corners) or stood past the shorter one's edge in the air (a shelf at the top).
  let Lg = Infinity;
  if (spill) for (let k = 0; k < N_PANELS; k++) Lg = Math.min(Lg, L[k]);
  Lg = Number.isFinite(Lg) ? Math.max(SEAT_SPILL.least, Lg) : Infinity;
  const S = Float64Array.from(L, (l) => (Number.isFinite(Lg) && Number.isFinite(l) ? l / Lg : 1));
  // T-4743 round 15 (SEAT_ROUND): how far the cloth at the fall's top (Lg under the fold, at rest) stands out
  // past the fold's line along the way it lies, so that the fall can hang from the edge by its top, and how
  // much further out it stands at the hem, per metre down (`slope`), the share of it the fall loses (poseSeat).
  const top = new Float64Array(N_PANELS), slope = new Float64Array(N_PANELS);
  if (spill) for (let k = 0; k < N_PANELS; k++) {
    const th = b.theta[k], along = Math.sin(th) * dx[k] + Math.cos(th) * dz[k], r = b.radiusAt(th, clamp(yFold - Lg, b.yHem, b.yTop));
    top[k] = Number.isFinite(r) ? Math.max(0, along * r - Math.hypot(x[k], z[k])) : 0;
    const rh = b.radiusAt(th, b.yHem), deep = yFold - Lg - b.yHem;
    slope[k] = Number.isFinite(r) && Number.isFinite(rh) && deep > 0.05 ? Math.max(0, along * (rh - r) / deep) : 0;
  }
  b.seat = { reach, side, spill, yFold, x, z, dx, dz, L, Lg, S, top, slope };
  for (const o of b.own) o.seat = null;
  return b.seat;
}

/**
 * T-3553 round 10: one driven garment's weights for the seat (SEAT): over the thighs on each thigh
 * and shin, elsewhere on the pelvis down to the fold, the panels' `lay` bones along the seat and their
 * `drop` bones past its edge. Made the first time it sits, kept with the garment ({ I, W }).
 */
function seatWeights(b, o, plan) {
  if (o.seat) return o.seat;
  const src = o.origGeometry, osk = o.origSkeleton, nb = osk.bones.length, n = src.attributes.position.count;
  const si = src.attributes.skinIndex, sw = src.attributes.skinWeight, idx = o.mIndex;
  const leg = new Set(LEGS.map((x) => idx.get(x)));
  const pelvisIndex = idx.get('pelvis'), bi = (x) => idx.get(x);
  const M = new THREE.Matrix4().copy(o.Ipm).multiply(o.mesh.bindMatrix), v = new THREE.Vector3(), f = [0, 0, 0];
  const I = new (o.geometry.attributes.skinIndex.array.constructor)(n * 4), W = new Uint8Array(n * 4);
  const ids = [], ws = [];
  const off = b.offset, { yFold, L } = plan, band = SEAT.band;
  const [z0, z1] = LAP.z, [c0, c1] = SEAT.crease;
  const L0 = nb + 4 * N_PANELS;
  const lapI = { thigh_l: L0, thigh_r: L0 + 1, calf_l: L0 + 2, calf_r: L0 + 3, knee_l: L0 + 4, knee_r: L0 + 5, knee_bare_l: L0 + 6, knee_bare_r: L0 + 7 };
  // T-4718 (LAP_KNEE): the knee's band, where the cloth goes from the thigh over the knee to the shin. A
  // coarse level's cloth may have no row in SEAT.knee of the knee: its first row below lies on the shin
  // and the cloth went straight from there to the next row up the thigh, under the bent knee. There the
  // band reaches down to that row and is centred under it, so that row rides up onto the knee's front.
  // Only a skirt that reaches past the knee goes over it (a girl's frock stops at the knee: as before).
  const kneeBand = { long: b.yHem < b.kneeY - SEAT.knee };
  for (const side of SIDES) {
    const kx = b.legF[side].knee[0];
    let below = -Infinity;
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(src.attributes.position, i).applyMatrix4(M); toFrame(b, v, f);
      if (f[2] > LAP_KNEE.front && Math.abs(f[0] - kx) < LAP_KNEE.side && f[1] < b.kneeY && f[1] > below) below = f[1];
    }
    const gap = kneeBand.long && b.kneeY - below <= LAP_KNEE.reach ? b.kneeY - below : 0, over = clamp((gap - SEAT.knee) / LAP_KNEE.ease, 0, 1);
    // T-4718: and below the knee the cloth is lowered no more than over the knee's front: between the
    // knees the lap falls to the seat, and the shins' cloth went back as far, behind the shins.
    const kz = b.legF[side].knee[2], thK = Math.atan2(kx, Math.max(kz, 0) + b.innerAt(Math.atan2(kx, 1), b.kneeY));
    const front = kneeBand.long ? lapDrop(b, thK, b.kneeY, side) : Infinity;
    kneeBand[side] = { w: SEAT.knee + (gap - SEAT.knee) * over, y: b.kneeY - LAP_KNEE.shift * gap * over, front };
  }
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(src.attributes.position, i).applyMatrix4(M); toFrame(b, v, f);
    const X = f[0], y = f[1], Z = f[2];
    ids.length = 0; ws.length = 0;
    let legW = 0, base = 0, total = 0;
    for (let c = 0; c < 4; c++) { const w = sw.getComponent(i, c), x = si.getComponent(i, c); total += w; if (leg.has(x)) legW += w; else if (w > 0) base += w; }
    if (legW <= 1e-4 && y >= b.yTop) {
      for (let c = 0; c < 4; c++) { ids.push(si.getComponent(i, c)); ws.push(sw.getComponent(i, c)); }
    } else {
      // What is not leg (the pelvis, as drawn) holds the cloth over the hips, as in the bell.
      const pelvisPart = (share) => {
        if (!(share > 0)) return;
        if (base > 1e-3) { for (let c = 0; c < 4; c++) { const x = si.getComponent(i, c), w = sw.getComponent(i, c); if (w > 0 && !leg.has(x)) { ids.push(x); ws.push(share * w / base); } } }
        else { ids.push(pelvisIndex); ws.push(share); }
      };
      // T-4743 round 14 (SEAT_SPILL.fwd): on a seat with side edges, the cloth at her sides that hangs lower
      // than the seat's fall starts (at rest, under yFold - Lg) is seat cloth further forward than LAP.z (by
      // sin^2 of its angle from the front, so the lap over the knees is unchanged), and falls at the seat's
      // side from the front of the hips, not only behind them (the box's side face bare there, under the
      // thigh). What is higher (over the hip and the top of the thigh) stays on the lap: moved too, it left
      // the outside of the thigh bare by the hip (round 14's run 2).
      const th = Math.atan2(X, Z), sn = Math.sin(th);
      const fwd = plan.spill ? SEAT_SPILL.fwd * sn * sn * smooth((yFold - plan.Lg + SEAT_SPILL.gate - y) / (2 * SEAT_SPILL.gate)) : 0;
      const Zs = Z - fwd, fr = smooth((Zs - z0) / (z1 - z0));
      if (fr > 0) {
        // On the lap (T-3553 round 11, LAP): each thigh, and each shin below the knee, lowered onto it.
        const t = smooth((c0 - y) / (c0 - c1)), wl = smooth((X + 0.05) / 0.1);
        pelvisPart(fr * (1 - t));
        for (const [side, share] of [['l', wl], ['r', 1 - wl]]) {
          if (!(share > 0)) continue;
          const kb0 = kneeBand[side], c = smooth((kb0.y + kb0.w - y) / (2 * kb0.w));
          const dT = lapDrop(b, th, y, side) / LAP.drop, dC = c > 0 ? Math.min(lapDrop(b, th, b.kneeY, side), kneeBand[side].front) / LAP.drop : 0;
          // T-4718 (LAP_KNEE): over the knee the cloth goes from the thigh to the shin by the knee's
          // half-bend bone, not straight across: two bones blended straight across a bend of 80-odd
          // degrees draw a chord inside it, 26% of the way in at the middle, and the bent knee (and on
          // the coarse levels the leg's skin left under the cloth there) came through the skirt.
          const knee = kneeBand.long && !!b.kneeQ0[side], kb = knee ? 1 - Math.abs(2 * c - 1) : 0;
          const wT = fr * t * (knee ? Math.max(0, 1 - 2 * c) : 1 - c) * share, wK = fr * t * kb * share, wC = fr * t * (knee ? Math.max(0, 2 * c - 1) : c) * share;
          const dK = Math.max(0, dC - LAP_KNEE.clear / LAP.drop);
          ids.push(bi(`thigh_${side}`), lapI[`thigh_${side}`], bi(`calf_${side}`), lapI[`calf_${side}`], lapI[`knee_bare_${side}`], lapI[`knee_${side}`]);
          ws.push(wT * (1 - dT), wT * dT, wC * (1 - dC), wC * dC, wK * (1 - dK), wK * dK);
        }
      }
      if (fr < 1) {
        const g = 1 - fr;
        const p = (((th / TAU) * N_PANELS - off) % N_PANELS + N_PANELS) % N_PANELS, k0 = Math.floor(p) % N_PANELS, k1 = (k0 + 1) % N_PANELS, s = p - Math.floor(p);
        const a = smooth((yFold + band - y) / band);
        const Lv = L[k0] * (1 - s) + L[k1] * s;
        // T-3553 round 11: what the lap shares (LAP.z) and reaches no further than LAP.edge past the seat's
        // edge lies on along the seat and does not fall past it, so the two ways it goes (forward with the
        // thigh, back on the seat) meet on the seat, not in it (a coat's side at its hem). Longer cloth falls.
        const fall = (Lk) => {
          // (T-4743 round 14: not on a seat with side edges, where the cloth beside the lap falls at the seat's
          // side, beside the thigh: lying on, it stood out past the side edge, a shelf at the seat's corners.)
          const keep = plan.spill ? 0 : smooth((Z - z0 + LAP.edge) / LAP.edge) * (1 - smooth((yFold - Lk - y - LAP.over) / LAP.over));
          return Number.isFinite(Lk) ? smooth((yFold - Lk + band / 2 - y) / band) * (1 - keep) : 0;
        };
        // T-4743 round 14: cloth lying out along the seat (plan.spill) goes over to the fall the same length
        // under the fold for every panel (plan.Lg; each lay stretched to its own edge), so both panels a point
        // is shared by put it on the seat, or both hang it from the seat's edge; and the seat's share ends by
        // Lg (the band before it), as a lay stretched past that stood out past its edge (a corner's 4 cm).
        // T-4743 round 15 (SEAT_ROUND): on a seat with side edges, from SEAT_ROUND.round before Lg to as far
        // past it, so the cloth goes round the edge (the lay over the seat, the fall out past its side).
        const rr = SEAT_ROUND.round;
        const d = plan.spill ? smooth((yFold - plan.Lg + rr - y) / (2 * rr)) : fall(Lv), d0 = d, d1 = d;
        pelvisPart(g * (1 - a));
        ids.push(nb + 2 * N_PANELS + k0, nb + 2 * N_PANELS + k1, nb + 3 * N_PANELS + k0, nb + 3 * N_PANELS + k1);
        ws.push(g * a * (1 - d0) * (1 - s), g * a * (1 - d1) * s, g * a * d0 * (1 - s), g * a * d1 * s);
      }
    }
    packWeights(ids, ws, I, W, i * 4, total > 0.5 ? Math.round(total * 255) : 255);
  }
  o.seat = { I, W };
  return o.seat;
}

/**
 * T-3553 round 11: how far (m, at most LAP.drop) the lap lowers the cloth at angle `th` round the body and
 * height `y` (the figure frame) on the `side` leg: until the innermost cloth there lies LAP.margin over
 * the thigh, or past its side falls off it at LAP.slope, down to the seat (SEAT.under under the hips).
 */
function lapDrop(b, th, y, side) {
  const rIn = b.innerAt(th, clamp(y, b.yHem, b.yTop));
  if (!Number.isFinite(rIn)) return 0;
  const leg = b.legF[side], u = clamp((y - leg.hip[1]) / (leg.knee[1] - leg.hip[1]), 0, 1);
  const a = Math.abs(Math.sin(th) * rIn - (leg.hip[0] + (leg.knee[0] - leg.hip[0]) * u));
  const f = Math.cos(th) * rIn - (leg.hip[2] + (leg.knee[2] - leg.hip[2]) * u);
  const r = girthAt(b.girth[side].thigh, u);
  const lie = Math.max(-SEAT.under + SEAT.cloth, a < r ? Math.sqrt(r * r - a * a) : -(a - r) * LAP.slope) + LAP.margin;
  return clamp(f - lie, 0, LAP.drop);
}

function useBell(o, bell) {
  const geometry = bell ? o.geometry : o.origGeometry, skeleton = bell ? o.skeleton : o.origSkeleton;
  if (o.mesh.geometry === geometry && o.mesh.skeleton === skeleton) return;
  o.mesh.geometry = geometry;
  o.mesh.bind(skeleton, o.mesh.bindMatrix);
  // bind() sets the inverse from the bind matrix; an attached mesh keeps it as its world's.
  if (o.mesh.bindMode === THREE.AttachedBindMode) o.mesh.bindMatrixInverse.copy(o.mesh.matrixWorld).invert();
}

/** Let go of a binding's own GPU data: the weights, and the asset skeleton if only it used it. */
function free(b) {
  if (b.freed) return;
  b.freed = true;
  for (const o of b.own) {
    const g = o.geometry;
    // Only the attributes this file made are ours; the rest belong to every figure in the asset.
    for (const k of Object.keys(g.attributes)) if (k !== 'skinIndex' && k !== 'skinWeight') g.deleteAttribute(k);
    g.setIndex(null);
    g.morphAttributes = {};
    g.dispose();
    if (!o.shared) for (const s of [o.skeleton, o.origSkeleton]) if (o.mesh.skeleton !== s) THREE.Skeleton.prototype.dispose.call(s);
    owned.delete(o.mesh);
  }
  bindings.delete(b.scene);
}

/** Put a body back as the asset draws it, and take the panels off. */
function unbind(b) {
  for (const o of b.own) useBell(o, false);
  b.hang.removeFromParent();
  b.seatRoot.removeFromParent();
  free(b);
}

/**
 * The skirt of one figure: null when the body wears none. `bind(scene)` attaches it to a
 * new LOD and keeps its state; `apply(dt, { state, root, gait })` runs after the clip, the
 * gait and the arm layers each frame.
 */
export function createHumanSkirt(options) {
  return finish(createHumanSkirtSteps(options));
}

export function* createHumanSkirtSteps({ id = 'human', scene = null, maxLod = 3 } = {}) {
  void id; // nothing here is drawn at random: the same legs give the same skirt
  if (!scene) return null;
  const initial = bindings.has(scene) ? null : yield* skirtMeshSteps(scene);
  if (!initial && !bindings.has(scene)) return null;
  let cur = null;
  // State, in metres and radians, carried across a LOD swap: per panel, the waist and hem
  // displacement (2 x 2 numbers: left, front) and their velocities; the pendulum; the pace.
  const X = new Float64Array(N_PANELS * 4), V = new Float64Array(N_PANELS * 4);
  const pend = { f: 0, l: 0, vf: 0, vl: 0 }, pace = { x: new Float64Array(1), v: new Float64Array(1) };
  const prev = { forward: new THREE.Vector3(), p: new THREE.Vector3(), v: new THREE.Vector3(), dt: 0, has: 0 };
  const brake = new THREE.Vector3(); // remaining stop impulse, in world m/s
  let turn = 0;
  let mode = 'bell', seated = false;
  let seatKind = 'asset', reach = SEAT_REACH.bench, side = Infinity; // T-3553 round 10: what sitting goes over to (the lap, or the seat's drape); T-4743: the seat's side
  let fresh = false; // T-4310: the first frame of the bell after the lap holds the legs at once
  let shownF = 0, shownL = 0; // fitted skirt angles drawn before contact damping
  let timed = false; // T-4310: a timed frame has posed this figure (before it, the first one holds at once too)
  let lastRaise = NaN; // T-4310: the thigh's raise last frame (where a blend began within the frame)
  let mix = 0; // T-4310: how far the weights are over to the asset's own (the lap): 0 the panels, 1 the asset
  const mixIds = new Int32Array(8), mixWs = new Float64Array(8), bIds = new Int32Array(4), bWs = new Float64Array(4), sIds = new Int32Array(4), sWs = new Float64Array(4), kIds = new Int32Array(4), uIds = new Int32Array(8);
  // Scratch, so a frame allocates nothing.
  const need = new Float64Array(N_PANELS * SAMPLES), sy = new Float64Array(SAMPLES), sX = new Float64Array(SAMPLES), sZ = new Float64Array(SAMPLES), sR = new Float64Array(SAMPLES);
  const mX = new Float64Array(SAMPLES), mY = new Float64Array(SAMPLES), mZ = new Float64Array(SAMPLES), f3u = [0, 0, 0];
  let swayHit = 0; // T-4310: how far a leg standing where it was drawn is in the way of the bell's swing (m)
  const gainQ = new Float64Array(SAMPLES), gainH = new Float64Array(SAMPLES);
  const insetN = new Float64Array(N_PANELS * SAMPLES); // T-4310: the cloth's depth inside the waist line where each need was set (solve)
  const reqQ = new Float64Array(N_PANELS), reqH = new Float64Array(N_PANELS), tgtQ = new Float64Array(N_PANELS), tgtH = new Float64Array(N_PANELS);
  const mT = new THREE.Matrix4(), mC = new THREE.Matrix4(), mF = new THREE.Matrix4(), mB = new THREE.Matrix4();
  const pHip = new THREE.Vector3(), pKnee = new THREE.Vector3(), pAnk = new THREE.Vector3(), pBall = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qK = new THREE.Quaternion(), qHang = new THREE.Quaternion(), qHangInv = new THREE.Quaternion(), qUp = new THREE.Quaternion();
  const qKInv = new THREE.Quaternion(), tmpU = new THREE.Vector3(); // T-4310: the hang without its sway
  const qW = new THREE.Quaternion(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), f3 = [0, 0, 0];
  const pw = new THREE.Vector3(), vel = new THREE.Vector3(), acc = new THREE.Vector3();

  function bind(next) { return finish(bindSteps(next)); }
  function* bindSteps(next, found = null) {
    const lod = next?.userData?.chicago4d_human?.lod;
    finishBlend();
    // T-3553 round 10: a body left while draped on the seat goes back to the panels' weights.
    if (cur) for (const o of cur.own) restoreBell(o);
    cur = null;
    if (!next || (Number.isFinite(lod) && lod > maxLod)) return false;
    let b = bindings.get(next);
    if (!b || b.freed) {
      b = yield* makeBindingSteps(next, found ?? (yield* skirtMeshSteps(next)));
      if (b) bindings.set(next, b);
      yield;
    }
    if (!b) return false;
    cur = b;
    if (!timed) fresh = true;
    useCur(mode === 'bell' || mode === 'seat');
    if (mode === 'seat') { blendTo(b, mix, 'seat'); poseSeat(b); }
    // Pose the new body from the state as it is; the state itself is left as it was.
    const keep = X.slice();
    pose(0);
    X.set(keep);
    return true;
  }
  function useCur(bell) { if (cur) for (const o of cur.own) useBell(o, bell); }

  /** The pelvis-frame matrix of a bone below the pelvis, from the local transforms. */
  function chain(bone, out) {
    bone.updateMatrix(); out.copy(bone.matrix);
    for (let p = bone.parent; p && p !== cur.pelvis; p = p.parent) { p.updateMatrix(); out.premultiply(p.matrix); }
    return out;
  }

  /** The legs now, sampled into the bell's frame. */
  function sampleLegs(b) {
    let n = 0;
    for (const s of SIDES) {
      chain(b.bones.thigh[s], mT); chain(b.bones.calf[s], mC); chain(b.bones.foot[s], mF);
      pHip.setFromMatrixPosition(mT); pKnee.setFromMatrixPosition(mC); pAnk.setFromMatrixPosition(mF);
      const hasBall = !!b.bones.ball[s];
      if (hasBall) pBall.setFromMatrixPosition(chain(b.bones.ball[s], mB));
      n = segment(b, pHip, pKnee, ALONG.thigh, b.girth[s].thigh, n, CENTRE);
      n = segment(b, pKnee, pAnk, ALONG.calf, b.girth[s].calf, n, SECTIONS);
      n = segment(b, pAnk, hasBall ? pBall : pAnk, ALONG.foot, b.girth[s].foot, n, SECTIONS);
    }
    return n;
  }
  function segment(b, a, c, along, g, n, secs) {
    for (let i = 0; i < along.length; i++) {
      const u = along[i];
      tmp.copy(a).lerp(c, u);
      // T-4310: where it is in the bell's hang without its sway too, for whether it moved (measure).
      tmpU.copy(tmp).sub(b.Wc).applyQuaternion(qKInv).add(b.Wc);
      toFrame(b, tmpU, f3u);
      tmp.sub(b.Wc).applyQuaternion(qHangInv).add(b.Wc);
      toFrame(b, tmp, f3);
      const rho = girthAt(g, u) + MARGIN_M;
      // T-4325: indexed, not destructured through an iterator, for every leg sample every frame.
      for (let k = 0; k < secs.length; k++) { const sec = secs[k], up = sec[0], share = sec[1]; sX[n] = f3[0]; sy[n] = f3[1] + up * rho; sZ[n] = f3[2]; sR[n] = share * rho; mX[n] = f3u[0]; mY[n] = f3u[1] + up * rho; mZ[n] = f3u[2]; n++; }
    }
    return n;
  }

  function thighRaise(b) {
    let most = 0;
    for (const s of SIDES) {
      chain(b.bones.thigh[s], mT); chain(b.bones.calf[s], mC);
      pHip.setFromMatrixPosition(mT); pKnee.setFromMatrixPosition(mC);
      vA.subVectors(pHip, pKnee).normalize();
      most = Math.max(most, Math.acos(clamp(vA.dot(b.U), -1, 1)));
    }
    return most / DEG;
  }

  /** The hang: the pelvis's tilt since bind, mostly taken out, its turn kept; then the sway. */
  function hangRotation(b, dt) {
    qK.identity();
    if (b.hasParent) {
      const now = b.pelvis.quaternion;
      qa.copy(b.pelvisBindQ).invert().premultiply(now);              // delta = now * bind^-1, in the parent
      const u = b.upParent, p = qa.x * u.x + qa.y * u.y + qa.z * u.z;
      qb.set(u.x * p, u.y * p, u.z * p, qa.w);                          // the twist about up
      if (qb.lengthSq() < 1e-12) qb.identity(); else qb.normalize();
      qUp.copy(qb).invert().premultiply(qa);                            // the swing = delta * twist^-1
      if (qUp.w < 0) qUp.set(-qUp.x, -qUp.y, -qUp.z, -qUp.w);
      const ang = 2 * Math.acos(clamp(qUp.w, -1, 1));
      if (ang > SWING_MAX) qUp.slerp(qW.identity(), 1 - SWING_MAX / ang);
      qUp.slerp(qW.identity(), HANG);                                    // keep 1 - HANG of it
      // K = now^-1 * swing' * twist * bind
      qK.copy(now).invert().multiply(qUp).multiply(qb).multiply(b.pelvisBindQ);
    }
    // A redraw with no elapsed time must show the same swing. The damped
    // angles belong to the next integration step, even if we switch LOD.
    if (b.close && dt === 0) applySway(b, shownF, shownL);
    else applySway(b);
  }

  function applySway(b, forward = pend.f, lateral = pend.l) {
    qa.setFromAxisAngle(b.Lf, -forward);
    qb.setFromAxisAngle(b.Fw, lateral);
    qHang.copy(qK).multiply(qa).multiply(qb);
    qHangInv.copy(qHang).invert();
    qKInv.copy(qK).invert();
  }

  /** The pelvis's motion in the world: the pendulum and the pace. */
  function motion(b, dt) {
    b.pelvis.updateWorldMatrix(true, false);
    pw.setFromMatrixPosition(b.pelvis.matrixWorld);
    if (!(dt > 0)) return 0;
    // T-4543. A turning body carries the waistband first. Measure its yaw
    // around the upright in pelvis space, including turns made on the spot.
    // Ignore teleports and snap turns, which have no physical angular speed.
    b.pelvis.getWorldQuaternion(qW);
    vC.copy(b.Fw).applyQuaternion(qW);
    qW.invert();
    turn = 0;
    let af = 0, al = 0, vf = 0;
    if (prev.has && pw.distanceTo(prev.p) < 1.5) {
      vel.subVectors(pw, prev.p).divideScalar(dt);
      vA.copy(prev.forward).applyQuaternion(qW);
      const yaw = Math.atan2(vA.dot(b.Lf), vA.dot(b.Fw));
      if (Math.abs(yaw) < 0.65) {
        // Tangential slip in metres, smaller for a short or tailored coat.
        const limit = Math.min(0.046, 0.061 * b.len) * (b.coat ? 0.55 : b.close ? 0.75 : 1);
        turn = limit * clamp(yaw / (dt * 2.6), -1, 1);
      }
      tmp2.copy(vel).applyQuaternion(qW).applyQuaternion(qHangInv);
      vf = tmp2.dot(b.Fw);
      if (prev.has > 1) {
        // T-4367. Each velocity belongs to the middle of its interval.
        // Dividing by the latest frame alone exaggerates the tug on the
        // cloth on the short frame after a long one.
        acc.subVectors(vel, prev.v);
        const span = (prev.dt + dt) * 0.5;
        // A sudden halt can exceed the acceleration limit. Spread that
        // impulse over real frame time, including the last fraction, while
        // keeping both measured velocities intact for ordinary motion.
        const clipped = acc.lengthSq() > (PENDULUM.maxAccel * span) ** 2;
        const speedSq = vel.lengthSq();
        const stopping = speedSq < prev.v.lengthSq() && (speedSq === 0 || clipped);
        if (speedSq < STOP_IMPULSE ** 2 && (stopping || brake.lengthSq() > 0)) {
          brake.add(acc).clampLength(0, STOP_IMPULSE);
          acc.copy(brake).divideScalar(dt);
          if (acc.lengthSq() > PENDULUM.maxAccel ** 2) {
            acc.setLength(PENDULUM.maxAccel);
            brake.addScaledVector(acc, -dt);
          } else brake.set(0, 0, 0);
        } else {
          brake.set(0, 0, 0);
          acc.divideScalar(span);
          const m = acc.length(); if (m > PENDULUM.maxAccel) acc.multiplyScalar(PENDULUM.maxAccel / m);
        }
        tmp2.copy(acc).applyQuaternion(qW).applyQuaternion(qHangInv);
        af = tmp2.dot(b.Fw); al = tmp2.dot(b.Lf);
      }
      prev.v.copy(vel); prev.dt = dt; prev.has = 2;
    } else { prev.has = 1; brake.set(0, 0, 0); }
    prev.forward.copy(vC); prev.p.copy(pw);
    const { omega, zeta, length } = PENDULUM, max = b.swingMax;
    const steps = Math.max(1, Math.ceil(dt * 120)), h = dt / steps;
    for (let i = 0; i < steps; i++) {
      pend.vf += (-omega * omega * pend.f - 2 * zeta * omega * pend.vf - af / length) * h; pend.f += pend.vf * h;
      pend.vl += (-omega * omega * pend.l - 2 * zeta * omega * pend.vl - al / length) * h; pend.l += pend.vl * h;
      if (b.close || i + 1 === steps) {
        if (Math.abs(pend.f) > max) { pend.f = Math.sign(pend.f) * max; pend.vf = 0; }
        if (Math.abs(pend.l) > max) { pend.l = Math.sign(pend.l) * max; pend.vl = 0; }
      }
      // T-4872. A close skirt can find a stationary leg partway through a
      // long frame. Only damp the time spent in contact. The last substep
      // shares the ordinary leg and panel solve below.
      if (b.close && i + 1 < steps && Math.abs(pend.f) + Math.abs(pend.l) > 1e-4) {
        applySway(b);
        measure(b, sampleLegs(b), true);
        dampSway(h);
      }
    }
    spring(pace.x, pace.v, 0, Math.max(0, vf), OMEGA.pace, dt);
    return b.close ? h : dt;
  }

  /** How far each panel must open at each leg sample (radial, m), from the rays. */
  function measure(b, n, contactOnly = false) {
    if (!contactOnly) { need.fill(0); insetN.fill(0); }
    swayHit = 0;
    const swinging = Math.abs(pend.f) + Math.abs(pend.l) > 1e-4; // T-4310: no swing, nothing to stop
    const { allow, rayK, rayGain, raySin, rayCos, rowAllow, yHem, yTop, restS, inset } = b;
    for (let s = 0; s < n; s++) {
      // Where it stood (the allowance clears it there): it cannot push by more than it moved.
      // T-4456: and it opens the cloth as it moves, not all at once. Where the allowance under-reads
      // a rest leg (a coat's skirts drawn close over the thigh), a sample pushed nothing until it
      // had moved NEED_MIN and then its whole depth: the 1812 private's coat tails 10-15 cm out in
      // the first 1/120 s of his start, and his right hand, kept out of them, with them. A sample
      // now pushes at most PUSH_PER_MOVED times as far as it has moved; past a centimetre or two of
      // stride that is its whole depth, as before (the back vent stays lapped: test_human_coat).
      // T-4310: moved against the bell's hang, not counting its sway. The bell swinging a fraction of a degree
      // over a leg standing where it was drawn read as the leg moving, and its push (high on the cloth,
      // over a small share of the bone) opened the hem 5 to 6 cm and held it there as long as the sway
      // lasted: the coachman's livery and the frock coats stood off the legs 2 s after a stop. A leg that
      // has not moved stops the swing instead (swayHit, in pose), as cloth swinging onto a leg stops on it.
      const ex = mX[s] - restS[s * 3], ey = mY[s] - restS[s * 3 + 1], ez = mZ[s] - restS[s * 3 + 2];
      const moved = Math.sqrt(ex * ex + ey * ey + ez * ez);
      if (moved < NEED_MIN) {
        if (!swinging || sy[s] > yTop - 0.01 || sy[s] < yHem) continue;
        // T-4310: a coat's (heavier cloth cut close: tails, a livery, a blanket, a breechcloth) on every
        // ray the leg covers, as a push is measured below, not on its centre's ray alone: the Potawatomi
        // man's breechcloth swung back onto the back of a thigh standing still (the ray through the back
        // of it, not its side) 1.5 cm for half a second after he stood up. A skirt keeps its centre's
        // ray: its swing is the bell's own, and a close skirt drawn over the legs would stop on them.
        const X = sX[s], Z = sZ[s], rc = Math.hypot(X, Z), rho = sR[s];
        const f = clamp((sy[s] - yHem) / ((yTop - yHem) / (ROWS - 1)), 0, ROWS - 1), i0 = Math.min(ROWS - 2, Math.floor(f)), fa = f - i0;
        if (rc + rho < Math.min(rowAllow[i0], rowAllow[i0 + 1]) + SWAY_HIT_M) continue;
        if (b.close) {
          // T-4872. Blend across the two rays around the leg centre. On
          // Frances's fitted skirt a nearest-ray change alone could add
          // over 4 mm of penetration and abruptly stop a smooth swing.
          swayHit = Math.max(swayHit, rc + rho - b.allowAt(Math.atan2(X, Z), sy[s]) - SWAY_HIT_M);
          continue;
        }
        if (!b.coat) {
          const j = ((Math.round((Math.atan2(X, Z) / TAU) * RAYS) % RAYS) + RAYS) % RAYS;
          swayHit = Math.max(swayHit, rc + rho - (allow[i0 * RAYS + j] * (1 - fa) + allow[(i0 + 1) * RAYS + j] * fa) - SWAY_HIT_M);
          continue;
        }
        const phi = Math.atan2(X, Z), half = rc > rho ? Math.asin(rho / rc) : Math.PI;
        const j0 = Math.floor(((phi - half) / TAU) * RAYS), jEnd = Math.min(Math.ceil(((phi + half) / TAU) * RAYS), j0 + RAYS - 1);
        for (let jj = j0, j = ((j0 % RAYS) + RAYS) % RAYS; jj <= jEnd; jj++, j = j + 1 === RAYS ? 0 : j + 1) {
          const along = X * raySin[j] + Z * rayCos[j], perp = X * rayCos[j] - Z * raySin[j], disc = rho * rho - perp * perp;
          if (disc < 0) continue;
          const hit = along + Math.sqrt(disc) - (allow[i0 * RAYS + j] * (1 - fa) + allow[(i0 + 1) * RAYS + j] * fa) - SWAY_HIT_M;
          if (hit > swayHit) swayHit = hit;
        }
        continue;
      }
      if (contactOnly) continue;
      // A leg just under the hem still reaches into the cloth by its own girth (the calf of a
      // shin swung back under a coat's skirts): it pushes there with its section at the hem.
      let y = sy[s], rho = sR[s];
      if (y > yTop - 0.01) continue;
      const ye = Math.max(y, yHem + 0.01);
      if (ye !== y) {
        const dy = ye - y;
        if (Math.abs(dy) >= rho) continue;
        rho = Math.sqrt(rho * rho - dy * dy); y = ye; sy[s] = ye; sR[s] = rho;
      }
      const X = sX[s], Z = sZ[s], rc = Math.hypot(X, Z);
      const f = clamp((y - yHem) / ((yTop - yHem) / (ROWS - 1)), 0, ROWS - 1), i0 = Math.min(ROWS - 2, Math.floor(f)), fa = f - i0;
      // Deep inside the cloth on every ray: nothing to do (most of the leg, most frames).
      if (rc + rho < Math.min(rowAllow[i0], rowAllow[i0 + 1]) + NEED_MIN) continue;
      const phi = Math.atan2(X, Z), half = rc > rho ? Math.asin(rho / rc) : Math.PI;
      const j0 = Math.floor(((phi - half) / TAU) * RAYS), j1 = Math.ceil(((phi + half) / TAU) * RAYS);
      const jEnd = Math.min(j1, j0 + RAYS - 1);
      for (let jj = j0, j = ((j0 % RAYS) + RAYS) % RAYS; jj <= jEnd; jj++, j = j + 1 === RAYS ? 0 : j + 1) {
        const a = allow[i0 * RAYS + j] * (1 - fa) + allow[(i0 + 1) * RAYS + j] * fa;
        if (rc + rho - a < NEED_MIN) continue;
        const along = X * raySin[j] + Z * rayCos[j], perp = X * rayCos[j] - Z * raySin[j], disc = rho * rho - perp * perp;
        if (disc < 0) continue;
        const d = Math.min(along + Math.sqrt(disc) - a, PUSH_PER_MOVED * moved);
        if (d < NEED_MIN) continue;
        const v = d / rayGain[j], ins = (inset[i0 * RAYS + j] * (1 - fa) + inset[(i0 + 1) * RAYS + j] * fa) / rayGain[j];
        for (let q = 0; q < 2; q++) { const k = rayK[j * 2 + q], c = k * SAMPLES + s; if (v > need[c]) { need[c] = v; insetN[c] = ins; } }
      }
    }
  }

  /** Each panel's least opening at the knee and at the hem that holds every sample. */
  function solve(b, n) {
    const { yTop, len, tMid, wA, wB } = b, lamH = 1 / tMid;
    // How much of the waist bone's and the hem bone's opening the cloth at each sample's height gets.
    for (let s = 0; s < n; s++) {
      const t = (yTop - sy[s]) / len, A = wA(t), Bw = wB(t), lam = t / tMid, mu = (t - tMid) / (1 - tMid);
      gainQ[s] = A * (1 - Bw) * lam + A * Bw * (lam - lamH * mu); gainH[s] = A * Bw * mu;
    }
    // Each sample's shortfall is taken up by the bone that carries the cloth there: the hem bone
    // where its share is the larger (over half the waist's), the waist bone above. T-4456: shared
    // between them across a band about that line (HAND_OFF), not handed from one to the other at
    // it: a knee sample crossing it in one frame moved the front panels' waist opening 7-11 cm and
    // the hem's back 3 cm at once (John Glessner's coat mid-walk and at his stop), and the hand
    // kept out of the skirts was put out with them. Either way the sample is held out: what is
    // added to the two is exactly its shortfall, a share to each.
    // T-4310: the waist bone turns its line about P to aim it at Q plus its opening; cloth lying inside
    // that line (insetN, by its depth at rest) turns with it and comes out short of it by that depth
    // times (cos of the line's rest slope / cos of its slope now) - 1: nothing for a small push, 5 to 6
    // cm when a thigh raised onto a bench turns the front panels 50 degrees. So once the first passes
    // have set the opening, the shortfall of cloth carried by the waist bone is taken again with that
    // added (two more passes, each with the slope the last one left; bounded, as the opening is).
    const { panelPr, panelQr, panelCos0 } = b, D = len * tMid;
    for (let k = 0; k < N_PANELS; k++) {
      let uQ = 0, uH = 0;
      for (let pass = 0; pass < 4; pass++) {
        let fac = 0;
        if (pass >= 2) { const tan = (panelQr[k] - panelPr[k] + Math.min(uQ, MAX_WAIST_M)) / D; fac = Math.max(0, panelCos0[k] * Math.sqrt(1 + tan * tan) - 1); }
        for (let s = 0; s < n; s++) {
          const c = k * SAMPLES + s, nd = need[c]; if (!nd) continue;
          const a = gainQ[s], bb = gainH[s];
          const canQ = a > GAIN_MIN, canH = bb > GAIN_MIN;
          if (!canQ && !canH) continue;
          const t = !canQ ? 1 : !canH ? 0 : smooth((bb / a - HAND_OFF[0]) / (HAND_OFF[1] - HAND_OFF[0])) * smooth((bb - GAIN_MIN) / GAIN_MIN);
          const short = nd + (1 - t) * fac * insetN[c] - a * uQ - bb * uH;
          if (!(short > 0)) continue;
          if (t > 0) uH += (t * short) / bb;
          if (t < 1) uQ += ((1 - t) * short) / a;
        }
      }
      reqQ[k] = clamp(uQ, 0, MAX_WAIST_M); reqH[k] = clamp(uH, 0, MAX_HEM_M);
    }
  }

  function dampSway(dt) {
    if (swayHit > 0 && dt > 0) {
      const k = Math.exp(-SWAY_STOP * dt * Math.min(1, swayHit / SWAY_FULL_M));
      pend.f *= k; pend.l *= k; pend.vf *= k; pend.vl *= k;
    }
  }

  /** Set the bones, advancing the cloth only on a timed frame. */
  function pose(dt, windX = 0, windZ = 0) {
    const b = cur; if (!b) return;
    const atOnce = fresh; if (dt > 0) { fresh = false; timed = true; }
    hangRotation(b, dt);
    // Only the swing changes during this step. Keep the pelvis rotation.
    const contactDt = dt > 0 ? motion(b, dt) : 0;
    if (dt > 0) {
      applySway(b);
      shownF = pend.f; shownL = pend.l;
    }
    b.hang.quaternion.copy(qHang);
    const n = sampleLegs(b);
    measure(b, n); solve(b, n);
    // T-4310: a swing that meets a leg standing still loses its way (seen next frame), as cloth does on a leg.
    dampSway(contactDt);
    const lamH = 1 / b.tMid;
    for (let k = 0; k < N_PANELS; k++) {
      const l = (k + N_PANELS - 1) % N_PANELS, r = (k + 1) % N_PANELS;
      tgtQ[k] = Math.max(reqQ[k], b.spread * Math.max(reqQ[l], reqQ[r]));
    }
    // A close skirt's back moves as one across the seat (backSpread), panel to panel behind the hips.
    if (b.backSpread > b.spread) for (let pass = 0; pass < 2; pass++) for (let k = 0; k < N_PANELS; k++) {
      if (!(b.dir[k][1] < BACK_COS)) continue;
      for (let side = 0; side < 2; side++) { const m = side ? (k + 1) % N_PANELS : (k + N_PANELS - 1) % N_PANELS; if (b.dir[m][1] < BACK_COS) tgtQ[k] = Math.max(tgtQ[k], b.backSpread * tgtQ[m]); }
    }
    for (let k = 0; k < N_PANELS; k++) {
      const l = (k + N_PANELS - 1) % N_PANELS, r = (k + 1) % N_PANELS;
      tgtH[k] = Math.max(reqH[k], tgtQ[k] * (1 + b.flare * (lamH - 1)), b.spread * Math.max(reqH[l], reqH[r]));
    }
    // The whole bell follows its mean push, and the hem trails with the pace.
    let sQx = 0, sQz = 0, sHx = 0, sHz = 0;
    for (let k = 0; k < N_PANELS; k++) { const [dx, dz] = b.dir[k]; sQx += tgtQ[k] * dx; sQz += tgtQ[k] * dz; sHx += tgtH[k] * dx; sHz += tgtH[k] * dz; }
    const sh = b.shift / N_PANELS, trail = b.trail * Math.min(TRAIL.max, TRAIL.perMS * pace.x[0]);
    sQx *= sh; sQz *= sh; sHx *= sh; sHz = sHz * sh - trail; sQz -= trail * 0.5;
    // T-4796. Project world wind into the hanging frame. Only the lee
    // panels can billow outward. The waistband, gait and leg constraints
    // retain sole control of clearance and the hem springs ease the lift.
    let breezeX = 0, breezeZ = 0;
    if (dt > 0 && (windX || windZ) && mode === 'bell' && mix === 0) {
      // motion() has already inverted the pelvis rotation in qW.
      tmp2.set(windX, 0, windZ).applyQuaternion(qW).applyQuaternion(qHangInv);
      const give = Math.min(1, b.len / 0.7) * (b.coat ? 0.55 : b.close ? 0.75 : 1);
      breezeX = tmp2.dot(b.Lf) * give;
      breezeZ = tmp2.dot(b.Fw) * give;
    }
    // Nothing pushing and nothing still moving: the panels at rest (the asset as drawn).
    let still = trail === 0 && turn === 0 && breezeX === 0 && breezeZ === 0;
    for (let k = 0; k < N_PANELS && still; k++) if (tgtQ[k] || tgtH[k]) still = false;
    for (let i = 0; i < X.length && still; i++) if (X[i] || V[i]) still = false;
    if (still) {
      if (!b.atRest) { for (let k = 0; k < N_PANELS; k++) { b.waist[k].quaternion.identity(); b.hem[k].quaternion.identity(); } b.atRest = true; }
      return;
    }
    b.atRest = false;
    for (let k = 0; k < N_PANELS; k++) {
      const [dx, dz] = b.dir[k], o = k * 4;
      // T-4310: how far out each bone was before this frame, so a push opens it at most OPEN_MS.
      const wasQ = X[o] * dx + X[o + 1] * dz, wasH = X[o + 2] * dx + X[o + 3] * dz, open = atOnce ? Infinity : OPEN_MS * dt;
      if (dt > 0) {
        spring(X, V, o, tgtQ[k] * dx + sQx, b.omega.waist, dt); spring(X, V, o + 1, tgtQ[k] * dz + sQz, b.omega.waist, dt);
        // Tangent to the panel, so the radial leg clearance stays independent.
        // Reuse the hem springs so the fabric catches up after the turn stops.
        const hem = tgtH[k] + Math.max(0, dx * breezeX + dz * breezeZ);
        spring(X, V, o + 2, hem * dx + sHx + dz * turn, b.omega.hem, dt);
        spring(X, V, o + 3, hem * dz + sHz - dx * turn, b.omega.hem, dt);
      }
      // The leg holds the panel out however the spring lags, opening it as fast as a leg swings (an
      // untimed frame, a bind, at once).
      // T-4310: OPEN_MS is how fast the cloth at Q goes out, and the waist bone turns its line to aim it
      // at Q plus the opening: past a small turn Q itself goes out by less than the aim (by cos^3 of the
      // line's slope against its rest), so a thigh raised fast onto a stair (55 degrees in a quarter of a
      // second) was held to a third of the speed meant and came 2 cm through a breechcloth on each step.
      const tq = (b.panelQr[k] - b.panelPr[k] + Math.max(0, wasQ)) / (b.len * b.tMid), c0 = b.panelCos0[k];
      const openQ = open * Math.min(OPEN_TURN_MAX, (1 + tq * tq) ** 1.5 * c0 * c0 * c0);
      hold(o, dt > 0 ? Math.min(reqQ[k], wasQ + openQ) : reqQ[k], MAX_WAIST_M, dx, dz);
      hold(o + 2, dt > 0 ? Math.min(reqH[k], wasH + open) : reqH[k], MAX_HEM_M, dx, dz);
      if (dt > 0 && !needsMotion(o)) for (let i = 0; i < 4; i++) { X[o + i] = 0; V[o + i] = 0; }
      // The waist bone swings P->Q onto Q + its displacement; the hem bone Q'->H onto H + its own.
      const Pk = b.P[k], Qk = b.Q[k], Hk = b.H[k];
      vA.subVectors(Qk, Pk); vB.copy(Qk).addScaledVector(b.Lf, X[o]).addScaledVector(b.Fw, X[o + 1]).sub(Pk);
      qa.setFromUnitVectors(vA.normalize(), vB.normalize());
      b.waist[k].quaternion.copy(qa);
      // Q' = P + R (Q - P); the hem's line from Q' to H + its displacement.
      vC.subVectors(Qk, Pk).applyQuaternion(qa).add(Pk);
      vB.copy(Hk).addScaledVector(b.Lf, X[o + 2]).addScaledVector(b.Fw, X[o + 3]).sub(vC);
      vA.subVectors(Hk, Qk);
      qb.setFromUnitVectors(vA.normalize(), vB.normalize());
      b.hem[k].quaternion.copy(qa).invert().multiply(qb);
    }
  }
  /** The panel held out to `req` along its own direction, and never past `max`. */
  function hold(i, req, max, dx, dz) {
    const rad = X[i] * dx + X[i + 1] * dz;
    if (rad < req) { X[i] += (req - rad) * dx; X[i + 1] += (req - rad) * dz; }
    const m = Math.hypot(X[i], X[i + 1]); if (m > max) { X[i] *= max / m; X[i + 1] *= max / m; }
  }
  const needsMotion = (o) => { for (let i = 0; i < 4; i++) if (Math.abs(X[o + i]) > 1e-5 || Math.abs(V[o + i]) > 1e-4) return true; return false; };

  function apply(dt, { state = 'standing', root = null, gait = null, seat = null, windX = 0, windZ = 0 } = {}) {
    void root; void gait; // the legs and the pelvis say it all; the gait's numbers are not needed
    if (!cur) return;
    dt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
    const raise = thighRaise(cur), raised = lastRaise;
    lastRaise = raise;
    // T-3553 round 10: sat on a seat by a posture (`seat`: its name in SEAT_REACH, or { reach, side } in metres),
    // the cloth drapes on the seat; seated without one, the asset's own lap, as before. Chosen as the
    // figure sits down and kept until it stands. Sitting onto a seat, the drape starts from SEAT_DEG[0]
    // of thigh raise (back below SEAT_DEG[1]), so it lands while the legs still move, not after them.
    const r = typeof seat === 'string' ? SEAT_REACH[seat] : seat && typeof seat === 'object' ? seat.reach : undefined;
    const w = seat && typeof seat === 'object' ? seat.side ?? Infinity : Infinity;
    const onSeat = state !== 'seated' && r > 0 && (mix === 0 || seatKind === 'seat');
    const [on, off] = onSeat ? SEAT_DEG : [SEATED_DEG, STAND_DEG];
    seated = state === 'seated' || (seated ? raise > off : raise > on);
    if (seated && mode === 'bell') {
      const next = r === undefined || !(r > 0) ? 'asset' : 'seat';
      if (mix === 0 || next === seatKind) { seatKind = next; if (next === 'seat') { reach = r; side = w; } }
    }
    const want = seated ? seatKind : 'bell';
    // T-4310: a blend starts when the thigh crossed the line, within the frame, not at the frame's end,
    // so it runs the same at any rate (a record's 'seated' starts at the frame).
    let since = dt;
    if (want !== mode) {
      mode = want;
      turn = 0; prev.has = 0; // the pelvis's last place is stale: no kick when the bell comes back
      // The bell comes back holding the legs where the lap left them, not opening after them.
      if (mode === 'bell') fresh = true;
      const line = mode !== 'bell' ? on : off;
      if (state !== 'seated' && Number.isFinite(raised) && raise !== raised) since = dt * clamp((raise - line) / (raise - raised), 0, 1);
    }
    // T-4310: the weights go over to the lap, or back to the panels, over BLEND_S (an untimed frame at once).
    const target = mode !== 'bell' ? 1 : 0;
    if (seatKind === 'seat' && (mix > 0 || target)) poseSeat(cur);
    if (mix !== target) {
      const span = seatKind === 'seat' ? SEAT_BLEND_S : BLEND_S;
      mix = !(dt > 0) ? target : target ? Math.min(1, mix + since / span) : Math.max(0, mix - since / span);
      blendTo(cur, smooth(mix), seatKind);
      if (mix === 1) { X.fill(0); V.fill(0); shownF = shownL = pend.f = pend.l = pend.vf = pend.vl = 0; }
    }
    if (mode !== 'bell' && mix === 1) return;
    pose(dt, windX, windZ);
  }

  /** T-4310: a blend cut short (a new LOD, a release) ends where it was going. */
  function finishBlend() {
    const target = mode !== 'bell' ? 1 : 0;
    if (!cur || mix === target) return;
    mix = target;
    blendTo(cur, mix, seatKind);
    if (mix === 1) { X.fill(0); V.fill(0); shownF = shownL = pend.f = pend.l = pend.vf = pend.vl = 0; }
  }

  /**
   * T-4310: one vertex's weights `a` of the way from the panels' (bIds/bWs, nb of them) to the asset's
   * (sIds/sWs, ns), into mixIds/mixWs; returns how many (at most four). Where the two together have
   * four bones or fewer, the straight blend. Where they have more, a straight blend would need more
   * than four, and dropping the smallest makes the cloth jump as one drops out; so it goes in four
   * straight steps that never need more than four, through the four bones that carry most of the
   * halfway blend (K, holding the largest of each): the panels' weights on their own bones in K, the
   * halfway blend on K, the asset's on its own bones in K, the asset's. Continuous, and exact at 0 and 1.
   */
  function blendWeights(nb, ns, a) {
    let m = 0;
    const add = (id, w) => { let j = 0; while (j < m && mixIds[j] !== id) j++; if (j === m) { mixIds[m] = id; mixWs[m] = 0; m++; } mixWs[j] += w; };
    for (let c = 0; c < nb; c++) add(bIds[c], 0);
    for (let c = 0; c < ns; c++) add(sIds[c], 0);
    const union = m;
    const wB = (id) => { let w = 0, t = 0; for (let c = 0; c < nb; c++) { t += bWs[c]; if (bIds[c] === id) w = bWs[c]; } return t > 0 ? w / t : 0; };
    const wS = (id) => { let w = 0, t = 0; for (let c = 0; c < ns; c++) { t += sWs[c]; if (sIds[c] === id) w = sWs[c]; } return t > 0 ? w / t : 0; };
    if (union <= 4) { for (let j = 0; j < m; j++) mixWs[j] = (1 - a) * wB(mixIds[j]) + a * wS(mixIds[j]); return m; }
    // K: the four largest of the halfway blend, holding the largest of each set.
    for (let j = 0; j < m; j++) mixWs[j] = 0.5 * wB(mixIds[j]) + 0.5 * wS(mixIds[j]);
    for (let p = 0; p < m; p++) { let best = p; for (let q = p + 1; q < m; q++) if (mixWs[q] > mixWs[best]) best = q; const ti = mixIds[p], tw = mixWs[p]; mixIds[p] = mixIds[best]; mixWs[p] = mixWs[best]; mixIds[best] = ti; mixWs[best] = tw; }
    const topOf = (n, ids, ws) => { let k = 0; for (let c = 1; c < n; c++) if (ws[c] > ws[k]) k = c; return ids[k]; };
    for (const id of [topOf(nb, bIds, bWs), topOf(ns, sIds, sWs)]) {
      let j = 0; while (j < m && mixIds[j] !== id) j++;
      if (j >= 4) { // swap it in for the smallest of K not the other set's largest
        let r = 3; if (mixIds[r] === topOf(nb, bIds, bWs) || mixIds[r] === topOf(ns, sIds, sWs)) r = 2;
        const t = mixIds[r]; mixIds[r] = mixIds[j]; mixIds[j] = t;
      }
    }
    for (let c = 0; c < 4; c++) kIds[c] = mixIds[c];
    for (let c = 0; c < union; c++) uIds[c] = mixIds[c];
    const inK = (id) => kIds[0] === id || kIds[1] === id || kIds[2] === id || kIds[3] === id;
    // Each end on K (its mass off K moved onto its own bones in K, by their shares), and the halfway.
    let tB = 0, tS = 0, tM = 0;
    for (let c = 0; c < 4; c++) { const id = kIds[c]; tB += wB(id); tS += wS(id); tM += 0.5 * wB(id) + 0.5 * wS(id); }
    const bK = (id) => (inK(id) && tB > 0 ? wB(id) / tB : 0), sK = (id) => (inK(id) && tS > 0 ? wS(id) / tS : 0), mK = (id) => (inK(id) ? (0.5 * wB(id) + 0.5 * wS(id)) / tM : 0);
    const u = clamp(a * 4, 0, 4), step = Math.min(3, Math.floor(u)), f = u - step;
    const ends = [[wB, bK], [bK, mK], [mK, sK], [sK, wS]][step];
    // The bones the step needs: its two ends' (at most four).
    m = 0;
    for (let c = 0; c < union; c++) { const id = uIds[c], w = (1 - f) * ends[0](id) + f * ends[1](id); if (w > 0) { mixIds[m] = id; mixWs[m] = w; m++; } }
    return m;
  }

  /**
   * T-4310: each driven garment's weights `a` of the way from the panels' (0) to the asset's own (1).
   * At 0 and 1 each is exactly as before: its own copy of the weights on the panels' skeleton, or the
   * asset's geometry and skeleton. Between, its own copy holds the blend (the asset's bones are the
   * first bones of the panels' skeleton, at the same places): the four largest of the two sets'
   * influences, summing to 255; the panels' weights are kept aside until the blend ends.
   */
  function blendTo(b, a, kind = 'asset') {
    const draped = kind === 'seat', plan = draped ? seatPlan(b, reach, side) : null;
    for (const o of b.own) {
      const g = o.geometry, I = g.attributes.skinIndex, W = g.attributes.skinWeight;
      if (a <= 0 || (a >= 1 && !draped)) {
        restoreBell(o);
        useBell(o, a <= 0);
        continue;
      }
      if (!o.blend) o.blend = { I: I.array.slice(), W: W.array.slice() };
      useBell(o, true);
      // T-3553 round 10: the seat's drape is weights on the panels' own skeleton, so it stays on it.
      const seatW = draped ? seatWeights(b, o, plan) : null;
      if (a >= 1) { I.array.set(seatW.I); W.array.set(seatW.W); I.needsUpdate = true; W.needsUpdate = true; continue; }
      const bI = o.blend.I, bW = o.blend.W;
      const sI = draped ? null : o.origGeometry.attributes.skinIndex, sW = draped ? null : o.origGeometry.attributes.skinWeight;
      const I8 = I.array, W8 = W.array;
      for (let i = 0, n = I.count; i < n; i++) {
        let nb = 0, ns = 0;
        for (let c = 0; c < 4; c++) { const w = bW[i * 4 + c]; if (w) { bIds[nb] = bI[i * 4 + c]; bWs[nb] = w; nb++; } }
        if (draped) { for (let c = 0; c < 4; c++) { const w = seatW.W[i * 4 + c]; if (w) { sIds[ns] = seatW.I[i * 4 + c]; sWs[ns] = w; ns++; } } }
        else for (let c = 0; c < 4; c++) { const w = sW.getComponent(i, c); if (w > 0) { sIds[ns] = sI.getComponent(i, c); sWs[ns] = w; ns++; } }
        const m = blendWeights(nb, ns, a);
        // As bytes summing to 255, the rounding to the largest.
        let sum = 0, big = 0; for (let c = 0; c < m; c++) { sum += mixWs[c]; if (mixWs[c] > mixWs[big]) big = c; }
        let left = 255;
        for (let c = 0; c < 4; c++) {
          const q = c < m && sum > 0 ? Math.round((mixWs[c] / sum) * 255) : 0;
          I8[i * 4 + c] = c < m ? mixIds[c] : 0; W8[i * 4 + c] = q; left -= q;
        }
        W8[i * 4 + big] += left;
      }
      I.needsUpdate = true; W.needsUpdate = true;
    }
  }

  /** T-3553 round 10: a garment's own copy of the panels' weights back where it was (after a drape or a blend). */
  function restoreBell(o) {
    if (!o.blend) return;
    const I = o.geometry.attributes.skinIndex, W = o.geometry.attributes.skinWeight;
    I.array.set(o.blend.I); W.array.set(o.blend.W); I.needsUpdate = true; W.needsUpdate = true; o.blend = null;
  }

  /**
   * T-3553 round 10: the seat's bones for this frame (SEAT), in the pelvis's own frame. Down the back
   * to the fold with the pelvis; `lay_k` turns what is below the fold back level along the seat, its
   * fold put on the seat (SEAT.under under the hip joints, level in the world); `drop_k` hangs what is
   * past the seat's edge straight down from it, squashed if it would reach the ground under the feet.
   */
  const sInv = new THREE.Matrix4(), sG = new THREE.Matrix4(), sT = new THREE.Matrix4(), sRot = new THREE.Matrix4(), sS = new THREE.Matrix4();
  const upL = new THREE.Vector3(), backL = new THREE.Vector3(), down0 = new THREE.Vector3(), pk = new THREE.Vector3(), pv = new THREE.Vector3(), ek = new THREE.Vector3(), dk = new THREE.Vector3();
  const qLay = new THREE.Quaternion(), qDrop = new THREE.Quaternion(), sS2 = new THREE.Matrix4();
  const kQ = new THREE.Quaternion(), kM = new THREE.Matrix4(), kT = new THREE.Matrix4();
  /** `out` = I + (k - 1) a a^T: a squash by k along the unit axis `a` (T-3553 round 12). */
  function squash(out, a, k) {
    const e = k - 1;
    return out.set(1 + e * a.x * a.x, e * a.x * a.y, e * a.x * a.z, 0,
      e * a.y * a.x, 1 + e * a.y * a.y, e * a.y * a.z, 0,
      e * a.z * a.x, e * a.z * a.y, 1 + e * a.z * a.z, 0, 0, 0, 0, 1);
  }
  // T-4743 round 15: v + k (up . v) a, a lean along `a` by k per unit along `up` (in toward the top below it).
  function shear(out, a, up, k) {
    return out.set(1 + k * a.x * up.x, k * a.x * up.y, k * a.x * up.z, 0,
      k * a.y * up.x, 1 + k * a.y * up.y, k * a.y * up.z, 0,
      k * a.z * up.x, k * a.z * up.y, 1 + k * a.z * up.z, 0, 0, 0, 0, 1);
  }
  function poseSeat(b) {
    const plan = seatPlan(b, reach, side);
    // T-3553 round 11: the lap's bones are their thigh or shin, in the pelvis's frame.
    for (const s of SIDES) {
      const k = s === 'l' ? 0 : 1;
      chain(b.bones.thigh[s], b.lap[k].matrix); b.lap[k].matrixWorldNeedsUpdate = true;
      chain(b.bones.calf[s], b.lap[2 + k].matrix); b.lap[2 + k].matrixWorldNeedsUpdate = true;
      // T-4718: the knee's half-bend bone: the thigh, then the shin's place in it turned half way from its
      // bind turn to its turn now (LAP_KNEE), lowered and as drawn alike. A shin not on its thigh: the shin.
      const calf = b.bones.calf[s], q0 = b.kneeQ0[s];
      if (q0) {
        kQ.copy(q0).slerp(calf.quaternion, 0.5);
        kM.compose(calf.position, kQ, calf.scale).premultiply(chain(b.bones.thigh[s], kT));
      } else kM.copy(b.lap[2 + k].matrix);
      b.lap[4 + k].matrix.copy(kM); b.lap[6 + k].matrix.copy(kM);
      b.lap[4 + k].matrixWorldNeedsUpdate = true; b.lap[6 + k].matrixWorldNeedsUpdate = true;
    }
    b.pelvis.updateWorldMatrix(true, false);
    sInv.copy(b.pelvis.matrixWorld).invert();
    upL.set(0, 1, 0).transformDirection(sInv);
    down0.copy(b.U).negate();
    qDrop.setFromUnitVectors(down0, tmp.copy(upL).negate());
    // The ground under the feet, along the world's up from the hips (pelvis frame).
    let ground = Infinity;
    for (const s of SIDES) {
      const ball = b.bones.ball[s];
      chain(ball ?? b.bones.foot[s], mT); tmp2.setFromMatrixPosition(mT).sub(b.O);
      ground = Math.min(ground, tmp2.dot(upL) - (ball ? 0.03 : 0.07));
    }
    const h0 = plan.yFold;
    for (let k = 0; k < N_PANELS; k++) {
      // T-4743: the way this panel's cloth lies along the seat (seatPlan; straight back: -Fw), level in the world.
      backL.copy(b.Fw).multiplyScalar(plan.dz[k]).addScaledVector(b.Lf, plan.dx[k]);
      backL.addScaledVector(upL, -backL.dot(upL));
      if (backL.lengthSq() < 1e-9) backL.copy(b.Fw).multiplyScalar(plan.dz[k]).addScaledVector(b.Lf, plan.dx[k]); backL.normalize();
      qLay.setFromUnitVectors(down0, backL);
      pk.copy(b.O).addScaledVector(b.U, plan.yFold).addScaledVector(b.Fw, plan.z[k]).addScaledVector(b.Lf, plan.x[k]);
      pv.copy(pk).addScaledVector(upL, h0 + (plan.spill ? SEAT_ROUND.round : 0) - tmp.subVectors(pk, b.O).dot(upL));
      // T-3553 round 12: what stood off behind the fold's line lies that far over the seat once turned (a
      // tail's flare: 3 to 5 cm over the review's box, a tongue in the air), so its height over the seat is
      // pressed to SEAT.press of it, about the seat's line: the layers keep their order, a hair apart.
      // T-4743 round 14: on a seat with side edges, stretched along the way it lies (plan.S) so that the
      // cloth the fold turns (plan.Lg of it, the same for every panel) reaches this panel's own edge.
      sG.makeTranslation(pv.x, pv.y, pv.z);
      if (plan.spill) sG.multiply(squash(sS2, backL, plan.S[k]));
      sG.multiply(squash(sS, upL, SEAT.press)).multiply(sRot.makeRotationFromQuaternion(qLay)).multiply(sT.makeTranslation(-pk.x, -pk.y, -pk.z));
      b.lay[k].matrix.copy(sG); b.lay[k].matrixWorldNeedsUpdate = true;
      const Lk = plan.L[k];
      if (!Number.isFinite(Lk)) { b.drop[k].matrix.copy(sG); b.drop[k].matrixWorldNeedsUpdate = true; continue; }
      dk.copy(b.O).addScaledVector(b.U, plan.yFold - (plan.spill ? plan.Lg : Lk)).addScaledVector(b.Fw, plan.z[k]).addScaledVector(b.Lf, plan.x[k]);
      // T-4743 round 15 (SEAT_ROUND): on a seat with side edges the fall's top hangs SEAT_ROUND.round out past
      // the edge (what stood out past the fold's line there, plan.top, taken back), its own flare kept below.
      // Its own widening below is taken back by a shear (the fall leans in by 1 - SEAT_ROUND.flare of its slope
      // at rest along the way it lies), so the layers at one height (an apron over the skirt) keep their gap.
      ek.copy(pv).addScaledVector(backL, plan.spill ? Lk + SEAT_ROUND.round - plan.top[k] : Lk);
      const long = plan.yFold - (plan.spill ? plan.Lg : Lk) - b.yHem, room = tmp.subVectors(ek, b.O).dot(upL) - ground - 0.01;
      const ks = long > 0.01 ? clamp(room / long, 0.05, 1) : 1;
      // Squashed along the world's up about the edge: S = I + (ks - 1) up up^T. T-3553 round 12: and what
      // stood off behind the fold's line hangs that far out from the edge (Philip Peck's tails 6 to 8 cm
      // out past the box's back), so its distance out is pressed to SEAT.press of it: it hangs down the
      // seat's back, not off it.
      sG.makeTranslation(ek.x, ek.y, ek.z).multiply(squash(sS, upL, ks))
        .multiply(plan.spill ? shear(sS2, backL, upL, (1 - SEAT_ROUND.flare) * plan.slope[k]) : squash(sS2, backL, SEAT.press))
        .multiply(sRot.makeRotationFromQuaternion(qDrop)).multiply(sT.makeTranslation(-dk.x, -dk.y, -dk.z));
      b.drop[k].matrix.copy(sG); b.drop[k].matrixWorldNeedsUpdate = true;
    }
  }

  const round = (x) => Math.round(x * 1e6) / 1e6;
  function snapshot() {
    let hem = 0;
    for (let k = 0; k < N_PANELS; k++) hem = Math.max(hem, Math.hypot(X[k * 4 + 2], X[k * 4 + 3]));
    return {
      bound: !!cur, mode, panels: N_PANELS, meshes: cur ? cur.own.length : 0,
      hem_open_m: round(hem), blend: round(mix), sway_deg: [round(pend.f / DEG), round(pend.l / DEG)], pace_ms: round(pace.x[0]),
      state: Array.from(X, round).concat(Array.from(V, round)),
    };
  }

  /** Let go of one body's panels (its teardown also does this, through the skeleton). */
  function release(target) {
    const b = bindings.get(target);
    if (!b) return;
    if (b === cur) { finishBlend(); cur = null; }
    unbind(b);
  }

  /**
   * T-3553 (the owner, 2026-11-30: "in 1904 i saw people holding brooms and they penetrated
   * through their dresses"): how far the world point `p` is inside the hanging cloth, in world
   * metres (above 0: inside; below: that far clear), and the way out of it, level in the world,
   * into `out`. Measured against the cloth's outer surface as drawn (every layer of it, the apron
   * over the skirt), hung from the bell's own hang (so a body bent over its work leaves the skirt
   * hanging), and held out as far as the panels hold it now (a leg pushing it on the walk). Below
   * the hem down to the ground the hem's own round counts: what is under a skirt is out of sight.
   * Null over the waist, far under the hem, seated (the asset's own lap) or with no bell.
   */
  /** How far panel `k` is pushed out along the ray (sn, cs), at the knee's or the hem's share (depth). */
  function rayAlong(o, sn, cs) { return Math.max(0, X[o] * sn + X[o + 1] * cs); }
  function rayPush(k, sn, cs, hem, knee) { return hem > 0 ? rayAlong(k * 4, sn, cs) * (1 - hem) + rayAlong(k * 4 + 2, sn, cs) * hem : rayAlong(k * 4, sn, cs) * knee; }
  function depth(p, out = null) {
    const b = cur;
    if (!b || mode !== 'bell') return null;
    b.hang.updateWorldMatrix(true, false);
    // T-4325 (H40): the hang's inverse kept while its world matrix is the one it was taken from
    // (its count in human-world-matrices.js, read as worldStamp reads it; not imported, so this
    // module brings no import of its own beside three and human-skeletons.js to the tools that load
    // it on its own): a hand's cloth probes ask a dozen points a side of one unchanged hang, and
    // each inverted the same matrix to the same numbers. No count (0) inverts every time, as before.
    const st = b.hang.c4dWorld ? b.hang.c4dWorld.stamp : 0, inv = b.hangInv ??= new THREE.Matrix4();
    if (st === 0 || st !== b.hangInvAt || b.hangInvOf !== b.hang) { inv.copy(b.hang.matrixWorld).invert(); b.hangInvAt = st; b.hangInvOf = b.hang; }
    tmp.copy(p).applyMatrix4(inv).add(b.Wc);
    toFrame(b, tmp, f3);
    const y = f3[1];
    if (y > b.yTop || y < b.yHem - DEPTH_UNDER_M) return null;
    const theta = Math.atan2(f3[0], f3[2]);
    const fj = ((theta / TAU) * RAYS % RAYS + RAYS) % RAYS, j0 = Math.floor(fj) % RAYS, j1 = (j0 + 1) % RAYS, a = fj - Math.floor(fj);
    const f = clamp((y - b.yHem) / (b.len / (ROWS - 1)), 0, ROWS - 1), i0 = Math.min(ROWS - 2, Math.floor(f)), fa = f - i0;
    // T-4325: the same sums as before, written out rather than through closures made per probe.
    const g = b.rOut;
    let R = (g[i0 * RAYS + j0] * (1 - fa) + g[(i0 + 1) * RAYS + j0] * fa) * (1 - a) + (g[i0 * RAYS + j1] * (1 - fa) + g[(i0 + 1) * RAYS + j1] * fa) * a;
    // The panels' own displacement out along this ray (the knee's above the knee, the hem's below).
    // T-4314: eased between the two rays either side as the radius is, not ray j0's panels alone:
    // where j0's pair (say 0 and 1) gives way to j1's (1 and 2), a leg pushing panel 2 out put
    // 4 cm on the depth in one step of the angle, and a hand kept out of John Glessner's coat
    // skirts at the end of a turn swung its forearm 7 deg in one 120 Hz frame.
    const sn = Math.sin(theta), cs = Math.cos(theta);
    const tt = (b.yTop - y) / b.len;
    const knee = Math.min(1, tt / b.tMid), hem = clamp((tt - b.tMid) / (1 - b.tMid), 0, 1);
    const K = b.rayK;
    const push0 = Math.max(rayPush(K[j0 * 2], sn, cs, hem, knee), rayPush(K[j0 * 2 + 1], sn, cs, hem, knee));
    const push1 = Math.max(rayPush(K[j1 * 2], sn, cs, hem, knee), rayPush(K[j1 * 2 + 1], sn, cs, hem, knee));
    R += push0 * (1 - a) + push1 * a;
    const scale = tmp2.setFromMatrixColumn(b.hang.matrixWorld, 0).length() || 1;
    if (out) {
      out.copy(b.Lf).multiplyScalar(sn).addScaledVector(b.Fw, cs).transformDirection(b.hang.matrixWorld);
      out.y = 0;
      if (out.lengthSq() < 1e-9) out.set(1, 0, 0); else out.normalize();
    }
    return (R - Math.hypot(f3[0], f3[2])) * scale;
  }

  const beyond = (sc) => Number.isFinite(sc?.userData?.chicago4d_human?.lod) && sc.userData.chicago4d_human.lod > maxLod;
  if (!(yield* bindSteps(scene, initial)) && !beyond(scene)) return null;
  return {
    bind, apply, snapshot, release, depth,
    /** Put the drawn body back as the asset draws it and stop. */
    dispose() { if (cur) release(cur.scene); },
    get bound() { return !!cur; },
    get mode() { return mode; },
    /** The bell's frame and panels (the test reads them). */
    get binding() { return cur; },
  };
}

/** A point in the pelvis frame to the figure frame (left, up, front) about the hips. */
function toFrame(b, p, out) {
  const x = p.x - b.O.x, y = p.y - b.O.y, z = p.z - b.O.z;
  out[0] = x * b.Lf.x + y * b.Lf.y + z * b.Lf.z; out[1] = x * b.U.x + y * b.U.y + z * b.U.z; out[2] = x * b.Fw.x + y * b.Fw.y + z * b.Fw.z;
  return out;
}
