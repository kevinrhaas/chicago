// SPDX-License-Identifier: GPL-3.0-or-later
// T-3893: the time navigator (renderers/web/js/time-nav.js, its panel time-nav-view.js, the year
// chip in index.html, the wiring in main.js). Checks, on the real modules and files:
//  - one clock, held by whoever has it: a jaunt, then a fire roam, then free roam;
//  - the town clock runs at the fire clock's speeds, wraps the day, steps a quarter hour, and
//    relights the sky as the fire roam does (ten minutes, two at real time, never under 2 s);
//  - the chip's 12-hour reading and the well's day line (weekday right for every scene's year);
//  - a jaunt's stops as a timeline, placed by their hours;
//  - the chip reads year · date │ time and opens the navigator; Other years opens Jump; the fire
//    roams hand the navigator the same control their bars drive;
//  - every word the panel shows is in the string table, in English and Spanish.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const tn = await import(new URL('../renderers/web/js/time-nav.js', import.meta.url).href);
const fc = await import(new URL('../renderers/web/js/fire-clock.js', import.meta.url).href);
const { isoOf, minutesOf: fireMinutes } = await import(new URL('../renderers/web/js/fire-map.js', import.meta.url).href);
const { t } = await import(new URL('../renderers/web/js/strings/index.js', import.meta.url).href);
await import(new URL('../renderers/web/js/strings/time-nav.js', import.meta.url).href);
const es = (await import(new URL('../renderers/web/js/strings/es/sections.js', import.meta.url).href)).default;
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

// ── who holds the clock ────────────────────────────────────────────────────────────────────
ok(tn.navMode({}) === 'town', 'free roam: the visitor\'s own clock');
ok(tn.navMode({ jaunt: true, fire: true }) === 'jaunt', 'a jaunt holds the hour over everything');
ok(tn.navMode({ fire: true }) === 'fire' && tn.navMode({ after: true, fire: true }) === 'after', 'a fire roam holds its own clock');

// ── the town clock ─────────────────────────────────────────────────────────────────────────
ok(JSON.stringify(tn.TOWN_RATES) === JSON.stringify(fc.RATES), 'the town runs at the fire clock\'s speeds');
ok(tn.stepRate(1, 1) === 10 && tn.stepRate(900, 1) === 900 && tn.stepRate(1, -1) === 1 && tn.stepRate(60, -1) === 10, 'slower and faster step the ladder and stop at its ends');
ok(Math.abs(tn.advance(600, 60, 1) - 601) < 1e-9, 'real time: a minute a minute');
ok(Math.abs(tn.advance(600, 1, 60) - 601) < 1e-9, 'a minute a second');
ok(Math.abs(tn.advance(1439, 2, 60) - 1) < 1e-9, 'the day wraps at midnight');
ok(tn.nudge(5, -15) === 1430 && tn.nudge(1430, 15) === 5 && tn.nudge(600, 15) === 615, '−¼h / +¼h wrap the day');
ok(!tn.relightDue({ minute: 610, litMinute: 600, now: 5000, litAt: 4000, rate: 60 }), 'never relit sooner than two seconds');
ok(tn.relightDue({ minute: 610, litMinute: 600, now: 7000, litAt: 4000, rate: 60 }), 'relit after ten minutes of the clock');
ok(!tn.relightDue({ minute: 605, litMinute: 600, now: 7000, litAt: 4000, rate: 60 }), 'not relit for five minutes at speed');
ok(tn.relightDue({ minute: 602, litMinute: 600, now: 9e5, litAt: 0, rate: 1 }), 'at real time, every two minutes');
ok(tn.relightDue({ minute: 7, litMinute: 1435, now: 9e5, litAt: 0, rate: 60 }), 'across midnight too');
ok(!tn.relightDue({ minute: 700, litMinute: 600, now: 9e5, litAt: 0, rate: 0 }), 'a held clock is never relit by the run');

