/**
 * humans.js — T-1788. THE BROWSER HUMAN ACTOR: one rigged figure as a normal scene object.
 *
 * The road T-1786 (the contract) and T-1787 (the export path) built ends here: a figure
 * exported to `assets/humans/web/<asset_id>.lod<N>.glb` is loaded through the renderer's own
 * GLTFLoader and Meshopt decoder, cloned safely onto its own skeleton, stood on the terrain,
 * animated, LOD-switched, picked and disposed. docs/HUMAN-ASSET-CONTRACT.md is the authority;
 * the section numbers below are its.
 *
 * TWO HALVES, AND ONLY ONE OF THEM IS A POLICY.
 *
 *   createHumanLayer()  the ENGINE. Holds actors, updates them, picks them, disposes them.
 *                       It draws whatever it is handed and decides nothing about who may be
 *                       drawn. tools/human_actor.html, a test page that is never published,
 *                       drives it with the CI fixture (`c4d_fixture`, who is nobody).
 *   mountHumans()       the SCENE path main.js calls. It reads the instance records filed under
 *                       the scene (§ 11) and hands the engine only eligible records. The owner
 *                       lifted L1 for the portable path (T-2672); an explicit gate remains. A scene
 *                       that does not list the `humans` layer is given no data base, fetches
 *                       nothing and draws nobody — the scene-year gate.
 *
 * Identity stays with the residents layer. An actor is bound to a person record that already
 * exists (`data/sidecars/<scene>/people.json`), carries its id, and opens that person's own
 * card; this file never mints a person and holds no second directory.
 *
 * WHAT A FAR FIGURE DOES NOT PAY FOR (§ 8; T-1792 scales it). The LOD is chosen from the camera
 * distance within the detail tier's allowed LODs, with a hysteresis band so a figure standing
 * on a threshold does not flicker. Beyond FACE_M the face holds still; beyond SHADOW_M it casts
 * no shadow; beyond ANIMATE_M its mixer is not advanced (the pose holds); beyond DRAW_M it is
 * hidden and re-examined only every RECHECK_S, so a crowd out of range costs a timer, not a
 * frame of work each.
 */
import * as THREE from 'three';
import { resolveHumanIdentity, humanRoleCard } from './human-identity.js';
import { createHumanLife, POSTURES } from './human-life.js';
import { chooseMotion, motionFrame } from './human-motions.js';
import { TASKS, taskPose, taskOwn, walkHands, haulDepth, HAUL_CONTACT, carryHold, toolShown } from './human-tasks.js';
import { createTaskThing, placeTool, placeLine, lineFrame, createPile, HAUL, LONG_TOOLS, TOOL_GIRTH, toolSamples, createRope, placeRope } from './task-props.js';
import { createHumanActions } from './human-actions.js';
import { createHumanJoints } from './human-joints.js';
import { keepJointVolume } from './human-joint-volume.js';
import { createHumanExpression, createExpressionPool, setUltraExpressionBudget } from './human-expression.js';
import { createHumanGait, RUN as GAIT_RUN } from './human-gait.js';
import { coverGlovedHandsSteps } from './human-hands.js';
import { createHumanGarments } from './human-garments.js';
import { setHemWind } from './wind-gust.js';
import { createHumanSkirt, SEAT_REACH } from './human-skirt.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { registerKTX2 } from './ktx2.js';
import { shareImageSources } from './shared-images.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { shareSkeletons } from './human-skeletons.js';
import { rememberWorldMatrices, rememberWorldMatrix } from './human-world-matrices.js';
import { loadVariationKit, personVariation, applyVariationSteps, disposeVariants, disposePrivateVariations } from './human-variation.js';
import { createGeometryShare, sourcesOf, noteVariedCopies, variedCopiesOf, forgetVariedCopies } from './human-shared-geometry.js';
import { loadMeshoptDecoder, disposeLoadedAsset } from './scene-loader.js';
import { enuToWorld } from './terrain.js';
import { dressSkin, dressPhotoLooks, restingLid } from './human-skin.js';
import { watchPhotoCloseups } from './photo-face-closeups.js';
import { releaseSkinLight } from './skin-light.js';
import { joinJawSeams } from './human-mouth.js';
import { fitEyePivots, fitBlinkTargets, fitEyeYaw, figureSourceReady, readyFigureSource, releaseSeatedEyes, eyeRetraction, retractEyes } from './human-skin.js';
import { dressHairSteps, dressHeadcloth } from './human-hair.js';
import { boxSteps, useFigureSpheres } from './human-height.js';
import { SLICE } from './human-build-steps.js';
import { HairBudget, HAIR_QUALITY, setUltraHairQuality } from './human-hair-dynamics.js';
import { hairFor } from './human-hair-styles.js';
import { dressCloth, looksHairStyle, dressInSeason, EYE_COLOUR } from './human-looks.js';
import { dressFinery, fitPrints } from './human-finery.js';
import { fitRidingHabit } from './human-habit.js';
import { dressHat } from './human-hats.js';
import { dressRegalia } from './human-regalia-1893.js';
import { dressSpectacles } from './human-spectacles.js';
import { laceEdgeMode, stabiliseLace } from './human-thin-edge.js';
import { fitWaist } from './human-waist.js';
import { engraveSilver } from './human-silver.js';
import { easeSeats } from './human-seat.js';
import { drapeGarmentsSteps, settleOnBodySteps, bindLayersSteps, cullHiddenSteps, bareSkin } from './human-drape.js';
import { fairOuterSteps } from './human-fair.js';
import { refineTrimsSteps } from './human-trim.js';
import { layOverSteps } from './human-layover.js';
import { tuckPitsSteps, sinkShoulders } from './human-pits.js';
import { createCheckpoint } from './boot-phases.js';
import { createApproachPlanner } from './human-approach.js';
import { createClothPool } from './human-cloth-pool.js';
import { dressCollars } from './human-collar.js';
import { closeupLevel, closeupSteps, closeupSourceReady, closeupSourceSteps } from './human-closeup.js'; // T-4294 (H08): the near levels' lids, hairline and collars
import { fitCoats } from './human-coat.js';
import { fitSleeves } from './human-sleeve.js';
import { tailor1835 } from './human-tailor-1835.js';
import { easeCloth } from './human-ease.js';
import { fitRegulars } from './human-regulars.js';
import { fitFrockCoat } from './human-frockcoat.js';
import { hemSkirts } from './human-hem.js';
import { fitGown } from './human-gown.js';
import { dressGarrison, garrisonCarry, createArmsPiles } from './human-garrison.js';
import { CARRIED_PIECE } from './crowd-body.js';
import { clothHuman, wearCloths } from './fabric.js';
import { foldRelief } from './human-folds.js';
import { weatherGarments } from './garment-weather.js'; // T-4328: each person's clothes in the weather
import { lightFigure } from './figure-light.js';
import { glowFigure } from './figure-glow.js';
import { figureTakesShade, shadeFigure } from './figure-shade.js';
import { layFigure } from './figure-contact.js';
// T-3553 (Kevin, 2026-11-27): a recorded dress is worn over the plain clothes of its body as the
// town wore them, each wearer in a colouring of their own (human-wear.js).
import { wornDress } from './human-wear.js';
import { markTies, splitLapelSilk, cutSackSkirts, wearCut } from './human-menswear.js';
import { shapeShells } from './human-shells.js';
// T-3627: the adults jaunts' fight motions (human-fight.js) load with the outing, not with the
// town; main.js hands them in with useFightMotions, and every hand reads them as it moves.
let fightModule = null;
const fightMotions = () => fightModule;
export function useFightMotions(motions) { fightModule = motions ?? null; }
/**
 * T-4322 (H37): the most ground a frame's steps aside (human-spacing.js) may add to what the gait
 * reads as walked, as a speed: a little under the gait's run (human-gait.js RUN.toWalk), so a walker
 * pushed along is never put into a run's stride by the push.
 * Kept up with the imports, before HUMAN_TIERS: tools lift humans.js from HUMAN_TIERS on into
 * sandboxes without GAIT_RUN (human_expression_test_scope.mjs, human_upload_ledger.mjs).
 */
export const PUSH_READ_M_S = GAIT_RUN.toWalk * 0.95;

/** § 8: the LODs each scene-detail tier may draw. `light` stays the floor. */
/**
 * T-4141 (the owner's walkthrough, 2026-12-11: a walker in a moving freight car's way, "the moving
 * freight car passes through him"): where a moving thing's body is this frame, `(e, n) => boolean`
 * (trains-1871.js trainAt), or null. A walker whose next step goes into one waits where they are
 * until it has gone by; one already in it walks on out of it. Set by the layer (`setKeepOff`).
 */
let keepOff = null;
/** T-4141: set what the walkers keep off (`(e, n) => boolean`), or null for nothing. T-4109: a
 *  function may carry `step(e, n, fromE, fromN)`, which says itself whether that step is refused
 *  (a horse team's way: one already in it may not walk on deeper into it). */
export function setHumanKeepOff(fn) { keepOff = typeof fn === 'function' ? fn : null; return !!keepOff; }
/** Whether a walker's step, looked at to (e, n) from where they stood (fe, fn), is not to be taken. */
function refusedStep(e, n, fe, fn) {
  try { return keepOff.step ? !!keepOff.step(e, n, fe, fn) : !!keepOff(e, n) && !keepOff(fe, fn); } catch { return false; }
}
/** T-4141: how far ahead of a walker (m) a step is looked at for a train going by. */
export const KEEP_OFF_AHEAD_M = 0.6;
/** T-4314: and, once waiting, how much further a step must be clear before he sets off again. */
const KEEP_OFF_RESUME_M = 0.1;

export const HUMAN_TIERS = Object.freeze({ full: [0, 1, 2, 3], balanced: [1, 2, 3], light: [2, 3] });

/** Camera distance, metres, at which each LOD gives way to the next one down. */
export const LOD_BANDS_M = Object.freeze([8, 20, 45]);
/** A figure must cross a band by this share of it before its LOD changes back. */
export const LOD_HYSTERESIS = 0.12;
export const FACE_M = 20;
/** T-3902: expressive shaping is reserved for a nearby face, within the shared byte cap. */
export const EXPRESSION_M = 8;
// T-3553: hands are kept out of a skirt, and look for their easiest hold on a handle, only within this
// many metres (a finger in a dress or a wrist's turn further off is under a pixel, and both cost per
// hand per frame on every device).
const CLOTH_HANDS_M = 25;
const expressionEye = new THREE.Vector3();
function humanHoldsEye(root, eye, probe) {
  const p = root.getWorldPosition(probe), dx = eye.x - p.x, dz = eye.z - p.z, dy = eye.y - p.y;
  return dx * dx + dz * dz < EYE_CLEAR_M * EYE_CLEAR_M && dy >= -0.3 && dy <= BODY_TALL_M;
}
export const SHADOW_M = 30;
export const ANIMATE_M = 70;
/**
 * T-3639: how often a figure past these distances is posed, in frames: every second frame
 * beyond 30 m, every third beyond 50 m, out to ANIMATE_M. The pose (clip, gait, life, hands,
 * skirt) is computed on that frame with all the time since the last one, so a far figure
 * moves exactly as far and as fast, in fewer, larger steps; at 30 m a person is some fifty
 * pixels tall on a 1280 x 800 window. Its place still moves every frame. The owner's rule
 * (2026-11-10) is lower resolution, never fewer people: this is resolution in time. Figures
 * are staggered by their id, so a crowd's posing is spread over the frames, not bunched.
 */
export const ANIMATE_STRIDE_M = Object.freeze([Object.freeze([30, 2]), Object.freeze([50, 3])]);
/**
 * T-4106 (the owner, 2026-12-07: "frame rate should be higher"). Both distances above, the
 * stride's and CLOTH_HANDS_M, are pixel bounds: where a person is so many pixels tall, where a
 * finger is under one. A weak computer on Fast pacing draws its frames at the governor's scale
 * (0.55 of the Sharpness ratio moving, 0.67 still), so a person reaches those pixel sizes that
 * much nearer: the bounds are multiplied by this, which main.js sets each frame from the
 * governor (1 everywhere else, and for every capture, which the governor draws at 1). Measured
 * on the owner's UHD 630 test PC in 1812 by the fort, fast walk, alternating in one page: the
 * people's update 14.4 to about 8-10 ms a frame. Every figure is still drawn, placed and moved
 * every frame; only its pose is taken less often, as past 30 m before.
 */
let pixelScale = 1;
export function setHumanPixelScale(s) { pixelScale = Number.isFinite(s) && s > 0 && s < 1 ? s : 1; }
/**
 * T-4291 (People H05): the people's own budget on a strong computer drawing Ultra (device-profile.js
 * PEOPLE_ULTRA, resolved by resolvePeopleBudget and set by main.js). null, as on every other device
 * and tier, draws each figure by the constants here, unchanged. It applies only at the `full` tier,
 * so a step down to Balanced or Light is that tier's own people whatever is set. It moves nobody:
 * the bands a figure's level changes at, how far it casts a shadow, how far it is posed every frame
 * and how many heads are groomed (layer.update), never who is drawn or where.
 */
let peopleBudget = null;
/** Set the people budget (device-profile.js resolvePeopleBudget's object, or null). True when Ultra's is in force. */
export function setHumanPeopleBudget(budget) {
  const o = budget?.overrides ?? null;
  peopleBudget = o && Array.isArray(o.lodBands) && o.lodBands.length === 3 ? o : null;
  // The groom's caps go to the hair budget (human-hair-dynamics.js), which every layer's update asks at Full.
  setUltraHairQuality(peopleBudget?.hair ?? null);
  // T-4300: and Ultra's near faces to the expression pools (four articulated heads).
  setUltraExpressionBudget(peopleBudget?.expressions ?? null);
  return !!peopleBudget;
}
/** The LOD bands the people's budget draws `tier` at, or null for the tier's own (chooseHumanLod). */
function peopleLodBands(tier) { return tier === 'full' && peopleBudget ? peopleBudget.lodBands : null; }
/** How far a figure at `tier` casts and takes the sun's shadow, and at which levels it casts. */
export function humanShadowM(tier = 'full') { return tier === 'full' && peopleBudget ? peopleBudget.shadowM : SHADOW_M; }
export function humanShadowLod(tier = 'full') { return tier === 'full' && peopleBudget ? peopleBudget.shadowLod : 1; }
/** Frames between poses at `distance` metres (1 = every frame). */
export function animateEvery(distance, tier = 'full') {
  let every = 1;
  const strides = tier === 'full' && peopleBudget ? peopleBudget.strideM : ANIMATE_STRIDE_M;
  for (const [m, n] of strides) if (distance >= m * pixelScale) every = n;
  return every;
}
/**
 * T-4325: how often a figure outside the camera's view is posed. It is drawn all the same (its
 * shadow, and the figure itself the moment the camera turns), but nobody sees its pose, so past
 * UNSEEN_NEAR_M it is posed once every UNSEEN_POSE_S with all the time and ground since the last,
 * as a far figure is (ANIMATE_STRIDE_M). Its place still moves every frame. UNSEEN_MARGIN_DEG is
 * how far outside the picture's corner one must be, and one coming back inside it is posed that
 * same frame, so none is ever seen between poses. A camera of any other kind sees everyone.
 */
export const UNSEEN_NEAR_M = 6, UNSEEN_POSE_S = 1 / 15, UNSEEN_MARGIN_DEG = 12;
/** The test: `aim(camera)` once a frame, then `unseen(position)` for each figure's ground point. */
export function createUnseen() {
  const at = new THREE.Vector3(), way = new THREE.Vector3();
  let cos = -1;
  return {
    aim(camera, eye) {
      cos = -1;
      if (!camera?.isPerspectiveCamera || camera.isArrayCamera) return;
      const t = Math.tan(camera.getEffectiveFOV() * Math.PI / 360);
      const half = Math.atan(t * Math.hypot(1, camera.aspect)) + UNSEEN_MARGIN_DEG * Math.PI / 180;
      if (!(half < Math.PI)) return;
      camera.getWorldDirection(way); at.copy(eye); cos = Math.cos(half);
    },
    unseen(p) {
      if (cos === -1) return false;
      // The middle of a standing body.
      const x = p.x - at.x, y = p.y + 0.9 - at.y, z = p.z - at.z, d = Math.sqrt(x * x + y * y + z * z);
      return d > UNSEEN_NEAR_M && x * way.x + y * way.y + z * way.z < cos * d;
    },
  };
}
export const DRAW_M = 140;
/**
 * T-3463: how far the `light` tier (a phone's) draws a figure. 1812's town put some 160 people
 * within DRAW_M of the fort, sixteen dresses among them, and a phone held every one of their
 * bodies and textures (+70 MB at spawn); at this distance it holds those near the visitor.
 */
export const DRAW_M_BY_TIER = Object.freeze({ full: DRAW_M, balanced: DRAW_M, light: DRAW_M });
/**
 * T-3553 (owner, 2026-11-23, flying on a MacBook: a maid "appears and disappears on her route"):
 * metres past its drawing range a figure already drawn keeps being drawn.
 */
export const DRAW_HYST_M = 6;
/**
 * T-3463: and the `light` tier gives LOD2 (its 1024 px dress sheet) way to LOD3 sooner.
 * T-3553 (owner, 2026-11-29, a MacBook on the 1800 block of Prairie: "people still appear to be
 * blocky in 1904"): the `full` tier, a strong computer's, keeps each finer level farther out,
 * so a person across the walk is their finest figure and one across the street their next.
 * Balanced (a weak computer's) and light (a phone's) keep their bands.
 */
export const LOD_BANDS_BY_TIER = Object.freeze({ full: Object.freeze([12, 30, 60]), light: Object.freeze([8, 20, 25]) });
/**
 * T-3553 (owner, 2026-11-14, walking into a man at Prairie and 18th: "you should not see
 * inside people's heads and bodies"). A drawn figure is solid to the walker: a standing disc
 * BODY_R_M round where they stand, BODY_TALL_M high (a top hat included), which walker.js
 * keeps its capsule off (`bodiesNear`). And wherever the eye is put by anything else (a
 * flight, a Follow or Find landing, a crowd pressed against a wall), a figure whose body
 * holds the eye is not drawn that frame (`hideAtEye`): EYE_CLEAR_M round them, from a little
 * below their feet to the top of a hat. A figure the walker is held off never comes nearer
 * than WALK.radius + BODY_R_M (0.64 m), so on foot the second rule only ever catches a squeeze.
 */
export const BODY_R_M = 0.3;
export const BODY_TALL_M = 2.05;
export const EYE_CLEAR_M = 0.45;
/** T-3553: the ground a figure's feet cover turning on the spot, metres a radian (a foot's reach from its middle). */
export const TURN_STEP_M = 0.22;
/** T-3553: a path's last height this near the ground's is the ground (metres). */
export const GROUND_EPS_M = 0.04;
/** T-3553: a step up or down a kerb: the run it takes (m), the tallest it is taken over that run,
 *  ground changes too small to step, the least a frame closes, and a jump that is not walked. */
export const STEP_RUN_M = 0.4;
export const STEP_MAX_M = 0.6;
export const STEP_FLAT_M = 0.03;
export const STEP_CREEP_M = 0.01;
export const STEP_SNAP_M = 2;
/** T-4315 (H30): a way's height (standY) further than this from the ground query is on a floor the
 *  query does not know (a sill through a door): the feet follow the ground's changes about the body. */
export const STAND_GROUND_M = 0.25;
/** T-3553: the most a drawn figure turns in one frame, degrees (PATH_TURN_DEG_S at ~16 fps). */
export const TURN_FRAME_MAX_DEG = 14;
export const RECHECK_S = 0.5;
/** T-3439: seconds a level drawn before is kept, parked, for a swap back to it. */
export const PARK_S = 180;
/**
 * T-4291 (H05): the people's budget actually drawn at `tier` now, the numbers the figures are
 * chosen, shadowed, posed and groomed by, for Settings, a harness and the face (H06) and approach
 * (H07) work to read instead of re-deriving them. `ultra` says whether Ultra's own is in force.
 */
export function humanPeopleBudget(tier = 'full') {
  const o = tier === 'full' ? peopleBudget : null;
  const hair = o?.hair ?? HAIR_QUALITY[tier] ?? HAIR_QUALITY.balanced;
  return {
    tier, ultra: !!o,
    lodBands: [...(o?.lodBands ?? LOD_BANDS_BY_TIER[tier] ?? LOD_BANDS_M)],
    allowedLods: [...(HUMAN_TIERS[tier] ?? HUMAN_TIERS.full)],
    drawM: DRAW_M_BY_TIER[tier] ?? DRAW_M,
    shadowM: humanShadowM(tier), shadowLod: humanShadowLod(tier),
    strideM: (o?.strideM ?? ANIMATE_STRIDE_M).map(([m, n]) => [m, n]), animateM: ANIMATE_M, pixelScale,
    hair: { heads: hair.heads, triangles: hair.triangles, distance: hair.distance },
  };
}
/** T-4293: how long a level prepared ahead of the camera, and never drawn, is kept for its arrival. */
export const PREFETCH_PARK_S = 20;
/**
 * T-4293: a level prepared ahead waits this many metres of rank behind one asked for now, so it
 * never holds up a figure already within requested-detail range (20 m) that the camera can see.
 */
export const PREFETCH_RANK_M = 20;
/** T-4293: above this queue length only imminent speakers and close crossings may prepare ahead. */
export const PREFETCH_IDLE = 2;
/** T-4293: levels prepared ahead at once, across the layer (each is a parked level's memory). */
export const PREFETCH_MAX = 3;
/** T-4293: the tiers that prepare ahead. Light (phones) does not: no level beyond what it draws. */
export const PREFETCH_TIERS = Object.freeze(['full', 'balanced']);

/** § 7: the clip a state plays when the record names none the asset carries. */
const STATE_CLIPS = {
  standing: ['idle'], walking: ['walk'], talking: ['talk', 'idle'],
  working: ['work', 'idle'], seated: ['sit', 'idle'],
};
const FADE_S = 0.25;
/** T-3442: how fast a figure walking a path turns to its next leg, degrees a second; it
 *  slows to a stand while it turns further than PATH_STAND_TURN_DEG, so it turns, then goes. */
export const PATH_TURN_DEG_S = 220;
const PATH_STAND_TURN_DEG = 75;
/** T-3553: a drawn figure's walk starts where it is drawn when that is nearer its way's start than this (m). */
export const START_JOIN_M = 2.5;
/** T-3553: a path walked faster than this (a run) is gathered over about RUN_GATHER_S (the time
 *  constant) from a walking pace, and run down at RUN_STOP_M_S2 into its end (reconstructed:
 *  a few strides to get up to a run, a couple of metres to pull up). */
export const RUN_GATHER_FROM = 2.0, RUN_GATHER_S = 0.45, RUN_STOP_M_S2 = 3.5;
/** Kevin, 2026-11-29 ("when people go down stairs or up stairs they do a little disco move up
 *  and down and spin a little"): a walked path never doubles back over a hop shorter than
 *  PATH_BACKTRACK_M (a stoop's eased riser read off a grid went up a cell, back 7 cm, on, back),
 *  and a leg shorter than PATH_SHORT_LEG_M is faced across, toward the way PATH_LOOK_M on, not
 *  turned to on its own (a cell's diagonal hop is not a turn of the body). */
export const PATH_BACKTRACK_M = 0.35, PATH_SHORT_LEG_M = 0.3, PATH_LOOK_M = 0.6;
/** T-4314 (People H29): a walk carries its momentum. A figure set off from standing gets up to
 *  pace at WALK_ACCEL_M_S2 (about two steps, as gait initiation does), brakes at WALK_BRAKE_M_S2
 *  into a planned stop (a path's end, a door: the last step or so), and slows before a corner to
 *  CORNER_SPEED for its turn (no slowing at 0, down to a stand at PATH_REVERSE_DEG and over), so
 *  a reversal is a stop, a planted turn and a start. A sudden reason to go slower (facing away
 *  from its way, a pause in the street) is taken at no more than TURN_BRAKE_M_S2. A run gathers
 *  and pulls up at RUN_ACCEL_M_S2 / RUN_STOP_M_S2 above a walk. Within CORNER_LEAD_M of a corner
 *  the body already turns into it, by up to CORNER_LEAD_MAX_DEG (half the turn), as people lead
 *  a turn with the step before it. A corner's turn is read over CORNER_CHORD_M each side, so a
 *  run of short hops (a stoop's grid) is one gentle bend, not many sharp ones. Reconstructed
 *  from gait initiation and termination studies (steady speed by the second step; a planned
 *  stop within one to two steps); no reference capture of these transitions is in the project. */
export const WALK_ACCEL_M_S2 = 1.3, WALK_BRAKE_M_S2 = 1.2, TURN_BRAKE_M_S2 = 2.5, RUN_ACCEL_M_S2 = 3.5;
export const REDIRECT_RUN_ON_M = 0.6;
export const TURN_LEAD_LOOK_M = 1.5;
export const PATH_REVERSE_DEG = 150, CORNER_LEAD_M = 0.7, CORNER_LEAD_MAX_DEG = 40, CORNER_CHORD_M = 0.6;
/** T-4314: the speed a corner turning `deg` degrees is walked round at, as a share of the pace. */
export const CORNER_SPEED = (deg) => Math.cos(Math.min(90, Math.abs(deg) * 90 / PATH_REVERSE_DEG) * Math.PI / 180);
/** T-4314: and for a corner as it is walked: one too sharp to round (over ROUND_MAX_DEG) is
 *  stood at and turned on the spot, where it was swung through at a third of the pace with the
 *  travel turned in one frame. */
const cornerSpeed = (deg) => (Math.abs(deg) > ROUND_MAX_DEG ? 0 : CORNER_SPEED(deg));
/** T-4314: the walking speed a braking profile changes from a walk's to a run's rate at (m/s). */
const BRAKE_WALK_M_S = 1.4;

/** T-4314: the fastest a figure can go `d` metres short of a point it must pass at `vEnd`. */
export function brakeSpeed(d, vEnd = 0) {
  const d0 = Math.max(0, d);
  const w2 = vEnd * vEnd + 2 * WALK_BRAKE_M_S2 * d0;
  if (w2 <= BRAKE_WALK_M_S * BRAKE_WALK_M_S) return Math.sqrt(w2);
  const dw = Math.max(0, (BRAKE_WALK_M_S * BRAKE_WALK_M_S - vEnd * vEnd) / (2 * WALK_BRAKE_M_S2));
  return Math.sqrt(Math.max(vEnd * vEnd, BRAKE_WALK_M_S * BRAKE_WALK_M_S) + 2 * RUN_STOP_M_S2 * Math.max(0, d0 - dw));
}

/** T-4314: a walk does not turn its travel in one frame. A corner of a walked way that turns
 *  between ROUND_MIN_DEG and ROUND_MAX_DEG is walked round on an arc: tangent to both legs,
 *  leaving each no further than ROUND_TANGENT_M (and ROUND_LEG_SHARE of the leg) from the corner,
 *  and passing no more than ROUND_CUT_M inside it (a way is laid clear of walls by more than
 *  that), laid as points no more than ROUND_STEP_DEG of turn apart. A corner with a height of
 *  its own (a tread, a sill) is left as laid; a sharper turn is led into, stood at and turned
 *  on the spot (an arc that tight is a pivot), as a reversal is a stop, a planted turn and a
 *  start. On the arc the body faces the way ROUND_LOOK_M on, so it turns with its travel and
 *  a little ahead of it. Reconstructed: people round a corner over two or three steps on a
 *  radius of about half a metre and up; no capture of our own. */
export const ROUND_MIN_DEG = 12, ROUND_MAX_DEG = 105, ROUND_TANGENT_M = 0.6, ROUND_LEG_SHARE = 0.45, ROUND_CUT_M = 0.2, ROUND_STEP_DEG = 12;
export const ROUND_LOOK_M = 0.2;
/** T-4314: a turn has momentum too. A drawn figure's turning rate rises and falls at no more
 *  than TURN_ACCEL_DEG_S2 (up to PATH_TURN_DEG_S, and down so as to come to rest on its
 *  heading), where it stepped to the full rate and stopped dead from it. Reconstructed. */
export const TURN_ACCEL_DEG_S2 = 900;
/** T-4314: hailed mid-walk (pausePath), the head turns to the caller at once and the body once
 *  it has slowed to this, so nobody walks on sideways while they pull up. Reconstructed. */
export const PAUSE_TURN_M_S = 0.5;

/**
 * T-4314: the points of a walked way with its corners rounded (see ROUND_MIN_DEG). Each point
 * laid on an arc carries `round`: { turn, left }, the corner's whole turn and what is left of it
 * there (signed degrees, + to the right). The first and last points are kept.
 */
