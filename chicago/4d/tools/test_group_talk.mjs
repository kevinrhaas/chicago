// SPDX-License-Identifier: GPL-3.0-or-later
// T-4322 (People H37, "make groups respond to one another"): renderers/web/js/group-talk.js, the
// turns, addressees, pauses, cut-ins, glances and nods of a talk, and human-days.js playing a
// knot's talk with it (main.js passes it as `groupTalk`). Deterministic, Node only, no browser:
//
//   A. invariants, conversations of 2..8 people × 24 seeds × 60 s at 30 frames a second: one
//      speaker per conversation; a pause or a cut-in between turns; a cut-in only by the one
//      spoken to; the speaker opens each turn looking at the addressee and the addressee turns
//      to the speaker first; no look at the same face longer than max_stare_s; listeners look at
//      the speaker more than speakers look at listeners; nods one at a time; no conversation of
//      more than four.
//   B. every talk the data names (data/humans/instances, each knot with all of its people, the
//      most that can gather) played for 60 s at once, as a scene does, beside the talk this
//      replaces (human-days.js stepTalks without `groupTalk`, reproduced here): turns that begin
//      together across the town, nods together, longest stare.
//   C. human-days.js with stand-in actors: a company of five and a pair at their knots, with
//      `groupTalk`, for 60 s.
//
// What it cannot show: how it looks. The acceptance's 60-second visual review of household,
// queue, work and play in different years stays open (it needs a browser and a person's eyes).
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { createGroupTalk, floorsOf, GROUP_TALK, seeded } = await import(path.join(root, 'renderers/web/js/group-talk.js'));
const DT = 1 / 30, SECONDS = 60;
let checks = 0;
const ok = (cond, msg) => { checks++; assert(cond, msg); };

// Plays `companies` ([{ key, ids }]) together for `seconds`, recording every event with its time.
function play(companies, seconds = SECONDS, dt = DT) {
  const talks = companies.map((c) => ({ ...c, talk: createGroupTalk(c.key), events: [] }));
  let t = 0;
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    t = (i + 1) * dt;
    for (const c of talks) {
      c.talk.update(dt, c.ids, (kind, who, a, b) => {
        const ev = { t, kind, who, a, b };
        if (kind === 'talk' && a) {
          const f = c.talk.floors.find((x) => x.speaker === who);
          ev.floor = c.talk.floors.indexOf(f); ev.addressee = f.addressee;
        }
        c.events.push(ev);
      });
    }
  }
  return talks;
}

