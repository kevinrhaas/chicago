/**
 * pier-gang.js — the men of the federal harbour works, at work on the 1835 piers (T-1407).
 *
 * The works were building both piers through the season of 1835, and the piers stood empty until
 * a source gave the gang a number (data/reconstruction/1835_vessels_in_port.json,
 * `the_gang_on_the_harbour_works`). data/boats/vessels_1835.json `works` (tools/lay_vessels.py)
 * gives each man his post: where on the deck he stands, what he is at (a human-tasks.js kind) and,
 * for a man carrying, the second place he carries to. This module stands them there:
 *
 *  - in the works' hours by daylight, never in winter; at noon they stand down where they are;
 *  - near the visitor only, the men nearest a pier's head first, as many as the detail allows;
 *  - when the day ends before the visitor's eyes they walk off along the deck to the shore, and
 *    come out along it in the morning, so nobody vanishes from a pier in view.
 *
 * Each is a carded person of data/residents/transients/ and answers a pick with his own card.
 * vessels.js makes this layer, steps it and picks through it.
 */
import * as THREE from 'three';
import { resolveHumanIdentity } from './human-identity.js';

/** A pier's men are made while the camera is this near its working end (by detail), and let go past LET_GO_M more. */
export const GANG_NEAR_M = { full: 170, balanced: 150, light: 130 };
const LET_GO_M = 25;
/** How many of a pier's men are drawn at once. */
export const GANG_CAP = { full: 16, balanced: 10, light: 5 };
/** Made a few at a time, so arriving at a pier is not one long frame. */
const MADE_PER_TICK = 3;
const TICK_S = 0.25;
/** Nearer than this a man walks on and off the pier; further he is simply there or not. */
const SEEN_M = 150;
/** How long a man carrying waits at each end while the load changes hands. */
const LOAD_S = [4.5, 7];
/** An hour that moves on by more than this between ticks was set, not lived through. */
const HOUR_STEP = 0.2;

const BASIS = {
  crew: 'One of the hands a cited complement gives this vessel, drawn by this project; no source names him (L-crews-gang-1835-1407).',
  works: 'One of the gang a cited estimate gives one lake pier, drawn by this project; no source names him (L-crews-gang-1835-1407).',
};

/** The instance a named hand is made from: his person, his body, where he stands. */
export function handInstance({ person, asset_id }, { scene, kind, liberty, e, n, heading = 0, state = 'standing', phase = 0 }) {
  return {
    id: `hand:${person}`, contract_version: 1, scene: String(scene), display: 'shown', review_required: false,
    person_id: person, appearance: { asset_id },
    placement: { local_e: e, local_n: n, heading_deg: heading, anchor: 'terrain' },
    animation: { clip: 'idle', loop: true, phase }, behaviour: { state },
    interaction: { selectable: true, radius_m: 3, opens: 'resident_card' }, lod: { policy: 'auto' },
    provenance: { grade: 'reconstructed', basis: BASIS[kind], liberty },
  };
}

const segment = { from: new THREE.Vector3(), to: new THREE.Vector3(), on: new THREE.Vector3() };
/** How far along `ray` it passes within a hand's breadth of a standing figure, or null. */
export function rayMeets(ray, actor) {
  if (!actor?.root?.visible || !actor.body) return null;
  const p = actor.root.position;
  segment.from.copy(p); segment.to.copy(p).setY(p.y + 1.75);
  if (ray.distanceSqToSegment(segment.from, segment.to, segment.on, null) > 0.35 * 0.35) return null;
  return ray.origin.distanceTo(segment.on);
}

/** 'work' in the works' hours, 'rest' between two spans of them, 'off' outside them. */
export function gangHour(works, hour, season) {
  if (works.idle_seasons?.includes(season)) return 'off';
  if (!Number.isFinite(hour)) return 'work';
  if (works.hours.some(([from, to]) => hour >= from && hour < to)) return 'work';
  return hour >= works.hours[0][0] && hour < works.hours.at(-1)[1] ? 'rest' : 'off';
}

const bearing = (a, b) => (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI + 360) % 360;

/**
 * @param {object} o works (the doc's rows) · scene · tier · humans () => the people layer ·
 *   people () => the scene's people once loaded, else null · problems
 */
