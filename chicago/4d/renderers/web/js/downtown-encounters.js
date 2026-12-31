// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Congress Street, 1893. Reconstructed waiting passengers on the walks,
 * outside the 10.5 m carriageway in data/context/1893_downtown.json.
 * The approach anchor is in the road. Leave it and the stair mouth clear.
 * Borrow the riders' wardrobe only. crowd-walkers gives each person a
 * stable extraId and seats their feet on the ground read by the crowd.
 */
import { RIDER_DRESSES } from './fair-figures-1893.js';

export function createDowntownEncounters(hour) {
  const [suit, day, blouse, worker] = RIDER_DRESSES;
  const people = [
    ['approach', day, 885.6, -1242.9, 302],
    ['leiter', suit, 892.4, -1228.0, 162],
    ['stairs-west', blouse, 912.3, -1243.9, 73],
    ['stairs-east', worker, 913.8, -1243.5, 279],
  ].map(([key, asset_id, e, n, heading_deg]) => ({
    person: 'downtown1893-congress-' + key, role: 'passenger', asset_id,
    at: { e, n, heading_deg }, far: true, wholeNear: true,
  }));
  return {
    people, assetIds: RIDER_DRESSES,
    outdoors(v, within, limit) {
      const h = hour() ?? 9.25;
      // The same reconstructed visiting hours as the fair on foot.
      if (h < 7.5 || h >= 23) return [];
      return people.map(p => ({ ...p, minute: h * 60, d: Math.hypot(p.at.e - v.e, p.at.n - v.n) }))
        .filter(p => p.d <= within).sort((a, b) => a.d - b.d).slice(0, limit);
    },
  };
}
