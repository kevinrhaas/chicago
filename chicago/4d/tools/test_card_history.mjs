#!/usr/bin/env node
/**
 * test_card_history.mjs — a building's Overview opens on its history, never on the work log.
 *
 *   node tools/test_card_history.mjs
 *
 * The owner, 2026-12-01, of the 1871 ball grounds' Overview, which opened "Built other work
 * (2026-11-30), on Kevin's ruling that the ball ground read as a real ballpark: fence,
 * stands, seats, scoreboard, painted boards and flags.": "dont put technical dates and my
 * name and talk about rulings ... for buldings you know of you should have at least some
 * history, this one is a good one about how they only played one season".
 *
 * A structure phase now keeps three texts apart (data/structures.schema.json):
 *   `change_note`  what the phase is, in words a visitor reads (the card may open on it);
 *   `history`      a short history written for the card's opening, read before the note;
 *   `build_note`   the builders' log — when, under which ticket, at whose ask — which
 *                  tools/compile_scene.py never copies into a sidecar, so nothing shows it.
 *
 * This refuses, with fallback-summary.js `visitorTextProblems` and `buildTalkProblems` (the
 * card's own lint, so the gate and the card cannot disagree):
 *   - a work date, the owner's name, a ruling, "other work"/"this work" (the reader overlay's
 *     word for a ticket), a ticket, an id or a path in any phase's `change_note` or `history`
 *     in data/structures/, and in any compiled sidecar's (the generators write sidecars too);
 *   - a `history` over three sentences or sixty words (the Overview's front-page limits);
 *   - a `build_note` in a compiled sidecar (it is the log; it is never shipped);
 *   - any of that build talk in a building summary record's visitor strings (data/summaries/);
 *   - any of it in the lead the card opens on (popup.js `cardOpening`), over every sidecar;
 *   - a phase with a `history` whose card does not open on it, unless a summary record
 *     speaks for the building first;
 *   - the 1871 ball grounds opening on anything but its summary record's history.
 * Its self-test plants the owner's screenshot text, raw and as the reader overlay shows it,
 * and a clean history, and holds each to its verdict.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';

const APP = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const JS = path.join(APP, 'renderers/web/js');
const { cardOpening } = await import(path.join(JS, 'popup.js'));
const { displayName } = await import(path.join(JS, 'display-name.js'));
const { visitorTextProblems, buildTalkProblems, sentenceCount: sentences } = await import(path.join(JS, 'fallback-summary.js'));

const fails = [];
const fail = (m) => fails.push(m);
const words = (t) => String(t).split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
const problems = (t) => [...visitorTextProblems(t), ...buildTalkProblems(t)];

// --- self-test: the owner's screenshot is refused, raw and as the overlay prints it ---
const planted = {
  raw: "Built T-3888 (2026-11-30), on Kevin's ruling that the ball ground read as a real ballpark: fence, stands, seats, scoreboard, painted boards and flags.",
  overlay: "Built other work (2026-11-30), on Kevin's ruling that the ball ground read as a real ballpark: fence, stands, seats, scoreboard, painted boards and flags.",
  owner: "Refined by later work at the owner's request, which moved the porch.",
};
for (const [name, text] of Object.entries(planted)) {
  if (!problems(text).length) fail(`self-test: the planted ${name} work-log text was not refused: "${text}"`);
  const card = cardOpening({ id: 'planted_ballpark', placement: {}, change_note: text }, { title: 'Planted ball grounds' });
  if (problems(card.lead).length || card.lead.includes('Kevin')) fail(`self-test: a card opened on the planted ${name} text: "${card.lead}"`);
}
const good = "Chicago's White Stockings played just one season here, 1871, before the Great Fire burned the grounds. The ruling family of the club, the stands and the scoreboard all went in one night.";
if (problems(good).length) fail(`self-test: a clean history was refused: ${problems(good).join('; ')}`);
const card = cardOpening({ id: 'planted_ballpark', placement: {}, history: good, change_note: planted.overlay }, { title: 'Planted ball grounds' });
if (card.lead !== good) fail(`self-test: a card with a history did not open on it: "${card.lead}"`);

// --- the authored records ---
const withHistory = new Map(); // id -> Set(phase ids) that carry a history
let phasesSeen = 0; let histories = 0;
for (const f of readdirSync(path.join(APP, 'data/structures')).sort()) {
  if (!f.endsWith('.json')) continue;
  const rec = JSON.parse(readFileSync(path.join(APP, 'data/structures', f), 'utf8'));
  for (const ph of rec.phases ?? []) {
    phasesSeen += 1;
    for (const k of ['change_note', 'history']) {
      if (typeof ph[k] !== 'string' || !ph[k].trim()) continue;
      const p = problems(ph[k]);
      if (p.length) fail(`data/structures/${f} phase ${ph.id} ${k}: ${p.join('; ')} — move the log to build_note and write what a visitor reads`);
    }
    if (typeof ph.history === 'string' && ph.history.trim()) {
      histories += 1;
      if (words(ph.history) > 60 || sentences(ph.history) > 3) fail(`data/structures/${f} phase ${ph.id} history is over three sentences or sixty words`);
      if (!withHistory.has(rec.id)) withHistory.set(rec.id, new Set());
      withHistory.get(rec.id).add(ph.id);
    }
  }
}

const summaries = new Set();
const OFF = new Set(['id', 'scene', 'grade', 'sources', 'about', 'feature', 'attribute', 'liberty', 'person', 'era', 'date', 'camera']);
for (const f of readdirSync(path.join(APP, 'data/summaries')).filter((x) => x.endsWith('.json'))) {
  const d = JSON.parse(readFileSync(path.join(APP, 'data/summaries', f), 'utf8'));
  summaries.add(`${d.scene}/${d.id}`);
  const walk = (v, at) => {
    if (typeof v === 'string') { const p = buildTalkProblems(v); if (p.length) fail(`data/summaries/${f} ${at}: ${p.join('; ')}`); return; }
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${at}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!OFF.has(k)) walk(x, at ? `${at}.${k}` : k);
  };
  walk(d, '');
}

// --- the compiled sidecars and the card each one opens ---
let cards = 0; let onHistory = 0;
for (const scene of readdirSync(path.join(APP, 'data/scenes')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5))) {
  const dir = path.join(APP, 'data/sidecars', scene);
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir).sort()) {
    if (!f.endsWith('.json')) continue;
    const s = JSON.parse(readFileSync(path.join(dir, f), 'utf8'));
    if (!s || typeof s !== 'object' || !s.placement || !s.id) continue;
    cards += 1;
    if ('build_note' in s) fail(`data/sidecars/${scene}/${f}: carries the build_note, which is never compiled`);
    for (const k of ['change_note', 'history']) {
      if (typeof s[k] !== 'string' || !s[k].trim()) continue;
      const p = problems(s[k]);
      if (p.length) fail(`data/sidecars/${scene}/${f} ${k}: ${p.join('; ')}`);
    }
    const o = cardOpening(s, displayName(s, s.id));
    const p = buildTalkProblems(o.lead);
    if (p.length) fail(`${scene} ${s.id}: the card opens on the work log: ${p.join('; ')} — "${o.lead}"`);
    const written = withHistory.get(s.id);
    if (written && written.has(s.phase) && !summaries.has(`${scene}/${s.id}`)) {
      if (o.lead !== s.history) fail(`${scene} ${s.id}: has a history but its card opens on "${o.lead}"`);
      else onHistory += 1;
    }
  }
}

// The owner's own case: the 1871 ball grounds speak through their summary record.
const ball = path.join(APP, 'data/summaries/white_stockings_ball_grounds_1871.json');
if (!existsSync(ball)) fail('the 1871 ball grounds have no summary record (data/summaries/white_stockings_ball_grounds_1871.json)');
else {
  const d = JSON.parse(readFileSync(ball, 'utf8'));
  if (!/one season/i.test(d.summary ?? '') || !/Fire/.test(d.summary ?? '')) fail('the 1871 ball grounds summary no longer tells its one season and the Fire');
}

if (fails.length) {
  for (const m of fails.slice(0, 60)) console.log(`FAIL ${m}`);
  if (fails.length > 60) console.log(`… and ${fails.length - 60} more`);
  process.exit(1);
}
console.log(`card history: ${phasesSeen} phases and ${cards} cards read, no work log shown; ${histories} histories written, ${onHistory} cards open on theirs`);
