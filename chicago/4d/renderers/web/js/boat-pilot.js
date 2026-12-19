/**
 * boat-pilot.js — take the helm of any boat: a schooner, a Mackinaw boat, a rowboat, a canoe, a
 * pirogue (T-3612).
 *
 * The owner, 2026-11-16: "I would also like you to have the option to drive the boat on your own
 * and pilot each boat down the river or in the lake ... Would be nice if I can board and pilot the
 * schooners and all boats".
 *
 * A layer that owns a boat (vessels.js, crossings.js) hands this a CRAFT:
 *   { id, name, kind, masted, length, beam, draft, helm: { x, y, z } (the eye, in the boat's
 *     frame: x ahead, y up from the water, z to starboard), pose: { e, n, bearing },
 *     begin(), move(pose, { speed, rudder }), end() }
 * and this steers it by the scene's navigation rules (data/boats/vessels_<scene>.json
 * `navigation`, written by tools/lay_vessels.py): the water must float the hull (its draft,
 * or only real water inside the harbour channel), nothing may cross a pier crib, a wharf deck
 * or a bridge that stops its kind (a drawbridge whose draw is down stops a masted vessel, a
 * raft bridge stops everything), nor another hull.
 *
 * The keys are the team's (transport-interactions.js): forward sets the pace and it holds,
 * back takes way off her (held, she goes astern), sideways is the helm. Look stays the
 * visitor's; the view turns with the boat. Go ashore puts the visitor down on the nearest
 * dry ground or deck, or, out on the lake, has a boat row them in.
 *
 * T-4413 (Kevin, 2026-12-18: "everything you could board or drive you should be able to do both",
 * "Or just ride if there is a captain also"): a CRAFT may carry its own `rules` ({ nav(), ground(e,
 * n), hulls() }) where its water is not the scene's vessels file (the 1933 lagoons); and `ride(craft,
 * plan)` takes her with her captain at the helm (boat-captain.js): he sails the plan, the visitor
 * stands at her `seat` (or beside the helm) and looks about, and `takeHelm()` hands the helm over.
 */
import { bearingToYaw } from './angles.js';
import { createDriveView } from './drive-view.js';
import { createBoardWay, hullKeys, toFrame, eyeTo, eyeOf, bearingTo } from './board-way.js';
import { createCaptain } from './boat-captain.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const turn = (a, b) => ((b - a + 540) % 360) - 180;
const DEFAULT_KIND = { draft_m: 0.3, masted: false, max_speed_m_s: 1.6, turn_deg_s: 20, accel: 0.4 };

function insidePoly(e, n, pts) {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [x, y] = pts[i], [a, b] = pts[j];
    if ((y > n) !== (b > n) && e < (a - x) * (n - y) / (b - y) + x) hit = !hit;
  }
  return hit;
}

function segsCross(p1, p2, q1, q2) {
  const d = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const d1 = d(q1, q2, p1), d2 = d(q1, q2, p2), d3 = d(p1, p2, q1), d4 = d(p1, p2, q2);
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
}

function segSegDist(a, b, c, d) {
  const sd = (p, s0, s1) => {
    const dx = s1[0] - s0[0], dy = s1[1] - s0[1], L2 = dx * dx + dy * dy;
    const t = L2 ? clamp(((p[0] - s0[0]) * dx + (p[1] - s0[1]) * dy) / L2, 0, 1) : 0;
    return Math.hypot(p[0] - s0[0] - t * dx, p[1] - s0[1] - t * dy);
  };
  if (segsCross(a, b, c, d)) return 0;
  return Math.min(sd(a, c, d), sd(b, c, d), sd(c, a, b), sd(d, a, b));
}

