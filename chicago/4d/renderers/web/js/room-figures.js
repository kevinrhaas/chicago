// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * room-figures.js — a person who walks in off the street takes the room's light.
 *
 * The owner, 2026-12-25 (an 1871 shop near Lake and Market, in a Camera mode view): "he looks
 * pretty white inside". A room is far darker than the street, so the eye opens by several stops
 * indoors, and the rooms, their furniture and the people who belong to them (interior-people.js
 * `roomLight`) are drawn in the light baked for the room (lit.mjs). The visitor's own body, and
 * anyone else who came in from the street, kept the sun's and the sky's light at that opened
 * exposure and burned out to white.
 *
 * A figure's body keeps the materials it was built with. While it stands in a prepared building's
 * room it wears copies of them lit by that room (lit.mjs lightFigure, the same copies the people
 * indoors are built in); back on the street its own go on again. The copies are kept for the next
 * time through the door and let go with the body or the building.
 */

/**
 * @param {object} o
 * @param {(e, n, y) => object|null} o.lightAt  the light (lit.mjs createEntryLight) of the room at a
 *                                              point whose floor is y, or null out of doors
 */
export function createRoomFigures({ lightAt }) {
  const worn = new Map();   // actor -> { body, draw, pieces: [[mesh, street, lit]], owned, on }

  function wear(w, on) {
    if (w.on === on) return;
    // a mesh given another material since (a change of clothes) is left as it is
    for (const [mesh, street, lit] of w.pieces) if (mesh.material === (on ? street : lit)) mesh.material = on ? lit : street;
    w.on = on;
  }
  function forget(actor) {
    const w = worn.get(actor);
    if (!w) return;
    worn.delete(actor);
    wear(w, false);
    for (const m of new Set(w.owned)) m.dispose?.();
  }
  /** Dress one figure for where it stands. Answers whether it is in a room's light. */
  function light(actor) {
    const body = actor?.body, at = actor?.root?.position;
    // the people of the building are built in its light already
    if (!body?.scene || !at || actor.disposed || actor.roomLight) { forget(actor); return false; }
    const draw = lightAt(at.x, -at.z, at.y);
    let w = worn.get(actor);
    if (w && (w.body !== body || (draw && w.draw !== draw))) { forget(actor); w = null; }
    if (!draw) { if (w) wear(w, false); return false; }
    if (!w) {
      const before = [], owned = [];
      body.scene.traverse((o) => { if (o.isMesh) before.push([o, o.material]); });
      draw.lightFigure(body.scene, owned);
      w = { body, draw, owned, on: true, pieces: before.map(([o, street]) => [o, street, o.material]).filter((p) => p[1] !== p[2]) };
      worn.set(actor, w);
    } else wear(w, true);
    return true;
  }
  return {
    light, forget,
    /** The figures of a list that stand in, or have been in, a room's light. */
    update(list, near) {
      for (const actor of [...worn.keys()]) if (actor.disposed) forget(actor);
      for (const actor of list) if (worn.has(actor) || (actor.root?.visible && near(actor.root.position.x, -actor.root.position.z))) light(actor);
    },
    /** A building let go takes its light with it. */
    release(draw) { for (const [actor, w] of [...worn]) if (w.draw === draw) forget(actor); },
    get size() { return worn.size; },
    dispose() { for (const actor of [...worn.keys()]) forget(actor); },
  };
}
