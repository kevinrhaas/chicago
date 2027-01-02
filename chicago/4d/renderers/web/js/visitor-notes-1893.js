// SPDX-License-Identifier: GPL-3.0-or-later
// T-4503. Historical directions for Inspect. These describe the fair season,
// not walkable interiors or a claim that a concession was open every day.
const guide = 'flinn_1893_official_guide';
const directory = 'official_directory_columbian_1893';
const week = 'week_at_fair_1893';
const report = 'higinbotham_1898_fair_report';
const plan = 'union_news_jackson_park_1893';

const notes = new Map();
function add(id, text, ...sources) {
  notes.set(id, { text, sources });
}

// T-4659. Flinn p. 170, Higinbotham pp. 45–46 and 190. Only the plant
// has a mapped position. The report counts sales booths, private taps
// and filters separately. See WATER-COUNTERS.md.
add('hygeia_cooling_plant', 'A pipeline carried spring water from southern Wisconsin to this plant. Hygeia sold the chilled water for one cent a glass. The fair president counted 167 booths for sales and 372 taps for private delivery. Visitors could also drink water free. The fair arranged for 100 Pasteur-Chamberland filters across the grounds. Individual outlet locations on July 1 remain uncertain.', guide, report);

// Flinn pp. 19–22, 103 and 165. The star and dagger distinguish free and
// five-cent facilities. Leave the price out where the guide gives no symbol.
add('womans_building', 'Free toilets were under the southeast stairs for women and the southwest stairs for men. The garden café was on the third floor at the south end.', guide);
add('us_government', 'Visitors found free toilets at both the east and west entrances. The southwest corner held a working post office. Enter through the south doors and turn left for stamps, registry and money orders. The aisle and window arrangement are estimates.', guide, directory);
add('agriculture_hall', 'Five-cent toilets flanked the north door, women’s to the east and men’s to the west. The annex also offered free toilets. The lunch counter was in the southeast corner of the main hall.', guide);
add('agricultural_implements', 'Both north corners of the Agriculture Annex had free and five-cent toilets.', guide);
for (const id of ['anthropology', 'forestry_building']) {
  add(id, 'There were toilets for women and men at both the north and south ends.', guide);
}
add('palace_fine_arts', 'Toilets cost five cents. Women’s rooms were east of the south door and west of the north door. Men’s rooms were on the opposite sides.', guide);
add('electricity_building', 'Free and five-cent toilets flanked the east and west doors. Women’s rooms were north of the east door and south of the west door, men’s on the opposite sides. Both north corners of the gallery had restaurants.', guide);
add('fisheries', 'Five-cent toilets were at the northwest corner of the dome for women and the northeast corner for men. The Marine Café served fish northwest of the hall.', guide, report);
add('horticulture', 'The dome had free and five-cent toilets, women’s at the northwest corner and men’s at the southwest. Restaurants occupied both east corners of the gallery.', guide);
add('leather_exhibit', 'Visitors found free and five-cent toilets at the east entrance, women’s to the north and men’s to the south. The restaurant was in the second gallery.', guide);
add('machinery_hall', 'Free and five-cent toilets flanked the east door, women’s to the south and men’s to the north. Lunch counters occupied both north corners downstairs and ran along the north gallery.', guide);
add('manufactures_liberal_arts', 'Free and five-cent toilets lined the east and west walls on either side of center. Each corner had lunch counters on both floors. The German restaurant was on the west side north of center, the French restaurant on the east side south of center.', guide);
add('mines_mining', 'Free and five-cent toilets were on the ground floor in the northwest and southeast corners.', guide);
add('foreign_east_india', 'The guide places separate toilet rooms for women and men just north of this pavilion. Visitors could choose free or five-cent facilities.', guide);

