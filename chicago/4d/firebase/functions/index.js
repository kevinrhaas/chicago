// -----------------------------------------------------------------------
// 4D Chicago's mail (T-3850; Cloud Functions for Firebase, 2nd gen, codebase `chicago`).
// The same approach as the family albums and Tracker (kevinrhaas/custom
// memories/firebase/functions, kevinrhaas/tracker.polecat.live firebase/functions): the
// page writes the Firestore document it already wrote, and a trigger reads it and sends the
// email through Resend. No FormSubmit. The page never says who gets mail beyond a person an
// admin already let in, so nobody can use these to write to strangers:
//
//   messages/{id}    the public site's contact page  → the project's inbox, reply-to the writer
//   bugs/{id}        a bug, a crash, a display reset, a cloud machine lost (the starter's
//                    machine-<name> rows) → the project's inbox (errors are not
//                    mailed; automatic ones at most 3 a person or device a day)
//   waitlist/{email} a player asked for cloud play   → the project's inbox, reply-to them
//   previewlist/{email} a player asked for the Mac and PC preview → the same (T-3956, preview.js)
//   invites/{id}     an admin ticked "Email them"    → that person: a sign-in link (Admin SDK)
//                    that opens the launch page. Only an admin can write one, and only for an
//                    address that already has rights (docs/SIGN-IN.md § rules); this checks
//                    the rights again and sends at most 3 to one person in 10 minutes.
//   access/{email} deleted (Delete my saved data, or an admin took the rights away)
//                    → that person's invitation rows go too (chicagoForget; sends nothing).
//
// Each document is marked afterwards: `mail: sent | failed | skipped`, `mailNote`, `mailAt`
// (invites: `status`, `error`, `doneAt`, which the Admin sheet reads back for its message).
//
// Sent through Resend (resend.com) from noreply@mail.chicago.polecat.live; the key is the
// secret RESEND_API_KEY (firebase functions:secrets:set RESEND_API_KEY). Password reset,
// email verification and Firebase's own sign-in links stay with Firebase Authentication,
// sent from the same domain once it is set as the templates' custom domain.
// Deploy from chicago/4d/firebase/:  firebase deploy --only functions:chicago
// The rules are NOT deployed from here: tools/publish_firestore_rules.mjs publishes
// docs/SIGN-IN.md's block (it carries the owner's address across from the live rules).
// See docs/SIGN-IN.md § Email.
// -----------------------------------------------------------------------

import { onDocumentCreated, onDocumentDeleted } from 'firebase-functions/v2/firestore';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { inviteEmail, waitlistEmail, previewAskEmail, messageEmail, bugEmail, pageUrl, resendBody } from './mail.js';

initializeApp();
const db = getFirestore();
const RESEND_API_KEY = defineSecret('RESEND_API_KEY');
const OPTS = { region: 'us-central1', secrets: [RESEND_API_KEY], retry: false, maxInstances: 2, memory: '256MiB', timeoutSeconds: 30 };
const EMAIL_RE = /^[^\s@/]+@[^\s@/]+\.[^\s@/]{2,}$/;
const DAY = 86_400_000;
export const LIMITS = Object.freeze({
  invite: { per: 10 * 60 * 1000, max: 3 },   // to one person
  auto: { per: DAY, max: 3 },                // crash + display-reset emails, per person or device
  bug: { per: DAY, max: 10 },                // Report a bug emails, per person or device
});

