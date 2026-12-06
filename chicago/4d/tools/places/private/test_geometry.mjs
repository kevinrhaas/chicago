import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
const sha = (b) => createHash('sha256').update(b).digest('hex');
export async function testGeometry({ page, base, headers, id, root, storage, archive }) {
  const url = base + '/' + id + '/geometry';
  const api = (name = '', method = 'GET', data, user = 'alice') =>
    fetch(url + name, {
      method,
      headers: { ...headers(user), 'Content-Type': 'application/json' },
      body: data ? JSON.stringify(data) : undefined,
    });
  const ui = page.locator('#import-geometry');
  const ctl = (k) => ui.locator('[data-geo="' + k + '"]');
  const state = async () => (await api()).json();
  const end = async () => {
    for (let i = 0; i < 250; i++) {
      const s = await state();
      if (!['applying', 'proposing'].includes(s.stage)) return s;
      await new Promise((r) => setTimeout(r, 120));
    }
    throw Error('Geometry job timed out');
  };
  assert.equal((await fetch(url)).status, 401);
  assert.equal((await api('', 'GET', undefined, 'bob')).status, 404);
  for (const uid of ['blocked', 'cloud', 'preview', 'admin']) {
    assert.equal((await api('/propose', 'POST', { revision: 0 }, uid)).status, 403);
    assert.equal((await api('/apply', 'POST', { revision: 0 }, uid)).status, 403);
  }
  assert.equal((await api('/propose', 'POST', { revision: 0 }, 'bob')).status, 404);
  assert.equal((await api('/apply', 'POST', { revision: 0 })).status, 409);
  assert.equal((await api('/shell')).status, 404);
  const source = Buffer.from(
    await (await fetch(base + '/' + id + '/model', { headers: headers('alice') })).arrayBuffer(),
  );
  await ctl('propose').click();
  await ctl('select').waitFor();
  const initial = await state(),
    p = initial.proposal;
  assert.equal(initial.originalArchiveRetained, true);
  assert.equal(p.source, sha(source));
  assert.ok(p.protectedFaces >= 9 && p.candidates.length >= 2);
  assert.equal((await api('/propose', 'POST', { revision: 0 })).status, 200);
  const candidates = p.candidates;
  await ctl('candidate').selectOption(candidates[0].id);
  await ctl('face').selectOption(String(candidates[0].faces[0]));
  const canvas = page.locator('#import-render canvas');
  const highlighted = await canvas.screenshot();
  await ctl('toggle').click();
  assert.notEqual(
    sha(await canvas.screenshot()),
    sha(highlighted),
    'toggling an individual face changes the drawn overlay',
  );
  await ctl('name').fill('Reviewed half');
  await ctl('new').click();
  await ctl('candidate').selectOption(candidates[1].id);
  await ctl('name').fill('Second piece');
  await ctl('new').click();
  await ctl('candidate').selectOption(candidates[0].id);
  await ctl('face').selectOption(String(candidates[0].faces[1]));
  await ctl('toggle').click();
  await ctl('combine').click();
  await ctl('name').fill('Combined reviewed faces');
  await ctl('rename').click();
  await ctl('hide').check();
  assert(await ctl('apply').isDisabled());
  await ctl('approved').check();
  const submitted = page.waitForResponse(
    (r) => r.url() === url + '/apply' && r.request().method() === 'POST',
  );
  await ctl('apply').click();
  const response = await submitted;
  assert.equal(response.status(), 202, await response.text());
  const approved = await end();
  assert.equal(approved.stage, 'ready', JSON.stringify(approved));
  await ctl('view').waitFor({ timeout: 90000 });
  assert.equal(approved.revision, 1);
  assert.equal(approved.receipt.objects.length, 2);
  const n = approved.plan.objects.reduce((a, o) => a + o.faces.length, 0);
  assert.equal(approved.receipt.shellFaces + n, p.triangles);
  for (const mode of ['Tidied', 'Emptied', 'Restored', 'Scanned']) {
    const response = page.waitForResponse(
      (r) => r.url().startsWith(base + '/' + id + '/') && r.status() === 200,
    );
    await ctl('view').selectOption(mode);
    await response;
    await page.waitForFunction(() => document.querySelector('#import-render canvas'));
  }
  const acquire = async (name) => Buffer.from(await (await api('/' + name)).arrayBuffer());
  const names = ['shell', ...approved.plan.objects.map((o) => o.id)];
  const before = new Map();
  const output = path.join(root, 'roundtrip');
  await mkdir(output);
  for (const name of names) {
    const b = await acquire(name);
    before.set(name, sha(b));
    await writeFile(path.join(output, name + '.glb'), b);
    assert.equal((await api('/' + name, 'GET', undefined, 'bob')).status, 404);
  }
  await writeFile(path.join(output, 'source.glb'), source);
  const report = execFileSync(
    'blender',
    [
      '-b',
      '-t',
      '2',
      '--disable-autoexec',
      '--python-exit-code',
      '1',
      '-P',
      fileURLToPath(new URL('check_geometry_blender.py', import.meta.url)),
      '--',
      output,
      '--fixture',
    ],
    { encoding: 'utf8', timeout: 120000 },
  );
  console.log(report.split('\n').find((l) => l.startsWith('Blender independently')));
  await writeFile(path.join(output, 'approved.json'), JSON.stringify(approved.plan));
  await writeFile(path.join(output, 'archive.sha256'), sha(archive));
  const transformed = execFileSync(
    'python3',
    ['-B', fileURLToPath(new URL('check_geometry_transforms.py', import.meta.url)), output],
    { encoding: 'utf8', timeout: 180000 },
  );
  console.log(transformed.trim().split('\n').at(-1));
  const post = (revision, plan = approved.plan) => api('/apply', 'POST', { revision, plan });
  assert.equal((await post(0)).status, 409);
  assert.equal((await post(1, { ...approved.plan, source: '0'.repeat(64) })).status, 409);
  assert.equal((await post(1, { ...approved.plan, approved: false })).status, 409);
  const invalid = structuredClone(approved.plan);
  const allowed = new Set(candidates.flatMap((c) => c.faces));
  invalid.objects[0].faces = [Array.from({ length: p.triangles }, (_, i) => i).find((i) => !allowed.has(i))];
  assert.equal((await post(1, invalid)).status, 400);
  assert.equal((await post(1)).status, 202);
  assert.equal((await api('/job', 'DELETE')).status, 202);
  assert.equal((await end()).stage, 'cancelled');
  const db = new DatabaseSync(path.join(storage, 'library.sqlite'));
  assert.equal(
    sha(db.prepare('SELECT source_archive FROM places WHERE id=?').get(id).source_archive),
    sha(archive),
  );
  db.prepare('UPDATE places SET model=? WHERE id=?').run(Buffer.from('invalid fixture'), id);
  assert.equal((await post(1)).status, 202);
  assert.equal((await end()).stage, 'failed');
  db.prepare('UPDATE places SET model=? WHERE id=?').run(source, id);
  db.close();
  for (const name of names) assert.equal(sha(await acquire(name)), before.get(name));
  assert.equal((await post(1)).status, 202);
  assert.equal((await end()).revision, 2);
  for (const name of names) assert.equal(sha(await acquire(name)), before.get(name));
  console.log(
    'Private geometry owner checks, review corrections, four views, protected faces, cancellation, atomic failure and identical rerun passed.',
  );
}
