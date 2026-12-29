// SPDX-License-Identifier: GPL-3.0-or-later
// Reading prompts, deliberately separate from peopleDirectory and all named people.
// A source backs the answer. The role, question and chosen view are interpretation.
import { LANG } from './strings/index.js';
export const words = (en, es) => LANG === 'es' ? es : en;
export const roleNote = words(
  'These roles are reconstructed. The sources describe the places and work. They do not identify anyone here.',
  'Recreamos estos papeles. Las fuentes describen los lugares y el trabajo. No identifican a nadie aquí.');

function source(id, title, url) { return { id, title, url }; }
const report = source('higinbotham_1898_fair_report', 'Higinbotham (1898)', 'https://archive.org/details/reportofpresiden00worluoft');
const directory = source('official_directory_columbian_1893', 'Official Directory (1893)', 'https://archive.org/details/officialdirector00worl');
const flinn = source('flinn_1893_official_guide', 'Flinn, Official Guide (1893)', 'https://archive.org/details/officialguidetow00flin');
const rand = id => source(id, 'Rand McNally (1893)', 'https://archive.org/details/randmcnallycosbi00lawr');
const transit = rand('rand_mcnally_1893_downtown_transport');
const bartley = source('century_progress_visitor_guide_june_1933', 'E. Ross Bartley (1933)', 'https://www.lib.uchicago.edu/ead/pdf/century0515.pdf#page=8');
const official = source('century_of_progress_1933_official_guide', 'Official Guide (1933)', 'https://archive.org/details/officialguideboo00centu');
const billboard = source('billboard_midway_june_1933', 'Billboard (1933-06-03)', 'https://archive.org/details/sim_billboard_1933-06-03_45_22/page/n60/mode/1up');

function role(key, anchor, places, source, pages, en, es) {
  const [title, question, answer, view] = words(en, es);
  const cite = pages === 'PLAN' ? source.title + words(', map', ', plano') : source.title + ', ' + (pages.includes('–') ? 'pp. ' : 'p. ') + pages;
  const url = source.url.includes('archive.org') && source !== billboard && pages !== 'PLAN'
    ? source.url + '/page/' + pages.split('–')[0] + '/mode/1up' : source.url;
  return { key, anchor, places, source: source.id, cite, url, title, question, answer, view };
}

