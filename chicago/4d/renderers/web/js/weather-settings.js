// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4035 — Settings › Show › Weather. Auto (the default) or set by hand: what falls, how
 * hard, the wind's speed and direction, and the cloud. Rain and snow can be switched off
 * altogether, like the clouds (T-3900). Built here, not in index.html, for the 64 KiB door
 * floor (validate.py SITE_DUPE_FLOOR), like the Expert rows in hud.js.
 */
import { t as str } from './strings/index.js';
import './strings/weather.js';
import { WEATHER_DEFAULTS, compassPoint } from './weather.js';

const MPH = 0.44704;
const POINTS = [0, 45, 90, 135, 180, 225, 270, 315];

const speedText = (mps, units) => (units === 'metric' ? `${Math.round(mps * 3.6)} km/h` : `${Math.round(mps / MPH)} mph`);

/**
 * @param {object} o
 * @param {Document} o.doc
 * @param {Element} o.after   the group this one follows (Show › The town)
 * @param {object} o.settings the HUD's live settings
 * @param {Function} o.save   stores the settings
 * @param {Function} [o.onSetting] (key, value)
 * @returns {{ paint(view?): void, line: Element }}
 */
export function weatherGroup({ doc, after, settings, save, onSetting }) {
  if (!after || doc.getElementById('s-weather-group')) return null;
  for (const [k, v] of Object.entries(WEATHER_DEFAULTS)) if (settings[k] === undefined) settings[k] = v;
  const group = doc.createElement('div');
  group.className = 'settings-group';
  group.id = 's-weather-group';
  group.dataset.setPane = after.dataset?.setPane || 'show';
  const el = (tag, props = {}, ...kids) => { const e = doc.createElement(tag); Object.assign(e, props); e.append(...kids); return e; };
  const option = (value, text) => el('option', { value, textContent: text });
  const row = (id, label, control, cls = 'field row') => {
    const r = el('label', { className: cls, id });
    r.append(el('span', { textContent: label }), control);
    return r;
  };
  const mode = el('select', { id: 's-weather' }, option('auto', str('weather.auto')), option('manual', str('weather.manual')));
  const falling = el('input', { type: 'checkbox', id: 's-weather-falling' });
  const precip = el('select', { id: 's-weather-precip' },
    option('none', str('weather.precip.none')), option('rain', str('weather.precip.rain')), option('snow', str('weather.precip.snow')));
  const intensity = el('input', { type: 'range', id: 's-weather-intensity', min: '0.1', max: '1', step: '0.05' });
  const wind = el('input', { type: 'range', id: 's-weather-wind', min: '0', max: '20', step: '0.5' });
  const from = el('select', { id: 's-weather-wind-from' }, ...POINTS.map((d) => option(String(d), str(`weather.from.${compassPoint(d)}`))));
  const cloud = el('select', { id: 's-weather-cloud' },
    ...['clear', 'fair', 'broken', 'overcast'].map((c) => option(c, str(`weather.cloud.${c}`))));
  const vInt = el('b', { id: 'v-weather-intensity' });
  const vWind = el('b', { id: 'v-weather-wind' });
  const ranged = (id, label, value, input) => {
    const r = el('label', { className: 'field', id });
    r.append(el('span', {}, el('span', { textContent: label }), ' ', value), input);
    return r;
  };
  const line = el('p', { className: 'legend-note', id: 's-weather-line' });
  line.setAttribute('role', 'status');
  line.setAttribute('aria-live', 'polite');
  const manualRows = [
    row('row-weather-precip', str('weather.precip'), precip),
    ranged('row-weather-intensity', str('weather.intensity'), vInt, intensity),
    ranged('row-weather-wind', str('weather.wind'), vWind, wind),
    row('row-weather-wind-from', str('weather.windFrom'), from),
    row('row-weather-cloud', str('weather.cloud'), cloud),
  ];
  group.append(el('h4', { textContent: str('weather.title') }),
    row('row-weather', str('weather.mode'), mode),
    row('row-weather-falling', str('weather.falling'), falling, 'field row check-field'),
    ...manualRows, line,
    el('p', { className: 'legend-note', textContent: str('weather.note') }));
  after.after(group);

  let view = null;
  const paintValues = () => {
    mode.value = settings.weather === 'manual' ? 'manual' : 'auto';
    falling.checked = settings.weatherFalling !== false;
    precip.value = settings.weatherPrecip;
    intensity.value = String(settings.weatherIntensity);
    wind.value = String(settings.weatherWind);
    from.value = String(POINTS.reduce((b, d) => (Math.abs(((d - settings.weatherWindFrom + 540) % 360) - 180)
      < Math.abs(((b - settings.weatherWindFrom + 540) % 360) - 180) ? d : b), 0));
    cloud.value = settings.weatherCloud;
    vInt.textContent = `${Math.round(Number(settings.weatherIntensity) * 100)}%`;
    vWind.textContent = speedText(Number(settings.weatherWind), settings.units);
    for (const r of manualRows) r.hidden = mode.value !== 'manual';
    if (view) line.textContent = view.describe({ units: settings.units });
  };
  const choose = (key, value) => {
    settings[key] = value;
    save();
    onSetting?.(key, value);
    paintValues();
  };
  mode.addEventListener('change', () => {
    // Set by hand starts from what Auto was showing, so nothing jumps at the switch.
    // Reading the weather after a date or hour edit can synchronously
    // repaint this select from the previous setting. Keep the user's choice.
    const selected = mode.value;
    if (selected === 'manual' && view) {
      const w = view.current;
      Object.assign(settings, { weatherPrecip: w.precip, weatherIntensity: w.precip === 'none' ? 0.5 : Math.round(w.intensity * 20) / 20,
        weatherWind: Math.round(w.windMps * 2) / 2, weatherWindFrom: Math.round(w.windFrom / 45) * 45 % 360, weatherCloud: w.cloud });
    }
    choose('weather', selected);
  });
  falling.addEventListener('change', () => choose('weatherFalling', falling.checked));
  precip.addEventListener('change', () => choose('weatherPrecip', precip.value));
  cloud.addEventListener('change', () => choose('weatherCloud', cloud.value));
  from.addEventListener('change', () => choose('weatherWindFrom', Number(from.value)));
  // A drag repaints its readout; the weather moves where it lets go (a new cloud picture
  // is a whole march, too dear for every step of a drag).
  intensity.addEventListener('input', () => { vInt.textContent = `${Math.round(Number(intensity.value) * 100)}%`; });
  wind.addEventListener('input', () => { vWind.textContent = speedText(Number(wind.value), settings.units); });
  intensity.addEventListener('change', () => choose('weatherIntensity', Number(intensity.value)));
  wind.addEventListener('change', () => choose('weatherWind', Number(wind.value)));
  paintValues();
  return {
    line,
    /** Bind the live weather (weather-view.js): its line follows every change. */
    paint(v) {
      if (v && v !== view) { view = v; v.onChange(() => paintValues()); }
      paintValues();
    },
  };
}
