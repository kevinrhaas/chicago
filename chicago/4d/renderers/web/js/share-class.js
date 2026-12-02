/**
 * Share with a class: Google Classroom, Microsoft Teams, or a link to paste into Canvas,
 * Schoology or any other class page (classroom feature 12, its first step).
 *
 * No add-on, no sign-in to Google or Microsoft from this app and no grade sync: each button
 * opens the provider's own public share page with the link and its title, where the teacher
 * picks the class and posts it (an announcement, material or assignment). The provider never
 * hears from this app; nothing is sent until the teacher posts it there. The links shared are
 * the ones the app already makes: a teacher's route (`?route=`), which can also be a single
 * jaunt for the class to take.
 *
 * Pure half (the URLs and the pasted text) for tools/test_share_class.mjs; `shareRow` draws
 * the three keys with textContent only.
 */
import { t } from './strings/index.js';
import './strings/share-class.js';

const tr = (key, params) => t(`share-class.${key}`, params);
const httpOnly = (href) => { try { const u = new URL(href); return ['http:', 'https:'].includes(u.protocol) ? u.href : null; } catch { return null; } };
const clip = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Google Classroom's share page for a link (developers.google.com/classroom/guides/sharebutton). */
export function classroomShareURL(href, title = '', body = '') {
  const url = httpOnly(href);
  if (!url) return null;
  const share = new URL('https://classroom.google.com/share');
  share.searchParams.set('url', url);
  if (clip(title, 200)) share.searchParams.set('title', clip(title, 200));
  if (clip(body, 500)) share.searchParams.set('body', clip(body, 500));
  return share.href;
}
/** Microsoft Teams' Share to Teams page for a link (learn.microsoft.com, "Share to Teams from web apps"). */
export function teamsShareURL(href, title = '') {
  const url = httpOnly(href);
  if (!url) return null;
  const share = new URL('https://teams.microsoft.com/share');
  share.searchParams.set('href', url);
  if (clip(title, 200)) share.searchParams.set('msgText', clip(title, 200));
  share.searchParams.set('assignInstr', '');
  share.searchParams.set('assignTitle', clip(title, 200));
  return share.href;
}
/** What Copy puts on the clipboard for Canvas, Schoology or any class page: the title, then the link. */
export function pastedText(href, title = '') {
  const url = httpOnly(href);
  if (!url) return null;
  return clip(title, 200) ? `${clip(title, 200)}\n${url}` : url;
}

/**
 * The three keys for one link: Google Classroom and Teams open their own share page in a new
 * tab; Copy puts the title and link on the clipboard. `say` reports what happened.
 */
export function shareRow(doc, { href, title = '', body = '', say = () => {}, win = doc?.defaultView } = {}) {
  const row = doc.createElement('div');
  row.className = 'share-class';
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', tr('group'));
  const classroom = classroomShareURL(href, title, body), teams = teamsShareURL(href, title), text = pastedText(href, title);
  if (!classroom || !teams || !text) { row.hidden = true; return row; }
  const anchor = (key, url) => {
    const a = doc.createElement('a');
    a.className = 'setting-button share-class-key';
    a.dataset.share = key;
    a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    a.textContent = tr(key);
    a.setAttribute('aria-label', `${tr(key)} ${tr('newTab')}`);
    a.addEventListener('click', () => say(tr(`${key}Said`)));
    return a;
  };
  const copy = doc.createElement('button');
  copy.type = 'button'; copy.className = 'setting-button share-class-key'; copy.dataset.share = 'copy';
  copy.textContent = tr('copy');
  copy.addEventListener('click', async () => {
    try { await win.navigator.clipboard.writeText(text); say(tr('copied')); }
    catch { say(tr('copyFallback', { url: pastedText(href) })); }
  });
  row.append(anchor('classroom', classroom), anchor('teams', teams), copy);
  return row;
}
