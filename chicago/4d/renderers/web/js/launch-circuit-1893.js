// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * launch-circuit-1893.js — the 1893 fair's electric launches run their circuit, and a visitor can
 * ride one or drive one (T-4407).
 *
 * Kevin, 2026-12-18: "it seemed you could not board and drive the boats everything you could board
 * or drive you should be able to do both", "Or just ride if there is a captain also", and "make sure
 * we have and drive and ride the electric launches".
 *
 *  - THE CIRCUIT. Flinn, p. 20: an hour-long circuit through the lagoons, the Grand Basin and the
 *    North Pond, with landings at Horticulture (p. 81) and the Woman's Building (p. 123). The line
 *    on the water is laid by tools/lay_launch_circuit_1893.py (launch-circuit-1893-route.js). Each
 *    launch runs it at about five miles an hour, eases in alongside each landing float, lies there
 *    while people step on and off, and keeps its distance from the launch ahead. The day starts with
 *    every launch where the scene has always drawn it (water-transport-1893.js).
 *  - RIDE WITH THE PILOT. Each landing is a fair stop (fair-transit-1933.js): Board the electric
 *    launch from the float, ride round, get off at the next landing (transit-ride.js).
 *  - TAKE THE WHEEL. From a float or a bank beside her, or from a seat while riding, the visitor
 *    takes her helm (boat-pilot.js): her own way and turn, kept to the lagoons (the lake was not
 *    theirs: Higinbotham, pp. 313-314), off the floats and clear of every other craft.
 *  - HAND HER BACK. At the wheel, Hand her back to the pilot: her pilot takes her back to the
 *    circuit with the visitor aboard as a passenger. Go ashore leaves her where she lies, and her
 *    pilot brings her back to the circuit once the visitor is well away.
 *
 * Reconstructed play (docs/LIBERTIES.md L-1893-launch-circuit): the line, the pace, the time at a
 * landing, where the helm stands and how she handles are ours. Per frame: one pose per launch and a
 * few distances.
 */
import { LAUNCH_CIRCUIT_1893 } from './launch-circuit-1893-route.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => t * t * (3 - 2 * t);
/** The service: pace on the circuit (m/s, about five miles an hour), way on and off, time at a landing, room kept to the launch ahead. */
export const LAUNCH = Object.freeze({ speed_m_s: 2.2, accel: 0.22, dwell_s: 30, gap_m: 45, rejoin_m_s: 1.6 });
/** How she answers the visitor's hand (boat-pilot.js reads it as her kind). */
export const LAUNCH_KIND = Object.freeze({ draft_m: 0.6, masted: false, max_speed_m_s: 2.7, turn_deg_s: 14, accel: 0.3 });
/** The eye at her wheel: forward under the awning, standing on the inset floor (m, her frame: x ahead, y up from the water). */
export const LAUNCH_HELM = Object.freeze({ x: 4.6, y: 1.71, z: 0 });
/** From a float or a bank this near her side a visitor steps aboard (m). */
const STEP_M = 4.5;
/** A launch the visitor left goes back to the circuit once they are this far from her (m). */
const HOME_M = 260;
const STOP_NAMES = Object.freeze({ womans_landing: 'Woman’s Building landing', horticulture_landing: 'Horticulture landing' });

/** What the service runs and the words it uses: the electric launches by default (T-4407). */
export const LAUNCH_PROFILE = Object.freeze({
  kind: 'launch', navKind: 'electric_launch', spec: LAUNCH_KIND, helm: LAUNCH_HELM, pace: LAUNCH,
  word: 'electric launch', name: 'Electric launch', craftName: 'an electric launch', carPrefix: 'launch:',
  thingId: 'fair-launch:helm', floorY: 0.16, height: 2.58, airDraft: 2.8, routeName: 'Electric launch circuit',
  firstDwell: { horticulture_landing: 12, womans_landing: 22 },
  takeLabel: 'Drive the launch', takeSaid: 'At the wheel of an electric launch', takeOverSaid: 'At the wheel: the pilot steps aside',
  handLabel: 'Hand her back to the pilot', handSaid: 'The pilot takes her back to the circuit', none: 'No launch here',
  noWayBack: 'Her pilot sees no clear way back to the circuit from here: bring her nearer it',
});

