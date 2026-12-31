/**
 * treks-host.js — T-4123, a trek under way in the town: the year's treks read from
 * data/treks/<year>.json, the run (js/trek.js) fed four times a second from where the visitor
 * stands, its own Guide me (js/guide-me.js, a second instance, so a trek's way never fights the
 * visitor's own) planning each leg on the walking router, the banner, the goal light and the
 * screens (js/trek-view.js, js/trek-beacon.js), the visitor's records and the Daybook keepsake.
 *
 * Nothing here moves the visitor except "Jump there" on the start card, which the visitor picks.
 *
 * Contract (main.js): mountTreks(deps) -> Promise<api | null>, null in a year with no treks.
 *   api: { list, start(id, { jump }), end({ quiet }), update(dt, camera), mountList(host),
 *          records(), get state, get active, setLight(on) }
 */
import { createTrekRun, planTrekWalk, directions, bearingOf, turnOf, cardinalWord, clockText, atLookGoal, NEAR_START_M,
  readRecords, recordFinish } from './trek.js';
import { createGuide, GUIDE, project } from './guide-me.js';
import { mountTrekBanner, askTrekStart, showTrekResult, mountTrekList, directionLine } from './trek-view.js';
import { createTrekBeacon } from './trek-beacon.js';
import { formatDistance } from './units.js';
import { t } from './strings/index.js';

const TICK_S = 0.25;
export const LIGHT_KEY = 'chicago4d.treks.light';