// Places suggest a reading in Inspect. They are never used to seat a person at an address.
export const roles = {
  '1893': [
    role('visitor', 'grand_basin_west_bank', ['agriculture_hall', 'administration_building_1893'], report, '384',
      ['Fair visitor', 'Could you stay after dark?', 'From June 21 the gates opened at eight in the morning. Visitors could stay on the grounds until eleven at night.', 'Grand Basin'],
      ['Visitante de la feria', '¿Podías quedarte al anochecer?', 'Desde el 21 de junio las puertas abrían a las ocho de la mañana. Se podía estar en el recinto hasta las once de la noche.', 'Gran Estanque']),
    role('ticket', 'jaunt_ferris_wheel_site', ['midway_15'], report, '88–91',
      ['Ticket seller', 'How long would a ride take?', 'A trip on the Ferris Wheel lasted about 25 minutes. The wheel made two full turns.', 'Ferris Wheel'],
      ['Vendedor de boletos', '¿Cuánto duraba el viaje?', 'Un viaje en la rueda de Ferris duraba unos 25 minutos. La rueda daba dos vueltas completas.', 'Rueda de Ferris']),
    role('gate', 'midway_at_woodlawn', ['midway_18', 'midway_8'], source('raymond_whitcomb_jackson_park_1893', 'Raymond & Whitcomb (1893)', 'https://www.lib.uchicago.edu/e/collections/maps/chi1890/G4104-C6-2W95-1893-R2.html'), 'PLAN',
      ['Gate attendant', 'Which side of the Midway was the German Village on?', 'East of Woodlawn Avenue, the German Village stood on the north side. The Turkish Village was across the walk to the south.', 'Midway at Woodlawn'],
      ['Portero', '¿En qué lado del Midway estaba la aldea alemana?', 'Al este de la avenida Woodlawn, la aldea alemana quedaba al norte. Al otro lado del paseo, al sur, estaba la aldea turca.', 'Midway y Woodlawn']),
    role('service', 'jaunt_ferris_wheel_site', [], report, '88–91',
      ['Ride attendant', 'Was every ride a success?', 'The Barre Sliding Railway failed. The fair report lists another ride, the Ice Railway, with 875 feet of track.', 'Midway rides'],
      ['Encargado de atracciones', '¿Tuvieron éxito todas las atracciones?', 'El ferrocarril deslizante Barre fracasó. El informe cita otra atracción, el ferrocarril de hielo, con 875 pies de vía.', 'Atracciones del Midway']),
    role('refreshments', 'grand_basin_west_bank', [], report, '478',
      ['Refreshment seller', 'Which café appears in the fair’s accounts?', 'The report lists the Vienna Café among the businesses at the fair.', 'Grand Basin'],
      ['Vendedora de refrigerios', '¿Qué café figura en las cuentas de la feria?', 'El informe incluye el Café de Viena entre los negocios de la feria.', 'Gran Estanque']),
    role('grounds', 'midway_at_woodlawn', [], directory, '183–184',
      ['Grounds worker', 'Where could people eat a packed lunch?', 'The fair’s Public Comfort service provided lunch tables.', 'Midway'],
      ['Personal de limpieza', '¿Dónde se podía comer comida traída de casa?', 'El servicio de atención al público ofrecía mesas para comer.', 'Midway']),
    role('chair-attendant', 'jaunt_peristyle_water_gate_bank', [], flinn, '21',
      ['Rolling chair guide', 'What did a guide add to the price?', 'A rolling chair cost 40 cents an hour. With a guide to push it, the price rose to 75 cents.', 'Water Gate'],
      ['Guía de silla de ruedas', '¿Cuánto más costaba el guía?', 'Alquilar una silla de ruedas costaba 40 centavos la hora. Con un guía que la empujara, subía a 75 centavos.', 'Puerta del Agua']),
  ],
  '1893_downtown': [
    role('passenger', 'congress_alley_elevated_approach', ['congress_alley_elevated_terminal'], rand('rand_mcnally_1893_alley_elevated'), '45',
      ['Fair passenger', 'What would you pay to reach the fair?', 'Five cents bought a trip on the elevated train from Congress Street to Jackson Park.', 'Congress Street terminal'],
      ['Pasajero de la feria', '¿Cuánto costaba llegar a la feria?', 'Por cinco centavos se viajaba en el tren elevado desde la calle Congress hasta Jackson Park.', 'Terminal de Congress']),
    role('conductor', 'state_cable', [], transit, '44–45',
      ['Cable car conductor', 'Which other street did this line use?', 'One South Side cable route ran along both State Street and Wabash Avenue downtown.', 'State Street'],
      ['Revisor del tranvía', '¿Por qué otra calle pasaba esta línea?', 'Una ruta de tranvías por cable del sur recorría la calle State y la avenida Wabash en el centro.', 'Calle State']),
    role('sightseer', 'prairie_1800', ['glessner_house', 'pullman_house_1729_prairie', 'keith_house_1808_prairie'], rand('rand_mcnally_1893_guide_prairie_avenue_text'), '232–235',
      ['Prairie Avenue sightseer', 'Which house could you find with a guidebook?', 'The guide describes the Pullman home on its drive down Prairie Avenue. The tour ends at 22nd Street.', 'Prairie Avenue'],
      ['Turista en la avenida Prairie', '¿Qué casa podías encontrar con una guía?', 'La guía describe la casa de Pullman durante el paseo por la avenida Prairie. El recorrido termina en la calle 22.', 'Avenida Prairie']),
    role('boatman', 'south_water_michigan', [], transit, '158–159',
      ['River worker', 'How did boats get help on the river?', 'The guide describes tugboats at work near the mouth of the Chicago River.', 'South Water Street'],
      ['Trabajador del río', '¿Qué ayuda recibían los barcos en el río?', 'La guía describe remolcadores cerca de la desembocadura del río Chicago.', 'Calle South Water']),
  ],
  '1933': [
    role('visitor', 'start_avenue_of_flags', [], bartley, '9',
      ['Fair visitor', 'What color signs helped you find your way?', 'White signs gave directions along the main streets of the fair.', 'Avenue of Flags'],
      ['Visitante de la feria', '¿De qué color eran los letreros que te orientaban?', 'Los letreros blancos indicaban el camino en las calles principales de la feria.', 'Avenida de las Banderas']),
    role('ticket', 'start_north_entrance', ['field_museum_natural_history', 'john_g_shedd_aquarium'], official, '43–44',
      ['Ticket seller', 'Which museum helped you find the North Entrance?', 'The Field Museum stood just west of the North Entrance. The Shedd Aquarium was nearby.', 'North Entrance'],
      ['Vendedor de boletos', '¿Qué museo ayudaba a encontrar la entrada norte?', 'El Museo Field quedaba justo al oeste de la entrada norte. El Acuario Shedd estaba cerca.', 'Entrada norte']),
    role('usher', 'mainland_lagoon_bank', ['sky_ride_1933'], bartley, '8–9',
      ['Usher', 'Where could walkers cross at the south end?', 'The visitor guide marks the Venetian Bridge at the south end of Northerly Island.', 'Lagoon'],
      ['Acomodador', '¿Dónde se podía cruzar a pie en el extremo sur?', 'La guía señala el puente Veneciano en el extremo sur de Northerly Island.', 'Laguna']),
    role('police', 'jaunt_hall_of_science_court', ['hall_of_science_1933'], bartley, '8',
      ['Fair police officer', 'Where could an injured visitor get help?', 'The Hall of Science had an emergency hospital. Ambulances were available day and night.', 'Hall of Science'],
      ['Agente de la feria', '¿Dónde podían atender a un visitante herido?', 'El Palacio de la Ciencia tenía un hospital de urgencias. Había ambulancias de día y de noche.', 'Palacio de la Ciencia']),
    role('guide', 'start_north_entrance', ['gate_23rd_1933', 'south_entrance'], bartley, '8–9',
      ['Fair guide', 'Which street used to be called 12th Street?', 'Roosevelt Road was once 12th Street.', 'North Entrance'],
      ['Guía de la feria', '¿Qué calle se llamaba antes calle 12?', 'Roosevelt Road era la calle 12.', 'Entrada norte']),
    role('grounds', 'start_avenue_of_flags', [], bartley, '8',
      ['Grounds worker', 'How could a visitor help keep the paths clean?', 'The fair put waste cans across the grounds.', 'Avenue of Flags'],
      ['Personal de limpieza', '¿Cómo podían los visitantes mantener limpios los caminos?', 'Había botes de basura por todo el recinto.', 'Avenida de las Banderas']),
    role('vendor', 'mainland_lagoon_bank', ['ride_booths', 'midway_show_fronts'], billboard, '61',
      ['Midway vendor', 'What else could a visitor do besides ride the rides?', 'Billboard describes an archery course at the Seminole show and a high dive by Jack Kelley.', 'Lagoon'],
      ['Vendedor del Midway', '¿Qué más podía hacer un visitante además de subir a los juegos?', 'Billboard menciona un campo de tiro con arco en el espectáculo seminola y un salto de altura al agua de Jack Kelley.', 'Laguna']),
    role('waiter', 'start_avenue_of_flags', ['fishers_restaurant'], bartley, '8',
      ['Waiter', 'Where could a thirsty visitor find water?', 'Nearly every large building had drinking fountains inside.', 'Avenue of Flags'],
      ['Camarero', '¿Dónde podía tomar agua un visitante con sed?', 'Casi todos los edificios grandes tenían bebederos.', 'Avenida de las Banderas']),
    role('operator', 'jaunt_sky_ride_west', ['lindy_loop_1933', 'bozo_1933', 'flying_turns_entrance'], billboard, '61',
      ['Ride operator', 'Which rides shared an operator?', 'Billboard listed Lindy Loop, Bozo and Heyday under the same company, Maynes & Illions.', 'Sky Ride tower'],
      ['Operador de atracciones', '¿Qué atracciones compartían una empresa?', 'Billboard atribuyó Lindy Loop, Bozo y Heyday a la misma empresa, Maynes & Illions.', 'Torre del Sky Ride']),
    role('scout', 'northerly_island_dry', ['scout_camp_1933'], official, '30',
      ['Scout', 'What was under the fairgrounds?', 'The fair stood on land built up with material taken from the bottom of Lake Michigan.', 'Northerly Island'],
      ['Explorador', '¿Qué había debajo del recinto?', 'El terreno de la feria se creó con materiales extraídos del fondo del lago Míchigan.', 'Northerly Island']),
  ],
};
