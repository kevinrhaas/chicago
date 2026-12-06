/**
 * T-3576: THE SIGN-IN GATE. The owner, 2026-11-13: Google sign-in "when you hit one of the
 * time zone years before hitting the download", or "someone could provide an email to get
 * in if they don't have a Google account and then it's ok to let them in with that", with
 * no server; "you should not have to auth to separate years"; and "I would want to be able
 * to know or get a list ... of everyone who has come in".
 *
 * So boot() waits on signInGate() before the scene is fetched. Every way into a year goes
 * through boot() — the Observatory's cards, the /1812/ /1835/ /1904/ doors, ?year= links —
 * so one gate covers them all. The panel sits inside the arrival device in place of its
 * instruments, offering:
 *
 *   - Continue with Google, and Continue with Microsoft (T-3580): Firebase Auth, a popup
 *     (the whole page to the provider and back when the popup is blocked);
 *   - behind a small grey "No Google or Microsoft account? Sign in with email" link (the
 *     owner: "we really want them to auth through Google"): an email and password (sign
 *     in, create an account, reset it), or the email alone — Firebase anonymous sign-in
 *     plus the typed address, unverified for now.
 *   `providers` in js/sign-in-config.js says which of the four the panel offers.
 *     (Verified email later is Firebase's email-link sign-in on the same project.)
 *
 * Firebase keeps the sign-in on the device (IndexedDB) for the whole site, so the next
 * year, and the next visit, pass straight through. Each entry into a year is written to
 * the visitor list (visitor-store.js) and, when Analytics is configured, logged as an
 * `enter_year` event. Neither write holds up the boot.
 *
 * It never locks anyone out by accident. With the gate off (js/sign-in-config.js), on a
 * host the config does not name, or under automation (navigator.webdriver: the smoke, the
 * photo-match and film tools), it returns at once and loads nothing. If the Firebase SDK
 * cannot load or the service cannot be reached, the visitor goes in and the console says
 * why. This is a front door, not a lock: the town's files are public on a static host.
 *
 * `?signin=preview` shows the panel with the gate off (no Firebase at all), for a look at
 * it before the project exists; both choices simply go in.
 *
 * T-3850, the family albums' and Tracker's user setup: a new password account is sent
 * Firebase's verification email (cloud play and the Admin sheet need a verified address), and
 * an invitation's sign-in link (the mail function, chicago/4d/firebase/functions) is finished
 * here on whatever page it opens, `?invited=<email>` naming the address so it works on any
 * device; the link's own fields are then taken out of the address. An expired link simply
 * shows the panel.
 */
import { SIGN_IN } from './sign-in-config.js';
import { deviceClass, recordEntry, siteOf } from './visitor-store.js';
// Console phase 2: a blocked address is refused here, after sign-in (js/blocks.js; fails open).
import { blockedOut } from './blocks.js';

const FIREBASE = 'https://www.gstatic.com/firebasejs/13.3.0/';
export const EMAIL_KEY = 'chicago4d.signin.email';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Is the config complete enough to start Firebase? */
export function configured(firebase = {}) {
  return ['apiKey', 'authDomain', 'projectId', 'appId'].every(key => String(firebase[key] || '').trim());
}

/**
 * One sign-in for cloud play (tools/stream; the owner, 2026-11-27: "you should have only one sign
 * in for this"). The cloud machine opens the year as #cloud-signin=<pass>, a one-hour Firebase
 * custom token for the player's own account, made by the starter for the player who pressed the
 * cloud button. → the pass, or ''. The gate signs in with it and takes it out of the address.
 */
export function cloudPass(hash) {
  const m = /^#cloud-signin=([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(String(hash || ''));
  return m ? m[1] : '';
}

/** Should this page ask? Pure, so the self-test can hold every branch. */
export function gateMode({ config = SIGN_IN, hostname = '', search = '', webdriver = false } = {}) {
  let preview = false;
  try { preview = new URLSearchParams(search).get('signin') === 'preview'; } catch { /* no URL */ }
  const on = !!config.enabled && configured(config.firebase) && (config.hosts || []).includes(hostname);
  if (on && !webdriver) return 'on';
  if (preview) return 'preview';
  return on ? 'robot' : 'off';
}

export function validEmail(value) {
  return EMAIL_RE.test(String(value || '').trim()) && String(value).trim().length <= 254;
}