export function roundCorners(pts) {
  if (pts.length < 3) return pts;
  const out = [pts[0]];
  const R = Math.PI / 180;
  let from = pts[0];          // where the leg into the next corner starts (a corner, or an arc's end)
  for (let i = 1; i < pts.length - 1; i += 1) {
    const c = pts[i], b = pts[i + 1];
    const ux = c.e - from.e, uy = c.n - from.n, vx = b.e - c.e, vy = b.n - c.n;
    const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
    let done = false;
    if (c.y == null && lu > 1e-6 && lv > 1e-6) {
      // The turn, + to the right (clockwise seen from above, as bearings run).
      const turn = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) * -1 / R;
      const mag = Math.abs(turn);
      if (mag >= ROUND_MIN_DEG && mag <= ROUND_MAX_DEG) {
        // The leg in is what the arc before it left of it (`from`), and may be taken nearly whole;
        // the leg out is shared with the next corner's arc, so this one takes under half of it.
        const t = Math.min(ROUND_TANGENT_M, ROUND_CUT_M / Math.tan(mag * R / 4), lu * 2 * ROUND_LEG_SHARE, lv * ROUND_LEG_SHARE);
        if (t >= 0.08) {
          const r = t / Math.tan(mag * R / 2);
          const ax = ux / lu, ay = uy / lu;                 // the way in
          const sx = c.e - ax * t, sy = c.n - ay * t;       // where the arc leaves the leg in
          // The arc's centre: r to the side the way turns to (right of the way in is (ay, -ax)).
          const side = Math.sign(turn);
          const ox = sx + ay * side * r, oy = sy - ax * side * r;
          const n = Math.max(2, Math.ceil(mag / ROUND_STEP_DEG));
          const a0 = Math.atan2(sy - oy, sx - ox);
          for (let k = 0; k <= n; k += 1) {
            const a = a0 - side * (mag * R) * (k / n);      // clockwise for a turn to the right
            out.push({ e: ox + Math.cos(a) * r, n: oy + Math.sin(a) * r, y: null, round: { turn, left: turn * (1 - k / n) } });
          }
          from = out[out.length - 1];
          done = true;
        }
      }
    }
    if (!done) { out.push(c); from = c; }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/**
 * T-4314: the bearing from (e, n) on path `p` to the point ROUND_LOOK_M on along it, where that
 * stretch touches an arc (roundCorners), else null: the way a body rounding a corner faces.
 */
export function roundBearing(p, e, n) {
  const pts = p.pts, last = pts.length - 1;
  let on = !!pts[p.leg]?.round, left = ROUND_LOOK_M, x = e, y = n;
  for (let i = p.leg; i < last && left > 0; i += 1) {
    const q = pts[i + 1], l = Math.hypot(q.e - x, q.n - y);
    if (l > left) { x += (q.e - x) * left / l; y += (q.n - y) * left / l; break; }
    left -= l; x = q.e; y = q.n;
    if (q.round) on = true;
  }
  if (!on || Math.hypot(x - e, y - n) < 1e-4) return null;
  return (Math.atan2(x - e, y - n) * 180 / Math.PI + 360) % 360;
}

/**
 * T-4314: what lies ahead of a figure on path `p` (pts, leg, t) at (e, n): the corners within
 * `horizon` metres, each { d, deg } (distance along the way, signed turn, + to the right), the
 * distance to the path's end, and the nearest corner turning more than 15 degrees.
 */
export function pathAhead(p, e, n, horizon) {
  const pts = p.pts, last = pts.length - 1;
  const at = (i, from, dist, dir) => {
    // The point `dist` along the way from vertex i, forward (dir 1) or back (-1).
    let x = from.e, y = from.n, k = i;
    while (dist > 0) {
      const j = k + dir;
      if (j < 0 || j > last) break;
      const q = pts[j], l = Math.hypot(q.e - x, q.n - y);
      if (l >= dist) { x += (q.e - x) * dist / l; y += (q.n - y) * dist / l; dist = 0; break; }
      dist -= l; x = q.e; y = q.n; k = j;
    }
    return { e: x, n: y };
  };
  const bearing = (a, b) => Math.atan2(b.e - a.e, b.n - a.n) * 180 / Math.PI;
  const corners = [];
  let k = Math.min(p.leg + 1, last), near = null;
  let d = Math.hypot(pts[k].e - e, pts[k].n - n);
  for (; k < last && d <= horizon; k += 1) {
    const c = pts[k];
    if (c.round) {
      // A point of a rounded corner: slowed for as the whole corner, led by what is left of it.
      corners.push({ d, deg: c.round.turn });
      if (!near && Math.abs(c.round.left) > 1) near = { d, deg: c.round.left, round: true };
    } else {
      const before = at(k, c, CORNER_CHORD_M, -1), after = at(k, c, CORNER_CHORD_M, 1);
      if (Math.hypot(c.e - before.e, c.n - before.n) > 1e-4 && Math.hypot(after.e - c.e, after.n - c.n) > 1e-4) {
        const deg = ((bearing(c, after) - bearing(before, c) + 540) % 360) - 180;
        corners.push({ d, deg });
        if (!near && Math.abs(deg) > 15) near = { d, deg };
      }
    }
    d += Math.hypot(pts[k + 1].e - c.e, pts[k + 1].n - c.n);
  }
  // (Past the horizon the end is too far off to brake for yet.)
  return { corners, end: k >= last ? d : Infinity, near };
}

/**
 * The points of a walked path without the hops that double back: a point whose leg in and
 * leg out turn by more than 120 degrees, either of them shorter than PATH_BACKTRACK_M, is
 * dropped (its neighbours keep their heights; the follower eases between them), again until
 * none is left. A path that truly turns round (a walk to a gate and back) has long legs and
 * is kept as it is.
 */
export function smoothPathPoints(pts) {
  const out = pts.slice();
  for (let changed = true; changed && out.length > 2;) {
    changed = false;
    for (let i = 1; i < out.length - 1; i += 1) {
      const a = out[i - 1], b = out[i], c = out[i + 1];
      const ux = b.e - a.e, uy = b.n - a.n, vx = c.e - b.e, vy = c.n - b.n;
      const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
      if (lu < 1e-6 || lv < 1e-6) continue;
      if (Math.min(lu, lv) >= PATH_BACKTRACK_M) continue;
      if ((ux * vx + uy * vy) / (lu * lv) > -0.5) continue;
      // Drop the far end of the short hop back (never the path's last point).
      const k = lu <= lv || i + 1 >= out.length - 1 ? i : i + 1;
      out.splice(k, 1);
      changed = true;
      break;
    }
  }
  return out;
}

/**
 * The bearing (compass degrees) a figure on path `p` (its `pts`, `leg`, `t`) at (e, n) faces:
 * along its leg, or, on a leg shorter than PATH_SHORT_LEG_M, toward the way PATH_LOOK_M on
 * (the path's end if nearer), so a run of short hops is walked facing where they lead.
 */
export function pathBearing(p, e, n) {
  const a = p.pts[p.leg], b = p.pts[Math.min(p.leg + 1, p.pts.length - 1)];
  const len = Math.hypot(b.e - a.e, b.n - a.n);
  const deg = (dx, dy) => (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360;
  if (len >= PATH_SHORT_LEG_M) return deg(b.e - a.e, b.n - a.n);
  let left = PATH_LOOK_M, x = a.e + (b.e - a.e) * p.t, y = a.n + (b.n - a.n) * p.t;
  for (let i = p.leg; i < p.pts.length - 1 && left > 0; i += 1) {
    const q0 = i === p.leg ? { e: x, n: y } : p.pts[i], q1 = p.pts[i + 1];
    const l = Math.hypot(q1.e - q0.e, q1.n - q0.n);
    const f = l > left ? left / l : 1;
    x = q0.e + (q1.e - q0.e) * f; y = q0.n + (q1.n - q0.n) * f;
    left -= l;
  }
  return Math.hypot(x - e, y - n) > 1e-4 ? deg(x - e, y - n) : deg(b.e - a.e, b.n - a.n);
}
/** T-4314: an ENU step (metres) as a world vector under `parent` (the people layer's group). */
const ENU_A = new THREE.Vector3();
function enuDelta(parent, de, dn, out) {
  out.set(de, 0, -dn);
  if (!parent) return out;
  parent.updateWorldMatrix(true, false);
  ENU_A.set(0, 0, 0).applyMatrix4(parent.matrixWorld);
  return out.applyMatrix4(parent.matrixWorld).sub(ENU_A);
}

/** T-3553: seconds a person takes to get down to their work (human-tasks.js) and up from it. */
export const TASK_EASE_S = 0.7;
const TASK_Q = new THREE.Quaternion(), TASK_A = new THREE.Vector3(), TASK_P = new THREE.Vector3(), TASK_F = new THREE.Vector3();
// T-3553: how far the pail's bail lies under its origin (task-props.js pail), so a hanging pail's bail goes through the fist.
const PAIL_BAIL = 0.02;
// A child's errand uses a smaller basket. The GLB has its own limb
// lengths before an instance scales it. Measure that rig as taskPose does.
const basketFit = actor => Math.min(1, (actor.life?.dims?.hipY ?? 0.94) / 0.94);
// T-3553: how far down a haul's stoop (haulDepth) a pail is on the ground rather than in the fist.
const PAIL_DOWN = 0.97;
const TASK_V = new THREE.Vector3(), TASK_V2 = new THREE.Vector3(), TASK_V3 = new THREE.Vector3(), TASK_Q2 = new THREE.Quaternion(), TASK_M1 = new THREE.Matrix4();
const HAUL_V = new THREE.Vector3(), SCALE_V = new THREE.Vector3();
const HAUL_G = new THREE.Vector3(), HAUL_C = new THREE.Vector3(), HAUL_R = new THREE.Vector3(), HAUL_RIDE = new THREE.Vector3();
/** T-3553: a hauled thing rides the chest's motion about its average over this long (s): the steps' bob and sway pass, a settled lean does not. */
const HAUL_FOLLOW_S = 0.6;
/** T-3553: and never more than this far from its hold (m), whatever the body does in a frame. */
const HAUL_RIDE_MAX = 0.12;
const clampAbs = (v, m) => Math.max(-m, Math.min(m, v));
const HAUL_QR = new THREE.Quaternion(), HAUL_QC = new THREE.Quaternion(), HAUL_QD = new THREE.Quaternion(), HAUL_QD2 = new THREE.Quaternion(), HAUL_QT = new THREE.Quaternion();
/** T-3553: how much of the chest's turn and lean about its average the hauled thing takes, and at most (rad). */
const HAUL_TURN_K = 0.7, HAUL_TURN_MAX = 0.12;
/** T-3553: where a long tool's head and upper hand start from as the work is taken up from the carry. */
const LINE_FROM = Object.freeze({ l: { head: [-0.3, 0.16, 0.16], at: [-0.12, -0.36, 0.14] }, r: { head: [-0.2, 0.2, 0.3], at: [0.08, -0.4, 0.1] } });
// T-3553: in a full skirt the head is taken up from out past her hem on the right, not from beside her foot under it.
const LINE_FROM_SKIRT = Object.freeze({ l: { head: [-0.72, 0.22, 0.3], at: [-0.12, -0.36, 0.14] }, r: { head: [-0.66, 0.26, 0.42], at: [0.08, -0.4, 0.1] } });
/**
 * T-4317 (H32): a long tool is brought from its carry to the work, and put back, over this share
 * of the ease (TASK_EASE_S), the hands going with it. It went in a twentieth of the ease: a broom
 * carried over the shoulder in a full skirt (human-tasks.js SKIRT_CARRY_HOLDS) was there in one
 * frame and on the ground in the next, and back the same way when she was called away; at a man's
 * side it went round 40 to 50 degrees in the frame, a hand's reach from the fist.
 */
export const LINE_SWING = 0.85;
/**
 * T-4317 (H32): and that work is taken up and put by in LINE_EASE_S, not the TASK_EASE_S of work
 * with a thing in the hand: a rake brought over off the shoulder in 0.6 s was thrown, not swung
 * (20 degrees in a frame at 30 Hz).
 */
export const LINE_EASE_S = 1.1;
// On that way the turn out of a skirt (keepToolOut) is taken only near the carry (`near` of the
// swing), at `rate` radians a second, and so for `after_s` once it is put by.
const SWING_TILT = Object.freeze({ near: 0.35, rate: 2.5, push: 0.5, after_s: 0.5 });
// And a handle brought across the body upright leans out from it by up to `most` (of its length,
// level), found in `step`s and taken at `rate` a second: out to the carrying side (`side`, `ahead`:
// the way, in the figure's frame; leaned out ahead, a man's broom came back through his head as he
// shouldered it), let go over the last `work` of the way to the work, and at `rest` a second once
// it is carried.
const SWING_LEAN = Object.freeze({ most: 0.72, step: 0.06, rate: 1.6, work: 0.45, side: 1, ahead: 0, rest: 0.7 });
// What more of a handle is let through the fist, at most, to keep its end out of the figure (m).
const SWING_SLIP = 0.09;
// A tool brought across upright: how far the fist goes round out from the body mid-way (m), the
// way out in the figure's frame (to the carrying side and ahead).
const SWING_ROUND = Object.freeze({ m: 0.3, side: 0.7, ahead: 0.7 });
const HEAD_CLEAR_M = 0.19;
// How fast a carried long tool's head follows the level lie about its handle (radians a second, the
// handle level; steadyRoll).
const CARRY_ROLL = 4;
const SWING_O = new THREE.Vector3(), SWING_A = new THREE.Vector3(), SWING_B = new THREE.Vector3(),
  SWING_C = new THREE.Vector3(), SWING_D = new THREE.Vector3(), SWING_E = new THREE.Vector3(), SWING_F = new THREE.Vector3();
export function taskEase(kind, dressed = false) {
  const T = TASKS[kind], tool = (dressed && T?.skirt?.tool?.r) || T?.tool?.r;
  return tool && LONG_TOOLS[tool] && !T.haul ? LINE_EASE_S : TASK_EASE_S;
}
const TASK_D1 = new THREE.Vector3(), TASK_D0 = new THREE.Vector3();
// T-4322 (H37): placeTaskThings' things put in the hands this frame, and carryTaskThings' scratch.
const TASK_PLACED = [], TASK_ROOT_INV = new THREE.Matrix4(), TASK_CARRY = new THREE.Matrix4();
const TASK_LC = { origin: new THREE.Vector3(), x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3() };
// T-3553 (the owner, 2026-11-30: "in 1904 i saw people holding brooms and they penetrated through
// their dresses"): what is in the hands is kept outside the hanging cloth (human-skirt.js `depth`)
// by SKIRT_CLEAR_M. A push it needs comes at once; one it no longer needs is let go at
// SKIRT_LET_GO a second (metres, or radians for a tool turned about the fist), down to
// SKIRT_KEEP_M off the cloth, so the tool rests against the skirt instead of hunting.
export const SKIRT_CLEAR_M = 0.025;
const SKIRT_KEEP_M = 0.012, SKIRT_LET_GO = 0.6;
// T-4307: how fast the hands follow a tool turned out from the cloth (radians a second, keepToolOut `a`).
const TILT_HELD_RATE = 240 * Math.PI / 180;
// The most each push goes: a long tool's head out along the ground, a pail or a box out from the
// body, a tool in one fist turned about it.
const SKIRT_MAX = Object.freeze({ head: 0.45, top: 0.2, hand: 0.25, pail: 0.42, haul: 0.3, turn: 0.75 });
const CLOTH_P = new THREE.Vector3(), CLOTH_P2 = new THREE.Vector3(), CLOTH_OUT = new THREE.Vector3(), CLOTH_V = new THREE.Vector3(), CLOTH_BEST = new THREE.Vector3(),
  CLOTH_DIR = new THREE.Vector3(), CLOTH_AX = new THREE.Vector3(), CLOTH_Q = new THREE.Quaternion(),
  CLOTH_M = new THREE.Matrix4(), CLOTH_M2 = new THREE.Matrix4();
/** A push `cur` to what this frame's measure (`need` more, or less where negative; -Infinity: nothing near) asks, eased out. */
function easePush(cur, need, dt, max) {
  let want = need === -Infinity ? 0 : cur + need + (need < 0 ? SKIRT_KEEP_M : 0);
  want = Math.min(max, Math.max(0, want));
  return want >= cur ? want : Math.max(want, cur - SKIRT_LET_GO * Math.max(0, dt));
}
const TASK_LW = { origin: new THREE.Vector3(), x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3() };
const TASK_LT = { origin: new THREE.Vector3(), x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3() };
/** A number in [0, 1) of a string, fixed (FNV-1a). */
const seeded = (key) => { let h = 2166136261 >>> 0; for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h / 4294967296; };
const BLINK = ['eyeBlinkLeft', 'eyeBlinkRight'];

/**
 * The LOD to draw at `distance`, deterministic: the band's LOD clamped into the tier, and,
 * given the LOD drawn now, held until the distance clears the band by LOD_HYSTERESIS.
 * Returns -1 beyond DRAW_M (not drawn). `ownBands` (T-4291) replaces the tier's bands.
 */
export function chooseHumanLod(distance, tier = 'full', current = -1, { policy = 'auto', fixed = 0 } = {}, ownBands = null) {
  // T-3553: one drawn stays drawn DRAW_HYST_M past the edge, so a walker along it is not
  // drawn and let go to the crowd's card frame by frame.
  const drawM = DRAW_M_BY_TIER[tier] ?? DRAW_M;
  if (!(distance <= (current >= 0 ? drawM + DRAW_HYST_M : drawM))) return -1;
  const allowed = HUMAN_TIERS[tier] ?? HUMAN_TIERS.full;
  const clamp = (lod) => Math.min(Math.max(lod, allowed[0]), allowed[allowed.length - 1]);
  if (policy === 'fixed') return clamp(fixed);
  // T-4291: `ownBands`, the people's Ultra budget's (humanPeopleBudget), in place of the tier's.
  const bands = ownBands ?? LOD_BANDS_BY_TIER[tier] ?? LOD_BANDS_M;
  let lod = bands.findIndex((band) => distance < band);
  if (lod < 0) lod = bands.length;
  if (current >= 0 && current !== lod) {
    // Moving out to a coarser LOD needs the distance past the band by the margin; moving
    // back in needs it short of the band by the same margin.
    const edge = bands[Math.min(current, lod)];
    const margin = edge * LOD_HYSTERESIS;
    if (lod > current) {
      if (distance < edge + margin) lod = current;
    } else if (distance > edge - margin) {
      // Approaching quickly can skip bands. Only the adjacent coarser level
      // belongs in this margin, even if the last built body is farther away.
      lod++;
    }
  }
  return clamp(lod);
}

/** § 2: heading degrees clockwise from grid north → three.js rotation.y for a +Z-facing asset. */
export function headingToYaw(headingDeg) { return Math.PI - (headingDeg * Math.PI) / 180; }

const verbOf = (name) => String(name).split('_')[0];

/** The first clip whose name is `want` or whose verb is `want`, in the order given. */
function findClip(clips, want) {
  return clips.get(want) ?? [...clips.values()].find((c) => verbOf(c.name) === want) ?? null;
}

/**
 * Refcounted loads of `<asset_id>.lod<N>.glb`. One parse per file however many people wear
 * it; the parsed source is disposed when the last actor wearing it lets it go.
 */
/** T-3556: the scenes whose townspeople's variation rows are a table of their own. */
export const SCENE_PERSONS = Object.freeze(['1835', '1871']);

// T-4359. Parsing a multi-megabyte appearance table in response.json()
// can occupy a whole arrival frame. Keep the bytes for a local retry if
// the small, short-lived worker is unavailable. It imports no renderer.
export async function readPersonTable(response, spawn = () =>
  new Worker(new URL('./human-table-worker.js', import.meta.url), { type: 'module', name: 'person-table' })) {
  if (!response.ok) return null;
  if (!response.arrayBuffer) return response.json();
  const bytes = await response.arrayBuffer();
  let worker;
  try {
    worker = spawn();
    return await new Promise((resolve, reject) => {
      const people = Object.create(null);
      worker.onerror = (event) => { event.preventDefault?.(); reject(event); };
      worker.onmessageerror = reject;
      worker.onmessage = ({ data }) => {
        if (data.rows) {
          for (const [id, person] of data.rows) people[id] = person;
        } else if (data.header) resolve({ ...data.header, persons: { ...people } });
        else reject(new Error('Unreadable appearance table'));
      };
      worker.postMessage(bytes);
    });
  } catch {
    return JSON.parse(new TextDecoder().decode(bytes));
  } finally {
    worker?.terminate();
  }
}

export function createHumanAssets({ assetBase, loader = registerKTX2(new GLTFLoader()), fetchImpl = fetch, sceneId = null, cloth = null } = {}) {
  // T-3453: every figure carries the same hair, skin and eye pictures (published once under
  // humans/web/sheets/, T-3453); decode each once and hand every figure a clone of it, as
  // the houses do (T-2464). disposeLoadedAsset closes a bitmap only when its last user goes.
  if (typeof loader?.register === 'function') shareImageSources(loader, { staticTexture: THREE.Texture });
  const entries = new Map();
  // Loading stays parallel; only one source's clothing work grids are live at once.
  //
  // T-3553 (owner, 2026-11-28, iPhone at 1619 Prairie: "Still a close up person problem"):
  // the two maids a few steps off were the crowd's coarse body, faceless, for over a minute.
  // Their figures were made, but their dress waited its turn to be worked as cloth behind
  // every source asked for before it: the crowd's far bodies (lod3) and figures at the start
  // point. The sources now wait NEAREST FIRST: each is ranked by the nearest figure that
  // wants it (`rank`, metres, read again at each turn), a source with no figure by its
  // level's own distance (LEVEL_M); equal ranks keep the order asked. The crowd's bodies are
  // ranked by the nearest person it draws in each (crowd.js), so the stand-in of someone close
  // is not left behind a figure far off, nor the far town behind figures further still.
  // One at a time on the page's thread.
  //
  // T-3553 (owner, 2026-11-29, a MacBook on the 1800 block of Prairie: "people still appear to
  // be blocky in 1904"): that work was 1.2-1.4 s a close level, 6 ms a frame, one source at a
  // time, so a street of new people stood as the crowd's coarse stand-ins for tens of seconds.
  // With `cloth` (human-cloth-pool.js) each source is worked whole in a worker, `cloth.size`
  // at once, still nearest first, and its result laid onto this parse; a source a worker
  // cannot do is worked here as before.
  const LEVEL_M = [0, 8, 20, 45];
  const waiting = [];
  let working = 0;
  const rankOf = (e) => {
    if (!e.ranks.length) return LEVEL_M[e.lod] ?? LEVEL_M[LEVEL_M.length - 1];
    let best = Infinity;
    for (const r of e.ranks) { const m = typeof r === 'function' ? r() : r; if (m < best) best = m; }
    return best;
  };
  function work() {
    while (waiting.length && working < Math.max(1, cloth?.size ?? 1)) {
      let k = 0, best = rankOf(waiting[0].e);
      for (let i = 1; i < waiting.length; i++) { const m = rankOf(waiting[i].e); if (m < best) { best = m; k = i; } }
      const job = waiting.splice(k, 1)[0];
      working++;
      (async () => {
        try {
          const gltf = await clothed(job);
          // T-4326: streams another source already holds byte for byte are held and uploaded once.
          try { await sliced(shared.shareSteps(gltf.scene, job.e)); } catch { /* drawn with its own */ }
          job.resolve(gltf);
        } catch (err) { job.reject(err); }
        working--;
        work();
      })();
    }
  }
  function prepare(gltf, e, bytes = null, base = '') {
    return new Promise((resolve, reject) => { waiting.push({ gltf, e, bytes, base, resolve, reject }); work(); });
  }
  let decoder = null;
  let variation = null;
  const shared = createGeometryShare({ borrowersOf: variedCopiesOf });
  const url = (assetId, lod) => new URL(`humans/web/${assetId}.lod${lod}.glb`, assetBase);

  // T-3553 round 5, in parse below: first shirts, waistcoats and skirts hang as cloth over the
  // body (human-drape.js); after the fittings, coats, jackets and bodices are faired smooth over
  // it, what lies on them carried along (human-fair.js); trims refined, collars cut again, a
  // frock coat given its lapels, collar, buttons and seams (human-trim.js); then every piece is
  // settled off the body, bound to what covers it, and hidden cloth culled (human-drape.js).
  // Each runs a slice at a time (a few milliseconds), so a body arriving mid-walk never holds a
  // frame. globalThis.CHICAGO_NO_DRAPE = true skips all of it, to compare.
  async function sliced(steps) {
    const due = createCheckpoint({ budgetMs: 6 });
    for (;;) { const n = steps.next(); if (n.done) return n.value; const wait = due(); if (wait) await wait; }
  }
  async function bodyBytes(href) {
    const res = await fetchImpl(href);
    if (!res.ok) throw new Error(`${res.status} ${res.statusText} — ${href}`);
    const buf = await res.arrayBuffer();
    // The same sniff scene-loader.js makes: the decoder only when the file needs it.
    const dv = new DataView(buf);
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, dv.getUint32(12, true))));
    if ((json.extensionsUsed ?? []).includes('EXT_meshopt_compression')) {
      decoder ??= loadMeshoptDecoder();
      loader.setMeshoptDecoder(await decoder);
    }
    return buf;
  }
  // A worker's work laid onto this parse, or, where it cannot be, the work done here.
  async function clothed(job) {
    if (job.bytes && cloth && !globalThis.CHICAGO_NO_DRAPE) {
      try { if (await cloth.run(job.bytes, job.gltf, { base: job.base, sceneId, bake: job.e.bake })) return tailorMenswear(job.gltf, job.e.lod); } catch { /* worked here */ }
    }
    return tailorMenswear(await dress(job.gltf), job.e.lod);
  }
  // T-3553: after the cloth work, wherever it ran, a tie of its own colour and a sack coat's
  // length (human-menswear.js). They add meshes, which a worker's delta cannot carry, so they run
  // here on the page's own parse; markTies, which must come before the lapels, is a cloth pass.
  // T-4309 round 10: a modelled hat turned the right way out, and hats and shoes smoothed on the
  // nearest level (human-shells.js).
  function tailorMenswear(gltf, lod) {
    const root = gltf.scene;
    splitLapelSilk(root); cutSackSkirts(root); shapeShells(root, lod);
    return gltf;
  }
  async function parse(href, e) {
    const bytes = await bodyBytes(href), base = String(new URL('.', href));
    // The worker's own copy, taken before this parse may hold views of the bytes.
    const copy = cloth && !globalThis.CHICAGO_NO_DRAPE ? bytes.slice(0) : null;
    // Meshopt readiness can release several files in the same microtask.
    // Start each shared parse in its own task. Do not serialize network,
    // texture loads or dressing, or defer a close rig.
    if (e.bake && globalThis.document) {
      if (globalThis.scheduler?.postTask) await globalThis.scheduler.postTask(() => {});
      else await new Promise((resolve) => setTimeout(resolve, 0));
    }
    const gltf = await loader.parseAsync(bytes, base);
    gltf.parser = null; // Geometry, materials and clips own the decoded resources.
    return prepare(gltf, e, copy, base);
  }
  async function dress(gltf) {
    // T-3553: collars, straps and belts sit on the cloth beneath, trousers bridge the seat, a
    // coat closes under the arm and at the back vent, sleeve hems turn with the wrist as one
    // edge, five bodies are tailored to their period pictures (1830s trousers and shirt, the
    // 1812 regular's coat, a 1904 frock coat and gown), a belted waist sits on the body, and
    // trade silver is engraved, once per parse, before any figure is cloned (human-collar.js,
    // human-seat.js, human-coat.js, human-sleeve.js, human-tailor-1835.js, human-ease.js, human-regulars.js,
    // human-frockcoat.js, human-gown.js, human-waist.js, human-silver.js).
    if (!globalThis.CHICAGO_NO_DRAPE) await sliced(drapeGarmentsSteps(gltf.scene));
    dressCollars(gltf.scene);
    easeSeats(gltf.scene);
    fitCoats(gltf.scene);
    fitSleeves(gltf.scene);
    tailor1835(gltf.scene);
    easeCloth(gltf.scene);
    fitRegulars(gltf.scene, { sceneId });
    markTies(gltf.scene); fitFrockCoat(gltf.scene);
    fitGown(gltf.scene);
    fitWaist(gltf.scene);
    hemSkirts(gltf.scene, { sceneId }); // 2026-12-18: a 1933 skirt to the calf (human-hem.js)
    engraveSilver(gltf.scene);
    if (!globalThis.CHICAGO_NO_DRAPE) {
      await sliced(fairOuterSteps(gltf.scene));
      await sliced(refineTrimsSteps(gltf.scene));
      await sliced(settleOnBodySteps(gltf.scene));
      await sliced(layOverSteps(gltf.scene));
      await sliced(tuckPitsSteps(gltf.scene, gltf.animations, THREE));
      await sliced(bindLayersSteps(gltf.scene));
      await sliced(cullHiddenSteps(gltf.scene));
      await sliced(coverGlovedHandsSteps(gltf.scene));
    }
    return gltf;
  }

  return {
    url,
    /**
     * `rank` (T-3553): how near, in metres, the figure that wants it stands, or a function
     * read at each turn (Infinity once it no longer wants it); the nearest wait goes first.
     */
    /** T-3553: whether `<assetId>.lod<lod>` is loaded and worked as cloth already (no wait). */
    ready(assetId, lod) { return entries.get(`${assetId}.lod${lod}`)?.ready === true; },
    acquire(assetId, lod, rank = null, bake = null) {
      const key = `${assetId}.lod${lod}`;
      let e = entries.get(key);
      if (!e) {
        e = { refs: 0, lod, ranks: [], gltf: null };
        e.gltf = parse(url(assetId, lod), e);
        // Ready, its rank no longer matters: let go of who asked.
        e.gltf.then(() => { e.ranks = []; e.bake = null; e.ready = true; }, () => {});
        entries.set(key, e);
      }
      // An existing close request can share the same LOD3. If its worker
      // already started, the crowd simply uses its incremental local path.
      if (!e.ready && lod === 3 && bake && !e.bake) e.bake = bake;
      if (rank != null && !e.ready) e.ranks.push(rank);
      e.refs++;
      e.gltf.catch(() => entries.get(key) === e && entries.delete(key));
      return e.gltf;
    },
    release(assetId, lod) {
      const key = `${assetId}.lod${lod}`;
      const e = entries.get(key);
      if (!e || --e.refs > 0) return;
      entries.delete(key);
      e.gltf.then((gltf) => {
        const geometries = new Set();
        gltf?.scene?.traverse((node) => { if (node.geometry) geometries.add(node.geometry); });
        shared.release(e, geometries); // T-4326: before anything that holds a shared stream is disposed
        disposeVariants(geometries);
        forgetVariedCopies(geometries);
        disposeLoadedAsset(gltf);
      }, () => {});
    },
    /**
     * T-3412: the shared body/face delta kit and each drawn person's record (age, a fitted
     * face), fetched once. Never rejects: without them every figure is the asset as drawn.
     */
    variation() {
      const persons = (name) => Promise.resolve(fetchImpl(new URL(`humans/web/${name}`, assetBase)))
        .then((r) => cloth && typeof globalThis.Worker === 'function' ? readPersonTable(r) : (r.ok ? r.json() : null))
        .catch(() => null);
      // T-3556: a scene's own townspeople (the 1835 town's thousands) in their own table, so
      // the other years never fetch or hold them (tools/human_variation_kit.py SCENE_PERSONS).
      // T-3873: and that table carries the scene's other people too, so the scene fetches it
      // alone: the main table is 1812's and 1904's people, 0.26 MB on the wire that an 1835
      // first visit downloaded at boot and never drew. Only if the scene's own table fails does
      // the main one come instead, which still carries the scene's named people.
      if (variation) return variation;
      const ownTable = SCENE_PERSONS.includes(String(sceneId)) ? persons(`hm08_variation_persons_${sceneId}.json`) : null;
      variation = Promise.all([
        loadVariationKit(new URL('humans/web/', assetBase), fetchImpl),
        ownTable ? ownTable.then((own) => (own ? null : persons('hm08_variation_persons.json'))) : persons('hm08_variation_persons.json'),
        ownTable,
      ]).then(([kit, main, own]) => {
        if (!kit) return null;
        // The scene's table says its looks' one basis once (`looks_basis`), for every row of it.
        if (own?.looks_basis) for (const r of Object.values(own.persons ?? {})) if (r.looks && !r.looks.basis) r.looks.basis = own.looks_basis;
        return { kit, persons: { ...(own?.persons ?? {}), ...(main?.persons ?? {}) } };
      }, () => null);
      return variation;
    },
    get loaded() { return [...entries.keys()]; },
    /** T-3553: the cloth workers' counts (sent, carried, fell back), or null without them. */
    get cloth() { return cloth?.stats ?? null; },
    /** T-4326: streams held once for several sources (human-shared-geometry.js), counted. */
    get sharedGeometry() { return { ...shared.stats, ...shared.pooled }; },
  };
}

/** Hit proxy: a figure is picked by an upright box at its rest height, never by its skin. */
const PROXY_GEOMETRY = new THREE.BoxGeometry(0.6, 1, 0.45).translate(0, 0.5, 0);
const PROXY_MATERIAL = new THREE.MeshBasicMaterial({ visible: false });

/**
 * T-3572: FIGURES ARE BUILT IN TURN, NEAREST FIRST, a few milliseconds of building a frame.
 *
 * The owner, 2026-11-12, on foot in 1812 by the factor's house and the officers' garden
 * gate: jumpy frames and slow walking, in the same places every time, gone in flight. A
 * level's build (its clone, the person's own body, hair, hat and looks) runs on the main
 * thread, and it ran the moment its GLB was parsed — and one parse serves every wearer of
 * that source, so the fort's Potawatomi men, or its privates, all built in the same task
 * when their level's file came in: ten builds of 60 ms are a 600 ms frame. Now each
 * waits its turn here; a frame runs builds until BUILD_SLICE_MS has gone (always at least
 * one), the nearest figure first, and the rest wait for the next frame. A walk brings
 * figures through their bands one at a time instead of a crowd at once.
 *
 * T-3639: and one build is no longer one frame. Standing by the Kinzie household (2026-11-17)
 * the garrison walking into its 140 m range built a figure every two seconds, 10-21 ms each in
 * a single frame. A build is now its steps (buildSteps: the clone, the person's own body, their
 * looks and dress, the skin, the hair, the hat and arms, the cloth), and a frame takes steps
 * until BUILD_SLICE_MS has gone; the figure under way keeps its turn until it is done.
 *
 * T-4107: globalThis.CHICAGO_BUILD_SLICE_MS, when set, is the slice instead. For tools only:
 * tools/measure_memory.mjs sets it while the town's people arrive, because CI's software
 * renderer draws about a frame a second and a figure built 6 ms a frame never came in.
 */
export const BUILD_SLICE_MS = 6;
const buildQueue = [], sharedQueue = [];
let buildPumpDue = false;
function pumpBuilds() {
  buildPumpDue = false;
  if (!buildQueue.length) return;
  // T-3639: a build under way keeps its turn; the rest wait nearest first.
  // T-4293: unless nobody wants it now (its figure turned away from, its level let go): it then
  // waits in the order like any other (last), and the turn goes to one the camera is meeting.
  let going = buildQueue[0].steps ? buildQueue.shift() : null;
  if (going?.stale?.()) { turnStats.preempted++; buildQueue.push(going); going = null; }
  takeSteps(buildQueue, globalThis.CHICAGO_BUILD_SLICE_MS ?? BUILD_SLICE_MS, going);
  if (buildQueue.length) duePump();
}

// T-4346. A busy street can spend every frame's allowance on nearby rigs.
// Give the shared bodies their own short tasks between frames. Every completion
// shares this queue, and a new nearest person can take priority at each yield.
function pumpShared() {
  takeSteps(sharedQueue, BUILD_SLICE_MS / 2);
  if (sharedQueue.length) dueShared();
}
let channel;
function dueShared() {
  // Default-priority tasks can wait behind an entire town frame for
  // each 3 ms of work. A visible person is waiting for this result.
  if (globalThis.scheduler?.postTask) globalThis.scheduler.postTask(pumpShared, { priority: 'user-blocking' });
  else if (globalThis.document && typeof MessageChannel === 'function') {
    if (!channel) {
      channel = new MessageChannel();
      channel.port1.onmessage = pumpShared;
    }
    channel.port2.postMessage(null);
  } else if (typeof requestAnimationFrame === 'function') requestAnimationFrame(pumpShared);
  else setTimeout(pumpShared, 0);
}

/**
 * T-4325 (H40): a turn no longer runs one step past its budget. Each queue learns what its
 * steps cost: a figure's build by the phase the step follows (HumanActor.buildPhase: source
 * (T-4455, a parse's first figure only), clone, variation, looks, skin, measure, hair, dress, finish, fit), any other job (a shared body, a face's
 * preparation) by its kind and the step's number. An estimate goes up at once to a new longest
 * and down a quarter of the way each time the step runs shorter. A turn that has already run a
 * step does not start one expected to take it past its budget; that step leads the next turn.
 * Order (nearest first, a build under way keeping its turn) and every step's work are as before,
 * so the bodies built are the same; only where the turns end moves. A single step longer than
 * the budget still runs, alone in its turn: the timing report names its phase (step_max_phase).
 */
const STEP_SLOTS = 64;
const stepCosts = { build: new Map(), shared: new Map() };
const costSlots = (costs, key) => {
  let v = costs.get(key);
  if (!v) costs.set(key, v = new Float64Array(STEP_SLOTS).fill(NaN));
  return v;
};
/** T-4325: every build turn since the last reset: how many, the longest, how many over budget. */
// T-4293: `cancelled`, builds let go before their first step because nobody wanted them any more;
// `preempted`, turns a stale build under way gave up to the next in the order.
const turnStats = { turns: 0, steps: 0, maxMs: 0, overBudget: 0, deferred: 0, cancelled: 0, preempted: 0 };
export function buildTurnStats(reset = false) {
  const out = { ...turnStats };
  if (reset) { Object.assign(turnStats, { turns: 0, steps: 0, maxMs: 0, overBudget: 0, deferred: 0, cancelled: 0, preempted: 0 }); stepCosts.build.clear(); stepCosts.shared.clear(); }
  return out;
}
/**
 * T-4293 (H07): a job's place in the order. A figure's build asks its figure (HumanActor.queueRank:
 * nearest VISIBLE first, sooner for one the camera's predicted path is about to meet, a selected
 * host brought forward); a job may carry its own (a prefetch); anything else, its distance, as
 * before. A stale job (one under way: one not started is let go) goes last.
 */
const rankOf = (job) => {
  if (job.stale?.()) return Infinity;
  const r = job.rank ? job.rank() : job.actor.queueRank ? job.actor.queueRank() : job.actor.distance;
  return Number.isFinite(r) ? r : Infinity;
};
/** T-4293: let go every build not yet started that nobody wants now; it resolves null, as its run would. */
function dropStale(queue) {
  for (let i = queue.length - 1; i >= 0; i--) {
    const job = queue[i];
    if (job.steps || !job.stale?.()) continue;
    queue.splice(i, 1);
    turnStats.cancelled++;
    job.resolve(null);
  }
}
function takeSteps(queue, budget, going) {
  const t0 = performance.now();
  const costs = queue === sharedQueue ? stepCosts.shared : stepCosts.build;
  dropStale(queue);
  if (!queue.length && !going) return;
  for (const job of queue) job.order = rankOf(job);
  queue.sort((a, b) => a.order - b.order);
  if (going) queue.unshift(going);
  let ran = 0, now = t0, timing = null;
  do {
    const job = queue[0];
    const byPhase = job.kind === 'build';
    const slots = costSlots(costs, byPhase ? job.phase ?? 'build' : job.kind), slot = byPhase ? 0 : Math.min(job.stepNo ?? 0, STEP_SLOTS - 1);
    const guess = slots[slot];
    if (ran && now - t0 + (guess > 0 ? guess : 0) > budget) { turnStats.deferred++; break; }
    const T = job.actor.timing;
    timing ??= T;
    const s0 = now;
    try {
      if (!job.steps) {
        const out = job.run();
        if (!isSteps(out)) { queue.shift(); job.resolve(out); continue; }
        job.steps = out;
      }
      const step = job.steps.next();
      if (step.done) { queue.shift(); job.resolve(step.value); }
    } catch (err) { queue.shift(); job.reject(err); }
    finally {
      now = performance.now();
      const took = now - s0;
      slots[slot] = !(guess >= 0) || took > guess ? took : guess + (took - guess) * 0.25;
      job.stepNo = (job.stepNo ?? 0) + 1;
      job.phase = byPhase ? job.actor.buildPhase ?? 'build' : job.kind;
      if (T) T.step(job.phase === 'variation' ? 'variation' : 'preparation', job.phase, took);
      ran++;
    }
  } while (queue.length && now - t0 < budget);
  const ms = now - t0;
  turnStats.turns++; turnStats.steps += ran;
  if (ms > turnStats.maxMs) turnStats.maxMs = ms;
  if (ms > budget) turnStats.overBudget++;
  timing?.slice(ms, budget);
}
/** T-3639: a build handed in as its steps (HumanActor.buildSteps), taken a step at a time. */
const isSteps = (v) => !!v && typeof v.next === 'function' && typeof v[Symbol.iterator] === 'function';
function duePump() {
  if (buildPumpDue) return;
  buildPumpDue = true;
  // A hidden page draws no frames; its builds go on a timer, which the browser slows.
  if (typeof requestAnimationFrame === 'function' && !globalThis.document?.hidden) requestAnimationFrame(pumpBuilds);
  else setTimeout(pumpBuilds, 16);
}
/**
 * Run `run()` (one level's build) in this figure's turn; resolves to what it returned.
 * T-4293: `stale()`, when given, says nobody wants the build any more (it is let go before its
 * first step, resolving null, and a build under way that goes stale gives up its turn);
 * `rank()` places it in the order instead of its figure's own rank.
 */
