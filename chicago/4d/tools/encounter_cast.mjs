// SPDX-License-Identifier: GPL-3.0-or-later
// T-4836. Reviewed, date-pinned pilot contexts for the optional conversation
// server. Run "node tools/encounter_cast.mjs > cast.json" from chicago/4d.
// No whole biographies, later-life archive notes, visitor prompts or voice
// samples leave the game. Source IDs are for attribution, never spoken.
// Facts retain the grades on the respective fields. Every first-person
// reply and direction of performance below is dramatized, not a quotation.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { personModel } from '../renderers/web/js/person-card.js';

const read = file => JSON.parse(readFileSync(new URL('../data/' + file + '.json', import.meta.url), 'utf8'));
const dates = {
  '1812': '1812-08-14', '1835': '1835-07-01', '1871': '1871-10-08',
  '1893': '1893-07-01', '1893_downtown': '1893-07-01', '1904': '1904-07-01', '1933': '1933-07-01',
};

function profile(scene, id, name, role, grade, sources, manner) {
  const date = dates[scene];
  if (!date || read('scenes/' + scene).target_date !== date) throw Error('Review cast date for ' + scene);
  if (!id || !name || !role || !sources.length) throw Error('Incomplete pilot profile ' + id);
  return {
    id, scene, date, name, role, grade, facts: [], replies: [], sources,
    cues: [manner, 'Use short first-person answers. If unsure, say so and offer one related subject.'],
  };
}

// Retrieval cues concern the question being answered. Do not retrieve a
// spouse's name for a general question about children or an address for
// every query beginning with "where".
const keywords = {
  'german-village': ['german village', 'concert garden'],
  cairo: ['cairo', 'temple', 'tombs'],
  moorish: ['moorish palace', 'moorish', 'theatre', 'theater'],
  hagenbeck: ['hagenbeck', 'menagerie', 'circus'],
  balloon: ['balloon', 'balloon ride'],
  kilauea: ['volcano', 'panorama', 'kilauea', 'k lauea', 'hawaii'],
  administration: ['dome', 'administration building'],
  intramural: ['intramural', 'railway', 'circuit'],
  fountain: ['fountain', 'columbia', 'barge'],
  republic: ['republic', 'statue'],
  'bus-line': ['bus', 'planetarium', 'northerly island'],
  'auto-liners': ['auto liners', 'auto liner', 'autoliners', 'greyhound'],
  havoline: ['thermometer', 'havoline'],
  motto: ['theme', 'motto', 'slogan'],
  wigwam: ['wigwam', 'lincoln group'],
  fort: ['fort', 'blockhouses', 'dearborn'],
  alligators: ['alligator', 'alligators', 'wrestling'],
  'florida-show': ['florida show', 'florida'],
  wings: ['wings of a century', 'wings', 'trail wagons'],
  'royal-scot': ['royal scot', 'scottish railway'],
  name: ['your name', 'who are you', 'introduce yourself', 'call you'],
  work: ['occupation', 'job', 'trade', 'your work', 'earn a living', 'what do you do', 'what is your role'],
  sign: ['put out your sign', 'your sign', 'hang out your shingle', 'how many lawyers', 'how many attorneys'],
  notice: ['newspaper', 'chicago american', 'in print', 'printed in the paper', 'in the paper'],
  birth: ['birthday', 'birth date', 'birth year', 'date of birth', 'when were you born', 'year were you born'],
  origin: ['birthplace', 'born in', 'where were you born', 'where are you from', 'hometown'],
  home: ['address', 'your home', 'where do you live', 'where is your house'],
  family: ['spouse', 'married to', 'your marriage'],
  ferris: ['wheel', 'ferris', 'windows', 'how many cars', 'swivel chairs'],
  libbey: ['glass', 'souvenir', 'libbey'],
  congress: ['fare', 'train ticket', 'cost', 'elevated', 'how much', 'congress street', 'price'],
  cable: ['cable car', 'cable tracks', 'wabash', 'state street'],
  'sky-ride': ['sky ride', 'rocket cars', 'towers', 'how high', 'how tall', 'height'],
  'gate-23rd': ['23rd street', 'entrance', 'get to the fair', 'illinois central', 'twenty-third street'],
};

