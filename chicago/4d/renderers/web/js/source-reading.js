// Both Guide and Inspect read a published page from the same credited gallery.
// Keep the page and its transcript in the current panel when the viewer closes.
import { t } from './strings/index.js';
import './strings/photos.js';
import { photosTab, storeUrl } from './photos-tab.js';
import { openPictureViewer } from './pictures.js';

const tr = key => t('photos.archive.' + key);

export function readingPanel(doc, data, scene, site = null) {
  if (data?.scene !== scene || !data.documents) return null;
  const id = site ?? Object.keys(data.documents).find(key => data.documents[key].some(row => row.reading));
  const row = data.documents[id]?.find(item => item.reading);
  if (!row || !tr('body.' + scene)) return null;
  const picture = photosTab(data, id, parseInt(scene, 10))?.all.find(p => p.id === row.reading);
  if (!picture || !/^https:\/\//.test(picture.url) || !row.excerpt) return null;
  const el = (tag, text, cls) => {
    const node = doc.createElement(tag);
    if (text) node.textContent = text;
    if (cls) node.className = cls;
    if (tag === 'button') node.type = 'button';
    return node;
  };
  const fold = el('details', null, 'source-reading');
  const summary = el('summary', tr('read') + ' · ' + row.title);
  fold.append(summary);
  fold.addEventListener('toggle', () => {
    if (!fold.open || fold.childElementCount > 1) return;
    const zoom = el('button', null, 'source-page');
    const image = el('img');
    image.alt = picture.title || row.title;
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', () => { image.replaceWith(el('span', tr('unavailable'))); });
    image.src = storeUrl(data, picture.held.t);
    zoom.append(image, el('span', tr('enlarge')));
    zoom.addEventListener('click', () => openPictureViewer(data, id, picture.at));
    const size = el('button', tr('textSize'));
    const body = el('div', null, 'source-text');
    size.setAttribute('aria-pressed', 'false');
    size.addEventListener('click', () => {
      size.setAttribute('aria-pressed', String(body.classList.toggle('large')));
    });
    const excerpt = el('blockquote', row.excerpt);
    excerpt.lang = 'en';
    body.append(el('strong', tr('excerpt')), excerpt, el('small', tr('note.' + scene)), el('p', tr('body.' + scene)));
    const original = el('a', tr('source'));
    original.href = picture.url;
    original.rel = 'noopener noreferrer';
    original.target = '_blank';
    const back = el('button', tr('back'));
    back.addEventListener('click', () => { fold.open = false; summary.focus(); });
    const credit = [picture.creator, picture.holder, row.date, picture.rights].filter(Boolean).join(' · ');
    fold.append(zoom, size, body, el('small', credit), original, back);
  });
  return fold;
}
