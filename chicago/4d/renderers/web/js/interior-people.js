/**
 * interior-people.js — the people of the building the visitor is in or about to enter (T-4094),
 * and the one who comes to a street door knocked at (T-4095).
 *
 * The tickets: "Extend people's days to interior places" (nobody stands in a wall or furniture;
 * a census of people indoors), and "Knock or call at a closed door and someone from the household
 * or shop comes to it". interiors/lib/occupants.mjs says who belongs to a building, where each can
 * stand in every room their day takes them (worked out once, on the entry job's worker: door.mjs
 * prepareEntry `people`), who is in at the hour (the 1871 town's own routines, so the shop is
 * staffed from eight and shut on the Sunday, and the family is at its dinner at one) and who
 * answers a knock. This draws them.
 *
 * WHO IS DRAWN. Only the people of ONE building: the prepared one whose street door is nearest the
 * visitor within SPAWN_M, or the one the visitor stands in; their figures are let go past LET_GO_M
 * or when the building is let go. Of those in at the hour, the nearest CAP[tier] are whole figures
 * (humans.js createActor, the town's own people's bodies and dress, data/humans/inside_1871.json
 * by their routine: occupants.mjs dressPool), standing at their work or about their room, turned
 * to it; the rest of a busy building are in rooms out of sight. Nobody is named: they open no card.
 *
 * WHAT IT COSTS. No ceiling moves. The figures are drawn only in the rooms in view (the portal
 * cull's own rooms, interior-entry.js cull), nearest first, inside what the rooms, lamps, sun and
 * doors leave of the interior's draws (models.mjs DRAWS_INSIDE, T-4056's phone) and DRAWS_MAX at
 * most; the furniture is given what the people leave, and drawsInView leaves out the draws that
 * look smallest from the eye, as it did. A figure is built a slice at a time by the people layer's
 * own queue (humans.js BUILD_SLICE_MS), never by the entry's job, and at most CAP[tier] at once.
 *
 * THE DOOR. A shut street door of a building with people offers Knock beside Open door (Interact,
 * interact.js `extend`). A knock is answered after the walk to the door from where the answerer is
 * (occupants.mjs answerAt: longer from bed or from upstairs); they are put inside the door, out of
 * the leaf's swing, turned to the street, and the door swings open as Open door swings it. Nobody
 * in (a shut store on a Sunday, a house whose people are all out), nobody comes, and the door stays
 * shut. Once the visitor has come in past them, walked off, or after STAY_S, they go back to what
 * the hour has them doing: walked there over the floor where it is in view (occupants.mjs pathOn),
 * else put there.
 *
 * Nothing here knows the DOM. tools/test_interiors_people.mjs drives it with stand-in figures.
 */

/** Whole figures at once, by detail: a phone the fewest, never none. */
export const CAP = Object.freeze({ full: 6, balanced: 4, light: 3 });
/** The most of the interior's draws the people take in a frame. */
export const DRAWS_MAX = 24;
/** A building's people are drawn while the visitor is within this of one of its street doors (m), or inside it. */
export const SPAWN_M = 24;
/** And let go past this (m). */
export const LET_GO_M = 34;
/** The hour is read again this often (s). */
export const READ_S = 1;
/** A knock's own length (s), and how long a knock with nobody in waits before nobody comes. */
export const KNOCK_S = 1.0;
export const NOBODY_S = 6;
/** Whoever answers stays at the door this long at most (s), or until the visitor is LEAVE_M off it or in past them. */
export const STAY_S = 40;
export const LEAVE_M = 6;
/** A walk indoors (m/s). */
export const PACE_MPS = 1.1;

const capital = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const headingOf = (frame, D, x, z, facingDeg) => {
  const a = facingDeg * Math.PI / 180, [e0, n0] = D.toWorld(frame, x, z), [e1, n1] = D.toWorld(frame, x + Math.cos(a), z + Math.sin(a));
  return ((Math.atan2(e1 - e0, n1 - n0) * 180 / Math.PI) + 360) % 360;
};

