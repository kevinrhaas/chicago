// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * person-attention.js — the person you are looking at, or reading the card of, waits for you
 * (the teen playtest, 2026-12-05: "John Murphy is standing 1 m to my right ... he walked off
 * before I could turn").
 *
 * Someone the visitor opened a card for, or has looked straight at from near by for a moment
 * (LOOK_HOLD_S, within LOOK_M), stops where they are and turns to face the visitor; they go on
 * with their day once the card is put away or the look has been elsewhere for LET_GO_S. The hold
 * is the day engine's own (human-days.js `attend`: the walk kept, given back as it was, or
 * re-planned if the hour moved on), so nobody is hidden, moved or drawn twice: people never pop
 * in or out of sight.
 *
 * What it never does, by Kevin's standing rulings:
 *   - a card opened because the visitor walked up (`approach`) is not a reason to hold anyone:
 *     it never holds the walk, and it closes when the visitor walks away (the caller passes it
 *     as no card);
 *   - the person being followed is never held: Follow waits at a doorway on its own terms;
 *   - nobody is held while the visitor flies.
 * T-4322 (H37, round 10): a look alone (no card) asks `attend(id, { look: true })`, and one standing
 * in a chat of two keeps it, turned to the other (the day engine's own call; its release's
 * `inTalk()` is true meanwhile, and they are not turned to the visitor). A card opened for them
 * holds them as before, turned to the visitor.
 * Pure: no THREE, no DOM. tools/test_person_attention.mjs drives it with fakes.
 */

/** Looked at from no further than this (metres). */
export const LOOK_M = 12;
/** For this long (seconds) before they stop. */
export const LOOK_HOLD_S = 0.6;
/** Let go this long (seconds) after the card closes or the look moves on. */
export const LET_GO_S = 2.5;

/**
 * @param {object} o
 * @param {(id: string, o?: { look?: boolean }) => (() => void) | null} o.attend  hold person `id`; returns the release
 * @param {(id: string) => void} [o.face]                 turn a held person to the visitor again
 * @param {() => number} [o.now]                          seconds
 */
export function createPersonAttention({ attend, face = () => {}, now = () => performance.now() / 1000 } = {}) {
  const held = new Map();          // id -> { release, at }
  let lookId = null, lookSince = 0;

  function letGo(id) {
    const h = held.get(id);
    if (!h) return;
    held.delete(id);
    try { h.release(); } catch { /* the day engine's own fault, never the visitor's */ }
  }

  return {
    /**
     * One look (a few times a second).
     * @param {{ looked?: string|null, lookedM?: number, carded?: string|null,
     *           following?: string|null, flying?: boolean }} s
     */
    update({ looked = null, lookedM = Infinity, carded = null, following = null, flying = false } = {}) {
      const t = now();
      if (looked !== lookId) { lookId = looked; lookSince = t; }
      const want = new Set();
      if (!flying) {
        if (carded) want.add(carded);
        if (lookId && lookedM <= LOOK_M && t - lookSince >= LOOK_HOLD_S) want.add(lookId);
      }
      if (following) want.delete(following);
      for (const id of want) {
        const look = id !== carded;
        let h = held.get(id);
        // Held by a look and now carded: held again, as a card holds.
        if (h && h.look && !look) { letGo(id); h = null; }
        if (h) { h.at = t; if (!h.release.inTalk?.()) face(id); continue; }
        const release = attend(id, { look });
        if (typeof release === 'function') held.set(id, { release, at: t, look });
      }
      for (const [id, h] of [...held]) {
        if (id === following || flying || (!want.has(id) && t - h.at >= LET_GO_S)) letGo(id);
      }
    },
    /** Everyone held, given back (leaving the town, a jaunt taking it). */
    clear() { for (const id of [...held.keys()]) letGo(id); lookId = null; },
    /** Who is held now, for the console and the smoke. */
    get held() { return [...held.keys()]; },
  };
}