// Measures one company's events.
function measure(c, seconds = SECONDS) {
  const floorOf = new Map();
  c.talk.floors.forEach((f, i) => f.ids.forEach((id) => floorOf.set(id, i)));
  const speaking = new Map(), gaze = new Map(), since = new Map();
  let maxStare = 0, maxFloorSpeakers = 0, turns = 0, cuts = 0, cutByAddressee = 0, opens = 0, opensAtAddressee = 0;
  let addresseeTurned = 0, answers = 0, answeredByAddressee = 0, multi = 0, nodGapMin = Infinity, nods = 0;
  const lastNod = new Map(), lastOff = new Map(), lastTurn = new Map();
  const share = { listen: 0, listenAt: 0, speak: 0, speakAt: 0 };
  const pending = [];
  let prevT = 0;
  const advance = (t) => {
    const d = t - prevT;
    if (d <= 0) return;
    for (const id of c.ids) {
      const g = gaze.get(id);
      if (g !== undefined && g !== null) { since.set(id, (since.get(id) ?? 0) + d); maxStare = Math.max(maxStare, since.get(id)); }
      const f = floorOf.get(id), sp = [...speaking.entries()].find(([w, on]) => on && floorOf.get(w) === f)?.[0];
      if (sp === undefined) continue;
      if (sp === id) { share.speak += d; if (g !== null && g !== undefined && floorOf.get(g) === f) share.speakAt += d; }
      else { share.listen += d; if (g === sp) share.listenAt += d; }
    }
    prevT = t;
  };
  for (const ev of c.events) {
    advance(ev.t);
    const f = floorOf.get(ev.who);
    if (ev.kind === 'talk') {
      speaking.set(ev.who, ev.a);
      if (!ev.a) { lastOff.set(f, { t: ev.t, who: ev.who }); continue; }
      turns++;
      const off = lastOff.get(f), prev = lastTurn.get(f);
      if (off && off.t === ev.t) { cuts++; if (prev?.addressee === ev.who) cutByAddressee++; }
      if (prev && c.talk.floors[f].ids.length >= 3) { answers++; if (prev.addressee === ev.who) answeredByAddressee++; }
      lastTurn.set(f, { who: ev.who, addressee: ev.addressee, t: ev.t });
      pending.push({ t: ev.t, speaker: ev.who, addressee: ev.addressee, opened: gaze.get(ev.who) === ev.addressee || null, turned: gaze.get(ev.addressee) === ev.who || null });
      const n = [...speaking.entries()].filter(([w, on]) => on && floorOf.get(w) === f).length;
      maxFloorSpeakers = Math.max(maxFloorSpeakers, n);
    } else if (ev.kind === 'look') {
      if (gaze.get(ev.who) !== ev.a) since.set(ev.who, 0);
      gaze.set(ev.who, ev.a);
      for (const p of pending) {
        // Already looking at them, or turning to them as the turn opens (or, a long look just
        // broken off, back to them after one glance away).
        if (p.opened === null && ev.who === p.speaker && ev.a === p.addressee && ev.t - p.t <= GROUP_TALK.speaker_away_s[1] + 2 * DT) p.opened = true;
        if (p.turned === null && ev.who === p.addressee && ev.a === p.speaker && ev.t - p.t <= GROUP_TALK.react_s[1] * 0.6 + GROUP_TALK.away_s[1] + 2 * DT) p.turned = true;
      }
    } else if (ev.kind === 'nod') {
      nods++;
      const l = lastNod.get(f);
      if (l !== undefined) nodGapMin = Math.min(nodGapMin, ev.t - l);
      lastNod.set(f, ev.t);
    }
  }
  advance(seconds);
  for (const p of pending) {
    opens++; if (p.opened) opensAtAddressee++;
    if (p.t + GROUP_TALK.react_s[1] < seconds) { multi++; if (p.turned) addresseeTurned++; }
  }
  return { turns, cuts, cutByAddressee, opens, opensAtAddressee, addresseeTurned, turnsTimed: multi, answers, answeredByAddressee,
    maxStare, maxFloorSpeakers, nods, nodGapMin, listenShare: share.listenAt / (share.listen || 1), speakShare: share.speakAt / (share.speak || 1) };
}

