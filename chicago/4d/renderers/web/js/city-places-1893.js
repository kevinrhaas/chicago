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
 *
 * A place a visitor can walk up on also exports what carries and what stops them, each a list or
 * a function of the place, in the building's own frame (heights above its base):
 *   DECKS: [{ id, ring, top, kind, noFall, allowUnder, figuresBelow, heightAt(u, v) }]
 *   RAILS: [{ ring, top, deck }]   `deck` names the deck it guards, so one beneath it can pass
 *   PARTS: [{ ring, top, clearAbove }]   used when the record lists no `parts` of its own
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

/** Scene east, north to a frame point: `placed` undone. */
export function unplaced(place, [e, n]) {
  const a = (place.deg ?? 0) * Math.PI / 180, x = e - place.e, y = n - place.n;
  return [x * Math.cos(a) + y * Math.sin(a), y * Math.cos(a) - x * Math.sin(a)];
}

/** A module's decks and the rails that guard them, turned and raised to the scene. */
export function walkway(place, base, { DECKS, RAILS }) {
  const list = (given) => (typeof given === 'function' ? given(place) : given) ?? [];
  const world = (ring) => ring.map((q) => placed(place, q));
  const decks = list(DECKS).map(({ ring, top, heightAt, ...rest }) => ({
    ...rest, id: `${place.id}:${rest.id}`, pts: world(ring), y: base + top,
    ...(heightAt && { heightAt: (e, n) => base + heightAt(...unplaced(place, [e, n])) }),
  }));
  const guarded = new Map(decks.map((d) => [d.id, d]));
  const rails = list(RAILS).map(({ ring, top, deck }) => {
    const guardDeck = guarded.get(`${place.id}:${deck}`);
    if (deck && !guardDeck) throw new Error(`${place.id}: a rail guards no such deck: ${deck}`);
    return { id: place.id, pts: world(ring), top: base + top, ...(guardDeck && { guardDeck }) };
  });
  return { decks, rails };
}

export async function createCityPlaces(places, ground, confidence, detail) {
  const pieces = [], footprints = [], decks = [];
  for (const place of places) {
    const made = await import(`./city-1893/${place.module}.js`);
    const own = typeof made.PARTS === 'function' ? made.PARTS(place) : made.PARTS;
    const rings = (place.parts ?? own ?? []).map((p) => ({ ...p, pts: p.ring.map((q) => placed(place, q)) }));
    const spots = rings.length ? rings.flatMap((r) => r.pts) : [[place.e, place.n]];
    const base = place.grade_m ?? Math.max(...spots.map(([e, n]) => ground(e, n)));
    const kit = cityKit({ detail, name: place.id });
    made.draw(kit, place);
    for (const { mesh } of kit.finish(confidence)) {
      mesh.position.set(place.e, base, -place.n);
      mesh.rotation.y = (place.deg ?? 0) * Math.PI / 180;
      mesh.updateMatrixWorld(true);
      pieces.push({ piece: mesh, pick: place });
    }
    for (const r of rings) if (r.solid !== false) footprints.push({ id: place.id, pts: r.pts, top: base + r.top, ...(r.clearAbove && { clearAbove: true }) });
    const walk = walkway(place, base, made);
    decks.push(...walk.decks);
    footprints.push(...walk.rails);
  }
  return { pieces, footprints, decks, buildings: places.filter((p) => p.parts?.length).length };
}
