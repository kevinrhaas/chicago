/**
 * T-3331 — TIME OF DAY. The visitor's hour, and what the light does at it.
 *
 * The owner, 2026-11-03: "Cans we add a setting to control time of day? Would be
 * near if we could choose any time or any hour or roughly half hour or 10 min
 * interval? Or it could be 4 hour segments like daybreak, morning, daytime ...
 * default it to daytime in settings". So Settings › Show › Time of day offers both:
 * a slider over the whole day in 10-minute steps, and named times. `daytime` is the
 * scene's own hour (data/scenes/<year>.json `lighting.local_time`) and the default,
 * which draws exactly the frame that shipped before this setting existed.
 *
 * Hours are LOCAL MEAN SOLAR TIME at the town's longitude, the clock the scene's own
 * hour has always been written in (world.js `solarPosition`). No railway time
 * existed in 1812 or 1835, and a sundial's noon is what a reader of those hours
 * means; 1904's hours are given the same way so the three years agree.
 *
 * The named times that depend on the sun (daybreak, sunset, dusk) are solved
 * against the sun on the date in force — the scene's, the Season's, or a jaunt
 * stop's — so "sunset" in December is not the August sunset.
 *
 * This module is pure: names, the grade the light takes at a sun elevation, and
 * the small daylight broadcast that unlit layers (the far timber band) listen to.
 * world.js does the relighting; main.js wires the setting and `api.timeOfDay`.
 */

/** The named times, in the order Settings lists them. `at` is either a clock time
 *  or the sun event it is solved from (`rise`, `set`, `civil-dusk`). */
export const TIME_NAMES = [
  { id: 'daybreak', label: 'Daybreak', at: 'rise' },
  { id: 'morning', label: 'Morning', at: '09:00' },
  { id: 'daytime', label: 'Daytime', at: 'scene' },
  { id: 'afternoon', label: 'Afternoon', at: '16:00' },
  { id: 'sunset', label: 'Sunset', at: 'set' },
  { id: 'dusk', label: 'Dusk', at: 'civil-dusk' },
  { id: 'night', label: 'Night', at: '22:00' },
];
const NAME_IDS = new Set(TIME_NAMES.map((n) => n.id));

/** The sun's centre at the named daybreak and sunset, degrees (see resolveTime). */
export const SUN_EVENT_DEG = 1.0;

/** The slider's step: the owner's "10 min interval". */
export const STEP_MIN = 10;

/**
 * The measured horizon-ring colour belongs to this timestamp, not to whichever
 * hour another scene calls `daytime`. Other dates/hours use their own sampled
 * sky. Keeping this predicate explicit prevents a valid autumn/twilight sky
 * being rejected in favour of July's fixed haze colour.
 */
export function isHorizonReference(date, time) {
  return date === '1835-07-01' && minutesOf(time) === 12 * 60 + 30;
}

/** 'HH:MM' -> minutes after midnight, or null. */
export function minutesOf(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm ?? '').trim());
  if (!m) return null;
  const h = Number(m[1]); const mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  return h * 60 + mi;
}

/** Minutes after midnight -> 'HH:MM', wrapped into the day. */
export function hhmmOf(minutes) {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** Whether `v` is something the setting accepts: a name or 'HH:MM'. */
export function isTimeValue(v) {
  return NAME_IDS.has(v) || minutesOf(v) !== null;
}

/**
 * The minute at which the sun crosses `elevationDeg`, rising (`rising` true) or
 * setting, found by a coarse scan and a bisection. `elevationAt(min)` is the sun's
 * height at that minute on the date in force. Null when it never crosses (it
 * always does at Chicago's latitude, but the caller is told rather than handed 0).
 */
export function crossing(elevationAt, elevationDeg, rising) {
  const step = 20;
  let prev = elevationAt(0) - elevationDeg;
  for (let t = step; t <= 1440; t += step) {
    const cur = elevationAt(t) - elevationDeg;
    const crossed = rising ? (prev < 0 && cur >= 0) : (prev >= 0 && cur < 0);
    if (crossed) {
      let lo = t - step; let hi = t;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        const v = elevationAt(mid) - elevationDeg;
        if ((v >= 0) === rising) hi = mid; else lo = mid;
      }
      return (lo + hi) / 2;
    }
    prev = cur;
  }
  return null;
}

