#!/usr/bin/env node
// Capture matched camera poses across the published Places editor's views.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  url: { type: 'string' }, views: { type: 'string' }, output: { type: 'string' },
  viewport: { type: 'string', default: 'desktop' }, refurnished: { type: 'boolean' }, package: { type: 'string' },
} });
if (!values.url || !values.views || !values.output || !['desktop', 'phone', 'both'].includes(values.viewport)) {
  throw new Error('Use --url http://127.0.0.1:PORT/4d/places/SLUG/ --views poses.json --output new-directory [--viewport both] [--refurnished] [--package directory]');
}
const url = new URL(values.url);
if (url.protocol !== 'http:' || !['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname)) {
  throw new Error('Host the published Places copy on loopback for this walkthrough');
}
url.searchParams.set('signin', 'preview');
url.searchParams.set('look', 'drag');
const localPackage = values.package ? JSON.parse(await readFile(join(values.package, 'place.json'), 'utf8')) : null;
const views = JSON.parse(await readFile(values.views, 'utf8'));
const ids = new Set();
if (!Array.isArray(views) || !views.length) throw new Error('Add at least one named camera pose');
for (const pose of views) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(pose?.id ?? '') || ids.has(pose.id)
      || ![pose.local_e, pose.local_n, pose.yaw_deg, pose.pitch_deg].every(Number.isFinite)) {
    throw new Error('Each pose needs a unique id and finite local_e, local_n, yaw_deg and pitch_deg');
  }
  ids.add(pose.id);
}

const original = { mode: 'original', action: 'compare', label: 'Raw scan' };
const empty = { mode: 'empty', action: 'empty', label: 'Empty shell' };
const modes = values.refurnished ? [original,
  { mode: 'restored', action: 'restored', label: 'Restored' }, empty,
  { mode: 'refurnished', action: 'refurnished', label: 'Refurnished' },
] : [original, { mode: 'tidied', action: 'tidied', label: 'Tidied draft' }, empty];

function readPose() {
  const { walker, hud } = window.__chicago4d;
  const { e: east, n: north, y: eye } = walker.enu;
  return { east, north, eye, yaw: walker.bearingDeg, pitch: walker.state.pitch * 180 / Math.PI,
    fov: hud.settings.fov };
}

function matchesCamera(a, b) {
  const headingChange = Math.abs(((a.yaw - b.yaw + 540) % 360) - 180);
  return Math.hypot(a.east - b.east, a.north - b.north, a.eye - b.eye) < 0.005
    && headingChange < 0.01 && Math.abs(a.pitch - b.pitch) < 0.01 && a.fov === b.fov;
}

