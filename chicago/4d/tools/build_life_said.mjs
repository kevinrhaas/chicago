#!/usr/bin/env node
// "Tell me your story", what each person says (T-3553; Kevin 2026-12-11, "Go for it!" to voicing
// the 1871 life stories). The app composes a person's own story in the browser
// (renderers/web/js/life-story.js) from their card's record; the voicer cannot run that in its
// sparse checkout, so this writes down which life segments each person's story uses, on a day
// before the fire and one after it (the hopes run to the fire), to data/narration/life/<scene>.json,
// which tools/narrate_jaunts.mjs reads to record those segments in each teller's first voice.
//
//   node tools/build_life_said.mjs           write it
//   node tools/build_life_said.mjs --check   fail when the written file is not what the tales,
//                                            households and composer give now
// Re-run after build_tales.py or town_people_1871.py.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { personModel } from '../renderers/web/js/person-card.js';
import { lifeStory } from '../renderers/web/js/life-story.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
export const LIFE_DAYS = { 1871: ['1871-07-15', '1871-10-12'] };

/** { personId: [segment id] } for one scene: the segments its composer picks for each person. */
export function lifeSaid(scene) {
  const lib = read(`data/tales/${scene}.json`);
  if (!lib.life_classes) return null;
  const out = {};
  for (const row of read(`data/sidecars/${scene}/people.json`).people ?? []) {
    if (!row.file) continue;
    let household;
    try { household = read(`data/residents_${scene}/${row.file}`); } catch { continue; }
    const person = (household.persons ?? []).find((p) => p.id === row.id) ?? null;
    const model = personModel({ row, person, household, sceneYear: Number(scene) || null });
    const ids = new Set();
    for (const date of LIFE_DAYS[scene] ?? [null]) for (const id of lifeStory(lib, model, { date })?.segments ?? []) ids.add(id);
    if (ids.size) out[row.id] = [...ids];
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  let bad = 0;
  for (const scene of Object.keys(LIFE_DAYS)) {
    const people = lifeSaid(scene);
    const file = path.join(ROOT, 'data/narration/life', `${scene}.json`);
    const rows = Object.entries(people ?? {}).map(([id, segs]) => `  ${JSON.stringify(id)}: ${JSON.stringify(segs)}`);
    const text = `{\n "$comment": "Written by tools/build_life_said.mjs: the life-story segments each person tells (life-story.js), for the voicer. Do not edit.",\n "scene": ${JSON.stringify(scene)},\n "people": {\n${rows.join(',\n')}\n }\n}\n`;
    const n = Object.keys(people ?? {}).length;
    if (check) {
      const now = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      if (now !== text) { bad++; console.error(`${path.relative(ROOT, file)} is stale: run node tools/build_life_said.mjs`); }
      else console.log(`life said ${scene}: ${n} people, current`);
    } else {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, text);
      console.log(`life said ${scene}: ${n} people -> ${path.relative(ROOT, file)}`);
    }
  }
  process.exit(bad ? 1 : 0);
}
