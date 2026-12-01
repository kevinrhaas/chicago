/**
 * firestore_backup.mjs — the nightly backup of 4D Chicago's Firestore (console phase 4, owner
 * 2026-11-30: "a nightly job exports every collection to dated JSON, keeping 30 nightly and 12
 * monthly copies; the console lists the backups and their sizes").
 *
 *   node tools/firestore_backup.mjs --self-test                 offline, against a fake Firestore
 *   FIREBASE_SERVICE_ACCOUNT=… FIREBASE_BACKUP_KEY=… \
 *     node tools/firestore_backup.mjs [--project id] [--out dir] [--run url]
 *                                                               back up every collection
 *   … --record <dir>/firestore-<date>.meta.json                 write backups/<date> (the console's list)
 *   FIREBASE_BACKUP_KEY=… node tools/firestore_backup.mjs --decrypt <file.enc> [--out file.json]
 *   … --restore <file> --collections access,waitlist [--apply]  add the documents that are missing
 *
 * The workflow .github/workflows/chicago-4d-firestore-backup.yml runs it every night as the
 * service account (the FIREBASE_SERVICE_ACCOUNT secret, the same key the rules publisher uses),
 * which reads past the rules. It lists every top-level collection (listCollectionIds), every
 * document in each, and the subcollections of `users/<uid>` and `classes/<id>`, and writes one
 * file, `firestore-<YYYY-MM-DD>.json.gz.enc`: the documents exactly as Firestore holds them
 * (typed fields, so a restore loses nothing), gzipped, then locked with AES-256-GCM under the
 * passphrase FIREBASE_BACKUP_KEY (PBKDF2-SHA256). Locked because the repository is public and an
 * Actions artifact can be downloaded by anyone signed in to GitHub: the file holds every
 * visitor's address, every bug report's screenshot, every student's notebook. The tool
 * refuses to write an unlocked file. Nothing it prints names a person.
 *
 * A restore never deletes and never overwrites: it adds only the documents the backup holds
 * and the database does not (each write `exists: false`), and without --apply it only counts.
 */
import { createCipheriv, createDecipheriv, createSign, pbkdf2Sync, randomBytes } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const FORMAT = 'chicago-4d-firestore-backup';
export const MAGIC = Buffer.from('C4DBAK1\n');
export const ITERATIONS = 210000;
/** Collections whose documents hold subcollections (users/<uid>/<part>, classes/<id>/members|handins). */
export const DESCEND = Object.freeze(['users', 'classes']);
const API = 'https://firestore.googleapis.com/v1';
const rootOf = (project) => `projects/${project}/databases/(default)/documents`;

// ---- pure -----------------------------------------------------------------------------------
/** A collection path with its document ids starred: users/u1/notebook → users/*\/notebook. */
export const groupOf = (p) => p.split('/').map((s, i) => (i % 2 ? '*' : s)).join('/');
/** Documents per collection group, for the console's list. */
export function countsOf(collections) {
  const out = {};
  for (const [p, docs] of Object.entries(collections)) out[groupOf(p)] = (out[groupOf(p)] || 0) + docs.length;
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}
/** nightly, or monthly on the first of the month (UTC): kept 30 days, or 90 (GitHub's most for a public repository). */
export const kindOf = (date) => (date.endsWith('-01') ? 'monthly' : 'nightly');
export const fileName = (date) => `firestore-${date}.json.gz.enc`;

