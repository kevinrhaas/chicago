// -----------------------------------------------------------------------
// Console phase 2 (Control, owner 2026-11-30): what the console cannot do from a page, done by
// the Admin SDK (Cloud Functions for Firebase, 2nd gen, codebase `chicago`; exported by index.js).
// The decisions are in control-plan.js, which the gate reads (tools/test_console_control.mjs).
//
//   blocks/{email}    written or deleted → a block that says `disable` disables that person's
//                     Firebase account (and signs them out everywhere); lifting it, or its time
//                     running out, enables the account again (chicagoBlock)
//   erasures/{id}     created by the owner in the console → that person's rows go everywhere
//                     (control-plan.js ERASE), their sign-in account too when the row says
//                     `account`; the row is marked { status: done | failed, counts, error,
//                     doneAt } and the console reads it back (chicagoErase)
//   every day, 04:00 Chicago → bug reports and visits older than settings/retention keeps go
//                     (0 keeps forever, the default), blocks whose time ran out are lifted, and
//                     settings/retentionRun says what went (chicagoRetention)
//
// Nothing here sends mail or reads a secret. Logs carry counts, never an address.
// Deploy from chicago/4d/firebase/:  firebase deploy --only functions:chicago
// (the daily job needs Cloud Scheduler, which that deploy turns on for the project).
// -----------------------------------------------------------------------

import { onDocumentWritten, onDocumentCreated } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { ERASE, EMAIL_RE, emailId, accountMove, cutoffs, erasureResult } from './control-plan.js';

// index.js calls initializeApp() before any of these run; read the services when they do.
const db = () => getFirestore();
const BASE = { region: 'us-central1', maxInstances: 2 };

async function uidOf(email) {
  try { return (await getAuth().getUserByEmail(email)).uid; } catch { return ''; }
}

/** Delete every document a query finds, 400 at a time (bounded). → how many went. */
async function deleteQuery(query, pages = 100) {
  let n = 0;
  for (let i = 0; i < pages; i++) {
    const snap = await query.limit(400).get();
    if (snap.empty) break;
    const batch = db().batch();
    for (const d of snap.docs) batch.delete(d.ref);
    await batch.commit();
    n += snap.size;
    if (snap.size < 400) break;
  }
  return n;
}
async function deleteDoc(path) {
  const ref = db().doc(path);
  if (!(await ref.get()).exists) return 0;
  await ref.delete();
  return 1;
}

export const chicagoBlock = onDocumentWritten({ ...BASE, retry: false, memory: '256MiB', timeoutSeconds: 30, document: 'blocks/{email}' }, async (event) => {
  const before = event.data?.before?.exists ? event.data.before.data() : null;
  const after = event.data?.after?.exists ? event.data.after.data() : null;
  const move = accountMove(before, after, Date.now());
  if (move === 'none') return;
  const uid = await uidOf(emailId(event.params.email));
  if (!uid) { logger.info(`block: no account to ${move}`); return; }
  try {
    await getAuth().updateUser(uid, { disabled: move === 'disable' });
    if (move === 'disable') await getAuth().revokeRefreshTokens(uid);
    logger.info(`block: account ${move}d`);
  } catch (err) {
    logger.warn(`block: account not ${move}d`, { error: err.message });
  }
});

export const chicagoErase = onDocumentCreated({ ...BASE, retry: false, memory: '512MiB', timeoutSeconds: 540, document: 'erasures/{id}' }, async (event) => {
  const snap = event.data;
  if (!snap) return;
  const row = snap.data();
  const email = emailId(row.email);
  const counts = {};
  const add = (k, n) => { counts[k] = (counts[k] || 0) + n; };
  let error = '';
  try {
    if (!EMAIL_RE.test(email)) throw new Error('not an email');
    const store = db();
    // Their accounts: the one named, the sign-in for the address, and every visitor row that
    // typed the address (an email-only sign-in has a new account on each device).
    const uids = new Set([String(row.uid || '')].filter(Boolean));
    const signIn = await uidOf(email);
    if (signIn) uids.add(signIn);
    for (const d of (await store.collection('visitors').select('email').get()).docs) {
      if (emailId(d.get('email')) === email) uids.add(d.id);
    }
    for (const uid of uids) {
      for (const c of ERASE.uidDocs) add(c, await deleteDoc(`${c}/${uid}`));
      for (const c of ERASE.uidRows) add(c, await deleteQuery(store.collection(c).where('uid', '==', uid)));
      // A student's member row and hand-ins in each class they are in (users/<uid>/classes names them).
      for (const note of (await store.collection(`users/${uid}/classes`).get()).docs) {
        add('classes', await deleteDoc(`classes/${note.id}/members/${uid}`));
        add('classes', await deleteQuery(store.collection(`classes/${note.id}/handins`).where('uid', '==', uid)));
      }
      // Every class they teach, with all it holds, and its codes.
      for (const cls of (await store.collection('classes').where('teacher', '==', uid).get()).docs) {
        await store.recursiveDelete(cls.ref);
        add('classes', 1);
      }
      add('codes', await deleteQuery(store.collection('codes').where('teacher', '==', uid)));
      for (const t of ERASE.trees) {
        const ref = store.doc(`${t}/${uid}`);
        const parts = await ref.listCollections();
        for (const p of parts) add(t, (await p.select().get()).size);
        await store.recursiveDelete(ref);
      }
      if (row.account === true) {
        try { await getAuth().deleteUser(uid); add('accounts', 1); } catch { /* not a sign-in account (or already gone) */ }
      }
    }
    for (const c of ERASE.emailDocs) add(c, await deleteDoc(`${c}/${email}`));
    for (const c of ERASE.emailRows) add(c, await deleteQuery(store.collection(c).where('email', '==', email)));
  } catch (err) {
    error = err.message || 'failed';
    logger.warn('erasure failed', { error });
  }
  const out = erasureResult(counts, error);
  logger.info(`erasure ${out.status}`, { counts: out.counts });
  await snap.ref.update({ ...out, doneAt: FieldValue.serverTimestamp() }).catch(() => {});
});

export const chicagoRetention = onSchedule({ ...BASE, schedule: 'every day 04:00', timeZone: 'America/Chicago', memory: '256MiB', timeoutSeconds: 540 }, async () => {
  const store = db();
  const out = { bugs: 0, visits: 0, blocks: 0, error: '' };
  try {
    const cut = cutoffs((await store.doc('settings/retention').get()).data() || {}, Date.now());
    if (cut.bugs) out.bugs = await deleteQuery(store.collection('bugs').where('at', '<', Timestamp.fromMillis(cut.bugs)));
    if (cut.visits) out.visits = await deleteQuery(store.collection('visits').where('at', '<', Timestamp.fromMillis(cut.visits)));
    // Blocks whose time ran out are lifted (chicagoBlock enables a disabled account again).
    for (const d of (await store.collection('blocks').where('until', '<', Timestamp.now()).get()).docs) {
      await d.ref.delete();
      await store.collection('audit').add({ by: 'system', action: 'unblock', target: d.id, detail: 'its time ran out', at: FieldValue.serverTimestamp() });
      out.blocks++;
    }
  } catch (err) {
    out.error = String(err.message || 'failed').slice(0, 200);
    logger.warn('retention failed', { error: out.error });
  }
  logger.info('retention', out);
  await store.doc('settings/retentionRun').set({ ...out, at: FieldValue.serverTimestamp() });
});
