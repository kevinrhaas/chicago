/**
 * Console phase 2 (Control, owner 2026-11-30): a blocked address, as the sign-in gate sees it.
 *
 * The owner, an admin or a support person writes `blocks/<email>` from the console
 * (js/console-control.js; the rules are in docs/SIGN-IN.md):
 *
 *   blocks/<email>   { email, reason, until (absent: until lifted), disable, by, at }
 *
 * After a sign-in the gate (js/sign-in.js) reads the visitor's own row with their own token and,
 * while it stands, shows a plain refusal in place of the panel and does not enter. The cloud
 * starter refuses the same address (tools/stream/starter/lib.mjs § rightsOf), and a block that
 * says `disable` also has Firebase disable the account itself (firebase/functions/control.js).
 *
 * Like the rest of the gate it fails OPEN: a read that errors, a rule not yet published, an
 * unverified address (the rules let only a verified address read its own row) or an email-only
 * sign-in all go in. It is a front door, not a lock; `disable` is the lock.
 */
const API = 'https://firestore.googleapis.com/v1';

/** Firestore REST timestamp or ISO text or Date or millis, as millis (0 when absent). */
export const millisOf = (v) => {
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return v;
  if (v instanceof Date) return v.getTime();
  if (typeof v === 'object' && 'timestampValue' in v) return Date.parse(v.timestampValue) || 0;
  if (typeof v?.toMillis === 'function') return v.toMillis();
  return Date.parse(String(v)) || 0;
};

/** Does this block row stand now? No `until` means until someone lifts it. */
export function blockActive(block, now = Date.now()) {
  if (!block || typeof block !== 'object') return false;
  const until = millisOf(block.until);
  return !until || until > now;
}

/**
 * The visitor's own block, read with their own token. → { blocked, block } and never throws:
 * anything but a standing row is { blocked: false } (fail open).
 */
export async function readOwnBlock({ projectId, idToken, email, fetchFn = globalThis.fetch?.bind(globalThis), now = Date.now() }) {
  const id = String(email || '').trim().toLowerCase();
  if (!projectId || !idToken || !id || !fetchFn) return { blocked: false };
  try {
    const res = await fetchFn(`${API}/projects/${projectId}/databases/(default)/documents/blocks/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${idToken}` } });
    if (!res.ok) return { blocked: false };
    const f = (await res.json())?.fields || {};
    const block = { email: f.email?.stringValue || id, until: f.until?.timestampValue || '' };
    return { blocked: blockActive(block, now), block };
  } catch {
    return { blocked: false };
  }
}

export const BLOCKED_TITLE = 'This account cannot enter';
export const BLOCKED_TEXT = 'This account cannot enter 4D Chicago. If you think this is a mistake, use the contact page.';

/** The refusal shown in the gate in place of the sign-in panel (the sign-in panel's own styles). */
export function blockedPanel(doc, { signOut } = {}) {
  const el = doc.createElement('section');
  el.id = 'signin';
  el.className = 'signin signin-blocked';
  el.setAttribute('role', 'alert');
  el.innerHTML = `
    <p class="signin-eyebrow"><span>Entry check</span><b></b></p>
    <h2 class="signin-title" tabindex="-1"></h2>
    <p class="signin-lede"></p>
    <p class="signin-note"><a href="/contact/" target="_blank" rel="noopener">Contact page</a></p>
    <button type="button" class="signin-enter">Sign out</button>`;
  el.querySelector('.signin-title').textContent = BLOCKED_TITLE;
  el.querySelector('.signin-lede').textContent = BLOCKED_TEXT;
  const out = el.querySelector('.signin-enter');
  out.onclick = async () => {
    out.disabled = true;
    try { await signOut?.(); } catch { /* reloading asks again either way */ }
    try { globalThis.location?.reload(); } catch { /* not a browser */ }
  };
  return el;
}

/**
 * The gate's check (js/sign-in.js). Resolves at once when the signed-in user may enter; while a
 * block stands it shows the refusal and never resolves, so the year does not load.
 */
export async function blockedOut({ gate, user, projectId, signOut, fetchFn, wait = 5000 }) {
  if (!gate || !user || user.isAnonymous || !user.email || !projectId) return false;
  let r = { blocked: false };
  try {
    const idToken = await user.getIdToken();
    r = await Promise.race([
      readOwnBlock({ projectId, idToken, email: user.email, fetchFn }),
      new Promise(res => setTimeout(() => res({ blocked: false }), wait)),
    ]);
  } catch { r = { blocked: false }; }
  if (!r.blocked) return false;
  const doc = gate.ownerDocument || globalThis.document;
  const card = gate.querySelector?.('.gate-card') || gate;
  const panel = blockedPanel(doc, { signOut });
  const title = card.querySelector?.('#gate-title');
  if (title?.nextSibling) card.insertBefore(panel, title.nextSibling); else card.appendChild(panel);
  gate.dataset.signin = 'blocked';
  panel.querySelector('.signin-title')?.focus?.();
  console.warn('[4D Chicago] sign-in: this address is blocked');
  return new Promise(() => {});
}