// ── A. invariants ─────────────────────────────────────────────────────────────────────
{
  const sum = { turns: 0, cuts: 0, cutByAddressee: 0, opens: 0, opensAtAddressee: 0, addresseeTurned: 0, turnsTimed: 0, answers: 0, answeredByAddressee: 0, nods: 0 };
  let maxStare = 0, nodGapMin = Infinity, listen = [], speak = [];
  for (let size = 2; size <= 8; size++) {
    const floors = floorsOf(Array.from({ length: size }, (_, i) => `p${i}`));
    ok(floors.every((f) => f.length >= 2 && f.length <= GROUP_TALK.floor_max), `a company of ${size} talks in conversations of two to four (${floors.map((f) => f.length)})`);
    ok(floors.flat().length === size, 'everyone in one conversation');
    for (let s = 0; s < 24; s++) {
      const ids = Array.from({ length: size }, (_, i) => `s${s}_m${i}`);
      const [c] = play([{ key: `talk:test_${size}_${s}`, ids }]);
      const m = measure(c);
      ok(m.maxFloorSpeakers === 1, `one speaker at a time in each conversation (${size}, seed ${s})`);
      ok(m.turns >= 6 * floors.length, `a minute holds several turns (${m.turns})`);
      for (const k of Object.keys(sum)) sum[k] += m[k];
      maxStare = Math.max(maxStare, m.maxStare); nodGapMin = Math.min(nodGapMin, m.nodGapMin);
      listen.push(m.listenShare); speak.push(m.speakShare);
      // Determinism: the same talk on every load.
      if (s === 0) { const [again] = play([{ key: `talk:test_${size}_${s}`, ids }]); ok(JSON.stringify(again.events) === JSON.stringify(c.events), 'the same talk on every load'); }
    }
  }
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  ok(sum.cuts > 0 && sum.cuts / sum.turns < 0.2, `some turns are cut short, most are not (${sum.cuts} of ${sum.turns})`);
  ok(sum.cutByAddressee === sum.cuts, `every cut-in is by the one spoken to (${sum.cutByAddressee} of ${sum.cuts})`);
  ok(sum.opensAtAddressee === sum.opens, `the speaker looks at the addressee as each turn opens (${sum.opensAtAddressee} of ${sum.opens})`);
  ok(sum.addresseeTurned === sum.turnsTimed, `the addressee turns to the speaker first (${sum.addresseeTurned} of ${sum.turnsTimed})`);
  ok(sum.answeredByAddressee / sum.answers > 0.6, `in threes and fours the one spoken to mostly answers (${sum.answeredByAddressee} of ${sum.answers})`);
  ok(maxStare <= GROUP_TALK.max_stare_s, `no look at one face longer than ${GROUP_TALK.max_stare_s} s (${maxStare.toFixed(2)})`);
  ok(nodGapMin >= GROUP_TALK.nod_sep_s - 1e-9, `nods in a conversation one at a time (closest ${nodGapMin.toFixed(2)} s)`);
  ok(sum.nods > 0, 'listeners nod');
  const L = mean(listen), S = mean(speak);
  ok(L > 0.6 && L < 0.9, `listeners look at the speaker most of the time, not all of it (${L.toFixed(2)})`);
  ok(S < L, `speakers look at listeners less than listeners at speakers (${S.toFixed(2)} < ${L.toFixed(2)})`);
  console.log(`A. ${sum.turns} turns, ${sum.cuts} cut-ins (all by the addressee), answers by the addressee ${(sum.answeredByAddressee / sum.answers * 100).toFixed(0)}%, `
    + `longest look ${maxStare.toFixed(2)} s, gaze at speaker ${(L * 100).toFixed(0)}% (speakers at listeners ${(S * 100).toFixed(0)}%), closest nods ${nodGapMin.toFixed(2)} s`);
}