function read(storage, key) { try { return storage?.getItem(key) || ''; } catch { return ''; } }
function write(storage, key, value) { try { storage?.setItem(key, value); } catch { /* private mode */ } }
function forget(storage, key) { try { storage?.removeItem(key); } catch { /* private mode */ } }

/** The address an invitation's sign-in link names (`?invited=`), or ''. */
export function invitedEmail(search = '') {
  let v = '';
  try { v = new URLSearchParams(search).get('invited') || ''; } catch { /* no URL */ }
  return validEmail(v) ? v.trim().toLowerCase() : '';
}
/** The fields Firebase's email-link sign-in adds to a page address, and the invitation's own. */
export const LINK_FIELDS = Object.freeze(['apiKey', 'oobCode', 'mode', 'lang', 'continueUrl', 'tenantId', 'invited']);
/** The address without them: what the page shows once the link has done its work. */
export function withoutLinkFields(href) {
  try {
    const u = new URL(href);
    for (const k of LINK_FIELDS) u.searchParams.delete(k);
    return `${u.pathname}${u.search}${u.hash}`;
  } catch { return ''; }
}

/**
 * T-3850: finish an invitation's sign-in link, if this page was opened with one. → true when it
 * signed someone in. Never throws: an expired or used link leaves the visitor to sign in.
 */
async function finishEmailLink({ auth, authMod }, { loc, win, storage }) {
  const href = String(loc?.href || '');
  let isLink = false;
  try { isLink = !!href && !!authMod.isSignInWithEmailLink?.(auth, href); } catch { isLink = false; }
  if (!isLink) return false;
  const email = invitedEmail(loc.search) || (validEmail(read(storage, EMAIL_KEY)) ? read(storage, EMAIL_KEY).trim().toLowerCase() : '');
  let done = false;
  if (email && !(auth.currentUser && !auth.currentUser.isAnonymous && String(auth.currentUser.email || '').toLowerCase() === email)) {
    try {
      await timeout(authMod.signInWithEmailLink(auth, email, href), 10000, 'email link');
      write(storage, EMAIL_KEY, email);
      done = true;
    } catch (err) {
      console.warn('[4D Chicago] sign-in: the invitation link did not sign in (used or out of date); asking instead', err?.code || err);
    }
  }
  const clean = withoutLinkFields(href);
  if (clean) { try { win?.history?.replaceState?.(null, '', clean); } catch { /* the address keeps the link */ } }
  return done;
}

function timeout(promise, ms, what) {
  return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(`${what} timed out`)), ms))]);
}

/** T-3913: the sign-in address this host would like to use. Pure, so the self-test holds it. */
export function authDomainFor(hostname = '', config = SIGN_IN) {
  return (config.sameSiteAuth || []).includes(hostname) ? hostname : config.firebase?.authDomain;
}

/** The site's own address when its copy of Firebase's sign-in pages answers, else firebaseapp.com. */
async function signInAddress(cfg) {
  const own = typeof location === 'undefined' ? '' : authDomainFor(location.hostname, SIGN_IN);
  if (!own || own === cfg.authDomain) return cfg.authDomain;
  try {
    const res = await timeout(fetch('/__/auth/handler.js', { method: 'HEAD', cache: 'no-store' }), 3000, 'sign-in pages');
    if (res.ok) return own;
  } catch { /* not there: fall back */ }
  return cfg.authDomain;
}

let loading = null;
function loadFirebase(cfg) {
  loading ??= startFirebase(cfg);
  return loading;
}

async function startFirebase(cfg, appName) {
  const [appMod, authMod, authDomain] = await Promise.all([
    import(`${FIREBASE}firebase-app.js`),
    import(`${FIREBASE}firebase-auth.js`),
    appName ? cfg.authDomain : signInAddress(cfg),
  ]);
  const app = appMod.initializeApp({
    apiKey: cfg.apiKey, authDomain, projectId: cfg.projectId, appId: cfg.appId,
    ...(cfg.measurementId && !appName ? { measurementId: cfg.measurementId } : {}),
  }, appName);
  const auth = authMod.getAuth(app);
  let analytics = null;
  if (cfg.measurementId && !appName) {
    // Optional and late: Analytics never holds the door.
    analytics = import(`${FIREBASE}firebase-analytics.js`)
      .then(async mod => (await mod.isSupported().catch(() => false)) ? { mod, a: mod.getAnalytics(app) } : null)
      .catch(() => null);
  }
  return { app, auth, authMod, analytics };
}

