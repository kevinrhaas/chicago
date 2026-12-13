/**
 * gate-device.js — the arrival IS the Navigator (T-4188, piece 1: Arrive → Welcome → Fold).
 *
 * Kevin, 2026-12-13 (thread "Propose a unified app interface design", picked "Mix B and C"):
 * loading, Welcome and the Navigator should read as ONE device whose screens update. And:
 * "during loading arrival can you center the navigator and then after arrival and closing that
 * screen it then is aligned to the left? Animated moving over there and collapsing down and in".
 *
 * So the arrival card wears the Navigator's own rail down its left side from the first frame:
 *
 *   - the rail's cap holds the lamp, the device's name and the destination year;
 *   - its icons are the Navigator's own apps (js/apps), unlit, and they light one by one as
 *     the trip's progress bar fills (the device powering up), Home lit and chosen at Welcome;
 *   - beside it the screen keeps the time-stream and readout, with a "While you travel" tip
 *     card in place of the old one-line key row: play, usage and interaction, one at a time.
 *
 * On the way into the town (enterWorld, main.js) the card is copied into a ghost the moment the
 * gate hides; once the Navigator has docked, the ghost glides to where the docked Navigator now
 * stands, its screen collapses into the rail, and the rail grows down into the docked one,
 * which then takes over (`fold`). With reduced motion there is no ghost: a plain cut.
 *
 * Presentation only: no boot work waits on anything here, and every failure leaves the gate
 * exactly as it was before this file.
 */
import { t } from './strings/index.js';
import './strings/arrival.js';
import { railOrder } from './nav-rail.js';
import { reducedMotion } from './motion.js';

/** The apps the simple Navigator's rail shows (nav-rail.js rules, without the context `when`s
 *  that cannot be known before the town is loaded, People excepted: every year has people). */
export function gateApps(apps = []) {
  const shown = apps.filter((a) => a && a.icon && a.inRail !== false && !a.expert
    && (typeof a.when !== 'function' || a.id === 'people'));
  const ordered = railOrder(shown);
  return { top: ordered.filter((a) => a.pin !== 'bottom'), foot: ordered.filter((a) => a.pin === 'bottom') };
}

/** How many of `n` rail icons are lit at `progress` (0..1): none at the start, all at ready. */
export function litCount(progress, n, ready = false) {
  if (ready) return n;
  const p = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  return Math.min(n, Math.floor(p * (n + 1)));
}

/** The tips, in order. Keys are written as key caps; `touch` replaces `text` on a touch device. */
export const TIPS = [
  { id: 'walk', icon: 'walk', keys: ['W A S D', 'Shift'] },
  { id: 'meet', icon: 'hand', keys: ['R'] },
  { id: 'inspect', icon: 'eye', keys: ['E'] },
  { id: 'navigator', icon: 'rail', keys: ['Esc'] },
  { id: 'time', icon: 'clock', keys: [] },
];
export const TIP_MS = 7000;

const ICONS = {
  walk: '<circle cx="13" cy="4.5" r="1.8"/><path d="M9.5 21l2.2-6.2L14 17v4"/><path d="M7 12.5l2.8-4.2a2 2 0 0 1 2.4-.7l3.3 1.4 2 3"/><path d="M11.7 14.8l.9-4.3"/>',
  hand: '<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11"/><path d="M11 10.5V4a1.5 1.5 0 0 1 3 0v6.5"/><path d="M14 10.5V5.5a1.5 1.5 0 0 1 3 0V12"/><path d="M17 11a1.5 1.5 0 0 1 3 0v3.5a6.5 6.5 0 0 1-6.5 6.5h-1a6 6 0 0 1-4.6-2.2L4.6 15.6a1.5 1.5 0 0 1 2.3-1.9L8 15"/>',
  eye: '<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  rail: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M9 3.5v17"/><path d="M5.8 8h1M5.8 12h1M5.8 16h1"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
};
const svg = (body, size = 22) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

