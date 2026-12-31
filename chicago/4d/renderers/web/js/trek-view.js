/**
 * trek-view.js — T-4123, what a visitor sees of a trek (js/trek.js): the banner across the top
 * of the town, the End trek confirm in it, the start card when the trek begins far away, the
 * Trek complete and Trek ended screens, and the list of treks in Navigator › Jaunts.
 *
 * DOM only; main.js owns the run and hands each piece what to show. Every key a screen answers
 * is taken at the window's capture phase, ahead of the walk's own keys (the walk would otherwise
 * read Enter or Escape as its own), and a screen gives the pointer back before it shows.
 */
import { t } from './strings/index.js';
import './strings/trek.js';
import { clockText } from './trek.js';

const STAR = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" '
  + 'd="M12 2.6l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.4l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z"/></svg>';
const ARROW = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" '
  + 'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V5"/><path d="M6 11l6-6 6 6"/></svg>';
const BEAM = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" '
  + 'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21h6"/><path d="M10 18h4"/><path d="M8 3h8l-1.5 15h-5z"/></svg>';
const CHECK = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.4" '
  + 'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle class="ring" cx="12" cy="12" r="10"/><path class="tick" d="M7 12.5l3.2 3.2L17 9"/></svg>';
const CHECK_SM = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.8" '
  + 'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7"/></svg>';
const BAG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" '
  + 'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>';
const CARET = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" '
  + 'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
export const FLAG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" '
  + 'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/></svg>';

