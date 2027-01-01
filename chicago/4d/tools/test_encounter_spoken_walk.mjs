#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Manual browser check. Serve a fresh mirror with tools/serve_encounters.py,
// then run node tools/test_encounter_spoken_walk.mjs. Only recognition is
// simulated. No real microphone, remote recognizer or remote assets.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const host = 'http://127.0.0.1:' + Number(process.env.ENCOUNTER_PORT ?? 4836);
const speaker = 'fullerton_alexander', witness = 'rc_sheldon_orrin';

// Installs a strict substitute before loading the walk. Interim words and a
// repeated final callback must neither dispatch early nor double an action.
function install() {
  const report = window.recognitionLog = { errors: [], checks: 0, starts: 0, stops: 0 };
  const fail = reason => { report.errors.push(reason); throw Error(reason); };
  if (navigator.mediaDevices) Object.defineProperty(navigator.mediaDevices, 'getUserMedia',
    { value: () => fail('Hardware access attempted') });
  class LocalEnglish {
    static async available(options) {
      if (options.processLocally !== true || options.langs?.length !== 1 || options.langs[0] !== 'en-US') {
        fail('Expected an on-device English availability check');
      }
      report.checks++;
      return 'available';
    }
    set processLocally(on) { this.local = on; }
    get processLocally() { return this.local; }
    start() {
      if (!this.local || this.lang !== 'en-US' || this.continuous !== false || !this.interimResults
        || this.maxAlternatives !== 1 || window.recognizer) fail('Invalid local recognition session');
      report.starts++;
      window.recognizer = this;
      this.onstart();
      this.onresult({ results: [{ 0: { transcript: 'Only a preview' }, isFinal: false }] });
    }
    deliver(text) {
      const final = this.onresult, ended = this.onend;
      const event = { results: [{ 0: { transcript: text }, isFinal: true }] };
      final(event);
      queueMicrotask(() => { final(event); ended(); });
    }
    abort() {
      if (window.recognizer === this) window.recognizer = null;
      report.stops++;
    }
    stop() { this.onend?.(); }
  }
  Object.defineProperty(window, 'SpeechRecognition', { value: LocalEnglish });
  Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined });
  Object.defineProperty(window, 'speechSynthesis', { value: undefined });
  localStorage.setItem('chicago4d.settings', JSON.stringify({ detail: 'full', quality: 1,
    soundMaster: 0, soundEffects: 0, soundMusic: 0, soundAmbience: 0, soundNarration: 0 }));
  localStorage.setItem('chicago4d.entered', '1');
  window.eventsSeen = [];
  window.addEventListener('chicago4d:encounter', e => eventsSeen.push(e.detail));
}

const browser = await chromium.launch({ headless: true, executablePath: process.env.PW_EXECUTABLE,
  args: ['--mute-audio', '--disable-background-networking',
    ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : [])] });
