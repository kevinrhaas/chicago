/**
 * speak_numbers.mjs — numbers written as an American of the period would say them aloud, for the
 * words sent to the voice (tools/narrate_jaunts.mjs). The panel keeps the figures.
 *
 * The owner, 2026-12-07: "for john he says 1-800 prarire avenue and he would likely have said
 * eighteen-hundred prarie avenue i think? and he says 1 december, would he not have said december
 * first? that is something we need to fix overall". The voice model reads a bare "1800" before a
 * name as a telephone prefix and "1 December" as a count. So, before voicing:
 *
 *   house numbers and years    1800 Prairie -> eighteen hundred Prairie; 1801 -> eighteen oh one;
 *                              1904 -> nineteen oh four; 2115 -> twenty-one fifteen; 225 East
 *                              Eighteenth Street -> two twenty-five East Eighteenth Street
 *   decades                    1880s -> eighteen eighties; 1800s -> eighteen hundreds
 *   dates                      1 December 1887 -> December first, eighteen eighty-seven;
 *                              December 16, 1904 -> December sixteenth, nineteen oh four;
 *                              16 August -> August sixteenth
 *   ordinals                   18th Street -> eighteenth Street; the 15th -> the fifteenth
 *   No. 137                    number one thirty-seven
 *
 * A four-figure number that counts something (1500 men, 1200 feet) is left as it is: the voice
 * reads a count well. Audio tags in square brackets are never touched. Pure; imports nothing,
 * so the narration workflow's sparse checkout needs only this file.
 */

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven',
  'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September',
  'October', 'November', 'December'];
const MONTH = MONTHS.join('|');

/** 0..999,999 in words: 21 -> twenty-one, 137 -> one hundred thirty-seven. */
export function cardinal(n) {
  n = Math.floor(Number(n));
  if (!Number.isFinite(n) || n < 0) return String(n);
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : '');
  if (n < 1000) return `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` ${cardinal(n % 100)}` : ''}`;
  if (n < 1e6) return `${cardinal(Math.floor(n / 1000))} thousand${n % 1000 ? ` ${cardinal(n % 1000)}` : ''}`;
  return String(n);
}

/** 1..99 as an ordinal: 1 -> first, 21 -> twenty-first, 30 -> thirtieth. */
export function ordinal(n) {
  n = Math.floor(Number(n));
  const IRREGULAR = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
  const words = cardinal(n), parts = words.split(/([ -])/), last = parts.pop();
  const said = IRREGULAR[last] ?? (last.endsWith('y') ? `${last.slice(0, -1)}ieth` : `${last}th`);
  return [...parts, said].join('');
}

/** Two figures at a time, as a year or a house number is said: 1800 -> eighteen hundred, 1801 ->
 *  eighteen oh one, 1904 -> nineteen oh four, 2115 -> twenty-one fifteen, 2000 -> two thousand,
 *  2007 -> two thousand seven, 225 -> two twenty-five, 100 -> one hundred, 205 -> two oh five. */
export function paired(n) {
  n = Math.floor(Number(n));
  if (!Number.isFinite(n) || n < 0) return String(n);
  if (n < 100) return cardinal(n);
  if (n < 1000) {
    const hi = Math.floor(n / 100), lo = n % 100;
    return lo === 0 ? `${ONES[hi]} hundred` : `${ONES[hi]} ${lo < 10 ? `oh ${ONES[lo]}` : cardinal(lo)}`;
  }
  if (n < 10000) {
    const hi = Math.floor(n / 100), lo = n % 100;
    if (n % 1000 === 0) return `${cardinal(n / 1000)} thousand`;
    if (hi % 10 === 0 && lo < 10) return `${cardinal(n / 1000 | 0)} thousand ${ONES[lo]}`; // 2007, 1005
    return `${cardinal(hi)} ${lo === 0 ? 'hundred' : lo < 10 ? `oh ${ONES[lo]}` : cardinal(lo)}`;
  }
  return String(n);
}

/** A decade or century as said: 1880 -> eighteen eighties, 1800 -> eighteen hundreds. */
export function decade(n) {
  const said = paired(n);
  if (said.endsWith('hundred')) return `${said}s`;
  return said.replace(/(\S+)$/, (w) => (w.endsWith('y') ? `${w.slice(0, -1)}ies` : `${w}s`));
}

// The words that may follow a year or a house number (In 1834 the town; 1800 Prairie). Any
// other lowercase word after a four-figure number makes it a count (1500 men), left as it is.
const AFTER_YEAR = new Set(`a an and as at but by did during for from had has have he her his i in into is it its
  of on or our she so than that the their then there these they this those till to until up was we were when
  where which while who whose with would you`.split(/\s+/).filter(Boolean));
