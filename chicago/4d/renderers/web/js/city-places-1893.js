// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * city-places-1893.js — the 1893 city buildings drawn one module each, matched to photographs.
 *
 * A context document lists them under `city_places`:
 *   { id, module, e, n, deg, label, note, confidence, source_ids, parts: [{ ring, top }] }
 * `module` names a file in js/city-1893/. It exports `draw(kit, place)`, which draws in the
 * building's own frame (metres; the frame's origin stands at e, n, turned `deg` counter-
 * clockwise), and may export `people` or other data for later use. `parts` are the plan rings in that
 * same frame: what a walker cannot pass and what the map shows.
 */
import * as THREE from 'three';
import { cityKit } from './city-kit-1893.js';

/** Frame point to scene east, north. */
export function placed(place, [u, v]) {
  const a = (place.deg ?? 0) * Math.PI / 180;
  return [place.e + u * Math.cos(a) - v * Math.sin(a), place.n + u * Math.sin(a) + v * Math.cos(a)];
}

/** The ground on past the measured box, which the terrain's skirt carries out at the height of its edge. */
export function carried(district, ground) {
  const g = district?.grid;
  if (!g) return ground;
  return (e, n) => ground(Math.min(g[2] - 0.05, Math.max(g[0] + 0.05, e)), Math.min(g[3] - 0.05, Math.max(g[1] + 0.05, n)));
}

export async function createCityPlaces(places, ground, confidence, detail) {
  const pieces = [], footprints = [], decks = [];
  for (const place of places) {
    const { draw } = await import(`./city-1893/${place.module}.js`);
    const rings = (place.parts ?? []).map((p) => ({ ...p, pts: p.ring.map((q) => placed(place, q)) }));
    const spots = rings.length ? rings.flatMap((r) => r.pts) : [[place.e, place.n]];
    const base = place.grade_m ?? Math.max(...spots.map(([e, n]) => ground(e, n)));
    const kit = cityKit({ detail, name: place.id });
    draw(kit, place);
    for (const { mesh } of kit.finish(confidence)) {
      mesh.position.set(place.e, base, -place.n);
      mesh.rotation.y = (place.deg ?? 0) * Math.PI / 180;
      mesh.updateMatrixWorld(true);
      pieces.push({ piece: mesh, pick: place });
    }
    for (const r of rings) if (r.solid !== false) footprints.push({ id: place.id, pts: r.pts, top: base + r.top });
  }
  return { pieces, footprints, decks, buildings: places.filter((p) => p.parts?.length).length };
}
