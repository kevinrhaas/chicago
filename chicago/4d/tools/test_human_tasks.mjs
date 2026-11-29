#!/usr/bin/env node
// T-3553 — the owner, 2026-11-29: "they should actually do what they need". human-tasks.js: every kind of
// work has a finite pose and hands through its whole cycle, every tool and ground thing it names is made
// by task-props.js, and the spans people actually work at are read into a kind: every outdoor `work`
// span of every year's days, and the activities the person card offers ("Tend garden" among them).
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const T = await import(path.join(root, 'renderers/web/js/human-tasks.js'));
const props = fs.readFileSync(path.join(root, 'renderers/web/js/task-props.js'), 'utf8');
const fail = [];
const finite = (x) => (Array.isArray(x) ? x.every(finite) : typeof x === 'object' && x !== null ? Object.values(x).every(finite) : typeof x !== 'number' || Number.isFinite(x));
for (const kind of T.TASK_KINDS) {
  const own = T.taskOwn(`test:${kind}`);
  for (let t = 0; t < 12; t += 0.137) {
    const p = T.taskPose(kind, t, own);
    if (!p || !finite(p)) { fail.push(`${kind}: pose not finite at ${t.toFixed(2)} s`); break; }
    if (p.body && !(p.body.hip[1] > 0.05 && p.body.hip[1] < 1.1)) { fail.push(`${kind}: hip ${p.body.hip[1]} off the body`); break; }
  }
  for (const tool of Object.values(T.TASKS[kind].tool ?? {})) if (!new RegExp(`\\n  ${tool}\\(g\\)`).test(props)) fail.push(`${kind}: no tool ${tool} in task-props.js`);
  for (const [g] of T.TASKS[kind].props ?? []) if (!new RegExp(`\\n  ${g}\\(g\\)`).test(props)) fail.push(`${kind}: no ground thing ${g}`);
}
// Every outdoor work span of every year's days.
const spans = new Map();
const walk = (o) => {
  if (Array.isArray(o)) { o.forEach(walk); return; }
  if (!o || typeof o !== 'object') return;
  if (typeof o.doing === 'string' && o.at && !o.indoors && !o.away && !o.duty) spans.set(`${o.activity ?? 'stand'}|${o.doing}`, o);
  Object.values(o).forEach(walk);
};
const dir = path.join(root, 'data/humans');
for (const f of fs.readdirSync(dir, { recursive: true })) if (String(f).endsWith('.json')) { try { walk(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))); } catch { /* not a day */ } }
let work = 0, named = 0, stand = 0, given = 0;
const missed = [];
for (const [key] of spans) {
  const [act, doing] = key.split('|');
  if (act === 'work') { work++; if (T.taskFor(doing, { month: 7 })) named++; else missed.push(doing); }
  if (act === 'stand') { stand++; if (T.idleTask(doing, { id: doing, month: 7 })) given++; }
}
const share = named / Math.max(1, work);
if (share < 0.9) fail.push(`only ${(share * 100).toFixed(0)}% of the work spans name a task: ${missed.slice(0, 12).join('; ')}`);
// The asked activities the owner named, and the seasons of a garden.
const expect = [['tend the spring garden', 'weed', 6], ['inspect the garden and clear fallen leaves', 'rake', 10], ['hoeing in the Kinzie garden', 'hoe', 7],
  ['mending a moccasin by the lodge', 'sew', 7], ['splitting firewood for the lodge', 'split', 7], ['sweeping the entrance', 'sweep', 3],
  ['pounding corn in the mortar', 'pound', 8], ['carrying water up from the river', 'water', 8], ['shaving a new bow stave', 'whittle', 8],
  ['cleaning his gun by the fire', 'clean_gun', 8], ['scraping a deerskin at the frame', 'scrape', 8], ['smoking by the lodge door', 'smoke', 8],
  ['in the court by the stable: the harness, the carriage washed', 'harness', 5], ['checking kitchen deliveries at the entrance', 'carry', 5]];
for (const [doing, want, month] of expect) { const got = T.taskFor(doing, { month }); if (got !== want) fail.push(`"${doing}" -> ${got}, not ${want}`); }
if (T.taskFor('splitting firewood for the lodge', { child: true }) !== 'wood') fail.push('a child splits wood');
if (T.idleTask('evening at the lodge door', { id: 'x', female: true }) == null) fail.push('a woman at the lodge door in the evening has nothing to do');
if (T.idleTask('on sentry before the main gate', { id: 'x' }) != null) fail.push('a sentry was given a chore');
if (T.idleTask('at the council on the esplanade', { id: 'x' }) != null) fail.push('the council was given a chore');
// The hour and the season (owner, 2026-11-29: "people don't garden at night in winter").
const fits = [['weed', 10, 7, 'weed'], ['weed', 22, 7, null], ['weed', 10, 1, null], ['hoe', 3, 6, null], ['rake', 11, 10, 'rake'],
  ['rake', 11, 1, null], ['fish', 23, 7, null], ['sew', 15, 8, 'sew'], ['sew', 23, 8, null], ['smoke', 23, 1, 'smoke'], ['play', 22, 7, null]];
