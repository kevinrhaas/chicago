#!/usr/bin/env node
/**
 * capture_views.mjs — the web's side of a web-versus-Unreal comparison: one still per
 * scene anchor, with the exact camera of each, so make_shot.py can stand Unreal's
 * camera in the same place (T-3907 acceptance d).
 *
 *   node capture_views.mjs --year 1904 --out <dir> \
 *     [--anchors front=glessner_house,north_wall=glessner_tour_north_wall,...] \
 *     [--url https://dev.chicago.polecat.live/4d/dev/] [--settle 25] [--headless]
 *
 * It enters the town, hides the page's chrome and settles exactly as
 * export_web_slice.mjs does; the only addition is that it stands at each named anchor of
 * data/scenes/<year>.json in turn (the app's own `goTo`, which levels the view). Writes
 * `<view>/web.jpg` for each and `views.json`: position, direction, vertical and
 * horizontal field of view, the sun, the web build and the graphics adapter.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => {
  if (v.startsWith('--')) a.push([v.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : 'true']);
  return a;
}, []));
const { chromium } = createRequire(import.meta.url)(args.playwright || 'playwright');
const URL_BASE = args.url || 'https://dev.chicago.polecat.live/4d/dev/';
const YEAR = args.year || '1904';
const OUT = path.resolve(args.out || `web-views-${YEAR}`);
const SETTLE_S = Number(args.settle ?? 25);
// The three Glessner tour views the ticket names, and the front door for its
// "columns and arch read cleanly at the front door".
const VIEWS = (args.anchors || 'front=glessner_house,north_wall=glessner_tour_north_wall,great_arch=glessner_tour_arch,front_door=glessner_tour_door')
  .split(',').map((s) => { const [view, anchor] = s.split('='); return { view, anchor: anchor || view }; });
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ headless: args.headless === 'true', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  const u = new URL(URL_BASE);
  u.searchParams.set('year', YEAR);
  u.searchParams.set('keep-geometry', '1');
  u.searchParams.set('residency', '0');
  console.log('open', u.href);
  await page.goto(u.href);
  await page.waitForFunction(() => window.__chicago4d?.ready === true || window.__chicago4d?.error, null, { timeout: 900_000 });
  await page.waitForFunction(() => window.__chicago4d.welcome?.state === 'welcome', null, { timeout: 120_000 }).catch(() => {});
  await page.evaluate(() => {
    const a = window.__chicago4d;
    if (a.welcome?.state !== 'welcome') a.welcome.show?.();
    a.welcome.enter('spawn');
  });
  await page.addStyleTag({ content: 'body > *:not(canvas){visibility:hidden !important} canvas#view{visibility:visible !important}' });
  const build = await page.evaluate((base) => fetch(new URL('build.json', base)).then((r) => r.json()).catch(() => null), URL_BASE);
  const views = [];
  for (const { view, anchor } of VIEWS) {
    const went = await page.evaluate((id) => window.__chicago4d.goTo(id), anchor);
    if (!went) throw new Error(`no anchor ${anchor} in ${YEAR}`);
    console.log(`${view}: ${anchor}, settling ${SETTLE_S}s`);
    await page.waitForTimeout(SETTLE_S * 1000);
    await page.evaluate(() => {
      const a = window.__chicago4d;
      for (const v of Object.values(a)) {
        const o = v?.isObject3D ? v : v?.group?.isObject3D ? v.group : null;
        if (!o) continue; let r = o; while (r.parent) r = r.parent;
        if (r.isScene) { for (const c of r.children) if (['name-cards', 'traffic-cards'].includes(c.name)) c.visible = false; break; }
      }
    });
    await page.waitForTimeout(1500);
    fs.mkdirSync(path.join(OUT, view), { recursive: true });
    await page.screenshot({ path: path.join(OUT, view, 'web.jpg'), quality: 92 });
    const pose = await page.evaluate(() => {
      const a = window.__chicago4d, c = a.camera;
      const d = c.getWorldDirection(new c.position.constructor());
      const gl = document.createElement('canvas').getContext('webgl2');
      const dbg = gl?.getExtension('WEBGL_debug_renderer_info');
      return { position: c.position.toArray(), direction: d.toArray(), up: c.up.toArray(), fov: c.fov, aspect: c.aspect,
        hfovDeg: 2 * Math.atan(Math.tan(c.fov * Math.PI / 360) * c.aspect) * 180 / Math.PI,
        walker: a.walker?.state ? { e: a.walker.state.e, n: a.walker.state.n } : null,
        version: a.version, three: a.three, sun: a.world?.direction?.toArray?.() ?? null,
        sunElevationDeg: a.world?.sun?.elevationDeg ?? null,
        detail: a.detail?.level ?? a.quality?.level ?? null,
        problems: (a.problems ?? []).length,
        gpu: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : null };
    });
    views.push({ view, anchor, pose });
    console.log(view, JSON.stringify(pose));
  }
  fs.writeFileSync(path.join(OUT, 'views.json'), JSON.stringify({ schema: 'chicago4d-web-views/1', url: u.href, year: YEAR,
    build, size: [1600, 900], frame: 'renderer world: x=east, y=up, z=-north, metres', views, captured_at: new Date().toISOString() }, null, 2) + '\n');
} finally { await browser.close(); }
