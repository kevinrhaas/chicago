import assert from 'node:assert/strict';

/** Exercise the existing Navigator Move control on both public rooms in one browser profile. */
export async function checkWalkSpeed(page, phone, slug) {
  const tap = (el) => (phone ? el.tap() : el.click());
  if (phone)
    await page
      .getByRole('navigation', { name: 'Place views' })
      .getByRole('button', { name: 'Scanned', exact: true })
      .tap();
  const move = page.getByRole('tab', { name: 'Move', exact: true });
  if (phone) await move.tap();
  else {
    await move.focus();
    await page.keyboard.press('Enter');
  }
  const slider = page.getByRole('slider', { name: 'Walk speed', exact: true });
  await slider.waitFor();
  const reset = page.getByRole('button', { name: 'Reset Walk speed to 1.2 m/s' });
  const first = slug === 'wine-store';
  assert.equal(await slider.inputValue(), first ? '1.2' : '2.9');
  const measure = () =>
    page.evaluate(() => {
      const { walker, terrain, record } = window.__chicago4d;
      const { east, north, cell, columns, rows } = record.walk;
      const saved = { ...walker.enu, yaw_deg: walker.bearingDeg };
      // Sample identical half-second intervals on measured clear floor, away from obstacles.
      for (let r = 1; r < rows - 1; r++)
        for (let c = 1; c < columns - 1; c++) {
          const e = east + (c + 0.5) * cell,
            n = north + (r + 0.5) * cell;
          if (![0, 0.3, 0.6, 0.9, 1.2, 1.5].every((d) => Number.isFinite(terrain.walkHeight(e, n + d))))
            continue;
          const runs = [];
          for (const forward of [1, 0.5]) {
            walker.teleport({ local_e: e, local_n: n, yaw_deg: 0 });
            const a = walker.enu;
            const input = {
              forward,
              strafe: 0,
              sprint: false,
              yawDelta: 0,
              pitchDelta: 0,
              flying: false,
              clearLook() {},
            };
            for (let frame = 0; frame < 30; frame++) walker.update(1 / 60, input);
            const b = walker.enu;
            runs.push(Math.hypot(b.e - a.e, b.n - a.n));
          }
          if (
            Math.abs(runs[0] - window.__chicago4d.hud.indoorWalkSpeed * 0.5) < 0.002 &&
            Math.abs(runs[1] - runs[0] * 0.5) < 0.002
          ) {
            window.placesClearStart = { local_e: e, local_n: n, yaw_deg: 0 };
            walker.teleport({ local_e: saved.e, local_n: saved.n, yaw_deg: saved.yaw_deg });
            return runs;
          }
        }
      throw Error('A clear measured route was not found.');
    });
  if (first) {
    const actual = await measure();
    assert.ok(Math.abs(actual[0] - 0.6) < 0.002);
    console.log('Default 0.5 s walk, full and half input:', actual);
    if (phone) {
      const position = await slider.evaluate((input) => ({
        x: input.clientWidth - 2,
        y: input.clientHeight / 2,
      }));
      await slider.tap({ position });
    } else {
      await slider.focus();
      await page.keyboard.press('End');
    }
    assert.equal(await slider.inputValue(), '3');
    await slider.focus();
    if (phone) await page.keyboard.press('ArrowLeft');
    else await page.evaluate(() => window.pressPlacesPad(14, true));
    try {
      await page.waitForFunction(() => document.querySelector('#s-speed').value === '2.9');
    } finally {
      if (!phone) await page.evaluate(() => window.pressPlacesPad(14, false));
    }
    const alternate = await measure();
    assert.ok(Math.abs(alternate[0] - 1.45) < 0.002);
    console.log('Alternate 0.5 s walk, full and half input:', alternate);
  } else {
    await tap(reset);
    assert.equal(await slider.inputValue(), '1.2');
    assert.equal(await slider.getAttribute('aria-valuetext'), '1.2 m/s');
  }
  assert.equal(await page.evaluate(() => !!document.pointerLockElement), false);
  if (first) await liveTravel(page, phone);
  console.log(
    slug,
    phone ? 'touch-emulated' : 'desktop',
    'Move setting, persistence and input exclusion passed',
  );
}

// Observe the normal animation loop while real input drives it. A software renderer
// can cap each simulation step, so integrate those actual deltas instead of wall time.
async function liveTravel(page, phone) {
  const close = page.locator('#nav-close');
  if (phone) {
    const start = await page.evaluate(() => window.placesClearStart);
    await page.reload();
    await page.getByRole('button', { name: 'Continue with Google' }).click();
    await page.getByRole('button', { name: 'Enter Wine Store' }).click({ timeout: 120000 });
    await page.evaluate((pose) => {
      window.placesClearStart = pose;
    }, start);
    assert.equal(await page.evaluate(() => window.__chicago4d.hud.indoorWalkSpeed), 2.9);
  } else await close.click();
  const point = await page.evaluate(() => {
    for (let y = 120; y < innerHeight * 0.7; y += 35)
      for (let x = 40; x < innerWidth * 0.48; x += 20) {
        if (document.elementFromPoint(x, y)?.id === 'view') return { x, y };
      }
    return null;
  });
  assert.ok(point);
  if (!phone) {
    await page.mouse.click(point.x, point.y);
    await page.waitForFunction(() => document.pointerLockElement?.id === 'view');
  }
  const cdp = phone ? await page.context().newCDPSession(page) : null;
  try {
    for (const source of phone ? ['touch'] : ['keyboard', 'gamepad']) {
      await page.evaluate(() => {
        const walker = window.__chicago4d.walker;
        walker.teleport(window.placesClearStart);
        const original = walker.update.bind(walker);
        const trial = (window.liveWalkTrial = { frames: 0, elapsed: 0, weightedTime: 0, travel: 0 });
        walker.update = (dt, intent) => {
          const before = walker.enu;
          original(dt, intent);
          const strength = Math.hypot(intent.forward, intent.strafe);
          if (strength <= 0 || trial.frames >= 6) return;
          const after = walker.enu;
          trial.frames++;
          trial.elapsed += dt;
          trial.weightedTime += strength * dt;
          trial.travel += Math.hypot(after.e - before.e, after.n - before.n);
          if (trial.frames === 6) walker.update = original;
        };
      });
      if (source === 'keyboard') await page.keyboard.down('w');
      if (source === 'gamepad') await page.evaluate(() => window.movePlacesPad(0.55));
      if (source === 'touch') {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: point.x, y: point.y - 30 }],
        });
      }
      try {
        await page.waitForFunction(() => window.liveWalkTrial.frames === 6, null, { timeout: 12500 });
      } finally {
        if (source === 'keyboard') await page.keyboard.up('w');
        if (source === 'gamepad') await page.evaluate(() => window.movePlacesPad(0));
        if (source === 'touch')
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      }
      const t = await page.evaluate(() => window.liveWalkTrial);
      assert.ok(Math.abs(t.travel - 2.9 * t.weightedTime) < 0.01, source + ': ' + JSON.stringify(t));
      if (source === 'gamepad')
        assert.ok(t.weightedTime / t.elapsed < 0.8 && t.weightedTime / t.elapsed > 0.25);
      console.log(
        source,
        'walked',
        t.travel.toFixed(3),
        'm in',
        t.elapsed.toFixed(3),
        's at input',
        (t.weightedTime / t.elapsed).toFixed(2),
      );
    }
  } finally {
    await cdp?.detach();
    if (!phone) await page.keyboard.press('Escape');
    await page.evaluate(() => window.__chicago4d.walker.teleport(window.__chicago4d.record.spawn));
  }
}