/** The rail down the card's left side (aria-hidden: the real Navigator is what a reader uses). */
export function mountGateRail({ card, apps = [], year = '', doc = card?.ownerDocument ?? globalThis.document }) {
  if (!card || !doc || card.querySelector('.gate-rail')) return null;
  const { top, foot } = gateApps(apps);
  const rail = doc.createElement('div');
  rail.className = 'gate-rail'; rail.setAttribute('aria-hidden', 'true');
  const cap = doc.createElement('div'); cap.className = 'gate-rail-cap';
  cap.innerHTML = '<span class="c4d-lamp gate-rail-lamp" data-on="false"><i class="c4d-lamp-bulb"></i></span>'
    + '<b class="gate-rail-year"></b><span class="gate-rail-state"></span>';
  cap.querySelector('.gate-rail-year').textContent = String(year || '').slice(0, 4);
  cap.querySelector('.gate-rail-state').textContent = t('arrival.rail.arriving', null, 'Arriving');
  rail.append(cap);
  const icon = (app) => {
    const i = doc.createElement('span'); i.className = 'gate-rail-app'; i.dataset.app = app.id;
    i.innerHTML = app.icon;
    const name = doc.createElement('span'); name.className = 'gate-rail-label'; name.textContent = app.railLabel ?? app.label;
    i.append(name); return i;
  };
  const list = doc.createElement('div'); list.className = 'gate-rail-apps';
  for (const app of top) list.append(icon(app));
  const feet = doc.createElement('div'); feet.className = 'gate-rail-apps gate-rail-foot';
  for (const app of foot) feet.append(icon(app));
  rail.append(list, feet);
  card.prepend(rail);
  card.classList.add('has-rail');
  const all = [...rail.querySelectorAll('.gate-rail-app')];
  let ready = false;
  function light(progress) {
    const n = litCount(progress, all.length, ready);
    all.forEach((el, i) => { el.dataset.lit = String(i < n); });
    rail.querySelector('.gate-rail-lamp').dataset.on = String(ready || n > 0);
  }
  light(0);
  return {
    el: rail,
    progress: light,
    /** The town is ready: every icon lit, Home chosen, the cap says Arrived. */
    arrived() {
      ready = true; light(1);
      rail.querySelector('.gate-rail-app[data-app="home"]')?.setAttribute('data-on', 'true');
      cap.querySelector('.gate-rail-state').textContent = t('arrival.rail.arrived', null, 'Arrived');
    },
  };
}

