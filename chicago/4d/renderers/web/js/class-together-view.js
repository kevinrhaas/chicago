// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * class-together-view.js — T-3780: a class in town together, the page's half.
 *
 *   createTogether(...)   one per page (main.js api.together): the teacher's lead and town for
 *                         each of their classes, and a student's Go with my teacher and Walk
 *                         with my class. Every network call is classes.js's or class-together.js's.
 *   teacherBlock(...)     "Together in town" on a class's card (Guide › For teachers, classes-view.js)
 *   mountStudentTogether  "Your class" at the top of Jaunts, for a student in a class
 *
 * Off by default, both sides: nothing is read or sent until the teacher presses a button or
 * the student turns one on, and a page that closes stops (the town's own place is removed on
 * leaving; a place not heard from for 30 seconds is taken for gone by the others).
 */
import { t } from './strings/index.js';
import './strings/class-together.js';
import { classSession, classNet } from './classes-view.js';
import { setLead, readLead } from './classes.js';
import { createLeadFollower, createTown, openRoom, closeRoom, databaseURL, databaseClient, roomPath, firstName } from './class-together.js';

const tr = (key, vars) => t(`together.${key}`, vars);
const why = (r) => t(r?.why === 'refused' ? 'classes.error.refused' : r?.why === 'offline' ? 'classes.error.offline' : 'classes.error.other');
const listNames = (names) => {
  const list = [...names].sort((a, b) => a.localeCompare(b));
  const shown = list.length > 6 ? [...list.slice(0, 6), `${list.length - 6} more`] : list;
  const lang = globalThis.document?.documentElement?.lang || 'en';
  try { return new Intl.ListFormat(lang, { type: 'conjunction' }).format(shown); } catch { return shown.join(', '); }
};

/** A link to the same page in another year, Go with my teacher turned on there (`?follow=teacher`). */
export function followLink(href, year) {
  let url;
  try { url = new URL(href); } catch { return null; }
  if (!['http:', 'https:'].includes(url.protocol) || !/^\d{4}$/.test(String(year))) return null;
  const pathYear = /\/(\d{4})(\/?(?:index\.html)?)$/;
  if (pathYear.test(url.pathname)) url.pathname = url.pathname.replace(pathYear, `/${year}$2`);
  else url.searchParams.set('year', String(year));
  for (const k of ['route', 'm', 'moment']) url.searchParams.delete(k);
  url.searchParams.set('follow', 'teacher');
  url.hash = '';
  return url.href;
}

/**
 * @param {object} o
 * @param {string} o.year
 * @param {() => ({year, e, n, yaw, label}|null)} o.here   where the visitor stands (null: flying, riding, in a jaunt)
 * @param {(stop: object) => any} o.go                      take the visitor to a lead stop in this year
 * @param {{set: Function, clear: Function}} [o.draw]       classmates.js, once the people layer is up
 * @param {(text: string) => void} [o.say]
 * @param {object} o.config                                 sign-in-config.js SIGN_IN
 */