/** gzip, then lock: MAGIC + salt(16) + iv(12) + ciphertext + tag(16). */
export function lock(json, passphrase, { salt = randomBytes(16), iv = randomBytes(12) } = {}) {
  if (!passphrase || String(passphrase).length < 12) throw new Error('FIREBASE_BACKUP_KEY is not set (or is shorter than 12 characters); a backup is never written unlocked');
  const key = pbkdf2Sync(String(passphrase), salt, ITERATIONS, 32, 'sha256');
  const c = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([c.update(gzipSync(Buffer.from(json, 'utf8'), { level: 9 })), c.final()]);
  return Buffer.concat([MAGIC, salt, iv, body, c.getAuthTag()]);
}
export function unlock(buf, passphrase) {
  if (!buf.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('not a locked 4D Chicago backup');
  const salt = buf.subarray(8, 24), iv = buf.subarray(24, 36), tag = buf.subarray(buf.length - 16), body = buf.subarray(36, buf.length - 16);
  const d = createDecipheriv('aes-256-gcm', pbkdf2Sync(String(passphrase || ''), salt, ITERATIONS, 32, 'sha256'), iv);
  d.setAuthTag(tag);
  let gz;
  try { gz = Buffer.concat([d.update(body), d.final()]); } catch { throw new Error('the passphrase does not open this backup'); }
  return gunzipSync(gz).toString('utf8');
}
/** A backup file's JSON, whichever form it is in: locked, gzipped, or plain. */
export function readBackup(buf, passphrase) {
  if (buf.subarray(0, MAGIC.length).equals(MAGIC)) return JSON.parse(unlock(buf, passphrase));
  if (buf[0] === 0x1f && buf[1] === 0x8b) return JSON.parse(gunzipSync(buf).toString('utf8'));
  return JSON.parse(buf.toString('utf8'));
}

/** The console's row: backups/<date> { date, kind, collections (JSON), docs, bytes, run, at }. */
export function indexWrite(root, { date, kind, counts, bytes, run }) {
  const docs = Object.values(counts).reduce((a, n) => a + n, 0);
  return {
    update: {
      name: `${root}/backups/${date}`,
      fields: {
        date: { stringValue: date }, kind: { stringValue: kind }, collections: { stringValue: JSON.stringify(counts) },
        docs: { integerValue: String(docs) }, bytes: { integerValue: String(bytes) }, run: { stringValue: String(run || '') },
      },
    },
    updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }],
  };
}

