// T-2655 — the Navigator's Jump app (js/apps/jump-view.js): era mini-cards with HERE,
// the in-world jump (ring, transfer stamp, then the destination's own arrival), and
// RECALL as the screen's one signal-red key.
//
//   node tools/test_nav_jump.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mount, unmount, jumpTo, downtownChoices, DESTINATIONS, RING_MS } from '../renderers/web/js/apps/jump-view.js';

const years = ['1812', '1835', '1871', '1893', '1904', '1933'];
const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.join(here, '../renderers/web');

function fakeDoc() {
  const docFns = {};
  const make = (tag) => {
    const fns = {};
    const el = {
      tagName: tag.toUpperCase(), className: '', textContent: '', innerHTML: '', dataset: {}, attrs: {}, children: [], parent: null,
      href: '', src: '', alt: '', type: '',
      setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k] ?? null; },
      // A string is a text node, as in the DOM (the cards space their words with them).
      append(...cs) {
        for (let c of cs) {
          if (typeof c === 'string') c = { nodeType: 3, className: '', textContent: c, children: [], dataset: {}, getAttribute: () => null };
          c.parent = el; el.children.push(c);
        }
      },
      replaceChildren(...cs) { el.children = []; el.append(...cs); },
      remove() { if (el.parent) { el.parent.children.splice(el.parent.children.indexOf(el), 1); el.parent = null; } },
      addEventListener(type, fn) { (fns[type] ??= []).push(fn); },
      click(extra = {}) {
        const e = { button: 0, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...extra };
        for (const fn of fns.click ?? []) fn(e);
        return e;
      },
      get ownerDocument() { return doc; },
    };
    return el;
  };
  const doc = {
    createElement: make,
    body: null, defaultView: new EventTarget(),
    addEventListener(type, fn) { (docFns[type] ??= []).push(fn); },
    removeEventListener(type, fn) { docFns[type] = (docFns[type] ?? []).filter((f) => f !== fn); },
    key(key) { const e = { key, preventDefault() {}, stopPropagation() {} }; for (const fn of docFns.keydown ?? []) fn(e); },
  };
  doc.body = make('body');
  return doc;
}
const walk = (el, out = []) => { for (const c of el.children) { out.push(c); walk(c, out); } return out; };
// What the DOM's textContent gives: the text, run together with no separator added — so
// a card whose words touch ("1835Here") reads as it would in a page (T-2655 mobile smoke).
const text = (el) => [el.textContent, ...el.children.map(text)].join('');

// T-4824: a saved summer view changes both the card and the confirmation,
// without changing the scene's target date or the fair's own day.
{
  const doc = fakeDoc(), panel = doc.createElement('div');
  let asked;
  mount(panel, { scene: { id: '1893' }, actions: {
    jumpDate: date => date === '1871-10-08' ? '1871-07-15' : date,
    confirmJump: to => { asked = to; },
  } }, { doc });
  const fire = walk(panel).find(el => el.dataset.year === '1871');
  assert.match(text(fire), /15 July 1871/);
  fire.click();
  assert.equal(asked.when, '15 July 1871');
  assert.equal(asked.date, '1871-07-15');
  assert.equal(DESTINATIONS.find(d => d.year === 1871).date, '1871-10-08');
  unmount(panel);
}

