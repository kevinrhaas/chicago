#!/usr/bin/env node
/**
 * No landmark of any year stands as a bare, featureless block.
 *
 * The owner, 2026-12-06, on the 1871 Metropolitan Hall seen from Couch Place: "this does not look
 * right it is a big block prevent those kinds of things from happening". The context cities'
 * landmarks (data/landmarks/<scene>.json, drawn by renderers/web/js/landmarks.js) were their plain
 * masses: 357 of 1871's and 30 of 1904's had walls of brick, stone or boards twenty metres long
 * with no window or door on them. Their openings are laid at load by
 * renderers/web/js/landmark-openings.js; this runs that same code over every scene's file and
 * holds every wall to it:
 *
 *   every upright face of a wall mass (brick, stone, clapboard, boards) at least
 *   BARE_FACE_MIN_SPAN_M wide and BARE_FACE_MIN_H_M tall, where another of its masses does not
 *   hide it, carries openings; no stretch along it wider than BARE_RUN_MAX_M is without one; a
 *   face taller than BARE_TALL_M has one in its upper half. A face the record names in
 *   `blank_faces` (a party wall, with its reason in the record) is let be, and is listed.
 *
 * And the openings are drawn near the eye at every tier: landmarks.js imports openingParts and
 * holds OPENING_REACH_M for full, balanced and light; a dressed landmark (landmark-dress.js) makes
 * its own. Metropolitan Hall is held to its photograph's bays (5 on Randolph, 8 on LaSalle, three
 * rows each).
 *
 *   node tools/test_landmark_bare_walls.mjs [--self-test]
 *
 * --self-test requires the check to fire on a bare box, on a box opened only at its foot, on a
 * face with a 20 m blank stretch, and on landmarks.js without its openings; and to pass a party
 * wall named in `blank_faces`. Exit 0 pass, 1 fail, 2 drift.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { openingParts, bareFaces, BARE_FACE_MIN_SPAN_M, BARE_FACE_MIN_H_M, BARE_RUN_MAX_M, BARE_TALL_M } from '../renderers/web/js/landmark-openings.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SELF_TEST = process.argv.includes('--self-test');
const LANDMARKS_JS = readFileSync(join(ROOT, 'renderers/web/js/landmarks.js'), 'utf8');

/** Every scene's landmarks: data/landmarks/<year>.json (research.json is the authored input). */
function scenes() {
  const dir = join(ROOT, 'data/landmarks');
  return readdirSync(dir).filter((f) => /^\d{4}\.json$/.test(f))
    .map((f) => ({ year: f.slice(0, 4), doc: JSON.parse(readFileSync(join(dir, f), 'utf8')) }));
}

function checkDocs(docs, landmarksSrc) {
  const fails = []; const blank = []; let faces = 0; let opened = 0;
  if (!/import \{ openingParts(, archOutline)? \} from '\.\/landmark-openings\.js';/.test(landmarksSrc)) fails.push('wired: landmarks.js does not import openingParts');
  if (!/const ops = openingParts\(L, \{ light: detail === 'light' \}\);/.test(landmarksSrc)) fails.push('wired: landmarks.js does not lay openingParts for each landmark');
  const reach = /const OPENING_REACH_M = \{ full: (\d+), balanced: (\d+), light: (\d+) \};/.exec(landmarksSrc);
  if (!reach) fails.push('wired: landmarks.js has no OPENING_REACH_M for full, balanced and light');
  else if ([1, 2, 3].some((k) => Number(reach[k]) < 150)) fails.push(`reach: openings drawn only within ${reach.slice(1).join('/')} m (full/balanced/light); under 150 m a visitor meets bare walls`);
  for (const { year, doc } of docs) {
    for (const L of doc.landmarks ?? []) {
      if (L.dress) continue;
      const ops = openingParts(L);
      if (ops.length) opened++;
      for (const [side, why] of Object.entries(L.blank_faces ?? {})) {
        if (!why || typeof why !== 'string' || why.length < 12) fails.push(`${year} ${L.id}: blank face ${side} gives no reason`);
        else blank.push(`${year} ${L.id} ${side}: ${why}`);
      }
      const bad = bareFaces(L, [...L.parts, ...ops]);
      faces += bad.length;
      for (const b of bad) fails.push(`${year} ${L.id} (${L.name}): its ${b.side} wall, ${b.span.toFixed(1)} m x ${b.h.toFixed(1)} m, ${b.why}`);
    }
  }
  return { fails, blank, opened };
}

/** Metropolitan Hall: the photograph's bays, rows and doors (Hesler 1858). */
function checkMetropolitan(docs) {
  const fails = [];
  const L = docs.find((d) => d.year === '1871')?.doc.landmarks.find((l) => l.id === 'metropolitan_hall_1871');
  if (!L) return ['metropolitan_hall_1871 is not in data/landmarks/1871.json'];
  if (!L.facade) return ['metropolitan_hall_1871 has no facade read from its photograph'];
  const ops = openingParts(L);
  const glass = ops.filter((q) => q[7] === 'glass_dark');
  // the Randolph front (-z) and the LaSalle side (+x): each bay's three rows
  const wall = L.parts[0]; const zFront = wall[2] - wall[6] / 2; const xSide = wall[1] + wall[4] / 2;
  const onFront = glass.filter((q) => Math.abs(q[2] - zFront) < 0.3);
  const onSide = glass.filter((q) => Math.abs(q[1] - xSide) < 0.3);
  const bays = (qs, k) => new Set(qs.map((q) => q[k].toFixed(1))).size;
  if (bays(onFront, 1) < 5) fails.push(`metropolitan_hall_1871: Randolph front shows ${bays(onFront, 1)} bays, the photograph 5`);
  if (bays(onSide, 2) < 8) fails.push(`metropolitan_hall_1871: LaSalle side shows ${bays(onSide, 2)} bays, the photograph 8 or more`);
  const doors = ops.filter((q) => q[7] === 'door_wood');
  if (doors.length < 2) fails.push(`metropolitan_hall_1871: ${doors.length} doors, the shop storey has more`);
  if (!glass.some((q) => q[3] > 10)) fails.push('metropolitan_hall_1871: no hall windows in the upper storey');
  return fails;
}