// Register exact repository asset URLs before signing in starts the viewer's model loads.
async function serveLocalAssets(page) {
  if (!localPackage) return;
  const { slug, manifest, modelBase, reviewBase } = await page.locator('meta[name="c4d-place"]').evaluate((meta) => ({
    slug: meta.dataset.slug, manifest: new URL(meta.content, document.baseURI).href,
    modelBase: meta.dataset.modelBase, reviewBase: meta.dataset.reviewBase,
  }));
  if (!modelBase && !reviewBase) return;
  const expectedBase = /^https:\/\/raw\.githubusercontent\.com\/kevinrhaas\/chicago\/[a-f0-9]{40}\/chicago\/4d\/places\/packages\/([a-z0-9-]+)\/$/;
  for (const base of [modelBase, reviewBase].filter(Boolean)) {
    if (expectedBase.exec(base)?.[1] !== slug) throw new Error('Invalid pinned Places asset URL for ' + slug);
  }
  if (new URL(manifest).origin !== url.origin || (modelBase && reviewBase && modelBase !== reviewBase)) {
    throw new Error('Inconsistent publication URLs for ' + slug);
  }
  const response = await page.request.get(manifest, { maxRedirects: 0 });
  if (!response.ok()) throw new Error('Could not read the published place manifest for ' + slug);
  const published = await response.json();
  await response.dispose();
  const remoteModels = published.assetDelivery === 'repository';
  const remoteReview = published.cleanupReview && (remoteModels || published.cleanupReview.delivery === 'repository');
  if (published.slug !== slug || localPackage.slug !== slug || localPackage.version !== published.version
      || localPackage.assetDelivery !== published.assetDelivery
      || localPackage.source?.sha256 !== published.source?.sha256
      || localPackage.cleanup?.sha256 !== published.cleanup?.sha256
      || Boolean(modelBase) !== remoteModels || Boolean(reviewBase) !== Boolean(remoteReview)) {
    throw new Error('The local package does not match the published place for ' + slug);
  }
  const assets = [];
  if (modelBase) {
    assets.push([modelBase, published.model, localPackage.model, published.desktopParts, localPackage.desktopParts],
      [modelBase, published.mobileModel, localPackage.mobileModel]);
  }
  if (reviewBase) {
    assets.push([reviewBase, published.cleanupReview.model, localPackage.cleanupReview?.model,
      published.cleanupReview.parts, localPackage.cleanupReview?.parts]);
  }
  for (const [base, model, localName, parts, localParts] of assets) {
    const pin = parts ?? published.modelIntegrity?.[model];
    const local = localParts ?? localPackage.modelIntegrity?.[localName];
    const count = parts?.count ?? 1;
    if (model !== localName || !/^[a-z0-9][a-z0-9-]*\.glb$/.test(model)
        || !Number.isInteger(count) || (parts && count < 2) || count > 100 || count !== (localParts?.count ?? 1)
        || !Number.isSafeInteger(pin?.bytes) || pin.bytes < 1 || !/^[a-f0-9]{64}$/.test(pin.sha256)
        || local?.bytes !== pin.bytes || local.sha256 !== pin.sha256) {
      throw new Error('The local package does not match the published asset ' + model);
    }
    for (let index = 0; index < count; index++) {
      const filename = parts ? model + '.part-' + String(index).padStart(2, '0') : model;
      await page.route(base + filename, (route) => route.fulfill({
        path: join(values.package, filename), contentType: 'application/octet-stream',
        headers: { 'access-control-allow-origin': '*' },
      }));
    }
  }
}

function contactSheet(title, comparisons) {
  const heading = title.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const rows = comparisons.map(({ device, pose, frames }) => `
    <section>
      <h2>${pose.id.replaceAll('-', ' ')} · ${device}</h2>
      <div class="views">${frames.map(({ label, file }) => `
        <figure>
          <figcaption>${label}</figcaption>
          <a href="${file}"><img src="${file}" alt="${label}, ${pose.id}" loading="lazy"></a>
        </figure>`).join('')}
      </div>
    </section>`).join('');
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${heading} · Matched views</title>
<style>
  html { color-scheme: dark; }
  body { max-width: 88rem; margin: 2rem auto; padding: 0 1rem; font: 1rem system-ui, sans-serif; }
  section { margin: 2rem 0; }
  h2 { font-size: 1.15rem; text-transform: capitalize; }
  .views { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(10rem, 100%), 1fr)); gap: 0.7rem; }
  figure { margin: 0; }
  figcaption { margin-bottom: 0.4rem; font-weight: 600; }
  img { display: block; width: 100%; height: auto; }
