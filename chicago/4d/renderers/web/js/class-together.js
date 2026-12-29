// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-3780: a class in town together (classroom features 13 and 19). Two things, each the teacher's
 * to turn on for one class, and each silent (no traffic at all) when off:
 *
 *  1. **Lead the class.** The teacher's "Bring the class here" writes where they stand (a year,
 *     a place on the ground, which way they face, and the name of the place) to the class's
 *     Firestore lead document (`classes/<id>/live/lead`, classes.js leadWrite). A student who
 *     turns on **Go with my teacher** reads it every 10 seconds and is taken there whenever it
 *     changes: a stop, not a live position stream, so reads stay small (360 a student-hour).
 *     The stand is the teacher's own feet in the street, so nobody lands inside a house; the
 *     student's router still checks it and sets them down beside it when it is taken.
 *
 *  2. **Classmates in town.** With the teacher's OK for the class, everyone in it who is in the
 *     same year shows as a person in the town, a name card with their first name only, moved
 *     about every 2 seconds through Firebase Realtime Database (REST and its event stream, no
 *     SDK). The room is the teacher's: `rooms/<teacherUid>/<classId>` holds the switch and the
 *     class list (uid: first name), written only by the teacher, so the rules let in only the
 *     students the teacher's own roster names; `town/<teacherUid>/<classId>/<year>/<uid>` is
 *     each one's place, written only by them, read only inside the room. No chat, no messages,
 *     no strangers. Turning it off deletes the room and every place in it.
 *
 * The rules are DATABASE_RULES below (published as database.rules.json; docs/SIGN-IN.md has
 * them in words). Everything but the network and the drawing is pure, for
 * tools/test_class_together.mjs; the Realtime Database emulator runs the rules themselves.
 */

export const LEAD_POLL_MS = 10_000;
export const TOWN_SEND_MS = 2_000;
export const TOWN_STALE_MS = 30_000;
/** A place is sent again only once its owner has moved this far or turned this much. */
export const TOWN_MOVE_M = 0.75;
export const TOWN_TURN_DEG = 12;
export const TOGETHER_LIMITS = Object.freeze({ name: 24, label: 80, members: 60, ground: 30_000 });
import { ROUTE_YEARS } from './teacher-route.js';
export const TOGETHER_YEARS = ROUTE_YEARS;

