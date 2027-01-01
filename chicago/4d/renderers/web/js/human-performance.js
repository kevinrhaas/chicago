// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * A conversation on an existing portable human. Nothing is built for a
 * passer-by. A turn rides the voice's clock, with no timer, RAF or extra rig.
 * The day engine still owns the route, the hands keep their grips, and
 * human-life solves eye contact after the speech pose. All acting is
 * reconstructed. A speaker's words are supplied by the scene, never here.
 */
import { offerProp } from './human-offer.js';
import { seeded } from './group-talk.js';
import { timingTrack, poseAt, POSE_KEYS, SAY_DEG } from './human-visemes.js';

// Chest lean and lift of the chin in degrees. A whisper brings the face in,
// a call lifts the chin, a yell braces and accents the opening syllable.
export const DELIVERIES = Object.freeze({
  talk:    Object.freeze({ lean: .65, chin: 0, beat: .80, jaw: .74, pace: 1 }),
  whisper: Object.freeze({ lean: 3.3, chin: -2.6, beat: .35, jaw: .48, pace: .84 }),
  shout:   Object.freeze({ lean: .9, chin: 4.8, beat: 1.05, jaw: .98, pace: .93 }),
  yell:    Object.freeze({ lean: 2.1, chin: 2.8, beat: 1.25, jaw: 1.12, pace: 1.08 }),
});

// Free wrist from shoulder as fractions of *this* arm. Palm from inward
// (0) to upward (1). A direction uses the open hand. A greeting uses the
// outfit's own hat/brow touch or nod, never a second hand over that one.
export const GESTURES = Object.freeze({
  explain: Object.freeze({ out: -.050, drop: .42, forward: .44, palm: .55, curl: .21 }),
  offer:   Object.freeze({ out: -.085, drop: .40, forward: .68, palm: .94, curl: .13 }),
  receive: Object.freeze({ out: -.075, drop: .38, forward: .59, palm: .84, curl: .35 }),
  point:   Object.freeze({ out:  .310, drop: .20, forward: .65, palm: .21, curl: .15 }),
  refuse:  Object.freeze({ out:  .045, drop: .34, forward: .45, palm: .06, curl: .14 }),
  beckon:  Object.freeze({ out:  .040, drop: .33, forward: .56, palm: .82, curl: .31 }),
  call:    Object.freeze({ out:  .070, drop: .15, forward: .47, palm: .10, curl: .18 }),
  greet: null, nod: null, listen: null,
});
const FACES = new Set(['smile', 'laugh', 'surprise', 'mad', 'scared', 'sad', 'indifferent', 'concentration', 'neutral']);
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const smooth = x => (x = clamp(x), x * x * (3 - 2 * x));
const pulse = (t, at, width) => smooth(1 - Math.abs(t - at) / width);
const known = (obj, key, fallback) => Object.hasOwn(obj, key) ? key : fallback;
const phone = { th: 'TH', ch: 'CH', sh: 'SH', ph: 'F', oo: 'UW', ee: 'IY', ou: 'AW', j: 'JH', c: 'K', q: 'K', x: 'S', y: 'Y' };

/**
 * Phrase accents and a fallback duration. Only a caption without audio
 * gets the spelling-based approximation. Never put it in a recording's
 * timing field or promote it to a reviewed alignment.
 */