// ── words on the chip and in the well ──────────────────────────────────────────────────────
const c = (m) => { const x = tn.clockText(m); return `${x.time} ${x.ampm}`; };
ok(c(0) === '12:00 AM' && c(720) === '12:00 PM' && c(16 * 60 + 20) === '4:20 PM' && c(9 * 60 + 5) === '9:05 AM' && c(1439) === '11:59 PM', `12-hour readings: ${c(0)}, ${c(720)}, ${c(980)}`);
ok(tn.hhmm(16 * 60 + 20.9) === '16:20' && tn.minutesOf('16:20') === 980, 'the hour handed to the sky is HH:MM');
ok(tn.dayLine('1904-07-01') === 'FRI · 1 JULY 1904', `1 July 1904 was a Friday: ${tn.dayLine('1904-07-01')}`);
ok(tn.dayLine('1871-10-08') === 'SUN · 8 OCTOBER 1871', `8 October 1871 was a Sunday: ${tn.dayLine('1871-10-08')}`);
ok(tn.dayLine('1835-07-01') === 'WED · 1 JULY 1835' && tn.dayLine('1812-08-15') === 'SAT · 15 AUGUST 1812', 'every scene\'s weekday');
ok(tn.dayWords('1871-10-08') === 'Sunday 8 October' && tn.dayWords('1871-07-15') === 'Saturday 15 July', `T-3863: a roam's day: ${tn.dayWords('1871-07-15')}`);
ok(tn.dayWords('1871-10-08', 'es') === 'Domingo 8 de octubre', `T-3863: in Spanish as the string had it: ${tn.dayWords('1871-10-08', 'es')}`);
ok(/^DOM · 8 OCTUBRE 1871$/.test(tn.dayLine('1871-10-08', 'es')), `in Spanish: ${tn.dayLine('1871-10-08', 'es')}`);
{
  const from = fireMinutes(fc.CLOCK_FROM), to = fireMinutes(fc.CLOCK_TO);
  const ticks = tn.spanTicks(from, to, isoOf);
  ok(ticks.length === 3 && ticks[0][1] === 'SUN 8P' && ticks[2][1] === 'TUE 4A', `the fire night's ticks: ${ticks.map((x) => x[1]).join(', ')}`);
}

// ── a jaunt's stops ────────────────────────────────────────────────────────────────────────
{
  const fire = JSON.parse(read('data/jaunts/the-great-fire.json'));
  const route = { stops: fire.stops.map((s, i) => ({ id: s.id, index: i, state: i === 2 ? 'here' : i < 2 ? 'seen' : 'ahead' })) };
  const line = tn.jauntTimeline(route, fire, (v) => v);
  ok(line.length === fire.stops.length && line[0].minute === 21 * 60 && line[2].state === 'here', 'each stop at its own hour');
  const places = tn.timelinePlaces(line);
  ok(places.length === line.length && places[0] === 0 && places[places.length - 1] === 1, 'from the first stop to the last');
  ok(places.every((p, i) => i === 0 || p >= places[i - 1]), 'in order along the line (stops on another day space evenly)');
  const sameDay = [{ minute: 540, date: null }, { minute: 600, date: null }, { minute: 960, date: null }];
  const p = tn.timelinePlaces(sameDay);
  ok(Math.abs(p[1] - 60 / 420) < 1e-9, 'by their hours, on one day');
  const coat = JSON.parse(read('data/jaunts/a-decent-coat.json'));
  const own = tn.jauntTimeline({ stops: coat.stops.map((s, i) => ({ id: s.id, index: i, state: 'ahead' })) }, coat, () => '16:00');
  ok(own.every((s) => s.minute === 960), 'a stop with no hour of its own keeps the jaunt\'s');
}