/**
 * @param {object} o
 * @param {object} o.humans        the people layer (createActor)
 * @param {object} o.parent        what the figures are added to (the scene)
 * @param {object} o.lib           interiors/lib/occupants.mjs
 * @param {object} o.D             interiors/lib/door.mjs (toWorld, toPlan, SWING_S)
 * @param {object} o.routines      data/humans/inside_1871.json `routines`
 * @param {object} [o.pool]        occupants.mjs dressPool(inside)
 * @param {() => number} o.hour    the scene's hour now (0-24)
 * @param {() => string} [o.date]  the scene's date (ISO)
 * @param {() => string} [o.tier]  the detail now
 * @param {object} [o.interactions] interact.js: Knock is offered on the shut street doors
 * @param {(id) => object} o.entryOf  the prepared building of id (interior-entry.js's entries)
 */
export function createInteriorPeople({ humans, parent = null, lib, D, routines, pool = null, hour, date = () => null,
  tier = () => 'full', interactions = null, entryOf, problems = [], ground = null }) {
  const held = new Map();      // building id -> { x, figs: Map(person -> fig), now, since }
  const census = { built: 0, let: 0, shownMax: 0, drawsMax: 0, knocks: 0, answered: 0, unanswered: 0, walked: 0, put: 0 };
  let sinceRead = Infinity;
  const calls = new Map();     // door thing id -> call

  const hourNow = () => { const h = hour?.(); return Number.isFinite(h) ? h : 12; };
  const dateNow = () => date?.() ?? lib.SUNDAY;
  const peopleOf = (x) => x?.res?.people ?? null;
  const nowOf = (x) => lib.occupantsAt(peopleOf(x), routines, dateNow(), hourNow());

  // --- the figures ------------------------------------------------------------------------------
  function worldOf(x, stand) {
    const [e, n] = D.toWorld(x.frame, stand.at[0], stand.at[1]);
    return { e, n, y: x.frame.y + stand.floor_m, heading: headingOf(x.frame, D, stand.at[0], stand.at[1], stand.facing_deg) };
  }
  function make(x, person, stand) {
    const p = peopleOf(x).cast.find((q) => q.id === person);
    if (!p || !humans?.createActor) return null;
    const dress = lib.dressOf(pool, x.id, p);
    if (!dress?.asset_id) return null;
    const w = worldOf(x, stand);
    const id = `room:${x.id}:${person}`;
    const instance = { id, contract_version: 1, display: 'shown', scene: '1871',
      appearance: { asset_id: dress.asset_id, ...(dress.dress_of ? { dress_of: dress.dress_of } : {}) },
      placement: { local_e: w.e, local_n: w.n, heading_deg: w.heading, anchor: 'terrain' },
      behaviour: { state: 'standing' }, animation: { clip: 'idle', loop: true, phase: 0 }, lod: { policy: 'auto' },
      interaction: { opens: 'none', selectable: false, radius_m: 0 }, review_required: false, provenance: null };
    let actor;
    try {
      actor = humans.createActor(instance, { identity: { kind: 'extra', personId: null, person: null, profile: null, role: null } });
    } catch (error) { problems.push(`interior people: ${id} could not be made (${error?.message ?? error})`); return null; }
    actor.roomLight = x.light?.draw;
    actor.e = w.e; actor.n = w.n; actor.heading = w.heading; actor.standY = w.y;
    // drawn by the rooms' own cull (show), never the street's (street-through.js keeps it whole)
    if (actor.root?.userData) actor.root.userData.streetKeep = true;
    parent?.add?.(actor.root);
    actor.place?.();
    census.built++;
    return { person, label: p.label, actor, stand, room: stand.room, draws: 0, drawsAt: -1, atDoor: null };
  }
  function letGo(fig) {
    try { fig.actor.dispose?.(); } catch { /* gone already */ }
    fig.actor.root?.removeFromParent?.();
    census.let++;
  }
  function put(x, fig, stand) {
    const w = worldOf(x, stand);
    const a = fig.actor;
    a.stopPath?.();
    a.e = w.e; a.n = w.n; a.heading = w.heading; a.standY = w.y;
    a.setState?.('standing');
    a.place?.();
    fig.stand = stand; fig.room = stand.room;
    census.put++;
  }
  /** Walk `fig` over the floor to `stand` (same level), or false where no way is found. */
  function walk(x, fig, stand, onArrive = null) {
    if (fig.stand.key !== stand.key || !lib.pathOn) return false;
    const way = lib.pathOn(x.res.bake, stand.key, fig.stand.at, stand.at);
    if (!way || way.length < 2) return false;
    const y = x.frame.y + stand.floor_m;
    const pts = way.map(([px, pz]) => { const [e, n] = D.toWorld(x.frame, px, pz); return { e, n, y }; });
    const heading = worldOf(x, stand).heading;
    const ok = fig.actor.walkPath?.(pts, { speed: PACE_MPS, endHeading: heading, onArrive: () => { fig.actor.setState?.('standing'); onArrive?.(); } });
    if (!ok) return false;
    fig.stand = stand; fig.room = stand.room;
    census.walked++;
    return true;
  }
  const roomIndex = (x, id) => x.res.plan.rooms.findIndex((r) => r.id === id);
  const inView = (x, roomId) => !!x.view?.rooms?.has?.(roomIndex(x, roomId)) || !!x.view?.all;

  // --- which building, and who of it --------------------------------------------------------
  function doorsDistance(x, s) {
    let best = Infinity;
    for (const d of x.doors?.values?.() ?? []) best = Math.min(best, Math.hypot(d.thing.at[0] - s.e, d.thing.at[1] - s.n));
    return best;
  }
  function chooseBuilding(live, s, inside) {
    let best = null, bd = SPAWN_M;
    for (const x of live) {
      if (!peopleOf(x)) continue;
      if (inside(x)) return x;
      const d = doorsDistance(x, s);
      if (d < bd) { bd = d; best = x; }
    }
    // keep the one drawn until the visitor is past LET_GO_M of it
    for (const h of held.values()) if (h.x !== best && live.includes(h.x) && !best && doorsDistance(h.x, s) < LET_GO_M) return h.x;
    return best;
  }
  function wantedOf(x, h, s) {
    const now = h.now;
    const [vx, vz] = D.toPlan(x.frame, s.e, s.n);
    const vy = s.groundY ?? x.frame.y;
    const list = now.here.filter((o) => o.state === 'in' && o.stand).map((o) => ({ o, stand: o.stand,
      d: Math.hypot(o.stand.at[0] - vx, o.stand.at[1] - vz) + 6 * Math.abs(x.frame.y + o.stand.floor_m - vy) }));
    list.sort((a, b) => a.d - b.d || a.o.person.localeCompare(b.o.person));
    return list;
  }
  function read(x, h, s) {
    h.now = nowOf(x);
    const cap = CAP[tier()] ?? CAP.light;
    const want = wantedOf(x, h, s);
    const keep = new Set();
    // whoever is answering the door stays drawn
    for (const f of h.figs.values()) if (f.atDoor) keep.add(f.person);
    for (const w of want) { if (keep.size >= cap) break; keep.add(w.o.person); }
    for (const [person, f] of h.figs) {
      if (keep.has(person)) continue;
      // out of sight only: nobody vanishes in view
      if (f.atDoor || (inView(x, f.room) && h.now.here.some((o) => o.person === person && o.state === 'in'))) { keep.add(person); continue; }
      letGo(f); h.figs.delete(person);
    }
    for (const w of want) {
      if (!keep.has(w.o.person)) continue;
      const f = h.figs.get(w.o.person);
      if (!f) {
        if (h.figs.size >= cap + 1) continue;
        const made = make(x, w.o.person, w.stand);
        if (made) h.figs.set(w.o.person, made);
        continue;
      }
      if (f.atDoor || f.actor.path && !f.actor.path.arrived) continue;
      // the hour moved them: put out of sight, walked in sight, else left until it is out of sight
      if (f.stand.room !== w.stand.room || f.stand.at[0] !== w.stand.at[0] || f.stand.at[1] !== w.stand.at[1]) {
        const seen = inView(x, f.room) || inView(x, w.stand.room);
        if (!seen) put(x, f, w.stand);
        else walk(x, f, w.stand);
      }
    }
  }
  function dropBuilding(id) {
    const h = held.get(id);
    if (!h) return;
    for (const f of h.figs.values()) letGo(f);
    held.delete(id);
  }

  // --- the knock ----------------------------------------------------------------------------
  const actionFor = new Map();
  function knockAction(thing) {
    if (actionFor.has(thing.id)) return actionFor.get(thing.id);
    const call = () => calls.get(thing.id) ?? null;
    const action = {
      id: 'knock', label: 'Knock',
      get to() { return call()?.answered ? 'open' : 'closed'; },
      said: () => (call()?.answered ? `${capital(call().label)} comes to the door` : 'No one comes to the door'),
      steps: [
        { label: 'Knocking', seconds: KNOCK_S, run: (t) => { if (t === 0) begin(thing); } },
        { label: 'Waiting', until: () => !!call()?.done, timeout: 60, run: () => {} },
        { label: 'Opening', get seconds() { return call()?.answered ? D.SWING_S : 0; },
          run: (t) => { if (call()?.answered) openStep(thing)?.run?.(t); } },
      ],
    };
    actionFor.set(thing.id, action);
    return action;
  }
  const openStep = (thing) => (thing.actions?.closed ?? []).find((a) => a.id === 'open')?.steps?.[0] ?? null;
  const portalOf = (thing) => String(thing.id).split(':').slice(2).join(':');
  function begin(thing) {
    census.knocks++;
    const x = entryOf(thing.structureId);
    const portal = portalOf(thing);
    let answer = null;
    if (x && peopleOf(x)) answer = lib.answerAt(peopleOf(x), nowOf(x), portal);
    calls.set(thing.id, { thing, x, portal, answer, label: answer?.label ?? null, t: 0,
      wait: answer ? answer.delay_s : NOBODY_S, done: false, answered: false });
  }
  function stepCalls(dt, s) {
    for (const [id, c] of calls) {
      if (!c.done) {
        c.t += dt;
        if (c.t < c.wait) continue;
        c.done = true;
        if (!c.answer || !c.x || !entryOf(c.x.id)) { census.unanswered++; continue; }
        // they come to the door: put there, inside it and off the leaf, turned to the street
        let h = held.get(c.x.id);
        if (!h) { h = { x: c.x, figs: new Map(), now: nowOf(c.x) }; held.set(c.x.id, h); }
        let f = h.figs.get(c.answer.person);
        if (!f) {
          f = make(c.x, c.answer.person, c.answer.stand);
          if (f) h.figs.set(c.answer.person, f);
        }
        if (f) { put(c.x, f, c.answer.stand); f.atDoor = { since: 0, call: id, away: 0 }; }
        c.answered = true;
        census.answered++;
        continue;
      }
      if (!c.answered) { calls.delete(id); continue; }
      if (!c.thing.running) calls.delete(id);
    }
    // whoever is at a door goes back once the visitor is in past them, has walked off, or after STAY_S
    for (const h of held.values()) for (const f of h.figs.values()) {
      if (!f.atDoor) continue;
      f.atDoor.since += dt;
      const [e, n] = D.toWorld(h.x.frame, f.stand.at[0], f.stand.at[1]);
      const d = Math.hypot(e - s.e, n - s.n);
      f.atDoor.away = d > LEAVE_M ? f.atDoor.away + dt : 0;
      const [vx, vz] = D.toPlan(h.x.frame, s.e, s.n);
      const inPast = D.inRoom?.(h.x.res, h.x.frame, s.e, s.n, s.groundY) && Math.hypot(vx - f.stand.at[0], vz - f.stand.at[1]) > 2;
      if (!(inPast || f.atDoor.away > 3 || f.atDoor.since > STAY_S)) continue;
      f.atDoor = null;
      const o = h.now?.here?.find((q) => q.person === f.person && q.state === 'in' && q.stand);
      if (!o) { if (!inView(h.x, f.room)) { letGo(f); h.figs.delete(f.person); } continue; }
      if (inView(h.x, f.room) || inView(h.x, o.stand.room)) { if (!walk(h.x, f, o.stand)) f.pending = o.stand; }
      else put(h.x, f, o.stand);
    }
  }
  const unextend = interactions?.extend?.((thing, list) => {
    if (thing?.kind !== 'door' || !String(thing.id).startsWith('interior:') || thing.state !== 'closed') return list;
    const x = entryOf(thing.structureId);
    if (!x || !peopleOf(x)?.doors?.[portalOf(thing)]) return list;
    return [...list, knockAction(thing)];
  }) ?? null;

  // --- the frame ------------------------------------------------------------------------------
  const api = {
    census,
    /** The buildings drawn now and their figures (the tests and the console). */
    get held() { return held; },
    /**
     * One frame: which building's people are drawn, who of them, the knocks answered, every
     * figure advanced. `live` the prepared buildings, `s` the walker's state, `eye` a THREE.Vector3.
     */
    update(dt, live, s, eye, inside) {
      stepCalls(dt, s);
      sinceRead += Math.max(0, dt);
      const x = chooseBuilding(live, s, inside);
      for (const id of [...held.keys()]) {
        const h = held.get(id);
        if (!live.includes(h.x) || (h.x !== x && !inside(h.x) && doorsDistance(h.x, s) > LET_GO_M)
          || (x && h.x !== x && ![...h.figs.values()].some((f) => f.atDoor))) dropBuilding(id);
      }
      if (x) {
        let h = held.get(x.id);
        if (!h) { h = { x, figs: new Map(), now: null }; held.set(x.id, h); sinceRead = READ_S; }
        if (sinceRead >= READ_S) { sinceRead = 0; read(x, h, s); }
      }
      for (const h of held.values()) for (const f of h.figs.values()) {
        if (f.pending && !inView(h.x, f.room) && !inView(h.x, f.pending.room)) { put(h.x, f, f.pending); f.pending = null; }
        try { f.actor.update?.(dt, eye, dt); } catch (error) { problems.push(`interior people: ${error?.message ?? error}`); }
      }
    },
    /**
     * Show building `x`'s figures in the rooms in view, nearest first, within `allowance` draws
     * (and DRAWS_MAX); every other figure hidden. Answers the draws made.
     */
    show(x, eyePlan, allowance) {
      const h = held.get(x.id);
      if (!h) return 0;
      const rooms = x.view?.rooms ?? new Set();
      // a figure drawn last frame keeps its draws before a nearer one newly in view, so nobody
      // blinks out as the rooms in view change under the ceiling (Kevin, 2026-12-17)
      const list = [...h.figs.values()].map((f) => ({ f, d: Math.hypot(f.actor.e - (eyePlan.e ?? 0), f.actor.n - (eyePlan.n ?? 0)) }))
        .sort((a, b) => (b.f.shownLast ? 1 : 0) - (a.f.shownLast ? 1 : 0) || a.d - b.d);
      let used = 0, shown = 0;
      const budget = Math.min(DRAWS_MAX, Math.max(0, allowance));
      for (const { f } of list) {
        const root = f.actor.root;
        if (!root) continue;
        const i = roomIndex(x, f.room);
        const want = !!root.visible && f.actor.roomLight?.lit !== false && (x.view?.all || rooms.has(i));
        const n = want ? drawsOf(f) : 0;
        if (!want || used + n > budget) { root.visible = false; f.shownLast = false; continue; }
        used += n; shown++; f.shownLast = true;
        // T-4323: the floor under them (`ground`: figure-contact.js layFigure, from interior-entry.js): a
        // contact shade at the feet; under a roof the sun's map leaves it no shadow, by a sunlit window it has one.
        ground?.(f.actor);
      }
      census.shownMax = Math.max(census.shownMax, shown);
      census.drawsMax = Math.max(census.drawsMax, used);
      return used;
    },
    /** A building let go: its figures with it, and its calls. */
    release(x) {
      dropBuilding(x.id);
      for (const [id, c] of calls) if (c.x === x) calls.delete(id);
      for (const id of [...actionFor.keys()]) if (id.startsWith(`interior:${x.id}:`)) actionFor.delete(id);
    },
    /** The call at a door thing now: { answer, wait, t, done, answered } or null. */
    callAt(id) { return calls.get(id) ?? null; },
    dispose() {
      for (const id of [...held.keys()]) dropBuilding(id);
      calls.clear();
      unextend?.();
    },
  };
  /** The draws a figure makes as it stands now: its meshes' material groups (read again as its body or level changes). */
  function drawsOf(f) {
    const a = f.actor;
    const key = `${a.lod ?? -1}:${a.body ? 1 : 0}`;
    if (f.drawsAt === key) return f.draws;
    let n = 0;
    a.root.traverse?.((o) => {
      if (!o.visible || !(o.isMesh || o.isSkinnedMesh)) return;
      n += Array.isArray(o.material) ? Math.max(1, o.geometry?.groups?.length || o.material.length) : 1;
    });
    f.draws = Math.max(1, n); f.drawsAt = key;
    return f.draws;
  }
  return api;
}