// ---- the cards ---------------------------------------------------------------------
{
  const doc = fakeDoc();
  const panel = doc.createElement('div');
  const calls = [];
  const timers = [];
  const stored = new Map();
  mount(panel, { scene: { id: '1904' }, actions: { recall: () => calls.push('recall') } }, {
    doc, reduced: false, go: (href) => calls.push(['go', href]),
    wait: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, cancel: (id) => { timers[id - 1].fn = null; },
    storage: { setItem: (k, v) => stored.set(k, v) },
  });
  const all = walk(panel);
  const cards = all.filter((e) => e.className.split(' ').includes('nav-jump'));
  assert.deepEqual(cards.map((c) => c.dataset.year), years, 'the six destinations, in the Observatory\'s order');
  const herecard = cards.find((c) => c.getAttribute('aria-current') === 'page');
  assert.equal(herecard.dataset.year, '1904', 'the one you are in is marked');
  assert.equal(herecard.tagName, 'DIV', 'and is not a link');
  assert.match(text(herecard), /\bHere\b/, 'HERE on its card (set in mono caps by the stylesheet)');
  assert.equal(cards.filter((c) => /\bHere\b/.test(text(c))).length, 1, 'HERE on one card only');
  for (const c of cards) {
    const img = c.children.find((x) => x.tagName === 'IMG');
    assert.ok(img && DESTINATIONS.some((d) => d.plate === img.src) && img.alt === '', `${c.dataset.year}: wears its Observatory plate, decorative`);
    assert.doesNotMatch(text(c), /[a-z0-9]+_[a-z0-9]+/i, `${c.dataset.year}: no id or snake_case`);
  }
  assert.match(text(cards[1]), /River|Chicago|water/i);
  for (const i of [3, 5]) {
    assert.match(text(cards[i]), /Open$/);
    assert.doesNotMatch(text(cards[i]), /In development|Preview/i);
    assert.equal(cards[i].href, `../${years[i]}/`);
  }
  assert.match(text(cards[3]), /Jackson Park Fairgrounds.*8 July 1893/);
  assert.match(text(cards[5]), /A Century of Progress.*1 July 1933/);
  assert.match(text(cards[0]), /14 August 1812/, 'the 1812 card carries its scene date');
  assert.match(text(cards[2]), /8 October 1871/, 'the pre-fire card carries its scene date');
  assert.equal(cards[2].href, '../1871/');
  const keys = all.filter((e) => e.className.split(' ').includes('nav-key'));
  assert.equal(keys.length, 1, 'RECALL is the screen\'s one key, so its one signal-red one');
  assert.match(keys[0].className, /\bnav-recall\b/);
  assert.equal(keys[0].href, '../', 'RECALL goes to the Observatory');
  assert.match(text(keys[0]), /Recall/);
  // T-2735: a plain click asks first (the page's recall prompt), so the link does not go.
  const asked = keys[0].click();
  assert.equal(asked.defaultPrevented, true, 'RECALL asks before it goes');
  assert.deepEqual(calls, ['recall'], 'and hands the way home to the page\'s recall');
  const recallModified = keys[0].click({ metaKey: true });
  assert.equal(recallModified.defaultPrevented, false, 'a modified click opens the Observatory as a link does');
  assert.deepEqual(calls, ['recall'], 'without asking');

  // Picking 1835 from 1904: the ring, the stamp, then the page.
  const to1835 = cards.find((c) => c.dataset.year === '1835');
  assert.equal(to1835.href, '../1835/');
  const modified = to1835.click({ metaKey: true });
  assert.equal(modified.defaultPrevented, false, 'a modified click opens the page as a link does');
  // T-3390: a plain click asks first, and the ring waits on the answer.
  const asks = [];
  mount(panel, { scene: { id: '1904' }, actions: { recall: () => calls.push('recall'), confirmJump: (to, go) => asks.push({ to, go }) } }, {
    doc, reduced: false, go: (href) => calls.push(['go', href]),
    wait: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, cancel: (id) => { timers[id - 1].fn = null; },
    storage: { setItem: (k, v) => stored.set(k, v) },
  });
  const asking = walk(panel).find((c) => String(c.className).split(' ').includes('nav-jump') && c.dataset.year === '1835');
  const e = asking.click();
  assert.equal(e.defaultPrevented, true, 'a plain click does not follow the link');
  assert.equal(asks.length, 1, 'it asks the page first');
  assert.deepEqual([asks[0].to.year, asks[0].to.when], [1835, '1 July 1835'], 'naming the year and its scene date');
  assert.equal(doc.body.children.find((c) => c.className === 'nav-jump-ring'), undefined, 'no ring while it asks');
  assert.equal(timers.length, 0, 'and no timer: a cancelled prompt leaves nothing running');
  assert.equal(stored.size, 0, 'nor any stamp');
  asks[0].go();
  const ring = doc.body.children.find((c) => c.className === 'nav-jump-ring');
  assert.ok(ring, 'the transfer ring closes over the town');
  assert.equal(ring.getAttribute('role'), 'status');
  assert.match(text(ring), /Jumping to 1835/);
  assert.equal(stored.has('chicago4d.transfer'), false, 'no stamp while the ring runs: a late timer must not age it');
  assert.equal(timers.at(-1).ms, RING_MS, `the ring runs ${RING_MS} ms`);
  assert.equal(jumpTo(DESTINATIONS[2], { doc }), false, 'one jump at a time');
  const before = Date.now();
  timers.at(-1).fn();
  assert.ok(stored.get('chicago4d.transfer') >= before, 'the Observatory\'s transfer stamp is written as the page goes, so the arrival starts on the ring\'s tail');
  assert.deepEqual(calls.at(-1), ['go', '../1835/'], 'then the destination page, which runs its own time-stream and landing');
  unmount(panel);
  assert.equal(panel.children.length, 0);
}