const STREET = /^(?:(?:East|West|North|South|E\.|W\.|N\.|S\.)\s+)?(?:[A-Z][a-z]+\s+)?(?:Street|St\.?|Avenue|Ave\.?|Place|Court|Boulevard|Road|Row|Drive|Lane|Terrace|Way)\b/;

/** `text` with its figures written as they are said (see the file's head). Square-bracketed audio
 *  tags pass through untouched. */
export function speakNumbers(text) {
  return String(text ?? '').split(/(\[[^\]]*\])/).map((part, i) => (i % 2 ? part : speakPart(part))).join('');
}

function speakPart(s) {
  // Dates, day first: "1 December 1887" -> "December first, eighteen eighty-seven"; "16 August" -> "August sixteenth".
  s = s.replace(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH})\\b(,?\\s+(\\d{4})\\b(?![,.]?\\d))?`, 'g'),
    (m, d, mo, _y, y) => (+d >= 1 && +d <= 31 ? `${mo} ${ordinal(+d)}${y ? `, ${paired(+y)}` : ''}` : m));
  // Month first: "December 16, 1904" -> "December sixteenth, nineteen oh four"; "August 17" -> "August seventeenth".
  s = s.replace(new RegExp(`\\b(${MONTH})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?![,.]?\\d)(?!:)(,?\\s+(\\d{4})\\b(?![,.]?\\d))?`, 'g'),
    (m, mo, d, _y, y) => (+d >= 1 && +d <= 31 ? `${mo} ${ordinal(+d)}${y ? `, ${paired(+y)}` : ''}` : m));
  // Ordinals: "18th" -> "eighteenth".
  s = s.replace(/\b(\d{1,2})(st|nd|rd|th)\b/g, (m, d) => ordinal(+d));
  // "No. 137" -> "number one thirty-seven".
  s = s.replace(/\bNo\.\s+(\d{1,4})\b(?![,.]?\d)/g, (m, d) => `number ${paired(+d)}`);
  // Decades and centuries: "1880s", "1800s" (and "1880's").
  s = s.replace(/(?<![\d$£,.])\b(1[0-9]\d0|20[0-9]0)'?s\b/g, (m, y) => decade(+y));
  // A house number of two or three figures before a street: "225 East Eighteenth Street".
  s = s.replace(/(?<![\d$£,.:])\b(\d{3})\s+(?=\S)/g, (m, d, at, all) => (STREET.test(all.slice(at + m.length)) ? `${paired(+d)} ` : m));
  // Four figures: a year or a house number, unless a count follows (1500 men).
  s = s.replace(/(?<![\d$£,.:\-/])\b(\d{4})\b(?![,.]\d|[\-/:%]\d|\d)/g, (m, d, at, all) => {
    const n = +d;
    if (n < 1000) return m;
    const next = /^\s+([A-Za-z][\w'’-]*)/.exec(all.slice(at + m.length))?.[1];
    if (next && /^[a-z]/.test(next) && !AFTER_YEAR.has(next.toLowerCase())) return m;
    return paired(n);
  });
  return s;
}

// The two misreadings the owner heard (2026-12-07): a house number before its street ("1800
// Prairie" read as a telephone prefix) and a day before its month ("1 December"). Years on their
// own the voice already says as years, so clips with only those are not worth voicing again.
const STREET_NAMES = 'Prairie|Calumet|Michigan|Wabash|Indiana|State|Dearborn|Clark|LaSalle|Lake|Kinzie|Rush|Cass|Pine|Ontario|Erie|Huron|Superior|Wells|Franklin|Market|Canal|Halsted|Randolph|Madison|Monroe|Adams|Jackson|Harrison|Polk|Washington|Water|South|North|East|West|Cottage|Ellis|Drexel|Grand|Archer|Ashland|Wolcott|Taylor';
const ADDRESS = new RegExp(`(?<![\\d$,.])\\b\\d{3,4}\\s+(?:(?:${STREET_NAMES})\\b|[A-Z][a-z]+\\s+(?:Street|Avenue|St\\.?|Ave\\.?|Place|Court)\\b)`);
const DAY_FIRST = new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${MONTH})\\b`);
/** Whether `text` has a figure the voice misreads: a house number before its street, or a day
 *  before its month. */
export function misreadNumbers(text) {
  const plain = String(text ?? '').replace(/\[[^\]]*\]/g, ' ');
  return ADDRESS.test(plain) || DAY_FIRST.test(plain);
}
