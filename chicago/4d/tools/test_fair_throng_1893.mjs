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
const { VISITOR_SHARE } = await import('../renderers/web/js/fair-parties.js');
assert.equal(VISITOR_SHARE,.5);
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

// 1b. The same table in Safari. Its engine reads no date in a day past the month's end
// ("1893-06-31"), where Chrome and node roll it into the next month, and toISOString() on no date
// throws: 1893 stalled on every iPhone until the table asked first (the owner, 2026-12-25). A
// Date that reads such strings as Safari does stands in for it, and the module is loaded afresh.
{
  const Real = globalThis.Date;
  const overflows = (s) => {
    const m = typeof s === 'string' && /^(\d{4})-(\d\d)-(\d\d)(?:T|$)/.exec(s);
    return !!m && Number(m[3]) > new Real(Real.UTC(Number(m[1]), Number(m[2]), 0)).getUTCDate();
  };
  class SafariDate extends Real {
    constructor(...args) { if (args.length === 1 && overflows(args[0])) super(NaN); else super(...args); }
    static parse(s) { return overflows(s) ? NaN : Real.parse(s); }
  }
  ok(Number.isNaN(new SafariDate('1893-06-31T12:00:00Z').getTime()) && new SafariDate('1893-06-30T12:00:00Z').getUTCDate() === 30,
    'the stand-in reads 31 June as no date and 30 June as itself');
  globalThis.Date = SafariDate;
  let S = null, thrown = null;
  try { S = await import('../renderers/web/js/fair-attendance-1893.js?safari-dates'); } catch (err) { thrown = err; } finally { globalThis.Date = Real; }
  ok(!thrown, `the attendance table loads where a day past the month's end is no date: ${thrown}`);
  const there = S.season().sort((x, y) => x.day.localeCompare(y.day));
  ok(there.length === days.length && there.every((d, i) => d.day === days[i].day && d.paid === days[i].paid),
    `the same ${days.length} days and admissions either way: ${there.length}`);
}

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
      ok(rows.length > limit * VISITOR_SHARE * 0.4, `${day} ${name} ${tier}: a crowd (${rows.length} of ${limit})`);
      if (tier === 'full') counts[day][name] = near(rows, 60);
      for (const o of rows) {
        const pts = o.path ?? [[o.at.e, o.at.n]];
        if (o.path) {
          // Along the walk (checked a step apart, so a crack narrower than a step between two
          // walks' triangles may fall between: at most one in a hundred such points).
          for (let i = 1; i < pts.length; i++) {
            const [x,y] = pts[i-1], [u,v] = pts[i];
            const steps = Math.max(2,Math.ceil(Math.hypot(u-x,v-y)/.6));
            for (let k=1; k<steps; k++) {
              mids++;
              if (!on(x+(u-x)*k/steps, y+(v-y)*k/steps)) offMid++;
            }
          }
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
// Compare the July display with the original renderer at noon.
const july = throngOf('1893-07-01',12);
const foot = Object.values(STANDS).flatMap(v => july.outdoors(v,600,1560).filter(o=>o.role==='visitor'));
ok(foot.length>1250 && foot.length<1750,'about half of the former roughly 3,000 listed day visitors across three views: '+foot.length);
const walking = foot.filter(o=>o.path);
ok(walking.filter(o=>o.party).length > .55*walking.length, 'most visitors travel together');
ok(walking.filter(o=>o.path.length>2).length > .65*walking.length, 'most walks can bend');
for(const p of walking) assert.deepEqual(p.returnPath,[...p.path].reverse());
const farJuly = july.specks(160000);
ok(farJuly.count>14000 && farJuly.count<16000,'July 1 formerly had 29,875 distant places');
const a = throngOf('1893-07-08'), b = throngOf('1893-07-08');
const ra = a.outdoors(STANDS.basin, 600, 1560), rb = b.outdoors(STANDS.basin, 600, 1560);
ok(JSON.stringify(ra.slice(0, 200)) === JSON.stringify(rb.slice(0, 200)), 'the same crowd for the same day and hour');
const step = a.outdoors({ e: STANDS.basin.e + 8, n: STANDS.basin.n + 3 }, 600, 1560);
const byId = new Map(step.map((o) => [o.person, o]));
ok(ra.every(o => o.wholeNear), 'the fair protects the foreground for every party and guard');
ok(ra.filter(o => o.path && byId.has(o.person)).every(o => o.path === byId.get(o.person).path
  && o.returnPath === byId.get(o.person).returnPath), 'rereading the crowd preserves both legs including companions');
const kept = ra.filter((o) => o.d < 15);
ok(kept.length > 5 && kept.every((o) => byId.has(o.person) && JSON.stringify(byId.get(o.person).path ?? byId.get(o.person).at) === JSON.stringify(o.path ?? o.at)),
  `everyone within 15 m is still listed, at the same place, 9 m on (${kept.length})`);

// T-4614 (the owner's walkthrough audit, 2026-12-24: "crowd clones stand side by side: identical
// men in bowlers, near-identical women in white blouses and boaters"): nobody is dealt alike at a
// glance to someone already dealt within ALIKE_M of their place in their cell, nor to their own
// companion; and every visitor's row says what a glance takes in of them (crowd.js makes one of
// those alike a whole figure at a time).
{
  ok(T.glance('nelson_christine_1904_errand', 'x', 'k1') !== T.glance('glessner_frances_m_1904', 'x', 'k1'), 'a glance tells a shirtwaist from a jacket');
  ok(T.glance('glessner_john_j_1904', 'corwith_charles_r', 'k1') !== T.glance('glessner_john_j_1904', 'jones_fernando', 'k1'), 'and one man\'s face from another\'s');
  ok(T.glance('glessner_john_j_1904', 'meyer_carl', 'k7') === T.glance('glessner_john_j_1904', 'meyer_carl', 'k7'), 'the same every time');
  let people = 0, alike = 0, again = 0, parties = 0;
  for (const stand of Object.values(STANDS)) {
    a.outdoors(stand, 600, 1560);
    const dealt = a.dealt(stand, 120);
    const cells = new Map();
    for (const p of dealt) (cells.get(p.cell) ?? cells.set(p.cell, []).get(p.cell)).push(p);
    for (const list of cells.values()) for (let i = 0; i < list.length; i++) {
      const p = list[i];
      people++;
      if (/\.\d+\.\d+$/.test(p.id.replace(/^fair1893-crowd--?\d+\.-?\d+/, ''))) again++;
      if (p.looks.length > 1) { parties++; ok(p.looks[0] !== p.looks[1], `${p.id} and their companion are not alike`); }
      for (let j = 0; j < i; j++) {
        const q = list[j];
        if (Math.hypot(p.e - q.e, p.n - q.n) < T.ALIKE_M && q.looks.some((x) => p.looks.includes(x))) alike++;
      }
    }
  }
  ok(people > 800 && parties > 100, `people dealt about the three stands (${people}, ${parties} with a companion)`);
  ok(alike <= people * 0.002, `nobody alike at a glance within ${T.ALIKE_M} m of another's place (${alike} pairs of ${people} people; ${again} dealt again for it)`);
  ok(again > 0 && again < people * 0.35, `some are dealt again for it, most are not (${again} of ${people})`);
  const rows = ra.filter((o) => o.role === 'visitor');
  ok(rows.length > 100 && rows.every((o) => typeof o.alike === 'string' && o.alike.length > 0), 'every visitor\'s row says what a glance takes in');
  ok(guards0().every((o) => o.alike === undefined), 'a Columbian Guard is alike to every other, and says nothing');
  function guards0() { return ra.filter((o) => o.role === 'guard'); }
}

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
// T-4430 (Kevin, 2026-12-19: the phone's view of the Basin bridge was empty): people on the
// bridges' decks too, on a phone's limit as on a computer's.
{
  const { register } = await import('node:module');
  const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
  register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
  const { fairBridgeWays } = await import(new URL('../renderers/web/js/fair-crossings-1893.js', import.meta.url).href);
  const ways = fairBridgeWays();
  const basin = ways.find((w) => w.id === 'electricity_basin_bridge');
  ok(basin && ways.length >= 6, `the bridges' carriageways: ${ways.length}`);
  const mid = { e: (basin.a[0] + basin.b[0]) / 2, n: (basin.a[1] + basin.b[1]) / 2 };
  const L = Math.hypot(basin.b[0] - basin.a[0], basin.b[1] - basin.a[1]);
  const along = (o) => { const [pe, pn] = o.path?.[0] ?? [o.at?.e ?? o.at?.[0], o.at?.n ?? o.at?.[1]]; const x = pe - basin.a[0], y = pn - basin.a[1], u = (x * (basin.b[0] - basin.a[0]) + y * (basin.b[1] - basin.a[1])) / L;
    const off = Math.abs(x * (basin.b[1] - basin.a[1]) - y * (basin.b[0] - basin.a[0])) / L; return u > 15 && u < L - 15 && off < basin.width / 2; };
  for (const [limit, name] of [[1560, 'a computer'], [560, 'a phone']]) {
    const th = T.createFairThrong({ doc, day: '1893-07-08', hour: () => 11, standable: (e, n) => !awning(e, n), crossings: ways });
    const on = th.outdoors(mid, 600, limit).filter((o) => along(o));
    ok(on.length >= 6, `${name}: ${on.length} people on the Basin bridge's deck`);
  }
}

// T-4430 ("a thin-looking crowd from the air"): the far layer's places are the day's whole crowd at
// its busiest hour, on the paving, inside the fair, never on a furnishing; a phone's fewer places
// each stand for more people, never none.
{
  for (const [day, max] of [['1893-07-01', 160000], ['1893-07-01', 45000], ['1893-10-09', 45000]]) {
    const th = throngOf(day);
    const sp = th.specks(max);
    ok(sp.count > 0 && sp.count <= max * 1.02, `${day}: ${sp.count} far places within ${max}`);
    ok(Math.abs(sp.count * sp.each - sp.total) / sp.total < 0.05, `${day}: the far places stand for the day's ${sp.total} (${sp.count} x ${sp.each.toFixed(2)})`);
    for (let i = 0; i < sp.count; i += 97) {
      ok(T.insideFair(sp.e[i], sp.n[i]) && paving.at(sp.e[i], sp.n[i]) > 0, `a far place off the paving at ${sp.e[i]}, ${sp.n[i]}`);
      ok(!solids.blocks(sp.e[i], sp.n[i]), `a far place on a furnishing at ${sp.e[i]}, ${sp.n[i]}`);
      ok(sp.here[i] >= 0 && sp.here[i] < 1 && sp.deal[i] >= 0 && sp.deal[i] < 1, 'ranks in [0, 1)');
    }
    const again = th.specks(max);
    ok(again.count === sp.count && again.e[7] === sp.e[7], 'the far places are the same each time');
  }
  const big = throngOf('1893-10-09').specks(45000), plain = throngOf('1893-07-01').specks(45000);
  ok(big.each > plain.each, 'Chicago Day\'s far places each stand for more people than an ordinary day\'s');
}

// T-4430 ("person cards for the fair's visitors"): every figure of the fair's crowd, a Guard, a
// chair's attendant and rider open a card of their own, worded for the picked day; no one is named.
{
  const C = await import('../renderers/web/js/fair-cards-1893.js');
  const ids = { 'extra:f:fair1893-crowd-1.2.3': 'A woman visiting the fair', 'extra:m:fair1893-crowd-1.2.3': 'A man visiting the fair',
    'extra:fc:fair1893-crowd-1.2.3-with': 'A girl at the fair', 'extra:m:fair1893-guard-3.4.0': 'A Columbian Guard',
    'extra:m:fair1893-chair-attendant-2': 'A rolling chair attendant', 'extra:m:fair1893-chair-rider-5': 'A visitor in a rolling chair' };
  for (const [id, title] of Object.entries(ids)) {
    const card = C.fairCard(id, { day: '1893-10-09', hour: 14.5 });
    ok(card?.title === title, `${id}: ${card?.title}`);
    ok(/Monday, 9 October 1893/.test(card.basis) && /716,881 paid/.test(card.basis) && /No record names them/.test(card.basis), `${id}: the day in its card`);
    ok(card.description && card.wardrobeBasis && card.scene, `${id}: a whole card`);
  }
  ok(C.fairCard('extra:m:someone-else', { day: '1893-10-09' }) === null, 'not one of the fair\'s: no fair card');
  ok(/gates were shut/.test(C.fairCard('extra:f:fair1893-crowd-x', { day: '1893-07-23', hour: 11 }).basis), 'a shut day says so');
  ok(/our share of the month's gate receipts/.test(C.fairCard('extra:f:fair1893-crowd-x', { day: '1893-08-15', hour: 11 }).basis), 'an ordinary day says its count is ours');
  ok(C.dayWords('1893-07-01') === 'Saturday, 1 July 1893', 'day words');
}

console.log(`fair throng 1893: ${open.length} open days summing to ${total.toLocaleString('en-US')}; within 60 m of the Basin, Midway, Island on 8 Jul ${Object.values(counts['1893-07-08']).join('/')}, 9 Oct ${Object.values(counts['1893-10-09']).join('/')}: ${checks} checks PASS`);
