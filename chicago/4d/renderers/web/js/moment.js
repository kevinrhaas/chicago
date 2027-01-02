/** A shareable view contains only bounded scene state, never account or notebook data. */
import { FLY } from './travel-settings.js';
import { isFairDay } from './fair-calendar-1893.js';
import { DISTRICTS_1893, is1893 } from './districts-1893.js';
export const MOMENT_YEARS = Object.freeze(['1812', '1835', '1871', '1893', ...DISTRICTS_1893, '1904', '1933']);
const maxHeight = year => String(year) === '1871' ? 4500 : FLY.maxAltitude; // walker ceilings in main.js
// Small bounds only. The chapter engines and their data stay off the arrival path.
const CHAPTERS = {
  fire: ['1871-10-08T20:45', '1871-10-10T04:00'], // fire-clock.js CLOCK_FROM / CLOCK_TO
  after: ['1871-10-10T06:00', '1871-10-13T18:00'], // after-fire.js AFTER_FROM / AFTER_TO
};
export const PHOTO_EDGE = 1280;
const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/;
const SEASONS = ['spring', 'summer', 'fall', 'winter'];
const number = (v, min, max) => v !== null && v !== '' && Number.isFinite(Number(v))
  && Number(v) >= min && Number(v) <= max ? Number(v) : null;
const validDate = value => /^1[789]\d{2}-\d{2}-\d{2}$/.test(value ?? '')
  && Number.isFinite(Date.parse(`${value}T12:00:00Z`))
  && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;
const round = n => Math.round(n * 100) / 100;

/** Malformed coordinates reject the whole view; optional bad values are omitted. */
export function normalMoment(raw) {
  if (!raw || !MOMENT_YEARS.includes(String(raw.year))) return null;
  const e = number(raw.e, -100000, 100000), n = number(raw.n, -100000, 100000);
  if (e === null || n === null) return null;
  const bearing = number(raw.bearing, 0, 360), pitch = number(raw.pitch, -89, 89);
  const year = String(raw.year);
  const altitude = number(raw.altitude, 0, maxHeight(year));
  const hour = /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(raw.hour ?? '') ? raw.hour : null;
  const fair = is1893(year);
  // ?day= is the pre-load calendar selector. A later day choice wins over a stale link date.
  const day = fair && raw.via !== 'jump' && (isFairDay(raw.day) ? raw.day : isFairDay(raw.date) ? raw.date : null);
  const date = day || (!fair && validDate(raw.date) ? raw.date : null);
  const span = year === '1871' && raw.via !== 'jump' && ['fire', 'after'].includes(raw.chapter) && CHAPTERS[raw.chapter];
  const at = date && hour && date + 'T' + hour;
  return { date, year, e: round(e), n: round(n), bearing: round(bearing ?? 0),
    ...(day ? { day } : {}),
    ...(span && at && at >= span[0] && at <= span[1] ? { chapter: raw.chapter } : {}),
    pitch: round(pitch ?? 0), altitude: altitude === null ? null : round(altitude),
    season: SEASONS.includes(raw.season) ? raw.season : null,
    person: ID.test(raw.person ?? '') ? raw.person : null,
    structure: ID.test(raw.structure ?? '') ? raw.structure : null,
    hour,
    // T-3669: a Jump carries the year it left, so the far page can say what happened to
    // the ground; a shared link never has these keys at all.
    ...(raw.via === 'jump' ? { via: 'jump',
      from: MOMENT_YEARS.includes(String(raw.from)) && String(raw.from) !== String(raw.year) ? String(raw.from) : null } : {}) };
}
export function parseMoment(search) {
  try {
    const p = new URLSearchParams(search);
    if (p.get('moment') !== '1') return null;
    return normalMoment(Object.fromEntries(['date', 'day', 'chapter', 'year', 'e', 'n', 'bearing', 'pitch', 'altitude', 'season', 'person', 'structure', 'hour', 'via', 'from']
      .map(key => [key, p.get(key)])));
  } catch { return null; }
}
/** Keep the current source/preview/production path; discard unrelated query and fragment. */
export function momentLink(raw, href = globalThis.location?.href) {
  const m = normalMoment(raw);
  if (!m) return null;
  const url = new URL(href);
  if (!['http:', 'https:'].includes(url.protocol)) return null;
  url.search = ''; url.hash = '';
  url.searchParams.set('moment', '1');
  for (const [key, value] of Object.entries(m)) if (value !== null) url.searchParams.set(key, String(value));
  return url.href;
}
/** T-3669, same spot another year: the far year's page at the ground you stand on. Every
 * year shares one datum (data/datum.json), so the same local e/n is the same ground. Only
 * where you stand, which way you face, and the season and hour travel: a date, a person
 * or a building belongs to the year that holds them. The far page still validates the
 * spot against its own coverage and obstructions (momentFits / nearestOpen); nothing is
 * preloaded here. Returns the plain href when there is no usable pose. */
export function jumpHref(href, pose, { year, from } = {}) {
  const m = normalMoment({ e: pose?.e, n: pose?.n, bearing: pose?.bearing, pitch: pose?.pitch,
    altitude: Number.isFinite(pose?.altitude) && pose.altitude <= maxHeight(from)
      ? Math.min(pose.altitude, maxHeight(year)) : null, season: pose?.season, hour: pose?.hour,
    year: String(year), via: 'jump', from: String(from) });
  if (!m) return href;
  const q = new URLSearchParams({ moment: '1' });
  for (const key of ['year', 'e', 'n', 'bearing', 'pitch', 'altitude', 'season', 'hour', 'via', 'from'])
    if (m[key] != null) q.set(key, String(m[key]));
  return `${href.split(/[?#]/)[0]}?${q}`;
}
/** The nearest open ground to a spot the far year has built over or flooded: rings out to
 * `radius` metres, the closest free point first, inside the far year's coverage. A shared
 * link never moves; only a Jump asks for this. */
