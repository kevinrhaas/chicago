// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fair-calendar-1893.js — the days of the 1893 fair (T-4398).
 *
 * The owner, 2026-12-18: "default to a day with everything active and cold storage exists and all
 * exists and also let visitor change day". The fair opens on Saturday 8 July 1893: Cold Storage
 * still stands (it burned on 10 July), the Illinois Central's express trains already come into the
 * Terminal Station ("soon after July 1st"), and the Viking lies off the shore four days before it
 * arrived (12 July; the owner's liberty, 2026-12-18). The visitor can
 * pick any day the fair was open, 1 May to 30 October 1893, in the time window.
 *
 * The buildings, grounds and their evidence are checked against 1 July (tools/check_fair_dates.py,
 * docs/RESEARCH/worlds-fairs/JULY-FIRST.md). This calendar names only the dated changes to that
 * world: a record drawn only between two days (ON_VIEW), and the day's own words (special days,
 * attendance, arrivals). Other openings and removals over the season are not drawn (liberty
 * L-1893-fair-day). Pure: no DOM, no three.js; main.js sets the day once, before the fair is built.
 */

/** The season, the day the fair opens on, and the day its buildings are checked against. */
export const FAIR_1893 = Object.freeze({
  opens: '1893-05-01', closes: '1893-10-30', visit: '1893-07-08', checked: '1893-07-01',
});

const REPORT = 'higinbotham_1898_fair_report';
const REPORT_URL = 'https://archive.org/details/reportofpresiden00worluoft';
const COLD_FIRE = 'https://chicagology.com/columbiaexpo/fair058/';

/**
 * Records drawn only on some days of the season: `from` and `to` inclusive (either open). A record
 * here is left out of the fair before it is built (context.js), so it has no walls, card or map mark.
 */
export const ON_VIEW = Object.freeze({
  // Andrews and the dated fire photographs: burned on the afternoon of 10 July (the scene's hour is
  // 10:30, so it still stands that morning). Its ruin and the clearing of the site are not drawn.
  cold_storage_house: Object.freeze({ to: '1893-07-10', cite: 'Chicagology, the Cold Storage fire, photographs dated 10 July 1893', url: COLD_FIRE }),
  // Report, printed p. 140: the express trains were brought into the Terminal Station "soon after
  // July 1st". The first day is not printed: the first weekday after it, 3 July, is our reading.
  // Welcomed at Chicago on 12 July (Chicago Tribune via Chicagology). The owner, 2026-12-18: "Include
  // the Viking ship on July 8 as a liberty", so it is drawn from 8 July, four days early.
  viking_ship: Object.freeze({ from: '1893-07-08', arrived: '1893-07-12', liberty: true, cite: 'Official Views, plate 70; Chicago Tribune via Chicagology for 12 July', url: 'https://chicagology.com/columbiaexpo/fair005/' }),
  ic_express_terminal: Object.freeze({ from: '1893-07-03', source_id: REPORT, cite: 'Report of the President, printed p. 140', url: REPORT_URL }),
  // T-4407: the Report, printed p. 313: "Owing to numerous delays in construction, it was not operated
  // until July, after which time it carried 997,785 people." No day is printed: the first weekday of
  // July after the 1st is our reading, as for the express trains (L-1893-moving-sidewalk-4407). Its
  // pier, shed and platforms stand all season; only its running is dated.
  moving_sidewalk_runs: Object.freeze({ from: '1893-07-03', liberty: true, source_id: REPORT, cite: 'Report of the President, printed p. 313', url: REPORT_URL }),
  // T-4433: the Iroquois party's arrival was reported on 29 June ("Famous Indians Arrive", Chicago Inter
  // Ocean, cited by Beck); their bark house beside the Penobscot wigwams is drawn from that day.
  // T-4439: the Santa Maria dropped anchor before the fair on 7 July, 147 days out of Cadiz (her
  // captain's log, via Chicagology). The Pinta and the Nina crossed with her; their own day is not
  // known, so they are drawn from hers (a liberty, L-1893-naval-caravels-4439).
  santa_maria_caravel_1893: Object.freeze({ from: '1893-07-07', source_id: 'chicagology_caravels_1893', cite: 'Captain Concas’s log, via Chicagology', url: 'https://chicagology.com/columbiaexpo/fair064/' }),
  pinta_caravel_1893: Object.freeze({ from: '1893-07-07', liberty: true, source_id: 'chicagology_caravels_1893', cite: 'Drawn from the Santa Maria’s day; Chicagology', url: 'https://chicagology.com/columbiaexpo/fair064/' }),
  nina_caravel_1893: Object.freeze({ from: '1893-07-07', liberty: true, source_id: 'chicagology_caravels_1893', cite: 'Drawn from the Santa Maria’s day; Chicagology', url: 'https://chicagology.com/columbiaexpo/fair064/' }),
  iroquois_bark_house_1893: Object.freeze({ from: '1893-06-29', source_id: 'beck_wcf_ethnology_villages_2016', cite: 'Chicago Inter Ocean, 29 June 1893, via Beck, note 28', url: 'https://worldhistoryconnected.press.uillinois.edu/13.3/forum_01_beck.html' }),
});

