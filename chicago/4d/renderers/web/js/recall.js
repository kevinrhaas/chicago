/**
 * T-2735 — the way home. Every route back to the Observatory (the arrival card's
 * "← All destinations", the Jump app's Recall key, the stalled jump's Back to the
 * Observatory) comes through here instead of being a bare link:
 *
 *   ask(href)     a small prompt in the machine's voice, CANCEL and RETURN. Esc, a tap
 *                 outside the card or CANCEL leaves the scene exactly as it was.
 *   askJump(to, go)  the same prompt before the Navigator's Jump leaves this year for
 *                 another (T-3390), CANCEL and DEPART; `go` runs the jump's own ring.
 *   askEndJaunt(jaunt, go)  the same prompt before End leaves a jaunt (the owner,
 *                 2026-11-27: a bumped End dumped him out), CANCEL and END.
 *   depart(href)  the reverse ring: the outbound transfer's rings run backwards (wide and
 *                 faint, closing to the centre), the lamps light Arrive › Lock › Scan and the
 *                 year readout rolls forward to the present, then the page goes. The recall
 *                 stamp is written as it goes, so the Observatory opens on the ring's last
 *                 contraction (skin.js, `chicago4d.recall`), as T-2615 does on the way out.
 *
 * The journey moves to `recall` only as the page leaves (`onReturn`), because `recall` has
 * no way out: a cancelled prompt or an aborted ring must leave the journey where it was.
 * Reduced motion keeps the prompt and skips the ring.
 *
 * Loaded by index.html as its own module ahead of main.js, so the arrival card's link asks
 * even before the town's modules have arrived; main.js imports the same instance.
 */
import { navigateVisit, watchVisitHistory } from './visit-navigation.js';
import { t } from './strings/index.js';
import './strings/recall.js';
import { reducedMotion } from './motion.js';
// T-3671 (WCAG 2.1.4): loaded here so its key filter is registered before every other key handler.
import './letter-keys.js';

export const RECALL_MS = 1100;
export const RECALL_KEY = 'chicago4d.recall';

/** The destination year the page is in, from its path (/4d/1904/) or ?year=. */
export function pageYear(loc = globalThis.location) {
  if (!loc) return null;
  const fromPath = (String(loc.pathname || '').match(/\/(\d{4})\/?(?:index\.html)?$/) || [])[1];
  let fromQuery = null;
  try { fromQuery = new URLSearchParams(loc.search || '').get('year'); } catch { /* no query */ }
  const y = /^\d{4}$/.test(fromQuery || '') ? fromQuery : fromPath;
  return y || null;
}

const plainClick = (e) => !(e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);

