// T-2630 — the Navigator's Jaunts app (js/apps/jaunts-view.js): the Welcome card's own list and
// search lent to it and handed back, and Home's choices opening the matching screen.
// T-4118: Jaunts, Go to and Roam are three rail apps (Home 0, Jaunts 10, Go to 12, Roam 14).
//
//   node tools/test_nav_jaunts.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jaunts, goto, roam, SEGMENTS } from '../renderers/web/js/apps/jaunts-view.js';
import JAUNTS from '../renderers/web/js/apps/jaunts.js';
import GOTO from '../renderers/web/js/apps/goto.js';
import ROAM from '../renderers/web/js/apps/roam.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.join(here, '../renderers/web');

function fakeDoc() {
  const byId = new Map();
  const make = (tag, id = null) => {
    const fns = {};
    const el = {
      tagName: tag.toUpperCase(), className: '', textContent: '', dataset: {}, attrs: {}, children: [], parentNode: null,
      hidden: false, tabIndex: 0, focused: 0, classList: { set: new Set(), add(c) { this.set.add(c); }, toggle(c, on) { if (on) this.set.add(c); else this.set.delete(c); }, contains(c) { return this.set.has(c); } },
      get id() { return this._id; }, set id(v) { this._id = v; byId.set(v, el); },
      get nextSibling() { const p = el.parentNode; return p ? p.children[p.children.indexOf(el) + 1] ?? null : null; },
      setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k] ?? null; },
      append(...cs) { for (const c of cs) { c.parentNode?.children.splice(c.parentNode.children.indexOf(c), 1); c.parentNode = el; el.children.push(c); } },
      insertBefore(c, ref) {
        c.parentNode?.children.splice(c.parentNode.children.indexOf(c), 1);
        c.parentNode = el; const i = el.children.indexOf(ref); el.children.splice(i < 0 ? el.children.length : i, 0, c);
      },
      replaceChildren(...cs) { for (const c of el.children) c.parentNode = null; el.children = []; el.append(...cs); },
      addEventListener(type, fn) { (fns[type] ??= []).push(fn); },
      dispatch(type, extra = {}) { for (const fn of fns[type] ?? []) fn({ target: el, preventDefault() {}, ...extra }); },
      focus() { el.focused++; },
      contains(n) { for (let x = n; x; x = x.parentNode) if (x === el) return true; return false; },
      prepend(...cs) { const rest = [...el.children]; el.replaceChildren(...cs, ...rest); },
      get ownerDocument() { return doc; },
    };
    if (id) el.id = id;
    return el;
  };
  const doc = { createElement: (t) => make(t), getElementById: (id) => byId.get(id) ?? null, make };
  return doc;
}

const doc = fakeDoc();
// The Welcome card as the page has it: its Jaunts region holding the list, and the picker.
const welcome = doc.make('div', 'welcome');
const region = doc.make('section', 'welcome-jaunts-region');
const list = doc.make('div', 'welcome-jaunts-content');
const after = doc.make('p', 'after-list');
region.append(list, after);
const picker = doc.make('section', 'welcome-picker');
picker.hidden = true;
const search = doc.make('input', 'welcome-search');
picker.append(search);
const message = doc.make('p', 'welcome-message');
welcome.append(region, picker, message);

const calls = [];
const api = {};
// T-4118: Jaunts, Go to and Roam are three apps; a small rail stands in for the device's.
const screens = { jaunts: doc.make('div', 'nav-app-jaunts'), goto: doc.make('div', 'nav-app-goto'), roam: doc.make('div', 'nav-app-roam') };
const MODS = { jaunts: jaunts, goto: goto, roam: roam };
const mounted = new Set();
const nav = {
  app: null,
  async select(id, { focus = false } = {}) {
    if (!MODS[id]) return false;
    if (!mounted.has(id)) { MODS[id].mount(screens[id], ctx); mounted.add(id); }
    nav.app = id;
    MODS[id].shown(screens[id], ctx, { by: focus ? 'hand' : 'code' });
    return true;
  },
  dock: () => calls.push('dock'),
};
const ctx = { api, navigator: nav, actions: { jauntList: () => calls.push('list'), gotoList: () => calls.push('search'), freeRoam: () => calls.push('roam') } };

