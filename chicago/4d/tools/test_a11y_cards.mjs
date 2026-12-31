// T-3671: the cards a visitor opens, by keyboard and screen reader (WCAG 2.1 AA). Real card
// markup, CSS and modules in Playwright at 390x780 and 1280x800; no town is loaded.
//   the building card (popup.js): a dialog named by its title (4.1.2); focus on the title as it
//     opens and back to its opener, or to the scene canvas, as it closes (2.4.3); Esc closes;
//     its tab strip is one Tab stop with Left/Right/Home/End (4.1.2, 2.1.1); a redraw keeps the
//     focused tab; each "why" says what it opens (aria-expanded, aria-controls)
//   Inspect's tab strip (apps/inspect-view.js): the same arrow keys
//   the story and question cards: named, focused on open, focus back on close, Esc closes;
//     an answered question says so in words (1.1.1)
//   a locked term's meaning (term-tips.js): Esc dismisses the meaning and leaves the card (1.4.13)
//   the field notebook: every field labelled, each entry's note and keys tied to its title (3.3.2)
//   the person card: named by the person's name; every card image has alt text (1.1.1)
// C4D_SHOTS=dir saves the pictures; C4D_SHOTS_ONLY=1 takes them without asserting (a "before").
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const web = path.resolve(new URL('../renderers/web', import.meta.url).pathname);
const index = fs.readFileSync(path.join(web, 'index.html'), 'utf8');
const meta = index.match(/<meta name="viewport"[^>]+>/)[0];
const imports = index.match(/<script type="importmap">[\s\S]*?<\/script>/)?.[0] ?? '';
const popupTag = index.match(/<aside id="popup"[^>]*><\/aside>/)[0];
const shots = process.env.C4D_SHOTS ?? '';
const only = !!process.env.C4D_SHOTS_ONLY;
const tag = process.env.C4D_SHOTS_TAG ?? 'after';
if (shots) fs.mkdirSync(shots, { recursive: true });
const check = only ? () => {} : (v, m) => assert.ok(v, m);
const same = only ? () => {} : (a, b, m) => assert.deepEqual(a, b, m);

