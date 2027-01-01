#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Manual browser integration, outside the offline gate. Run against the published
// walk. Only --download authorizes fetching Qwen into the isolated test profile.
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
  const questions = ['What makes a good friend?', 'Why does that matter to you?', 'What do you see by the river?'];
  let consent = false;
  await ctx.route('**/*', route => {
    const r = route.request(), url = new URL(r.url());
    if (questions.some(q => (r.url() + (r.postData() || '')).includes(q) || r.url().includes(encodeURIComponent(q)))
      || url.pathname.includes('encounter-speech')) leaks.push(url.pathname);
    if (url.pathname.includes('wllama') || /huggingface\.co$|\.hf\.co$/.test(url.hostname)) {
      requests.push(url.hostname);
      if (!consent) return route.abort();
    } else if (url.origin !== new URL(host).origin && /^https?:$/.test(url.protocol)) return route.abort();
    return route.continue();
  });
  for (const width of [1280, 390]) {
    const page = await ctx.newPage();
    await page.setViewportSize({ width, height: width === 390 ? 780 : 800 });
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(45000);
    await page.addInitScript(() => {
      // Deterministic engine selection. Real WASM inference and installed speech.
      Object.defineProperty(window, 'LanguageModel', { value: undefined });
      // The two isolated test visits share Cache Storage, never a saved
      // walker or a previous errand that can change the meeting on entry.
      localStorage.clear();
      localStorage.setItem('chicago4d.settings', JSON.stringify({ detail: 'full', quality: 1,
        soundMaster: 0, soundEffects: 0, soundMusic: 0, soundAmbience: 0, soundNarration: .9 }));
      localStorage.setItem('chicago4d.entered', '1');
      window.calls = [];
      if (window.speechSynthesis) {
        const say = speechSynthesis.speak.bind(speechSynthesis);
        speechSynthesis.speak = u => {
          const event = { local: u.voice?.localService, text: u.text };
          calls.push(event);
          u.addEventListener('start', () => event.started = true);
          u.addEventListener('end', () => event.ended = true);
          say(u);
        };
      }
    });
    const count = requests.length;
    await page.goto(host + '/walk/?year=1835&seed=1279&anchor=sauganash&meet=fullerton_alexander', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__chicago4d?.ready && __chicago4d.welcome?.state === 'welcome', null, { timeout: 150000 });
    await page.evaluate(() => { __chicago4d.welcome.enter('spawn'); document.getElementById('control-help-gotit')?.click(); });
    const panel = page.locator('dialog.encounter[open]');
    await panel.waitFor({ timeout: 120000 });
    const toggle = panel.locator('.ec-chat'), get = panel.locator('.ec-get');
    const saved = () => page.evaluate(() => localStorage.getItem('chicago4d.encounters.v1.1835'));
    const audio = panel.locator('.ec-audio');
    if ((await audio.innerText()).includes('Enable')) {
      await audio.click();
      await page.waitForFunction(() => document.querySelector('.ec-audio')?.textContent === 'Hear again');
    }
    await toggle.click();
    if (!download || width === 1280) {
      await get.waitFor();
      assert.match(await get.innerText(), /502 MB/);
      assert.equal(requests.length, count);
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
    for (const q of questions) {
      await put(q);
      await page.waitForFunction(q => document.querySelector('.ec-you:not(.ec-past *)')?.textContent.includes(q), q);
      const intent = await panel.getAttribute('data-intent');
      if (intent !== 'improv') { written++; continue; }
      generated++;
      await page.waitForFunction(() => ['Hear again', 'Try voice again'].includes(document.querySelector('.ec-audio')?.innerText));
      const text = await panel.locator('.ec-words').innerText();
      assert.ok(text.trim());
      const witness = await page.evaluate(() => calls);
      assert(witness.every(u => u.local === true));
      if (await page.evaluate(() => window.speechSynthesis?.getVoices().some(v => v.localService && /^en[-_]/i.test(v.lang)))) {
        assert(witness.some(u => u.started && u.ended && text.includes(u.text.trim())), 'installed reader spoke the generated reply');
      }
      console.log(width, intent, text, 'utterances', witness.length);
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
