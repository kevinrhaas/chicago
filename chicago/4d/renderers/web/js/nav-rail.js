/**
 * nav-rail.js — the Navigator's app registry and its contextual rail (T-2618,
 * NAV-202; DESIGN §06 "The rail: when each app shows", §14 "App registry").
 *
 * An app is one object, and each lives in its own file under js/apps/, so a lane
 * adds or grows its app without touching this file or navigator.js:
 *
 *   {
 *     id: 'inspect',                 // also data-app on its rail button and its panel
 *     label: 'Inspect',              // the button's name (aria-label, title)
 *     railLabel: 'Inspect',          // optional (T-3629): a shorter name under the rail icon
 *     code: 'SCR 03 · INSPECT',      // the screen header while it is open
 *     icon: '<svg …>',               // a 24-unit, stroke="currentColor" icon (static markup)
 *     order: 20,                     // place in the rail, low first
 *     pin: 'bottom',                 // optional: Guide and Settings sit at the rail's foot
 *     when: (ctx) => bool,           // optional: absent means always
 *     linger: 300,                   // optional: ms an app stays after `when` turns false
 *     badge: (ctx) => bool,          // optional: a lamp dot (e.g. unread What's new)
 *     inRail: false,                 // optional (T-3629): registered and opened by code or
 *                                    // a link (Jump from the year chip, Move from Settings),
 *                                    // but no icon of its own on the rail
 *     expert: true,                  // optional (T-3897): its rail icon shows only in Expert
 *                                    // mode (js/researcher.js); in the simple Navigator it is
 *                                    // off the rail as `inRail: false` is, and still opens by
 *                                    // code or a link (Inspect from E, a tap or its key)
 *     glow: (ctx) => bool,           // optional: the icon glows (the Confidence view is on)
 *     // Then ONE of:
 *     panel: 'nav-home',             // an element already in the page (Home)
 *     load: () => import('./x.js'),  // lazy: a module whose default (or itself) has
 *                                    // mount(el, ctx) and unmount(el, ctx), loaded on first open
 *     mount(el, ctx), unmount(el, ctx), // eager, for something tiny
 *     shown(el, ctx), hidden(el, ctx), // optional, on the app or its module: each time its
 *                                    // screen comes into sight, and when it leaves (another
 *                                    // app opens, or the device docks) — T-2620's sections
 *     launch(ctx),                   // a stub: runs and docks the device — the drawer's
 *                                    // sections until they move in (T-2620). It may go with
 *                                    // a screen: returning false falls through to it.
 *   }
 *
 * The rail shows at most `max` (12) icons, counting only the apps that wear one (T-4118: Home,
 * Jaunts, Go to, Roam, People, Map, Log book, Pack, Guide and Settings in the simple Navigator,
 * and Inspect and Confidence in Expert mode; an app off the rail never takes a place). On a phone
 * the tab bar packs them tighter (navigator.css). Apps whose `when` turns true slide in
 * (240 ms, with a glint) in their order and leave in 160 ms.
 * Opening an app switches the screen with a gentle 160 ms sweep and a steady
 * header. Reduced motion skips the sweep. `ctx` is whatever
 * the device's `context()` returns at that moment, so an app reads the page through
 * it and never imports main.js.
 */
import { t as str } from './strings/index.js';
import './strings/navigator.js';
import { reducedMotion } from './motion.js';

export const MAX_ICONS = 12;
export const SLIDE_MS = 240;
export const EXIT_MS = 160;
export const WARM_MS = 160;
const SEEN_KEY = 'chicago4d.navigator.seen';

/** Rail order: the top group by `order`, then the pinned foot by `order`. */
export function railOrder(apps) {
  const key = (a) => [a.pin === 'bottom' ? 1 : 0, a.order ?? 50, a.id];
  return [...apps].sort((a, b) => {
    const ka = key(a), kb = key(b);
    return ka[0] - kb[0] || ka[1] - kb[1] || String(ka[2]).localeCompare(String(kb[2]));
  });
}

/**
 * Which apps show, given who wants to: at most `max`, and when there are more, the
 * always-on and pinned ones keep their place and the latest contextual ones in
 * order give way.
 */
