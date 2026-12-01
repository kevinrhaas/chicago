// -----------------------------------------------------------------------
// T-3956 (owner, 2026-12-01): the Mac and PC preview.
//
//   chicagoDownload    POST { build } or { platform }, with the player's Firebase ID token.
//                      Someone with the `preview` right (or an admin, or the owner) gets a link
//                      to that build's zip in the private bucket chicago-4d-preview that works
//                      for one hour; one downloads/<id> row is written. preview-plan.js decides.
//   chicagoPreviewAsk  previewlist/<email> created (a player asked for the preview)
//                      → the project's inbox, reply-to them (the same Resend helper as the rest).
//
// The link is a V4 signed URL made with this function's own service account through the IAM
// signBlob call, so that account needs "Service Account Token Creator" on itself and read on the
// bucket (docs/SIGN-IN.md § The Mac and PC preview). Builds are published by
// tools/publish_preview.mjs; nothing here writes one.
// -----------------------------------------------------------------------
import { onRequest } from 'firebase-functions/v2/https';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { defineString } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { getStorage } from 'firebase-admin/storage';
import { PREVIEW_BUCKET, LINK_SECONDS, ORIGINS, pickBuild, decide, saveName, downloadRow } from './preview-plan.js';

// The owner's address, set once at deploy (firebase functions:config is gone; a param asks):
// the owner may download without a grant, as the rules let him do everything else.
const OWNER_EMAIL = defineString('OWNER_EMAIL', { default: '' });
const DAY = 86_400_000;

export const chicagoDownload = onRequest({ region: 'us-central1', cors: [...ORIGINS], maxInstances: 2, memory: '256MiB', timeoutSeconds: 30 }, async (req, res) => {
  if (req.method !== 'POST') { res.status(405).json({ ok: false, why: 'post' }); return; }
  const db = getFirestore();
  const said = (status, why) => res.status(status).json({ ok: false, why });
  let user;
  try {
    const token = String(req.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    user = await getAuth().verifyIdToken(token);
  } catch { said(401, 'sign in'); return; }
  const email = user.email_verified && user.firebase?.sign_in_provider !== 'anonymous' ? String(user.email || '').toLowerCase() : '';
  const ask = typeof req.body === 'object' && req.body ? req.body : {};
  try {
    const [access, block, builds, mine] = await Promise.all([
      email ? db.doc(`access/${email}`).get() : null,
      email ? db.doc(`blocks/${email}`).get() : null,
      db.collection('builds').get(),
      db.collection('downloads').where('uid', '==', user.uid).get(),
    ]);
    const build = pickBuild(builds.docs.map((d) => ({ ...d.data(), id: d.id, at: d.get('at')?.toDate?.().toISOString?.() || '' })), ask);
    const today = mine.docs.filter((d) => (d.get('at')?.toMillis?.() || 0) > Date.now() - DAY).length;
    const owner = !!email && !!OWNER_EMAIL.value() && email === OWNER_EMAIL.value().toLowerCase();
    const verdict = decide({ email, owner, access: access?.exists ? access.data() : null, block: block?.exists ? block.data() : null, today, build });
    if (!verdict.ok) { said(verdict.status, verdict.why); return; }
    const expires = Date.now() + LINK_SECONDS * 1000;
    const [url] = await getStorage().bucket(PREVIEW_BUCKET).file(build.file).getSignedUrl({
      version: 'v4', action: 'read', expires, responseDisposition: `attachment; filename="${saveName(build)}"`,
    });
    const site = /^https:\/\/dev\./.test(String(req.get('Origin') || '')) ? 'dev' : 'live';
    await db.collection('downloads').add({ ...downloadRow({ uid: user.uid, email, build, site }), at: FieldValue.serverTimestamp() });
    logger.info('preview link', { build: build.id, platform: build.platform });
    res.json({ ok: true, url, expires: new Date(expires).toISOString(), name: saveName(build), bytes: build.bytes || 0, sha256: build.sha256 || '' });
  } catch (err) {
    logger.warn('preview link failed', { error: err.message });
    said(500, 'failed');
  }
});

/** A player asked for the preview: tell the project's inbox (index.js passes its sender in). */
export function previewAsk({ OPTS, sendAndMark, previewAskEmail, pageUrl }) {
  return onDocumentCreated({ ...OPTS, document: 'previewlist/{email}' }, async (event) => {
    const snap = event.data;
    if (!snap) return;
    const entry = { ...snap.data(), email: snap.get('email') || event.params.email };
    await sendAndMark(snap.ref, previewAskEmail({ entry, link: pageUrl(entry.site === 'dev' ? 'dev' : 'live', 'visitors') }), 'preview ask');
  });
}
