/** Walk both published Places and exercise their editors on desktop and phone. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const site = fileURLToPath(new URL('../../../../site/', import.meta.url));
const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css',
  '.json': 'application/json', '.woff2': 'font/woff2', '.webp': 'image/webp', '.wasm': 'application/wasm' };
const server = createServer((req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    let file = path.resolve(site, '.' + pathname);
    if (!file.startsWith(site)) throw new Error('Outside site');
    if (statSync(file).isDirectory()) file = path.join(file, 'index.html');
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] ?? 'application/octet-stream',
      'Content-Length': statSync(file).size });
    createReadStream(file).pipe(res);
  } catch {
    res.writeHead(404).end();
  }
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
const routeStops = JSON.parse(readFileSync(new URL('../../places/packages/wine-store/cleanup-recipe.json', import.meta.url))).route;

async function walkReviewedRooms(page, stops = routeStops) {
  return page.evaluate(async (stops) => {
    const { walker, record } = window.__chicago4d;
    const { WALK } = await import(new URL('./js/walker.js', document.baseURI).href);
    const { east, north, cell, columns, rows, floor_mm: floor } = record.walk;
    const index = (e, n) => Math.floor((n - north) / cell) * columns + Math.floor((e - east) / cell);
    const spawn = index(record.spawn.local_e, record.spawn.local_n);
    const center = (i) => [east + (i % columns + 0.5) * cell,
      north + (Math.floor(i / columns) + 0.5) * cell];
    const parents = new Int32Array(floor.length).fill(-1);
    const queue = [spawn];
    parents[spawn] = spawn;
    for (let head = 0; head < queue.length; head++) {
      const from = queue[head];
      const col = from % columns;
      const row = Math.floor(from / columns);
      for (const [x, y] of [[col + 1, row], [col - 1, row], [col, row + 1], [col, row - 1]]) {
        if (x < 0 || x >= columns || y < 0 || y >= rows) continue;
        const to = y * columns + x;
        if (parents[to] !== -1 || floor[to] === null || Math.abs(floor[to] - floor[from]) > WALK.stepUp * 1000) continue;
        parents[to] = from;
        queue.push(to);
      }
    }

    const [e, n] = center(spawn);
    walker.teleport({ local_e: e, local_n: n, yaw_deg: 0 });
    function step(to) {
      const [east, north] = center(to);
      const dt = cell / WALK.speed;
      walker.update(dt, { forward: (north - walker.enu.n) / cell, strafe: (east - walker.enu.e) / cell,
        yawDelta: 0, pitchDelta: 0, clearLook() {} });
      if (Math.hypot(walker.enu.e - east, walker.enu.n - north) > 0.001) {
        throw new Error('Walk caught at ' + east + ', ' + north);
      }
    }
    const reached = [];
    for (const { name, at } of stops) {
      const target = index(...at);
      if (parents[target] < 0) throw new Error('Walk cannot reach ' + name);
      const path = [target];
      while (path.at(-1) !== spawn) path.push(parents[path.at(-1)]);
      for (const waypoint of path.slice(0, -1).reverse()) step(waypoint);
      reached.push(name);
      for (const waypoint of path.slice(1)) step(waypoint);
    }
    walker.teleport(record.spawn);
    return reached;
  }, stops);
}

async function walkIntoClearedFurnishing(page) {
  return page.evaluate(async () => {
    const { walker, record } = window.__chicago4d;
    const { shell_mm: shell, floor_mm: floor, east, north, cell, columns } = record.walk;
    if (!shell) return null;
    const { WALK } = await import(new URL('./js/walker.js', document.baseURI).href);
    const into = floor.findIndex((mm, i) => mm === null && Number.isFinite(shell[i]) && i % columns > 0
      && Number.isFinite(floor[i - 1]) && Math.abs(floor[i - 1] - shell[i]) <= WALK.stepUp * 1000);
    if (into === -1) throw new Error('The shell has no doorway or aisle opened by hiding furnishings');

    const before = { local_e: walker.enu.e, local_n: walker.enu.n, yaw_deg: walker.bearingDeg,
      pitch_deg: walker.state.pitch * 180 / Math.PI };
    const e = east + (into % columns + 0.5) * cell;
    const n = north + (Math.floor(into / columns) + 0.5) * cell;
    walker.teleport({ local_e: e - cell, local_n: n, yaw_deg: 0 });
    walker.update(cell / WALK.speed, { forward: 0, strafe: 1, yawDelta: 0, pitchDelta: 0, clearLook() {} });
    if (Math.hypot(walker.enu.e - e, walker.enu.n - n) > 0.001) {
      throw new Error('A hidden furnishing still blocks the walk');
    }
    return before;
  });
}

const isReview = (url) => /\/place-review\.glb(?:\.part-\d+)?$/.test(new URL(url).pathname);
const isFurniture = (url) => /\/places\/_furniture\/[^/]+\.glb$/.test(new URL(url).pathname);

function assetNames(file, parts) {
  assert.match(file, /^[a-z0-9][a-z0-9-]*\.glb$/);
  if (!parts) return [file];
  assert.ok(Number.isInteger(parts.count) && parts.count >= 2 && parts.count <= 100);
  return Array.from({ length: parts.count }, (_, i) => `${file}.part-${String(i).padStart(2, '0')}`);
}

async function serveRepositoryModels(page, slug) {
  assert.match(slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  const dir = `chicago/4d/places/packages/${slug}/`;
  const repository = new URL('../../../../', import.meta.url);
  const record = JSON.parse(readFileSync(new URL(dir + 'place.json', repository)));
  assert.equal(record.slug, slug);
  const { modelBase, reviewBase, localBase } = await page.locator('meta[name="c4d-place"]').evaluate((node) => ({
    modelBase: node.dataset.modelBase,
    reviewBase: node.dataset.reviewBase,
    localBase: new URL('.', new URL(node.content, document.baseURI)).href,
  }));
  const review = record.cleanupReview;
  const repositoryDelivery = record.assetDelivery === 'repository';
  assert.equal(!!modelBase, repositoryDelivery, 'the viewer follows the walkthrough delivery setting');
  assert.equal(!!reviewBase, !!review && (repositoryDelivery || review.delivery === 'repository'),
    'the viewer follows the original scan delivery setting');
  if (modelBase && reviewBase) assert.equal(modelBase, reviewBase, 'both scans come from the same immutable package');

  const replacements = new Map();
  const served = new Set();
  function urlsFor(file, base, parts) {
    const names = assetNames(file, base ? parts : null);
    const urls = names.map((name) => new URL(name, base ?? localBase).href);
    if (!base) return urls;
    const prefix = 'https://raw.githubusercontent.com/kevinrhaas/chicago/';
    const revision = base.slice(prefix.length, prefix.length + 40);
    assert.match(revision, /^[a-f0-9]{40}$/);
    assert.equal(base, `${prefix}${revision}/${dir}`, 'repository models pin the exact Place and commit');
    const files = names.map((name) => dir + name);
    const git = { cwd: fileURLToPath(repository), encoding: 'utf8' };
    const tracked = execFileSync('git', ['ls-tree', '-rz', '--name-only', revision, '--', ...files], git)
      .split('\0').filter(Boolean);
    assert.deepEqual(tracked.sort(), [...files].sort(), 'each fixture file exists at the published revision');
    execFileSync('git', ['diff', '--quiet', revision, '--', ...files], git);
    for (const [i, url] of urls.entries()) replacements.set(url, new URL(files[i], repository));
    return urls;
  }

  const scans = new Map([
    [record.model, urlsFor(record.model, modelBase, record.desktopParts)],
    [record.mobileModel, urlsFor(record.mobileModel, modelBase)],
  ]);
  const originals = review ? urlsFor(review.model, reviewBase, review.parts) : [];
  if (replacements.size) {
    // Feed the pinned checkout bytes at the exact URLs the viewer will fetch. The
    // viewer still assembles and verifies the published manifest's length and digest.
    await page.route((url) => replacements.has(url.href), async (route) => {
      const request = route.request();
      const url = request.url();
      assert.equal(request.method(), 'GET');
      await route.fulfill({ contentType: 'application/octet-stream', headers: { 'access-control-allow-origin': '*' },
        path: fileURLToPath(replacements.get(url)) });
      served.add(url);
    });
  }

  function assertLoaded(models, expected) {
    assert.ok(expected?.length, 'the selected asset has a published variant');
    for (const url of expected) {
      assert.ok(models.includes(url), `the browser requested ${url}`);
      if (replacements.has(url)) assert.ok(served.has(url), `the fixture served ${url} from the pinned checkout`);
    }
  }
  return {
    assertScan: (models, modelFile) => assertLoaded(models, scans.get(modelFile)),
    assertOriginal: (models) => assertLoaded(models, originals),
  };
}

const cameraPose = (page) => page.evaluate(() => {
  const { walker, hud } = window.__chicago4d;
  return [walker.enu.e, walker.enu.n, walker.bearingDeg, walker.state.pitch, hud.settings.fov];
});

async function observeScene(page) {
  await page.evaluate(() => {
    const renderer = window.__chicago4d.renderer;
    const render = renderer.render;
    window.__placesEditorProof = { render };
    renderer.render = function (scene, ...args) {
      window.__placesEditorProof.scene = scene;
      return render.call(this, scene, ...args);
    };
  });
}

async function exportDraft(page, editor) {
  const downloaded = page.waitForEvent('download');
  await editor.getByRole('button', { name: 'Export plan' }).click();
  return JSON.parse(readFileSync(await (await downloaded).path(), 'utf8'));
}

async function checkSharedFurniture(page, { comparison = false } = {}) {
  const editor = page.locator('#nav-app-place-cleanup');
  const button = (name) => editor.getByRole('button', { name, exact: true });
  const settled = () => editor.locator('.place-edit-workspace[aria-busy="false"]').waitFor();
  const countModels = (expected) => page.waitForFunction((count) => {
    const scene = window.__placesEditorProof.scene;
    if (!scene) return false;
    const visible = new Set();
    scene.traverseVisible((node) => {
      if (node.userData.placeObject?.startsWith('furniture-')
          && node.children.some((child) => child.userData.placeContactShadow)) visible.add(node.userData.placeObject);
    });
    return visible.size === count;
  }, expected);

  if (await button('Back to list').isVisible()) await button('Back to list').click();
  await button('Shared library').click();
  await editor.getByLabel('Category', { exact: true }).selectOption('Tables');
  await editor.getByRole('searchbox', { name: 'Find library furniture' }).fill('cafe');
  await button('Café table').click();
  const model = page.waitForResponse((response) => response.ok() && isFurniture(response.url()));
  await button('Add to room').click();
  assert.match((await model).url(), /\/cafe-table\.glb$/);
  await settled();
  await countModels(1);
  await editor.getByText('All walkthrough stops are reachable.', { exact: true }).waitFor();
  await button('Rotate counterclockwise 15°').click();
  assert.equal(await editor.getByRole('spinbutton', { name: 'Rotation (°)' }).inputValue(), '15');
  await editor.getByRole('checkbox', { name: 'Snap to grid' }).check();
  await settled();
  await button('Duplicate').click();
  await settled();
  await countModels(2);
  const plan = await exportDraft(page, editor);
  assert.equal(plan.placements.length, 2);
  const [first, second] = plan.placements;
  assert.ok(first.id !== second.id && first.catalogId === 'cafe-table' && second.catalogId === first.catalogId);
  assert.notDeepEqual(first.at, second.at);
  assert.equal(first.rotation, 15);
  assert.equal(second.rotation, first.rotation);
  const grounded = await page.evaluate((placements) => {
    const { walk } = window.__chicago4d.record;
    const nodes = new Map();
    window.__placesEditorProof.scene.traverseVisible((node) => nodes.set(node.userData.placeObject, node));
    return placements.every(({ id, at: [e, n], rotation }) => {
      const cell = Math.floor((n - walk.north) / walk.cell) * walk.columns + Math.floor((e - walk.east) / walk.cell);
      const node = nodes.get(id);
      return node && Number.isFinite(walk.shell_mm[cell])
        && Math.abs(node.position.y - walk.shell_mm[cell] / 1000) < 0.001
        && Math.hypot(node.position.x - e, node.position.z + n) < 0.001
        && Math.abs(node.rotation.y - rotation * Math.PI / 180) < 0.001;
    });
  }, plan.placements);
  assert.ok(grounded, 'both furniture instances use the exported pose and the shell floor');

  if (comparison) {
    const pose = await cameraPose(page);
    const demo = await page.evaluate(async () => {
      const meta = document.querySelector('meta[name="c4d-place"]');
      const source = new URL(meta.content, document.baseURI);
      const response = await fetch(new URL(meta.dataset.furnishedPlan, source));
      return response.json();
    });
    assert.equal(demo.placements.length, 7);
    for (const [label, count] of [['Compare with scan', 0], ['Restored', 0], ['Empty', 0],
      ['Refurnished', demo.placements.length], ['Tidied', 2]]) {
      await button(label).click();
      await settled();
      assert.equal(await button(label).getAttribute('aria-pressed'), 'true');
      await countModels(count);
      assert.deepEqual(await cameraPose(page), pose, label + ' holds the matched camera');
    }
    assert.deepEqual(await exportDraft(page, editor), plan, 'comparison preserves the visitor draft');
  }

  const arrangements = editor.getByText('Saved arrangements', { exact: true });
  await arrangements.click();
  await editor.getByLabel('Arrangement name').fill('Two café tables');
  await button('Save arrangement').click();
  await editor.getByText('Arrangement saved in this browser.').waitFor();
  await arrangements.click();
  await button('Remove furniture').click();
  await settled();
  await countModels(1);
  await button('Undo').click();
  await settled();
  await countModels(2);
  assert.deepEqual(await exportDraft(page, editor), plan, 'undo restores the same model IDs and poses');
  await button('Empty the room').click();
  await settled();
  await countModels(0);
  await arrangements.click();
  await editor.getByLabel('Available arrangements').selectOption('Two café tables');
  await button('Load').click();
  await settled();
  await countModels(2);
  assert.deepEqual(await exportDraft(page, editor), plan, 'loading restores the exact saved furniture poses');
}

async function checkCleanupEditor(page, models, assets) {
  const review = await page.evaluate(() => {
    const { cleanupReview, cleanup } = window.__chicago4d.record;
    return cleanupReview && { ...cleanupReview, recipePinned: cleanup?.sha256 };
  });
  assert.ok(review, 'the released Wine Store has editable scan layers');
  assert.ok(!models.some(isReview), 'the original scan loads only on demand');
  assert.ok(!models.some(isFurniture), 'library models load only when selected');
  const pose = async () => (await cameraPose(page)).slice(0, 3);
  const before = await pose();
  await observeScene(page);
  try {
    const editor = page.locator('#nav-app-place-cleanup');
    await page.locator('#year-badge').click();
    const originalAsset = page.waitForResponse((response) => response.ok() && isReview(response.url()));
    await page.getByRole('tab', { name: 'Edit place', exact: true }).click();
    await (await originalAsset).finished();
    await editor.getByRole('button', { name: 'Replay cleanup', exact: true }).waitFor();
    await editor.locator('.place-edit-workspace[aria-busy="false"]').waitFor();
    assets.assertOriginal(models);
    const chair = 'lounge-north-aisle-chair-right';
    const chairName = 'North lounge aisle armchair right';
    const chairAt = () => page.evaluate((id) => {
      let result;
      window.__placesEditorProof.scene?.traverseVisible((node) => {
        if (node.userData.placeObject === id) {
          const point = node.getWorldPosition(node.position.clone());
          result = [point.x, -point.z];
        }
      });
      return result;
    }, chair);
    const waitForChair = (e, n) => page.waitForFunction(({ id, e, n }) => {
      let found = false;
      window.__placesEditorProof.scene?.traverseVisible((node) => {
        if (node.userData.placeObject !== id) return;
        const point = node.getWorldPosition(node.position.clone());
        found = Math.abs(e - point.x) < 0.001 && Math.abs(n + point.z) < 0.001;
      });
      return found;
    }, { id: chair, e, n });
    const findObject = editor.getByRole('searchbox', { name: 'Find objects' });
    await findObject.fill(chairName);
    await editor.getByRole('button', { name: chairName, exact: true }).click();
    const compare = editor.getByRole('button', { name: 'Compare with scan' });
    await compare.click();
    await editor.getByText('Original scan', { exact: true }).waitFor();
    const original = await chairAt();
    assert.ok(original?.every(Number.isFinite));
    await compare.click();
    await editor.getByLabel('Treatment').selectOption('keep');
    await editor.getByRole('spinbutton', { name: 'East (m)' }).fill('0.24');
    await editor.getByRole('spinbutton', { name: 'North (m)' }).fill('0.12');
    await waitForChair(original[0] + 0.24, original[1] + 0.12);
    const heading = await page.evaluate((id) => {
      let orientation;
      window.__placesEditorProof.scene?.traverseVisible((node) => {
        if (node.userData.placeObject === id) orientation = node.getWorldQuaternion(node.quaternion.clone()).toArray();
      });
      return orientation;
    }, chair);
    assert.ok(heading?.every(Number.isFinite));
    const movedPose = await pose();
    await editor.getByRole('button', { name: 'Rotate counterclockwise 15°' }).click();
    await page.waitForFunction(({ id, heading }) => {
      let turned = false;
      window.__placesEditorProof.scene?.traverseVisible((node) => {
        if (node.userData.placeObject !== id) return;
        const after = node.getWorldQuaternion(node.quaternion.clone()).toArray();
        const dot = Math.abs(after.reduce((sum, value, i) => sum + value * heading[i], 0));
        turned ||= Math.abs(dot - Math.cos(Math.PI / 24)) < 0.0001;
      });
      return turned;
    }, { id: chair, heading });
    await editor.getByRole('button', { name: 'Undo', exact: true }).click();
    assert.equal(await editor.getByRole('spinbutton', { name: 'Rotation (°)' }).inputValue(), '0');

    const empty = editor.getByRole('button', { name: 'Empty', exact: true });
    await empty.click();
    await page.waitForFunction((id) => {
      let found = false;
      window.__placesEditorProof.scene?.traverseVisible((node) => { found ||= node.userData.placeObject === id; });
      return !found;
    }, chair);
    assert.deepEqual(await pose(), movedPose, 'comparing empty holds the camera');
    await editor.getByRole('button', { name: 'Tidied', exact: true }).click();
    await waitForChair(original[0] + 0.24, original[1] + 0.12);

    if (review.recipePinned) {
      await editor.getByText('Saved arrangements', { exact: true }).click();
      await editor.getByLabel('Arrangement name').fill('Front lounge test');
      await editor.getByRole('button', { name: 'Save arrangement' }).click();
      await editor.getByText('Arrangement saved in this browser.').waitFor();
      await editor.getByText('Saved arrangements', { exact: true }).click();
    }
    await editor.getByRole('button', { name: 'Hide temporarily' }).click();
    await page.waitForFunction((id) => {
      let found = false;
      window.__placesEditorProof.scene?.traverseVisible((node) => { found ||= node.userData.placeObject === id; });
      return !found;
    }, chair);
    await editor.getByRole('button', { name: 'Show object' }).click();
    await waitForChair(original[0] + 0.24, original[1] + 0.12);
    const back = editor.getByRole('button', { name: 'Back to list' });
    if (await back.isVisible()) await back.click();

    const floor = 'north-lounge-aisle-floor';
    const donor = 'north-lounge-window-floor';
    if (review.surfaces?.length) {
      await editor.getByRole('button', { name: 'Surfaces', exact: true }).click();
      await editor.getByRole('searchbox', { name: 'Find surfaces' }).fill('North lounge aisle floor');
      await editor.getByRole('button', { name: 'North lounge aisle floor', exact: true }).click();
      await editor.getByLabel('Photo texture').selectOption(donor);
      await editor.getByLabel('Tint').fill('#c9b28d');
      await page.waitForFunction(({ floor, donor }) => {
        const scene = window.__placesEditorProof.scene;
        const patch = (id) => scene?.getObjectByName('place-surface-' + id)?.material;
        const styled = patch(floor), source = patch(donor);
        return styled?.map && styled.map === source?.map && styled.color.getHexString() === 'c9b28d';
      }, { floor, donor });
    }

    const downloaded = page.waitForEvent('download');
    await editor.getByRole('button', { name: 'Export plan' }).click();
    const plan = JSON.parse(readFileSync(await (await downloaded).path(), 'utf8'));
    assert.equal(plan.sourceSha256, await page.evaluate(() => window.__chicago4d.record.source.sha256));
    assert.equal(plan.recipeSha256, review.recipePinned);
    assert.equal(plan.decisions[chair], 'keep');
    assert.deepEqual(plan.moves[chair], [0.24, 0.12]);
    if (review.surfaces?.length) assert.deepEqual(plan.surfaceEdits[floor], { textureFrom: donor, tint: '#c9b28d' });

    if (review.recipePinned) {
      const showOnly = (expected) => page.waitForFunction(({ ids, expected }) => {
        const scene = window.__placesEditorProof.scene;
        if (!scene) return false;
        const catalog = new Set(ids);
        const visible = new Set();
        scene.traverseVisible((node) => {
          if (catalog.has(node.userData.placeObject)) visible.add(node.userData.placeObject);
        });
        return visible.size === expected.length && expected.every((id) => visible.has(id));
      }, { ids: review.objects, expected });
      const emptyPose = await pose();
      await editor.getByRole('button', { name: 'Empty the room', exact: true }).click();
      await editor.getByText('Room emptied. You can undo this change.', { exact: true }).waitFor();
      await showOnly([]);
      assert.deepEqual(await pose(), emptyPose, 'emptying the room holds the camera');
      await editor.getByText('All walkthrough stops are reachable.', { exact: true }).waitFor();
      const clearedDownload = page.waitForEvent('download');
      await editor.getByRole('button', { name: 'Export plan' }).click();
      const cleared = JSON.parse(readFileSync(await (await clearedDownload).path(), 'utf8'));
      assert.equal(cleared.recipeSha256, plan.recipeSha256);
      assert.equal(cleared.sourceSha256, plan.sourceSha256);
      assert.equal(Object.keys(cleared.decisions).length, review.objects.length);
      assert.ok(Object.values(cleared.decisions).every((decision) => decision === 'remove'));
      assert.equal(cleared.moves, undefined);
      assert.equal(cleared.rotations, undefined);
      assert.deepEqual(cleared.surfaceEdits, plan.surfaceEdits);

      if (await back.isVisible()) await back.click();
      await editor.getByRole('button', { name: 'Furniture', exact: true }).click();
      const category = editor.getByLabel('Category', { exact: true });
      const findFurniture = editor.getByRole('searchbox', { name: 'Find furniture' });
      await category.selectOption('Tables');
      await findFurniture.fill(chairName);
      await editor.getByText('Nothing matches your search.', { exact: true }).waitFor();
      await category.selectOption('Seating');
      await editor.getByRole('button', { name: chairName + ' Available', exact: true }).click();
      await editor.getByRole('button', { name: 'Add to room', exact: true }).click();
      const editPlacement = editor.getByRole('button', { name: 'Edit placement', exact: true });
      await editPlacement.waitFor();
      await showOnly([chair]);
      await editor.getByText('All walkthrough stops are reachable.', { exact: true }).waitFor();
      await editPlacement.click();
      assert.equal(await editor.getByLabel('Treatment').inputValue(), 'refine');
      assert.equal(await editor.getByRole('spinbutton', { name: 'East (m)' }).inputValue(), '0.24');

      const furnishedDownload = page.waitForEvent('download');
      await editor.getByRole('button', { name: 'Export plan' }).click();
      const furnished = JSON.parse(readFileSync(await (await furnishedDownload).path(), 'utf8'));
      assert.deepEqual(furnished, {
        ...cleared,
        decisions: { ...cleared.decisions, [chair]: 'refine' },
        moves: { [chair]: [0.24, 0.12] },
      });

      const savedArrangements = editor.getByText('Saved arrangements', { exact: true });
      await savedArrangements.click();
      await editor.getByLabel('Arrangement name').fill('Refurnished lounge');
      await editor.getByRole('button', { name: 'Save arrangement' }).click();
      await editor.getByText('Arrangement saved in this browser.').waitFor();
      await editor.getByRole('button', { name: 'Undo', exact: true }).click();
      await showOnly([]);
      await editor.getByRole('button', { name: 'Load', exact: true }).click();
      await editor.getByText('Arrangement loaded.', { exact: true }).waitFor();
      await showOnly([chair]);
      await savedArrangements.click();
      await editor.getByRole('button', { name: 'Undo', exact: true }).click();
      await showOnly([]);
      await editor.getByRole('button', { name: 'Undo', exact: true }).click();
      await waitForChair(original[0] + 0.24, original[1] + 0.12);
      console.log('Published Furniture catalog passed search, category, placement, walking routes, arrangements, undo and export');
    }

    await editor.getByRole('button', { name: 'Replay cleanup', exact: true }).click();
    const film = page.getByRole('dialog', { name: 'Cleanup replay' });
    await film.getByRole('button', { name: 'Start', exact: true }).click();
    await film.getByRole('button', { name: 'Pause', exact: true }).click();
    const timeline = film.getByRole('slider', { name: 'Timeline' });
    await timeline.press('End');
    await film.getByText('Replay complete', { exact: true }).waitFor();
    await waitForChair(original[0] + 0.24, original[1] + 0.12);
    await timeline.press('Home');
    await film.getByText('Original scan', { exact: true }).waitFor();
    await waitForChair(...original);
    await film.getByRole('button', { name: 'Close', exact: true }).click();
    await editor.locator('.place-edit-workspace[aria-busy="false"]').waitFor();
    await checkSharedFurniture(page, { comparison: true });
    await page.getByRole('tab', { name: 'Home', exact: true }).click();
    assert.deepEqual(await pose(), before, 'leaving Edit Place restores the visitor’s position');
    console.log('Published Edit Place passed shared furniture, grounded poses, fixed comparisons, arrangements, undo, finishes and replay');
  } finally {
    await page.evaluate(() => {
      const proof = window.__placesEditorProof;
      if (proof) window.__chicago4d.renderer.render = proof.render;
      delete window.__placesEditorProof;
    });
  }
}

async function checkAonLobby(page, models) {
  const link = page.getByRole('link', { name: /Aon Lobby/ });
  const credit = 'Matterport Aon Lobby (Pro3 sample)';
  await link.getByText(credit + ' · Walk inside', { exact: true }).waitFor();
  const url = new URL(await link.evaluate((anchor) => anchor.href));
  url.searchParams.set('signin', 'preview');
  url.searchParams.set('look', 'drag');
  models.length = 0;
  await page.goto(url.href);
  const assets = await serveRepositoryModels(page, 'aon-lobby');
  const signin = page.getByRole('button', { name: 'Continue with Google' });
  await signin.waitFor();
  assert.deepEqual(models, []);
  await signin.click();
  await page.getByRole('button', { name: 'Enter Aon Lobby', exact: true }).waitFor({ timeout: 90000 });
  const tour = page.locator('#tour');
  await page.getByRole('button', { name: 'First time? Take the tour', exact: true }).click({ timeout: 90000 });
  await tour.getByText('Task · Look around', { exact: true }).waitFor();
  await tour.getByRole('button', { name: 'Skip', exact: true }).click();
  await tour.waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'view', 'closing the first tour returns to the scene');
  const { source, originalTextures, cleanupReview, modelFile } = await page.evaluate(() => {
    const { record, modelFile } = window.__chicago4d;
    return { ...record, modelFile };
  });
  assert.equal(source.credit, credit);
  assert.equal(source.url, 'https://my.matterport.com/show/?m=UoqjwziqrZs');
  assert.equal(source.sha256, '92ccabcce9ba64f73145370b917ee46eae126da9874e2324547e59946b05c485');
  assert.equal(originalTextures, 80);
  assets.assertScan(models, modelFile);
  assert.ok(!models.some(isReview) && !models.some(isFurniture));
  assert.ok(cleanupReview.stops.length > 1, 'the lobby has reviewed walking stops');
  assert.deepEqual(await walkReviewedRooms(page, cleanupReview.stops), cleanupReview.stops.map(({ name }) => name));
  await observeScene(page);
  await page.locator('#year-badge').click();
  const original = page.waitForResponse((response) => response.ok() && isReview(response.url()));
  await page.getByRole('tab', { name: 'Edit place', exact: true }).click();
  await (await original).finished();
  const editor = page.locator('#nav-app-place-cleanup');
  await editor.locator('.place-edit-workspace[aria-busy="false"]').waitFor();
  assets.assertOriginal(models);
  await editor.getByRole('button', { name: 'Empty the room', exact: true }).click();
  await editor.getByText('Room emptied. You can undo this change.', { exact: true }).waitFor();
  await checkSharedFurniture(page);
}

let browser;
try {
  let client;
  try {
    client = await import('playwright');
  } catch (error) {
    if (!process.env.PLAYWRIGHT_NODEJS_PATH) throw error;
    client = await import(path.join(process.env.PLAYWRIGHT_NODEJS_PATH, 'index.mjs'));
  }
  browser = await client.chromium.launch({
    executablePath: process.env.PW_EXECUTABLE || undefined,
    args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
  });
  for (const [name, viewport, phone, route] of [
    ['desktop', { width: 1280, height: 800 }, false, '/places/'],
    ['phone', { width: 390, height: 780 }, true, '/4d/places/'],
  ]) {
    const ctx = await browser.newContext({ viewport, isMobile: phone, hasTouch: phone });
    await ctx.addInitScript((phone) => {
      const pad = { index: 0, id: 'Wireless Controller', mapping: 'standard', connected: true,
        axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      window.testPad = pad;
      Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
      // Newer Chromium exposes iOS's motion-permission prompt under phone emulation and
      // answers it outside a real gesture; the test's sensor is simulated, so grant it.
      if (phone && typeof window.DeviceOrientationEvent?.requestPermission === 'function') {
        Object.defineProperty(DeviceOrientationEvent, 'requestPermission',
          { configurable: true, writable: true, value: async () => 'granted' });
      }
      if (!phone) {
        Object.defineProperty(navigator, 'xr', { value: {
          isSessionSupported: async (mode) => mode === 'immersive-vr',
          requestSession: async (mode) => {
            window.testXRMode = mode;
            throw new DOMException('The test has no physical headset', 'NotSupportedError');
          },
        } });
      }
    }, phone);
    const page = await ctx.newPage();
    const errors = [];
    try {
      const models = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('request', (request) => { if (/\.glb(?:\.part-\d+)?$/.test(new URL(request.url()).pathname)) models.push(request.url()); });
      await page.goto(origin + route + '?signin=preview');
      assert.equal(await page.locator('#preview, #early-cloud, #preview-mac, #preview-pc').count(), 0);
      await page.evaluate(() => localStorage.setItem('chicago4d.settings', JSON.stringify({ fov: 63, units: 'metric' })));
      const card = page.getByRole('link', { name: /Wine Store/ });
      const href = new URL(await card.evaluate((link) => link.href));
      href.searchParams.set('signin', 'preview');
      href.searchParams.set('look', 'drag');
      await page.goto(href.href);
      const assets = await serveRepositoryModels(page, 'wine-store');
      const signIn = page.getByRole('button', { name: 'Continue with Google' });
      await signIn.waitFor();
      assert.deepEqual(models, []);
      await signIn.click();
      await page.getByRole('button', { name: 'First time? Take the tour' }).waitFor({ timeout: 90000 });
      await page.getByRole('button', { name: 'Enter Wine Store' }).click({ timeout: 90000 });
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'view');
      const snapshot = () => page.evaluate(() => ({ pose: window.__chicago4d.walker.enu, fov: window.__chicago4d.hud.settings.fov }));
      const initial = await snapshot();
      assert.equal(initial.fov, 63);
      assets.assertScan(models, await page.evaluate(() => window.__chicago4d.modelFile));
      if (phone) {
        const stick = await page.locator('#stick').boundingBox();
        assert.ok(stick);
        const touch = await ctx.newCDPSession(page);
        const x = Math.round(stick.x + stick.width / 2);
        const y = Math.round(stick.y + stick.height / 2);
        await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - 40 }] });
        await page.waitForFunction((e) => Math.abs(window.__chicago4d.walker.enu.e - e) > 0.1, initial.pose.e);
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        const beforeWindow = await snapshot();
        await page.getByRole('button', { name: 'Open Window view' }).tap();
        await page.getByRole('button', { name: 'Close Window view' }).waitFor();
        const beforeLook = await page.evaluate(() => window.__chicago4d.walker.state.yaw);
        await page.evaluate(() => {
          for (const alpha of [30, 60]) {
            dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha, beta: 90, gamma: 0 }));
          }
        });
        await page.waitForFunction((yaw) => Math.abs(window.__chicago4d.walker.state.yaw - yaw) > 0.2, beforeLook);
        const afterWindow = await snapshot();
        assert.equal(afterWindow.pose.e, beforeWindow.pose.e);
        assert.equal(afterWindow.pose.n, beforeWindow.pose.n);
        await page.getByRole('button', { name: 'Recenter the window' }).tap();
        await page.getByRole('button', { name: 'Close Window view' }).tap();
        await page.getByRole('button', { name: 'Open Window view' }).waitFor();
      } else {
        await page.getByRole('button', { name: 'Enter VR', exact: true }).click();
        await page.waitForFunction(() => window.testXRMode === 'immersive-vr');
        await page.getByRole('button', { name: 'Enter VR', exact: true }).waitFor();
        assert.equal(await page.evaluate(() => window.__chicago4d.xr.presenting), false);
        await page.locator('#view').focus();
        await page.keyboard.down('w');
        await page.waitForFunction((e) => Math.abs(window.__chicago4d.walker.enu.e - e) > 0.1, initial.pose.e);
        await page.keyboard.up('w');
        // T-3972: these are the two reported layouts. The real Home panel uses the whole
        // content pane, its two actions use both columns, and Settings has no sideways overflow.
        for (const viewport of [{ width: 630, height: 412 }, { width: 760, height: 1024 }]) {
          await page.setViewportSize(viewport);
          await page.locator('#year-badge').click();
          await page.getByRole('tab', { name: 'Home', exact: true }).click();
          const navigator = page.locator('#navigator');
          await navigator.evaluate(async (panel) => {
            // Flush the open detent's styles before waiting for its width transition.
            panel.getBoundingClientRect();
            await Promise.all(panel.getAnimations().map(animation => animation.finished));
          });
          const layout = await page.evaluate(() => {
            const width = (selector) => document.querySelector(selector)?.getBoundingClientRect().width;
            return { innerWidth, compact: matchMedia('(min-width: 621px) and (max-width: 900px)').matches,
              place: document.documentElement.dataset.places, navigator: width('#navigator'), body: width('#navigator .nav-body'),
              rail: width('#navigator .nav-rail'), home: width('#nav-home'), choices: width('#nav-home .nav-choices'),
              detent: document.querySelector('#navigator').dataset.detent,
              widths: [...document.querySelectorAll('#nav-home .nav-choice')].map(item => item.getBoundingClientRect().width) };
          });
          const { widths } = layout;
          assert.equal(widths.length, 2);
          assert.ok(layout.home >= 300 && widths.every((width) => width >= 145),
            `${viewport.width}px Home actions stay readable: ${widths.join(', ')} ${JSON.stringify(layout)}`);
          await page.getByRole('tab', { name: 'Settings', exact: true }).first().click();
          const fit = await page.locator('.nav-screen:not([hidden])').evaluate((item) => ({ client: item.clientWidth, scroll: item.scrollWidth }));
          assert.ok(fit.client >= 300 && fit.scroll <= fit.client + 1,
            `${viewport.width}px Settings fits its panel: ${JSON.stringify(fit)}`);
          await page.getByRole('tab', { name: 'Home', exact: true }).click();
          const before = page.url();
          await page.getByRole('link', { name: 'All places', exact: true }).click();
          await page.getByRole('heading', { name: 'Leave this place?' }).waitFor();
          await page.getByRole('button', { name: 'Stay here', exact: true }).click();
          assert.equal(page.url(), before, 'Stay here keeps the active walkthrough');
        }
        await page.setViewportSize(viewport);
      }
      await page.evaluate(() => window.__chicago4d.navigator.dock());
      const reached = await walkReviewedRooms(page);
      assert.deepEqual(reached, routeStops.map(({ name }) => name));
      console.log(name + ' walked to each mapped room and back: ' + reached.join(', '));
      const aimAtMonitor = () => page.evaluate(() => {
        const { walker, record } = window.__chicago4d;
        const { bounds } = record.objects.find(({ id }) => id === 'checkout-monitor');
        const [e, n, z] = bounds.min.map((low, axis) => (low + bounds.max[axis]) / 2);
        const start = { local_e: 0.625, local_n: -0.725 };
        walker.teleport(start);
        const de = e - start.local_e, dn = n - start.local_n;
        walker.teleport({ ...start, yaw_deg: Math.atan2(de, dn) * 180 / Math.PI,
          pitch_deg: Math.atan2(z - walker.enu.y, Math.hypot(de, dn)) * 180 / Math.PI });
      });
      await aimAtMonitor();
      const view = page.locator('#view');
      const frame = await view.boundingBox();
      const position = { x: frame.width / 2, y: frame.height / 2 };
      const inspectCenter = () => phone ? view.tap({ position }) : view.click({ position });
      await inspectCenter();
      const objectCard = page.getByRole('dialog', { name: 'Checkout monitor' });
      await objectCard.waitFor();
      const description = await objectCard.locator('#place-object-description').textContent();
      assert.ok(description.trim().split(/\s+/).length >= 40, 'the selected monitor has a substantive description');
      const objectAction = (label) => objectCard.getByRole('button', { name: label, exact: true }).click();
      const objectState = objectCard.getByRole('status');
      await objectAction('Hide');
      assert.equal(await objectState.textContent(), 'Hidden');
      await objectAction('Close');
      await inspectCenter();
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await objectCard.count(), 0, 'a hidden object no longer intercepts the inspection ray');
      const openedObject = page.locator('#place-object-card[open]');
      if (await openedObject.count()) await openedObject.getByRole('button', { name: 'Close', exact: true }).click();

      const openFind = async () => {
        if (phone) {
          await page.locator('#year-badge').click();
          await page.getByRole('tab', { name: 'Go To', exact: true }).click();
        } else {
          await view.focus();
          await page.keyboard.press('g');
        }
      };
      await openFind();
      const find = page.getByRole('searchbox', { name: 'Find objects' });
      const catalog = page.locator('#nav-app-place-objects');
      const monitor = catalog.getByRole('button', { name: 'Checkout monitor', exact: true });
      await find.fill('object that does not exist');
      await catalog.getByText('No objects match your search.', { exact: true }).waitFor();
      await find.fill('CHECKOUT monitor');
      assert.equal(await catalog.locator('li:visible').count(), 1);
      await monitor.click();
      assert.equal(await objectState.textContent(), 'Hidden');
      await objectAction('Show');
      assert.equal(await objectState.textContent(), 'Shown');
      await objectAction('Remove');
      assert.equal(await objectState.textContent(), 'Removed');
      await objectAction('Close');
      await monitor.click();
      await objectAction('Restore');
      assert.equal(await objectState.textContent(), 'Shown');
      await objectAction('Close');
      await find.fill('');
      const triangleCount = () => page.evaluate(() => window.__chicago4d.renderer.info.render.triangles);
      const furnished = await triangleCount();
      await catalog.getByRole('button', { name: 'Hide all objects', exact: true }).click();
      await page.waitForFunction((count) => window.__chicago4d.renderer.info.render.triangles < count, furnished);
      const emptyStates = await catalog.locator('.place-object-results .nav-choice span').allTextContents();
      assert.ok(emptyStates.length > 1 && emptyStates.every((value) => value === 'Hidden'));
      const restoreAll = catalog.getByRole('button', { name: 'Restore all', exact: true });
      const beforeClearedWalk = await walkIntoClearedFurnishing(page);
      if (beforeClearedWalk) {
        await restoreAll.click();
        assert.match(await catalog.getByRole('status').textContent(), /Move clear of the furnishings/);
        await page.evaluate((pose) => window.__chicago4d.walker.teleport(pose), beforeClearedWalk);
        console.log(name + ' walked through cleared furnishing space and blocked unsafe restoration');
      }
      await restoreAll.click();
      await page.waitForFunction((count) => window.__chicago4d.renderer.info.render.triangles === count, furnished);
      assert.ok((await catalog.locator('.place-object-results .nav-choice span').allTextContents()).every((value) => value === 'Shown'));

      await page.evaluate(() => {
        const { walker, record } = window.__chicago4d;
        walker.teleport(record.spawn);
      });
      await find.fill('monitor');
      await monitor.click();
      await objectAction('Go To');
      await objectCard.waitFor({ state: 'hidden' });
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'view');
      const arrival = await snapshot();
      assert.ok(Math.hypot(arrival.pose.e - initial.pose.e, arrival.pose.n - initial.pose.n) > 0.1,
        'Go To moves the visitor to the object');
      await inspectCenter();
      await objectCard.waitFor({ timeout: 3000 });
      await objectAction('Close');

      const printName = await page.evaluate(() =>
        window.__chicago4d.record.objects.find(({ id }) => id === 'north-bottle-print')?.name);
      if (printName) {
        await page.evaluate(() => {
          const { walker, record } = window.__chicago4d;
          walker.teleport(record.spawn);
        });
        await openFind();
        await find.fill(printName);
        await catalog.getByRole('button', { name: printName, exact: true }).click();
        const printCard = page.getByRole('dialog', { name: printName });
        await printCard.getByRole('button', { name: 'Go To', exact: true }).click();
        await printCard.waitFor({ state: 'hidden' });
        await inspectCenter();
        await printCard.waitFor();
        await printCard.getByRole('button', { name: 'Close', exact: true }).click();
        console.log(name + ' approached and inspected the wall-mounted print');
      }

      await page.evaluate(() => {
        const { record, walker } = window.__chicago4d;
        walker.teleport(record.spawn);
      });
      const guideTour = async () => {
        await page.locator('#year-badge').click();
        await page.getByRole('tab', { name: 'Guide', exact: true }).click();
        await page.getByRole('button', { name: 'Take the tour' }).click();
        await page.getByText('Task · Look around', { exact: true }).waitFor();
      };
      await guideTour();
      await page.evaluate(() => { window.testPad.axes[2] = 0.8; });
      await page.getByText('Task · Walk', { exact: true }).waitFor();
      await page.evaluate(() => { window.testPad.axes[2] = 0; window.testPad.axes[1] = -0.8; });
      await page.getByText('Task · Inspect an object', { exact: true }).waitFor();
      await page.evaluate(() => { window.testPad.axes[1] = 0; });
      await aimAtMonitor();
      await page.evaluate(() => { window.testPad.buttons[0] = { pressed: true, value: 1 }; });
      await objectCard.waitFor();
      await page.evaluate(() => { window.testPad.buttons[0] = { pressed: false, value: 0 }; });
      await objectCard.getByRole('button', { name: 'Close', exact: true }).click();
      await page.getByText('Task · Open the Navigator', { exact: true }).waitFor();
      await page.locator('#year-badge').click();
      await page.locator('#tour').waitFor({ state: 'hidden' });
      await guideTour();
      await page.getByRole('button', { name: 'Skip', exact: true }).click();
      await page.locator('#tour').waitFor({ state: 'hidden' });
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'view', 'skipping the guide returns to the scene');

      await checkCleanupEditor(page, models, assets);

      await openFind();
      await find.fill('monitor');
      await monitor.click();
      await objectAction('Remove');
      await objectAction('Close');
      console.log(name + ' matched, inspected, moved to and restored objects in the published room');

      const askToLeave = async () => {
        await page.locator('#year-badge').click();
        await page.getByRole('tab', { name: 'Home', exact: true }).click();
        await page.getByRole('link', { name: 'All places', exact: true }).click();
        await page.getByRole('dialog', { name: 'Leave this place?' }).waitFor();
      };
      const placeUrl = page.url();
      await askToLeave();
      assert.equal(await page.evaluate(() => document.activeElement.id), 'place-exit-stay');
      await page.keyboard.press('Escape');
      await page.getByRole('dialog', { name: 'Leave this place?' }).waitFor({ state: 'hidden' });
      assert.equal(page.url(), placeUrl);
      await page.locator('#year-badge').click();
      await page.getByRole('tab', { name: 'Settings', exact: true }).first().click();
      await page.locator('[data-set-tab="you"]').click();
      assert.match(await page.locator('#s-account-how').textContent(), /Google/i);
      await page.locator('#s-sign-out').click();
      await signIn.waitFor();
      await signIn.click();
      await page.getByRole('button', { name: 'Enter Wine Store' }).click({ timeout: 90000 });
      await openFind();
      await find.fill('monitor');
      await monitor.click();
      assert.equal(await objectState.textContent(), 'Removed', 'the object stays removed after the place reloads');
      await objectAction('Restore');
      assert.equal(await objectState.textContent(), 'Shown');
      await objectAction('Close');
      await askToLeave();
      await Promise.all([
        page.waitForURL(new URL(route, origin).href),
        page.getByRole('dialog').getByRole('button', { name: 'All places', exact: true }).click(),
      ]);
      assert.equal(await page.locator('#preview, #early-cloud, #preview-mac, #preview-pc').count(), 0);
      assert.deepEqual(errors, []);
      console.log('Published Wine Store browser passed (' + name + ')');
      await checkAonLobby(page, models);
      assert.deepEqual(errors, []);
      console.log('Published Aon Lobby browser passed (' + name + ')');
    } catch (error) {
      const gate = await page.locator('#gate').innerText({ timeout: 2000 }).catch(() => '');
      console.error(`Places ${name} ${new URL(page.url()).pathname}:`, errors, gate.slice(-600));
      throw error;
    } finally {
      await ctx.close();
    }
  }
} finally {
  await browser?.close();
  server.close();
}
