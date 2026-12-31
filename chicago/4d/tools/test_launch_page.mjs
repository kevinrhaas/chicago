/**
 * test_launch_page.mjs — the launch page at /4d/ (T-3798).
 *
 *   node tools/test_launch_page.mjs            the System check's words (portal/launch-check.js) for every
 *                                              kind of computer, and the page itself: year tiles that
 *                                              are real links, each with its own Play here and cloud way in
 *                                              (T-3849), their stills on disk and small, the tools (music,
 *                                              settings, account), the classic console linked (check.sh
 *                                              runs this)
 *   node tools/test_launch_page.mjs --browser  the page served in its published shape, at 1280x800 and
 *                                              390x780: no page error, the check finishes by itself and
 *                                              gives a verdict, a tile click (or tap) selects and opens
 *                                              its ways in without moving anything, a second click or Play
 *                                              here launches, the cloud way in follows the player's rights
 *                                              (waitlist, or Play from the cloud), Settings writes the
 *                                              town's own keys, music
 *                                              remembers on/off, no sideways scroll on the phone; cloud
 *                                              play asks first (T-3884): the cost sheet, and a second ask
 *                                              when this computer plays well
 *                                              A site link /4d/#<year> arrives with that year chosen (T-3912);
 *                                              no public site page links straight into a year
 *   node tools/test_launch_page.mjs --browser --shots DIR
 *                                              also saves the cloud sheets at 1280x800 and 390x780
 *
 * No smoke part loads the front door, so the browser half is how a change to it is driven.
 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { createServer } from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(APP, 'renderers/web');
const PORTAL = path.join(WEB, 'portal');
const STILL_CAP_KB = 90;
// Teen playtest, 2026-12-05: in year order (the old 1835, 1904, 1812, 1871 read as a jumble).
const YEARS = ['1812', '1835', '1871', '1904'];
const FAIR_YEARS = ['1893', '1933'].filter((year) => fs.existsSync(path.join(APP, 'data/scenes', `${year}.json`)));
const ALL_YEARS = [...YEARS, ...FAIR_YEARS].sort(); // the owner, 2026-12-17: 1893 before 1904, all in date order
const fail = (m) => { console.error(`FAIL launch page: ${m}`); process.exit(1); };
const check = (ok, m) => { if (!ok) fail(m); };

// ---- The check's words -------------------------------------------------------------------
const lc = await import(pathToFileURL(path.join(PORTAL, 'launch-check.js')).href);
const { verdictFor, checkRows, gpuWords, networkWords, CLOUD_MIN_MBPS } = lc;
const strong = { score: 82, grade: 'good', detail: 'full', webgl2: true, mbps: 60 };
const weak = { score: 31, grade: 'low', detail: 'balanced', webgl2: true, mbps: 40 };
const poor = { score: 12, grade: 'poor', detail: 'light', webgl2: true, mbps: 40 };
const noCloud = { offered: false, ready: false }, cloudSoon = { offered: true, ready: false }, cloudOn = { offered: true, ready: true };

let v = verdictFor(strong, noCloud);
assert.equal(v.kind, 'ready'); assert.equal(v.title, 'Ready · Full detail'); assert.equal(v.cloud, false);
v = verdictFor({ ...strong, grade: 'peak', score: 95 }, cloudOn);
assert.equal(v.kind, 'ready'); assert.equal(v.cloud, false, 'a strong computer is never pushed to the cloud'); assert.match(v.advice, /at its best/);
const places = { places: true };
assert.equal(verdictFor({ ...strong, grade: 'peak', score: 95 }, cloudOn, '', places).advice,
  'This computer runs Places at its best. Explore here.');
const weakPlace = verdictFor(weak, cloudOn, '', places);
assert.equal(weakPlace.cloud, false);
assert.doesNotMatch(weakPlace.title + weakPlace.advice, /cloud|play|the town/i);
v = verdictFor(weak, noCloud);
assert.equal(v.kind, 'lower'); assert.equal(v.detail, 'balanced'); assert.match(v.title, /Balanced detail/); assert.doesNotMatch(v.advice, /cloud/i);
v = verdictFor(weak, cloudSoon);
assert.equal(v.cloud, true); assert.match(v.advice, /opening soon/);
v = verdictFor(poor, noCloud);
assert.equal(v.kind, 'lower'); assert.equal(v.detail, 'light'); assert.match(v.title, /Light detail/);
v = verdictFor(poor, cloudOn);
assert.equal(v.kind, 'cloud'); assert.equal(v.title, 'Cloud play recommended'); assert.match(v.advice, /Play from the cloud/);
v = verdictFor({ ...poor, mbps: CLOUD_MIN_MBPS - 1 }, cloudOn);
assert.equal(v.kind, 'lower', 'a slow link is never sent to the cloud'); assert.equal(v.cloud, false);
v = verdictFor({ ...strong, mbps: 2 }, noCloud);
assert.match(v.advice, /connection is slow/);
// T-4821. Four cores can score 40 without a working display.
const missingPrecision = verdictFor({ ...strong, score: 40, grade: 'fair', precision: false }, noCloud);
assert.equal(missingPrecision.kind, 'blocked');
assert.equal(missingPrecision.title, 'Graphics not ready');
assert.match(checkRows({ signals: { webgl2: false, precision: false } }).gpu, /precision unavailable/);
v = verdictFor({ ...strong, webgl2: false }, noCloud);
assert.equal(v.kind, 'blocked'); assert.match(v.advice, /Chrome, Edge, Firefox or Safari/);
v = verdictFor({ ...strong, webgl2: false }, cloudOn);
assert.equal(v.kind, 'blocked'); assert.equal(v.cloud, true);
v = verdictFor({ ...strong, software: true }, noCloud);
assert.equal(v.kind, 'lower', 'software drawing is never "ready", whatever the draw test scored'); assert.match(v.advice, /hardware acceleration/);
v = verdictFor({ ...strong, software: true }, cloudOn);
assert.equal(v.kind, 'cloud'); assert.match(v.advice, /or play from the cloud/i);
v = verdictFor(strong, noCloud, 'light');
assert.equal(v.detail, 'light'); assert.equal(v.title, 'Ready · Light detail'); assert.match(v.advice, /You chose Light detail/);
v = verdictFor(strong, noCloud, 'nonsense');
assert.equal(v.title, 'Ready · Full detail', 'an unknown chosen level falls back to the reading');

assert.equal(gpuWords('ANGLE (Intel, Intel(R) UHD Graphics 630 (0x00009BC5) Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'Intel UHD Graphics 630');
assert.equal(gpuWords('ANGLE Metal Renderer: Apple M2'), 'Apple M2');
assert.equal(gpuWords('NVIDIA GeForce RTX 3060/PCIe/SSE2'), 'NVIDIA GeForce RTX 3060');
assert.equal(gpuWords(''), 'not reported');
assert(gpuWords('X'.repeat(60)).length <= 34);
assert.equal(networkWords(NaN), 'not measured');
assert.equal(networkWords(3.24), '3.2 Mbps · slow');
assert.equal(networkWords(12), '12 Mbps · fine');
assert.equal(networkWords(40), '40 Mbps · fast');
assert.equal(networkWords(240), '240+ Mbps · fast');

let rows = checkRows({ signals: { webgl2: true, renderer: 'ANGLE (Intel, Intel(R) UHD Graphics 630 (0x00009BC5) Direct3D11 vs_5_0 ps_5_0, D3D11)', cores: 12, memoryGB: 8 } }, { mbps: 40, shared: true });
assert.deepEqual(rows, { gpu: 'Intel UHD Graphics 630 · shares system memory', cpu: '12 cores', memory: '8+ GB', network: '40 Mbps · fast' });
rows = checkRows({ signals: { webgl2: true, renderer: 'SwiftShader' }, why: 'software rasteriser' });
assert.match(rows.gpu, /software drawing/); assert.equal(rows.cpu, 'not reported'); assert.match(rows.memory, /not reported/);
rows = checkRows({ signals: {} });
assert.equal(rows.gpu, 'no 3D drawing in this browser');
console.log('PASS launch check words: ready, lower, cloud and blocked verdicts; chosen detail; slow links; graphics, memory and connection rows');

// ---- Cloud play asks first (T-3884) --------------------------------------------------------
const ask = await import(pathToFileURL(path.join(PORTAL, 'cloud-ask.js')).href);
const { hereNote, askModel, capable, langHere, ASK_WORDS } = ask;
assert.deepEqual(Object.keys(ASK_WORDS.es).sort(), Object.keys(ASK_WORDS.en).sort(), 'every English line of the cloud sheet has its Spanish');
assert.deepEqual(Object.keys(ASK_WORDS.es.note).sort(), Object.keys(ASK_WORDS.en.note).sort(), 'every Play here note has its Spanish');
const vReady = verdictFor(strong, cloudOn), vPeak = verdictFor({ ...strong, grade: 'peak', score: 95 }, cloudOn);
const vLower = verdictFor(weak, cloudOn), vPoor = verdictFor(poor, cloudOn), vPoorNo = verdictFor(poor, noCloud), vBlocked = verdictFor({ ...strong, webgl2: false }, cloudOn);
assert.equal(hereNote(null), 'On your computer · checking…');
assert.equal(hereNote(null, {}, 'en', { failed: true }), 'On your computer · not measured');
assert.equal(hereNote(vReady, strong), 'Runs well here · Full detail');
assert.equal(hereNote(vPeak, { ...strong, grade: 'peak' }), 'Runs at its best here · Full detail');
assert.equal(hereNote(vLower, weak), 'Playable here · Balanced detail');
assert.equal(hereNote(vPoor, poor), 'Will struggle here · Light detail');
assert.equal(hereNote(vPoorNo, poor), 'Will struggle here · Light detail', 'a poor computer without cloud play is told the same');
assert.equal(hereNote(vBlocked, {}), 'This browser cannot draw the town');
assert.equal(hereNote(vReady, strong, 'es'), 'Funciona bien aquí · detalle Completo');
assert.equal(hereNote(vReady, strong, 'xx'), 'Runs well here · Full detail', 'an unknown language reads English');
assert(capable(vReady) && capable(vPeak) && !capable(vLower) && !capable(vPoor) && !capable(vBlocked) && !capable(null));
let m = askModel({ device: null });
assert.equal(m.status, 'Cost · not free'); assert.match(m.text, /not free|Polecat team pays/); assert.match(m.text, /sad/); assert.match(m.device, /checking/);
m = askModel({ device: { score: 31, grade: 'Low', gpu: 'Intel UHD Graphics 630', verdict: vLower, reading: weak } });
assert.equal(m.lead, 'cloud', 'a weak computer leads with the cloud'); assert.equal(m.device, 'This computer · 31/100 · Low · Intel UHD Graphics 630'); assert.equal(m.deviceNote, 'Playable here · Balanced detail');
m = askModel({ device: { score: 82, grade: 'Good', gpu: 'Apple M2', verdict: vReady, reading: strong } });
assert.equal(m.lead, 'here', 'a good computer leads with Play here');
m = askModel({ step: 'again', device: { score: 82, grade: 'Good', gpu: 'Apple M2', verdict: vReady, reading: strong } });
assert.equal(m.status, 'This computer is good'); assert.equal(m.device, 'This computer · 82/100 · Good · Apple M2'); assert.equal(m.deviceNote, 'Runs well here · Full detail'); assert.match(m.text, /Full detail/); assert.equal(m.sub, 'Still want the cloud?'); assert.equal(m.cloud[0], 'Yes, use the cloud');
m = askModel({ step: 'again', lang: 'es', device: { score: 82, grade: 'Good', gpu: 'Apple M2', verdict: vReady, reading: strong } });
assert.equal(m.status, 'Esta computadora es buena'); assert.equal(m.device, 'Esta computadora · 82/100 · Bueno · Apple M2'); assert.equal(m.sub, '¿Todavía quieres la nube?');
assert.equal(langHere({ location: { search: '?lang=es' } }), 'es');
assert.equal(langHere({ location: { search: '' }, localStorage: { getItem: () => 'es' } }), 'es');
assert.equal(langHere({ location: { search: '' }, localStorage: { getItem: () => null }, navigator: { language: 'es-MX' } }), 'es');
assert.equal(langHere({ location: { search: '' }, localStorage: { getItem: () => null }, navigator: { language: 'en-US' } }), 'en');
console.log('PASS cloud play asks first: Play here notes for every verdict, the cost sheet, the second ask on a good computer, Spanish');

// ---- The page ----------------------------------------------------------------------------
const html = fs.readFileSync(path.join(PORTAL, 'index.html'), 'utf8');
const tiles = [...html.matchAll(/<div class="year-tile" data-year="(\d{4})"[^>]*>\s*<a class="tile-face" href="(\d{4})\/">([^]*?)<\/a>\s*(<div class="tile-depart"[^]*?<\/div>)\s*<\/div>/g)].map(([all, year, href, body, depart]) => [all, href, year, body, depart]);
check(tiles.length === ALL_YEARS.length, `expected ${ALL_YEARS.length} year tiles, found ${tiles.length}`);
check(tiles.map((t) => t[2]).join() === ALL_YEARS.join(), `tiles are ${tiles.map((t) => t[2]).join()}, expected ${ALL_YEARS.join()}`);
for (const [, href, year, body, depart] of tiles) {
  check(href === year, `${year}'s tile links to ${href}/`);
  // T-3849: the year comes first, and its two ways in are on the tile itself.
  check(depart.includes(`<a class="depart depart-here" href="${year}/">`) && /<b>Play here<\/b><small>On your computer[^<]*<\/small>/.test(depart), `${year}'s tile has no Play here saying it runs on this computer`);
  const cloud = /<button type="button" class="depart depart-cloud" data-mode="join">/.test(depart);
  check(cloud === YEARS.includes(year), `${year}'s tile has the wrong cloud availability`);
  check(body.includes(`walk/portal/stills/${year}-800.webp`), `${year}'s tile has no still`);
  for (const f of [`${year}.webp`, `${year}-800.webp`]) {
    const p = path.join(PORTAL, 'stills', f);
    check(fs.existsSync(p), `stills/${f} is missing`);
    const kb = fs.statSync(p).size / 1024;
    check(kb <= STILL_CAP_KB, `stills/${f} is ${kb.toFixed(0)} KB, over the ${STILL_CAP_KB} KB cap`);
  }
}
const usedStills = new Set(ALL_YEARS.flatMap((year) => [`${year}.webp`, `${year}-800.webp`]));
for (const f of fs.readdirSync(path.join(PORTAL, 'stills'))) check(f === 'SOURCES.md' || usedStills.has(f), `stills/${f} is shipped but no tile uses it`);
check(!/year-tile is-selected/.test(html) && /<body[^>]*data-selected=""/.test(html), 'a tile starts selected; the page opens on Chicago 4D with no year chosen');
// Teen playtest, 2026-12-05 ("CALIBRATING" made me think 1904 was broken): plain status words a
// teenager reads right, still in the page's terse machine voice; each tile keeps its badge.
check(!/LOCK NOMINAL|CALIBRATING|STANDING BY|LOCK CONFIRMED/.test(html + fs.readFileSync(path.join(PORTAL, 'launch.js'), 'utf8')), 'a control-room status word is back on the launch page');
for (const [tile, , year, body] of tiles) {
  const m = body.match(/<span class="tile-marker( nominal)?"><i aria-hidden="true"><\/i>([A-Z ]+)<\/span>/);
  const status = 'OPEN';
  const position = String(ALL_YEARS.indexOf(year) + 1).padStart(2, '0');
  check(m?.[2] === status && tile.includes(`data-index="${position}"`) && tile.includes(`data-state="${status}"`), `${year}'s tile has the wrong status badge or position`);
}
check(!/id="play"|id="play-cloud"/.test(html), 'a separate Play or cloud button is back above the years; the tiles carry them (T-3849)');
for (const id of ['music-toggle', 'settings-open', 'account-open', 'admin-open', 'check', 'check-meter', 'verdict-title', 'hero-verdict', 'settings', 'account', 'admin', 'launching', 's-skins', 'set-detail', 'set-lang', 'set-music', 'admin-body',
  'cloud-ask', 'cloud-ask-title', 'cloud-ask-status', 'cloud-ask-text', 'cloud-ask-sub', 'cloud-ask-device', 'cloud-ask-here', 'cloud-ask-go']) {
  check(html.includes(`id="${id}"`), `#${id} is missing`);
}
check((html.match(/<i><\/i>/g) || []).length === 20, 'the meter has twenty segments');
check(/<button[^>]*id="admin-open"[^>]*hidden/.test(html), 'the admin button starts hidden');
check(html.includes('href="console/"'), 'the classic console is not linked');
check(html.includes('<script type="module" src="walk/portal/launch.js"></script>'), 'launch.js is not loaded');
check(!/data-clips|portal\/clips/.test(html), 'the launch page names clips; it shows stills only');
check(!/\b(ai|gpu|webgl|three\.js|model)\b/i.test(html.replace(/<[^>]+>/g, ' ').replace(/content="[^"]*"/g, '')), 'the page sells technology in its words');
const js = fs.readFileSync(path.join(PORTAL, 'launch.js'), 'utf8');
check(js.includes("record: false"), 'the launch page sign-in must not record a year visit');
check(/MUSIC_KEY = 'chicago4d\.launch\.music'/.test(js), 'the music key changed');
check(js.includes("'chicago4d.settings'") && js.includes("'chicago.lang'"), 'Settings no longer write the town\'s own keys');
// T-3912 (owner, 2026-11-30: "everyone should go through the launcher"): no page of the public
// site links a visitor straight into a year; its year links are /4d/#<year>, which the launch page
// opens with that year chosen. Deep links that carry a place or a build (?anchor=, ?structure=…)
// stay: the launch page cannot hand those on, and they are the Technicians and Extend pages'
// demonstrations of the address; so do the Technicians "Links" reference's own "Try" examples.
check(js.includes('location.hash') && /choose\(asked, \{ now: true \}\)/.test(js), 'the launch page no longer opens the year a site link asked for (#<year>)');
{
  const SITE = path.resolve(APP, '../../site');
  const pages = [];
  const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!(dir === SITE && e.name === '4d')) walk(p); } else if (e.name.endsWith('.html')) pages.push(p);
  } };
  if (fs.existsSync(SITE)) walk(SITE);
  const straight = [];
  let toLauncher = 0;
  for (const p of pages) {
    let html = fs.readFileSync(p, 'utf8');
    if (p.endsWith(path.join('technicians', 'index.html'))) html = html.replace(/<p class="ex"><span>Try<\/span>.*?<\/p>/gs, '');
    for (const m of html.matchAll(/href="([^"]*)"/g)) {
      if (/(^|\/)4d\/(dev\/)?\d{4}\/$/.test(m[1])) straight.push(`${path.relative(SITE, p)} → ${m[1]}`);
      if (/(^|\/)4d\/#\d{4}$/.test(m[1])) toLauncher++;
    }
  }
  check(!straight.length, `the public site links straight into a year, not through the launch page: ${straight.slice(0, 6).join(' · ')}`);
  if (pages.length) check(toLauncher >= 4, `only ${toLauncher} site links reach a year through the launch page`);
  console.log(`PASS public site: ${pages.length} pages, ${toLauncher} year links all go through the launch page (#<year>), none straight into a year`);
}
// Owner, 2026-12-06 (teen playtest): a first look before any sign-in — the public site's reel,
// fetched only when asked, from the film list the site already serves.
{
  check(/id="watch-open"[^>]*hidden/.test(html) && html.includes('id="watch"') && html.includes('src="walk/portal/guest-film.js"'),
    'the launch page offers the guest film (button hidden until the film is known, its dialog, guest-film.js)');
  check(/<video id="watch-video"[^>]*preload="none"/.test(html), 'the guest film is fetched only when asked (preload="none")');
  const gf = fs.readFileSync(path.join(PORTAL, 'guest-film.js'), 'utf8');
  check(!/sign-in\.js|signInGate/.test(gf), 'the guest film never touches the sign-in');
  const { filmSrc } = await import(pathToFileURL(path.join(PORTAL, 'guest-film.js')).href).catch(() => ({}));
  if (filmSrc) {
    const films = { base: 'https://media.example/site/films/', localBase: '/site-films/', files: { reel: 'reel.abc.mp4' } };
    check(filmSrc(films, 'reel', 'chicago.polecat.live', 'https:') === 'https://media.example/site/films/reel.abc.mp4', 'the reel comes from the media host');
    check(filmSrc(films, 'reel', 'localhost', 'http:') === '/site-films/reel.abc.mp4', 'and from /site-films/ locally');
    check(filmSrc({ files: {} }) === null && filmSrc(null) === null, 'no film list, no button');
  }
  console.log('PASS launch page: a 1-minute guest film before any sign-in, fetched only when asked');
}
console.log(`PASS launch page: ${tiles.length} year tiles with stills, launch actions, status, tools, check, dialogs and a classic console link`);

// ---- In a browser ------------------------------------------------------------------------
if (process.argv.includes('--browser')) {
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
    '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };
  const server = createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const year = rel.match(/^\/(\d{4})\/$/);
    if (year) { res.writeHead(200, { 'content-type': 'text/html' }); res.end(`<!doctype html><title>${year[1]}</title><p id="arrived">${year[1]}</p>`); return; }
    const file = rel === '/' ? path.join(PORTAL, 'index.html') : rel.startsWith('/walk/') ? path.join(WEB, rel.slice(6)) : null;
    try { const body = fs.readFileSync(file); res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); res.end(body); }
    catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  let ns;
  try { ns = await import('playwright'); } catch { ns = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.js')); }
  const { chromium } = ns.chromium ? ns : ns.default;
  const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--enable-unsafe-swiftshader'] });
  try {
    for (const [name, viewport, phone] of [['desktop', { width: 1280, height: 800 }, false], ['phone', { width: 390, height: 780 }, true]]) {
      const ctx = await browser.newContext({ viewport, isMobile: phone, hasTouch: phone, serviceWorkers: 'block' });
      // The launch music's element is made in the module; keep a handle on it for the pause check.
      await ctx.addInitScript(() => { const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { if (this instanceof HTMLAudioElement) window.__launchAudio = this; return play.call(this); }; });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.goto(base);
      await page.waitForFunction(() => document.getElementById('check').dataset.state === 'done', null, { timeout: 60000 });
      const read = await page.evaluate(() => ({
        verdict: document.getElementById('verdict-title').textContent,
        kind: document.getElementById('check').dataset.verdict || '',
        phase: document.getElementById('check-phase').textContent,
        rows: [...document.querySelectorAll('.check-log li')].map((li) => li.classList.contains('is-read')),
        lit: document.querySelectorAll('.check-meter i.on').length,
        chip: document.getElementById('hero-verdict-text').textContent,
        sideways: document.documentElement.scrollWidth - innerWidth,
        tilesShown: [...document.querySelectorAll('.year-tile')].filter((t) => t.getBoundingClientRect().width > 40).length,
      }));
      check(read.phase === 'COMPLETE' || read.phase === 'NO READING', `${name}: the check ended at ${read.phase}`);
      if (read.phase === 'COMPLETE') {
        check(['ready', 'lower', 'cloud', 'blocked'].includes(read.kind), `${name}: verdict kind ${read.kind}`);
        check(read.rows.every(Boolean), `${name}: not every row was read`);
        check(read.chip === read.verdict, `${name}: the hero chip says "${read.chip}", the check says "${read.verdict}"`);
      }
      check(read.sideways <= 1, `${name}: the page scrolls sideways by ${read.sideways}px`);
      check(read.tilesShown === ALL_YEARS.length, `${name}: ${read.tilesShown} tiles shown`);
      const sizes = await page.locator('.year-tile').evaluateAll((tiles) => tiles.map((tile) => {
        const { left, width, height } = tile.getBoundingClientRect();
        return { year: tile.dataset.year, left, width, height };
      }));
      const columns = new Set(sizes.map(({ left }) => Math.round(left))).size;
      const widths = sizes.map(({ width }) => width);
      const heights = sizes.map(({ height }) => height);
      check(columns === (phone ? 2 : 4) && Math.max(...widths) - Math.min(...widths) <= 1
        && Math.max(...heights) - Math.min(...heights) <= 1, `${name}: year tiles do not share the expected grid (${JSON.stringify(sizes)})`);
      console.log(`${name} year grid: ${columns} columns, ${sizes.length} tiles at ${sizes[0].width} × ${sizes[0].height} px`);
      // No year is chosen at first, and no tile shows its ways in.
      const hero = () => page.evaluate(() => ({ year: document.getElementById('hero-year').textContent,
        state: document.getElementById('hero-state').textContent,
        selected: document.querySelectorAll('.year-tile.is-selected').length,
        open: [...document.querySelectorAll('.year-tile')].filter((t) => getComputedStyle(t.querySelector('.tile-depart')).visibility === 'visible').map((t) => t.dataset.year).join() }));
      assert.deepEqual(await hero(), { year: 'Chicago 4D', state: 'PICK A YEAR', selected: 0, open: '' }, `${name}: the page opens on no year`);
      const railAt = () => page.evaluate(() => [...document.querySelectorAll('.year-tile')].map((t) => { const r = t.getBoundingClientRect(); return `${Math.round(r.top + scrollY)}:${Math.round(r.height)}`; }).join());
      const railBox = await railAt();
      // The top of a tile's face: its ways in rise in its lower part.
      const face = (year) => page.locator(`.year-tile[data-year="${year}"] .tile-face`);
      const press = (year) => (phone ? face(year).tap({ position: { x: 30, y: 20 } }) : face(year).click({ position: { x: 30, y: 20 } }));
      if (!phone) {
        // A resting mouse fades only the backdrop; the words stay, and (teen playtest, 2026-12-05)
        // no way in rises under it: Play here under the pointer made one computer's first click
        // launch while another's only chose the year.
        await page.locator('.year-tile[data-year="1812"]').hover();
        await page.waitForTimeout(500);
        check((await hero()).year === 'Chicago 4D', `${name}: hovering a tile changed the hero's words`);
        check((await hero()).open === '', `${name}: hovering 1812 opened "${(await hero()).open}"`);
        check(await page.evaluate(() => document.querySelector('.backdrop-still.is-on')?.getAttribute('src')?.endsWith('/1812.webp')), `${name}: hovering 1812 did not fade its still in`);
        // The first click anywhere on a tile only chooses it, even low on the tile where Play here
        // will rise, after the mouse has rested there.
        const low = page.locator('.year-tile[data-year="1871"] .tile-face');
        const lowBox = await low.boundingBox();
        await page.mouse.move(lowBox.x + lowBox.width / 2, lowBox.y + lowBox.height - 24);
        await page.waitForTimeout(500);
        await page.mouse.down();
        await page.mouse.up();
        await page.waitForTimeout(400);
        check(page.url() === base && (await hero()).selected === 1 && (await hero()).open === '1871', `${name}: a first click low on 1871 did not just choose it (${page.url()}, ${JSON.stringify(await hero())})`);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(400);
      }
      // First click (or tap) selects and opens the year's ways in; nothing moves, nothing launches.
      await press('1835');
      await page.waitForTimeout(600);
      if (!phone) { await page.mouse.move(640, 120); await page.waitForTimeout(300); }
      assert.deepEqual(await hero(), { year: '1835', state: 'OPEN', selected: 1, open: '1835' }, `${name}: selecting 1835`);
      check(page.url() === base, `${name}: the first ${phone ? 'tap' : 'click'} left the page`);
      check((await railAt()) === railBox, `${name}: choosing a year moved the tiles (${railBox} → ${await railAt()})`);
      const hereSays = await page.locator('.year-tile[data-year="1835"] .depart-here small').textContent();
      const heads = Object.values(ASK_WORDS.en.note).map((w) => w.split(' · ')[0]);
      check(heads.includes(hereSays.split(' · ')[0]) && !/checking/.test(hereSays), `${name}: Play here says "${hereSays}", not the check's recommendation`);
      if (!phone) {
        await page.keyboard.press('Escape');
        await page.waitForTimeout(600);
        check((await hero()).selected === 0 && (await hero()).year === 'Chicago 4D', `${name}: Escape did not go back to no year`);
        await press('1835');
        await page.waitForTimeout(600);
        await page.mouse.move(640, 120);
      }
      // Settings write the town's own keys.
      await page.locator('#settings-open').click();
      await page.locator('#set-detail').selectOption('light');
      await page.locator('#set-lang').selectOption('es');
      const keys = await page.evaluate(() => ({ town: JSON.parse(localStorage.getItem('chicago4d.settings') || '{}'), lang: localStorage.getItem('chicago.lang'),
        skins: document.querySelectorAll('#s-skins .skin-tile').length }));
      check(keys.town.detail === 'light', `${name}: Scene detail wrote ${JSON.stringify(keys.town)}`);
      check(keys.lang === 'es', `${name}: Language wrote ${keys.lang}`);
      check(keys.skins >= 4, `${name}: ${keys.skins} appearance tiles`);
      if (read.phase === 'COMPLETE') check((await page.locator('#verdict-title').textContent()).includes('Light'), `${name}: the verdict ignores the chosen detail`);
      await page.keyboard.press('Escape');
      // Music remembers on and off.
      await page.locator('#music-toggle').click();
      check(await page.evaluate(() => localStorage.getItem('chicago4d.launch.music')) === 'on', `${name}: music on not remembered`);
      check(await page.locator('#music-toggle').getAttribute('aria-pressed') === 'true', `${name}: music button not pressed`);
      // Kevin 2026-12-01: a phone pauses the page's music by itself; the page asks it back.
      const playing = await page.waitForFunction(() => window.__launchAudio && !window.__launchAudio.paused, null, { timeout: 15000 }).then(() => true, () => false);
      check(playing, `${name}: music did not start`);
      if (playing) {
        await page.evaluate(() => window.__launchAudio.pause());
        await page.waitForTimeout(1200);
        check(await page.evaluate(() => !window.__launchAudio.paused), `${name}: music paused by the device stayed stopped`);
      }
      await page.locator('#music-toggle').click();
      check(await page.evaluate(() => localStorage.getItem('chicago4d.launch.music')) === 'off', `${name}: music off not remembered`);
      // T-3797, T-3849: every year carries the cloud way in; signed out, it is the waitlist, and asks for a sign-in.
      const cloud = page.locator('.year-tile[data-year="1835"] .depart-cloud');
      check(await cloud.isVisible(), `${name}: the chosen year's cloud way in is hidden`);
      check(await cloud.locator('b').textContent() === 'Join the cloud waitlist', `${name}: signed out, the cloud way in is not the waitlist`);
      await cloud.click();
      await page.waitForFunction(() => document.getElementById('account').open, null, { timeout: 15000 });
      await page.keyboard.press('Escape');
      // The account sheet opens; off the live hosts it says sign-in is off here.
      await page.locator('#account-open').click();
      await page.waitForFunction(() => /Sign-in is off/.test(document.getElementById('account-note').textContent), null, { timeout: 15000 });
      await page.keyboard.press('Escape');
      // The second press on the chosen year plays here (desktop); on the phone, Play here does.
      if (phone) await page.locator('.year-tile[data-year="1835"] .depart-here').tap(); else await press('1835');
      await page.waitForURL(`${base}1835/`, { timeout: 10000 });
      check(!errors.length, `${name}: page errors: ${errors.join(' | ')}`);
      for (const year of FAIR_YEARS) {
        await page.goto(base);
        await press(year);
        await page.waitForFunction((value) => document.body.dataset.selected === value, year);
        assert.deepEqual(await hero(), { year, state: 'OPEN', selected: 1, open: year }, `${name}: selecting ${year}`);
        const card = page.locator(`.year-tile[data-year="${year}"]`);
        await page.waitForFunction(y => getComputedStyle(document.querySelector('.year-tile[data-year="' + y + '"] .tile-marker')).opacity === '0', year);
        const marker = await card.locator('.tile-marker').evaluate((element) => ({ text: element.textContent.trim(), opacity: getComputedStyle(element).opacity }));
        assert.deepEqual(marker, { text: 'OPEN', opacity: '0' }, `${name}: ${year} moves its status to the hero when selected`);
        check(await card.evaluate((tile) => getComputedStyle(tile).getPropertyValue('--depart-h').trim()) === '54px', `${name}: ${year} lost its single-action spacing`);
        if (phone) await card.locator('.depart-here').tap();
        else await card.locator('.depart-here').click();
        await page.waitForURL(new URL(`${year}/`, base).href);
        check((await page.locator('#arrived').textContent()) === year, `${name}: ${year} did not open its own door`);
      }
      console.log(`PASS launch page in the browser, ${name}: check ${read.phase.toLowerCase()} (${read.verdict}), launch actions, fair status and links, settings, music, account`);
      await ctx.close();
    }
    // Teen playtest, 2026-12-05: on a phone (360 and 390 px) the header fits — Sign in was cut off
    // at the right edge — and the years fit in about one screen, not three. The owner, 2026-12-18,
    // chose strict date order on phones too ("Strict date order everywhere"), so 1893 comes before
    // 1904 and 1904 may sit below the first screen: what must fit is the first four tiles in order.
    for (const width of [360, 390]) {
      const c = await browser.newContext({ viewport: { width, height: 780 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
      const p = await c.newPage();
      await p.goto(base);
      await p.waitForTimeout(400);
      const fit = await p.evaluate(() => {
        const r = (s) => document.querySelector(s).getBoundingClientRect();
        const tiles = [...document.querySelectorAll('.year-tile')].slice(0, 4).map((t) => t.getBoundingClientRect());
        return { account: Math.round(r('#account-open').right), brand: Math.round(r('.brand').right), tools: Math.round(r('.topbar-tools').left),
          rail: Math.round(Math.max(...tiles.map((t) => t.bottom)) - Math.min(...tiles.map((t) => t.top))), wide: document.documentElement.scrollWidth - innerWidth,
          bottom: Math.round(Math.max(...tiles.map((t) => t.bottom))) };
      });
      check(fit.account <= width && fit.brand <= fit.tools && fit.wide <= 1, `${width} px: the header does not fit (${JSON.stringify(fit)})`);
      check(fit.rail <= 780 * 0.6, `${width} px: the first four years take ${fit.rail} px, more than about half a screen`);
      check(fit.bottom <= 780, `${width} px: the fourth year ends at ${fit.bottom} px, below the first screen (780)`);
      await c.close();
    }
    console.log('PASS launch page in the browser, phone widths: the header fits at 360 and 390 px, and the first four years show on the first screen');
    // T-3912: a site link (/4d/#1904) arrives with that year chosen and its ways in open, nothing
    // launched, and the hash gone from the address.
    for (const [name, viewport, phone] of [['desktop', { width: 1280, height: 800 }, false], ['phone', { width: 390, height: 780 }, true]]) {
      const c = await browser.newContext({ viewport, isMobile: phone, hasTouch: phone, serviceWorkers: 'block' });
      const page = await c.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.goto(`${base}#1904`);
      await page.waitForTimeout(800);
      const got = await page.evaluate(() => ({ year: document.getElementById('hero-year').textContent,
        state: document.getElementById('hero-state').textContent,
        selected: [...document.querySelectorAll('.year-tile.is-selected')].map((t) => t.dataset.year).join(),
        open: [...document.querySelectorAll('.year-tile')].filter((t) => getComputedStyle(t.querySelector('.tile-depart')).visibility === 'visible').map((t) => t.dataset.year).join(),
        still: document.querySelector('.backdrop-still.is-on')?.getAttribute('src') || '', veil: !document.getElementById('launching').hidden }));
      check(got.year === '1904' && got.state === 'OPEN' && got.selected === '1904' && got.open === '1904' && !got.veil, `${name}: /4d/#1904 opened ${JSON.stringify(got)}`);
      check(got.still.endsWith('/1904.webp'), `${name}: /4d/#1904 shows the still ${got.still}`);
      check(page.url() === base, `${name}: the address kept the year (${page.url()})`);
      await page.goto('about:blank');
      await page.goto(`${base}#1999`);
      await page.waitForTimeout(300);
      check(await page.evaluate(() => document.querySelectorAll('.year-tile.is-selected').length) === 0, `${name}: an unknown #year chose a tile`);
      check(!errors.length, `${name} #year: page errors: ${errors.join(' | ')}`);
      if (process.argv.includes('--shots')) {
        const dir = process.argv[process.argv.indexOf('--shots') + 1];
        fs.mkdirSync(dir, { recursive: true });
        await page.goto('about:blank');
        await page.goto(`${base}#1904`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: path.join(dir, `site-link-1904-${name}.png`) });
      }
      console.log(`PASS launch page in the browser, ${name}: a site link /4d/#1904 arrives with 1904 chosen, its ways in open, nothing launched, the hash dropped`);
      await c.close();
    }
    // A player with cloud play (sign-in and rights stood in for): every year offers Play from the cloud.
    const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    const signedInFixture = `export const gateMode = () => 'on';
      export const recordSignedInVisitor = async () => true;
      export async function signedInUser() {
        return { account: { uid: 't', email: 'player@example.com', name: 'Test player', method: 'google', idToken: async () => 'x' } };
      }
      export async function signInGate() { return {}; }`;
    await ctx.route('**/walk/js/sign-in.js', r => r.fulfill({ contentType: 'text/javascript', body: signedInFixture }));
    await ctx.route('**/walk/portal/launch-access.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export async function myRights() { return { rights: ["cloud"], waiting: false, cloudReady: true }; }' }));
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(base);
    await page.waitForFunction(() => document.getElementById('account-open').classList.contains('is-in'), null, { timeout: 20000 });
    const words = await page.evaluate(() => [...document.querySelectorAll('.year-tile .depart-cloud')].map((b) => `${b.dataset.mode}:${b.querySelector('b').textContent}`));
    check(words.length === 4 && words.every((w) => w === 'play:Play from the cloud'), `with cloud play the tiles say ${words.join(' | ')}`);
    // T-3884: Play from the cloud asks first; closing it starts nothing.
    await page.waitForFunction(() => document.getElementById('check').dataset.state === 'done', null, { timeout: 60000 });
    const tile1835 = page.locator('.year-tile[data-year="1835"]');
    await tile1835.locator('.tile-face').tap({ position: { x: 30, y: 20 } });
    await page.waitForTimeout(500);
    await tile1835.locator('.depart-cloud').tap();
    await page.waitForFunction(() => document.getElementById('cloud-ask').open, null, { timeout: 5000 });
    const sheet = () => page.evaluate(() => ({ step: document.getElementById('cloud-ask').dataset.step, status: document.getElementById('cloud-ask-status').textContent,
      text: document.getElementById('cloud-ask-text').textContent, device: document.getElementById('cloud-ask-device').textContent, veil: !document.getElementById('launching').hidden }));
    let sh = await sheet();
    check(sh.step === 'cost' && /COST · NOT FREE/i.test(sh.status) && /Polecat team/.test(sh.text) && /This computer · \d+\/100/.test(sh.device), `the cost sheet reads ${JSON.stringify(sh)}`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    sh = await sheet();
    check(!(await page.evaluate(() => document.getElementById('cloud-ask').open)) && !sh.veil && page.url() === base, 'closing the cloud sheet still started something');
    check(!errors.length, `cloud player: page errors: ${errors.join(' | ')}`);
    console.log('PASS launch page in the browser, cloud player: the four cloud buttons ask first and closing the cost sheet starts nothing');
    await ctx.close();

    // A good computer (its profile stood in): the sheet leads with Play here and asks once more.
    const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
    if (shots) fs.mkdirSync(shots, { recursive: true });
    const STRONG_PROFILE = `export const CLASS_LABEL = {}; export const sharesSystemMemory = () => false;
      export async function profileDevice() { await new Promise((r) => setTimeout(r, 400)); return { cls: 'strong', why: '', choice: { detail: 'full' }, signals: { webgl2: true, renderer: 'ANGLE Metal Renderer: Apple M5 Max', cores: 18, memoryGB: 8 } }; }
      export function scoreProfile() { return { score: 91, grade: { id: 'peak', label: 'Peak' } }; }`;
    for (const [label, viewport, phone, lang, strongPc] of [
      ['desktop-strong', { width: 1280, height: 800 }, false, 'en', true], ['phone-strong', { width: 390, height: 780 }, true, 'en', true],
      ['desktop-weak', { width: 1280, height: 800 }, false, 'en', false], ['phone-weak', { width: 390, height: 780 }, true, 'en', false],
      ['desktop-strong-es', { width: 1280, height: 800 }, false, 'es', true]]) {
      if (!shots && label !== 'desktop-strong') continue;
      const c = await browser.newContext({ viewport, isMobile: phone, hasTouch: phone, serviceWorkers: 'block', deviceScaleFactor: shots && !phone ? 2 : undefined });
      await c.addInitScript((l) => { try { localStorage.setItem('chicago.lang', l); } catch { /* */ } }, lang);
      await c.route('**/walk/js/sign-in.js', r => r.fulfill({ contentType: 'text/javascript', body: signedInFixture }));
      await c.route('**/walk/portal/launch-access.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export async function myRights() { return { rights: ["cloud"], waiting: false, cloudReady: true }; }' }));
      if (strongPc) await c.route('**/walk/js/device-profile.js', (r) => r.fulfill({ contentType: 'text/javascript', body: STRONG_PROFILE }));
      const p = await c.newPage();
      const errs = [];
      p.on('pageerror', (e) => errs.push(String(e)));
      await p.goto(base);
      await p.waitForFunction(() => document.getElementById('check').dataset.state === 'done' && document.getElementById('account-open').classList.contains('is-in'), null, { timeout: 60000 });
      const t = p.locator('.year-tile[data-year="1904"]');
      if (phone) await t.locator('.tile-face').tap({ position: { x: 30, y: 20 } }); else await t.locator('.tile-face').click({ position: { x: 30, y: 20 } });
      await p.waitForTimeout(900);
      if (shots) await p.screenshot({ path: path.join(shots, `${label}-1-tile.png`) });
      await t.locator('.depart-cloud').click();
      await p.waitForFunction(() => document.getElementById('cloud-ask').open, null, { timeout: 5000 });
      await p.waitForTimeout(400);
      if (shots) await p.screenshot({ path: path.join(shots, `${label}-2-cost.png`) });
      const lead = await p.evaluate(() => document.querySelector('#cloud-ask .is-lead')?.id);
      await p.locator('#cloud-ask-go').click();
      await p.waitForTimeout(400);
      if (strongPc) {
        check(lead === 'cloud-ask-here', `${label}: a good computer's cost sheet leads with ${lead}`);
        const st = await p.evaluate(() => ({ open: document.getElementById('cloud-ask').open, step: document.getElementById('cloud-ask').dataset.step, status: document.getElementById('cloud-ask-status').textContent, device: document.getElementById('cloud-ask-device').textContent }));
        check(st.open && st.step === 'again' && (lang === 'es' ? /ES BUENA/i : /IS GOOD/i).test(st.status) && /91\/100/.test(st.device), `${label}: no second ask on a good computer (${JSON.stringify(st)})`);
        if (shots) await p.screenshot({ path: path.join(shots, `${label}-3-again.png`) });
        await p.locator('#cloud-ask-here').click();
        await p.waitForURL(`${base}1904/`, { timeout: 10000 });
      } else {
        check(!(await p.evaluate(() => document.getElementById('cloud-ask').open)), `${label}: a weak computer was asked twice`);
      }
      check(!errs.length, `${label}: page errors: ${errs.join(' | ')}`);
      await c.close();
    }
    console.log(`PASS launch page in the browser, cloud sheet: a good computer is told so and asked once more, Play here from the sheet plays here${shots ? `; shots in ${shots}` : ''}`);
  } finally { await browser.close(); server.close(); }
}