// Flinn p. 22 gives a collective rule. Include only the surveyed state hosts.
// Utah and the Joint Territorial Building are outside that rule in 1893.
const states = [
  'arkansas', 'california', 'colorado', 'connecticut', 'delaware', 'florida',
  'louisiana', 'idaho', 'indiana', 'iowa', 'kansas', 'kentucky', 'maine',
  'massachusetts', 'maryland', 'michigan', 'minnesota', 'missouri', 'nebraska',
  'montana', 'new_hampshire', 'new_jersey', 'new_york', 'north_dakota', 'ohio',
  'pennsylvania', 'rhode_island', 'south_dakota', 'texas', 'vermont', 'virginia',
  'washington', 'west_virginia', 'wisconsin',
];
for (const id of ['illinois_building', ...states.map(state => 'state_' + state)]) {
  add(id, 'Flinn’s guide lists free toilets for women and men in all the state buildings at the north end of the grounds.', guide);
}

// Official Directory pp. 109, 113, 127, 136 and 145. Descriptions of rooms
// in the national pavilions do not establish that visitors could use them.
for (const [id, location] of [
  ['foreign_canada', 'beneath or behind the grand staircase'],
  ['foreign_costa_rica', 'on each floor'],
  ['foreign_guatemala', 'on the second floor'],
  ['foreign_new_south_wales', 'at the rear near the offices'],
  ['foreign_venezuela', 'in the pavilion'],
]) {
  add(id, 'The Official Directory describes toilets ' + location + '. Public access is uncertain.', directory);
}

// Public Comfort. Directory pp. 183–184, Week pp. 120 and 210, report
// pp. 97–98 and 469. The 56th Street bicycle gate is a different place.
add('north_entrance', 'Cyclists arriving at 56th Street had checkrooms and toilets for women and men. Their exact location at the gate is uncertain.', week, plan);
add('comfort_bicycle', 'This triangular Public Comfort station north of the Woman’s Building had a restaurant. The bureau offered lunch counters and tables for visitors who brought their own food. Visitors could check parcels, coats and umbrellas. Reception staff answered questions and visitors could record their names and home and temporary addresses for free. The exact layout is inferred. Toilets here are likely but unconfirmed.', report, directory, week);
add('fair_railway_terminal', 'The station had free and five-cent toilets. The Public Comfort rooms held wicker chairs and a piano. The bureau provided tables for visitors bringing lunch. Walk in under PUBLIC to see the register and piano. The bureau offered telephone service. The instrument’s location here and the room layout are estimates.', guide, report, directory);
add('exposition_casino', 'The Public Comfort station downstairs had toilets. Visitors could check parcels at the Casino. The bureau also offered lunch tables. The upstairs restaurant went into receivership early in the fair. Service on July 1 is uncertain.', week, directory, report);

// Flinn pp. 19–20, 66 and 163, Week pp. 104 and 168, report pp. 92–93.
// Preserve conflicting accounts rather than turning a listing into an opening date.
add('transportation_building', 'Free and five-cent toilets were just west of the north and south doors. The café above the Golden Door closed over fire safety concerns. Its closing date is unclear.', guide, report);
add('dairy_1893', 'Two guidebook descriptions mention the upstairs café, but Flinn’s restaurant list omits it. Service on July 1 is uncertain.', guide, week);
add('japanese_tea_house', 'Northwest of Fisheries, visitors could take Japanese tea with cakes.', guide);
add('marine_cafe', 'The kitchen served both lake fish and seafood. From the bridge, climb the steps to the dining terrace. The gate gives a view into the dining room.', guide, report);
add('swedish_restaurant', 'Near the west wing of Fisheries, diners ate in a building modeled on a tavern in southern Sweden.', guide, week);
add('polish_cafe', 'The café served Polish dishes near the northeast corner of Fisheries. Its arcade leads to the west doors.', guide, week);
add('clam_bake', 'The menu included clams and oysters. Flinn’s dining list says North Pond, while the map places the restaurant by the inlet.', guide, plan);
add('banquet_hall', 'This restaurant next to the New England Clam Bake also served as headquarters for the Knights Templar.', guide);
add('inlet_soda', 'The Union News plan marks a soda pavilion at the east end of the restaurant row by the north inlet.', plan);
add('hayward_restaurant', 'Flinn lists the Philadelphia Café just west of Mines. It may have been this restaurant.', guide, plan);
add('great_white_horse_inn', 'The fair president lists the inn among the restaurants serving visitors in the south grounds.', report);

