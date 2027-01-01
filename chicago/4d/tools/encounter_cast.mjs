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
  const root = dir.residents_root?.replace(/^data\//, '') ?? 'residents';
  const household = read(root + '/' + row.file.replace(/\.json$/, ''));
  const person = household.persons.find(p => p.id === id);
  if (!person || person.id !== row.id) throw Error('Missing pilot record ' + id);
  const model = personModel({ row, household, person, sceneYear: Number(scene) });
  const fields = new Map(model.facts.map(f => [f.label, f]));
  const work = fields.get('Work');
  const role = work?.value ?? 'Prairie Avenue resident';
  const p = profile(scene, id, model.name, role, model.grade, model.sources.map(s => s.id), manner);
  add(p, 'name', 'Name is ' + p.name + '.', model.grade, 'What is your name?', 'My name is ' + p.name + '.');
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
    if (!spouse) throw Error('Review household for ' + id);
    const relation = spouse.relationship === 'wife' ? 'wife' : 'husband';
    add(p, 'family', 'Spouse is ' + spouse.name + '.', spouse.grade, 'Who is your ' + relation + '?',
      'My ' + relation + ' is ' + spouse.name + '.');
  }
  return p;
}

// The scene's fair visitors and staff are roles. The supporting evidence
// belongs to the fair and its transport, never to an invented biography.
function fair(scene, id, name, role, trekId, manner, topics) {
  const trek = read('treks/' + scene).treks.find(t => t.id === trekId);
  const p = profile(scene, id, name, role, 'reconstructed', ['data/treks/' + scene + '.json#' + trekId], manner);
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
        ['sky-ride', 'How high is the Sky Ride?', 'I’m told the towers stand six hundred and twenty-eight feet high. The rocket cars hang two hundred feet above the ground.'],
        ['gate-23rd', 'How can I get to the fair?', 'I’d take the Illinois Central to the Twenty-third Street entrance beside the Midway.'],
      ]),
  ];
  return { version: 1, people };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(JSON.stringify(encounterCast(), null, 2) + '\n');
}
