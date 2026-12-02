/**
 * test_share_class.mjs — Share with a class (renderers/web/js/share-class.js; classroom
 * feature 12, its first step): Google Classroom's and Microsoft Teams' own share pages, and
 * the text Copy puts on the clipboard for Canvas or Schoology.
 *
 * Holds: only an http(s) link is ever shared; the link and title travel as query values on the
 * provider's page (never as markup or a script URL); the keys open in a new tab without an
 * opener; Copy writes the title and link and says so, and a refused clipboard shows the link;
 * the route builder, the saved routes and the lesson guides draw the row, and a lesson shares
 * its jaunt as a route that holds the jaunt alone.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { classroomShareURL, teamsShareURL, pastedText, shareRow } from '../renderers/web/js/share-class.js';
import { decodeRoute } from '../renderers/web/js/teacher-route.js';
import { t } from '../renderers/web/js/strings/index.js';

const link = 'https://chicago.polecat.live/4d/1835/?route=abc';
const c = new URL(classroomShareURL(link, '  Across   Wolf Point ', 'Take this jaunt.'));
assert.equal(c.origin + c.pathname, 'https://classroom.google.com/share', "Google Classroom's own share page");
assert.equal(c.searchParams.get('url'), link, 'the link, as a query value');
assert.equal(c.searchParams.get('title'), 'Across Wolf Point', 'the title, spaces closed up');
assert.equal(c.searchParams.get('body'), 'Take this jaunt.');
const m = new URL(teamsShareURL(link, 'Across Wolf Point'));
assert.equal(m.origin + m.pathname, 'https://teams.microsoft.com/share', "Teams' own share page");
assert.equal(m.searchParams.get('href'), link);
assert.equal(m.searchParams.get('msgText'), 'Across Wolf Point');
assert.equal(pastedText(link, 'Across Wolf Point'), `Across Wolf Point\n${link}`, 'Copy: the title, then the link');
assert.equal(pastedText(link), link);
for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'not a link', '', null]) {
  assert.equal(classroomShareURL(bad), null, `never shares ${bad}`);
  assert.equal(teamsShareURL(bad), null);
  assert.equal(pastedText(bad), null);
}
assert.ok(classroomShareURL(link, 'x'.repeat(500)).length < 1200, 'a long title is cut, not sent whole');

// The row: two anchors to a new tab without an opener, one Copy key; text only.
const make = (tag) => {
  const el = { tagName: tag.toUpperCase(), children: [], dataset: {}, attributes: {}, listeners: {}, className: '', textContent: '', hidden: false,
    append(...k) { this.children.push(...k); }, setAttribute(k, v) { this.attributes[k] = v; },
    addEventListener(type, fn) { this.listeners[type] = fn; } };
  return el;
};
let clip = null;
const said = [];
const win = { navigator: { clipboard: { writeText: async (s) => { clip = s; } } } };
const doc = { createElement: make, defaultView: win };
const row = shareRow(doc, { href: link, title: 'Across Wolf Point', say: (s) => said.push(s) });
assert.equal(row.hidden, false);
assert.deepEqual(row.children.map((k) => k.dataset.share), ['classroom', 'teams', 'copy']);
for (const a of row.children.slice(0, 2)) {
  assert.equal(a.tagName, 'A');
  assert.equal(a.target, '_blank'); assert.equal(a.rel, 'noopener noreferrer');
  assert.ok(a.href.startsWith('https://'), 'an https page of the provider');
  assert.ok(a.attributes['aria-label'].includes(t('share-class.newTab')), 'says it opens a new tab');
}
await row.children[2].listeners.click();
assert.equal(clip, `Across Wolf Point\n${link}`);
assert.equal(said.at(-1), t('share-class.copied'));
win.navigator.clipboard.writeText = async () => { throw new Error('denied'); };
await row.children[2].listeners.click();
assert.ok(said.at(-1).includes(link), 'a refused clipboard shows the link to copy by hand');
assert.equal(shareRow(doc, { href: 'javascript:alert(1)' }).hidden, true, 'no row for a link that is not http(s)');
for (const k of ['group', 'classroom', 'teams', 'copy', 'newTab', 'classroomSaid', 'teamsSaid', 'copied', 'copyFallback', 'jauntTitle', 'jauntIntro']) assert.ok(t(`share-class.${k}`), `share-class.${k} is in the string table`);

// Where the row is drawn.
const read = (p) => fs.readFileSync(new URL(`../renderers/web/js/${p}`, import.meta.url), 'utf8');
const builder = read('teacher-route-view.js');
assert.match(builder, /shareRow\(doc, \{ href, title: route\.title/, 'the route builder shares the link it just made');
assert.match(builder, /shareRow\(doc, \{ href, title: item\.title/, 'each saved route has the row');
const lessons = read('apps/lesson-guides.js');
assert.match(lessons, /routeLink\(\{ year: String\(selectedYear\), title, jaunt: base, stops: \[\] \}/, 'a lesson shares its jaunt as a route of the jaunt alone');
const { routeLink } = await import('../renderers/web/js/teacher-route.js');
const jauntOnly = routeLink({ year: '1871', title: 'The Great Chicago Fire', jaunt: 'the-great-chicago-fire', stops: [] }, 'https://chicago.polecat.live/4d/1904/', { year: '1871' });
assert.ok(jauntOnly.startsWith('https://chicago.polecat.live/4d/1871/?route='), 'the link opens the jaunt\'s own year');
const back = decodeRoute(new URL(jauntOnly).searchParams.get('route'));
assert.deepEqual([back.year, back.jaunt, back.stops.length], ['1871', 'the-great-chicago-fire', 0], 'and carries the jaunt alone');
for (const text of [builder, lessons, read('share-class.js')]) assert.doesNotMatch(text, /innerHTML|insertAdjacentHTML|outerHTML/, 'text only');

console.log('SHARE CLASS PASS — Google Classroom and Teams share pages carry only an http(s) link and its title as query values, in a new tab without an opener; Copy gives Canvas or Schoology the title and link; the route builder, saved routes and lesson guides draw the row; a lesson shares its jaunt as a route of the jaunt alone');
