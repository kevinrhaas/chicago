#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Real MP3 playback through the street voice queue. No live host or sound output required.
// NODE_PATH=/path/to/node_modules node tools/test_encounter_voice_browser.mjs [voice pack directory] [previous index.json]
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let pw;
try { pw = await import('playwright'); }
catch { pw = await import(path.join(process.env.NODE_PATH, 'playwright/index.mjs')); }
const web = fileURLToPath(new URL('../renderers/web/', import.meta.url));
const pack = process.argv[2] ?? path.join(web, 'encounter-voices');
const manifest = JSON.parse(await fs.readFile(path.join(pack, 'index.json'), 'utf8'));
// An incremental run verifies only additions and replacements. Removed clips
// are a regression. A normal run always exercises the complete pack.
const previous = process.argv[3] ? JSON.parse(await fs.readFile(process.argv[3], 'utf8')).clips : [];
const remaining = new Map(manifest.clips.map(c => [c.file, c]));
for (const old of previous) {
  const clip = remaining.get(old.file);
  assert.ok(clip, 'removed clip ' + old.file);
  if (JSON.stringify(clip) === JSON.stringify(old)) remaining.delete(old.file);
}
if (!remaining.size) { console.log('No new voice takes'); process.exit(0); }
const browser = await pw.chromium.launch({ headless: true, executablePath: process.env.PW_EXECUTABLE });
try {
  for (const width of [1280, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 800 }, hasTouch: width === 390, isMobile: width === 390 });
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'https://voices.test') return route.abort();
      if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<button>Listen</button>' });
      const match = url.pathname.match(/^\/(js|pack)\/([\w-]+\.(js|json|mp3))$/);
      if (!match) return route.fulfill({ status: 404 });
      const file = path.join(match[1] === 'js' ? path.join(web, 'js') : pack, match[2]);
      return route.fulfill({ path: file, contentType: { js: 'text/javascript', json: 'application/json', mp3: 'audio/mpeg' }[match[3]] });
    });
    await page.goto('https://voices.test/');
    await page.evaluate(async wanted => {
      const { createStreetTalk } = await import('/js/street-talk.js');
      const voicePack = new URL('/pack/index.json', location.href);
      const { clips } = await (await fetch(voicePack)).json();
      document.querySelector('button').onclick = () => {
        const ctx = new AudioContext();
        void ctx.resume();
        const muted = ctx.createGain();
        muted.gain.value = 0;
        muted.connect(ctx.destination);
        const rows = [];
        async function playProfile({ profile, batch }) {
          const probe = ctx.createAnalyser(), samples = new Float32Array(probe.fftSize);
          probe.connect(muted);
          const sex = ['f1', 'f2', 'c1'].includes(profile) ? 'f' : 'm';
          const age = profile[0] === 'c' ? 8 : profile[1] === '2' ? 57 : 23;
          let speaking, poses, levels, seals;
          const actor = { e: 1, n: 0, person: { age, sex }, actions: { setTalk(v) { speaking = v; },
            mouth: { say(l) { if (l > 0) levels++; }, articulate(pose) { if (pose[0] > 0) poses++; if (pose[1] > .7) seals++; }, hush() {} } } };
          const talk = createStreetTalk({ scene: '1933', library: false, voicePack, interactive: true,
            visitor: () => ({ e: 0, n: 0 }), speech: () => ({ ctx, bus: probe, audible: true }) });
          const timer = setInterval(() => talk.update(.016), 16);
          try {
            for (const clip of batch) {
              let peak = 0, timed = 0, source = null;
              poses = levels = seals = 0;
              rows.push(await new Promise((resolve, reject) => {
                const timeout = setTimeout(() => reject(Error('timeout ' + clip.file)), 5000 + clip.seconds * 1200);
                talk.speak(profile, [clip.text], { actor, delivery: clip.delivery, emotion: clip.emotion, child: profile[0] === 'c',
                  onStart: event => { source = event.source; },
                  onProgress({ lips }) {
                    if (lips) timed++;
                    probe.getFloatTimeDomainData(samples);
                    for (const x of samples) peak = Math.max(peak, Math.abs(x));
                  },
                  onEnd({ reason }) {
                    clearTimeout(timeout);
                    resolve({ file: clip.file, reason, peak, timed, poses, levels, seals, speaking, source });
                  },
                }).then(ok => { if (!ok) reject(Error('rejected ' + clip.file)); }, reject);
              }));
            }
          } finally { clearInterval(timer); talk.dispose(); }
        }
        // Each test speaker has its own media element and signal meter.
        // Split long queues by duration, leaving playback at the game rate.
        const slices = [];
        for (const profile of new Set(clips.map(c => c.profile))) {
          const jobs = clips.filter(c => c.profile === profile && wanted.includes(c.file));
          if (!jobs.length) continue;
          const count = Math.min(4, Math.ceil(jobs.reduce((sum, c) => sum + c.seconds, 0) / 50));
          const queue = Array.from({ length: count }, () => ({ profile, batch: [], seconds: 0 }));
          for (const clip of jobs.sort((a, b) => b.seconds - a.seconds)) {
            const shortest = queue.reduce((a, b) => a.seconds <= b.seconds ? a : b);
            shortest.batch.push(clip);
            shortest.seconds += clip.seconds;
          }
          slices.push(...queue);
        }
        window.played = Promise.all(slices.map(playProfile)).then(() => rows).finally(() => ctx.close());
      };
    }, [...remaining.keys()]);
    await page.click('button');
    const results = await page.evaluate(() => window.played);
    assert.deepEqual(errors, []);
    assert.deepEqual(results.map(r => r.file).sort(), [...remaining.keys()].sort());
    for (const r of results) {
      const clip = remaining.get(r.file);
      assert.ok(r.reason === 'ended' && r.peak > .001 && !r.speaking && r.source === 'pack', JSON.stringify(r));
      // A sustained /m/ needs a complete lip closure and no jaw opening.
      if (clip.text === 'Mm.' && clip.alignment) {
        assert.ok(r.timed && r.seals && !r.poses, JSON.stringify(r));
      } else {
        assert.ok(r.levels && (!clip.alignment || (r.timed && r.poses)), JSON.stringify(r));
      }
    }
    console.log('PASS', width, results.length, 'spoken lines with mouth movement, minimum output peak', Math.min(...results.map(r => r.peak)));
    await page.close();
  }
} finally { await browser.close(); }
