// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fair-cards-1893.js — the card a figure of the 1893 fair's crowd opens (T-4430).
 *
 * Kevin, 2026-12-19, one of T-4415's leftovers: "person cards for the fair's visitors". A visitor
 * or a Columbian Guard of the day's crowd (fair-throng-1893.js, made whole near the eye by
 * crowd-walkers.js as an unnamed `extra`) and a rolling chair's attendant or rider
 * (rolling-chairs-1893.js) said only "No record names them". Each now opens a card of its own,
 * worded for the fair and the picked day: how many were on the grounds that day and hour
 * (fair-attendance-1893.js, the Report's counts), and what the source says of their kind (the
 * Guard's line and blue, the chair company's students and fares).
 *
 * Nobody here is a person anyone wrote down: the card says so, and names no one. Pure: no DOM.
 * Sources: Higinbotham, Report of the President (1898), and Flinn's Official Guide; the pages are
 * in docs/RESEARCH/worlds-fairs/1893/ATTENDANCE.md.
 */
import { crowdAt } from './fair-attendance-1893.js';

/** Which of the fair's people a crowd key is: the throng's, the Guard's, the chairs'. */
const KIND = /(?:^|:)fair1893-(crowd|guard|chair-attendant|chair-rider)-/;
/** An extra's class from its id (stand-ins.js: extra:<m|f><c?>:<key>). */
const CLASS = /^extra:(m|f)(c?):/;

const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SCENE = "World's Columbian Exposition, 1893";
const REPORT = 'Higinbotham, Report of the President (1898)';

/** "Saturday, 1 July 1893". */
export function dayWords(day) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(day ?? ''));
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return `${WEEKDAY[d.getUTCDay()]}, ${+m[3]} ${MONTH[+m[2] - 1]} ${m[1]}`;
}
const n = (x) => Math.round(x).toLocaleString('en-US');
/** "half past ten in the morning", by the quarter hour. */
function hourWords(h) {
  if (!Number.isFinite(h)) return null;
  const q = Math.round(h * 4) / 4, whole = Math.floor(q) % 24, part = q - Math.floor(q);
  const twelve = whole % 12 === 0 ? 12 : whole % 12;
  const words = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][twelve];
  const of = whole < 12 ? 'in the morning' : whole < 18 ? 'in the afternoon' : 'in the evening';
  if (whole === 12 && part === 0) return 'noon';
  const at = part === 0 ? `${words} o'clock` : part === 0.5 ? `half past ${words}` : part === 0.25 ? `a quarter past ${words}` : `a quarter to ${['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][twelve % 12 + 1]}`;
  return `${at} ${of}`;
}

/** The kind of fair figure a person id or crowd key is, or null. */
export function fairKind(personId) {
  const m = KIND.exec(String(personId ?? ''));
  return m ? m[1] : null;
}

/** The day's numbers in words: who was on the grounds, and how sure the count is. */
function dayLine(day, hour) {
  const c = crowdAt(day, Number.isFinite(hour) ? hour : 12);
  const when = dayWords(day) ?? 'this day';
  if (c.closed) return `The gates were shut on ${when}.`;
  const counted = c.estimate
    ? `${n(c.paid)} paid admissions, our share of the month's gate receipts (${REPORT}, Appendix C)`
    : `${n(c.paid)} paid admissions (${c.cite})`;
  const at = hourWords(hour);
  return `One of about ${n(c.visitors)} people at the fair on ${when}: ${counted}, with the season's share of free admissions.`
    + (at && c.inside > 0 ? ` At ${at} about ${n(c.inside)} were inside the gates, some ${n(c.outdoors)} of them out of doors.` : '');
}

/**
 * The card for a figure of the fair's crowd: { title, description, basis, fallbackBasis,
 * wardrobeBasis, scene } (human-role-card.js's and nearby-menu.js's shape), or null when
 * `personId` is not one of the fair's. `day` the picked fair day (ISO), `hour` the sky's hour.
 */
export function fairCard(personId, { day, hour = null } = {}) {
  const kind = fairKind(personId);
  if (!kind) return null;
  const cls = CLASS.exec(String(personId));
  const sex = cls?.[1] ?? null, child = cls?.[2] === 'c';
  const unnamed = 'No record names them: they stand for the day\'s crowd, not for anyone who was written down.';
  if (kind === 'guard') {
    return {
      title: 'A Columbian Guard',
      description: 'One of the fair\'s own police, the Columbian Guard: a line of about 1,700 men in twenty companies, one to each district of the grounds, '
        + `at most 2,064 (${REPORT}, pp. 264-265). By day about half were on duty, most of them inside the buildings they kept; this one is on a post or on his rounds out of doors.`,
      basis: `${dayLine(day, hour)} ${unnamed}`,
      fallbackBasis: null,
      wardrobeBasis: 'The Guard\'s light blue (Official Directory, p. 196), in the braided tunic and kepi five of them wear in the Dream City plate. The shade and cut are reconstructed.',
      scene: SCENE,
    };
  }
  if (kind === 'chair-attendant') {
    return {
      title: 'A rolling chair attendant',
      description: 'He pushes one of the Columbian Roller Chair Company\'s 2,200 wicker rolling chairs, "each pushed by an uniformed attendant who was trained to be an efficient and courteous guide". '
        + `The company kept up to 1,400 attendants, chiefly college students, at 22 stations joined by telephone; 794,100 people hired a chair in the season (${REPORT}, pp. 93, 312-313). `
        + 'A chair cost 75 cents an hour with a guide to push it and 40 cents without (Flinn, Official Guide, p. 21).',
      basis: `${dayLine(day, hour)} ${unnamed}`,
      fallbackBasis: null,
      wardrobeBasis: 'The company\'s light-blue uniform and cap (the Report, p. 313). A Chicago Record piece of May 1893 calls them "the boys in gray"; the Report is kept. The shade is reconstructed.',
      scene: SCENE,
    };
  }
  const who = kind === 'chair-rider' ? 'A visitor in a rolling chair'
    : child ? (sex === 'f' ? 'A girl at the fair' : 'A boy at the fair')
      : sex === 'f' ? 'A woman visiting the fair' : sex === 'm' ? 'A man visiting the fair' : 'A visitor at the fair';
  return {
    title: who,
    description: kind === 'chair-rider'
      ? 'Riding round the Court of Honor in a hired chair, at 75 cents an hour with a student to push and guide (Flinn, Official Guide, p. 21).'
      : child ? 'A child at the fair with a grown-up of their party: children paid 25 cents at the gate, half the 50-cent admission.'
        : `Out among the courts and walks with the day's crowd. Admission was 50 cents; ${String(day ?? '') >= '1893-06-21'
          ? 'the gates opened at eight, and the grounds stayed open until eleven at night (the Report, p. 384).' : 'the gates opened at eight in the morning (the Report, p. 384).'}`,
    basis: `${dayLine(day, hour)} ${unnamed}`,
    fallbackBasis: null,
    wardrobeBasis: 'Dressed as people dressed for a day at the fair in the 1890s; the clothes are reconstructed from period patterns, not from them.',
    scene: SCENE,
  };
}