// T-4935: every 1893 district is offered from the fair and from each of the others, and each offers the fair.
{
  const places = ['1893', '1893_downtown', '1893_englewood', '1893_stock_yards', '1893_ashland', '1893_north_side'];
  for (const from of places) {
    const doc = fakeDoc(), panel = doc.createElement('div');
    mount(panel, { scene: { id: from, target_date: '1893-07-01' }, actions: {} },
      { doc, storage: { setItem() {} }, wait() {}, go() {} });
    const to = walk(panel).filter((el) => el.className.includes('nav-district') && el.href).map((el) => el.dataset.scene);
    assert.deepEqual([...to].sort(), places.filter((id) => id !== from).sort(), `the 1893 places offered from ${from}`);
  }
}

// A district link keeps one HERE, uses its own anchor and keeps the visitor's day.
for (const [from, to, label, anchor] of [
  ['1893', '1893_downtown', 'Downtown Chicago', 'congress_alley_elevated_approach'],
  ['1893_downtown', '1893', 'Jackson Park Fairgrounds', 'south_side_elevated_fair_approach'],
]) {
  const doc = fakeDoc();
  const panel = doc.createElement('div');
  const stored = new Map();
  const timers = [];
  const landed = [];
  const asked = [];
  mount(panel, { scene: { id: from, target_date: '1893-10-09' }, actions: {
    jumpPose() { assert.fail('the district link should use its destination anchor'); },
    confirmJump(to, go) { asked.push({ to, go }); },
  } }, { doc, storage: { setItem: (key, value) => stored.set(key, value) },
    wait: fn => timers.push(fn), go: href => landed.push(href) });
  const entries = walk(panel);
  const peer = entries.find(el => el.className.includes('nav-district'));
  assert.equal(panel.children[0], peer);
  assert.equal(peer.dataset.scene, to);
  const currentCards = entries.filter(el => el.getAttribute('aria-current') === 'page');
  assert.equal(currentCards.length, 1);
  assert.equal(currentCards[0].dataset.year, '1893');
  assert.ok(text(currentCards[0]).includes(from === '1893' ? 'Jackson Park Fairgrounds' : 'Downtown Chicago'));
  assert.match(text(currentCards[0]), /9 October 1893/);
  assert.equal(entries.filter(el => el.className.split(' ').includes('nav-key')).length, 1, 'Recall is the only signal-red key');
  assert.match(peer.href, /day=1893-10-09/);
  assert.ok(text(peer).includes(label) && text(peer).includes('Alley Elevated'));
  assert.deepEqual(entries.filter(el => el.className.split(' ').includes('nav-jump')).map(el => el.dataset.year),
    years);
  assert.equal(peer.click({ ctrlKey: true }).defaultPrevented, false);
  assert.equal(peer.click().defaultPrevented, true);
  assert.equal(asked[0].to.place, label);
  assert.equal(asked[0].to.district, true);
  assert.equal(asked[0].to.year, 1893);
  assert.equal(timers.length, 0);
  asked[0].go();
  assert.ok(text(doc.body).includes(`Jumping to ${label}`));
  timers[0]();
  const destination = new URL(landed[0], 'https://example.test/4d/walk/');
  assert.equal(destination.pathname, '/4d/walk/');
  assert.equal(destination.searchParams.get('year'), to);
  assert.equal(destination.searchParams.get('anchor'), anchor);
  assert.equal(destination.searchParams.get('day'), '1893-10-09');
  assert.equal(asked[0].to.when, '9 October 1893');
  assert.equal(destination.searchParams.has('moment'), false);
  assert.equal(stored.get('chicago4d.jumped'), to);
  unmount(panel);
}