/**
 * The report's list of special days (printed pp. 258–260), the opening day before it, and Columbus
 * day, the last, after it. Two OCR slips are read from the weekday: "May 34th" is Wednesday 24 May.
 */
const SPECIAL = [
  ['05-01', 'Opening day', 'Día de la inauguración'],
  ['05-08', 'Catholic Knights of America'], ['05-17', 'Norway', 'Noruega'], ['05-24', 'Maine'],
  ['06-05', 'Denmark', 'Dinamarca'], ['06-08', 'Nebraska'], ['06-10', 'Travelers Protective Association'],
  ['06-15', 'Germany', 'Alemania'], ['06-17', 'Massachusetts'], ['06-26', 'New Hampshire'],
  ['06-27', 'City of Brooklyn'], ['06-29', "Millers' day"],
  ['07-04', 'Independence day', 'Día de la Independencia'], ['07-12', 'South Dakota'], ['07-13', "Confectioners' day"],
  ['07-14', 'France', 'Francia'], ['07-20', 'College fraternities'], ['07-20', 'Columbia'], ['07-20', 'Sweden', 'Suecia'],
  ['07-22', "Stenographers' day"], ['07-26', 'Liberia'], ['07-26', "Commercial travelers' day"], ['07-26', 'Turner Bund'],
  ['07-27', 'Caledonia'], ['08-02', 'The National Union'], ['08-03', 'Russia', 'Rusia'], ['08-04', 'Scotland day', 'Día de Escocia'],
  ['08-09', 'Knights of Pythias'], ['08-09', 'Virginia'], ['08-09', "Izaak Walton's day"], ['08-10', 'Louisiana'],
  ['08-10', "Wheelmen's night"], ['08-12', 'Independent Order of Foresters'], ['08-12', 'Bohemian day', 'Día de Bohemia'],
  ['08-15', 'Ancient Order of Foresters'], ['08-16', 'Haiti', 'Haití'], ['08-16', 'Dartmouth College day'],
  ['08-18', 'North Carolina'], ['08-18', 'Austria'], ['08-19', 'British Empire day', 'Día del Imperio Británico'],
  ['08-23', 'Buffalo'], ['08-23', 'West Virginia'], ['08-23', 'Delaware'], ['08-24', 'Illinois'],
  // The report prints "Colored people"; the day is better known as Colored American Day.
  ['08-25', 'Colored American Day', 'Día de los Afroamericanos'],
  ['08-26', 'Machinery Hall day'], ['08-29', "Poets' day", 'Día de los poetas'], ['08-30', "Grocers' and Butchers' day"],
  ['08-30', 'Missouri'], ['08-31', 'The Netherlands', 'Países Bajos'], ['08-31', 'Ottoman Empire', 'Imperio otomano'],
  ['09-01', 'Nicaragua'], ['09-02', 'Catholic education day'], ['09-04', 'New York'], ['09-04', 'Labor day', 'Día del Trabajo'],
  ['09-04', 'International Eisteddfod'], ['09-05', 'International Eisteddfod'], ['09-06', 'International Eisteddfod'],
  ['09-07', 'International Eisteddfod'], ['09-08', 'International Eisteddfod'], ['09-06', 'Wisconsin'],
  ['09-07', 'Brazil', 'Brasil'], ['09-07', 'Pennsylvania'], ['09-09', 'California'], ['09-09', 'Utah'],
  ['09-09', 'Grand Army day'], ['09-09', 'Stationary engineers'], ['09-09', 'Transportation day'],
  ['09-11', 'Silver day'], ['09-11', 'French engineers'], ['09-11', 'Veterans'], ['09-12', 'Veterans'],
  ['09-13', 'Veterans'], ['09-14', 'Veterans'], ['09-12', 'Maryland'], ['09-12', 'Colorado'],
  ['09-12', 'Shoe and leather trades day'], ['09-13', 'Michigan'], ['09-13', 'Amateur Athletic Union'], ['09-14', 'Ohio'],
  ['09-15', 'Kansas'], ['09-16', 'Kansas'], ['09-15', 'Costa Rica'], ['09-15', 'Vermont'], ['09-15', 'Keeley day'],
  ['09-16', 'Railroad day'], ['09-16', 'Texas'], ['09-19', "Fishermen's day"], ['09-20', "Fishermen's day"],
  ['09-20', 'Patriotic Order Sons of America'], ['09-20', 'Iowa'], ['09-21', 'Iowa'], ['09-21', "Sportsmen's day"],
  ['09-22', "State commissioners' day"], ['09-23', 'Knights of Honor'], ['09-26', 'Independent Order of Odd Fellows'],
  ['09-27', 'Indiana day'], ['09-30', 'Irish day', 'Día irlandés'], ['10-05', 'Rhode Island day'],
  ['10-05', "Carriagemakers' day"], ['10-07', 'Polish day', 'Día polaco'], ['10-09', 'Chicago day', 'Día de Chicago'],
  ['10-10', "Veteran Firemen's day"], ['10-10', 'North Dakota'], ['10-11', 'Connecticut'], ['10-12', 'Italian societies'],
  ['10-12', 'Spain', 'España'], ['10-13', 'Minnesota'], ['10-13', "Trainmen's day"], ['10-19', "World's Fisheries Congress"],
  ['10-21', 'Manhattan day'], ['10-23', 'Transcontinental day'], ['10-23', 'Chicago trades day'],
  ['10-24', 'Martha Washington day'], ['10-25', 'Marine day'], ['10-27', 'Coal, grain, and lumber dealers\' day'],
  ['10-28', 'Ancient Order of United Workmen'], ['10-28', "Cook County Odd Fellows' day"], ['10-28', 'United cities day'],
  ['10-30', 'Columbus day, the last day', 'Día de Colón, el último día'],
];