/**
 * A setting value -> the clock time it stands for, on the slider's 10-minute grid.
 * Daybreak and sunset are drawn with the whole disc just clear of a level horizon
 * (its centre 1° up, SUN_EVENT_DEG): the almanac's sunrise and sunset put the centre
 * at -0.833°, which counts refraction this renderer does not draw, so the disc
 * would be under the ground on screen. Dusk is the end of civil twilight, the centre
 * at -6°, the hour lamps are wanted indoors.
 *
 * @param {string} value       a TIME_NAMES id or 'HH:MM'
 * @param {object} o
 * @param {string} o.sceneTime the scene's own hour, 'HH:MM'
 * @param {(min:number)=>number} o.elevationAt sun elevation in degrees at a minute
 * @returns {{hhmm:string, name:string|null}}
 */
export function resolveTime(value, { sceneTime, elevationAt }) {
  if (minutesOf(value) !== null) {
    const name = TIME_NAMES.find((n) => n.at === value)?.id ?? null;
    return { hhmm: hhmmOf(minutesOf(value)), name };
  }
  const named = TIME_NAMES.find((n) => n.id === value) ?? TIME_NAMES.find((n) => n.id === 'daytime');
  if (named.at === 'scene') return { hhmm: sceneTime, name: named.id };
  if (minutesOf(named.at) !== null) return { hhmm: named.at, name: named.id };
  const event = named.at === 'rise' ? crossing(elevationAt, SUN_EVENT_DEG, true)
    : named.at === 'set' ? crossing(elevationAt, SUN_EVENT_DEG, false)
      : crossing(elevationAt, -6, false);
  if (event === null) return { hhmm: sceneTime, name: named.id };
  // Daybreak rounds UP onto the grid and sunset DOWN, so each named view keeps the
  // sun's disc on the horizon rather than ten minutes under it.
  const snapped = named.at === 'rise' ? Math.ceil(event / STEP_MIN) * STEP_MIN
    : named.at === 'set' ? Math.floor(event / STEP_MIN) * STEP_MIN
      : Math.round(event / STEP_MIN) * STEP_MIN;
  return { hhmm: hhmmOf(snapped), name: named.id };
}

/** The vendored Sky shader's own sunIntensity, without its EE scale. */
function skyModelSun(el) {
  const zenith = (90 - el) * Math.PI / 180;
  return Math.max(0, 1 - Math.exp(-((1.6110731556870734 - zenith) / 1.5)));
}
/** The most the evening fill is raised. */
const ENV_BOOST_MAX = 4;

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * THE GRADE AT A SUN ELEVATION. Every number the relight needs, from one input.
 *
 * Built so that from 14° up EVERY factor is exactly its identity value (1 or 0):
 * the scene's own hours (1812 15:00 at 50°, 1835 12:30 at 70°, 1904 10:30 at 56°)
 * and the Season's winter 10:30 (about 21°) all sit above that, so the shipped
 * frames are unchanged to the bit — smoothstep returns exactly 0 and 1 at its edges.
 *
 *  - sunK   the sun's share of its full intensity. Falls through the last few
 *           degrees, where the long air path takes most of it, and is 0 once the
 *           disc is under the horizon.
 *  - warm   how far the sun's colour has moved to the low-sun orange.
 *  - nightK the night key's share: a cool light from high in the south-east.
 *  - fillK  the sky fill's share, down to a starlit floor.
 *  - adapt  exposure the dark-adapted eye adds, in linear units (1 = none).
 *  - glow   the twilight glow on the horizon toward the sun.
 *  - night  the night sky's own colour added under the sky model.
 *
 * THE NIGHT IS A LIBERTY (L-night-grade-3331). Since T-4032 the Moon's place, phase
 * and brightness and the stars' places are computed for each date and hour
 * (sky-ephemeris.js, night-sky.js) and the Moon sets the night key's direction and,
 * within limits, its strength (moonlitGrade below). What stays chosen: the night key's
 * floor on a moonless night and its ceiling under a full Moon, its fixed direction
 * while the Moon is down, and the exposure the eye adds; they are set so a visitor can
 * walk the town by night and see its shapes, which is roughly what a dark-adapted eye
 * does under a clear sky, not a claim that the night was that bright. Airglow and the
 * weather of the night are not known. Twilight's colours are the shape of a clear
 * evening, not a record of one.
 *
 * @param {number} el sun elevation in degrees
 */
