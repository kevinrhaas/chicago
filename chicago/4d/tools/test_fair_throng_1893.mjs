#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4415 (the owner, 2026-12-18: "Almost nobody is there ... The fair drew more than 100,000 visits
// a day"): the 1893 fair's own crowd. Checks, on the published context's paving and furnishings:
//   1. fair-attendance-1893.js: every open day's paid admissions sum to the season's printed
//      total, each month to its gate receipts, the named days as printed, closed days shut;
//   2. fair-throng-1893.js: the crowd follows the day (more on 4 July and 9 October than on
//      8 July, none on a closed day) and the hour (none at dawn), stands and walks only on the
//      fair's paving and inside its fence, clear of its furnishings and of anything drawn over
//      it, keeps within every detail's listing limit, keeps its people as the visitor moves (one
//      listed near is listed again at the same place), and is the same crowd every time;
//   3. the Columbian Guard is out on every open day, in its wear; visitors in 1893 dress
//      (human-wear.js wornDress deals a woman of the fair her 1893 skirt and small hat, and a guard
//      the guard's blue).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const A = await import('../renderers/web/js/fair-attendance-1893.js');
const T = await import('../renderers/web/js/fair-throng-1893.js');
const { wornDress } = await import('../renderers/web/js/human-wear.js');
let checks = 0;
const ok = (cond, msg) => { assert(cond, msg); checks++; };

// 1. The day's numbers.
const days = A.season().sort((x, y) => x.day.localeCompare(y.day));
const open = days.filter((d) => !A.CLOSED[d.day]);
ok(days[0].day === '1893-05-01' && days.at(-1).day === '1893-10-30', `the season runs 1 May to 30 October: ${days[0].day}..${days.at(-1).day}`);
const total = open.reduce((s, d) => s + d.paid, 0);
ok(Math.abs(total - A.SEASON_PAID) / A.SEASON_PAID < 0.001, `open days sum to the season's paid admissions: ${total} vs ${A.SEASON_PAID}`);
for (const [day, [paid]] of Object.entries(A.NAMED)) ok(A.paidOn(day)?.paid === paid && !A.paidOn(day).estimate, `${day} as printed: ${A.paidOn(day)?.paid} vs ${paid}`);
for (const day of Object.keys(A.CLOSED)) ok(!(A.paidOn(day)?.paid > 0) && A.crowdAt(day, 12).closed, `${day} closed`);
for (const [month, receipts] of Object.entries(A.GATE_RECEIPTS)) {
  const sum = open.filter((d) => d.day.slice(5, 7) === month).reduce((s, d) => s + d.paid, 0);
  const want = receipts / 0.5 * A.RECEIPT_SCALE;
  ok(Math.abs(sum - want) / want < 0.01, `month ${month} follows its gate receipts: ${Math.round(sum)} vs ${Math.round(want)}`);
}
ok(A.presenceAt(5) === 0 && A.presenceAt(14) > A.presenceAt(9) && A.presenceAt(23.5) === 0, 'nobody at dawn or after closing; most in the early afternoon');