function queueBuild(actor, run, shared = false, kind = shared ? 'shared body' : 'build', { stale = null, rank = null } = {}) {
  return new Promise((resolve, reject) => {
    const queue = shared ? sharedQueue : buildQueue;
    queue.push({ actor, run, resolve, reject, kind, phase: null, stepNo: 0, stale, rank, order: 0 });
    if (!shared) duePump();
    else if (queue.length === 1) dueShared();
  });
}
/** T-3572: how many builds wait for their turn (the console and the walk probe read it). */
export function pendingBuilds() { return buildQueue.length + sharedQueue.length; }

/**
 * One figure: an instance record (§ 11) bound to its person, drawn from one asset.
 * `heightAt(e, n)` stands it on the ground; `clipLibrary` (AnimationClips on the contract
 * skeleton, § 7) adds clips the body's own file does not carry.
 */
/** T-3553: the season people are dressed for (Settings › Season), set by the layer. */
let dressSeason = 'summer';

// T-3553: a jaunt stage's castmate may wear paint on the face (`appearance.paint`, one of
// human-skin.js FACE_PAINT.kinds), laid a little differently on each person by a seed from their id.
function facePaintOf(actor) {
  const paint = actor.instance?.appearance?.paint;
  if (typeof paint !== 'string' || !paint) return {};
  return { paint, paintSeed: [...String(actor.id ?? '')].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 9973, 7) };
}

// Standalone actors (the fixture/API path) share a bounded pool for each detail tier too.
// The normal layer passes one pool to all its residents and transferred vehicle actors.
const standaloneExpressions = new Map();
function standaloneExpressionPool(tier) {
  if (!standaloneExpressions.has(tier)) standaloneExpressions.set(tier, createExpressionPool({ detail: tier }));
  return standaloneExpressions.get(tier);
}

/**
 * T-3553 (the owner, 2026-12-04: "people 30 to 60 m away can still turn sharply in one frame"):
 * the most a figure turns this frame, degrees. A walk turns at PATH_TURN_DEG_S, but a long
 * frame (a load, a hitch, a weak machine) handed the whole of its time to one turn: a quarter
 * second came round 55 degrees at once. Drawn, no frame turns more than TURN_FRAME_MAX_DEG
 * and the rest of the turn is taken over the frames after; unseen, the turn loses no time.
 */
function turnLimit(actor, dt) {
  const most = PATH_TURN_DEG_S * dt;
  return actor.root?.visible && actor.inRange ? Math.min(most, TURN_FRAME_MAX_DEG) : most;
}
/**
 * T-4314: this frame's turn (signed degrees) of a figure `diff` degrees off the heading it
 * wants. Drawn, its turning rate (`actor.turnV`, degrees a second, + to the right) gathers and
 * runs down at TURN_ACCEL_DEG_S2: it eases into a turn, and out of it onto its heading, and a
 * turn under way the other way is run down before it comes back. Unseen, as turnLimit.
 */
function turnStep(actor, diff, dt) {
  const mag = Math.abs(diff), lim = turnLimit(actor, dt);
  if (!(actor.root?.visible && actor.inRange) || !(dt > 0)) { actor.turnV = 0; return Math.sign(diff) * Math.min(mag, lim); }
  // A rate left from a turn that ended a while ago is not this turn's.
  const now = actor.clock ?? 0;
  if (actor.turnAt == null || now - actor.turnAt > 0.25) actor.turnV = 0;
  actor.turnAt = now;
  const dir = Math.sign(diff) || 1;
  let v = (actor.turnV ?? 0) * dir;                        // toward the heading wanted
  v = Math.min(v + TURN_ACCEL_DEG_S2 * dt, PATH_TURN_DEG_S, Math.sqrt(2 * TURN_ACCEL_DEG_S2 * mag));
  let step = Math.max(-lim, Math.min(lim, v * dt));
  if (step >= mag) { step = mag; v = 0; }
  actor.turnV = v * dir;
  return step * dir;
}

/** The visitor's own whiskers (Kevin, 2026-12-07, the character creator's Moustache): grown as
 * fine hairs in their hundreds, as the photographed beards are (human-hair.js `fine_facial`),
 * not the town's few broad cards. Everyone else's style as it was. */
const fineFacial = (style, record) => (style && record?.visitor ? { ...style, fine_facial: true } : style);

/** T-4317: whether a figure shows the thing its dress carries in the hand (crowd-body.js CARRIED_PIECE). */
function carriedShown(scene) {
  let any = false, shown = false;
  scene?.traverse((o) => {
    if (!o.isMesh || !CARRIED_PIECE.test((Array.isArray(o.material) ? o.material[0] : o.material)?.name ?? '')) return;
    any = true;
    if (o.visible !== false) shown = true;
  });
  return !any || shown;
}

export class HumanActor {
  constructor({ instance, person = null, identity = null, assets, heightAt = () => 0, clipLibrary = [], tier = 'full', variation = 'full', variationRecord = null, prepare = null, hairBudget = null, garmentPool = null, expressionPool = null }) {
    this.instance = instance;
    this.person = person;
    this.identity = identity ?? { kind: 'person', personId: instance.person_id, person, profile: null, role: null };
    this.personId = this.identity.personId;
    this.id = instance.id;
    this.assets = assets;
    this.heightAt = heightAt;
    this.tier = tier;
    this.hairBudget = hairBudget;
    hairBudget?.register(this);
    this.state = instance.behaviour?.state ?? 'standing';
    this.root = new THREE.Group();
    this.root.name = `human:${instance.id}`;
    this.root.userData.personId = this.personId;
    this.root.userData.instanceId = this.id;
    this.root.userData.identityKind = this.identity.kind;
    this.proxy = new THREE.Mesh(PROXY_GEOMETRY, PROXY_MATERIAL);
    // Never submitted (a raycast tests layers, not visibility), so it is never uploaded either.
    this.proxy.visible = false;
    this.proxy.userData.actor = this;
    this.root.add(this.proxy);
    this.libraryClips = clipLibrary;
    // T-3439: `prepare(object)` readies a new level's programs off the frame (main.js passes
    // renderer.compileAsync) before it is drawn; without it the first draw compiles them.
    this.prepare = prepare;
    // T-3412: this person's own height, build and face (human-variation.js). `face` keeps a
    // seated driver's body as fitted to his seat and reins; `none` draws the asset as it is.
    this.variationScope = variation;
    // A visitor/appearance lease owns an immutable row. A later preview must not
    // change an actor already building from the shared person's table.
    this.appearanceRecord = variationRecord ? structuredClone(variationRecord) : null;
    this.appearanceGeneration = 0;
    this.appearanceChanging = false;
    this.buildJobs = new Set();
    this.variation = null;
    this.varied = null;
    this.lod = -1;
    this.wanted = -1;
    this.visualIdleBody = null;
    // T-3402: breathing, weight shifts, gaze and blinks over the clip (human-life.js).
    // One per figure, rebound on a LOD swap; null until a contract-skeleton body loads.
    this.life = null;
    // T-3415: what the arms and hands do (human-actions.js), after the life layer.
    this.actions = null;
    // T-4306: a hand turned about its forearm shares the turn with the forearm (human-joints.js), last.
    this.joints = null;
    // T-3472: the walk itself (human-gait.js): pelvis, legs and feet while walking, before
    // the life and arm layers, which read its phase.
    this.gait = null;
    // T-3472 / T-3553: hanging cloth (a skirt, a coat's skirts, tails, a capote, a breechcloth)
    // hangs as one bell over the legs (human-skirt.js); null for a figure with none (trousers).
    this.skirt = null;
    this.body = null;           // { lod, scene, meshes, mixer, clips, actions, faces }
    // T-3439: levels drawn before and kept for a swap back (lod -> body), on this clock.
    this.parked = new Map();
    this.clock = 0;
    this.pending = null;
    // T-4293: the layer's reading of this figure against the camera's predicted path, this frame
    // (human-approach.js read(): rank, closest, when, inView, closing), or null before one;
    // the levels being prepared ahead of the camera (lod -> job); and whether they still are wanted.
    this.approach = null;
    this.prefetching = null;
    this.prefetchKeep = false;
    this.clipName = null;
    this.phase = instance.animation?.phase ?? 0;
    this.costs = '';
    this.counters = { updates: 0, animated: 0, faced: 0, swaps: 0, reused: 0 };
    // T-4325: the layer's per-pass clock (createPeopleTiming) while a measurement runs, else null:
    // off, a frame pays one property read for it.
    this.timing = null;
    // T-4325: the option bags handed to the pose layers each posed frame, made once and refilled
    // (every key, every frame), so a busy street's posing allocates none (update()).
    this.poseArgs = null;
    this.expression = {};
    this.garmentPool = garmentPool;
    this.expressionPool = expressionPool;
    this.emotion = createHumanExpression({ id: this.personId ?? this.id, pool: expressionPool ?? standaloneExpressionPool(tier),
      schedule: steps => queueBuild(this, () => steps, false, 'expression'), prepare: scene => this.prepare?.(scene) });
    this.blinkClock = hashPhase(instance.id) * 4;
    // T-3639: a far figure's posing stride (animateEvery): its turn, and the time and ground saved up.
    this.animTurn = Math.floor(hashPhase(`${instance.id}:pose`) * 6);
    this.animDt = 0;
    this.animMoved = 0;
    // T-4325: outside the camera's view (createUnseen, set by the layer), and the time since its last pose there.
    this.unseen = false;
    this.unseenS = null;
    this.distance = Infinity;
    this.inRange = false;
    this.recheck = 0;
    this.disposed = false;
    const p = instance.placement;
    this.e = p.local_e;
    this.n = p.local_n;
    this.heading = p.heading_deg;
    this.route = instance.behaviour?.route?.length ? [{ local_e: p.local_e, local_n: p.local_n }, ...instance.behaviour.route] : null;
    this.leg = 0;
    this.legT = 0;
    // T-3442: a one-way walk (walkPath), and the height it last stood the figure at.
    this.path = null;
    this.standY = null;
    // T-3497: where a teamster's team leads him this frame (walk()); null for everyone else.
    this.tow = null;
    // T-3443: gone indoors (house-errands.js): not drawn, not picked, met by nobody.
    this.indoors = false;
    // T-3504: a step aside from whoever else stands here, local metres (human-spacing.js).
    this.spaceE = 0;
    this.spaceN = 0;
    // T-4320: looking ahead (human-spacing.js anticipate), the walk's pace is slowed by `paceK`
    // and the body turned `steer` degrees off its heading toward where it is drawn going.
    this.yields = true;
    this.paceK = 1;
    this.steer = 0;
    // T-3553: a posture held off the feet (human-life.js POSTURES): { kind, w, to, rate }, w
    // easing toward `to` (1 in it, 0 back on the feet). `animateM` lets a jaunt's staged
    // figure hold a kneel beyond ANIMATE_M, where nobody else is animated.
    this.posture = null;
    this.animateM = null;
    // T-3553: the work under way (human-tasks.js kind or null), and how far into it the body is.
    this.task = null;
    this.taskState = null;
    this.root.rotation.order = 'YXZ';
    this.place();
  }

  /**
   * T-3553: kneel, crouch, sit, lie down (prone or face up) or stand again, easing into it
   * over `seconds` (0: at once). Returns false for a posture this layer does not know.
   * T-4743: `seat` ({ reach, side } in metres from the hips: the seat's back edge behind them, its side
   * edges out from their middle) tells a skirt where a narrow seat ends, so the cloth falls over its
   * sides as well as its back (human-skirt.js seatPlan); without it, the posture's own SEAT_REACH.
   */
  setPosture(kind = 'stand', { seconds = 0.9, spring = false, seat = null } = {}) {
    if (kind !== 'stand' && !POSTURES[kind]) return false;
    this.seatEdges = kind !== 'stand' && seat ? { reach: seat.reach ?? SEAT_REACH[kind], side: seat.side ?? Infinity } : null;
    // T-3553 (owner, 2026-11-27: "they just rise like a plank"): up off the ground, or down onto
    // it, through the poses people pass through (human-motions.js), where there is one for it.
    if (this.posture?.motion) this.endMotion();
    if (seconds > 0 && this.state !== 'walking' && (!this.path || this.path.arrived)) {
      const from = !this.posture ? 'stand' : this.posture.to === 1 && this.posture.w >= 0.999 ? this.posture.kind : null;
      const m = from && from !== kind ? chooseMotion(from, kind, { id: this.personId ?? this.id, spring, seconds, dims: this.life?.dims }) : null;
      if (m) {
        // A rise stands up where the knees were: the spot moves at once, the keys are drawn from it.
        if (m.shift > 0) this.shiftAlong(m.shift);
        // The hands brace where the body will land, not at the standing spot.
        if (m.ends === 'fallen') {
          const h = this.heading * Math.PI / 180, yaw = (this.heading + m.turn) * Math.PI / 180;
          const e = this.e + (this.spaceE ?? 0) + Math.sin(h) * m.shift;
          const n = this.n + (this.spaceN ?? 0) + Math.cos(h) * m.shift;
          const feet = this.heightAt(e, n), head = this.heightAt(e + 1.6 * Math.sin(yaw), n + 1.6 * Math.cos(yaw));
          const slope = Math.atan2(head - feet, 1.6);
          m.landing = { e, n, yaw, feet, slope: Math.abs(slope) < 0.35 ? slope : 0, hands: m.keys.at(-1).hands };
        }
        this.posture = { kind: m.def.from === 'stand' && m.ends !== 'fallen' ? kind : m.def.from, w: 1, to: 1, rate: Infinity, motion: m, frame: motionFrame(m) };
        this.place();
        return true;
      }
    }
    if (kind === 'stand') {
      if (!this.posture) return true;
      this.posture.to = 0; this.posture.rate = seconds > 0 ? 1 / seconds : Infinity;
    } else {
      const was = this.posture?.kind === kind ? this.posture.w : 0;
      this.posture = { kind, w: seconds > 0 ? was : 1, to: 1, rate: seconds > 0 ? 1 / seconds : Infinity };
    }
    if (seconds <= 0 && kind === 'stand') this.posture = null;
    this.place();
    return true;
  }

  /**
   * T-3553 (owner, 2026-11-29: "they should actually do what they need"): the work this person is
   * at (a human-tasks.js kind: weed, hoe, sweep, split, ...), or null. It is played while they are
   * `working` and standing at their place: the body's pose and the hands from human-tasks.js, the
   * tool in the hand and its things on the ground (task-props.js). Easing in and out over
   * TASK_EASE_S; a walk asked for while they are down at the work waits for them to be up.
   *
   * The owner, 2026-11-29: *"their brooms disappear into the ground if people are working the
   * tools they are using should be photographic match and they should not disappear while using
   * it"*, and of a box: *"she should either be carrying it between places or picking up and
   * putting down or moving it from one place to another"*. A tool stays in the hand from the
   * moment the work is given until they go indoors or are given other work: carried on the walk
   * between places (human-tasks.js CARRY_HOLDS), and carried off when the work ends. A long tool
   * is laid from its head on the ground to the upper fist (task-props.js lineFrame). A thing
   * hauled (a box, an armful of wood) is taken up off a pile and set down on another (stepHaul).
   */
  setTask(kind = null) {
    const next = kind && TASKS[kind] ? kind : null;
    if (next === this.task) return true;
    this.task = next;
    const s = this.taskState ??= { w: 0, t: 0, own: taskOwn(this.personId ?? this.id), kind: null, tools: {}, props: [], piles: [] };
    // T-4317 (H32): other work given while the last is still in the body (knelt at the bed, bent
    // over the tub) is taken up once that has been eased out of (stepTask), not swapped in under it:
    // the kind changed in one frame and the body went from a kneel to standing at the broom at once.
    // The same work given back before it is out of the body goes on from where it was.
    if (next && !(s.kind && s.w > 0)) this.takeUpTask(next);
    return true;
  }

  /** T-3553: the work `next` put in the hands now (the last work's tools kept if they are the same). */
  takeUpTask(next) {
    const s = this.taskState;
    // The same tools in the hands (the work re-fitted to the hour, or taken up again): kept.
    const same = s.kind && JSON.stringify(TASKS[s.kind]?.tool ?? null) === JSON.stringify(TASKS[next].tool ?? null);
    if (!same) this.dropTaskThings();
    s.kind = next; s.t = 0;
  }

  /** T-3553: the tools, piles and ground things of the last task, let go. */
  dropTaskThings() {
    const s = this.taskState;
    if (!s) return;
    for (const g of [...Object.values(s.tools), ...s.props, s.item, s.rope]) g?.removeFromParent();
    for (const p of s.piles ?? []) p.pile.group.removeFromParent();
    s.rope = null; s.basketPush = null;
    s.tools = {}; s.props = []; s.piles = []; s.item = null; s.haul = null; s.propAt = null; s.lastHead = null;
    if (s.posed) { this.actions?.hold?.(null); s.posed = false; }
  }

  /**
   * T-4317 (H32): the figure not drawn this frame (indoors, out of range, held out of a stop's
   * neighbourhood), so stepTask and placeTaskThings do not run for it. Its tools are in the layer's
   * group, not under its root, so they stayed drawn where the hands last were: a broom hung in the
   * air at the door it went in by, an axe beside a figure left to the crowd. Work that is over is
   * put away (as stepTask puts it away indoors or out of range); work still given keeps its things,
   * out of sight with the hands until the figure is drawn again. Ground things stay where they lie.
   */
  stowTaskThings() {
    const s = this.taskState;
    if (!s?.kind) return;
    if (!this.task) {
      this.dropTaskThings();
      s.kind = null; s.pose = null; s.w = 0;
      if (this.posture?.task) this.posture = null;
      return;
    }
    for (const g of [...Object.values(s.tools), s.item, s.rope]) if (g) g.visible = false;
  }

  /** T-3553: whether the work is being done where they stand now (not walking, not indoors). */
  get atTask() {
    return !!this.task && this.state === 'working' && (!this.path || this.path.arrived) && !this.tow && !this.indoors
      && (!this.posture || this.posture.task);
  }

  /** T-3553: one frame of the work: its weight, its clock, its pose. Before the posture's own step. */
  stepTask(dt) {
    const s = this.taskState;
    if (!s || !s.kind) return;
    let T = TASKS[s.kind];
    // T-4317: other work waiting (setTask) takes over once this work is out of the body.
    if (this.task && s.kind !== this.task && s.w <= 0) { this.takeUpTask(this.task); T = TASKS[s.kind]; }
    // T-4317 (H32): and only once the feet are down. A figure that had just stopped bent to the pile
    // in the middle of its closing step, and the foot in the air went up with the stoop (30 cm).
    const on = this.atTask && s.kind === this.task && !(s.w <= 0 && this.gait?.stepping);
    dt = Math.max(0, dt);
    s.w = Math.min(1, Math.max(0, s.w + (on ? 1 : -1) * dt / taskEase(s.kind, this.dressed)));
    if (on) s.t += dt;
    if (T?.haul) { this.stepHaul(dt, on); s.followDt = (s.followDt ?? 0) + dt; }
    if (!this.task && s.w <= 0) {
      if (this.posture?.task) this.posture = null;
      if (s.posed) { this.actions?.hold?.(null); s.posed = false; }
      // The work is over: what is in the hands goes with them, and is put away indoors.
      const held = T && (Object.keys(T.tool ?? {}).length || s.haul?.load);
      if (this.indoors || !held || !this.inRange) { this.dropTaskThings(); s.kind = null; s.pose = null; }
      return;
    }
    if (this.indoors) return;
    const h = s.haul;
    const opts = T?.haul ? { u: h?.phase ? h.phase.t / h.phase.len : 0, low: h?.phase?.low ?? 0.6 } : {};
    // T-4390: the place worked at (`taskSite`: a counter's height, a window), and, where two are at one
    // thing (`pair`, a sale), both on the one beat (`taskBeat`, seconds, given by who stood them there).
    const site = this.taskSite ?? null;
    if (site) {
      opts.site = site;
      // T-4667: a game operator can invite a player on cue.
      if (s.kind === 'usher' && site.gesture) opts.u = site.gesture(s.t);
      if (s.kind === 'play' && site.turn) opts.u = site.turn();   // T-4742: their turn at the ring (human-days.js)
      if (T && !T.haul && site.pair && Number.isFinite(this.taskBeat)) opts.u = (this.taskBeat / T.cycle + taskOwn(site.pair).off) % 1;
    }
    const pose = T ? taskPose(s.kind, s.t, s.own, this.life?.dims ?? undefined, { ...opts, skirt: !!this.dressed }) : null;
    s.pose = pose;
    if (pose?.body && s.w > 0 && (!this.posture || this.posture.task)) {
      const w = s.w * s.w * (3 - 2 * s.w);
      this.posture = { kind: 'task', task: true, w: 1, to: 1, rate: Infinity, frame: { ...pose.body, w } };
    } else if (this.posture?.task && (!pose?.body || s.w <= 0)) this.posture = null;
    if (T?.handPose && !s.posed && on) { this.actions?.hold?.(T.handPose); s.posed = true; }
    else if (s.posed && !on) { this.actions?.hold?.(null); s.posed = false; }
  }

  /** T-3553: how much larger or smaller than it was made the figure is drawn (its own height). */
  get scaleK() {
    const b = this.body?.scene;
    if (!b) return 1;
    b.updateWorldMatrix(true, false);
    return SCALE_V.setFromMatrixColumn(b.matrixWorld, 0).length() || 1;
  }

  /** T-3553: a point of the figure's own frame at its spot ([left, up, ahead] metres) in the world; up from the ground there. */
  spotPoint(x, y, z, out = new THREE.Vector3()) {
    const h = (this.heading ?? 0) * (Math.PI / 180), fe = Math.sin(h), fn = Math.cos(h), re = Math.cos(h), rn = -Math.sin(h);
    const e0 = this.e + (this.spaceE ?? 0), n0 = this.n + (this.spaceN ?? 0);
    const e = e0 + fe * z - re * x, n = n0 + fn * z - rn * x;
    const g = this.standY != null && Math.hypot(e - e0, n - n0) < 0.35 ? this.standY : this.heightAt(e, n);
    return enuToWorld(e, n, (Number.isFinite(g) ? g : (this.standY ?? this.heightAt(e0, n0))) + y, out);
  }

  /**
   * T-3553: a haul (human-tasks.js `haul`). At each place the walk stops, once: a load in the hands
   * is set down on the pile there (one is begun if there is none); empty hands take one up off the
   * pile there; and at the first place of all a pile is found waiting (what was delivered, the
   * woodpile). A pail is set down and taken up again, full. One stoop of the cycle's length does it,
   * the thing changing hands at HAUL_CONTACT.
   */
  stepHaul(dt, on) {
    const s = this.taskState, T = TASKS[s.kind], kind = T.haul;
    const h = s.haul ??= { load: kind === 'pail', phase: null, here: false };
    // Called away mid-stoop: the thing stays where it was at that moment, in the hands or on the pile.
    // T-4317 (H32): and the body comes up out of the stoop from as low as it was, as the work's weight
    // eases off (haulDepthNow), not stood straight up in a frame (the stoop was dropped, so the pose
    // read the stoop's start: the pelvis rose 13 to 19 cm at once).
    if (h.phase && !on && this.state === 'walking' && !h.phase.cut) {
      const ph = h.phase, u = ph.t / ph.len;
      ph.cut = true; h.here = false;
      // The empty hands as far on the thing as they were, and as far down (haulPlace).
      ph.w0 = ph.mode === 'take' && !ph.swapped ? Math.min(1, u / 0.3) : 1; ph.d0 = haulDepth(u);
      if (!ph.swapped) {
        ph.swapped = true;
        // The same depth on the way up (haulDepth: smooth down over [0, 0.42], up over [0.56, 0.95]).
        ph.t = ph.len * (u < 0.42 ? 0.56 + 0.39 * (1 - u / 0.42) : 0.56);
      }
    }
    if (h.phase?.cut && s.w <= 0) h.phase = null;
    if (h.phase) {
      h.phase.t += dt;
      const u = h.phase.t / h.phase.len;
      if (!h.phase.swapped && u >= HAUL_CONTACT) {
        h.phase.swapped = true;
        const p = h.phase.pile;
        if (h.phase.mode === 'take') { p.pile.set(p.pile.count - 1); h.load = true; }
        else if (h.phase.mode === 'put') { p.pile.set(p.pile.count + 1); h.load = false; }
      }
      if (u >= 1) h.phase = null;
      return;
    }
    if (!on || !this.task) { if (this.state === 'walking') h.here = false; return; }
    if (h.here) return;
    h.here = true;
    const len = T.cycle * (0.8 + 0.12 * s.own.tempo);
    if (kind === 'pail') { h.phase = { mode: 'dip', t: 0, len, low: 0 }; return; }
    const spec = HAUL[kind];
    const ahead = this.spotPoint(0, 0, this.pileAhead(spec), HAUL_V);
    let p = (s.piles ?? []).find((q) => Math.hypot(q.e - ahead.x, q.n + ahead.z) < 1.3) ?? null;
    const begin = (n) => {
      const pile = createPile(kind, { light: this.tier === 'light' });
      if (!pile) return null;
      const q = { pile: pile.set(n), e: ahead.x, n: -ahead.z, heading: (this.heading ?? 0) + 180 };
      (s.piles ??= []).push(q);
      this.root.parent?.add(pile.group);
      enuToWorld(q.e, q.n, this.heightAt(q.e, q.n), pile.group.position);
      pile.group.rotation.set(0, headingToYaw(q.heading % 360), 0);
      return q;
    };
    // How high the thing sits on its pile: how far down the body has to go for it.
    const low = (q, i) => Math.max(0, q.pile.slot(i)[1] - spec.size[1] / 2);
    if (h.load) {
      p ??= begin(0);
      if (p) h.phase = { mode: 'put', t: 0, len, pile: p, slot: p.pile.count, low: low(p, p.pile.count) };
    } else if (p && p.pile.count > 0) {
      h.phase = { mode: 'take', t: 0, len, pile: p, slot: p.pile.count - 1, low: low(p, p.pile.count - 1) };
    } else if (!s.piles?.length) {
      const [lo, hi] = spec.fresh;
      p = begin(lo + Math.floor(seeded(`pile:${this.personId ?? this.id}`) * (hi - lo + 1)));
      if (p) h.phase = { mode: 'take', t: 0, len, pile: p, slot: p.pile.count - 1, low: low(p, p.pile.count - 1) };
    }
  }

  /** T-4317: how far down a haul's stoop the body is: a stoop called away comes up as the work eases off. */
  haulDepthNow(ph) {
    const d = haulDepth(ph.t / ph.len);
    if (!ph.cut) return d;
    const w = Math.max(0, Math.min(1, this.taskState?.w ?? 0));
    return d * w * w * (3 - 2 * w);
  }