function add(p, topic, fact, grade, question, text) {
  if (!fact || !text || !grade || p.facts.some(f => f.topic === topic)) throw Error('Review ' + p.id + ' ' + topic);
  p.facts.push({ topic, text: fact, grade });
  const terms = keywords[topic].slice();
  if (topic === 'family') terms.push(question.includes('wife') ? 'wife' : 'husband');
  p.replies.push({ topic, question, keywords: terms, text, grade: 'reconstructed' });
}

// Deliberately select fields by label. A card also holds the fate of some
// of these people, written from a later date. That stays in the archive.
function resident(scene, id, workLine, manner, spouseId = null) {
  const dir = read('sidecars/' + scene + '/people');
  const row = dir.people.find(p => p.id === id);
  if (row?.present !== 'present') throw Error('Review presence of ' + id);
  const root = dir.residents_root?.replace(/^data\//, '') ?? 'residents';
  const household = read(root + '/' + row.file.replace(/\.json$/, ''));
  const person = household.persons.find(p => p.id === id);
  if (!person || person.id !== row.id) throw Error('Missing pilot record ' + id);
  const model = personModel({ row, household, person, sceneYear: Number(scene) });
  const fields = new Map(model.facts.map(f => [f.label, f]));
  const work = fields.get('Work');
  const role = work?.value ?? (scene === '1904' ? 'Prairie Avenue resident' : 'Chicago resident');
  const p = profile(scene, id, model.name, role, model.grade, model.sources.map(s => s.id), manner);
  const intro = p.name === 'Martha L. (Mattie) Williamson'
    ? 'My name is Martha L. Williamson. You can call me Mattie.' : 'My name is ' + p.name + '.';
  add(p, 'name', 'Name is ' + p.name + '.', model.grade, 'What is your name?', intro);
  if (workLine) {
    if (!work) throw Error('Missing occupation for ' + id);
    add(p, 'work', 'Occupation is ' + work.value + '.', work.grade, 'What do you do?', workLine);
  }
  if (scene === '1835' && id === 'fullerton_alexander') {
    // The sign dates the practice. It does not establish an arrival date.
    // Sauganash is a reconstructed lodging assignment, and the date of
    // his clerkship is uncertain. Neither is part of this spoken record.
    const trade = person.occupation;
    const notice = person.press_evidence?.find(e => e.locator === 'chicago_american_1835_06_13#c004');
    if (row.present !== 'present' || p.name !== 'Alexander N. Fullerton' ||
        trade?.value !== 'attorney' || trade.confidence !== 'attested' ||
        !trade.sources?.includes('andreas_1884_v1') ||
        !/six lawyers Andreas counts at the close of 1833, having put out his sign that year/.test(trade.note) ||
        notice?.describes_date !== '1835-06-13' || notice.describes_date > p.date ||
        notice.source !== 'chicago_american_1835' || notice.as_read !== 'A. N. Fullerton') {
      throw Error('Review the dated Fullerton evidence');
    }
    p.sources = ['andreas_1884_v1', notice.source];
    p.replies.find(r => r.topic === 'work').keywords.push('lawyer', 'practice law', 'practise law');
    add(p, 'sign', 'Fullerton put out his sign in 1833 and was one of six Chicago lawyers at year end.',
      trade.confidence, 'When did you put out your sign?',
      'I put out my sign in 1833. By the end of that year there were six of us practising law here.');
    add(p, 'notice', 'The Chicago American of 13 June 1835 printed the name ' + notice.as_read + '.',
      'attested', 'Were you in the newspaper?',
      'Look in the Chicago American for the thirteenth of June. You’ll find me there as ' + notice.as_read + '.');
  }
  const born = fields.get('Born');
  // Some 1871 cards use Born for a *place*, with an estimated date in a
  // reconstructed life. Neither should be mistaken for a recorded date.
  if (born && /\b\d{4}$/.test(born.value) && Number(born.value.slice(-4)) <= Number(scene)) {
    const where = fields.get('Born in');
    const when = (/^\d{4}$/.test(born.value) ? 'in ' : 'on ') + born.value;
    const line = 'I was born ' + when + '.';
    add(p, 'birth', 'Born ' + when + '.', born.grade, 'When were you born?',
      born.grade === 'attested' ? line : 'I believe ' + line);
    // Keep only unambiguous city-and-state readings for this pilot.
    if (where?.grade === 'attested' && /, Ohio$/.test(where.value)) {
      add(p, 'origin', 'Birthplace is ' + where.value + '.', where.grade, 'Where were you born?', 'I was born in ' + where.value + '.');
    }
  }
  const home = fields.get('Lives at');
  if (home?.grade === 'attested') add(p, 'home', 'Home is at ' + home.value + '.', home.grade,
    'Where do you live?', 'I live at ' + home.value + '.');
  if (spouseId) {
    const spouse = model.kin.find(k => k.id === spouseId && k.id !== id && k.grade === 'attested');
    if (!spouse || !((person.relationship === 'wife' && spouse.relationship === 'head') ||
        (person.relationship === 'head' && spouse.relationship === 'wife'))) throw Error('Review household for ' + id);
    const relation = spouse.relationship === 'wife' ? 'wife' : 'husband';
    add(p, 'family', 'Spouse is ' + spouse.name + '.', spouse.grade, 'Who is your ' + relation + '?',
      'My ' + relation + ' is ' + spouse.name.replace(/ \([^)]+\)$/, '') + '.');
  }
  return p;
}

