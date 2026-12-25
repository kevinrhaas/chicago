// The printed papers on the interiors' walls, in words that can be read.
//
// The dressing's notices, almanacs and scripture cards (dressing-kit.json) used to carry rows of
// marks from a made-up alphabet (cloth-patterns.mjs, T-4581). Kevin, 2026-12-25, standing in front
// of one at Franklin and Lake: "lol reading this it looks like alien language". They now carry
// type: this module holds the words, sets them, and says where each sheet lies in the year's one
// small picture (a single 8-bit channel: how much ink lies at a point).
//
// THE WORDS ARE THE RECORD'S. A notice quotes a rule in force in its year, from a source this
// project holds (`source`), with the scanner's slips corrected and cuts marked by a dash or left at
// a sentence's end; its heading is the rule's own. An almanac is that year's true calendar,
// reckoned here. A card is a verse of the Authorized Version. That any of them hung on this wall,
// and how it was set, is ours (docs/LIBERTIES.md L-readable-prints-4581).
//
// No DOM here beyond the 2-D context a caller hands to paintPrint
// (renderers/web/js/interior-prints.js), so the wording and the layout are tested in Node.

/** aCloth's first number for a print is this plus its cell; below it, a layer of the pattern array. */
export const PRINT_BASE = 64;
/** The most sheets one year has (the shader's array). */
export const PRINT_MAX = 8;
/** Each kind's sheet at full scale, in texels: its true proportions (0.40 x 0.55 m, 0.22 x 0.32, 0.60 x 0.40). */
export const PRINT_SIZE = { notice: [340, 468], almanac: [322, 468], text: [340, 227] };
const SHEET_W = 1024;

const LAWS = 'chicago_laws_ordinances_1873';
const VILLAGE = { kind: 'notice', source: 'chicago_democrat_1833_11_26', over: 'Town of Chicago', foot: 'TH. J. V. OWEN, Pres’t.' };
const CITY = { kind: 'notice', source: LAWS, over: 'City of Chicago' };

const TEXTS = [
  { kind: 'text', id: 'psalm_23', head: ['The Lord is', 'my Shepherd;'], body: ['I shall not want.'], foot: 'Psalm XXIII. 1.' },
  { kind: 'text', id: 'genesis_16', head: ['Thou God', 'seest me.'], body: [], foot: 'Genesis XVI. 13.' },
];

