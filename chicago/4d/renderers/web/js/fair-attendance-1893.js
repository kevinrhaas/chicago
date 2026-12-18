// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fair-attendance-1893.js — how many people were at the 1893 fair on a given day and hour (T-4415).
 *
 * The owner, 2026-12-18: "Almost nobody is there. About 275 people are spread over the whole
 * fairground ... The fair drew more than 100,000 visits a day." The fair's crowd
 * (fair-throng-1893.js) is sized from here, for the day the visitor picked (fair-calendar-1893.js,
 * the scene's target_date) and the hour of the sky.
 *
 * What is printed (Higinbotham, Report of the President, 1898; docs/RESEARCH/worlds-fairs/1893/
 * ATTENDANCE.md has the pages):
 *  - the gate receipts of each month (printed p. 351 of the treasurer's account), at 50 cents a
 *    paid admission; scaled by one factor so the season's sum is the report's 21,477,212 paid (a
 *    child paid 25 cents, so receipts / 0.5 counts a little short);
 *  - named days: 1 July 106,032; 3 July 105,977; Monday 31 July 71,138; the Monday after, 90,354;
 *    Chicago day, 9 October, 716,881, and the five days after it; the first open Sunday, 28 May,
 *    77,212; the five days after opening day 10,000 to 18,000; Sundays at "a steady average of
 *    about 48,000" in July, "as low as 18,000" in August, "over 40,000" in September, 82,000 to
 *    150,000 on the last four of October;
 *  - the gates shut on the Sundays before 28 May and on Sunday 23 July.
 * Opening day (137,557) and the Infanta's day, 8 June (169,000), are Bancroft's (The Book of the
 * Fair, ch. 27). The Fourth of July is 283,273 (printed p. 384; p. 226 prints 383,273, which
 * Bancroft's "330,000 visitors" with passes does not fit).
 *
 * What is ours (liberty L-1893-fair-crowd): every other day is its month's remainder shared out by
 * weekday (the report's own words: Monday "a fair index", rising to Thursday, Friday lower, the
 * Saturday half holiday higher); the share of the day's visitors on the grounds at each hour; and
 * the share of those out of doors. Free admissions are added in the season's proportion
 * (4,355,932 actual free admissions to 21,477,212 paid, printed p. 388). Pure: no DOM, no three.js.
 */

export const SEASON_PAID = 21477212;
/** Actual free admissions (return checks taken off) per paid admission, the season's. */
export const FREE_SHARE = 4355932 / SEASON_PAID;
/** Gate receipts by month, dollars (Report, treasurer's account). */
export const GATE_RECEIPTS = Object.freeze({
  '05': 583031.25, '06': 1256180.00, '07': 1325376.75, '08': 1694518.00, '09': 2263038.25, '10': 3213921.50,
});
const RECEIPTS_ALL = Object.values(GATE_RECEIPTS).reduce((a, b) => a + b, 0);
/** One factor from receipts at 50 cents to the season's paid admissions. */
export const RECEIPT_SCALE = SEASON_PAID / (RECEIPTS_ALL / 0.5);

const REPORT = 'Report of the President (1898)';
const BANCROFT = 'Bancroft, The Book of the Fair, ch. 27';
/** Days the gates were shut to the public. */
export const CLOSED = Object.freeze({
  '1893-05-07': 'Sundays were closed until 28 May', '1893-05-14': 'Sundays were closed until 28 May',
  '1893-05-21': 'Sundays were closed until 28 May', '1893-07-23': 'the president ordered the gates closed this Sunday',
});
/** Named days: paid admissions, and where they are printed. */
export const NAMED = Object.freeze({
  '1893-05-01': [137557, BANCROFT],
  '1893-05-28': [77212, `${REPORT}, printed p. 240`],
  '1893-06-08': [169000, BANCROFT],
  '1893-07-01': [106032, `${REPORT}, printed p. 226`],
  '1893-07-03': [105977, `${REPORT}, printed p. 226`],
  '1893-07-04': [283273, `${REPORT}, printed p. 384`],
  '1893-07-31': [71138, `${REPORT}, printed p. 244`],
  '1893-08-07': [90354, `${REPORT}, printed p. 244 ("Monday, August 6th": the Monday was the 7th)`],
  '1893-10-09': [716881, `${REPORT}, printed p. 269`],
  '1893-10-10': [309294, `${REPORT}, printed p. 269`],
  '1893-10-11': [309277, `${REPORT}, printed p. 269`],
  '1893-10-12': [275217, `${REPORT}, printed p. 269`],
  '1893-10-13': [215343, `${REPORT}, printed p. 269`],
  '1893-10-14': [200891, `${REPORT}, printed p. 269`],
});
/** A month's ordinary Sunday, read from the report's words (pp. 240-243). */
const SUNDAY = Object.freeze({ '05': 0, '06': 63000, '07': 48000, '08': 24000, '09': 42000, '10': 115000 });
/** Ordinary weekdays, Sunday first: Monday a fair index, up to Thursday, Friday lower, Saturday higher. */
const WEEKDAY = Object.freeze([0, 0.94, 0.98, 1.02, 1.06, 0.96, 1.12]);
/** May 2-6: "from 10,000 to 18,000"; the rest of opening week's fortnight rose slowly. */
const MAY_OPENING = Object.freeze({ '1893-05-02': 18000, '1893-05-03': 10000, '1893-05-04': 13000, '1893-05-05': 14000, '1893-05-06': 16000 });

const ISO = /^1893-(\d\d)-(\d\d)$/;
const weekday = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay();
function daysOf(month) {
  const out = [];
  for (let d = 1; d <= 31; d++) {
    const iso = `1893-${month}-${String(d).padStart(2, '0')}`;
    const t = new Date(`${iso}T12:00:00Z`);
    if (t.toISOString().slice(0, 10) !== iso) break;
    if (iso > '1893-10-30') break;
    out.push(iso);
  }
  return out;
}

/** The whole season, worked out once: day -> { paid, cite, estimate }. */
const TABLE = (() => {
  const out = new Map();
  for (const month of Object.keys(GATE_RECEIPTS)) {
    const total = GATE_RECEIPTS[month] / 0.5 * RECEIPT_SCALE;
    let known = 0, weight = 0;
    const days = daysOf(month);
    const fixed = new Map();
    for (const day of days) {
      if (CLOSED[day]) fixed.set(day, { paid: 0, cite: CLOSED[day], estimate: false, closed: true });
      else if (NAMED[day]) fixed.set(day, { paid: NAMED[day][0], cite: NAMED[day][1], estimate: false });
      else if (MAY_OPENING[day]) fixed.set(day, { paid: MAY_OPENING[day], cite: `${REPORT}, printed p. 214 (10,000 to 18,000; each day ours)`, estimate: true });
      else if (weekday(day) === 0) fixed.set(day, { paid: SUNDAY[month], cite: `${REPORT}, printed pp. 240-243 (the month's Sundays)`, estimate: true });
    }
    for (const day of days) {
      if (fixed.has(day)) known += fixed.get(day).paid;
      else weight += WEEKDAY[weekday(day)];
    }
    const per = Math.max(0, total - known) / (weight || 1);
    for (const day of days) {
      out.set(day, fixed.get(day) ?? { paid: Math.round(per * WEEKDAY[weekday(day)]),
        cite: `${REPORT}: the month's gate receipts, shared out by weekday (ours)`, estimate: true });
    }
  }
  return out;
})();

/** Paid admissions on `day` ({ paid, cite, estimate, closed }), or null outside the season. */
export function paidOn(day) {
  if (!ISO.test(day ?? '')) return null;
  return TABLE.get(day) ?? null;
}

/** All the days of the season with their paid admissions, for the harness and the doc. */
export function season() { return [...TABLE.entries()].map(([day, row]) => ({ day, ...row })); }

/**
 * The share of the day's visitors inside the gates at hour `h` (decimal, local), ours: the gates
 * opened at 8 (7.30 for sellers), the 2 o'clock return was about 85 per cent of the day's
 * admissions (printed p. 387), and from 21 June the grounds closed at 11 at night (p. 384). A
 * visit is long: a day's ticket brought most people for most of a day.
 */
const PRESENCE = Object.freeze([
  [7.5, 0], [8, 0.06], [9, 0.22], [10, 0.38], [11, 0.5], [12, 0.57], [13, 0.6], [14, 0.6], [15, 0.57],
  [16, 0.52], [17, 0.45], [18, 0.38], [19, 0.34], [20, 0.33], [21, 0.28], [22, 0.16], [23, 0],
]);
export function presenceAt(h) {
  if (!Number.isFinite(h) || h <= PRESENCE[0][0] || h >= PRESENCE[PRESENCE.length - 1][0]) return 0;
  for (let i = 1; i < PRESENCE.length; i++) {
    const [h1, v1] = PRESENCE[i];
    if (h <= h1) { const [h0, v0] = PRESENCE[i - 1]; return v0 + (v1 - v0) * (h - h0) / (h1 - h0); }
  }
  return 0;
}
export const PEAK_PRESENCE = Math.max(...PRESENCE.map(([, v]) => v));
/**
 * The share of those inside the gates who are out of doors (on the walks, courts and the Midway)
 * rather than in the halls, restaurants and shows. Ours: by day most of the fair was the halls'
 * exhibits; at night the Court of Honor's lights and the Midway drew people out.
 */
export function outdoorShare(h) {
  if (!Number.isFinite(h)) return 0.4;
  return h < 18 ? 0.4 : h < 20 ? 0.5 : 0.62;
}

/**
 * How many people are on the grounds at `day`, hour `h`: { paid, visitors, inside, outdoors, peak }
 * (`peak`: the most out of doors at any hour of that day). Zero on a day the gates were shut.
 */
export function crowdAt(day, h) {
  const row = paidOn(day);
  const paid = row?.paid ?? 0;
  const visitors = Math.round(paid * (1 + FREE_SHARE));
  const inside = Math.round(visitors * presenceAt(h));
  let peak = 0;
  for (let t = 8; t <= 23; t += 0.25) peak = Math.max(peak, visitors * presenceAt(t) * outdoorShare(t));
  return { paid, visitors, inside, outdoors: Math.round(inside * outdoorShare(h)), peak: Math.round(peak),
    estimate: row?.estimate ?? true, cite: row?.cite ?? null, closed: !!row?.closed };
}

/**
 * Columbian Guards out of doors on the grounds: the report's line of 1,700 men (printed p. 265),
 * in twenty companies by district, about half of them on duty by day; most of those inside the
 * buildings they slept in and guarded. Out of doors on posts and rounds: ours, a tenth of the line.
 */
export const GUARDS_OUT = 170;
/**
 * Rolling chairs on the walks: 2,200 chairs, 794,100 hires in the season (printed p. 312), about
 * 3.7 hires a hundred paid admissions; an hour's hire is the most bought (75 cents), so the chairs
 * out at an hour are about the day's hires over the fair's twelve busiest hours. Ours.
 */
export const CHAIR_HIRES = 794100 / SEASON_PAID;
export function chairsOut(day, h) {
  const { paid } = crowdAt(day, h);
  const out = paid * CHAIR_HIRES / 12 * (presenceAt(h) / PEAK_PRESENCE);
  return Math.min(2200, Math.round(out * 0.7)); // most of an hour's ride is out of doors
}
