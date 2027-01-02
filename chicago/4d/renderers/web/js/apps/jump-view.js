/**
 * Jump (SCR 08), loaded the first time it opens (T-2618; T-2655, DESIGN §07 "Jump").
 *
 * The six destinations as small era cards — the Observatory's own plates, the
 * destination, its date — with the one you are in marked HERE. Picking another runs the
 * short in-world jump: the transfer ring closes over the town (1.2 s; at once with reduced
 * motion), the Observatory's transfer stamp is written, and the destination's page takes
 * it from there with its own time-stream and landing (T-2610, T-2611, T-2613), the ring's
 * tail on screen as it would be from the Observatory (skin.js, `chicago4d.transfer`).
 * Since T-3669 the page lands where you stood (same spot, another year): the far page
 * checks the ground against its own town and says so when it cannot keep it.
 * Escape, or Abort, during the ring stays put. A plain pick asks first (T-3390): the page's
 * DEPART / CANCEL prompt, the one Recall uses, and the ring starts only on DEPART.
 *
 * RECALL returns to the Observatory, asking first (T-2735), and is the screen's one
 * signal-red key. Time of day is not offered: no scene is lit at another hour yet, and a
 * choice that changes nothing would be a fake one.
 */
import { navigateVisit } from '../visit-navigation.js';
import { civilYearFromSceneId, scenePresentation } from '../scene-presentation.js';
import { jumpHref } from '../moment.js';
import { markVisitTransfer } from '../crash-guard.js';
import { reducedMotion } from '../motion.js';

import { SCENES_1893, districtName1893, isCity1893, isDistrict1893 } from '../districts-1893.js';
import { FAIR_1893, isFairDay } from '../fair-calendar-1893.js';
import { LANG, t } from '../strings/index.js';

/** In launch order. The two fairs use the same stills as the launch tiles. */
export const DESTINATIONS = [
  { year: 1812, date: '1812-08-14', href: '../1812/', plate: 'portal/plates/fort-dearborn-1812.jpg' },
  { year: 1835, date: '1835-07-01', href: '../1835/', plate: 'portal/plates/dearborn-drawbridge-1834.jpg' },
  { year: 1871, date: '1871-10-08', href: '../1871/', plate: 'portal/plates/chicago-1871-baseline.jpg' },
  { year: 1893, date: FAIR_1893.visit, href: '../1893/', plate: 'portal/stills/1893-800.webp' },
  { year: 1904, date: '1904-07-01', href: '../1904/', plate: 'portal/plates/glessner-house-habs.jpg' },
  { year: 1933, date: '1933-07-01', href: '../1933/', plate: 'portal/stills/1933-800.webp' },
];
// T-4935: each 1893 district lists the others (districts-1893.js), the nearest way back first.
const DISTRICT_DESTINATIONS = new Map(Object.entries(SCENES_1893).map(([id, row]) => [id,
  row.next.map((sceneId) => ({ sceneId, anchor: SCENES_1893[sceneId].anchor })),
]));

// The built scene holds the chosen day. Explicitly carry it across districts even
// if storage is disabled or the link is opened in a new tab.
function fairVisit(scene) {
  if (isFairDay(scene?.target_date)) return scene.target_date;
  try {
    const stored = globalThis.sessionStorage?.getItem('chicago4d.fairDay1893');
    if (isFairDay(stored)) return stored;
  } catch { /* the fair's default day */ }
  return FAIR_1893.visit;
}
export const RING_MS = 1200;
const DEPARTURE_KEY = 'chicago4d.departure';
const TRANSFER_KEY = 'chicago4d.transfer';
const JUMPED_KEY = 'chicago4d.jumped'; // T-2664, js/tour-offer.js

