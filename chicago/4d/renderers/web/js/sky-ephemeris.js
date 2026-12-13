/**
 * T-4032 — THE MOON AND THE STARS, COMPUTED. Where they stood over the town at the
 * scene's date and hour, and how much light the moon gave.
 *
 * Pure (no three.js): world.js and night-sky.js read it, and tools/test_sky_ephemeris.mjs
 * checks it against the U.S. Naval Observatory's tables and Espenak's phase catalogue.
 *
 * WHERE THE NUMBERS COME FROM (all public formulas; nothing copied from any program):
 * - The Moon and the Sun: Paul Schlyter's "How to compute planetary positions"
 *   (source `schlyter_planetary_positions`): mean orbital elements in days from
 *   2000 Jan 0.0 UT, the Moon's twelve largest perturbations in longitude, five in
 *   latitude and two in distance, then the Moon's topocentric parallax with the earth's
 *   flattening. He states 1-2 arc minutes for the Moon; the check against the Naval
 *   Observatory's rise and set times holds that over 1812-1904.
 * - Sidereal time: the IAU 1982 expression (Meeus, Astronomical Algorithms, eq. 12.4).
 * - The stars: the Yale Bright Star Catalogue's J2000 places, moved by their own proper
 *   motion to the date and precessed with the IAU 1976 angles (Meeus eq. 21.2-21.4).
 * - The Moon's brightness by phase: Krisciunas & Schaefer (1991), V = -12.73 + 0.026|i|
 *   + 4e-9 i^4, with i the phase angle in degrees.
 *
 * Left out, each well under what a visitor could see at the sizes drawn: nutation and
 * aberration (< 20"), delta-T (5-13 s of time in 1812-1904, under 7" of the Moon's
 * motion), the Moon's optical libration (its face turns by up to 8° about the mean;
 * the maria are drawn at their mean places) and refraction (the town draws a
 * geometric sky, as the sun's daybreak does: time-of-day.js SUN_EVENT_DEG).
 *
 * Hours are LOCAL MEAN SOLAR TIME at the town's longitude, the clock world.js
 * solarPosition already reads (time-of-day.js explains why).
 */

const DEG = Math.PI / 180;
const rev = (x) => x - Math.floor(x / 360) * 360;
const sind = (x) => Math.sin(x * DEG);
const cosd = (x) => Math.cos(x * DEG);
const atan2d = (y, x) => Math.atan2(y, x) / DEG;
const asind = (x) => Math.asin(Math.max(-1, Math.min(1, x))) / DEG;

const EARTH_RADIUS_KM = 6378.14;
const AU_KM = 149597870.7;
const MOON_RADIUS_KM = 1737.4;
const MOON_MEAN_KM = 384400;

/** Julian day (UT) of a local-mean-time hour at `lonDeg` (degrees east). */
export function julianDay(date, localMeanTime, lonDeg) {
  const [y, mo, d] = String(date).split('-').map(Number);
  const [hh, mm] = String(localMeanTime ?? '12:00').split(':').map(Number);
  const utcHours = hh + (mm || 0) / 60 - lonDeg / 15;
  const a = Math.floor((14 - mo) / 12);
  const yy = y + 4800 - a;
  const m2 = mo + 12 * a - 3;
  const jdn = d + Math.floor((153 * m2 + 2) / 5) + 365 * yy + Math.floor(yy / 4)
    - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  return jdn - 0.5 + utcHours / 24;
}

/** Greenwich mean sidereal time, degrees (Meeus eq. 12.4). */
export function gmstDeg(jd) {
  const T = (jd - 2451545.0) / 36525;
  return rev(280.46061837 + 360.98564736629 * (jd - 2451545.0)
    + 0.000387933 * T * T - (T * T * T) / 38710000);
}

function kepler(Mdeg, e) {
  let E = Mdeg + (e / DEG) * sind(Mdeg) * (1 + e * cosd(Mdeg));
  for (let k = 0; k < 6; k++) {
    E -= (E - (e / DEG) * sind(E) - Mdeg) / (1 - e * cosd(E));
  }
  return E;
}