assert.deepEqual(SEGMENTS.map((s) => s.id), ['jaunts', 'goto', 'roam']);
await nav.select('jaunts');
assert.equal(api.jauntsApp?.current, 'jaunts', 'Jaunts is open');
assert.equal(list.parentNode.parentNode, screens.jaunts, 'the Welcome card\'s own Jaunts list is lent to the Jaunts screen');
assert.deepEqual(calls, ['list'], 'and asked to render');

// Home's Go to choice (api.openJaunts('goto') → select, then segment by hand): the search, shown, focus in it.
assert.equal(await api.jauntsApp.segment('goto', { by: 'hand' }), true);
assert.equal(nav.app, 'goto', 'segment(\'goto\') opens the Go to app');
assert.equal(picker.parentNode.parentNode, screens.goto, 'the Welcome card\'s search is lent to Go to');
assert.equal(picker.hidden, false, 'and shown there');
assert.equal(search.focused, 1, 'focus goes into the search');
assert.equal(api.jauntsApp.current, 'goto');
assert.equal(calls.at(-1), 'search');
assert.equal(list.parentNode.parentNode, screens.jaunts, 'the jaunt list stays lent to its own screen');
// Already on Go to: shown again at once, synchronously.
assert.equal(api.jauntsApp.segment('goto', { by: 'hand' }), true);
assert.equal(search.focused, 2);

// Roam: the key that pockets the Navigator.
await api.jauntsApp.segment('roam');
assert.equal(api.jauntsApp.current, 'roam');
screens.roam.children.find((c) => c.className.split(' ').includes('nav-roam')).dispatch('click');
assert.equal(calls.at(-1), 'roam', 'Free roam pockets the Navigator');

// The Welcome card shows again: everything it lent comes home, in place, the picker hidden.
api.jauntsApp.restore();
assert.equal(list.parentNode, region);
assert.equal(region.children[0], list, 'back in its own place, before what followed it');
assert.equal(picker.parentNode, welcome);
assert.equal(welcome.children.indexOf(picker), 1);
assert.equal(picker.hidden, true, 'hidden, as the card keeps it until its Go to is chosen');
assert.equal(api.jauntsApp.lent, 0);

// Reopened from the rail: each lends its own again.
await nav.select('jaunts');
assert.equal(list.parentNode.parentNode, screens.jaunts);
await nav.select('goto');
assert.equal(picker.parentNode.parentNode, screens.goto);
// An old link to the Jaunts app's Go to tab lands on Go to.
await nav.select('roam');
ctx.link = { app: 'jaunts', tab: 'goto' };
await nav.select('jaunts');
await new Promise((r) => setTimeout(r, 0));
assert.equal(nav.app, 'goto', '?nav=jaunts&tab=goto opens Go to');
delete ctx.link;
goto.unmount(screens.goto); mounted.delete('goto');
assert.equal(picker.parentNode, welcome, 'unmounting Go to hands its search back');
assert.equal(list.parentNode.parentNode, screens.jaunts, 'and leaves the jaunt list with Jaunts');
jaunts.unmount(screens.jaunts); mounted.delete('jaunts');
assert.equal(list.parentNode, region, 'unmounting Jaunts hands its list back too');
roam.unmount(screens.roam); mounted.delete('roam');