async function send(m) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_API_KEY.value()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(resendBody(m)),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Resend ${res.status}: ${body?.message || body?.name || 'failed'}`);
  return body.id || '';
}

const millis = (v) => v?.toMillis?.() ?? (v ? Date.parse(v) || 0 : 0);
const mark = (ref, mail, note = '') => ref.update({ mail, mailNote: String(note).slice(0, 200), mailAt: FieldValue.serverTimestamp() });

/** Send, then mark the document; never throws. */
async function sendAndMark(ref, m, what) {
  try {
    const id = await send(m);
    logger.info(`${what} sent`, { id });
    await mark(ref, 'sent');
  } catch (err) {
    logger.warn(`${what} not sent`, { error: err.message });
    await mark(ref, 'failed', err.message).catch(() => {});
  }
}

export const chicagoMessage = onDocumentCreated({ ...OPTS, document: 'messages/{id}' }, async (event) => {
  const snap = event.data;
  if (!snap) return;
  await sendAndMark(snap.ref, messageEmail({ message: snap.data(), link: pageUrl('live', 'visitors') }), 'message');
});

export const chicagoBug = onDocumentCreated({ ...OPTS, document: 'bugs/{id}' }, async (event) => {
  const snap = event.data;
  if (!snap) return;
  const report = snap.data();
  if (!['bug', 'crash', 'context', 'machine'].includes(report.kind)) return;   // errors are kept, not mailed
  // A lost cloud machine (the starter's row) carries the player's account id only: name them.
  if (report.kind === 'machine' && !report.email && report.uid) {
    report.email = String((await db.doc(`visitors/${report.uid}`).get().catch(() => null))?.get?.('email') || '');
    if (report.email) await snap.ref.update({ email: report.email }).catch(() => {});
  }
  // One person (or, not signed in, one device) cannot fill the inbox: a looping crash, a
  // stuck key. The page caps itself too; this is the cap the page cannot skip.
  const limit = report.kind === 'bug' ? LIMITS.bug : LIMITS.auto;
  const auto = (k) => k === 'crash' || k === 'context' || k === 'machine';
  const same = report.uid ? db.collection('bugs').where('uid', '==', report.uid) : db.collection('bugs').where('device', '==', report.device || '');
  const since = Date.now() - limit.per;
  const recent = (await same.get()).docs.filter((d) => d.id !== snap.id && d.get('mail') === 'sent'
    && millis(d.get('at')) >= since && (report.kind === 'bug' ? d.get('kind') === 'bug' : auto(d.get('kind')))).length;
  if (recent >= limit.max) { await mark(snap.ref, 'skipped', `${limit.max} already today`); return; }
  const link = `${pageUrl(report.site === 'dev' ? 'dev' : 'live', 'visitors')}?bug=${encodeURIComponent(snap.id)}`;
  await sendAndMark(snap.ref, bugEmail({ report, link }), `${report.kind} report`);
});

export const chicagoWaitlist = onDocumentCreated({ ...OPTS, document: 'waitlist/{email}' }, async (event) => {
  const snap = event.data;
  if (!snap) return;
  await sendAndMark(snap.ref, waitlistEmail({ entry: { ...snap.data(), email: snap.get('email') || event.params.email }, link: pageUrl('live', 'launch') }), 'waitlist');
});

/** A sign-in link for them that opens page (an expired one still opens the page). */
async function signInLink(email, page) {
  const u = new URL(page);
  u.searchParams.set('invited', email);   // the gate finishes the sign-in on any device (js/sign-in.js)
  try {
    return await getAuth().generateSignInWithEmailLink(email, { url: u.href, handleCodeInApp: true });
  } catch (err) {
    // Email link sign-in switched off in the console, or a domain not authorised: the
    // launch page still opens, and they sign in there.
    logger.warn('sign-in link not made; sending the plain page link', { error: err.message });
    return page;
  }
}

export const chicagoInvite = onDocumentCreated({ ...OPTS, document: 'invites/{id}' }, async (event) => {
  const snap = event.data;
  if (!snap) return;
  const inv = snap.data();
  const to = String(inv.email || '').trim().toLowerCase();
  const by = String(inv.by || '').trim().toLowerCase();
  const done = (fields) => snap.ref.update({ ...fields, doneAt: FieldValue.serverTimestamp() });
  try {
    if (!EMAIL_RE.test(to)) throw new Error('not an email');
    const access = (await db.collection('access').doc(to).get()).data();
    const rights = Array.isArray(access?.rights) ? access.rights.filter((r) => r === 'cloud' || r === 'admin' || r === 'preview') : [];
    if (!rights.length) throw new Error('They have no rights to be invited to.');
    const since = Date.now() - LIMITS.invite.per;
    const recent = (await snap.ref.parent.where('email', '==', to).get()).docs
      .filter((d) => d.id !== snap.id && d.get('status') === 'sent' && millis(d.get('at')) >= since).length;
    if (recent >= LIMITS.invite.max) throw new Error('Several invitations went to them just now. Wait a few minutes.');
    let inviter = { email: by };
    try {
      const u = await getAuth().getUserByEmail(by);
      inviter = { name: u.displayName || '', email: (u.email || by).toLowerCase() };
    } catch { /* their address will do */ }
    const link = await signInLink(to, pageUrl(inv.site === 'dev' ? 'dev' : 'live', 'launch'));
    const id = await send(inviteEmail({ to, inviter, rights, link }));
    logger.info('invite sent', { id });
    await done({ status: 'sent' });
  } catch (err) {
    logger.warn('invite not sent', { error: err.message });
    await done({ status: 'failed', error: String(err.message).slice(0, 200) }).catch(() => {});
  }
});

// Rights gone (the person's Delete my saved data, or an admin's Remove): their invitation rows
// go with them, so nothing keyed to their address outlives the rights it was about.
export const chicagoForget = onDocumentDeleted({ region: 'us-central1', retry: false, maxInstances: 2, memory: '256MiB', timeoutSeconds: 30, document: 'access/{email}' }, async (event) => {
  const email = String(event.params.email || '').toLowerCase();
  if (!email) return;
  const rows = (await db.collection('invites').where('email', '==', email).get()).docs;
  if (!rows.length) return;
  const batch = db.batch();
  for (const d of rows) batch.delete(d.ref);
  await batch.commit();
  logger.info('invitations forgotten', { rows: rows.length });
});

// T-3956: the Mac and PC preview: an hour-long download link for people with the preview, and the
// inbox's note when someone asks for it (preview.js; preview-plan.js decides).
import { previewAsk } from './preview.js';
export { chicagoDownload } from './preview.js';
export const chicagoPreviewAsk = previewAsk({ OPTS, sendAndMark, previewAskEmail, pageUrl });

// Console phase 2 (Control): a block that disables the account, erasing one person's data
// everywhere, and the daily retention sweep (control.js; no mail, no secret).
export { chicagoBlock, chicagoErase, chicagoRetention } from './control.js';

// Console phase 4 (Archive and reports): the owner's weekly report, Mondays 08:00 Central,
// through the same Resend helper as every email above (report.js reads the week and says it).
// Its cloud play line reads the starter's ledger when this function's service account may
// read that bucket (docs/SIGN-IN.md § The console); otherwise it points at the console.
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { getStorage } from 'firebase-admin/storage';
import { sendWeeklyReport, LEDGER_BUCKET } from './report.js';
export const chicagoWeeklyReport = onSchedule({ region: 'us-central1', secrets: [RESEND_API_KEY], schedule: 'every monday 08:00', timeZone: 'America/Chicago', retryCount: 0, maxInstances: 1, memory: '256MiB', timeoutSeconds: 120 }, async () => {
  const readLedger = async (month) => {
    try { return JSON.parse((await getStorage().bucket(LEDGER_BUCKET).file(`hours/${month}.json`).download())[0].toString('utf8')); }
    catch (err) { if (err.code === 404) return { sessions: {} }; throw err; }   // no session that month yet
  };
  await sendWeeklyReport({ db, send, logger, readLedger });
});