export function createTogether({ year, here, go, draw = null, say = () => {}, config, session = classSession, net = classNet,
  fetchFn = undefined, EventSourceImpl = globalThis.EventSource, href = () => globalThis.location?.href ?? '' }) {
  const Y = String(year);
  const listeners = new Set();
  const notify = () => { for (const fn of [...listeners]) { try { fn(); } catch { /* a view cannot stop another */ } } };
  const db = () => databaseURL(config);
  const io = () => ({ ...net(), ...(fetchFn ? { fetchFn } : {}) });
  let painter = draw;
  // The teacher: per class.
  const classes = new Map();   // classId -> { lead, leadRead, room: null|true|false, town, seen: Map, busy }
  const forClass = (cls) => {
    let c = classes.get(cls.id);
    if (!c) { c = { lead: null, leadRead: false, room: null, town: null, seen: new Map(), busy: false, why: '' }; classes.set(cls.id, c); }
    return c;
  };
  // The student.
  const me = { follower: null, followOn: false, lead: null, elsewhere: null, town: null, walkOn: false, seen: new Map(), why: '' };
  const mine = () => { const m = session.state?.mine; return m && !m.closed && m.teacher && m.classId ? m : null; };

  function seenBy(target, own) {
    return (places) => {
      target.seen = places;
      // One town drawn at a time: the student's own, else the teacher's class open last.
      if (own) painter?.set?.(places);
      notify();
    };
  }
  function joinTown(teacherUid, classId, target, own) {
    const account = net().account;
    if (!db() || !account?.uid) return null;
    const town = createTown({ db: db(), account, teacherUid, classId, year: Y, where: here, seen: seenBy(target, own),
      ended: (w) => { target.town = null; target.seen = new Map(); if (own) painter?.clear?.(); if (target === me) { me.walkOn = false; me.why = w; } notify(); },
      ...(fetchFn ? { fetchFn } : {}), EventSourceImpl });
    return town;
  }

  const api = {
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /** classmates.js, handed in once the people layer has loaded. */
    attach(d) { painter = d; const s = me.town ? me.seen : [...classes.values()].find((c) => c.town)?.seen; if (s?.size) painter?.set?.(s); },
    get townReady() { return !!db(); },
    get yearShown() { return Y; },
    // ---- the teacher -----------------------------------------------------------------------
    teacherState(cls) { return forClass(cls); },
    /** Read what this class has on now (once per class per page): its lead, and whether its town is open. */
    async loadTeacher(cls) {
      const c = forClass(cls);
      if (c.leadRead) return c;
      c.leadRead = true;
      const r = await readLead({ ...io(), classId: cls.id });
      if (r.ok) c.lead = r.lead.on ? r.lead : null;
      if (db()) {
        const account = net().account;
        const room = await databaseClient({ db: db(), account, ...(fetchFn ? { fetchFn } : {}) }).get(roomPath(account.uid, cls.id));
        c.room = room.ok ? room.value?.town === true : null;
        // Open from before (another visit): this page joins it, so the class sees the teacher.
        if (c.room && !c.town) { c.town = joinTown(account.uid, cls.id, c, !me.town); void c.town?.start(); }
      }
      notify();
      return c;
    },
    async lead(cls) {
      const stop = here();
      if (!stop) { say(tr('lead.noPlace')); return { ok: false, why: 'no place' }; }
      const c = forClass(cls);
      c.busy = true; notify();
      const r = await setLead({ ...io(), cls, stop });
      c.busy = false;
      if (r.ok) { c.lead = r.lead; say(tr('lead.done', { place: stop.label || stop.year })); } else say(why(r));
      notify();
      return r;
    },
    async stopLeading(cls) {
      const c = forClass(cls);
      c.busy = true; notify();
      const r = await setLead({ ...io(), cls, stop: null });
      c.busy = false;
      if (r.ok) { c.lead = null; say(tr('lead.stopped')); } else say(why(r));
      notify();
      return r;
    },
    async openTown(cls, members) {
      const c = forClass(cls);
      if (!db()) return { ok: false, why: 'not yet' };
      const account = net().account;
      c.busy = true; notify();
      const r = await openRoom({ db: db(), account, ...(fetchFn ? { fetchFn } : {}), cls, members });
      c.busy = false;
      if (r.ok) {
        c.room = true;
        if (!c.town) { c.town = joinTown(account.uid, cls.id, c, !me.town); await c.town?.start(); }
        say(tr('town.opened', { name: cls.name }));
      } else say(why(r));
      notify();
      return r;
    },
    async closeTown(cls) {
      const c = forClass(cls);
      if (!db()) return { ok: false, why: 'not yet' };
      c.busy = true; notify();
      c.town?.stop(); c.town = null; c.seen = new Map();
      if (!me.town) painter?.clear?.();
      const r = await closeRoom({ db: db(), account: net().account, ...(fetchFn ? { fetchFn } : {}), cls });
      c.busy = false;
      if (r.ok) { c.room = false; say(tr('town.closed', { name: cls.name })); } else say(why(r));
      notify();
      return r;
    },
    // ---- the student -----------------------------------------------------------------------
    get student() { return me; },
    get mine() { return mine(); },
    follow(on) {
      const m = mine();
      if (!on || !m) { me.follower?.stop(); me.follower = null; me.followOn = false; me.elsewhere = null; notify(); return false; }
      if (me.follower) return true;
      me.follower = createLeadFollower({
        year: Y,
        read: async () => { const r = await readLead({ ...io(), classId: m.classId }); if (r.ok) { me.lead = r.lead.on ? r.lead : null; notify(); return r.lead; } return null; },
        go: (stop) => { me.elsewhere = null; notify(); void go(stop); },
        elsewhere: (stop) => { me.elsewhere = stop; notify(); },
        turned: (on2) => { me.followOn = on2; notify(); },
      });
      me.follower.start();
      return true;
    },
    async walk(on) {
      const m = mine();
      if (!on || !m) { me.town?.stop(); me.town = null; me.walkOn = false; me.seen = new Map(); painter?.clear?.(); notify(); return false; }
      if (me.town) return true;
      if (!db()) { me.why = 'not yet'; notify(); return false; }
      me.why = '';
      // The page's own town replaces whatever a teacher's card had drawn.
      painter?.clear?.();
      me.town = joinTown(m.teacher, m.classId, me, true);
      me.walkOn = true; notify();
      const ok = await me.town?.start();
      if (!ok) { me.town = null; me.walkOn = false; if (!me.why) me.why = 'closed'; }
      notify();
      return !!ok;
    },
    followLink: (y) => followLink(href(), y),
    /** "Together in town" for a class card (classes-view.js paintCard). */
    teacherBlock: (doc, cls, roster) => teacherBlock(doc, api, cls, roster),
    stopAll() {
      me.follower?.stop(); me.town?.stop();
      for (const c of classes.values()) c.town?.stop();
      painter?.clear?.();
    },
  };
  // A student who leaves their class (or is removed) stops both.
  session.subscribe?.(() => { if (!mine() && (me.follower || me.town)) { api.follow(false); void api.walk(false); } notify(); });
  return api;
}

