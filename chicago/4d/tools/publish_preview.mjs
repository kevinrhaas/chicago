#!/usr/bin/env node
/**
 * publish_preview.mjs: T-3956, publish one Mac or PC preview build (owner, 2026-12-01).
 *
 *   node tools/publish_preview.mjs --platform mac --version 0.1.0 \
 *       --app ~/Chicago4D/slice-app-1904-v2-out/Mac/Chicago4D.app \
 *       --year 1904 --sha <the dev commit it was built from> --notes "1904 Glessner corner, with people" [--signed] [--apply]
 *
 * With --zip <file> --zip-sha256 <its checksum> in place of --app it sends that file as it is, so that
 * people get the very ZIP that was unpacked and walked (build_latest_app.py): zipping an app again
 * gives other bytes. A file with another checksum is refused.
 *
 * Zips the packaged app (a Mac .app with `ditto`, so its signature and links survive; a PC
 * folder with `zip`), takes its SHA-256, uploads it to the private bucket chicago-4d-preview at
 * <platform>/<version>/4D-Chicago-preview-<version>-<Mac|PC>.zip, checks the upload's size,
 * and lists it as builds/<platform>-<version> in Firestore, where people with the preview and the
 * console's Downloads page read it. Without --apply it says what it would do and changes nothing.
 *
 * Runs as the owner's own Google account (gcloud, already signed in on his Mac): an IAM
 * principal, which the Firestore rules do not bind, writes the builds row no page can write.
 * People see one download for each --year, its newest build; a new build of a year takes the old one's place.
 * A build already listed under the same id is never overwritten (`--withdraw <id>` hides one;
 * a new version is a new id). The bucket is never public: the download function hands out
 * hour-long links (firebase/functions/preview.js).
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PROJECT = 'chicago-61643';
export const BUCKET = 'chicago-4d-preview';
export const VERSION_RE = /^\d+\.\d+\.\d+(-[a-z0-9.]+)?$/;

/** builds/<id>: mac-0.1.0 */
export const buildId = (platform, version) => `${platform}-${version}`;
export const fileName = (platform, version) => `4D-Chicago-preview-${version}-${platform === 'pc' ? 'PC' : 'Mac'}.zip`;
export const objectPath = (platform, version) => `${platform}/${version}/${fileName(platform, version)}`;
/** The Firestore fields of a builds row (the server's time is added as `at`). */
export function buildFields({ platform, version, year = '1904', sha = '', bytes, sha256, signed = false, notes = '' }) {
  const S = (v) => ({ stringValue: String(v) });
  return {
    platform: S(platform), version: S(version), year: S(year), sha: S(String(sha).slice(0, 40)), file: S(objectPath(platform, version)),
    bytes: { integerValue: String(Math.round(bytes)) }, sha256: S(sha256), signed: { booleanValue: !!signed },
    notes: S(String(notes).slice(0, 200)), withdrawn: { booleanValue: false },
  };
}
/** Arguments, checked. → { ok, a, why } */
export function parseArgs(argv) {
  const a = { platform: '', version: '', year: '', app: '', zip: '', 'zip-sha256': '', sha: '', notes: '', signed: false, apply: false, withdraw: '' };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, '');
    if (k === 'signed' || k === 'apply') a[k] = true;
    else if (k in a) a[k] = argv[++i] ?? '';
    else return { ok: false, a, why: `unknown argument ${argv[i]}` };
  }
  if (a.withdraw) return /^(mac|pc)-[0-9A-Za-z.-]+$/.test(a.withdraw) ? { ok: true, a } : { ok: false, a, why: 'withdraw a build id like mac-0.1.0' };
  if (!['mac', 'pc'].includes(a.platform)) return { ok: false, a, why: '--platform mac or pc' };
  if (!VERSION_RE.test(a.version)) return { ok: false, a, why: '--version like 0.1.0' };
  if (!/^\d{4}$/.test(a.year)) return { ok: false, a, why: '--year the year the app shows, like 1904' };
  if (a.zip) {
    if (a.app) return { ok: false, a, why: '--app or --zip, not both' };
    if (!/\.zip$/.test(a.zip)) return { ok: false, a, why: '--zip a .zip file' };
    if (!/^[0-9a-f]{64}$/.test(a['zip-sha256'])) return { ok: false, a, why: '--zip-sha256 the checksum the tested ZIP had' };
    return { ok: true, a };
  }
  if (!a.app) return { ok: false, a, why: '--app the packaged app (a .app, or the PC build folder)' };
  if (a.platform === 'mac' && !/\.app\/?$/.test(a.app)) return { ok: false, a, why: 'a Mac build is a .app' };
  return { ok: true, a };
}