/** The Sun's ecliptic longitude (equinox of date) and distance in AU, Schlyter. */
export function sunEcliptic(jd) {
  const d = jd - 2451543.5;
  const w = 282.9404 + 4.70935e-5 * d;
  const e = 0.016709 - 1.151e-9 * d;
  const M = rev(356.0470 + 0.9856002585 * d);
  const E = kepler(M, e);
  const xv = cosd(E) - e;
  const yv = Math.sqrt(1 - e * e) * sind(E);
  return { lonDeg: rev(atan2d(yv, xv) + w), distAU: Math.hypot(xv, yv), M, L: rev(M + w) };
}

/** The Moon's geocentric ecliptic place (equinox of date) and distance in earth radii. */
export function moonEcliptic(jd) {
  const d = jd - 2451543.5;
  const N = 125.1228 - 0.0529538083 * d;
  const i = 5.1454;
  const w = 318.0634 + 0.1643573223 * d;
  const a = 60.2666;
  const e = 0.054900;
  const M = rev(115.3654 + 13.0649929509 * d);
  const E = kepler(M, e);
  const xv = a * (cosd(E) - e);
  const yv = a * Math.sqrt(1 - e * e) * sind(E);
  const v = atan2d(yv, xv);
  let r = Math.hypot(xv, yv);
  const xh = r * (cosd(N) * cosd(v + w) - sind(N) * sind(v + w) * cosd(i));
  const yh = r * (sind(N) * cosd(v + w) + cosd(N) * sind(v + w) * cosd(i));
  const zh = r * sind(v + w) * sind(i);
  let lon = atan2d(yh, xh);
  let lat = atan2d(zh, Math.hypot(xh, yh));
  // The perturbations (Schlyter § 9).
  const sun = sunEcliptic(jd);
  const Ms = sun.M;
  const Mm = M;
  const Lm = rev(M + w + N);
  const D = Lm - sun.L;
  const F = Lm - N;
  lon += -1.274 * sind(Mm - 2 * D) + 0.658 * sind(2 * D) - 0.186 * sind(Ms)
    - 0.059 * sind(2 * Mm - 2 * D) - 0.057 * sind(Mm - 2 * D + Ms)
    + 0.053 * sind(Mm + 2 * D) + 0.046 * sind(2 * D - Ms) + 0.041 * sind(Mm - Ms)
    - 0.035 * sind(D) - 0.031 * sind(Mm + Ms) - 0.015 * sind(2 * F - 2 * D)
    + 0.011 * sind(Mm - 4 * D);
  lat += -0.173 * sind(F - 2 * D) - 0.055 * sind(Mm - F - 2 * D)
    - 0.046 * sind(Mm + F - 2 * D) + 0.033 * sind(F + 2 * D) + 0.017 * sind(2 * Mm + F);
  r += -0.58 * cosd(Mm - 2 * D) - 0.46 * cosd(2 * D);
  return { lonDeg: rev(lon), latDeg: lat, distER: r, sun };
}

/** Obliquity of the ecliptic, degrees (Schlyter). */
export function obliquityDeg(jd) {
  return 23.4393 - 3.563e-7 * (jd - 2451543.5);
}

/** Ecliptic -> equatorial, degrees. */
export function eclipticToEquatorial(lonDeg, latDeg, eclDeg) {
  const x = cosd(lonDeg) * cosd(latDeg);
  const y = sind(lonDeg) * cosd(latDeg);
  const z = sind(latDeg);
  const yq = y * cosd(eclDeg) - z * sind(eclDeg);
  const zq = y * sind(eclDeg) + z * cosd(eclDeg);
  return { raDeg: rev(atan2d(yq, x)), decDeg: atan2d(zq, Math.hypot(x, yq)) };
}