</style>
<h1>${heading}</h1>
${rows}
</html>
`;
}

const client = process.env.PLAYWRIGHT_NODEJS_PATH
  ? await import(pathToFileURL(join(process.env.PLAYWRIGHT_NODEJS_PATH, 'index.mjs')).href)
  : await import('playwright');
const browser = await client.chromium.launch({
  executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
});
const comparisons = [];
const referenceCameras = new Map();
let place;
try {
  await mkdir(values.output);
  const devices = values.viewport === 'both' ? ['desktop', 'phone'] : [values.viewport];
  for (const device of devices) {
    const phone = device === 'phone';
    const viewport = phone ? { width: 390, height: 780 } : { width: 1280, height: 800 };
    const context = await browser.newContext({
      viewport, isMobile: phone, hasTouch: phone, locale: 'en-US',
    });
    try {
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto(url.href);
      await serveLocalAssets(page);
      await page.getByRole('button', { name: 'Continue with Google' }).click();
      await page.getByRole('button', { name: /^Enter / }).click({ timeout: 90000 });
      const published = await page.evaluate(() => {
        const { slug, title, source, cleanup, cleanupReview, modelIntegrity } = window.__chicago4d.record;
        const { reviewBase = null, modelBase } = document.querySelector('meta[name="c4d-place"]').dataset;
        const reviewSha256 = cleanupReview?.parts?.sha256 ?? modelIntegrity?.[cleanupReview?.model]?.sha256 ?? null;
        return { slug, title, reviewBase, ...(modelBase && { modelBase }), sourceSha256: source.sha256 ?? null,
          recipeSha256: cleanup?.sha256 ?? null, reviewSha256 };
      });
      if (place && JSON.stringify(published) !== JSON.stringify(place)) {
        throw new Error('The published place changed between the two viewports');
      }
      place = published;
      await page.locator('#year-badge').click();
      await page.getByRole('tab', { name: 'Edit place', exact: true }).click();
      const editor = page.locator('#nav-app-place-cleanup');
      for (const pose of views) {
        const frames = [];
        let baseline;
        for (const { mode, action, label } of modes) {
          const button = editor.locator(`[data-action="${action}"]`);
          if (await button.getAttribute('aria-pressed', { timeout: 90000 }) !== 'true') {
            await button.click({ timeout: 90000 });
          }
          await page.waitForFunction((action) => {
            const editor = document.getElementById('nav-app-place-cleanup');
            const button = editor.querySelector(`[data-action="${action}"]`);
            const replay = editor.querySelector('[data-action="replay"]');
            const workspace = editor.querySelector('.place-edit-workspace');
            return button?.getAttribute('aria-pressed') === 'true' && replay && !replay.disabled
              && workspace?.getAttribute('aria-busy') !== 'true';
          }, action, { timeout: 90000 });
          if (await editor.locator('[data-action="replay"]').textContent() !== 'Replay cleanup') {
            throw new Error('Could not open ' + mode + ' at ' + pose.id);
          }
          if (mode === 'original') {
            const stood = await page.evaluate((camera) => {
              const { terrain, walker } = window.__chicago4d;
              if (!Number.isFinite(terrain.walkHeight(camera.local_e, camera.local_n))) return false;
              walker.teleport(camera);
              return true;
            }, pose);
            if (!stood) throw new Error('Camera pose is outside the walkable floor: ' + pose.id);
            baseline = await page.evaluate(readPose);
            const reference = referenceCameras.get(pose.id);
            if (reference && !matchesCamera(baseline, reference)) {
              throw new Error(`The ${device} camera differs at ${pose.id} from ${JSON.stringify(reference)} to ${JSON.stringify(baseline)}`);
            }
            if (!reference) referenceCameras.set(pose.id, baseline);
          }
          // Let the selected scene reach the display before reading and capturing the camera.
          const sheet = await page.addStyleTag({ content: '#hud, #navigator, #nav-hint { visibility: hidden !important; }' });
          try {
            await page.evaluate(() => new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
            const camera = await page.evaluate(readPose);
            if (!matchesCamera(camera, baseline)) {
              throw new Error(`Camera moved at ${device}/${pose.id}/${mode} from ${JSON.stringify(baseline)} to ${JSON.stringify(camera)}`);
            }
            const file = `${device}-${pose.id}-${mode}.png`;
            await page.locator('#view').screenshot({ path: join(values.output, file) });
            frames.push({ mode, label, file, camera });
          } finally {
            await sheet.evaluate((element) => element.remove());
          }
        }
        comparisons.push({ device, viewport, pose, frames });
      }
      if (errors.length) throw new Error(errors.join('\n'));
      console.log(`${device} captured ${views.length} matched views across ${modes.map(({ label }) => label).join(', ')}`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
await writeFile(join(values.output, 'captures.json'), JSON.stringify({ version: 1, place, comparisons }, null, 2) + '\n');
await writeFile(join(values.output, 'index.html'), contactSheet(place.title, comparisons));