  /**
   * T-3553: where a hauled thing is this frame (world `pos`, `yaw`), and how far the hands are on
   * it (`w`): between the hands before the body, or on its way to or from its place on a pile.
   */
  haulPlace() {
    const s = this.taskState, T = s?.kind ? TASKS[s.kind] : null, h = s?.haul;
    if (!T?.haul || !h || T.haul === 'pail') return null;
    const spec = HAUL[T.haul];
    const k = this.scaleK ?? 1;
    const hip = (this.life?.dims?.hipY ?? 0.94) * k;
    const hp = s.haulPush;
    const hold = this.spotPoint(spec.hold[0] + (hp?.m > 0 ? hp.x * hp.m : 0), 0, spec.hold[2] * k + (hp?.m > 0 ? hp.z * hp.m : 0), new THREE.Vector3());
    // Up from the ground the carrier stands on, not the ground under the thing: on a hull's deck
    // (fleet-helm.js stands a hand at `standY`) the ground a stride ahead is her berth's water.
    hold.y = this.spotPoint(0, 0, 0, HAUL_G).y + hip + spec.hold[1] * k;
    const yawHold = headingToYaw((this.heading ?? 0) % 360);
    const ph = h.phase, u = ph ? ph.t / ph.len : 0, depth = ph ? this.haulDepthNow(ph) : 0;
    // Kevin, 2026-12-07: "they jump up and down and the box stays perfectly level ... when people are
    // walking and carrying the box, it does not move with them, it moves in a perfect line and the
    // person moves around it". The hold was a point on a level line ahead of the feet, and the hands
    // were put on it wherever the body went. Now it rides the chest: its rise and fall, its sway and
    // its give fore and aft as the steps go (haulFollow), so the arms keep their shape and the thing
    // goes with them. Let go of as the body goes down to a pile, where the pile has it.
    const ride = this.haulFollow();
    if (ride) hold.addScaledVector(ride, 1 - depth);
    const tilt = s.followTurn ? HAUL_QT.identity().slerp(s.followTurn, 1 - depth).clone() : null;
    if (!ph) return h.load ? { pos: hold, yaw: yawHold, w: 1, tilt } : null;
    const g = ph.pile.pile.group;
    g.updateWorldMatrix(true, false);
    const slot = new THREE.Vector3(...ph.pile.pile.slot(ph.slot)).applyMatrix4(g.matrixWorld);
    const yawSlot = headingToYaw((ph.pile.heading + 180) % 360) + (T.haul === 'armful' && ph.slot % 2 ? Math.PI / 2 : 0);
    const pos = hold.clone().lerp(slot, depth);
    const dy = ((yawSlot - yawHold + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const before = u < HAUL_CONTACT;
    if (ph.cut) {
      // T-4317: called away. What is in the hands stays there; empty hands come up off the pile with the body.
      return { pos, yaw: yawHold + dy * depth, w: h.load ? 1 : ph.w0 * Math.min(1, depth / Math.max(ph.d0, 1e-3)), held: !!h.load, tilt };
    }
    // The hands: reaching down for it, or let go of it, as the body goes down and comes up.
    const w = ph.mode === 'take' ? (before ? Math.min(1, u / 0.3) : 1) : (before ? 1 : 1 - Math.min(1, (u - HAUL_CONTACT) / 0.35));
    return { pos, yaw: yawHold + dy * depth, w, held: ph.mode === 'take' ? !before : before, tilt };
  }

  /**
   * T-3553: how the chest has moved this frame from where it rides on average (world metres), or
   * null before there is a body: the bob, sway and fore-and-aft give of the steps, and the stoop's
   * own start, but not the body's settled place (which the hold already is). Kept in the figure's
   * own frame (left, up, ahead), so a turn does not read as a sway. The average follows the chest
   * over HAUL_FOLLOW_S, advanced once a frame by the time stepTask gave it.
   */
  haulFollow() {
    const s = this.taskState, b = this.body?.scene;
    if (!s || !b) return null;
    const chest = (this.chestBone?.scene === b ? this.chestBone : (this.chestBone = { scene: b, bone: b.getObjectByName('spine_03') ?? b.getObjectByName('pelvis') })).bone;
    if (!chest) return null;
    chest.getWorldPosition(HAUL_C);
    this.root.getWorldPosition(HAUL_R);
    // The chest's turn and lean in the body's frame, and how far it is from its average: the
    // thing in the hands turns and rolls with the shoulders (HAUL_TURN_K of it).
    this.root.getWorldQuaternion(HAUL_QR);
    chest.getWorldQuaternion(HAUL_QC);
    HAUL_QC.premultiply(HAUL_QR.clone().invert());
    HAUL_C.sub(HAUL_R);
    const h = (this.heading ?? 0) * (Math.PI / 180), fe = Math.sin(h), fn = Math.cos(h);
    // World x is east, world z is south: ahead (fe, -fn), left (-fn, -fe).
    const ahead = HAUL_C.x * fe - HAUL_C.z * fn, left = -HAUL_C.x * fn - HAUL_C.z * fe, up = HAUL_C.y;
    const f = s.follow;
    if (!f || !Number.isFinite(f.up)) {
      s.follow = { left, up, ahead, q: HAUL_QC.clone() }; s.followDt = 0;
      s.followTurn = new THREE.Quaternion();
      return HAUL_RIDE.set(0, 0, 0);
    }
    const dt = s.followDt ?? 0;
    if (dt > 0) {
      const a = 1 - Math.exp(-Math.min(dt, 0.5) / HAUL_FOLLOW_S);
      f.left += (left - f.left) * a; f.up += (up - f.up) * a; f.ahead += (ahead - f.ahead) * a;
      f.q.slerp(HAUL_QC, a);
      s.followDt = 0;
    }
    // The turn from the average, in the body's frame, then carried into the world's: a part of it,
    // and never more than HAUL_TURN_MAX (a stoop's bend is not a box tipped over).
    const turn = HAUL_QD.copy(f.q).invert().multiply(HAUL_QC);
    // (about the chest's own axes; read back in the root's frame by conjugating with the average)
    turn.premultiply(f.q).multiply(HAUL_QD2.copy(f.q).invert());
    const ang = 2 * Math.acos(Math.min(1, Math.abs(turn.w)));
    const k = ang > 1e-5 ? Math.min(HAUL_TURN_K * ang, HAUL_TURN_MAX) / ang : 0;
    s.followTurn.identity().slerp(turn, k).premultiply(HAUL_QR).multiply(HAUL_QD.copy(HAUL_QR).invert());
    const dl = clampAbs(left - f.left, HAUL_RIDE_MAX), du = clampAbs(up - f.up, HAUL_RIDE_MAX), da = clampAbs(ahead - f.ahead, HAUL_RIDE_MAX);
    return HAUL_RIDE.set(da * fe - dl * fn, du, -da * fn - dl * fe);
  }

  /**
   * T-3830: both hands on a thing a jaunt stage gives a figure to hold (a fireman's branch pipe,
   * a line of hose): `handsOn` is { r, l: [x, y, z], axis: [x, y, z] } in the figure's frame
   * (+x its left, y up from its ground, +z ahead), or null. The fists close round the axis, the
   * right palm turned in from the right, the left from the left (human-actions.js `task.world`).
   */
  heldHands() {
    const h = this.handsOn;
    if (!h || this.indoors || !Array.isArray(h.r) || !Array.isArray(h.l)) return null;
    const o = this.spotPoint(0, 0, 0, new THREE.Vector3());
    const ax = this.spotPoint(...(h.axis ?? [0, 0, 1]), new THREE.Vector3()).sub(o).normalize();
    const left = this.spotPoint(1, 0, 0, new THREE.Vector3()).sub(o).setY(0).normalize();
    // T-4390: a grip of its own for each hand (`grips` { r, l: { axis (the way its thumb lies), palm } }):
    // the fists closed round it as round any handle (a coach's steering wheel, fair-riders-1933.js).
    if (h.grips) {
      const dir = (v) => this.spotPoint(v[0], 0, v[2], new THREE.Vector3()).setY(o.y + v[1]).sub(o).normalize();
      const fist = (side) => ({ pos: this.spotPoint(h[side][0], 0, h[side][2], new THREE.Vector3()).setY(o.y + h[side][1]), axis: dir(h.grips[side].axis), palm: dir(h.grips[side].palm), bail: true });
      return { w: 0, worldW: 1, world: { r: fist('r'), l: fist('l') } };
    }
    return { w: 0, worldW: 1, world: {
      r: { pos: this.spotPoint(...h.r, new THREE.Vector3()), axis: ax.clone(), palm: left.clone() },
      l: { pos: this.spotPoint(...h.l, new THREE.Vector3()), axis: ax.clone(), palm: left.clone().negate() } } };
  }

  /** T-3553: the hands the work asks of human-actions.js this frame (null: none). */
  taskHands() {
    const s = this.taskState;
    if (!s?.kind || this.indoors) return this.heldHands();
    const T = TASKS[s.kind];
    const out = { w: 0 };
    // T-4307 (H21): the work let go (task null), the hands come off it as the body does (s.w eases
    // out): read at 0 at once, both fists jumped to the carry or the hanging hand in one frame (a
    // finger joint 60 to 90 degrees a frame, tools/test_tool_grip.mjs).
    const at = s.pose ? s.w : 0;
    const keys = at > 0 ? s.pose?.hands : null;
    // T-4307: each hand's handle as drawn, so its fist closes on it (human-actions.js `girth`).
    const kit = (this.dressed && T.skirt?.tool) || T.tool || {};
    const girth = { r: TOOL_GIRTH[kit.r] ?? null, l: TOOL_GIRTH[kit.l] ?? null };
    if (kit.r === 'basket') girth.r *= basketFit(this);
    if (keys?.line) {
      // Taken up from the carry: the head brought from beside the foot to where the work puts it and
      // the upper hand from the carry to its place, both hands on the handle all the while.
      const e = at * at * (3 - 2 * at), fromSet = this.dressed ? LINE_FROM_SKIRT : LINE_FROM, from = fromSet[keys.line.top] ?? fromSet.l;
      let [x, y, z] = keys.line.head.map((v, i) => from.head[i] + (v - from.head[i]) * e);
      // Out along the ground as far as it has to be for the handle to clear the skirt (placeTaskThings).
      const lp = s.linePush;
      if (lp?.m > 0) { x += lp.x * lp.m * e; z += lp.z * lp.m * e; }
      const tool = T.tool?.r ?? T.tool?.l;
      const tp = s.topPush, tk = tp?.m > 0 ? tp.m * e : 0;
      out.line = { ...keys.line, at: keys.line.at.map((v, i) => from.at[i] + (v - from.at[i]) * e + (i === 0 ? tp?.x ?? 0 : i === 2 ? tp?.z ?? 0 : 0) * tk), tool, spec: LONG_TOOLS[tool], girth: TOOL_GIRTH[tool] ?? null, frame: lineFrame,
        headAt: this.spotPoint(x, y, z, s.headAt ??= new THREE.Vector3()),
        // T-4317 (H32): and how the handle will lie at the work, taken up in full (placeTaskThings).
        lie: { head: [keys.line.head[0] + (lp?.m > 0 ? lp.x * lp.m : 0), keys.line.head[1], keys.line.head[2] + (lp?.m > 0 ? lp.z * lp.m : 0)],
          at: [keys.line.at[0] + (tp?.m > 0 ? tp.x * tp.m : 0), keys.line.at[1], keys.line.at[2] + (tp?.m > 0 ? tp.z * tp.m : 0)] } };
      // T-4317 (H32): the hands go to the work with the tool, as it is brought there (placeTaskThings).
      out.w = Math.min(1, at / LINE_SWING);
      // (And keep the holds they have on the way: human-actions.js `pin`.)
      out.line.pin = out.w < 1;
    } else if (keys && (keys.r || keys.l)) Object.assign(out, keys, { w: at * (keys.weight ?? 1), girth });
    // T-4390: hands put on a thing in the world (a cloth on a counter, a ticket held over it): each its
    // place from the spot worked at, in real metres whatever the figure's own height.
    else if (keys?.place) {
      const o = this.spotPoint(0, 0, 0, new THREE.Vector3());
      const dir = (v) => this.spotPoint(v[0], 0, v[2], new THREE.Vector3()).setY(o.y + v[1]).sub(o).normalize();
      out.world = {}; out.worldW = at * (keys.weight ?? 1);
      for (const side of ['r', 'l']) {
        const k = keys.place[side];
        if (k) out.world[side] = { pos: this.spotPoint(k.at[0], 0, k.at[2], new THREE.Vector3()).setY(o.y + k.at[1]), axis: dir(k.axis), palm: dir(k.palm), pole: dir(k.pole), open: !!k.open };
      }
    }
    // The hold a tool is carried in, where the work is not being done.
    let carry = walkHands(s.kind, { skirt: !!this.dressed });
    // A plumb pail or basket held clear of the skirt (placeTaskThings).
    const pp = T.haul === 'pail' ? s.pailPush : s.kind === 'basket' ? s.basketPush : null;
    if (carry?.r && pp?.m > 0) {
      // The arm swung out from the shoulder like a pendulum, its length kept: the fist rises as it goes out.
      const clear = key => {
        const [ax, ay, az] = key.at, x = ax + pp.x * pp.m, z = az + pp.z * pp.m;
        const y = -Math.sqrt(Math.max(0.04, ax * ax + ay * ay + az * az - x * x - z * z));
        return { ...key, at: [x, y, z] };
      };
      carry = { ...carry, r: clear(carry.r) };
      if (s.kind === 'basket' && out.r) out.r = clear(out.r);
    }
    if (carry && !T.haul) { out.hold = { ...carry, girth }; out.holdW = 1 - (keys?.line ? out.w : at); }
    // T-4317 (H32): the hand that carries a long tool much as it lies at the work (upright at a
    // man's side, thumb to its end; its lies not opposite, as off a shoulder they are) keeps its
    // thumb that way on it at the work (human-actions.js `thumb`).
    if (out.line && out.hold) for (const side of ['r', 'l']) {
      const key = out.hold[side], lie = out.line.lie;
      if (!key?.axis || !LONG_TOOLS[kit[side]] || !this.body) continue;
      const top = this.holdPoint(lie.at, out.line.top);
      if (!top) continue;
      const along = TASK_P.copy(top).sub(this.spotPoint(lie.head[0], lie.head[1], lie.head[2], CLOTH_V)).normalize();
      const carried = TASK_A.set(...key.axis).applyQuaternion(this.body.scene.getWorldQuaternion(TASK_Q)).normalize();
      if (carried.dot(along) > -0.25) out.line.thumb = side;
    }
    // (The carry's hold kept too while the tool is on its way: human-actions.js `pin`.)
    if (out.line?.pin && out.hold && out.w > 0) out.hold = { ...out.hold, pin: true };
    // T-4317 (H32): a long tool brought across the body upright (carried at a man's side, worked
    // before him; placeTaskThings `swingRound`): the fist that carries it goes round out from the
    // body on the way, the tool with it. (Straight across, its handle hung 29 cm inside a frock
    // coat's skirts below the fist and went through his head above it.)
    if (out.line && out.hold && out.w > 0 && out.w < 1) for (const side of ['r', 'l']) {
      const by = (s.swingRound?.[side] ?? 0) * SWING_ROUND.m * Math.sin(Math.PI * out.w) ** 2, key = out.hold[side];
      if (!(by > 0) || !key?.at) continue;
      const dx = (side === 'r' ? -1 : 1) * SWING_ROUND.side * by, dz = SWING_ROUND.ahead * by;
      out.hold = { ...out.hold, [side]: { ...key, at: [key.at[0] + dx, key.at[1], key.at[2] + dz] } };
      // (The work's hold on it too, as that hand comes to it.)
      (out.line.round ??= {})[side] = [dx, 0, dz];
    }
    if (T.haul === 'pail') {
      out.hold = carry; out.holdW = 1;
      const ph = s.haul?.phase;
      if (ph) {
        const depth = this.haulDepthNow(ph);
        // Held out from the skirt, the pail comes back up to where the hold puts the fist (the push may
        // have grown since it was last in the hand), not to where the fist was.
        const hang = (pp?.m > 0 && carry?.r && this.holdPoint(carry.r.at)) || s.pailHang || this.spotPoint(-0.24, 0.62, 0.06);
        const down = this.spotPoint(-0.26 + (pp?.m > 0 ? pp.x * pp.m : 0), 0.44, 0.42 + (pp?.m > 0 ? pp.z * pp.m : 0));
        const pos = hang.clone().lerp(down, depth);
        const left = this.spotPoint(1, 0, 0).sub(this.spotPoint(0, 0, 0)).setY(0).normalize();
        const fwd = new THREE.Vector3(0, 1, 0).cross(left).negate().normalize();
        // The fist round the bail (which runs fore and aft), the palm in toward the body.
        out.world = { r: { pos, axis: fwd, palm: left, bail: true } };
        out.worldW = Math.min(1, depth * 3);
        s.pailAt = pos;
        // T-3553: set down only at the bottom of the stoop; on the way down and up it is in the fist
        // (the arm could not follow its path up, and the pail rose 10 to 16 cm out of the hand).
        s.pailDown = depth > PAIL_DOWN;
      } else { s.pailAt = null; s.pailDown = false; }
    }
    // A hand pushed out from the skirt (keepToolOut: what it holds is too near the cloth for turning to clear).
    for (const side of ['r', 'l']) {
      const st = s.tilt?.[side], hpush = st?.push;
      // T-4307 (H21): and the tool turned about the fist to clear it (keepToolOut `a`) turned in the fist
      // too: the hand holds the handle turned, not the tool turned out of the hand after the hand was
      // placed (an axe at a frock coat's side stood 14 to 26 deg off the fist, the second hand 25 to
      // 55 mm off its handle; tools/test_tool_grip.mjs).
      // The hands follow the turn at most TILT_HELD_RATE (a push rises at once, keepToolOut): taken at
      // once, a hoe walked off with swung the arm 8 deg in one 120 Hz frame (qa_people_motion_cpu); the
      // tool turns the rest about the fist until they have caught up.
      if (st) {
        const step = st.heldAt === undefined ? 0 : Math.min(0.05, Math.max(0, this.clock - st.heldAt)) * TILT_HELD_RATE;
        st.heldAt = this.clock;
        st.ha = (st.ha ?? 0) + Math.max(-step, Math.min(step, (st.a ?? 0) - (st.ha ?? 0)));
      }
      if (st?.ha > 1e-4 && this.body) {
        const q = this.body.scene.getWorldQuaternion(TASK_Q).invert();
        const ax = TASK_A.copy(st.axis).applyQuaternion(q).normalize();
        const turn = (v) => TASK_P.fromArray(v).applyAxisAngle(ax, st.ha).toArray();
        const tilt = (key) => (key?.axis && key.palm ? { ...key, axis: turn(key.axis), palm: turn(key.palm) } : key);
        if (out.hold?.[side]) out.hold = { ...out.hold, [side]: tilt(out.hold[side]) };
        if (out[side]?.axis) out[side] = tilt(out[side]);
        st.held = true;
      } else if (st) st.held = false;
      if (!(hpush?.m > 0)) continue;
      const shift = (key) => (key?.at ? { ...key, at: [key.at[0] + hpush.x * hpush.m, key.at[1], key.at[2] + hpush.z * hpush.m] } : key);
      if (out.hold?.[side]) out.hold = { ...out.hold, [side]: shift(out.hold[side]) };
      if (out[side]?.at) out[side] = shift(out[side]);
    }
    const hp = this.haulPlace();
    s.haulAt = hp;
    if (hp && hp.w > 0) {
      const spec = HAUL[T.haul];
      const k = this.scaleK ?? 1;
      const left = new THREE.Vector3(Math.cos(hp.yaw), 0, -Math.sin(hp.yaw));   // the item's own +X (yaw about Y)
      const fwd = this.spotPoint(0, 0, 1).sub(this.spotPoint(0, 0, 0)).setY(0).normalize();
      const bodyLeft = new THREE.Vector3(0, 1, 0).cross(fwd).normalize();
      // The palms on its two sides, whichever way round it lies, the thumbs up and the fingers ahead.
      const across = Math.abs(left.dot(bodyLeft)) > 0.7 ? left.multiplyScalar(Math.sign(left.dot(bodyLeft)) || 1) : bodyLeft;
      const half = spec.grip[0] * k, up = spec.grip[1] * k;
      // Turned and leant with the thing as it rides the shoulders (haulPlace `tilt`).
      const tq = hp.tilt ?? null, rot = (v) => (tq ? v.applyQuaternion(tq) : v);
      const side = (sgn) => hp.pos.clone().add(rot(across.clone().multiplyScalar(sgn * half).add(new THREE.Vector3(0, up, 0))));
      const upA = rot(new THREE.Vector3(0, 1, 0)), palmR = rot(across.clone());
      out.world = {
        r: { pos: side(-1), axis: upA.clone(), palm: palmR.clone(), pole: bodyLeft.clone().multiplyScalar(-0.9).add(new THREE.Vector3(0, -0.5, 0)) },
        l: { pos: side(1), axis: upA.clone(), palm: palmR.clone().negate(), pole: bodyLeft.clone().multiplyScalar(0.9).add(new THREE.Vector3(0, -0.5, 0)) },
      };
      out.worldW = hp.w;
    }
    return out;
  }

  /**
   * T-3553: a held tool lies along the axis the work asks of it (human-tasks.js, the figure's
   * frame), from the fist where the hand got to: a wrist cannot always turn as far as a long
   * handle's line asks, and the handle, not the hand, is what reads.
   */
  taskGrip(f, side, hands = this.taskHands()) {
    const key = hands ? ((hands.holdW ?? 0) > (hands.w ?? 0) ? hands.hold?.[side] : hands[side]) : null;
    if (!key?.axis || !this.body) return f;
    const q = this.body.scene.getWorldQuaternion(TASK_Q);
    // T-4307 (H21): along the handle as the fist holds it (gripFrame `a`, read off the posed hand), not as
    // keyed: where the wrist could not turn all the way (a swing's top), the tool laid as keyed left the
    // fist 10 to 14 deg off its handle and the second hand, put on the fist's own line, 25 mm beside it.
    // Its face (the blade, the bowl) still turned as keyed about that line.
    const a = f.a ? TASK_A.copy(f.a).normalize() : TASK_A.set(...key.axis).applyQuaternion(q).normalize();
    const p = TASK_P.set(...key.palm).applyQuaternion(q);
    p.addScaledVector(a, -p.dot(a));
    if (p.lengthSq() < 1e-6) return f;
    p.normalize();
    const fz = side === 'r' ? TASK_F.copy(p).cross(a) : TASK_F.copy(a).cross(p);
    return { pos: f.pos, a: a.clone(), p: p.clone(), f: fz.clone().normalize(), scale: f.scale };
  }

  /** T-3553: where a right-hand hold's fist (`at`, metres from the right shoulder in the figure's frame) is in the world. */
  holdPoint(at, side = 'r') {
    const b = this.body?.scene;
    if (!b) return null;
    const key = side === 'l' ? 'upperArmL' : 'upperArmR';
    const sh = (this[key]?.scene === b ? this[key] : (this[key] = { scene: b, bone: b.getObjectByName(`upperarm_${side === 'l' ? 'l' : 'r'}`) })).bone;
    if (!sh) return null;
    sh.updateWorldMatrix(true, false);
    const k = this.scaleK ?? 1, o = this.spotPoint(0, 0, 0, CLOTH_V);
    const p = this.spotPoint(at[0] * k, 0, at[2] * k, new THREE.Vector3()).sub(o).setY(at[1] * k);
    return p.add(CLOTH_AX.setFromMatrixPosition(sh.matrixWorld));
  }

  /**
   * T-3553 (the owner, 2026-11-30: "in 1904 i saw people holding brooms and they penetrated
   * through their dresses"): each point of the placed thing `g` (task-props.js toolSamples of
   * `kind`) the hanging cloth is round, to `fn(p, d, out)`: its world place, how far it is inside
   * the cloth less SKIRT_CLEAR_M (above 0: too near or in), and the way out, level. False where the
   * figure has no bell (trousers, seated) or the thing has no points.
   */
  clothDepths(g, kind, fn) {
    const sk = this.skirt;
    if (!sk?.bound || typeof sk.depth !== 'function' || !g) return false;
    const pts = toolSamples(kind);
    if (!pts?.length) return false;
    g.updateWorldMatrix(true, false);
    const clear = SKIRT_CLEAR_M * (this.scaleK ?? 1);
    let any = false;
    for (let i = 0; i < pts.length; i += 3) {
      CLOTH_P.set(pts[i], pts[i + 1], pts[i + 2]).applyMatrix4(g.matrixWorld);
      const d = sk.depth(CLOTH_P, CLOTH_OUT);
      if (d === null) continue;
      any = true;
      fn(CLOTH_P, d + clear, CLOTH_OUT);
    }
    return any;
  }

  /** T-3553: a level world direction in the figure's own frame at its spot ([left, ahead]). */
  figureDir(w) {
    const h = (this.heading ?? 0) * (Math.PI / 180), e = w.x, n = -w.z;
    const x = -Math.cos(h) * e + Math.sin(h) * n, z = Math.sin(h) * e + Math.cos(h) * n, m = Math.hypot(x, z) || 1;
    return [x / m, z / m];
  }

  /** T-3553: turn the placed `g` about the world point `pivot` by `angle` about the world `axis`. */
  turnAbout(g, pivot, axis, angle) {
    if (!(Math.abs(angle) > 1e-6) || !g.parent) return;
    g.updateWorldMatrix(true, false);
    CLOTH_M.copy(g.matrixWorld);
    CLOTH_M.elements[12] -= pivot.x; CLOTH_M.elements[13] -= pivot.y; CLOTH_M.elements[14] -= pivot.z;
    CLOTH_M.premultiply(CLOTH_M2.makeRotationFromQuaternion(CLOTH_Q.setFromAxisAngle(axis, angle)));
    CLOTH_M.elements[12] += pivot.x; CLOTH_M.elements[13] += pivot.y; CLOTH_M.elements[14] += pivot.z;
    g.parent.updateWorldMatrix(true, false);
    CLOTH_M.premultiply(CLOTH_M2.copy(g.parent.matrixWorld).invert());
    CLOTH_M.decompose(g.position, g.quaternion, g.scale);
    g.updateMatrixWorld(true);
  }

  /** T-4317 (H32): a tool leaned out before the figure about the fist at `pivot`, by `lean` (SWING_LEAN). */
  /**
   * T-4317 (H32): a carried long tool's turn about its own handle, steadied. Its head lies level
   * (lineFrame), and held all but upright any way round is level: as the handle went a few degrees
   * about the upright (turned out of a coat, taken up, put by) its head went 30 to 80 degrees round
   * in a frame. It follows the level lie no faster than CARRY_ROLL a second for a handle lying
   * level, and by so much less as the handle stands up (not at all upright); kept in the figure's
   * own frame, so it goes round with the figure.
   */
  steadyRoll(s, side, fr, dt) {
    if (!this.body?.scene) return;
    const keep = (s.carryX ??= {}), had = keep[side], q = this.body.scene.getWorldQuaternion(CLOTH_Q);
    if (had) {
      const x = SWING_E.copy(had).applyQuaternion(q);
      x.addScaledVector(fr.y, -x.dot(fr.y));
      if (x.lengthSq() > 1e-6) {
        x.normalize();
        const off = Math.atan2(SWING_F.crossVectors(x, fr.x).dot(fr.y), x.dot(fr.x));
        const most = CARRY_ROLL * Math.sqrt(Math.max(0, 1 - fr.y.y * fr.y.y)) * Math.max(0, dt);
        x.applyAxisAngle(fr.y, Math.abs(off) <= most ? off : Math.sign(off) * most);
        fr.x.copy(x); fr.z.crossVectors(fr.x, fr.y).normalize();
      }
    }
    (keep[side] ??= new THREE.Vector3()).copy(fr.x).applyQuaternion(q.invert());
  }

  leanWay(side, out) {
    const o = this.spotPoint(0, 0, 0, CLOTH_V);
    return out.copy(this.spotPoint(side === 'l' ? SWING_LEAN.side : -SWING_LEAN.side, 0, SWING_LEAN.ahead, CLOTH_AX)).sub(o).setY(0).normalize();
  }

  leanTool(g, pivot, lean, side) {
    if (!(lean > 1e-4)) return;
    g.updateWorldMatrix(true, false);
    const up = TASK_V.set(0, 1, 0).applyQuaternion(g.getWorldQuaternion(TASK_Q2));
    const ahead = this.leanWay(side, TASK_V3);
    const to = TASK_D1.copy(up).addScaledVector(ahead, lean).normalize(), axis = TASK_V3.crossVectors(up, to);
    if (axis.lengthSq() > 1e-10) this.turnAbout(g, pivot, axis.normalize(), up.angleTo(to));
  }

  /**
   * T-4317 (H32): how much of a handle may stand past the fist at `from` along `dir` (`rear` metres
   * of it) before it is in the figure: in the trunk (about the line of the back, pelvis to chest to
   * head) or under the hanging skirt. At least a fist's half-breadth.
   */
  clearBehind(from, dir, rear, k = 1) {
    const b = this.body?.scene;
    if (!b) return rear;
    const t = this.trunkLine?.scene === b ? this.trunkLine : (this.trunkLine = { scene: b, bones: ['pelvis', 'spine_03', 'head'].map((n) => b.getObjectByName(n)), at: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] });
    if (t.bones.some((o) => !o)) return rear;
    t.bones.forEach((o, i) => t.at[i].setFromMatrixPosition(o.matrixWorld));
    t.at[2].y += 0.08 * k;   // the head's middle, not its joint
    const sk = this.skirt?.bound && this.skirt.mode === 'bell' && typeof this.skirt.depth === 'function' ? this.skirt : null;
    const R = 0.125 * k, least = 0.05 * k, stepM = 0.03 * k;
    for (let m = least + stepM; m <= rear + 1e-6; m += stepM) {
      const p = CLOTH_P2.copy(from).addScaledVector(dir, m);
      let near = Infinity;
      for (let i = 0; i < 2; i++) {
        const a = t.at[i], ab = CLOTH_BEST.copy(t.at[i + 1]).sub(a), u = Math.min(1, Math.max(0, CLOTH_DIR.copy(p).sub(a).dot(ab) / (ab.lengthSq() || 1)));
        near = Math.min(near, CLOTH_DIR.copy(a).addScaledVector(ab, u).distanceTo(p));
      }
      const q = sk ? sk.depth(p, CLOTH_OUT) : null;
      // (The head with its hat: a broader round than the back's line.)
      if (near < R || p.distanceTo(t.at[2]) < HEAD_CLEAR_M * k || (q !== null && q + SKIRT_CLEAR_M * k > 0)) return Math.max(least, m - stepM);
    }
    return rear;
  }

  /**
   * T-3553: a thing in one fist (a carried broom, a brush, a pestle) turned about the fist, its far
   * end out, as far as it has to be to clear the skirt: what the hand does with a stick it walks
   * with beside a skirt. The turn is kept (`taskState.tilt`) and let go as it is no longer needed.
   * `rate`: the most it may grow, radians a second (0: only let go).
   */
  keepToolOut(side, g, kind, pivot, dt, rate = Infinity) {
    const s = this.taskState;
    const st = ((s.tilt ??= {})[side] ??= { a: 0, axis: new THREE.Vector3(1, 0, 0), push: { m: 0, x: 0, z: 0 } });
    if (!this.skirt?.bound) { st.a = 0; st.push.m = 0; return; }
    if (this.skirt.mode !== 'bell' || !(rate > 0)) {
      // Sat or knelt, the skirt on the legs and the hands at the work: what the walk needed is let go.
      const let_ = SKIRT_LET_GO * Math.max(0, dt);
      const held = st.held ? st.ha : 0;
      st.a = Math.max(0, st.a - let_ * 2); st.push.m = Math.max(0, st.push.m - let_);
      if (st.a - held > 0) this.turnAbout(g, pivot, st.axis, st.a - held);
      return;
    }
    // (The hands already hold it turned as far as they have followed (taskHands, `held`, `ha`): laid along
    // the fist, it is; the rest of the turn is about the fist.)
    const held = st.held ? st.ha : 0;
    if (st.a - held > 0) this.turnAbout(g, pivot, st.axis, st.a - held);
    let need = -Infinity, near = -Infinity;
    const any = this.clothDepths(g, kind, (p, d, out) => {
      const lever = CLOTH_V.copy(p).sub(pivot).length();
      // By the fist (a brush, a ladle's handle, the hand itself): turning hardly moves it, so the
      // hand goes out instead (taskHands).
      if (lever < 0.22) { if (d > near) { near = d; CLOTH_P2.copy(out); } }
      if (lever < 0.08) return;
      const n = d / lever;
      if (n > need) { need = n; CLOTH_BEST.copy(CLOTH_V); CLOTH_DIR.copy(out); }
    });
    if (!any) { need = -Infinity; near = -Infinity; }
    if (near > 0) { const [x, z] = this.figureDir(CLOTH_P2); st.push.x = x; st.push.z = z; }
    st.push.m = easePush(st.push.m, near, dt, SKIRT_MAX.hand);
    if (need > 0) {
      CLOTH_AX.crossVectors(CLOTH_BEST, CLOTH_DIR);
      if (CLOTH_AX.lengthSq() > 1e-8) { CLOTH_AX.normalize(); st.axis.lerp(CLOTH_AX, st.a > 0 ? 0.25 : 1).normalize(); }
    }
    // Contact is never late: what it needs now, it gets this frame (but for a tool on its way
    // between the work and the carry, T-4317: `rate`, radians a second).
    // (No rate given, none taken: an endless rate over a frame of no length is no number at all, and
    // a turn that was no number was never taken again, the tool left in the cloth.)
    const next = Math.min(easePush(st.a, need, dt, SKIRT_MAX.turn), Number.isFinite(rate) ? st.a + rate * Math.max(0, dt) : Infinity);
    if (next > st.a) this.turnAbout(g, pivot, st.axis, next - st.a);
    st.a = next;
  }

  /**
   * T-3553: a long tool at its work (a broom, a hoe, a rake: its head on the ground, the hands on
   * the handle) clears the skirt by its head going out along the ground, away from the body, as
   * far as the handle needs: a woman sweeping in a full skirt sweeps out from her hem, not through
   * it. Measured here on the tool as laid; taskHands puts the head out (`taskState.linePush`).
   */
  keepLineOut(g, kind, head, top, dt) {
    const s = this.taskState;
    const lp = (s.linePush ??= { m: 0, x: 0, z: 0 });
    const tp = (s.topPush ??= { m: 0, x: 0, z: 0 });
    if (!this.skirt?.bound) { lp.m = 0; tp.m = 0; return; }
    if (this.skirt.mode !== 'bell') return;
    CLOTH_AX.copy(top).sub(head);
    const len2 = CLOTH_AX.lengthSq() || 1;
    let need = -Infinity, dir = null, needTop = -Infinity;
    const any = this.clothDepths(g, kind, (p, d, out) => {
      // How much of the head's move reaches this point: all of it at the head, none at the upper fist.
      const t = CLOTH_V.copy(p).sub(head).dot(CLOTH_AX) / len2;
      if (t > 0.85) {
        // By the upper fist and the handle's end past it (a hoe's end beside the hip): the upper
        // hand goes out instead, and the end with it.
        if (d > needTop) { needTop = d; CLOTH_BEST.copy(out); }
        return;
      }
      const lever = Math.max(0.3, 1 - Math.max(0, t));
      const n = d / lever;
      if (n > need) { need = n; CLOTH_DIR.copy(out); dir = CLOTH_DIR; }
    });
    if (!any) { need = -Infinity; needTop = -Infinity; }
    if (needTop > 0) { const [x, z] = this.figureDir(CLOTH_BEST); tp.x = x; tp.z = z; }
    tp.m = easePush(tp.m, needTop, dt, SKIRT_MAX.top);
    // Out along the ground the way out from under the hem at the head itself, else the deepest point's.
    const atHead = this.skirt.depth(head, CLOTH_OUT);
    if (atHead !== null) dir = CLOTH_OUT;
    if (dir && need > 0) { const [x, z] = this.figureDir(dir); lp.x = x; lp.z = z; }
    lp.m = easePush(lp.m, need, dt, SKIRT_MAX.head);
  }

  /** T-3553: a long tool's head let in again while it is carried. */
  relaxLinePush(dt) {
    for (const p of [this.taskState?.linePush, this.taskState?.topPush]) if (p?.m > 0) p.m = Math.max(0, p.m - SKIRT_LET_GO * Math.max(0, dt));
  }

  /**
   * T-3553: a thing held out before or beside the body (a pail by its bail, a box between the
   * hands) clears the skirt by being held further out, the arms going with it: the whole thing
   * moves, so each point needs what it is in. The move is kept as `taskState[key]` ({ m, x, z }:
   * metres, the way out in the figure's frame) for taskHands and haulPlace to put the hands out.
   */
  keepThingOut(g, kind, key, max, dt) {
    const s = this.taskState;
    const st = (s[key] ??= { m: 0, x: 0, z: 0 });
    if (!this.skirt?.bound) { st.m = 0; return; }
    // Stooped to set it down, the skirt goes with the legs (human-skirt.js): the push is kept as it was.
    if (this.skirt.mode !== 'bell') return;
    let need = -Infinity;
    const any = this.clothDepths(g, kind, (p, d, out) => { if (d > need) { need = d; CLOTH_DIR.copy(out); } });
    if (!any) need = -Infinity;
    // Reserve one frame of travel for the hand as it brings the basket in.
    if (kind === 'basket') need += SKIRT_KEEP_M;
    if (need > 0) {
      const [x, z] = this.figureDir(CLOTH_DIR);
      // The way out eased round, so a box held before the body is not thrown from side to side.
      const w = st.m > 0 ? 0.3 : 1, nx = st.x + (x - st.x) * w, nz = st.z + (z - st.z) * w, m = Math.hypot(nx, nz) || 1;
      st.x = nx / m; st.z = nz / m;
    }
    // A plumb basket rises as the arm swings out. Especially at 15 Hz,
    // releasing more than the cloth margin in one frame makes the rim
    // bounce back into the skirt and out again on alternate frames.
    const relax = kind === 'basket' ? Math.min(dt, SKIRT_KEEP_M / SKIRT_LET_GO) : dt;
    st.m = easePush(st.m, need, relax, max);
  }

  /**
   * T-3553: how far ahead of the spot a new pile of `spec` (task-props.js HAUL) is begun: 0.66 m,
   * or as much further as keeps its lowest one clear of the worker's skirt.
   */
  pileAhead(spec) {
    let z = 0.66;
    const sk = this.skirt;
    if (!sk?.bound || typeof sk.depth !== 'function') return z;
    const [w, h, d] = spec.size, clear = SKIRT_CLEAR_M + 0.02;
    const inside = () => {
      for (const x of [-w / 2, 0, w / 2]) for (const y of [0.02, h / 2, h]) {
        const q = sk.depth(this.spotPoint(x, y, z - d / 2, CLOTH_P));
        if (q !== null && q + clear > 0) return true;
      }
      return false;
    };
    while (z < 1.2 && inside()) z += 0.04;
    return z;
  }

  /** T-3553: after the arms, the tools into the hands that hold them and the ground things before the worker. */
  placeTaskThings(dt = 0) {
    const s = this.taskState;
    const T = s?.kind ? TASKS[s.kind] : null;
    const parent = this.root.parent;
    if (!T || !parent) return;
    const shown = this.root.visible && !this.indoors && !!this.body;
    const hands = this.taskHands();
    const line = this.actions?.taskLine ?? null;
    const placed = TASK_PLACED; placed.length = 0;
    for (const side of ['r', 'l']) {
      const kind = (this.dressed && T.skirt?.tool?.[side]) || T.tool?.[side];
      if (!kind || (T.haul && T.haul !== 'pail')) continue;
      let g = s.tools[side];
      if (!g && shown) { g = s.tools[side] = createTaskThing(kind, { light: this.tier === 'light' }); if (g) parent.add(g); }
      if (!g) continue;
      // T-4390: a ticket is gone from the seller's hand once the buyer has it (human-tasks.js `shows`).
      g.visible = shown && toolShown(s.kind, side, s.pose?.u);
      if (!g.visible) continue;
      const f = this.actions?.gripFrame?.(side);
      // The body between levels: the tool goes on in the hand as it last was there (carryTaskThings,
      // moved with the figure since), and is not hidden. T-4322 (H37): one never yet put in a hand
      // is not drawn where it was made (the layer's origin) until it is.
      if (!f) { if (!g.userData.chiInHand) g.visible = false; continue; }
      placed.push(g);
      const k = f.scale || 1;
      const hold = carryHold(kind, { skirt: !!this.dressed });
      if (LONG_TOOLS[kind]) {
        // Carried: up from the fist, held `slide` up the handle from the head.
        const c = this.taskGrip(f, side, { ...hands, w: 0, holdW: 1 });
        const carried = lineFrame(null, TASK_V.copy(c.pos).addScaledVector(c.a, -(hold?.slide ?? 0.6) * k), TASK_V2.copy(c.pos).addScaledVector(c.a, k), k, TASK_LC);
        this.steadyRoll(s, side, carried, dt);
        // At work: from the head on the ground to the upper fist, as the hands were put on it.
        const wk = hands?.w ?? 0;
        if (line && line.tool === kind && wk > 0.001) {
          const top = this.actions.gripFrame(line.top);
          const worked = top ? lineFrame(kind, line.head, top.pos, k, TASK_LW) : null;
          if (worked) {
            const e = wk * wk * (3 - 2 * wk);
            placeLine(g, worked);
            if (e < 0.999) {
              // T-4317 (H32): between the carry and the work the tool is in the fist that carries it,
              // and its handle turns from the one lie to the other. Off a shoulder (T-3553) the two
              // lies are all but opposite: there it is tipped forward over the top, its head up
              // before her and down to the ground, never through her. (Both ends were eased straight
              // across before: the handle went round in a frame or two in the middle of the way.)
              // Toward the lie the work will give it, not the line to the upper fist as it is now:
              // that fist is still on its way, and the line to it swung 50 degrees under the tool.
              const lie = hands.line?.lie, t1 = lie ? this.holdPoint(lie.at, line.top) : null;
              const reach = t1 ? TASK_D1.copy(t1).sub(this.spotPoint(lie.head[0], lie.head[1], lie.head[2], CLOTH_V)).length() : 0;
              const d1 = t1 ? TASK_D1.normalize().lerp(worked.y, e ** 6).normalize() : worked.y;
              // From the lie the carry is keyed to (taskHands `hold`, turned out of the cloth as far
              // as the hand has followed), not the fist's own line as it is now (taskGrip, T-4307):
              // with the work's hold asked of the same hand that line is read off the hand as the
              // work's hold has it (its slant across the palm, its thumb toward the head where the
              // carry has it away), 30 degrees off in the swing's first frame and the other way round
              // after: the tool laid on it went round with it, 80 to 176 degrees in a frame. (At the
              // carry the fist's line and the keyed one are within a degree.)
              const key0 = hands.hold?.[side];
              const d0 = key0?.axis ? TASK_D0.set(...key0.axis).applyQuaternion(this.body.scene.getWorldQuaternion(TASK_Q)).normalize() : carried.y;
              const opp = Math.max(0, -d0.dot(d1));
              const o = SWING_O.copy(this.spotPoint(0, 0, 0, CLOTH_V));
              // (And a little out to the side of the hand that carries it, clear of her face.)
              const via = TASK_V3.set(0, -1, 0).sub(this.spotPoint(0, 0, 1, CLOTH_AX).sub(o).setY(0).normalize())
                .addScaledVector(this.spotPoint(side === 'l' ? -1 : 1, 0, 0, CLOTH_AX).sub(o).setY(0).normalize(), 0.4);
              const chord = CLOTH_P.copy(d1).sub(d0);
              if (chord.lengthSq() > 1e-6) via.addScaledVector(chord, -via.dot(chord) / chord.lengthSq());
              // The handle's turn is spread over the whole swing (eased like the hands it bunched into
              // the middle third of it: 60 degrees in a frame, on real hardware at 30 Hz), leaving
              // and arriving gently (it went from still to 4 degrees a frame in one).
              const ed = 0.5 * wk + 0.5 * e;
              const viaN = SWING_A.copy(via).normalize();
              const d = TASK_V.copy(d0).lerp(d1, ed).addScaledVector(viaN, opp * Math.sin(Math.PI * ed)).normalize();
              // The fist slides along the handle from where it carries it to where it works it: to where
              // it last held it there (or where the work's lie puts the upper fist), and only as it
              // arrives to where the work's line has it now. (Toward a head drawn to its place on the
              // ground early, 20 cm of handle went through the fist in the middle of the way and out
              // behind her.)
              const held = s.swingAt?.[side], sn = Math.max(0.25 * k, Math.min(1.6 * k, TASK_V2.copy(f.pos).sub(worked.origin).dot(worked.y)));
              const late = Math.min(1, Math.max(0, (wk - 0.6) / 0.4)), gl = late * late * (3 - 2 * late);
              const sc = (hold?.slide ?? 0.6) * k, st = held?.kind === kind ? held.v * k : line.top === side && reach > 0 ? Math.max(0.25 * k, Math.min(1.6 * k, reach)) : sn;
              const sw = st + (sn - st) * gl ** 4, at = sc + (sw - sc) * e;
              // And where the tool comes over the top it lets the handle through, so far as its end
              // would be in her (the fist is at her waist as the handle comes level, its end toward
              // her), SWING_SLIP at most: let through all the way, she held an upright rake by its
              // very end.
              const rear = (LONG_TOOLS[kind].end ?? 1.4) * k - at, step = 1.2 * k * Math.max(0, dt);
              const free = Math.min(1, wk / 0.25), bow = Math.min(1, opp * 2) * free * free * (3 - 2 * free) * (1 - Math.min(1, gl * 1.6) ** 2);
              const want = bow > 0 ? Math.min(SWING_SLIP * k, bow * Math.max(0, rear - this.clearBehind(f.pos, d, rear, k))) : 0;
              const run = (s.swingRun ??= {}), ran = run[side] ?? 0, slid = run[side] = ran < want ? Math.min(want, ran + step) : Math.max(want, ran - step);
              // Never so far that its head is under the ground it works on (a broom held upright at the
              // side and let down through the fist went 13 cm into the floor before it leaned to the stroke).
              const down = d.y > 0.05 ? Math.max(0.25 * k, (f.pos.y - worked.origin.y) / d.y) : Infinity;
              const head = TASK_V2.copy(f.pos).addScaledVector(d, -Math.min(at + slid, down));
              // The head's turn about the handle. Carried and at work its width lies level (lineFrame);
              // level on the way too, it went half round in a frame or two as the handle passed upright
              // (38 degrees in one, a rake's teeth; a broom held upright flickered flat and edge-on).
              // It is carried round with the handle instead, untwisted, from the lie the carry gives
              // it along the way the handle goes, and what turn about the handle is then left to the
              // work's lie is taken evenly over the swing. (Held to the figure's breadth, it went
              // round as fast again where the handle passed across her: 40 to 60 degrees in a frame.)
              const N = 24, dn = SWING_D;
              const way = (t, into) => into.copy(d0).lerp(d1, t).addScaledVector(viaN, opp * Math.sin(Math.PI * t)).normalize();
              const lx = SWING_B.copy(carried.x).applyQuaternion(TASK_Q2.setFromUnitVectors(carried.y, d0));
              const dp = SWING_C.copy(d0);
              const go = (t0, t1) => {
                const n = Math.max(1, Math.ceil(N * Math.abs(t1 - t0)));
                for (let i = 1; i <= n; i++) { way(t0 + (t1 - t0) * i / n, dn); lx.applyQuaternion(TASK_Q2.setFromUnitVectors(dp, dn)); dp.copy(dn); }
              };
              go(0, ed);
              const here = SWING_E.copy(lx);
              go(ed, 1);
              // (Level on the lie the swing ends on, as the work will draw it, lineFrame. Not the
              // work's frame as it is now, brought round to that lie: the line to the upper fist is far
              // from it on the way, and the turn left over, taken from it, grew to 210 degrees on the
              // way up where 140 brought the same rake down.)
              const x1 = SWING_F.crossVectors(d1, dn.set(0, 1, 0));
              if (x1.lengthSq() < 1e-6) x1.copy(worked.x).applyQuaternion(TASK_Q2.setFromUnitVectors(worked.y, d1));
              x1.normalize();
              // (The shorter way round: the longer way, a broom went three quarters round on its
              // handle as she lifted it, broad, edge-on, broad. And the way it set out, kept to the
              // end of the swing, not whichever is a hair shorter this frame.)
              let dr = Math.atan2(dn.crossVectors(lx, x1).dot(d1), lx.dot(x1));
              const rolls = (s.swingRoll ??= {}), had = rolls[side];
              if (had !== undefined) dr += 2 * Math.PI * Math.round((had - dr) / (2 * Math.PI));
              rolls[side] = dr;
              here.addScaledVector(d, -here.dot(d)).normalize().applyAxisAngle(d, dr * ed);
              TASK_LT.origin.copy(head); TASK_LT.y.copy(d); TASK_LT.x.copy(here); TASK_LT.z.crossVectors(here, d).normalize(); TASK_LT.scale = k;
              placeLine(g, TASK_LT);
              // Turned out of the skirt (keepToolOut) only by the carry, the fist near where the carry
              // has it, and taken no faster than a hand turns a stick; let go on the way to the work,
              // where the line itself is kept out (keepLineOut). (Taken wherever it swung, the turn
              // came at once in the middle of the way, 44 degrees in a frame, never cleared the end of
              // the handle beside the fist, and was a second in going after the swing.)
              // And the hand's push out from the cloth rises at SWING_TILT.push: taken at once as
              // the fist came near the carry, the arm and the tool jumped 10 to 16 cm in a frame.
              const pw = TASK_V.copy(g.position), qw = TASK_Q2.copy(g.quaternion), push0 = s.tilt?.[side]?.push?.m ?? 0;
              this.keepToolOut(side, g, kind, f.pos, dt, wk < SWING_TILT.near ? SWING_TILT.rate : 0);
              const tp = s.tilt?.[side]?.push;
              if (tp) tp.m = Math.min(tp.m, push0 + SWING_TILT.push * Math.max(0, dt));
              g.position.lerp(pw, e);
              g.quaternion.slerp(qw, e);
              s.tiltEase = SWING_TILT.after_s;
              // Brought across the body upright (a broom carried at the side to the stroke before
              // him), the handle above the fist leans out before him as far as clears his chest and
              // face: it went through both.
              g.updateWorldMatrix(true, false);
              const up = TASK_V.set(0, 1, 0).applyQuaternion(g.getWorldQuaternion(TASK_Q2));
              // (Eased in and out at the swing's two ends on the swing's own time: held to a rate
              // alone, 14 to 17 degrees of it were still on in the swing's last frame, and gone the next.)
              // Toward the work it is let go over the last `SWING_LEAN.work` of the way (asked for to
              // the end and then eased off in four frames, the handle went 10 degrees in each of them);
              // by the carry it is kept, and let go there at its rate as the turn out of the cloth
              // (keepToolOut) takes over from it (eased off before the carry, the handle stood 9 cm
              // from the middle of his head until that turn came).
              const ends = Math.min(1, (1 - wk) / SWING_LEAN.work), env = ends * ends * (3 - 2 * ends), lw = 1 - Math.min(1, opp * 2);
              (s.swingRound ??= {})[side] = lw;
              const leans = (s.swingLean ??= {}), ahead = lw > 0 || leans[side] > 0 ? this.leanWay(side, TASK_V3) : null;
              let need = 0;
              if (lw > 0 && rear > 0.2 * k && up.y > 0) {
                for (; need < SWING_LEAN.most; need += SWING_LEAN.step) {
                  if (this.clearBehind(f.pos, TASK_D1.copy(up).addScaledVector(ahead, need).normalize(), rear, k) >= rear - 1e-3) break;
                }
              }
              const was = leans[side] ?? 0, by = SWING_LEAN.rate * Math.max(0, dt);
              const ask = need * lw * env, last = Math.min(1, (1 - wk) / 0.1);
              const lean = (leans[side] = was < ask ? Math.min(ask, was + by) : Math.max(ask, was - by)) * last * last * (3 - 2 * last);
              this.leanTool(g, f.pos, lean, side);
              // And after every turn its head is on the ground or over it: let up through the fist
              // where a turn about the fist took it under (a rake's, 15 cm, as it was leaned out).
              g.updateWorldMatrix(true, false);
              const lowest = SWING_C.setFromMatrixPosition(g.matrixWorld), rise = worked.origin.y - lowest.y;
              const gy = SWING_D.set(0, 1, 0).applyQuaternion(g.getWorldQuaternion(TASK_Q2)).y;
              if (rise > 0 && gy > 0.2 && g.parent) {
                lowest.addScaledVector(SWING_D.set(0, 1, 0).applyQuaternion(TASK_Q2), rise / gy);
                g.position.copy(g.parent.worldToLocal(lowest));
              }
            } else {
              // At the work: the head goes out along the ground until the handle clears the skirt.
              if (s.tilt?.[side]) s.tilt[side].a = 0;
              if (s.swingRun) s.swingRun[side] = 0;
              if (s.swingLean) s.swingLean[side] = 0;
              if (s.swingRoll) delete s.swingRoll[side];
              ((s.swingAt ??= {})[side] ??= {}).kind = kind;
              s.swingAt[side].v = Math.max(0.25, Math.min(1.6, TASK_V2.copy(f.pos).sub(worked.origin).dot(worked.y) / k));
              this.keepLineOut(g, kind, line.head, top.pos, dt);
            }
            this.flexBroom(g, worked, dt);
            continue;
          }
        }
        placeLine(g, carried);
        if (s.swingRun) s.swingRun[side] = 0;
        if (s.swingRoll) delete s.swingRoll[side];
        // (What lean the swing brought it in with is let go gently, SWING_LEAN.rest, not in the one frame.)
        if (s.swingLean?.[side] > 0) this.leanTool(g, c.pos, s.swingLean[side] = Math.max(0, s.swingLean[side] - SWING_LEAN.rest * Math.max(0, dt)), side);
        // (Just put by, the arm still going to its side: the turn and the hand's push out are taken
        // as in the swing.)
        const push0 = s.tilt?.[side]?.push?.m ?? 0;
        this.keepToolOut(side, g, kind, c.pos, dt, s.tiltEase > 0 ? SWING_TILT.rate : Infinity);
        if (s.tiltEase > 0) {
          const tp = s.tilt?.[side]?.push;
          if (tp) tp.m = Math.min(tp.m, push0 + SWING_TILT.push * Math.max(0, dt));
          s.tiltEase -= Math.max(0, dt);
        }
        this.relaxLinePush(dt);
        this.flexBroom(g, null, dt);
        continue;
      }
      if (kind === 'pail' || kind === 'basket') {
        // Both hang plumb by their bails. Only a pail can be set down.
        const pail = kind === 'pail';
        if (pail && !s.pailAt) s.pailHang = f.pos.clone();
        const o = this.spotPoint(0, 0, 0);
        // T-3553: its bail along the fist's own grip, level (it hung fore and aft across a fist that held
        // it another way, the bail outside the fingers), and up through the fist's middle, not under it.
        const bail = TASK_F.copy(f.a).setY(0);
        if (bail.lengthSq() < 0.04) bail.copy(this.spotPoint(0, 0, 1)).sub(o).setY(0);
        bail.normalize();
        const up = TASK_A.set(0, 1, 0);
        const pos = !pail ? f.pos : s.pailAt && s.pailDown ? s.pailAt : TASK_V.copy(f.pos).addScaledVector(up, PAIL_BAIL * k);
        placeTool(g, { pos, a: up, f: bail, p: TASK_P.copy(up).cross(bail), scale: pail ? k : k * basketFit(this) });
        this.keepThingOut(g, kind, pail ? 'pailPush' : 'basketPush', SKIRT_MAX.pail, dt);
        continue;
      }
      const grip = this.taskGrip(f, side, hands);
      const slide = hold && (hands?.holdW ?? 0) > 0 ? hold.slide * (hands.holdW ?? 0) : 0;
      placeTool(g, slide ? { ...grip, pos: grip.pos.clone().addScaledVector(grip.a, -slide * k) } : grip);
      this.keepToolOut(side, g, kind, grip.pos, dt);
    }
    // A hauled thing: between the hands, or on its way to or from the pile.
    if (T.haul && T.haul !== 'pail') {
      const hp = s.haulAt;
      const want = shown && hp && (hp.held ?? true) && (s.haul?.load || hp.held);
      if (want && !s.item) { s.item = createTaskThing(T.tool.r, { light: this.tier === 'light' }); if (s.item) parent.add(s.item); }
      if (s.item) {
        s.item.visible = !!want;
        if (want) {
          placed.push(s.item);
          s.item.position.copy(hp.pos);
          parent.updateWorldMatrix(true, false);
          parent.worldToLocal(s.item.position);
          s.item.rotation.set(0, hp.yaw, 0);
          // Turned and leant with the shoulders (haulPlace `tilt`, world), under whatever turns the parent.
          if (hp.tilt) {
            const pq = parent.getWorldQuaternion(HAUL_QD2);
            s.item.quaternion.premultiply(HAUL_QD.copy(pq).invert().multiply(hp.tilt).multiply(pq).normalize());
          }
          s.item.scale.setScalar(this.scaleK ?? 1);
          // Held out before the skirt as far as it has to be (haulPlace).
          this.keepThingOut(s.item, T.tool.r, 'haulPush', SKIRT_MAX.haul, dt);
        }
      }
    }
    ((this.dressed && T.skirt?.props) || T.props || []).forEach(([kind, fwd, out, turn], i) => {
      let g = s.props[i];
      if (!g && shown) { g = s.props[i] = createTaskThing(kind, { ground: true, light: this.tier === 'light' }); if (g) parent.add(g); }
      if (!g) return;
      // Set down where the work is, and left there while the worker is about it.
      if (shown && this.task && !s.propAt?.[i]) {
        const h = (this.heading ?? 0) * (Math.PI / 180), r = (this.heading + 90) * (Math.PI / 180);
        const e = this.e + Math.sin(h) * fwd + Math.sin(r) * out, n = this.n + Math.cos(h) * fwd + Math.cos(r) * out;
        (s.propAt ??= [])[i] = { e, n, heading: this.heading + 180 + (turn ?? 0) };
      }
      const at = s.propAt?.[i];
      g.visible = !!at && (this.root.visible || Math.hypot(at.e - this.e, at.n - this.n) < 30);
      if (at) {
        enuToWorld(at.e, at.n, this.heightAt(at.e, at.n), g.position);
        g.rotation.set(0, headingToYaw(at.heading % 360), 0);
      }
      // T-3553 (2026-12-11): a top spins on its peg while it is played.
      if (g.userData.spin && g.visible) g.userData.spin.rotation.y += Math.min(dt, 0.1) * 26 * s.w;
    });
    // T-3553 (Kevin 2026-12-11): a skipping rope, between the handles, turned with the hop (TASKS.skip).
    if (T.rope) {
      if (!s.rope && shown) { s.rope = createRope(); parent.add(s.rope); }
      const r = s.tools.r, l = s.tools.l;
      if (s.rope) {
        s.rope.visible = shown && !!r && !!l && s.w > 0.5;
        if (s.rope.visible) {
          const a = r.getWorldPosition(TASK_V3), b = l.getWorldPosition(new THREE.Vector3());
          const ground = this.heightAt(this.e, this.n);
          const under = Math.max(0.2, (a.y + b.y) / 2 - (Number.isFinite(ground) ? ground : a.y - 0.6));
          // Over the head with a hand's breadth to spare: the body's height read from its hip (about half of it).
          const tall = 1.9 * (this.life?.dims?.hipY ?? 0.94) * (this.scaleK ?? 1);
          placeRope(s.rope, a, b, { phase: s.pose?.u ?? 0, under, over: Math.max(0.5, tall - under + 0.15) });
        }
      }
    }
    // T-4322 (H37): where each thing in the hands is, in the figure's own frame, for carryTaskThings.
    if (placed.length) {
      this.root.updateMatrix();
      TASK_ROOT_INV.copy(this.root.matrix).invert();
      for (const g of placed) {
        g.updateMatrix();
        (g.userData.chiInHand ??= new THREE.Matrix4()).multiplyMatrices(TASK_ROOT_INV, g.matrix);
      }
      placed.length = 0;
    }
  }

  /**
   * T-4322 (H37, a newsboy's bundle "floating free of his hands" on State Street): the things in the
   * hands are in the layer's group, not under the figure, and were put in the hands once a frame,
   * as the figure was posed. Whatever moved the figure after that, or while it was not posed, left
   * them behind: human-spacing.js runs after the figures, and its step aside and its turn toward it
   * (`steer`, up to 120 degrees a second, or back to 0 at once when spacing lets them go) carried the
   * figure on without them, 0.2-0.8 m from the hand (tools/test_people_stride_parcel.mjs); a body
   * between levels (setLod) has no hand to put them in. Each is carried with the figure, as the hand
   * is, from where it was last put in the hand.
   */
  carryTaskThings() {
    const s = this.taskState;
    if (!s?.kind || !this.root.parent) return;
    let made = false;
    const carry = (g) => {
      const rel = g?.visible ? g.userData.chiInHand : null;
      if (!rel || g.parent !== this.root.parent) return;
      if (!made) { this.root.updateMatrix(); made = true; }
      TASK_CARRY.multiplyMatrices(this.root.matrix, rel).decompose(g.position, g.quaternion, g.scale);
    };
    for (const side in s.tools) carry(s.tools[side]);
    if (s.item) carry(s.item);
  }

  /** T-3553: a broom's fibres bent back from the way its head is dragged across the ground. */
  flexBroom(g, frame, dt) {
    const flex = g?.userData?.flex, s = this.taskState;
    if (!flex) return;
    let target = 0;
    if (frame && dt > 0) {
      const head = frame.origin;
      if (s.lastHead) {
        const v = TASK_V3.copy(head).sub(s.lastHead).divideScalar(Math.max(dt, 1 / 120));
        target = Math.max(-0.035, Math.min(0.035, -v.dot(frame.z) * 0.03));
      }
      (s.lastHead ??= new THREE.Vector3()).copy(head);
    } else if (s) s.lastHead = null;
    s.bend = (s.bend ?? 0) + (target - (s.bend ?? 0)) * Math.min(1, dt * 12);
    const c = s.bend;
    // z' = z + c (1 - y / 0.24): the fibres' ends dragged back, the binding where it was.
    flex.matrix.set(1, 0, 0, 0, 0, 1, 0, 0, 0, -c / 0.24, 1, c, 0, 0, 0, 1);
    flex.matrixWorldNeedsUpdate = true;
  }

  /** T-3553: move the spot it stands on `d` metres along its heading. */
  shiftAlong(d) {
    const h = (this.heading ?? 0) * (Math.PI / 180);
    this.e += Math.sin(h) * d; this.n += Math.cos(h) * d;
  }

  /** T-3553: getting up or down under way (human-motions.js). */
  get rising() { return !!this.posture?.motion; }

  /** T-3553: the motion done (or cut short): what it ends in, and the walk that waited for it. */
  endMotion() {
    const m = this.posture?.motion;
    if (!m) return;
    if (m.shift < 0) this.shiftAlong(m.shift);
    if (m.ends === 'fallen') {
      this.heading = (this.heading + m.turn) % 360;
      this.stepped = null;
    }
    this.posture = m.ends === 'stand' ? null : { kind: m.ends, w: 1, to: 1, rate: Infinity };
    if (m.landing) this.posture.landing = m.landing;
    const q = m.queued; m.queued = null;
    if (q && !m.released) { m.released = true; this.walkPath(q.points, q.opts); }
    this.place();
  }

  /** T-3553: one frame of a posture's easing; the root's tip follows its weight. */
  stepPosture(dt) {
    const p = this.posture;
    if (!p) return;
    if (p.motion) {
      const m = p.motion;
      m.t += Math.max(0, dt);
      // The run asked for while getting up starts as he drives up off his foot.
      if (!m.released && m.t >= m.release) {
        m.released = true;
        const q = m.queued; m.queued = null;
        if (q) this.walkPath(q.points, q.opts);
      }
      if (m.t >= m.end + m.out) { this.endMotion(); return; }
      p.frame = motionFrame(m);
      return;
    }
    const step = Number.isFinite(p.rate) ? p.rate * Math.max(0, dt) : 1;
    p.w = p.to > p.w ? Math.min(p.to, p.w + step) : Math.max(p.to, p.w - step);
    if (p.to === 0 && p.w <= 0) this.posture = null;
  }

  /** Where it stands, in local ENU metres, with its feet on the ground. */
  get position() {
    const p = this.root.getWorldPosition(new THREE.Vector3());
    return { e: p.x, n: -p.z, y: p.y };
  }

  /**
   * T-3553 (the owner, 2026-12-04: at the 1871 Sherman House stop "people pop up or down 0.5 m
   * at the edge of a raised plank walk"): the ground under a walker can rise or fall a curb's
   * height between one frame and the next. Drawn and walking, the feet go up a rise over the
   * STEP_RUN_M before it (the ground ahead is read) and down a drop over the STEP_RUN_M after,
   * as a person steps up onto a kerb or off it; a figure moved further than STEP_SNAP_M at once,
   * not drawn, or on level ground stands where the ground is.
   */
  stepGround(e, n) {
    const h = this.heightAt(e, n);
    const was = this.stepped;
    const seen = !!this.root?.visible && this.inRange !== false;
    if (!Number.isFinite(h) || !was || !seen) { this.stepped = Number.isFinite(h) ? this.keepStep(e, n, h) : null; return h; }
    const m = Math.hypot(e - was.e, n - was.n);
    if (m > STEP_SNAP_M) { this.keepStep(e, n, h); return h; }
    let to = h;
    if (m > 1e-4) {
      const ahead = this.heightAt(e + (e - was.e) / m * STEP_RUN_M, n + (n - was.n) / m * STEP_RUN_M);
      if (Number.isFinite(ahead) && ahead > to && ahead - h > STEP_FLAT_M) to = ahead;
    }
    let y = was.y;
    const dy = to - y;
    if (Math.abs(dy) <= STEP_FLAT_M) y = to;
    else { const most = Math.max(m * STEP_MAX_M / STEP_RUN_M, STEP_CREEP_M); y += Math.sign(dy) * Math.min(Math.abs(dy), most); }
    // never below the ground under the feet
    if (y < h) y = h;
    this.keepStep(e, n, y, Math.abs(y - h) > 1e-4);
    return y;
  }

  /**
   * T-4315 (People H30): onto, along and off a way with heights of its own (standY: a stoop's
   * treads, a sill, a court's edge) the root moves like stepGround's over a kerb: up or down at
   * most STEP_MAX_M over STEP_RUN_M, not in one frame where the way's height and the ground's part
   * (the audit's 159 mm drop onto Kimball's stoop, and the drop back onto the walk).
   */
  standOn(e, n, y) {
    const was = this.stepped;
    const seen = !!this.root?.visible && this.inRange !== false;
    const m = was ? Math.hypot(e - was.e, n - was.n) : Infinity;
    if (!was || !seen || m > STEP_SNAP_M) return this.keepStep(e, n, y).y;
    let at = was.y;
    const dy = y - at;
    if (Math.abs(dy) <= STEP_FLAT_M) at = y;
    else at += Math.sign(dy) * Math.min(Math.abs(dy), Math.max(m * STEP_MAX_M / STEP_RUN_M, STEP_CREEP_M));
    return this.keepStep(e, n, at, Math.abs(at - y) > 1e-4).y;
  }

  /**
   * The ground under him moved rigidly by `m` (Matrix4, world to world): a hull's deck under way
   * (fleet-helm.js). Kept until the gait is next posed, which carries its planted feet with it.
   */
  carry(m) {
    if (!m?.isMatrix4) return;
    if (this.carried) this.carried.premultiply(m); else this.carried = m.clone();
  }

  /**
   * T-4315 (People H30): the ground under each foot for the gait (human-gait.js GROUND), as a
   * world (x, z) -> world y query, or null where there is none. On a way with heights of its own
   * (standY: a stoop's treads, a sill) the ground query and the way agree but for a riser's ease;
   * where they part further (a floor through a door the ground query does not know) the feet are
   * set on the way, by the ground's changes about the body (a figure on a sill is not stood on
   * the lawn under the house).
   */
  footGround() {
    if (typeof this.heightAt !== 'function' || this.posture || this.lean) return null;
    let bias = 0;
    if (this.standY != null) {
      const g0 = this.heightAt(this.e, this.n);
      if (!Number.isFinite(g0)) return null;
      if (Math.abs(this.standY - g0) > STAND_GROUND_M) bias = this.standY - g0;
    }
    this.footBias = bias;
    return (this.footQuery ??= (x, z) => { const h = this.heightAt(x, -z); return Number.isFinite(h) ? h + this.footBias : NaN; });
  }

  /**
   * T-4315 (People H30): a hand's deck as the ground under his feet: the plane through where he
   * stands, square to her deck (`this.deck`, the matrix her hull is drawn with, handed on by
   * fleet-helm.js), so a stander's feet lie on her deck however she heels. Null off a deck.
   */
  deckGround() {
    const m = this.deck;
    if (!m?.isMatrix4 || this.standY == null) return null;
    const el = m.elements, ux = el[4], uy = el[5], uz = el[6];
    if (!(uy > 0.5 * Math.hypot(ux, uy, uz))) return null;
    const g = (this.deckQuery ??= { x: 0, y: 0, z: 0, a: 0, b: 0, at: null });
    g.x = this.e; g.y = this.standY; g.z = -this.n; g.a = -ux / uy; g.b = -uz / uy;
    return (g.at ??= (x, z) => g.y + g.a * (x - g.x) + g.b * (z - g.z));
  }

  /** stepGround's last foot, kept in one object per figure (place() runs every frame). */
  keepStep(e, n, y, off = false) {
    const s = this.stepGroundAt || (this.stepGroundAt = { e: 0, n: 0, y: 0, off: false });
    s.e = e; s.n = n; s.y = y; s.off = off;
    return (this.stepped = s);
  }

  place() {
    // T-3442: on a walked path the path says how high each point is (a tread, a sill).
    // T-3504: off a walked path, a step aside from whoever else stands here (human-spacing.js).
    if (this.standY != null) enuToWorld(this.e, this.n, this.standOn(this.e, this.n, this.standY), this.root.position);
    else {
      const e = this.e + (this.spaceE ?? 0), n = this.n + (this.spaceN ?? 0);
      enuToWorld(e, n, this.stepGround(e, n), this.root.position);
    }
    // T-4323: where their feet stand, before a posture tips or lifts the body (figure-contact.js).
    (this.foot ??= new THREE.Vector3()).copy(this.root.position);
    // T-3553: lying down tips the whole figure about its feet, face down along its heading
    // (+90) or face up with its head to its heading (-90), lifted by the body's depth.
    const f = this.posture?.frame ?? null;
    if (f) {
      // T-3553: a motion's pose: the figure tipped `tip` forward about its feet and moved so its
      // hip joint is where the key puts it (human-motions.js), in the frame of the spot.
      const hipY = this.life?.dims?.hipY ?? 0.95, tip = f.tip * (Math.PI / 180), w = f.w;
      const x = (f.hip[0] - hipY * Math.sin(tip)) * w, y = (f.hip[1] - hipY * Math.cos(tip)) * w;
      const h = (this.heading ?? 0) * (Math.PI / 180);
      this.root.rotation.y = headingToYaw((this.heading + (f.turn ?? 0)) % 360);
      this.root.rotation.x = tip * w;
      this.root.position.x += Math.sin(h) * x; this.root.position.z -= Math.cos(h) * x;
      this.root.position.y += y;
      const landing = this.posture.motion?.landing;
      if (landing && this.standY == null && Number.isFinite(landing.feet)) {
        const contact = f.turn / this.posture.motion.turn;
        this.root.rotation.x -= contact * landing.slope;
        this.root.position.y += contact * (landing.feet - this.foot.y);
      }
      if (this.taskState?.kind) this.carryTaskThings();   // T-4322 (H37)
      return;
    }
    const lying = this.posture && POSTURES[this.posture.kind]?.root ? POSTURES[this.posture.kind] : null;
    const w = lying ? this.posture.w : 0;
    const face = lying && lying.root < 0 ? 180 : 0;
    // T-4320: on their feet, turned `steer` toward where they are drawn going (human-spacing.js).
    this.root.rotation.y = headingToYaw((this.heading + face * (w > 0 ? 1 : 0) + (lying || this.standY != null ? 0 : this.steer ?? 0)) % 360);
    // T-4434: standing, `lean` (degrees, forward) tips him from the ankles, feet kept where they are (an oarsman's rock).
    this.root.rotation.x = lying ? lying.root * (Math.PI / 180) * w : (this.lean ? this.lean * (Math.PI / 180) : 0);
    if (lying) this.root.position.y += lying.lift * w;
    if (this.posture?.landing && this.standY == null) this.root.rotation.x -= this.posture.landing.slope * w;
    // T-4322 (H37): what is in the hands goes with the figure, as the hands do (carryTaskThings).
    if (this.taskState?.kind) this.carryTaskThings();
  }

  /**
   * T-3553: the wrists planted on the ground this frame, world positions, for human-actions.js
   * ({ l, r }: { pos, pole, w } or null), and how much a lying posture keeps the arms it laid
   * (`yield`): a held prone posture's hands, or a motion's.
   */
  planted() {
    const p = this.posture;
    if (!p) return null;
    const f = p.frame;
    const def = f ? null : POSTURES[p.kind];
    let hands = null, w = 0;
    const landing = p.motion?.landing ?? p.landing;
    if (landing) {
      const side = this.life?.laidSide ?? 'l', targets = f?.hands ?? landing.hands;
      hands = { [side]: targets.a, [side === 'l' ? 'r' : 'l']: targets.b }; w = p.w;
    }
    else if (f) { hands = { [f.side]: f.hands.a, [f.side === 'l' ? 'r' : 'l']: f.hands.b }; w = f.w; }
    else if (def?.hands) { hands = { l: def.hands, r: def.hands }; w = p.w; }
    const out = { yield: !f && def?.root && def.limbs && !def.hands ? p.w : f?.laid ?? 0, l: null, r: null };
    if (!hands || !(w > 0)) return out;
    const h = landing?.yaw ?? (this.heading ?? 0) * (Math.PI / 180), fe = Math.sin(h), fn = Math.cos(h), re = Math.cos(h), rn = -Math.sin(h);
    const ground = this.standY ?? this.heightAt(this.e, this.n);
    for (const s of ['l', 'r']) {
      const H = hands[s];
      if (!H) continue;
      const out1 = s === 'l' ? -1 : 1; // out from the middle: the left hand to the figure's left
      const [x, y, o] = H.pos, [po, pu, pf] = H.pole;
      const e = (landing?.e ?? this.e) + fe * x + re * o * out1, n = (landing?.n ?? this.n) + fn * x + rn * o * out1;
      const pos = enuToWorld(e, n, this.heightAt(e, n) + y, new THREE.Vector3());
      if (!Number.isFinite(pos.y)) pos.y = ground + y;
      const pole = new THREE.Vector3(fe * pf + re * po * out1, pu, -(fn * pf + rn * po * out1)).normalize();
      const fingers = new THREE.Vector3(fe, 0, -fn);
      out[s] = { pos, pole, fingers, w: (H.w ?? 1) * w };
    }
    return out;
  }

  /**
   * Load (or switch to) `lod`. Resolves when it is drawn; the previous LOD stays up until then.
   *
   * T-3439: a level drawn before is kept, parked, and a swap back to it is a switch, not a
   * load. Before, every swap let the old level go, and a visitor walking about a figure
   * crossed her 8 m and 20 m bands again and again: each crossing parsed her GLB anew,
   * uploaded its 2048 px pictures, regrew her strand hair and, because letting go of the old
   * level's materials dropped the last user of her skin, hair and eye programs, compiled
   * those programs again on the next frame. That was the Glessner courtyard's freeze. A
   * parked level costs no draw and no update; it is let go when the figure goes out of
   * range, when the detail tier no longer allows it, or after PARK_S unused. Every level is
   * kept, not only the neighbours: a courtyard walk spans three bands (2 to 25 m), and
   * letting the far one go reloaded it on every lap.
   */
  async setLod(lod) {
    if (this.appearanceChanging) return this.pending ?? this.body;
    if (this.disposed || lod === this.lod || lod === this.wanted) return this.pending ?? this.body;
    const generation = this.appearanceGeneration;
    const stale = () => this.disposed || generation !== this.appearanceGeneration;
    const parked = this.parked.get(lod);
    if (parked) {
      this.parked.delete(lod);
      this.wanted = lod;
      this.counters.reused++;
      if (parked.prefetched) this.counters.prefetchUsed = (this.counters.prefetchUsed ?? 0) + 1;
      return this.show(parked);
    }
    this.wanted = lod;
    const assetId = this.instance.appearance.asset_id;
    // T-3553: this figure's source is worked as cloth in its turn by how near it stands.
    // T-4293: a level already being prepared ahead of the camera is taken over, not built twice.
    const ahead = this.prefetching?.get(lod);
    if (ahead) {
      this.counters.prefetchTaken = (this.counters.prefetchTaken ?? 0) + 1;
      const job = ahead.then(() => this.body, (err) => { if (!stale() && this.wanted === lod) this.wanted = this.lod; throw err; });
      this.pending = job;
      job.finally(() => { if (this.pending === job) this.pending = null; }).catch(() => {});
      this.trackBuild(job);
      return job;
    }
    // T-4293: by its rank (nearest visible first; human-approach.js), not its bare distance.
    const rank = () => (stale() || this.wanted !== lod ? Infinity : this.queueRank());
    const job = Promise.all([this.assets.acquire(assetId, lod, rank), this.assets.variation?.() ?? null]).then(async ([gltf, variation]) => {
      if (stale() || this.wanted !== lod) { this.assets.release(assetId, lod); return this.body; }
      // T-3572: built in its turn (queueBuild), and not at all if it is no longer wanted then.
      // T-4293: let go from the queue as soon as it is not wanted (dropStale), not only at its turn.
      const next = await queueBuild(this, () => (stale() || this.wanted !== lod ? null
        // T-3639: in steps a frame at a time, unless a subclass builds its own way.
        : this.build === HumanActor.prototype.build ? this.buildSteps(gltf, lod, variation) : this.build(gltf, lod, variation)),
      false, 'build', { stale: () => stale() || this.wanted !== lod });
      if (!next) { this.assets.release(assetId, lod); return this.body; }
      if (stale()) { this.teardown(next); return this.body; }
      if (this.prepare) {
        // Shadows as the level will be drawn, so the programs compiled are the ones it uses.
        shadeFigure(next, this.distance < humanShadowM(this.tier) && lod <= humanShadowLod(this.tier), figureTakesShade(this.distance));
        try { await this.prepare(next.scene); } catch { /* the first draw compiles them instead */ }
      }
      // Also check without a shader-preparation callback. A retired same-LOD
      // build can finish after an appearance change or disposal.
      if (stale()) { this.teardown(next); return this.body; }
      if (this.wanted !== lod) { next.parkedAt = this.clock; if (this.parked.has(lod)) this.teardown(next); else this.parked.set(lod, next); this.prune(); return this.body; }
      return this.show(next);
    }, (err) => { if (!stale() && this.wanted === lod) this.wanted = this.lod; throw err; });
    this.pending = job;
    job.finally(() => { if (this.pending === job) this.pending = null; }).catch(() => {});
    this.trackBuild(job);
    return job;
  }

  /** T-4293: this figure's place in the build order (human-approach.js rank), else its distance. */
  queueRank() {
    const r = this.approach?.rank;
    return Number.isFinite(r) ? r : this.distance ?? Infinity;
  }

  /**
   * T-4293 (H07): prepare `lod` before the camera gets there. The layer asks it for a figure the
   * camera's predicted path brings into a nearer band within the horizon (human-approach.js). It
   * is built in the queue like any level (the same steps, the same shader preparation) and, if
   * the camera has not arrived when it is done, parked as a level drawn before is (T-3439), so
   * the band's crossing is a switch. setLod takes over one still under way. It is let go
   * (dropStale) while not yet started if the layer stops wanting it (`prefetchKeep` false: the
   * camera turned away or went off), and a parked one never shown goes after PREFETCH_PARK_S.
   */
  prefetch(lod) {
    if (this.disposed || this.appearanceChanging || !(lod >= 0)) return null;
    if (lod === this.lod || lod === this.wanted || this.parked.has(lod)) return null;
    const allowed = HUMAN_TIERS[this.tier] ?? HUMAN_TIERS.full;
    if (!allowed.includes(lod)) return null;
    if (this.prefetching?.has(lod)) return this.prefetching.get(lod);
    const generation = this.appearanceGeneration;
    const stale = () => this.disposed || generation !== this.appearanceGeneration;
    const unwanted = () => stale() || (this.wanted !== lod && (!this.prefetchKeep || !this.inRange || this.parked.has(lod) || this.lod === lod));
    const assetId = this.instance.appearance.asset_id;
    // T-4293: a tour's speaker about to speak (human-approach.js `speech`) waits behind nobody.
    const rank = () => (unwanted() ? Infinity : this.wanted === lod || this.approach?.speech || (lod === 0 && this.approach?.crossing) ? this.queueRank() : this.queueRank() + PREFETCH_RANK_M);
    this.counters.prefetched = (this.counters.prefetched ?? 0) + 1;
    const job = Promise.all([this.assets.acquire(assetId, lod, rank), this.assets.variation?.() ?? null]).then(async ([gltf, variation]) => {
      if (unwanted()) { this.counters.prefetchCancelled = (this.counters.prefetchCancelled ?? 0) + 1; this.assets.release(assetId, lod); return null; }
      const next = await queueBuild(this, () => (unwanted() ? null
        : this.build === HumanActor.prototype.build ? this.buildSteps(gltf, lod, variation) : this.build(gltf, lod, variation)),
      false, 'build', { stale: unwanted, rank });
      if (!next) { this.assets.release(assetId, lod); return null; }
      if (stale() || (next.season && next.season !== dressSeason)) { this.teardown(next); return null; }
      if (this.prepare) {
        // Shader warmup in the same order: the programs this level will be drawn with.
        shadeFigure(next, this.distance < humanShadowM(this.tier) && lod <= humanShadowLod(this.tier), figureTakesShade(this.distance));
        try { await this.prepare(next.scene); } catch { /* the first draw compiles them instead */ }
      }
      if (stale()) { this.teardown(next); return null; }
      if (this.wanted === lod && this.lod !== lod) { this.counters.prefetchUsed = (this.counters.prefetchUsed ?? 0) + 1; this.show(next); return next; }
      if (this.parked.has(lod) || this.lod === lod) { this.teardown(next); return null; }
      next.parkedAt = this.clock; next.prefetched = true;
      this.parked.set(lod, next);
      this.prune();
      return next;
    });
    (this.prefetching ??= new Map()).set(lod, job);
    job.finally(() => { if (this.prefetching?.get(lod) === job) this.prefetching.delete(lod); }).catch(() => {});
    this.trackBuild(job);
    return job;
  }

  trackBuild(job) {
    (this.buildJobs ??= new Set()).add(job);
    job.finally(() => this.buildJobs.delete(job)).catch(() => {});
    return job;
  }

  /** Retired actors may still have asset, sliced-build or compile work in flight. */
  async whenSettled() {
    while (this.buildJobs?.size) await Promise.allSettled([...this.buildJobs]);
  }

  /**
   * T-3553 (owner, 2026-11-28, cloud play at 1726 Prairie: James R. Walker "looked like a box
   * of triangles here for about 20 secs before he came to look real"). A figure come near
   * waits for its level's source to be worked as cloth; meanwhile the crowd drew its coarse
   * shared body in his place. Where a coarser level the tier allows is ready already (the
   * crowd's own lod3 usually is: it built that shared body from it), the figure is built at
   * that level first, his own face, colours and clothes, in a fraction of a second, and the
   * level he wants takes its place when it comes (the interim is parked, as any level is).
   */
  interimFor(lod) {
    if (this.appearanceChanging || this.disposed) return;
    const generation = this.appearanceGeneration;
    const stale = () => this.disposed || generation !== this.appearanceGeneration;
    const store = this.assets, assetId = this.instance.appearance.asset_id;
    if (!(lod >= 0) || typeof store.ready !== 'function' || store.ready(assetId, lod)) return;
    const allowed = HUMAN_TIERS[this.tier] ?? HUMAN_TIERS.full;
    const at = allowed.find((x) => x > lod && store.ready(assetId, x));
    if (at == null) return;
    this.interim = at;
    this.counters.interims = (this.counters.interims ?? 0) + 1;
    const job = Promise.all([store.acquire(assetId, at), store.variation?.() ?? null]).then(async ([gltf, variation]) => {
      const unwanted = () => stale() || !!this.body;
      // T-4325. The wanted source can become ready while the coarser
      // one waits its turn. Recheck just before the first step. A fit
      // already in progress keeps its turn and its acquired source.
      const superseded = () => this.wanted === lod && this.pending && store.ready(assetId, lod);
      const next = unwanted() ? null : await queueBuild(this, () => (unwanted() || superseded() ? null
        : this.build === HumanActor.prototype.build ? this.buildSteps(gltf, at, variation) : this.build(gltf, at, variation)),
      false, 'build', { stale: unwanted });
      if (!next) { store.release(assetId, at); return; }
      if (stale()) { this.teardown(next); return; }
      if (this.prepare) {
        shadeFigure(next, false, figureTakesShade(this.distance));
        try { await this.prepare(next.scene); } catch { /* the first draw compiles them instead */ }
      }
      if (stale()) { this.teardown(next); return; }
      // The level wanted came first after all: kept for a swap back, as a level drawn before is.
      if (this.body) { if (this.parked.has(at) || this.body.lod === at) this.teardown(next); else { next.parkedAt = this.clock; this.parked.set(at, next); this.prune(); } return; }
      this.show(next);
    }).catch(() => {});
    this.trackBuild(job);
  }

  /** Draw `next` in place of the body drawn now, which is parked, not let go. */
  show(next) {
    if (this.garments) this.releaseGarments();
    const prev = this.body;
    next.prefetched = false;
    // The new LOD takes up the clip where the old one was, so a swap is not a stumble.
    const time = prev?.action ? prev.action.time : this.appearanceClipTime ?? null;
    this.appearanceClipTime = null;
    this.body = next;
    // The clip on a fresh or unparked walking body has no procedural pose yet.
    this.needsWalkPose = true;
    this.lod = next.lod;
    this.hair = next.hair ?? null;
    next.hair?.runtime?.takePoseFrom(prev?.hair?.runtime);
    this.root.add(next.scene);
    this.play(this.clipName ?? this.defaultClip(), { fade: 0, time });
    if (this.life) this.life.bind(next.scene);
    else this.life = createHumanLife({ id: this.personId ?? this.id, scene: next.scene, age: Number.isFinite(this.variation?.age) ? this.variation.age : null });
    // The dress assembly's figures greet with a nod (T-3423); the GLB's scene extras name it.
    // A later woman's assembly says `"skirt": true` there itself (T-3447).
    const wardrobe = next.scene.userData?.chicago4d_human?.wardrobe_assembly_json ?? '';
    const dressed = /adult_dress_v1|"skirt":\s*true/.test(wardrobe);
    this.dressed = dressed;
    // T-3481: a dress that carries something by the hand (a basket) names the hold there too.
    let carry = null;
    if (wardrobe.includes('"carry"')) { try { carry = JSON.parse(wardrobe).carry ?? null; } catch { carry = null; } }
    // T-4317: a basket set down (their dress hides it, dressCloth) is not held: no empty fist.
    if (carry && !carriedShown(next.scene)) carry = null;
    // T-3523: a soldier's musket is carried in a held hand, as a basket is.
    const kit = garrisonCarry(next.garrison);
    carry ??= kit;
    // T-4316 (H31): the musket is the soldier's own load (the trunk balances it, the walk carries it);
    // grounded at the order, the ground takes most of it.
    const arms = next.garrison?.arms;
    this.life?.wear?.(kit && carry === kit ? { kind: 'musket', mode: arms === 'shoulder' ? 'shoulder' : 'hand', hold: kit, kg: arms === 'order' ? 1.5 : undefined } : null);
    // T-4306: and a bent knee, hip and elbow keep their thickness (human-joint-volume.js).
    keepJointVolume(next.scene);
    if (this.joints) this.joints.bind(next.scene);
    else this.joints = createHumanJoints({ scene: next.scene });
    if (this.actions) this.actions.bind(next.scene);
    else this.actions = createHumanActions({ id: this.personId ?? this.id, scene: next.scene, greeting: dressed ? 'nod' : 'brow', skirt: dressed, carry, fightMotions });
    // The dressed skin, teeth and facial cards are all present; a level swap gives the old
    // admission back before the new geometry is considered, retaining the requested emotion.
    this.emotion.bind(next.scene);
    if (this.gait) this.gait.bind(next.scene);
    else {
      // Who walks: this person's sex and age where the variation kit drew them (T-3412).
      const v = this.variation;
      this.gait = createHumanGait({ id: this.personId ?? this.id, scene: next.scene,
        profile: { sex: v?.sex ?? (dressed ? 'female' : 'male'), age: Number.isFinite(v?.age) ? v.age : 35, skirt: dressed } });
    }
    if (this.skirt) this.skirt.bind(next.scene);
    else this.skirt = createHumanSkirt({ id: this.personId ?? this.id, scene: next.scene });
    // T-3553: a level dressed for another season is let go, never kept for a swap back.
    if (prev) { this.counters.swaps++; if (prev.season && prev.season !== dressSeason) this.teardown(prev); else this.park(prev); }
    this.costs = '';
    this.applyCosts();
    this.applyFace(this.expression);
    this.prune();
    return next;
  }

  /**
   * T-3553: the Season setting changed and this figure dresses by season: let go of the levels
   * kept for a swap back and load the level drawn now again, in the new season's dress.
   */
  redress() {
    if (!this.body?.season || this.body.season === dressSeason) return false;
    this.prune(true);
    this.lod = -1;
    this.wanted = -1;
    this.recheck = 0;
    return true;
  }

  /** Replace only this actor's appearance, preserving identity, route and posing.
   * Callers validate eligibility and own the new skin's lease. Older async builds
   * retire before its row changes and before the caller may release old URLs.
   */
  async replaceAppearance(record = null) {
    if (this.disposed) return false;
    const generation = ++this.appearanceGeneration;
    const lod = this.wanted >= 0 ? this.wanted : this.lod;
    this.appearanceChanging = true;
    await this.whenSettled();
    if (this.disposed || generation !== this.appearanceGeneration) return false;
    this.appearanceRecord = record ? structuredClone(record) : null;
    this.variation = null; this.varied = null;
    this.appearanceClipTime = this.body?.action?.time ?? null;
    this.emotion?.bind?.(null);
    this.prune(true);
    if (this.body) this.teardown(this.body);
    this.body = null; this.visualIdleBody = null;
    this.lod = -1; this.wanted = -1; this.interim = null; this.recheck = 0;
    this.appearanceChanging = false;
    if (lod >= 0) await this.setLod(lod);
    return !this.disposed && generation === this.appearanceGeneration;
  }

  /** Take `body` out of the scene and keep it for a swap back (T-3439). */
  park(body) {
    body.mixer.stopAllAction();
    body.action = null;
    body.oneShot = null;
    body.scene.removeFromParent();
    body.parkedAt = this.clock;
    const old = this.parked.get(body.lod);
    if (old && old !== body) this.teardown(old);
    this.parked.set(body.lod, body);
  }

  /** Let go of parked levels when out of range, outside the tier, or unused for PARK_S. */
  prune(all = false) {
    const allowed = HUMAN_TIERS[this.tier] ?? HUMAN_TIERS.full;
    // T-4291: with Ultra's people budget gone, a level drawn only for it is let go at once.
    const ultraGone = !peopleLodBands(this.tier);
    for (const [lod, body] of this.parked) {
      const extra = ultraGone && !!this.ultraLods?.has(lod);
      // T-4293: a level prepared ahead of a camera that never came is kept a shorter while.
      if (all || !allowed.includes(lod) || this.clock - body.parkedAt > (body.prefetched ? PREFETCH_PARK_S : PARK_S) || extra) {
        this.parked.delete(lod);
        this.ultraLods?.delete(lod);
        this.teardown(body);
        if (extra) this.counters.ultraFreed = (this.counters.ultraFreed ?? 0) + 1;
      }
    }
  }

  /** T-3412: this person's own face, height and build, from the shared kit, on the clone (in steps). */
  *vary(scene, variation) {
    if (!variation?.kit || this.variationScope === 'none') return;
    const assetId = this.instance.appearance.asset_id;
    this.variation ??= personVariation({ kit: variation.kit, key: this.personId ?? this.id,
      record: this.appearanceRecord ?? variation.persons?.[this.personId] ?? null, assetId, sceneYear: Number(this.instance.scene) || null });
    // T-3639: a body or a garment a step (applyVariationSteps).
    // T-4326: the copies it gives in place of a source borrow the source's shared streams.
    const sources = sourcesOf(scene);
    try { this.varied = yield* applyVariationSteps(scene, variation.kit, this.variation, { scope: this.variationScope }); }
    finally { noteVariedCopies(scene, sources); }
  }

  /** One level's build, whole (the harness and a subclass call this; setLod takes buildSteps). */
  build(gltf, lod, variation = null) {
    const steps = this.buildSteps(gltf, lod, variation);
    let r = steps.next();
    while (!r.done) r = steps.next();
    return r.value;
  }

  /** T-3639: the same build, yielding between its steps so a frame can stop between them. */
  *buildSteps(gltf, lod, variation = null) {
    // T-4325: `buildPhase` names the part of the build each step runs (takeSteps times it and
    // learns its cost by it); the variation has a step of its own, ended by the yield after it.
    // T-4455: the export's shared blink and cornea, once per parse, from the export itself, in a
    // step of its own (the first figure of each parse pays it), so no later step writes the source.
    if (!figureSourceReady(gltf.scene)) { this.buildPhase = 'source'; readyFigureSource(gltf.scene); yield; }
    // T-4294 (People H08): and a near level's close-up pieces that lie on the parse's own geometry
    // (human-closeup.js closeupSourceSteps), once per parse and from the parse alone, likewise.
    if (closeupLevel(lod) && !closeupSourceReady(gltf.scene)) { this.buildPhase = 'closeup'; yield* closeupSourceSteps(gltf.scene); yield; }
    this.buildPhase = 'clone';
    const scene = cloneSkinned(gltf.scene);
    scene.traverse(joinJawSeams);
    yield;
    this.buildPhase = 'variation';
    const drawn = new Map(); scene.traverse((o) => { if (o.isSkinnedMesh) drawn.set(o, o.geometry); });
    yield* this.vary(scene, variation); // before dressSkin, which reads the varied rest pose
    sinkShoulders(scene, drawn); // T-4310: the shoulder's corrective under a close-cut coat, on the varied body (human-pits.js)
    yield;
    this.buildPhase = 'looks';
    const meshes = [];
    scene.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      meshes.push(o);
      o.frustumCulled = false;    // a skinned bound is the rest pose's, not the walk's
    });
    // T-3491: his own complexion and eye colour (human-looks.js), on clones of the shared
    // skin and iris, before dressSkin patches them.
    const record = this.appearanceRecord ?? variation?.persons?.[this.personId] ?? null;
    const looks = record?.looks ?? null;
    const looked = looks ? dressPhotoLooks(scene, looks) : [];
    // T-3506: their own cloth colours and pieces worn (human-looks.js); T-3553: for the
    // season, with its pattern and trimming (human-finery.js) on their own clones. A jaunt's
    // unnamed staged figure may wear a carded person's dress (`dress_of`).
    const recorded = wornDress((this.instance.appearance?.dress_of
      ? variation?.persons?.[this.instance.appearance.dress_of] : record)?.dress ?? null, this);
    const dress = dressInSeason(recorded, dressSeason);
    if (dress) looked.push(...dressCloth(scene, dress)); wearCut(scene, dress);
    if (dress?.hide?.length) bareSkin(scene, drawn, dress.hide); // T-4633: the skin under a shirt left off (human-drape.js)
    if (dress?.finery) looked.push(...dressFinery(scene, dress.finery, looked));
    if (dress?.ridingHabit) looked.push(...fitRidingHabit(scene, dress.ridingHabit));
    // ...and his own hair colour and cut, for the hair layer below (and any tail below a tie).
    const style = looks ? looksHairStyle(looks, hairFor(this.personId ?? null, Number(this.instance.scene) || null)) : null;
    if (style && dress?.tail_cm) style.tail_cm = dress.tail_cm;
    // T-4325: the skin's dressing in a step of its own (`skin`), apart from the colours and cloth above.
    // A slice of the step it was cut from (human-build-steps.js): the skin's step finishes it.
    yield SLICE;
    this.buildPhase = 'skin';
    // T-3400: pores, skin glow, strands and wet eyes, bound to the rest pose.
    // T-3493: with the person's age and brows, for the lines and shade of their face.
    dressSkin(scene, { age: this.variation?.age ?? null, person: this.personId ?? null, year: Number(this.instance.scene) || null, deferEyes: true, ...facePaintOf(this) });
    // T-4296: a photographed face shows its own close-up tile while the screen can tell (photo-face-closeups.js).
    watchPhotoCloseups(scene, this.variation);
    if (this.variation?.photoFace || this.variation?.photoTemplate) scene.traverse(o => {
      if (o.isMesh && o.material?.userData?.chiPhotoOwned && !looked.includes(o.material)) looked.push(o.material);
    });
    // T-3553: the eye colour a visitor chose for their own person (visitor-person.js `chosen`)
    // is worn over a photographed face's own iris, as a recorded one is: on its own iris
    // clone, flat in the chosen colour (dressPhotoEyes, in dressSkin, gave it the photograph's).
    if (looks?.eyes?.chosen === true && EYE_COLOUR[looks.eyes.drawn]) scene.traverse((o) => {
      const m = o.isMesh ? o.material : null;
      if (m?.name !== 'eyes__iris' || !looked.includes(m)) return;
      m.map = null;
      m.color.setRGB(...EYE_COLOUR[looks.eyes.drawn], THREE.LinearSRGBColorSpace);
      m.userData.chiPhotoRecordedIris = true;
      m.needsUpdate = true;
    });
    yield;
    this.buildPhase = 'measure';
    // Measured through the node transforms: a quantised derivative's positions are not metres.
    scene.updateMatrixWorld(true);
    // T-4325: Box3.setFromObject's own measure, a slice of skinned vertices a step (human-height.js).
    const height = (yield* boxSteps(scene)).max.y;
    this.proxy.scale.y = height > 0.3 ? height : 1.7;
    yield; this.buildPhase = 'hair';
    // T-3414: at the near levels, strand-card hair, beard and whiskers grown from this body's
    // own scalp and face, by the person's cut (human-hair-styles.js). Not counted in its height.
    const year = Number(this.instance.scene) || null;
    // T-3639: a near level's first head of hair grows over a few frames (dressHairSteps).
    const hair = yield* dressHairSteps(scene, { lod, person: this.personId ?? null, year, style: fineFacial(style, record), budgeted: !!this.hairBudget });
    if (this.variation?.photoFace) scene.traverse(o => {
      if (o.isMesh && o.material?.userData?.chiPhotoOwned && !looked.includes(o.material)) looked.push(o.material);
    });
    yield;
    this.buildPhase = 'dress';
    // T-3506: a handkerchief tied round the head, at every level.
    if (dress?.headcloth) { const cloth = dressHeadcloth(scene, dress.headcloth, { person: this.personId ?? null }); if (cloth) looked.push(cloth.material); }
    // T-3522: their own hat (human-hats.js).
    if (dress?.hat) looked.push(...(dressHat(scene, dress.hat, { person: this.personId, lod })?.materials ?? []));
    // T-3440: spectacles, for a person whose portrait shows them (human-spectacles.js).
    this.spectacles = dressSpectacles(scene, { lod, person: this.personId ?? null });
    // T-4633: the Wild West's Lakota performers' bonnets, breastplates and braids (human-regalia-1893.js).
    if (dress?.regalia) looked.push(...(dressRegalia(scene, dress.regalia, { person: this.personId, lod })?.materials ?? []));
    // T-3523: a soldier of the 1812 garrison's rank marks, drum or fife case, and the musket
    // his duty puts in his hand (human-garrison.js); pieces on his own bones, not counted in
    // his height. The wearer's own fitted geometries go with the level.
    const armed = dress?.garrison ? dressGarrison(scene, dress.garrison, { lod }) : null;
    if (armed) looked.push(...armed.owned);
    yield;
    this.buildPhase = 'finish';
    // The same reconstructed linen/wool weave and wear as the drivers, after
    // each resident's colours and any replacement uniform materials are chosen.
    // No texture is allocated, and no material but a hat's twin with its own band (T-4455, a
    // varied person's hat); a driver's later call is idempotent.
    // T-4328: their own damp, dust, mud and wear on each garment (on their own clones, under fabric.js's hook).
    weatherGarments(scene, looked, this);
    // T-4309: a garment their record calls deerskin or silk is drawn as that, not as its body's cloth.
    wearCloths(scene, dress?.worn, dress?.facing);
    clothHuman(scene);
    // T-4324 (People H39): the lace trims' net and flowers are filtered (human-thin-edge.js); on unless `?laceedge=today`.
    if (laceEdgeMode() === 'filtered') stabiliseLace(scene);
    foldRelief(scene);
    if (year >= 1920 && dress?.finery) fitPrints(scene);
    // T-4455: a hat band of its own on a twin of the shared material (fabric.js hatBand) goes with the figure.
    scene.traverse((o) => { for (const m of o.isMesh ? [o.material].flat() : []) if (m?.userData?.chiBandOwned && !looked.includes(m)) looked.push(m); });
    // T-4030: every piece of them catches the lamps', windows' and fire's light at night
    // (figure-light.js), chained last over every hook above; nothing by day.
    if (this.roomLight) this.roomLight.lightFigure(scene, looked);
    // T-4323: and, out of doors, the burning district's glow the crowd takes (figure-glow.js), so a
    // walker handed between the crowd and a whole figure keeps their brightness; black unless the fire burns.
    else { lightFigure(scene); glowFigure(scene); }
    const extras = [];
    for (const g of armed?.meshes ?? []) g.traverse((o) => { if (o.isMesh) extras.push(o); });
    const clips = new Map();
    for (const c of gltf.animations ?? []) clips.set(c.name, c);
    for (const c of this.libraryClips) if (!clips.has(c.name)) clips.set(c.name, c);
    // § 6: the face, where this LOD carries one. lod2/lod3 may not, and then it holds still.
    const faces = meshes.filter((m) => m.morphTargetDictionary && Object.keys(m.morphTargetDictionary).length);
    // T-3493: brows and lashes that move with the face (a lash shuts with its lid).
    if (hair?.face?.morphTargetDictionary && Object.keys(hair.face.morphTargetDictionary).length) faces.push(hair.face);
    // T-3639: the pieces skinned to the same bones share one skeleton, so each figure's bone
    // matrices are computed and uploaded once a frame, not once per piece (human-skeletons.js).
    // Late tailoring creates skinned coat/tie pieces. Fit the eyes after those
    // exist so every piece receives the same compensated inverse binds.
    // T-4325: in a step of their own (`fit`), apart from the cloth and light hooks above.
    // A slice of the step it was cut from (human-build-steps.js): the fit's step finishes it.
    // T-4294 (People H08): a near level's lash line, socket, cap, hairline and collar edge
    // (human-closeup.js), in steps of its own (`closeup`); `?closeup=today` leaves them off.
    if (closeupLevel(lod)) { yield SLICE; this.buildPhase = 'closeup'; yield* closeupSteps(scene, { hair }); }
    yield SLICE;
    this.buildPhase = 'fit';
    fitEyePivots(scene);
    fitBlinkTargets(scene);
    // T-4298, round 9: how far each eye turns sideways, with this person's resting lids.
    fitEyeYaw(scene, this.variation?.photoFace?.eyes?.lid_rest ?? restingLid(this.variation?.age));
    shareSkeletons(scene);
    const mixer = new THREE.AnimationMixer(scene);
    useFigureSpheres(scene, this.streetFigure);
    mixer.addEventListener('finished', (ev) => { if (ev.action === this.body?.oneShot) this.endGesture(); });
    return { lod, scene, meshes, faces, mixer, clips, hair, looked, extras, garrison: dress?.garrison ?? null, action: null, oneShot: null, assetId: this.instance.appearance.asset_id,
      season: recorded?.seasons ? dressSeason : null };
  }

  teardown(body) {
    if (body === this.body && this.garments) this.releaseGarments();
    body.hair?.dispose?.();
    body.mixer.stopAllAction();
    body.mixer.uncacheRoot(body.scene);
    body.scene.removeFromParent();
    const skeletons = new Set(body.meshes.map((m) => m.skeleton).filter(Boolean));
    for (const s of skeletons) s.dispose();
    body.scene.userData?.chiCloseupRelease?.(); // T-4294: back to the figure's own geometry and materials before they are freed (human-closeup.js)
    // T-3491: his own skin and iris clones (human-looks.js) go with the level.
    for (const m of new Set(body.looked ?? [])) m.dispose();
    for (const g of new Set(body.meshes.map(m => m.geometry).filter(g => g?.userData?.chiPhotoEyeOwned))) g.dispose();
    releaseSeatedEyes(body.meshes); // T-4455: moved eyes shared with figures that move theirs alike
    if (body.scene.userData?.chiPrivatePhotoGeometries) disposePrivateVariations(body.scene);
    this.assets.release(body.assetId, body.lod);
  }

  // T-4544. Reserve the visitor's simulation independently of the town.
  // Beyond conversation distance the existing animated panels take over.
  releaseGarments() {
    if (!this.garments) return;
    this.garments.dispose();
    this.garments = null;
    this.garmentPool?.delete(this);
  }

  moveGarments(dt, distance = this.distance, mounted = false) {
    const visitor = this.personId === 'visitor:you';
    const pool = this.garmentPool;
    const reach = this.tier === 'full' ? 5 : 3.5;
    if (!visitor) {
      if (distance >= reach || !pool) return this.releaseGarments();
      if (!this.garments && (distance > reach - .75 || pool.size >= (this.tier === 'full' ? 2 : 1))) return;
      pool.add(this);
    }
    this.garments ??= createHumanGarments(this.body.scene);
    // Slice admission as we do for hair. The articulated garment stays
    // visible throughout, even when several neighbours arrive together.
    this.garments.step(dt, this.root, visitor ? 1 : Math.min(1, reach - distance), mounted, visitor ? 2 : 1);
  }

  /** The clip names this figure can play now (body plus library). */
  get clips() { return this.body ? [...this.body.clips.keys()] : []; }

  defaultClip() {
    // T-3456 (owner, 2026-11-07: "he does not walk he slides and doesnt move his legs"): the
    // record's own clip is what it plays in the state it was placed in. Walking a path (a
    // stroll, the way home) plays the walk, not the record's idle.
    const named = this.instance.animation?.clip;
    const placed = this.instance.behaviour?.state ?? 'standing';
    if (named && this.state === placed && this.body && findClip(this.body.clips, named)) return named;
    for (const want of STATE_CLIPS[this.state] ?? ['idle']) {
      const c = this.body && findClip(this.body.clips, want);
      if (c) return c.name;
    }
    return 'idle';
  }

  /** Cross-fade to a named clip (or a verb). Returns false if this asset has none. */
  play(name, { fade = FADE_S, loop = this.instance.animation?.loop ?? true, time = null } = {}) {
    const b = this.body;
    if (!b) { this.clipName = name; return false; }
    const clip = findClip(b.clips, name);
    if (!clip) return false;
    const action = b.mixer.clipAction(clip);
    action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    action.clampWhenFinished = !loop;
    action.enabled = true;
    action.reset();
    // The first clip a figure plays starts at its record's phase, so a crowd is not in step.
    const first = this.clipName === null;
    action.time = time !== null ? time % clip.duration : first ? this.phase * clip.duration : 0;
    action.play();
    if (b.action && b.action !== action && fade > 0) b.action.crossFadeTo(action, fade, false);
    else if (b.action && b.action !== action) b.action.stop();
    b.action = action;
    this.clipName = clip.name;
    b.mixer.update(0);
    return true;
  }

  /** Play one gesture clip once, then return to what the state plays. */
  gesture(name = 'gesture') {
    const b = this.body;
    const clip = b && findClip(b.clips, name);
    if (!clip) return false;
    const resume = this.clipName;
    const action = b.mixer.clipAction(clip);
    action.reset().setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    if (b.action) b.action.crossFadeTo(action, FADE_S, false);
    b.oneShot = action;
    b.resume = resume;
    b.action = action;
    this.clipName = clip.name;
    return true;
  }

  endGesture() {
    const b = this.body;
    if (!b?.oneShot) return;
    const shot = b.oneShot;
    b.oneShot = null;
    const back = findClip(b.clips, b.resume ?? this.defaultClip());
    if (!back) return;
    const action = b.mixer.clipAction(back);
    action.reset().setLoop(THREE.LoopRepeat, Infinity).play();
    shot.crossFadeTo(action, FADE_S, false);
    b.action = action;
    this.clipName = back.name;
  }

  setState(state) {
    if (!STATE_CLIPS[state]) return false;
    this.state = state;
    return this.play(this.defaultClip());
  }

  /**
   * Set morph weights by contract name (§ 6). Returns the names the current LOD applied;
   * a LOD with no face applies none and nothing throws.
   */
  setExpression(weights) {
    Object.assign(this.expression, weights);
    return this.applyFace(this.expression);
  }

  /** T-3902: a reconstructed facial response, eased over the person's own neutral likeness. */
  setEmotion(name = 'neutral', options = {}) { return this.emotion.set(name, options); }
  /** T-4300: speech's lip shapes ({ upper, lower, round }, 0..1) over the emotion; null gives them back. */
  setSpeech(lips = null) { return this.emotion.speak(lips); }

  applyFace(weights) {
    const applied = new Set();
    for (const m of this.body?.faces ?? []) {
      for (const [name, w] of Object.entries(weights)) {
        const i = m.morphTargetDictionary[name];
        if (i === undefined) continue;
        m.morphTargetInfluences[i] = w;
        applied.add(name);
      }
    }
    this.retractEyes();
    return [...applied];
  }

  /**
   * T-4325: applyFace({ ...this.expression, eyeBlinkLeft: w, eyeBlinkRight: w }) without the
   * copy, the Set, the entry arrays and the list it returns: the same influences written, for a
   * near face every frame. The blink's two names are written last, as the copy's values for them.
   */
  blinkFace(w) {
    const faces = this.body?.faces, ex = this.expression;
    if (!faces) return;
    for (let f = 0; f < faces.length; f++) {
      const dict = faces[f].morphTargetDictionary, inf = faces[f].morphTargetInfluences;
      for (const name in ex) {
        if (name === 'eyeBlinkLeft' || name === 'eyeBlinkRight' || !Object.hasOwn(ex, name)) continue;
        const i = dict[name];
        if (i !== undefined) inf[i] = ex[name];
      }
      let i = dict.eyeBlinkLeft;
      if (i !== undefined) inf[i] = w;
      i = dict.eyeBlinkRight;
      if (i !== undefined) inf[i] = w;
    }
    this.retractEyes();
  }

  /** T-4298: each globe draws back as far as its lid's blink weight asks (human-skin.js eyeRetraction). */
  retractEyes() {
    const b = this.body;
    if (!b?.faces?.length) return;
    if (b.retract === undefined) b.retract = eyeRetraction(b.scene, b.faces);
    retractEyes(b.retract);
  }

  /** Shadows and the face, by distance and LOD. Writes only when a band is crossed. */
  applyCosts() {
    const b = this.body;
    if (!b) return;
    // T-4323: taking the sun's shade (figure-shade.js) is no longer tied to casting it.
    const shadowM = humanShadowM(this.tier), receive = figureTakesShade(this.distance);
    const shadow = this.distance < shadowM && b.lod <= humanShadowLod(this.tier);
    const face = this.distance < FACE_M && b.faces.length > 0;
    const key = `${shadow}|${receive}|${face}`;
    // T-4323: whether the body is in the sun's shadow map (its contact patch then lays no shadow of its own).
    this.casting = shadow;
    if (key === this.costs) return;
    this.costs = key;
    // Every piece of them: the hair, hat and spectacles put on after the body too (figure-shade.js).
    shadeFigure(b, shadow, receive);
    // A face out of reach holds still: the blink is let go, the set expression kept.
    if (!face) this.applyFace({ ...this.expression, ...Object.fromEntries(BLINK.map((k) => [k, this.expression[k] ?? this.variation?.photoFace?.eyes?.lid_rest ?? restingLid(this.variation?.age)])) });
  }

  /** What a far figure is spared, now: for the harness and T-1792's budgets. */
  get costsNow() {
    const b = this.body;
    return {
      lod: this.lod, drawn: this.root.visible, distance: +this.distance.toFixed(2),
      animates: this.distance < ANIMATE_M, face: !!b && this.distance < FACE_M && b.faces.length > 0,
      shadow: !!b && b.meshes.some((m) => m.castShadow), morphs: b ? b.faces.length > 0 : false,
    };
  }

  /**
   * T-3442: walk once along `points` — [{ e, n, y }] local ENU metres with the height to
   * stand at each (house-doors.js `path()`: the sidewalk, up each tread, through a door) —
   * at the walk clip's ground speed, turning to each leg as it goes, the feet at each
   * point's height (a missing `y` is the ground's), and stand and idle at the end, turned
   * to `endHeading` (compass degrees) if one is given. `onArrive(actor)` is called once,
   * when it has stopped and turned. Returns false for a path of fewer than two points.
   */
  walkPath(points, { endHeading = null, onArrive = null, speed = null } = {}) {
    // T-3553: getting up off the ground, the walk waits for him to be up (human-motions.js release).
    const rising = this.posture?.motion;
    if (rising && !rising.released) { rising.queued = { points, opts: { endHeading, onArrive, speed } }; return true; }
    let pts = (points ?? []).map((p) => ({ e: p.e ?? p.local_e ?? p[0], n: p.n ?? p.local_n ?? p[1], y: Number.isFinite(p.y) ? p.y : null }))
      .filter((p) => Number.isFinite(p.e) && Number.isFinite(p.n));
    if (pts.length < 2) return false;
    // T-3553 (the owner, 2026-12-04: people moving "oddly"): a drawn figure walks off from where
    // it is drawn. It stood a step aside from its place (human-spacing.js `spaceE/N`, which a way
    // with heights of its own does not add) or a little off the way's start, and leapt there:
    // 0.5-1.3 m in one frame at the Kinzie and garrison doors in 1812. Nearer than START_JOIN_M,
    // the walk starts where the body is; the step aside is folded into it.
    const seen = ((this.root?.visible && this.inRange && !!this.body) || !!this.crowdShown) && !this.indoors;
    const sp = this.standY == null ? Math.hypot(this.spaceE ?? 0, this.spaceN ?? 0) : 0;
    if (seen) {
      const here = { e: this.e + (this.standY == null ? this.spaceE ?? 0 : 0), n: this.n + (this.standY == null ? this.spaceN ?? 0 : 0), y: this.standY ?? null };
      const off = Math.hypot(pts[0].e - here.e, pts[0].n - here.n);
      if (off > 0.02 && off < START_JOIN_M) {
        if (Math.hypot(pts[0].e - this.e, pts[0].n - this.n) < 0.02) pts[0] = here; else pts.unshift(here);
        this.spaceE = 0; this.spaceN = 0;
      } else if (off <= 0.02 && sp > 0) { this.spaceE = 0; this.spaceN = 0; }
    }
    // T-4314 (People H29): handed a new way while walking at pace, a figure whose new way turns
    // well away does not stop dead or walk off backwards: it carries on along the way it was
    // walking for as far as it takes to slow for the turn (at most REDIRECT_RUN_ON_M), then turns.
    const old = this.path, v0 = old && !old.arrived && old.pauseHeading == null ? this.pathV ?? 0 : 0;
    if (v0 > 0.2 && Math.hypot(pts[0].e - this.e, pts[0].n - this.n) < 0.05) {
      const want = (Math.atan2(pts[1].e - pts[0].e, pts[1].n - pts[0].n) * 180) / Math.PI;
      const diff = ((want - this.heading + 540) % 360) - 180;
      if (Math.abs(diff) > 60) {
        const vc = v0 * cornerSpeed(diff);
        let left = Math.min(REDIRECT_RUN_ON_M, (v0 * v0 - vc * vc) / (2 * WALK_BRAKE_M_S2));
        const run = [];
        let x = this.e, y = this.n;
        let h = this.standY ?? null;
        for (let i = old.leg + 1; i < old.pts.length && left > 0.02; i += 1) {
          const q = old.pts[i], l = Math.hypot(q.e - x, q.n - y);
          const f = l > left ? left / l : 1;
          x += (q.e - x) * f; y += (q.n - y) * f; left -= l * f;
          h = h !== null && q.y !== null ? h + (q.y - h) * f : null;
          run.push({ e: x, n: y, y: h });
        }
        if (run.length) pts.splice(1, 0, ...run);
      }
    }
    pts = roundCorners(smoothPathPoints(pts));
    // T-4314: the speed it sets off at: the one it is going, or, a figure made already walking (a
    // crowd walker made whole mid-stride), its pace.
    const v = this.pathV != null ? Math.max(0, this.pathV)
      : this.state === 'walking' ? speed ?? (this.gait?.bound ? this.gait.speed : this.walkSpeed ?? 1.3) : 0;
    this.path = { pts, leg: 0, t: 0, endHeading, onArrive, speed, arrived: false, v };
    this.e = pts[0].e;
    this.n = pts[0].n;
    this.standY = pts[0].y;
    this.setState('walking');
    this.place();
    return true;
  }

  /**
   * T-3443: turn where it stands to face `heading` (compass degrees) at the walk's turn
   * rate, then call `onArrive(actor)`. A walk under way is given up for it.
   */
  turnTo(heading, { onArrive = null } = {}) {
    if (!Number.isFinite(heading)) return false;
    this.path = { pts: [{ e: this.e, n: this.n, y: this.standY }], leg: 0, t: 0, endHeading: heading, onArrive, speed: null, arrived: true };
    if (this.state === 'walking') this.setState('standing');
    return true;
  }

  /** T-3443: in the house (not drawn, picked or met) or back out on its step. */
  setIndoors(on) {
    this.indoors = !!on;
    if (this.indoors) { this.conversation?.end(); this.conversation = null; this.root.visible = false; this.inRange = false; }
    else this.recheck = 0;
    return this.indoors;
  }

  /**
   * T-4314: a walk under way, hailed. It is not stopped dead: it brakes along its way, turns to
   * face `heading` (compass degrees) and stands, its way and how far along it kept for
   * resumePath(). False with no walk under way (turnTo is for someone standing).
   */
  pausePath(heading) {
    const p = this.path;
    if (!p || p.arrived || !Number.isFinite(heading)) return false;
    p.pauseHeading = heading; p.pauseStand = true;
    return true;
  }

  /** T-4314: on along the way a pausePath() held, from where it stood. */
  resumePath() {
    const p = this.path;
    if (!p || !p.pauseStand) return false;
    p.pauseHeading = null; p.pauseStand = false;
    if (!p.arrived && this.state === 'standing') this.setState('walking');
    return true;
  }

  /** T-3442: stop a path where the figure is, standing. */
  stopPath() {
    if (!this.path) return false;
    this.path = null;
    this.pathV = 0;
    this.setState('standing');
    return true;
  }

  /** T-3442: one frame of a walkPath. */
  followPath(dt) {
    const p = this.path;
    // T-3553: down at the work (kneeling, sat, bent over), they get up before they walk off.
    if (this.posture?.task && this.taskState?.w > 0.02 && !p.arrived) return;
    const turnToward = (want) => {
      const diff = ((want - this.heading + 540) % 360) - 180;
      const turn = turnStep(this, diff, dt);
      this.heading = (this.heading + turn + 360) % 360;
      return Math.abs(diff - turn);
    };
    // T-4314: how far along the way this frame's speed takes the figure.
    const advance = (dist) => {
      let left = dist;
      while (left > 0 && p.leg < p.pts.length - 1) {
        const a = p.pts[p.leg], b = p.pts[p.leg + 1];
        const len = Math.hypot(b.e - a.e, b.n - a.n);
        const step = Math.min(left, len * (1 - p.t));
        p.t = len > 1e-9 ? p.t + step / len : 1;
        left -= step;
        if (p.t >= 1 - 1e-9) { p.leg += 1; p.t = 0; if (step <= 0 && len > 1e-9) break; }
      }
    };
    const onPath = () => {
      const a = p.pts[Math.min(p.leg, p.pts.length - 1)], b = p.pts[Math.min(p.leg + 1, p.pts.length - 1)];
      this.e = a.e + (b.e - a.e) * p.t;
      this.n = a.n + (b.n - a.n) * p.t;
      this.standY = a.y !== null && b.y !== null ? a.y + (b.y - a.y) * p.t : null;
    };
    // T-4314: the speed it carries in (walkPath sets it: a walk under way handed a new way, or a
    // pause). A way laid on a figure by hand that is already walking is taken at its pace.
    p.v ??= this.pathV != null ? Math.max(0, this.pathV) : this.state === 'walking' ? p.speed ?? this.walkSpeed ?? 1.3 : 0;
    // A stop mid-walk keeps its leg and fractional progress. Use the normal
    // turn rate both to face the point of interest and to rejoin the walk.
    // T-4314: it is not stopped dead: it runs on along its way while it brakes.
    if (p.pauseHeading != null) {
      // (Hailed, pausePath: the head goes first, the body turns once it has all but pulled up,
      // and it stands when it has stopped.)
      if (!p.pauseStand || p.v < PAUSE_TURN_M_S) turnToward(p.pauseHeading);
      this.turnLead = ((p.pauseHeading - this.heading + 540) % 360) - 180;
      p.v = Math.max(0, p.v - TURN_BRAKE_M_S2 * dt);
      if (p.pauseStand && p.v <= 0 && this.state === 'walking') this.setState('standing');
      if (p.v > 0 && p.leg < p.pts.length - 1) {
        const { end } = pathAhead(p, this.e, this.n, 1);
        p.v = Math.min(p.v, brakeSpeed(end));
        advance(p.v * dt);
        onPath();
      }
      this.pathV = p.v;
      this.place();
      return;
    }
    if (p.arrived) {
      // Stood at the end: turn to face where it was asked, then it is done.
      const left = p.endHeading === null ? 0 : turnToward(p.endHeading);
      this.turnLead = p.endHeading === null ? 0 : ((p.endHeading - this.heading + 540) % 360) - 180;
      if (left < 0.5) {
        this.path = null;
        p.onArrive?.(this);
      }
      this.place();
      return;
    }
    const clip = this.body && findClip(this.body.clips, 'walk');
    // T-3472: at the person's own pace (human-gait.js). T-4314: got up to and run down from by
    // the momentum below, not by the gait's first-step pace.
    // T-4320 (H35): `paceK`, slowed looking ahead for someone coming, lowers the pace aimed for; the
    // walk eases down to it at its braking rate rather than stepping to it.
    const pace = (p.speed ?? (this.gait?.bound ? this.gait.speed : clip?.userData?.speed_m_s ?? this.walkSpeed ?? 1.3)) * (this.paceK ?? 1);
    // T-4314: the way ahead, as far as it takes to brake from the speed it is going.
    const ahead = pathAhead(p, this.e, this.n, Math.max(CORNER_LEAD_M, brakeSpeed(0) + (p.v * p.v) / (2 * WALK_BRAKE_M_S2) + 1));
    // Turned into a corner over the step before it (half the turn, at most CORNER_LEAD_MAX_DEG).
    // (Round an arc, the way a little ahead along it: the body turns with its travel.)
    const near = ahead.near;
    let want = roundBearing(p, this.e, this.n) ?? pathBearing(p, this.e, this.n);
    if (near && !near.round && near.d < CORNER_LEAD_M) {
      const u = 1 - near.d / CORNER_LEAD_M;
      want += Math.sign(near.deg) * Math.min(Math.abs(near.deg) / 2, CORNER_LEAD_MAX_DEG) * u * u * (3 - 2 * u);
    }
    const off = turnToward((want + 360) % 360);
    // T-4314: the turn still to come, for the head and chest to lead (human-life.js): to the way
    // past the next corner within TURN_LEAD_LOOK_M, else what is left of this one.
    let coming = pathBearing(p, this.e, this.n);
    if (near && near.d < TURN_LEAD_LOOK_M) coming += near.deg;
    this.turnLead = ((coming - this.heading + 540) % 360) - 180;
    const was = keepOff ? { leg: p.leg, t: p.t, e: this.e, n: this.n, y: this.standY } : null;
    // The speed now: up to pace at the walk's (or run's) rate; never faster than it can brake
    // to each corner's speed and to a stand at the end; and, facing well away from its way,
    // slowed to turn first (at no more than TURN_BRAKE_M_S2).
    const stop = brakeSpeed(ahead.end);
    let cap = Math.min(pace, stop);
    for (const c of ahead.corners) cap = Math.min(cap, brakeSpeed(c.d, pace * cornerSpeed(c.deg)));
    const facing = pace * Math.max(0, Math.cos(Math.min(90, off * 90 / PATH_STAND_TURN_DEG) * Math.PI / 180));
    const target = Math.min(cap, facing);
    if (target > p.v) {
      const run = p.v >= BRAKE_WALK_M_S;
      const rate = run ? RUN_ACCEL_M_S2 : WALK_ACCEL_M_S2, tau = run ? RUN_GATHER_S : 0.2;
      p.v += Math.min(rate * dt, (target - p.v) * (1 - Math.exp(-dt / tau)));
    } else p.v = Math.max(target, p.v - TURN_BRAKE_M_S2 * dt);
    // The planned stop is kept exactly (its profile already brakes at a walk's rate; only a
    // way too short to brake on, handed to a figure at pace, is pulled up harder).
    p.v = Math.min(p.v, stop);
    // A last creep onto a point it has braked into, rather than an endless approach.
    const creep = facing > 0 && ahead.end < 0.02 ? Math.min(ahead.end, 0.05 * dt) / dt : 0;
    this.pathV = p.v;
    advance(Math.max(p.v, creep) * dt);
    onPath();
    // T-4141: a step into a train going by is not taken: they wait for it where they stand.
    if (was && (this.e !== was.e || this.n !== was.n)) {
      let into = false;
      const de = this.e - was.e, dn = this.n - was.n, L = Math.hypot(de, dn) || 1;
      // T-4314: waiting, he sets off again only once a step more is clear, not inching up to it.
      const look = KEEP_OFF_AHEAD_M + (this.waitingFor === 'way' ? KEEP_OFF_RESUME_M : 0);
      into = refusedStep(this.e + (de / L) * look, this.n + (dn / L) * look, was.e, was.n);
      if (into) { p.leg = was.leg; p.t = was.t; this.e = was.e; this.n = was.n; this.standY = was.y; this.pathV = 0; p.v = 0; this.waitingFor = 'way'; this.place(); return; }
      this.waitingFor = null;
    }
    if (p.leg >= p.pts.length - 1) {
      p.arrived = true;
      this.pathV = 0; p.v = 0;
      // T-3553 (the owner, 2026-12-04: children "overlap briefly at the garrison door"): a walk
      // out of a door carries the sill's heights to its end; ended on open ground, where the
      // path's height is the ground's, the figure stands on the ground again. Held at a path
      // height it counted as on a tread, which human-spacing.js never moves, and the next one
      // out of the door walked into it.
      if (this.standY != null && typeof this.heightAt === 'function' && Math.abs(this.standY - this.heightAt(this.e, this.n)) < GROUND_EPS_M) this.standY = null;
      this.setState('standing');
    }
    this.place();
  }

  /** Advance along a walking route at the walk clip's stated ground speed (§ 7: in place). */
  walk(dt) {
    // T-3497: a teamster on foot is led by his team: `tow()` says where he walks this frame
    // ({ e, n, heading }), and the gait reads the ground he covered as it does any walk.
    if (this.tow) {
      const at = this.tow();
      if (at) { this.e = at.e; this.n = at.n; this.heading = at.heading; this.place(); }
      return;
    }
    if (this.path) { this.followPath(dt); return; }
    if (this.state !== 'walking' || !this.route || this.route.length < 2) return;
    const clip = this.body && findClip(this.body.clips, 'walk');
    const speed = this.gait?.bound ? this.gait.speed * this.gait.pace : clip?.userData?.speed_m_s ?? this.walkSpeed ?? 1.3;
    if (this.gait?.bound || clip?.userData?.speed_m_s) this.walkSpeed = speed; // kept for walking on unseen, body or none
    // T-3553 (the owner, 2026-12-04): drawn, a looped route's corners are turned at a walk's turn
    // rate, slowing to turn about where it doubles back, as a path's are (followPath); set straight
    // to each leg, a sentry's beat (Peterson's, Sherror's at the fort) flipped round in one frame.
    // Out of range, nobody sees the turn: on round the corner at once, no time lost (T-3639).
    const near = !!this.inRange;
    // T-4109: a beat walked into a team going by waits for it, as a path does for a train (T-4141).
    const was = keepOff ? { leg: this.leg, t: this.legT, e: this.e, n: this.n } : null;
    let left = speed * (this.paceK ?? 1) * dt;
    if (near) {
      const a = this.route[this.leg], b = this.route[(this.leg + 1) % this.route.length];
      const want = ((Math.atan2(b.local_e - a.local_e, b.local_n - a.local_n) * 180) / Math.PI + 360) % 360;
      const diff = ((want - this.heading + 540) % 360) - 180;
      const turn = turnStep(this, diff, dt);
      this.heading = (this.heading + turn + 360) % 360;
      left *= Math.max(0, Math.cos(Math.min(90, Math.abs(diff - turn) * 90 / PATH_STAND_TURN_DEG) * Math.PI / 180));
    }
    while (left > 0) {
      const a = this.route[this.leg];
      const b = this.route[(this.leg + 1) % this.route.length];
      const len = Math.hypot(b.local_e - a.local_e, b.local_n - a.local_n) || 1e-6;
      const step = Math.min(left, len * (1 - this.legT));
      this.legT += step / len;
      left -= step;
      this.e = a.local_e + (b.local_e - a.local_e) * this.legT;
      this.n = a.local_n + (b.local_n - a.local_n) * this.legT;
      if (!near) this.heading = ((Math.atan2(b.local_e - a.local_e, b.local_n - a.local_n) * 180) / Math.PI + 360) % 360;
      if (this.legT >= 1 - 1e-9) { this.leg = (this.leg + 1) % this.route.length; this.legT = 0; if (near) break; }
      if (step <= 0) break;
    }
    if (was && (this.e !== was.e || this.n !== was.n)) {
      let into = false;
      const de = this.e - was.e, dn = this.n - was.n, L = Math.hypot(de, dn) || 1;
      into = refusedStep(this.e + (de / L) * KEEP_OFF_AHEAD_M, this.n + (dn / L) * KEEP_OFF_AHEAD_M, was.e, was.n);
      if (into) { this.leg = was.leg; this.legT = was.t; this.e = was.e; this.n = was.n; this.waitingFor = 'way'; this.place(); return; }
      this.waitingFor = null;
    }
    this.place();
  }

  /**
   * One frame. `camera` is a three.js camera (or anything with a world `position`).
   * Returns false when no visible figure update was needed.
   */
  update(dt, cameraPosition, visualDt = dt) {
    if (this.disposed) return false;
    const T = this.timing;
    if (this.indoors) { if (this.garments) this.releaseGarments(); this.emotion.release(); this.root.visible = false; this.inRange = false; this.stowTaskThings(); return false; }
    this.recheck -= dt;
    this.clock += dt;
    // T-3481: a figure on a looped route walks it out of range too, so she comes round again.
    // T-3497: a towed teamster is put beside his team first, so his range is read where he is.
    const e0 = this.e, n0 = this.n, h0 = this.heading;
    // T-4320: the step aside human-spacing.js gave since the last frame (it runs after this).
    const dsE = (this.spaceE ?? 0) - (this.spaceWas?.[0] ?? this.spaceE ?? 0), dsN = (this.spaceN ?? 0) - (this.spaceWas?.[1] ?? this.spaceN ?? 0);
    (this.spaceWas ??= [0, 0])[0] = this.spaceE ?? 0; this.spaceWas[1] = this.spaceN ?? 0;
    // Requested trips and doorway approaches must finish beyond drawing range too.
    // They keep only their logical position/path; meshes and animation still stay culled.
    const walkedAway = !!this.tow || (!this.inRange && (!!this.route || !!this.path));
    if (walkedAway) {
      this.walk(dt);
      // A path's arrival may enter a building or retire a lazy resident. Do not
      // immediately make that person visible again if the visitor has approached.
      if (this.indoors || this.disposed) return false;
    }
    // T-3553: getting up off the ground goes on out of range too, so the run it holds starts.
    const risenAway = !this.inRange && !!this.posture?.motion;
    if (risenAway) this.stepPosture(dt);
    if (!this.inRange && this.recheck > 0) return false;
    this.distance = cameraPosition.distanceTo(this.root.position);
    // (`current` only while drawn: out of range the body kept is not drawn, T-3553.)
    // T-4291 (H05): under the people's Ultra budget the level Full would draw is kept beside the
    // one drawn, on Full's own bands and hysteresis, and taken back when Ultra goes, so Full's
    // figure returns exactly: one inside Full's band margin (Christine Nelson at 28.55 m, held at
    // her coarser level coming in) would otherwise keep the finer level Ultra gave her. A level
    // drawn only for Ultra is noted, and let go once Ultra is off (prune), not parked.
    const ownBands = peopleLodBands(this.tier);
    let current = this.inRange ? this.lod : -1;
    if (ownBands) this.fullLod = chooseHumanLod(this.distance, this.tier, this.fullLod ?? current, this.instance.lod);
    else if (this.fullLod != null) { current = this.inRange && this.fullLod >= 0 ? this.fullLod : -1; this.fullLod = null; }
    let lod = chooseHumanLod(this.distance, this.tier, current, this.instance.lod, ownBands);
    // T-4325. An interim can arrive just inside the close band while the
    // full body is already being fitted. Applying the interim's approach
    // margin would request a coarser model, then build the same close body
    // twice. Keep the active request only while still inside its band.
    if (current >= 0 && current === this.interim && this.wanted === 0 && lod > 0 &&
        chooseHumanLod(this.distance, this.tier, -1, this.instance.lod, ownBands) === 0) lod = 0;
    // T-4293: a tour's speaker about to speak (human-approach.js `speech`) is drawn at the nearest
    // level once it is prepared for them, not built again at each coarser band on the way in.
    if (lod > 0 && this.approach?.speech) {
      const nearest = (HUMAN_TIERS[this.tier] ?? HUMAN_TIERS.full)[0];
      if (nearest < lod && (this.lod === nearest || this.parked.get(nearest)?.prefetched)) lod = nearest;
    }
    if (ownBands && lod >= 0 && lod !== this.fullLod) (this.ultraLods ??= new Set()).add(lod);
    else this.ultraLods?.delete(lod);
    this.inRange = lod >= 0;
    if (this.parked.size) this.prune(!this.inRange);
    if (!this.inRange) {
      if (this.garments) this.releaseGarments();
      this.emotion.release();
      this.root.visible = false;
      this.stowTaskThings();
      this.visualIdleBody = null;
      this.recheck = RECHECK_S;
      return false;
    }
    this.counters.updates++;
    this.root.visible = !!this.body;
    // If we returned to the close-up before the distant model arrived, let
    // the queued job see it is stale. A late swap would flash a coarse face.
    if (lod === this.lod && this.wanted > lod) this.wanted = lod;
    else if (lod !== this.lod && lod !== this.wanted) this.setLod(lod).catch(() => {});
    if (!this.body && this.interim == null) this.interimFor(lod);
    if (!walkedAway) this.walk(dt);
    // T-3472: the ground covered this frame, which is what the gait's phase advances by.
    // T-3553 (the owner, 2026-12-04): turning where it stands on a walk (to a new leg, a corner
    // doubled back), a figure stepped round on frozen legs; the turn's ground is a foot's
    // circle about the body, so the feet keep stepping as it comes round.
    const turned = this.state === 'walking' && Number.isFinite(h0) ? Math.abs(((this.heading - h0 + 540) % 360) - 180) * (Math.PI / 180) : 0;
    // T-4320: walking, the ground the feet cover is the drawn body's (the walk's, and the step aside
    // human-spacing.js gave since last frame, turned toward: `steer`), never more than a stride's worth more.
    const walkMoved = Math.hypot(this.e - e0, this.n - n0);
    // T-4322 (H37): and never so much more that the gait reads a run (human-gait.js RUN.toWalk) the
    // walk itself is not going at. Steps aside summed over a frame (one for the visitor, one to give
    // way, one apart from a party coming by) came to 2-3.5 m/s on top of the walk: the feet were
    // put into a run's stride, a foot kicked up 0.3-0.5 m off the walk by a boy walking at 1.3 m/s.
    // (What is not counted here is still carried with the planted feet as a push, human-gait.js.)
    const moved = this.state === 'walking' && this.standY == null && (dsE || dsN)
      ? Math.min(walkMoved + 3 * dt, Math.hypot(this.e - e0 + dsE, this.n - n0 + dsN), Math.max(walkMoved, PUSH_READ_M_S * dt)) : walkMoved;
    this.animTurned = (this.animTurned || 0) + Math.max(0, turned * TURN_STEP_M - moved);
    const b = this.body;
    this.stepTask(dt);
    if (this.posture) { if (!risenAway) this.stepPosture(dt); this.place(); }
    // T-4315 (H30): stopped while still easing off a step (the Pullman groom's walk ends a metre
    // past the court's edge), the root keeps settling onto what it stands on, not on its next walk.
    else if (this.stepped?.off && this.state !== 'walking') this.place();
    if (!b) { this.visualIdleBody = null; this.animTurned = 0; return true; }
    if (this.garments && this.distance >= 5 && this.personId !== 'visitor:you') this.releaseGarments();
    const every = animateEvery(this.distance, this.tier);
    // T-3639: past 30 m a figure is posed every second or third frame, with the time between.
    // T-4318. A moving Full walker can return to the shared mesh at
    // the next sort. Allow 120 Hz to pose at 60 Hz, avoiding the
    // alternating skips that a cutoff exactly at 60 Hz would cause.
    // Keep a margin under 5% of a stride for a changing speed or turn.
    const routePoseDue = every > 1 && this.routeWalker && this.tier === 'full' && this.state === 'walking' &&
      (dt + (this.animDt || 0) >= 1 / 75 ||
        moved + (this.animMoved || 0) + (this.animTurned || 0) >= 0.035 * (this.gait?.strideNow || 1));
    // T-4325: outside the camera's view, by the time since the last pose; back in it, or in a body
    // not posed yet, at once.
    const unseen = this.unseen === true, seenAgain = !unseen && this.unseenS != null;
    if (unseen) this.unseenS = (this.unseenS ?? hashPhase(`${this.id}:unseen`) * UNSEEN_POSE_S) + dt;
    const poseNow = this.distance < (this.animateM ?? ANIMATE_M) &&
      (unseen ? this.unseenS >= UNSEEN_POSE_S || !b.posed : seenAgain || every === 1 || (this.needsWalkPose && this.state === 'walking') ||
        (this.animTurn = (this.animTurn | 0) + 1) % every === 0 || routePoseDue);
    if (this.distance < (this.animateM ?? ANIMATE_M) && !poseNow) {
      const naturalStanding = this.state === 'standing' && this.clipName === 'idle_natural_v1' && !b.oneShot;
      const idleDt = Number.isFinite(visualDt) && visualDt >= 0 ? visualDt : 0;
      this.animDt = (this.animDt || 0) + (naturalStanding ? (this.visualIdleBody === b ? idleDt : 0) : dt);
      this.animMoved = (this.animMoved || 0) + moved;
      // T-4314: and which way, so the gait tells the walk from a push (human-spacing.js).
      this.animWalkE = (this.animWalkE || 0) + (this.e - e0); this.animWalkN = (this.animWalkN || 0) + (this.n - n0);
      this.counters.strided = (this.counters.strided ?? 0) + 1;
    } else if (poseNow) {
      this.needsWalkPose = false;
      this.unseenS = unseen ? 0 : null;
      b.posed = true;
      const naturalStanding = this.state === 'standing' && this.clipName === 'idle_natural_v1' && !b.oneShot;
      const idleDt = Number.isFinite(visualDt) && visualDt >= 0 ? visualDt : 0;
      const clipDt = (naturalStanding ? (this.visualIdleBody === b ? idleDt : 0) : dt) + (this.animDt || 0);
      const stepped = moved + (this.animMoved || 0);
      this.animDt = 0; this.animMoved = 0;
      const walkE = (this.animWalkE || 0) + (this.e - e0), walkN = (this.animWalkN || 0) + (this.n - n0);
      this.animWalkE = 0; this.animWalkN = 0;
      // T-4325: each pass's time, read only while a measurement runs (`T.lap`), and the pose
      // layers' option bags refilled in place rather than made anew for every figure every frame.
      let t = T ? T.now() : 0;
      const P = this.poseArgs ??= { gait: { state: '', root: null, moved: 0, turned: 0, carried: null, posed: false },
        life: { state: '', root: null, viewer: null, gait: null, posture: null, naturalStanding: false, busy: false, basket: false },
        face: { near: false, distance: 0, mouth: null, reply: null },
        hands: { state: '', root: null, viewer: null, gait: null, sink: 0, posed: 0, plant: null, task: null, cloth: null, grasp: false, lap: 0 },
        skirt: { state: '', root: null, gait: null, seat: null, windX: 0, windZ: 0 } };
      // T-3553: the bones as the body was made, before anything poses it (mendBones).
      b.rest ??= restBones(b.scene);
      // T-4325 (H40): its matrices made again only where a bone, or the figure, moved (human-world-matrices.js).
      if (!b.worldKept) { rememberWorldMatrices(b.scene); rememberWorldMatrix(this.root); rememberWorldMatrix(this.root.parent); b.worldKept = true; }
      // T-3754: life's last frame taken back first, so the gait finds its own (a seated pelvis).
      // (T-4315: and before it, the stander's feet the gait set on the ground over the life layer.)
      if (this.gait?.bound && !b.oneShot) this.gait.unstand?.();
      if (this.life?.bound && !b.oneShot) this.life.unwind?.();
      this.joints?.unwind();
      b.mixer.update(clipDt);
      // The walk first (pelvis and legs), then life and the arms over it, reading its phase.
      const gait = this.gait?.bound && !b.oneShot ? this.gait : null;
      if (gait) {
        const g = P.gait; g.state = this.state; g.root = this.root; g.moved = stepped; g.turned = this.animTurned || 0; g.carried = this.carried ?? null;
        // The 1812 wagon carries seated passengers between updates. Their hips rest on the seat,
        // so the gait must not plant their feet on the road and shuffle after the moving wagon.
        g.posed = this.posture?.frame?.w > 0 || (this.posture?.w > 0 && POSTURES[this.posture.kind]?.planted === 'seat');
        g.ground = this.footGround();
        // T-4316 (H31): what the person carries (the life layer's: its share of their mass), for the walk.
        g.load = this.life?.bound ? this.life.load : null;
        // T-4314: the ground walked, as a world vector (the layer's frame may be turned).
        g.way = enuDelta(this.root.parent, walkE, walkN, g.way ?? new THREE.Vector3());
        gait.apply(clipDt, g); this.carried = null; g.carried = null;
      }
      this.animTurned = 0;
      // Only the person being addressed has a performance. Read it once
      // before the gaze, the face and the hands to keep all on the same beat.
      const reply = this.conversation?.advance(clipDt) ?? null;
      // Life rides the clip's own clock, so a held clip holds it too.
      if (this.life?.bound && !b.oneShot) {
        const l = P.life; l.state = this.state; l.root = this.root; l.viewer = cameraPosition; l.gait = gait; l.posture = this.posture;
        // T-4560. An authored idle has motion of its own. Leave room for
        // fixed grips and planted wrists when adding shoulder movement.
        l.naturalStanding = naturalStanding;
        l.reply = reply;
        l.basket = !!this.actions?.basket;
        l.busy = !!((reply && this.handsOn) || this.taskState?.kind || (this.actions?.carrying && !l.basket) || this.actions?.held || this.posture?.w || this.posture?.frame?.w);
        l.lead = this.path ? this.turnLead ?? 0 : 0;
        // T-4314: how fast it is turning (turnStep), for the lean into a corner.
        l.turnRate = this.turnAt != null && this.clock - this.turnAt < 0.1 ? this.turnV ?? 0 : 0;
        this.life.apply(clipDt, l); l.viewer = null; l.posture = null;
      }
      // T-4315 (People H30): a stander's feet on the ground under each (a bank, a kerb), over the life
      // layer; where the way's height is not the ground query's, on his deck's plane if he stands on
      // one (fleet-helm.js: the river bed's slope under her is not her deck's), else not at all.
      if (gait) gait.stand?.(clipDt, this.footBias ? this.deckGround() : P.gait.ground);
      if (T) t = T.lap('skeleton', t);
      if (!this.expressionPool) this.emotion.setPool(standaloneExpressionPool(this.tier));
      const stillFace = this.posture && POSTURES[this.posture.kind]?.still;
      const f = P.face;
      f.near = this.distance < EXPRESSION_M && !stillFace && !humanHoldsEye(this.root, cameraPosition, expressionEye);
      f.distance = this.distance; f.mouth = this.actions?.mouth ?? b.scene.userData?.chiMouth ?? null;
      // T-4292: a voice (street talk, a host, a jaunt's speaker) ranks this face's sharp page ahead of
      // nearer silent ones (photo-face-pages.js); human-skin.js reads the mark as the head is drawn.
      b.scene.userData.chiSpeaking = this.distance < EXPRESSION_M && (f.mouth?.state?.().said ?? null) !== null;
      f.reply = reply;
      this.emotion.apply(clipDt, f); f.mouth = f.reply = null;
      if (T) t = T.lap('expression', t);
      if (this.actions?.bound && !b.oneShot) {
        // T-3553: kneeling or seated, the hands reach from where the body is, and leave their standing poses.
        const posed = this.posture ? (this.posture.frame ? this.posture.frame.w : this.posture.w) : 0;
        const h = P.hands; h.state = this.state; h.root = this.root; h.viewer = cameraPosition; h.gait = gait; h.sink = this.life?.sink ?? 0; h.posed = posed;
        h.reply = reply;
        h.plant = this.planted(); h.task = this.taskHands();
        h.cloth = this.skirt?.bound && this.distance < CLOTH_HANDS_M * pixelScale ? this.skirt.depth : null; h.grasp = this.distance < CLOTH_HANDS_M * pixelScale;
        // T-4718: sat on a seat in a skirt, the free hands rest on the lap (human-actions.js LAP_HANDS).
        const sat = this.posture && !this.posture.task && !this.posture.motion && SEAT_REACH[this.posture.kind] > 0;
        h.lap = sat && this.skirt?.bound ? posed : 0;
        this.actions.apply(clipDt, h); h.viewer = null; h.plant = null; h.task = null; h.cloth = null;
        if (this.actions.takeNod()) {
          this.life?.nod(); this.emotion.greet();
          // T-4322 (H37): a greeting given to the visitor is given looking at them.
          const aim = this.actions.takeGreetAim?.();
          if (aim) this.life?.attend?.(aim, 1.7);
        }
      }
      if (T) t = T.lap('skeleton', t);
      // Last, the skirt over wherever the legs went.
      if (this.skirt?.bound) {
        // T-3553 round 10: sat on a seat by a posture, the cloth drapes on the seat (human-skirt.js SEAT_REACH).
        const k = P.skirt; k.state = this.state; k.root = this.root; k.gait = gait;
        k.seat = this.posture && !this.posture.task && !this.posture.motion && this.posture.w > 0 ? this.seatEdges ?? this.posture.kind : null;
        setHemWind(k, this);
        this.skirt.apply(clipDt, k); k.gait = null;
        if (T) t = T.lap('cloth', t);
      }
      // T-4329 (H44): the tools into the hands after the skirt, so the guard that keeps a tool out
      // of the cloth (keepToolOut, keepThingOut) reads this frame's skirt, not the last one's: laid
      // before it, an axe at a frock coat's side went 1-5 cm into the skirts for a frame or two each
      // stride (tools/qa_people_motion_cpu.mjs). The skirt reads only the legs and the root, never
      // the tools or the hands.
      if (this.taskState?.kind) this.placeTaskThings(clipDt);
      // T-4306: a wrist keeps only its share of a turn about the forearm; the hand stays put.
      if (this.joints?.bound) this.joints.apply();
      // T-3553: and nothing any layer did leaves a bone that is not a number (a limb drawn nowhere).
      const mended = mendBones(b.rest);
      if (mended) this.counters.mended = (this.counters.mended ?? 0) + mended;
      if (T) t = T.lap('skeleton', t);
      if (this.garmentPool) this.moveGarments(clipDt);
      if (T) T.lap('cloth', t);
      this.visualIdleBody = naturalStanding ? b : null;
      this.counters.animated++;
    } else { this.visualIdleBody = null; this.animTurned = 0; this.emotion.release(); }
    if (this.distance < FACE_M && b.faces.length) {
      const tf = T ? T.now() : 0;
      // A deterministic blink, so a near face is alive and a still one is a choice: the
      // life layer's irregular one (T-3402) where it is bound, else every 4 s.
      this.blinkClock += dt;
      const t = this.blinkClock % 4;
      // T-3493: an older face's upper lids rest a little lower (restingLid), and blink from there.
      const rest = this.variation?.photoFace?.eyes?.lid_rest ?? restingLid(this.variation?.age);
      const still = this.posture && POSTURES[this.posture.kind]?.still ? this.posture.w : 0;
      const naturalBlink = this.life?.bound ? this.life.blink : t < 0.15 ? Math.sin((t / 0.15) * Math.PI) : 0;
      const blink = this.emotion.composeBlink(naturalBlink, rest + (this.life?.bound && !b.oneShot ? this.life.lidFollow : 0));
      const w = still > 0 ? Math.max(still, blink) : blink;
      this.blinkFace(w);
      this.counters.faced++;
      if (T) T.lap('expression', tf);
    }
    this.applyCosts();
    return true;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.conversation?.end(); this.conversation = null;
    this.emotion.dispose();
    this.dropTaskThings();
    this.hairBudget?.unregister(this);
    this.hairBudget = null;
    this.wanted = -1;
    if (this.body) this.teardown(this.body);
    this.prune(true);
    this.skirt?.dispose?.();
    this.skirt = null;
    this.visualIdleBody = null;
    this.body = null;
    this.root.removeFromParent();
  }
}

