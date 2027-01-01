#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Manual check against tools/serve_encounters.py and a published mirror.
// Simulate only on-device recognition. Run the real 1835 conversation,
// audio player, captures of playback progress, and journal in Chromium.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const host = 'http://127.0.0.1:' + Number(process.env.ENCOUNTER_PORT ?? 4836);

function install() {
  localStorage.setItem('chicago4d.settings', JSON.stringify({ detail: 'full', quality: 1,
    soundMaster: 0, soundMusic: 0, soundEffects: 0, soundAmbience: 0, soundNarration: .9 }));
  localStorage.setItem('chicago4d.entered', '1');
  const test = window.dialogueTest = { errors: [], starts: 0, checks: 0, stops: 0, events: [], replies: [] };
  const fail = why => { test.errors.push(why); throw Error(why); };
  if (navigator.mediaDevices) Object.defineProperty(navigator.mediaDevices, 'getUserMedia',
    { value: () => fail('Unexpected hardware access') });
  window.addEventListener('chicago4d:encounter', ({ detail }) => test.events.push(detail));
  class LocalEnglish {
    static async available({ processLocally, langs }) {
      if (processLocally !== true || langs.length !== 1 || langs[0] !== 'en-US') fail('Nonlocal recognition');
      test.checks++;
      return 'available';
    }
    get processLocally() { return this.local; }
    set processLocally(v) { this.local = v; }
    start() {
      if (!this.local || this.continuous || this.lang !== 'en-US' || test.active || test.playing) fail('Invalid mic start');
      test.starts++;
      test.active = this;
      this.onstart();
      // Retain this closure after abort to simulate a late final callback.
      const final = this.onresult;
      test.deliver = transcript => final({ results: [{ 0: { transcript }, isFinal: true }] });
    }
    abort() {
      if (test.active !== this) fail('Duplicate abort');
      test.stops++;
      test.active = null;
    }
    stop() { this.onend(); }
  }
  Object.defineProperty(window, 'SpeechRecognition', { value: LocalEnglish });
  Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined });
  Object.defineProperty(window, 'speechSynthesis', { value: undefined });
}

// Observe actual playback through the last paragraph. Checking only the
// "Hear again" label misses a reply interrupted by the next mic open.
function observe() {
  const test = window.dialogueTest, player = __chicago4d.streetTalk;
  const speak = player.speak.bind(player);
  player.speak = (id, lines, callbacks) => {
    const reply = { peak: 0, paragraphs: 0 };
    test.replies.push(reply);
    return speak(id, lines, {
      ...callbacks,
      onStart(e) {
        if (test.active) test.errors.push('Listening over the reply');
        test.playing = true;
        reply.paragraphs++;
        callbacks.onStart(e);
      },
      onProgress(e) {
        reply.peak = Math.max(reply.peak, e.level ?? 0);
        callbacks.onProgress(e);
      },
      onEnd(e) {
        reply.reason = e.reason;
        test.playing = false;
        callbacks.onEnd(e);
      },
    });
  };
}

const browser = await chromium.launch({ headless: true, executablePath: process.env.PW_EXECUTABLE,
  args: ['--mute-audio', '--use-fake-device-for-media-stream', '--disable-background-networking',
    ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : [])] });