export async function mountTreks({
  dataBase, year, walker, router, say = () => {}, units = () => 'imperial', scene = null,
  groundAt = () => 0, streetLines = [], vehicles = () => ({}), vehicleAt = () => null, busy = () => false,
  othersOpen = () => false, beforeStart = () => {}, award = null, setRoute = () => {}, storage = globalThis.localStorage,
  doc = globalThis.document, fetcher = globalThis.fetch, chime = null, pictureFor = null,
} = {}) {
  let data = null;
  try {
    const r = await fetcher(new URL(`treks/${encodeURIComponent(year)}.json`, dataBase), { cache: 'no-cache' });
    if (!r.ok) return null;
    data = await r.json();
  } catch { return null; }
  const treks = (data?.treks ?? []).filter((k) => k?.id && Array.isArray(k.goals) && k.goals.length);
  if (!treks.length) return null;
  const byId = new Map(treks.map((k) => [k.id, k]));

  const where = () => ({ e: walker.state.e, n: walker.state.n, bearingDeg: walker.bearingDeg, flying: !!walker.state.flying,
    groundY: walker.state.groundY });
  const dist = (m) => formatDistance(m, units());
  let run = null, tick = 0, lastGoalSaid = null;
  const listViews = new Set();
  // The trek's clock is the town's own: it runs with the frames (a hidden tab, a held frame or a
  // stall stops it, a long frame counts a quarter second at most), never with the wall clock.
  let gameT = 0;
  let lightOn = true;
  try { lightOn = storage?.getItem?.(LIGHT_KEY) !== 'off'; } catch { /* default on */ }

  function setLight(on) {
    lightOn = !!on; beacon.setLight(lightOn);
    try { storage?.setItem?.(LIGHT_KEY, lightOn ? 'on' : 'off'); } catch { /* not kept */ }
  }
  const banner = mountTrekBanner({ doc, parent: doc?.getElementById?.('tracker') ?? doc?.body, onEnd: () => end(), onLight: setLight, light: () => lightOn,
    // T-4153: a choice at a goal, picked on the card: its outcome moves the pack and the clock.
    onChoose: (goalId, choiceId) => { const out = run?.choose?.(goalId, choiceId) ?? null; if (out) paint(); return out; } });
  // Mount after the card so the edge marker can observe its size.
  const beacon = createTrekBeacon({ scene, groundAt, doc });
  beacon.setLight(lightOn);

  // The trek's own Guide me: a leg with a `way` (the tunnel) follows it; any other leg is planned
  // on the walking router, as Guide me plans it.
  const guide = createGuide({
    plan: (from, to) => {
      const g = run?.goal;
      if (g?.way?.length > 1) {
        const pr = project(g.way, { e: from.e, n: from.n });
        if (pr && pr.off < 25) return { points: [[from.e, from.n], pr.at, ...g.way.slice(pr.seg + 1), [to.e, to.n]] };
        const head = { e: g.way[0][0], n: g.way[0][1] };
        router?.prepare?.(from, head);
        const lead = router?.plan?.(from, head, { mode: 'walk' })?.points ?? [[from.e, from.n]];
        return { points: [...lead, ...g.way, [to.e, to.n]] };
      }
      return planTrekWalk(router, from, to, g);
    },
    where,
    say: () => {},
    units,
    flying: () => !!walker.state.flying,
    onChange: (view) => setRoute(view ? guide.routeAhead() : null),
    tuning: { ...GUIDE, arriveM: 4 },
  });

  /** Where the current goal is: a board goal's vehicle where it is now, else its own place. */
  function goalPoint(g) {
    if (!g) return null;
    if (g.kind === 'board') return vehicleAt(g.vehicle) ?? g.at;
    return g.at;
  }
  /** T-4410: riding on after a board goal that names where to get off (`ride_to`: the Court of
   *  Honor's Intramural to Administration). The walking guide waits; the light marks the stop. */
  const RIDE_OFF_M = 80;
  function ride() {
    if (!run || run.phase !== 'running' || run.index < 1) return null;
    const b = run.trek.goals[run.index - 1];
    if (b?.kind !== 'board' || !b.ride_to?.at || !vehicles()[b.vehicle]) return null;
    return b.ride_to;
  }
  let riding = null, picture = null;
  function aim() {
    const g = run?.goal;
    picture = null;
    if (g?.picture && pictureFor) {
      const current = run;
      pictureFor(g.picture).then((p) => {
        if (run === current && run.goal === g && p?.id === g.picture) picture = p;
      }).catch(() => { /* The written clue stands on its own. */ });
    }
    riding = ride();
    if (riding) { beacon.set(riding.at); guide.cancel('replaced'); setRoute(null); return; }
    if (!g) { beacon.set(null); guide.cancel('replaced'); return; }
    beacon.set(goalPoint(g));
    guide.start({ e: g.at[0], n: g.at[1], label: g.label });
  }

  function paint() {
    // The last goal's moment holds the card until the Trek complete screen (finish).
    if (run?.phase === 'complete') return;
    if (!run || run.phase === 'ended') { banner.paint(null); return; }
    const p = where(), g = run.goal;
    const there = run.phase === 'getting-there';
    const n = there ? t('trek.goal.start') : t('trek.goal', { n: run.index + 1, count: run.count });
    // T-4153: the goal said as a task to do; the start leg as getting to the start.
    const task = there ? t('trek.task.start', { place: g?.label ?? '' }) : (g?.task ?? g?.label ?? '');
    const goalById = new Map(run.trek.goals.map((x) => [x.id, x]));
    const goalsDone = there ? [] : run.done.map((d) => ({ task: goalById.get(d.id)?.task ?? goalById.get(d.id)?.label ?? d.id, took: clockText(d.took_s) }));
    let direction = '', turn = 0, left = '', arrived = false;
    const target = goalPoint(g);
    if (riding) {
      const m = Math.hypot(riding.at[0] - p.e, riding.at[1] - p.n);
      direction = t(m < RIDE_OFF_M ? 'trek.ride.off' : 'trek.ride', { stop: riding.label });
      turn = turnOf(p.bearingDeg ?? 0, bearingOf([p.e, p.n], riding.at));
      left = t('trek.left', { distance: dist(m) });
    } else if (guide.active) {
      const view = guide.view;
      direction = directionLine(directions(guide.routeAhead(), streetLines), dist);
      turn = view?.turn ?? 0;
      left = view ? t('trek.left', { distance: view.distance }) : '';
    } else if (g?.kind === 'look' && atLookGoal(g, p)) {
      const b = bearingOf([p.e, p.n], g.look_at);
      direction = t('trek.look', { dir: cardinalWord(b) });
      turn = turnOf(p.bearingDeg ?? 0, b);
    } else if (g?.kind === 'board') {
      direction = t('trek.board');
      if (target) { turn = turnOf(p.bearingDeg ?? 0, bearingOf([p.e, p.n], target)); left = t('trek.left', { distance: dist(Math.hypot(target[0] - p.e, target[1] - p.n)) }); }
    } else if (target) {
      const b = bearingOf([p.e, p.n], target);
      direction = t('trek.head.plain', { dir: cardinalWord(b) });
      turn = turnOf(p.bearingDeg ?? 0, b);
      left = t('trek.left', { distance: dist(Math.hypot(target[0] - p.e, target[1] - p.n)) });
    } else arrived = true;
    const leftS = run.timeLeft();
    const clock = leftS == null ? clockText(run.elapsed)
      : leftS >= 0 ? t('trek.clock.left', { time: clockText(leftS) }) : t('trek.clock.late');
    banner.paint({ n, picture, goal: task, title: run.trek.title, count: there ? 0 : run.count, index: run.index, goalsDone, how: there ? (run.trek.start?.how ?? '') : (g?.how ?? ''), pack: there ? [] : run.pack, more: there ? 0 : run.count - run.index - 1,
      direction, turn, left, clock, timed: leftS != null, late: leftS != null && leftS < 0, done: arrived });
  }

  function stop() {
    riding = null;
    guide.cancel('replaced');
    beacon.set(null);
    banner.paint(null);
    setRoute(null);
  }

  async function finish(result, holdMs = 0) {
    const trek = run.trek;
    const { newBest } = recordFinish(storage, trek.id, result);
    if (trek.keepsake && award) {
      try { await award({ id: `trek-${trek.id}`, keepsake: { ...trek.keepsake, family: trek.keepsake.family ?? 'Wayfinding' } }); } catch { /* the record still stands */ }
    }
    // T-4153: the last goal's moment on the card first, then the screen.
    if (holdMs > 0) await new Promise((r) => setTimeout(r, holdMs));
    if (!run || run.trek !== trek || run.phase !== 'complete') { for (const v of listViews) v.refresh(); return; }
    stop();
    for (const v of listViews) v.refresh();
    const i = treks.indexOf(trek), next = treks[(i + 1) % treks.length];
    const pick = await showTrekResult({ doc, kind: 'complete', trek, result, newBest, hasNext: treks.length > 1 });
    run = null;
    if (pick === 'again') void start(trek.id);
    else if (pick === 'next' && next) void start(next.id);
  }

  /** The visitor ends the trek (the banner's End, after its confirm). `quiet`: no screen (another
   *  outing took over). */
  async function end({ quiet = false } = {}) {
    if (!run || run.phase === 'complete' || run.phase === 'ended') return false;
    const trek = run.trek, result = run.end();
    stop();
    run = null;
    for (const v of listViews) v.refresh();
    if (quiet) return true;
    const pick = await showTrekResult({ doc, kind: 'ended', trek, result });
    if (pick === 'again') void start(trek.id);
    return true;
  }

  function onEvent(ev) {
    if (!ev) return;
    if (ev.type === 'started') {
      say(t('trek.start.said', { title: run.trek.title, goal: run.goal?.task ?? run.goal?.label ?? '' }));
      aim();
    } else if (ev.type === 'goal' || ev.type === 'complete') {
      // T-4153 (the owner, 2026-12-11: "when i hit a goal waypoint ... something should happen and
      // nothing happened, i just got a new waypoint"): the goal's moment on the card itself, its
      // place and its line of story, a soft bell, then the next goal marked new.
      const beat = ev.beat === true ? ` ${t('trek.goal.beat')}.` : ev.beat === false ? ` ${t('trek.goal.late')}.` : '';
      const last = ev.type === 'complete';
      const hold = banner.reached({ n: ev.index + 1, count: run.count, place: ev.goal.label, text: `${ev.goal.text ?? ''}${beat}`.trim(), last,
        goalId: ev.goal.id, moment: ev.moment ?? null });
      try { chime?.ring?.(); } catch { /* sound is never the trek's fault */ }
      lastGoalSaid = ev.goal.id;
      if (last) { guide.cancel('replaced'); beacon.set(null); setRoute(null); void finish(ev.result, Math.min(hold, 4500)); }
      else aim();
    }
  }

  async function start(id, { jump = false } = {}) {
    const trek = byId.get(id);
    if (!trek) return false;
    if (run) await end({ quiet: true });
    beforeStart();
    const p = where();
    const s = trek.start?.at ?? trek.goals[0].at;
    const far = Math.hypot(s[0] - p.e, s[1] - p.n) > (trek.start?.r ?? NEAR_START_M);
    let walkThere = false;
    if (far) {
      const pick = jump ? 'jump' : await askTrekStart({ doc, trek, distance: dist(Math.hypot(s[0] - p.e, s[1] - p.n)) });
      if (pick === 'cancel') return false;
      if (pick === 'jump') walker.teleport({ local_e: s[0], local_n: s[1], yaw_deg: trek.start?.yaw_deg ?? walker.bearingDeg, pitch_deg: 0 });
      else walkThere = true;
    }
    run = createTrekRun(trek, { now: () => gameT, from: walkThere ? where() : null });
    try { chime?.prepare?.(); } catch { /* no sound yet */ }
    tick = TICK_S;
    lastGoalSaid = null;
    if (run.phase === 'running') say(t('trek.start.said', { title: trek.title, goal: run.goal?.task ?? run.goal?.label ?? '' }));
    else say(t('trek.start.far', { title: trek.title, place: trek.start?.label ?? '', distance: dist(Math.hypot(s[0] - p.e, s[1] - p.n)) }));
    aim();
    paint();
    for (const v of listViews) v.refresh();
    return true;
  }

  // Esc (B on a controller) asks "End trek?" when nothing else is open to take the key.
  doc?.defaultView?.addEventListener?.('keydown', (e) => {
    if (!run || banner.asking || e.defaultPrevented || e.key !== 'Escape') return;
    if (e.target?.closest?.('input, textarea, select, [contenteditable="true"]') || othersOpen(e)) return;
    e.preventDefault();
    banner.ask();
  }, { capture: true });

  return {
    list: treks,
    data,
    start,
    end,
    records: () => readRecords(storage),
    get state() {
      return run ? { id: run.trek.id, phase: run.phase, index: run.index, count: run.count, goal: run.goal?.id ?? null,
        elapsed: run.elapsed, result: run.result, pack: run.pack, chosen: run.chosen, choosing: banner.choosing } : null;
    },
    get active() { return !!run; },
    get light() { return lightOn; },
    setLight,
    // T-4409: Home's Treks lists them too, and its pick goes into the town first (`onStart`).
    mountList(host, { onStart = null } = {}) {
      const view = mountTrekList(host, { treks, records: () => readRecords(storage), active: () => run?.trek.id ?? null,
        onStart: onStart ?? ((id) => { void start(id); }) });
      listViews.add(view);
      return view;
    },
    refreshList() { for (const v of listViews) v.refresh(); },
    /** Each frame. */
    update(dt, camera, { hideEdge = false } = {}) {
      if (!run) return;
      gameT += Math.min(Math.max(Number(dt) || 0, 0), 0.25);
      const paused = busy();
      if (!paused && !riding) guide.update(dt);
      beacon.update(dt, camera, { hideEdge, routed: guide.view?.straight === false });
      tick += dt;
      if (tick < TICK_S) return;
      tick = 0;
      // A vehicle goal's light goes with the vehicle (read four times a second).
      if (run.goal?.kind === 'board') beacon.set(goalPoint(run.goal));
      // Aboard and off again: the stop's light and the ride line, then the walk planned afresh.
      if (!!ride() !== !!riding) aim();
      if (!paused) {
        onEvent(run.sense(where(), vehicles()));
      }
      if (run) paint();
    },
    get lastGoalSaid() { return lastGoalSaid; },
  };
}
