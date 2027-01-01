#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Manual integration on a Mac with say, ffmpeg and Playwright. --download
// explicitly fetches the two local models in an isolated browser profile.
// Synthetic MediaStreams are the only input. Never open a real microphone.
// Add --keep to use one consented exchange, including an automatic
// follow-up after the generated answer and a spoken stop.
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const host = 'http://127.0.0.1:' + Number(process.env.ENCOUNTER_PORT ?? 4836);
const download = process.argv.includes('--download');
const explainClue = process.argv.includes('--clue');
const handsFree = explainClue || process.argv.includes('--keep');
if (handsFree && !download) throw Error('Use --keep with --download in a fresh test profile');
const profile = await mkdtemp(join(tmpdir(), 'chicago-speak-'));
const errors = [], remote = [], leaks = [];
let allow = false, ctx;
try {
  ctx = await chromium.launchPersistentContext(profile, { headless: true, executablePath: process.env.PW_EXECUTABLE,
    serviceWorkers: 'block', args: ['--mute-audio', '--use-fake-device-for-media-stream',
      ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : [])] });
  await ctx.route(/^https?:/, route => {
    const request = route.request(), url = new URL(request.url());
    if (request.method() !== 'GET' || request.postData() || url.pathname.includes('encounter-speech')) {
      leaks.push(url.pathname);
      return route.abort();
    }
    if (url.origin === host) return route.continue();
    if (/^(?:cdn\.jsdelivr\.net|huggingface\.co|[\w.-]+\.hf\.co)$/.test(url.hostname)) {
      remote.push(url.hostname);
      if (allow) return route.continue();
    }
    return route.abort();
  });
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1280, height: 800 });
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(70000);
  await page.addInitScript(() => {
    localStorage.setItem('chicago4d.settings', JSON.stringify({ detail: 'full', quality: 1,
      soundMaster: 0, soundMusic: 0, soundEffects: 0, soundAmbience: 0, soundNarration: .9 }));
    localStorage.setItem('chicago4d.entered', '1');
    for (const key of ['SpeechRecognition', 'webkitSpeechRecognition', 'LanguageModel']) {
      Object.defineProperty(window, key, { value: undefined });
    }
    window.tracks = [];
    window.readings = [];
    const speak = speechSynthesis.speak.bind(speechSynthesis);
    speechSynthesis.speak = utterance => {
      utterance.addEventListener('end', () => readings.push({ local: utterance.voice?.localService, text: utterance.text }));
      speak(utterance);
    };
    window.access = 'denied';
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: async constraints => {
      if (access !== 'allow' || constraints.video !== false) throw new DOMException('Test refusal', 'NotAllowedError');
      const ctx = new AudioContext(), dest = ctx.createMediaStreamDestination();
      if (tracks.some(t => t.readyState === 'live') || speechSynthesis.speaking)
        throw Error('Another track or speech is still active');
      const source = ctx.createBufferSource(), values = Float32Array.from(window.clips.shift());
      const buffer = ctx.createBuffer(1, values.length, 24000);
      buffer.copyToChannel(values, 0);
      source.buffer = buffer;
      source.connect(dest);
      await ctx.resume();
      source.start(ctx.currentTime + .55);
      source.onended = () => setTimeout(() => void ctx.close(), 2600);
      tracks.push(...dest.stream.getTracks());
      return dest.stream;
    } });
  });
  await page.goto(host + '/walk/?year=1835&seed=1279&anchor=sauganash&meet=fullerton_alexander', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready && __chicago4d.welcome?.state === 'welcome', null, { timeout: 160000 });
  await page.evaluate(() => { __chicago4d.welcome.enter('spawn'); document.getElementById('control-help-gotit')?.click(); });
  const panel = page.locator('dialog.encounter[open]');
  await panel.waitFor({ timeout: 120000 });
  const key = panel.locator('.ec-mic'), get = panel.locator('.ec-get-mic'), audio = panel.locator('.ec-audio');
  const snap = async name => {
    if (process.env.MIC_SHOTS) await page.screenshot({ path: join(process.env.MIC_SHOTS, name + '.png') });
  };
  const waitVoice = () => page.waitForFunction(() => document.querySelector('.ec-audio')?.textContent === 'Hear again');
  if ((await audio.innerText()).includes('Enable')) { await audio.click(); await waitVoice(); }
  await key.click();
  await get.waitFor();
  await snap('setup');
  assert.match(await get.innerText(), /67 MB/);
  assert.equal(remote.length, 0);
  await panel.locator('.ec-mic-tools').getByText('Cancel').click();
  assert.equal(await page.evaluate(() => tracks.length), 0);
  if (download) {
    await key.click();
    allow = true;
    await get.click();
    await panel.locator('.ec-heard').filter({ hasText: 'Ready' }).waitFor({ timeout: 240000 });
    allow = false;
    await key.click();
    await panel.locator('.ec-heard').filter({ hasText: 'access is off' }).waitFor();
    await page.evaluate(() => { window.access = 'allow'; });
    await panel.locator('.ec-chat').click();
    allow = true;
    await panel.locator('.ec-get').click();
    await page.waitForFunction(() => document.querySelector('.ec-chat')?.getAttribute('aria-pressed') === 'true', null, { timeout: 360000 });
    allow = false;
    const loaded = remote.length;
    await ctx.setOffline(true);
    const fixture = text => {
      const f = join(profile, 'speech.aiff');
      execFileSync('say', ['-v', 'Samantha', '-r', '158', '-o', f, text]);
      const bytes = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', f, '-ac', '1', '-ar', '24000', '-f', 'f32le', 'pipe:1']);
      return Array.from(new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4));
    };
    const script = ['Tell me your story.', 'Can you help me?', 'May I have the folded paper?',
      'What makes a good friend?', 'Stop listening.'];
    if (explainClue) script.splice(3, 2, 'Why does that matter?', 'What makes a good friend?');
    await page.evaluate(samples => { window.clips = samples; }, script.map(fixture));
    if (handsFree) {
      await panel.locator('.ec-more').click();
      await panel.locator('.ec-keep').click();
      await snap('consent');
      await panel.locator('.ec-start-talk').click();
    }
    const speak = async intent => {
      const before = await page.locator('.ec-past').count();
      if (!handsFree) await key.click();
      await panel.locator('.ec-mic[aria-pressed="true"]').waitFor();
      if (!before) await snap('listening');
      await page.waitForFunction(n => document.querySelectorAll('.ec-past').length > n, before);
      const actual = await panel.getAttribute('data-intent');
      const heard = await panel.locator('.ec-you:not(.ec-past *)').innerText();
      console.log('Heard', heard, '→', actual);
      assert.equal(actual, intent, heard);
      assert(await page.evaluate(() => tracks.length > 0 && tracks.every(t => t.readyState === 'ended')));
      await waitVoice();
      await snap(intent);
    };
    await speak('story');
    await speak('help');
    await speak('collect');
    if (explainClue) {
      await speak('interest');
      const explanation = await panel.locator('.ec-words').innerText();
      assert.match(explanation, /One blot.*pale one/);
      assert.doesNotMatch(explanation, /still wet/);
      console.log('Giver', explanation);
    }
    const journal = () => page.evaluate(() => localStorage.getItem('chicago4d.encounters.v1.1835'));
    const saved = await journal();
    assert(JSON.parse(saved).people.some(p => p.item?.label === 'Folded paper'));
    await page.setViewportSize({ width: 390, height: 780 });
    await speak('improv');
    const line = await panel.locator('.ec-words').innerText();
    const readings = await page.evaluate(() => window.readings);
    assert(readings.some(r => r.local && line.includes(r.text.trim())), 'local reader completed a generated reply');
    assert.equal(await journal(), saved);
    if (explainClue) {
      assert.equal(await page.locator('.ec-past').count(), 5);
      assert.equal(await page.evaluate(() => tracks.length), 5);
      await panel.locator('.ec-listener').waitFor({ state: 'hidden' });
      console.log('PASS specific clue follow-up, open question and automatic stop');
    } else if (handsFree) {
      await panel.locator('.ec-mic[aria-pressed="true"]').waitFor();
      await snap('last-question');
      await panel.locator('.ec-listener').waitFor({ state: 'hidden' });
      assert.equal(await page.locator('.ec-past').count(), 4);
      assert.equal(await page.evaluate(() => tracks.length), 5);
      console.log('PASS five local microphone sessions and a spoken stop');
    }
    await page.evaluate(samples => { window.clips = [samples]; }, fixture(script[0]));
    await key.click();
    await panel.locator('.ec-mic[aria-pressed="true"]').waitFor();
    await panel.locator('.ec-close').click();
    await page.waitForTimeout(500);
    assert(await page.evaluate(() => tracks.every(t => t.readyState === 'ended') && !speechSynthesis.speaking));
    assert.equal(remote.length, loaded);
    assert.equal(await journal(), saved);
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(leaks, []);
  console.log('PASS', download ? 'offline microphone, mission, local generation, speech and cleanup' : 'no download or capture before consent');
} finally {
  await ctx?.close();
  await rm(profile, { recursive: true, force: true });
}