/** Hour angle + declination -> azimuth (from north, through east) and altitude. */
export function horizontal(haDeg, decDeg, latDeg) {
  const x = cosd(haDeg) * cosd(decDeg);
  const y = sind(haDeg) * cosd(decDeg);
  const z = sind(decDeg);
  const xh = x * sind(latDeg) - z * cosd(latDeg);
  const zh = x * cosd(latDeg) + z * sind(latDeg);
  return { azimuthDeg: rev(atan2d(y, xh) + 180), elevationDeg: atan2d(zh, Math.hypot(xh, y)) };
}

/**
 * The Moon over a place at a local-mean-time hour.
 * @returns {{azimuthDeg:number, elevationDeg:number, raDeg:number, decDeg:number,
 *   distanceKm:number, semidiameterDeg:number, elongationDeg:number, phaseAngleDeg:number,
 *   illuminated:number, waxing:boolean, ageDeg:number, magnitude:number, jd:number}}
 */
export function moonPosition({ lat, lon, date, localMeanTime }) {
  const jd = julianDay(date, localMeanTime, lon);
  return moonAt(jd, lat, lon);
}

export function moonAt(jd, lat, lon) {
  const m = moonEcliptic(jd);
  const ecl = obliquityDeg(jd);
  const geo = eclipticToEquatorial(m.lonDeg, m.latDeg, ecl);
  const lst = rev(gmstDeg(jd) + lon);
  const ha = lst - geo.raDeg;
  // Topocentric: the observer is an earth radius off the line to the Moon's centre,
  // which moves it by up to a degree (Schlyter § 13, with the earth's flattening).
  const mpar = asind(1 / m.distER);
  const gclat = lat - 0.1924 * sind(2 * lat);
  const rho = 0.99833 + 0.00167 * cosd(2 * lat);
  const g = atan2d(Math.tan(gclat * DEG), cosd(ha));
  const ra = geo.raDeg - mpar * rho * cosd(gclat) * sind(ha) / cosd(geo.decDeg);
  const dec = Math.abs(g) < 1e-9
    ? geo.decDeg - mpar * rho * sind(-geo.decDeg) * cosd(ha)
    : geo.decDeg - mpar * rho * sind(gclat) * sind(g - geo.decDeg) / sind(g);
  const hz = horizontal(lst - ra, dec, lat);
  // Phase: the geocentric elongation, then the phase angle at the Moon (Meeus 48.2-48.3).
  const dLon = m.lonDeg - m.sun.lonDeg;
  const psi = Math.acos(Math.max(-1, Math.min(1, cosd(m.latDeg) * cosd(dLon)))) / DEG;
  const R = m.sun.distAU * AU_KM;
  const dist = m.distER * EARTH_RADIUS_KM;
  const phase = atan2d(R * sind(psi), dist - R * cosd(psi));
  const illuminated = (1 + cosd(phase)) / 2;
  const magnitude = -12.73 + 0.026 * Math.abs(phase) + 4e-9 * phase ** 4
    + 5 * Math.log10(dist / MOON_MEAN_KM);
  return {
    jd,
    azimuthDeg: hz.azimuthDeg,
    elevationDeg: hz.elevationDeg,
    raDeg: rev(ra),
    decDeg: dec,
    lstDeg: lst,
    distanceKm: dist,
    semidiameterDeg: asind(MOON_RADIUS_KM / dist),
    elongationDeg: psi,
    phaseAngleDeg: phase,
    illuminated,
    ageDeg: rev(dLon),
    waxing: rev(dLon) < 180,
    magnitude,
  };
}

/**
 * T-4162 — THE MOON'S LIBRATION: the selenographic place of the point on the Moon
 * nearest the Earth's centre (optical libration in longitude `l` and latitude `b`,
 * degrees; Meeus, Astronomical Algorithms ch. 53, eq. 53.1, with I = 1.54242°), and the
 * position angle `P` of the Moon's axis, degrees from celestial north through east.
 * Nutation (under 20") and the physical libration (under 0.04°) are left out; the
 * Moon's own ecliptic place is Schlyter's (moonEcliptic). Geocentric: the town's own
 * place shifts it by up to a degree more (diurnal libration), well under a drawn maria's edge.
 */