const dateWords = (date) => new Intl.DateTimeFormat(LANG === 'es' ? 'es' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  .format(new Date(`${date}T12:00:00Z`));

let pending = null;   // the jump under way: { timer, overlay, onKey }

/** Run the in-world jump to `d`: the ring, the transfer stamp, then the page. */
export function jumpTo(d, {
  doc = globalThis.document,
  reduced = reducedMotion(), // T-3671: Settings › Look › Motion (js/motion.js)
  go = navigateVisit,
  wait = (fn, ms) => setTimeout(fn, ms),
  cancel = (id) => clearTimeout(id),
  storage = (() => { try { return globalThis.sessionStorage; } catch { return null; } })(),
} = {}) {
  if (pending) return false;
  // T-4813: a page may reopen on the departure URL before the next
  // document takes over. Keep the confirmed trip in this tab through the
  // ring, separate from the short-lived visual transfer stamp.
  if (!d.sceneId && doc.location?.href) {
    try {
      storage?.setItem(DEPARTURE_KEY, JSON.stringify({
        from: doc.location.href, to: new URL(d.href, doc.baseURI).href, at: Date.now(),
      }));
    } catch { /* ordinary navigation still works without session storage */ }
  }
  const overlay = doc.createElement('div');
  overlay.className = 'nav-jump-ring';
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-live', 'polite');
  overlay.innerHTML = '<i class="nav-jump-ring-a" aria-hidden="true"></i><i class="nav-jump-ring-b" aria-hidden="true"></i>';
  const label = doc.createElement('p');
  label.className = 'nav-jump-ring-label';
  label.textContent = t('arrival.jump.go', { destination: d.place ?? d.year });
  const abort = doc.createElement('button');
  abort.type = 'button';
  abort.className = 'nav-jump-abort';
  abort.textContent = t('arrival.jump.abort');
  overlay.append(label, abort);
  doc.body?.append(overlay);
  const stop = () => {
    if (!pending) return;
    cancel(pending.timer);
    doc.defaultView?.removeEventListener('pagehide', leave);
    try { storage?.removeItem(DEPARTURE_KEY); } catch { /* optional */ }
    doc.removeEventListener?.('keydown', pending.onKey, true);
    pending.overlay.remove?.();
    pending = null;
  };
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation?.(); stop(); } };
  // T-4827. A cached document comes back with the same DOM. Once we
  // leave, the old ring and its key handler must not cover a restored visit.
  const leave = () => {
    if (pending?.overlay === overlay) stop();
    else overlay.remove();
  };
  doc.defaultView?.addEventListener('pagehide', leave, { once: true });
  abort.addEventListener('click', stop);
  doc.addEventListener?.('keydown', onKey, true);
  // The transfer stamp is written as the page goes, not when the ring starts: the far page
  // opens on the ring's tail only if the stamp is under 10 s old when it loads (skin.js),
  // and on a busy machine the ring's own timer can fire several seconds late (it waits for
  // the frame in hand), which used to age the stamp out before the far page could read it.
  // An aborted jump writes none, so a later visit is never mistaken for its far end.
  const timer = wait(() => {
    pending = null;
    doc.removeEventListener?.('keydown', onKey, true);
    try { storage?.setItem(TRANSFER_KEY, String(Date.now())); } catch { /* the ring's tail is decoration */ }
    // T-2664: and that this arrival is a Jump, for the far year's one-time Jump hint
    // (js/tour-offer.js reads and clears it); the Observatory writes none.
    try { storage?.setItem(JUMPED_KEY, String(d.sceneId ?? d.year)); } catch { /* the hint is a nicety */ }
    go(d.href);
    markVisitTransfer(doc.defaultView);
  }, reduced ? 0 : RING_MS);
  pending = { timer, overlay, onKey };
  return true;
}

// Jaunts and Jump use the same day, transfer anchor, confirmation and abortable ring.
function districtLink(doc, sceneId, visit, opts, peer = DISTRICT_DESTINATIONS.get(sceneId)?.[0]) {
  if (!peer) return null;
  const district = { ...peer, year: 1893, date: visit, place: scenePresentation(peer.sceneId, visit).place,
    href: `../walk/?year=${peer.sceneId}&anchor=${peer.anchor}&day=${visit}` };
  const link = doc.createElement('a');
  link.className = 'nav-block nav-district';
  link.href = district.href;
  link.dataset.scene = district.sceneId;
  const name = Object.assign(doc.createElement('b'), { textContent: district.place });
  // The Alley Elevated ran between the fair and downtown; the other districts say what is there.
  const rail = !isCity1893(sceneId) && !isCity1893(peer.sceneId);
  const date = Object.assign(doc.createElement('span'), { textContent: rail
    ? t('arrival.jump.rail', { dated: dateWords(district.date) }) : t(`arrival.district.by.${districtName1893(peer.sceneId)}`) });
  link.append(name, ' ', date);
  link.addEventListener('click', (e) => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    // The fair and downtown fields are separate. Use the destination anchor.
    const go = () => jumpTo(district, opts);
    const ask = opts.confirm;
    if (ask) ask({ district: true, year: district.year, place: district.place, date: district.date, when: dateWords(district.date) }, go);
    else go();
  });
  return link;
}

/** The Jaunts list is shared by Home and Navigator. A published walk takes precedence. */
export function downtownChoices(root, scene, catalog, { goTo, roam, ...opts } = {}) {
  if (!isDistrict1893(scene?.id) || catalog?.length !== 0) return false;
  const doc = root.ownerDocument;
  const hint = doc.createElement('p');
  const city = isCity1893(scene.id);
  hint.textContent = t(city ? 'arrival.district.walk' : 'arrival.downtown.walk');
  const row = doc.createElement('div');
  row.className = 'jaunt-outcome-next';
  for (const [key, action] of [['goTo', goTo], ['explore', roam]]) {
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'welcome-link';
    button.textContent = city && key === 'explore'
      ? t('arrival.district.explore', { place: t(`arrival.place.${districtName1893(scene.id)}`) }) : t(`arrival.downtown.${key}`);
    button.addEventListener('click', action);
    row.append(button);
  }
  const back = districtLink(doc, scene.id, fairVisit(scene), opts);
  back.className = 'welcome-link';
  back.replaceChildren(t('arrival.downtown.return'));
  row.append(back);
  root.replaceChildren(hint, row);
  return true;
}

