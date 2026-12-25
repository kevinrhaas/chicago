#!/usr/bin/env node
// T-4032 — the walkthrough's moon and stars against published almanacs.
//
//   node tools/test_sky_ephemeris.mjs           check, print a table, exit 1 on a miss
//   node tools/test_sky_ephemeris.mjs --table   the same, with every row printed
//
// Reads data/sky/ephemeris_checks.json (values copied from the U.S. Naval Observatory's
// "Sun and Moon Data for One Day" for the town's own spot, Espenak's catalogue of the
// Moon's phases, and two worked examples in Meeus) and asks renderers/web/js/
// sky-ephemeris.js for the same things:
//  - the Moon's rise, upper transit and set at Wolf Point on each scene's night, within
//    4 minutes of the Observatory's (its disc's top at the horizon with 34' of refraction);
//  - the lit fraction at noon of that day, within 1.5 points of its rounded percentage;
//  - each new, first-quarter, full and last-quarter instant of those months, within 10
//    minutes of Espenak's;
//  - precession and sidereal time reproducing Meeus's examples 21.b and 12.a to 0.1".
// Also checks moonShare and limitingMagnitude hold their stated bounds.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const E = await import(path.join(root, 'renderers/web/js/sky-ephemeris.js'));
const checks = JSON.parse(fs.readFileSync(path.join(root, 'data/sky/ephemeris_checks.json'), 'utf8'));
const { lat, lon } = checks.place;
const verbose = process.argv.includes('--table');
const fails = [];
const rows = [];

const hm = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const fmt = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.round(min % 60)).padStart(2, '0')}`;
const jdOfZone = (date, minutes, tz) => E.julianDay(date, '00:00', 0) + (minutes - tz * 60) / 1440;

// Events in the zone's day: rise/set of the disc's top (34' refraction), and the transit.
function events(date, tz) {
  const alt = (min) => {
    const m = E.moonAt(jdOfZone(date, min, tz), lat, lon);
    return m.elevationDeg + 34 / 60 + m.semidiameterDeg;
  };
  const south = (min) => {
    const a = E.moonAt(jdOfZone(date, min, tz), lat, lon).azimuthDeg;
    return a - 180;
  };
  const out = {};
  const find = (f, name, pick) => {
    let prev = f(0);
    for (let t = 5; t <= 1440; t += 5) {
      const cur = f(t);
      if (pick(prev, cur)) {
        let lo = t - 5; let hi = t;
        for (let i = 0; i < 30; i++) {
          const mid = (lo + hi) / 2;
          if (pick(f(lo), f(mid))) hi = mid; else lo = mid;
        }
        out[name] = (lo + hi) / 2;
        return;
      }
      prev = cur;
    }
  };
  find(alt, 'Rise', (a, b) => a < 0 && b >= 0);
  find(alt, 'Set', (a, b) => a >= 0 && b < 0);
  // The transit: the azimuth passes due south going west, with the Moon up.
  find(south, 'Upper Transit', (a, b) => a < 0 && b >= 0 && Math.abs(a - b) < 90);
  return out;
}

for (const day of checks.usno_oneday.days) {
  const got = events(day.date, day.tz);
  for (const [phen, at] of Object.entries(day.moon)) {
    const mine = got[phen];
    const miss = mine === undefined ? Infinity : Math.abs(mine - hm(at));
    rows.push(`${day.date} ${phen.padEnd(13)} USNO ${at}  ours ${mine === undefined ? '--:--' : fmt(mine)}  ${miss === Infinity ? 'MISSING' : `${miss.toFixed(1)} min`}`);
    if (!(miss <= 2)) fails.push(`${day.date} moon ${phen}: USNO ${at}, ours ${mine === undefined ? 'none' : fmt(mine)}`);
  }
  const noon = E.moonAt(jdOfZone(day.date, 720, day.tz), lat, lon);
  const pct = noon.illuminated * 100;
  rows.push(`${day.date} lit at noon   USNO ${day.fracillum_pct}%  ours ${pct.toFixed(1)}% (${E.phaseName(noon)}; USNO "${day.curphase}")`);
  if (Math.abs(pct - day.fracillum_pct) > 1.5) fails.push(`${day.date} lit fraction: USNO ${day.fracillum_pct}%, ours ${pct.toFixed(1)}%`);
}

const TARGET = { new: 0, 'first quarter': 90, full: 180, 'last quarter': 270 };
for (const { ut, phase } of checks.espenak_phases.phases) {
  const [date, time] = ut.split('T');
  const jd0 = E.julianDay(date, time, 0);
  const off = (jd) => {
    const m = E.moonEcliptic(jd);
    let x = m.lonDeg - m.sun.lonDeg - TARGET[phase];
    x = ((x + 540) % 360) - 180;
    return x;
  };
  let lo = jd0 - 1; let hi = jd0 + 1;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (off(mid) < 0) lo = mid; else hi = mid;
  }
  const miss = ((lo + hi) / 2 - jd0) * 1440;
  rows.push(`${ut} ${phase.padEnd(13)} Espenak  ours ${miss >= 0 ? '+' : ''}${miss.toFixed(1)} min`);
  if (Math.abs(miss) > 10) fails.push(`${phase} ${ut}: ours ${miss.toFixed(1)} min off`);
}

const ex = checks.meeus_examples;
const gm = E.gmstDeg(ex.gmst.jd);
if (Math.abs(gm - ex.gmst.deg) * 3600 > 0.1) fails.push(`GMST ${gm} against Meeus ${ex.gmst.deg}`);
const hms = (s) => { const [, h, m, x] = /(\d+)h(\d+)m([\d.]+)s/.exec(s); return (Number(h) + Number(m) / 60 + Number(x) / 3600) * 15; };
const dms = (s) => { const [, sg, d, m, x] = /([+-])(\d+)d(\d+)m([\d.]+)s/.exec(s); return (sg === '-' ? -1 : 1) * (Number(d) + Number(m) / 60 + Number(x) / 3600); };
const tp = ex.theta_persei;
const dec0 = dms(tp.dec0);
const star = E.starOfDate(hms(tp.ra0), dec0, tp.pm_ra_s_per_yr * 15000 * Math.cos(dec0 * Math.PI / 180),
  tp.pm_dec_arcsec_per_yr * 1000, tp.jde);
const dRa = (star.raDeg - hms(tp.ra)) * 3600; const dDec = (star.decDeg - dms(tp.dec)) * 3600;
rows.push(`Meeus 21.b theta Persei  ${dRa.toFixed(2)}" in RA, ${dDec.toFixed(2)}" in Dec; 12.a GMST ${((gm - ex.gmst.deg) * 3600).toFixed(3)}"`);
if (Math.abs(dRa) > 0.1 || Math.abs(dDec) > 0.1) fails.push(`theta Persei precessed ${dRa.toFixed(2)}", ${dDec.toFixed(2)}" off`);