// Escape (or Abort) during the ring stays put; reduced motion goes at once.
{
  const doc = fakeDoc();
  const gone = [];
  const timers = [];
  const kept = new Map();
  jumpTo(DESTINATIONS[0], { doc, reduced: false, go: (h) => gone.push(h), wait: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    cancel: (id) => { timers[id - 1].fn = null; }, storage: { setItem: (k, v) => kept.set(k, v) } });
  doc.key('Escape');
  assert.equal(timers[0].fn, null, 'Escape aborts the jump');
  assert.equal(kept.size, 0, 'an aborted jump leaves no transfer stamp');
  assert.equal(doc.body.children.length, 0, 'and takes the ring away');
  jumpTo(DESTINATIONS[0], { doc, reduced: false, go: (h) => gone.push(h), wait: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    cancel: (id) => { timers[id - 1].fn = null; }, storage: null });
  doc.body.children[0].children.find((c) => c.className === 'nav-jump-abort').click();
  assert.equal(timers[1].fn, null, 'so does Abort');
  jumpTo(DESTINATIONS.find(d => d.year === 1904), { doc, reduced: true, go: (h) => gone.push(h), wait: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    cancel: () => {}, storage: null });
  assert.equal(timers[2].ms, 0, 'reduced motion: no ring time, the page goes at once');
  timers[2].fn();
  assert.deepEqual(gone, ['../1904/']);
  assert.equal(doc.body.children.length, 1, 'keep the ring through navigation');
  doc.defaultView.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: true }));
  assert.equal(doc.body.children.length, 0, 'Back cannot restore the finished ring');
  jumpTo(DESTINATIONS[0], { doc, wait: () => 42, cancel: id => gone.push(id) });
  doc.defaultView.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: true }));
  assert.equal(gone.at(-1), 42, 'leaving during the ring cancels the pending timer');
  assert.equal(doc.body.children.length, 0);

}

