#!/usr/bin/env node
/** T-4815. Run against a published mirror with node tools/qa_logbook_1933.mjs [site/4d]. */
import assert from 'node:assert/strict';
import path from 'node:path';
import { environment } from './measure_boot_phases.mjs';

const id = 'infant_incubators_1933';
const env = await environment(process.argv[2] ? path.resolve(process.argv[2]) : undefined);
try {
  const page = await env.browser.newPage({ viewport: { width: 430, height: 874 }, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('chicago4d.settings', JSON.stringify({ detail: 'light', season: 'summer' })));
  await page.goto(env.url.replace('1835', '1933'));
  await page.waitForFunction(() => window.__chicago4d?.ready && window.__chicago4d.welcome?.state === 'welcome', null, { timeout: 240000 });

  const select = app => page.evaluate(app => window.__chicago4d.navigator.select(app, { focus: true }), app);
  const rows = async () => {
    await select('logbook');
    return page.locator('.lb-section:first-child .lb-item').evaluateAll(items => items.map(el => [el.dataset.id, el.textContent]));
  };
  async function verify(total, arrivals, inspections) {
    await page.waitForFunction(([id, n]) => window.__chicago4d.logbook.year().inspected[id]?.n >= n, [id, inspections]);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('chicago4d.logbook.v1')).years['1933']);
    assert.equal(saved.arrived[id].t, 'Infant Incubators');
    assert.equal(saved.arrived[id].n, arrivals);
    assert.equal(saved.inspected[id].n, inspections);
    const places = await rows();
    assert.equal(places.length, total);
    const matches = places.filter(([key]) => key === id);
    assert.equal(matches.length, 1);
    assert.match(matches[0][1], /Infant Incubators/);
    assert.match(matches[0][1], /went there/);
    assert.match(matches[0][1], /opened its card/);
    assert.doesNotMatch(matches[0][1], /stood there/);
  }

  // Home bypasses travel. Its successful pick must count before the card mounts.
  assert.equal(await page.evaluate(id => {
    const a = window.__chicago4d;
    return !a.logbook.store.years().length && a.welcome.enter('place', id) && a.logbook.year().arrived[id]?.n;
  }, id), 1);
  await verify(1, 1, 1);

  // Rebuild the five-place baseline in this fresh browser and start Rocket Car.
  const canceled = await page.evaluate(async id => {
    const a = window.__chicago4d;
    a.navigator.dock();
    a.logbook.store.clearYear('1933');
    for (const key of ['keith_house_1808_prairie', 'glessner_house', 'gate_23rd_1933', 'chinese_lama_temple', 'hall_of_science_1933']) {
      a.logbook.store.note('1933', key.includes('house') ? 'arrived' : 'inspected', key, a.logbookPlace(key));
    }
    await a.treks.start('rocket-car', { jump: true });
    a.travel.setMode('fly');
    const started = a.goToTarget({ kind: 'place', id }) && a.travel.state.phase !== 'idle';
    a.travel.stop('button');
    a.travel.setMode('instantly');
    return [a.treks.active, started, !!a.logbook.year().arrived[id]];
  }, id);
  assert.deepEqual(canceled, [true, true, false]);
  assert.equal((await rows()).length, 5);
  await select('goto');
  await page.locator('#welcome-picker button[data-id="' + id + '"]').evaluate(el => el.click());
  await verify(6, 1, 1);

  // Move off the stand. The saved row's Go must return to it and reuse the same entry.
  const moved = await page.evaluate(id => {
    const a = window.__chicago4d;
    const { e, n } = a.walker.enu;
    const distance = () => Math.hypot(a.walker.enu.e - e, a.walker.enu.n - n);
    a.walker.teleport({ local_e: 2040, local_n: -3808, yaw_deg: 160, pitch_deg: 0 });
    a.walker.apply();
    const away = distance();
    document.querySelector('.lb-item[data-id="' + id + '"] .lb-act').click();
    return [away, distance()];
  }, id);
  assert.ok(moved[0] > 50 && moved[1] < 0.1, JSON.stringify(moved));
  await verify(6, 2, 2);
  assert.deepEqual(errors, []);
  console.log('T-4815: Home, canceled travel, Rocket Car Go To, persistence and Logbook return passed.');
} finally {
  await env.close();
}