/** The day's own happenings, beyond its name: each with its citation. */
const HAPPENINGS = [
  { day: '1893-06-21', en: 'The Ferris Wheel carries its first riders.', es: 'La noria Ferris lleva a sus primeros pasajeros.',
    cite: 'Scientific American, 1 July 1893, quoted by Chicagology', url: 'https://chicagology.com/columbiaexpo/fair007/' },
  { day: '1893-07-01', en: '106,032 paid admissions.', es: '106.032 entradas pagadas.', source_id: REPORT, cite: 'Report of the President, printed p. 226' },
  { day: '1893-07-04', en: '383,273 paid admissions, the most yet; fireworks in the evening.', es: '383.273 entradas pagadas, las más hasta entonces; fuegos artificiales por la noche.',
    source_id: REPORT, cite: 'Report of the President, printed p. 226' },
  { day: '1893-07-07', en: 'The Santa Maria drops anchor at the fair.', es: 'La Santa María fondea en la feria.',
    cite: "Captain Concas's log, quoted by Chicagology", url: 'https://chicagology.com/columbiaexpo/fair064/' },
  { day: '1893-07-07', en: 'The caravel Santa Maria anchors off the fair.', es: 'La carabela Santa María fondea frente a la feria.',
    source_id: 'chicagology_caravels_1893', cite: 'Captain Concas’s log, via Chicagology', url: 'https://chicagology.com/columbiaexpo/fair064/' },
  { day: '1893-07-10', en: 'Cold Storage burns this afternoon.', es: 'El almacén frigorífico arde esta tarde.', cite: ON_VIEW.cold_storage_house.cite, url: COLD_FIRE },
  { day: '1893-07-12', en: 'The Viking is welcomed at Chicago.', es: 'El Viking es recibido en Chicago.',
    cite: 'Chicago Tribune, via Chicagology', url: 'https://chicagology.com/columbiaexpo/fair005/' },
  { day: '1893-08-21', en: 'The livestock show opens.', es: 'Abre la exposición de ganado.', cite: 'Flinn, Official Guide, printed p. 49' },
  { day: '1893-10-09', en: '716,881 paid admissions, the largest day of the fair.', es: '716.881 entradas pagadas, el día más concurrido de la feria.',
    source_id: REPORT, cite: 'Report of the President, printed p. 269' },
];

const ISO = /^1893-(\d\d)-(\d\d)$/;
const valid = (iso) => {
  if (typeof iso !== 'string' || !ISO.test(iso)) return false;
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().startsWith(iso);
};

/** Whether `iso` is a day the fair was open (its gates, 1 May to 30 October 1893). */
export function isFairDay(iso) {
  return valid(iso) && iso >= FAIR_1893.opens && iso <= FAIR_1893.closes;
}