/** The circuit as a closed path: the point and the bearing at any distance along it. */
export function circuitPath(route = LAUNCH_CIRCUIT_1893.route) {
  const pts = route, cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = cum.at(-1);
  const wrap = (s) => ((s % total) + total) % total;
  function at(s) {
    s = wrap(s);
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= s) lo = mid; else hi = mid; }
    const f = (s - cum[lo]) / ((cum[hi] - cum[lo]) || 1);
    return { e: pts[lo][0] + (pts[hi][0] - pts[lo][0]) * f, n: pts[lo][1] + (pts[hi][1] - pts[lo][1]) * f };
  }
  /** Her pose with her middle at s: the bearing of the chord her length spans, so she swings smoothly. */
  function pose(s, length) {
    const p = at(s), a = at(s - length / 2), b = at(s + length / 2);
    return { e: p.e, n: p.n, bearing: ((Math.atan2(b.e - a.e, b.n - a.n) / DEG) + 360) % 360 };
  }
  /** The distance along the circuit nearest (e, n), and how far off it that is. */
  function nearest(e, n) {
    let best = { s: 0, d: Infinity };
    for (let i = 1; i < pts.length; i++) {
      const [ae, an] = pts[i - 1], de = pts[i][0] - ae, dn = pts[i][1] - an, L2 = de * de + dn * dn;
      const t = L2 ? clamp(((e - ae) * de + (n - an) * dn) / L2, 0, 1) : 0;
      const d = Math.hypot(e - ae - t * de, n - an - t * dn);
      if (d < best.d) best = { s: cum[i - 1] + t * (cum[i] - cum[i - 1]), d };
    }
    return best;
  }
  return { total, cum, at, pose, nearest, wrap, sAt: (i) => cum[i] };
}

/** Stretches of the circuit that run through the same water as another stretch of it, each with those it shares. */
export function narrowsOf(path, { step = 4, apart = 11, margin = 14 } = {}) {
  const N = Math.floor(path.total / step), at = [];
  for (let i = 0; i < N; i++) at.push(path.at(i * step));
  const partner = Array.from({ length: N }, () => new Set());
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
    const along = Math.min(j - i, N - (j - i)) * step;
    if (along > 80 && Math.hypot(at[i].e - at[j].e, at[i].n - at[j].n) < apart) { partner[i].add(j); partner[j].add(i); }
  }
  const runs = [];
  for (let i = 0; i < N; i++) {
    if (!partner[i].size) continue;
    if (runs.length && runs.at(-1).i1 === i - 1) runs.at(-1).i1 = i;
    else runs.push({ i0: i, i1: i });
  }
  const runOf = (i) => runs.findIndex((r) => i >= r.i0 && i <= r.i1);
  return runs.map((r, k) => {
    const partners = new Set();
    for (let i = r.i0; i <= r.i1; i++) for (const j of partner[i]) { const p = runOf(j); if (p !== k) partners.add(p); }
    return { s0: path.wrap(r.i0 * step - margin), s1: path.wrap(r.i1 * step + margin), partners: [...partners] };
  });
}

function insidePoly(e, n, pts) {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [x, y] = pts[i], [a, b] = pts[j];
    if ((y > n) !== (b > n) && e < (a - x) * (n - y) / (b - y) + x) hit = !hit;
  }
  return hit;
}

/**
 * @param {object} o
 *   pieces: water-transport-1893.js inlandBoats().pieces (the launches are taken from them)
 *   level: the lagoons' water (m) · decks: the landing floats' decks · craft: the other inland
 *   craft ({ id, e, n, bearing, length, beam }) · ground (e, n) => the bed's height (m) ·
 *   placed (b, clock): called as she is put where she lies; false while nobody can yet step on or
 *   off (her gangways are not out) · aboard (b) => the ways on and off she gives her record (`gangway`)
 */