/**
 * T-3553 (the owner, 2026-12-05, a man in 1871 with his right arm, shoulder and coat sleeve gone:
 * "this person lost their arm make sure that does not happen anywhere"): every bone of a body as it
 * was made, so a pose layer (gait, life, arms, tools, a fight, the skirt) that ever leaves one with a
 * turn, place or size that is not a number (NaN or infinite: every point skinned to it, and to the
 * bones below it, is then drawn nowhere) cannot leave the limb missing. mendBones puts such a bone
 * back as made and returns how many it put back (HumanActor.counters.mended); the clip and the
 * layers pose it again from there on the next frame. A few sums a bone a posed frame.
 */
export function restBones(scene) {
  const out = [];
  scene?.traverse((o) => { if (o.isBone) out.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone()]); });
  return out;
}
export function mendBones(rest) {
  let n = 0;
  // T-4325: indexed, not destructured through iterators, for every bone of every posed figure.
  for (let i = 0, rows = rest ?? []; i < rows.length; i++) {
    const row = rows[i], o = row[0], p = row[1], q = row[2], s = row[3];
    const P = o.position, Q = o.quaternion, S = o.scale;
    if (Number.isFinite(P.x + P.y + P.z + Q.x + Q.y + Q.z + Q.w + S.x + S.y + S.z)) continue;
    P.copy(p); Q.copy(q); S.copy(s); n++;
  }
  return n;
}

