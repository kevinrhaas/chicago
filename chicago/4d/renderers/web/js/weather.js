// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4035 — the weather in force: rain, snow, wind and cloud, from Settings › Weather.
 *
 * Kevin, 2026-12-06: "for snow and rain that should be like clouds, can turn them on and
 * off and be controlled, the whole weather settings including wind speed and have 'auto'
 * so it's all automatically decided based on the day and time of the year and the likely
 * forecasted weather if no actual record exists".
 *
 * Pure: no three, no DOM. `decideWeather` reads the date and hour in force and the
 * visitor's settings and answers what falls, how hard, the wind and the cloud.
 *
 * AUTO, IN THIS ORDER
 * 1. A record of that day and hour (WEATHER_RECORDS): each names its sources. Chicago's
 *    own Signal Service observations from November 1870 burned with the city on 9 October
 *    1871, so the records here are the fire's, read from the accounts and the National
 *    Weather Service's reconstruction.
 * 2. Otherwise the likely weather of that day of the year, from NOAA's 1991-2020 normals
 *    for Chicago (weather-climate.js): whether it is a wet day (the month's days with
 *    0.01 in), when and how long it falls, how hard (the days with 0.10 and 0.50 in),
 *    rain or snow by the hour's temperature (its normal, moved within the 10th-90th
 *    percentile by the day), the cloud (how often that hour is clear, few, scattered,
 *    broken or overcast) and the wind (that hour's mean speed and most frequent
 *    direction). The draw is seeded by the date, so a day has the same weather on every
 *    visit. Liberty L-weather-auto-4035.
 * 3. A jaunt that holds the hour is written for the weather its words describe. A record
 *    stands; without one, nothing falls during it and its sky is not overcast.
 *
 * SET BY HAND wins over both, jaunts included (Kevin, 2026-12-07: rain set by hand in a
 * 1904 jaunt showed nothing). A choice made by hand is the visitor's to see at once.
 */
import { CLIMATE } from './weather-climate.js';

export const WEATHER_DEFAULTS = Object.freeze({
  weather: 'auto',            // 'auto' | 'manual'
  weatherFalling: true,       // rain and snow drawn at all (like the Clouds switch)
  weatherPrecip: 'none',      // manual: 'none' | 'rain' | 'snow'
  weatherIntensity: 0.5,      // manual: 0.1 (a few drops) .. 1 (a downpour)
  weatherWind: 4.5,           // manual: m/s (shown in the visitor's units)
  weatherWindFrom: 225,       // manual: degrees the wind blows FROM, clockwise from north
  weatherCloud: 'fair',       // manual: 'clear' | 'fair' | 'broken' | 'overcast'
});
export const CLOUD_COVERS = Object.freeze(['clear', 'fair', 'broken', 'overcast']);
export const PRECIPS = Object.freeze(['none', 'rain', 'snow']);
const MPH = 0.44704;

/**
 * Dated records. `from`/`to` are local clock 'YYYY-MM-DDTHH:MM' (to exclusive). A field a
 * record leaves out is the climate's. Every record names the sources it rests on.
 */
export const WEATHER_RECORDS = Object.freeze([
  // T-4117 (Kevin, 2026-12-09: "1871 free roam ... its raining and it was definitely not
  // raining"). 1871's summer view is 15 July, inside the dry stretch the NWS page dates:
  // 3.55 in. from 7 July to 8 October, the second-driest such stretch on record, and in
  // September measurable rain only on the 15th, 16th and 28th. The page does not date July's
  // and August's few wet days, so the view keeps them dry; those three September days are left
  // to the climate.
  {
    id: 'dry-summer-1871', from: '1871-07-07T00:00', to: '1871-09-15T00:00', precip: 'none', cloud: 'fair',
    sources: ['nws_chicago_2021_great_fire_weather'], grade: 'inferred',
    says: 'The dry summer before the fire: 3.55 in. of rain from 7 July to 8 October, its few wet days undated, so none is shown.',
  },
  {
    id: 'dry-september-1871', from: '1871-09-17T00:00', to: '1871-09-28T00:00', precip: 'none', cloud: 'fair',
    sources: ['nws_chicago_2021_great_fire_weather'], grade: 'attested',
    says: 'September 1871 had measurable rain only on the 15th, 16th and 28th.',
  },
  {
    id: 'drought-1871', from: '1871-09-29T00:00', to: '1871-10-08T00:00', precip: 'none', cloud: 'fair',
    sources: ['nws_chicago_2021_great_fire_weather'], grade: 'attested',
    says: 'No rain at all from 29 September (the drought before the fire).',
  },
  {
    id: 'fire-gale-1871', from: '1871-10-08T00:00', to: '1871-10-09T23:00', precip: 'none', cloud: 'fair',
    wind: { from: 225, mps: 12 }, sources: ['nws_chicago_2021_great_fire_weather', 'andreas_1885_v2'], grade: 'attested',
    says: 'Dry, and a gale from the south-west (the fire\'s wind; its speed is the fire map\'s 12 m/s).',
  },
  {
    id: 'fire-rain-1871', from: '1871-10-09T23:00', to: '1871-10-10T05:30', precip: 'rain', intensity: 0.55, cloud: 'overcast',
    sources: ['andreas_1885_v2'], grade: 'attested',
    says: 'The rain that began about eleven on Monday night, over by Tuesday\'s first light.',
  },
]);