const maker = (doc) => (tag, cls, text) => {
  const e = doc.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
function useStyle(doc) {
  if (!doc?.head || doc.getElementById?.('classes-style')) return;
  const css = doc.createElement('link'); css.id = 'classes-style'; css.rel = 'stylesheet';
  css.href = new URL('../css/classes.css', import.meta.url).href;
  doc.head.append(css);
}
const button = (n, text, fn, cls = 'setting-button') => { const b = n('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; };

/** "Together in town" on a teacher's class card. Repaints itself until it leaves the page. */
export function teacherBlock(doc, together, cls, roster) {
  const n = maker(doc);
  const box = n('div', 'class-together'); box.dataset.classTogether = cls.id;
  function paint() {
    const c = together.teacherState(cls);
    box.replaceChildren(n('h4', null, tr('title')));
    // Lead the class.
    const lead = n('div', 'class-together-part');
    lead.append(n('p', 'class-together-k', tr('lead.k')), n('p', 'nav-sub', tr('lead.how')));
    lead.append(n('p', 'class-line class-together-state', c.lead?.stop ? tr('lead.at', { place: c.lead.stop.label || c.lead.stop.year, year: c.lead.stop.year }) : tr('lead.off')));
    const row = n('div', 'field-notebook-actions');
    const here = button(n, tr('lead.here'), () => { void together.lead(cls); });
    here.dataset.leadHere = cls.id;
    row.append(here);
    if (c.lead) { const stop = button(n, tr('lead.stop'), () => { void together.stopLeading(cls); }); stop.dataset.leadStop = cls.id; row.append(stop); }
    for (const b of row.children) b.disabled = c.busy;
    lead.append(row);
    // Classmates in town.
    const town = n('div', 'class-together-part');
    town.append(n('p', 'class-together-k', tr('town.k')), n('p', 'nav-sub', tr('town.how')));
    if (!together.townReady) town.append(n('p', 'class-line class-together-state', tr('town.notYet')));
    else {
      const names = [...c.seen.values()].map((p) => p.name);
      town.append(n('p', 'class-line class-together-state', c.room
        ? (names.length ? tr('town.here', { year: together.yearShown, list: listNames(names) }) : tr('town.isOpen', { year: together.yearShown }))
        : tr('town.isClosed')));
      const members = roster?.members ?? [];
      const trow = n('div', 'field-notebook-actions');
      const toggle = c.room
        ? button(n, tr('town.close'), () => { void together.closeTown(cls); })
        : button(n, tr('town.open'), () => { void together.openTown(cls, members.map((m) => ({ uid: m.uid, name: m.name }))); });
      toggle.dataset.townToggle = cls.id;
      toggle.disabled = c.busy || (!c.room && !members.length);
      trow.append(toggle);
      town.append(trow);
      if (!c.room && !members.length) town.append(n('p', 'nav-sub', tr('town.noRoster')));
    }
    box.append(lead, town);
  }
  const off = together.subscribe(() => { if (!box.isConnected && box.dataset.painted) { off(); return; } paint(); });
  paint();
  box.dataset.painted = '1';
  void together.loadTeacher(cls);
  return box;
}

/** "Your class" at the top of Jaunts: Go with my teacher, Walk with my class. Hidden outside a class. */
export function mountStudentTogether(host, together) {
  const doc = host.ownerDocument;
  const n = maker(doc);
  function toggle(label, on, fn, id) {
    const b = button(n, on ? `${label}: ${tr('on')}` : `${label}: ${tr('off')}`, fn, `setting-button class-together-toggle${on ? ' on' : ''}`);
    b.setAttribute('aria-pressed', String(on)); b.id = id;
    return b;
  }
  function paint() {
    const m = together.mine;
    host.replaceChildren();
    if (!m) { host.hidden = true; return; }
    host.hidden = false;
    useStyle(doc);
    const s = together.student;
    const teacher = m.teacherName || tr('teacherFallback');
    const root = n('section', 'nav-block class-together-student'); root.id = 'class-together';
    root.setAttribute('aria-labelledby', 'class-together-title');
    const h = n('h3', 'nav-place', m.className); h.id = 'class-together-title';
    root.append(n('span', 'nav-k', tr('k')), ' ', h);
    // Go with my teacher.
    const follow = n('div', 'class-together-part');
    follow.append(toggle(tr('follow.label'), s.followOn, () => { together.follow(!s.followOn); }, 'class-follow'));
    let line = tr('follow.how', { teacher });
    if (s.followOn) {
      if (s.elsewhere) line = tr('follow.elsewhere', { teacher, year: s.elsewhere.year });
      else if (s.lead?.stop) line = tr('follow.at', { teacher, place: s.lead.stop.label || s.lead.stop.year });
      else line = tr('follow.waiting', { teacher });
    }
    const said = n('p', 'nav-sub class-together-state', line); said.setAttribute('role', 'status');
    follow.append(said);
    if (s.followOn && s.elsewhere) {
      const link = together.followLink(s.elsewhere.year);
      if (link) { const a = n('a', 'setting-button route-year-link', tr('follow.openYear', { year: s.elsewhere.year })); a.href = link; follow.append(a); }
    }
    // Walk with my class.
    const walk = n('div', 'class-together-part');
    walk.append(toggle(tr('walk.label'), s.walkOn, () => { void together.walk(!s.walkOn); }, 'class-walk'));
    let wl;
    if (!together.townReady) wl = tr('walk.notYet');
    else if (s.walkOn) {
      const names = [...s.seen.values()].map((p) => p.name);
      wl = !names.length ? tr('walk.none', { year: together.yearShown }) : tr(names.length === 1 ? 'walk.one' : 'walk.many', { list: listNames(names) });
    } else if (s.why === 'closed') wl = tr('walk.closed', { teacher });
    else if (s.why === 'refused' || s.why === 'offline') wl = why(s);
    else wl = tr('walk.how', { name: firstName(m.name) || m.name });
    const wsaid = n('p', 'nav-sub class-together-state', wl); wsaid.setAttribute('role', 'status');
    walk.append(wsaid);
    root.append(follow, walk);
    host.append(root);
  }
  const off1 = together.subscribe(paint);
  const off2 = classSession.subscribe(paint);
  paint();
  return { paint, destroy() { off1(); off2(); host.replaceChildren(); } };
}