export function mount(el, ctx = {}, opts = {}) {
  const doc = el.ownerDocument;
  const sceneId = String(ctx.scene?.id ?? ctx.scene?.target_date?.slice(0, 4) ?? '');
  const here = civilYearFromSceneId(sceneId);
  const visit = fairVisit(ctx.scene);
  el.replaceChildren();
  const list = doc.createElement('div');
  list.className = 'nav-jump-list';
  for (const choice of DESTINATIONS) {
    // The fair uses its selected visit day. Other years can reopen in
    // a saved viewing season, even before a chapter has been chosen.
    const date = choice.year === 1893 ? visit : ctx.actions?.jumpDate?.(choice.date) ?? choice.date;
    const d = { ...choice, date };
    const isHere = d.year === here;
    const p = scenePresentation(isHere ? sceneId : d.year, d.date);
    const card = doc.createElement(isHere ? 'div' : 'a');
    card.className = 'nav-block nav-jump';
    card.dataset.year = String(d.year);
    if (isHere) card.setAttribute('aria-current', 'page');
    else {
      card.href = d.href;
      card.addEventListener('click', (e) => {
        // A plain click jumps in the world; a modified one opens the page as a link does.
        if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        // T-3390: and asks first, as Recall does: one tap must not leave the year. The page's
        // prompt (js/recall.js `askJump`) runs the ring only on DEPART; without one (a
        // harness with no page), the jump goes as before.
        // T-3669: and lands on the ground you stand on, where the far year has it. The pose
        // is read as the ring starts, so a prompt left open does not send a stale spot.
        const go = () => jumpTo({ ...d, href: jumpHref(d.href, ctx.actions?.jumpPose?.(), { year: d.year, from: sceneId }) }, opts);
        const ask = opts.confirm ?? ctx.actions?.confirmJump;
        if (ask) ask({ year: d.year, date: d.date, when: dateWords(d.date) }, go);
        else go();
      });
    }
    const plate = doc.createElement('img');
    plate.className = 'nav-jump-plate';
    plate.src = d.plate;
    plate.alt = '';
    plate.loading = 'lazy';
    plate.decoding = 'async';
    const k = doc.createElement('span');
    k.className = 'nav-k nav-k-row';
    k.append(Object.assign(doc.createElement('span'), { textContent: String(d.year) }));
    // The spaces keep the words apart for a screen reader and for anything reading the
    // card's text ("1835 Here", not "1835Here"); flex drops them from the layout.
    if (isHere) k.append(' ', Object.assign(doc.createElement('span'), { className: 'nav-step nav-here', textContent: t('arrival.jump.here') }));
    const name = Object.assign(doc.createElement('strong'), { className: 'nav-place', textContent: p.place });
    const sub = Object.assign(doc.createElement('span'), { className: 'nav-sub',
      textContent: [p.eyebrow !== p.place && p.eyebrow, dateWords(d.date), !isHere && t('arrival.jump.open')].filter(Boolean).join(' · ') });
    const text = Object.assign(doc.createElement('span'), { className: 'nav-jump-text' });
    text.append(k, ' ', name, ' ', sub);
    card.append(plate, text);
    list.append(card);
  }
  const recall = doc.createElement('a');
  recall.className = 'nav-key nav-recall';
  recall.href = '../';
  recall.append(Object.assign(doc.createElement('b'), { textContent: t('arrival.jump.recall') }), ' ',
    Object.assign(doc.createElement('span'), { textContent: t('arrival.jump.back') }));
  // T-2735: a plain click asks before going home (the page's recall prompt and reverse
  // ring); a modified one opens the Observatory as a link does.
  recall.addEventListener('click', (e) => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !ctx.actions?.recall) return;
    e.preventDefault();
    ctx.actions.recall(recall.href);
  });
  const link = districtLink(doc, sceneId, visit, { ...opts, confirm: opts.confirm ?? ctx.actions?.confirmJump });
  if (link) el.append(link);
  const others = (DISTRICT_DESTINATIONS.get(sceneId) ?? []).slice(1);
  if (others.length) {
    const more = doc.createElement('div');
    more.className = 'nav-districts';
    more.append(Object.assign(doc.createElement('p'), { className: 'nav-sub', textContent: t('arrival.district.title') }));
    for (const peer of others) more.append(districtLink(doc, sceneId, visit, { ...opts, confirm: opts.confirm ?? ctx.actions?.confirmJump }, peer));
    el.append(more);
  }
  el.append(list, recall);
}

export function unmount(el) { el.replaceChildren(); }
