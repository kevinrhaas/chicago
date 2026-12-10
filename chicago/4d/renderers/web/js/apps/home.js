/**
 * Home (SCR 01): where you are, what is in front of you, the Jaunt in progress,
 * Move and the Confidence view. Its screen is the static #nav-home that navigator.js
 * paints (T-2617); it ships in the boot payload, as DESIGN §14 asks of Home alone.
 *
 * A Navigator app (T-2618): see js/nav-rail.js for the fields. Its lane owns this file.
 */
import { t } from '../strings/index.js';
import '../strings/moment.js';
import '../strings/photo-hunt.js';
const momentPanels = new WeakMap();

/**
 * T-4118 (Kevin, 2026-12-09: "integrate that first card that you land on with the 3 options or
 * the options that are available in the year" into Home, "so that you can 'go back' to that"):
 * Home's choices are the arrival card's, for this year: Take a Jaunt, Go to…, Free roam (in 1871
 * its three roams, each with the card's line under it, the one the visitor is in marked), then
 * Other years. Jaunt, Go to and Free roam carry `data-segment` (main.js opens that app); a roam
 * goes straight in, as the card's does (ctx.actions.roams, main.js).
 */
const ROAM_WORDS = { before: ['afterfire.before', null], fire: ['afterfire.fire', 'afterfire.fireNight'],
  after: ['afterfire.welcome', 'afterfire.welcomeSub'] };
const ROAM_CHAPTER = { before: 1, fire: 2, after: 3 };
function choiceKey(doc, head, sub) {
  const b = doc.createElement('button');
  b.type = 'button'; b.className = 'nav-choice';
  const strong = doc.createElement('strong'); strong.textContent = head;
  const span = doc.createElement('span'); span.textContent = sub;
  b.append(strong, span);
  return b;
}
function paintChoices(el, ctx) {
  const doc = el.ownerDocument;
  const group = el.querySelector?.('.nav-choices');
  if (!group) return;
  group.classList.add('nav-choices-landing');
  if (!group.querySelector('[data-segment="jaunts"]')) {
    const jaunt = choiceKey(doc, 'Take a Jaunt', 'A guided outing');
    jaunt.dataset.segment = 'jaunts';
    group.prepend(jaunt);
  }
  const free = group.querySelector('[data-segment="roam"]');
  let roams = null;
  try { roams = ctx?.actions?.roams?.() ?? null; } catch { roams = null; }
  const many = Array.isArray(roams) && roams.length > 1;
  for (const old of [...group.querySelectorAll('.nav-choice-roam')]) old.remove();
  if (free) free.hidden = many;
  const years = group.querySelector('#nav-choice-years');
  if (many) {
    for (const r of roams) {
      const [head, sub] = ROAM_WORDS[r.id] ?? [r.id, null];
      const b = choiceKey(doc, t(head, null, r.id), r.sub ?? (sub ? t(sub) : ''));
      b.classList.add('nav-choice-roam');
      b.dataset.roam = r.id;
      // T-4118: the three 1871 roams are Chapters 1, 2 and 3 (before, during, after the fire).
      const chapter = ROAM_CHAPTER[r.id];
      if (chapter) {
        const ch = doc.createElement('small'); ch.className = 'roam-chapter';
        ch.textContent = t('afterfire.chapter', { n: chapter });
        b.prepend(ch);
      }
      if (r.current) {
        b.classList.add('is-on'); b.setAttribute('aria-current', 'true');
        const now = doc.createElement('em'); now.className = 'nav-roam-now'; now.textContent = t('afterfire.now');
        b.append(now);
      }
      b.addEventListener('click', () => { try { r.go(); } finally { paintChoices(el, ctx); } });
      group.insertBefore(b, years ?? null);
    }
  }
  // The card's order: the jaunt, Go to, the roams, and Other years last.
  if (years) group.append(years);
}
/** Paint the choices; in a year with roams, once their words are in the table. */
function choices(el, ctx) {
  paintChoices(el, ctx);
  if (el.querySelector?.('.nav-choice-roam')) import('../strings/after-fire.js').then(() => paintChoices(el, ctx)).catch(() => {});
}
const navigatorVisible = ctx => {
  const level = ctx?.navigator?.level;
  return Number.isFinite(level) ? level > 0 : true;
};

export default {
  id: 'home',
  label: 'Home',
  code: 'SCR 01 · HOME',
  order: 0,
  icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11 12 4l8 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/></svg>',
  panel: 'nav-home',
  mount(el, ctx) {
    const doc = el.ownerDocument;
    choices(el, ctx);
    const details = doc.createElement('details'); details.id = 'nav-moment';
    const summary = doc.createElement('summary'); summary.textContent = t('moment.title');
    details.append(summary); el.append(details);
    const state = { view: null, loading: false, live: true }; momentPanels.set(el, state);
    details.addEventListener('toggle', async () => {
      if (!details.open || state.view || state.loading) return;
      state.loading = true;
      try {
        const { mountMoment } = await import('../moment-view.js');
        if (state.live) state.view = mountMoment(details, { api: ctx.api });
      } catch {
        const message = doc.createElement('p'); message.setAttribute('role', 'status');
        message.textContent = t('moment.failed'); details.append(message);
      } finally { state.loading = false; }
    });
    const hunt = doc.createElement('details'); hunt.id = 'nav-photo-hunt';
    const huntSummary = doc.createElement('summary'); huntSummary.textContent = t('hunt.title');
    hunt.append(huntSummary); el.append(hunt);
    state.ctx = ctx; state.on = navigatorVisible(ctx); state.hunt = null; state.huntLoading = false;
    hunt.addEventListener('toggle', async () => {
      state.hunt?.setVisible(hunt.open && state.on);
      if (!hunt.open || state.hunt || state.huntLoading) return;
      state.huntLoading = true;
      try {
        const { mountPhotoHunt } = await import('../photo-hunt-view.js');
        if (state.live) {
          state.hunt = mountPhotoHunt(hunt, { context: () => state.ctx });
          state.hunt.setVisible(hunt.open && state.on);
        }
      } catch {
        const message = doc.createElement('p'); message.setAttribute('role', 'status');
        message.textContent = t('hunt.unavailable'); hunt.append(message);
      } finally { state.huntLoading = false; }
    });
    // A challenge link uses the ordinary Home deep link and its existing arrival flow.
    if (new URLSearchParams(doc.defaultView?.location?.search).has('hunt')) hunt.open = true;
  },
  shown(el, ctx) {
    // T-4118: the roam the visitor is in may have changed since Home last showed.
    if (el.querySelector?.('.nav-choice-roam')) paintChoices(el, ctx);
    const state = momentPanels.get(el);
    if (state) {
      state.ctx = ctx;
      // A quiet rail selection also calls shown while the Navigator remains docked.
      state.on = navigatorVisible(ctx);
      state.hunt?.setVisible(state.on && !!el.querySelector('#nav-photo-hunt')?.open);
    }
  },
  hidden(el) {
    const state = momentPanels.get(el);
    if (state) { state.on = false; state.hunt?.setVisible(false); }
  },
  unmount(el) {
    const state = momentPanels.get(el);
    if (state) { state.live = false; state.view?.destroy(); state.hunt?.destroy(); }
    el.querySelector('#nav-photo-hunt')?.remove();
    el.querySelector('#nav-moment')?.remove(); momentPanels.delete(el);
  },
};
