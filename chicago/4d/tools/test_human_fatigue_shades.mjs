// SPDX-License-Identifier: GPL-3.0-or-later
// T-3553 — the owner, 2026-12-04: the 1812 garrison's men at their chores were "all white"; "vary
// their shades, even variations like grey and beige, like some might be dirtier than others and
// they got them at different times". human-wear.js fatigueShades gives each man in the fatigue
// linen his own shade of shirt, waistcoat and trousers. It must:
//   1. give no two men of the fatigue party the same shirt, the same trousers or the same pair;
//   2. reach whites, greys and beiges/soiled browns among them, and draw each garment apart;
//   3. keep the waistcoat light (the card calls it white) and the same man the same every time;
//   4. leave every other dress as it was, and be wired into wornDress.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { fatigueShades, wornDress, FATIGUE_SHADES } from '../renderers/web/js/human-wear.js';
const read = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url)));
const persons = read('assets/humans/web/hm08_variation_persons.json').persons;
const garrison = read('data/humans/variation/dress_1812_garrison.json').persons;
const fatigue = Object.keys(garrison).filter((id) => garrison[id].asset === 'settler_1812');
assert(fatigue.length >= 10, `the fatigue party: ${fatigue.length}`);
let checks = 0;
const ok = (c, m) => { assert(c, m); checks++; };
const S = 'garment_upper__shirt_tow_linen_1810', T = 'garment_lower__trousers_linen_1810', W = 'garment_outer__waistcoat_brown_1810';
const lum = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
const kind = (c) => (c[0] - c[2] > 0.12 ? 'beige' : lum(c) > 0.62 ? 'white' : 'grey');
const seen = { s: new Set(), t: new Set(), p: new Set() }, kinds = new Set();
for (const id of fatigue) {
  const actor = { personId: id, instance: { scene: '1812', appearance: { asset_id: 'settler_1812' } } };
  const d = wornDress(persons[id].dress, actor), c = d.colours;
  ok(JSON.stringify(wornDress(persons[id].dress, actor).colours) === JSON.stringify(c), `${id}: the same shades every time`);
  ok(lum(c[W]) > 0.38, `${id}: a light waistcoat (${c[W]})`);
  ok(c.accessory__neckerchief_blue_1810 && c.footwear__shoes_dark_1810, `${id}: his stock and shoes kept`);
  seen.s.add(c[S].join()); seen.t.add(c[T].join()); seen.p.add(c[S].join() + '|' + c[T].join());
  kinds.add(kind(c[S])); kinds.add(kind(c[T]));
}
ok(seen.s.size === fatigue.length && seen.t.size === fatigue.length && seen.p.size === fatigue.length, 'no two men in the same shirt, trousers or pair');
ok(['white', 'grey', 'beige'].every((k) => kinds.has(k)), `whites, greys and beiges: ${[...kinds].join(', ')}`);
for (const slot of Object.keys(FATIGUE_SHADES)) ok(FATIGUE_SHADES[slot].length >= 4, `${slot}: at least four shades`);
// 4. Nothing else changes: a private's coat, a townsman, an undressed record.
for (const id of ['adams_george', 'heald_nathan', 'kinzie_john_elder']) ok(fatigueShades(persons[id]?.dress, id) === persons[id]?.dress, `${id}: as he was`);
ok(fatigueShades(null, 'x') === null, 'no dress, nothing');
ok(/return fatigueShades\(tailorDress\(mergeDress\(worn, recorded\)|tailorDress\(mergeDress\(worn, recorded\)[^;]*;[\s\S]{0,200}return fatigueShades\(dress, key\);/.test(fs.readFileSync(new URL('../renderers/web/js/human-wear.js', import.meta.url), 'utf8')), 'wornDress shades the fatigue linen');
console.log(`fatigue shades: ${fatigue.length} men, ${seen.s.size} shirts, ${seen.t.size} trousers, ${[...kinds].sort().join('/')}: ${checks} checks PASS`);