// 2. The crowd.
const doc = JSON.parse(await readFile(new URL('../data/context/1893.json', import.meta.url), 'utf8'));
const paving = T.pavingOf(doc.fair_walks), solids = T.solidsOf(doc.fair_furnishings);
const STANDS = { basin: { e: 4800, n: -11902 }, midway: { e: 3363, n: -11110 }, island: { e: 4522, n: -11409 } };
const LIMITS = { full: 1560, balanced: 1010, light: 560 };
const on = (e, n) => T.insideFair(e, n) && paving.at(e, n) > 0 && !solids.blocks(e, n);
const awning = (e, n) => Math.hypot(e - 3375, n + 11100) < 6;  // a stand-in deck over the Midway walk
const throngOf = (day, h = 11) => T.createFairThrong({ doc, day, hour: () => h, standable: (e, n) => !awning(e, n) });
const near = (rows, r) => rows.filter((o) => o.d <= r).length;
const counts = {};
let mids = 0, offMid = 0;
for (const day of ['1893-07-08', '1893-07-04', '1893-10-09']) {
  const s = throngOf(day);
  counts[day] = {};
  for (const [name, v] of Object.entries(STANDS)) {
    for (const [tier, limit] of Object.entries(LIMITS)) {
      const rows = s.outdoors(v, 600, limit);
      ok(rows.length <= limit, `${day} ${name} ${tier}: ${rows.length} within the limit ${limit}`);
      ok(rows.length > limit * 0.4, `${day} ${name} ${tier}: a crowd (${rows.length} of ${limit})`);
      if (tier === 'full') counts[day][name] = near(rows, 60);
      for (const o of rows) {
        const pts = o.path ? [o.path[0], o.path[1]] : [[o.at.e, o.at.n]];
        if (o.path) {
          // Along the walk (checked a step apart, so a crack narrower than a step between two
          // walks' triangles may fall between: at most one in a hundred such points).
          for (let k = 1; k < 8; k++) { mids++; const e = o.path[0][0] + (o.path[1][0] - o.path[0][0]) * k / 8, n = o.path[0][1] + (o.path[1][1] - o.path[0][1]) * k / 8;
            if (!on(e, n)) offMid++; }
        }
        for (const [e, n] of pts) {
          ok(on(e, n), `${o.person} on the paving, inside the fence, clear of furnishings at ${e.toFixed(1)},${n.toFixed(1)}`);
          ok(Math.hypot(e - 3375, n + 11100) > 6 - 0.8, `${o.person} never on something drawn over the paving (asked a metre apart)`);
        }
        ok(o.d <= 600 + 1e-6 && Number.isFinite(o.minute), `${o.person} listed in range with the hour`);
      }
    }
  }
}
ok(offMid / mids < 0.01, `walks keep to the paving along their length: ${offMid} of ${mids} points off`);
for (const name of Object.keys(STANDS)) {
  ok(counts['1893-07-04'][name] > counts['1893-07-08'][name] && counts['1893-10-09'][name] > counts['1893-07-04'][name],
    `${name}: 9 Oct > 4 Jul > 8 Jul within 60 m (${counts['1893-10-09'][name]}, ${counts['1893-07-04'][name]}, ${counts['1893-07-08'][name]})`);
}
ok(counts['1893-07-08'].midway > 40 && counts['1893-07-08'].basin > 40, `8 July: people about the Basin and the Midway (${counts['1893-07-08'].basin}, ${counts['1893-07-08'].midway})`);
ok(throngOf('1893-07-23').outdoors(STANDS.basin, 600, 1560).filter((o) => o.role === 'visitor').length === 0, 'no visitors on a closed Sunday');
ok(throngOf('1893-07-08', 5).outdoors(STANDS.basin, 600, 1560).filter((o) => o.role === 'visitor').length === 0, 'no visitors at five in the morning');

// The same crowd every time, and a person near stays put as the visitor walks on.
const a = throngOf('1893-07-08'), b = throngOf('1893-07-08');
const ra = a.outdoors(STANDS.basin, 600, 1560), rb = b.outdoors(STANDS.basin, 600, 1560);
ok(JSON.stringify(ra.slice(0, 200)) === JSON.stringify(rb.slice(0, 200)), 'the same crowd for the same day and hour');
const step = a.outdoors({ e: STANDS.basin.e + 8, n: STANDS.basin.n + 3 }, 600, 1560);
const byId = new Map(step.map((o) => [o.person, o]));
const kept = ra.filter((o) => o.d < 15);
ok(kept.length > 5 && kept.every((o) => byId.has(o.person) && JSON.stringify(byId.get(o.person).path ?? byId.get(o.person).at) === JSON.stringify(o.path ?? o.at)),
  `everyone within 15 m is still listed, at the same place, 9 m on (${kept.length})`);

// 3. The Guard and the dress.
const guards = ra.filter((o) => o.role === 'guard');
ok(guards.length > 0 && guards.every((o) => o.wear === 'guard_1893'), `Columbian Guards about the Basin in their wear (${guards.length})`);
ok(guards.some((o) => o.path) && guards.some((o) => !o.path), 'guards on rounds and at posts');
const as = (scene, personId, extra = {}) => ({ personId, instance: { scene, appearance: { asset_id: 'glessner_frances_m_1904', ...extra } } });
const lady = { colours: {}, hide: [], worn: 'Black jacket and skirt, plumed hat.' };
const w93 = wornDress(lady, as('1893', 'fair1893-crowd-1.2.3'));
ok(w93?.hat && w93.hide.includes('lady_hat_plumes') && /skirt/.test(w93.worn), `a woman of the 1893 fair in 1893 dress: ${w93?.worn}`);
const w04 = wornDress(lady, as('1904', 'x'));
ok(!(w04?.hide ?? []).includes('lady_hat_plumes'), 'a woman of 1904 keeps her own dress');
const g = wornDress({ wear: 'guard_1893' }, { personId: 'fair1893-guard-1', instance: { scene: '1893', appearance: { asset_id: 'glessner_john_j_1904', wear: 'guard_1893' } } });
ok(g?.hat?.kind === 'cap' && g.hide.includes('headwear_derby') && g.colours.garment_outer__frock_coat_black[2] > g.colours.garment_outer__frock_coat_black[0] * 1.5, `the guard's cap and blue tunic: ${JSON.stringify(g?.hat)}`);
console.log(`fair throng 1893: ${open.length} open days summing to ${total.toLocaleString('en-US')}; within 60 m of the Basin, Midway, Island on 8 Jul ${Object.values(counts['1893-07-08']).join('/')}, 9 Oct ${Object.values(counts['1893-10-09']).join('/')}: ${checks} checks PASS`);