/** The notices and cards of each year whose rooms are walked into. */
export const PRINTS = {
  1812: [
    { kind: 'notice', id: 'ration_1802', source: 'us_statutes_1802_military_peace_establishment', over: 'An Act of Congress', head: ['The Ration'],
      body: ['That each ration shall consist of one pound and a quarter of beef, or three quarters of a pound of pork, eighteen ounces of bread or flour, one gill of rum, whiskey or brandy, and at the rate of two quarts of salt, four quarts of vinegar, four pounds of soap, and one pound and a half of candles to every hundred rations.'],
      foot: 'March 16, 1802.' },
    { kind: 'notice', id: 'clothing_1802', source: 'us_1812_rules_and_articles_albany', over: 'An Act of Congress', head: ['Clothing'],
      body: ['One hat, one coat, one vest, two pair of woollen and two pair linen overalls, one coarse linen frock and trowsers for fatigue clothing, four pair of shoes, four shirts, two pair of socks, two pair of short stockings, one blanket, one stock and clasp, and one pair of half gaiters.'],
      foot: 'March 16, 1802.' },
  ],
  1835: [
    { ...VILLAGE, id: 'stove_pipes_1833', head: ['Village', 'Ordinance'],
      body: ['It shall be unlawful for any person within the limits of said town, to pass any stove pipe attached to any stove, within any building, through the roof, wooden partition, lath and plaster partition, or side of any wooden building, unless the same be guarded by brick or stone.',
        'Any person failing to comply with the above ordinance, shall be liable to a penalty of five dollars.'] },
    { ...VILLAGE, id: 'fire_arms_1833', head: ['Fire Arms'],
      body: ['Any person who shall shoot off any fire arms of any description, within the limits of said town, shall be liable to a fine of two dollars for each and every offence.'] },
    { ...VILLAGE, id: 'hogs_1833', head: ['Hogs at', 'Large'],
      body: ['Every owner of any hog, sow or pig, found running at large in said town, without having a ring in its nose or yoke on its neck, shall be liable to a fine of two dollars for each and every offence.'] },
    { ...VILLAGE, id: 'streets_1833', head: ['The Streets'],
      body: ['It shall be unlawful for any person or persons to encumber the streets within the limits of said town with any timber, stone, brick, boxes, or barrels, or to put any other impediment or impediments in said streets, under a penalty of one dollar for each and every offence.'] },
    ...TEXTS,
  ],
  1871: [
    { ...CITY, id: 'tariff_of_fares', head: ['Tariff', 'of Fares'], foot: 'Revised Ordinances, 1866.',
      body: ['The only prices to be charged by the owners or drivers of any hackney coach, carriage or other vehicle, except omnibuses:',
        'From one railroad depot to another, fifty cents.',
        'Not exceeding one mile, fifty cents.',
        'Over one mile and less than two, one dollar.',
        'Exceeding two miles, one dollar and fifty cents.',
        'Children between five and fourteen years of age, half of the above price.'] },
    { ...CITY, id: 'fire_and_ashes', head: ['Carrying', 'Fire'], foot: 'City Ordinance.',
      body: ['No person shall carry fire in or through any street, or lot, except the same be placed or covered in some close or secure pan, or other vessel, under the penalty of one dollar for each offense.',
        'No ashes shall be kept or deposited in any part of the city except the same be in a close or secure vessel, or brick or stone ash room, under the penalty of three dollars.'] },
    { ...CITY, id: 'gunpowder', head: ['Gunpowder'], foot: 'Revised Ordinances, 1866.',
      body: ['No person shall keep, sell, or give away, any gunpowder or gun-cotton, in any quantity, without permission in writing, signed by the mayor and city clerk, under a penalty of twenty-five dollars for every offense.',
        'Any person may keep for his own use not exceeding one pound.'] },
    { ...CITY, id: 'cruelty_to_animals', head: ['Cruelty', 'to Animals'], foot: 'City Ordinance.',
      body: ['If any person shall inhumanly, unnecessarily, or cruelly beat, injure, or otherwise abuse any dumb animal, or overload any team, he shall be subject to a fine of not less than five dollars nor exceeding twenty dollars, in any case.'] },
    ...TEXTS,
  ],
  1904: [
    { kind: 'notice', id: 'ashes_1897', source: 'chicago_revised_code_1897', over: 'City of Chicago', head: ['Ashes'], foot: 'Revised Code, Section 667.',
      body: ['No person shall keep ashes in any barrel, box or other wooden vessel, or on any wooden floor in any building, under a penalty of not more than five dollars for each offense.'] },
  ],
};

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const leap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
/** A month's days, and the weekday its first falls on (0 Sunday), in the Gregorian calendar. */
export function monthOf(year, month) {
  const days = month === 1 && leap(year) ? 29 : [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month];
  return { days, first: new Date(Date.UTC(year, month, 1)).getUTCDay() };
}
/** What the year is, as an almanac's title page says it. */
export function yearLine(year) {
  if (leap(year)) return 'Being Bissextile, or Leap Year';
  let k = year; while (!leap(k)) k--;
  return `Being the ${['first', 'second', 'third'][year - k - 1] ?? `${year - k}th`} after Leap Year`;
}

/** A year's sheets: its notices, its almanac, its cards; [] for a year with none. */
export function printsOf(year) {
  const own = PRINTS[year];
  if (!own) return [];
  return [...own.filter((p) => p.kind === 'notice'), { kind: 'almanac', id: `almanac_${year}`, year }, ...own.filter((p) => p.kind === 'text')];
}

const LAID = new Map();
/**
 * Where a year's sheets lie: { w, h, cells: [{ x, y, w, h, print }] } in texels at full scale. The
 * sheets go left to right in rows; two cards share a place, one over the other.
 */
export function printLayout(year) {
  if (LAID.has(year)) return LAID.get(year);
  const cells = [];
  let x = 0, y = 0, row = 0, w = 0, over = null;
  for (const print of printsOf(year)) {
    const [cw, ch] = PRINT_SIZE[print.kind];
    if (over && over.w === cw && over.y + 2 * ch <= y + row) { cells.push({ x: over.x, y: over.y + ch, w: cw, h: ch, print }); over = null; continue; }
    if (x + cw > SHEET_W) { x = 0; y += row; row = 0; }
    const cell = { x, y, w: cw, h: ch, print };
    cells.push(cell);
    over = 2 * ch <= Math.max(row, ch) ? cell : null;
    x += cw; row = Math.max(row, ch); w = Math.max(w, x);
  }
  const laid = { w, h: y + row, cells };
  LAID.set(year, laid);
  return laid;
}