export function nearestOpen(e, n, { inBounds, blockedAt, radius = 24, step = 2, spokes = 16 } = {}) {
  if (inBounds?.(e, n) !== true) return null;
  const free = (x, y) => inBounds?.(x, y) === true && !blockedAt?.(x, y);
  if (free(e, n)) return { e, n, moved: 0 };
  for (let r = step; r <= radius; r += step) {
    for (let k = 0; k < spokes; k++) {
      const a = (2 * Math.PI * k) / spokes;
      const x = round(e + r * Math.sin(a)), y = round(n + r * Math.cos(a));
      if (free(x, y)) return { e: x, n: y, moved: r };
    }
  }
  return null;
}
/**
 * T-3854: set a moment's view down. The visitor stands at the spot FIRST, then the season
 * and the hour go on around them. Until T-3854 the stand waited on the whole season: in the
 * town (not on the Welcome) its regrown trees build a slice per frame, and in headless
 * Chromium that was 222 s with the visitor left at the start spot and no word said (a real
 * GPU frame is shorter, but the wait still grows with the frame). `season.set` puts the
 * look and its date on before its first await, so the hour that follows is read on the
 * moment's own day; the trees take the season in place. Resolves once the visitor stands
 * and the hour is lit, to `{ seasoned }`: the season's promise, already caught (true when it
 * went on whole), for a caller that wants the whole view (a still for a picture).
 */
export async function landMoment(m, { stand, season, hour, chapter } = {}) {
  stand();
  // The fire clock controls its own light and day. Stand still at the shared minute.
  if (m.chapter && chapter) {
    const opened = await chapter(m.chapter, m.date + 'T' + m.hour);
    if (opened) return { seasoned: Promise.resolve(true) };
  }
  let settled = Promise.resolve();
  // Called, not awaited, inside this turn: its synchronous part (the look, the date) is in
  // before the hour is solved.
  if (m.season && season) {
    try { settled = Promise.resolve(season(m.season, { transient: true, date: m.date ?? null })); }
    catch (error) { settled = Promise.reject(error); }
  }
  if (m.hour && hour) await hour(m.hour, { date: m.date ?? undefined, transient: true });
  // Wrapped: an async function returning the bare promise would make its caller wait on it.
  return { seasoned: settled.then(() => true, () => false), ...(m.chapter ? { chapterMissing: true } : {}) };
}
/** Scene coverage and the normal navigation obstruction map must both allow the view. */
export function momentFits(m, { year, inBounds, blockedAt } = {}) {
  return !!m && m.year === String(year) && inBounds?.(m.e, m.n) === true
    && (m.altitude !== null || !blockedAt?.(m.e, m.n));
}
export function photoSize(width, height, edge = PHOTO_EDGE) {
  if (!(width > 0 && height > 0)) throw new Error('The view is not ready.');
  const scale = Math.min(1, edge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
/** Copy during the rendered frame, before WebGL clears it. No extra GPU target is kept. */
export function stampMoment(canvas, metadata, { doc = globalThis.document } = {}) {
  const footer = 106;
  const size = photoSize(canvas.width, canvas.height, PHOTO_EDGE - footer);
  const out = doc.createElement('canvas');
  out.width = size.width; out.height = size.height + footer;
  const ctx = out.getContext('2d');
  if (!ctx) throw new Error('Your browser could not save this view.');
  ctx.drawImage(canvas, 0, 0, size.width, size.height);
  ctx.fillStyle = '#17232a'; ctx.fillRect(0, size.height, out.width, footer);
  ctx.fillStyle = '#ffffff';
  const font = Math.max(11, Math.min(18, size.width / 35));
  const line = (text, row, bold = false) => {
    ctx.font = `${bold ? '600 ' : ''}${font}px sans-serif`;
    let value = String(text ?? '').replace(/[\r\n]+/g, ' ');
    const width = out.width - 24;
    if (ctx.measureText(value).width > width) {
      // Full citations can be thousands of characters. Bound text-layout calls
      // inside the render frame; the returned photo keeps the complete metadata.
      const chars = Array.from(value);
      let low = 0, high = chars.length - 1;
      while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        if (ctx.measureText(`${chars.slice(0, mid).join('')}…`).width <= width) low = mid;
        else high = mid - 1;
      }
      value = low ? `${chars.slice(0, low).join('')}…` : ctx.measureText('…').width <= width ? '…' : '';
    }
    ctx.fillText(value, 12, size.height + 24 + row * 24);
  };
  line(`4D Chicago · ${metadata.yearLabel ?? metadata.year} · ${metadata.place}`, 0, true);
  line([metadata.date, metadata.season, metadata.hour, metadata.personName].filter(Boolean).join(' · '), 1);
  const sources = metadata.sources ?? [];
  line(sources.length ? `Sources for ${metadata.sourceSubject || 'selected place'}: ${sources.map(s => s.title).join('; ')}`
    : 'Reconstructed view · Open cards in the town to read their sources.', 2);
  line('A reconstruction, not a historical photograph.', 3);
  return new Promise((resolve, reject) => {
    try { out.toBlob(blob => {
      // Release the temporary full-size raster after the encoder has finished.
      out.width = 1; out.height = 1;
      if (blob) resolve({ ...metadata, blob }); else reject(new Error('Your browser could not save this view.'));
    }, 'image/png'); } catch (error) { out.width = 1; out.height = 1; reject(error); }
  });
}
