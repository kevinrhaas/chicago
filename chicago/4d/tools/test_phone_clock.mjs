// T-4818, T-4819: touch the real clock buttons with the ride HUD present.
// Only the town time source is stubbed. This cannot test iOS or Mirroring.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const web = new URL('../renderers/web/', import.meta.url);
const html = await readFile(new URL('index.html', web), 'utf8');
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined });
try {
  for (const width of [390, 430, 1280]) {
    const phone = width < 620;
    const page = await browser.newPage({ viewport: { width, height: 780 },
      isMobile: phone, hasTouch: phone, reducedMotion: 'reduce' });
    page.setDefaultTimeout(5000);
    await page.route('https://fixture.test/**', async route => {
      const path = new URL(route.request().url()).pathname.slice(1);
      if (!path) return route.fulfill({ contentType: 'text/html', body:
        '<!doctype html><head>' + html.match(/<meta name="viewport"[^>]*>/)[0]
        + html.match(/<script type="importmap">[\s\S]*?<\/script>/)[0]
        + ['walk', 'drawer', 'navigator', 'kit', 'time-nav'].map(name =>
          `<link rel="stylesheet" href="css/${name}.css">`).join('') + '</head><body class="has-navigator"></body>' });
      const file = new URL(path, web);
      if (!file.href.startsWith(web.href)) return route.abort();
      await route.fulfill({ path: decodeURIComponent(file.pathname) });
    });
    await page.goto('https://fixture.test/');
    await page.evaluate(async html => {
      const source = new DOMParser().parseFromString(html, 'text/html');
      const nav = source.querySelector('#navigator');
      nav.dataset.detent = 'dock';
      document.documentElement.dataset.sheet = 'dock';
      const hud = source.querySelector('#hud');
      hud.replaceChildren(source.querySelector('#hud-bottom'));
      hud.hidden = false;
      document.body.append(nav, hud);
      const { createNavigator } = await import('./js/navigator.js');
      window.deviceNav = createNavigator({ root: nav, scene: { id: '1933', target_date: '1933-07-01' } });
      const bar = document.createElement('div');
      bar.className = 'insp-bar';
      bar.innerHTML = '<span>Overview</span>';
      nav.querySelector('.nav-screen').append(bar);
      const ride = document.querySelector('#travel-banner');
      ride.hidden = false;
      ride.dataset.kind = 'ride';
      document.querySelector('#travel-dest').textContent = 'Rocket 10';
      document.querySelector('#travel-stop').textContent = 'Get off at next stop';
      const { mountTimeNav } = await import('./js/time-nav-view.js');
      let rate = 0;
      window.changes = [];
      const view = mountTimeNav(document.body, {
        mode: () => 'town', dateLine: () => 'Summer 1933',
        town: { minute: () => 900, rate: () => rate, setRate: r => { rate = r; }, names: [] },
        season: { current: () => 'summer', locked: () => false },
        onClockKey: (id, r) => window.changes.push([id, r > 0]),
      });
      view.open();
      view.fold(true);
    }, html);
    const selection = await page.evaluate(() =>
      ['#nav-head', '#nav-date', '.insp-bar span', '.nav-screen'].map(s => getComputedStyle(document.querySelector(s)).userSelect !== 'none'));
    assert.deepEqual(selection, [!phone, !phone, !phone, true], 'only the phone sheet header reserves text selection');
    if (phone) {
      const ranges = await page.evaluate(() => {
        const result = [];
        for (const target of ['#nav-home', '#travel-dest']) {
          deviceNav.open(1);
          const selection = document.getSelection();
          selection.selectAllChildren(document.querySelector(target));
          result.push(selection.isCollapsed);
          deviceNav.dock();
          result.push(selection.isCollapsed);
          selection.removeAllRanges();
        }
        return result;
      });
      assert.deepEqual(ranges, [false, true, false, false], 'docking releases only the sheet selection');
      for (const key of ['.tn-mini-play', '.tn-player .tn-play']) {
        if (key.startsWith('.tn-player')) await page.tap('.tn-unfold');
        const button = page.locator(key);
        const box = await button.boundingBox();
        if (key === '.tn-mini-play') {
          const bar = await page.locator('#travel-banner').boundingBox();
          const strip = await page.locator('#time-nav').boundingBox();
          assert.ok(bar.y + bar.height <= strip.y,
            'the ride strip and compact clock stay separate: ' + JSON.stringify({bar, strip}));
        }
        assert.ok(box.width >= 48 && box.height >= 48, key + ' has a full touch target');
        for (const running of [true, false]) {
          await button.tap();
          assert.equal(await button.getAttribute('aria-pressed'), String(running));
          assert.equal(await button.getAttribute('data-running'), String(running));
        }
      }
      assert.deepEqual(await page.evaluate(() => window.changes),
        [['compact', true], ['compact', false], ['panel', true], ['panel', false]]);
    }
    await page.close();
  }
  console.log('Phone clock play and hold, touch target and Navigator header selection passed');
} finally { await browser.close(); }