// T-4162: the planets and the Moon's libration against JPL Horizons (geocentric, apparent).
const MON = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
const jdOfHz = (ut) => {
  const [, y, mo, d, t] = /^(\d{4})-(\w{3})-(\d{2}) (\d{2}:\d{2})/.exec(ut);
  return E.julianDay(`${y}-${String(MON[mo]).padStart(2, '0')}-${d}`, t, 0);
};
const wrap = (x) => ((x + 540) % 360) - 180;
let planetRows = 0; let moonRows = 0;
for (const h of checks.jpl_horizons?.rows ?? []) {
  const jd = jdOfHz(h.ut);
  if (h.body === 'moon') {
    const L = E.moonLibration(jd);
    const dl = wrap(L.l - h.sub_observer_lon_deg); const db = L.b - h.sub_observer_lat_deg;
    const dp = wrap(L.P - h.north_pole_pa_deg);
    rows.push(`${h.ut} moon libration l ${L.l.toFixed(2)} b ${L.b.toFixed(2)} P ${L.P.toFixed(2)}  Horizons off ${dl.toFixed(2)}, ${db.toFixed(2)}, ${dp.toFixed(2)} deg`);
    if (Math.abs(dl) > 0.25 || Math.abs(db) > 0.25 || Math.abs(dp) > 0.25) fails.push(`${h.ut} libration off Horizons by ${dl.toFixed(2)}, ${db.toFixed(2)}, ${dp.toFixed(2)} deg`);
    moonRows++;
    continue;
  }
  const p = E.planetAt(h.body, jd);
  const dRa = wrap(p.raDeg - h.ra_app_deg) * Math.cos(h.dec_app_deg * Math.PI / 180) * 60;
  const dDec = (p.decDeg - h.dec_app_deg) * 60;
  const dMag = p.magnitude - h.v_mag;
  rows.push(`${h.ut} ${h.body.padEnd(8)} ${dRa.toFixed(2)}' RA, ${dDec.toFixed(2)}' Dec, magnitude ${p.magnitude.toFixed(2)} (Horizons ${h.v_mag})`);
  // Schlyter states about one arc minute for the outer planets; 4' is a sixth of the
  // Moon's width. His magnitudes are older than Horizons' (Mallama's): half a magnitude.
  if (Math.hypot(dRa, dDec) > 4) fails.push(`${h.body} ${h.ut}: ${Math.hypot(dRa, dDec).toFixed(1)}' off Horizons`);
  if (Math.abs(dMag) > 0.5) fails.push(`${h.body} ${h.ut}: magnitude ${dMag.toFixed(2)} off Horizons`);
  planetRows++;
}
if (!planetRows || !moonRows) fails.push('no JPL Horizons rows to check the planets and libration against');
// The planets the town draws all come back from planetsAt, placed over the town.
const night = E.planetsAt(E.julianDay('1871-10-09', '04:00', 0), lat, lon);
if (night.length !== 5 || night.some((p) => !Number.isFinite(p.elevationDeg))) fails.push('planetsAt does not place the five planets');