// Midway. Flinn pp. 23–24 and 129–130, Official Views plate 105,
// report pp. 89–90 and 469. Admission charges are distinct from meal prices.
add('midway_7', 'Diners sat around the concert stand in the courtyard, some in the open air and others under canopies.', report);
add('midway_21', 'Visitors could dine in the restaurant halls and hear music in the concert garden.', report);
add('midway_41', 'This café by the Ferris Wheel was a separate establishment from Old Vienna and the Vienna Restaurant and Natatorium.', guide, 'official_views_columbian_1893');
add('midway_16', 'Flinn put the capacity of the café concert hall at 1,000 guests.', guide);
add('midway_39', 'Visitors could enter the restaurant and museum without buying a theater ticket.', guide);
add('midway_14', 'The Orpheum combined a restaurant with a concert hall. Flinn lists admission at 25 cents.', guide);
add('midway_19', 'The restaurant had free entry. Visitors paid separately to see the museum and theater.', guide);
add('midway_20', 'The guide lists free admission to the concert café. The theater charged separately.', guide);
add('midway_23', 'Flinn lists free entry to the restaurant. The swimming pool advertised with it never opened.', guide, report);

// T-4664. Official Directory pp. 183–184 gives counts by host. The
// Forestry example describes transfer to the station on a colored check.
function addDirectoryNote(id, text) {
  const entry = notes.get(id);
  add(id, entry.text + ' ' + text, ...entry.sources, directory);
}

for (const [id, count] of [
  ['palace_fine_arts', 12], ['manufactures_liberal_arts', 8],
  ['electricity_building', 4], ['fair_railway_terminal', 4],
  ['agriculture_hall', 2], ['fisheries', 2],
]) {
  addDirectoryNote(id, `The directory lists ${count} parcel checkrooms here. Visitors paid ten cents per day or part of a day at pickup.`);
}
addDirectoryNote('forestry_building', 'Visitors could leave a parcel here and collect it at the railway station with a colored transfer check.');

// T-4711, A43, A59–60. Directory pp. 175–176, Flinn p. 165 and the
// president's report p. 197. The two accounts of a third station differ.
// Do not equate the fire and guard stations or Army exhibit with a ward.
add('service_building', 'The free Emergency Hospital took up a quarter of the Service Building. Downstairs were four wards, two waiting rooms, a drug room and a diet kitchen. Nurses and physicians slept upstairs. Patients could not stay overnight. Two ambulances waited nearby. The hospital, aid stations and medical boat could reach one another by telephone.', directory, report);
addDirectoryNote('transportation_building', 'The Medical Bureau launch used the north end of this building as its main landing. Attendants carried patients to the Emergency Hospital in the Service Building by chair or litter. The Directory assigns 17 stretchers to Transportation.');
addDirectoryNote('machinery_hall', 'An emergency station with an ambulance stood between this hall and Terminal Station. Another served the east end of the Midway. Flinn lists a third near the southeast lagoon. The Directory instead describes two land stations and a medical launch.');

// T-4662. Official Directory pp. 193 and 204. Of the eighteen branches
// only these eight are located by host. A branch at the Wheel is not
// evidence for a counter in the power house or a particular ticket booth.
add('administration_building_1893', 'Visitors could file a telegram on the ground floor of the southeast pavilion. Western Union had four counters in an oak room with desks for 72 operators. Postal Telegraph also had space on this floor. Walk toward the Grand Basin and look right for the reconstructed Western Union entrance.', directory, guide);
add('ferris_wheel', 'Visitors could send a telegram from a Western Union branch at the Ferris Wheel. The directory does not specify which side of the wheel.', directory);
for (const id of ['manufactures_liberal_arts', 'electricity_building', 'machinery_hall',
  'exposition_casino', 'agriculture_hall', 'fair_railway_terminal']) {
  const telegram = id === 'manufactures_liberal_arts'
    ? 'Western Union had two branch offices here for sending telegrams.'
    : 'Visitors could send a telegram from a Western Union branch here.';
  addDirectoryNote(id, telegram);
}