export function gradeAt(el) {
  const sunK = smoothstep(-1, 6, el);
  const warm = 1 - smoothstep(1, 14, el);
  const nightK = 1 - smoothstep(-10, -0.6, el);
  const fillK = 1 - (1 - 0.035) * (1 - smoothstep(-12, 12, el));
  const adapt = 1 + (NIGHT_ADAPT - 1) * (1 - smoothstep(-4, 12, el));
  const glow = smoothstep(-15, -4, el) * (1 - smoothstep(-2, 6, el));
  const night = 1 - smoothstep(-2, 6, el);
  // How far the night sky's colour is still twilight blue (1) rather than night (0).
  const dusk = smoothstep(-11, -1, el);
  // The sky model's skylight collapses as the sun nears the horizon (its sunIntensity
  // falls to 3 % of noon's at 0° and to nothing at -2.3°), and the fill baked from
  // it collapses with it, though a real evening is lit by the sky long after the sun
  // has gone. envBoost puts the baked fill back toward the fill's share at that
  // height. Never below 1 (the night's own fill is the night sky's), exactly 1 from 14° up.
  const envBoost = el >= 14 ? 1
    : Math.min(ENV_BOOST_MAX, Math.max(1, (skyModelSun(14) / Math.max(skyModelSun(el), 0.02)) * fillK));
  // T-3921: the sky away from a low sun. The model draws it from one scattering of
  // the sun's light only; at a low sun that collapses (its sunIntensity to the 1.5
  // power, its phase halving the anti-sun side) and the sky opposite an 18:30 July sun
  // reads navy to near-black, where a real evening sky there is pale blue over a
  // pinkish band. skyFloor is the share of the sky's many-times-scattered light put
  // back (world.js chiFloor): 0 from 45° up, whole from 20° down to the sun's
  // setting, gone by 4° under, where the twilight terms carry the sky.
  const skyFloor = (1 - smoothstep(20, 45, el)) * smoothstep(-4, 2, el);
  // How far the sky model's own sunset term reads the sun's air path rather than the
  // view's (world.js lowSunSky): 0 from 14° up, whole by 6°.
  const lowSunSky = 1 - smoothstep(6, 14, el);
  const g = { sunK, warm, nightK, fillK, adapt, glow, night, dusk, envBoost, skyFloor, lowSunSky };
  // T-4595: 1933 only. No other year hands in a light of its own, and `g` goes back as it was.
  return yearLight?.grade ? yearLight.grade(g, el) : g;
}

// ---- T-4595: a year's own light (1933 only) -----------------------------------
//
// One page draws one year. A year may hand in a look of its own: so far only 1933
// does (fair-air-1933.js, handed in by fair-lighting-1933.js nightSurfaces, which
// context.js calls for that year alone). With none, which is every other year,
// gradeAt and moonlitGrade return the objects they always built, untouched.
let yearLight = null;
/** `look`: `{ grade?(g, el), moonlit?(m, share) }`, each returning the grade to use; or null. */
export function setYearLight(look) {
  yearLight = look || null;
}

// T-4595 (1933 only): THE CLOCK A YEAR KEEPS. Every hour here is local mean solar
// time (the header says why), which is right for a town with no railway time and
// wrong for a year that kept a zone and daylight saving: the 1933 fair's watches ran
// about fifty minutes ahead of the sun. A year may say how far its clock is ahead on
// a date; the sun and the Moon are then computed for clock minus that. Only world.js
// sets it, for 1933 alone, so every other year subtracts exactly 0.
let yearClock = null;
/** `aheadMin(date)`: minutes the year's clock runs ahead of local mean time; or null. */
export function setYearClock(aheadMin) {
  yearClock = typeof aheadMin === 'function' ? aheadMin : null;
}
/** Hours the clock in force runs ahead of local mean solar time on `date` ('YYYY-MM-DD'). */
export function clockAheadHours(date) {
  return yearClock ? (Number(yearClock(date)) || 0) / 60 : 0;
}
/** The sky's many-times-scattered light at full share (T-3921), in the sky's own
 *  exposed units, linear: the horizon and the zenith opposite the sun. Chosen so the
 *  sky opposite an 18:40 July sun draws about sRGB (95,120,155) 15° up and
 *  (130,140,160) on the horizon, as a clear evening sky there reads. A liberty of the
 *  sky's shape (L-sky-low-sun-3921), not a measurement. */
