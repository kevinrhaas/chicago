// Real Effects graph, scene anchors and MP3s. Supply --hosted to require R2 and the receipt.
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { ROOT, hostedCatalog } from './audio_hosting.mjs';
const { chromium } = await import('playwright').catch(() => import(path.join(process.env.NODE_PATH,'playwright/index.mjs')));
const web = path.join(ROOT, 'renderers/web');
const json = p => JSON.parse(readFileSync(path.join(ROOT,p)));
const hosted = process.argv.includes('--hosted');
const catalog = hosted ? hostedCatalog().catalog : json('renderers/web/audio/catalog.json');
const cases = catalog.assets.filter(a => a.scene_placement?.mode === 'overheard').map(a => {
  const { scene, anchor } = a.scene_placement;
  return { id: a.id, year: scene, anchor: json('data/scenes/'+scene+'.json').anchors.find(p => p.id === anchor) };
});
assert.equal(cases.length,6);
const origin = 'https://dev.chicago.polecat.live';
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined });
try {
  for (const width of [1280,390]) {
    const page = await browser.newPage({ viewport: { width, height: 800 }, isMobile: width < 500, hasTouch: width < 500 });
    const requests = [], errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (r.url().endsWith('.mp3')) requests.push(r.url()); });
    await page.route(origin+'/**', async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<button>Listen</button>' });
      if (url.pathname === '/audio/catalog.json') return route.fulfill({ json: catalog });
      const file = path.resolve(web, '.'+url.pathname);
      if (!file.startsWith(web+path.sep) || !/\.(js|mp3|html)$/.test(file)) return route.abort();
      return route.fulfill({ path: file });
    });
    await page.goto(origin);
    await page.evaluate(async () => {
      const { createSound } = await import('/js/sound.js');
      let ctx;
      window.levels = { soundMaster: 0, soundEffects: 1, soundAmbience: 0, soundMusic: 0 };
      window.sound = createSound({ audio: () => ctx, scene: () => window.year, settings: () => levels,
        environment: () => window.env });
      document.querySelector('button').onclick = () => {
        ctx = new AudioContext();
        window.meter = ctx.createAnalyser();
        const make = ctx.createGain.bind(ctx);
        // Tap Master without routing the fixture to the user's speakers.
        ctx.createGain = () => {
          const master = make(); ctx.createGain = make;
          master.connect = () => AudioNode.prototype.connect.call(master, meter);
          return master;
        };
        void ctx.resume(); levels.soundMaster = 1; sound.sync();
      };
    });
    for (const [i,c] of cases.entries()) {
      await page.evaluate(({ year, anchor }) => {
        window.year = year;
        window.env = { anchors: [anchor], time: { hhmm: '11:00' }, groundAt: () => 0,
          camera: { position: { x: anchor.local_e, y: 1.6, z: -anchor.local_n }, quaternion: {x:0,y:0,z:0,w:1} } };
        levels.soundEffects = 1; sound.sync();
      }, c);
      if (!i) {
        assert.equal(requests.length, 0);
        await page.click('button');
      }
      const t = Date.now();
      await page.waitForFunction(id => {
        const d = sound.state.recorded;
        if (d.errors.length) throw Error(d.errors.join(' '));
        const samples = new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(samples);
        return d.overheard.voices[0] === id && samples.some(x => Math.abs(x) > .0001);
      }, c.id, {timeout:20000});
      const state = await page.evaluate(() => sound.state.recorded.overheard);
      assert.deepEqual(state.voices,[c.id]);
      assert(state.decodedBytes > 0 && state.decodedBytes <= 960000);
      assert.equal(requests.length, i+1);
      console.log(width,c.year,hosted?'R2':'local',Date.now()-t+'ms to signal',state.decodedBytes+' bytes');
      await page.evaluate(i => {
        if (i === 0) levels.soundEffects = 0;
        if (i === 1) env.camera.position.y += 40;
        if (i === 2) { sound.setSpeechActive(true); sound.setSpeechActive(false); }
        if (i === 3) env.speechBusy = true;
        if (i === 4) {
          Object.defineProperty(document,'hidden',{ configurable:true, value:true });
          document.dispatchEvent(new Event('visibilitychange'));
          delete document.hidden;
        }
        if (i === 5) { levels.soundMaster = 0; }
        sound.sync();
      },i);
      assert.equal(await page.evaluate(() => sound.state.recorded.overheard.decodedBytes),0);
    }
    await page.evaluate(() => sound.dispose());
    await page.goto(origin+'/audio/credits.html');
    await page.selectOption('#era','overheard'); await page.waitForSelector('article');
    assert.equal(await page.locator('article').count(),6);
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally { await browser.close(); }
