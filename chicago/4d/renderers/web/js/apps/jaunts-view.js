/**
 * Jaunts, Go to and Roam (SCR 02, 12, 14): the arrival's choices, each its own app on the
 * rail, loaded the first time any of them opens (T-2630; DESIGN §07 "Jaunts", M5).
 *
 * T-4118 (Kevin, 2026-12-09: "move jaunts content to its own left nav items, its like home,
 * roam, go to and jaunt as icons"): the three segments of the one Jaunts app became three apps,
 * Jaunts, Go to and Roam, each with its own rail key. This module is all three screens.
 *
 * They are not a second copy of anything: the Jaunts list and the Go to search are the
 * Welcome card's own (the jaunt preview's list, #welcome-jaunts-content, and the destination
 * search, #welcome-picker), lent to the screen showing them and handed back, ids and listeners
 * intact, the moment the Welcome card is shown again (main.js calls restore() from
 * welcome.show). The Welcome card keeps its choices.
 *
 * Roam pockets the Navigator: it docks the device (its one-time tip is T-2634); in 1871 it lists
 * the three roams (T-3863).
 *
 * `api.jauntsApp` is the one handle every older way in still uses: `segment(name)` opens the app
 * of that name ('jaunts', 'goto' or 'roam'), `current` names the one showing (or shown last), and
 * `restore()` hands back what is lent.
 *
 * T-3672: a route from a teacher (a route link, or Guide's Try it here) is pinned at the top
 * of the Jaunts screen, above the lent list, for as long as it is open
 * (teacher-route-view.js § mountRoutePanel). T-3780: a student's class panel leads it.
 */
import { mountRoutePanel } from '../teacher-route-view.js';
import { mountStudentTogether } from '../class-together-view.js';
import { t } from '../strings/index.js';
import '../strings/after-fire.js';
import '../strings/guide-about.js';

/** The three apps, in rail order (their ids are the old segments' names). */
export const SEGMENTS = [
  { id: 'jaunts', label: 'Jaunts' },
  { id: 'goto', label: 'Go to' },
  { id: 'roam', label: 'Roam' },
];
const IDS = new Set(SEGMENTS.map((s) => s.id));

/** What is lent, across all three screens: node → where it lives. */
const lent = new Map();
/** id → the screen's view ({ el, ctx, show }) while it is mounted. */
const views = new Map();
let last = 'jaunts';
let lastCtx = null;
let routePanel = null;
let togetherPanel = null;

/** Lend a node to `into`, remembering where it lives, so restore() can hand it back. */
function lend(node, into) {
  if (!node || !into || node.parentNode === into) return;
  if (!lent.has(node)) lent.set(node, { parent: node.parentNode, next: node.nextSibling });
  into.append(node);
}

/** Hand every lent node (or those `which` picks) back to the Welcome card, where it lives. */
export function restore(which = null) {
  for (const [node, { parent, next }] of lent) {
    if (which && !which(node)) continue;
    lent.delete(node);
    if (!parent) continue;
    if (next && next.parentNode === parent) parent.insertBefore(node, next); else parent.append(node);
    if (node.id === 'welcome-picker') node.hidden = true;
  }
}

/** The handle main.js, the tour and the tests reach the three screens by. */
export const jauntsApp = {
  /** The one of the three on the device now, else the one shown last. */
  get current() {
    const app = lastCtx?.navigator?.app;
    return IDS.has(app) ? app : last;
  },
  /** Open `id`'s screen ('jaunts', 'goto' or 'roam'). Already on it: shown again at once (true);
   *  else the device opens it (a promise of whether it did). */
  segment(id, { by = 'code' } = {}) {
    if (!IDS.has(id)) return false;
    const view = views.get(id);
    const nav = lastCtx?.navigator;
    if (view && (!nav || nav.app === id)) { view.show({ by }); return true; }
    if (!nav?.select) return false;
    // The rail shows it (shown, below), focus going in when a hand asked.
    return Promise.resolve(nav.select(id, { focus: by === 'hand' })).then((ok) => !!ok);
  },
  restore,
  get lent() { return lent.size; },
};

function publish(ctx) {
  lastCtx = ctx ?? lastCtx;
  if (ctx?.api) ctx.api.jauntsApp = jauntsApp;
}

function make(doc, tag, cls, text) {
  const el = doc.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
}

// ---- Jaunts ---------------------------------------------------------------------------------
function mountJaunts(el, ctx) {
  const doc = el.ownerDocument;
  el.replaceChildren();
  const holder = make(doc, 'div', 'nav-jaunts-list');
  // T-3672: the teacher's route, if one is open, leads the Jaunts screen.
  const routeHost = make(doc, 'div', 'nav-route-host');
  routeHost.hidden = true;
  // T-4123: the year's treks, above the jaunts (ctx.actions.treks; null in a year with none).
  const trekHost = make(doc, 'div', 'nav-trek-host');
  el.append(routeHost, trekHost, holder);
  const intro = doc.createElement('p');
  intro.className = 'nav-sub visit-intro';
  if (ctx.actions?.visitAnchor) el.insertBefore(intro, trekHost);
  routePanel?.destroy();
  routePanel = mountRoutePanel(routeHost, ctx);
  const showTreks = () => {
    const treks = ctx.actions?.treks?.() ?? null;
    intro.textContent = t(treks ? 'guide-about.visit.intro' : 'guide-about.visit.plain');
    if (!treks) return;
    if (!trekHost.firstChild) treks.mountList(trekHost); else treks.refreshList();
  };
  // T-3780: a student's class: Go with my teacher, Walk with my class, above everything.
  togetherPanel?.destroy();
  togetherPanel = null;
  if (ctx?.actions?.together) {
    const togetherHost = make(doc, 'div', 'nav-together-host');
    togetherHost.hidden = true;
    el.prepend(togetherHost);
    togetherPanel = mountStudentTogether(togetherHost, ctx.actions.together);
  }
  return {
    el,
    show() {
      showTreks();
      lend(doc.getElementById('welcome-jaunts-content'), holder);
      ctx.actions?.jauntList?.();
    },
    refresh(c) { routePanel?.refresh(c); },
    destroy() {
      routePanel?.destroy(); routePanel = null;
      togetherPanel?.destroy(); togetherPanel = null;
    },
  };
}