// Each staff source has its own Firebase Auth instance and project audience.
export async function visitorSourceSession(firebase) {
  if (!configured(firebase)) throw new Error('Incomplete visitor project configuration.');
  const { auth, authMod } = await startFirebase(firebase, 'visitors-' + firebase.projectId);
  await auth.authStateReady();
  return { auth, authMod };
}

/** How a user signed in, in the words the visitor list keeps. */
export function methodOf(user) {
  if (!user) return 'none';
  if (user.isAnonymous) return 'email';
  const provider = user.providerData?.[0]?.providerId || '';
  return METHOD_OF_PROVIDER[provider] || provider || 'other';
}
const METHOD_OF_PROVIDER = { 'google.com': 'google', 'microsoft.com': 'microsoft', password: 'password' };
/** Each way in, in the words the visitors page and the About tab show (T-3580). */
export const METHOD_LABEL = Object.freeze({ google: 'Google', microsoft: 'Microsoft', password: 'Email + password', email: 'Email only' });

/** The ways in this config offers, in the panel's order. Google always comes first. */
export function offered(config = SIGN_IN) {
  const known = ['google', 'microsoft', 'password', 'email'];
  const asked = Array.isArray(config.providers) ? config.providers : ['google', 'email'];
  const list = known.filter(p => asked.includes(p));
  return list.length ? list : ['google', 'email'];
}

/** The grey link's words: name the big buttons the visitor does not have. */
export function manualLabel(providers) {
  const big = providers.filter(p => p === 'google' || p === 'microsoft').map(p => (p === 'google' ? 'Google' : 'Microsoft'));
  return big.length ? `No ${big.join(' or ')} account? Sign in with email` : 'Sign in with email';
}

const GOOGLE_G = '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M21.6 12.23c0-.68-.06-1.36-.18-2.02H12v3.83h5.4a4.62 4.62 0 0 1-2 3.03v2.5h3.24c1.9-1.75 2.96-4.33 2.96-7.34z"/><path d="M12 22c2.7 0 4.97-.9 6.63-2.43l-3.24-2.5c-.9.6-2.04.96-3.39.96-2.6 0-4.81-1.76-5.6-4.12H3.06v2.58A10 10 0 0 0 12 22z" opacity=".8"/><path d="M6.4 13.9a6 6 0 0 1 0-3.8V7.52H3.06a10 10 0 0 0 0 8.96L6.4 13.9z" opacity=".6"/><path d="M12 5.98c1.47 0 2.79.5 3.83 1.5l2.87-2.87A9.62 9.62 0 0 0 12 2a10 10 0 0 0-8.94 5.52L6.4 10.1C7.19 7.74 9.4 5.98 12 5.98z" opacity=".9"/></svg>';
const MICROSOFT_LOGO = '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M3 3h8.5v8.5H3z"/><path d="M12.5 3H21v8.5h-8.5z" opacity=".8"/><path d="M3 12.5h8.5V21H3z" opacity=".8"/><path d="M12.5 12.5H21V21h-8.5z" opacity=".6"/></svg>';

