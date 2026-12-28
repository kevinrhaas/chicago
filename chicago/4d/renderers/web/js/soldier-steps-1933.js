// SPDX-License-Identifier: GPL-3.0-or-later
/** Keep the Sanborn outlines on the map, but walk on the drawn concrete
 * and timber. Coordinates use local east/north metres like the fair. */
export function stadiumWalk(building, context, datum) {
  const { decks, walkEdges } = context ?? {};
  // An open gallery is an enclosure, not a solid building. Its actual walls
  // are appended as the mesh is drawn. Never seal the stair mouths.
  for (const part of building.parts) walkEdges?.(part);
  let index = 0;
  function floor(pts, y) {
    // noFall also makes the walker split sprint strides at narrow treads.
    const deck = { id: building.id + ':step:' + index++, pts, y: datum + y, kind: 'step', noFall: true };
    decks?.push(deck);
    return deck;
  }
  return {
    floor,
    wall(path, part = building.parts[0]) {
      walkEdges?.(part, path);
    },
    // A flight widens or narrows but its risers never cross. The builder
    // supplies the leading edge of each step in field-to-rim order. Sample
    // those same edges for one heightAt deck per strip, instead of asking
    // the walker to index and search over eleven thousand separate quads.
    flight(pts) {
      if (!decks) return () => {};
      const deck = floor(pts, 0);
      const edges = [];
      deck.heightAt = (e, n) => {
        // Shared deck lookup has already checked the strip's perimeter.
        // Find the last edge on or behind the visitor, even on a bend.
        let lo = 0, hi = edges.length;
        while (lo + 1 < hi) {
          const mid = (lo + hi) >> 1;
          const edge = edges[mid];
          if (edge.de * (n - edge.n) >= edge.dn * (e - edge.e)) lo = mid;
          else hi = mid;
        }
        return edges[lo].y;
      };
      return ([e,n], [x,z], y) => {
        if (!edges.length) deck.y = datum + y;
        edges.push({e,n,de:x-e,dn:z-n,y:datum+y});
      };
    },
  };
}