/** The day asked for (the address's ?day=, then the tab's own pick), or the fair's own day. */
export function fairDayFrom(search = '', stored = null) {
  let asked = null;
  try { asked = new URLSearchParams(search).get('day'); } catch { asked = null; }
  if (isFairDay(asked)) return asked;
  if (isFairDay(stored)) return stored;
  return FAIR_1893.visit;
}

let current = FAIR_1893.visit;
/** Set the day the fair is built for (main.js, once, before the context is built). */
export function setFairDay(iso) { current = isFairDay(iso) ? iso : FAIR_1893.visit; return current; }
/** The day the fair is built for. */
export function fairDay() { return current; }

/** Whether a record dated in ON_VIEW is drawn on `day` (every other record is). */
export function onView(id, day = current) {
  const span = ON_VIEW[id];
  if (!span) return true;
  return (!span.from || day >= span.from) && (!span.to || day <= span.to);
}

/** The fair's districts with the records not there on `day` left out (context.js, before any mesh). */
export function districtsOn(districts, day = current) {
  return districts.map((d) => ({ ...d, buildings: d.buildings.filter((b) => onView(b.id, day)) }));
}

/** The special days on `day`, in the visitor's language: ['Chicago day']. */
export function specialDays(day, lang = 'en') {
  const md = ISO.exec(day ?? '')?.slice(1).join('-');
  return SPECIAL.filter(([d]) => d === md).map(([, en, es]) => (lang === 'es' && es) || en);
}

/**
 * The day's words for the time window: its special days, its happenings, and what stands or has
 * gone by then. Short lines, at most four.
 */
export function dayNotes(day, lang = 'en') {
  const es = lang === 'es', out = [];
  const named = specialDays(day, lang);
  if (named.length) out.push(named.join(' · '));
  for (const h of HAPPENINGS) if (h.day === day) out.push(es ? h.es : h.en);
  if (day < '1893-06-21') out.push(es ? 'La noria Ferris aún no lleva pasajeros (desde el 21 de junio).' : 'The Ferris Wheel takes no riders yet (from 21 June).');
  if (day < ON_VIEW.ic_express_terminal.from) out.push(es ? 'Los expresos del Illinois Central aún no entran en la Terminal.' : 'No Illinois Central express trains at the Terminal yet.');
  if (day < ON_VIEW.moving_sidewalk_runs.from) out.push(es ? 'La acera móvil aún no funciona.' : 'The Moving Sidewalk is not running yet.');
  const viking = ON_VIEW.viking_ship;
  if (day >= viking.from && day < viking.arrived) out.push(es ? 'El Viking aparece antes de su llegada del 12 de julio, como licencia.' : 'The Viking is shown before it arrived on 12 July, as a liberty.');
  if (day > ON_VIEW.cold_storage_house.to) out.push(es ? 'El almacén frigorífico ardió el 10 de julio.' : 'Cold Storage burned on 10 July.');
  else if (day < '1893-07-10') out.push(es ? 'El almacén frigorífico sigue en pie.' : 'Cold Storage still stands.');
  return out.slice(0, 4);
}

/** Days worth a key of their own in the time window. */
export const FAIR_PRESETS = Object.freeze([
  Object.freeze({ day: '1893-05-01', en: 'Opening day', es: 'Inauguración' }),
  Object.freeze({ day: '1893-07-04', en: 'Fourth of July', es: '4 de julio' }),
  Object.freeze({ day: '1893-07-08', en: 'All open', es: 'Todo abierto' }),
  Object.freeze({ day: '1893-10-09', en: 'Chicago day', es: 'Día de Chicago' }),
  Object.freeze({ day: '1893-10-30', en: 'Last day', es: 'Último día' }),
]);

/** Step a fair day by `n` days, kept inside the season. */
export function stepFairDay(day, n) {
  const d = new Date(`${isFairDay(day) ? day : FAIR_1893.visit}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  const iso = d.toISOString().slice(0, 10);
  return iso < FAIR_1893.opens ? FAIR_1893.opens : iso > FAIR_1893.closes ? FAIR_1893.closes : iso;
}

/** For the gate: every dated entry with what it rests on. */
export function calendarEntries() {
  return {
    onView: Object.entries(ON_VIEW).map(([id, s]) => ({ id, ...s })),
    special: SPECIAL.map(([md, en]) => ({ day: `1893-${md}`, en })),
    happenings: HAPPENINGS.map((h) => ({ ...h })),
  };
}