// ── B. every talk in the data, at once, against the talk it replaces ────────────────────
// The talk this replaces (human-days.js stepTalks before T-4322), with the same events.
function legacy(companies, seconds = SECONDS, dt = DT) {
  const TALK = { speak_s: [2.6, 6.8], nod_p: 0.4 };
  return companies.map(({ key, ids }) => {
    const g = { rand: seeded(key), speaker: null, t: 0.5 }, events = [];
    for (let i = 0; i < Math.round(seconds / dt); i++) {
      const t = (i + 1) * dt;
      g.t -= dt;
      if (g.t > 0) continue;
      if (g.speaker) events.push({ t, kind: 'talk', who: g.speaker, a: false });
      const others = ids.filter((m) => m !== g.speaker);
      const next = others[Math.floor(g.rand() * others.length)];
      const span = TALK.speak_s[0] + (TALK.speak_s[1] - TALK.speak_s[0]) * g.rand();
      g.speaker = next; g.t = span;
      events.push({ t, kind: 'talk', who: next, a: true });
      const listeners = ids.filter((m) => m !== next);
      events.push({ t, kind: 'look', who: next, a: listeners[Math.floor(g.rand() * listeners.length)], b: span });
      for (const m of listeners) {
        events.push({ t, kind: 'look', who: m, a: next, b: span + 0.4 });
        if (g.rand() < TALK.nod_p) events.push({ t, kind: 'nod', who: m });
      }
    }
    return { key, ids, events };
  });
}
// The longest look at one face: a look holds `seconds` unless another replaces it.
function longestStare(events, seconds = SECONDS) {
  const st = new Map();
  let max = 0;
  for (const ev of [...events, ...[...new Set(events.map((e) => e.who))].map((who) => ({ t: seconds, kind: 'end', who }))]) {
    if (ev.kind !== 'look' && ev.kind !== 'end') continue;
    const s = st.get(ev.who);
    if (s && s.at !== null) {
      const held = Math.min(ev.t, s.until + (ev.kind === "look" && ev.a === s.at ? 2 * DT : 0));
      max = Math.max(max, held - s.start);
      if (ev.kind === 'look' && ev.a === s.at && ev.t <= s.until + 2 * DT) { s.until = ev.t + ev.b; continue; }
    }
    if (ev.kind === 'look') st.set(ev.who, ev.a === null ? { at: null } : { at: ev.a, start: ev.t, until: ev.t + ev.b });
  }
  return max;
}
function together(talks, kind, bin) {
  // The most companies with a turn starting (or a nod) in one `bin`-second window.
  const bins = new Map();
  for (const c of talks) {
    const seen = new Set();
    for (const ev of c.events) {
      if (ev.kind !== kind || (kind === 'talk' && !ev.a)) continue;
      const k = Math.floor(ev.t / bin);
      if (seen.has(k)) continue;
      seen.add(k); bins.set(k, (bins.get(k) ?? 0) + 1);
    }
  }
  return Math.max(0, ...bins.values());
}
function nodsAtOnce(talks) {
  // The most nods of one conversation on one frame (before, a company was one conversation).
  let max = 0;
  for (const c of talks) {
    const at = new Map(), floor = new Map();
    (c.talk?.floors ?? [{ ids: c.ids }]).forEach((f, i) => f.ids.forEach((id) => floor.set(id, i)));
    for (const ev of c.events) if (ev.kind === 'nod') { const k = `${floor.get(ev.who)}@${ev.t}`; at.set(k, (at.get(k) ?? 0) + 1); }
    max = Math.max(max, ...at.values(), 0);
  }
  return max;
}
{
  // What a talk is, by its words (the acceptance's household, work and play; and the post's
  // documented duties: councils, reports, issues of goods, the march's loading).
  const CATEGORY = [['play', /\bplay|game|child/i], ['duty', /council|report|overseeing|giving out|seeing the|looking over|retreat|orders/i],
    ['work', /\bwork|sew|provision|chore|wash|cook|labou?r/i], ['comrades', /soldier|comrade|talking with (others|the men)/i],
    ['household', /household|meal|eating|family|yard|lodge|arbor|evening|break/i]];
  const knots = new Map();
  const dir = path.join(root, 'data/humans/instances');
  for (const scene of fs.readdirSync(dir)) {
    const sd = path.join(dir, scene);
    if (!fs.statSync(sd).isDirectory()) continue;
    for (const file of fs.readdirSync(sd)) {
      if (!file.endsWith('.json')) continue;
      const text = fs.readFileSync(path.join(sd, file), 'utf8');
      if (!text.includes('"knot"')) continue;
      const rec = JSON.parse(text);
      const walk = (o) => {
        if (Array.isArray(o)) { o.forEach(walk); return; }
        if (!o || typeof o !== 'object') return;
        if (typeof o.knot === 'string' && (o.activity === 'talk' || o.kind === 'knot')) {
          const k = `${scene}:${o.knot}`;
          if (!knots.has(k)) knots.set(k, { scene, ids: new Set(), doing: new Map() });
          const e = knots.get(k);
          e.ids.add(String(rec.id));
          const d = o.doing ?? o.activity ?? 'talk';
          e.doing.set(d, (e.doing.get(d) ?? 0) + 1);
        }
        Object.values(o).forEach(walk);
      };
      walk(rec);
    }
  }
  const companies = [...knots].filter(([, v]) => v.ids.size >= 2).map(([key, v]) => {
    const doing = [...v.doing].sort((a, b) => b[1] - a[1])[0][0];
    return { key: `talk:${key}`, ids: [...v.ids].sort(), scene: v.scene, category: CATEGORY.find(([, re]) => re.test(doing))?.[0] ?? 'other' };
  });
  ok(companies.length >= 100, `the data's talks are found (${companies.length})`);
  const now = play(companies), was = legacy(companies);
  const byCat = {}, byScene = {};
  let floorsN = 0;
  for (const c of now) {
    const m = measure(c);
    floorsN += c.talk.floors.length;
    ok(m.maxFloorSpeakers === 1, `${c.key}: one speaker per conversation`);
    ok(m.cutByAddressee === m.cuts, `${c.key}: cut-ins by the addressee`);
    ok(m.maxStare <= GROUP_TALK.max_stare_s, `${c.key}: no long stare (${m.maxStare.toFixed(2)})`);
    const cat = companies.find((x) => x.key === c.key).category, scene = companies.find((x) => x.key === c.key).scene;
    byCat[cat] = (byCat[cat] ?? 0) + 1; byScene[scene] = (byScene[scene] ?? 0) + 1;
  }
  const stareWas = Math.max(...was.map((c) => longestStare(c.events)));
  const stareNow = Math.max(...now.map((c) => longestStare(c.events)));
  const startsWas = together(was, 'talk', 0.25), startsNow = together(now, 'talk', 0.25);
  const firstWas = together(was.map((c) => ({ events: c.events.filter((e) => e.kind === 'talk' && e.a).slice(0, 1) })), 'talk', 0.25);
  const firstNow = together(now.map((c) => ({ events: c.events.filter((e) => e.kind === 'talk' && e.a).slice(0, 1) })), 'talk', 0.25);
  const nodsWas = nodsAtOnce(was), nodsNow = nodsAtOnce(now);
  ok(stareNow <= GROUP_TALK.max_stare_s + 0.15, `no stare in any talk of the data (${stareNow.toFixed(2)} s; before ${stareWas.toFixed(1)} s)`);
  ok(firstNow <= Math.ceil(companies.length * 0.15), `the town's talks do not begin together (${firstNow} of ${companies.length} in one quarter second; before ${firstWas})`);
  ok(startsNow < startsWas, `fewer turns begin together across the town (${startsNow}; before ${startsWas})`);
  ok(nodsNow <= 1, `never two nods of one conversation on one frame (${nodsNow}; before ${nodsWas})`);
  console.log(`B. ${companies.length} talks in the data (${Object.entries(byScene).map(([k, v]) => `${k}: ${v}`).join(', ')}; `
    + `${Object.entries(byCat).map(([k, v]) => `${k} ${v}`).join(', ')}) as ${floorsN} conversations, 60 s at once. `
    + `Longest stare ${stareWas.toFixed(1)} → ${stareNow.toFixed(2)} s; first turns in one 0.25 s window ${firstWas} → ${firstNow}; `
    + `turns starting in one window ${startsWas} → ${startsNow}; nods of one conversation on one frame ${nodsWas} → ${nodsNow}`);
}

