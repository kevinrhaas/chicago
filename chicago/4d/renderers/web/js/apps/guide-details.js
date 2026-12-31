/** The Guide sections below its controls, loaded once Guide opens. */
import { t } from '../strings/index.js';
import '../strings/teachers.js';
import '../strings/guide-about.js';
import { visitGuide } from '../visit-guide.js';
import { sourceBrowser } from '../source-browser.js';
import { CARDS } from '../evidence.js';
import { STEPS } from '../tour.js';
import { DESTINATIONS } from './jump-view.js';
import { handoutModel, renderHandout, printHandout } from './teacher-handout.js';
import { createLessonGuides } from './lesson-guides.js';
import { mountRouteBuilder } from '../teacher-route-view.js';
import { mountTeacherClasses } from '../classes-view.js';

/** T-3671 (WCAG 1.3.1): a block's title is a heading to a screen reader; it looks as it did. */
function asHeading(el, level = 3) {
  el.setAttribute('role', 'heading');
  el.setAttribute('aria-level', String(level));
  return el;
}

/** About this destination: one button per card, each opening it in the section below. */
function about(doc, ctx) {
  const node = (tag, cls, text) => Object.assign(doc.createElement(tag), cls ? { className: cls } : {}, text != null ? { textContent: text } : {});
  const block = node('section', 'nav-block nav-guide-about');
  block.id = 'guide-about';
  const list = node('div', 'nav-about-cards');
  for (const card of CARDS) {
    const key = card.researcher ? 'guide-about.researcher.card' : `guide-about.card.${card.id}`;
    const b = node('button', 'nav-about-card');
    b.type = 'button';
    b.dataset.card = card.id;
    if (card.researcher) b.setAttribute('data-researcher', '');
    b.append(node('strong', 'nav-about-title', t(key)), ' ', node('span', 'nav-sub', t(`${key}.line`)));
    b.addEventListener('click', () => { ctx.actions?.aboutCard?.(card.id); });
    list.append(b, ' ');
  }
  block.append(node('span', 'nav-k', t('guide-about.k')), ' ', asHeading(node('strong', 'nav-place', t('guide-about.title'))), ' ',
    node('p', 'nav-sub', t('guide-about.intro')), ' ', list);
  if (ctx.actions?.sourcePictures) block.append(sourceBrowser(doc, ctx));
  return block;
}

/** For teachers: the handout, shown folded here and printed on one page. */
function teachers(doc, ctx) {
  const node = (tag, cls, text) => Object.assign(doc.createElement(tag), cls ? { className: cls } : {}, text != null ? { textContent: text } : {});
  const block = node('section', 'nav-block nav-guide-teachers');
  block.id = 'guide-teachers';
  const button = node('button', 'setting-button nav-handout-print', t('teachers.print'));
  button.type = 'button';
  button.id = 'guide-handout-print';
  const fold = node('details', 'nav-faq-item nav-handout-fold');
  const summary = node('summary', null, t('teachers.preview'));
  const catalogs = {};
  // The scene the page holds (its sidecar's id, as Jump reads it), or a year given plainly.
  const scene = typeof ctx.scene === 'object' ? (ctx.scene?.id ?? ctx.scene?.target_date?.slice(0, 4)) : ctx.scene;
  const draw = () => renderHandout(doc, handoutModel({ steps: STEPS, scene, destinations: DESTINATIONS, catalogs }));
  let handout = draw();
  fold.append(summary, handout);
  block.append(node('span', 'nav-k', t('teachers.k')), ' ', asHeading(node('strong', 'nav-place', t('teachers.title'))), ' ',
    node('p', 'nav-sub', t('teachers.intro')), ' ', button, ' ', fold);
  const ready = Promise.all(DESTINATIONS.map((d) => Promise.resolve()
    .then(() => ctx.actions?.jauntCatalog?.(d.year))
    .then((rows) => { catalogs[d.year] = Array.isArray(rows) ? rows : null; }, () => { catalogs[d.year] = null; })))
    .then(() => {
      const next = draw();
      fold.replaceChildren(summary, next);
      handout = next;
    });
  button.addEventListener('click', () => { ready.then(() => printHandout(handout, { doc })); });
  block.append(createLessonGuides(doc, ctx, { catalogs, ready, destinations: DESTINATIONS }));
  // T-3672: a route of this year's places and people, shared as one link or one file.
  mountRouteBuilder(block, ctx);
  // T-3778: the teacher's classes, their codes, rosters and hand-ins.
  mountTeacherClasses(block, ctx);
  return block;
}

export function appendDetails(el, ctx) {
  const doc = el.ownerDocument;
  const highlights = visitGuide(doc, ctx);
  if (highlights) el.insertBefore(highlights, el.firstChild);
  el.append(about(doc, ctx), teachers(doc, ctx));
}
