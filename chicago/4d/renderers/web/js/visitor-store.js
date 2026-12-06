import { hasPlacesRules } from './places-firebase.js';
import { PUBLIC_PLACES } from './visit-destination.js';
/**
 * T-3576: the visitor list, written and read over Firestore's REST API.
 *
 * Two collections, both in the project's default database:
 *   visitors/<uid>  one document per person: email, name, how they signed in, first and
 *                   last time seen, sites visited, years entered and an entry count.
 *   visits/<id>     one document per public year or Place entered, with its destination, time and device.
 *
 * Every call carries the signed-in visitor's Firebase ID token, and the security rules in
 * docs/SIGN-IN.md allow self writes, self reads and authorized console reads.
 * REST rather than the Firestore SDK because the SDK is about a megabyte.
 */

const docsBase = projectId =>
  `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents`;
const docName = (projectId, path) =>
  `projects/${projectId}/databases/(default)/documents/${path}`;

const str = value => ({ stringValue: String(value ?? '') });

/** A random document id, the same shape Firestore's own auto ids take. */
export function autoId(random = Math.random) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let id = '';
  for (let i = 0; i < 20; i++) id += chars[Math.floor(random() * chars.length)];
  return id;
}

/** What kind of device this is, in the three words the visitors page counts by. */
export function deviceClass(win = globalThis) {
  try {
    const coarse = win.matchMedia?.('(pointer: coarse)').matches || (win.navigator?.maxTouchPoints > 0);
    const short = Math.min(win.screen?.width || 0, win.screen?.height || 0);
    if (coarse && short && short < 600) return 'phone';
    if (coarse) return 'tablet';
  } catch { /* an old browser: call it a computer */ }
  return 'computer';
}