// T-3863 (the owner, 2026-11-29): in 1871 Roam lists the three roams, any reached from inside
// another, the one the visitor is in marked Now; elsewhere (`roams` null) the one key, as before.
{
  let now = 'before';
  const went = [];
  const roams = () => ['before', 'fire', 'after'].map((id) => ({ id, current: id === now, go: () => { went.push(id); now = id; } }));
  const panel2 = doc.make('div');
  roam.mount(panel2, { api, actions: { ...ctx.actions, roams } });
  roam.shown(panel2, { api, actions: { ...ctx.actions, roams } });
  const key = panel2.children.find((c) => c.className.split(' ').includes('nav-roam'));
  const group = panel2.children.find((c) => c.className === 'nav-roams');
  assert.equal(key.hidden, true, 'in 1871 the single Free roam key gives way to the three');
  assert.equal(group.hidden, false);
  const marks = () => group.children.map((b) => `${b.dataset.roam}${b.getAttribute('aria-current') === 'true' ? '*' : ''}`).join(' ');
  assert.equal(marks(), 'before* fire after');
  assert.ok(group.children[0].children.some((c) => c.className === 'nav-roam-now'), 'the current roam says Now');
  group.children[1].dispatch('click');
  assert.deepEqual(went, ['fire']);
  assert.equal(marks(), 'before fire* after', 'redrawn after a switch: the fire is now current');
  group.children[2].dispatch('click');
  assert.equal(marks(), 'before fire after*');
  group.children[0].dispatch('click');
  assert.deepEqual(went, ['fire', 'after', 'before'], 'from the days after straight back to the city before');
  roam.unmount(panel2);
  const panel3 = doc.make('div');
  roam.mount(panel3, { api, actions: { ...ctx.actions, roams: () => null } });
  roam.shown(panel3, { api, actions: { ...ctx.actions, roams: () => null } });
  assert.equal(panel3.children.find((c) => c.className === 'nav-roams').hidden, true, 'another year: no roam list');
  assert.equal(panel3.children.find((c) => c.className.split(' ').includes('nav-roam')).hidden, false);
  roam.unmount(panel3);
}

// The page: Navigator Home's choices (markup, and home.js adds Take a Jaunt and the year's roams);
// the Welcome card keeps its own. The three apps' manifests.
{
  assert.deepEqual([JAUNTS, GOTO, ROAM].map((a) => [a.id, a.order]), [['jaunts', 10], ['goto', 12], ['roam', 14]]);
  assert.deepEqual([JAUNTS, GOTO, ROAM].map((a) => a.label), ['Jaunts', 'Go to', 'Roam']);
  for (const a of [JAUNTS, GOTO, ROAM]) assert.match(a.icon, /^<svg /, `${a.id} has its own icon`);
  assert.equal(new Set([JAUNTS, GOTO, ROAM].map((a) => a.icon)).size, 3, 'three different icons');
  assert.equal((await GOTO.load()).shown, goto.shown, 'Go to loads its screen from jaunts-view.js');
  const html = readFileSync(path.join(web, 'index.html'), 'utf8');
  const home = html.slice(html.indexOf('id="nav-home"'), html.indexOf('</section>\n\n<aside id="popup"'));
  for (const [seg, label] of [['goto', 'Go to…'], ['roam', 'Free roam']]) {
    assert.match(home, new RegExp(`data-segment="${seg}"><strong>${label}</strong>`), `Home offers ${label}`);
  }
  assert.match(home, /id="nav-choice-years" data-app="jump"><strong>Other years<\/strong>/, 'Home offers Other years');
  for (const id of ['welcome-jaunts', 'welcome-explore', 'home-roam']) assert.match(html, new RegExp(`id="${id}"`), `the Welcome card keeps #${id}`);
  const main = readFileSync(path.join(web, 'js/main.js'), 'utf8');
  assert.match(main, /getElementById\('nav-home'\)\?\.addEventListener\('click'[\s\S]{0,200}\.nav-choices \[data-segment\][\s\S]{0,120}api\.openJaunts\(choice\.dataset\.segment\)/, 'each Home choice opens its app');
  assert.match(main, /onShow: \(\) => api\.jauntsApp\?\.restore\(\)/, 'the Welcome card takes back what it lent before it shows');
}

console.log('NAV JAUNTS PASS — Jaunts, Go to and Roam as three apps; the Welcome card\'s list and search lent and handed back in place; Home\'s choices open their segment; 1871\'s three roams, the current one marked');
