#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Manual browser integration, outside the offline gate. Run against the published
// walk. Only --download authorizes fetching Qwen and Kokoro into the isolated test profile.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const host = 'http://127.0.0.1:' + Number(process.env.ENCOUNTER_PORT ?? 4836);
const download = process.argv.includes('--download');
const profile = await mkdtemp(join(tmpdir(), 'encounter-model-'));
let ctx;
try {
  ctx = await chromium.launchPersistentContext(profile, { headless: true, executablePath: process.env.PW_EXECUTABLE,
    serviceWorkers: 'block', args: ['--mute-audio', ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : [])] });
  const errors = [], requests = [], leaks = [];
  const questions = ['You got your mother.', 'What makes a good friend?', 'Why does that matter to you?', 'What do you see by the river?'];
  let consent = false;
  await ctx.route('**/*', route => {
    const r = route.request(), url = new URL(r.url());
    if (questions.some(q => (r.url() + (r.postData() || '')).includes(q) || r.url().includes(encodeURIComponent(q)))
      || url.pathname.includes('encounter-speech')) leaks.push(url.pathname);
    if (url.protocol === 'blob:') return route.continue();
    if (url.pathname.includes('wllama') || /huggingface\.co$|\.hf\.co$|^cdn\.jsdelivr\.net$/.test(url.hostname)) {
      requests.push(url.hostname);
      if (!consent) return route.abort();
    } else if (url.origin !== new URL(host).origin && /^https?:$/.test(url.protocol)) return route.abort();
    return route.continue();
  });
  for (const width of [1280, 390]) {
    const page = await ctx.newPage();
    await page.setViewportSize({ width, height: width === 390 ? 780 : 800 });
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(90000);
    const simulate = !download && width === 390;
    await page.addInitScript(simulate => {
      // Deterministic engine selection. Real WASM inference and local neural speech.
      Object.defineProperty(window, 'LanguageModel', { value: simulate ? {
        availability: async () => 'available',
        create: async () => ({ async *promptStreaming() { yield 'I trust a friend who keeps a promise.'; }, destroy() {} }),
      } : undefined });
      // The two isolated test visits share Cache Storage, never a saved
      // walker or a previous errand that can change the meeting on entry.
      const voices = localStorage.getItem('chicago4d.naturalVoices');
      localStorage.clear();
      if (voices) localStorage.setItem('chicago4d.naturalVoices', voices);
      if (simulate) localStorage.setItem('chicago4d.naturalVoices', 'yes'); // Evicted model, stale choice.
      localStorage.setItem('chicago4d.settings', JSON.stringify({ detail: 'full', quality: 1,
        timeOfDay: new URL(location.href).searchParams.get('year') === '1904' ? '14:30' : undefined,
        soundMaster: 0, soundEffects: 0, soundMusic: 0, soundAmbience: 0, soundNarration: .9 }));
      localStorage.setItem('chicago4d.entered', '1');
      window.calls = [];
      window.robot = [];
      window.voicesUsed = [];
      const send = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (message, ...args) {
        if (message?.voice && message.text) voicesUsed.push(message.voice);
        return send.call(this, message, ...args);
      };
      if (window.speechSynthesis) speechSynthesis.speak = u => robot.push(u.text);
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        if (this.src.startsWith('blob:')) {
          const src = this.src, call = { rate: this.playbackRate };
          this.addEventListener('playing', () => {
            if (this.src !== src || !(this.duration > .11)) return; // Silent tap to unlock the audio element.
            calls.push(call);
            call.started = true;
            this.addEventListener('ended', () => { if (this.src === src) call.ended = this.duration; }, { once: true, capture: true });
          }, { once: true });
        }
        return play.call(this);
      };
    }, simulate);
    const count = requests.length;
    const second = width === 390;
    const meeting = second ? '1904&anchor=kimball_house&meet=pa1904_young_lawrence_a_c1900_katie_lyden'
      : '1835&anchor=sauganash&meet=fullerton_alexander';
    await page.goto(host + '/walk/?seed=1279&year=' + meeting, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__chicago4d?.ready && __chicago4d.welcome?.state === 'welcome', null, { timeout: 150000 });
    await page.evaluate(() => { __chicago4d.welcome.enter('spawn'); document.getElementById('control-help-gotit')?.click(); });
    const panel = page.locator('dialog.encounter[open]');
    await panel.waitFor({ timeout: 120000 });
    const toggle = panel.locator('.ec-chat'), get = panel.locator('.ec-get');
    const saved = () => page.evaluate(year => localStorage.getItem('chicago4d.encounters.v1.' + year), second ? 1904 : 1835);
    const audio = panel.locator('.ec-audio');
    // A saved voice check can finish after the panel first appears.
    await page.waitForFunction(() => !document.querySelector('.ec-audio')?.textContent.includes('Preparing'));
    if ((await audio.innerText()).includes('Enable')) {
      await audio.click();
      await page.waitForFunction(() => document.querySelector('.ec-audio')?.textContent === 'Hear again');
    }
    const check = async () => page.waitForFunction(() => document.querySelector('.ec-audio')?.textContent === 'Hear again');
    if (simulate) {
      await check();
      assert.equal(await page.evaluate(() => localStorage.getItem('chicago4d.naturalVoices')), null);
      await toggle.click();
      await panel.locator('.ec-add-voice').click();
      const cancel = async () => {
        await panel.locator('.ec-get-voice').waitFor();
        await panel.locator('.ec-voice-setup').getByText('Cancel').click();
      };
      await cancel();
      await panel.locator('input').fill('What makes a good friend?');
      await panel.locator('.ec-send').click();
      await panel.getByText('Get natural voices', { exact: true }).waitFor();
      assert.equal(await panel.getAttribute('data-intent'), 'improv');
      await audio.click();
      await cancel();
      assert.equal(await audio.innerText(), 'Get natural voices');
      assert.deepEqual(await page.evaluate(() => robot), []);
      assert.equal(requests.length, 0);
      await page.close();
      continue;
    }
    if (width === 1280) {
      await panel.locator('.ec-more').click();
      await panel.locator('.ec-voices').click();
      const start = panel.locator('.ec-get-voice');
      await start.waitFor();
      assert.match(await start.innerText(), /Download · 120 MB/);
      assert.equal(requests.length, count);
      if (download) {
        consent = true;
        await start.click();
        await panel.locator('.ec-voice-setup').waitFor({ state: 'hidden', timeout: 210000 });
        await check();
        consent = false;
        assert(await page.evaluate(() => calls.some(c => c.ended > .25)));
      } else await panel.locator('.ec-voice-setup').getByText('Cancel').click();
    } else await check();
    if (download && second) {
      await panel.locator('input').fill('What do you do?');
      await panel.locator('.ec-send').click();
      await page.waitForFunction(() => document.querySelector('.ec-words')?.textContent.includes('I’m a waitress.'));
      await check();
      assert.deepEqual(await page.evaluate(() => [...new Set(voicesUsed)]), ['af_heart']);
      assert(await page.evaluate(() => calls.length >= 2 && calls.every(c => c.ended > .25)));
    }
    const beforeChat = requests.length;
    await toggle.click();
    if (!download || width === 1280) {
      await get.waitFor();
      assert.match(await get.innerText(), /502 MB/);
      assert.equal(requests.length, beforeChat);
      if (!download) {
        await panel.locator('.ec-setup').getByText('Cancel').click();
        assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
        await page.close();
        continue;
      }
      consent = true;
      await get.click();
    }
    await page.waitForFunction(w => document.querySelector('.ec-chat')?.getAttribute('aria-pressed') === 'true'
      || (w === 390 && document.querySelector('.ec-get'))
      || document.querySelector('.ec-info')?.textContent.includes('couldn’t start'),
      width, { timeout: 300000 });
    assert.equal(await toggle.getAttribute('aria-pressed'), 'true', await panel.locator('.ec-info').innerText());
    consent = false;
    if (width === 390) assert.equal(requests.length, count, 'cache should avoid a second model request');
    const before = await saved();
    const put = async q => {
      await panel.locator('input').fill(q);
      await panel.locator('.ec-send').click();
    };
    let generated = 0, written = 0;
    for (const q of second ? questions : questions.slice(1)) {
      const countBefore = await page.evaluate(() => calls.length);
      await put(q);
      await page.waitForFunction(q => document.querySelector('.ec-you:not(.ec-past *)')?.textContent.includes(q), q);
      const intent = await panel.getAttribute('data-intent');
      if (intent !== 'improv') { written++; continue; }
      generated++;
      await check();
      const text = await panel.locator('.ec-words').innerText();
      assert.ok(text.trim());
      const witness = await page.evaluate(n => calls.slice(n), countBefore);
      assert(witness.length && witness.every(c => c.started && c.ended > .25), 'completed neural speech for the new answer');
      assert.deepEqual(await page.evaluate(() => robot), []);
      assert.equal(new Set(witness.map(c => c.rate)).size, 1);
      const cast = await page.evaluate(() => [...new Set(voicesUsed)]);
      assert.equal(cast.length, 1, 'same voice through scripted and generated answers');
      console.log(width, cast[0], intent, text, 'utterances', witness.length);
      if (generated >= 2) break;
    }
    assert(generated > 0);
    if (!written) assert.equal(await saved(), before, 'generated replies cannot mutate the journal');
    await put('What would you miss most?');
    await panel.locator('.ec-close').click();
    await page.waitForTimeout(500);
    assert.equal(await page.locator('.ec-speaker').count(), 0);
    assert.equal(await page.evaluate(() => !!window.speechSynthesis?.speaking), false);
    await page.close();
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(leaks, []);
  console.log('PASS', download ? 'local model, speech, cached second visit and cancellation' : 'no download before consent');
} finally {
  await ctx?.close();
  await rm(profile, { recursive: true, force: true });
}