function commit(projectId, idToken, writes, fetchFn) {
  return fetchFn(`${docsBase(projectId)}:commit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ writes }),
    keepalive: true,
  });
}

/** Which site a row comes from (the owner, 2026-11-24: one Firebase project serves both). */
export function siteOf(host = globalThis.location?.hostname || '', pathname = globalThis.location?.pathname || '') {
  if (/^dev\./.test(host)) return 'dev';
  if (!/(^|\.)polecat\.live$/.test(host)) return 'local';
  return /^\/4d\/dev(?:\/|$)/.test(pathname) ? 'dev' : 'live';
}

/** Signing in updates the profile. Entering a year or a public Place also writes a visit. */
export function entryWrites({ projectId, uid, email, name, method, year = '', place = '', device, visitId, site = siteOf() }) {
  const visitor = docName(projectId, `visitors/${uid}`);
  const fields = { email: str(email), name: str(name), method: str(method), lastDevice: str(device) };
  const updateTransforms = [
    { fieldPath: 'lastSeen', setToServerValue: 'REQUEST_TIME' },
    { fieldPath: 'sites', appendMissingElements: { values: [str(site)] } },
  ];
  const events = [];
  if (year && !/^[0-9]{4}$/.test(year)) throw new Error('Invalid year.');
  if (place && (year || !PUBLIC_PLACES.includes(place))) throw new Error('Invalid public place.');
  const attributed = hasPlacesRules(projectId);
  if (year || (place && attributed)) {
    updateTransforms.push({ fieldPath: 'visits', increment: { integerValue: '1' } });
    if (year) {
      fields.lastYear = str(year);
      updateTransforms.push({ fieldPath: 'years', appendMissingElements: { values: [str(year)] } });
    }
    events.push({
      update: {
        name: docName(projectId, `visits/${visitId}`),
        fields: { uid: str(uid), email: str(email), method: str(method), ...(year ? { year: str(year) } : {}),
          ...(attributed ? { surface: str(year ? 'years' : 'places'), destination: str(year || place) } : {}),
          device: str(device), site: str(site) },
      },
      updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }],
      currentDocument: { exists: false },
    });
  }
  return {
    first: [{
      update: { name: visitor, fields: { ...fields, ...(year ? { firstYear: str(year) } : {}) } },
      updateTransforms: [{ fieldPath: 'firstSeen', setToServerValue: 'REQUEST_TIME' }, ...updateTransforms],
      currentDocument: { exists: false },
    }, ...events],
    every: [{
      update: { name: visitor, fields },
      updateMask: { fieldPaths: Object.keys(fields) },
      updateTransforms,
      currentDocument: { exists: true },
    }, ...events],
  };
}

/** Record a signed-in arrival and commit any public destination entry with its profile. */
export async function recordEntry({ projectId, idToken, fetchFn = fetch, ...entry }) {
  try {
    const writes = entryWrites({ projectId, visitId: autoId(), ...entry });
    const first = await commit(projectId, idToken, writes.first, fetchFn).catch(() => null);
    if (first?.ok) return true;
    // Both variants use the same entry id so a retry cannot increment the count twice.
    const res = await commit(projectId, idToken, writes.every, fetchFn);
    if (!res.ok) console.warn('[4D Chicago] sign-in: visit not recorded', res.status);
    return res.ok;
  } catch (err) {
    console.warn('[4D Chicago] sign-in: visit not recorded', err);
    return false;
  }
}

/** A Firestore REST value, as plain JavaScript. */
export function fromValue(value) {
  if (!value || typeof value !== 'object') return null;
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('timestampValue' in value) return value.timestampValue;
  if ('nullValue' in value) return null;
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(fromValue);
  if ('mapValue' in value) return fromFields(value.mapValue.fields);
  return null;
}
export function fromFields(fields = {}) {
  const out = {};
  for (const [key, value] of Object.entries(fields || {})) out[key] = fromValue(value);
  return out;
}

async function runQuery(projectId, idToken, structuredQuery, fetchFn = fetch) {
  const res = await fetchFn(`${docsBase(projectId)}:runQuery`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ structuredQuery }),
  });
  if (res.status === 403 || res.status === 401) {
    const err = new Error('This account cannot read the visitor list.');
    err.code = 'denied';
    throw err;
  }
  if (!res.ok) throw new Error(`The visitor list did not load (${res.status}).`);
  const rows = await res.json();
  return rows.filter(row => row.document).map(row => ({
    ...fromFields(row.document.fields),
    id: row.document.name.split('/').pop(),
  }));
}

export function listVisitorIdentityLinks({ projectId, idToken }) {
  return runQuery(projectId, idToken, { from: [{ collectionId: 'visitorIdentityLinks' }] });
}

/** List visitor profiles, most recent first, for authorized console staff. */
export async function listVisitors({ projectId, idToken, fetchFn = fetch }) {
  const rows = await runQuery(projectId, idToken, { from: [{ collectionId: 'visitors' }] }, fetchFn);
  return rows.sort((a, b) => String(b.lastSeen || b.firstSeen || '').localeCompare(String(a.lastSeen || a.firstSeen || '')));
}

/** List public destination entries since a date, most recent first, for authorized console staff. */
export async function listVisits({ projectId, idToken, since, fetchFn = fetch }) {
  return runQuery(projectId, idToken, {
    from: [{ collectionId: 'visits' }],
    where: { fieldFilter: { field: { fieldPath: 'at' }, op: 'GREATER_THAN_OR_EQUAL', value: { timestampValue: since.toISOString() } } },
    orderBy: [{ field: { fieldPath: 'at' }, direction: 'DESCENDING' }],
    limit: 10000,
  }, fetchFn);
}

/**
 * T-3741: messages left on the public site's contact page (site/js/contact.js writes
 * them, signed in or not; the rules in docs/SIGN-IN.md let only the owner read them).
 * Newest first.
 */
export const MESSAGE_FIELDS = ['name', 'email', 'topic', 'message', 'page', 'at'];
export async function listMessages({ projectId, idToken, fetchFn = fetch }) {
  return runQuery(projectId, idToken, {
    from: [{ collectionId: 'messages' }],
    orderBy: [{ field: { fieldPath: 'at' }, direction: 'DESCENDING' }],
    limit: 500,
  }, fetchFn);
}

/**
 * T-3743: crash reports and Report a bug (js/bug-report.js writes them; the rules in
 * docs/SIGN-IN.md let only the owner read). The list reads the short fields only; the
 * picture, the environment, the errors and the steps come with `getBug`, one at a time.
 */
export const BUG_LIST_FIELDS = ['uid', 'email', 'kind', 'comment', 'year', 'site', 'build', 'device', 'gpu', 'place', 'link', 'at'];
export async function listBugs({ projectId, idToken, fetchFn = fetch, limit = 300 }) {
  return runQuery(projectId, idToken, {
    select: { fields: BUG_LIST_FIELDS.map(fieldPath => ({ fieldPath })) },
    from: [{ collectionId: 'bugs' }],
    orderBy: [{ field: { fieldPath: 'at' }, direction: 'DESCENDING' }],
    limit,
  }, fetchFn);
}
export async function getBug({ projectId, idToken, id, fetchFn = fetch }) {
  const res = await fetchFn(`${docsBase(projectId)}/bugs/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!res.ok) throw new Error(`That report did not load (${res.status}).`);
  const doc = await res.json();
  return { id, ...fromFields(doc.fields) };
}
