/**
 * test_class_together_emulator.mjs — T-3780's Realtime Database rules (firebase/database.rules.json,
 * class-together.js DATABASE_RULES), run for real against the Database emulator.
 *
 * NOT a gate step (the gate has no Java and installs nothing; tools/test_class_together.mjs holds
 * the module in the gate). Run it when the rules change:
 *
 *   npm i --prefix /tmp/fb firebase-tools                       # once (needs Java 11+)
 *   cp firebase/database.rules.json /tmp/fb/
 *   echo '{"database":{"rules":"database.rules.json"},"emulators":{"database":{"port":9000},"ui":{"enabled":false}}}' > /tmp/fb/firebase.json
 *   (cd /tmp/fb && npx firebase emulators:exec --only database --project demo-test \
 *     "node --experimental-eventsource $PWD/tools/test_class_together_emulator.mjs")
 *
 * (Or run the emulator's jar alone, PUT the rules to /.settings/rules.json?ns=demo-test-default-rtdb
 * with `Authorization: Bearer owner`, and run this with FIREBASE_DATABASE_EMULATOR_HOST set.)
 * With --experimental-eventsource the event stream is driven too, between two students.
 *
 * Drives class-together.js's own calls as a teacher, two students of the class, a student of
 * another class and a stranger.
 */
import assert from 'node:assert/strict';
import { openRoom, closeRoom, databaseClient, roomPath, townPath, placeValue, createTown } from '../renderers/web/js/class-together.js';

const HOST = process.env.FIREBASE_DATABASE_EMULATOR_HOST || '127.0.0.1:9000';
const NS = 'demo-test-default-rtdb';
const db = `http://${HOST}`;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const tokenFor = (uid) => `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
  iss: 'https://securetoken.google.com/demo-test', aud: 'demo-test', sub: uid, user_id: uid,
  iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600, auth_time: Math.floor(Date.now() / 1000),
  firebase: { sign_in_provider: 'google.com', identities: {} },
})}.`;
// The emulator's namespace rides on every call as ?ns=.
const fetchFn = (url, init) => fetch(String(url).replace(/\.json\?/, `.json?ns=${NS}&`), init);
const who = (uid, name) => ({ uid, name, idToken: async () => tokenFor(uid) });
const teacher = who('teach1', 'Ms. Rivera'), ann = who('ann1', 'Ann Bee'), ben = who('ben1', 'Ben Cee'),
  other = who('oth1', 'Otto'), stranger = who('str1', 'Stranger');
const cls = { id: 'class1', teacherName: 'Ms. Rivera' };
const as = (account) => databaseClient({ db, account, fetchFn });

let checks = 0;
const ok = async (what, p) => { const r = await p; assert.equal(r.ok, true, `${what}: ${r.why ?? ''}`); checks++; return r; };
const no = async (what, p) => { const r = await p; assert.equal(r.ok, false, `${what} should be refused`); checks++; return r; };

// Nothing outside the two trees.
await no('a stranger writes the root', as(stranger).put('anything', { x: 1 }));
await no('nobody reads the root', as(teacher).get(''));

// The room: only the teacher writes it.
await no('a student opens a room in the teacher\'s name', as(ann).put(roomPath('teach1', 'class1'), { town: true, members: { ann1: 'Ann' }, at: { '.sv': 'timestamp' } }));
await ok('the teacher opens the room', openRoom({ db, account: teacher, fetchFn, cls, members: [{ uid: 'ann1', name: 'Ann Bee' }, { uid: 'ben1', name: 'Ben Cee' }] }));
await no('a room with another field', as(teacher).put(roomPath('teach1', 'class2'), { town: true, members: {}, at: { '.sv': 'timestamp' }, chat: 'hi' }));
await no('a room with a client time', as(teacher).put(roomPath('teach1', 'class2'), { town: true, members: {}, at: 5 }));
await ok('a member reads the room', as(ann).get(roomPath('teach1', 'class1')));
await no('a stranger reads the room', as(stranger).get(roomPath('teach1', 'class1')));
await no('a member changes the room', as(ann).put(`${roomPath('teach1', 'class1')}/members/str1`, 'Stranger'));