/** The hull's keel line and its two sides at the waterline, as segments in ENU. */
export function hullLines(e, n, bearing, length, beam) {
  const b = bearing * DEG, fe = Math.sin(b), fn = Math.cos(b), se = fn, sn = -fe;
  const P = (x, z) => [e + fe * x + se * z, n + fn * x + sn * z];
  const h = length / 2, w = beam / 2;
  return {
    keel: [P(h, 0), P(-h, 0)],
    sides: [[P(h * 0.8, w * 0.6), P(-h * 0.85, w * 0.9)], [P(h * 0.8, -w * 0.6), P(-h * 0.85, -w * 0.9)]],
    points: [P(h, 0), P(-h, 0), P(h * 0.5, w), P(h * 0.5, -w), P(-h * 0.5, w), P(-h * 0.5, -w), P(0, w), P(0, -w)],
  };
}

/**
 * Why a craft cannot lie at (e, n, bearing), or null when it can. `ground(e, n)` is the bed's
 * height (the water is 0); `hulls()` the other hulls on the water.
 */
export function blockedAt(nav, craft, e, n, bearing, { ground, hulls = () => [], depth = true, only = null } = {}) {
  const k = nav?.kinds?.[craft.kind] ?? DEFAULT_KIND;
  const draft = craft.draft ?? k.draft_m;
  const masted = craft.masted ?? k.masted;
  const L = craft.length, B = craft.beam;
  const lines = hullLines(e, n, bearing, L, B);
  const bounds = nav?.bounds;
  if (bounds) {
    for (const [pe, pn] of lines.points) {
      if (pe < bounds.e[0] || pe > bounds.e[1] || pn < bounds.n[0] || pn > bounds.n[1]) return 'the edge of the map';
    }
  }
  const channel = nav?.channel?.length > 2 ? nav.channel : null;
  if (depth) {
    for (const [pe, pn] of lines.points) {
      const d = -ground(pe, pn);
      const need = channel && insidePoly(pe, pn, channel) ? (nav.channel_depth_m ?? 0.3) : draft + (nav?.under_keel_m ?? 0.15) * 0.5;
      if (d < need) return d < 0.05 ? 'aground on the bank' : 'too shallow for her draft';
    }
  }
  if (only === 'depth') return null;
  for (const o of nav?.obstacles ?? []) {
    if (o.stops === 'masted' && !masted) continue;
    const pts = o.pts;
    const hit = lines.points.some(([pe, pn]) => insidePoly(pe, pn, pts))
      || [lines.keel, ...lines.sides].some(([a, b]) => pts.some((p, i) => segsCross(a, b, p, pts[(i + 1) % pts.length])));
    if (hit) {
      return { pier: 'the pier', wharf: 'a wharf', drawbridge: 'the draw is down', bridge: 'the bridge is too low for her masts', raft_bridge: 'the raft bridge',
        swing_bridge: 'the bridge is closed', swing_bridge_moving: 'the bridge is swinging',
        // T-4407: the 1893 fair's launches (launch-circuit-1893.js)
        float: 'the landing float', lake: 'the launches keep off the lake',
        // T-4407: the Viking and the whaleback keep to the open lake (lake-craft-1893.js)
        inlet: 'she keeps to the open lake',
        // T-4413: a fixed footbridge over a fair lagoon, too low to pass under but at its launch opening
        low_bridge: 'the bridge is too low to pass under', landing: 'a boat landing',
        // T-4441: the brick battleship Illinois, built in the lake (battleship-illinois-1893.js)
        battleship: 'the battleship Illinois' }[o.kind] ?? 'something in the way';
    }
  }
  for (const h of hulls()) {
    if (h.id === craft.id) continue;
    const other = hullLines(h.e, h.n, h.bearing, h.length, h.beam);
    if (Math.hypot(h.e - e, h.n - n) > (h.length + L) / 2 + 4) continue;
    if (segSegDist(lines.keel[0], lines.keel[1], other.keel[0], other.keel[1]) < (h.beam + B) / 2 + 0.2) return 'another boat';
  }
  return null;
}

/**
 * @param {object} o
 *   nav () => the scene's navigation rules · ground (e, n) => bed height · hulls () => every
 *   hull on the water · standable (e, n) => true where the visitor can be put down · onBoard
 *   (craft, aboard) · say (text) · reducedMotion () => true when a change of view is not glided (Settings › Look › Motion when not given)
 *   · now () => seconds, the way aboard's clock (a test's; performance.now when not given)
 */