export function createRecall({
  doc = globalThis.document,
  win = doc?.defaultView ?? globalThis,
  year = pageYear(),
  reduced = () => reducedMotion(), // T-3671: Settings › Look › Motion (js/motion.js)
  go = navigateVisit,
  wait = (fn, ms) => setTimeout(fn, ms),
  cancel = (id) => clearTimeout(id),
  storage = (() => { try { return globalThis.sessionStorage; } catch { return null; } })(),
  now = () => Date.now(),
  frame = (fn) => (globalThis.requestAnimationFrame ? globalThis.requestAnimationFrame(fn) : wait(fn, 16)),
  present = new Date().getFullYear(),
} = {}) {
  const hooks = new Set();
  // The teen playtest, 2026-12-05: the jaunt under way ({ title }), if any (main.js
  // `outing`), so leaving for the Observatory or another year says the jaunt ends.
  let outingOf = () => null;
  const jauntNote = (district = false) => {
    let o = null; try { o = outingOf(); } catch { o = null; }
    if (!o) return '';
    if (district) return ` ${t('recall.jaunt.district')}`;
    const title = String(o.title ?? '').trim();
    return ` ${title ? t('recall.jaunt', { title }) : t('recall.jaunt.plain')}`;
  };
  let prompt = null;    // { el, href, back, keys: [no, yes] }
  let ring = null;      // { el, timers }

  // While the prompt or the ring is up it owns the keyboard: Esc is a no (or an abort),
  // Tab stays on the prompt's two keys, and nothing reaches the walk controls, the arrival
  // card or the Navigator underneath. The arrival card's own window-capture handler stops
  // every key while it is open (welcome.js), so this has to sit in front of it: it is
  // registered once, at window capture, when the page's recall is made, which index.html
  // does before main.js runs. Enter and Space still press the focused key.
  win?.addEventListener?.('keydown', (e) => {
    if (!prompt && !ring) return;
    e.stopImmediatePropagation?.();
    if (e.key === 'Escape') { e.preventDefault(); if (prompt) close(); else stopRing(); return; }
    if (prompt && e.key === 'Tab') {
      e.preventDefault();
      const [no, yes] = prompt.keys;
      (doc.activeElement === yes ? no : yes).focus();
    }
  }, true);

  const el = (tag, cls, text) => {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const button = (cls, text) => { const b = el('button', cls, text); b.type = 'button'; return b; };

  function close({ restore = true } = {}) {
    if (!prompt) return;
    prompt.el.remove();
    doc.documentElement?.removeAttribute?.('data-recall-open');
    const back = prompt.back;
    prompt = null;
    if (restore) try { back?.focus?.({ preventScroll: true }); } catch { /* focus is a courtesy */ }
  }

  /** The prompt itself: a briefing card with CANCEL and a bright confirm key. Returns
   * false when a prompt or a ring is already up. `onYes` runs after the card is gone. */
  function open({ eyebrow, code, title, body, confirm, onYes }) {
    if (prompt || ring) return false;
    const card = el('div', 'recall-card');
    const head = el('p', 'recall-head');
    head.append(el('span', 'recall-eyebrow', eyebrow), el('span', 'recall-code', code));
    const h = el('h2', 'recall-title', title);
    h.id = 'recall-title';
    const p = el('p', 'recall-body', body);
    p.id = 'recall-body';
    const no = button('recall-cancel', t('recall.cancel'));
    const yes = button('recall-go', confirm);
    const actions = el('div', 'recall-actions');
    actions.append(no, yes);
    card.append(head, h, p, actions);
    const shade = el('div', 'recall-confirm');
    shade.setAttribute('role', 'alertdialog');
    shade.setAttribute('aria-modal', 'true');
    shade.setAttribute('aria-labelledby', 'recall-title');
    shade.setAttribute('aria-describedby', 'recall-body');
    shade.append(card);
    no.addEventListener('click', () => close());
    yes.addEventListener('click', () => { if (!prompt) return; close({ restore: false }); onYes(); });
    // A tap on the shade, outside the card, is a no.
    shade.addEventListener('click', (e) => { if (e.target === shade) close(); });
    prompt = { el: shade, back: doc.activeElement, keys: [no, yes] };
    doc.body.append(shade);
    doc.documentElement?.setAttribute?.('data-recall-open', '');
    // The safe answer has the focus; the confirm key is the bright one.
    try { no.focus({ preventScroll: true }); } catch { /* focus is a courtesy */ }
    return true;
  }

  /** Ask first. Returns false when a prompt or a ring is already up. */
  function ask(href = '../') {
    return open({
      eyebrow: t('recall.eyebrow'),
      code: year ? t('recall.code', { year }) : t('recall.code.plain'),
      title: year ? t('recall.title', { year }) : t('recall.title.plain'),
      body: `${year ? t('recall.body', { year }) : t('recall.body.plain')}${jauntNote()}`,
      confirm: t('recall.confirm'),
      onYes: () => depart(href),
    });
  }

  /** T-3390: the same question before a Jump to another year. `to` is the destination
   * ({ year, when } — `when` its scene date in words); `go` runs the jump on DEPART.
   * CANCEL, Esc or a tap outside leaves everything as it was and `go` is never called. */
  function askJump(to, go) {
    const dest = String(to?.place ?? to?.year ?? '');
    const from = to?.place ? null : year;
    // The date is kept on one line ("1 July / 1835" read badly on a phone).
    const when = String(to?.when || dest).replace(/ /g, '\u00a0');
    return open({
      eyebrow: t('recall.jump.eyebrow'),
      code: from ? t('recall.jump.code', { from, to: dest }) : t('recall.jump.code.plain', { to: dest }),
      title: from ? t('recall.jump.title', { from, to: dest }) : t('recall.jump.title.plain', { to: dest }),
      body: `${from ? t('recall.jump.body', { from, when }) : t('recall.jump.body.plain', { when })}${jauntNote(to?.district)}`,
      confirm: t('recall.jump.confirm'),
      onYes: () => go?.(),
    });
  }

  /** The owner, 2026-11-27 ("I bumped it inadvertently and it dumped me out"): the same
   * question before End leaves a jaunt. `jaunt` is { title }; `go` ends it on END. CANCEL,
   * Esc, a tap outside or the controller's B leaves the outing exactly where it was. In the
   * closing scene (`closing`) the Jaunts menu no longer pauses it, so the prompt does not say so. */
  function askEndJaunt(jaunt, go, { closing = false } = {}) {
    const title = String(jaunt?.title ?? '').trim();
    const kind = closing ? 'end.body.closing' : 'end.body';
    return open({
      eyebrow: t('recall.end.eyebrow'),
      code: t('recall.end.code'),
      title: t('recall.end.title'),
      body: title ? t(`recall.${kind}`, { title }) : t(`recall.${kind}.plain`),
      confirm: t('recall.end.confirm'),
      onYes: () => go?.(),
    });
  }

  function stopRing() {
    if (!ring) return;
    ring.timers.forEach(cancel);
    ring.el.remove();
    ring = null;
  }

  function leave(href) {
    ring = null;
    for (const fn of [...hooks]) { try { fn(href); } catch (error) { console.error('[recall] listener failed', error); } }
    try { storage?.setItem(RECALL_KEY, String(now())); } catch { /* the Observatory's tail is decoration */ }
    go(href);
  }

  /** The reverse ring, then the Observatory. No question asked. */
  function depart(href = '../') {
    if (ring) return false;
    close({ restore: false });
    if (reduced()) { leave(href); return true; }
    const shade = el('div', 'recall-ring');
    shade.setAttribute('role', 'status');
    shade.setAttribute('aria-live', 'polite');
    for (const k of ['a', 'b']) { const i = el('i', `recall-ring-${k}`); i.setAttribute('aria-hidden', 'true'); shade.append(i); }
    const eyebrow = el('p', 'recall-ring-eyebrow', t('recall.eyebrow'));
    const readout = el('div', 'recall-ring-year', year || String(present));
    readout.setAttribute('aria-hidden', 'true');
    const seq = el('div', 'recall-ring-seq');
    seq.setAttribute('aria-hidden', 'true');
    ['arrive', 'lock', 'scan'].forEach((k, n) => {
      if (n) seq.append(el('b', '', '›'));
      const s = el('span', '');
      s.append(el('i', ''), t(`recall.lamp.${k}`));
      seq.append(s);
    });
    const label = el('p', 'recall-ring-label', t('recall.ring.release'));
    const abort = button('recall-ring-abort', t('recall.abort'));
    shade.append(eyebrow, readout, seq, label, abort);
    doc.body.append(shade);
    const timers = [];
    timers.push(wait(() => { label.textContent = t('recall.ring.rewind'); }, 400));
    timers.push(wait(() => { label.textContent = t('recall.ring.home'); }, 800));
    timers.push(wait(() => leave(href), RECALL_MS));
    abort.addEventListener('click', stopRing);
    ring = { el: shade, timers };
    // The readout rolls forward from the destination year to the present.
    const from = Number(year), start = now();
    if (from && from < present) {
      const roll = () => {
        if (!ring || ring.el !== shade) return;
        const k = Math.min(1, (now() - start) / (RECALL_MS - 200));
        readout.textContent = String(Math.round(from + (present - from) * (1 - (1 - k) ** 3)));
        if (k < 1) frame(roll);
      };
      frame(roll);
    }
    return true;
  }

  return {
    ask,
    askJump,
    askEndJaunt,
    depart,
    close,
    abort: stopRing,
    /** The jaunt under way, `fn() -> { title } | null` (the teen playtest, 2026-12-05). */
    outing(fn) { outingOf = typeof fn === 'function' ? fn : () => null; },
    /** Called as the page leaves for the Observatory, with the href. */
    onReturn(fn) { hooks.add(fn); return () => hooks.delete(fn); },
    get open() { return prompt ? 'prompt' : ring ? 'ring' : null; },
  };
}

/** The page's one recall. The arrival card's links are caught here, by delegation, from
 * the moment the document is parsed; the Jump app asks through `recall.ask` itself. */
export const recall = globalThis.document ? createRecall() : null;

if (recall) {
  watchVisitHistory();
  globalThis.document.addEventListener('click', (e) => {
    const a = e.target?.closest?.('.gate-card .skin-tools a, #gate-observatory');
    if (!a || !plainClick(e)) return;
    e.preventDefault();
    // A stalled jump has nothing to lose, so its way home skips the question.
    if (a.id === 'gate-observatory') recall.depart(a.href);
    else recall.ask(a.href);
  });
}
