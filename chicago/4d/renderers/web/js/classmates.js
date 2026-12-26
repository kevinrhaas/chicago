// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * classmates.js — T-3780: classmates drawn in the town.
 *
 * class-together.js `createTown` says where each classmate is (first name, e, n, facing, about
 * every 2 seconds). This draws each one as a person of the year: a body, dress, face and hair
 * from the visitor-person catalog's own lists for that year (visitor-person.js), chosen from
 * their uid, so the same classmate looks the same on every screen and every visit, and nobody
 * can be dressed outside the year. They walk from place to place (or run, when far behind),
 * and a name card shows their first name. They open no card and nobody stops for them.
 *
 * Nothing about a classmate's own choice of person is sent: the place is all the room holds.
 */
import { normalChoice, randomChoice, personRecord, personAsset, layPersonRow } from './visitor-person.js';

/** Farther than this from where they were drawn, a classmate is set down there, not walked. */
export const CLASSMATE_JUMP_M = 30;
/** Closer than this, they stand and only turn. */
export const CLASSMATE_STILL_M = 0.4;

/** A seeded [0, 1) from a uid (FNV-1a into mulberry32), so a classmate's look is theirs. */
export function seededRandom(key) {
  let h = 2166136261;
  for (const ch of String(key)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The person a classmate is drawn as in `year`: a choice from the year's own lists, by uid,
 * at the youngest age and clean-shaven (they are students). */
export function classmateChoice(uid, year, catalog) {
  const rand = seededRandom(`classmate:${uid}`);
  const sexes = (catalog?.sexes ?? []).map((s) => s.id);
  const sex = sexes.length ? sexes[Math.floor(rand() * sexes.length) % sexes.length] : undefined;
  const choice = randomChoice(normalChoice({ sex }, catalog), year, catalog, rand);
  // A classmate is a student: the youngest age the catalog draws, and no beard or moustache.
  const youngest = [...(catalog?.ages ?? [])].sort((x, y) => (x.years ?? 99) - (y.years ?? 99))[0];
  return { ...choice, ...(youngest ? { age: youngest.id } : {}), facial: 'none' };
}

/** How a drawn classmate gets to a new place: 'jump', 'walk' (with a speed) or 'turn'. */
export function classmateMove(from, to, everyS = 2) {
  const d = Math.hypot(to.e - from.e, to.n - from.n);
  if (d > CLASSMATE_JUMP_M) return { kind: 'jump', d };
  if (d < CLASSMATE_STILL_M) return { kind: 'turn', d };
  // Arrive about when the next place comes: a walk, or a run when they went farther.
  return { kind: 'walk', d, speed: Math.min(6, Math.max(1.3, d / everyS)) };
}

/**
 * @param {object} o
 * @param {object} o.humans       the people layer (createActor, assets.variation)
 * @param {object} o.parent       the group they are drawn in
 * @param {string} o.year
 * @param {() => object|null} o.catalog   the visitor-person catalog (api.person.catalog)
 * @param {() => object} o.eye    the camera's world position
 */
export function createClassmates({ humans, parent, year, catalog, eye }) {
  const figs = new Map();
  let gen = 0;
  async function make(uid, place) {
    const cat = catalog?.();
    if (!cat || !humans?.createActor) return null;
    const choice = classmateChoice(uid, year, cat);
    const personId = `classmate:${uid}`;
    await layPersonRow(humans, personRecord(choice, year, cat), personId);
    const instance = { id: personId, contract_version: 1, display: 'shown', scene: String(year),
      appearance: { asset_id: personAsset(choice, year, cat) },
      placement: { local_e: place.e, local_n: place.n, heading_deg: place.yaw, anchor: 'terrain' },
      behaviour: { state: 'standing' }, animation: { clip: 'idle', loop: true, phase: 0 }, lod: { policy: 'auto' },
      interaction: { opens: 'none', selectable: false },
      provenance: { grade: 'reconstructed', basis: 'A classmate walking the town with the visitor (T-3780): nobody of the town.', liberty: cat.liberty ?? null } };
    const actor = humans.createActor(instance, { identity: { kind: 'anonymous', personId, person: null, profile: null, role: null } });
    actor.e = place.e; actor.n = place.n; actor.heading = place.yaw; actor.standY = null;
    actor.setState?.('standing');
    parent?.add?.(actor.root);
    actor.place?.();
    return actor;
  }
  function move(fig, place) {
    const a = fig.actor;
    if (!a) return;
    const how = classmateMove({ e: a.e, n: a.n }, place);
    if (how.kind === 'jump') { a.stopPath?.(); a.e = place.e; a.n = place.n; a.heading = place.yaw; a.standY = null; a.place?.(); return; }
    if (how.kind === 'turn') { if (Math.abs(((place.yaw - a.heading + 540) % 360) - 180) > 10) a.turnTo?.(place.yaw); return; }
    a.walkPath?.([{ e: a.e, n: a.n }, { e: place.e, n: place.n }], { endHeading: place.yaw, speed: how.speed });
  }
  const api = {
    /** The classmates now (createTown's `seen`): new ones made, moved ones walked, gone ones taken away. */
    set(places) {
      const g = gen;
      for (const [uid, fig] of figs) {
        if (places.has(uid)) continue;
        try { fig.actor?.dispose(); } catch { /* gone already */ }
        figs.delete(uid);
      }
      for (const [uid, place] of places) {
        const fig = figs.get(uid);
        if (fig) { fig.name = place.name; fig.place = place; move(fig, place); continue; }
        const made = { actor: null, name: place.name, place };
        figs.set(uid, made);
        make(uid, place).then((actor) => {
          if (!actor) { figs.delete(uid); return; }
          if (g !== gen || figs.get(uid) !== made) { try { actor.dispose(); } catch { /* gone already */ } return; }
          made.actor = actor;
          if (made.place !== place) move(made, made.place);
        }).catch(() => { if (figs.get(uid) === made) figs.delete(uid); });
      }
    },
    update(dt) {
      if (!figs.size) return;
      const at = eye?.();
      if (!at) return;
      // T-4323: and the ground under each (figure-contact.js).
      for (const fig of figs.values()) if (fig.actor && !fig.actor.disposed) { fig.actor.update(dt, at, dt); humans.ground?.(fig.actor); }
    },
    clear() {
      gen++;
      for (const fig of figs.values()) { try { fig.actor?.dispose(); } catch { /* gone already */ } }
      figs.clear();
    },
    get size() { return figs.size; },
    /** The first name of the classmate drawn as `actor`, or null (a name card's click). */
    nameOf(actor) { for (const fig of figs.values()) if (fig.actor && fig.actor === actor) return fig.name; return null; },
    /** For the name cards: each classmate's first name, over their head. */
    get named() {
      const out = [];
      for (const fig of figs.values()) if (fig.actor && !fig.actor.disposed) out.push({ key: fig.actor.id, actor: fig.actor, name: fig.name, personId: null, grade: null, classmate: true });
      return out;
    },
  };
  return api;
}