export function createPierGang({ works, scene, tier, humans, people, problems = [] }) {
  const group = new THREE.Group();
  group.name = 'pier-gang';
  const cap = GANG_CAP[tier] ?? GANG_CAP.full, near = GANG_NEAR_M[tier] ?? GANG_NEAR_M.full;
  let tick = 0, clock = 0, lastHour = null, failed = false;
  const piers = works.map((rec) => {
    const at = rec.hands.map((h) => h.at);
    const mid = [0, 1].map((i) => at.reduce((s, p) => s + p[i], 0) / at.length);
    return { rec, mid, men: [], shore: rec.shore };
  });

  function make(pier, row, k, walkOn) {
    const start = walkOn ? pier.shore : row.at;
    const instance = handInstance(row, { scene, kind: 'works', liberty: pier.rec.liberty, e: start[0], n: start[1], heading: row.heading, phase: (k * 0.29) % 1 });
    const identity = resolveHumanIdentity(instance, { sceneId: String(scene), people: people() });
    const actor = humans().createActor(instance, { identity });
    group.add(actor.root);
    const man = { row, k, actor, mode: null, until: 0, end: 0, name: identity.person?.name ?? null };
    pier.men.push(man);
    if (walkOn) go(man, row.at, row.heading, () => { man.mode = null; });
    return man;
  }
  function letGo(pier, man) {
    man.actor.dispose();
    man.actor.root.removeFromParent();
    pier.men.splice(pier.men.indexOf(man), 1);
  }
  function go(man, to, heading, then) {
    man.mode = 'walk';
    const { e, n } = man.actor;
    if (!man.actor.walkPath([{ e, n }, { e: to[0], n: to[1] }], { endHeading: heading, onArrive: then })) then();
  }

  /** What a man does now: at his post, his work; carrying, from one place to the other and back. */
  function step(pier, man, phase) {
    const { row, actor } = man;
    if (man.mode === 'walk') return;
    if (phase === 'rest' || row.task === 'stand') {
      if (man.mode !== 'rest') { man.mode = 'rest'; actor.setTask?.(null); actor.setState('standing'); }
      return;
    }
    if (man.mode !== 'work') {
      man.mode = 'work';
      actor.setTask?.(row.task); actor.setState('working');
      man.until = clock + LOAD_S[0] + (man.k % 4) * 0.7;
      return;
    }
    if (!row.to || clock < man.until) return;
    // Loaded or empty, on to the other end; the load is put down and taken up there (humans.js stepHaul).
    const next = man.end ? row.at : row.to, face = bearing(man.end ? row.to : row.at, next);
    go(man, next, face, () => { man.end = man.end ? 0 : 1; man.mode = 'work'; actor.setState('working'); man.until = clock + LOAD_S[0] + ((man.k * 7 + man.end) % 5) / 4 * (LOAD_S[1] - LOAD_S[0]); });
  }

  function manage(pier, camera, hour, season, jumped) {
    const d = Math.hypot(pier.mid[0] - camera.position.x, pier.mid[1] + camera.position.z);
    const phase = gangHour(pier.rec, hour, season);
    if (d > near + (pier.men.length ? LET_GO_M : 0) || (phase === 'off' && (jumped || d > SEEN_M))) {
      while (pier.men.length) letGo(pier, pier.men[0]);
      return;
    }
    if (phase === 'off') {
      for (const man of pier.men) {
        if (man.leaving) continue;
        man.leaving = true;
        man.actor.setTask?.(null);
        go(man, pier.shore, null, () => { man.gone = true; });
      }
      for (const man of pier.men.filter((m) => m.gone)) letGo(pier, man);
      return;
    }
    for (const man of pier.men.filter((m) => m.leaving)) if (man.gone) letGo(pier, man);
    const have = new Set(pier.men.map((m) => m.k));
    const rows = pier.rec.hands.slice(0, cap);
    let made = 0;
    // Work beginning while the visitor looks on: they come out along the deck.
    const morning = pier.phase === 'off' && !jumped;
    if (morning) pier.arriving = true;
    for (let k = 0; k < rows.length && made < MADE_PER_TICK; k += 1) if (!have.has(k)) { make(pier, rows[k], k, !!pier.arriving); made += 1; }
    if (!made) pier.arriving = false;
    pier.phase = phase;
    for (const man of pier.men) if (!man.leaving) step(pier, man, phase);
  }

  return {
    group,
    get count() { return piers.reduce((s, p) => s + p.men.length, 0); },
    /** Whether any pier's men are wanted now, so the caller loads the people they are made from. */
    wants: (camera, hour, season) => piers.some((p) => gangHour(p.rec, hour, season) !== 'off'
      && Math.hypot(p.mid[0] - camera.position.x, p.mid[1] + camera.position.z) < near),
    update(dt, camera, hour, season) {
      if (failed) return;
      clock += dt;
      if ((tick -= dt) <= 0) {
        tick = TICK_S;
        const jumped = lastHour === null || (Number.isFinite(hour) && Math.abs(hour - lastHour) > HOUR_STEP);
        lastHour = Number.isFinite(hour) ? hour : lastHour ?? 0;
        if (humans()?.createActor && people()) {
          try {
            for (const pier of piers) {
              manage(pier, camera, hour, season, jumped);
              if (!pier.men.length) pier.phase = gangHour(pier.rec, hour, season);
            }
          } catch (err) {
            problems.push(`pier gang: ${err.message}`);
            failed = true;
          }
        }
      }
      for (const pier of piers) for (const man of pier.men) man.actor.update(dt, camera.position);
    },
    /** T-1407: where a man of the gang is, or will be when he is drawn: { e, n, actor|null }; null off work. */
    placeOf(id, hour, season) {
      for (const pier of piers) {
        const k = pier.rec.hands.findIndex((h) => h.person === id);
        if (k < 0) continue;
        const man = pier.men.find((m) => m.k === k);
        if (man) return man.leaving ? null : { e: man.actor.e ?? man.row.at[0], n: man.actor.n ?? man.row.at[1], actor: man.actor };
        return k < cap && gangHour(pier.rec, hour, season) !== 'off' ? { e: pier.rec.hands[k].at[0], n: pier.rec.hands[k].at[1], actor: null } : null;
      }
      return null;
    },
    /** The man under a ray, nearest first: { personId, actor, name, distance }. */
    pick(ray) {
      let best = null;
      for (const pier of piers) for (const man of pier.men) {
        const distance = rayMeets(ray, man.actor);
        if (distance !== null && (!best || distance < best.distance)) best = { personId: man.row.person, actor: man.actor, name: man.name, distance };
      }
      return best;
    },
    dispose() { for (const pier of piers) while (pier.men.length) letGo(pier, pier.men[0]); },
  };
}
