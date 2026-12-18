// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * room-tone.js — T-4172 (L16): what a room sounds like inside, by its kind.
 *
 * The leftovers list (2026-12-12, from T-4097's PR): "Indoors: no room tone by kind (no recorded
 * source)". Walking into an 1871 building the street went muffled (sound-walls.js) and the room
 * itself was silent. Three recorded CC0 sounds (assets/audio/intake.json, `scene_placement.mode`
 * "room-tone") now give a room its own: a clock ticking in a house's parlor, sitting room, dining
 * room, chamber and hall and in a counting room or office; the cook stove alight in a kitchen, and
 * the parlor stove in a parlor or sitting room from October to April; the horses in a stable.
 * Every other kind (a sales room, a loft, a warehouse floor) has the muffled street alone.
 *
 * Heard while the visitor stands in the room, never through its walls (recorded-audio.js skips
 * the walls for it); none once the room is burning. Pure: no audio, no DOM. Which sound a kind
 * has, and how loud, is a listening choice: L-1871-room-tone-4172.
 */

/** The month (1-12) of an ISO date, or null. */
export function monthOf(date) {
  const m = /^\d{4}-(\d{2})/.exec(String(date ?? ''));
  return m ? Number(m[1]) : null;
}

/**
 * The room tone for `room` ({ kind, fire }) in `year` and `month`: { id, gain } or null. A stove's
 * cold rooms take it over the clock in the cold months.
 */
export function roomToneFor(catalog, year, room, month = null) {
  if (!room?.kind || !catalog?.assets) return null;
  const phase = room.fire?.phase;
  if (phase === 'burning' || phase === 'burnt') return null;
  let best = null;
  for (const a of catalog.assets) {
    const p = a.scene_placement;
    if (p?.mode !== 'room-tone' || String(p.scene) !== String(year) || a.runtime_enabled === false) continue;
    const cold = Array.isArray(p.cold_rooms) && p.cold_rooms.includes(room.kind) && (p.cold_months ?? []).includes(month);
    if (cold) return { id: a.id, gain: p.gain ?? 0.1 };
    if (!best && (p.rooms ?? []).includes(room.kind)) best = { id: a.id, gain: p.gain ?? 0.1 };
  }
  return best;
}