// ---- Go to ----------------------------------------------------------------------------------
function mountGoto(el, ctx) {
  const doc = el.ownerDocument;
  el.replaceChildren();
  const holder = make(doc, 'div', 'nav-goto-search');
  el.append(holder);
  return {
    el,
    show({ by = 'code' } = {}) {
      const picker = doc.getElementById('welcome-picker');
      lend(picker, holder);
      if (picker) picker.hidden = false;
      ctx.actions?.gotoList?.();
      if (by === 'hand') doc.getElementById('welcome-search')?.focus?.({ preventScroll: true });
    },
  };
}

// ---- Roam -----------------------------------------------------------------------------------
const ROAM_WORDS = { before: ['afterfire.before', 'afterfire.beforeSub'], fire: ['afterfire.fire', 'afterfire.fireSub'],
  after: ['afterfire.welcome', 'afterfire.welcomeSub'] };
const ROAM_CHAPTER = { before: 1, fire: 2, after: 3 };
const ROAM_LINE = 'Pocket the Navigator and wander the town on your own.';

function mountRoam(el, ctx) {
  const doc = el.ownerDocument;
  el.replaceChildren();
  // Free roam: a line and the key that pockets the device.
  const roamText = make(doc, 'p', 'nav-sub nav-roam-line', ROAM_LINE);
  const roamKey = make(doc, 'button', 'nav-key nav-roam', 'Free roam');
  roamKey.type = 'button';
  roamKey.addEventListener('click', () => ctx.actions?.freeRoam?.() ?? ctx.navigator?.dock?.());
  // T-3863: in 1871 the three roams (before the fire, the fire, after it), any of them from
  // inside another, the one the visitor is in marked (ctx.actions.roams; null elsewhere).
  const roamList = make(doc, 'div', 'nav-roams');
  roamList.setAttribute('role', 'group');
  roamList.setAttribute('aria-label', t('afterfire.roams'));
  roamList.hidden = true;
  el.append(roamText, roamKey, roamList);
  function render() {
    let roams = null;
    try { roams = ctx.actions?.roams?.() ?? null; } catch { roams = null; }
    const many = Array.isArray(roams) && roams.length > 1;
    roamKey.hidden = many; roamList.hidden = !many;
    roamText.textContent = many ? t('afterfire.roamLine') : ROAM_LINE;
    if (!many) return;
    roamList.replaceChildren(...roams.map((r) => {
      const b = make(doc, 'button', 'nav-key nav-roam-choice');
      b.type = 'button';
      b.dataset.roam = r.id;
      const [head, sub] = ROAM_WORDS[r.id] ?? [r.id, ''];
      // T-3863: a roam may name its own day (Before the fire: the visitor's Season's day).
      // T-4118: the three 1871 roams are Chapters 1, 2 and 3 (before, during, after the fire).
      const chapter = ROAM_CHAPTER[r.id];
      if (chapter) b.append(make(doc, 'small', 'roam-chapter', t('afterfire.chapter', { n: chapter })));
      b.append(make(doc, 'strong', '', t(head)), make(doc, 'span', '', r.sub ?? (sub ? t(sub) : '')));
      if (r.current) {
        b.classList.add('is-on'); b.setAttribute('aria-current', 'true');
        b.append(make(doc, 'em', 'nav-roam-now', t('afterfire.now')));
      }
      b.addEventListener('click', () => { try { r.go(); } finally { render(); } });
      return b;
    }));
  }
  return { el, show: render };
}

const MOUNTS = { jaunts: mountJaunts, goto: mountGoto, roam: mountRoam };

/** One app's screen module, as the rail loads it (nav-rail.js: mount, shown, unmount). */
function screen(id) {
  return {
    mount(el, ctx = {}) {
      views.get(id)?.destroy?.();
      const view = MOUNTS[id](el, ctx);
      views.set(id, view);
      publish(ctx);
      last = id;
      // The rail calls shown() next, which lends the list or the search.
    },
    /** Each time the app is opened (its rail key, a Home choice, G): shown again, so a list the
     *  Welcome card took back is lent to it anew. */
    shown(el, ctx = {}, { by = 'code' } = {}) {
      const view = views.get(id);
      if (!view) return;
      publish(ctx);
      // An old link (?nav=jaunts&tab=goto) names the segment the Jaunts app had: its own app now.
      const tab = ctx.link?.app === 'jaunts' ? ctx.link.tab : null;
      if (id === 'jaunts' && (tab === 'goto' || tab === 'roam') && ctx.navigator?.select) {
        void ctx.navigator.select(tab);
        return;
      }
      last = id;
      view.refresh?.(ctx);
      view.show({ by });
    },
    unmount(el) {
      const view = views.get(id);
      views.delete(id);
      view?.destroy?.();
      // Only what this screen holds goes home; another of the three keeps what it shows.
      restore((node) => el.contains?.(node) ?? true);
      el.replaceChildren();
    },
  };
}

export const jaunts = screen('jaunts');
export const goto = screen('goto');
export const roam = screen('roam');