/** The cell a piece takes: `hash` picks among the year's sheets of its kind; -1 where it has none. */
export function printCell(kind, year, hash) {
  const of = printLayout(year).cells.map((c, i) => (c.print.kind === kind ? i : -1)).filter((i) => i >= 0);
  return of.length ? of[hash % of.length] : -1;
}

/** The bytes a year's picture holds on the GPU with its mips, at `scale`. */
export function printBytes(year, scale = 1) {
  const { w, h } = printLayout(year);
  return Math.round(Math.ceil(w * scale) * Math.ceil(h * scale) * 4 / 3);
}

// --- the setting ------------------------------------------------------------------------------

const FAT = '"Abril Fatface", Georgia, serif', SLAB = '"Alfa Slab One", Rockwell, Georgia, serif';
const ROMAN = '"Old Standard TT", Georgia, "Times New Roman", serif';
const GROTESQUE = 'Anton, Impact, "Arial Narrow", sans-serif';
/** The heading's face: the fat face early, wood type's slab by 1871, a grotesque by 1904. */
const headFace = (year) => (year < 1850 ? FAT : year < 1900 ? SLAB : GROTESQUE);

/** `text` in lines no wider than `width`, in the context's font. */
export function wrap(ctx, text, width) {
  const out = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) { out.push(line); line = word; } else line = next;
  }
  if (line) out.push(line);
  return out;
}

/** One line set as large as fits the width and `most` high: answers the font size. */
function fit(ctx, face, text, width, most, weight = 400) {
  ctx.font = `${weight} 100px ${face}`;
  return Math.min(most, 100 * width / ctx.measureText(text).width);
}

/**
 * Set one sheet in white ink on the black the caller has laid, `w` x `h` from the origin. Answers
 * how far down (0..1) its heading runs, which is printed in the second colour.
 */
export function paintPrint(ctx, print, year, w, h) {
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'alphabetic';
  if (print.kind === 'almanac') return paintAlmanac(ctx, year, w, h);
  return print.kind === 'text' ? paintText(ctx, print, year, w, h) : paintNotice(ctx, print, year, w, h);
}

const rule = (ctx, x0, x1, y, t) => ctx.fillRect(x0, y, x1 - x0, t);

/** The widest space a justified line may open, in ems; a line that needs more is left ragged. */
const GAP_MOST = 0.75;

function paintNotice(ctx, p, year, w, h) {
  const m = w * 0.075, inner = w - 2 * m, mid = w / 2;
  ctx.textAlign = 'center';
  let y = h * 0.055;
  const over = p.over.toUpperCase();
  let px = fit(ctx, ROMAN, over, inner * 0.72, h * 0.042, 700);
  ctx.font = `700 ${px}px ${ROMAN}`;
  y += px * 0.75; ctx.fillText(over, mid, y); y += h * 0.018;
  // the heading: each line as wide as the sheet allows, as a jobbing printer filled the measure
  for (const line of p.head) {
    const t = year < 1850 ? line : line.toUpperCase();
    px = fit(ctx, headFace(year), t, inner, h * (p.head.length > 1 ? 0.115 : 0.15));
    ctx.font = `400 ${px}px ${headFace(year)}`;
    y += px * 0.86; ctx.fillText(t, mid, y); y += px * 0.12;
  }
  // a lower-case letter that hangs below the line keeps off the rules
  y += h * 0.012 + (/[gjpqy]/.test(year < 1850 ? p.head.at(-1) : '') ? px * 0.12 : 0);
  const head = y / h;
  rule(ctx, m, w - m, y, Math.max(1, h * 0.006)); rule(ctx, m, w - m, y + h * 0.011, Math.max(1, h * 0.0025));
  y += h * 0.032;
  const foot = p.foot ?? '', fp = fit(ctx, ROMAN, foot, inner * 0.8, h * 0.034, 700), base = h * 0.945;
  const last = base - fp * 1.5;
  rule(ctx, mid - inner * 0.18, mid + inner * 0.18, last, Math.max(1, h * 0.003));
  ctx.font = `700 ${fp}px ${ROMAN}`; ctx.fillText(foot, mid, base);
  // the body: the largest size whose lines fill what is left
  const room = last - h * 0.02 - y;
  let lo = h * 0.015, hi = h * 0.062, set = null;
  for (let i = 0; i < 12; i++) {
    const s = (lo + hi) / 2;
    ctx.font = `700 ${s}px ${ROMAN}`;
    const paras = p.body.map((b) => wrap(ctx, b, inner));
    const need = paras.reduce((a, l) => a + l.length * s * 1.16, 0) + (paras.length - 1) * s * 0.42;
    if (need <= room) { lo = s; set = { s, paras, need }; } else hi = s;
  }
  if (!set) return head;
  const { s, paras } = set;
  ctx.font = `700 ${s}px ${ROMAN}`;
  y += (room - set.need) / 2;
  for (const lines of paras) {
    lines.forEach((line, i) => {
      y += s * 1.16;
      const by = y - s * 0.28, words = line.split(' ');
      if (i === lines.length - 1 || words.length < 3) { ctx.textAlign = lines.length === 1 ? 'center' : 'left'; ctx.fillText(line, lines.length === 1 ? mid : m, by); return; }
      // justified: the spare measure shared among the spaces, unless they would gape
      ctx.textAlign = 'left';
      const wide = words.map((q) => ctx.measureText(q).width), spare = (inner - wide.reduce((a, b) => a + b, 0)) / (words.length - 1);
      const gap = spare > s * GAP_MOST ? ctx.measureText(' ').width * 1.2 : spare;
      let x = m;
      words.forEach((q, k) => { ctx.fillText(q, x, by); x += wide[k] + gap; });
    });
    y += s * 0.42;
  }
  return head;
}