// The plates exist, the stylesheet has the ring, its reduced-motion rule and the red key.
{
  const launch = readFileSync(path.join(web, 'portal/index.html'), 'utf8');
  const tiles = [...launch.matchAll(/class="year-tile" data-year="(\d{4})" data-index="\d+" data-date="([^"]+)" data-state="([^"]+)"/g)];
  assert.deepEqual(tiles.map(([, year, date, state]) => [year, date, state]),
    DESTINATIONS.map(d => [String(d.year), d.date.replace(/-/g, '.'), 'OPEN']));
  for (const d of DESTINATIONS) assert.ok(readFileSync(path.join(web, d.plate)).length > 1000, `${d.plate} is in the tree`);
  const css = readFileSync(path.join(web, 'css/navigator.css'), 'utf8');
  assert.match(css, /\.nav-jump-ring i \{[^}]*animation: nav-crossing 1\.2s/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{\s*\.nav-jump-ring, \.nav-jump-ring i \{ animation: none; \}/);
  assert.match(css, /\.nav-key[\s\S]*?background: var\(--signal/, 'the key is signal red');
  const main = readFileSync(path.join(web, 'js/main.js'), 'utf8');
  assert.match(main, /function confirmJump[\s\S]*?recallHome\.askJump\(to,[\s\S]*?if \(!to\.district[^\n]+jauntRuntime\.explore\(\);\s*go\(\);/, 'a year change ends the jaunt; a district transfer preserves it');
  // T-3893: the year chip opens the time navigator; its Other years opens Jump, focus into it (T-3671).
  assert.match(main, /getElementById\('year-badge'\)\?\.addEventListener\('click', \(\) => \{ api\.timeNav\?\.toggle\(\); \}\)/, 'the year chip opens the time navigator (T-3893)');
  assert.match(main, /year: \{ label: String\(CIVIL_YEAR \?\? YEAR\), open: \(\) => \{ void navigatorUi\?\.select\('jump', \{ focus: true \}\); \} \}/, 'its Other years opens Jump, focus into it (T-2626, T-3671)');
}


// ---- T-3669: same spot, another year ---------------------------------------------
{
  const doc = fakeDoc(); const panel = doc.createElement('div'); const calls = [], timers = [];
  mount(panel, { scene: { id: '1904' }, actions: { confirmJump: (to, go) => go(),
    jumpPose: () => ({ e: 1410.12, n: -3218.01, bearing: 265, pitch: 0, altitude: null, season: 'winter', hour: '09:00' }) } }, {
    doc, reduced: true, go: (href) => calls.push(href), wait: (fn) => { timers.push(fn); return 1; }, cancel: () => {},
    storage: { setItem() {} },
  });
  walk(panel).find((c) => String(c.className).split(' ').includes('nav-jump') && c.dataset.year === '1812').click();
  timers.at(-1)();
  const href = calls.at(-1);
  assert(href.startsWith('../1812/?moment=1&'), href);
  const q = new URLSearchParams(href.split('?')[1]);
  assert.deepEqual(['year', 'e', 'n', 'bearing', 'via', 'from', 'season', 'hour'].map((k) => q.get(k)),
    ['1812', '1410.12', '-3218.01', '265', 'jump', '1904', 'winter', '09:00'], 'the far year opens on the ground you stood on');
  const card = walk(panel).find((c) => c.dataset?.year === '1812' && c.tagName === 'A');
  assert.equal(card.href, '../1812/', 'the card itself stays a plain link (a modified click opens the page)');
  unmount(panel);
  // No pose (the page not ready, or a harness): the year's own start, as before.
  const panel2 = doc.createElement('div'); const calls2 = [], timers2 = [];
  mount(panel2, { scene: { id: '1904' }, actions: { jumpPose: () => null } }, {
    doc, reduced: true, go: (href) => calls2.push(href), wait: (fn) => { timers2.push(fn); return 1; }, cancel: () => {}, storage: null });
  walk(panel2).find((c) => c.dataset?.year === '1835' && c.tagName === 'A').click();
  timers2.at(-1)();
  assert.deepEqual(calls2, ['../1835/']);
  unmount(panel2);
}
{
  const main = readFileSync(path.join(web, 'js/main.js'), 'utf8');
  assert.match(main, /jumpPose: \(\) => \{/, 'the page hands Jump where you stand');
  assert.match(main, /nearestOpen\(sharedMoment\.e, sharedMoment\.n, ground\)/, 'a Jump moves to the nearest open ground, a shared link never');
}


// An empty downtown catalog (or its 404 equivalent) offers actual ways onward.
// A future walk, a loading catalog or another year keeps its normal Jaunts UI.
{
  const doc = fakeDoc();
  const root = doc.createElement('div');
  const scene = { id: '1893_downtown', target_date: '1893-10-09' };
  const calls = [];
  const actions = { goTo: () => calls.push('go'), roam: () => calls.push('roam'),
    confirm: to => calls.push(to), doc };
  root.append('Existing list');
  assert.equal(downtownChoices(root, scene, [{ id: 'walk' }], actions), false);
  assert.equal(downtownChoices(root, scene, null, actions), false);
  assert.equal(downtownChoices(root, { id: '1893' }, [], actions), false);
  assert.equal(text(root), 'Existing list');
  assert.equal(downtownChoices(root, scene, [], actions), true);
  const buttons = root.children[1].children;
  assert.deepEqual(buttons.map(text), ['Go to', 'Explore downtown', 'Return to fair']);
  assert.match(buttons[2].href, /year=1893&anchor=south_side_elevated_fair_approach&day=1893-10-09/);
  for (const item of buttons) item.click();
  assert.deepEqual(calls.slice(0, 2), ['go', 'roam']);
  assert.equal(calls[2].district, true);
  assert.equal(calls[2].date, scene.target_date);
}

// T-4813. Run the real pre-paint handoff on both observed routes, including
// a departure document reopened before the destination took over.
{
  const { runInNewContext } = await import('node:vm');
  const html = readFileSync(new URL('../renderers/web/index.html', import.meta.url), 'utf8');
  const script = html.match(/<script id="resume-departure">([\s\S]*?)<\/script>/)[1];
  assert.ok(html.indexOf('resume-departure') < html.indexOf('id="arrival-destination"'));
  for (const [from, year] of [['1893', '1871'], ['1871', '1904']]) {
    const src = 'https://example.org/4d/dev/' + from + '/?year=' + from;
    const baseURI = 'https://example.org/4d/dev/walk/';
    const target = '../' + year + '/?year=' + year + '&moment=1&e=3&n=4&from=' + from;
    const dest = new URL(target, baseURI).href;
    const store = new Map();
    const storage = { setItem: (k,v) => store.set(k,v), getItem: k => store.get(k), removeItem: k => store.delete(k) };
    const key = 'chicago4d.departure';
    const read = (href, type = 'reload') => {
      let result = href;
      runInNewContext(script, { URL, location: new URL(href), document: { baseURI }, sessionStorage: storage,
        performance: { getEntriesByType: () => [{ type }] },
        history: { replaceState: (_, __, next) => { result = next; } } });
      return result;
    };
    const doc = Object.assign(fakeDoc(), { location: new URL(src), baseURI });
    let fire;
    jumpTo({ year, href: target }, { doc, storage, reduced: false, wait: () => 1, cancel: () => {} });
    assert.ok(store.has(key));
    doc.key('Escape');
    assert.ok(!store.has(key), 'Abort cancels the trip');
    jumpTo({ year, href: target }, { doc, storage, reduced: false, go: h => assert.equal(h, target),
      wait: fn => { fire = fn; return 1; }, cancel: () => {} });
    const request = store.get(key);
    assert.equal(JSON.parse(request).to, dest);
    fire();
    assert.equal(read(src), dest, 'a reopened source takes the confirmed destination and pose');
    assert.equal(read(src), src, 'consume once');
    for (const [href, type] of [[src, 'back_forward'], [dest, 'navigate'], [baseURI, 'navigate']]) {
      store.set(key, request);
      assert.equal(read(href, type), href);
      assert.ok(!store.has(key));
    }
    for (const change of [{ at: Date.now() - 60000 }, { to: 'https://other.example/4d/dev/1812/' },
      { to: dest.replace('year=' + year, 'year=' + from) }]) {
      store.set(key, JSON.stringify({ ...JSON.parse(request), ...change }));
      assert.equal(read(src), src);
    }
  }
}
console.log('NAV JUMP PASS — six era cards, HERE on yours; same spot in the far year (T-3669); a pick runs the ring and the transfer stamp, then the page; Escape aborts; RECALL the one red key');
