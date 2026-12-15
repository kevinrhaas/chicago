// T-4035. Settings › Weather: Auto from the record or the climate, a jaunt's own words,
// the switch, and the falling box's counts by detail tier.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
import { decideWeather, describeWeather, recordAt, spellOf, climateAt, WEATHER_RECORDS, WEATHER_DEFAULTS, hash01 }
  from '../renderers/web/js/weather.js';
import { CLIMATE } from '../renderers/web/js/weather-climate.js';

const root = new URL('../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), 'utf8');
const pad = (n) => String(n).padStart(2, '0');

test('every record and the climate name sources that resolve', () => {
  for (const r of WEATHER_RECORDS) {
    assert(r.sources.length, r.id);
    for (const id of r.sources) assert(fs.existsSync(new URL(`data/sources/${id}.json`, root)), `${r.id}: ${id}`);
    assert(r.from < r.to, r.id);
  }
  assert(fs.existsSync(new URL('data/sources/ncei_normals_1991_2020_chicago_ohare.json', root)));
  const doc = JSON.parse(read('data/weather/chicago_normals_1991_2020.json'));
  assert.deepEqual(JSON.parse(JSON.stringify(CLIMATE)), doc.months, 'the renderer carries the derived table');
  assert.equal(CLIMATE.length, 12);
});

test('the fire night is dry in a south-west gale, and the rain comes at eleven on Monday night', () => {
  for (const hhmm of ['14:00', '21:00', '23:30']) {
    const w = decideWeather({ date: '1871-10-08', hhmm });
    assert.equal(w.basis, 'record'); assert.equal(w.precip, 'none'); assert.equal(w.falling, false);
    assert.equal(w.windFrom, 225); assert.equal(w.windMps, 12);
  }
  assert.equal(decideWeather({ date: '1871-10-09', hhmm: '03:20' }).precip, 'none', 'the jaunt\'s last stop is dry');
  assert.equal(decideWeather({ date: '1871-10-09', hhmm: '22:59' }).precip, 'none');
  const rain = decideWeather({ date: '1871-10-09', hhmm: '23:00' });
  assert.equal(rain.precip, 'rain'); assert(rain.falling); assert.equal(rain.cloud, 'overcast');
  assert.equal(decideWeather({ date: '1871-10-10', hhmm: '06:00' }).basis, 'climate', 'over by first light');
  assert.equal(recordAt('1871-10-01', '12:00').id, 'drought-1871');
  // T-4117: 1871's summer view (15 July) is in the dry stretch before the fire.
  for (const hhmm of ['06:00', '09:15', '15:00', '22:00']) {
    const w = decideWeather({ date: '1871-07-15', hhmm });
    assert.equal(w.basis, 'record'); assert.equal(w.precip, 'none', `1871-07-15 ${hhmm}`);
  }
  assert.equal(recordAt('1871-09-20', '12:00').id, 'dry-september-1871');
  assert.equal(recordAt('1871-09-15', '12:00'), null, 'a wet September day is left to the climate');
  assert.equal(recordAt('1835-07-01', '12:30'), null);
});

test('a jaunt that holds the hour stays dry and out of the overcast unless a record says otherwise', () => {
  let held = 0, wetDays = 0;
  for (let d = 1; d <= 28; d++) for (let h = 0; h < 24; h++) {
    const args = { date: `1835-04-${pad(d)}`, hhmm: `${pad(h)}:00` };
    if (decideWeather(args).precip !== 'none') wetDays++;
    const w = decideWeather({ ...args, jaunt: true });
    assert.equal(w.precip, 'none'); assert.notEqual(w.cloud, 'overcast'); held++;
  }
  assert(wetDays > 0, 'April has wet hours to hold off');
  assert(held > 600);
  // Weather set by hand wins over the jaunt (Kevin 2026-12-07: hand-set rain in a 1904 jaunt
  // showed nothing). Auto in a jaunt says plainly that the jaunt has the weather.
  const hand = decideWeather({ date: '1904-04-15', hhmm: '09:00', jaunt: true,
    settings: { weather: 'manual', weatherPrecip: 'rain', weatherIntensity: 1, weatherCloud: 'overcast' } });
  assert.equal(hand.precip, 'rain'); assert.equal(hand.intensity, 1); assert(hand.falling); assert.equal(hand.cloud, 'overcast');
  assert.equal(hand.basis, 'manual'); assert(!hand.jaunt); assert(hand.inJaunt);
  assert.match(describeWeather(hand), /^Manual · (thunderstorm, )?heavy rain · .* · set by hand$/);
  assert.equal(decideWeather({ date: '1871-10-08', hhmm: '21:00', jaunt: true, settings: { weather: 'manual', weatherPrecip: 'snow' } }).precip, 'snow',
    'by hand wins over a record too');
  assert.match(describeWeather(decideWeather({ date: '1835-07-01', hhmm: '12:00', jaunt: true })), /the jaunt sets the weather now \(choose Set by hand to change it\)$/);
  assert.equal(decideWeather({ date: '1871-10-10', hhmm: '01:00', jaunt: true }).precip, 'rain');
});

test('Auto\'s climate: a day is the same on every visit; wet hours, snow and wind as the normals have them', () => {
  assert.deepEqual(decideWeather({ date: '1835-03-02', hhmm: '08:00' }), decideWeather({ date: '1835-03-02', hhmm: '08:00' }));
  const byMonth = Array.from({ length: 12 }, () => ({ n: 0, wet: 0, snow: 0, rain: 0, mps: 0, over: 0 }));
  for (const y of [1812, 1835, 1904]) for (let m = 1; m <= 12; m++) for (let d = 1; d <= 28; d++) for (let h = 0; h < 24; h += 1) {
    const w = decideWeather({ date: `${y}-${pad(m)}-${pad(d)}`, hhmm: `${pad(h)}:00` });
    const b = byMonth[m - 1];
    b.n++; b.mps += w.windMps;
    if (w.precip !== 'none') b.wet++;
    if (w.precip === 'snow') b.snow++;
    if (w.precip === 'rain') b.rain++;
    if (w.cloud === 'overcast') b.over++;
  }
  const share = byMonth.map((b) => b.wet / b.n);
  const all = byMonth.reduce((s, b) => s + b.wet, 0) / byMonth.reduce((s, b) => s + b.n, 0);
  assert(all > 0.04 && all < 0.12, `about one hour in thirteen is wet (${all.toFixed(3)})`);
  for (const m of [6, 7, 8]) assert.equal(byMonth[m - 1].snow, 0, `no snow falls in month ${m}`);
  for (const m of [1, 2, 12]) assert(byMonth[m - 1].snow > byMonth[m - 1].rain, `month ${m} falls mostly as snow`);
  assert(share.every((s) => s > 0), 'every month has some wet hours');
  // Windier in winter and spring than in high summer, as the normals have it.
  assert(byMonth[0].mps / byMonth[0].n > byMonth[7].mps / byMonth[7].n);
  // More overcast in December than in August.
  assert(byMonth[11].over / byMonth[11].n > byMonth[7].over / byMonth[7].n);
});

test('a spell can run past midnight into the next day', () => {
  let found = null;
  for (let d = 1; d < 360 && !found; d++) {
    const t = new Date(Date.UTC(2001, 0, d));
    const date = `1835-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
    const s = spellOf(date);
    if (s && s.end > 25) found = { date, s };
  }
  assert(found, 'some spell crosses midnight');
  const t = new Date(Date.UTC(2001, Number(found.date.slice(5, 7)) - 1, Number(found.date.slice(8, 10)) + 1));
  const next = `1835-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
  assert.notEqual(decideWeather({ date: next, hhmm: '00:30' }).precip, 'none');
});

test('set by hand, and the Rain and snow switch', () => {
  const manual = decideWeather({ date: '1835-07-01', hhmm: '12:00',
    settings: { weather: 'manual', weatherPrecip: 'snow', weatherIntensity: 0.8, weatherWind: 9, weatherWindFrom: 0, weatherCloud: 'overcast' } });
  assert.equal(manual.basis, 'manual'); assert.equal(manual.precip, 'snow'); assert.equal(manual.intensity, 0.8);
  assert.equal(manual.windMps, 9); assert.equal(manual.windFrom, 0); assert.equal(manual.cloud, 'overcast'); assert(manual.falling);
  const off = decideWeather({ date: '1871-10-10', hhmm: '01:00', settings: { weatherFalling: false } });
  assert.equal(off.precip, 'rain'); assert.equal(off.falling, false, 'off: nothing is drawn falling');
  assert.match(describeWeather(off), /rain \(not drawn\)/);
  assert.match(describeWeather(manual, { units: 'metric' }), /^Manual · snow · wind N 32 km\/h · set by hand$/);
  assert.equal(WEATHER_DEFAULTS.weather, 'auto', 'Auto is the default');
  assert.equal(WEATHER_DEFAULTS.weatherFalling, true, 'rain and snow are on by default');
});

test('the climate table is whole: every month, every third hour, shares that sum to a hundred', () => {
  for (const mo of CLIMATE) {
    assert.equal(mo.slots.length, 8);
    for (const s of mo.slots) {
      assert(Math.abs(s.sky.reduce((a, b) => a + b, 0) - 100) < 3, `${mo.m} ${s.h}`);
      assert(s.t10 <= s.t && s.t <= s.t90);
      assert(s.mph > 0 && s.mph < 25);
    }
  }
  const c = climateAt(7, 13.5);
  assert(c.tempF > 75 && c.tempF < 90);
  assert(hash01('a') !== hash01('b') && hash01('a') >= 0 && hash01('a') < 1);
});

test('rain and snow are one draw each, counted by detail, with no per-frame upload', async () => {
  const THREE = await import('three');
  const { PRECIP_COUNTS, createPrecipitation } = await import('../renderers/web/js/precipitation.js');
  const src = read('renderers/web/js/precipitation.js');
  assert(PRECIP_COUNTS.light.rain < PRECIP_COUNTS.balanced.rain && PRECIP_COUNTS.balanced.rain < PRECIP_COUNTS.full.rain);
  assert(PRECIP_COUNTS.light.snow < PRECIP_COUNTS.full.snow);
  const parent = new THREE.Group();
  const renderer = { getDrawingBufferSize: (v) => v.set(1280, 800) };
  const p = createPrecipitation({ parent, renderer, tier: 'light' });
  assert.equal(parent.children.length, 0, 'nothing is made until something falls');
  p.set({ kind: 'rain', intensity: 1, windMps: 10, windFromDeg: 270 });
  const rain = parent.getObjectByName('weather:rain');
  assert.equal(rain.geometry.instanceCount, PRECIP_COUNTS.light.rain);
  p.setTier('full');
  assert.equal(rain.geometry.instanceCount, PRECIP_COUNTS.full.rain);
  const version = rain.geometry.attributes.aSeed.version;
  const cam = new THREE.PerspectiveCamera(60, 1.6, 0.1, 1000);
  for (let i = 0; i < 30; i++) p.update(cam, 1 / 60, { light: new THREE.Color(0.5, 0.55, 0.6) });
  assert.equal(rain.geometry.attributes.aSeed.version, version, 'no attribute uploaded per frame');
  assert(rain.material.uniforms.uVel.value.x > 0, 'a west wind carries the rain east');
  p.set({ kind: 'snow', intensity: 0.5 });
  const snow = parent.getObjectByName('weather:snow');
  assert(!rain.visible && snow.visible);
  assert.equal(snow.geometry.drawRange.count, Math.round(PRECIP_COUNTS.full.snow * 0.5));
  p.set({ kind: 'none' });
  assert(!rain.visible && !snow.visible);
  // T-4161: and rain's splashes round the eye, one more draw, made with the rain, gone with it.
  const splash = parent.getObjectByName('weather:splash');
  assert(splash && !splash.visible);
  assert.equal(parent.children.length, 3, 'one draw each');
  p.dispose();
  // The count moves by the draw range alone; no attribute is written after it is made.
  assert.doesNotMatch(src, /needsUpdate\s*=\s*true/);
  assert.match(src, /instanceCount = n/);
  assert.match(src, /setDrawRange\(0, n\)/);
  // Settings and the wind's hooks are wired.
  const main = read('renderers/web/js/main.js');
  assert.match(main, /api\.weather\?\.update\(camera, frameDt/);
  assert.match(main, /held: \(\) => !!timeState\.transient \|\| !!seasonState\.held/);
  const view = read('renderers/web/js/weather-view.js');
  for (const hook of ['setTownWind(', 'flags?.setWind?.(', 'world.clouds?.setWeather?.(']) assert(view.includes(hook), hook);
  assert.doesNotMatch(view, /setSeason|season\.set/, 'snow on the ground stays the Season\'s');
});

test('T-4161: rain wets the town and dries off; storms flash within safe limits; thunder by distance', async () => {
  const { wetOf, DRY_HOURS, STORM } = await import('../renderers/web/js/weather.js');
  const { createLightning, SOUND_MPS } = await import('../renderers/web/js/lightning.js');
  const { rainGain, thunderHeard, RAIN_ID, THUNDER_IDS } = await import('../renderers/web/js/recorded-audio.js');
  // Falling rain soaks the ground; harder rain stands deeper and thickens the grey haze.
  const light = wetOf({ falling: true, precip: 'rain', intensity: 0.2, basis: 'climate', tempF: 70 });
  const heavy = wetOf({ falling: true, precip: 'rain', intensity: 1, basis: 'climate', tempF: 70 });
  assert(light.wet > 0.5 && heavy.wet > light.wet && heavy.puddles > light.puddles && heavy.haze > light.haze);
  assert(heavy.storm && !light.storm, 'only heavy rain storms');
  assert(!wetOf({ falling: true, precip: 'rain', intensity: 1, basis: 'climate', tempF: STORM.minTempF - 10 }).storm, 'no thunder on a cold day');
  const snow = wetOf({ falling: true, precip: 'snow', intensity: 1, basis: 'climate' });
  assert(snow.haze > heavy.haze && snow.wet === 0 && !snow.storm, 'snow thickens the haze more, wets nothing');
  assert.equal(wetOf({ falling: true, precip: 'rain', intensity: 1 }, { weatherFalling: false }).wet, 0, 'the switch off leaves it all out');
  // After the rain the streets dry: puddles last longer than the wet faces, then nothing.
  const after = (h) => wetOf({ falling: false, precip: 'none', basis: 'climate', dried: { since: h, intensity: 1 } });
  assert(after(1).wet > after(3).wet && after(3).puddles > 0);
  assert.equal(after(DRY_HOURS.puddles + 0.1).puddles, 0); assert.equal(after(DRY_HOURS.puddles + 0.1).wet, 0);
  assert.equal(wetOf({ falling: false, precip: 'none', basis: 'climate', jaunt: true, dried: { since: 1, intensity: 1 } }).wet, 0, 'a jaunt keeps the street dry');
  // Auto's climate: the wet streets come and go with the spells, and a day says so.
  let wetHours = 0;
  for (let d = 1; d <= 28; d++) for (let h = 0; h < 24; h++) if (decideWeather({ date: `1871-06-${pad(d)}`, hhmm: `${pad(h)}:00` }).wet > 0.05) wetHours++;
  assert(wetHours > 0 && wetHours < 28 * 24 / 2, `June has some wet hours (${wetHours})`);
  // Lightning: never more than three flashes a second (WCAG 2.3.1), dimmer with reduced motion,
  // nothing frozen lit while the town is held, and its thunder after distance / 343 m/s.
  let k = 0, rises = 0, last = 0, seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const l = createLightning({ flash: (v) => { k = v; }, random });
  l.set({ storm: true, intensity: 1 });
  const flashes = [];
  for (let i = 0; i < 60 * 600; i++) {
    l.update(1 / 60);
    if (k > 0.1 && last <= 0.1) { rises++; flashes.push(i / 60); }
    last = k;
  }
  assert(rises > 20, `a storm flashes (${rises} in 10 minutes)`);
  for (let i = 3; i < flashes.length; i++) assert(flashes[i] - flashes[i - 3] > 1, 'at most three flashes in any second');
  l.strikeNow(3430);
  const t = l.take();
  assert.equal(t.length, 1); assert(Math.abs(t[0].delay_s - 3430 / SOUND_MPS) < 0.5); assert.equal(t[0].variant, 1, 'far thunder rolls');
  l.strikeNow(1000); assert.equal(l.take()[0].variant, 0, 'near thunder cracks');
  l.strikeNow(2000); l.update(0); assert.equal(k, 0, 'a held town never freezes on a flash');
  let kr = 0;
  const calm = createLightning({ flash: (v) => { kr = Math.max(kr, v); }, random: () => 0, reducedMotion: () => true });
  calm.strikeNow(900); for (let i = 0; i < 6; i++) calm.update(1 / 60);
  assert(kr > 0 && kr <= 0.35, 'reduced motion: a third as bright');
  l.set({ storm: false }); l.update(1); assert.equal(k, 0);
  // Sound: louder rain for harder rain; nearer thunder louder and brighter.
  assert(rainGain(1) > rainGain(0.2));
  assert(thunderHeard(1000).gain > thunderHeard(8000).gain && thunderHeard(1000).hz > thunderHeard(8000).hz);
  const cat = read('renderers/web/audio/catalog.json');
  for (const id of [RAIN_ID, ...THUNDER_IDS]) assert(cat.includes(`"${id}"`), `${id} is catalogued`);
  // The wet patch rides the town's own lit materials; water and rooms stay dry.
  const wet = read('renderers/web/js/rain-wet.js');
  assert.match(wet, /#include <lights_physical_fragment>/);
  assert.match(read('renderers/web/js/terrain.js'), /keepDry\(/);
  assert.match(read('renderers/web/js/interior-entry.js'), /CHI_DRY/);
});

test('manual weather survives a synchronous repaint when the planting date changes',async()=>{
  const { weatherGroup }=await import('../renderers/web/js/weather-settings.js');
  const controls=[];
  const doc={getElementById:id=>controls.find(e=>e.id===id),createElement(){
    const e=Object.assign(new EventTarget(),{dataset:{},append(){},setAttribute(){}});
    controls.push(e);
    return e;
  }};
  const settings={};
  const group=weatherGroup({doc,after:{after(){}},settings,save(){}});
  let repaint;
  group.paint({
    onChange(fn){repaint=fn;},describe(){return '';},
    get current(){
      // The first read after moving the hour updates the weather line.
      repaint();
      return {precip:'rain',intensity:.4,windMps:3,windFrom:270,cloud:'overcast'};
    }
  });
  const mode=doc.getElementById('s-weather');
  mode.value='manual';
  mode.dispatchEvent(new Event('change'));
  assert.equal(settings.weather,'manual');
  assert.equal(settings.weatherPrecip,'rain');
  assert.equal(mode.value,'manual');
});
