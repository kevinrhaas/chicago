#!/usr/bin/env node
// T-3553 — the owner, 2026-11-29: "they should actually do what they need". human-tasks.js: every kind of
// work has a finite pose and hands through its whole cycle, every tool and ground thing it names is made
// by task-props.js, and the spans people actually work at are read into a kind: every outdoor `work`
// span of every year's days, and the activities the person card offers ("Tend garden" among them).
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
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
// The owner, 2026-11-29: "their brooms disappear into the ground ... they should not disappear while using
// it". A long tool is keyed by its head: never under the ground, and a broom's never more than an inch off it.
for (const kind of ['sweep', 'hoe', 'rake']) {
  const own = T.taskOwn(`line:${kind}`);
  let lowest = Infinity, highest = -Infinity;
  for (let t = 0; t < 6; t += 0.05) {
    const line = T.taskPose(kind, t, own).hands?.line;
    if (!line) { fail.push(`${kind}: not keyed by its head`); break; }
    lowest = Math.min(lowest, line.head[1]); highest = Math.max(highest, line.head[1]);
    if (!/\n  broom\(g\)|\n  hoe\(g\)|\n  rake\(g\)/.test(props)) fail.push(`${kind}: no long tool in task-props.js`);
  }
  if (lowest < 0) fail.push(`${kind}: the head goes ${(-lowest * 100).toFixed(1)} cm under the ground`);
  if (kind === 'sweep' && highest > 0.035) fail.push(`sweep: the broom lifts ${(highest * 100).toFixed(1)} cm off the ground`);
  if (lowest > 0.005) fail.push(`${kind}: the head never meets the ground`);
  if (!new RegExp(`\\b${T.TASKS[kind].tool.r}: Object\\.freeze\\(\\{ contact`).test(props)) fail.push(`${kind}: no LONG_TOOLS entry for ${T.TASKS[kind].tool.r}`);
}
// The owner, 2026-11-30: a boy and a girl at play on the plank walk were "not sitting on anything": a
// grown man's crouch on a child's short legs left the knees at a chair's right angle with no chair. A
// crouch folds the knee well past that on every body, and a child's game has something on the ground.
for (const [who, dims] of [['grown', { hipY: 0.94, thigh: 0.45, shin: 0.41 }], ['child', { hipY: 0.62, thigh: 0.27, shin: 0.25 }]]) {
  for (const kind of ['cook']) {
    const b = T.taskPose(kind, 0, T.taskOwn('crouch'), dims).body;
    const reach = Math.hypot(b.a.ankle[0] - b.hip[0], b.a.ankle[1] - b.hip[1]);
    const knee = Math.acos((dims.thigh ** 2 + dims.shin ** 2 - reach ** 2) / (2 * dims.thigh * dims.shin)) * 180 / Math.PI;
    if (!(knee < 75)) fail.push(`${kind} (${who}): the knee is open ${knee.toFixed(0)}°, a seat with nothing under it`);
  }
}
if (!(T.TASKS.play.props ?? []).length) fail.push('play: nothing on the ground to play with');
// The owner, 2026-12-09: "There were 4 kids crouched together ... I think there is supposed to be some
// marble playing, but its kind of not natural looking, they maybe are supposed to be sitting or kneeling".
// Children at marbles kneel (one knee down, or both and sat back on the heels), never crouch: through
// the whole turn a knee is on the ground (solved as the figure solves it), no leg is stretched past its
// reach, the hip is never held up above an upright kneel, and the shooting knuckle comes down at the
// ring's edge. Players vary (both ways of kneeling, either knee) and are not in step; a full skirt
// kneels on both knees. Everyone at one ring sits a seat's distance from its middle, turned to it,
// where each one's game is drawn, and neighbours are a body's width apart.
{
  const R = T.PLAY_RING;
  if (T.TASKS.play.props[0][1] !== R.seat_m || T.TASKS.play.props[0][2] !== 0) fail.push(`play: the game is not drawn at the ring's middle (${T.TASKS.play.props[0]})`);
  const kinds = new Set(), sides = new Set();
  for (const [who, dims] of [['grown', { hipY: 0.94, thigh: 0.45, shin: 0.41 }], ['child', { hipY: 0.62, thigh: 0.27, shin: 0.25 }], ['little', { hipY: 0.5, thigh: 0.21, shin: 0.2 }]]) {
    for (let i = 0; i < 40; i++) {
      const own = T.taskOwn(`marbles:${i}`);
      for (const skirt of [false, true]) {
        const style = T.playStyle(own, { skirt });
        if (!skirt) { kinds.add(style.kind); sides.add(style.side); }
        if (skirt && style.kind !== 'kneel') fail.push(`play (${who}, skirt): a full skirt ${style.kind}s on one knee`);
        let lowest = Infinity, shotAt = null;
        for (let u = 0; u < 1; u += 0.02) {
          const p = T.taskPose('play', 0, own, dims, { u, skirt });
          const b = p.body;
          if (b.side !== style.side) { fail.push(`play (${who}): the pose's side is not its style's`); break; }
          let down = 0;
          for (const leg of [b.a, b.b]) {
            const reach = Math.hypot(leg.ankle[0] - b.hip[0], leg.ankle[1] - b.hip[1]);
            if (reach > 0.98 * (dims.thigh + dims.shin)) fail.push(`play (${who} ${style.kind}, u ${u.toFixed(2)}): a leg stretched past its reach`);
            const knee = T.kneeOf(b.hip, leg.ankle, dims);
            if (leg.foot <= -150) {
              if (!(knee[1] > 0.02 && knee[1] < 0.09)) fail.push(`play (${who} ${style.kind}, u ${u.toFixed(2)}): a knee meant on the ground is ${knee[1].toFixed(3)} m up`);
              else down++;
            } else {
              const ang = Math.acos(Math.max(-1, Math.min(1, (dims.thigh ** 2 + dims.shin ** 2 - reach ** 2) / (2 * dims.thigh * dims.shin)))) * 180 / Math.PI;
              if (!(ang > 60 && ang < 130)) fail.push(`play (${who} ${style.kind}): the foot set flat has its knee at ${ang.toFixed(0)}°`);
            }
          }
          if (!down) fail.push(`play (${who} ${style.kind}, u ${u.toFixed(2)}): no knee on the ground (a crouch)`);
          if (b.hip[1] > 0.05 + dims.thigh + 0.02) fail.push(`play (${who}): the hip held ${b.hip[1].toFixed(2)} m up, above a kneel`);
          const a = b.hands.a.pos;
          if (a[1] < lowest) { lowest = a[1]; shotAt = a; }
        }
        const edge = R.seat_m - R.ring_m;
        if (!(lowest < 0.06 && Math.abs(shotAt[0] - edge) < 0.07)) fail.push(`play (${who} ${style.kind}): the knuckle comes down at ${shotAt.map((x) => x.toFixed(2))}, not the ring's edge (${edge.toFixed(2)} m)`);
      }
    }
  }
  if (kinds.size < 2 || sides.size < 2) fail.push(`play: every player kneels alike (${[...kinds]}, ${[...sides]})`);
  let together = 0, samples = 0;
  for (let t = 0; t < 120; t += 0.7, samples++) {
    const us = ['a', 'b', 'c', 'd'].map((id) => T.taskPose('play', t, T.taskOwn(`hi_inside_hh_1871_kid_${id}`)).u);
    if (Math.max(...us) - Math.min(...us) < 0.08) together++;
  }
  if (together > samples * 0.1) fail.push(`play: four at one ring shoot in step ${together} of ${samples} times`);
  for (let n = 1; n <= R.most; n++) {
    const c = { e: 100, n: 50 };
    const seats = Array.from({ length: n }, (_, i) => T.playRing(c, n, i, 17));
    for (const [i, s] of seats.entries()) {
      if (Math.abs(Math.hypot(s.e - c.e, s.n - c.n) - R.seat_m) > 1e-9) fail.push(`playRing ${n}: player ${i} is not a seat's distance from the ring`);
      const to = ((Math.atan2(c.e - s.e, c.n - s.n) * 180) / Math.PI + 360) % 360;
      if (Math.abs(((s.heading - to + 540) % 360) - 180) > 0.5) fail.push(`playRing ${n}: player ${i} faces ${s.heading.toFixed(0)}, not the ring (${to.toFixed(0)})`);
      for (const o of seats.slice(i + 1)) if (Math.hypot(o.e - s.e, o.n - s.n) < R.apart_m - 1e-9) fail.push(`playRing ${n}: two players ${Math.hypot(o.e - s.e, o.n - s.n).toFixed(2)} m apart`);
    }
  }
}
if (T.taskFor('a walk with the children', { month: 7 })) fail.push('a walk with the children sits down to work');
// Every tool carried on the walk has a hold: a long one, the axe, the pail.
for (const tool of ['broom', 'hoe', 'rake', 'axe', 'pail']) if (!T.CARRY_HOLDS[tool]) fail.push(`no carry hold for the ${tool}`);
for (const kind of ['sweep', 'hoe', 'rake', 'split', 'water']) if (!T.walkHands(kind)?.r) fail.push(`${kind}: nothing to carry its tool by on the walk`);
// A haul: down, held at the bottom where the thing changes hands, up again; the deeper the lower the thing.
for (const kind of ['carry', 'wood', 'water']) {
  if (!T.TASKS[kind].haul) { fail.push(`${kind}: not a haul`); continue; }
  const top = T.taskPose(kind, 0, T.taskOwn('h'), undefined, { u: 0, low: 0 }).body.tip;
  const bottom = T.taskPose(kind, 0, T.taskOwn('h'), undefined, { u: T.HAUL_CONTACT, low: 0 }).body;
  const shelf = T.taskPose(kind, 0, T.taskOwn('h'), undefined, { u: T.HAUL_CONTACT, low: 0.6 }).body;
  if (!(bottom.tip > top + 30)) fail.push(`${kind}: no stoop to the ground (${top} -> ${bottom.tip})`);
  if (!(shelf.tip < bottom.tip && shelf.hip[1] > bottom.hip[1])) fail.push(`${kind}: as deep a stoop to a high pile as to the ground`);
  if (T.haulDepth(T.HAUL_CONTACT) !== 1 || T.haulDepth(0) !== 0 || T.haulDepth(1) > 1e-6) fail.push(`${kind}: the stoop does not go down to the thing and back`);
}
if (!/createPile/.test(props) || !/\bHAUL\b/.test(props)) fail.push('no piles for the hauled things in task-props.js');
// Kevin, 2026-12-07: a box carried in both hands stayed level while the carrier bobbed and heaved
// round it. The hold rides the chest (haulFollow) up from the carrier's own ground (a hull's deck),
// and turns with the shoulders (tilt), the hands put on its sides as it lies.
{
  const humans = fs.readFileSync(path.join(root, 'renderers/web/js/humans.js'), 'utf8');
  const place = humans.slice(humans.indexOf('  haulPlace() {'), humans.indexOf('  haulFollow() {'));
  if (!/this\.haulFollow\(\)/.test(place)) fail.push('haulPlace: the hauled thing does not ride the carrier\'s chest');
  if (!/hold\.y = this\.spotPoint\(0, 0, 0/.test(place)) fail.push('haulPlace: the hold stands on the ground under the thing, not under the carrier');
  if (!/getObjectByName\('spine_03'\)/.test(humans.slice(humans.indexOf('  haulFollow() {'), humans.indexOf('  heldHands() {')))) fail.push('haulFollow: not read off the chest');
  if (!/hp\.tilt/.test(humans)) fail.push('the hauled thing and its grips do not turn with the shoulders');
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
const missed = [], rested = [];
for (const [key] of spans) {
  const [act, doing] = key.split('|');
  // T-4317 (H32): as human-days.js reads a work span (workTask: its words, else its place's work).
  if (act === 'work') { work++; if (T.workTask(doing, { id: doing, month: 7 })) named++; else if (T.workRest(doing)) rested.push(doing); else missed.push(doing); }
  if (act === 'stand') { stand++; if (T.idleTask(doing, { id: doing, month: 7 })) given++; }
}
const share = named / Math.max(1, work);
if (share < 0.9) fail.push(`only ${(share * 100).toFixed(0)}% of the work spans name a task: ${missed.slice(0, 12).join('; ')}`);
// T-4317 (H32): every outdoor work span has a task or a documented rest (WORK_RESTS), none stood
// through unexplained. The five the 2026-11-29 tasks left unread ("drill", "at Lee's Place for the
// day", "at home before his house", "before the shop, cooling a piece in the trough", "at the yard")
// and the sixth that a narrower sewing rule (\btack, no longer the "tack" of "haystacks") let go
// ("at the haystacks across the branch"), each to what it is.
if (missed.length) fail.push(`${missed.length} work spans have neither a task nor a documented rest: ${missed.slice(0, 12).join('; ')}`);
{
  const six = [['drill', null], ["at Lee's Place for the day", 'hoe'], ['at home before his house', ['whittle', 'wood']],
    ['before the shop, cooling a piece in the trough', 'quench'], ['at the yard', ['whittle', 'wood']], ['at the haystacks across the branch', 'hay']];
  for (const [doing, want] of six) {
    const got = T.workTask(doing, { id: `six:${doing}`, month: 8, scene: '1812' });
    if (want === null ? got !== null || !T.workRest(doing) : Array.isArray(want) ? !want.includes(got) : got !== want) fail.push(`"${doing}" -> ${got}${want === null ? ' (not a documented rest)' : `, not ${want}`}`);
  }
  if (T.taskFor('the shout across the river: Indians at Lee\'s Place', { month: 8 }) !== null) fail.push('a shout naming Lee\'s Place is read as the farm\'s work');
  if (T.taskUnfit('hay', { hour: 14, month: 8 }) || !T.taskUnfit('hay', { hour: 14, month: 11 }) || !T.taskUnfit('hay', { hour: 23, month: 8 })) fail.push('the haying is not an August day\'s work only');
  if (T.TASKS.hay.tool.r !== 'rake' || T.keepsPlace('hay') || T.TASK_GROUND.hay !== 'soft') fail.push('the haying is not done with the rake about its place');
  if (!(T.TASKS.quench.props ?? []).some(([g]) => g === 'trough') || T.TASKS.quench.tool.r !== 'tongs') fail.push('the quench has no tongs or no trough');
}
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
// T-3553 (owner, 2026-12-04: "lots of maids sweeping the lawn which does not make sense"): sweeping
// and scrubbing keep to the places their span writes (paving), and never go to places the day
// invents about them; a hoe still potters about its place. Words that only look like a chore are
// not read as it.
for (const [doing, want] of [['scrubbing down the decks at first light', 'scrub'], ['getting up steam, seeing to the boiler and the engine', 'inspect'],
  ['stacking the goods by the warehouse door for the drays', 'carry'], ['rubbing down the horses', 'harness'], ['harnessing the team', 'harness']]) {
  const got = T.taskFor(doing, { month: 7 }); if (got !== want) fail.push(`"${doing}" -> ${got}, not ${want}`);
}
if (!T.keepsPlace('sweep') || !T.keepsPlace('scrub') || T.keepsPlace('hoe') || T.keepsPlace('weed')) fail.push('the hard-ground chores are not sweep and scrub alone');
const worker = (id, span) => {
  const a = {
    id: `hi_${id}`, personId: id, person: { name: id }, identity: { kind: 'person', person: { name: id } },
    instance: { id: `hi_${id}`, person_id: id, scene: '1904', appearance: { asset_id: 'maid_1904' },
      placement: { local_e: span.at.local_e, local_n: span.at.local_n, heading_deg: 0 }, behaviour: { state: 'standing', day: [{ spans: [{ from: 0, to: 24, indoors: false, ...span }] }] } },
    e: span.at.local_e, n: span.at.local_n, heading: 0, state: 'standing', indoors: false, inRange: true, path: null, task: null, been: [],
    place() {}, setState(s) { a.state = s; }, setIndoors(on) { a.indoors = !!on; }, turnTo(h) { a.heading = h; },
    setTask(k) { a.task = k; }, root: { getWorldPosition(v) { v.x = a.e; v.y = 0; v.z = -a.n; return v; } },
    life: { attend() {}, nod() {} }, actions: { talking: false, setTalk() {}, greet() {}, hold() {} },
    walkPath(pts, { onArrive = null } = {}) { const end = pts.at(-1); a.e = end.e; a.n = end.n; a.been.push([+end.e.toFixed(2), +end.n.toFixed(2)]); onArrive?.(a); return true; },
  };
  return a;
};
const at = (e, n) => ({ local_e: e, local_n: n, heading_deg: 90 });
const sweeper = worker('sweeper_x', { at: at(40, 10), activity: 'work', doing: 'sweeping the entrance' });
const walker = worker('walk_sweeper_x', { at: at(60, 10), activity: 'work', doing: 'sweeping the entrance', spots: [at(62, 10)] });
const lone = worker('lone_sweeper_x', { at: at(80, 10), activity: 'stand', doing: 'sweeping the step' });
const hoer = worker('hoer_x', { at: at(100, 10), activity: 'work', doing: 'hoeing in the field' });
hour = 10; date = '1904-07-10';
const yard = D.createHumanDays({ humans: { actors: [sweeper, walker, lone, hoer], shown: true }, three, hour: () => hour, date: () => date,
  visitor: () => ({ e: 70, n: 10 }), tasks: T });
for (let i = 0; i < 400; i++) yard.update(0.5);
const off = (a, ok) => a.been.filter(([e, n]) => !ok.some(([x, y]) => Math.hypot(e - x, n - y) < 0.01));
if (sweeper.task !== 'sweep') fail.push(`the sweeper is at ${sweeper.task}, not sweep`);
if (off(sweeper, [[40, 10]]).length) fail.push(`a sweeper with one written place swept off it at ${JSON.stringify(off(sweeper, [[40, 10]]))}`);
if (off(walker, [[60, 10], [62, 10]]).length || !walker.been.some(([e]) => e === 62)) fail.push(`a sweeper with a written second place swept off them or never went (${JSON.stringify(walker.been)})`);
if (lone.task === 'sweep' && off(lone, [[80, 10]]).length) fail.push(`a lone sweeper went to the day's invented places ${JSON.stringify(off(lone, [[80, 10]]))}`);
if (!off(hoer, [[100, 10]]).length) fail.push('a hoe no longer potters about its place');
// T-3553 (owner, 2026-12-07, of Frances Glessner weeding the open lawn of her court: "if you have people
// gardening they should garden. she can walk around and inspect the house"): weeding and hoeing a garden are
// done along the edge of a bed, turned into it; with no bed near, the span's other work, or a walk about the
// grounds looking the house over.
if (T.taskFor('walk the court and look over the house', { month: 5 }) !== 'inspect') fail.push('walking the court and looking the house over is not looking things over');
if (T.besideGarden('milking, the hens and the garden', { month: 7 }) !== 'water') fail.push('a garden with no bed: "milking, the hens and the garden" is not the milking');
if (T.besideGarden('tend the spring garden', { month: 5 }) !== null) fail.push('a garden with no bed and nothing else named is not a walk');
if (T.needsBed('gathering rushes for mats by the river', 'weed') || T.needsBed('hoeing in the field', 'hoe') || !T.needsBed('hoeing in the Kinzie garden', 'hoe')) fail.push('needsBed reads the wrong spans as a garden\'s');
{
  const BED = [120, 10, 2, 0.8, 0, 'oval', 1];   // a bed 4 m north-south, 1.6 m across, about (120, 10)
  const poly = [[120.8, 12], [120.8, 8], [119.2, 8], [119.2, 12]];
  const inBed = ([e, n]) => e > 119.2 && e < 120.8 && n > 8 && n < 12;
  const fromBed = ([e, n]) => Math.max(Math.abs(e - 120) - 0.8, Math.abs(n - 10) - 2, 0);
  const house = [{ pts: [[170, 0], [180, 0], [180, 20], [170, 20]] }];
  const weeder = worker('bed_weeder_x', { at: at(123, 10), activity: 'work', doing: 'tend the spring garden' });
  const strayer = worker('lawn_weeder_x', { at: at(160, 10), activity: 'work', doing: 'tend the spring garden' });
  const milker = worker('milker_x', { at: at(160, 40), activity: 'work', doing: 'milking, the hens and the garden' });
  hour = 9; date = '1904-05-10';
  const garden = D.createHumanDays({ humans: { actors: [weeder, strayer, milker], shown: true }, three, hour: () => hour, date: () => date,
    visitor: () => ({ e: 140, n: 10 }), tasks: { ...T, bedNear: T.bedFinder(T.gardenBeds({ lots: [{ parcel: 'p', beds: [BED] }] })), lookAt: T.wallFacer(house) } });
  for (let i = 0; i < 400; i++) garden.update(0.5);
  if (weeder.task !== 'weed') fail.push(`a weeder by a bed is at ${weeder.task}, not weed`);
  const worked = weeder.been.filter((q) => fromBed(q) > 0.01 || inBed(q));
  if (!weeder.been.length || worked.some((q) => inBed(q) || fromBed(q) > T.BED_STAND_M.weed + 0.05)) fail.push(`a weeder worked off the bed's edge: ${JSON.stringify(weeder.been)}`);
  if (Math.abs(((weeder.heading - 270 + 540) % 360) - 180) > 1) fail.push(`a weeder on the bed's east edge faces ${weeder.heading}, not into it (270)`);
  if (strayer.task !== 'inspect') fail.push(`a weeder with no bed near weeds the lawn (${strayer.task}), not a walk looking the house over`);
  if (new Set(strayer.been.map((q) => q.join())).size < 2) fail.push(`a walk about the grounds stayed put: ${JSON.stringify(strayer.been)}`);
  if (milker.task !== 'water') fail.push(`"milking, the hens and the garden" with no bed near is at ${milker.task}, not the milking`);
  void poly;
}

// Kevin 2026-12-11 (1871, Madison Street, 9:15 on a July morning): Nils Ward, a newsboy of fourteen,
// "played marbles" at his corner, and "there are an inordinate amount of kids playing marbles all over
// the streets". A working youth is at the work their day names; the 1871 city's children are at a
// spread of games (their household at one sort, kneeling or standing) and some at small chores, none
// of them more than half; the housewives' one morning span is done four ways; after dark no game.
{
  const H = await import(path.join(root, 'renderers/web/js/human-days.js'));
  const nils = T.taskFor('calling the morning papers at the corner', { child: true, youth: true, scene: '1871', id: 'hh_1871_milwaukee_avenue_031_5', month: 7 });
  if (nils !== 'papers') fail.push(`a newsboy of fourteen at his corner is at ${nils}, not calling his papers`);
  if (T.taskFor('calling the morning papers at the corner', { child: true, scene: '1871', id: 'x' }) !== 'papers') fail.push('a younger newsboy does not call his papers');
  const inside = JSON.parse(fs.readFileSync(path.join(root, 'data/humans/inside_1871.json'), 'utf8'));
  const games = {};
  let kids = 0;
  for (const p of inside.people) {
    if (p.routine !== 'child') continue;
    const who = { child: true, toddler: /toddler/.test(p.asset_id), female: /girl/.test(p.asset_id), id: p.person, group: p.home, scene: '1871', month: 7 };
    const k = T.taskFor('playing near home with a grown-up of the household', who);
    games[k] = (games[k] ?? 0) + 1; kids += 1;
    if (who.toddler && (k === 'top' || k === 'skip')) fail.push(`${p.person}: a toddler at ${k}`);
    if (k && !who.toddler && T.householdGame(p.home) === 'kneel' && (k === 'top' || k === 'skip')) fail.push(`${p.person}: on their feet at a kneeling household's ring`);
  }
  for (const k of ['play', 'jacks', 'top', 'skip', 'sweep']) if (!games[k]) fail.push(`1871 children: nobody at ${k} (${JSON.stringify(games)})`);
  for (const [k, n] of Object.entries(games)) if (n > kids * 0.5) fail.push(`1871 children: ${k} is ${n} of ${kids}, more than half`);
  if (T.taskNow('skip', { hour: 22, month: 7, child: true }) !== null) fail.push('a child skips rope after dark');
  if (T.taskFor('playing near home', { child: true, scene: '1812', id: 'a' }) !== 'play') fail.push('1812 children: their play changed');
  const chores = new Set(inside.people.filter((p) => p.routine === 'woman').map((p) => T.taskFor('scrubbing the step and the washing', { female: true, id: p.person, scene: '1871', month: 7 })));
  if (chores.size < 4) fail.push(`1871 housewives' morning: only ${[...chores]}`);
  // The newsboy's Interact menu: "Sell newspapers" once, never "Prepare food" (the corner is not corn).
  const spans = inside.routines.lad_newsboy.at(-1).spans.filter((x) => !x.indoors && !x.away);
  const offers = H.offersOf(spans.map((span, id) => ({ id, label: span.doing, span })), (a) => T.taskFor(a.span.doing, { child: true, youth: true, scene: '1871' }), 9.25);
  const names = offers.map((o) => o.offer.label);
  if (names.join() !== 'Sell newspapers') fail.push(`the newsboy is offered ${names.join(', ')}`);
  if (H.routineOffer({ label: 'calling the morning papers at the corner' }).label === 'Prepare food') fail.push('"corner" is read as corn');
  if (new Set(names).size !== names.length) fail.push('an offer is listed twice');
  console.log(`  1871 children's games: ${JSON.stringify(games)}; housewives' mornings: ${[...chores].join(', ')}`);
}
// T-4172 (L9): the river's freight is sacks, barrels and cases by the hand, in 1871 only; the same hand always the same.
{
  const got = new Map();
  for (let i = 0; i < 200; i++) {
    const k = T.taskFor('carrying the cargo out of the hold, across the gangway to the pile on the quay', { scene: '1871', id: `p${i}`, month: 7 });
    got.set(k, (got.get(k) ?? 0) + 1);
  }
  for (const k of ['sack', 'barrel', 'carry']) if (!(got.get(k) > 20)) fail.push(`1871 river cargo: too few at ${k} (${got.get(k) ?? 0} of 200)`);
  if ([...got.keys()].some((k) => !['sack', 'barrel', 'carry'].includes(k))) fail.push(`1871 river cargo: ${[...got.keys()]}`);
  const one = T.taskFor('carrying the cargo along the deck to the gangway', { scene: '1871', id: 'p7', month: 7 });
  if (one !== T.taskFor('stowing the cargo, carrying it along the deck to the hatch', { scene: '1871', id: 'p7', month: 7 })) fail.push('1871 river cargo: one hand changes freight between spans');
  if (T.taskFor('carrying the cargo along the deck to the gangway', { scene: '1835', id: 'p7', month: 7 }) !== 'carry') fail.push('river cargo outside 1871 changed');
  if (T.taskFor('unloading the lumber, carrying the boards out of the hold', { scene: '1871', id: 'p7', month: 7 }) !== 'boards') fail.push('the lumber gangs no longer carry boards');
}
console.log(`human tasks: ${T.TASK_KINDS.length} kinds; ${named}/${work} work spans name a task (${(share * 100).toFixed(0)}%), ${rested.length} rested (${rested.join('; ')}), ${given}/${stand} standing spans given one: ${fail.length ? 'FAIL' : 'PASS'}`);
if (missed.length) console.log(`  not read: ${missed.slice(0, 20).join('; ')}`);
for (const f of fail) console.log(`  FAIL ${f}`);
process.exit(fail.length ? 1 : 0);