/** The panel, built inside the arrival device. Returns its parts. */
export function buildPanel(doc, { year, providers = ['google', 'email'] }) {
  const has = p => providers.includes(p);
  const manual = has('password') || has('email');
  const el = doc.createElement('section');
  el.id = 'signin';
  el.className = 'signin';
  el.setAttribute('role', 'group');
  el.setAttribute('aria-labelledby', 'signin-title');
  el.innerHTML = `
    <p class="signin-eyebrow"><span>Entry check</span><b></b></p>
    <h2 id="signin-title" class="signin-title" tabindex="-1">Sign in to travel</h2>
    <p class="signin-lede">One sign-in opens every year.</p>
    ${has('google') ? `<button type="button" class="signin-google">${GOOGLE_G}<span>Continue with Google</span></button>` : ''}
    ${has('microsoft') ? `<button type="button" class="signin-microsoft">${MICROSOFT_LOGO}<span>Continue with Microsoft</span></button>` : ''}
    ${manual ? `<button type="button" class="signin-manual" aria-expanded="false" aria-controls="signin-email-form"></button>
    <form id="signin-email-form" class="signin-email" novalidate hidden>
      <label class="visually-hidden" for="signin-email-input">Email</label>
      <input id="signin-email-input" type="email" name="email" inputmode="email" autocomplete="email"
             autocapitalize="off" spellcheck="false" placeholder="you@example.com" required>
      <label class="visually-hidden" for="signin-password-input">Password</label>
      <input id="signin-password-input" type="password" name="password" autocomplete="current-password"
             placeholder="Password" minlength="6">
      <button type="submit" class="signin-enter">Sign in</button>
      <p class="signin-links">
        <button type="button" class="signin-link" data-to="create">New here? Create an account</button>
        <button type="button" class="signin-link" data-to="signin">Have an account? Sign in</button>
        <button type="button" class="signin-link" data-act="reset">Forgot password?</button>
        <button type="button" class="signin-link" data-to="email">Just enter with my email</button>
      </p>
    </form>` : ''}
    <p class="signin-msg" role="status" aria-live="polite"></p>
    <p class="signin-note">We keep your email so we know who has visited. <a href="./privacy.html" target="_blank" rel="noopener">What we keep</a></p>`;
  el.querySelector('.signin-eyebrow b').textContent = year ? String(year) : '';
  const q = sel => el.querySelector(sel);
  if (manual) q('.signin-manual').textContent = manualLabel(providers);
  return {
    el,
    google: q('.signin-google'),
    microsoft: q('.signin-microsoft'),
    manual: q('.signin-manual'),
    form: q('.signin-email'),
    input: q('#signin-email-input'),
    password: q('#signin-password-input'),
    enter: q('.signin-enter'),
    links: [...el.querySelectorAll('.signin-link')],
    msg: q('.signin-msg'),
  };
}

const ENTER_WORDS = { signin: 'Sign in', create: 'Create account', email: 'Enter' };

/**
 * Show the panel and resolve once the visitor is in. Each handler resolves to true (go
 * in), to a string (say it, stay on the panel), or throws an Error whose message is shown.
 *   handlers.google(), handlers.microsoft(), handlers.password(email, password, create),
 *   handlers.reset(email), handlers.email(email)
 */
function askVisitor({ gate, year, providers, handlers, storage }) {
  const doc = gate.ownerDocument;
  const card = gate.querySelector('.gate-card') || gate;
  const parts = buildPanel(doc, { year, providers });
  const title = card.querySelector('#gate-title');
  if (title?.nextSibling) card.insertBefore(parts.el, title.nextSibling); else card.appendChild(parts.el);
  if (parts.input) parts.input.value = read(storage, EMAIL_KEY);
  gate.dataset.signin = 'open';
  // The manual form's mode: sign in or create with a password, or the email alone.
  let mode = providers.includes('password') ? 'signin' : 'email';
  const paintMode = () => {
    if (!parts.form) return;
    parts.form.dataset.mode = mode;
    parts.password.hidden = mode === 'email';
    parts.password.autocomplete = mode === 'create' ? 'new-password' : 'current-password';
    parts.enter.textContent = ENTER_WORDS[mode];
    for (const link of parts.links) {
      const to = link.dataset.to;
      const act = link.dataset.act;
      let show = false;
      if (to === 'create') show = mode === 'signin';
      else if (to === 'signin') show = mode !== 'signin' && providers.includes('password');
      else if (to === 'email') show = mode !== 'email' && providers.includes('email');
      else if (act === 'reset') show = mode === 'signin';
      link.hidden = !show;
    }
  };
  paintMode();
  return new Promise(resolve => {
    let busy = false;
    const buttons = () => [parts.google, parts.microsoft, parts.enter, ...parts.links].filter(Boolean);
    const setBusy = on => {
      busy = on;
      for (const b of buttons()) b.disabled = on;
      parts.el.toggleAttribute('aria-busy', on);
    };
    const say = (text, ok = false) => {
      parts.msg.textContent = text || '';
      parts.msg.classList.toggle('signin-msg-ok', !!ok);
    };
    const done = how => {
      delete gate.dataset.signin;
      parts.el.remove();
      resolve(how);
    };
    const attempt = async (fn, how) => {
      if (busy) return;
      setBusy(true);
      say('');
      try {
        const result = await fn();
        if (result === true) { done(how); return; }
        if (typeof result === 'string') say(result, true);
      } catch (err) {
        say(err?.message || 'That did not work. Try again.');
      }
      setBusy(false);
    };
    parts.google?.addEventListener('click', () => attempt(handlers.google, 'google'));
    parts.microsoft?.addEventListener('click', () => attempt(handlers.microsoft, 'microsoft'));
    if (parts.form) {
      // The owner, 2026-11-13: "we really want them to auth through Google", so the email
      // ways wait behind a small grey link and open only when asked for.
      parts.manual.addEventListener('click', () => {
        parts.form.hidden = false;
        parts.manual.hidden = true;
        parts.manual.setAttribute('aria-expanded', 'true');
        try { parts.input.focus({ preventScroll: true }); } catch { /* old browser */ }
      });
      for (const link of parts.links) {
        link.addEventListener('click', () => {
          if (link.dataset.to) { mode = link.dataset.to; say(''); paintMode(); return; }
          const email = parts.input.value.trim();
          if (!validEmail(email)) { say('Type your email first, then tap Forgot password.'); parts.input.focus(); return; }
          void attempt(() => handlers.reset(email), 'reset');
        });
      }
      parts.form.addEventListener('submit', event => {
        event.preventDefault();
        const email = parts.input.value.trim();
        if (!validEmail(email)) { say('That email does not look right.'); parts.input.focus(); return; }
        if (mode === 'email') { void attempt(() => handlers.email(email), 'email'); return; }
        const password = parts.password.value;
        if (password.length < 6) { say('Use a password of at least 6 characters.'); parts.password.focus(); return; }
        void attempt(() => handlers.password(email, password, mode === 'create'), 'password');
      });
    }
    // Keys typed here are the visitor's, not the walker's.
    parts.el.addEventListener('keydown', event => event.stopPropagation());
    try { (parts.google || parts.microsoft || parts.manual)?.focus({ preventScroll: true }); } catch { /* old browser */ }
  });
}