const MOON_EQUATOR_I = 1.54242;
export function moonLibration(jd) {
  const m = moonEcliptic(jd);
  const d = jd - 2451543.5;
  const N = rev(125.1228 - 0.0529538083 * d);
  const Lm = rev(115.3654 + 13.0649929509 * d + 318.0634 + 0.1643573223 * d + N);
  const F = rev(Lm - N);
  const W = m.lonDeg - N;
  const beta = m.latDeg;
  const I = MOON_EQUATOR_I;
  const A = atan2d(sind(W) * cosd(beta) * cosd(I) - sind(beta) * sind(I), cosd(W) * cosd(beta));
  const l = ((A - F + 540) % 360) - 180;
  const b = asind(-sind(W) * cosd(beta) * sind(I) - sind(beta) * cosd(I));
  // The axis's position angle (Meeus 53.2 without nutation and the physical terms).
  const eps = obliquityDeg(jd);
  const X = sind(I) * sind(N);
  const Y = sind(I) * cosd(N) * cosd(eps) - cosd(I) * sind(eps);
  const omega = atan2d(X, Y);
  const eq = eclipticToEquatorial(m.lonDeg, m.latDeg, eps);
  const P = asind(Math.hypot(X, Y) * cosd(eq.raDeg - omega) / cosd(b));
  return { l, b, P };
}

/**
 * T-4162 — THE NAKED-EYE PLANETS, by Schlyter's published elements (§ 4, mean elements
 * for the equinox of date in days from 2000 Jan 0.0 UT), his perturbations of Jupiter and
 * Saturn (§ 10), heliocentric to geocentric through the Sun's place (§ 11), and his
 * magnitudes (§ 15, with Saturn's rings). He states a fraction of an arc minute for the
 * inner planets and about one for the outer; tools/test_sky_ephemeris.mjs holds them to
 * JPL Horizons on each scene's night. Uranus (about magnitude 5.7) is left to the stars'
 * own limit and not drawn.
 */
export const PLANETS = Object.freeze([
  // name, N, dN, i, di, w, dw, a, e, de, M, dM, magnitude constant
  ['mercury', 48.3313, 3.24587e-5, 7.0047, 5.00e-8, 29.1241, 1.01444e-5, 0.387098, 0.205635, 5.59e-10, 168.6562, 4.0923344368],
  ['venus', 76.6799, 2.46590e-5, 3.3946, 2.75e-8, 54.8910, 1.38374e-5, 0.723330, 0.006773, -1.302e-9, 48.0052, 1.6021302244],
  ['mars', 49.5574, 2.11081e-5, 1.8497, -1.78e-8, 286.5016, 2.92961e-5, 1.523688, 0.093405, 2.516e-9, 18.6021, 0.5240207766],
  ['jupiter', 100.4542, 2.76854e-5, 1.3030, -1.557e-7, 273.8777, 1.64505e-5, 5.20256, 0.048498, 4.469e-9, 19.8950, 0.0830853001],
  ['saturn', 113.6634, 2.38980e-5, 2.4886, -1.081e-7, 339.3939, 2.97661e-5, 9.55475, 0.055546, -9.499e-9, 316.9670, 0.0334442282],
].map(([name, N, dN, i, di, w, dw, a, e, de, M, dM]) => ({ name, N, dN, i, di, w, dw, a, e, de, M, dM })));

function heliocentric(p, d) {
  const N = p.N + p.dN * d;
  const i = p.i + p.di * d;
  const w = p.w + p.dw * d;
  const e = p.e + p.de * d;
  const M = rev(p.M + p.dM * d);
  const E = kepler(M, e);
  const xv = p.a * (cosd(E) - e);
  const yv = p.a * Math.sqrt(1 - e * e) * sind(E);
  const v = atan2d(yv, xv);
  const r = Math.hypot(xv, yv);
  const xh = r * (cosd(N) * cosd(v + w) - sind(N) * sind(v + w) * cosd(i));
  const yh = r * (sind(N) * cosd(v + w) + cosd(N) * sind(v + w) * cosd(i));
  const zh = r * sind(v + w) * sind(i);
  return { lon: atan2d(yh, xh), lat: atan2d(zh, Math.hypot(xh, yh)), r, M };
}