export function performanceScore({ text = '', delivery, gesture, emotion, duration, voiced = false } = {}) {
  const mode = known(DELIVERIES, delivery, 'talk'), style = DELIVERIES[mode];
  const move = known(GESTURES, gesture, mode === 'shout' || mode === 'yell' ? 'call' : 'explain');
  const face = FACES.has(emotion) ? emotion : mode === 'yell' ? 'mad' : mode === 'whisper' ? 'concentration' : 'neutral';
  const phones = [], beats = [], breaks = [];
  let at = .12, accent = 0, asks = false;
  const copy = String(text).slice(0, 4096).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  for (const token of copy.match(/[a-z']+|[0-9]+|[.,;:!?…—]+/g) ?? []) {
    if (/^[.,;:!?…—]/.test(token)) {
      const pause = /[.!?…]/.test(token) ? .31 : .17;
      asks = token.includes('?');
      if (beats.length) breaks.push({ at: at + pause * .35, question: asks });
      at += pause;
      accent = at;
      continue;
    }
    asks = false;
    if (at >= accent && (!beats.length || token.length > 2)) {
      beats.push(at + .12);
      accent = at + 1.05;
    }
    for (const x of token.match(/th|ch|sh|ph|oo|ee|ou|[a-z0-9]/g) ?? []) {
      const end = at + (/^[aeiou0-9]/.test(x) ? .098 : .057) / style.pace;
      if (!voiced) phones.push([at, end, phone[x] ?? (/\d/.test(x) ? 'AH' : x)]);
      at = end;
    }
    at += .036;
  }
  const seconds = Math.max(1, at + .12);
  const span = Number.isFinite(duration) && duration > 0 ? duration : seconds;
  const track = phones.length ? timingTrack({ lang: 'en', phones, reviewed: false }) : null;
  return { mode, move, face, style, seconds, duration: span, beats, breaks, asks, voiced, track: track?.error ? null : track };
}

export function canPerform(actor) {
  return !!actor && !actor.disposed && !actor.indoors && !actor.jauntHost &&
    !['lie', 'fallen', 'prone'].includes(actor.posture?.kind) && !actor.posture?.frame?.laid;
}

function freeHand(actor, side) {
  return (actor.state === 'standing' || actor.state === 'talking') && !actor.posture && !actor.tow && !actor.taskState?.kind &&
    !actor.handsOn && !actor.actions?.held && actor.actions?.carrying !== side;
}

// The script and journal own the item. Only illustrate what this turn
// actually does, including whose hand should have it at the end.
function keepsake({ intent, gesture, state, young }) {
  if (!state || young) return null;
  if (intent === 'collect' && gesture === 'offer') return offerProp(state.mark);
  if (intent === 'witness' && gesture === 'receive' && state.collected === true) return offerProp(state.mark, 'witness');
  if ((intent === 'help' || intent === 'inspect') && gesture === 'beckon' && state.clue === true && !state.collected) {
    return offerProp(state.mark, 'show');
  }
  return null;
}

function present(aim, pose, elapsed, duration, cadence) {
  // Level the palm before contact. Let the eyes lead the hand, then
  // keep it steady through the syllables of the explanation.
  const witness = pose.offer.kind === 'witness', show = pose.offer.kind === 'show';
  const start = Math.min(.64, duration * .44);
  const finish = Math.min((witness ? 3.5 : show ? 2.6 : 1.9) / cadence, duration * .9);
  const u = clamp((elapsed - start) / (finish - start));
  pose.phase = pose.palm > .55 ? u : 0;
  // Draw a borrowed piece closer to examine it, then extend the
  // palm again. A clue shown before collection comes back in.
  const study = witness ? smooth((u - .15) / .23) * smooth((.79 - u) / .24) : 0;
  const draw = show ? smooth((u - .65) / .35) : study;
  const look = smooth(elapsed * cadence / .48) * smooth((.92 - u) / .32);
  aim.indicate = look;
  aim.yaw = (pose.side === 'r' ? -1 : 1) * (12 - 5 * draw) * look;
  aim.pitch = -(17 + 9 * study) * look;
  aim.chin -= (3 + 3 * study) * look;
  aim.lean += 1.8 * study;
  aim.hand = smooth(elapsed * cadence / .53) * smooth((finish + .56 - elapsed) / .56);
  // Tilt the marked face slightly toward the visitor at full reach.
  // A bent elbow here shows the card edge-on from normal eye height.
  aim.out = -.09 - .12 * draw;
  aim.drop = .44 - .20 * draw;
  aim.forward = .78 - .31 * draw;
  aim.palm = .96 - .16 * study;
  aim.curl = .13 + .14 * draw;
}

function direction(actor, target) {
  const de = target?.e - actor.e, dn = target?.n - actor.n;
  if (!Number.isFinite(de + dn + actor.heading) || Math.hypot(de, dn) < .1) return null;
  // Left (+x) as seen by the speaker. Never wrench an arm around behind.
  const angle = actor.heading - Math.atan2(de, dn) * 180 / Math.PI;
  return ((angle % 360 + 540) % 360) - 180;
}

// Stationary crowd guests have no resident day or route to face a caller
// for them. Turn on the actor's usual footwork and leave the crowd's own
// resting heading intact, even if greeted again halfway through the return.
const returning = new WeakMap();
function faceVisitor(actor, visitor) {
  if (!actor.extraId || actor.routeWalker || !actor.turnTo || !visitor) return;
  const free = () => canPerform(actor) && actor.state === 'standing' &&
    !actor.route && !actor.tow && !actor.task && !actor.taskSite && !actor.posture;
  if (!free() || (actor.path && !returning.has(actor.path))) return;
  const offset = direction(actor, visitor);
  if (offset === null) return;
  const rest = returning.get(actor.path) ?? actor.heading;
  if (!actor.turnTo((actor.heading - offset + 360) % 360)) return;
  const turn = actor.path;
  return () => {
    // Never displace new work or a walk requested during the exchange.
    if (!free() || (actor.path && actor.path !== turn)) return;
    if (actor.turnTo(rest) && actor.path) returning.set(actor.path, rest);
  };
}

const inert = Object.freeze({ listen() {}, attend() {}, speak() {}, sync() {}, end() {}, active: false });
const EXACT = Object.freeze({ exact: true });
const LISTEN_PAUSE = .3;
// At five per cent the smoothed IK weight is below one per cent.
const AT_REST = .05;
const rest = () => ({ speaking: false, look: true, expressive: false, brow: 0, yaw: 0, pitch: 0, indicate: 0, turn: 0, chin: 0, tilt: 0, lean: 0,
  offer: null, phase: 0, open: 0, hand: 0, side: 'r', ...GESTURES.explain });

/**
 * beginPerformance(actor).speak({text, delivery, emotion, gesture, target?: {e,n}, duration, voiced})
 * A voiced turn leaves lip sync with street-talk. Pass its onProgress
 * to sync({time, duration, level}) in seconds, then listen() on voice end.
 * During capture call attend(0) on opening, attend(level) on input and
 * attend(null) on release. Only the times of speech and pauses are used.
 * A silent turn returns to listening itself. end() releases on dismissal,
 * replacement, interruption or disposal. Stale audio callbacks are inert.
 */
export function beginPerformance(actor, { reducedMotion = false, visitor } = {}) {
  if (!canPerform(actor)) return inert;
  const previous = actor.conversation;
  previous?.end();
  const faceBack = faceVisitor(actor, visitor);
  const pose = previous?.pose ?? rest(), aim = rest();
  const random = seeded('conversation:' + (actor.personId ?? actor.id));
  const side = random() < .8 ? 'r' : 'l', sign = random() < .5 ? 1 : -1;
  const cadence = .9 + .2 * random(), extent = .85 + .15 * random();
  const original = actor.emotion?.snapshot?.();
  const lips = new Float32Array(POSE_KEYS.length);
  let closed = false, score = null, elapsed = 0, clock = 0, read = null, level = null;
  let glance = 0, aside = 0, nod = 0, release = 0;
  let target = null, handSide = side, owned = null;
  let listening = false, awaiting = false, glanceSide = sign;
  let visitorTurn = null;

  function express(name, intensity, transition, hold) {
    if (actor.setEmotion?.(name, { intensity, transition_s: transition, hold_s: hold })) {
      owned = name === 'neutral' ? 'indifferent' : name;
    }
  }
  function withdraw() {
    pose.offer?.dispose();
    pose.offer = null;
    pose.phase = 0;
  }
  function hush() {
    if (score && !score.voiced) actor.actions?.mouth?.hush?.();
    withdraw();
    score = null;
  }
  function listen() {
    if (closed || listening) return;
    listening = true;
    // Let a question hang for a moment, or let a smile fade into the
    // next turn. Repeated stop/wait signals must not restart a nod.
    awaiting = score?.asks && elapsed >= score.duration - Math.min(score.duration * .5, .75);
    const warm = score?.face === 'smile' || score?.face === 'laugh';
    hush();
    elapsed = nod = 0;
    glance = clock + 2.9 + random();
    aside = 0;
    express(warm ? 'smile' : 'concentration', warm ? .24 : .12, .52, 1.8);
  }
  function attend(level) {
    if (closed || !listening || reducedMotion) return;
    if (!Number.isFinite(level)) {
      if (visitorTurn?.live) {
        visitorTurn.live = false;
        glance = clock + 2.9;
      }
      return;
    }
    if (!visitorTurn?.live) {
      visitorTurn = { live: true, start: clock, first: clock, last: -Infinity, nod: -Infinity };
      aside = 0;
    }
    // The microphone meter scales the voice threshold (.007 RMS) by 9.
    // Don't drive the neck with syllable-by-syllable changes in volume.
    if (level >= .063) {
      if (clock - visitorTurn.last >= LISTEN_PAUSE) visitorTurn.first = clock;
      visitorTurn.last = clock;
    }
  }
  function speak(line = {}) {
    if (closed || !canPerform(actor)) return;
    hush();
    listening = false;
    visitorTurn = null;
    score = performanceScore(line);
    // An optional sentence stream uses spelling-based lip poses, timed
    // against its decoded audio buffer even after a delayed render frame.
    if (!score.voiced && typeof line.audioTime === 'function') score.audioTime = line.audioTime;
    elapsed = 0;
    read = level = null;
    glance = clock + 1.45 + random() * 1.1;
    aside = 0;
    const { face, move, mode } = score;
    target = move === 'point' ? line.target : null;
    if (!reducedMotion) pose.offer = keepsake(line);
    score.thanks = line.intent === 'returned' && move === 'nod';
    const bearing = direction(actor, target);
    // An interrupted gesture may already have a free hand out. Turn
    // that palm over instead of spending a short gift line swapping arms.
    const free = pose.offer && pose.hand >= AT_REST ? pose.side : side;
    handSide = actor.actions?.carrying === 'r' ? 'l' : actor.actions?.carrying === 'l' ? 'r'
      : Math.abs(bearing) > 10 ? (bearing > 0 ? 'l' : 'r') : free;
    if (pose.offer && !freeHand(actor, handSide)) pose.offer = null;
    const strength = reducedMotion ? .35 : mode === 'yell' ? .83 : mode === 'whisper' ? .43 : .62;
    express(face, strength, face === 'surprise' ? .17 : .34, face === 'surprise' || face === 'laugh' ? 1.35 : undefined);
    nod = move === 'nod' ? .12 : 0;
    if (move === 'greet' && !reducedMotion) {
      if (actor.state === 'standing' && !actor.actions?.carrying && !actor.actions?.held && !actor.taskState?.kind && !actor.handsOn && !actor.posture) {
        actor.actions?.greet?.();
      } else nod = .18;
    }
  }
  function sync({ time, duration, level: value } = {}) {
    if (closed || !score?.voiced) return;
    if (Number.isFinite(time)) elapsed = read = Math.max(0, time);
    if (Number.isFinite(duration) && duration > 0) score.duration = duration;
    if (Number.isFinite(value)) level = clamp(value);
  }
  function end() {
    if (closed) return;
    closed = true;
    faceBack?.();
    hush();
    if (actor.emotion?.snapshot?.().expression === owned && !actor.disposed) {
      if (original?.manual) express(original.expression, original.intensity, .45);
      else express('neutral', 0, .45);
    }
  }

  function advance(dt) {
    if (!canPerform(actor)) { end(); actor.conversation = null; return null; }
    // A task may take the hand halfway through a line. Once withdrawn,
    // the piece must not flash back into view if the hand comes free.
    if (pose.offer && !freeHand(actor, handSide)) withdraw();
    pose.offer?.hide();
    dt = Number.isFinite(dt) ? clamp(dt, 0, .1) : 0;
    clock += dt;
    elapsed = Math.min(elapsed + dt, read === null || !score ? Infinity : read + .25);
    if (score?.audioTime) elapsed = score.audioTime();
    if (score && !score.voiced && elapsed >= score.duration) listen();
    if (closed) {
      release += dt;
      if (release > 1.3) { actor.conversation = null; return null; }
    }
    if (!closed && !reducedMotion && nod && elapsed >= nod) {
      actor.life?.nod?.();
      nod = 0;
    }
    const t = score ? elapsed / score.duration * score.seconds : 0;
    // Look away on a pause, then return to the visitor before yielding
    // the floor. Time the response to the actual clip, including seeks.
    let pause = 0, question = 0;
    if (score && !reducedMotion) for (const mark of score.breaks) {
      if (mark.at > t + .85) break;
      if (mark.at < t - .55) continue;
      if (mark.question) question = Math.max(question, pulse(t, mark.at - .12, .63));
      else pause = Math.max(pause, pulse(t, mark.at, .36));
    }
    const closing = score && score.duration - elapsed < .75;
    if (!closed && !reducedMotion && !visitorTurn?.live && clock >= glance && (!score || (!closing && !question && (pause || clock > glance + 1.5)))) {
      glanceSide = random() < .65 ? sign : -sign;
      aside = clock + .4 + random() * .29;
      glance = aside + (score ? 2 : 3.4) + random() * 1.25;
    }
    if (score?.track) {
      poseAt(score.track, t, lips);
      const mouth = actor.actions?.mouth;
      mouth?.say?.(Math.min(1, lips[0] * score.style.jaw / SAY_DEG), EXACT);
      mouth?.articulate?.(lips);
    }

    pose.look = !closed;
    pose.speaking = !!score;
    const acting = !closed && !reducedMotion;
    const away = acting && !closing && !question && clock < aside;
    pose.expressive = acting && !!score;
    aim.yaw = away ? 12 * glanceSide : 0;
    aim.pitch = away ? -6 : 0;
    aim.hand = aim.turn = aim.chin = aim.indicate = aim.brow = aim.lean = aim.tilt = 0;
    if (acting && visitorTurn?.live) {
      // Lean in at the onset. Acknowledge a phrase once in its quiet
      // gap, letting short breaths, stray clicks and steady noise pass.
      const v = visitorTurn;
      const quiet = clock - v.last;
      if (quiet >= LISTEN_PAUSE && v.last - v.first >= .18 && v.last - v.nod > 2) v.nod = v.last + LISTEN_PAUSE;
      const age = (clock - v.nod) * cadence;
      const dip = pulse(age, .23, .23);
      const focus = smooth((1.1 - quiet) / .8);
      const lift = pulse((clock - v.start) * cadence, .45, .45);
      aim.brow = extent * (.08 + .22 * lift + .13 * focus - .12 * dip);
      aim.chin = .45 * focus - 4.6 * dip + 1.15 * pulse(age, .54, .23);
      aim.tilt = sign * (1.35 + 1.65 * focus - .85 * dip);
      aim.turn = sign * 1.4 * focus;
      if (freeHand(actor, 'l') && freeHand(actor, 'r')) aim.lean = 1.05 + 1.3 * focus + .6 * lift;
    } else if (acting && !score) {
      // Cancelling capture shouldn't restart the ordinary listening nod.
      const wait = visitorTurn ? 3 : elapsed * cadence;
      const take = pulse(wait, .5, .5);
      const settle = smooth((2.6 - wait) / 1.8);
      aim.brow = extent * (awaiting ? .36 * settle : .31 * take);
      aim.chin = awaiting ? 1.55 * settle : -4.8 * pulse(wait, .68, .35) + 1.2 * pulse(wait, 1.1, .35);
      aim.lean = .74 + .95 * take;
      aim.tilt = sign * (.9 + (awaiting ? 3 : 1.8) * settle);
    }
    if (acting && score) {
      const { style, move, mode, face } = score;
      const beatTime = elapsed * cadence;
      // The brow leads a phrase accent. The hand marks groups of
      // words and comes to rest between them, even in long recordings.
      let beat = 0, lift = 0, lastStroke = 0;
      let stroke = smooth((2.32 - beatTime) / .8);
      const scale = score.duration / score.seconds;
      for (let i = 0; i < score.beats.length; i++) {
        const at = score.beats[i];
        if (at > t + .6) break;
        if (at > t - .5) {
          beat = Math.max(beat, pulse(t, at, .34));
          lift = Math.max(lift, pulse(t, at - .08, .43) * (i % 3 ? .16 : .33));
        }
        const start = at * scale;
        if (move !== 'explain' || start < lastStroke + 3.25 / cadence) continue;
        lastStroke = start;
        const age = (elapsed - start) * cadence;
        stroke = Math.max(stroke, .9 * smooth((age + .16) / .5) * smooth((1.75 - age) / .7));
      }
      const colour = face === 'mad' ? -.7 : face === 'sad' || face === 'surprise' ? .38 : 1;
      aim.brow = extent * colour * (lift + .51 * question - .08 * pause);
      const force = extent * style.beat * (.65 * beat + .35 * (level ?? beat));
      const reach = smooth((beatTime - .10) / .42) * smooth((2.3 - beatTime) / .65);
      const bearing = direction(actor, target);
      const indicating = move === 'point' && bearing !== null;
      aim.lean = style.lean + force * 1.65;
      aim.chin = style.chin + 2.9 * question - 1.7 * force + (face === 'sad' ? -2 : face === 'surprise' ? 2.2 : 0);
      aim.turn = move === 'refuse' ? 8 * Math.sin(beatTime * 11) * pulse(beatTime, .68, .63) : 0;
      aim.tilt = sign * (mode === 'whisper' ? 3.2 : .7 + force);
      if (score.thanks) {
        // The visitor brings back word, not a second copy of the object.
        const thanks = pulse(elapsed, Math.max(.7, score.duration - .68), .56);
        aim.lean += 1.7 * thanks;
        aim.chin -= 4 * thanks;
        aim.brow += .23 * thanks;
      }
      if (indicating) {
        // Blend *toward* the actor-relative bearing from the visitor's
        // own, even when the visitor stands to one side of the speaker.
        aim.indicate = reach;
        aim.yaw = clamp(bearing, -52, 52) * reach;
      } else if (move === 'offer' || move === 'receive') aim.pitch -= reach * 12;
      // If a load occupies the indicating arm, lifting the opposite
      // hand out to its own side points the visitor the wrong way. Let
      // the eyes lead and the chin indicate instead. Keep the load put.
      const headOnly = indicating && Math.abs(bearing) > 10 && handSide !== (bearing > 0 ? 'l' : 'r');
      if (headOnly) aim.chin += 4 * reach;
      const hand = headOnly ? null : GESTURES[move];
      if (hand && freeHand(actor, handSide)) {
        // A change of side first recovers the previous hand.
        if (pose.hand < AT_REST) pose.side = handSide;
        if (pose.side === handSide && pose.offer) {
          present(aim, pose, elapsed, score.duration, cadence);
        } else if (pose.side === handSide) {
          const emphasis = move === 'explain' ? .65 + .35 * beat : reach;
          const pull = move === 'beckon' ? pulse(beatTime, .95, .3) + pulse(beatTime, 1.6, .3)
            : move === 'receive' ? smooth((beatTime - .85) / .75) : 0;
          const spread = indicating ? .54 * Math.sin(Math.min(90, Math.abs(bearing)) * Math.PI / 180) : hand.out;
          aim.hand = Math.min(1, stroke * (.84 + .16 * beat) * smooth(beatTime / .5) * smooth((score.duration - elapsed) / .4));
          if (mode === 'whisper' && move === 'explain') aim.hand *= .6;
          aim.out = -.05 + (spread + .05) * emphasis;
          aim.drop = .5 + (hand.drop - .5) * emphasis - force * .065;
          aim.forward = .4 + (hand.forward - .4) * emphasis + force * .045 - pull * .16;
          aim.curl = .24 + (hand.curl - .24) * emphasis + pull * .16;
          aim.palm = .44 + (hand.palm - .44) * emphasis;
        }
      }
    }
    const blend = 1 - Math.exp(-dt * 9);
    for (const k of ['brow', 'yaw', 'pitch', 'indicate', 'lean', 'chin', 'turn', 'tilt', 'out', 'drop', 'forward', 'curl', 'palm']) {
      pose[k] += (aim[k] - pose[k]) * blend;
    }
    // Unclasp once, then rest the hands at the sides between turns.
    // On parting first recover the gesture, then return to the old pose.
    if ((acting && aim.hand > 0) || (!closed && pose.open > 0)) pose.open = Math.min(1, pose.open + dt / .9);
    else if (release > .3) pose.open = Math.max(0, pose.open - dt / .9);
    pose.hand += clamp((aim.hand - pose.hand) * (1 - Math.exp(-dt * 7)), -dt * 2, dt * 2);
    return pose;
  }

  const api = { listen, attend, speak, sync, end, advance, pose, get active() { return !closed; } };
  actor.conversation = api;
  listen();
  return api;
}
