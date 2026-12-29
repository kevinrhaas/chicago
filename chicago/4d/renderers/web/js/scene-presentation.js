/** Destination-scoped arrival copy. Historical cards cite the existing research layer. */
import { EARLY_ENTRIES } from './loading-early.js';
import { t, LANG } from './strings/index.js';
import './strings/arrival.js';
export function arrivalTitles(year) {
  return Array.from({ length: 8 }, (_, i) => t(`arrival.title.${i}`, { year }));
}
const glessnerSource = 'glessner_story_of_a_house_1923';
const prairieCards = [
  ['assess', 'source', 'Reading Glessner’s account of the house’s construction', glessnerSource, 'HABS data pages 13–15'],
  ['assess', 'fact', 'The Glessner family moved into the house in December 1887', 'habs_glessner_house_il_1015_data_pages', 'Data page 1'],
  ['collect', 'fact', 'The house was built with unglazed red roof tiles', glessnerSource, 'HABS data pages 13–15'],
  ['collect', 'build', 'Resolving the Glessner House exterior for 1904'],
  ['prepare', 'fact', 'The service entrance was through the great arch on Eighteenth Street', glessnerSource, 'HABS data page 15'],
  ['prepare', 'operational', 'Preparing the Prairie Avenue scene'],
  ['resolve', 'fact', 'The narrow north windows lit corridors along Eighteenth Street', glessnerSource, 'HABS data pages 13–15'],
  ['resolve', 'operational', 'Finding your starting place at Prairie and Eighteenth'],
].map(([phase, kind, text, source, locator], i) => ({ id: `prairie_1904_${i}`, phase, kind, text,
  weight: 1, min_dwell_ms: 2400, ...(source ? { source_ids: [source], locator } : {}) }));
export function civilYearFromSceneId(value) {
  const match = /^(\d{4})(?:_[a-z0-9]+(?:[-_][a-z0-9]+)*)?$/i.exec(String(value));
  return match ? Number(match[1]) : null;
}
export function scenePresentation(value, targetDate) {
  const year = civilYearFromSceneId(value) ?? 1835;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(targetDate || '') ? targetDate : null;
  const summer = date ? ['06', '07', '08'].includes(date.slice(5, 7)) : [1835, 1904].includes(year);
  // Gap analysis item 15: the place, season and date said in the visitor's language.
  const es = LANG === 'es';
  const when = es ? `${summer ? 'verano de ' : ''}${year}` : `${summer ? 'summer ' : ''}${year}`;
  const dated = date ? new Intl.DateTimeFormat(es ? 'es' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`)) : when;
  // T-2613: where the Navigator lands, said the same way on its Home, in its ARRIVED
  // stamp and in the line a screen reader hears.
  const fair = year === 1893 ? (value === '1893_downtown' ? 'downtown' : 'fair') : year === 1933 ? 'century' : null;
  const place = fair ? t(`arrival.place.${fair}`) : es
    ? (year === 1904 ? 'Prairie Avenue' : year === 1812 ? 'el fuerte Dearborn' : year === 1871 ? 'el Gran Incendio' : 'Chicago')
    : (year === 1904 ? 'Prairie Avenue' : year === 1812 ? 'Fort Dearborn' : year === 1871 ? 'The Great Fire' : 'Chicago');
  const where = es ? `en ${place}` : year === 1904 ? `on ${place}` : year === 1812 ? `at ${place}` : `in ${place}`;
  return { year, place,
    arrivalLine: t('arrival.arrived', { when }),
    // Kevin 2026-12-07: 1871 is named The Great Fire (the launch page's name for it); its Home
    // says the name, then where and when, not "You're in The Great Fire".
    welcomeTitle: fair ? t('arrival.welcome.title.fair', { place, when }) : year === 1871 ? t('arrival.welcome.title.1871', { place, when }) : t('arrival.welcome.title', { where, when }),
    announce: t('arrival.announce', { place, dated }),
    stamp: t('arrival.stamp', { date: date ? date.replace(/-/g, '.') : year }),
    eyebrow: t(`arrival.eyebrow.${[1812, 1835, 1871, 1893, 1904, 1933].includes(year) ? year : 'other'}`),
    intro: fair ? t(`arrival.intro.${fair}`, { place, dated }) : t(year === 1871 ? 'arrival.intro.1871' : 'arrival.intro', { place: year === 1871 ? 'Chicago' : place, dated }),
    entries: year === 1835 ? EARLY_ENTRIES : year === 1904 ? prairieCards :
      ['assess', 'collect', 'prepare', 'resolve'].map(phase => ({ id: `scene_${year}_${phase}`, phase,
        kind: 'operational', text: t('arrival.preparing', { year }), weight: 1, min_dwell_ms: 2400 })),
  };
}
