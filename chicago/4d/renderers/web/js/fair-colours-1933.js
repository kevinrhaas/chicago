/**
 * Joseph Urban's 1933 colours, building by building (T-4402).
 *
 * The Official Guide's "Time Saving Trips Through the Fair" gives a
 * "Colors:" line for many exhibition buildings, and its essay "In Speech
 * of Color" (printed p. 20) gives the palette: 24 colours, about 20 per
 * cent white, 20 blue, 20 orange, 15 black, the rest yellows, red, greys
 * and green. The Official View Book (1933) adds colour plates; its editors
 * say some are artists' drawings. 1934 repainted the fair, so nothing here
 * uses a 1934 source. Buildings with no dated colour statement keep their
 * current tones. See docs/RESEARCH/worlds-fairs/1933/COLOURS.md.
 *
 * Each entry recolours the traced parts in place before the district batch
 * draws them, so the generic halls and the facade modules that read
 * part.wall, part.roof and part.accent take the same paint.
 */

// Urban's shades are not recorded as numbers. These are estimates matched
// to the View Book plates under daylight, kept inside the guide's names.
export const URBAN = {
  ultramarine: '#2e4f9b', turquoise: '#3f9aa6', orange: '#d9692e',
  vermilion: '#bf3a2b', yellow: '#e8bb3f', black: '#26272b',
  white: '#f3f0e6', grey: '#d3d6d1', silver: '#d4d6d2',
};

// Building id → { source, tier, parts: { index | '*': {wall, roof, accent} } }.
// `source` is the printed page; `tier` is how the paint is carried.
export const URBAN_1933 = {
  administration_1933: {
    source: 'Official Guide p. 23: "clothed in ultra-marine blue and yellow, with an entrance of silver"; p. 196: blue, yellow, silver',
    tier: 'attested',
    // The entrance block takes silver. The wings keep their traced blue and yellow.
    parts: { 4: { wall: URBAN.silver } },
  },
  sears_roebuck: {
    source: 'Official Guide p. 196: "Colors: Gray and blue"; View Book leaf 22 (blue tower panel)',
    tier: 'attested',
    parts: { '*': { wall: URBAN.grey } },
  },
  electrical_radio: {
    source: 'Official Guide p. 213: west exterior green, yellow, black, red; View Book leaf 61 (red lagoon front)',
    tier: 'inferred',
    // The four halls facing the lagoon. The north front keeps its tone.
    parts: { 2: { wall: URBAN.vermilion, accent: URBAN.black },
      3: { wall: URBAN.vermilion, accent: URBAN.black },
      4: { wall: URBAN.vermilion, accent: URBAN.yellow },
      5: { wall: URBAN.vermilion, accent: URBAN.black } },
  },
  electrical_court: {
    source: 'Official Guide p. 213: west exterior green, yellow, black, red; View Book leaf 61',
    tier: 'inferred',
    parts: { 12: { wall: URBAN.vermilion, accent: URBAN.black },
      13: { wall: URBAN.black, accent: URBAN.vermilion } },
  },
  home_planning_hall: {
    source: 'Official Guide p. 224: "Colors: White and orange"',
    tier: 'attested',
    parts: { '*': { wall: URBAN.white, accent: URBAN.orange } },
  },
};

// Buildings the guide gives colours for whose modules already carry them,
// kept here so the register is complete. Each was checked on 2026-12-18.
export const ALREADY_PAINTED = {
  hall_of_science_1933: 'Guide p. 197: north and south blue and white, east red and white (hall-of-science-1933.js)',
  general_exhibits: 'Guide p. 204: orange, turquoise blue, yellow, black and white (exhibit-halls-1933.js)',
  hall_of_religion: 'Guide p. 205: white (lagoon-temples-1933.js)',
  dairy_exhibit: 'Guide p. 208: white and silver (island-exhibits-1933.js)',
  foods_agriculture: 'Guide p. 208: roof silver; east side blue, black, red, white (island-exhibits-1933.js)',
  federal_building: 'Guide p. 209: foundation white, walls blue, dome gold, pylons gold and white (exhibition-facades-1933.js)',
  states_building: 'Guide p. 209: walls white, entrances in the states\' colours (exhibit-halls-1933.js)',
  illinois_host_house: 'Guide p. 196: silver and gold (traced gold walls)',
  chrysler_motors: 'Guide p. 223: white and yellow (chrysler-motors-1933.js)',
};

// Not yet applied, though the guide gives them: General Motors (p. 223:
// gold, red, silver and black; its photographed module shows pale walls)
// and Travel and Transport (p. 221: green dome, gold base, silver roof, red
// and blue walls). COLOURS.md lists them as leftovers.

// Flat roofs with no recorded finish. The guide records silver roofs on
// Agriculture and Travel and Transport only. Others take a tar-and-gravel
// tone, varied a little from building to building so the roofscape is not
// one flat grey. The tones are reconstructed (liberty), not evidence.
const gravel = ['#7d7f78', '#8a8880', '#767b7a', '#86898a', '#918c82'];
const plainRoof = '#787c78';

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Recolour a 1933 fair record's parts in place. Returns the record. */
export function urbanColours(record) {
  const entry = URBAN_1933[record.id];
  for (const [i, part] of record.parts.entries()) {
    const paint = entry && (entry.parts[i] ?? entry.parts['*']);
    if (paint) {
      if (paint.wall) part.wall = paint.wall;
      if (paint.roof) part.roof = paint.roof;
      if (paint.accent) part.accent = paint.accent;
    }
    if ((part.roof ?? plainRoof) === plainRoof && !paint?.roof) {
      part.roof = gravel[hash(record.id) % gravel.length];
    }
  }
  return record;
}