try {
  for (const width of [1280, 390]) {
    const phone = width === 390;
    const ctx = await browser.newContext({ viewport: { width, height: phone ? 780 : 800 },
      isMobile: phone, hasTouch: phone, serviceWorkers: 'block' });
    const errors = [];
    await ctx.route('**/*', route => {
      const req = route.request(), url = new URL(req.url());
      if (req.postData() || url.pathname === '/encounter-speech') errors.push('Unexpected request ' + url.pathname);
      if (url.origin !== host || req.method() !== 'GET' || url.pathname === '/encounter-speech') return route.abort();
      return route.continue();
    });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(35000);
    await page.addInitScript(install);
    await page.goto(host + '/walk/?year=1835&seed=1279&anchor=sauganash&meet=fullerton_alexander',
      { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__chicago4d?.ready && __chicago4d.welcome?.state === 'welcome',
      null, { timeout: 150000 });
    await page.evaluate(() => {
      __chicago4d.welcome.enter('spawn');
      document.getElementById('control-help-gotit')?.click();
    });
    const dialog = page.locator('dialog.encounter[open]');
    await dialog.waitFor({ timeout: 120000 });
    await page.evaluate(observe);
    const log = () => page.evaluate(() => {
      const { errors, starts, checks, stops, events, replies } = dialogueTest;
      return { errors, starts, checks, stops, intents: events.map(e => e.intent), replies,
        saved: localStorage.getItem('chicago4d.encounters.v1.1835') };
    });
    const deliver = text => page.evaluate(text => dialogueTest.deliver(text), text);
    const listener = dialog.locator('.ec-listener'), stop = dialog.locator('.ec-stop-talk');
    const live = () => dialog.locator('.ec-mic[aria-pressed="true"]').waitFor();
    async function begin() {
      const n = (await log()).starts;
      await dialog.locator('.ec-more').click();
      await dialog.locator('.ec-keep').click();
      const start = dialog.locator('.ec-start-talk');
      await start.waitFor();
      assert.equal((await log()).starts, n, 'Opening the offer started recognition');
      await start.click();
      await live();
      assert.equal((await log()).starts, n + 1);
    }
    async function idle(n, failed = false) {
      if (failed) await listener.getByText(/Voice unavailable/).waitFor();
      else await listener.waitFor({ state: 'hidden' });
      // Cross the 500 ms delayed handoff, which must have been cancelled.
      await page.waitForTimeout(900);
      const s = await log();
      assert.deepEqual([s.starts, s.stops, s.checks], [n, n, n]);
      assert.deepEqual(s.errors, []);
    }
    const script = ['Whisper.', 'Shout!', 'Thank you.', 'Tell me your story.', 'Can you help me?'];
    await begin();
    for (let i = 0; i < script.length; i++) {
      await live();
      await deliver(script[i]);
      await page.waitForFunction(i => !!dialogueTest.replies[i]?.reason, i);
      const s = await log(), reply = s.replies[i];
      assert.equal(reply.reason, 'ended', script[i]);
      assert(reply.paragraphs > 0 && reply.peak > .0001, 'Expected real recorded audio for ' + script[i]);
    }
    await idle(5);
    const earned = await log();
    assert.deepEqual(earned.intents, ['greet', 'whisper', 'shout', 'thanks', 'story', 'help']);
    assert(JSON.parse(earned.saved).people.some(p => p.clue && !p.item));
    await begin();
    await stop.click();
    await deliver('May I have the folded paper?');
    await idle(6);
    await begin();
    await deliver('Stop listening.');
    await idle(7);
    assert.equal((await log()).saved, earned.saved, 'Stale callbacks must not grant an object');
    for (const action of ['blur', 'stop', 'error']) {
      await begin();
      const n = (await log()).starts;
      await deliver('Tell me your story.');
      await page.waitForFunction(() => dialogueTest.playing);
      if (action === 'blur') await page.evaluate(() => window.dispatchEvent(new Event('blur')));
      if (action === 'stop') await stop.click();
      if (action === 'error') await page.evaluate(() => __chicago4d.streetTalk.stop('error'));
      await page.waitForFunction(() => !dialogueTest.playing);
      assert.equal((await log()).replies.at(-1).reason, action === 'error' ? 'error' : 'ended');
      await idle(n, action === 'error');
    }
    const end = await log();
    assert.deepEqual(end.intents, [...earned.intents, 'story', 'story', 'story']);
    assert(!JSON.parse(end.saved).people.some(p => p.item));
    assert.deepEqual(errors, []);
    console.log('PASS 1835 Keep talking,', width, 'px, five voiced turns, stop, late result, blur and playback failure');
    await ctx.close();
  }
} finally { await browser.close(); }