try {
  for (const width of [1280, 390]) {
    const phone = width === 390;
    const ctx = await browser.newContext({ viewport: { width, height: phone ? 780 : 800 },
      hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
    const errors = [];
    await ctx.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== host || url.pathname === '/encounter-speech') return route.abort();
      return route.continue();
    });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(30000);
    await page.addInitScript(install);
    await page.goto(host + '/walk/?year=1835&seed=1279&anchor=sauganash&meet=' + speaker,
      { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__chicago4d?.ready && __chicago4d.welcome?.state === 'welcome',
      null, { timeout: 150000 });
    await page.evaluate(() => {
      __chicago4d.welcome.enter('spawn');
      document.getElementById('control-help-gotit')?.click();
    });
    const dialog = page.locator('dialog.encounter[open]');
    await dialog.waitFor({ timeout: 120000 });
    const events = () => page.evaluate(() => eventsSeen);
    assert.equal((await events())[0].personId, speaker);
    let spoken = 0;
    async function speak(text, intent) {
      const before = (await events()).length;
      const key = dialog.locator('.ec-mic');
      await key.click();
      await page.waitForFunction(() => window.recognizer && document.querySelector('.ec-heard')?.textContent === 'Only a preview');
      assert.equal(await key.getAttribute('aria-pressed'), 'true');
      assert.equal((await events()).length, before, 'Interim transcript dispatched');
      await page.evaluate(line => recognizer.deliver(line), text);
      await page.waitForFunction(n => eventsSeen.length > n, before);
      const seen = await events();
      assert.equal(seen.length, before + 1, text);
      assert.equal(seen.at(-1).intent, intent, text);
      if (intent !== 'order') assert.equal(await key.getAttribute('aria-pressed'), 'false');
      spoken++;
    }
    async function visit(id) {
      await dialog.locator('[data-speaker="' + id + '"]').click();
      await page.waitForFunction(id => eventsSeen.at(-1).personId === id && eventsSeen.at(-1).intent === 'greet', id);
    }
    await speak('Tell me your story.', 'story');
    assert.match(await dialog.locator('.ec-words').innerText(), /1833/);
    await speak('Can you help me?', 'help');
    await speak('May I have the folded paper?', 'collect');
    assert.match(await dialog.innerText(), /Folded paper/);
    await speak('Why does that matter?', 'interest');
    assert.match(await dialog.locator('.ec-words').innerText(), /One blot/);
    await speak('Who can help me with this?', 'purpose');
    assert.equal(await dialog.locator('.ev-visit > button').getAttribute('aria-expanded'), 'true');
    assert.equal(await dialog.locator('[data-speaker="' + speaker + '"]').count(), 0);
    await visit(witness);
    await speak('What do you make of this folded paper?', 'witness');
    await speak('Can I see it again?', 'reading');
    await speak('Can I see it again?', 'repeat');
    await speak('What do I do with this now?', 'repeat');
    assert.equal(await dialog.locator('[data-speaker="' + speaker + '"]').count(), 1);
    await visit(speaker);
    await speak('I heard back from Sheldon.', 'returned');
    assert.equal(await page.evaluate(() => __chicago4d.logbook.awards()
      .filter(a => a.id === 'token:1835:fullerton_alexander').length), 1);
    await speak('Where are the Forks?', 'guide');
    assert.equal(await page.evaluate(() => __chicago4d.guide.active), true);
    await speak('Would you carry this box for me?', 'request');
    await dialog.getByText('Yes · Carry goods').waitFor();
    const working = () => page.evaluate(() => {
      const a = __chicago4d, actor = a.humans.get('fullerton_alexander');
      return a.days.people.some(p => p.actor === actor && p.override?.visitorRequested);
    });
    assert.equal(await working(), false, 'The proposal must wait for confirmation');
    await speak('Yes, start now.', 'order');
    await dialog.waitFor({ state: 'detached' });
    assert.equal(await working(), true);
    assert.equal(await page.evaluate(() => {
      const a = __chicago4d, actor = a.humans.get('fullerton_alexander');
      return a.interactions.list.find(t => t.actor === actor && t.kind === 'person')?.last?.label;
    }), 'Carry goods');
    await page.evaluate(() => __chicago4d.navigator.select('pack', { focus: true }));
    assert.match(await page.locator('.pk-list').innerText(), /Word brought back from Orrin Sheldon/);
    const seen = await events();
    assert.deepEqual(seen.map(e => e.intent), ['greet', 'story', 'help', 'collect', 'interest', 'purpose',
      'greet', 'witness', 'reading', 'repeat', 'repeat', 'greet', 'returned', 'guide', 'request', 'order']);
    assert.deepEqual(seen.flatMap(e => e.effects.map(v => v.type)), ['clue', 'collect', 'witness', 'returned', 'guide', 'order']);
    assert.deepEqual(await page.evaluate(() => recognitionLog), { errors: [], checks: spoken, starts: spoken, stops: spoken });
    assert.deepEqual(errors, []);
    console.log('PASS 1835 spoken walk,', width, 'px,', spoken, 'local mock sessions, one errand, one route and one confirmed job');
    await ctx.close();
  }
} finally { await browser.close(); }
