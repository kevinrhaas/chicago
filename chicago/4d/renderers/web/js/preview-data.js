/**
 * T-3956 (owner, 2026-12-01: "add a preview for Mac and pc"): the Mac and PC preview's data,
 * shared by the launch page (portal/launch-access.js) and the console (js/console-downloads.js).
 *
 * Firestore (docs/SIGN-IN.md holds the rules, docs/STUDENT-DATA.md every field):
 *
 *   previewlist/<email>  a player without the preview who asked for it: { email, name, platform
 *                        ('mac' | 'pc' | 'both'), device, site, at }. Letting them in grants the
 *                        `preview` right (access/<email>) and removes the row in one commit.
 *   builds/<id>          a published build (tools/publish_preview.mjs): { platform, version, year, sha,
 *                        file, bytes, sha256, signed, notes, withdrawn, at }. Read by people with
 *                        the preview and by staff; no page writes one.
 *   downloads/<id>       one hour-long link handed out by the chicagoDownload function: { uid,
 *                        email, build, platform, version, site, at }. Staff read them.
 *
 * The files are in a private bucket. A page never has a file's address: it asks the function
 * (config.preview.function) for a link, which checks the right again.
 *
 * Every network call returns { ok, … } or { ok: false, why } and never throws.
 */
import { firestoreClient, usable, emailOk, emailId, cleanRights, grantWrite, inviteWrite, inviteId, plain } from './launch-rights.js';

export const PLATFORMS = Object.freeze(['mac', 'pc']);
export const PLATFORM_WORD = Object.freeze({ mac: 'Mac', pc: 'PC', both: 'Mac and PC' });
export const ASK_LIMITS = Object.freeze({ name: 80, device: 120 });

// ---- pure ------------------------------------------------------------------------------

/**
 * Which preview fits the computer a page is on: 'mac', 'pc', or '' (a phone or tablet, or a
 * system the preview is not built for). An iPad that says it is a Mac has touch points.
 */
export function platformOf({ userAgent = '', platform = '', maxTouchPoints = 0 } = {}) {
  const ua = `${userAgent} ${platform}`;
  if (/iPhone|iPad|iPod|Android|Mobile/i.test(ua)) return '';
  if (/Mac/i.test(ua)) return maxTouchPoints > 1 ? '' : 'mac';
  if (/Win/i.test(ua)) return 'pc';
  return '';
}
/** A short, plain name for the computer and browser a request came from (no version numbers). */
export function deviceWords({ userAgent = '', maxTouchPoints = 0 } = {}) {
  const ua = String(userAgent);
  const os = /iPhone|iPod/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (/Mac/.test(ua) && maxTouchPoints > 1) ? 'iPad'
    : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Win/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : 'Unknown';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'a browser';
  return `${os} · ${browser}`.slice(0, ASK_LIMITS.device);
}
const clip = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const serverTime = (field) => ({ fieldPath: field, setToServerValue: 'REQUEST_TIME' });
const S = (v) => ({ stringValue: String(v ?? '') });
/** A player's own ask, made new only (asking twice is the same as once). */
export function askWrite(r, { email, name = '', platform = 'both', device = '', site = 'live' }) {
  return {
    update: { name: `${r}/previewlist/${emailId(email)}`, fields: {
      email: S(emailId(email)), name: S(clip(name, ASK_LIMITS.name)), platform: S(['mac', 'pc', 'both'].includes(platform) ? platform : 'both'),
      device: S(clip(device, ASK_LIMITS.device)), site: S(site === 'dev' ? 'dev' : 'live') } },
    updateTransforms: [serverTime('at')],
    currentDocument: { exists: false },
  };
}