/** The first name only, as a classmate's card shows it: the first word, letters, up to 24. */
export function firstName(name) {
  const w = String(name ?? '').normalize('NFC').trim().split(/\s+/)[0] ?? '';
  return w.replace(/[^\p{L}\p{M}'\-.]/gu, '').slice(0, TOGETHER_LIMITS.name);
}

const finite = (x) => typeof x === 'number' && Number.isFinite(x);
const onGround = (x) => finite(x) && Math.abs(x) <= TOGETHER_LIMITS.ground;
const yawOf = (x) => (finite(x) ? ((Math.round(x) % 360) + 360) % 360 : 0);

/** A lead stop, checked: where the teacher stands, or null. */
export function leadStopOf(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const year = String(raw.year ?? '');
  if (!TOGETHER_YEARS.includes(year) || !onGround(raw.e) || !onGround(raw.n)) return null;
  return { year, e: Math.round(raw.e * 10) / 10, n: Math.round(raw.n * 10) / 10, yaw: yawOf(raw.yaw),
    label: String(raw.label ?? '').trim().slice(0, TOGETHER_LIMITS.label) };
}

/**
 * Go with my teacher: reads the lead every `every` ms while on, and goes there each time it
 * changes (and once on turning it on, to join the class where it is).
 * @param {object} o
 * @param {() => Promise<{on: boolean, stop: object|null, at: string}|null>} o.read
 * @param {string} o.year                              the year this page holds
 * @param {(stop: object) => void} o.go                take them there (this year)
 * @param {(stop: object) => void} [o.elsewhere]       the teacher is in another year
 * @param {(on: boolean, why?: string) => void} [o.turned]    on, off, or why it stopped
 */
export function createLeadFollower({ read, year, go, elsewhere = () => {}, turned = () => {}, every = LEAD_POLL_MS,
  setTimeoutFn = globalThis.setTimeout?.bind(globalThis), clearTimeoutFn = globalThis.clearTimeout?.bind(globalThis) }) {
  let on = false, timer = null, last = null, busy = false, reads = 0;
  async function poll() {
    if (!on || busy) return;
    busy = true;
    let lead = null;
    try { reads++; lead = await read(); } catch { lead = null; }
    busy = false;
    if (!on) return;
    if (lead && lead.on && lead.stop) {
      const stop = leadStopOf(lead.stop);
      const key = `${lead.at}|${stop?.e}|${stop?.n}|${stop?.year}`;
      if (stop && key !== last) {
        last = key;
        if (stop.year === String(year)) go(stop); else elsewhere(stop);
      }
    } else if (lead && !lead.on) { last = null; }
    timer = setTimeoutFn(poll, every);
  }
  return {
    get on() { return on; },
    get reads() { return reads; },
    start() { if (on) return; on = true; last = null; turned(true); void poll(); },
    stop(why) { if (!on) return; on = false; if (timer != null) clearTimeoutFn(timer); timer = null; turned(false, why); },
  };
}

// ---- Realtime Database ----------------------------------------------------------------------

/** The database's address, from the sign-in config (empty: classmates in town is not offered). */
export function databaseURL(config) {
  const u = String(config?.firebase?.databaseURL ?? '').trim().replace(/\/+$/, '');
  return /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.(firebaseio\.com|firebasedatabase\.app)$/.test(u) ? u : '';
}
const idOk = (s) => /^[A-Za-z0-9_-]{1,128}$/.test(String(s ?? ''));
export const roomPath = (teacherUid, classId) => (idOk(teacherUid) && idOk(classId) ? `rooms/${teacherUid}/${classId}` : null);
export const townPath = (teacherUid, classId, year, uid = null) => {
  if (!idOk(teacherUid) || !idOk(classId) || !TOGETHER_YEARS.includes(String(year))) return null;
  if (uid != null && !idOk(uid)) return null;
  return `town/${teacherUid}/${classId}/${year}${uid != null ? `/${uid}` : ''}`;
};

/** The room the teacher opens: the switch and their class list (uid: first name), at most 60. */
export function roomValue(members, teacher = null) {
  const list = {};
  for (const m of (Array.isArray(members) ? members : []).slice(0, TOGETHER_LIMITS.members)) {
    const n = firstName(m?.name);
    if (idOk(m?.uid) && n) list[m.uid] = n;
  }
  // The teacher is shown by the name the class already knows them by ("Ms. Rivera").
  if (teacher && idOk(teacher.uid)) list[teacher.uid] = String(teacher.name ?? '').replace(/\s+/g, ' ').trim().slice(0, TOGETHER_LIMITS.name) || 'Teacher';
  return { town: true, members: list, at: { '.sv': 'timestamp' } };
}
/** One's own place in town, as sent. */
export function placeValue({ name, e, n, yaw }) {
  return { n: String(name ?? '').slice(0, TOGETHER_LIMITS.name) || 'Classmate', e: Math.round(e * 10) / 10, x: Math.round(n * 10) / 10, h: yawOf(yaw), at: { '.sv': 'timestamp' } };
}
/** A place as read: checked, or null (one's own, and those not heard from for 30 s, are left out by the watcher). */
export function placeOf(uid, v, now = Date.now()) {
  if (!idOk(uid) || !v || typeof v !== 'object') return null;
  if (!onGround(v.e) || !onGround(v.x) || typeof v.n !== 'string') return null;
  // Heard now, by this page's own clock: the server's time and this device's may disagree.
  return { uid, name: v.n.slice(0, TOGETHER_LIMITS.name) || 'Classmate', e: v.e, n: v.x, yaw: yawOf(v.h), at: finite(v.at) ? v.at : 0, heard: now, stale: false };
}
/** Whether a move is worth sending: far enough, turned enough, or quiet too long. */
export function worthSending(prev, next, now, quietMs = 10_000) {
  if (!prev) return true;
  const d = Math.hypot(next.e - prev.e, next.n - prev.n);
  const turn = Math.abs(((next.yaw - prev.yaw + 540) % 360) - 180);
  return d >= TOWN_MOVE_M || turn >= TOWN_TURN_DEG || now - prev.sent >= quietMs;
}

/** REST calls to the database, the account's ID token as `auth`. */
export function databaseClient({ db, account, fetchFn = globalThis.fetch?.bind(globalThis) }) {
  const url = async (path, extra = '') => {
    const token = await account.idToken();
    return `${db}/${path}.json?auth=${encodeURIComponent(token)}${extra}`;
  };
  const call = async (path, method, body) => {
    let res;
    try { res = await fetchFn(await url(path), { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }); }
    catch { return { ok: false, why: 'offline' }; }
    if (!res.ok) return { ok: false, why: res.status === 401 || res.status === 403 ? 'refused' : `failed (${res.status})`, status: res.status };
    let v = null; try { v = await res.json(); } catch { v = null; }
    return { ok: true, value: v };
  };
  return {
    url,
    get: (path) => call(path, 'GET'),
    put: (path, v) => call(path, 'PUT', v),
    remove: (path) => call(path, 'DELETE'),
  };
}

/** The teacher opens the room for a class (the switch and the list), or closes it and clears it. */
export async function openRoom({ db, account, fetchFn, cls, members }) {
  const p = roomPath(account.uid, cls.id);
  if (!p) return { ok: false, why: 'no class' };
  return databaseClient({ db, account, fetchFn }).put(p, roomValue(members, { uid: account.uid, name: cls.teacherName || account.name }));
}
export async function closeRoom({ db, account, fetchFn, cls }) {
  const c = databaseClient({ db, account, fetchFn });
  const town = `town/${account.uid}/${cls.id}`;
  const a = await c.remove(town);
  const b = await c.remove(roomPath(account.uid, cls.id));
  return a.ok && b.ok ? { ok: true } : { ok: false, why: a.why ?? b.why };
}

/**
 * Classmates in town, for one page: sends one's own place (at most every 2 s, only when it
 * moved), and keeps the others' places from the database's event stream.
 * @param {object} o
 * @param {string} o.db
 * @param {object} o.account                { uid, name, idToken() }
 * @param {string} o.teacherUid
 * @param {string} o.classId
 * @param {string} o.year
 * @param {() => ({e: number, n: number, yaw: number}|null)} o.where   one's own place now
 * @param {(places: Map<string, object>) => void} o.seen               the classmates now
 * @param {(why: string) => void} [o.ended]                            the room closed or refused
 * @param {Function} [o.EventSourceImpl]
 */
export function createTown({ db, account, teacherUid, classId, year, where, seen, ended = () => {}, name = null,
  fetchFn = globalThis.fetch?.bind(globalThis), EventSourceImpl = globalThis.EventSource,
  setIntervalFn = globalThis.setInterval?.bind(globalThis), clearIntervalFn = globalThis.clearInterval?.bind(globalThis),
  now = () => Date.now() }) {
  const client = databaseClient({ db, account, fetchFn });
  const base = townPath(teacherUid, classId, year);
  const mine = townPath(teacherUid, classId, year, account.uid);
  const places = new Map();
  let stream = null, timer = null, sent = null, on = false, writes = 0, events = 0, sending = false;
  const tell = () => {
    const out = new Map();
    for (const [uid, p] of places) if (uid !== account.uid && !p.stale) out.set(uid, p);
    seen(out);
  };
  function apply(path, data) {
    // The stream's paths are relative to `base`: "/" (all of it) or "/<uid>" (one place).
    events++;
    const t = now();
    if (path === '/') {
      places.clear();
      for (const [uid, v] of Object.entries(data ?? {})) { const p = placeOf(uid, v, t); if (p) places.set(uid, p); }
    } else {
      const [uid, field] = path.replace(/^\//, '').split('/');
      if (!uid) return;
      if (field) {
        const was = places.get(uid);
        if (!was) return;
        const raw = { n: was.name, e: was.e, x: was.n, h: was.yaw, at: was.at, [field]: data };
        const p = placeOf(uid, raw, t); if (p) places.set(uid, p); else places.delete(uid);
      } else if (data == null) places.delete(uid);
      else { const p = placeOf(uid, data, t); if (p) places.set(uid, p); else places.delete(uid); }
    }
    tell();
  }
  async function listen() {
    if (!on || !EventSourceImpl) return;
    stream?.close?.();
    let u;
    try { u = await client.url(base); } catch { stop('not signed in'); return; }
    if (!on) return;
    stream = new EventSourceImpl(u);
    const read = (ev) => { try { const d = JSON.parse(ev.data); apply(d.path, d.data); } catch { /* a malformed event is skipped */ } };
    stream.addEventListener('put', read);
    stream.addEventListener('patch', (ev) => {
      try { const d = JSON.parse(ev.data); for (const [k, v] of Object.entries(d.data ?? {})) apply(`${d.path.replace(/\/$/, '')}/${k}`, v); } catch { /* skipped */ }
    });
    // The token ran out (an hour): listen again with a fresh one.
    stream.addEventListener('auth_revoked', () => { void listen(); });
    // The room was closed or the rules refuse: stop, and say so.
    stream.addEventListener('cancel', () => stop('closed'));
  }
  async function send() {
    if (!on || sending) return;
    const here = where();
    if (!here || !onGround(here.e) || !onGround(here.n)) return;
    const t = now();
    // Whoever has not been heard from for 30 s is taken for gone (their page closed).
    let gone = false;
    for (const p of places.values()) { const s = t - p.heard > TOWN_STALE_MS; if (s !== p.stale) gone = true; p.stale = s; }
    if (gone) tell();
    // A quiet stretch re-sends so a classmate who stands still is not taken for gone.
    if (!worthSending(sent, here, t, TOWN_STALE_MS / 2)) return;
    sending = true;
    const r = await client.put(mine, placeValue({ name, ...here }));
    sending = false;
    writes++;
    if (r.ok) sent = { ...here, sent: t };
    else if (r.why === 'refused') stop('refused');
  }
  function stop(why = 'off') {
    if (!on) return;
    on = false;
    if (timer != null) clearIntervalFn(timer);
    timer = null;
    stream?.close?.(); stream = null;
    places.clear();
    seen(new Map());
    void client.remove(mine);
    if (why !== 'off') ended(why);
  }
  return {
    get on() { return on; },
    get counts() { return { writes, events }; },
    /** Opens: reads the room (its switch, and the name it lists for this person, which is the
     *  only name the rules let them send), then listens and sends. */
    async start() {
      if (on || !base || !mine) return false;
      on = true;
      const room = await client.get(roomPath(teacherUid, classId));
      const listed = room.ok ? room.value?.members?.[account.uid] : null;
      if (!on) return false;
      if (!room.ok || room.value?.town !== true || !listed) { on = false; ended(room.ok ? 'closed' : room.why ?? 'refused'); return false; }
      name = listed;
      void listen();
      void send();
      timer = setIntervalFn(() => { void send(); }, TOWN_SEND_MS);
      return true;
    },
    stop,
    apply,
  };
}

/**
 * The Realtime Database rules (database.rules.json). Rooms: only the teacher (the uid in the
 * path) writes their room; it is read by them and by the uids their list names. Places: each
 * person writes only their own, only while the room is open and names them (or is theirs), in
 * the shape placeValue gives with the server's time; read only inside the open room. The
 * teacher may clear the whole class's places. Nothing else is readable or writable.
 */
export const DATABASE_RULES = Object.freeze({
  rules: {
    '.read': false,
    '.write': false,
    rooms: {
      $t: {
        $c: {
          '.read': "auth != null && (auth.uid === $t || data.child('members').child(auth.uid).exists())",
          '.write': 'auth != null && auth.uid === $t',
          '.validate': "newData.hasChildren(['town', 'members', 'at'])",
          town: { '.validate': 'newData.isBoolean()' },
          // (The database's rules cannot count children: the list's length is the page's to
          // keep, at 60 and the teacher, and only the teacher writes it.)
          members: {
            $uid: { '.validate': `newData.isString() && newData.val().length > 0 && newData.val().length <= ${TOGETHER_LIMITS.name}` },
          },
          at: { '.validate': 'newData.val() === now' },
          $other: { '.validate': false },
        },
      },
    },
    town: {
      $t: {
        $c: {
          '.read': "auth != null && root.child('rooms').child($t).child($c).child('town').val() === true && (auth.uid === $t || root.child('rooms').child($t).child($c).child('members').child(auth.uid).exists())",
          '.write': 'auth != null && auth.uid === $t && !newData.exists()',
          $year: {
            '.validate': `${TOGETHER_YEARS.map((y) => `$year === '${y}'`).join(' || ')}`,
            $uid: {
              '.write': "auth != null && auth.uid === $uid && (!newData.exists() || (root.child('rooms').child($t).child($c).child('town').val() === true && root.child('rooms').child($t).child($c).child('members').child($uid).exists()))",
              '.validate': "newData.hasChildren(['n', 'e', 'x', 'h', 'at']) && newData.child('n').val() === root.child('rooms').child($t).child($c).child('members').child($uid).val()",
              n: { '.validate': `newData.isString() && newData.val().length <= ${TOGETHER_LIMITS.name}` },
              e: { '.validate': `newData.isNumber() && newData.val() >= -${TOGETHER_LIMITS.ground} && newData.val() <= ${TOGETHER_LIMITS.ground}` },
              x: { '.validate': `newData.isNumber() && newData.val() >= -${TOGETHER_LIMITS.ground} && newData.val() <= ${TOGETHER_LIMITS.ground}` },
              h: { '.validate': 'newData.isNumber() && newData.val() >= 0 && newData.val() < 360' },
              at: { '.validate': 'newData.val() === now' },
              $other: { '.validate': false },
            },
          },
        },
      },
    },
  },
});
