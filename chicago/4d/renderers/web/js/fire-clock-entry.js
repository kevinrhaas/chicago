/**
 * fire-clock-entry.js — the Map app's "The Great Fire" entry in 1871 (T-3816).
 *
 * A closed section under the map: what the fire clock is, Start at the barn (the fire about to
 * catch, at a minute a second: fire-clock.js DEFAULT_RATE) and Open the fire clock here (where the visitor stands, at the fire time
 * in force or the barn's). Each hands over to the page (`ctx.actions.fireRoam`), which puts the
 * clock bar over the town (fire-clock-view.js).
 */
import { t } from './strings/index.js';
import './strings/fire-clock.js';

export function mountFireClockEntry(el, ctx = {}) {
  const doc = el.ownerDocument;
  if (doc.head && !doc.getElementById('fire-clock-style')) {
    const css = doc.createElement('link'); css.id = 'fire-clock-style'; css.rel = 'stylesheet';
    css.href = new URL('../css/fire-clock.css', import.meta.url).href;
    doc.head.append(css);
  }
  const details = doc.createElement('details'); details.id = 'nav-fire-clock';
  const summary = doc.createElement('summary'); summary.textContent = t('fireclock.title');
  const body = doc.createElement('div'); body.className = 'nav-fire-clock';
  const intro = doc.createElement('p'); intro.textContent = t('fireclock.entryIntro');
  const actions = ctx.actions?.fireRoam;
  const button = (key, fn) => {
    const b = doc.createElement('button'); b.type = 'button'; b.textContent = t(`fireclock.${key}`);
    b.addEventListener('click', () => { void fn?.(); });
    return b;
  };
  if (actions?.available) body.append(intro, button('entryStart', () => actions.start()), button('entryNow', () => actions.here()));
  else { const p = doc.createElement('p'); p.textContent = t('fireclock.only1871'); body.append(p); }
  details.append(summary, body); el.append(details);
  return details;
}
