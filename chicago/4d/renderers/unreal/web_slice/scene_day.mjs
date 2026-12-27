/**
 * Is the page on the scene's own day? The first whole 1871 export was not: the exporter asked the
 * page for summer, and a town dated 8 October came out with the sun and the leaves of 15 July.
 * Its manifest said October, and a read-back against the same export agrees with itself. So the
 * day the page shows is asked of the page, and its sun is held against one worked out here from
 * the scene's date, its hour and Chicago's place alone.
 *
 *   node renderers/unreal/web_slice/scene_day.mjs --self-test
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CHICAGO_LAT = 41.88, RAD = Math.PI / 180;
export const SUN_WITHIN_DEG = 3;

/** Toward the sun (x east, y up, z south) at a local mean solar time: NOAA's Fourier series, not the page's own code. */
export function sunToward(date, time, lat = CHICAGO_LAT) {
  const [, m, d] = date.split('-').map(Number), [h, mi] = time.split(':').map(Number);
  const day = Math.round((Date.UTC(2001, m - 1, d) - Date.UTC(2001, 0, 0)) / 864e5), g = 2 * Math.PI / 365 * (day - 1 + (h - 12) / 24);
  const equation = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const H = ((h * 60 + mi + equation) / 4 - 180) * RAD, f = lat * RAD;
  return [-Math.cos(dec) * Math.sin(H), Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(H), Math.sin(f) * Math.cos(dec) * Math.cos(H) - Math.cos(f) * Math.sin(dec)];
}
export const apart = (a, b) => Math.acos(Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.hypot(...a) / Math.hypot(...b))) / RAD;

/** What is wrong with the day the page shows, in words; nothing when it is the scene's own. */
export function dayFaults(scene, shown) {
  const due = scene.target_date, hour = scene.lighting?.local_time, wrong = [];
  if (shown.date !== due) wrong.push(`the page's sun is on ${shown.date}, the scene is dated ${due}`);
  if (shown.season_date !== due) wrong.push(`the page's ${shown.season} leaves are of ${shown.season_date}, the scene is dated ${due}`);
  if (!hour) wrong.push('the scene has no hour to hold the sun against');
  else if (!shown.sun) wrong.push('the page gave no sun');
  else { const off = apart(shown.sun, sunToward(due, hour)); if (!(off <= SUN_WITHIN_DEG)) wrong.push(`the page's sun stands ${off.toFixed(1)} degrees from where it is over Chicago at ${hour} on ${due}`); }
  return wrong;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv.includes('--self-test')) {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../..'), bad = [];
  const ok = (name, yes) => { console.log(`${yes ? 'ok   ' : 'FAIL '} ${name}`); if (!yes) bad.push(name); };
  // At noon by the sun, the sun is due south and 90 - latitude + declination up.
  const up = (v) => Math.asin(v[1]) / RAD;
  ok('midsummer noon stands 71.6 degrees up', Math.abs(up(sunToward('1904-06-21', '12:02')) - 71.56) < 0.2);
  ok('midwinter noon stands 24.7 degrees up', Math.abs(up(sunToward('1904-12-21', '11:58')) - 24.68) < 0.2);
  // The suns the page gave for the summer scenes, read from their exports of 26 December 2026.
  for (const [date, time, sun] of [['1812-08-14', '15:00', [-0.6724, 0.68402, 0.28284]], ['1835-07-01', '12:30', [-0.10666, 0.94237, 0.31711]], ['1904-07-01', '10:30', [0.3651, 0.89057, 0.27127]]]) ok(`${date} ${time} agrees with the page within half a degree`, apart(sun, sunToward(date, time)) < 0.5);
  const scene = JSON.parse(fs.readFileSync(path.join(root, 'data/scenes/1871.json'), 'utf8')), day = scene.target_date, own = { date: day, season: 'fall', season_date: day, sun: sunToward(day, scene.lighting.local_time) };
  ok("1871's own day passes", !dayFaults(scene, own).length);
  const july = { date: '1871-07-15', season: 'summer', season_date: '1871-07-15', sun: [-0.79398, 0.60582, 0.05075] };
  ok('the July export of 1871 is refused, three ways', dayFaults(scene, july).length === 3);
  ok('its sun alone is refused', dayFaults(scene, { ...own, sun: july.sun }).length === 1);
  ok('leaves of another day alone are refused', dayFaults(scene, { ...own, season_date: '1871-10-15' }).length === 1);
  process.exit(bad.length ? 1 : 0);
}