/** The first builds were all of 1904 and do not say so. */
export const FIRST_YEAR = '1904';
/** A build row as the pages use it. */
export function cleanBuild(d = {}) {
  return {
    id: String(d.id || ''), platform: PLATFORMS.includes(d.platform) ? d.platform : '', version: String(d.version || ''),
    sha: String(d.sha || '').slice(0, 40), file: String(d.file || ''), bytes: Number(d.bytes) || 0, sha256: String(d.sha256 || ''),
    signed: d.signed === true, notes: String(d.notes || ''), year: /^\d{4}$/.test(d.year) ? String(d.year) : FIRST_YEAR, withdrawn: d.withdrawn === true, at: String(d.at || ''),
  };
}
/** The newest build that is not withdrawn, for each platform: { mac, pc } (null when none). */
export function latestBuilds(builds = []) {
  const out = { mac: null, pc: null };
  for (const b of builds.map(cleanBuild)) {
    if (!b.platform || b.withdrawn) continue;
    if (!out[b.platform] || b.at > out[b.platform].at) out[b.platform] = b;
  }
  return out;
}
/** The newest build of each year for each platform, earliest year first: { mac: [...], pc: [...] } (T-3956). */
export function yearBuilds(builds = []) {
  const out = { mac: [], pc: [] };
  for (const b of builds.map(cleanBuild).sort((x, y) => y.at.localeCompare(x.at))) {
    if (b.platform && !b.withdrawn && !out[b.platform].some((o) => o.year === b.year)) out[b.platform].push(b);
  }
  for (const list of Object.values(out)) list.sort((x, y) => x.year - y.year);
  return out;
}
/** 734003200 → "700 MB"; 1.6e9 → "1.5 GB". */
export function sizeWords(bytes) {
  const n = Number(bytes) || 0;
  if (!n) return '';
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(1)} GB`;
  return `${Math.max(1, Math.round(n / 1024 ** 2))} MB`;
}
/** What a download button says under its name. */
export function buildWords(b) {
  if (!b) return 'Not published yet';
  return [b.version && `Version ${b.version}`, sizeWords(b.bytes), b.platform === 'mac' && !b.signed ? 'unsigned test build' : b.platform === 'pc' && !b.signed ? 'unsigned: Windows asks once' : '']
    .filter(Boolean).join(' · ');
}
/** Downloads counted by build id: { [id]: n }. */
export function downloadsByBuild(rows = []) {
  const out = {};
  for (const r of rows) if (r?.build) out[r.build] = (out[r.build] || 0) + 1;
  return out;
}
/** The downloads in each of the last `n` weeks (oldest first): [['Nov 24', 3], …]. */
export function downloadsByWeek(rows = [], now = Date.now(), n = 8) {
  const WEEK = 7 * 86400000;
  const start = now - n * WEEK;
  const counts = new Array(n).fill(0);
  for (const r of rows) {
    const t = Date.parse(r?.at || '');
    if (!Number.isFinite(t) || t < start || t > now) continue;
    counts[Math.min(n - 1, Math.floor((t - start) / WEEK))]++;
  }
  return counts.map((c, i) => [new Date(start + i * WEEK).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), c]);
}
/** What the launch page's Download answer says when it cannot give a link. */
export const DOWNLOAD_WHY = Object.freeze({
  'sign in': 'Sign in again, then press Download.',
  blocked: 'This account cannot download the preview.',
  'no preview': 'Your account does not have the preview yet. Ask for it, and an admin can let you in.',
  'no build': 'There is no build for this computer yet.',
  'too many': 'Ten downloads today is the most. Try again tomorrow.',
  offline: 'Could not reach the download service. Try again.',
  'not set': 'Downloads are not switched on on this copy of the site.',
});

// ---- the network -----------------------------------------------------------------------
const why = (r) => (r.ok ? '' : r.why);
const listOf = async (c, collectionId) => { const r = await c.list(collectionId, 500); return r.ok ? r : { ok: false, why: why(r) }; };

/** A signed-in player asks for the preview. */
export async function askPreview({ projectId, account, fetchFn, platform = 'both', device = '', site = 'live' }) {
  if (!usable(account) || !emailOk(account.email)) return { ok: false, why: 'sign in' };
  const c = firestoreClient({ projectId, account, fetchFn });
  const r = await c.commit([askWrite(c.root, { email: account.email, name: account.name, platform, device, site })]);
  if (r.ok) return r;
  if ((await c.get(`previewlist/${emailId(account.email)}`)).ok) return { ok: true, already: true };
  return r;
}
/** Off the preview's waitlist: the player themself, or an admin naming `email`. */
export async function leavePreview({ projectId, account, fetchFn, email = account?.email }) {
  const c = firestoreClient({ projectId, account, fetchFn });
  return c.commit([{ delete: `${c.root}/previewlist/${emailId(email)}` }]);
}
/** Staff: who asked, oldest first. */
export async function listAsks({ projectId, account, fetchFn }) {
  const r = await listOf(firestoreClient({ projectId, account, fetchFn }), 'previewlist');
  if (!r.ok) return r;
  return { ok: true, asks: r.docs.map((d) => ({ email: d.id, name: d.name ?? '', platform: d.platform ?? 'both', device: d.device ?? '', site: d.site ?? 'live', at: d.at ?? '' }))
    .sort((a, b) => String(a.at).localeCompare(String(b.at))) };
}
/** Admin: let someone in (the preview right, kept beside their others, and the ask goes, in one commit). */
export async function letInPreview({ projectId, account, fetchFn, email, note = '', invite = null }) {
  if (!emailOk(email)) return { ok: false, why: 'not an email' };
  const c = firestoreClient({ projectId, account, fetchFn });
  const had = await c.get(`access/${emailId(email)}`);
  const old = had.ok ? plain(had.body?.fields) : {};
  const rights = cleanRights([...(old.rights || []), 'preview']);
  const id = invite ? inviteId() : '';
  const r = await c.commit([grantWrite(c.root, { email, rights, note: note || old.note || 'from the preview waitlist', by: emailId(account.email) }),
    { delete: `${c.root}/previewlist/${emailId(email)}` },
    ...(id ? [inviteWrite(c.root, { id, email, by: emailId(account.email), site: invite.site })] : [])]);
  return r.ok && id ? { ...r, invite: id } : r;
}
/** People with the preview, and staff: the published builds, newest first. */
export async function listBuilds({ projectId, account, fetchFn }) {
  const r = await listOf(firestoreClient({ projectId, account, fetchFn }), 'builds');
  if (!r.ok) return r;
  return { ok: true, builds: r.docs.map(cleanBuild).sort((a, b) => b.at.localeCompare(a.at)) };
}
/** Staff: every link handed out, newest first. */
export async function listDownloads({ projectId, account, fetchFn }) {
  const r = await listOf(firestoreClient({ projectId, account, fetchFn }), 'downloads');
  if (!r.ok) return r;
  return { ok: true, downloads: r.docs.map((d) => ({ id: d.id, uid: d.uid ?? '', email: d.email ?? '', build: d.build ?? '', platform: d.platform ?? '', version: d.version ?? '', site: d.site ?? 'live', at: d.at ?? '' }))
    .sort((a, b) => String(b.at).localeCompare(String(a.at))) };
}
/**
 * Ask the download function for an hour-long link to a build ({ build } or { platform }).
 * → { ok: true, url, expires, name, bytes, sha256 } or { ok: false, why }
 */
export async function downloadLink({ fn, account, fetchFn = globalThis.fetch?.bind(globalThis), build = '', platform = '' }) {
  if (!fn) return { ok: false, why: 'not set' };
  let token;
  try { token = await account.idToken(); } catch { return { ok: false, why: 'sign in' }; }
  let res;
  try { res = await fetchFn(fn, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(build ? { build } : { platform }) }); }
  catch { return { ok: false, why: 'offline' }; }
  const body = await res.json().catch(() => ({}));
  if (res.ok && body?.ok && /^https:\/\/storage\.googleapis\.com\//.test(String(body.url || ''))) return { ok: true, url: body.url, expires: body.expires || '', name: body.name || '', bytes: body.bytes || 0, sha256: body.sha256 || '' };
  return { ok: false, why: body?.why || `failed (${res.status})` };
}

// ---- ?demo -----------------------------------------------------------------------------
export function demoPreview(now = Date.now()) {
  const iso = (days) => new Date(now - days * 86400000).toISOString();
  const builds = [
    { id: 'mac-0.1.2', platform: 'mac', version: '0.1.2', sha: 'a1b2c3d4e5', file: 'mac/0.1.2/4D-Chicago-preview-0.1.2-Mac.zip', bytes: 1.62e9, sha256: '', signed: false, notes: '1904 Glessner corner and 1835 Sauganash, with people', at: iso(1) },
    { id: 'mac-0.1.1', platform: 'mac', version: '0.1.1', sha: 'f0e1d2c3b4', file: 'mac/0.1.1/4D-Chicago-preview-0.1.1-Mac.zip', bytes: 1.58e9, sha256: '', signed: false, notes: '1904 Glessner corner', at: iso(6) },
  ].map(cleanBuild);
  const asks = [
    { email: 'teacher@example.edu', name: 'A. Teacher', platform: 'pc', device: 'Windows · Edge', site: 'live', at: iso(2) },
    { email: 'reader@example.com', name: 'Sam Reader', platform: 'mac', device: 'Mac · Safari', site: 'live', at: iso(0.4) },
  ];
  const downloads = Array.from({ length: 9 }, (_, i) => ({ id: `d${i}`, uid: `u${i % 4}`, email: `tester${i % 4}@example.com`, build: i < 5 ? 'mac-0.1.2' : 'mac-0.1.1', platform: 'mac', version: i < 5 ? '0.1.2' : '0.1.1', site: 'live', at: iso(i * 1.3) }));
  return { builds, asks, downloads };
}