export function launchCircuit1893({ pieces, level, decks = [], craft = [], ground = () => -3, circuit = LAUNCH_CIRCUIT_1893,
  profile = LAUNCH_PROFILE, only = null, stops: given = null, obstacles = [], bounds = null, placed = null, aboard = null } = {}) {
  const P = profile;
  // the other craft: a list that stands still, or a function for those that move too
  const others = () => (typeof craft === 'function' ? craft() : craft);
  const path = circuitPath(circuit.route);
  const stops = [], stopAt = new Map();
  for (const g of given ?? []) { const stop = { ...g, s: g.s ?? 0 }; stops.push(stop); stopAt.set(stop.id, stop); }
  for (const place of given ? [] : circuit.places ?? []) {
    if (place.kind !== 'stop') continue;
    const piece = pieces.find((p) => p.site.id === place.id);
    const site = piece?.site;
    // The passenger stands on the float beside her open bay (water-transport-1893.js boardingPlace).
    const stop = { id: place.id, name: STOP_NAMES[place.id] ?? place.id, e: (site?.e ?? path.at(path.sAt(place.at)).e) - 3.7,
      n: site?.n ?? path.at(path.sAt(place.at)).n, y: level + 0.72, s: path.sAt(place.at) };
    stops.push(stop); stopAt.set(place.id, stop);
  }
  stops.sort((a, b) => a.s - b.s);
  const bed = (e, n) => ground(e, n) - level;
  const floats = decks.filter((d) => /_landing:/.test(d.id ?? '')).map((d, i) => ({ id: 'float:' + i, kind: 'float', pts: d.pts }));
  const gates = (circuit.gates ?? []).map((g) => ({ id: 'gate:' + g.id, kind: 'lake', pts: g.pts }));
  // the lake craft (lake-craft-1893.js) bring their own: the pier, the inlets, the edge of the map
  const nav = { kinds: { [P.navKind]: P.spec }, under_keel_m: 0.2, channel: null, obstacles: [...gates, ...floats, ...obstacles], ...(bounds ? { bounds } : {}) };

  // Narrows: where the circuit passes the same water twice (out to the North Pond and back, the
  // North Canal and the Grand Basin's bridge), one way at a time, as a pilot waits at a bridge.
  const zones = narrowsOf(path);

  const boats = [];
  for (const piece of pieces) {
    if (piece.site.kind !== P.kind || (only && !only.includes(piece.site.id))) continue;
    const { site } = piece;
    const place = (circuit.places ?? []).find((p) => p.id === site.id);
    // a craft with her own stops (a gondola) starts lying at the first of them
    const s = given ? stops[0].s : place ? path.sAt(place.at) : path.nearest(site.e, site.n).s;
    const docked = given ? stops[0] : stopAt.get(site.id) ?? null;
    const b = {
      id: site.id, piece, site, L: site.length_m, B: site.width_m, s, v: docked ? 0 : P.pace.speed_m_s,
      // the two at their floats leave a little apart, the first soon
      dwell: docked ? (P.firstDwell?.[site.id] ?? P.pace.dwell_s) : 0, stop: docked,
      mode: 'circuit', held: false, rider: false, handback: false, route: null, craft: null,
      pose: given || path.nearest(site.e, site.n).d > 2 ? { ...path.pose(s, site.length_m), y: level } : { e: site.e, n: site.n, bearing: site.heading, y: level },
      bob: boats.length * 1.7,
    };
    b.car = {
      id: P.carPrefix + site.id, name: P.name, word: P.word, seated: P.seated ?? true, roams: !!P.roams, halfWidth: b.B / 2,
      y: level + P.floorY, height: P.height, e: site.e, n: site.n, heading: site.heading, travel: null, speed: b.v,
      stop: docked, nextStop: null, body: { e: site.e, n: site.n, y: level + 0.16, length: b.L },
    };
    boats.push(b);
  }
  const byCar = new Map(boats.map((b) => [b.car.id, b]));

  function nextStop(s) {
    let best = null, bd = Infinity;
    for (const stop of stops) {
      const d = path.wrap(stop.s - s);
      if (d > 0.02 && d < bd) { bd = d; best = stop; }
    }
    return { stop: best, d: bd };
  }

  /** Put her mesh, ripples and wake where she lies; her lines and steps only alongside a float. */
  function place(b, t = 0) {
    const { mesh, glints, wake, geometry } = b.piece;
    const p = b.pose;
    const moored = b.mode === 'circuit' && b.stop && b.v === 0;
    const want = moored ? geometry.moored : geometry.free;
    if (want && mesh.geometry !== want) mesh.geometry = want;
    // a gentle heave about where she was drawn
    const y = moored ? 0 : 0.012 * (Math.sin(t * 1.3 + b.bob) - Math.sin(b.bob));
    for (const m of [mesh, glints.mesh, wake.mesh]) {
      m.position.set(p.e, m === mesh ? y : 0, -p.n);
      m.rotation.y = -p.bearing * DEG;
    }
    wake.mesh.visible = Math.abs(b.v) > 0.35;
    const c = b.car;
    // her rider's seat: amidships, or where her profile puts it (the Viking's mast stands amidships)
    const ahead = P.seatX ?? 0;
    c.body.e = p.e; c.body.n = p.n;
    c.e = p.e + Math.sin(p.bearing * DEG) * ahead; c.n = p.n + Math.cos(p.bearing * DEG) * ahead;
    c.heading = p.bearing; c.speed = Math.abs(b.v);
    const plan = P.plan ?? (P.carPrefix === 'launch:' ? 'launch' : null);
    c.floor = plan ? { plan, e: p.e, n: p.n, y: P.plan ? level : c.y, heading: p.bearing } : null;
    c.stop = placed?.(b, t) !== false && moored ? b.stop : null;
    if (aboard) Object.assign(c, aboard(b));
    c.nextStop = b.mode === 'circuit' ? nextStop(b.s).stop : null;
  }

  /** Room ahead of a launch on the circuit: to the next one on it, or to anything lying in her lane. */
  function roomAhead(b) {
    let room = Infinity;
    for (const o of boats) {
      if (o === b) continue;
      if (o.mode === 'circuit') { const d = path.wrap(o.s - b.s); if (d > 0) room = Math.min(room, d - P.pace.gap_m); continue; }
      room = Math.min(room, laneBlock(b, o.pose, o.L, o.B));
    }
    for (const c of others()) room = Math.min(room, laneBlock(b, c, c.length, c.beam));
    return room;
  }
  /** Distance she may go before her hull would come within 2 m of a craft's: its keel where its heading is known, else its swinging circle. */
  function laneBlock(b, p, length, beam = 2) {
    if (Math.hypot(p.e - b.pose.e, p.n - b.pose.n) > 90) return Infinity;
    const known = Number.isFinite(p.bearing);
    const fe = known ? Math.sin(p.bearing * DEG) : 0, fn = known ? Math.cos(p.bearing * DEG) : 0;
    const reach = known ? beam / 2 + b.B / 2 + 2 : length / 2 + b.B / 2 + 2;
    for (let k = 0; k <= 70; k += 3) {
      const q = path.at(b.s + b.L / 2 + k);
      let d;
      if (known) {
        const u = clamp((q.e - p.e) * fe + (q.n - p.n) * fn, -length / 2, length / 2);
        d = Math.hypot(q.e - p.e - fe * u, q.n - p.n - fn * u);
      } else d = Math.hypot(q.e - p.e, q.n - p.n);
      if (d < reach) return k - 4;
    }
    return Infinity;
  }

  const inZone = (o, z) => { const d = path.wrap(o.s - z.s0); return d <= path.wrap(z.s1 - z.s0); };
  /** Room before a narrows that a launch coming the other way holds (or is about to). */
  function roomForNarrows(b) {
    let room = Infinity;
    for (const z of zones) {
      if (inZone(b, z)) continue;
      const ahead = path.wrap(z.s0 - b.s);
      if (ahead > 120) continue;
      const held = boats.some((o) => o !== b && o.mode === 'circuit' && z.partners.some((p) => {
        const P = zones[p];
        if (inZone(o, P)) return true;
        // two coming to it at once from either end: the first launch of the five goes first
        return boats.indexOf(o) < boats.indexOf(b) && path.wrap(P.s0 - o.s) < 25;
      }));
      if (held) room = Math.min(room, ahead - 2);
    }
    return room;
  }

  function stepCircuit(b, dt) {
    if (b.stop && b.v === 0 && b.dwell > 0) {
      if (!b.held) b.dwell -= dt;
      if (b.dwell > 0) return;
      b.dwell = 0;
    }
    if (b.held && b.stop) return;
    const { stop, d } = nextStop(b.s);
    const a = P.pace.accel;
    const vStop = stop ? Math.sqrt(2 * a * d) : Infinity;
    const room = Math.min(roomAhead(b), roomForNarrows(b));
    const vRoom = room > 0 ? Math.sqrt(2 * a * room) : 0;
    const target = Math.min(P.pace.speed_m_s, vStop, vRoom);
    b.v = target < b.v ? Math.max(0, target) : Math.min(target, b.v + a * dt);
    const ds = b.v * dt;
    if (stop && ds >= d - 0.03 && b.v < 0.6) {
      b.s = stop.s; b.v = 0; b.stop = stop; b.dwell = P.pace.dwell_s;
    } else {
      b.s = path.wrap(b.s + ds);
      if (b.v > 0) b.stop = null;
    }
    Object.assign(b.pose, path.pose(b.s, b.L));
    slipIn(b, dt);
  }
  /** T-4407: back on the circuit a little off its line and its heading, she is eased onto both, never set there. */
  function slipIn(b, dt) {
    const k = b.slip;
    if (!k) return;
    k.t += dt;
    if (k.t >= k.over) { b.slip = null; return; }
    const w = 1 - smooth(k.t / k.over);
    b.pose.e += k.e * w; b.pose.n += k.n * w; b.pose.bearing = (b.pose.bearing + k.bearing * w + 360) % 360;
  }

  /** Her pilot takes her back to the circuit: a clear run of water to a free stretch of it. */
  function planRejoin(b) {
    const p = b.pose;
    const options = [];
    for (let s = 0; s < path.total; s += 8) {
      const q = path.at(s);
      const d = Math.hypot(q.e - p.e, q.n - p.n);
      if (d < 400) options.push({ s, d });
    }
    options.sort((x, y) => x.d - y.d);
    for (const { s } of options.slice(0, 40)) {
      // never cut in just ahead of or behind a launch on it
      if (boats.some((o) => { if (o === b || o.mode !== 'circuit') return false; const d = path.wrap(o.s - s); return Math.min(d, path.total - d) < 50; })) continue;
      const join = path.at(s);
      const into = path.at(s + 12);
      if (clearRun(p, join) && clearRun(join, into)) return { pts: [{ e: p.e, n: p.n }, join, into], s: s + 12 };
    }
    return null;
  }
  function clearRun(a, b) {
    const L = Math.hypot(b.e - a.e, b.n - a.n), steps = Math.max(1, Math.ceil(L / 2.5));
    for (let i = 0; i <= steps; i++) {
      const e = a.e + (b.e - a.e) * i / steps, n = a.n + (b.n - a.n) * i / steps;
      if (-bed(e, n) < P.spec.draft_m + 0.4) return false;
      if (nav.obstacles.some((o) => insidePoly(e, n, o.pts))) return false;
    }
    return true;
  }
  function rejoin(b) {
    const plan = planRejoin(b);
    if (!plan) {
      // Nowhere clear to steer from here: with nobody aboard, her people bring her round.
      if (b.rider) { b.mode = 'left'; return false; }
      const free = stops.length ? stops[0].s - 60 : 0;
      b.s = path.wrap(free); b.v = 0; b.mode = 'circuit'; b.stop = null;
      Object.assign(b.pose, path.pose(b.s, b.L));
      return true;
    }
    b.route = plan; b.mode = 'rejoin'; b.leg = 1;
    return true;
  }
  function stepRejoin(b, dt) {
    const r = b.route, p = b.pose;
    const goal = r.pts[b.leg];
    const want = ((Math.atan2(goal.e - p.e, goal.n - p.n) / DEG) + 360) % 360;
    const turn = ((want - p.bearing + 540) % 360) - 180;
    // (T-4407: a long hull swings no faster than she answers her helm: eighteen degrees a second is a
    // launch's, and swept the steamer's bridge along at ten metres a second)
    const swing = P.rejoinTurn ?? 18;
    p.bearing = (p.bearing + clamp(turn, -swing * dt, swing * dt) + 360) % 360;
    // way on only once she faces near enough where she is going
    const pace = Math.abs(turn) > (P.rejoinTurn ? 8 : 60) ? 0.4 : P.pace.rejoin_m_s;
    b.v += clamp(pace - b.v, -P.pace.accel * 2 * dt, P.pace.accel * dt);
    p.e += Math.sin(p.bearing * DEG) * b.v * dt;
    p.n += Math.cos(p.bearing * DEG) * b.v * dt;
    if (Math.hypot(goal.e - p.e, goal.n - p.n) < 3) {
      b.leg++;
      if (b.leg >= r.pts.length) {
        b.mode = 'circuit'; b.s = path.wrap(r.s); b.route = null; b.stop = null;
        const q = path.pose(b.s, b.L), off = { e: p.e - q.e, n: p.n - q.n, bearing: ((p.bearing - q.bearing + 540) % 360) - 180 };
        b.slip = { ...off, t: 0, over: Math.max(3, Math.hypot(off.e, off.n), Math.abs(off.bearing) / (swing * 0.4)) };
      }
    }
  }

  let clock = 0, visitor = null;
  /** One frame of the service (fair-transit-1933.js calls it, and steps it on to make a launch due). */
  function update(dt = 0) {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    clock += dt;
    for (const b of boats) {
      if (b.mode === 'circuit') stepCircuit(b, dt);
      else if (b.mode === 'rejoin') stepRejoin(b, dt);
      else if (b.mode === 'left' && visitor && Math.hypot(visitor.e - b.pose.e, visitor.n - b.pose.n) > HOME_M) rejoin(b);
      place(b, clock);
    }
  }
  for (const b of boats) place(b);

  /** The line, as fair-transit-1933.js reads a service. */
  const line = {
    stops,
    word: P.word,
    cars: () => boats.filter((b) => b.mode === 'circuit' || b.rider).map((b) => b.car),
    update,
    hold(id, on) {
      const b = byCar.get(id);
      if (!b || (on && !b.stop)) return;
      // (T-4407: time to draw in the gangways behind whoever has just come up one)
      if (!on && b.held && b.stop) b.dwell = Math.max(b.dwell, P.leaveS ?? 0);
      b.held = on;
    },
    riding(id, on) { const b = byCar.get(id); if (b) b.rider = on; },
    owns: (id) => byCar.has(id),
    routes: [{ name: P.routeName, word: P.word, pts: [...circuit.route] }],
  };

  /* ------------------------------------------------------------ the helm (boat-pilot.js) */
  function hullsFor(b) {
    const out = [];
    for (const o of boats) if (o !== b) out.push({ id: o.car.id, e: o.pose.e, n: o.pose.n, bearing: o.pose.bearing, length: o.L, beam: o.B });
    for (const c of others()) out.push({ id: c.id, e: c.e, n: c.n, bearing: c.bearing, length: c.length, beam: c.beam });
    return out.filter((h) => Math.hypot(h.e - b.pose.e, h.n - b.pose.n) < 200);
  }
  function craftOf(b) {
    if (b.craft) return b.craft;
    b.craft = {
      id: b.car.id, layer: 'fair-launch', thingId: P.thingId, kind: P.navKind, masted: false,
      length: b.L, beam: b.B, draft: P.spec.draft_m, airDraft: P.airDraft, helm: P.helm,
      name: P.craftName,
      get pose() { return b.pose; },
      nav: () => nav, bed, hulls: () => hullsFor(b),
      begin() { b.slip = null; b.mode = 'held'; b.held = false; b.v = 0; b.stop = null; b.route = null; b.handback = false; place(b, clock); },
      move(p, { speed = 0 } = {}) {
        b.pose.e = p.e; b.pose.n = p.n; b.pose.bearing = p.bearing; b.v = speed;
        place(b, clock);
      },
      end() {
        b.v = 0;
        if (b.handback) { b.handback = false; if (!rejoin(b)) b.mode = 'left'; }
        else b.mode = 'left';
        place(b, clock);
      },
    };
    return b.craft;
  }

  // One Interact thing stands at whichever launch is nearest the visitor.
  let pilot = () => null, ride = () => null, say = () => {}, source = () => null;
  let near = null;
  const ridingLaunch = () => { const a = ride()?.aboard; return a ? byCar.get(a.id) ?? null : null; };
  const atWheel = () => { const c = pilot()?.craft; return c?.layer === 'fair-launch' && c.thingId === P.thingId ? byCar.get(c.id) ?? null : null; };
  const busy = () => { const p = pilot(); if (!p) return 'Nobody can take a boat here'; if (p.active) return 'Already at the helm of a boat'; return null; };
  const take = { id: 'pilot', label: P.takeLabel, iconName: 'enter',
    said: () => P.takeSaid,
    refuse: () => (near ? busy() : P.none),
    steps: [{ label: 'Stepping aboard', run: (t) => { if (t === 0 && near) pilot()?.take(craftOf(near)); }, until: () => !pilot()?.stepping, timeout: 8 }] };
  const takeOver = { id: 'pilot', label: P.takeLabel, iconName: 'enter',
    said: () => P.takeOverSaid,
    refuse: () => busy(),
    steps: [{ label: 'To the wheel', run: (t) => {
      if (t !== 0) return;
      const b = ridingLaunch();
      if (!b) return;
      ride()?.leave('travel', { land: false });
      // T-4407: from the far end of a long deck the eye is not flown to the wheel through her funnel
      pilot()?.take(craftOf(b), { aboard: true });
    }, until: () => !pilot()?.stepping, timeout: 8 }] };
  const handBack = { id: 'handback', label: P.handLabel, iconName: 'back',
    said: () => P.handSaid,
    refuse: () => {
      const b = atWheel();
      if (!b) return 'Not at the wheel';
      return planRejoin(b) ? null : P.noWayBack;
    },
    steps: [{ seconds: 0, run: (t) => {
      if (t !== 0) return;
      const b = atWheel();
      if (!b) return;
      b.handback = true;
      pilot()?.leave({ land: false });
      // and the visitor rides on with her, a passenger
      const r = ride();
      if (r?.seatAboard && source()) r.seatAboard(source(), b.car, P.roams ? { r: P.helm.z, f: P.helm.x, h: P.floorY, to: P.handTo } : null);
      if (b.mode === 'left') say(P.leftSaid ?? 'Her pilot will bring her round once you are ashore');
    } }] };
  const ashore = { id: 'ashore', label: 'Go ashore', iconName: 'back', said: () => 'Ashore',
    refuse: () => (atWheel() ? null : 'Not aboard'),
    steps: [{ label: 'Going ashore', run: (t) => { if (t === 0) pilot()?.leave(); }, until: () => !pilot()?.stepping, timeout: 8 }] };
  const thing = { id: P.thingId, name: P.name, kind: 'boat', states: ['here', 'riding', 'aboard'], state: 'here',
    at: null, reach: 0, actions: { here: [take], riding: [takeOver], aboard: [handBack, ashore] } };

  /** Each frame: where the visitor is, and so which launch the Interact thing stands at. */
  function observe(e, n) {
    visitor = { e, n };
    const wheel = atWheel(), riding = ridingLaunch();
    if (wheel) { near = wheel; thing.state = 'aboard'; thing.at = [wheel.pose.e, wheel.pose.n]; thing.reach = wheel.L / 2 + 6; return; }
    // riding, the helm stays with the visitor, wherever the view stands (a long hull's view from behind is far aft)
    if (riding) { near = riding; thing.state = 'riding'; thing.at = [e, n]; thing.reach = 8; return; }
    thing.state = 'here';
    let best = null, bd = Infinity;
    for (const b of boats) {
      if (b.mode === 'rejoin' && b.rider) continue;
      // the nearest point of her keel, so her reach is measured from her side however long she is
      const fe = Math.sin(b.pose.bearing * DEG), fn = Math.cos(b.pose.bearing * DEG);
      const u = clamp((e - b.pose.e) * fe + (n - b.pose.n) * fn, -b.L / 2 + 1, b.L / 2 - 1);
      const ke = b.pose.e + fe * u, kn = b.pose.n + fn * u;
      const d = Math.hypot(e - ke, n - kn) - b.B / 2;
      if (d < bd) { bd = d; best = { b, at: [ke, kn], d: Math.hypot(e - ke, n - kn) }; }
    }
    if (best && bd <= STEP_M) { near = best.b; thing.at = best.at; thing.reach = best.d + 0.5; }
    else { near = null; thing.at = null; thing.reach = 0; }
  }

  return {
    line, boats, path, stops, zones, nav, thing, craftOf, bed, observe, update,
    /** main.js: the helm, the ride and the voice the launches use. */
    connect(o) { pilot = o.pilot ?? pilot; ride = o.ride ?? ride; say = o.say ?? say; source = o.source ?? source; },
    get near() { return near; },
    census: () => ({ circuit: boats.filter((b) => b.mode === 'circuit').length, held: boats.filter((b) => b.mode === 'held').length,
      left: boats.filter((b) => b.mode === 'left').length, rejoin: boats.filter((b) => b.mode === 'rejoin').length }),
  };
}
