/**
 * landmark-soot-1871.js — T-4179: the 1871 landmarks drawn as structures (buildings.js: the Palmer
 * House, the hotels, the churches and the blocks the views record) take the city's coal soot by
 * district, as the context city's fronts do (city-weather-1871.js): the business district and the
 * river's yards most, the residential avenues least, from the same soot field.
 *
 * HOW, AND WHY NOT AS THE FRONTS DO IT. The fronts' soot is a shader patch. Laid on the landmarks'
 * own materials (PR #2904's second commit), the critic's screenshot run stalled at the Palmer House
 * station on both attempts (the page never gave the frame to settle in three minutes) and shot in
 * its turn with it off. The cause was not pinned down; a further program and fragment pass on
 * surfaces that already carry the masonry, relief, brick-bond and confidence patches, under the
 * run's software renderer, is the likely one. So the landmark's soot takes no shader at all and is
 * carried where its paint already is: one colour factor per structure's
 * surface, multiplied into the instance colour buildings.js writes for it (`setColorAt`). No program,
 * texture, attribute, batch or draw call is added, and none changes. What a colour cannot carry is
 * left to the fronts: the street's band of grime at a wall's foot and the black on what faces up
 * vary within one surface, which a per-surface factor cannot.
 *
 * The factor is the fronts' masonry, paint and iron rules (city-weather-1871.js fragmentBody and
 * the parts' trim) averaged over a wall: greyed toward its own lightness and darkened by the
 * district's smoke. It does not wind with the facade weathering (T-0002's `setWeathering`): the
 * soot is the city's, like the fronts', and a documented paint stays the same whether the tone
 * is on or off. A reconstruction (docs/LIBERTIES.md L-1871-city-weathering-4025).
 */
import { sootAt, onSootField } from './city-weather-1871.js';

/** The generator's material roles (buildings.js originalRole) that take soot, and how. Glass,
 *  sash, roofs, signs and canvas are left alone. */
export const LANDMARK_SOOT_ROLES = Object.freeze({
  brick_wall: 'masonry', marble_wall: 'masonry', stone_wall: 'masonry', stone_trim: 'masonry', brick_cream: 'masonry',
  rubble_stone: 'masonry', marble_stone: 'masonry', marble_old: 'masonry', stone_weathered: 'masonry', iron_stone: 'masonry',
  clapboard: 'paint', clapboard_bare: 'paint', wood_trim: 'paint', wood_white: 'paint', boards: 'paint', door: 'paint',
  iron: 'iron', wrought_iron: 'iron',
});

/** The soot kind of a surface of `record` whose material plays `role`; null where none is laid. */
export function landmarkSootKind(record, role) {
  if (String(record?.sidecar?.scene ?? '') !== '1871') return null;
  return LANDMARK_SOOT_ROLES[role] ?? null;
}

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/**
 * The colour factor [r, g, b] for a surface of `kind` whose base colour is `base` (linear [r, g, b]),
 * where the district's soot field reads `district` (0 to 1; city-weather-1871.js DISTRICT_SOOT).
 */
export function landmarkSootFactor(kind, district, base = [1, 1, 1]) {
  if (!kind || !Number.isFinite(district)) return [1, 1, 1];
  const smoke = 0.42 + 0.88 * clamp(district, 0, 1);
  const lum = 0.2126 * base[0] + 0.7152 * base[1] + 0.0722 * base[2];
  let grey, tint, dark;
  if (kind === 'masonry') {
    // the stone and the brick grey and dull under the smoke (the fronts' blotch at its mean)
    grey = clamp(0.4 * smoke, 0, 0.6); tint = [1.02, 0.97, 0.9]; dark = clamp(0.24 * smoke, 0, 0.42);
  } else if (kind === 'paint') {
    // the paint greys under the smoke and is streaked
    grey = clamp(0.32 * smoke, 0, 0.55); tint = [0.98, 0.95, 0.9]; dark = clamp(0.1 * smoke, 0, 0.2);
  } else {
    // the iron's paint dulls and rusts
    const m = clamp(0.12 * smoke, 0, 0.2);
    return [1 - 0.2 * m, 1 - 0.3 * m, 1 - 0.4 * m].map((v) => +v.toFixed(6));
  }
  return base.map((c, j) => {
    const target = (c + (lum * tint[j] - c) * grey) * (1 - dark);
    return +(c > 1e-4 ? clamp(target / c, 0, 1.2) : 1 - dark).toFixed(6);
  });
}

/**
 * Watch for the city's soot field and hand `apply` each sooted surface's factor once it is laid
 * (city-context.js sets it after the landmarks are built; a rebuild finds it laid and applies at
 * once). `rows` are { k, kind, base, e, n }: k the caller's own row. Returns the unwatch.
 */
export function watchLandmarkSoot(rows, apply) {
  if (!rows?.length) return () => {};
  return onSootField(() => {
    for (const r of rows) {
      const d = sootAt(r.e, r.n);
      if (d === null) continue;
      apply(r.k, landmarkSootFactor(r.kind, d, r.base));
    }
  });
}