// ---- Firestore over REST, as the service account ----------------------------------------------
export function firestore({ project, token, fetchFn = globalThis.fetch }) {
  const root = rootOf(project);
  const call = async (url, init = {}) => {
    const res = await fetchFn(url, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
    const text = await res.text();
    let body = {};
    try { body = text ? JSON.parse(text) : {}; } catch { body = {}; }
    if (!res.ok) { const e = new Error(`${init.method || 'GET'} ${url.replace(API, '')}: ${res.status} ${body.error?.status || ''}`.trim()); e.status = res.status; throw e; }
    return body;
  };
  return {
    root,
    /** The collection ids under the database root, or under one document. */
    async collectionIds(parent = '') {
      const ids = [];
      let pageToken = '';
      do {
        const b = await call(`${API}/${root}${parent ? `/${parent}` : ''}:listCollectionIds`, { method: 'POST', body: JSON.stringify({ pageSize: 300, ...(pageToken ? { pageToken } : {}) }) });
        ids.push(...(b.collectionIds || []));
        pageToken = b.nextPageToken || '';
      } while (pageToken);
      return ids.sort();
    },
    /** Every document in one collection path; `missing` also returns ids that only hold subcollections. */
    async documents(collectionPath, { missing = false } = {}) {
      const docs = [];
      let pageToken = '';
      do {
        const q = new URLSearchParams({ pageSize: '300', ...(pageToken ? { pageToken } : {}), ...(missing ? { showMissing: 'true' } : {}) });
        const b = await call(`${API}/${root}/${collectionPath}?${q}`);
        docs.push(...(b.documents || []));
        pageToken = b.nextPageToken || '';
      } while (pageToken);
      return docs;
    },
    async exists(docPath) {
      try { await call(`${API}/${root}/${docPath}?mask.fieldPaths=__none__`); return true; } catch (e) { if (e.status === 404) return false; throw e; }
    },
    commit: (writes) => call(`${API}/${root}:commit`, { method: 'POST', body: JSON.stringify({ writes }) }),
  };
}

const lastId = (name) => decodeURIComponent(name.slice(name.lastIndexOf('/') + 1));
const keep = (d) => ({ id: lastId(d.name), fields: d.fields || {}, createTime: d.createTime || '', updateTime: d.updateTime || '' });

/** Every collection, its documents, and the subcollections under DESCEND's documents. */
export async function snapshot(db, { log = () => {} } = {}) {
  const collections = {};
  // users/<uid> holds no document of its own, only subcollections; list it whatever the root says.
  for (const c of [...new Set([...await db.collectionIds(), ...DESCEND])].sort()) {
    const deep = DESCEND.includes(c);
    const docs = await db.documents(c, { missing: deep });
    collections[c] = docs.filter((d) => d.createTime || d.fields).map(keep);
    log(`${c}: ${collections[c].length}`);
    if (!deep) continue;
    for (const d of docs) {
      const id = lastId(d.name);
      for (const sub of await db.collectionIds(`${c}/${encodeURIComponent(id)}`)) {
        const p = `${c}/${id}/${sub}`;
        collections[p] = (await db.documents(`${c}/${encodeURIComponent(id)}/${sub}`)).map(keep);
      }
    }
  }
  return collections;
}

/** The night's backup: snapshot, lock, write. → { file, meta } */
export async function backup({ db, project, out, key, run = '', now = new Date(), log = () => {} }) {
  const date = now.toISOString().slice(0, 10);
  const collections = await snapshot(db, { log });
  const json = JSON.stringify({ format: FORMAT, version: 1, project, at: now.toISOString(), date, collections });
  const buf = lock(json, key);
  mkdirSync(out, { recursive: true });
  const file = path.join(out, fileName(date));
  writeFileSync(file, buf);
  const meta = { date, kind: kindOf(date), counts: countsOf(collections), bytes: buf.length, run, file: path.basename(file) };
  writeFileSync(path.join(out, `firestore-${date}.meta.json`), JSON.stringify(meta, null, 1));
  return { file, meta };
}

/** Write the console's list row from a backup's meta file. */
export const record = (db, meta) => db.commit([indexWrite(db.root, meta)]);

/**
 * Add back what a backup holds and the database lacks, for the named collection groups only.
 * Never overwrites (each write is `exists: false`) and never deletes. Without `apply`, counts.
 */
export async function restore(db, data, { collections, apply = false }) {
  if (data?.format !== FORMAT) throw new Error('not a 4D Chicago backup');
  const want = new Set(collections);
  const result = {};
  for (const [p, docs] of Object.entries(data.collections || {})) {
    const g = groupOf(p);
    if (!want.has(g)) continue;
    const r = result[g] || (result[g] = { inBackup: 0, present: 0, missing: 0, added: 0 });
    const writes = [];
    for (const d of docs) {
      r.inBackup++;
      const docPath = `${p}/${encodeURIComponent(d.id)}`;
      if (await db.exists(docPath)) { r.present++; continue; }
      r.missing++;
      writes.push({ update: { name: `${db.root}/${p}/${d.id}`, fields: d.fields }, currentDocument: { exists: false } });
    }
    if (apply) for (let i = 0; i < writes.length; i += 400) { await db.commit(writes.slice(i, i + 400)); r.added += writes.slice(i, i + 400).length; }
  }
  return result;
}

// ---- the service account (the rules publisher's own way, tools/publish_firestore_rules.mjs) ----
function serviceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set');
  const account = JSON.parse(raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'));
  if (!account.client_email || !account.private_key) throw new Error('FIREBASE_SERVICE_ACCOUNT is not a service-account key');
  return account;
}
async function accessToken(account) {
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = b64({ alg: 'RS256', typ: 'JWT' });
  const claim = b64({ iss: account.client_email, aud: account.token_uri || 'https://oauth2.googleapis.com/token', scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/cloud-platform', iat: now, exp: now + 3000 });
  const signer = createSign('RSA-SHA256');
  signer.update(`${head}.${claim}`);
  const jwt = `${head}.${claim}.${signer.sign(account.private_key).toString('base64url')}`;
  const res = await fetch(account.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
  });
  const body = await res.json();
  if (!res.ok || !body.access_token) throw new Error(`token refused: ${res.status} ${body.error ?? ''}`);
  return body.access_token;
}

// ---- the self-test: a fake Firestore, offline ------------------------------------------------------
export function fakeFirestore(project = 'p', data = null) {
  const root = rootOf(project);
  const docs = data || {
    visitors: { u1: { email: { stringValue: 'a@example.com' } }, u2: { email: { stringValue: 'b@example.com' } } },
    access: { 'a@example.com': { email: { stringValue: 'a@example.com' }, rights: { arrayValue: { values: [{ stringValue: 'cloud' }] } }, note: { stringValue: 'tester' } } },
    waitlist: { 'w@example.com': { email: { stringValue: 'w@example.com' } } },
    'users/u1/notebook': { n1: { v: { stringValue: '{}' } }, n2: { v: { stringValue: '{}' } } },
    'users/u2/settings': { prefs: { v: { stringValue: '{}' } } },
    'classes/c1/members': { u2: { name: { stringValue: 'B' } } },
    classes: { c1: { name: { stringValue: 'Class' } } },
  };
  for (let i = 0; i < 650; i++) (docs.visits ||= {})[`v${String(i).padStart(4, '0')}`] = { uid: { stringValue: 'u1' } };
  const calls = [];
  const json = (status, body) => ({ ok: status < 300, status, text: async () => JSON.stringify(body) });
  // A collection is listed when any document lives under it, even one that only holds subcollections.
  const children = (parent) => {
    const depth = parent ? parent.split('/').length : 0;
    return [...new Set(Object.keys(docs).filter((p) => !parent || p.startsWith(`${parent}/`)).map((p) => p.split('/')[depth]).filter(Boolean))].sort();
  };
  const fetchFn = async (url, init = {}) => {
    calls.push([init.method || 'GET', url, init.body ? JSON.parse(init.body) : null]);
    if (!String(init.headers?.Authorization || '').startsWith('Bearer ')) return json(401, {});
    const u = new URL(url);
    const rest = decodeURIComponent(u.pathname).replace(`/v1/${root}`, '').replace(/^\//, '');
    if (rest.endsWith(':listCollectionIds')) return json(200, { collectionIds: children(rest.replace(/:listCollectionIds$/, '')) });
    if (rest === ':commit') {
      for (const w of JSON.parse(init.body).writes) {
        const p = w.update.name.replace(`${root}/`, '');
        const coll = p.slice(0, p.lastIndexOf('/')), id = p.slice(p.lastIndexOf('/') + 1);
        if (w.currentDocument?.exists === false && docs[coll]?.[id]) return json(409, { error: { status: 'ALREADY_EXISTS' } });
        (docs[coll] ||= {})[id] = { ...w.update.fields, ...(w.updateTransforms ? { at: { timestampValue: '2026-11-30T08:30:00Z' } } : {}) };
      }
      return json(200, {});
    }
    const parts = rest.split('/');
    if (parts.length % 2 === 0) {   // a document
      const coll = parts.slice(0, -1).join('/');
      return docs[coll]?.[parts.at(-1)] ? json(200, { name: `${root}/${rest}`, fields: docs[coll][parts.at(-1)] }) : json(404, {});
    }
    const all = Object.entries(docs[rest] || {}).map(([id, fields]) => ({ name: `${root}/${rest}/${id}`, fields, createTime: '2026-11-01T00:00:00Z', updateTime: '2026-11-01T00:00:00Z' }));
    if (u.searchParams.get('showMissing') === 'true') {
      for (const id of new Set(Object.keys(docs).filter((p) => p.startsWith(`${rest}/`)).map((p) => p.split('/')[parts.length]))) {
        if (!docs[rest]?.[id]) all.push({ name: `${root}/${rest}/${id}` });
      }
    }
    const size = Number(u.searchParams.get('pageSize') || 300);
    const at = Number(u.searchParams.get('pageToken') || 0);
    return json(200, { documents: all.slice(at, at + size), ...(at + size < all.length ? { nextPageToken: String(at + size) } : {}) });
  };
  return { fetchFn, calls, docs };
}

export async function selfTest() {
  const assert = (await import('node:assert/strict')).default;
  const fake = fakeFirestore('p');
  const db = firestore({ project: 'p', token: 't', fetchFn: fake.fetchFn });
  const out = mkdtempSync(path.join(tmpdir(), 'c4d-backup-'));
  try {
    const key = 'a test passphrase, not a real one';
    const { file, meta } = await backup({ db, project: 'p', out, key, run: 'https://github.com/o/r/actions/runs/1', now: new Date('2026-12-01T08:30:00Z') });
    assert.equal(path.basename(file), 'firestore-2026-12-01.json.gz.enc');
    assert.equal(meta.kind, 'monthly', 'the first of the month is also the monthly copy');
    assert.equal(kindOf('2026-12-02'), 'nightly');
    assert.deepEqual(meta.counts, { access: 1, classes: 1, 'classes/*/members': 1, 'users/*/notebook': 2, 'users/*/settings': 1, users: 0, visitors: 2, visits: 650, waitlist: 1 },
      'every collection, every page of a long one (650 visits over three pages), and the users and classes subcollections, though users/<uid> itself holds no document');
    const buf = readFileSync(file);
    assert.ok(buf.subarray(0, 8).equals(MAGIC) && !buf.includes(Buffer.from('a@example.com')), 'the file is locked: no address reads out of it');
    const data = readBackup(buf, key);
    assert.equal(data.format, FORMAT);
    assert.deepEqual(data.collections.access[0].fields.rights, { arrayValue: { values: [{ stringValue: 'cloud' }] } }, 'typed fields, exactly as Firestore holds them');
    assert.throws(() => readBackup(buf, 'the wrong passphrase!'), /does not open/);
    assert.throws(() => lock('{}', ''), /never written unlocked/);
    assert.equal(meta.bytes, buf.length);

    await record(db, JSON.parse(readFileSync(path.join(out, 'firestore-2026-12-01.meta.json'), 'utf8')));
    const row = fake.docs.backups['2026-12-01'];
    assert.deepEqual(Object.keys(row).sort(), ['at', 'bytes', 'collections', 'date', 'docs', 'kind', 'run']);
    assert.equal(row.docs.integerValue, '659');
    assert.deepEqual(JSON.parse(row.collections.stringValue), meta.counts);

    // A restore adds only what is missing, and only with --apply.
    delete fake.docs.access['a@example.com'];
    fake.docs.waitlist['w@example.com'].name = { stringValue: 'changed since' };
    const dry = await restore(db, data, { collections: ['access', 'waitlist'] });
    assert.deepEqual(dry, { access: { inBackup: 1, present: 0, missing: 1, added: 0 }, waitlist: { inBackup: 1, present: 1, missing: 0, added: 0 } });
    assert.ok(!fake.docs.access['a@example.com'], 'a dry run writes nothing');
    const done = await restore(db, data, { collections: ['access', 'waitlist'], apply: true });
    assert.equal(done.access.added, 1);
    assert.equal(fake.docs.access['a@example.com'].note.stringValue, 'tester', 'the missing row is back');
    assert.equal(fake.docs.waitlist['w@example.com'].name.stringValue, 'changed since', 'a present row is never overwritten');
    const commits = fake.calls.filter(([, u]) => u.endsWith(':commit')).flatMap(([, , b]) => b.writes);
    assert.ok(commits.every((w) => w.update && !w.delete), 'nothing is ever deleted');
    assert.ok(commits.filter((w) => !w.update.name.includes('/backups/')).every((w) => w.currentDocument?.exists === false), 'a restore never overwrites');
  } finally { rmSync(out, { recursive: true, force: true }); }
  return true;
}

// ---- the command line -----------------------------------------------------------------------------
async function main() {
  const args = process.argv.slice(2);
  const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
  const has = (name) => args.includes(name);
  if (has('--self-test') || has('--dry-run')) { await selfTest(); console.log('firestore_backup self-test: OK'); return; }
  const key = process.env.FIREBASE_BACKUP_KEY || '';
  if (has('--decrypt')) {
    const text = JSON.stringify(readBackup(readFileSync(opt('--decrypt')), key), null, 1);
    const to = opt('--out');
    if (to) writeFileSync(to, text); else process.stdout.write(text);
    return;
  }
  const project = opt('--project', process.env.FIREBASE_PROJECT_ID || 'chicago-61643');
  const account = serviceAccount();
  if (account.project_id && account.project_id !== project) throw new Error(`the key is for project ${account.project_id}, not ${project}`);
  const db = firestore({ project, token: await accessToken(account) });
  if (has('--record')) {
    const meta = JSON.parse(readFileSync(opt('--record'), 'utf8'));
    await record(db, meta);
    console.log(`recorded backups/${meta.date} (${meta.kind}, ${meta.bytes} bytes)`);
    return;
  }
  if (has('--restore')) {
    const data = readBackup(readFileSync(opt('--restore')), key);
    const collections = String(opt('--collections', '')).split(',').map((s) => s.trim()).filter(Boolean);
    if (!collections.length) throw new Error('name the collections to restore: --collections access,waitlist');
    const r = await restore(db, data, { collections, apply: has('--apply') });
    for (const [g, x] of Object.entries(r)) console.log(`${g}: ${x.inBackup} in the backup, ${x.present} still there, ${x.missing} missing${has('--apply') ? `, ${x.added} added back` : ' (dry run: nothing written)'}`);
    return;
  }
  const { file, meta } = await backup({ db, project, out: opt('--out', 'backup'), key, run: opt('--run', process.env.RUN_URL || ''), log: (l) => console.log(l) });
  console.log(`wrote ${path.basename(file)}: ${Object.values(meta.counts).reduce((a, n) => a + n, 0)} documents, ${meta.bytes} bytes, ${meta.kind}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `file=${file}\nmeta=${path.join(path.dirname(file), `firestore-${meta.date}.meta.json`)}\ndate=${meta.date}\nmonth=${meta.date.slice(0, 7)}\nmonthly=${meta.kind === 'monthly'}\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    // Never echo the key, the passphrase or a document; the messages above carry none.
    console.error(`firestore_backup: ${err.message}`);
    process.exit(1);
  });
}