const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }).trim();
const token = () => sh('gcloud', ['auth', 'print-access-token']);
const docsUrl = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
async function firestore(method, url, body) {
  const res = await fetch(url, { method, headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const out = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, out };
}
function sha256Of(file) {
  const h = createHash('sha256');
  const fd = fs.openSync(file, 'r');
  const buf = Buffer.alloc(8 << 20);
  for (let n; (n = fs.readSync(fd, buf, 0, buf.length, null)) > 0;) h.update(buf.subarray(0, n));
  fs.closeSync(fd);
  return h.digest('hex');
}

async function main() {
  const p = parseArgs(process.argv.slice(2));
  if (!p.ok) { console.error(`publish_preview: ${p.why}`); process.exit(2); }
  const a = p.a;
  if (a.withdraw) {
    const url = `${docsUrl}/builds/${a.withdraw}?updateMask.fieldPaths=withdrawn`;
    if (!a.apply) { console.log(`would withdraw builds/${a.withdraw} (add --apply)`); return; }
    const r = await firestore('PATCH', url, { fields: { withdrawn: { booleanValue: true } } });
    console.log(r.ok ? `withdrew builds/${a.withdraw}` : `not withdrawn: ${r.status} ${JSON.stringify(r.out).slice(0, 200)}`);
    process.exit(r.ok ? 0 : 1);
  }
  const app = path.resolve((a.zip || a.app).replace(/^~/, os.homedir()));
  if (!fs.existsSync(app)) { console.error(`publish_preview: nothing at ${app}`); process.exit(2); }
  const id = buildId(a.platform, a.version);
  const existing = await firestore('GET', `${docsUrl}/builds/${id}`);
  if (existing.ok) { console.error(`publish_preview: builds/${id} is already published; a new build is a new version`); process.exit(1); }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chicago-preview-'));
  const zip = a.zip ? app : path.join(dir, fileName(a.platform, a.version));
  console.log(`${a.zip ? 'sending as it is' : 'zipping'} ${app}`);
  if (a.zip) { /* made and tested before */ } else if (a.platform === 'mac') sh('ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', app, zip]);
  else sh('zip', ['-q', '-r', '-y', zip, path.basename(app)], { cwd: path.dirname(app) });
  const bytes = fs.statSync(zip).size;
  const sha256 = sha256Of(zip);
  if (a.zip && sha256 !== a['zip-sha256']) { console.error(`publish_preview: ${app} has checksum ${sha256}, not the tested one; nothing sent`); process.exit(1); }
  const dest = `gs://${BUCKET}/${objectPath(a.platform, a.version)}`;
  console.log(`${path.basename(zip)}: ${(bytes / 1024 ** 3).toFixed(2)} GB, sha256 ${sha256}`);
  if (!a.apply) { console.log(`would upload to ${dest} and list builds/${id} (add --apply)`); fs.rmSync(dir, { recursive: true, force: true }); return; }
  execFileSync('gcloud', ['storage', 'cp', zip, dest, `--project=${PROJECT}`], { stdio: ['ignore', 'inherit', 'inherit'] });
  const size = Number(JSON.parse(sh('gcloud', ['storage', 'objects', 'describe', dest, '--format=json'])).size);
  if (size !== bytes) { console.error(`publish_preview: uploaded ${size} bytes, made ${bytes}; not listed`); process.exit(1); }
  const r = await firestore('POST', `${docsUrl}:commit`, { writes: [{
    update: { name: `projects/${PROJECT}/databases/(default)/documents/builds/${id}`, fields: buildFields({ ...a, bytes, sha256 }) },
    updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }], currentDocument: { exists: false } }] });
  fs.rmSync(dir, { recursive: true, force: true });
  if (!r.ok) { console.error(`publish_preview: uploaded, but builds/${id} was not written: ${r.status} ${JSON.stringify(r.out).slice(0, 300)}`); process.exit(1); }
  console.log(`published builds/${id} → ${dest}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
