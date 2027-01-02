/** Destination-scoped arrival copy. Historical cards cite the existing research layer. */
import { EARLY_ENTRIES } from './loading-early.js';
import { t, LANG } from './strings/index.js';
import './strings/arrival.js';
import { districtName1893 } from './districts-1893.js';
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
// One fact per early loading phase. Use the district ID so downtown never
// shows a Midway location as its starting point.
const arrivals = {
  '1812': [
    ['The barracks faced a courtyard inside the fort.', 'Los cuarteles daban a un patio dentro del fuerte.', 'quaife_1913', 'Quaife, 1913', 'VI'],
    ['Orders to leave the fort arrived on August 9.', 'La orden de abandonar el fuerte llegó el 9 de agosto.', 'quaife_1913', 'Heald, 1812', 'Quaife, Appendix III'],
    ['Look for the gate that opens toward the river.', 'Busca la puerta que da al río.'],
  ],
  '1871': [
    ['Until about 1868, most wholesalers worked between Lake Street and the river.', 'Hasta cerca de 1868, la mayoría de los mayoristas trabajaban entre Lake Street y el río.', 'colbert_chamberlin_1871_great_conflagration', 'Colbert & Chamberlin', '137–138'],
    ['George Pullman helped lift buildings to the new street level.', 'George Pullman ayudó a levantar edificios hasta el nuevo nivel de la calle.', 'colbert_chamberlin_1871_great_conflagration', 'Colbert & Chamberlin', '97–98'],
    ['Find the courthouse and look for its tower.', 'Busca el palacio de justicia y fíjate en su torre.'],
  ],
  '1893': [
    ['The Ferris Wheel was number 15 on the Midway map.', 'La rueda de Ferris tenía el número 15 en el mapa del Midway.', 'union_news_jackson_park_1893', 'Union News, 1893', '15'],
    ['The Street in Cairo exhibit stood north of the wheel.', 'La exposición Una calle de El Cairo quedaba al norte de la rueda.', 'raymond_whitcomb_jackson_park_1893', 'Raymond & Whitcomb', 'Midway'],
    ['Follow the Midway east toward Jackson Park.', 'Sigue el Midway hacia el este hasta Jackson Park.'],
  ],
  '1893_downtown': [
    ['Five cents bought a ride from Congress Street to the fair.', 'Con cinco centavos se podía ir de Congress Street a la feria.', 'rand_mcnally_1893_alley_elevated', 'Rand McNally, 1893', '45'],
    ['Cable cars ran along State Street and Wabash Avenue.', 'Los tranvías de cable recorrían State Street y Wabash Avenue.', 'rand_mcnally_1893_downtown_transport', 'Rand McNally, 1893', '44–45'],
    ['Look up to find the elevated tracks near Congress Street.', 'Mira hacia arriba para ver las vías elevadas cerca de Congress Street.'],
  ],
  '1893_englewood': [
    ['H. H. Holmes added a third floor in 1892 and said it would be a hotel for the fair.', 'H. H. Holmes añadió un tercer piso en 1892 y dijo que sería un hotel para la feria.', 'chicago_tribune_1893_03_31_holmes_hotel', 'Chicago Tribune, 1893', '31 March 1893'],
    ['An insurance map drew every shop and house on these blocks.', 'Un mapa de seguros dibujó cada tienda y cada casa de estas manzanas.', 'sanborn_1895_englewood_volume15', 'Sanborn, 1895', 'Volume 15'],
    ['Look for the trains that crossed 63rd Street at Wallace.', 'Busca las vías que cruzaban la calle 63 junto a Wallace.'],
  ],
  '1893_ashland': [
    ['Mayor Carter Harrison lived at 231 Ashland Boulevard.', 'El alcalde Carter Harrison vivía en el 231 del bulevar Ashland.', 'inter_ocean_1893_10_29_harrison_plan', 'Inter Ocean, 1893', '29 October 1893'],
    ['Photographs show an iron fence and a horse block with his name.', 'Las fotografías muestran una verja de hierro y un apeadero con su nombre.', 'chicagology_harrison_residence_photo', 'Harrison residence photograph', 'front view'],
    ['Look for the glass room on top of the mayor’s house.', 'Busca el mirador en lo alto de la casa del alcalde.'],
  ],
  '1893_stock_yards': [
    ['An atlas of 1891 mapped the pens, lanes and raised drives.', 'Un atlas de 1891 trazó los corrales, los pasillos y las rampas elevadas.', 'rascher_1891_stock_yards_atlas', 'Rascher, 1891', 'Stock Yards atlas'],
    ['The stone gate still stands at Exchange Avenue.', 'La puerta de piedra sigue en pie en Exchange Avenue.', 'habs_il_1219a_union_stock_gate', 'HABS IL-1219-A', 'Union Stock Yard Gate'],
    ['Look up for the carved steer over the arch.', 'Mira hacia arriba: hay un buey tallado sobre el arco.'],
  ],
  '1893_north_side': [
    ['The new Criminal Court was drawn for The Inland Architect in March 1893.', 'El nuevo tribunal penal apareció dibujado en The Inland Architect en marzo de 1893.', 'inland_architect_1893_criminal_court', 'Inland Architect, 1893', 'March 1893'],
    ['The cornerstone also names the market hall and the court that stood here before.', 'La piedra angular nombra también el mercado y el tribunal que hubo aquí antes.', 'nrhp_cook_county_criminal_court_nomination', 'National Register nomination', 'Item 7'],
    ['Walk round to Illinois Street for the barred windows of the jail.', 'Da la vuelta hasta Illinois Street para ver las ventanas enrejadas de la cárcel.'],
  ],
  '1933': [
    ['The Field Museum stood west of the north entrance.', 'El Museo Field quedaba al oeste de la entrada norte.', 'sanborn_1933_century_progress', 'Sanborn, 1933', '1'],
    ['White signs helped fair visitors find their way.', 'Los letreros blancos orientaban a los visitantes de la feria.', 'century_progress_visitor_guide_june_1933', 'Visitor Guide, 1933', '9'],
    ['Look across the lagoon for Northerly Island.', 'Busca Northerly Island al otro lado de la laguna.'],
  ],
};
function loadingCards(scene, year, es) {
  const facts = Object.hasOwn(arrivals, scene) ? arrivals[scene] : [];
  return ['assess', 'collect', 'prepare', 'resolve'].map((phase, index) => {
    const [en, spanish, source, source_label, locator] = facts[index] || [];
    return { id: `scene_${scene}_${phase}`, phase, kind: source ? 'fact' : 'operational',
      text: (es ? spanish : en) || t('arrival.preparing', { year }), weight: 1, min_dwell_ms: 2400,
      ...(source ? { source_ids: [source], source_label, locator } : {}) };
  });
}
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
  const fair = year === 1893 ? districtName1893(value) ?? 'fair' : year === 1933 ? 'century' : null;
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
      loadingCards(value, year, es),
  };
}