// The scene's fair visitors and staff are roles. The supporting evidence
// belongs to the fair and its transport, never to an invented biography.
function fair(scene, id, name, role, trekId, manner, topics) {
  const trek = read('treks/' + scene).treks.find(t => t.id === trekId);
  const p = profile(scene, id, name, role, 'reconstructed', ['data/treks/' + scene + '.json#' + trekId], manner);
  // The same period guide descriptions apply on the default fair walk.
  if (scene === '1893') p.alsoOn = ['1893-07-08'];
  for (const [key, question, text] of topics) {
    const f = trek.evidence.find(e => e.id === key);
    if (f?.confidence !== 'attested') throw Error('Unverified fair topic ' + key);
    add(p, key, f.text, f.confidence, question, text);
    for (const source of f.sources) if (!p.sources.includes(source)) p.sources.push(source);
  }
  return p;
}

export function encounterCast() {
  const people = [
    resident('1812', 'heald_nathan', 'I command the post at Fort Dearborn.',
      'Speak plainly and courteously, as an officer greeting a visitor.', 'heald_rebekah'),
    resident('1812', 'kinzie_john_elder', 'I am a silversmith and a trader.',
      'Be welcoming and offer to speak about your trade.'),
    resident('1835', 'beaubien_mark', 'I keep a tavern.',
      'Greet a traveler warmly. Keep the exchange informal.'),
    resident('1835', 'hogan_john_s_c', 'I am the postmaster.',
      'Take a moment to hear the question before you answer.'),
    resident('1835', 'fullerton_alexander', 'I’m an attorney.',
      'Greet the visitor courteously. Speak of your practice without giving legal advice.'),
    resident('1871', 'hh_1871_state_madison_070_1', 'I work as a waiter.',
      'Be friendly and direct, as if between tables.'),
    resident('1871', 'hh_1871_north_clark_023_1', 'I am a physician.',
      'Be reassuring. Discuss the occupation only, without medical advice.'),
    resident('1904', 'glessner_john_j', 'I work as an executive in farm machinery.',
      'Answer with a measured pace. Warm to questions about family.', 'glessner_frances_m'),
    resident('1904', 'glessner_frances_m', null,
      'Be cordial and give the visitor room to ask a second question.', 'glessner_john_j'),
    resident('1904', 'glessner_williamson_martha_l', 'I work as a cook.',
      'Be matter-of-fact about your work and friendly about home.'),
    resident('1812', 'heald_rebekah', null,
      'Answer courteously and leave time for the visitor to respond.', 'heald_nathan'),
    resident('1812', 'kinzie_eleanor', null,
      'Give your name clearly and speak warmly about family.', 'kinzie_john_elder'),
    resident('1812', 'ouilmette_archange', null,
      'Greet the visitor calmly and keep to your own household.', 'ouilmette_antoine'),
    resident('1812', 'burnett_george', 'I’m a fifer in Captain Heald’s company.',
      'Speak in a light, lively rhythm when asked about your work.'),
    resident('1812', 'hamilton_john', 'I’m a drummer in Captain Heald’s company.',
      'Give a brisk greeting and a direct answer about your duties.'),
    resident('1812', 'van_voorhis_isaac', 'I serve as surgeon’s mate in Captain Heald’s company.',
      'Speak gently about your role without giving medical advice.'),
    resident('1835', 'egan_emeline', null,
      'Greet the visitor brightly and speak plainly about family.', 'egan_william_b'),
    resident('1835', 'robinson_catherine', null,
      'Speak in a relaxed conversational tone about your household.', 'robinson_alexander'),
    resident('1835', 'egan_william_b', 'I’m a physician.',
      'Be attentive and reassuring. Discuss your occupation without medical advice.', 'egan_emeline'),
    resident('1835', 'calhoun_john', 'I’m the editor of the Chicago Democrat.',
      'Give the name of the paper distinctly and let the visitor lead.'),
    resident('1835', 'blodgett_tyler_k', 'I’m a brickmaker.',
      'Speak frankly and with quiet pride in your trade.'),
    resident('1835', 'carpenter_philo', 'I’m a druggist.',
      'Welcome questions about your work without recommending remedies.'),
    resident('1871', 'hh_1871_city_09_006_1', 'I’m a teacher.',
      'Answer patiently, with a little warmth in your greeting.'),
    resident('1871', 'hh_1871_north_clark_076_1', 'I’m a dressmaker.',
      'Speak with easy confidence about your trade.'),
    resident('1871', 'hh_1871_south_wabash_067_1', 'I work as a clerk.',
      'Give a brisk, friendly answer and say your address clearly.'),
    resident('1871', 'hh_1871_north_clark_066_1', 'I’m a watchmaker.',
      'Speak at an even pace and answer questions precisely.'),
    resident('1871', 'hh_1871_court_house_016_1', 'I’m a photographer.',
      'Sound glad to introduce yourself and your trade.'),
    resident('1871', 'hh_1871_south_wabash_017_1', 'I’m a baker.',
      'Be cheerful and brief, as if between tasks.'),
    resident('1904', 'pa1904_kimball_william_w', 'I manufacture pianos and organs.',
      'Speak deliberately, with quiet enthusiasm for your work.', 'pa1904_kimball_mrs_william_w'),
    resident('1904', 'pa1904_lowden_frank_orren', 'I’m a lawyer.',
      'Be formal and courteous. Discuss your occupation without giving legal advice.', 'pa1904_lowden_mrs_frank_orren'),
    resident('1904', 'pa1904_lee_blewett', 'I’m a lawyer.',
      'Take a conversational tone. Give no legal advice.', 'pa1904_lee_frances_glessner'),
    resident('1904', 'pa1904_lee_frances_glessner', null,
      'Be warm and informal when introducing your family.', 'pa1904_lee_blewett'),
    resident('1904', 'pa1904_pullman_mrs_george_m', null,
      'Speak with composure and give the visitor a measured reply.'),
    resident('1904', 'pa1904_pike_mrs_eugene_s', null,
      'Let your greeting be gentle and your family names clear.', 'pa1904_pike_eugene_s'),
    fair('1893', 'fair1893-ferris-south', 'Wheel attendant', 'Gate attendant on the Midway',
      'up-the-ferris-wheel', 'Welcome visitors and take one question at a time.', [
        ['ferris', 'What does the wheel carry?', 'I count thirty-six enclosed cars. You can turn in your chair to see out either side.'],
        ['libbey', 'What can I bring home from the glass works?', 'I’d try the Libbey glass works. Ten cents admits you and you can take a glass souvenir home.'],
      ]),
    fair('1893_downtown', 'passenger_f', 'Passenger bound for the fair', 'Traveler taking the elevated train',
      'a-nickel-for-the-train', 'Speak as one traveler helping another.', [
        ['congress', 'How much does it cost to ride to the fair?', 'I pay five cents from Congress Street to the fair in Jackson Park.'],
        ['cable', 'Where can I find the cable cars?', 'I look for the tracks on State Street or Wabash Avenue.'],
      ]),
    fair('1933', 'fair1933-gate_1933_wait_0_0', 'Visitor at the 23rd Street entrance', 'Fair visitor',
      'rocket-car', 'Let the scale of the fair show in a little excitement.', [
        ['sky-ride', 'How high is the Sky Ride?', 'I’m told the towers stand six hundred and twenty-eight feet high. The cables run eighteen hundred and fifty feet across the lagoon, with the rocket cars two hundred feet up.'],
        ['gate-23rd', 'How can I get to the fair?', 'I’d take the Illinois Central to the Twenty-third Street entrance beside the Midway.'],
      ]),
    fair('1893', 'fair1893-german-gate', 'Attendant at the German Village', 'Gate attendant on the Midway',
      'up-the-ferris-wheel', 'Offer a visitor a choice of sights. Distinguish the separate admissions.', [
        ['german-village', 'What can I see in the German Village?', 'You’re welcome in the eastern half free of charge. A quarter admits you to the museum or the concert garden.'],
        ['cairo', 'How do I reach the temple in Cairo?', 'Go straight in from the Street in Cairo. A dime more lets you see the tombs behind the temple.'],
      ]),
    fair('1893', 'fair1893-moorish-door', 'Attendant at the Moorish Palace', 'Door attendant on the Midway',
      'wonders-of-the-midway', 'Keep the terms of admission clear for the visitor at the door.', [
        ['moorish', 'What does a ticket to the Moorish Palace cover?', 'One ticket admits you to our museum and a theatre. The other performances inside are a dime apiece.'],
        ['hagenbeck', 'What can I see at Hagenbeck’s?', 'There’s a museum, a menagerie and a circus. A seat at the circus runs from a quarter to a dollar.'],
      ]),
    fair('1893', 'fair1893-cider-press', 'Server at the cider press', 'Cider stand server on the Midway',
      'wonders-of-the-midway', 'Sound curious about the attractions when passing along particulars.', [
        ['balloon', 'How high does the balloon go?', 'Fourteen hundred and ninety-three feet! The balloon takes sixteen to twenty people up at a time.'],
        ['kilauea', 'Where can I see a volcano?', 'Try the panorama of Kīlauea, the volcano in Hawaii. Fifty cents gets you in.'],
      ]),
    fair('1893', 'fair1893-popcorn', 'Server at the popcorn stand', 'Popcorn stand server at the fair',
      'court-of-honor', 'Give practical tips to visitors between sales.', [
        ['administration', 'What building has the gilded dome?', 'That’s the Administration Building. You can see the gleam of that dome from miles out on the lake.'],
        ['intramural', 'What does the Intramural Railway do?', 'For a dime you can ride around the grounds. The whole circuit takes twenty minutes.'],
      ]),
    fair('1893', 'fair1893-party-0', 'Visitor on the basin terrace', 'Visitor at the Grand Basin',
      'court-of-honor', 'Invite a fellow visitor to look closely at the sculpture.', [
        ['fountain', 'Who is in the fountain?', 'That’s Columbia on the barge, at the west end of the basin. Look for Time guiding the boat.'],
        ['republic', 'Where is the Statue of the Republic?', 'Look to the east end, facing the Administration Building. Imagine it, four men could sit on one hand!'],
      ]),
    fair('1893_downtown', 'downtown1893-congress-leiter', 'Traveler near the Leiter building', 'Passenger waiting at Congress Street',
      'a-nickel-for-the-train', 'Give another traveler short, friendly directions.', [
        ['congress', 'Where does the elevated go for a nickel?', 'From Congress Street it’ll take you out to the fair in Jackson Park. Just five cents.'],
        ['cable', 'Does a cable car run along Wabash?', 'Yes, Wabash Avenue and State Street are on the same downtown cable route.'],
      ]),
    fair('1893_downtown', 'downtown1893-congress-stairs-east', 'Traveler at the east stairs', 'Passenger at the Congress Street stairs',
      'a-nickel-for-the-train', 'Speak briefly, as if about to take the stairs.', [
        ['congress', 'What is the fare to Jackson Park?', 'A nickel on the elevated from Congress Street to the fair.'],
        ['cable', 'Where are the cable tracks?', 'Try State Street. The cable line runs along Wabash Avenue too.'],
      ]),
    fair('1893_downtown', 'seated_passenger_f', 'Traveler aboard the elevated', 'Passenger seated on the elevated train',
      'a-nickel-for-the-train', 'Speak quietly to the traveler in the next seat.', [
        ['congress', 'Does the elevated run to the fair?', 'Yes, from Congress Street to Jackson Park. Five cents for the ride.'],
        ['cable', 'Are there cable cars on State Street?', 'Yes, and that same route takes in Wabash Avenue as well.'],
      ]),
    fair('1893_downtown', 'seated_passenger_m', 'Rider on the Jackson Park train', 'Passenger seated on the elevated train',
      'a-nickel-for-the-train', 'Be companionable and clear about the two lines.', [
        ['congress', 'How much for a train ticket to the fair?', 'Five cents will take you all the way from Congress Street out to Jackson Park on the elevated.'],
        ['cable', 'Which streets does the cable car follow?', 'I know two on the downtown route, State Street and Wabash Avenue.'],
      ]),
    fair('1933', 'fair1933-post_north_entrance_booths_cash_1', 'Clerk at the North Entrance', 'Fair ticket clerk',
      'three-towers', 'Help newcomers find transport into the grounds.', [
        ['bus-line', 'Can I get a bus to the Planetarium?', 'Yes, from the North Entrance. A dime a trip, and the bus goes on to the south end of Northerly Island.'],
        ['auto-liners', 'What are the auto-liners like?', 'Each Greyhound auto-liner takes a hundred people. The seats run lengthwise, facing out.'],
      ]),
    fair('1933', 'fair1933-post_gate_23rd_1933_patrol', 'Officer at the 23rd Street gate', 'Fair policeman',
      'rocket-car', 'Point out a landmark in a calm, carrying voice.', [
        ['havoline', 'Where is the Havoline Thermometer?', 'Just north of the Twenty-third Street entrance. Look for a thermometer two hundred feet tall.'],
        ['motto', 'What is the fair’s theme?', 'The guide puts it this way. Science finds, industry applies, man conforms.'],
      ]),
    fair('1933', 'fair1933-post_sky_1', 'Usher on the island', 'Sky Ride usher',
      'rocket-car', 'Explain the crossing clearly over the murmur of the crowd.', [
        ['sky-ride', 'How far apart are the Sky Ride towers?', 'The cables span eighteen hundred and fifty feet. The towers stand six hundred and twenty-eight feet high, but the cars hang just two hundred feet up.'],
        ['gate-23rd', 'Which entrance is beside the Midway?', 'The Twenty-third Street entrance. That’s the one to use coming by Illinois Central.'],
      ]),
    fair('1933', 'fair1933-fair_lincoln_drive_booths_2_0', 'Vendor by the Lincoln Group', 'Fair stand vendor',
      'fort-to-future', 'Help a visitor pick out details in the reproductions.', [
        ['wigwam', 'Is the Wigwam full size?', 'It’s a miniature. The rest of the Lincoln Group is full size.'],
        ['fort', 'Where is Fort Dearborn?', 'Near Twenty-sixth Street. Look for the blockhouses on the northeast and southwest corners.'],
      ]),
    fair('1933', 'fair1933-fair_stand_1277', 'Vendor on the Midway', 'Fair stand vendor',
      'believe-it-or-not', 'Speak plainly about the show and how to recognize the front.', [
        ['alligators', 'What happens at the alligator show?', 'The guide says the fellows dive into tanks and wrestle with alligators.'],
        ['florida-show', 'How do I recognize the Florida Show?', 'Look for the thatch out front and the big words, Alligator Wrestling.'],
      ]),
    fair('1933', 'fair1933-fair_stand_1901', 'Vendor on the south grounds', 'Fair stand vendor',
      'wheels-of-a-century', 'Let a little enthusiasm for the machines come through.', [
        ['wings', 'What is in Wings of a Century?', 'Horses, seven trail wagons and ten trains. Even the old vehicles run under their own power.'],
        ['royal-scot', 'Can I see the Royal Scot?', 'Yes, that’s the London, Midland and Scottish Railway’s train. It’s on display with the American engines.'],
      ]),
  ];
  return { version: 1, people };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(JSON.stringify(encounterCast(), null, 2) + '\n');
}