/** One planet's geocentric place (equinox of date), distances in AU, and magnitude. */
export function planetAt(name, jd) {
  const d = jd - 2451543.5;
  const p = PLANETS.find((q) => q.name === name);
  if (!p) throw new Error(`planetAt: no planet ${name}`);
  const h = heliocentric(p, d);
  let { lon, lat } = h;
  const r = h.r;
  if (name === 'jupiter' || name === 'saturn') {
    const Mj = rev(PLANETS[3].M + PLANETS[3].dM * d);
    const Ms = rev(PLANETS[4].M + PLANETS[4].dM * d);
    if (name === 'jupiter') {
      lon += -0.332 * sind(2 * Mj - 5 * Ms - 67.6) - 0.056 * sind(2 * Mj - 2 * Ms + 21)
        + 0.042 * sind(3 * Mj - 5 * Ms + 21) - 0.036 * sind(Mj - 2 * Ms) + 0.022 * cosd(Mj - Ms)
        + 0.023 * sind(2 * Mj - 3 * Ms + 52) - 0.016 * sind(Mj - 5 * Ms - 69);
    } else {
      lon += 0.812 * sind(2 * Mj - 5 * Ms - 67.6) - 0.229 * cosd(2 * Mj - 4 * Ms - 2)
        + 0.119 * sind(Mj - 2 * Ms - 3) + 0.046 * sind(2 * Mj - 6 * Ms - 69) + 0.014 * sind(Mj - 3 * Ms + 32);
      lat += -0.020 * cosd(2 * Mj - 4 * Ms - 2) + 0.018 * sind(2 * Mj - 6 * Ms - 49);
    }
  }
  const sun = sunEcliptic(jd);
  const xs = sun.distAU * cosd(sun.lonDeg);
  const ys = sun.distAU * sind(sun.lonDeg);
  const xg = r * cosd(lon) * cosd(lat) + xs;
  const yg = r * sind(lon) * cosd(lat) + ys;
  const zg = r * sind(lat);
  const R = Math.hypot(xg, yg, zg);
  const gLon = rev(atan2d(yg, xg));
  const gLat = atan2d(zg, Math.hypot(xg, yg));
  const s = sun.distAU;
  const FV = Math.acos(Math.max(-1, Math.min(1, (r * r + R * R - s * s) / (2 * r * R)))) / DEG;
  const elong = Math.acos(Math.max(-1, Math.min(1, (s * s + R * R - r * r) / (2 * s * R)))) / DEG;
  const k = 5 * Math.log10(r * R);
  let magnitude;
  switch (name) {
    case 'mercury': magnitude = -0.36 + k + 0.027 * FV + 2.2e-13 * FV ** 6; break;
    case 'venus': magnitude = -4.34 + k + 0.013 * FV + 4.2e-7 * FV ** 3; break;
    case 'mars': magnitude = -1.51 + k + 0.016 * FV; break;
    case 'jupiter': magnitude = -9.25 + k + 0.014 * FV; break;
    default: {
      const ir = 28.06;
      const Nr = 169.51 + 3.82e-5 * d;
      const B = asind(sind(gLat) * cosd(ir) - cosd(gLat) * sind(ir) * sind(gLon - Nr));
      magnitude = -9.0 + k + 0.044 * FV - 2.6 * Math.abs(sind(B)) + 1.2 * sind(B) ** 2;
    }
  }
  const eq = eclipticToEquatorial(gLon, gLat, obliquityDeg(jd));
  return { name, lonDeg: gLon, latDeg: gLat, raDeg: eq.raDeg, decDeg: eq.decDeg, distAU: R, sunDistAU: r, phaseAngleDeg: FV, elongationDeg: elong, magnitude };
}

/** Every naked-eye planet over a place at a Julian day: azimuth, altitude, magnitude. */
export function planetsAt(jd, lat, lon) {
  const lst = rev(gmstDeg(jd) + lon);
  return PLANETS.map((p) => {
    const g = planetAt(p.name, jd);
    const hz = horizontal(lst - g.raDeg, g.decDeg, lat);
    return { ...g, azimuthDeg: hz.azimuthDeg, elevationDeg: hz.elevationDeg };
  });
}