// ── C. human-days.js plays a knot's talk with group-talk.js ──────────────────────────────
{
  const { createHumanDays } = await import(path.join(root, 'renderers/web/js/human-days.js'));
  class V { constructor() { this.x = 0; this.y = 0; this.z = 0; } }
  const actors = [];
  let clock = 0;
  const actorOf = (id, e, n, knot) => {
    const a = {
      id: `hi_${id}`, personId: id, person: { name: id }, identity: { kind: 'person', person: { name: id } },
      instance: { id: `hi_${id}`, person_id: id, scene: '1812', placement: { local_e: e, local_n: n, heading_deg: 0 },
        behaviour: { state: 'standing', day: [{ spans: [{ from: 0, to: 24, indoors: false, at: { local_e: e, local_n: n, heading_deg: 0 }, activity: 'talk', knot }] }] } },
      e, n, heading: 0, state: 'standing', indoors: false, inRange: true, path: null, attends: [], nods: [], talks: [],
      place(pe, pn) { if (Number.isFinite(pe)) { a.e = pe; a.n = pn; } }, setState(s) { a.state = s; }, setIndoors(on) { a.indoors = !!on; }, turnTo(h) { a.heading = h; },
      root: { getWorldPosition(v) { v.x = a.e; v.y = 0; v.z = -a.n; return v; } },
      life: {
        attend(p, s) { a.attends.push({ t: clock, at: p ? actors.find((o) => o.e === p.x && o.n === -p.z)?.id ?? '?' : null, s }); },
        nod() { a.nods.push(clock); },
      },
      actions: { talking: false, setTalk(on) { if (a.actions.talking !== !!on) a.talks.push({ t: clock, on: !!on }); a.actions.talking = !!on; }, greet() {}, hold() {} },
      walkPath(pts) { const q = pts.at(-1); a.e = q.e; a.n = q.n; return true; },
    };
    return a;
  };
  const five = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((x, i) => actorOf(`yard_${x}`, 1150 + Math.cos(i * 0.78) * 1.5, 330 + Math.sin(i * 0.78) * 1.5, 'yard'));
  const pair = ['f', 'g'].map((x, i) => actorOf(`pair_${x}`, 1180 + i, 300, 'bank'));
  actors.push(...five, ...pair);
  const { createGroupTalk: groupTalk } = await import(path.join(root, 'renderers/web/js/group-talk.js'));
  const made = [];
  const days = createHumanDays({ humans: { actors, shown: true }, three: { Vector3: V }, hour: () => 10, date: () => '1812-07-15', visitor: () => null,
    groupTalk: (key) => { const g = groupTalk(key); made.push({ key, g }); return g; } });
  let fiveMax = 0, pairMax = 0, fiveTalked = 0, floorMax = 0, maxFloors = 0, maxYard = 0;
  for (let i = 0; i < 1800; i++) {
    clock = (i + 1) * 0.1;
    days.update(0.1);
    const f = five.filter((a) => a.actions.talking).length, p = pair.filter((a) => a.actions.talking).length;
    for (const { g } of made) for (const fl of g.floors) {
      const n = fl.ids.filter((id) => actors.find((a) => a.id === id)?.actions.talking).length;
      floorMax = Math.max(floorMax, n);
    }
    const yard = made.find((x) => x.key === 'talk:yard');
    if (yard) { maxFloors = Math.max(maxFloors, yard.g.floors.length); maxYard = Math.max(maxYard, yard.g.floors.flat().length, yard.g.floors.reduce((s, x) => s + x.ids.length, 0)); }
    fiveMax = Math.max(fiveMax, f); pairMax = Math.max(pairMax, p); if (f) fiveTalked++;
  }
  ok(fiveTalked > 600, `the yard's company talks (${fiveTalked} of 1800 ticks)`);
  ok(maxYard >= 5 && maxFloors >= 2, `a gathering of ${maxYard} talks as ${maxFloors} conversations`);
  ok(floorMax === 1 && fiveMax <= maxFloors, `never more than one speaker in a conversation (${floorMax}; ${fiveMax} at once in the yard)`);
  ok(pairMax === 1, `a pair, one at a time (${pairMax})`);
  const all = [...five, ...pair].filter((a) => a.attends.length);
  ok(all.length >= 7, `most of them were in a talk (${all.length} of ${five.length + pair.length})`);
  ok(all.every((a) => a.attends.some((x) => x.at === null)), 'everyone in a talk glances away now and then');
  ok(all.every((a) => a.attends.some((x) => x.at !== null && x.at !== '?')), 'and looks at the others');
  for (const group of [five, pair]) {
    const at = new Map();
    for (const a of group) for (const t of a.nods) at.set(t, (at.get(t) ?? 0) + 1);
    ok(Math.max(0, ...at.values()) <= (group === five ? 2 : 1), 'no company nods together');
  }
  const starts = [five, pair].map((g) => Math.min(...g.flatMap((a) => a.talks.filter((x) => x.on).map((x) => x.t))));
  ok(starts[0] !== starts[1], `the two talks begin at their own moments (${starts.map((s) => s.toFixed(1))})`);
  console.log(`C. human-days with group-talk, 180 s: a yard of eight gathering up to ${maxYard} as ${maxFloors} conversations (most speaking at once ${fiveMax}), a pair (${pairMax}); first turns at ${starts.map((s) => s.toFixed(1)).join(' and ')} s`);
}
// ── D. human-duties.js plays the 1812 garrison's knots with group-talk.js ───────────────
{
  const { createHumanDuties } = await import(path.join(root, 'renderers/web/js/human-duties.js'));
  const { createGroupTalk: groupTalk } = await import(path.join(root, 'renderers/web/js/group-talk.js'));
  const dir = path.join(root, 'data/humans/instances/1812');
  const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
  const records = index.instances.map((id) => JSON.parse(fs.readFileSync(path.join(dir, `${id}.json`), 'utf8')));
  let clock = 0;
  const actors = records.map((rec) => {
    const a = {
      id: rec.id, personId: rec.person_id ?? rec.id, instance: rec, inRange: false, state: rec.behaviour?.state ?? 'standing',
      e: rec.placement.local_e, n: rec.placement.local_n, heading: rec.placement.heading_deg, path: null, indoors: false, attends: [], nods: [], talks: [],
      place() {}, setState(st) { a.state = st; }, setIndoors(on) { a.indoors = !!on; },
      root: { getWorldPosition(v) { v.x = a.e; v.y = 0; v.z = -a.n; return v; } },
      life: { attend(p) { a.attends.push({ t: clock, at: p ? 1 : null }); }, nod() { a.nods.push(clock); } },
      actions: { held: null, talking: false, hold(h) { a.actions.held = h; }, setTalk(on) { if (a.actions.talking !== !!on) a.talks.push({ t: clock, on: !!on }); a.actions.talking = !!on; } },
    };
    return a;
  });
  const knots = new Map();
  for (const a of actors) { const d = a.instance.behaviour?.duty; if (d?.kind === 'knot') { if (!knots.has(d.id)) knots.set(d.id, []); knots.get(d.id).push(a); } }
  ok(knots.size >= 4, `the garrison's knots (${knots.size})`);
  const duties = createHumanDuties({ humans: { actors, shown: true }, three: { Vector3: class { constructor() { this.x = 0; this.y = 0; this.z = 0; } } }, hour: () => 10, groupTalk });
  let most = 0, over = 0;
  for (let i = 0; i < 1200; i++) {
    clock = (i + 1) * 0.1;
    duties.update(0.1);
    for (const men of knots.values()) {
      const n = men.filter((a) => a.actions.talking).length, here = men.filter((a) => !a.indoors).length;
      most = Math.max(most, n);
      if (n > Math.max(1, Math.ceil(here / GROUP_TALK.floor_max))) over++;
    }
  }
  const talked = [...knots.values()].filter((men) => men.some((a) => a.talks.length));
  ok(talked.length === knots.size, `every knot talks (${talked.length} of ${knots.size})`);
  ok(over === 0, `no more speakers in a knot than it has conversations (${over} ticks over)`);
  const firsts = talked.map((men) => Math.min(...men.flatMap((a) => a.talks.filter((x) => x.on).map((x) => x.t))));
  ok(new Set(firsts.map((t) => t.toFixed(1))).size === firsts.length, `each knot's first turn at its own moment (${firsts.map((t) => t.toFixed(1)).join(', ')} s)`);
  const men = [...knots.values()].flat().filter((a) => a.attends.length);
  ok(men.every((a) => a.attends.some((x) => x.at === null)), 'every man in a knot glances away now and then');
  for (const knot of knots.values()) {
    const at = new Map();
    for (const a of knot) for (const t of a.nods) at.set(t.toFixed(3), (at.get(t.toFixed(3)) ?? 0) + 1);
    ok(Math.max(0, ...at.values()) <= Math.max(1, Math.ceil(knot.length / GROUP_TALK.floor_max)), 'a knot nods one at a time in each conversation');
  }
  console.log(`D. human-duties with group-talk, 120 s: ${knots.size} garrison knots of ${[...knots.values()].map((k) => k.length).join(', ')}, most speaking at once in one ${most}; first turns at ${firsts.map((t) => t.toFixed(1)).join(', ')} s`);
}
console.log(`group talk: ${checks} checks passed`);