export const SKY_FLOOR_HORIZON = [0.13, 0.17, 0.27];
export const SKY_FLOOR_ZENITH = [0.035, 0.07, 0.17];

/** How much the dark-adapted eye adds at full night: about 1.6 stops. */
export const NIGHT_ADAPT = 3.0;
/** The night key's intensity at full night, and its colour (cool, as the eye
 *  reads a clear night). Its direction is fixed, high in the south-east. */
export const NIGHT_KEY = 0.42;
export const NIGHT_KEY_COLOR = 0xa9bcff;
export const NIGHT_KEY_AZIMUTH = 150;
export const NIGHT_KEY_ELEVATION = 52;
/**
 * T-4032 — THE MOON SETS THE NIGHT, within limits that keep the town walkable.
 * `share` is the Moon's share of the night (sky-ephemeris.js moonShare): 0 with it down
 * or new, 1 for a full Moon high up, a log scale between (a quarter Moon reads as half).
 * The night key runs from MOONLESS to FULL of NIGHT_KEY and comes from the Moon itself
 * while it is up (world.js); the sky fill and the night sky's own glow rise with it.
 * The real range is about a hundredfold (starlight to a full Moon); this is about two
 * and a half, because a visitor still has to see the streets on a moonless night
 * (L-night-grade-3331, L-moon-stars-4032).
 */
export const NIGHT_KEY_MOONLESS = 0.7;
export const NIGHT_KEY_FULL = 1.7;
export const NIGHT_FILL_MOONLESS = 0.9;
export const NIGHT_FILL_FULL = 1.35;
/** How much a full Moon brightens the night sky's own colour (moonlight scattered). */
export const NIGHT_SKY_MOON = 1.8;
/**
 * T-4639 — THE NIGHT AS DRAWN. The limits above were set so an unlit prairie could be
 * walked, and they lit every year like a dim blue day: at the 1893 fair pale staff
 * fronts stood near daylight white and the ground lay an even blue between the lamps
 * (the audit of 2026-12-24, pictures 93-92 and 93-93), and a full Moon drew hard
 * noon shadows under a day-bright sky. The owner, 2026-12-25, asked whether the
 * shared night should fall darker in every year: "Sure if you think it will look
 * better". So the key that is drawn is a share of the walkable one: about a third
 * of it on a moonless night and at the full Moon, and the Moon brightens the sky by
 * under half as much.
 *
 * Cutting the key alone left a town with no lamps too dark: the moonless ground of
 * 1812 fell from faint to black, with the buildings as bare outlines. A moonless
 * night's light is the whole sky's and casts no shadow, so part of what the key
 * gave is handed back as the sky's own fill (NIGHT_FILL_DRAWN on the baked
 * environment), once the sun is deep enough that every lamp and window is lit
 * (night-lights.js windowGlowFor reads the fill's share, which is not touched), and
 * less of it as the Moon takes the night over: none from a Moon of 0.6 share up. The
 * 1812 prairie's ground is about as bright as it was, log walls show their courses,
 * and pale fronts and paving are a third darker and shadowless. The exposure is not
 * touched, so every lamp, fire, lit window and star is as bright as before and
 * stands out of a darker town.
 *
 * Still a liberty (L-night-grade-3331, revised): how dark the unlit town falls is
 * chosen, not measured. A year with a look of its own (1933, setYearLight) is handed
 * the walkable night above, as before, and draws its own.
 */
export const NIGHT_KEY_DRAWN_MOONLESS = 0.25;
export const NIGHT_KEY_DRAWN_FULL = 0.55;
export const NIGHT_SKY_MOON_DRAWN = 0.8;
/** What the baked sky fill is multiplied by at full night with no Moon, in the drawn
 *  night, and the Moon's share from which it is not lifted at all. */
export const NIGHT_FILL_DRAWN = 1.6;
export const NIGHT_FILL_DRAWN_MOON = 0.6;

/**
 * The grade at an hour with the Moon in it. By day (`grade.night` 0) every number is
 * exactly gradeAt's, so the scenes' own hours draw the shipped frame to the bit.
 * Adds `moonKey` (the night key's factor), `moonSky` (the night sky's factor) and
 * `moonShare`. T-4639: the key, the sky's factor and the baked fill are the drawn
 * night's, except for a year with a look of its own, which is handed the walkable
 * night and returns its own.
 */
