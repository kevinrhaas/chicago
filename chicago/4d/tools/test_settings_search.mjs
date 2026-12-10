#!/usr/bin/env node
/**
 * T-4048 — the search box at the top of the Settings card (js/settings-search.js).
 *
 *   node tools/test_settings_search.mjs            the pure parts and the wiring, no browser
 *   node tools/test_settings_search.mjs --browser  also drives the real Settings markup and CSS
 *                                                  in Chromium: filter across tabs, Expert rows
 *                                                  held back with their line, jump, Escape, "/"
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fold, queryWords, matches, KEYWORDS, HIGHLIGHT } from '../renderers/web/js/settings-search.js';
import '../renderers/web/js/strings/settings.js';
import { t } from '../renderers/web/js/strings/index.js';
import es from '../renderers/web/js/strings/es/sections.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'renderers/web');

// ---- the pure parts --------------------------------------------------------------------
{
  assert.equal(fold('  Música  y   SONIDO '), 'musica y sonido', 'accents off, lower case, one space');
  assert.equal(fold('Campo de visión'), 'campo de vision');
  assert.deepEqual(queryWords(' Field  of '), ['field', 'of']);
  assert.deepEqual(queryWords('   '), []);
  assert(matches('field of view', queryWords('view field')), 'every word, in any order');
  assert(!matches('field of view', queryWords('view sound')), 'a word missing is no match');
  assert(!matches('anything', []), 'an empty query matches nothing (the card shows its tab)');
  assert(matches(fold('Música'), queryWords('musica')), 'a Spanish visitor need not type the accent');
  assert(matches(fold('Musica'), queryWords('música')), '…nor leave it out');
  // Words a visitor might type that a label does not say, each on a control the page has.
  const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
  for (const id of Object.keys(KEYWORDS)) {
    if (id === 's-language') continue; // made by js/language.js
    assert.match(html, new RegExp(`id="${id}"`), `KEYWORDS names #${id}, which is on the page`);
  }
  assert.match(KEYWORDS['s-sound-master'], /\bvolume\b/);
  assert.equal(HIGHLIGHT, 'settings-search');
}

// ---- its words, in both languages ------------------------------------------------------
{
  const keys = ['label', 'placeholder', 'one', 'count', 'none', 'expert', 'more', 'expertGo'].map((k) => `search.${k}`);
  for (const k of keys) {
    assert(t(`settings.${k}`), `settings.${k} has English words`);
    assert(es.settings[k], `settings.${k} has Spanish words`);
    const holes = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
    assert.equal(holes(es.settings[k]), holes(t(`settings.${k}`)), `settings.${k}: the same placeholders in both`);
  }
}

// ---- the wiring: the HUD makes the box once, after the tabs, and hands it out ----------
{
  const hud = fs.readFileSync(path.join(WEB, 'js/hud.js'), 'utf8');
  assert.match(hud, /import \{ wireSettingsSearch \} from '\.\/settings-search\.js'/);
  const tabsAt = hud.indexOf('settingsTabs = wireSettingsTabs(');
  const searchAt = hud.indexOf('wireSettingsSearch({');
  assert(tabsAt > 0 && searchAt > tabsAt, 'the search is wired after the tabs it filters over');
  const css = fs.readFileSync(path.join(WEB, 'css/navigator.css'), 'utf8');
  assert.match(css, /::highlight\(settings-search\)/, 'the words found are marked');
  assert.match(css, /\.set-search\.is-touch input\[type="search"\] \{[^}]*font-size: 16px/, 'a phone never zooms into the box');
  assert.match(css, /\[data-searching\] \.settings-group\.set-hit-group \{ display: block !important; \}/);
  // Nothing in index.html: the page sits at the year-door byte floor.
  const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
  assert(!/settings-search/.test(html), 'the box is made by the module, not the markup');
}

if (!process.argv.includes('--browser')) {
  console.log('settings search: pure parts, words and wiring OK (pass --browser to drive the card)');
  process.exit(0);
}

// ---- the card itself, in Chromium -------------------------------------------------------
const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
const css = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]).filter((h) => !/^https?:/.test(h));
const startAt = html.indexOf('<nav class="set-tabs" id="settings-tabs"');
const bar = html.slice(startAt, html.indexOf('</nav>', startAt) + 6);
const sAt = html.lastIndexOf('<section', html.indexOf('data-panel="settings"'));
const section = html.slice(sAt, html.indexOf('</section>', sAt) + 10);
const page = `<!doctype html><html lang="en" data-theme="dark"><head><meta charset="utf-8">
${css.map((h) => `<link rel="stylesheet" href="/${h.replace(/^\.\//, '')}">`).join('\n')}</head>
<body><div class="navigator"><div class="hud-panel" id="panel">${bar}<div class="panel-scroll" id="panel-scroll" style="height:700px">
${section}<section class="panel-body" data-panel="whatsnew" hidden></section></div></div></div>
<script type="module">
  import { wireSettingsTabs } from '/js/settings-app.js';
  import { wireSettingsSearch } from '/js/settings-search.js';
  if (location.search.includes('expert')) document.documentElement.setAttribute('data-researcher-mode', '');
  let now = 'settings';
  const tabs = wireSettingsTabs({ section: () => now, selectSection: (s) => { now = s; } });
  document.querySelector('[data-panel="settings"]').hidden = false;
  window.search = wireSettingsSearch({ tabs });
  window.tabs = tabs;
  window.ready = true;
</script></body></html>`;

const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/test.html') { res.writeHead(200, { 'content-type': 'text/html' }); res.end(page); return; }
  const file = path.join(WEB, url);
  if (!file.startsWith(WEB) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const port = server.address().port;
let ns;
try { ns = await import('playwright'); } catch { ns = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.js')); }
const { chromium } = ns.chromium ? ns : ns.default;
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined });
const errors = [];
try {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 780 }]) {
    for (const expert of [false, true]) {
      const ctx = await browser.newContext({ viewport, hasTouch: viewport.width < 500 });
      const p = await ctx.newPage();
      p.on('pageerror', (e) => errors.push(`${viewport.width} ${expert}: ${e}`));
      await p.goto(`http://127.0.0.1:${port}/test.html${expert ? '?expert' : ''}`);
      await p.waitForFunction(() => window.ready);
      const read = () => p.evaluate(() => ({
        status: document.getElementById('settings-search-status').textContent,
        expertLine: document.getElementById('settings-search-expert').hidden ? '' : document.querySelector('.set-search-expert-text').textContent,
        shown: [...document.querySelectorAll('.set-hit:not(.set-miss)')].filter((e) => e.getClientRects().length).map((e) => e.querySelector('input[id], select[id]')?.id ?? e.querySelector('[id]')?.id ?? e.id),
        groups: [...document.querySelectorAll('.settings-group')].filter((g) => g.getClientRects().length).map((g) => g.dataset.setPane),
      }));
      const box = p.locator('#settings-search');
      assert(await box.isVisible(), 'the box leads the card');

      // A word on another tab: Sound's rows show while Display is the tab in force.
      await box.fill('narration');
      let r = await read();
      assert.deepEqual(r.groups, ['sound'], `narration finds Sound's group (${JSON.stringify(r)})`);
      assert(r.shown.includes('s-sound-narration'));
      assert.equal(r.status, '1 setting found.');

      // T-4118: the Narrator row is hidden for now, and the search does not bring it back.
      await box.fill('narrator');
      r = await read();
      assert(!r.shown.includes('s-narrator') && !r.expertLine, `the hidden Narrator row is not found (${JSON.stringify(r)})`);
      assert.match(r.status, /^No setting matches/);

      // A group's heading or tab name lists the whole group.
      await box.fill('sound');
      r = await read();
      assert(r.groups.every((g) => g === 'sound') && r.shown.length >= 6, `sound lists every level (${r.shown})`);

      // A word a label does not say.
      await box.fill('volume');
      r = await read();
      assert(r.shown.includes('s-sound-master'), 'volume finds Master');

      // Expert's rows: off Expert they stay hidden and are named on one line; on, they show.
      await box.fill('units');
      r = await read();
      if (expert) {
        assert(r.shown.includes('s-units') && !r.expertLine, `Expert mode shows Units (${JSON.stringify(r)})`);
      } else {
        assert(!r.shown.includes('s-units'), 'off Expert, Units stays hidden');
        assert.match(r.expertLine, /^In Expert mode: Measurement units\.$/, `…and is named (${r.expertLine})`);
        assert.match(r.status, /^No setting matches/);
      }
      await box.fill('compass');
      r = await read();
      assert.equal(r.shown.includes('s-compass'), expert, 'a row on an Expert tab follows the mode');

      // Nothing at all.
      await box.fill('zzqx');
      r = await read();
      assert.deepEqual(r.groups, []);
      assert.equal(r.status, 'No setting matches “zzqx”.');

      // Escape clears first, and the tab comes back.
      await box.press('Escape');
      assert.equal(await box.inputValue(), '');
      r = await read();
      assert.deepEqual([...new Set(r.groups)], ['display'], 'cleared, the card shows its tab again');

      // Enter goes to the first match in its own tab, and focus lands on its control.
      await box.fill('narration');
      await box.press('Enter');
      const after = await p.evaluate(() => ({ pane: window.tabs.pane, active: document.activeElement?.id, value: document.getElementById('settings-search').value,
        flash: !!document.querySelector('.set-flash') }));
      assert.deepEqual(after, { pane: 'sound', active: 's-sound-narration', value: '', flash: true }, `Enter jumps (${JSON.stringify(after)})`);

      // The down arrow walks from the box into the matches.
      await box.fill('text size');
      await box.press('ArrowDown');
      assert.equal(await p.evaluate(() => document.activeElement?.id), 's-text-size');

      // "/" puts focus in the box.
      await p.evaluate(() => document.activeElement?.blur());
      await p.keyboard.press('/');
      assert.equal(await p.evaluate(() => document.activeElement?.id), 'settings-search', '/ finds the box');

      // A tab picked while searching ends the search on that tab.
      await box.fill('sound');
      await p.click('#set-tab-graphics');
      r = await read();
      assert.equal(await box.inputValue(), '');
      assert.deepEqual([...new Set(r.groups)], ['graphics']);
      await ctx.close();
    }
  }
  // Spanish in force: the page's own Spanish is searched, accents optional, and the English too.
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('chicago.lang', 'es'); } catch { /* none */ } });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(`es: ${e}`));
    await p.goto(`http://127.0.0.1:${port}/test.html`);
    await p.waitForFunction(() => window.ready);
    await p.waitForFunction(() => /Brillo/.test(document.querySelector('[data-panel="settings"]').textContent));
    const box = p.locator('#settings-search');
    assert.equal(await box.getAttribute('placeholder'), 'Buscar ajustes');
    const ids = () => p.evaluate(() => [...document.querySelectorAll('.set-hit:not(.set-miss)')].filter((e) => e.getClientRects().length)
      .map((e) => e.querySelector('input[id], select[id]')?.id ?? e.id));
    for (const [q, id] of [['brillo', 's-brightness'], ['musica', 's-sound-music'], ['Música', 's-sound-music'], ['brightness', 's-brightness'], ['music', 's-sound-music']]) {
      await box.fill(q);
      assert((await ids()).includes(id), `Spanish page: "${q}" finds #${id} (${await ids()})`);
    }
    await box.fill('zzqx');
    assert.equal(await p.locator('#settings-search-status').textContent(), 'Ningún ajuste coincide con «zzqx».');
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}
assert.deepEqual(errors, [], 'no page errors');
console.log('settings search: pure parts, words, wiring and the card in Chromium (desktop and phone, simple and Expert) OK');
