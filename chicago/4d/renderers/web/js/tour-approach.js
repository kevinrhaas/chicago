// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4293 (People H07, round 6): A TOUR TELLS THE PEOPLE'S BUILD QUEUE WHERE IT IS GOING AND WHO
 * SPEAKS NEXT.
 *
 * human-approach.js ranks the people's builds by the camera's predicted path and prepares the
 * next nearer level of whoever it is about to meet. On its own it predicts from the camera's
 * velocity, a straight line: on a jaunt's leg that turns a corner, the people round it are met
 * before the line reaches them, and the host who speaks at the next stop is prepared only once
 * the camera is within 40 m of them, under three seconds before their words at a ride's pace.
 *
 * This adapter is what jaunts.js calls (its `meet` option) so the queue reads the tour itself:
 *
 *   route(points)                 the leg's route as travel planned it ([[e, n], ...], local
 *                                 metres, from the visitor), or null off a leg
 *   hosts(stop, { arrived, ahead }) the stop's hosts and the hosts of the stops ahead
 *                                 (jaunts.js hostsAhead), the stop's first host as the speaker
 *                                 (narration.js reads a stop's words for `hosts[0]`), and
 *                                 whether the visitor is at the stop (their words may start)
 *   release()                     the tour is over: no route, no hosts
 *
 * `approach` is a getter for the people layer's track (humans.js `layer.approach`), read at each
 * call, so a layer made after the jaunt started (or none, in a harness) is no error.
 */

import { hostIds } from './jaunt-hosts.js';

/** Local ENU (e east, n north) to the ground plane human-approach.js reads (three.js x, z). */
export const tourPoint = ([e, n]) => ({ x: e, z: -n });

/** A route's points in the approach's plane, or null when it is not a route (fewer than two). */
export function tourRoute(points) {
  if (!Array.isArray(points)) return null;
  const out = points.filter((p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])).map(tourPoint);
  return out.length >= 2 ? out : null;
}

/** The person whose voice reads a stop (narration.js: the stop's first host), or null. */
export const tourSpeaker = (stop) => hostIds(stop)[0] ?? null;

export function createTourApproach({ approach = () => null } = {}) {
  const track = () => { try { return approach() ?? null; } catch { return null; } };
  return {
    route(points) {
      track()?.setRoute?.(tourRoute(points));
    },
    hosts(stop, { arrived = false, ahead = [] } = {}) {
      const ids = [...hostIds(stop), ...(Array.isArray(ahead) ? ahead : []).flatMap((s) => hostIds(s))];
      const speaker = tourSpeaker(stop);
      track()?.setHosts?.([...new Set(ids)], { speaker, now: !!arrived && !!speaker });
    },
    release() {
      const t = track();
      t?.setRoute?.(null);
      t?.setHosts?.([]);
    },
  };
}