// The night grade's inputs hold their bounds.
const full = { elevationDeg: 60, magnitude: -12.73 };
const down = { elevationDeg: -5, magnitude: -12.73 };
const quarter = { elevationDeg: 60, magnitude: -12.73 + 2.5 };
if (Math.abs(E.moonShare(full).share - 0.98) > 0.03) fails.push(`full Moon high shares ${E.moonShare(full).share}`);
if (E.moonShare(down).share !== 0) fails.push('a set Moon still lights the town');
if (Math.abs(E.moonShare(quarter).share - 0.48) > 0.04) fails.push(`a tenth of the full Moon shares ${E.moonShare(quarter).share}`);
if (E.limitingMagnitude(10) >= -1) fails.push('stars by day');
if (Math.abs(E.limitingMagnitude(-20) - 6) > 0.01) fails.push('astronomical night does not reach magnitude 6');

// By day the Moon changes nothing the frame is lit by (the scenes' own hours are 14°+ up).
const T = await import(path.join(root, 'renderers/web/js/time-of-day.js'));
for (const el of [6, 14, 50, 70]) {
  const g = T.gradeAt(el); const m = T.moonlitGrade(g, 1);
  for (const k of Object.keys(g)) if (g[k] !== m[k]) fails.push(`moonlitGrade moves ${k} with the sun ${el}° up`);
}
const dark = T.moonlitGrade(T.gradeAt(-20), 0); const bright = T.moonlitGrade(T.gradeAt(-20), 1);
if (!(bright.moonKey > dark.moonKey * 2 && bright.moonSky > dark.moonSky && bright.fillK > dark.fillK)) fails.push('a full Moon does not light the night more than none');
// T-4639: the night that is drawn is darker than the walkable limits it starts from, at both
// ends and between; the fill's share (the lamps' hour) and the exposure are the walkable night's;
// and a year with a look of its own is still handed the walkable night.
if (!(dark.moonKey === T.NIGHT_KEY_DRAWN_MOONLESS && bright.moonKey === T.NIGHT_KEY_DRAWN_FULL)) fails.push('the drawn night is not at its limits with no Moon and a full one');
if (!(T.NIGHT_KEY_DRAWN_MOONLESS > 0 && T.NIGHT_KEY_DRAWN_MOONLESS <= T.NIGHT_KEY_MOONLESS * 0.5
  && T.NIGHT_KEY_DRAWN_FULL <= T.NIGHT_KEY_FULL * 0.5 && T.NIGHT_SKY_MOON_DRAWN < T.NIGHT_SKY_MOON)) fails.push('the drawn night is not darker than the walkable one');
try {
  for (const el of [-30, -20, -12, -9, -7, -6, -2, 0, 10]) {
    for (const share of [0, 0.25, 0.52, 0.6, 1]) {
      T.setYearLight(null);
      const drawn = T.moonlitGrade(T.gradeAt(el), share);
      let handed = null;
      T.setYearLight({ moonlit: (m) => { handed = { ...m }; return m; } });
      const walk = T.moonlitGrade(T.gradeAt(el), share);
      if (handed.moonKey !== T.NIGHT_KEY_MOONLESS + (T.NIGHT_KEY_FULL - T.NIGHT_KEY_MOONLESS) * share
        || handed.moonSky !== 1 + T.NIGHT_SKY_MOON * share) fails.push(`a year's own look is not handed the walkable night at ${el}°, share ${share}`);
      if (!(drawn.moonKey < walk.moonKey && drawn.moonSky <= walk.moonSky)) fails.push(`the drawn night is not darker at ${el}°, share ${share}`);
      // The key given up is partly handed back as shadowless sky fill, at full night only:
      // nothing of it until the sun is 7° under (every lamp is lit by then), whole from 11°.
      // Less of it as the Moon takes the night over, and none from NIGHT_FILL_DRAWN_MOON up.
      const lift = drawn.envBoost / walk.envBoost;
      const lifted = el < -7 && share < T.NIGHT_FILL_DRAWN_MOON;
      if (lifted ? !(lift > 1 && lift <= T.NIGHT_FILL_DRAWN + 1e-12) : lift !== 1) fails.push(`the drawn night's fill is lifted ${lift} at ${el}°, share ${share}`);
      if (el <= -11 && share === 0 && Math.abs(lift - T.NIGHT_FILL_DRAWN) > 1e-12) fails.push(`a moonless full night's fill is lifted ${lift}, not ${T.NIGHT_FILL_DRAWN}`);
      for (const k of Object.keys(walk)) {
        if (k !== 'moonKey' && k !== 'moonSky' && k !== 'envBoost' && drawn[k] !== walk[k]) fails.push(`the drawn night moves ${k} at ${el}°, share ${share}`);
      }
    }
  }
} finally { T.setYearLight(null); }

if (verbose || fails.length) console.log(rows.join('\n'));
if (fails.length) {
  for (const f of fails) console.log(`FAIL: ${f}`);
  process.exit(1);
}
console.log(`OK: sky ephemeris agrees with the Naval Observatory (${checks.usno_oneday.days.length} days), Espenak (${checks.espenak_phases.phases.length} phases), Meeus's examples and JPL Horizons (${planetRows} planet places, ${moonRows} librations)`);
