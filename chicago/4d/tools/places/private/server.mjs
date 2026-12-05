/** Single-host CPU service. Run with a private persistent directory and Node 22.13+ on Linux. */
import http from 'node:http';
import { geometryService } from './geometry-service.mjs';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile, stat, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { verifyIdToken, FIREBASE_PROJECT, emailId, blockStands } from '../../stream/starter/lib.mjs';
import { checkMatterPak, archiveLimit } from '../../../renderers/web/portal/places-preflight.js';

const worker = fileURLToPath(new URL('worker.py', import.meta.url));
const day = 86400000;
const failure = (status, message) => Object.assign(new Error(message), { status });
async function player(token, projectId, fetchFn) {
  let claims;
  try { claims = await verifyIdToken(token, { projectId, fetchFn }); }
  catch { throw failure(401, 'Sign in again to open your library.'); }
  const email = emailId(claims.email);
  const base = 'https://firestore.googleapis.com/v1/projects/' + projectId + '/databases/(default)/documents/';
  const read = collection => fetchFn(base + collection + '/' + encodeURIComponent(email), {
    headers: { Authorization: 'Bearer ' + token }, redirect: 'error', signal: AbortSignal.timeout(8000) });
  const [grant, block] = await Promise.all([read('placesImportAccess'), read('blocks')]);
  if (![200, 404].includes(grant.status) || ![200, 404].includes(block.status)) throw failure(503, 'Import access could not be verified.');
  return { uid: claims.sub, placesImport: grant.ok && (await grant.json()).fields?.email?.stringValue === email,
    blocked: block.ok && blockStands((await block.json()).fields) };
}
async function body(req, limit) {
  let size = 0;
  const chunks = [];
  for await (const part of req) {
    size += part.length;
    if (size > limit) throw failure(413, 'Use a smaller file.');
    chunks.push(part);
  }
  return Buffer.concat(chunks);
}
function metadata(value) {
  if (!value || !['title','credit','license'].every(k => typeof value[k] === 'string' && value[k].trim() && value[k].length <= 240)) {
    throw failure(400, 'Supply a title, source credit and license or private-use permission (up to 240 characters each).');
  }
  return Object.fromEntries(['title','credit','license'].map(k => [k, value[k].trim()]));
}
export async function importService({ root, origins, projectId, fetchFn = fetch, python = 'python3' }) {
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId || '') || projectId === FIREBASE_PROJECT) {
    throw new Error('Set PLACES_FIREBASE_PROJECT to an isolated development Firebase project.');
  }
  execFileSync(python, ['-B', worker, '--check'], { timeout: 10000, stdio: 'pipe' });
  await mkdir(root, { recursive: true, mode: 0o700 });
  if ((await stat(root)).mode & 0o077) throw new Error('Private storage must have mode 0700.');
  const resolved = await realpath(root);
  const repository = fileURLToPath(new URL('../../../../../', import.meta.url));
  for (const tree of ['site', 'chicago/4d/places', 'chicago/4d/renderers']) {
    const relative = path.relative(path.join(repository, tree), resolved);
    if (!relative || (!relative.startsWith('..' + path.sep) && relative !== '..')) throw new Error('Store private imports outside the public site and Places sources.');
  }
  const db = new DatabaseSync(path.join(root, 'library.sqlite'));
  db.exec(`PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS places (
    id TEXT PRIMARY KEY, owner TEXT NOT NULL, digest TEXT NOT NULL, meta TEXT NOT NULL,
    state TEXT NOT NULL, created INTEGER NOT NULL, inventory TEXT, model BLOB, flags TEXT DEFAULT '[]',
    UNIQUE(owner,digest))`);
  const columns = new Set(db.prepare('PRAGMA table_info(places)').all().map(column => column.name));
  for (const [name, type] of [['failed_stage', 'TEXT'], ['previewed_at', 'INTEGER'], ['saved_at', 'INTEGER'], ['source_archive','BLOB']]) {
    if (!columns.has(name)) db.exec('ALTER TABLE places ADD COLUMN ' + name + ' ' + type);
  }
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const change = (sql, ...args) => db.prepare(sql).run(...args);
  // One server per private volume. The entry point takes an OS lock for its lifetime.
  change("UPDATE places SET failed_stage=state, state='interrupted' WHERE state IN ('scanning','converting')");
  for (const name of await readdir(root)) if (/^job-[A-Za-z0-9]+$/.test(name)) await rm(path.join(root, name), { recursive: true, force: true });
  let busy = false;
  const geometry = geometryService({ db,root,python,worker,body,failure,
    reserve() { if(busy) return false; busy=true; return true; }, release() { busy=false; } });
  const fields = 'id,meta,state,inventory,flags,failed_stage';
  function record(row) {
    return { id: row.id, ...JSON.parse(row.meta), state: row.state, failedStage: row.failed_stage, inventory: JSON.parse(row.inventory), flags: JSON.parse(row.flags) };
  }
  async function convert(id, dir) {
    let child, timer;
    try {
      child = spawn(python, ['-B', worker], { cwd: dir, detached: true, stdio: ['ignore','pipe','ignore'],
        env: { PATH: process.env.PATH, HOME: dir, TMPDIR: dir, OPENBLAS_NUM_THREADS: '1', OMP_NUM_THREADS: '2', LANG: 'C.UTF-8' } });
      timer = setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch {} }, 120000);
      child.stdout.on('data', chunk => { if (chunk.toString().includes('converting')) change("UPDATE places SET state='converting' WHERE id=?", id); });
      const code = await new Promise((resolve, reject) => { child.once('error', reject); child.once('close', resolve); });
      if (code !== 0) throw new Error('conversion failed');
      const model = await readFile(path.join(dir, 'package/place-original.glb'));
      if (model.length > 32 * 1024 ** 2) throw new Error('model too large');
      const inventory = await readFile(path.join(dir, 'inventory.json'), 'utf8');
      change("UPDATE places SET state='ready', inventory=?, model=? WHERE id=?", inventory, model, id);
    } catch {
      change("UPDATE places SET failed_stage=state, state='failed' WHERE id=?", id);
    } finally {
      clearTimeout(timer);
      try { await rm(dir, { recursive: true, force: true }); }
      finally { busy = false; }
    }
  }
  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    function send(status, data) {
      const binary = Buffer.isBuffer(data);
      res.writeHead(status, { 'Content-Type': binary ? 'model/gltf-binary' : 'application/json',
        'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin',
        ...(origins.includes(origin) ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Authorization, Content-Type',
          'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS' } : {}) });
      res.end(binary ? data : JSON.stringify(data));
    }
    try {
      if (origin && !origins.includes(origin)) throw failure(403, 'Unrecognized launcher origin.');
      if (req.method === 'OPTIONS') return send(204, {});
      const token = /^Bearer (\S+)$/.exec(req.headers.authorization || '')?.[1];
      if (!token) throw failure(401, 'Sign in to use your private library.');
      const account = await player(token, projectId, fetchFn);
      if (!account.uid || account.blocked || !account.placesImport) throw failure(403, 'This account needs a Places import invitation.');
      const owner = account.uid, url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/places/ready' && req.method === 'GET') return send(200, { ready: true });
      change("DELETE FROM places WHERE state NOT IN ('saved','scanning','converting') AND created < ? AND id NOT IN (SELECT place FROM geometry_reviews WHERE stage IN ('proposing','applying'))", Date.now() - day);
      if (url.pathname === '/places' && req.method === 'GET') {
        return send(200, { places: db.prepare(`SELECT ${fields} FROM places WHERE owner=? ORDER BY created DESC`).all(owner).map(record) });
      }
      if (url.pathname === '/places' && req.method === 'POST') {
        if (busy) throw failure(429, 'The CPU worker is busy. Try again when the current import finishes.');
        busy = true;
        let dir, launched = false;
        try {
          const input = await body(req, archiveLimit + 8192);
          let form;
          try { form = await new Response(input, { headers: { 'content-type': req.headers['content-type'] || '' } }).formData(); }
          catch { throw failure(400, 'Upload a ZIP with its title and source information.'); }
          const file = form.get('archive'), meta = metadata(Object.fromEntries(form));
          if (form.getAll('archive').length !== 1 || !file || typeof file.arrayBuffer !== 'function') throw failure(400, 'Choose one ZIP.');
          try { await checkMatterPak(file); } catch (err) { throw failure(422, err.message); }
          const bytes = Buffer.from(await file.arrayBuffer());
          const digest = createHash('sha256').update(bytes).digest('hex');
          const prior = one(`SELECT ${fields} FROM places WHERE owner=? AND digest=?`, owner, digest);
          if (prior && !['failed','interrupted'].includes(prior.state)) return send(200, record(prior));
          if (!prior && (one('SELECT COUNT(*) n FROM places WHERE owner=?', owner).n >= 8 || one('SELECT COUNT(*) n FROM places').n >= 32)) {
            throw failure(429, 'The import library is full. Remove a previous import and try again.');
          }
          const id = prior?.id || randomUUID();
          dir = await mkdtemp(path.join(root, 'job-'));
          await writeFile(path.join(dir, 'source.zip'), bytes);
          await writeFile(path.join(dir, 'metadata.json'), JSON.stringify(meta));
          change(`INSERT INTO places(id,owner,digest,meta,state,created,source_archive) VALUES(?,?,?,?,'scanning',?,?)
            ON CONFLICT(id) DO UPDATE SET state='scanning',failed_stage=NULL,meta=excluded.meta,created=excluded.created,source_archive=excluded.source_archive`, id, owner, digest, JSON.stringify(meta), Date.now(), bytes);
          launched = true;
          void convert(id, dir).catch(() => console.error('Private scratch cleanup failed. Restart the service to retry.'));
          return send(202, { id, state: 'scanning' });
        } finally {
          if (!launched) { if (dir) await rm(dir, { recursive: true, force: true }); busy = false; }
        }
      }
      const review=/^\/places\/([a-f0-9-]{36})\/geometry(?:\/([a-z0-9-]+))?$/.exec(url.pathname);
      if(review) return await geometry.handle(req,send,owner,review[1],review[2],async () => {
        const authorized=await player(token,projectId,fetchFn);
        return authorized.uid===owner && authorized.placesImport && !authorized.blocked;
      });
      const match = /^\/places\/([a-f0-9-]{36})(?:\/(model|save))?$/.exec(url.pathname);
      const row = match && one(`SELECT ${fields} FROM places WHERE id=? AND owner=?`, match[1], owner);
      if (!row) throw failure(404, 'Place unavailable.');
      const item = record(row);
      if (!match[2] && req.method === 'GET') return send(200, item);
      if (!match[2] && req.method === 'DELETE' && !['scanning','converting'].includes(item.state)) {
        if(geometry.activeFor(item.id)) throw failure(409,'Cancel the geometry job before removing this place.');
        change('DELETE FROM places WHERE owner=? AND id=?', owner, item.id);
        return send(200, { removed: true });
      }
      if (!['ready','saved'].includes(item.state)) throw failure(409, 'The preview is not ready.');
      if (match[2] === 'model' && req.method === 'GET') {
        change('UPDATE places SET previewed_at=COALESCE(previewed_at,?) WHERE owner=? AND id=?', Date.now(), owner, item.id);
        return send(200, Buffer.from(one('SELECT model FROM places WHERE owner=? AND id=?', owner, item.id).model));
      }
      if (match[2] === 'save' && req.method === 'POST') {
        let flags;
        try { ({ flags } = JSON.parse(await body(req, 32768))); } catch { throw failure(400, 'Send the reviewed fragment selections.'); }
        const ids = new Set(item.inventory.candidates.map(c => c.id));
        if (!Array.isArray(flags) || flags.length > ids.size || !flags.every(id => ids.has(id))) throw failure(400, 'Choose candidates from this scan.');
        const updated = change("UPDATE places SET state='saved', saved_at=?, flags=? WHERE owner=? AND id=?", Date.now(), JSON.stringify([...new Set(flags)]), owner, item.id);
        if (!updated.changes) throw failure(404, 'Place unavailable.');
        return send(200, { ...item, state: 'saved', flags });
      }
      throw failure(404, 'Place unavailable.');
    } catch (err) { send(err.status || 500, { message: err.status ? err.message : 'The private import service could not complete this request.' }); }
  });
  server.requestTimeout = 30000;
  server.on('close', () => { if (!busy) db.close(); });
  return server;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = process.env.PLACES_PRIVATE_ROOT;
  if (!root || !path.isAbsolute(root)) throw new Error('Set an absolute PLACES_PRIVATE_ROOT on private persistent storage.');
  const service = await importService({ root, projectId: process.env.PLACES_FIREBASE_PROJECT, origins: (process.env.PLACES_ORIGINS || '').split(',').filter(Boolean) });
  service.listen(Number(process.env.PORT || 3034), '127.0.0.1');
}