const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240"><rect width="320" height="240" fill="#237279"/></svg>';
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://local');
  if (url.pathname === '/') {
    res.setHeader('Content-Type', 'text/html');
    res.end(`<!doctype html><html lang="en" data-theme="dark"><head>${meta}${imports}
      <link rel="stylesheet" href="/css/walk.css"><link rel="stylesheet" href="/css/drawer.css">
      <link rel="stylesheet" href="/css/navigator.css"><link rel="stylesheet" href="/css/inspect.css">
      <link rel="stylesheet" href="/css/people.css"><link rel="stylesheet" href="/css/card.css"><link rel="stylesheet" href="/css/field-notebook.css"><link rel="stylesheet" href="/css/skins.css">
      <style>body{margin:0;background:#1d3a40} #view{position:fixed;inset:0;width:100%;height:100%;background:#28626b}
      #openers{position:fixed;left:8px;top:8px;display:flex;gap:6px;flex-wrap:wrap;z-index:1;max-width:60%}
      #insp,#nb{display:none} body.show-insp #insp, body.show-nb #nb{display:block;position:fixed;inset:0;overflow:auto;background:var(--panel-solid,#13262b);color:var(--ink,#fff);padding:12px;z-index:5}</style>
      </head><body><canvas id="view"></canvas>
      <div id="openers"><button id="open-card" type="button">Open the fixture house</button>
      <button id="open-tale" type="button">Tell me a story</button><button id="open-ask" type="button">Ask a question</button></div>
      <div id="insp"></div><div id="nb"></div>
      ${popupTag}</body></html>`); return;
  }
  if (url.pathname.endsWith('.svg')) { res.writeHead(200, { 'Content-Type': 'image/svg+xml' }); res.end(svg); return; }
  const file = path.resolve(web, `.${url.pathname}`);
  if (!file.startsWith(`${web}/`)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, bytes) => {
    res.writeHead(err ? 404 : 200, { 'Content-Type': file.endsWith('.js') ? 'text/javascript'
      : file.endsWith('.json') ? 'application/json' : file.endsWith('.html') ? 'text/html' : 'text/css' });
    res.end(err ? '' : bytes);
  });
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE, args: ['--no-sandbox'] });
const active = (page) => page.evaluate(() => {
  const a = document.activeElement;
  return { tag: a?.tagName, id: a?.id ?? '', tab: a?.dataset?.popTab ?? a?.dataset?.inspTab ?? '', text: (a?.textContent ?? '').trim().slice(0, 60),
    inPopup: !!a?.closest?.('#popup'), inTale: !!a?.closest?.('.tale-card') };
});
const t0 = Date.now();
let checks = 0;
try {
  for (const width of [390, 1280]) {
    const phone = width === 390;
    const context = await browser.newContext({ viewport: { width, height: phone ? 780 : 800 },
      isMobile: phone, hasTouch: phone, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(origin);
    // T-4814: Inspect raises the phone sheet over the active trek.
    // The same Goal 2 must still be there after Inspect closes.
    if (phone) {
      const views = await page.evaluate(async () => {
        const { mountTrekBanner } = await import('/js/trek-view.js');
        const banner = mountTrekBanner({ doc: document, parent: document.body });
        banner.paint({ title: 'Rocket Car Over the Lagoon', n: 'Goal 2', index: 1, count: 3, goal: 'Cross the lagoon' });
        const css = document.querySelector('link[href*="trek.css"]');
        if (!css.sheet) await new Promise((resolve, reject) => { css.onload = resolve; css.onerror = reject; });
        const edge = document.createElement('div');
        edge.className = 'trek-edge';
        document.body.append(edge);
        const edgeVisible = () => edge.getClientRects().length > 0;
        const results = ['dock', 'half', 'full', 'dock'].map(detent => {
          document.documentElement.dataset.sheet = detent;
          return [banner.el.getClientRects().length > 0, edgeVisible(), banner.el.querySelector('.tb-n').textContent];
        });
        banner.el.querySelector('.tb-toggle').click();
        for (const nearby of [true, false]) {
          document.documentElement.toggleAttribute('data-nearby', nearby);
          results.push([banner.el.getClientRects().length > 0, edgeVisible(), banner.el.querySelector('.tb-toggle').ariaExpanded]);
        }
        edge.remove();
        // Three Towers: a long checklist must leave Interact clear. Even
        // when collapsed, it used to cover the driver's controls.
        const source = new DOMParser().parseFromString(await (await fetch('/index.html')).text(), 'text/html');
        const hud = source.querySelector('#hud');
        hud.replaceChildren(source.querySelector('.hud-top'), source.querySelector('#quick-column'), source.querySelector('#hud-bottom'));
        document.body.classList.add('has-navigator');
        hud.hidden = false;
        document.body.append(hud);
        const { mountRing } = await import('/js/instrument-ring.js');
        const inset = hud.querySelector('#overview-map-canvas');
        inset.width = inset.height = 92; // navigation.js, narrow
        mountRing({ doc: document, cameraAvailable: true });
        const interact = hud.querySelector('#btn-interact');
        interact.hidden = false;
        // T-4814. With Navigator docked, an off-screen goal directly to
        // the right used to put its marker on the end of the Interact key.
        const { createTrekBeacon } = await import('/js/trek-beacon.js');
        const { PerspectiveCamera } = await import('three');
        const camera = new PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 1000);
        camera.position.y = 2;
        camera.updateMatrixWorld();
        const beacon = createTrekBeacon();
        const marker = document.querySelector('.trek-edge');
        const column = hud.querySelector('#quick-column');
        const follow = hud.querySelector('#btn-follow');
        banner.el.querySelector('.tb-toggle').click(); // folded, as during the walk
        beacon.set([100, 1]);
        for (const stacked of [false, true]) {
          follow.hidden = !stacked;
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          beacon.update(0, camera);
          const b = marker.getBoundingClientRect(), c = column.getBoundingClientRect();
          results.push(b.width > 0 && b.right <= innerWidth && b.left > c.left && b.top >= 0 && b.bottom < c.top);
        }
        beacon.set([-100, 1]);
        beacon.update(0, camera);
        const left = marker.getBoundingClientRect();
        results.push(left.left >= 0 && left.right < innerWidth / 2 && left.top + left.height / 2 === innerHeight / 2);
        // T-4814. Looking up NNE from the Havoline Go To stand, with the
        // first Living Wonders goal behind us. Repeat after the readout grows.
        camera.position.set(2137.92, 2, 3768.17);
        beacon.set([2172, -4350]);
        const readout = hud.querySelector('#street-readout');
        for (const show of [false, true, false]) {
          readout.hidden = !show;
          readout.querySelector('#street-historic').textContent = 'Northerly Island';
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          const top = hud.querySelector('.hud-top');
          const limit = Math.max(top.getBoundingClientRect().bottom, readout.getBoundingClientRect().bottom);
          const keys = column.getBoundingClientRect();
          const clear = [40, 60, 85].every(pitch => {
            camera.rotation.set(pitch * Math.PI / 180, -16 * Math.PI / 180, 0, 'YXZ');
            camera.updateMatrixWorld();
            beacon.update(0, camera, { routed: true });
            const r = marker.getBoundingClientRect();
            return r.width > 0 && r.left > innerWidth / 2 && r.right <= innerWidth
              && r.top > limit && r.bottom < keys.top && !marker.querySelector('i');
          });
          results.push(clear);
        }
        banner.el.querySelector('.tb-toggle').click();
        // When there isn't a marker-sized gap between the expanded card
        // and Interact, it must clear both instead of covering either.
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        camera.position.set(0, 2, 0);
        camera.rotation.set(0, 0, 0);
        camera.updateMatrixWorld();
        beacon.set([100, 1]);
        beacon.update(0, camera, { routed: true });
        const b = marker.getBoundingClientRect();
        results.push(b.width > 0 && b.bottom <= innerHeight && [column, banner.el].every(el => {
          const c = el.getBoundingClientRect();
          return b.bottom < c.top || b.top > c.bottom;
        }));
        beacon.dispose();
        follow.hidden = true;
        const ride = hud.querySelector('#travel-banner');
        const clear = el => {
          const b = banner.el.getBoundingClientRect(), r = el.getBoundingClientRect();
          return b.height > 0 && r.height > 0 && (b.bottom <= r.top || r.bottom <= b.top);
        };
        banner.paint({ title: 'Three Towers', n: 'Goal 2', index: 1, count: 4,
          goal: 'Wait and board the bus', goalsDone: [{task: 'Find the first tower'}], more: 2,
          pack: ['A ticket'], how: 'Select the auto-liner from Nearby.' });
        results.push(clear(interact));
        banner.el.querySelector('.tb-toggle').click();
        ride.dataset.kind = 'ride';
        ride.hidden = false;
        ride.style.height = '164px';
        hud.querySelector('#travel-stop').textContent = 'Take the wheel';
        results.push(clear(ride));
        hud.remove();
        document.body.classList.remove('has-navigator');
        delete document.documentElement.dataset.sheet;
        banner.el.remove();
        return results;
      });
      same(views.slice(0, 4), [true, false, false, true].map(show => [show, show, 'Goal 2']), 'goal yields to Inspect then resumes');
      same(views.slice(4, 6), [[false, false, 'true'], [true, true, 'true']], 'Nearby yields the screen back to the expanded checklist');
      same(views.slice(6, 9), [true, true, true], 'the right marker clears Interact and stacked controls, the left marker stays level');
      same(views.slice(9, 12), [true, true, true], 'the flag clears the compass, its keys and changing street readout at steep pitches');
      check(views[12], 'the right marker clears the expanded card and Interact together');
      same(views.slice(13), [true, true], 'the checklist clears Interact and the folded goal clears the ride');
      checks += 6;
      // T-4825. Point the camera along the first routed leg at the 1933
      // gate. Living Wonders itself is off to the left beyond the turn.
      const fair = JSON.parse(fs.readFileSync(path.resolve(web, '../../data/treks/1933.json'), 'utf8'));
      const guidance = await page.evaluate(async trek => {
        const { mountTreks } = await import('/js/treks-host.js');
        const { PerspectiveCamera } = await import('three');
        const [e, n] = trek.start.at;
        const walker = { state: { e, n }, bearingDeg: 223 };
        const router = { plan: () => ({ points: [[e, n], [e - 21, n - 21], trek.goals[0].at] }) };
        const host = await mountTreks({ walker, router, year: 1933, dataBase: location.href,
          fetcher: async () => Response.json({ treks: [trek] }) });
        const camera = new PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 1000);
        camera.rotation.y = -walker.bearingDeg * Math.PI / 180;
        const read = () => {
          camera.position.set(walker.state.e, 2, -walker.state.n);
          camera.updateMatrixWorld();
          host.update(0.25, camera);
          const marker = document.querySelector('.trek-edge');
          const b = marker.getBoundingClientRect();
          return { flag: marker.firstElementChild.isEqualNode(document.querySelector('.tb-tag svg')),
            left: b.width > 0 && b.right < innerWidth / 2, turn: document.querySelector('.tb-arrow').style.getPropertyValue('--turn'),
            direction: document.querySelector('.tb-dir').textContent };
        };
        await host.start(trek.id);
        const first = read();
        walker.state = { e: e - 12, n: n - 12 };
        const next = read();
        router.plan = () => null;
        await host.start(trek.id);
        const direct = read();
        await host.end({ quiet: true });
        return { first, next, direct };
      }, fair.treks.find(t => t.id === 'believe-it-or-not'));
      const { first, next, direct } = guidance;
      check(first.left && first.flag && first.turn === '2deg', 'the goal flag stays left while the route arrow points ahead');
      check(next.flag && next.direction !== first.direction && /left/.test(next.direction), 'the turn countdown updates');
      check(direct.left && !direct.flag, 'direct guidance retains the goal arrow');
      checks += 3;
    }
    // T-4822. Expand a stalled arrival on the phone using the actual gate
    // markup. The message and recovery actions must fit together.
    if (phone) {
      await page.evaluate(async () => {
        const source = new DOMParser().parseFromString(await (await fetch('/index.html')).text(), 'text/html');
        const gate = source.querySelector('#gate');
        gate.querySelectorAll('script').forEach(el => el.remove());
        gate.querySelector('#gate-details').hidden = false;
        gate.querySelector('#gate-detail').textContent = 'Could not load the scene — ' + 'long-path/'.repeat(6);
        gate.querySelector('#gate-observatory').hidden = false;
        gate.querySelector('#gate-btn').disabled = false;
        gate.querySelector('#gate-btn').dataset.arrivalRetry = 'true';
        document.body.append(gate);
      });
      await page.locator('#gate-details summary').tap();
      const visible = await page.evaluate(() => {
        const fits = id => {
          const el = document.querySelector(id), r = el.getBoundingClientRect();
          return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight &&
            el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        };
        return ['#gate-detail', '#gate-btn', '#gate-observatory'].map(fits);
      });
      same(visible, [true, true, true], 'stalled arrival shows the expanded detail and both recovery actions');
      await page.locator('#gate').evaluate(el => el.remove());
      checks++;
    }
    // T-4809. Chromium doesn't reproduce iPhone keyboard zoom. Check both real
    // controls before focus as well as during editing, without restricting pinch zoom.
    if (phone) {
      const sizes = await page.evaluate(async () => {
        const { mountPeople } = await import('/js/people.js');
        const { ownQuestionBox } = await import('/js/own-question.js');
        const host = document.createElement('div');
        document.body.prepend(host);
        await mountPeople({ mount: host, people: { people: [], counts: {} }, sceneId: '1835' });
        const question = ownQuestionBox(document, { model: () => null });
        host.prepend(question);
        const sizes = {};
        for (const field of [host.querySelector('#people-search'), question.ownQuestion.input]) {
          const size = () => parseFloat(getComputedStyle(field).fontSize);
          const before = size();
          field.focus();
          sizes[field.id] = [before, size()];
          field.blur();
          sizes[field.id].push(size());
        }
        // Submit without moving focus to the button, as can happen on iOS.
        const field = question.ownQuestion.input;
        field.focus();
        field.value = 'What was your work?';
        field.form.requestSubmit();
        if (document.activeElement === field || field.form.autocomplete !== 'off') throw Error('Question field still editing');
        await Promise.resolve();
        if (!question.querySelector('.own-question-answer').textContent.includes(field.value)) throw Error('Question lost');
        const { mountBugKey } = await import('/js/bug-report.js');
        host.insertAdjacentHTML('beforeend', '<div class="hud-instrument"><div class="instrument-keys"></div></div>');
        const bug = mountBugKey({ reports: { live: false } });
        await bug.open();
        const comment = bug.sheet.querySelector('#bug-comment');
        const px = () => parseFloat(getComputedStyle(comment).fontSize);
        sizes[comment.id] = [px()];
        const css = document.getElementById('bug-report-style');
        if (!css.sheet) await new Promise((resolve, reject) => { css.onload = resolve; css.onerror = reject; });
        sizes[comment.id].push(px());
        comment.blur();
        sizes[comment.id].push(px());
        bug.close();
        bug.sheet.remove();
        host.remove();
        return sizes;
      });
      check(Object.values(sizes).flat().every(px => px >= 16), 'Touch field font sizes ' + JSON.stringify(sizes));
      checks++;
    }

    await page.evaluate(async () => {
      const { createPopup } = await import('/js/popup.js');
      const record = { id: 'fixture_house', sidecar: {
        id: 'fixture_house', name: 'Fixture house', phase: 'as_built',
        summary: 'A one-room frame house on the fixture street.',
        placement: { symbolic_location: 'Fixture street', position_confidence: 'inferred', position_sources: ['src_a'], position_note: 'Placed from the fixture plat.' },
        attributes: {
          storeys: { value: 1, confidence: 'attested', sources: ['src_a'], note: 'The fixture plat shows one storey.' },
          roof_form: { value: 'gable', confidence: 'inferred', sources: ['src_a'], note: 'A gable is the common form on this street.' },
          finish: { value: 'clapboard', confidence: 'reconstructed', sources: [], note: '' },
        },
        citations: [{ source_id: 'src_a', citation: 'A fixture plat of the town, 1835.' }],
        research_note: 'The fixture record says what it rests on.',
      } };
      window.fxRecord = record;
      const root = document.getElementById('popup');
      const popup = window.fxPopup = createPopup(root, {});
      // main.js's own Escape: a card open is closed (T-0108).
      window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && popup.openId) popup.close(); });
      document.getElementById('open-card').addEventListener('click', () => popup.show(record));
    });

    // ---- the building card -------------------------------------------------------------- //
    await page.focus('#open-card');
    await page.keyboard.press('Enter');
    const dialog = await page.evaluate(() => {
      const root = document.getElementById('popup');
      const by = root.getAttribute('aria-labelledby');
      return { role: root.getAttribute('role'), by, name: by ? document.getElementById(by)?.textContent?.trim() : null,
        live: root.getAttribute('aria-live') };
    });
    same(dialog.role, 'dialog', 'the card is a dialog'); checks++;
    same(dialog.name, 'Fixture house', 'the dialog is named by its title'); checks++;
    same(dialog.live, null, 'the card is not a live region read whole on every redraw'); checks++;
    let a = await active(page);
    same([a.tag, a.id], ['H2', 'pop-title'], 'opening the card puts focus on its title'); checks++;
    const stops = await page.evaluate(() => [...document.querySelectorAll('#popup .pop-tab')].filter((t) => t.tabIndex === 0).map((t) => t.dataset.popTab));
    same(stops, ['evidence'], 'the tab strip is one Tab stop, on the selected tab'); checks++;
    // Tab along the card to the strip.
    for (let i = 0; i < 40 && (await active(page)).tab === ''; i++) await page.keyboard.press('Tab');
    a = await active(page);
    same(a.tab, 'evidence', 'Tab reaches the strip on its selected tab'); checks++;
    await page.keyboard.press('ArrowRight');
    a = await active(page);
    const sel = await page.evaluate(() => {
      const t = document.activeElement, pane = document.getElementById(t.getAttribute('aria-controls'));
      return { selected: t.getAttribute('aria-selected'), shown: !!pane && !pane.hidden,
        labelled: pane?.getAttribute('aria-labelledby') === t.id && !!t.id,
        others: [...document.querySelectorAll('#popup .pop-pane')].filter((p) => !p.hidden).length };
    });
    same(a.tab, 'images', 'Right arrow moves to the next tab'); checks++;
    same(sel, { selected: 'true', shown: true, labelled: true, others: 1 }, 'the tab moved to is selected and its panel, labelled by it, is the one shown'); checks++;
    if (shots) {
      await page.evaluate(() => { document.getElementById('popup').scrollTop = document.querySelector('#popup .pop-tabs').offsetTop - 80; });
      await page.screenshot({ path: path.join(shots, `cards-building-tabs-${width}-${tag}.png`) });
    }
    await page.keyboard.press('End');
    same((await active(page)).tab, 'record', 'End goes to the last tab'); checks++;
    await page.keyboard.press('ArrowRight');
    same((await active(page)).tab, 'evidence', 'Right arrow from the last wraps to the first'); checks++;
    await page.keyboard.press('ArrowLeft');
    same((await active(page)).tab, 'record', 'Left arrow from the first wraps to the last'); checks++;
    await page.keyboard.press('Home');
    same((await active(page)).tab, 'evidence', 'Home goes to the first tab'); checks++;
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
    await page.evaluate(() => fxPopup.setLiberties([]));   // the liberties land: the card redraws
    a = await active(page);
    same([a.tab, a.inPopup], ['liberties', true], 'a redraw keeps focus on the tab it was on'); checks++;
    await page.keyboard.press('Home');
    const why = await page.evaluate(() => {
      const b = document.querySelector('#popup .pop-pane:not([hidden]) [data-toggle-note]');
      const before = { expanded: b?.getAttribute('aria-expanded'), controls: !!document.getElementById(b?.getAttribute('aria-controls') ?? '') };
      b?.click();
      const note = document.getElementById(b?.getAttribute('aria-controls') ?? '');
      return { before, after: b?.getAttribute('aria-expanded'), shown: !!note && !note.hidden };
    });
    same(why, { before: { expanded: 'false', controls: true }, after: 'true', shown: true }, 'a "why" says what it opens and whether it is open'); checks++;
    await page.keyboard.press('Escape');
    a = await active(page);
    check(await page.locator('#popup').isHidden(), 'Esc closes the card'); checks++;
    same(a.id, 'open-card', 'closing gives focus back to what opened the card'); checks++;
    // A card opened from the scene (nothing focused) gives focus to the scene canvas.
    await page.evaluate(() => { document.activeElement?.blur(); fxPopup.show(fxRecord); });
    same((await active(page)).id, 'pop-title', 'a card opened from the scene takes focus too'); checks++;
    await page.keyboard.press('Escape');
    same((await active(page)).id, 'view', 'a card opened from the scene gives focus back to the scene'); checks++;
    // A locked term's meaning: Esc dismisses it and leaves the card open (1.4.13).
    await page.evaluate(async () => {
      const { markTerms } = await import('/js/term-tips.js');
      fxPopup.show(fxRecord);
      const p = document.createElement('p'); p.id = 'term-host'; p.textContent = 'Every grade is shown in the Confidence view.';
      document.querySelector('#popup .pop-head').append(p);
      markTerms(p);
    });
    await page.locator('#term-host .locked-term').focus();
    await page.keyboard.press('Enter');
    check(await page.locator('#term-tip').isVisible(), 'the term\'s meaning opens from the keyboard'); checks++;
    await page.locator('#term-tip').hover();
    check(await page.locator('#term-tip').isVisible(), 'the meaning stays while it is hovered'); checks++;
    await page.keyboard.press('Escape');
    check(await page.locator('#term-tip').isHidden(), 'Esc dismisses the meaning'); checks++;
    check(await page.locator('#popup').isVisible(), 'the same Esc leaves the card open'); checks++;
    same((await active(page)).text, 'Confidence view', 'and focus is back on the term'); checks++;
    await page.keyboard.press('Escape');
    check(await page.locator('#popup').isHidden(), 'the next Esc closes the card'); checks++;
    // Every picture in a card says what it shows.
    const missingAlt = await page.evaluate(() => [...document.querySelectorAll('#popup img, .insp-person-card img')].filter((i) => !i.hasAttribute('alt')).length);
    same(missingAlt, 0, 'no card image without alt'); checks++;

    // ---- Inspect's tab strip -------------------------------------------------------------- //
    await page.evaluate(async () => {
      const view = await import('/js/apps/inspect-view.js');
      document.body.classList.add('show-insp');
      const host = document.getElementById('insp');
      await view.mount(host, { selected: 'fixture_house', scene: { id: '1835' },
        actions: { record: () => fxRecord, cardSections: (id) => fxPopup.sections(fxRecord),
          peopleDirectory: () => ({ people: [{ id: 'p9', name: 'Fixture Resident', lives_at: 'fixture_house', relationship: 'head',
            household: 'hh9', household_name: 'The Fixture household at 1 Fixture Street', grade: 'attested' }] }) } });
    });
    await page.locator('#insp .insp-tab[aria-selected="true"]').focus();
    same((await active(page)).tab, 'overview', 'Inspect opens on Overview'); checks++;
    await page.keyboard.press('ArrowRight');
    a = await active(page);
    same(a.tab, 'people', 'Right arrow moves along Inspect\'s tabs'); checks++;
    same(await page.evaluate(() => document.activeElement.getAttribute('aria-selected')), 'true', 'and selects the tab'); checks++;
    await page.keyboard.press('End');
    const last = await page.evaluate(() => {
      const t = document.activeElement;
      const r = t.getBoundingClientRect();
      return { key: t.dataset.inspTab, selected: t.getAttribute('aria-selected'), onScreen: r.right <= innerWidth + 1 && r.left >= -1,
        stops: [...document.querySelectorAll('#insp .insp-tab')].filter((b) => b.tabIndex === 0).length };
    });
    same([last.key, last.selected], ['sources', 'true'], 'End goes to the last tab shown (Research is hidden unless Expert research is on)'); checks++;
    check(last.onScreen, 'a tab moved to on a narrow strip is scrolled into view'); checks++;
    same(last.stops, 1, 'Inspect\'s strip is one Tab stop'); checks++;
    if (shots) await page.screenshot({ path: path.join(shots, `cards-inspect-tabs-${width}-${tag}.png`) });
    await page.keyboard.press('Home');
    same((await active(page)).tab, 'overview', 'Home goes back to Overview'); checks++;
    // A person in the house opens by keyboard (the People tab's rows are keys), and Back
    // returns to their row (2.1.1, 2.4.3): a way to a person's card without the 3-D scene.
    await page.keyboard.press('ArrowRight');
    await page.locator('#insp [data-person-card="p9"]').waitFor();
    await page.locator('#insp [data-person-card="p9"]').focus();
    await page.keyboard.press('Enter');
    await page.locator('#insp .insp-person-card').waitFor();
    a = await active(page);
    check(/Back/.test(a.text) || (await page.evaluate(() => document.activeElement.hasAttribute('data-person-back'))), `a person's card opens with focus on its Back key (${a.text})`); checks++;
    same(await page.evaluate(() => { const c = document.querySelector('#insp .insp-person-card'); return document.getElementById(c.getAttribute('aria-labelledby'))?.textContent; }),
      'Fixture Resident', 'the person card is named by the person'); checks++;
    await page.keyboard.press('Enter');
    same(await page.evaluate(() => document.activeElement.dataset.personCard), 'p9', 'Back returns focus to the person\'s row'); checks++;
    await page.evaluate(() => document.body.classList.remove('show-insp'));

    if (only) { await context.close(); continue; }   // the pictures are taken

    // ---- the story and question cards -------------------------------------------------- //
    await page.evaluate(async () => {
      const { createTaleCard } = await import('/js/tale-card.js');
      const { createAskCard } = await import('/js/ask-card.js');
      const tale = window.fxTale = createTaleCard({});
      const ask = window.fxAsk = createAskCard({});
      document.getElementById('open-tale').onclick = () => tale.show({ teller: 'Fixture Teller', personId: 'p1',
        tale: { id: 't1', title: 'The fixture flood', text: ['The river rose over the fixture street.'] } });
      document.getElementById('open-ask').onclick = () => ask.show({ teller: 'Fixture Teller', personId: 'p1', asks: [
        { id: 'a1', q: 'Where do you live?', a: ['On the fixture street.'], more: [{ q: 'Since when?', a: ['Since the spring.'] }] },
        { id: 'a2', q: 'What is your work?', a: ['I keep the fixture store.'] }] });
    });
    await page.focus('#open-tale');
    await page.keyboard.press('Enter');
    const taleName = await page.evaluate(() => {
      const c = document.querySelector('.tale-card:not(.ask-card)');
      return { role: c.getAttribute('role'), name: (c.getAttribute('aria-labelledby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent).join(' ') };
    });
    same(taleName, { role: 'dialog', name: 'Fixture Teller tells you a story The fixture flood' }, 'the story card is a dialog named by its teller and title'); checks++;
    a = await active(page);
    same([a.inTale, a.text], [true, 'The fixture flood'], 'opening the story puts focus on its title'); checks++;
    await page.keyboard.press('Escape');
    same((await active(page)).id, 'open-tale', 'Esc closes the story and gives focus back'); checks++;

    await page.focus('#open-ask');
    await page.keyboard.press('Enter');
    a = await active(page);
    same([a.inTale, a.text], [true, 'Where do you live?'], 'the questions open on the first question'); checks++;
    same(await page.evaluate(() => { const c = document.querySelector('.ask-card'); return document.getElementById(c.getAttribute('aria-labelledby'))?.textContent; }),
      'Ask Fixture Teller', 'the question card is named "Ask <name>"'); checks++;
    await page.keyboard.press('Enter');
    a = await active(page);
    same([a.inTale, a.text], [true, 'Where do you live?'], 'an answer puts focus on the question asked, at the head of the answer'); checks++;
    await page.evaluate(() => document.querySelector('.ask-card .ask-follow').focus());
    await page.keyboard.press('Enter');
    same((await active(page)).text, 'Since when?', 'a follow-up keeps focus in the card, on what was asked'); checks++;
    await page.evaluate(() => document.querySelector('.ask-card .ask-back').focus());
    await page.keyboard.press('Enter');
    a = await active(page);
    check(a.inTale && /^Where do you live\?/.test(a.text) && /\(asked\)/.test(a.text), `Other questions goes back to the question answered, which says it was asked (${a.text})`); checks++;
    await page.keyboard.press('Escape');
    same((await active(page)).id, 'open-ask', 'Esc closes the questions and gives focus back'); checks++;

    // ---- the person card ------------------------------------------------------------------ //
    const person = await page.evaluate(async () => {
      const { renderPersonCard } = await import('/js/person-card.js');
      const m = { id: 'p1', name: 'Fixture Person', back: 'People', grade: 'attested', place: 'Fixture street', facts: [], story: [],
        caveats: [], sheetNotes: [], sources: [], read: false,
        portrait: { image: '/x.svg', caption: 'a fixture daguerreotype', grade: 'attested' } };
      const card = renderPersonCard(document, m);
      document.getElementById('insp').append(card);
      const imgs = [...card.querySelectorAll('img')].map((i) => i.alt);
      return { name: document.getElementById(card.getAttribute('aria-labelledby'))?.textContent, imgs };
    });
    same(person.name, 'Fixture Person', 'the person card is named by the person'); checks++;
    check(person.imgs.length === 1 && person.imgs[0].includes('Fixture Person'), 'a portrait\'s alt names the person'); checks++;

    // ---- the field notebook ---------------------------------------------------------------- //
    const nb = await page.evaluate(async () => {
      localStorage.clear();
      const { mountFieldNotebook } = await import('/js/field-notebook-view.js');
      const { fieldNotebook } = await import('/js/field-notebook.js');
      const host = document.getElementById('nb');
      mountFieldNotebook(host);
      fieldNotebook.add({ kind: 'note', title: 'At the fixture store', text: 'Busy morning.', year: '1835' });
      host.querySelector('details').open = true;
      const unlabelled = [...host.querySelectorAll('input, textarea, select')].filter((f) => !f.closest('label') && !f.getAttribute('aria-label') && !f.labels?.length).length;
      const entry = host.querySelector('.field-notebook-entry');
      const desc = (n) => document.getElementById(n?.getAttribute('aria-describedby') ?? '')?.textContent;
      return { unlabelled, note: desc(entry?.querySelector('textarea')), keys: [...entry.querySelectorAll('.field-notebook-actions button')].map(desc) };
    });
    same(nb.unlabelled, 0, 'every notebook field has a label'); checks++;
    same(nb.note, 'At the fixture store', 'an entry\'s note field says which entry it is'); checks++;
    same(nb.keys, ['At the fixture store', 'At the fixture store'], 'an entry\'s keys say which entry they act on'); checks++;

    if (!only) assert.deepEqual(errors, [], `no page errors at ${width}`);
    await context.close();
  }
  if (!only) console.log(`test_a11y_cards: ${checks} checks passed at 390 and 1280 in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  else console.log(`test_a11y_cards: pictures only (${tag})`);
} finally {
  await browser.close();
  server.close();
}