// ── the chip, the panel, the wiring ────────────────────────────────────────────────────────
const html = read('renderers/web/index.html');
const chip = /<button type="button" class="badge year-chip" id="year-badge"[\s\S]*?<\/button>/.exec(html)?.[0] ?? '';
ok(/aria-controls="time-nav"/.test(chip) && /aria-haspopup="dialog"/.test(chip), 'the chip says it opens the time navigator');
ok(chip.indexOf('badge-sub') < chip.indexOf('badge-time') && chip.indexOf('badge-time') < chip.indexOf('badge-state') && /badge-caret/.test(chip), 'year · date │ time, its tag, the caret');
ok(/href="\.\/css\/time-nav\.css"/.test(html) && /<kbd>T<\/kbd><\/dt><dd>the time/.test(html), 'its stylesheet, and T in the keys');
const main = read('renderers/web/js/main.js');
ok(/getElementById\('year-badge'\)\?\.addEventListener\('click', \(\) => \{ api\.timeNav\?\.toggle\(\); \}\)/.test(main), 'a tap on the chip opens the time navigator');
ok(/year: \{ label: String\(CIVIL_YEAR \?\? YEAR\), open: \(\) => \{ void navigatorUi\?\.select\('jump', \{ focus: true \}\); \} \}/.test(main), 'its Other years opens Jump');
ok(/clock: fireRoam\.control = \{/.test(main) && /clock: afterRoam\.control = \{/.test(main), 'the fire roams\' bars drive the control the navigator drives: one clock');
ok(/holdTownClock\(\{ keep: false \}\);\n\s*applyTime\(value\);/.test(main), 'a Time of day picked in Settings holds the running clock');
ok(/if \(timeState\.transient \|\| jauntHolds\(\) \|\| fireRoam\.bar \|\| afterRoam\.bar\) holdTownClock/.test(main), 'a jaunt or a fire roam takes the hour from the running town clock');
const css = read('renderers/web/css/time-nav.css');
ok(/\.time-nav \{\n\s*position: fixed; z-index: 40; right: 16px; bottom: calc\(16px/.test(css), 'one window, docked at the bottom right');
ok(/@media \(max-width: 560px\)[\s\S]*\.time-nav\.tn-dock \{ left: 16px; right: 16px;/.test(css), 'on a phone it spans the screen with a 16 px gutter');
ok(/html\[data-sheet="half"\] \.time-nav\.tn-dock, html\[data-sheet="full"\] \.time-nav\.tn-dock \{ visibility: hidden; \}/.test(css), 'and steps aside for the Navigator\'s sheet');
ok(/html:has\(#gate:not\(\[hidden\]\)\) \.time-nav\.tn-dock \{ visibility: hidden; \}/.test(css) && /\.time-nav\.tn-dock\[data-parked="yes"\] \{ display: none !important; \}/.test(css), 'never over the start menu, nor docked for a jaunt with no panel up');
ok(/\.time-nav \.tn-slot \.fire-clock-head, \.time-nav \.tn-slot \.fire-clock-when, \.time-nav \.tn-slot \.fire-clock-controls/.test(css), 'a hosted fire bar shows its places, not a second clock');
ok(/mountFireClockBar\(await timeNavHost\(\), \{/.test(main) && /mountAfterFireBar\(await timeNavHost\(\), \{/.test(main), 'the fire roams\' bars live inside the window');
ok(/if \(sheetOverTime\(\)\) \{ navigatorUi\?\.dock\(\); v\.open\(o\); \}/.test(main), 'on a phone the chip puts the Navigator sheet down and shows the window');
ok(/note: \(m, r\) => fireRoam\.view\?\.burnThroughText/.test(main), 'the window shows the fire bar\'s burn-through words');
ok(/@media \(min-width: 901px\) \{\n  html #jaunt-panel \{ top: auto; left: auto; right: 16px;/.test(read('renderers/web/css/jaunt.css')), 'a jaunt\'s panel stands at the bottom right on a wide screen');
ok(/host: \(\) => \{\n\s*const panel = document\.getElementById\('jaunt-panel'\);/.test(main), 'in a jaunt the window sits inside the jaunt\'s panel');
for (const skinVar of ['--panel', '--ink', '--accent', '--edge', '--screen']) ok(css.includes(`var(${skinVar}`), `the panel wears the machine's ${skinVar}`);

// ── words ──────────────────────────────────────────────────────────────────────────────────
const view = read('renderers/web/js/time-nav-view.js') + read('renderers/web/js/main.js');
const used = new Set([...view.matchAll(/'timenav\.([A-Za-z0-9]+)'/g)].map((m) => m[1]));
for (const r of tn.TOWN_RATES) used.add(`rate${r}`);
for (const s of ['spring', 'summer', 'fall', 'winter', 'jaunt', 'fire', 'after']) used.add(s);
for (const k of used) {
  ok(t(`timenav.${k}`) !== '', `English: timenav.${k}`);
  ok(typeof es.timenav?.[k] === 'string' && es.timenav[k] !== '', `Spanish: timenav.${k}`);
}
ok(t('timenav.chipLabel', { day: '1 July 1904', time: '4:20 PM' }) === '1 July 1904, 4:20 PM. Open the time navigator', 'the chip\'s spoken label');
console.log(`time navigator: ${checks} checks pass`);