/** Leave the original building description and the shared survey record intact. */
export function withVisitorNotes(site) {
  const entry = notes.get(site.id);
  if (!entry) return site;
  const source_ids = [...new Set([...(site.source_ids ?? []), ...entry.sources])];
  return { ...site, note: [site.note, entry.text].filter(Boolean).join(' '), source_ids };
}

// Reconstructed sign sites. Host, two lines, walk, chainage in metres,
// east, north, rotation and hand (-1 to the reader’s left on the front).
// Plates give the sign type, the directory gives destinations, not exact wording.
export const visitorBoards = [
  ["womans_building", "FREE TOILETS", "WOMAN'S BUILDING", "n110", 13, 4286.39, -11185.55, 90.23, 1],
  ["comfort_bicycle", "PUBLIC COMFORT", "LUNCH & PARCELS", "n107", 21, 4284.71, -11028.74, 90.25, 1],
  ["north_entrance", "TOILET ROOMS", "BICYCLE ENTRANCE", "n2", 125, 4352.61, -10407.58, 180.0, 1],
  ["marine_cafe", "MARINE CAFE", "FISH DINNERS", "n137", 81, 4579.12, -11041.91, 339.38, -1],
  ["japanese_tea_house", "JAPANESE TEA", "TEA & CAKES", "n85", 13, 4538.04, -10940.04, 299.45, 1],
  ["polish_cafe", "POLISH CAFE", "RESTAURANT", "n75", 21, 4766.98, -10935.08, 182.84, 1],
  ["clam_bake", "CLAM BAKE", "CLAMS & OYSTERS", "n82", 33, 4806.6, -10954.45, 180.39, -1],
  ["fisheries", "TOILETS 5¢", "FISHERIES DOME", "n144", 174, 4733.63, -11044.3, 158.15, 1],
  ["us_government", "FREE TOILETS", "GOVERNMENT BUILDING", "n172", 13, 4770.83, -11285.57, 300.75, -1],
  ["illinois_building", "FREE TOILETS", "ILLINOIS BUILDING", "n57", 29, 4351.36, -10863.85, 152.56, -1],
  ["palace_fine_arts", "TOILETS 5¢", "FINE ARTS", "n50", 197, 4394.96, -10768.14, 204.76, -1],
  ["state_california", "FREE TOILETS", "CALIFORNIA", "n1", 634, 4198.42, -10945.54, 270.57, -1],
  ["horticulture", "RESTAURANTS", "HORTICULTURE GALLERY", "n111", 37, 4323.37, -11209.32, 270.25, 1],
  ["electricity_building", "RESTAURANTS", "ELECTRICITY GALLERY", "h28", 70, 4802.69, -11971.61, 270.25, -1],
  ["fair_railway_terminal", "PUBLIC COMFORT", "TERMINAL STATION", "h24", 29, 4616.76, -12077.28, 25.32, -1],
  ["exposition_casino", "PUBLIC COMFORT", "CASINO GROUND FLOOR", "h46", 290, 5204.05, -11894.16, 32.41, 1],
  ["manufactures_liberal_arts", "LUNCH COUNTERS", "MANUFACTURES", "n176", 17, 4925.91, -11272.22, 113.49, -1],
  ["machinery_hall", "LUNCH COUNTERS", "MACHINERY HALL", "h31", 53, 4737.74, -12122.31, 114.32, -1],
  ["mines_mining", "TOILET ROOMS", "MINES & MINING", "h4", 129, 4489.63, -11901.31, 202.02, -1],
  ["agricultural_implements", "TOILET ROOMS", "AGRICULTURE ANNEX", "h43", 27, 5106.92, -12270.44, 203.68, -1],
  ["leather_exhibit", "TOILET ROOMS", "LEATHER BUILDING", "h73", 272, 5540.24, -12246.48, 137.1, 1],
  ["anthropology", "TOILET ROOMS", "ANTHROPOLOGY", "h75", 29, 5514.14, -12316.31, 309.97, 1],
];