const iso = (date, hhmm) => `${String(date || '').slice(0, 10)}T${String(hhmm || '12:00').slice(0, 5)}`;
export function recordAt(date, hhmm) {
  const t = iso(date, hhmm);
  return WEATHER_RECORDS.find((r) => t >= r.from && t < r.to) ?? null;
}

/** A stable number in [0, 1) from a string (FNV-1a, then a mix). */
export function hash01(s) {
  let h = 2166136261;
  for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const parseDate = (date) => {
  const m = /^(-?\d{1,4})-(\d{2})-(\d{2})/.exec(String(date || ''));
  return m ? { y: +m[1], m: +m[2], d: +m[3] } : { y: 1835, m: 7, d: 1 };
};
const hourOf = (hhmm) => {
  const [h, m] = String(hhmm || '12:00').split(':').map(Number);
  return (Number.isFinite(h) ? h : 12) + (Number.isFinite(m) ? m : 0) / 60;
};
const daysIn = (y, m) => new Date(Date.UTC(y < 100 ? 2001 : y, m, 0)).getUTCDate();
const prevDay = (date) => {
  const { y, m, d } = parseDate(date);
  const t = new Date(Date.UTC(2001, m - 1, d - 1));   // a year like any other: only month and day matter
  return `${String(y).padStart(4, '0')}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
};

/** The climate at a month and hour, interpolated between the 3-hourly slots. */
export function climateAt(month, hour) {
  const mo = CLIMATE[Math.min(12, Math.max(1, month)) - 1];
  const h = ((hour % 24) + 24) % 24;
  const i = Math.floor(h / 3) % 8, j = (i + 1) % 8, f = (h - i * 3) / 3;
  const a = mo.slots[i], b = mo.slots[j];
  const lerp = (x, y) => x + (y - x) * f;
  return {
    month: mo, tempF: lerp(a.t, b.t), t10: lerp(a.t10, b.t10), t90: lerp(a.t90, b.t90),
    sky: a.sky.map((v, k) => lerp(v, b.sky[k])), mph: lerp(a.mph, b.mph),
    // The resultant direction, turned the short way round between slots.
    dir: (a.vdir + ((((b.vdir - a.vdir) % 360) + 540) % 360 - 180) * f + 360) % 360,
  };
}

/** The day's spell of rain or snow, in hours from that day's midnight, or null (dry day). */
export function spellOf(date) {
  const { y, m } = parseDate(date);
  const mo = CLIMATE[m - 1];
  const day = String(date).slice(0, 10);
  if (hash01(`${day}|wet`) >= mo.wet_days / daysIn(y, m)) return null;
  // How long and when: reconstructed (2 to 8 hours, at any hour), see the liberty.
  const start = Math.floor(hash01(`${day}|start`) * 24);
  const len = 2 + Math.floor(hash01(`${day}|len`) * 7);
  // How hard: the month's share of wet days reaching 0.10 and 0.50 in.
  const r = hash01(`${day}|hard`);
  const intensity = r < mo.wet50_days / mo.wet_days ? 0.95 : r < mo.wet10_days / mo.wet_days ? 0.6 : 0.3;
  return { start, end: start + len, intensity };
}

function climateWeather(date, hour) {
  const { m } = parseDate(date);
  const day = String(date).slice(0, 10);
  const c = climateAt(m, hour);
  // The day runs warm or cool within the hour's 10th-90th percentile spread.
  const tempF = c.tempF + (hash01(`${day}|temp`) - 0.5) * (c.t90 - c.t10) * 0.8;
  // Falling now: today's spell, or yesterday's running on past midnight.
  const today = spellOf(day);
  let spell = today && hour >= today.start && hour < today.end ? today : null;
  if (!spell) {
    const y = spellOf(prevDay(day));
    if (y && y.end > 24 && hour < y.end - 24) spell = y;
  }
  const near = (s) => s && hour >= s.start - 2 && hour < s.end + 1;
  let precip = 'none', intensity = 0;
  if (spell) {
    intensity = spell.intensity;
    // Snow at or below 33 F, rain from 38 F, either between (the nearer the colder).
    precip = tempF <= 33 ? 'snow' : tempF >= 38 ? 'rain'
      : (hash01(`${day}|${Math.floor(hour)}|kind`) < (38 - tempF) / 5 ? 'snow' : 'rain');
  }
  // The cloud, drawn from how often this hour is clear, few, scattered, broken or overcast;
  // the same for a few hours at a time so it does not flicker hour to hour.
  let cloud;
  if (spell || near(today)) cloud = 'overcast';
  else {
    // A day is cloudier or clearer as a whole; each four hours moves it a little.
    const d = hash01(`${day}|sky`) + (hash01(`${day}|${Math.floor(hour / 4)}|sky`) - 0.5) * 0.3;
    const u = Math.min(0.999, Math.max(0, d)) * c.sky.reduce((s, v) => s + v, 0);
    let k = 0, acc = c.sky[0];
    while (k < 4 && u >= acc) acc += c.sky[++k];
    cloud = ['clear', 'fair', 'fair', 'broken', 'overcast'][k];
  }
  // The wind: the hour's mean speed, the day stronger or lighter; its resultant
  // direction, the day veered or backed up to 30 degrees.
  const mps = c.mph * MPH * (0.6 + 0.9 * hash01(`${day}|wind`)) * (spell ? 1.2 : 1);
  const from = (c.dir + (hash01(`${day}|veer`) - 0.5) * 60 + 360) % 360;
  // T-4161: the last rain's end, in hours before now (today's spell, or yesterday's running
  // past midnight), so the streets dry after it rather than the moment it stops. A spell
  // that fell as snow (the day at or below 35 F) leaves no wet, the Season keeps its snow.
  let dried = null;
  if (!spell && tempF > 35) {
    const ends = [];
    if (today && hour >= today.end) ends.push({ since: hour - today.end, intensity: today.intensity });
    const y = spellOf(prevDay(day));
    if (y) ends.push({ since: hour + 24 - y.end, intensity: y.intensity });
    dried = ends.filter((e) => e.since >= 0).sort((a, b) => a.since - b.since)[0] ?? null;
  }
  return { precip, intensity, cloud, windMps: mps, windFrom: from, tempF, dried };
}

/**
 * The weather in force.
 * @param {object} o
 * @param {string} o.date  'YYYY-MM-DD' the sun is lit for
 * @param {string} o.hhmm  'HH:MM' local solar time
 * @param {boolean} [o.jaunt] a jaunt (or the fire roam) holds the hour
 * @param {object} [o.settings] the visitor's settings (WEATHER_DEFAULTS' keys)
 */
export function decideWeather({ date, hhmm, jaunt = false, settings = {} } = {}) {
  const s = { ...WEATHER_DEFAULTS, ...settings };
  const hour = hourOf(hhmm);
  const record = recordAt(date, hhmm);
  const clim = climateWeather(date, hour);
  let w;
  if (s.weather === 'manual') {
    w = {
      basis: 'manual', precip: PRECIPS.includes(s.weatherPrecip) ? s.weatherPrecip : 'none',
      intensity: Math.min(1, Math.max(0.1, Number(s.weatherIntensity) || 0.5)),
      cloud: CLOUD_COVERS.includes(s.weatherCloud) ? s.weatherCloud : 'fair',
      windMps: Math.min(25, Math.max(0, Number(s.weatherWind) || 0)),
      windFrom: ((Number(s.weatherWindFrom) || 0) % 360 + 360) % 360, tempF: clim.tempF,
    };
    if (w.precip === 'none') w.intensity = 0;
  } else if (record) {
    w = { basis: 'record', ...clim, precip: record.precip, intensity: record.precip === 'none' ? 0 : record.intensity ?? 0.5,
      cloud: record.cloud ?? clim.cloud, windMps: record.wind?.mps ?? clim.windMps, windFrom: record.wind?.from ?? clim.windFrom };
  } else {
    w = { basis: 'climate', ...clim };
  }
  // A jaunt's words: a record stands; without one it stays dry and out of the overcast.
  // Only Auto yields to them: weather set by hand is shown as set, jaunt or no jaunt.
  if (jaunt && w.basis !== 'manual') {
    const precip = record ? record.precip : 'none';
    if (w.precip !== precip) { w.precip = precip; w.intensity = precip === 'none' ? 0 : record?.intensity ?? 0.5; }
    if (!record && w.cloud === 'overcast') w.cloud = 'broken';
    w.jaunt = true;
  }
  w.inJaunt = !!jaunt;
  // The Rain and snow switch, off: nothing is drawn falling, whatever was decided.
  w.falling = s.weatherFalling !== false && w.precip !== 'none' && w.intensity > 0;
  Object.assign(w, wetOf(w, s));
  w.record = record ? { id: record.id, sources: record.sources, says: record.says, grade: record.grade } : null;
  w.sources = record ? record.sources : w.basis === 'climate' ? ['ncei_normals_1991_2020_chicago_ohare'] : [];
  w.key = `${w.precip}|${w.intensity.toFixed(2)}|${w.cloud}|${w.windMps.toFixed(1)}|${Math.round(w.windFrom)}|${w.falling}`
    + `|${w.wet.toFixed(2)}|${w.puddles.toFixed(2)}|${w.storm}`;
  return w;
}

/** T-4161: how long the streets take to dry after rain, hours (wet faces; standing water). */
export const DRY_HOURS = Object.freeze({ wet: 4, puddles: 6 });
/** A thunderstorm: rain this hard (and, in Auto, a day this warm, as Chicago's thunder days are). */
export const STORM = Object.freeze({ intensity: 0.85, minTempF: 50 });

/**
 * T-4161: what the rain does to the town (reconstructed, L-weather-auto-4035): how wet the
 * ground and roofs are (0..1) and how much standing water lies in the streets (0..1), from the
 * rain falling now or, in Auto's climate, the last spell drying off; whether it storms (heavy,
 * warm rain: lightning and thunder); and how much the haze thickens in falling rain or snow.
 * Nothing falling drawn (the Rain and snow switch off) leaves all of it out.
 */
export function wetOf(w, s = WEATHER_DEFAULTS) {
  const out = { wet: 0, puddles: 0, storm: false, haze: 1, hazeGrey: 0 };
  if (s.weatherFalling === false) return out;
  const soak = (i) => ({ wet: 0.55 + 0.45 * i, puddles: Math.min(1, 0.15 + 0.85 * i) });
  if (w.falling && w.precip === 'rain') {
    Object.assign(out, soak(w.intensity));
    out.storm = w.intensity >= STORM.intensity && (w.basis === 'manual' || (w.tempF ?? 60) >= STORM.minTempF);
    out.haze = 1 + 1.4 * w.intensity;
    out.hazeGrey = 0.2 + 0.4 * w.intensity;
  } else if (w.falling && w.precip === 'snow') {
    out.haze = 1 + 2.6 * w.intensity;
    out.hazeGrey = 0.25 + 0.3 * w.intensity;
  } else if (w.basis === 'climate' && !w.jaunt && w.precip === 'none' && w.dried) {
    const k = soak(w.dried.intensity);
    const p = Math.max(0, 1 - w.dried.since / DRY_HOURS.puddles) * k.puddles;
    out.puddles = p;
    out.wet = Math.max(Math.max(0, 1 - w.dried.since / DRY_HOURS.wet) * k.wet, 0.25 * p);
  }
  return out;
}

const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const compassPoint = (deg) => POINTS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

/** One terse line for Settings: "Auto · light rain · wind SW 9 mph · NOAA normals for 1 Jul". */
export function describeWeather(w, { units = 'imperial' } = {}) {
  const hard = w.intensity >= 0.85 ? 'heavy ' : w.intensity >= 0.45 ? '' : 'light ';
  let fall = w.precip === 'none' ? ({ clear: 'clear', fair: 'fair', broken: 'mostly cloudy', overcast: 'overcast' })[w.cloud]
    : `${hard}${w.precip}${w.falling ? '' : ' (not drawn)'}`;
  // T-4161: a storm says so; streets still wet after the rain say that.
  if (w.storm) fall = `thunderstorm, ${fall}`;
  else if (w.precip === 'none' && w.wet > 0.05) fall = `${fall}, wet after rain`;
  const speed = units === 'metric' ? `${Math.round(w.windMps * 3.6)} km/h` : `${Math.round(w.windMps / MPH)} mph`;
  const wind = w.windMps < 0.5 ? 'calm' : `wind ${compassPoint(w.windFrom)} ${speed}`;
  // In a jaunt, Auto says plainly that the jaunt has the weather and how to take it back.
  const why = w.basis === 'manual' ? 'set by hand'
    : w.jaunt && w.basis !== 'record' ? 'the jaunt sets the weather now (choose Set by hand to change it)'
    : w.basis === 'record' ? 'from the record' : 'likely for the day (climate normals)';
  return `${w.basis === 'manual' ? 'Manual' : 'Auto'} · ${fall} · ${wind} · ${why}`;
}
