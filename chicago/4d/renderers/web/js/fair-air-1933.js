/**
 * T-4595 — THE 1933 FAIR'S EVENING AND NIGHT. What the shared light (time-of-day.js)
 * is asked to do differently for this one year, and why.
 *
 * Pure (no three.js). fair-lighting-1933.js hands `fairLook` to time-of-day.js
 * setYearLight when the fair is built, which context.js does for 1933 alone; no
 * other year loads this file.
 *
 * THE EVIDENCE. The Official Guide (pp. 28-29) says the fair was built to be seen
 * after dark: 15,000 exterior lamps, floodlit fronts, coloured light on the water,
 * and its night views show lit towers standing out of dark ground and a black sky
 * (docs/RESEARCH/worlds-fairs/1933/NIGHT.md). The shared night is graded so a
 * visitor can walk an unlit 1835 prairie by the Moon: its night key is half of
 * sunlight once the eye's exposure is counted, and the ground, the walls and the
 * sky all read as a blue day. Here the fair's own light is the light, so the Moon
 * and the sky are let fall to a faint, soft fill.
 *
 * THE EVENING is the physics of a clear sky, and the strengths are chosen
 * (L-1933-evening-light-4595): a sun a few degrees up reaches the ground through
 * many times the air it crosses at noon, so it is weaker and redder, and the sky
 * that fills the shadows fades with it. The shared grade keeps the low sun at its
 * noon strength and lifts the exposure as it sinks, so 19:45 drew like noon.
 *
 * From 14° up (DAY_DEG) every number is the shared grade's, the same object: the
 * scene's own hour and the whole day are the frame they were.
 */

/** From this sun height up nothing here applies (time-of-day.js gradeAt's own edge). */
export const DAY_DEG = 14;

/**
 * The chosen strengths, each a share of what the shared grade gives.
 *  - sun        the low sun's key at 3° and under (whole at 14°)
 *  - warmFrom   the height the sun's colour starts for the low-sun orange (shared: 14°,
 *               reaching it at 1°; here it is most of the way there by 5°)
 *  - fill       the sky's fill on surfaces once the sun is 4° under, and all night
 *  - moonKey    the Moon's key: a faint fill, where the shared night makes it a sun
 *  - nightSky   the night sky's own colour (and so the haze far things fade to)
 */
export const FAIR_AIR = {
  sun: 0.6,
  warmFrom: 5,
  fill: 0.27,
  moonKey: 0.13,
  nightSky: 0.5,
};

function smooth(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** The fair's grade at a sun elevation, from the shared one (time-of-day.js gradeAt). */
export function fairGrade(g, el) {
  if (!(el < DAY_DEG)) return g;
  const P = FAIR_AIR;
  // The sky's fill on lit surfaces (the baked environment) fades from 5° down. The
  // fill SHARE is also what every lamp and window is switched by (night-lights.js
  // windowGlowFor: whole by about 5° under), so it keeps the shared numbers until
  // they are all on, and only then falls: the fair still lights before the windows.
  // Whole until the sun is 5° up: the golden hour is still a lit afternoon, and the
  // ground only falls dark through the half hour either side of sunset.
  const env = P.fill + (1 - P.fill) * smooth(-5, 5, el);
  const fill = P.fill + (1 - P.fill) * smooth(-9, -5.5, el);
  return {
    ...g,
    sunK: g.sunK * (P.sun + (1 - P.sun) * smooth(3, DAY_DEG, el)),
    warm: Math.max(g.warm, 1 - smooth(P.warmFrom, DAY_DEG, el)),
    fillK: g.fillK * fill,
    envBoost: g.envBoost * env,
  };
}

/** The fair's night under the Moon, from the shared one (time-of-day.js moonlitGrade). */
export function fairMoonlit(m) {
  const P = FAIR_AIR;
  return { ...m, moonKey: m.moonKey * P.moonKey, moonSky: m.moonSky * P.nightSky };
}

/**
 * THE FAIR'S CLOCK. Chicago kept daylight saving time in 1933, from the last Sunday of
 * April (30 April) to the last Sunday of September (24 September): source
 * `iana_tzdb_northamerica`, Rule Chicago 1922-1966. So a visitor's watch on 1 July read
 * Central Daylight Time, five hours behind Greenwich, while the sun over the datum
 * (87.638° W) runs 5 h 50.55 min behind: the clock was 50.55 minutes ahead of local
 * mean solar time, and 9.45 minutes behind it on standard time. Sunset on 1 July falls
 * at about 20:29 by that clock, where a local-mean-time clock put it at 19:38 and made
 * 19:45 dusk. That the fair's own hours were kept by the city's clock is assumed
 * (L-1933-fair-clock-4595). Minutes ahead of local mean time on `date` ('YYYY-MM-DD').
 */
export function fairClockAheadMin(date) {
  const md = String(date ?? '').slice(5, 10);
  return md >= '04-30' && md < '09-24' ? 50.55 : -9.45;
}

/**
 * THE FAIR'S AIR, read by world.js. The shared haze (0.00089) is solved to close over
 * the 1835 box's 2.66 km apron and is thickened 1.6 times from the air, so from 240 m
 * up the far half of the grounds was a blue wall (the round-7 audit's finding 22). The
 * 1933 ground runs 7.65 km out (heightfields e1933_burnham_park, skirt.margin_m), so
 * its air can be a summer day's by the lake: a surface keeps 94 % of itself at 500 m,
 * 70 % at 1.2 km, 37 % at 2 km and is gone by 4.7 km, the same from the air as from
 * the walk. tools/check_haze_reach.mjs holds it inside that apron. A liberty
 * (L-1933-air-4595): no record of the visibility on 1 July 1933 is on file.
 */
export const FAIR_HAZE = { density: 0.0005, altitudeGain: 0 };

/** What time-of-day.js setYearLight takes. */
export const fairLook = { year: '1933', grade: fairGrade, moonlit: fairMoonlit };