export function createBoatPilot({ nav: sceneNav = () => null, ground: sceneGround, hulls: sceneHulls = () => [], standable = () => false, onBoard = () => {}, say = () => {},
  reducedMotion, now } = {}) {
  let craft = null, cruise = 0, astern = false, rudder = 0, speed = 0, blocked = null, lastBearing = null;
  // T-4413: her own water's rules while she is held, where she brings them; the scene's otherwise.
  const nav = () => (craft?.rules?.nav ? craft.rules.nav() : sceneNav());
  const ground = (e, n) => (craft?.rules?.ground ? craft.rules.ground(e, n) : sceneGround?.(e, n));
  const hulls = () => (craft?.rules?.hulls ? craft.rules.hulls() : sceneHulls());
  // T-4413: her captain while he sails her (boat-captain.js), and the walk to the helm when he hands it over.
  let captain = null, handOver = false;
  let landing = null;
  // T-3553 (Kevin, 2026-12-11: "all of them should have a boarding and deboarding animation not just
  // flash jump and you are driving"): taking a boat, the eye walks to her side, over the rail and to
  // the helm; going ashore, back over the rail to the spot on the bank or the deck (board-way.js).
  const boardWay = createBoardWay({ ...(reducedMotion ? { reducedMotion } : {}), ...(now ? { now } : {}) });
  let stepOn = false, stepping = null, boardedFrom = null;
  // T-4118: from the helm, from behind and above, or from overhead (drive-view.js); V steps through them.
  const eye = createDriveView({ reducedMotion });
  const pilot = {
    get active() { return !!craft; },
    get craft() { return craft; },
    get speed() { return speed; },
    get blocked() { return blocked; },
    get cruise() { return cruise; },
    /** T-4118: the view at the helm: 'helm', 'chase' or 'overhead'. */
    get view() { return eye.view; },
    /** T-4118: the next view (V, the bar's view key); null when no boat is held. */
    cycleView() { return craft && !boardWay.active ? eye.cycle() : null; },
    /** T-3553: true while the eye goes aboard to the helm or ashore. */
    get stepping() { return !!(stepOn || stepping || boardWay.active); },
    /** T-4413: true while her captain sails her and the visitor rides. */
    get captained() { return !!captain; },
    /** T-4413: 'under way', 'alongside' (being laid at her berth) or 'moored'; null at the visitor's helm. */
    get captainPhase() { return captain?.phase ?? null; },

    /**
     * T-4413: aboard as a passenger: her captain sails `plan` (boat-captain.js loopPlan or
     * outAndBackPlan). False if a boat is already held or there is no plan.
     */
    ride(c, plan) {
      if (craft || !c || !plan?.pts?.length) return false;
      if (!pilot.take(c)) return false;
      captain = createCaptain(plan, c);
      return true;
    },
    /** T-4413: the captain hands the visitor the helm; the eye walks from her deck to it. */
    takeHelm() {
      if (!craft || !captain) return false;
      captain = null; handOver = true;
      return true;
    },

    /** Aboard and at the helm. False if a boat is already held. */
    take(c) {
      if (craft || !c) return false;
      craft = c;
      cruise = 0; astern = false; rudder = 0; speed = 0; blocked = null; lastBearing = null;
      eye.reset(); captain = null; handOver = false;
      stepOn = boardWay.moves; stepping = null; landing = null; boardedFrom = null; boardWay.cancel();
      try { c.begin(); } catch { /* the layer keeps the boat as it was */ }
      onBoard(c, true);
      return true;
    },

    /**
     * Before the walk: the movement keys are the helm while aboard. A push forward sets the
     * pace and it holds; a pull back takes the way off, and held from a stand goes astern.
     */
    drive(intent) {
      if (!craft || !intent) return false;
      // T-4413: her captain has the helm: the keys move nobody; the visitor looks about.
      if (captain) { intent.forward = 0; intent.strafe = 0; intent.rise = 0; intent.sprint = false; return true; }
      const f = clamp(intent.forward ?? 0, -1, 1), s = clamp(intent.strafe ?? 0, -1, 1);
      const push = Math.hypot(f, s);
      const along = push > 0.15 && Math.abs(f) >= Math.abs(s) - 1e-9;
      if (along && f > 0) { cruise = Math.max(cruise, Math.min(1, push)); astern = false; }
      else if (along && f < 0) {
        if (speed > 0.15) cruise = 0;
        else astern = true;
        cruise = 0;
      } else if (astern && !(along && f < 0)) astern = false;
      rudder = Math.abs(s) > 0.1 ? s : 0;
      intent.forward = 0; intent.strafe = 0; intent.rise = 0; intent.sprint = false;
      return true;
    },

    /** One frame: the boat makes her way, turns to her helm, and stops short of what she meets. */
    update(dt) {
      if (!craft) return;
      dt = Math.min(Math.max(dt, 0), 0.1);
      if (captain) {
        // T-4413: the captain sets the helm a visitor would; laying her alongside, he puts her there.
        const cmd = captain.steer(craft.pose, speed, blocked, dt);
        if (cmd.glide) {
          speed = cmd.done ? 0 : 0.3; cruise = 0; astern = false; rudder = 0; blocked = null;
          craft.move(cmd.glide, { speed, rudder: 0 });
          return;
        }
        cruise = cmd.cruise; astern = cmd.astern; rudder = cmd.rudder;
      }
      const rules = nav();
      const k = rules?.kinds?.[craft.kind] ?? DEFAULT_KIND;
      const max = k.max_speed_m_s;
      const target = astern ? -0.35 * max : cruise * max;
      const a = k.accel ?? 0.3;
      speed += clamp(target - speed, -a * 1.6 * dt, a * dt);
      if (Math.abs(speed) < 0.005 && target === 0) speed = 0;
      const p = craft.pose;
      // Steerage way: a big hull answers her helm only when moving; a small boat pivots on her oars.
      const way = craft.masted ? clamp(Math.abs(speed) / 1.4, 0.12, 1) : clamp(0.45 + Math.abs(speed) / max, 0.45, 1.2);
      const dB = rudder * k.turn_deg_s * way * dt * (speed < -0.05 ? -1 : 1);
      const nb = (p.bearing + dB + 360) % 360;
      const ne = p.e + Math.sin(nb * DEG) * speed * dt, nn = p.n + Math.cos(nb * DEG) * speed * dt;
      // A boat already touching (taken off a bank, left in the shallows) may work herself off:
      // only a crib, a deck, a bridge or another hull stops her until she floats free.
      const ask = { ground, hulls, depth: !blockedAt(rules, craft, p.e, p.n, p.bearing, { ground, hulls, depth: true, only: 'depth' }) };
      const why = (ne !== p.e || nn !== p.n || dB) ? blockedAt(rules, craft, ne, nn, nb, ask) : null;
      if (!why) { craft.move({ e: ne, n: nn, bearing: nb }, { speed, rudder }); blocked = null; return; }
      // Whatever stops her takes her way off; turning where she lies is still allowed if that is clear.
      const turnBlocked = dB ? blockedAt(rules, craft, p.e, p.n, nb, ask) : 'still';
      craft.move({ e: p.e, n: p.n, bearing: turnBlocked ? p.bearing : nb }, { speed: 0, rudder });
      if (why !== blocked && !captain) say(`Held: ${why}`);
      blocked = why;
      speed = 0; cruise = 0; astern = false;
    },

    /** After the walk: the eye is at the helm. The view turns with the boat. */
    hold(walker, WALK) {
      const s = walker?.state;
      if (!s) return false;
      const eyeH = WALK?.eyeHeight ?? 1.6;
      const floorAt = (e, n) => { const g = walker.surfaceAt?.(e, n); return Number.isFinite(g) ? g : ground?.(e, n); };
      if (stepping && !craft) {
        // T-3553: ashore: from the eye where it is, over her rail and down onto the bank or the deck.
        const st = stepping;
        if (!st.begun) {
          st.begun = true;
          const fr = st.frame, lf = toFrame(fr, st.to.e, st.to.n), g = floorAt(st.to.e, st.to.n);
          const landEye = (Number.isFinite(g) ? g : fr.y) + eyeH;
          boardWay.begin({ dir: 'off', from: eyeOf(walker), frame: fr, follow: false, eyeH, ground: floorAt,
            nodes: [...hullKeys({ side: Math.sign(lf.r) || 1, beam: st.beam, f: clamp(lf.f, -st.length / 2 + 0.8, st.length / 2 - 0.8),
              fromEye: landEye - fr.y, deckEye: st.deckEye }).reverse(), { e: st.to.e, n: st.to.n, y: landEye, bearing: bearingTo(st.to.e, st.to.n, fr.e, fr.n) }] });
        }
        const q = boardWay.place(null, null);
        if (q) { eyeTo(walker, q, eyeH); if (!q.done) return true; }
        stepping = null;
      }
      if (landing && !craft) {
        const l = landing; landing = null;
        walker.teleport({ local_e: l.e, local_n: l.n, yaw_deg: walker.bearingDeg, pitch_deg: l.level ? 0 : s.pitch / DEG });
        return false;
      }
      if (!craft) return false;
      if (s.flying) { pilot.leave({ land: false }); return false; }
      const p = craft.pose, helm = craft.helm ?? { x: 0, y: 1.6, z: 0 };
      // T-4413: riding, the visitor stands at her passenger place (beside her helm when she names none).
      const h = captain ? (craft.seat ?? { x: helm.x - Math.min(2, (craft.length ?? 6) * 0.12), y: helm.y, z: helm.z ? -helm.z : -Math.min(0.7, (craft.beam ?? 2) * 0.25) }) : helm;
      const b = p.bearing * DEG, fe = Math.sin(b), fn = Math.cos(b);
      const water = p.y ?? 0;
      const seat = { e: p.e + fe * h.x + fn * h.z, n: p.n + fn * h.x - fe * h.z, y: water + h.y };
      // T-3553: taking her, the eye goes from where the visitor stood to her side, over the rail and
      // to the helm; from a bank too far to step from (a schooner hailed in the stream) a boat puts
      // them alongside first.
      const fr = { e: p.e, n: p.n, y: water, bearing: p.bearing };
      if (stepOn) {
        stepOn = false;
        const from = eyeOf(walker);
        if (from) {
          const lf = toFrame(fr, from.e, from.n), half = Math.max(0.3, (craft.beam ?? 2) / 2), L = craft.length ?? 6;
          const fAt = clamp(lf.f, -L / 2 + 0.8, L / 2 - 0.8);
          const far = Math.hypot(Math.max(0, Math.abs(lf.r) - half), Math.max(0, Math.abs(lf.f) - L / 2)) > 8;
          const nodes = hullKeys({ side: Math.sign(lf.r) || 1, beam: craft.beam ?? 2, f: fAt, fromEye: far ? 0.9 : from.y - water, deckEye: h.y });
          // where they stepped aboard is where they step off again, while she still lies there
          boardedFrom = far ? null : { e: from.e, n: from.n };
          boardWay.begin({ dir: 'on', from, frame: fr, seatEye: seat, endBearing: p.bearing, eyeH, ground: floorAt, nodes: [...nodes, 'seat'] });
        }
      }
      if (handOver) {
        // T-4413: handed the helm, the visitor walks along her deck to it.
        handOver = false;
        const from = eyeOf(walker);
        if (from && boardWay.moves) boardWay.begin({ dir: 'on', from, frame: fr, seatEye: seat, endBearing: p.bearing, eyeH, ground: floorAt, nodes: ['seat'] });
      }
      if (boardWay.active) {
        const q = boardWay.place(fr, seat);
        if (q) { eyeTo(walker, q, eyeH); if (q.done) lastBearing = p.bearing; return true; }
      }
      // T-4118: the view picked (the helm's, behind, overhead), never below the bank or the water.
      const floor = (fe2, fn2) => { const g = ground?.(fe2, fn2); return Number.isFinite(g) ? Math.max(water, g) : water; };
      const { e, n, y, pitch, above } = eye.place(seat, { e: p.e, n: p.n, y: water, bearing: p.bearing, length: craft.length }, { floor, pitch: s.pitch });
      s.e = e; s.n = n; s.eyeY = y;
      if (pitch !== null) s.pitch = pitch;
      s.groundY = y - (WALK?.eyeHeight ?? 1.6);
      s.altitude = above; s.stepEase = 0; s.bob = 0;
      // Taking the helm, the visitor faces her bow; after that the view turns with her.
      s.yaw = bearingToYaw(lastBearing === null ? p.bearing : (walker.bearingDeg + turn(lastBearing, p.bearing) + 360) % 360);
      lastBearing = p.bearing;
      walker.apply();
      return true;
    },

    /**
     * Go ashore: the nearest dry ground or deck within a long step of the side, or, from out on
     * the water, the nearest anywhere (a boat rows the visitor in). Returns the words said.
     */
    leave({ land = true } = {}) {
      if (!craft) return null;
      const c = craft;
      let to = null, far = false;
      if (land) {
        const p = c.pose;
        const reach = c.beam / 2 + 6;
        const near = (r0, r1, dr, steps) => {
          for (let r = r0; r <= r1; r += dr) {
            let best = null;
            for (let i = 0; i < steps; i++) {
              const a = (i / steps) * Math.PI * 2;
              const e = p.e + Math.sin(a) * r, n = p.n + Math.cos(a) * r;
              if (standable(e, n)) { const d = Math.hypot(e - p.e, n - p.n); if (!best || d < best.d) best = { e, n, d }; }
            }
            if (best) return best;
          }
          return null;
        };
        // T-3553: back onto the quay or bank they stepped aboard from, while she still lies alongside it
        if (boardedFrom && standable(boardedFrom.e, boardedFrom.n)) {
          const lf = toFrame({ e: p.e, n: p.n, bearing: p.bearing }, boardedFrom.e, boardedFrom.n);
          if (Math.abs(lf.r) - c.beam / 2 <= 6 && Math.abs(lf.f) - c.length / 2 <= 2) to = { ...boardedFrom, d: Math.hypot(boardedFrom.e - p.e, boardedFrom.n - p.n) };
        }
        to ??= near(c.beam / 2 + 0.8, reach + c.length / 2, 1, 36);
        if (!to) { to = near(reach + c.length / 2, 1600, 8, 48); far = !!to; }
        if (!to) { say('No shore to put you on'); return null; }
        // Ashore from the view behind or overhead, the visitor looks level again (T-4118).
        landing = { e: to.e, n: to.n, level: eye.view !== 'helm' };
        // T-3553: and first the eye goes over her rail to it (hold); a boat rowing them in from afar does not.
        if (!far && boardWay.moves) {
          const p = c.pose;
          stepping = { frame: { e: p.e, n: p.n, y: p.y ?? 0, bearing: p.bearing }, to, beam: c.beam ?? 2, length: c.length ?? 6,
            deckEye: (c.helm ?? { y: 1.6 }).y, begun: false };
        }
      }
      stepOn = false; boardWay.cancel(); captain = null; handOver = false;
      craft = null; speed = 0; cruise = 0; rudder = 0; blocked = null; lastBearing = null;
      eye.reset();
      try { c.end(); } catch { /* the layer takes her back as she lies */ }
      onBoard(c, false);
      const words = far ? 'A boat rows you ashore' : 'Ashore';
      if (land) say(words);
      return words;
    },
  };
  return pilot;
}