export function capped(ordered, wants, max = MAX_ICONS, offRail = () => false) {
  // T-4118: an app with no icon (off the rail, or Expert mode's while it is off) takes no place,
  // and is always let through: it still opens by code, and an open one must not be closed.
  const away = ordered.filter((a) => wants.get(a.id) && offRail(a)).map((a) => a.id);
  const on = ordered.filter((a) => wants.get(a.id) && !offRail(a));
  if (on.length <= max) return new Set([...on.map((a) => a.id), ...away]);
  const keep = new Set(on.filter((a) => !a.when || a.pin === 'bottom').map((a) => a.id));
  for (const a of on) {
    if (keep.size >= max) break;
    keep.add(a.id);
  }
  for (const id of away) keep.add(id);
  return keep;
}

function readSeen(storage) {
  try { return new Set(JSON.parse(storage?.getItem(SEEN_KEY) ?? '[]')); } catch { return new Set(); }
}
function writeSeen(storage, seen) {
  try { storage?.setItem(SEEN_KEY, JSON.stringify([...seen])); } catch { /* a convenience */ }
}

export function createRail({
  rail,
  screens,
  codeEl = null,
  doc = rail?.ownerDocument ?? globalThis.document,
  context = () => ({}),
  before = null,                 // the element new buttons go in front of (the collapse key)
  onOpen = () => {},             // the device opens to show an app's screen
  onLaunch = () => {},           // a launch stub ran: the device docks
  again = () => false,           // the open app's own key pressed again: true when the device closed for it
  reduced = () => reducedMotion(), // T-3671: Settings › Look › Motion (js/motion.js)
  storage = (() => { try { return globalThis.localStorage; } catch { return null; } })(),
  now = () => (globalThis.performance?.now?.() ?? Date.now()),
  wait = (fn, ms) => setTimeout(fn, ms),
  max = MAX_ICONS,
  // T-3897: is Expert mode on? Read at every evaluate, so the switch needs no wiring here.
  expert = () => !!doc?.documentElement?.hasAttribute?.('data-researcher-mode'),
} = {}) {
  /** Off the rail: registered with `inRail: false`, or an Expert mode app while it is off. */
  const offRail = (app) => app.inRail === false || (!!app.expert && !expert());
  const apps = new Map(); // id → { app, button, shown, leaveAt, panel, mounted, module }
  const seen = readSeen(storage);
  // T-2622 (§14 Accessibility): the rail is a tablist and each app a tab of it, its
  // screen a tabpanel. The tabs sit in a wrapper of their own (display: contents, so the
  // rail lays them out as before), because the rail also holds the collapse key, and a
  // tablist may own nothing but tabs.
  const list = rail ? (rail.querySelector?.('.nav-tabs') ?? (() => {
    const el = doc.createElement('div');
    el.className = 'nav-tabs';
    el.setAttribute('role', 'tablist');
    el.setAttribute('aria-label', rail.getAttribute?.('aria-label') || 'Navigator apps');
    el.setAttribute('aria-orientation', 'vertical');
    rail.insertBefore(el, before ?? null);
    return el;
  })()) : null;
  let current = null;
  let switching = 0;
  let dockedSelection = -1;
  let tabStop = null;

  // Jump and Move have screens but no rail icon. Keep the rail reachable by Tab
  // while either is open, without calling its visible fallback the selected app.
  // A contextual icon that leaves, or an app that unregisters, must not strand it.
  function syncTabStop() {
    const eligible = (s) => s?.shown && !offRail(s.app) && !s.button.hidden;
    const next = [apps.get(current), apps.get(tabStop), apps.get('home'),
      ...railOrder([...apps.values()].map((s) => s.app)).map((a) => apps.get(a.id))].find(eligible);
    tabStop = next?.app.id ?? null;
    for (const s of apps.values()) s.button.tabIndex = s === next ? 0 : -1;
  }

  function makeButton(app) {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'nav-app';
    b.dataset.app = app.id;
    b.id = `nav-tab-${app.id}`;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-label', app.label);
    b.setAttribute('aria-selected', 'false');
    // Tab reaches one visible rail icon; the arrows move along it without opening an app.
    b.tabIndex = -1;
    b.title = app.label;
    if (app.pin === 'bottom') b.classList.add('nav-app-foot');
    if (typeof app.icon === 'string') b.insertAdjacentHTML?.('beforeend', app.icon);
    else if (app.icon) b.append(app.icon);
    // T-3629: every icon carries its name under it, as a game's tab bar does.
    const name = doc.createElement('span');
    name.className = 'nav-app-label';
    name.setAttribute('aria-hidden', 'true');
    name.textContent = app.railLabel ?? app.label;
    b.append(name);
    const dot = doc.createElement('span');
    dot.className = 'nav-app-dot';
    dot.setAttribute('aria-hidden', 'true');
    b.append(dot);
    b.hidden = !!app.when || offRail(app);
    if (offRail(app)) b.classList.add('nav-app-off-rail');
    // The teen playtest (2026-12-05): the rail's Jaunts key reopened the last segment (Go to).
    // A rail key says it was one (`key`), so an app can open on its own first screen.
    // Kevin 2026-12-11 ("click on them again and close dismiss that, probably the same with
    // everything"): a click or tap on the key of the app on screen puts the device away, as it
    // opened it. A key pressed from the keyboard (Enter or Space: a click of `detail` 0) still
    // only selects its tab; the keyboard closes the device with Escape or N.
    b.addEventListener('click', (e) => {
      if (e?.detail > 0 && current === app.id && again(app.id)) return;
      void select(app.id, { by: 'hand', key: true });
    });
    return b;
  }

  function place() {
    if (!rail) return;
    const order = railOrder([...apps.values()].map((s) => s.app));
    let firstFoot = true;
    for (const app of order) {
      const s = apps.get(app.id);
      s.button.classList.toggle('nav-app-foot-first', app.pin === 'bottom' && firstFoot);
      if (app.pin === 'bottom') firstFoot = false;
      list.append(s.button);
    }
  }

  function register(app) {
    if (!app?.id || !app.label) throw new Error('navigator.register needs at least { id, label }');
    if (apps.has(app.id)) throw new Error(`navigator.register: ${app.id} is already registered`);
    // One way to show it — a panel, a lazy module or an eager mount — and/or a launch; a
    // launch that returns false falls through to the screen (People: the drawer in 1835,
    // its own screen in 1904).
    const screens = ['panel', 'load', 'mount'].filter((k) => app[k]);
    const bad = app.panel && app.load ? true : screens.length > 2 || (!screens.length && !app.launch) || (app.load && app.mount);
    if (bad) throw new Error(`navigator.register: ${app.id} needs one of panel, load or mount, or a launch`);
    const s = { app, button: makeButton(app), shown: !app.when, leaveAt: null, slideId: 0, panel: null, mounted: false, module: null, loading: null };
    apps.set(app.id, s);
    place();
    syncTabStop();
    return () => unregister(app.id);
  }

  function unregister(id) {
    const s = apps.get(id);
    if (!s) return false;
    if (s.mounted) (s.module ?? s.app).unmount?.(s.panel, context());
    s.button.remove?.();
    if (s.panel && !s.app.panel) s.panel.remove?.();
    apps.delete(id);
    if (current === id) current = null;
    syncTabStop();
    return true;
  }

  function slide(s, on) {
    const b = s.button;
    // A target can disappear and return before the previous slide finishes.
    const slideId = ++s.slideId;
    b.classList.remove('is-entering', 'is-leaving');
    if (offRail(s.app)) { b.hidden = true; return; }
    if (on) {
      b.hidden = false;
      if (!reduced()) {
        b.classList.add('is-entering');
        wait(() => { if (s.slideId === slideId) b.classList.remove('is-entering'); }, SLIDE_MS);
      }
      if (s.app.when && !seen.has(s.app.id)) { b.classList.add('is-new'); describe(s); }
    } else if (reduced()) {
      b.hidden = true;
    } else {
      b.classList.add('is-leaving');
      wait(() => { if (s.slideId === slideId) { b.hidden = true; b.classList.remove('is-leaving'); } }, EXIT_MS);
    }
  }

  /** Re-read every app's `when`, `badge` and `glow`; slide the changes in and out. */
  function evaluate(t = now()) {
    const ctx = context();
    const wants = new Map();
    for (const s of apps.values()) {
      let want = true;
      if (s.app.when) {
        try { want = !!s.app.when(ctx); } catch { want = false; }
      }
      if (want) s.leaveAt = null;
      else if (s.shown && s.app.linger) {
        s.leaveAt ??= t + s.app.linger;
        if (t < s.leaveAt) want = true;
      }
      wants.set(s.app.id, want);
    }
    const order = railOrder([...apps.values()].map((s) => s.app));
    const show = capped(order, wants, max, offRail);
    for (const s of apps.values()) {
      const on = show.has(s.app.id);
      if (on !== s.shown) { s.shown = on; if (!on) s.leaveAt = null; slide(s, on); }
      let badge = false, glow = false;
      try { badge = !!s.app.badge?.(ctx); } catch { /* a badge is decoration */ }
      try { glow = !!s.app.glow?.(ctx); } catch { /* so is a glow */ }
      // T-3897: Expert mode turned on or off since the last look: an app it holds steps on or off.
      const off = offRail(s.app);
      s.button.classList.toggle('nav-app-off-rail', off);
      if (s.shown && !s.button.classList.contains('is-leaving') && s.button.hidden !== off) s.button.hidden = off;
      s.button.classList.toggle('is-badged', badge);
      s.button.classList.toggle('is-glowing', glow);
      describe(s);
    }
    // An open app whose `when` let go closes back to Home.
    if (current && !apps.get(current)?.shown && apps.has('home')) void select('home', { by: 'quiet' });
    syncTabStop();
    return [...show];
  }

  // T-3671 (WCAG 1.3.1, 1.4.1): what the lamp dot and the glow say by colour alone, said in
  // words too. A description, not a change of name, so the name stays the label you see.
  function describe(s) {
    const b = s.button;
    const words = [b.classList.contains('is-glowing') && str('nav.a11y.on'),
      b.classList.contains('is-new') && str('nav.a11y.new'),
      b.classList.contains('is-badged') && str('nav.a11y.unread')].filter(Boolean).join(', ');
    if (words) b.setAttribute('aria-description', words);
    else b.removeAttribute?.('aria-description');
  }

  // T-3671 (1.3.1): every app's screen opens on a heading that names it (visually hidden:
  // the device's header already shows the name). Home's is in the markup. Some screens
  // redraw themselves whole, so it is put back each time the screen shows.
  function headScreen(s) {
    const panel = s.panel;
    if (!panel || s.app.panel || !panel.prepend) return;
    const id = `nav-app-${s.app.id}-title`;
    let h = doc.getElementById?.(id) ?? null;
    // A screen that carries a top heading of its own (the sections' head, a building's
    // name) needs no second one.
    if ([...(panel.querySelectorAll?.('h1, h2') ?? [])].some((x) => x !== h)) { h?.remove?.(); return; }
    if (h && h.parentElement === panel && panel.firstElementChild === h) return;
    h ??= doc.createElement('h2');
    h.id = id;
    h.className = 'visually-hidden nav-screen-title';
    h.textContent = s.app.label;
    panel.prepend(h);
  }

  function panelFor(s) {
    if (s.panel) return s.panel;
    if (s.app.panel) s.panel = doc.getElementById?.(s.app.panel) ?? screens?.querySelector?.(`#${s.app.panel}`) ?? null;
    if (!s.panel) {
      const el = doc.createElement('div');
      el.className = 'nav-screen';
      el.id = `nav-app-${s.app.id}`;
      el.dataset.app = s.app.id;
      el.setAttribute('role', 'tabpanel');
      el.setAttribute('aria-labelledby', s.button.id);
      // Focus moves into the app on open (navigator.js), so its screen takes focus.
      el.tabIndex = -1;
      el.hidden = true;
      screens?.append(el);
      s.panel = el;
    }
    s.panel.dataset.app ??= s.app.id;
    if (s.panel.getAttribute?.('role') !== 'tabpanel') s.panel.setAttribute?.('role', 'tabpanel');
    if (s.panel.id) s.button.setAttribute('aria-controls', s.panel.id);
    return s.panel;
  }

  /** Prepare only an app's code. No screen, mount, seen marker or choice changes. */
  function preload(id) {
    const s = apps.get(id);
    if (!s) return Promise.resolve(false);
    if (!s.app.load || s.module) return Promise.resolve(true);
    if (!s.loading) {
      s.loading = Promise.resolve().then(() => s.app.load()).then((mod) => {
        if (apps.get(id) !== s) return false;
        s.module = mod?.default ?? mod;
        return true;
      }).catch((error) => {
        s.loading = null; // A later open may retry a failed optional preparation.
        throw error;
      });
    }
    return s.loading;
  }

  async function select(id, { by = 'code', key = false } = {}) {
    const s = apps.get(id);
    if (!s) return false;
    const ticket = ++switching;
    const ctx = context();
    if (s.app.when && !seen.has(id)) { seen.add(id); writeSeen(storage, seen); }
    s.button.classList.remove('is-new');
    describe(s);
    // Await only what is asynchronous: an app already mounted (or mounted synchronously)
    // switches in the same task, so a caller can focus into it at once (G and Go to).
    const settle = (v) => (v && typeof v.then === 'function' ? v : null);
    if (s.app.launch) {
      let handled = s.app.launch(ctx);
      if (settle(handled)) handled = await handled;
      if (ticket !== switching || apps.get(id) !== s) return false;
      if (handled !== false) { onLaunch(id, by); return true; }
      if (!s.app.panel && !s.app.load && !s.app.mount) return false;
    }
    const panel = panelFor(s);
    if (!s.mounted) {
      if (s.app.load && !s.module) await preload(id);
      if (ticket !== switching || apps.get(id) !== s) return false; // a later choice won the race
      const mounting = settle((s.module ?? s.app).mount?.(panel, ctx));
      if (mounting) await mounting;
      s.mounted = true;
      if (ticket !== switching) return false;
    }
    headScreen(s);
    const was = current;
    const prev = was && was !== id ? apps.get(was) : null;
    if (prev?.mounted) (prev.module ?? prev.app).hidden?.(prev.panel, ctx);
    current = id;
    for (const other of apps.values()) {
      const on = other.app.id === id;
      other.button.classList.toggle('is-on', on);
      other.button.setAttribute('aria-selected', String(on));
      if (other.panel) other.panel.hidden = !on;
    }
    syncTabStop();
    if (codeEl && s.app.code) codeEl.textContent = s.app.code;
    if (was !== id && was !== null) warm(panel);
    // Docking while this selection loads keeps its eventual screen pocketed.
    // A later selection has its own ticket and retains its ordinary opening.
    onOpen(id, ticket === dockedSelection ? 'quiet' : by);
    (s.module ?? s.app).shown?.(panel, ctx, { by, key });
    headScreen(s);
    return true;
  }

  /** The device's screen went out of sight (docked, or down to its rail) or came back. */
  let visible = true;
  function setVisible(on) {
    if (on === visible) return;
    visible = on;
    const s = current ? apps.get(current) : null;
    if (!s?.mounted) return;
    const ctx = context();
    if (on) (s.module ?? s.app).shown?.(s.panel, ctx);
    else (s.module ?? s.app).hidden?.(s.panel, ctx);
  }
  // The arrows move focus along the tabs that show (and Home and End to the ends);
  // Enter or Space opens one, as the button it is. Moving focus never opens an app on
  // its own: some apps are launches that dock the device.
  list?.addEventListener?.('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const tabs = railOrder([...apps.values()].map((s) => s.app)).map((a) => apps.get(a.id)).filter((s) => s.shown && !offRail(s.app)).map((s) => s.button);
    const at = tabs.indexOf(e.target);
    if (at < 0) return;
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    let next = null;
    if (step) next = tabs[(at + step + tabs.length) % tabs.length];
    else if (e.key === 'Home') next = tabs[0];
    else if (e.key === 'End') next = tabs.at(-1);
    if (!next) return;
    e.preventDefault();
    next.focus?.();
  });

  // The code is shared by all screens. Retire both parts together, even on a
  // quick A → B → A, and never let an old timer clear the new screen's class.
  let finishWarm = null;
  function warm(panel) {
    finishWarm?.();
    const cls = reduced() ? 'is-fading' : 'is-warming';
    panel.classList.add(cls);
    codeEl?.classList?.add(cls);
    const finish = () => {
      if (finishWarm !== finish) return;
      panel.classList.remove(cls);
      codeEl?.classList?.remove(cls);
      finishWarm = null;
    };
    finishWarm = finish;
    wait(finish, WARM_MS);
  }

  return {
    register,
    unregister,
    evaluate,
    preload,
    select,
    dockPending() { dockedSelection = switching; },
    setVisible,
    get current() { return current; },
    has: (id) => apps.has(id),
    /** The tab of an app, for the keyboard (navigator.js). */
    tab: (id) => apps.get(id)?.button ?? null,
    /** For the harness: what the rail shows, in order. */
    shown() {
      return railOrder([...apps.values()].map((s) => s.app)).filter((a) => apps.get(a.id).shown && !offRail(a)).map((a) => a.id);
    },
    snapshot() {
      return railOrder([...apps.values()].map((s) => s.app)).map((a) => {
        const s = apps.get(a.id);
        return { id: a.id, shown: s.shown, on: current === a.id, isNew: s.button.classList.contains('is-new'),
          badged: s.button.classList.contains('is-badged'), glowing: s.button.classList.contains('is-glowing') };
      });
    },
  };
}
