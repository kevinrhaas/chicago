// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * train-words-es.js — the 1871 trains named in Spanish (T-4170, the leftover L4 of T-3945: "In Spanish,
 * the timetable's train names stay in English").
 *
 * A train's name is put together from its time-table row ("the 4:30 p.m. Michigan Central express for
 * Detroit": train-ride-1871.js trainWords, trains-1871.js serviceWords), so no string table can hold
 * it whole, and the page's Spanish (strings/es/patterns.js) translates the line round it ("Aboard
 * {v1}") and left the name as it came. Here the same row is named in Spanish word for word. The
 * roads' and towns' own names stay as they were (proper names, as on the cars' letter boards).
 */

/** "4:15 p. m." from minutes past midnight. */
export function clockWordsEs(min) {
  if (!Number.isFinite(min)) return '';
  const m = Math.round(min) % 1440, h = Math.floor(m / 60), mm = m % 60;
  return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}
/** "a la 1:05" / "a las 4:15": the article the hour takes. */
const atHour = (min) => `${(((Math.floor((Math.round(min) % 1440) / 60) + 11) % 12) + 1) === 1 ? 'a la' : 'a las'} ${clockWordsEs(min)}`;
const ofHour = (min) => `${(((Math.floor((Math.round(min) % 1440) / 60) + 11) % 12) + 1) === 1 ? 'de la' : 'de las'} ${clockWordsEs(min)}`;

/** A time-table kind in Spanish, with its article: [article, noun]. */
export function kindEs(kind) {
  switch (kind) {
    case 'express': return ['el', 'expreso'];
    case 'mail': return ['el', 'tren correo'];
    case 'accommodation': return ['el', 'tren local'];
    case 'suburban': return ['el', 'tren suburbano'];
    case 'freight': return ['el', 'tren de carga'];
    default: return ['el', 'tren'];
  }
}

/**
 * A trip in Spanish.
 * @param {object} o  dir 'out'|'in', kind, t (minutes past midnight), road (its short name), bound
 *   (the town it runs to or from, or null), local (a switching engine), short (the phone's few words)
 */
export function tripWordsEs({ dir, kind, t, road = '', bound = null, local = false, short = false }) {
  if (local) return road ? `la locomotora de maniobras del ${road}` : 'la locomotora de maniobras';
  const [art, noun] = kindEs(kind);
  if (short) return dir === 'out' ? `${art} ${noun} ${ofHour(t)}` : `${art} ${noun} que llega ${atHour(t)}`;
  const of = road ? ` del ${road}` : '';
  if (kind === 'freight') return dir === 'out' ? `${art} ${noun}${of} ${ofHour(t)}` : `${art} ${noun}${of} que llega ${atHour(t)}`;
  return dir === 'out' ? `${art} ${noun}${of} ${ofHour(t)}${bound ? ` a ${bound}` : ''}`
    : `${art} ${noun}${of}${bound ? ` desde ${bound}` : ''}, que llega ${atHour(t)}`;
}

/** A car standing in a yard: "un coche del Michigan Central en el patio". */
export function yardCarEs(road, loco, inYard = true) {
  return `${loco ? 'una locomotora' : 'un coche'} del ${road}${inYard ? ' en el patio' : ''}`;
}