/** A stable 0-1 phase from an id, so the same figure blinks at the same moment on every load. */
function hashPhase(id) {
  let h = 2166136261;
  for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

/**
 * THE ENGINE. A group of actors with update, pick, select, approach and dispose.
 *
 * Events (an EventTarget): `select` and `hover` with { personId, instanceId, state, opens },
 * `approach` and `leave` when the visitor crosses an actor's interaction.radius_m, and `open`
 * when a selection or an approach asks for the person's resident card (`opens:
 * resident_card`). Nothing here is a conversation: L1 allows no invented dialogue, and the
 * card is the person record's own.
 */
export function createHumanLayer({ assetBase, assets = null, heightAt = () => 0, tier = 'full', clipLibrary = [], prepare = null, sceneId = null, maxTextureSize = null } = {}) {
  const hairBudget = new HairBudget();
  const garmentPool = new Set();
  const expressionPool = createExpressionPool({ detail: tier, maxTextureSize });
  const group = new THREE.Group();
  group.name = 'humans';
  const events = new EventTarget();
  const actors = new Map();
  // A vehicle temporarily owns a person's depiction, never a second copy in town.
  const withheld = new Map();
  let disposed = false;
  const store = assets ?? createHumanAssets({ assetBase, sceneId, cloth: createClothPool({ tier }) });
  const raycaster = new THREE.Raycaster();
  const eyeProbe = new THREE.Vector3();
  // T-4325: the eye each frame is read into this one vector, not a new one a frame.
  const eyeAt = new THREE.Vector3(), view = createUnseen();
  // T-4293 (H07): the camera's track, for who it is about to meet (human-approach.js): the build
  // order's rank, and the levels prepared ahead (on the tiers in PREFETCH_TIERS).
  // T-4291 + T-4293: on Ultra a level is prepared ahead by the people's own bands, as it is drawn.
  const meet = createApproachPlanner({ choose: (d, t, c, p) => chooseHumanLod(d, t, c, p, peopleLodBands(t)), tiers: PREFETCH_TIERS, max: PREFETCH_MAX, busy: () => buildQueue.length > PREFETCH_IDLE });
  // T-4293 (the 1871 Mac check, 2026-12-24): figures this layer makes but does not stand or
  // update itself (crowd-walkers.js, the street crowd's walkers made whole near the visitor), met
  // all the same: ranked in the build order by what the camera is about to meet, and prepared
  // ahead, as the layer's own are. Their owner updates them; each is let go when disposed.
  const guests = new Set();
  // T-4325: the per-pass clock (createPeopleTiming) while a measurement runs (layer.measure).
  let timing = null;
  const near = new Set();
  let hovered = null;
  // T-3439: Settings › Show › People. Hidden, nobody is drawn, updated, loaded or picked,
  // a seated driver included (his vehicle owns him, so only his root is hidden).
  let shown = true;
  // T-3495: a jaunt's hold on the everyday people. null, nobody is held; a Set, only the
  // people it names (by person id or instance id) are drawn, advanced, met or picked.
  let keep = null;
  // T-3553 (the owner, 2026-11-16: "make sure there are people present ... in scene of jaunt
  // all eras"): at a stop with no stage or hosts of its own, the town's own people about its
  // stand stay in it (`area`: { e, n, r }, local ENU metres), going about their day; only those
  // further off are held.
  let area = null;
  // T-3553 (the owner, 2026-11-29: people on a jaunt "disappearing and reappearing"): a plain
  // stop's area is OPEN (`open`), the whole town kept, so nobody vanishes for walking past a ring
  // about the stand; and a figure drawn when a hold falls on it is never taken out of sight
  // (`stay`): it is held only once it is indoors or out of its drawing range.
  const inArea = (e, n) => !!area && (area.open || (Number.isFinite(e) && Number.isFinite(n) && Math.hypot(e - area.e, n - area.n) <= area.r));
  const kept = (a) => !keep || !!a.stay || keep.has(a.personId) || keep.has(a.id) || inArea(a.e, a.n);
  /** T-3553: whether `a` is in sight now (drawn, out of doors), so a hold falling on it lets it be. */
  const inSight = (a) => !!a.root?.visible && !!a.inRange && !a.indoors && !a.disposed;
  const hide = (a) => {
    if (a.garments) a.releaseGarments();
    a.emotion.release();
    a.root.visible = false;
    a.stowTaskThings?.();
    if (near.delete(a)) emit('leave', a);
    if (hovered === a) hovered = null;
  };

  const detail = (actor) => ({
    personId: actor.personId, instanceId: actor.id, state: actor.state,
    opens: actor.instance.interaction?.opens ?? 'none', person: actor.person,
    identityKind: actor.identity.kind, profileId: actor.identity.profile?.id ?? null, role: actor.identity.role,
    roleCard: humanRoleCard(actor.identity, actor.instance),
  });
  const emit = (type, actor, extra = null) => events.dispatchEvent(new CustomEvent(type, { detail: extra ? { ...detail(actor), ...extra } : detail(actor) }));

  const layer = {
    group,
    events,
    assets: store,
    scheduleCrowdBody(distance, run) {
      return queueBuild({ get distance() { return distance(); }, get timing() { return timing; } }, run, true);
    },
    on(type, fn) { events.addEventListener(type, (ev) => fn(ev.detail)); return layer; },
    get count() { return actors.size + [...withheld.values()].filter(t => t.externalActor).length; },
    get actors() { return [...actors.values(), ...[...withheld.values()].map(t => t.externalActor).filter(Boolean)]; },
    get(personId) { return actors.get(personId) ?? (personId ? layer.actors.find((a) => a.id === personId || a.personId === personId) : null) ?? null; },
    // External depictions remain addressable for People/Find, but their vehicle
    // alone advances, places and chooses the LOD of the seated body.
    external(personId) { return withheld.get(personId)?.externalActor ?? null; },
    /**
     * T-3553 (owner, 2026-11-30, 1729 Prairie: Henry Windish drawn in shards by the steps, and
     * still there after the others walked away): true while `personId` is handed to a vehicle
     * (withhold), a coachman on his box. Their day's place out of doors is not theirs then.
     */
    transferred(personId) { return !!personId && withheld.has(personId); },

    /**
     * T-3553: the drawn figures about (e, n) whose bodies reach the heights y0..y1, as
     * standing discs `{ e, n, r, id }` in local ENU. Only the layer's own, on foot or seated:
     * a driver on his box goes with his vehicle. `reach` is a box half-width, metres.
     */
    /** T-4141: what the walkers keep off, `(e, n) => boolean` (a train going by), or null. */
    setKeepOff(fn) { return setHumanKeepOff(fn); },

    bodiesNear(e, n, reach = 2.5, y0 = -Infinity, y1 = Infinity) {
      const out = [];
      if (!shown || disposed) return out;
      for (const a of actors.values()) {
        if (a.disposed || a.indoors || !a.inRange || !a.body || !kept(a)) continue;
        const p = a.root.position, be = p.x, bn = -p.z;
        if (Math.abs(be - e) > reach || Math.abs(bn - n) > reach) continue;
        if (p.y > y1 || p.y + BODY_TALL_M < y0) continue;
        out.push({ e: be, n: bn, r: BODY_R_M, id: a.id });
      }
      return out;
    },

    /**
     * T-3553: not drawn this frame, any figure whose body holds the eye (a world point).
     * Call after everything that moves figures or the camera, before the draw; each figure's
     * own update draws it again next frame. Returns how many were hidden.
     */
    hideAtEye(eye) {
      let hid = 0;
      if (!shown || disposed || !eye) return hid;
      for (const a of layer.actors) {
        if (a.disposed || !a.root.visible) continue;
        // The same predicate prevents expression admission on the following frames;
        // a hidden first-person body must not repeatedly prepare and discard a face.
        if (!humanHoldsEye(a.root, eye, eyeProbe)) continue;
        a.emotion?.release();
        a.root.visible = false;
        hid++;
      }
      return hid;
    },

    get shown() { return shown; },
    /** T-3439: show or hide every figure, drivers on their seats included. */
    setShown(on) {
      shown = on !== false;
      expressionPool.configure(shown ? { detail: tier } : { maxHeads: 0 });
      group.visible = shown;
      for (const token of withheld.values()) if (token.externalActor?.root) token.externalActor.root.visible = shown;
      if (!shown) {
        for (const a of near) emit('leave', a);
        near.clear();
        hovered = null;
      }
      return shown;
    },

    /**
     * T-3495: hold the everyday people out of the scene while a jaunt is under way, but for
     * `ids` (the people its stop calls for). Drivers on their seats belong to their vehicles
     * and are not held. Settings › Show › People stays the master switch: hidden there,
     * nobody is drawn, held or not.
     */
    holdCrowd(ids = [], { area: about = null } = {}) {
      keep = new Set(Array.from(ids ?? [], String));
      area = about && [about.e, about.n, about.r].every(Number.isFinite) && about.r > 0
        ? { e: about.e, n: about.n, r: about.r, structure: typeof about.structure === 'string' ? about.structure : null, open: !!about.open } : null;
      for (const a of actors.values()) {
        if (!kept(a) && !a.areaHeld && inSight(a)) a.stay = true;
        a.areaHeld = !kept(a);
        if (!a.areaHeld) { a.recheck = 0; continue; }
        hide(a);
      }
      return keep.size;
    },
    /** T-3495: give every held figure back to the scene. */
    releaseCrowd() {
      if (!keep) return false;
      keep = null; area = null;
      for (const a of actors.values()) { a.recheck = 0; a.areaHeld = false; a.stay = false; }
      return true;
    },
    /** T-3495: the person ids a jaunt keeps, or null when nobody is held. */
    get crowdKept() { return keep ? [...keep] : null; },
    /** T-3553: the stand whose neighbourhood a jaunt keeps ({ e, n, r, structure }), or null. */
    get crowdArea() { return keep && area ? { ...area } : null; },
    /** T-3553: whether the jaunt lets person `id`, at (e, n), be about: true with nobody held. */
    keeps(id, e = NaN, n = NaN) { return !keep || keep.has(String(id)) || inArea(e, n); },
    /** T-3495: whether a jaunt is holding this figure out of the scene. */
    // T-3557: and a standing figure whose person a vehicle has taken (withhold: a coachman on
    // his box, Mr. Glessner in his cab) is held too: not drawn, advanced, met or asked for.
    isHeld(actor) { return !!actor && ((actors.has(actor.id) && !kept(actor)) || [...withheld.values()].some(t => t.actor === actor)); },

    /** Stand one figure in the group. Refuses a second instance of one person (§ 11). */
    add(instance, { person = null, profile = null, identity: validatedIdentity = null, variationRecord = null } = {}) {
      if (disposed || actors.has(instance.id) || (instance.person_id
          && (layer.get(instance.person_id) || withheld.has(instance.person_id)))) {
        throw new Error(`humans: ${instance.person_id} already stands in this scene`);
      }
      const identity = validatedIdentity ?? (instance.anonymous_profile_id
        ? resolveHumanIdentity(instance, { profiles: profile ? [profile] : [] })
        : { kind: 'person', personId: instance.person_id, person, profile: null, role: null });
      const actor = new HumanActor({ instance, person, identity, variationRecord, assets: store, heightAt, clipLibrary, tier, prepare, hairBudget, garmentPool, expressionPool });
      actor.timing = timing;
      // The layer owns this placement. Vehicle and guest actors have
      // different ranges of motion and keep their own bounds.
      actor.streetFigure = true;
      actors.set(instance.id, actor);
      group.add(actor.root);
      return actor;
    },

    /** T-3497: a figure made as this layer makes its own (its looks, clips, ground and
     * tier) but not stood in it: a vehicle's teamster on foot, whom the vehicle advances. */
    createActor(instance, { person = null, identity = null, variationRecord = null } = {}) {
      if (disposed) throw Error('humans: layer disposed');
      const id = identity ?? { kind: 'person', personId: instance.person_id, person, profile: null, role: null };
      const actor = new HumanActor({ instance, person: person ?? id.person ?? null, identity: id, variationRecord, assets: store, heightAt, clipLibrary, tier, prepare, hairBudget, garmentPool, expressionPool });
      actor.timing = timing;
      return actor;
    },

    /** Transfer only the standing depiction; the vehicle owns its seated actor.
     * Detaching its root AND update/pick entry prevents the next frame drawing it again.
     * The release restores the exact original actor, or retires it with a disposed layer.
     */
    withhold(personId, { instanceId = null, externalActor = null } = {}) {
      if (disposed || !personId || withheld.has(personId)) throw Error('humans: person already transferred or layer disposed');
      if (externalActor && (externalActor.personId !== personId
          || (instanceId && externalActor.id !== instanceId))) throw Error('humans: external driver identity differs');
      const actor = layer.get(personId);
      if (actor && instanceId && actor.id !== instanceId) {
        // In 1904 a household member can step outside before the carriage
        // arrives. Only a generated seat for that same resident may take over.
        const fromHouse = actor.instance?.scene === '1904' && actor.personId === personId
          && actor.id === `hi_inside_${personId}` && instanceId.startsWith('hi_driver_')
          && externalActor?.instance?.scene === '1904' && externalActor.instance.behaviour?.state === 'seated';
        if (!fromHouse) throw Error('humans: transferred instance differs from the driver');
      }
      const parent = actor?.root.parent ?? null;
      const visible = actor?.root.visible;
      const token = { actor, externalActor, release: null };
      withheld.set(personId, token);
      if (externalActor?.root && !shown) externalActor.root.visible = false;
      if (actor) {
        actor.emotion?.release();
        actors.delete(actor.id); near.delete(actor);
        if (hovered === actor) hovered = null;
        actor.root.removeFromParent();
      }
      let released = false;
      token.release = () => {
        if (released) return;
        released = true;
        if (withheld.get(personId) !== token) return;
        withheld.delete(personId);
        if (!actor) return;
        if (disposed || actor.disposed) { actor.dispose(); return; }
        actors.set(actor.id, actor);
        actor.tier = tier; actor.recheck = 0; actor.root.visible = visible && kept(actor);
        (parent ?? group).add(actor.root);
      };
      return token.release;
    },

    remove(id) {
      const a = actors.get(id) ?? layer.get(id);
      if (!a) return false;
      // The vehicle alone retires its seated actor; release the transfer first.
      if ([...withheld.values()].some(token => token.externalActor === a)) return false;
      actors.delete(a.id);
      near.delete(a);
      if (hovered === a) hovered = null;
      a.dispose();
      return true;
    },

    /** T-3553: the detail tier the figures are drawn at now. */
    get tier() { return tier; },

    /** T-3553: dress everyone for `season` (summer, spring, fall, winter). */
    setSeason(season) {
      if (typeof season !== 'string' || season === dressSeason) return false;
      dressSeason = season;
      for (const a of actors.values()) a.redress();
      return true;
    },
    get season() { return dressSeason; },

    setTier(next) {
      if (!HUMAN_TIERS[next]) return false;
      tier = next;
      expressionPool.configure(shown ? { detail: next } : { detail: next, maxHeads: 0 });
      for (const a of actors.values()) { a.tier = next; a.recheck = 0; }
      return true;
    },

    /**
     * One frame for every actor. `visitor` (local ENU {e, n}, the walker) is what crosses an
     * interaction radius; it defaults to the camera's ground position.
     */
    update(dt, camera, visitor = null, visualDt = dt) {
      if (!shown || !hairBudget.actors.size) return;
      const T = timing, t0 = T ? T.now() : 0;
      const eye = camera.getWorldPosition ? camera.getWorldPosition(eyeAt) : camera.position;
      const ve = visitor ? visitor.e : eye.x;
      const vn = visitor ? visitor.n : -eye.z;
      // T-4293: where the camera is going, and which way it looks.
      meet.frame(dt, camera, eye, tier);
      view.aim(camera, eye);
      for (const a of actors.values()) {
        // T-3553: one who walks out of a stop's neighbourhood is held; one who walks in is drawn.
        // T-3553: one drawn as it walks out of a stop's neighbourhood walks on (`stay`) until it
        // is indoors or out of range; only then is it held.
        if (!kept(a)) {
          if (!a.areaHeld && inSight(a)) a.stay = true;
          else { if (!a.areaHeld) { a.areaHeld = true; hide(a); } continue; }
        }
        if (a.areaHeld) { a.areaHeld = false; a.recheck = 0; }
        a.unseen = view.unseen(a.root.position);
        a.update(dt, eye, visualDt);
        // T-4323: the ground under them, every figure drawn: a contact shade at the feet, and the
        // sun's shadow of a body that is not casting into the shadow map (figure-contact.js).
        layFigure(a);
        // T-4293: this figure against the camera's predicted path (its place in the build order),
        // and whether a nearer level should be prepared before the camera arrives.
        meet.actor(a);
        if (a.stay && keep && !inSight(a)) a.stay = false;
        const r = a.instance.interaction?.radius_m;
        if (!r || !a.inRange) continue;
        const inside = Math.hypot(a.e - ve, a.n - vn) <= r;
        if (inside && !near.has(a)) {
          near.add(a);
          emit('approach', a);
          // T-3521: `approach` marks an open the visitor did not ask for (they walked up, or the
          // person walked past them), so a card the visitor picked can stay where it is.
          // T-3525: a jaunt's host is met by the stop's own text; their card waits for its link.
          if (a.instance.interaction?.opens === 'resident_card' && a.identity.kind === 'person' && !a.jauntHost) emit('open', a, { approach: true });
          if (a.instance.interaction?.opens === 'role_card' && a.identity.kind === 'anonymous') emit('role_open', a, { approach: true });
        } else if (!inside && near.has(a)) {
          near.delete(a);
          emit('leave', a);
        }
      }
      for (const a of guests) {
        if (a.disposed) { guests.delete(a); continue; }
        a.unseen = view.unseen(a.root.position);
        meet.actor(a);
      }
      // T-4293: the nearest-ranked first, a few at a time (each is a level's memory until used).
      meet.flush();
      if (T) { const t1 = T.now(); hairBudget.update(null, visualDt, tier); T.lap('cloth', t1); T.frame(T.now() - t0); }
      else hairBudget.update(null, visualDt, tier);
    },
    /**
     * T-4293 (H07): the camera's track (human-approach.js). `approach.setRoute([{x, z}, …])` gives
     * the path a tour will take (world ground points), `approach.setHosts([id])` the host it is
     * going to meet (a jaunt's host, by `jauntHost`, is one already).
     */
    get approach() { return meet.approach; },
    /**
     * T-4293: met as the layer's own figures are (the build order, levels prepared ahead), though
     * another updates it: an actor made by createActor (crowd-walkers.js). Until it is disposed or
     * `unguest`.
     */
    guest(actor) { if (actor && !actor.disposed) guests.add(actor); },
    unguest(actor) { guests.delete(actor); if (actor) { actor.unseen = false; actor.approach = null; actor.prefetchKeep = false; } },
    /** T-4293: the figures met so now (the street crowd's whole walkers), for the harness. */
    get guests() { return [...guests].filter((a) => !a.disposed); },
    /**
     * T-4323: lay the ground under a figure this layer made but another module drives (createActor:
     * a jaunt stage's cast), as update() does for its own (figure-contact.js layFigure).
     */
    ground(actor) { return layFigure(actor); },
    /** T-4293: prepare levels ahead of the camera (true/false), or follow the tier (null). */
    setPrefetch(on) { meet.setPrefetch(on); },
    /** T-4293: levels prepared ahead, taken over while under way, and drawn, across the figures. */
    get prefetchStats() { return meet.stats([...actors.values(), ...guests]); },
    /**
     * T-4325 (H40): measure the people's own time, pass by pass. `measure()` starts a fresh clock
     * (createPeopleTiming) on every figure and every one added later; `measure(false)` stops it,
     * and nothing is timed again. Read with `timingReport()`: per-pass ms (skeleton, variation,
     * cloth, expression, preparation and the rest of the update), each frame's people ms and its
     * p95, and the build turns (slices) over budget. From the console:
     * `__chicago4d.humans.measure()` … `__chicago4d.humans.timingReport()`.
     */
    measure(on = true, options = {}) {
      timing = on ? (on.lap ? on : createPeopleTiming(options)) : null;
      for (const a of actors.values()) a.timing = timing;
      for (const token of withheld.values()) for (const a of [token.actor, token.externalActor]) if (a) a.timing = timing;
      return timing;
    },
    get timing() { return timing; },
    timingReport() { return timing ? timing.report() : null; },
    get hairStats() { return { ...hairBudget.stats }; },
    /** T-4291 (H05): the people's budget drawn now, at this layer's tier (humanPeopleBudget). */
    get peopleBudget() { return humanPeopleBudget(tier); },
    get expressionStats() { return expressionPool.snapshot(); },

    /** The selectable, drawn figure under `ndc` (the crosshair when null), nearest first. */
    pickAt(ndc, camera) {
      if (!actors.size || !camera || !shown) return null;
      raycaster.setFromCamera(ndc ?? new THREE.Vector2(0, 0), camera);
      raycaster.far = DRAW_M + 10;
      const proxies = [];
      for (const a of actors.values()) {
        if (a.root.visible && a.body && a.instance.interaction?.selectable) proxies.push(a.proxy);
      }
      group.updateMatrixWorld(true);
      const hit = raycaster.intersectObjects(proxies, false)[0];
      if (!hit) return null;
      const a = hit.object.userData.actor;
      return { ...detail(a), actor: a, distance: hit.distance, point: hit.point.clone() };
    },

    hoverAt(ndc, camera) {
      const hit = layer.pickAt(ndc, camera);
      const a = hit?.actor ?? null;
      if (a !== hovered) { hovered = a; if (a) emit('hover', a); }
      return hit;
    },

    /** Select by person id (or a pick); fires `select`, and `open` when the record opens a card. */
    select(target) {
      const a = typeof target === 'string' ? layer.get(target) : target?.actor ?? null;
      if (!a || !a.instance.interaction?.selectable) return null;
      emit('select', a);
      if (a.instance.interaction?.opens === 'resident_card' && a.identity.kind === 'person') emit('open', a);
          if (a.instance.interaction?.opens === 'role_card' && a.identity.kind === 'anonymous') emit('role_open', a);
      return detail(a);
    },

    dispose() {
      disposed = true;
      expressionPool.configure({ maxHeads: 0 });
      hairBudget.dispose();
      for (const token of [...withheld.values()]) token.release();
      for (const id of [...actors.keys()]) layer.remove(id);
      guests.clear();
      group.removeFromParent();
      releaseSkinLight();   // T-3553: the skin's shared table and pores leave the GPU with the layer
    },
  };
  return layer;
}


/**
 * T-4325 (H40, "profile skeleton, variation, cloth, expression and preparation time
 * separately"): the people's own clock, made only while a measurement runs (layer.measure).
 * Each figure's update laps it between its passes (`lap`), the build turns add each step to
 * `variation` or `preparation` (takeSteps), and the layer closes a frame with its update's own
 * ms (`frame`). Rows are kept in a ring of `frames` frames, preallocated, so measuring adds no
 * garbage of its own beyond the report. Node or a browser: these are this machine's ms, never a
 * reference machine's.
 */
function createPeopleTiming({ now = () => performance.now(), frames: cap = 3600, stallMs = 50 } = {}) {
  const PASSES = ['skeleton', 'variation', 'cloth', 'expression', 'preparation'];
  const K = PASSES.length, COLS = K + 2; // the passes, the update's own total, the frame's people ms
  const at = { skeleton: 0, variation: 1, cloth: 2, expression: 3, preparation: 4 };
  const open = new Float64Array(K), sums = new Float64Array(COLS), ring = new Float64Array(cap * COLS);
  let frames = 0;
  const turns = { count: 0, max_ms: 0, over_budget: 0, over_stall: 0, steps: 0, step_max_ms: 0, step_max_phase: null, phases: {} };
  const p = (col, q) => {
    const n = Math.min(frames, cap), v = new Float64Array(n);
    for (let i = 0; i < n; i++) v[i] = ring[i * COLS + col];
    v.sort();
    return n ? v[Math.min(n - 1, Math.ceil(q * n) - 1)] : 0;
  };
  const r3 = (x) => Math.round(x * 1000) / 1000;
  return {
    passes: PASSES,
    now,
    /** Add the ms since `t0` to `pass`; returns now, the next lap's start. */
    lap(pass, t0) { const t1 = now(); open[at[pass]] += t1 - t0; return t1; },
    add(pass, ms) { open[at[pass]] += ms; },
    /** One build step (takeSteps): its pass, the build phase it ended in, its ms. */
    step(pass, phase, ms) {
      open[at[pass]] += ms;
      turns.steps++;
      const ph = turns.phases[phase] ??= { steps: 0, total_ms: 0, max_ms: 0 };
      ph.steps++; ph.total_ms += ms; if (ms > ph.max_ms) ph.max_ms = ms;
      if (ms > turns.step_max_ms) { turns.step_max_ms = ms; turns.step_max_phase = phase; }
    },
    /** One build turn (a task of build steps): its ms against the queue's own budget. */
    slice(ms, budget) {
      turns.count++;
      if (ms > turns.max_ms) turns.max_ms = ms;
      if (ms > budget) turns.over_budget++;
      if (ms > stallMs) turns.over_stall++;
    },
    /** Close the frame: `updateMs` is the layer's update whole (its passes and the rest). */
    frame(updateMs) {
      const row = (frames % cap) * COLS;
      let people = updateMs;
      for (let i = 0; i < K; i++) { ring[row + i] = open[i]; sums[i] += open[i]; if (PASSES[i] === 'variation' || PASSES[i] === 'preparation') people += open[i]; open[i] = 0; }
      ring[row + K] = updateMs; sums[K] += updateMs;
      ring[row + K + 1] = people; sums[K + 1] += people;
      frames++;
    },
    reset() { open.fill(0); sums.fill(0); frames = 0; Object.assign(turns, { count: 0, max_ms: 0, over_budget: 0, over_stall: 0, steps: 0, step_max_ms: 0, step_max_phase: null, phases: {} }); },
    get frames() { return frames; },
    report() {
      const n = Math.max(1, Math.min(frames, cap));
      const passes = {};
      let posed = 0;
      for (let i = 0; i < K; i++) {
        passes[PASSES[i]] = { total_ms: r3(sums[i]), mean_ms: r3(sums[i] / Math.max(1, frames)), p95_ms: r3(p(i, 0.95)), max_ms: r3(p(i, 1)) };
        if (PASSES[i] !== 'variation' && PASSES[i] !== 'preparation') posed += sums[i];
      }
      // The rest of the update: walking, paths, LOD choice, interaction radii, bookkeeping.
      passes.other = { total_ms: r3(sums[K] - posed), mean_ms: r3((sums[K] - posed) / Math.max(1, frames)) };
      const phases = {};
      for (const [k, v] of Object.entries(turns.phases)) phases[k] = { steps: v.steps, total_ms: r3(v.total_ms), max_ms: r3(v.max_ms) };
      return {
        frames, kept: n, passes,
        update_ms: { mean: r3(sums[K] / Math.max(1, frames)), p95: r3(p(K, 0.95)), max: r3(p(K, 1)) },
        people_ms: { mean: r3(sums[K + 1] / Math.max(1, frames)), p95: r3(p(K + 1, 0.95)), max: r3(p(K + 1, 1)) },
        turns: { count: turns.count, max_ms: r3(turns.max_ms), over_budget: turns.over_budget, over_stall_ms: stallMs, over_stall: turns.over_stall,
          steps: turns.steps, step_max_ms: r3(turns.step_max_ms), step_max_phase: turns.step_max_phase, phases },
      };
    },
  };
}
// T-4807: a published town can deliver its records together. Only the
// index chooses the file, and every identity must match it in order.
// A stale, missing or unreadable group takes the ordinary per-person path.
async function groupedInstances(index, sceneId, getResponse) {
  if (typeof DecompressionStream !== 'function' || index.scene !== sceneId
      || !/^boot-[a-f0-9]{16}\.bin$/.test(index.grouped)) return null;
  try {
    const response = await getResponse(`humans/instances/${sceneId}/${index.grouped}`);
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    const rows = await new Response(stream).json();
    if (Array.isArray(rows) && rows.length === index.instances.length
        && rows.every((row, i) => row?.id === index.instances[i] && row?.scene === sceneId)) return rows;
  } catch { /* The individual files still ship. */ }
  return null;
}

/**
 * THE SCENE PATH. Reads `humans/instances/<scene>/index.json` (a static host cannot be
 * globbed, so the scene's set is published as data, as the sidecar index is) and every record
 * it names, binds each to its person, and stands in the engine only the ones that may be drawn.
 *
 * `dataBase` null — the scene does not list `humans` — fetches nothing. A record is kept and
 * not drawn when it is `withheld`, when L1 is in force, when it drops person review metadata, when its
 * person does not resolve, or when its person already stands. Every refusal but `withheld`
 * (which is what a record says when it wants nothing drawn) is a line in `problems`.
 */
export async function mountHumans({
  dataBase = null, assetBase, assets = null, sceneId, people = null, getPeople = null, terrain = null, tier = 'full',
  problems = [], fetchImpl = fetch, contract = null, groundHeight = null, prepare = null, maxTextureSize = null,
} = {}) {
  const heightAt = groundHeight ?? (terrain ? (e, n) => terrain.surfaceHeight(e, n) : () => 0);
  const layer = createHumanLayer({ assetBase, assets, heightAt, tier, prepare, sceneId, maxTextureSize });
  const out = Object.assign(layer, { records: [], withheld: [], refused: [] });
  if (!dataBase) return out;

  const getResponse = async (rel) => {
    const res = await fetchImpl(new URL(rel, dataBase), { cache: 'no-cache' });
    if (!res.ok) throw new Error(`${rel}: ${res.status} ${res.statusText}`);
    return res;
  };
  const getJson = async (rel) => (await getResponse(rel)).json();
  let index;
  let rules = contract;
  try {
    [index, rules] = await Promise.all([
      getJson(`humans/instances/${sceneId}/index.json`),
      rules ? Promise.resolve(rules) : getJson('humans/contract.json'),
    ]);
  } catch (err) {
    problems.push(`humans: the scene lists the layer and its instance index did not load (${err.message}) — nobody is drawn`);
    return out;
  }
  const byId = new Map((Array.isArray(people?.people) ? people.people : []).map((p) => [p.id, p]));
  const l1 = rules?.l1?.in_force !== false;
  const ids = Array.isArray(index.instances) ? index.instances : [];
  const grouped = await groupedInstances(index, sceneId, getResponse);
  const records = grouped ?? await Promise.all(ids.map((id) => getJson(`humans/instances/${sceneId}/${id}.json`)
    .catch((err) => { problems.push(`humans: ${id} did not load (${err.message})`); return null; })));
  // A scene whose directory loads lazily (1904 lists no `residents`, T-3423) passes `getPeople`:
  // it is read only when a record names a person the eager list does not hold, and only the
  // rows the records name are kept from it.
  const wanted = new Set(records.filter(Boolean).map(r => r.person_id).filter(id => id && !byId.has(id)));
  if (getPeople && wanted.size) {
    try {
      const directory = await getPeople();
      for (const p of Array.isArray(directory?.people) ? directory.people : []) if (wanted.has(p.id)) byId.set(p.id, p);
    } catch (err) { problems.push(`humans: the people directory did not load (${err.message})`); }
  }
  const profiles = new Map();
  for (const id of new Set(records.filter(Boolean).map(r => r.anonymous_profile_id).filter(Boolean))) {
    if (!/^anonymous_[a-z0-9_]+$/.test(id)) continue;
    try { const profile = await getJson(`humans/role_profiles/${id}.json`); if (profile.id === id) profiles.set(id, profile); }
    catch (err) { problems.push(`humans: anonymous profile ${id} did not load (${err.message})`); }
  }
  for (const rec of records.filter(Boolean)) {
    out.records.push(rec);
    const refuse = (why) => { out.refused.push({ id: rec.id, why }); problems.push(`humans: ${rec.id} is not drawn — ${why}`); };
    let identity;
    try { identity = resolveHumanIdentity(rec, { sceneId, people: [...byId.values()], profiles: [...profiles.values()] }); }
    catch (err) { refuse(err.message); continue; }
    const person = identity.person;
    if (person && (person.review_required || person.touches_removal) && !rec.review_required) refuse('its person carries review metadata that the instance dropped');
    else if (rec.display !== 'shown') out.withheld.push(rec.id);
    else if (l1) refuse('L1 is in force (data/humans/contract.json § l1): no human figure is drawn');
    else if (layer.get(rec.id) || (rec.person_id && layer.get(rec.person_id))) refuse('instance identity already stands in this scene');
    else layer.add(rec, { person, profile: identity.profile, identity });
  }
  // T-3523: the garrison's arms piled where its men are at work out of the fort, from the
  // records of the men drawn here (human-garrison.js). In the people's group, so Settings ›
  // Show › People hides them with the men.
  const drawnIds = out.records.filter((r) => r.display === 'shown' && layer.get(r.id)).map((r) => r.person_id).filter(Boolean);
  if (drawnIds.length && layer.assets?.variation) {
    out.piles = layer.assets.variation().then((v) => (layer.disposed ? [] : createArmsPiles({ group: layer.group, persons: v?.persons ?? {},
      ids: drawnIds, sceneId, toWorld: (e, n, h) => enuToWorld(e, n, h), heightAt }))).catch(() => []);
  }
  return out;
}

export { createPeopleTiming };
