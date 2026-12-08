// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4035 — the weather, applied: weather.js decides, and this hands the decision to the
 * things that show it. The rain or snow round the eye (precipitation.js), the clouds'
 * cover and drift (sky-clouds.js setWeather), the town's wind in every swaying plant and
 * the wind you hear (wind-gust.js setTownWind) and the flags (flags.js setWind).
 * Snow on the ground stays the Season's (season.js): this never touches it.
 */
import { decideWeather, describeWeather, WEATHER_DEFAULTS } from './weather.js';
import { createPrecipitation } from './precipitation.js';
import { setTownWind, gustAtScene } from './wind-gust.js';

const SETTING_KEYS = Object.keys(WEATHER_DEFAULTS);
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
 */
export function createWeatherView({ scene, renderer, world, flags = null, settings = {}, held = () => false, tier = 'full' }) {
  const precip = createPrecipitation({ parent: scene, renderer, tier });
  const listeners = new Set();
  let inputs = '';
  let current = null;
  let appliedKey = '';
  let shownLine = '';

  function decide() {
    const s = {};
    for (const k of SETTING_KEYS) if (settings[k] !== undefined) s[k] = settings[k];
    const key = `${world.sunDate}|${world.sunTime}|${held() ? 1 : 0}|${JSON.stringify(s)}`;
    if (key === inputs && current) return current;
    inputs = key;
    current = decideWeather({ date: world.sunDate, hhmm: world.sunTime, jaunt: held(), settings: s });
    if (current.key !== appliedKey) {
      appliedKey = current.key;
      const w = current;
      precip.set({ kind: w.falling ? w.precip : 'none', intensity: w.intensity, windMps: w.windMps, windFromDeg: w.windFrom });
      world.clouds?.setWeather?.({ cover: w.cloud, wind: { mps: w.windMps, from: w.windFrom } });
      setTownWind({ mps: w.windMps, fromDeg: w.windFrom });
      flags?.setWind?.({ mps: w.windMps, fromDeg: w.windFrom });
    }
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
      precip.update(camera, dt, { light, gust: gustAtScene(p.x, p.z) });
    },
    dispose() { precip.dispose(); listeners.clear(); },
  };
}