function paintText(ctx, p, year, w, h) {
  const m = h * 0.07, mid = w / 2, t = Math.max(1, h * 0.012);
  for (const [k, q] of [[m, t], [m + h * 0.03, t * 0.5]]) {
    rule(ctx, k, w - k, k, q); rule(ctx, k, w - k, h - k - q, q);
    ctx.fillRect(k, k, q, h - 2 * k); ctx.fillRect(w - k - q, k, q, h - 2 * k);
  }
  ctx.textAlign = 'center';
  const inner = w - 2 * m - h * 0.2, lines = [...p.head, ...p.body];
  const px = Math.min(...lines.map((l) => fit(ctx, FAT, l, inner, h * (lines.length > 2 ? 0.2 : 0.26))));
  ctx.font = `400 ${px}px ${FAT}`;
  let y = h * (lines.length > 2 ? 0.31 : 0.38);
  for (const l of lines) { ctx.fillText(l, mid, y); y += px * 1.18; }
  const fp = h * 0.085;
  ctx.font = `700 ${fp}px ${ROMAN}`; ctx.fillText(p.foot, mid, h * 0.845);
  return 0;
}

function paintAlmanac(ctx, year, w, h) {
  const m = w * 0.06, mid = w / 2, inner = w - 2 * m;
  ctx.textAlign = 'center';
  const line = (face, weight, t, width, most, y) => { const px = fit(ctx, face, t, width, most, weight); ctx.font = `${weight} ${px}px ${face}`; ctx.fillText(t, mid, y); };
  line(headFace(year), 400, 'ALMANAC', inner * 0.92, h * 0.105, h * 0.13);
  line(ROMAN, 700, 'For the Year of Our Lord', inner * 0.7, h * 0.036, h * 0.176);
  line(headFace(year), 400, String(year), inner * 0.5, h * 0.09, h * 0.262);
  line(ROMAN, 700, yearLine(year), inner * 0.8, h * 0.03, h * 0.3);
  const top = h * 0.32;
  rule(ctx, m, w - m, top - h * 0.004, Math.max(1, h * 0.004));
  // the twelve months, three across, each day under its weekday
  const cw = inner / 3, ch = (h * 0.965 - top) / 4, s = ch / 9.1;
  for (let k = 0; k < 12; k++) {
    const x = m + (k % 3) * cw + cw * 0.05, y = top + Math.floor(k / 3) * ch, { days, first } = monthOf(year, k);
    const step = cw * 0.9 / 7, at = (c, r) => [x + (c + 0.5) * step, y + s * (2.45 + r * 1.06)];
    ctx.font = `700 ${s * 1.2}px ${ROMAN}`; ctx.fillText(MONTHS[k].toUpperCase(), x + cw * 0.45, y + s * 1.25);
    ctx.font = `700 ${s}px ${ROMAN}`;
    'SMTWTFS'.split('').forEach((d, c) => ctx.fillText(d, ...at(c, 0)));
    for (let d = 1; d <= days; d++) { const i = first + d - 1; ctx.fillText(String(d), ...at(i % 7, 1 + Math.floor(i / 7))); }
  }
  return 0.27;
}
