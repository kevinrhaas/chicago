// SPDX-License-Identifier: GPL-3.0-or-later
// T-4540. With the published mirror available, run node tools/test_launch_character.mjs.
// SMOKE_ROOT points at the 4d mirror and PW_EXECUTABLE selects Chromium.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(process.env.SMOKE_ROOT || path.join(import.meta.dirname, '../../../site/4d'));
const shots = process.env.SHOTS;
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.wasm': 'application/wasm', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png',
  '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const rel = decodeURIComponent(url.pathname).replace(/^\/4d\/(?:dev\/)?/, '');
  const file = path.resolve(root, rel || 'index.html');
  if (!file.startsWith(root + path.sep) || !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--enable-unsafe-swiftshader'] });
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port + '/4d/';
try {
  for (const mobile of [false, true]) {
    const name = mobile ? 'phone' : 'desktop';
    const page = await browser.newPage({ viewport: mobile ? { width: 390, height: 780 } : { width: 1280, height: 800 },
      hasTouch: mobile, isMobile: mobile, reducedMotion: 'reduce', serviceWorkers: 'block' });
    const press = selector => mobile ? page.tap(selector) : page.click(selector);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('chicago4d.person')));
    await page.goto(base);
    await press('#settings-open');
    assert.equal(await page.isVisible('#set-character'), false, 'production path stays unchanged');
    await page.goto(base + 'dev/#1904');
    await press('#settings-open');
    assert.equal(await page.inputValue('#character-year'), '1904');
    assert.equal(await page.evaluate(() => performance.getEntriesByType('resource').some(e => /launch-person|visitor_person|three\.module/.test(e.name))), false);
    if (shots) await page.screenshot({ path: path.join(shots, name + '-settings.jpg') });
    await press('#character-edit');
    await page.waitForSelector('.pc-view[data-drawn]', { timeout: 120000 });
    assert.equal(await page.textContent('.pc-year'), '1904');
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('.pc-shell,.pc-panel')].every(el => el.scrollWidth <= innerWidth)), true);
    if (shots) await page.screenshot({ path: path.join(shots, name + '-creator.jpg') });
    await press('[aria-label="Body style"] [title="Style 2"]');
    if (!mobile) assert.equal(await page.evaluate(() => document.activeElement.title), 'Style 2');
    assert.equal(await saved(), null);
    await page.keyboard.press('Escape');
    await page.waitForSelector('#character-edit:enabled');
    assert.equal(await saved(), null);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'character-edit');
    await press('#character-edit');
    await press('[aria-label="Body style"] [title="Style 2"]');
    await press('#pc-tab-clothes');
    await press('[aria-label="Dress in 1904"] .pc-card[aria-checked="false"]');
    await press('.pc-done');
    const choice = await saved();
    assert.equal(choice.sex, 'female');
    await page.reload();
    await press('#settings-open');
    await page.selectOption('#character-year', '1904');
    await press('#character-edit');
    await press('#pc-tab-clothes');
    const chosen = await page.locator('.pc-card[aria-checked="true"]').getAttribute('title');
    const outfit = await page.evaluate(async () => {
      const { loadVisitorPerson } = await import('./walk/js/visitor-person.js');
      const person = await loadVisitorPerson({ dataBase: new URL('data/', location.href), storage: localStorage });
      return person.year('1904').outfit;
    });
    assert.equal(chosen, outfit.label);
    assert.equal(choice.years['1904'].female.outfit, outfit.id);
    await press('.pc-close');
    await page.selectOption('#character-year', '1835');
    await page.route('**/data/humans/visitor_person.json', route => route.fulfill({ status: 503, body: '' }), { times: 1 });
    await press('#character-edit');
    await page.waitForFunction(() => document.querySelector('#character-note').textContent.includes('Try again'));
    assert.deepEqual(await saved(), choice);
    assert.equal(await page.isEnabled('#character-edit'), true);
    await press('#character-edit');
    await page.waitForSelector('.pc-year');
    assert.equal(await page.textContent('.pc-year'), '1835');
    await press('.pc-close');
    assert.equal(await page.evaluate(() => document.body.dataset.selected), '');
    await press('#settings .sheet-close');
    assert.equal(await page.isVisible('#settings'), false);
    assert.deepEqual(errors, []);
    await page.close();
    console.log(name, 'launch character preview, discard, save, reload and unavailable catalog passed');
  }
  // The same page and menu backend, with a synthetic standard pad and no WebGL.
  const pad = await browser.newPage({ viewport: { width: 390, height: 780 } });
  const errors = [];
  pad.on('pageerror', error => errors.push(error.message));
  await pad.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : get.call(this, type, ...args);
    };
    const gamepad = { index: 0, connected: true, id: 'Test gamepad', mapping: 'standard',
      buttons: Array(17).fill(0), axes: [0, 0, 0, 0] };
    navigator.getGamepads = () => [gamepad];
    window.press = async key => {
      gamepad.buttons[key] = 1;
      await new Promise(requestAnimationFrame);
      gamepad.buttons[key] = 0;
      await new Promise(requestAnimationFrame);
    };
  });
  await pad.goto(base + 'dev/');
  await pad.click('#settings-open');
  const years = await pad.locator('#character-year option').evaluateAll(opts => opts.map(o => o.value));
  assert.deepEqual(years, ['1812', '1835', '1871', '1893', '1904', '1933']);
  for (const year of years) {
    await pad.selectOption('#character-year', year);
    await pad.focus('#character-edit');
    await pad.evaluate(() => window.press(0)); // A
    await pad.waitForSelector('dialog.person-creator[open] .no-picture');
    assert.equal(await pad.textContent('.pc-year'), year);
    await pad.evaluate(() => window.press(4)); // LB from Body wraps to Clothes
    await pad.waitForSelector(`[aria-label="Dress in ${year}"] .pc-card`);
    assert.equal(await pad.evaluate(() => document.activeElement.id), 'pc-tab-clothes');
    await pad.evaluate(() => window.press(1)); // B
    await pad.waitForSelector('#settings[open] #character-edit:enabled');
    assert.equal(await pad.evaluate(() => localStorage.getItem('chicago4d.person')), null);
  }
  // Restore a signed-in profile and observe its save without contacting a real account.
  await pad.route('**/walk/js/sign-in.js', route => route.fulfill({ contentType: 'text/javascript', body: `
    export const gateMode = () => 'on', recordSignedInVisitor = () => {};
    export const signedInUser = async () => ({ account: { uid: 'visitor-test', idToken: async () => 'test-only' } });` }));
  await pad.route('**/walk/portal/launch-access.js', route => route.fulfill({ contentType: 'text/javascript', body: 'export {};' }));
  const writes = [];
  await pad.route('https://firestore.googleapis.com/**', route => {
    const request = route.request();
    if (request.method() === 'POST') writes.push(request.postDataJSON().writes[0].update);
    return route.fulfill({ json: { fields: { person: { stringValue: JSON.stringify({ sex: 'female', saved: '2026-01-01' }) } } } });
  });
  await pad.reload();
  await pad.click('#settings-open');
  await pad.click('#character-edit');
  await pad.waitForSelector('[aria-label="Body style"] [title="Style 2"][aria-checked="true"]');
  await pad.click('[aria-label="Body style"] [title="Style 1"]');
  assert.equal(writes.length, 0);
  const pushed = pad.waitForResponse(response => response.url().endsWith(':commit'));
  await pad.click('.pc-done');
  await pushed;
  assert.equal(writes.length, 1);
  assert(writes[0].name.endsWith('/people/visitor-test'));
  assert.equal(JSON.parse(writes[0].fields.person.stringValue).sex, 'male');
  assert.deepEqual(errors, []);
  await pad.close();
  console.log('all playable wardrobes, controller open, tab, Back without WebGL and signed-in profile with simulated storage passed');
} finally {
  await browser.close();
  server.close();
}