// Places: each their own, under the name the room lists, in the room only.
const place = (name) => placeValue({ name, e: 10, n: 20, yaw: 90 });
await ok('a member sends their place', as(ann).put(townPath('teach1', 'class1', '1904', 'ann1'), place('Ann')));
await no('under another name', as(ann).put(townPath('teach1', 'class1', '1904', 'ann1'), place('Annabel')));
await no('as someone else', as(ann).put(townPath('teach1', 'class1', '1904', 'ben1'), place('Ben')));
await no('a stranger sends a place', as(stranger).put(townPath('teach1', 'class1', '1904', 'str1'), place('Stranger')));
await no('a place with a message in it', as(ann).put(townPath('teach1', 'class1', '1904', 'ann1'), { ...place('Ann'), msg: 'hi' }));
await no('a place off the ground', as(ann).put(townPath('teach1', 'class1', '1904', 'ann1'), { ...place('Ann'), e: 1e7 }));
await no('a year that is not one', as(ann).put('town/teach1/class1/1600/ann1', place('Ann')));
await ok('the teacher sends theirs', as(teacher).put(townPath('teach1', 'class1', '1904', 'teach1'), place('Ms. Rivera')));
const seen = await ok('a member reads the class\'s places', as(ben).get(townPath('teach1', 'class1', '1904')));
assert.deepEqual(Object.keys(seen.value).sort(), ['ann1', 'teach1']);
await no('a stranger reads them', as(stranger).get(townPath('teach1', 'class1', '1904')));
await no('a student of another class reads them', as(other).get(townPath('teach1', 'class1', '1904')));
await no('a member clears everyone', as(ann).remove('town/teach1/class1'));
await ok('a member removes their own place', as(ann).remove(townPath('teach1', 'class1', '1904', 'ann1')));

// createTown end to end (sends through the rules; the event stream is not driven here).
let here = { e: 5, n: 6, yaw: 0 };
const ended = [];
const town = createTown({ db, account: ben, teacherUid: 'teach1', classId: 'class1', year: '1904', where: () => here, seen: () => {},
  ended: (w) => ended.push(w), fetchFn, EventSourceImpl: null, setIntervalFn: () => 0, clearIntervalFn: () => {} });
assert.equal(await town.start(), true, 'a member joins the town');
await new Promise((r) => setTimeout(r, 300));
const bens = await ok('their place was accepted', as(teacher).get(townPath('teach1', 'class1', '1904', 'ben1')));
assert.equal(bens.value?.n, 'Ben', 'under the room\'s name for them');
town.stop();
await new Promise((r) => setTimeout(r, 300));
const gone = await ok('and on leaving it is gone', as(teacher).get(townPath('teach1', 'class1', '1904', 'ben1')));
assert.equal(gone.value, null);

// The event stream, for real, where this Node has EventSource (node --experimental-eventsource):
// Ann and Ben each see the other move, and Ann sees Ben leave.
if (typeof globalThis.EventSource === 'function') {
  const ES = class extends globalThis.EventSource { constructor(u) { super(String(u).replace(/\.json\?/, `.json?ns=${NS}&`)); } };
  const views = { ann1: new Map(), ben1: new Map() };
  const spots = { ann1: { e: 1, n: 1, yaw: 0 }, ben1: { e: 40, n: 2, yaw: 180 } };
  const mk = (account) => createTown({ db, account, teacherUid: 'teach1', classId: 'class1', year: '1904', where: () => spots[account.uid],
    seen: (m) => { views[account.uid] = m; }, fetchFn, EventSourceImpl: ES, setIntervalFn: (f) => setInterval(f, 200), clearIntervalFn: clearInterval });
  const a = mk(ann), b = mk(ben);
  assert.equal(await a.start(), true); assert.equal(await b.start(), true);
  const until = async (test, what) => { for (let i = 0; i < 50 && !test(); i++) await new Promise((r) => setTimeout(r, 100)); assert.ok(test(), what); checks++; };
  await until(() => views.ann1.get('ben1')?.e === 40 && views.ben1.get('ann1')?.e === 1, 'each sees the other through the stream');
  assert.equal(views.ann1.get('ben1').name, 'Ben', 'by the first name the room lists');
  assert.ok(views.ann1.get('teach1'), 'and the teacher, who is in town too');
  spots.ben1 = { e: 45.5, n: 2, yaw: 180 };
  await until(() => views.ann1.get('ben1')?.e === 45.5, 'a move reaches the others');
  b.stop();
  await until(() => !views.ann1.has('ben1'), 'and leaving takes them away');
  a.stop();
  await new Promise((r) => setTimeout(r, 300));
}

// Closing: the room and every place go; places are then refused.
await ok('the teacher closes the town', closeRoom({ db, account: teacher, fetchFn, cls }));
assert.equal((await as(teacher).get(roomPath('teach1', 'class1'))).value, null);
await no('a place once the room is closed', as(ann).put(townPath('teach1', 'class1', '1904', 'ann1'), place('Ann')));
await no('a member reads a closed town', as(ann).get(townPath('teach1', 'class1', '1904')));
const late = createTown({ db, account: ann, teacherUid: 'teach1', classId: 'class1', year: '1904', where: () => here, seen: () => {},
  ended: (w) => ended.push(w), fetchFn, EventSourceImpl: null, setIntervalFn: () => 0, clearIntervalFn: () => {} });
assert.equal(await late.start(), false, 'a closed room is not joined');
console.log(`CLASS TOGETHER EMULATOR PASS — ${checks} rule checks through the Realtime Database emulator`);
