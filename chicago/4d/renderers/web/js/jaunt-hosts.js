// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * jaunt-hosts.js — the people who show a visitor round on a jaunt (T-3525).
 *
 * The owner, 2026-11-08: *"this will be the first jaunt we will show people here ... do a
 * tour of glessner house from the outside by all the people who live there, like have john or
 * frances welcome you and have everyone in the house explain their roles in the house ... you
 * walk around and visit people"*. So a jaunt stop may name `hosts`: the person who tells that
 * stop, and the mark they stand at (data/jaunts/schema.json). While the visitor walks to the
 * stop its hosts come to their marks (out of the house by its door, when their day has them
 * in), turn to the stop's stand, and greet the visitor when they arrive; when the visitor
 * walks on, they go back about their day.
 *
 *   sync(hosts, { stand, arrived, ahead })   hosts = [{ person, local_e, local_n }] wanted now;
 *                                     `ahead` = [{ hosts, stand }] of the stops to come, whose
 *                                     hosts go to their marks early (never waited for);
 *                                     `stand` ({ e, n }) is where the visitor will stand, so
 *                                     each turns to it; `arrived` greets them (once a stop)
 *   speak(voice)                      every frame: the voice reading the stop aloud now
 *                                     (narration.js `voice()`), or null; its host talks (T-4301:
 *                                     option `cue`, narration.js `cue()`, times their lips)
 *   release()                         every host back to their day
 *   active                            the person ids held as hosts now
 *
 * A person with a day (human-days.js) is taken out of it by `days.host` and given back by
 * `days.unhost`. Walking up to a host does not open their card (`actor.jauntHost`): the stop's
 * text is their introduction, and its person link opens the card. One without (a figure standing at its placement, or walking a looped route)
 * is walked to the mark by its own `walkPath` and back to where it was taken from after; a
 * route walker then takes up its route again. The words are the stop's text, read aloud by
 * the stop's first host's voice where it has been voiced (narration.js): while that voice
 * plays, the host it speaks for talks (T-3553: the owner, 2026-11-14, "With the talking now
 * does the Glessner household jaunt with people can you see them talking?"). Their hand comes
 * up and moves (human-actions.js `setTalk`), they keep their eyes on the visitor, and their
 * jaw opens with the loudness of the voice itself (human-mouth.js `say`), so it shuts in the
 * voice's own pauses. T-4301: where a clip carries reviewed timings of its sounds, the lips,
 * jaw, teeth and tongue follow those instead (human-visemes.js). Otherwise the figure only
 * turns, looks and greets, as anywhere.
 */

import { createLipDriver } from './human-visemes.js';

/** The owner, 2026-12-07 ("i have to wait a long time ... so we dont have to wait a bunch of time
 *  for this to start"): a stop never waits longer than this for its host. Hosts set out early
 *  (`ahead`), so this is only the backstop: past it the stop begins, and a host still on the way
 *  walks the rest of it to their mark and speaks once there. */
export const HOST_WAIT_MAX_S = 3;

const bearing = (de, dn) => ((Math.atan2(de, dn) * 180) / Math.PI + 360) % 360;
const dist = (a, b) => Math.hypot(a.e - b.e, a.n - b.n);

/** The mark a stop's host stands at: { e, n }, or null for a malformed row. */
export function markOf(host) {
  const e = Number(host?.local_e), n = Number(host?.local_n);
  return typeof host?.person === 'string' && host.person && Number.isFinite(e) && Number.isFinite(n) ? { e, n } : null;
}

/** The person ids a stop's `hosts` name. */
export const hostIds = (stop) => (Array.isArray(stop?.hosts) ? stop.hosts : []).map((h) => h?.person).filter((id) => typeof id === 'string' && id);

export function createJauntHosts({ humans, days = null, router = null, visitor = () => null, eye = () => null, cue: cueNow = () => null, lips = null } = {}) {
  /** person id -> { actor, mark, via: 'days'|'self', back, route, arrived, greeted } */
  const held = new Map();
  // Released dayless figures keep their original place until a safe return succeeds.
  const returning = new Map();
  // `wanted`: person -> their host row, with `stand` (the stand of the stop they tell) and
  // `ahead` (true: a stop still to come, whose host is already on the way to their mark).
  let wanted = new Map(), stand = null, readyCallback = null, skipped = new Set(), visitorArrived = false, clock = 0, retryAt = 0, arrivedAt = null;
  // Only the stop the visitor is at (or walking to) is waited for; a host ahead is early, not late.
  const waiting = () => [...wanted].filter(([id, w]) => !w.ahead && !skipped.has(id) && !held.get(id)?.arrived).map(([id]) => id);
  function notifyReady() { if (!waiting().length) { const done = readyCallback; readyCallback = null; done?.(); } }


  function way(a, b) {
    let route;
    try { route = router?.plan?.({ e: a.e, n: a.n }, { e: b.e, n: b.n }, { mode: 'walk' }); } catch { return null; }
    if (!Array.isArray(route?.points) || !route.points.length || !route.points.every((q) => Array.isArray(q) && q.length === 2 && q.every(Number.isFinite))) return null;
    if (Math.hypot(route.points.at(-1)[0] - b.e, route.points.at(-1)[1] - b.n) > 0.05) return null;
    const pts = route.points.map(([e, n]) => ({ e, n }));
    return [{ e: a.e, n: a.n }, ...pts.filter((p) => dist(p, a) > 0.05 && dist(p, b) > 0.05), { e: b.e, n: b.n }];
  }

  function greet(h) {
    const a = h.actor;
    if (h.greeted || !a || a.disposed) return;
    h.greeted = true;
    const v = visitor();
    if (v) a.turnTo?.(bearing(v.e - a.e, v.n - a.n));
    const e = eye();
    if (e) a.life?.attend?.(e, 6);
    a.actions?.greet?.();
  }

  /**
   * A host who was speaking stops: the hand comes down and the jaw rests. The mouth is hushed,
   * not only given back (human-mouth.js `hush`), or the talk's own syllables would mouth on in
   * silence for the second the hand takes to come down.
   */
  function hush(h) {
    if (!h.speaking) return;
    h.speaking = false;
    h.lips?.reset();
    const a = h.actor;
    if (!a || a.disposed) return;
    a.actions?.setTalk?.(false);
    const mouth = a.actions?.mouth;
    if (mouth?.hush) mouth.hush(); else mouth?.say?.(null);
  }

  function take(host, stand, cut = false) {
    const mark = markOf(host);
    // T-3557: out in a vehicle (Mr. Glessner riding in his brougham): his depiction is the
    // vehicle's; the stop waits for him to be back (update retries), never walks him out of it.
    if (humans?.external?.(host.person)) return null;
    const actor = humans?.get?.(host.person);
    if (!mark || !actor || actor.disposed) { skipped.add(host.person); return null; }
    const heading = stand ? bearing(stand.e - mark.e, stand.n - mark.n) : null;
    const h = { actor, mark, heading, via: null, back: null, route: false, arrived: false, greeted: false, wantGreet: false };
    const onArrive = () => { if (h.released) return; h.arrived = true; if (h.wantGreet) greet(h); notifyReady(); };
    const day = days?.host?.(host.person, mark, { heading, onArrive, safeTravel: true, atCut: cut });
    if (day?.ok) {
      actor.jauntHost = true;
      h.via = 'days';
      return h;
    }
    if (day?.retryable) return null; // another activity retains ownership; update retries
    // T-3553: someone with a day of their own is never walked as a dayless figure. If their day
    // does not have them yet, wait for it: taken by hand, the day would put them back in the house
    // the next frame, out of sight at the mark while their stop is read.
    if (day && day.why === 'no such person' && Array.isArray(actor.instance?.behaviour?.day)) return null;
    if (day && day.why !== 'no such person') { skipped.add(host.person); return null; } // absent is not a dayless figure
    // No day of their own: walk them there, and remember where they were.
    h.via = 'self';
    const previous = returning.get(host.person);
    h.back = previous?.back ?? { e: actor.e, n: actor.n, heading: actor.heading, indoors: !!actor.indoors };
    h.route = previous?.route ?? (actor.state === 'walking' && !actor.path && Array.isArray(actor.route));
    if (actor.indoors) { actor.setIndoors?.(false); actor.e = mark.e; actor.n = mark.n; actor.standY = null; actor.place?.(); }
    const hidden = actor.root?.visible === false || cut; // cut is supplied only after the camera actually jumped
    const close = dist(actor, mark) < 0.05;
    const pts = hidden || close ? null : way({ e: actor.e, n: actor.n }, mark);
    if (!hidden && !close && !pts) return null;
    actor.jauntHost = true;
    if (hidden || close) {
      actor.path = null; actor.e = mark.e; actor.n = mark.n;
      if (Number.isFinite(heading)) actor.heading = heading;
      actor.setState?.('standing'); actor.place?.();
      onArrive();
    } else if (!actor.walkPath?.(pts, { endHeading: heading, onArrive })) {
      actor.jauntHost = false; return null;
    }
    if (previous) { previous.returning = false; returning.delete(host.person); }
    return h;
  }

  function returnHome(person, h) {
    const a = h.actor, b = h.back;
    if (!a || a.disposed) { returning.delete(person); return; }
    if (h.movingBack && a.path) return;
    h.movingBack = false;
    const home = () => {
      if (returning.get(person) !== h) return; // a later takeover owns this figure now
      returning.delete(person);
      h.returning = false;
      if (b.indoors) { a.setIndoors?.(true); return; }
      if (h.route) a.setState?.('walking');
    };
    const hidden = a.root?.visible === false;
    const close = dist(a, b) < 0.05;
    const pts = hidden || close ? null : way(a, b);
    if (hidden || close) {
      a.path = null; a.e = b.e; a.n = b.n; a.heading = b.heading;
      a.setState?.('standing'); a.place?.(); home();
    } else if (pts) {
      h.movingBack = true;
      if (!a.walkPath?.(pts, { endHeading: b.heading, onArrive: home })) h.movingBack = false;
    }
    // An unavailable/rejected route retains this return; update retries without teleporting.
  }

  function give(person, h) {
    held.delete(person);
    h.released = true;
    hush(h);
    const a = h.actor;
    if (!a || a.disposed) return;
    a.jauntHost = false;
    if (h.via === 'days') { days?.unhost?.(person); return; }
    h.returning = true; h.movingBack = false;
    returning.set(person, h);
    returnHome(person, h);
  }

  function takeWanted(cut = false) {
    for (const [person, host] of wanted) {
      if (held.has(person) || skipped.has(person)) continue;
      const h = take(host, host.stand ?? stand, cut);
      if (h) { h.wantGreet = visitorArrived && !host.ahead; held.set(person, h); if (h.arrived && h.wantGreet) greet(h); }
    }
    notifyReady();
  }

  const api = {
    get active() { return [...held.keys()]; },
    get waiting() { return waiting(); },
    /** The hosts already standing at their marks (the stop at hand's and those ahead). */
    get ready() { return [...held].filter(([, h]) => h.arrived).map(([id]) => id); },
    get returning() { return [...returning.keys()]; },
    sync(hosts = [], { stand: target = null, arrived = false, retain = [], cut = false, onReady = null, ahead = [] } = {}) {
      const retained = new Set(retain);
      wanted = new Map(); stand = target; skipped = new Set(); readyCallback = onReady;
      arrivedAt = arrived ? clock : null; visitorArrived = arrived;
      for (const host of Array.isArray(hosts) ? hosts : []) if (markOf(host)) wanted.set(host.person, host);
      // The owner, 2026-12-07 ("none of the jaunts should make you wait for the person to show"):
      // the hosts of the stops ahead (`ahead`: [{ hosts, stand }], nearest first) set out for
      // their marks now, out of their houses by the door as any host does, so each is standing
      // there, turned to their stand, when the visitor arrives. The stop at hand's own host wins.
      for (const next of Array.isArray(ahead) ? ahead : []) {
        for (const host of Array.isArray(next?.hosts) ? next.hosts : []) {
          if (markOf(host) && !wanted.has(host.person)) wanted.set(host.person, { ...host, stand: next.stand ?? null, ahead: true });
        }
      }
      for (const [person, h] of [...held]) {
        const w = wanted.get(person);
        if ((!w && !retained.has(person)) || (w && (dist(markOf(w), h.mark) > 0.05 || (cut && !h.arrived)))) give(person, h);
      }
      takeWanted(cut);
      for (const [person, h] of held) {
        h.wantGreet = arrived && wanted.has(person) && !wanted.get(person).ahead;
        if (h.wantGreet && h.arrived) greet(h);
      }
      notifyReady();
      return api.active;
    },
    update(dt) {
      if (!(dt > 0) || !Number.isFinite(dt)) return;
      clock += dt;
      // The backstop: the visitor has stood here HOST_WAIT_MAX_S and the host is not there yet.
      if (readyCallback && visitorArrived && arrivedAt !== null && clock - arrivedAt >= HOST_WAIT_MAX_S) {
        const done = readyCallback; readyCallback = null; done();
      }
      if (clock < retryAt) return;
      retryAt = clock + 0.5;
      for (const [person, h] of returning) returnHome(person, h);
      takeWanted();
      // A host who is speaking keeps their eyes on the visitor.
      for (const h of held.values()) if (h.speaking && !h.actor?.disposed) { const e = eye(); if (e) h.actor.life?.attend?.(e, 1.5); }
    },
    /**
     * T-3553: the voice reading a stop aloud now: { speaker, level } (narration.js `voice()`),
     * or null. Called every frame. The host it speaks for, once at their mark, talks: the
     * talking hand, and the jaw by the voice's level (0..1), or by the mouth's own run of
     * syllables where the level is not known (null). Nobody else is touched, and a host is
     * hushed the frame the voice stops, passes to another, or they are let go.
     * T-4301: `cue`, narration.js `cue()` ({ clip, t, latency }; by default the `cue` option's):
     * where the clip has timings of its sounds (`lips`, human-lip-timings.js; without it, only
     * where the index has reviewed ones), the lips, jaw, teeth and tongue follow them instead.
     */
    speak(voice = null, cue = voice ? cueNow() : null) {
      const who = typeof voice?.speaker === 'string' ? voice.speaker : null;
      if (cue && !held.has(who)) lips?.prepare?.(cue.clip);   // the narrator opens: the timings are in before a host speaks
      for (const [person, h] of held) {
        const a = h.actor;
        if (person !== who || !h.arrived || !a || a.disposed) { hush(h); continue; }
        h.speaking = true;
        a.actions?.setTalk?.(true);
        // T-4301: a clip with timed sounds shapes the lips sound by sound (human-visemes.js);
        // without them, the jaw goes by the voice's level as before.
        if (cue && a.actions?.mouth) (h.lips ??= createLipDriver(lips ? { track: lips.track } : {})).drive(a.actions.mouth, { voice, cue, now: clock });
        else a.actions?.mouth?.say?.(Number.isFinite(voice.level) ? voice.level : null);
      }
    },
    release() {
      wanted.clear(); skipped.clear(); readyCallback = null; visitorArrived = false; arrivedAt = null;
      for (const [person, h] of [...held]) give(person, h);
    },
  };
  return api;
}