/** The tip card. `touch()` says whether to word a tip for a touch screen. Returns { stop }. */
export function mountTips({ host, after = null, touch = () => false, doc = host?.ownerDocument ?? globalThis.document,
  every = TIP_MS, timers = globalThis } = {}) {
  if (!host || !doc || host.querySelector('.gate-tips')) return null;
  const box = doc.createElement('section');
  box.className = 'gate-tips';
  box.setAttribute('aria-label', t('arrival.tips.label', null, 'While you travel'));
  box.innerHTML = '<p class="gate-tips-head"><span class="gate-tips-k"></span><span class="gate-tips-n"></span><span class="gate-tips-dots"></span></p>'
    + '<div class="gate-tip"><i class="gate-tip-icon"></i><div class="gate-tip-text"><strong></strong><p></p><span class="gate-tip-keys"></span></div></div>'
    + '<button type="button" class="gate-tips-next"></button>';
  box.querySelector('.gate-tips-k').textContent = t('arrival.tips.label', null, 'While you travel');
  const next = box.querySelector('.gate-tips-next');
  next.textContent = t('arrival.tips.next', null, 'Next tip');
  const dots = box.querySelector('.gate-tips-dots');
  for (let i = 0; i < TIPS.length; i++) dots.append(doc.createElement('i'));
  if (after?.parentNode === host) after.after(box); else host.append(box);
  host.classList?.add('has-tips');
  let at = 0, timer = null, painted = false;
  function paint() {
    const tip = TIPS[at], onTouch = !!touch();
    box.dataset.tip = tip.id;
    box.querySelector('.gate-tip-icon').innerHTML = svg(ICONS[tip.icon] ?? ICONS.rail);
    box.querySelector('.gate-tip-text strong').textContent = t(`arrival.tip.${tip.id}.title`);
    const words = onTouch ? t(`arrival.tip.${tip.id}.touch`) : '';
    box.querySelector('.gate-tip-text p').textContent = words || t(`arrival.tip.${tip.id}.text`);
    const keys = box.querySelector('.gate-tip-keys'); keys.replaceChildren();
    if (!onTouch) for (const k of tip.keys) { const kbd = doc.createElement('kbd'); kbd.textContent = k; keys.append(kbd); }
    keys.hidden = onTouch || !tip.keys.length;
    box.querySelector('.gate-tips-n').textContent = t('arrival.tips.count', { n: at + 1, of: TIPS.length }, `Tip ${at + 1} of ${TIPS.length}`);
    [...dots.children].forEach((d, i) => { d.dataset.on = String(i === at); });
    // Each new tip eases in; the first is simply there.
    if (painted && !reducedMotion()) {
      for (const el of box.querySelectorAll('.gate-tip-icon, .gate-tip-text')) {
        el.animate?.([{ opacity: 0, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'ease-out' });
      }
    }
    painted = true;
  }
  function step(by = 1) { at = (at + by + TIPS.length) % TIPS.length; paint(); }
  function arm() { timers.clearInterval?.(timer); timer = timers.setInterval?.(() => step(1), every) ?? null; }
  next.addEventListener('click', () => { step(1); arm(); });
  paint(); arm();
  return { el: box, step, stop() { timers.clearInterval?.(timer); timer = null; }, get at() { return at; } };
}

/** The fold under way, if any: `settleFold()` ends it at once (Home reopening mid-fold). */
let current = null;
export function settleFold() { current?.(); }

/**
 * Carry the card out of the hidden gate the moment it hides, then fold it into the docked
 * Navigator. The REAL card travels (lifted into an overlay of its own and put back after), so
 * every id stays unique and every rule that dressed it still does; nothing is copied.
 * captureFold(card) → { play(target) } ; play is safe with a missing or hidden target (the card
 * simply fades), and the card is always home inside 2.4 s, or at once on `settleFold()`.
 */
export function captureFold(card, { doc = card?.ownerDocument ?? globalThis.document, reduced = reducedMotion } = {}) {
  const none = { play() {} };
  settleFold();
  if (!card || !doc?.body || reduced?.()) return none;
  const r = card.getBoundingClientRect?.();
  const home = card.parentNode, next = card.nextSibling;
  if (!home || !r || r.width < 40 || r.height < 40) return none;
  const rail = card.querySelector('.gate-rail');
  const railW = rail?.getBoundingClientRect?.().width || 58;
  const gate = card.closest?.('.gate');
  // The overlay wears the gate's welcome state, so `.gate[data-state="welcome"] …` still applies.
  const frame = doc.createElement('div');
  frame.className = 'gate gate-fold'; frame.dataset.state = gate?.dataset.state === 'world' ? 'welcome' : (gate?.dataset.state ?? 'welcome');
  if (gate?.dataset.roams) frame.dataset.roams = gate.dataset.roams;
  frame.setAttribute('aria-hidden', 'true'); frame.inert = true;
  const css = card.style.cssText;
  card.classList.add('gate-ghost');
  Object.assign(card.style, { position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, margin: '0', maxHeight: 'none' });
  frame.append(card);
  doc.body.append(frame);
  const anims = [];
  let done = false, restore = () => {};
  const finish = () => {
    if (done) return; done = true; current = null;
    restore();
    for (const a of anims) { try { a.cancel(); } catch { /* gone */ } }
    card.classList.remove('gate-ghost'); card.style.cssText = css;
    if (next?.parentNode === home) home.insertBefore(card, next); else home.append(card);
    frame.remove();
  };
  current = finish;
  // Never outstays a stall: whatever happens, the card goes home and the Navigator shows.
  globalThis.setTimeout?.(finish, 2400);
  const animate = (el, frames, opts) => { const a = el.animate?.(frames, opts); if (a) anims.push(a); return a; };
  return {
    play(target) {
      if (done) return;
      const tr = target?.getBoundingClientRect?.();
      const visible = tr && tr.width > 8 && tr.height > 8 && target.checkVisibility?.() !== false;
      if (!visible || typeof card.animate !== 'function') {
        const a = animate(frame, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-out', fill: 'forwards' });
        if (a) a.finished.then(finish, finish); else finish();
        return;
      }
      // The phone's docked pill is wider than it is tall: there the screen folds DOWN into it.
      const wide = tr.width > tr.height * 1.5;
      const hold = target.style.opacity;
      target.style.opacity = '0';
      restore = () => { target.style.opacity = hold; restore = () => {}; };
      const keep = wide ? `inset(${Math.max(0, r.height - tr.height)}px 0 0 0 round 16px)` : `inset(0 ${Math.max(0, r.width - railW)}px 0 0 round 16px)`;
      const toW = wide ? tr.width : r.width;
      const frames = [
        { left: `${r.left}px`, top: `${r.top}px`, height: `${r.height}px`, width: `${r.width}px`, clipPath: 'inset(0 0 0 0 round 16px)', offset: 0 },
        { left: `${r.left + (tr.left - r.left) * 0.25}px`, top: `${r.top + (tr.top - r.top) * 0.25}px`, height: `${r.height}px`, width: `${r.width}px`, clipPath: keep, offset: 0.45 },
        wide
          ? { left: `${tr.left}px`, top: `${tr.top - (r.height - tr.height)}px`, height: `${r.height}px`, width: `${toW}px`, clipPath: keep, offset: 1 }
          : { left: `${tr.left}px`, top: `${tr.top}px`, height: `${tr.height}px`, width: `${toW}px`, clipPath: keep, offset: 1 },
      ];
      const fold = animate(card, frames, { duration: 620, easing: 'cubic-bezier(.55,.05,.25,1)', fill: 'forwards' });
      // The screen's words fade as it folds, so nothing is read half-shut; on a phone the rail
      // row goes too, for the pill it folds into is not a rail.
      for (const el of card.children) {
        if (!wide && el.classList?.contains('gate-rail')) continue;
        animate(el, [{ opacity: 1 }, { opacity: 0 }], { duration: wide ? 420 : 300, easing: 'ease-in', fill: 'forwards' });
      }
      const land = () => {
        restore();
        target.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
        const out = animate(card, [{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-out', fill: 'forwards' });
        if (out) out.finished.then(finish, finish); else finish();
      };
      fold.finished.then(land, finish);
    },
  };
}