/** What the visitor reads for each Firebase error code. */
export const AUTH_ERRORS = {
  'auth/popup-closed-by-user': 'Sign-in was closed. Try again, or use another way.',
  'auth/cancelled-popup-request': 'Sign-in was closed. Try again, or use another way.',
  'auth/user-cancelled': 'Sign-in was cancelled. Try again, or use another way.',
  'auth/network-request-failed': 'No connection just now. Try again in a moment.',
  'auth/account-exists-with-different-credential': 'That email has signed in here another way. Use the same way as last time.',
  'auth/operation-not-allowed': 'That way of signing in is not switched on yet. Use another way.',
  'auth/invalid-credential': 'That email and password do not match. Try again, or reset your password.',
  'auth/invalid-login-credentials': 'That email and password do not match. Try again, or reset your password.',
  'auth/wrong-password': 'That email and password do not match. Try again, or reset your password.',
  'auth/user-not-found': 'That email and password do not match. Try again, or create an account.',
  'auth/email-already-in-use': 'That email already has an account. Sign in instead.',
  'auth/weak-password': 'Use a password of at least 6 characters.',
  'auth/invalid-email': 'That email does not look right.',
  'auth/too-many-requests': 'Too many tries. Wait a minute, or reset your password.',
};
const said = (err, fallback) => new Error(AUTH_ERRORS[err?.code] || fallback);

function accountOf({ auth, authMod }, storage, email = '') {
  const user = auth.currentUser;
  if (!user) return null;
  return {
    uid: user.uid,
    email: email || user.email || user.providerData?.find(p => p.email)?.email || '',
    name: user.displayName || user.providerData?.[0]?.displayName || '',
    method: methodOf(user),
    idToken: () => user.getIdToken(),
    signOut: async () => {
      await authMod.signOut(auth);
      forget(storage, EMAIL_KEY);
    },
  };
}

/** Use the same visitor profile for a launch page arrival and a year entry. */
export async function recordSignedInVisitor(account, { projectId, year = '', place = '', loc = globalThis.location, win = globalThis } = {}) {
  if (!account?.uid || !projectId) return false;
  try {
    const { uid, email, name, method } = account;
    return await recordEntry({
      projectId, idToken: await account.idToken(), uid, email, name, method,
      year: String(year || ''), place, device: deviceClass(win), site: siteOf(loc?.hostname, loc?.pathname),
    });
  } catch (err) {
    console.warn('[4D Chicago] sign-in: visit not recorded', err);
    return false;
  }
}