function run(docs, src) {
  const r = checkDocs(docs, src);
  return { ...r, fails: [...r.fails, ...checkMetropolitan(docs)] };
}

if (SELF_TEST) {
  const box = (id, parts, extra = {}) => ({ id, name: id, kind: 'massing', wall_class: 'block', parts, ...extra });
  const scene = (landmarks) => [{ year: '9999', doc: { landmarks } }];
  const real = scenes();
  const cases = [
    // a bare box of brick drawn with no openings at all (the openings switched off by `dress`-less record and no class openings)
    ['a bare box with its openings stripped', () => {
      const L = box('bare', [['box', 0, 0, 0, 20, 15, 30, 'brick']]);
      return bareFaces(L, L.parts).length > 0;
    }],
    ['a 15 m box opened only at its foot', () => {
      const L = box('foot', [['box', 0, 0, 0, 20, 15, 30, 'brick']]);
      const ops = openingParts(L).filter((q) => q[3] < 4);
      return bareFaces(L, [...L.parts, ...ops]).length > 0;
    }],
    ['a face with a 20 m blank stretch', () => {
      const L = box('gap', [['box', 0, 0, 0, 20, 8, 40, 'brick']]);
      const ops = openingParts(L).filter((q) => !(Math.abs(q[1] - 10) < 0.5 && q[2] > -10 && q[2] < 12));
      return bareFaces(L, [...L.parts, ...ops]).some((b) => b.side === '+x');
    }],
    ['landmarks.js without its openings', () => run(real, LANDMARKS_JS.replace(/import \{ openingParts[^}]*\} from '\.\/landmark-openings\.js';/, '')).fails.length > 0],
    ['openings held to 50 m', () => run(real, LANDMARKS_JS.replace(/const OPENING_REACH_M = \{ full: \d+, balanced: \d+, light: \d+ \};/, 'const OPENING_REACH_M = { full: 50, balanced: 50, light: 50 };')).fails.length > 0],
    ['Metropolitan Hall drawn as its old plain block', () => {
      const docs = JSON.parse(JSON.stringify(real));
      const L = docs.find((d) => d.year === '1871').doc.landmarks.find((l) => l.id === 'metropolitan_hall_1871');
      delete L.facade;
      return run(docs, LANDMARKS_JS).fails.length > 0;
    }],
    ['a blank face with no reason', () => checkDocs(scene([box('party', [['box', 0, 0, 0, 20, 15, 30, 'brick']], { blank_faces: { '-x': '' } })]), LANDMARKS_JS).fails.length > 0],
  ];
  const passes = [
    ['a party wall named with its reason', () => {
      const L = box('party', [['box', 0, 0, 0, 20, 15, 30, 'brick']], { blank_faces: { '-x': 'a party wall against its neighbour, as the record says' } });
      const ops = openingParts(L).filter((q) => !(Math.abs(q[1] + 10) < 0.5));
      return bareFaces(L, [...L.parts, ...ops]).length === 0;
    }],
    ['a plain box opened by its class', () => {
      const L = box('open', [['box', 0, 0, 0, 20, 15, 30, 'brick']]);
      return bareFaces(L).length === 0;
    }],
  ];
  let bad = 0;
  for (const [what, fires] of cases) {
    const ok = fires();
    console.log(`   self-test | ${ok ? 'fires' : 'FAIL (did not fire)'}: ${what}`);
    if (!ok) bad++;
  }
  for (const [what, passes_] of passes) {
    const ok = passes_();
    console.log(`   self-test | ${ok ? 'passes' : 'FAIL (fired)'}: ${what}`);
    if (!ok) bad++;
  }
  if (bad) { console.log(`landmark bare walls self-test: FAIL (${bad})`); process.exit(1); }
  console.log('landmark bare walls self-test: PASS');
  process.exit(0);
}

const docs = scenes();
const { fails, blank, opened } = run(docs, LANDMARKS_JS);
const count = docs.reduce((n, d) => n + (d.doc.landmarks?.length ?? 0), 0);
for (const b of blank) console.log(`blank by record: ${b}`);
if (fails.length) {
  for (const f of fails.slice(0, 60)) console.log(`FAIL ${f}`);
  if (fails.length > 60) console.log(`... and ${fails.length - 60} more`);
  console.log(`landmark bare walls: FAIL (${fails.length} over ${count} landmarks in ${docs.map((d) => d.year).join(', ')})`);
  process.exit(1);
}
console.log(`landmark bare walls: PASS — ${count} landmarks in ${docs.map((d) => d.year).join(', ')}, ${opened} opened at load; every wall face ${BARE_FACE_MIN_SPAN_M} m x ${BARE_FACE_MIN_H_M} m or more has openings, none blank for more than ${BARE_RUN_MAX_M} m, faces over ${BARE_TALL_M} m opened in their upper half`);