for (const [kind, hour, month, ok] of fits) {
  const why = T.taskUnfit(kind, { hour, month });
  if ((why === null) !== (ok !== null)) fail.push(`${kind} at ${hour} h in month ${month}: ${why ?? 'fits'}`);
  const now = T.taskNow(kind, { hour, month, id: `fit:${kind}` });
  if (now && T.taskUnfit(now, { hour, month })) fail.push(`${kind} at ${hour} h in month ${month} became ${now}, which does not fit either`);
}
if (T.taskNow('weed', { hour: 22, month: 7, child: true }) !== null) fail.push('a child weeds after dark');
for (const m of [1, 2, 12]) if (['weed', 'hoe', 'rake'].includes(T.taskNow('weed', { hour: 11, month: m, id: 'w' }))) fail.push(`a garden worked in month ${m}`);
// The day engine: the person card offers "Tend garden" by day in summer, and not at night or in winter;
// someone at it when the light goes turns to work that fits.
const data = (text) => `data:text/javascript;base64,${Buffer.from(text).toString('base64')}`;
const D = await import(data(fs.readFileSync(path.join(root, 'renderers/web/js/human-days.js'), 'utf8')));
const three = { Vector3: class { constructor() { this.x = 0; this.y = 0; this.z = 0; } } };
const gardener = {
  id: 'hi_gardener_x', personId: 'gardener_x', person: { name: 'A gardener' }, identity: { kind: 'person', person: { name: 'A gardener' } },
  instance: { id: 'hi_gardener_x', person_id: 'gardener_x', scene: '1835', appearance: { asset_id: 'anonymous_woman_1835' },
    placement: { local_e: 10, local_n: 10, heading_deg: 0 }, behaviour: { state: 'standing', day: [{ spans: [
      { from: 0, to: 24, indoors: false, at: { local_e: 10, local_n: 10, heading_deg: 0 }, activity: 'work', doing: 'weeding the kitchen garden' }] }] } },
  e: 10, n: 10, heading: 0, state: 'standing', indoors: false, inRange: true, path: null, task: null,
  place() {}, setState(s) { gardener.state = s; }, setIndoors(on) { gardener.indoors = !!on; }, turnTo(h) { gardener.heading = h; },
  setTask(k) { gardener.task = k; }, root: { getWorldPosition(v) { v.x = gardener.e; v.y = 0; v.z = -gardener.n; return v; } },
  life: { attend() {}, nod() {} }, actions: { talking: false, setTalk() {}, greet() {}, hold() {} },
  walkPath(pts, { onArrive = null } = {}) { const end = pts.at(-1); gardener.e = end.e; gardener.n = end.n; onArrive?.(gardener); return true; },
};
let hour = 10, date = '1835-07-10';
const life = D.createHumanDays({ humans: { actors: [gardener], shown: true }, three, hour: () => hour, date: () => date,
  visitor: () => ({ e: 12, n: 10 }), tasks: T });
const offered = () => life.outdoorActivities('gardener_x').map((a) => a.label);
life.update(0.1); life.update(0.1);
if (!offered().includes('weeding the kitchen garden')) fail.push(`the garden is not offered at 10 h in July (${offered().join(', ') || 'nothing'})`);
if (gardener.task !== 'weed') fail.push(`at 10 h in July the gardener is at ${gardener.task}, not weed`);
hour = 22; life.update(0.1);
if (offered().includes('weeding the kitchen garden')) fail.push('the garden is offered at 22 h');
if (gardener.task === 'weed' || (gardener.task && T.taskUnfit(gardener.task, { hour, month: 7 }))) fail.push(`after dark the gardener is at ${gardener.task}`);
hour = 11; date = '1835-01-10'; life.update(0.1);
if (offered().includes('weeding the kitchen garden')) fail.push('the garden is offered in January');
console.log(`human tasks: ${T.TASK_KINDS.length} kinds; ${named}/${work} work spans name a task (${(share * 100).toFixed(0)}%), ${given}/${stand} standing spans given one: ${fail.length ? 'FAIL' : 'PASS'}`);
if (missed.length) console.log(`  not read: ${missed.slice(0, 20).join('; ')}`);
for (const f of fail) console.log(`  FAIL ${f}`);
process.exit(fail.length ? 1 : 0);