/**
 * The gate. Resolves `{ how, account }` once the visitor may enter. `how` is 'off', 'robot',
 * 'preview', 'returning', 'google', 'microsoft', 'password', 'email' or 'fail-open';
 * `account` ({ email, method, signOut }) is there when someone is signed in. Never rejects.
 */
export async function signInGate({
  year,
  gate = globalThis.document?.getElementById('gate'),
  config = SIGN_IN,
  loc = globalThis.location,
  nav = globalThis.navigator,
  storage = (() => { try { return globalThis.localStorage; } catch { return null; } })(),
  win = globalThis,
  // The launch page records its arrival in afterSignIn, including when it restores a session.
  record = true,
} = {}) {
  const mode = gateMode({ config, hostname: loc?.hostname, search: loc?.search, webdriver: !!nav?.webdriver });
  if (mode === 'off' || mode === 'robot' || !gate) return { how: mode === 'robot' ? 'robot' : 'off' };
  const providers = offered(config);
  if (mode === 'preview') {
    const how = await askVisitor({ gate, year, storage, providers, handlers: {
      google: async () => true,
      microsoft: async () => true,
      password: async email => { write(storage, EMAIL_KEY, email); return true; },
      reset: async () => 'If that email has an account, a reset link is on its way.',
      email: async email => { write(storage, EMAIL_KEY, email); return true; },
    } });
    return { how: 'preview', chose: how, account: {
      email: read(storage, EMAIL_KEY), method: how,
      signOut: async () => forget(storage, EMAIL_KEY),
    } };
  }

  let fb;
  try {
    fb = await timeout(loadFirebase(config.firebase), 12000, 'Firebase');
    // Back from a redirect sign-in (the popup was blocked): settle it before reading the user.
    await timeout(fb.authMod.getRedirectResult(fb.auth).catch(() => null), 8000, 'redirect result').catch(() => null);
    await timeout(fb.auth.authStateReady(), 8000, 'sign-in state');
  } catch (err) {
    loading = null;
    console.warn('[4D Chicago] sign-in: letting the visitor in, Firebase did not start', err);
    return { how: 'fail-open' };
  }

  const { auth, authMod } = fb;
  await finishEmailLink(fb, { loc, win, storage });
  const enter = account => {
    if (!record) return;
    void recordSignedInVisitor(account, { projectId: config.firebase.projectId, year, loc, win });
    if (year) void fb.analytics?.then(an => {
      if (!an) return;
      an.mod.logEvent(an.a, 'enter_year', { year: String(year), method: account?.method || 'none', device: deviceClass(win) });
    }).catch(() => {});
  };

  const pass = cloudPass(loc?.hash);
  if (pass) {
    try { win.history?.replaceState?.(null, '', `${loc.pathname}${loc.search}`); } catch { /* the pass still works */ }
    if (!auth.currentUser) {
      await timeout(authMod.signInWithCustomToken(auth, pass), 8000, 'cloud pass')
        .catch(err => console.warn('[4D Chicago] sign-in: the cloud pass was not taken; asking instead', err));
    }
  }

  const current = auth.currentUser;
  const storedEmail = read(storage, EMAIL_KEY);
  if (current && (!current.isAnonymous || storedEmail)) {
    const account = accountOf(fb, storage, current.isAnonymous ? storedEmail : '');
    await blockedOut({ gate, user: current, projectId: config.firebase.projectId, signOut: account.signOut });
    enter(account);
    return { how: 'returning', account };
  }

  // Google and Microsoft: a popup, or the whole page to the provider and back when the
  // browser blocks the popup (the next boot then passes as 'returning').
  const popup = async (provider, who) => {
    try {
      await authMod.signInWithPopup(auth, provider);
      return true;
    } catch (err) {
      const code = err?.code || '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        await authMod.signInWithRedirect(auth, provider);
        return false;
      }
      console.warn(`[4D Chicago] sign-in: ${who}`, code, err);
      throw said(err, `${who} sign-in did not work here. Try another way.`);
    }
  };

  let typed = '';
  const logLogin = method => void fb.analytics?.then(an => an && an.mod.logEvent(an.a, 'login', { method })).catch(() => {});
  const how = await askVisitor({
    gate, year, storage, providers, handlers: {
      google: () => {
        const provider = new authMod.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        return popup(provider, 'Google');
      },
      microsoft: () => {
        const provider = new authMod.OAuthProvider('microsoft.com');
        provider.setCustomParameters({ prompt: 'select_account' });
        return popup(provider, 'Microsoft');
      },
      password: async (email, password, create) => {
        write(storage, EMAIL_KEY, email);
        try {
          if (create) {
            const made = await authMod.createUserWithEmailAndPassword(auth, email, password);
            // T-3850: the confirmation email (Firebase's template, from the project's own
            // sending address once the templates' custom domain is set). The year opens at
            // once either way; cloud play and admin wait for the confirmed address.
            void authMod.sendEmailVerification?.(made.user, { url: `${loc?.origin || ''}${loc?.pathname || '/'}` })
              ?.catch(err => console.warn('[4D Chicago] sign-in: confirmation email not sent', err?.code || err));
          } else await authMod.signInWithEmailAndPassword(auth, email, password);
          return true;
        } catch (err) {
          console.warn('[4D Chicago] sign-in: password', err?.code, err);
          throw said(err, 'That did not work. Try again, or use another way.');
        }
      },
      reset: async email => {
        try { await authMod.sendPasswordResetEmail(auth, email); } catch (err) {
          if (err?.code === 'auth/invalid-email' || err?.code === 'auth/too-many-requests') throw said(err, '');
          // Anything else: say the same as success, so the panel never tells who has an account.
        }
        return 'If that email has an account, a reset link is on its way.';
      },
      email: async email => {
        typed = email;
        write(storage, EMAIL_KEY, email);
        try {
          if (!auth.currentUser) await timeout(authMod.signInAnonymously(auth), 10000, 'email sign-in');
        } catch (err) {
          // The email is the visitor's ticket in; a Firebase hiccup is not their problem.
          console.warn('[4D Chicago] sign-in: letting the visitor in, email not recorded', err);
        }
        return true;
      },
    },
  });
  logLogin(how);
  const account = accountOf(fb, storage, how === 'email' ? typed : '');
  await blockedOut({ gate, user: auth.currentUser, projectId: config.firebase.projectId, signOut: account?.signOut });
  enter(account);
  return { how, account };
}

