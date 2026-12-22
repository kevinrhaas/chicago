// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4035 — the weather, applied: weather.js decides, and this hands the decision to the
 * things that show it. The rain or snow round the eye (precipitation.js), the clouds'
 * cover and drift (sky-clouds.js setWeather), the town's wind in every swaying plant and
 * the wind you hear (wind-gust.js setTownWind) and the flags (flags.js setWind).
 * Snow on the ground stays the Season's (season.js): this never touches it.
 *
 * T-4161: and what the rain does to the town. The ground and roofs wet and the streets' standing
 * water (rain-wet.js), the splashes where drops land (precipitation.js), a thicker, greyer haze
 * in falling rain or snow (world.js setWeatherHaze), a thunderstorm's lightning (lightning.js,
 * world.js setFlash) and what is heard: the rain and each strike's thunder (`heard`, read by
 * recorded-audio.js).
 */
import { decideWeather, describeWeather, WEATHER_DEFAULTS } from './weather.js';
import { createPrecipitation } from './precipitation.js';
import { setTownWind, gustAtScene } from './wind-gust.js';
import { plantWeather } from './season.js';
import { createWetness } from './rain-wet.js';
import { createLightning } from './lightning.js';
import { stepGarmentWeather } from './garment-weather.js';

const SETTING_KEYS = Object.keys(WEATHER_DEFAULTS);
/** Minutes since 1 Jan of the date's year (a jump in time is a change of more than a few). */
function minutesAt(date, hhmm) {
  const m = /^(-?\d{1,4})-(\d{2})-(\d{2})/.exec(String(date || ''));
  const [h, mi] = String(hhmm || '').split(':').map(Number);
  if (!m || !Number.isFinite(h)) return null;
  return (Date.UTC(2001, +m[2] - 1, +m[3]) - Date.UTC(2001, 0, 1)) / 60000 + h * 60 + (mi || 0) + +m[1] * 527040;
}
export const isWeatherSetting = (key) => SETTING_KEYS.includes(key);

/**
 * @param {object} o
 * @param {THREE.Object3D} o.scene
 * @param {THREE.WebGLRenderer} o.renderer
 * @param {object} o.world        world.js (sunDate, sunTime, clouds)
 * @param {object} [o.flags]      flags.js
 * @param {object} o.settings     the HUD's live settings object
 * @param {() => boolean} [o.held] a jaunt (or the fire roam) holds the hour
 * @param {string} [o.tier]
 * @param {() => number|null} [o.ground] the ground's height under the visitor (scene y), for the splashes
 * @param {() => boolean} [o.reducedMotion]
 */
export function createWeatherView({ scene, renderer, world, flags = null, settings = {}, held = () => false, tier = 'full',
  ground = () => null, reducedMotion = () => false }) {
  const precip = createPrecipitation({ parent: scene, renderer, tier });
  const wetness = createWetness();
  const lightning = createLightning({ flash: (k) => world.setFlash?.(k), reducedMotion });
  let rainHeard = 0;
  let lastAt = null;     // the date and hour of the last decision: a jump in time dries or soaks at once
  const listeners = new Set();
  let inputs = '';
  let current = null;
  let appliedKey = '';
  let shownLine = '';
  let clothesSnap = true;  // T-4328: people's clothes settle at once on arrival or a jump in time

  function decide() {
    const s = {};
    for (const k of SETTING_KEYS) if (settings[k] !== undefined) s[k] = settings[k];
    const key = `${world.sunDate}|${world.sunTime}|${held() ? 1 : 0}|${JSON.stringify(s)}`;
    if (key === inputs && current) return current;
    inputs = key;
    const prevAt = minutesAt(world.sunDate, world.sunTime);
    current = decideWeather({ date: world.sunDate, hhmm: world.sunTime, jaunt: held(), settings: s });
    plantWeather(current,world.sunTime,world.sunDate);
    if (current.key !== appliedKey) {
      appliedKey = current.key;
      const w = current;
      precip.set({ kind: w.falling ? w.precip : 'none', intensity: w.intensity, windMps: w.windMps, windFromDeg: w.windFrom });
      world.clouds?.setWeather?.({ cover: w.cloud, wind: { mps: w.windMps, from: w.windFrom } });
      setTownWind({ mps: w.windMps, fromDeg: w.windFrom });
      flags?.setWind?.({ mps: w.windMps, fromDeg: w.windFrom });
      // T-4161: the town wet (eased as rain begins or stops; at once on arrival or a jump in
      // time), the haze, the storm.
      const at = minutesAt(world.sunDate, world.sunTime);
      const jumped = lastAt == null || at == null || Math.abs(at - lastAt) > 20;
      wetness.set({ wet: w.wet, puddles: w.puddles, rain: w.falling && w.precip === 'rain' ? w.intensity : 0, snap: jumped });
      if (jumped) clothesSnap = true;
      world.setWeatherHaze?.({ density: w.haze, grey: w.hazeGrey });
      lightning.set({ storm: w.storm, intensity: w.intensity });
      rainHeard = w.falling && w.precip === 'rain' ? w.intensity : 0;
    }
    lastAt = prevAt;
    // Tell Settings whenever its line would read differently, a jaunt taking or giving back
    // Auto's weather included (T-4103), even when what is drawn stays the same.
    const line = `${current.key}|${current.basis}|${current.jaunt ? 1 : 0}`;
    if (line !== shownLine) {
      shownLine = line;
      for (const fn of listeners) { try { fn(current); } catch { /* the listener's own */ } }
    }
    return current;
  }

  return {
    precipitation: precip,
    wetness, lightning,
    /** T-4161: what of the weather is heard: the rain falling (0..1) and each strike's thunder,
     *  taken once (recorded-audio.js). Indoors the walls muffle both (sound-walls.js). */
    heard: { get rain() { return rainHeard; }, takeThunder: () => lightning.take() },
    /** The weather in force (weather.js decideWeather's answer). */
    get current() { return decide(); },
    describe(opts) { return describeWeather(decide(), opts); },
    /** fn(weather) whenever what is decided changes. Returns an unsubscribe. */
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /** A setting moved: decide again on the next frame. */
    refresh() { inputs = ''; decide(); },
    setTier(t) { precip.setTier(t); },
    /** Once a frame, before the draw. `dt` 0 holds the drops where they are. */
    update(camera, dt, { light = null } = {}) {
      decide();
      const p = camera.position;
      let g = null;
      try { g = ground(); } catch { g = null; }
      precip.update(camera, dt, { light, gust: gustAtScene(p.x, p.z), ground: g, indoor: world.indoor ?? 0 });
      wetness.update(dt);
      // T-4328: each person's clothes eased toward this weather (garment-weather.js).
      stepGarmentWeather(dt, current, { snap: clothesSnap }); clothesSnap = false;
      lightning.update(dt);
    },
    dispose() { precip.dispose(); lightning.dispose(); listeners.clear(); },
  };
}