/** The usual name of a phase, for a card or a test. */
export function phaseName(moon) {
  const k = moon.illuminated;
  if (k < 0.03) return 'new';
  if (k > 0.97) return 'full';
  const q = Math.abs(k - 0.5) < 0.05;
  if (moon.waxing) return q ? 'first quarter' : k < 0.5 ? 'waxing crescent' : 'waxing gibbous';
  return q ? 'last quarter' : k < 0.5 ? 'waning crescent' : 'waning gibbous';
}

/**
 * A J2000 catalogue star moved to the date: proper motion (`pmRaMas` as the great
 * circle, mas/yr), then IAU 1976 precession (Meeus 21.2-21.4). Degrees in and out.
 */
export function starOfDate(raDeg, decDeg, pmRaMas, pmDecMas, jd) {
  const years = (jd - 2451545.0) / 365.25;
  const dec0 = decDeg + (pmDecMas / 3.6e6) * years;
  const ra0 = raDeg + (pmRaMas / 3.6e6) * years / Math.max(1e-6, cosd(decDeg));
  const T = (jd - 2451545.0) / 36525;
  const zeta = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T ** 3) / 3600;
  const z = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T ** 3) / 3600;
  const theta = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T ** 3) / 3600;
  const A = cosd(dec0) * sind(ra0 + zeta);
  const B = cosd(theta) * cosd(dec0) * cosd(ra0 + zeta) - sind(theta) * sind(dec0);
  const C = sind(theta) * cosd(dec0) * cosd(ra0 + zeta) + cosd(theta) * sind(dec0);
  return { raDeg: rev(atan2d(A, B) + z), decDeg: asind(C) };
}

/** Compass bearing + height -> three's world frame (+x east, +y up, -z north). */
export function skyDirection(azimuthDeg, elevationDeg, out = [0, 0, 0]) {
  const h = cosd(elevationDeg);
  out[0] = sind(azimuthDeg) * h;
  out[1] = sind(elevationDeg);
  out[2] = -cosd(azimuthDeg) * h;
  return out;
}

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Air mass toward an altitude (Rozenberg 1966), finite at the horizon. */
export function airmass(elevationDeg) {
  const s = sind(Math.max(elevationDeg, -1));
  return 1 / (s + 0.025 * Math.exp(-11 * s));
}
/** V-band extinction over Chicago's lake air, magnitudes per air mass (a clear site's). */
export const EXTINCTION_K = 0.25;

/**
 * THE MOON'S SHARE OF THE NIGHT, 0..1 — what world.js grades the night key, fill and
 * sky by (L-moon-stars-4032). The light the Moon puts on the town relative to a full
 * Moon overhead, through the air it shines down, compressed the way the eye takes
 * light (a log scale: a quarter Moon, a tenth of the full Moon's light, reads as half).
 * 0 with the Moon down or new.
 */
export function moonShare(moon) {
  const up = smoothstep(-0.8, 3, moon.elevationDeg);
  if (up <= 0) return { share: 0, up: 0, relative: 0 };
  const relative = 10 ** (-0.4 * (moon.magnitude + 12.73))
    * 10 ** (-0.4 * EXTINCTION_K * (airmass(moon.elevationDeg) - 1));
  const share = Math.min(1, Math.max(0, 1 + Math.log10(Math.max(relative, 1e-4)) / 2)) * up;
  return { share, up, relative };
}

/**
 * The faintest star the eye picks out, V magnitude: none while the sun is up, the
 * brightest at a few degrees under, magnitude 6 at astronomical night (18° under);
 * a bright Moon washes out about a magnitude and a half.
 */
export function limitingMagnitude(sunElevationDeg, share = 0) {
  const dark = smoothstep(-2, -18, sunElevationDeg);
  return -1.5 + 7.5 * dark - 1.5 * share;
}