const ACCOUNT_WITH = Object.freeze({ google: 'with Google', microsoft: 'with Microsoft', password: 'with a password' });

/**
 * T-3603: the You tab's account line (#s-account). Shown only when someone is signed in;
 * Sign out ends the session and reloads, so the gate asks again before the year.
 */
export function showAccount(doc, account, { reload = () => globalThis.location?.reload() } = {}) {
  const row = doc?.getElementById?.('s-account');
  if (!row) return false;
  if (!account) { row.hidden = true; return false; }
  const who = doc.getElementById('s-account-who');
  const how = doc.getElementById('s-account-how');
  const button = doc.getElementById('s-sign-out');
  const error = doc.getElementById('s-sign-out-error');
  if (who) who.textContent = account.email || 'this device';
  if (how) how.textContent = ACCOUNT_WITH[account.method] || '';
  if (button) {
    button.disabled = false;
    button.onclick = async () => {
      if (button.disabled) return;
      button.disabled = true;
      button.textContent = 'Signing out…';
      if (error) error.hidden = true;
      try {
        await account.signOut();
      } catch {
        button.textContent = 'Sign out';
        button.disabled = false;
        if (error) {
          error.hidden = false;
          error.textContent = 'Could not sign out. Try again.';
        }
        button.focus();
        return;
      }
      reload();
    };
  }
  row.hidden = false;
  return true;
}

/** For the console and the visitors page: who is signed in on this device, and a way out. */
export async function signedInUser(config = SIGN_IN, {
  loc = globalThis.location,
  win = globalThis,
  storage = (() => { try { return globalThis.localStorage; } catch { return null; } })(),
} = {}) {
  if (!configured(config.firebase)) return null;
  const fb = await loadFirebase(config.firebase);
  await fb.auth.authStateReady();
  // The launch page reads who is in this way: an invitation's link opens there (T-3850).
  await finishEmailLink(fb, { loc, win, storage });
  const user = fb.auth.currentUser;
  const email = user?.isAnonymous ? read(storage, EMAIL_KEY) : '';
  const account = user && (!user.isAnonymous || email) ? accountOf(fb, storage, email) : null;
  return { user, account, auth: fb.auth, authMod: fb.authMod };
}