function sheet(doc) {
  if (!doc?.head || doc.getElementById('trek-css')) return;
  const link = doc.createElement('link');
  link.id = 'trek-css'; link.rel = 'stylesheet';
  link.href = new URL('../css/trek.css', import.meta.url).href;
  doc.head.append(link);
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const typing = (el) => !!el?.closest?.('input, textarea, select, [contenteditable="true"]');

/** Three stars, `n` of them lit. */
export function starsHtml(n) {
  return `<span class="trek-stars" role="img" aria-label="${esc(t('trek.stars', { n }))}">${
    [1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}">${STAR}</i>`).join('')}</span>`;
}

/** The words of the banner's direction line, from trek.js `directions` (null: none). */
export function directionLine(dir, distanceOf = (m) => `${Math.round(m)} m`) {
  if (!dir?.head) return '';
  const head = dir.head.street ? t('trek.head', { dir: dir.head.cardinal, street: dir.head.street }) : t('trek.head.plain', { dir: dir.head.cardinal });
  if (!dir.turn) return head;
  const side = t(`trek.side.${dir.turn.side}`);
  const turn = dir.turn.street ? t('trek.turn', { side, street: dir.turn.street, distance: distanceOf(dir.turn.in_m) })
    : t('trek.turn.plain', { side, distance: distanceOf(dir.turn.in_m) });
  return `${head}, ${turn}`;
}

/** How long the goal-reached moment holds on the card: long enough to read its line (about three
 *  words a second), never under 3.5 s or over 9 s. */
export function holdMsFor(text) {
  const words = String(text ?? '').trim().split(/\s+/).filter(Boolean).length;
  return Math.round(Math.min(9000, Math.max(3500, 1200 + (words / 3) * 1000)));
}

/**
 * The banner: the trek's name and clock; its goal as a task to do ("Find the mouth of the
 * LaSalle Street tunnel") under "Goal N of M" and a pip a goal; that count opens the list of the
 * goals done so far (T-4153); the street-name direction with an arrow turned the way to go and the
 * distance left; End with its confirm. `reached()` plays the goal-reached moment on the card: a
 * check drawn, the place and its line of story, a sheen across the card, then the next goal marked
 * new (the owner, 2026-12-11: "dont get to shouty but you should know you finished and see where to
 * look to see what next goal is").
 */
export function mountTrekBanner({ doc = globalThis.document, parent = null, onEnd = () => {}, onLight = null, light = () => true,
  onChoose = () => null, later = (fn, ms) => setTimeout(fn, ms), cancel = (id) => clearTimeout(id) } = {}) {
  if (!doc?.createElement) return { paint() {}, ask() {}, close() {}, reached() { return 0; }, el: null, get asking() { return false; }, get open() { return false; } };
  sheet(doc);
  const el = doc.createElement('div');
  el.className = 'trek-banner';
  el.id = 'trek-banner';
  el.setAttribute('role', 'status');
  el.hidden = true;
  el.innerHTML = '<div class="tb-row tb-top"><span class="tb-tag">' + FLAG + '<span class="tb-word"></span></span>'
    + '<span class="tb-title"></span><span class="tb-clock"></span>'
    + '<button type="button" class="tb-light">' + BEAM + '</button><button type="button" class="tb-end"></button></div>'
    + '<div class="tb-won" hidden aria-live="polite"><i class="tb-check">' + CHECK + '</i><div class="tb-won-words">'
    + '<span class="tb-won-h"></span><strong class="tb-won-place"></strong><p class="tb-won-text"></p>'
    + '<div class="tb-moment" hidden><span class="tb-m-chip"></span><p class="tb-m-text"></p><div class="tb-m-keys"></div></div></div></div>'
    + '<div class="tb-goalbox"><button type="button" class="tb-toggle" aria-expanded="false">'
    + '<span class="tb-n"></span><span class="tb-pips" aria-hidden="true"></span><span class="tb-new" hidden></span>'
    + '<i class="tb-caret" aria-hidden="true">' + CARET + '</i></button>'
    + '<strong class="tb-goal"></strong><span class="tb-how" hidden></span></div>'
    + '<figure class="tb-picture" hidden><img alt=""><figcaption></figcaption></figure>'
    + '<ol class="tb-done" hidden></ol>'
    + '<div class="tb-row tb-way"><i class="tb-arrow">' + ARROW + '</i><span class="tb-dir"></span><span class="tb-left"></span></div>'
    + '<div class="tb-ask" hidden><span class="tb-ask-q"></span><button type="button" class="tb-yes"></button>'
    + '<button type="button" class="tb-no"></button></div>';
  const q = (s) => el.querySelector(s);
  q('.tb-word').textContent = t('trek.word');
  q('.tb-new').textContent = t('trek.new');
  const end = q('.tb-end'), ask = q('.tb-ask'), yes = q('.tb-yes'), no = q('.tb-no');
  const toggle = q('.tb-toggle'), list = q('.tb-done'), won = q('.tb-won');
  end.textContent = t('trek.end'); end.title = t('trek.end.title');
  q('.tb-ask-q').textContent = t('trek.end.ask');
  yes.textContent = t('trek.end.yes'); no.textContent = t('trek.end.no');
  const lightKey = q('.tb-light');
  const paintLight = () => {
    const on = !!light();
    lightKey.setAttribute('aria-pressed', String(on));
    lightKey.title = t(on ? 'trek.light.on' : 'trek.light.off');
    lightKey.setAttribute('aria-label', lightKey.title);
  };
  lightKey.hidden = !onLight;
  lightKey.addEventListener('click', () => { onLight?.(!light()); paintLight(); });
  paintLight();
  (parent ?? doc.body)?.append?.(el);
  let asking = false, open = false, lastView = null;
  const paintToggle = () => {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.title = t(open ? 'trek.done.close' : 'trek.done.open');
    list.hidden = !open;
    el.classList.toggle('listing', open);
  };
  toggle.addEventListener('click', () => { open = !open; paintToggle(); if (lastView) paintList(lastView); });
  paintToggle();
  function openAsk() {
    asking = true; ask.hidden = false; el.classList.add('asking');
    try { doc.exitPointerLock?.(); } catch { /* not locked */ }
    yes.focus?.();
  }
  function closeAsk() { asking = false; ask.hidden = true; el.classList.remove('asking'); }
  end.addEventListener('click', () => (asking ? closeAsk() : openAsk()));
  no.addEventListener('click', () => closeAsk());
  yes.addEventListener('click', () => { closeAsk(); onEnd(); });
  // While the question is up it owns Enter and Escape: the walk never sees them.
  doc.defaultView?.addEventListener?.('keydown', (e) => {
    if (!asking || el.hidden || !el.getClientRects().length) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeAsk(); }
    else if (e.key === 'Enter' && !typing(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); closeAsk(); onEnd(); }
  }, { capture: true });
  const last = {};
  const set = (sel, text) => { if (last[sel] !== text) { q(sel).textContent = text; last[sel] = text; } };
  function paintList(v) {
    if (!open) return;
    const done = v.goalsDone ?? [];
    const rows = done.map((d) => `<li class="done">${CHECK_SM}<span>${esc(d.task)}</span><span class="tb-took">${esc(d.took ?? '')}</span></li>`);
    if (v.goal) rows.push(`<li class="now"><i class="tb-dot"></i><span>${esc(v.goal)}</span><span class="tb-took">${esc(t('trek.done.now'))}</span></li>`);
    if (v.more > 0) rows.push(`<li class="more">${esc(t(v.more === 1 ? 'trek.done.more.one' : 'trek.done.more', { count: v.more }))}</li>`);
    if (!done.length) rows.unshift(`<li class="none">${esc(t('trek.done.none'))}</li>`);
    if (v.pack?.length) rows.push(`<li class="pack">${BAG}<span>${esc(t('trek.pack', { items: v.pack.join(', ') }))}</span></li>`);
    const html = rows.join('');
    if (last.list !== html) { list.innerHTML = html; last.list = html; }
  }
  function paint(v) {
    if (!v) { el.hidden = true; closeAsk(); lastView = null; return; }
    lastView = v;
    el.hidden = false;
    set('.tb-title', v.title ?? '');
    set('.tb-n', v.n);
    set('.tb-goal', v.goal);
    // T-4153: how to get there, where a ride is the way ("Take a State Street horse car ...").
    set('.tb-how', v.how ?? '');
    q('.tb-how').hidden = !v.how;
    if (last.picture !== v.picture) {
      const fig = q('.tb-picture'), p = v.picture;
      last.picture = p;
      fig.hidden = !p;
      if (p) {
        const img = fig.querySelector('img');
        img.alt = p.title;
        img.onerror = () => { fig.hidden = true; };
        img.src = p.image;
        fig.querySelector('figcaption').textContent = [p.credit, p.date || p.years].filter(Boolean).join(' · ');
      }
    }
    set('.tb-dir', v.direction ?? '');
    set('.tb-left', v.left ?? '');
    set('.tb-clock', v.clock ?? '');
    const pips = v.count ? Array.from({ length: v.count }, (_, i) => `<i class="${i < v.index ? 'on' : i === v.index ? 'now' : ''}"></i>`).join('') : '';
    if (last.pips !== pips) { q('.tb-pips').innerHTML = pips; last.pips = pips; }
    el.dataset.late = String(!!v.late);
    el.dataset.timed = String(!!v.timed);
    el.dataset.done = String(!!v.done);
    q('.tb-arrow').style.setProperty('--turn', `${Math.round(v.turn ?? 0)}deg`);
    q('.tb-way').hidden = !v.direction;
    paintList(v);
  }
  let wonTimer = null, freshTimer = null, pending = null;
  const momentBox = q('.tb-moment'), mChip = q('.tb-m-chip'), mText = q('.tb-m-text'), mKeys = q('.tb-m-keys');
  const chipOf = (m) => (m.gained ? t('trek.moment.got', { item: m.gained })
    : m.lost ? t('trek.moment.gave', { item: m.lost }) : m.kind === 'learn' ? t('trek.moment.learned')
      : m.kind === 'choose' ? t('trek.moment.choose') : '');
  const secondsOf = (sec) => (sec > 0 ? t('trek.moment.cost', { s: Math.round(sec) }) : sec < 0 ? t('trek.moment.saved', { s: Math.round(-sec) }) : '');
  function hideLater(ms, final) {
    if (wonTimer) cancel(wonTimer);
    if (freshTimer) cancel(freshTimer);
    wonTimer = later(() => { won.hidden = true; el.classList.remove('won'); wonTimer = null; }, ms);
    if (!final) freshTimer = later(() => { el.classList.remove('fresh'); q('.tb-new').hidden = true; freshTimer = null; }, ms + 3500);
  }
  function showMoment(m) {
    momentBox.hidden = !m;
    if (!m) return;
    momentBox.dataset.kind = m.kind;
    mChip.textContent = chipOf(m);
    mChip.hidden = !mChip.textContent;
    mText.textContent = m.text ?? '';
    mKeys.innerHTML = '';
    if (m.kind === 'choose' && m.choices?.length) {
      m.choices.forEach((c, i) => {
        const b = doc.createElement('button');
        b.type = 'button'; b.dataset.choice = c.id;
        b.innerHTML = `<kbd>${i + 1}</kbd><span>${esc(c.label)}</span>`;
        b.addEventListener('click', () => pick(c.id));
        mKeys.append(b);
      });
    }
  }
  /** The visitor's pick on a choice moment: its outcome on the card, then the card lets go. */
  function pick(id) {
    if (!pending) return;
    const p = pending; pending = null;
    el.classList.remove('choosing');
    const out = onChoose(p.goalId, id);
    if (!out) { won.hidden = true; return; }
    const parts = [out.text, secondsOf(out.seconds)].filter(Boolean);
    showMoment({ kind: 'outcome', gained: out.gained, lost: out.lost, text: parts.join(' ') });
    momentBox.classList.remove('pop'); void momentBox.offsetWidth; momentBox.classList.add('pop');
    hideLater(holdMsFor(out.text) + 600, p.final);
  }
  /** The goal-reached moment: `{ n, count, place, text, last, goalId, moment }`; returns how long it
   *  holds (ms). A choice holds the card until it is picked (keys 1-3, or a tap). */
  function reached({ n, count, place = '', text = '', last: final = false, goalId = null, moment = null } = {}) {
    pending = null; el.classList.remove('choosing');
    const hold = holdMsFor(`${text} ${moment?.text ?? ''}`);
    q('.tb-won-h').textContent = final ? t('trek.reached.last') : t('trek.reached', { n, count });
    q('.tb-won-place').textContent = place;
    q('.tb-won-text').textContent = text;
    showMoment(moment);
    won.hidden = false;
    // Restart the animations even when a goal follows a goal at once.
    el.classList.remove('won', 'fresh'); void el.offsetWidth; el.classList.add('won');
    q('.tb-new').hidden = true;
    if (!final) { el.classList.add('fresh'); q('.tb-new').hidden = false; }
    if (moment?.kind === 'choose' && moment.choices?.length) {
      pending = { goalId, final, choices: moment.choices };
      el.classList.add('choosing');
      if (wonTimer) cancel(wonTimer);
      wonTimer = null;
      return hold;
    }
    hideLater(hold, final);
    return hold;
  }
  // While a choice is up, 1, 2 and 3 pick it (the walk keeps the pointer and the other keys).
  doc.defaultView?.addEventListener?.('keydown', (e) => {
    if (!pending || el.hidden || asking || typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
    const i = ['1', '2', '3'].indexOf(e.key);
    if (i < 0 || !pending.choices[i]) return;
    e.preventDefault(); e.stopImmediatePropagation();
    pick(pending.choices[i].id);
  }, { capture: true });
  return { paint, ask: openAsk, close: closeAsk, reached, pick, el, get asking() { return asking; }, get open() { return open; },
    get choosing() { return !!pending; } };
}

/** A small modal: `body` HTML and its buttons [{ id, label, primary }]; resolves with the id
 *  pressed (Escape: the last button's id, Enter: the primary's). */
function modal(doc, { cls, body, buttons }) {
  sheet(doc);
  try { doc.exitPointerLock?.(); } catch { /* not locked */ }
  const back = doc.createElement('div');
  back.className = `trek-modal ${cls}`;
  back.innerHTML = `<div class="tm-card" role="dialog" aria-modal="true">${body}<div class="tm-keys">${
    buttons.map((b) => `<button type="button" data-id="${esc(b.id)}" class="${b.primary ? 'primary' : ''}">${esc(b.label)}</button>`).join('')}</div></div>`;
  doc.body.append(back);
  return new Promise((resolve) => {
    const win = doc.defaultView;
    const done = (id) => { win?.removeEventListener('keydown', onKey, { capture: true }); back.remove(); resolve(id); };
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); done(buttons[buttons.length - 1].id); }
      else if (e.key === 'Enter') {
        e.preventDefault(); e.stopImmediatePropagation();
        const f = doc.activeElement?.closest?.('.trek-modal button');
        done(f?.dataset.id ?? (buttons.find((b) => b.primary) ?? buttons[0]).id);
      } else if (!e.metaKey && !e.ctrlKey && !['Tab', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) {
        // The walk keys do not reach the town under the screen.
        e.stopImmediatePropagation();
      }
    }
    win?.addEventListener('keydown', onKey, { capture: true });
    back.querySelectorAll('button[data-id]').forEach((b) => b.addEventListener('click', () => done(b.dataset.id)));
    (back.querySelector('button.primary') ?? back.querySelector('button'))?.focus?.();
  });
}

/** The trek is far: walk there with directions, jump there, or not now. */
export function askTrekStart({ doc = globalThis.document, trek, distance }) {
  const body = `<p class="tm-k">${esc(t('trek.word'))} · ${esc(t('trek.list.length.short', { minutes: trek.minutes ?? 5 }))}</p>`
    + `<h2>${esc(trek.title)}</h2><p class="tm-premise">${esc(trek.premise)}</p>`
    + `<p>${esc(t('trek.start.far', { title: trek.title, place: trek.start?.label ?? '', distance }))}</p>`
    + (trek.start?.how ? `<p class="tm-how"><b>${esc(t('trek.start.how'))}.</b> ${esc(trek.start.how)}</p>` : '');
  return modal(doc, { cls: 'trek-start', body, buttons: [
    { id: 'walk', label: t('trek.start.walk'), primary: true },
    { id: 'jump', label: t('trek.start.jump') },
    { id: 'cancel', label: t('trek.start.cancel') },
  ] });
}

/** Trek complete (kind 'complete') or Trek ended (kind 'ended'): resolves 'again' | 'next' | 'keep'. */
export function showTrekResult({ doc = globalThis.document, kind, trek, result, newBest = false, hasNext = false }) {
  const done = kind === 'complete';
  const body = `<p class="tm-k">${esc(trek.title)}</p><h2>${esc(t(done ? 'trek.complete.title' : 'trek.ended.title'))}</h2>`
    + (done ? starsHtml(result.stars) : '')
    + (done ? `<p class="tm-line">${esc(trek.complete ?? '')}</p>` : '')
    + `<p class="tm-time">${esc(t('trek.complete.time', { time: clockText(result.elapsed_s) }))}`
    + (done && newBest ? ` · <b>${esc(t('trek.complete.best'))}</b>` : '') + '</p>'
    + (done ? `<p class="tm-par">${esc(t('trek.complete.par', { time: clockText(trek.par_s) }))}</p>`
      : `<p class="tm-par">${esc(t('trek.ended.reached', { reached: result.reached, count: result.of }))}</p>`)
    + (done && trek.keepsake ? `<p class="tm-kept">${esc(t('trek.complete.kept', { title: trek.keepsake.title }))}</p>` : '')
    + (done && result.pack?.length ? `<p class="tm-pack">${esc(t('trek.pack', { items: result.pack.join(', ') }))}</p>` : '');
  const buttons = [{ id: 'again', label: t('trek.again'), primary: !done }];
  if (done && hasNext) buttons.push({ id: 'next', label: t('trek.next'), primary: true });
  buttons.push({ id: 'keep', label: t('trek.keep'), primary: done && !hasNext });
  return modal(doc, { cls: done ? 'trek-complete' : 'trek-ended', body, buttons });
}

/**
 * Navigator › Jaunts: the treks for this year, each with its length, goals, stars and best time.
 * `ctx`: { treks, records() -> { [id]: record }, onStart(id), active() -> trekId | null }.
 */
export function mountTrekList(host, ctx) {
  if (!host || !ctx?.treks?.length) return { refresh() {} };
  const doc = host.ownerDocument;
  sheet(doc);
  const box = doc.createElement('section');
  box.className = 'trek-list';
  host.append(box);
  function refresh() {
    const rec = ctx.records?.() ?? {};
    const on = ctx.active?.() ?? null;
    box.innerHTML = `<h3 class="trek-list-h">${FLAG}<span>${esc(t('trek.heading'))}</span></h3>`
      + `<p class="trek-list-note">${esc(t('trek.list.note'))}</p>`
      + ctx.treks.map((k) => {
        const r = rec[k.id];
        return `<button type="button" class="trek-item${on === k.id ? ' on' : ''}" data-trek="${esc(k.id)}">`
          + `<span class="ti-title">${esc(k.title)}</span>`
          + `<span class="ti-sub">${esc(t('trek.list.length.short', { minutes: k.minutes ?? 5 }))} · ${esc(t('trek.list.goals', { count: k.goals.length }))}</span>`
          + `<span class="ti-premise">${esc(k.premise)}</span>`
          + `<span class="ti-rec">${r ? `${starsHtml(r.stars)}<span>${esc(t('trek.list.best', { time: clockText(r.best_s) }))}</span>` : esc(t('trek.list.none'))}</span>`
          + '</button>';
      }).join('');
    box.querySelectorAll('[data-trek]').forEach((b) => b.addEventListener('click', () => ctx.onStart?.(b.dataset.trek)));
  }
  refresh();
  return { refresh, el: box };
}
