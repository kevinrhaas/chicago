import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

function assetNames(file, parts) {
  assert.match(file, /^[a-z0-9][a-z0-9-]*\.glb$/);
  if (!parts) return [file];
  assert.ok(Number.isInteger(parts.count) && parts.count >= 2 && parts.count <= 100);
  return Array.from({ length: parts.count }, (_, i) => `${file}.part-${String(i).padStart(2, '0')}`);
}

export async function serveRepositoryModels(page, slug) {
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