export function moonlitGrade(grade, share = 0) {
  const s = Math.min(1, Math.max(0, Number(share) || 0));
  const fill = NIGHT_FILL_MOONLESS + (NIGHT_FILL_FULL - NIGHT_FILL_MOONLESS) * s;
  const fillMul = grade.night > 0 ? 1 + grade.night * (fill - 1) : 1;
  const m = {
    ...grade,
    fillK: grade.fillK * fillMul,
    moonKey: NIGHT_KEY_MOONLESS + (NIGHT_KEY_FULL - NIGHT_KEY_MOONLESS) * s,
    moonSky: 1 + NIGHT_SKY_MOON * s,
    moonShare: s,
  };
  // T-4595: 1933 only (see setYearLight), from the walkable night as it always was.
  if (yearLight?.moonlit) return yearLight.moonlit(m, s);
  // T-4639: every other year draws the darker night. The key lights nothing by day
  // (world.js takes the sun's), and the fill's lift is exactly 1 until the sun is about
  // 7° under (`dusk` 0.35, by when the fill's share has every lamp lit) and whole from
  // 11° under, so the day's frame and the lamps' hour are the ones they were.
  m.moonKey = NIGHT_KEY_DRAWN_MOONLESS + (NIGHT_KEY_DRAWN_FULL - NIGHT_KEY_DRAWN_MOONLESS) * s;
  m.moonSky = 1 + NIGHT_SKY_MOON_DRAWN * s;
  m.envBoost = grade.envBoost * (1 + (NIGHT_FILL_DRAWN - 1)
    * (1 - smoothstep(0, 0.35, grade.dusk)) * (1 - smoothstep(0, NIGHT_FILL_DRAWN_MOON, s)));
  return m;
}
/** The low sun's colour, which the noon colour moves toward under 14°. */
export const LOW_SUN_COLOR = 0xffa463;
/** The night sky in linear radiance before tone mapping, zenith and horizon. */
export const NIGHT_SKY_ZENITH = [0.0045, 0.0075, 0.0170];
export const NIGHT_SKY_HORIZON = [0.0110, 0.0150, 0.0240];
/** The twilight sky the night sky starts from at sunset, zenith and horizon, linear. */
export const DUSK_SKY_ZENITH = [0.020, 0.040, 0.095];
export const DUSK_SKY_HORIZON = [0.060, 0.065, 0.080];
/** The twilight glow on the horizon toward the sun, linear, at its strongest. */
export const TWILIGHT_GLOW = [0.200, 0.080, 0.030];

// ---- the daylight broadcast --------------------------------------------------
//
// A few layers are drawn unlit, in display space, against the daytime sky (the
// far timber band, trees.js). They do not see the sun or the fill, so they are told
// the grade instead: `display` is the factor their colour is multiplied by. One
// page draws one year, so a module-level list is enough.
const listeners = new Set();
let last = { display: 1, grade: gradeAt(90) };

/** Subscribe; called at once with the current state. Returns an unsubscribe. */
export function onDaylight(fn) {
  listeners.add(fn);
  try { fn(last); } catch { /* a listener's fault is its own */ }
  return () => listeners.delete(fn);
}

/** world.js publishes each relight here. */
export function publishDaylight(state) {
  last = state;
  for (const fn of listeners) {
    try { fn(state); } catch { /* as above */ }
  }
}

/**
 * T-3331 — the leaves' transmitted skylight, one uniform shared by every leaf
 * material (tree-surface.js, tree-instances.js). A thin leaf passes on a little of
 * the sky, which was a constant 0.22 of its colour: right by day, a glow by night.
 * It falls with the sky's fill and the sun, and is exactly 0.22 by day.
 */
const LEAF_SKY_DAY = 0.22;
export const LEAF_SKY = { value: LEAF_SKY_DAY };
onDaylight(({ grade, lift = 1 }) => {
  // T-3428: `lift` is the brightness aid's fill lift (world.js), 1 when it is off.
  LEAF_SKY.value = (grade.sunK === 1 && grade.fillK === 1 ? LEAF_SKY_DAY
    : LEAF_SKY_DAY * grade.fillK * (0.3 + 0.7 * grade.sunK)) * lift;
});
