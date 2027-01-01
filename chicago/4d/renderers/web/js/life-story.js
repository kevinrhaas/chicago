// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * "Tell me your story", told from the person's own record (Kevin 2026-12-11, 1871, Dearborn and
 * Madison: Dr. William Dunne, asked for his story, "seemed more like it was a generic story"; then
 * Delia Drew, "her too"). Until now a person's story was four library segments chosen by the
 * class their card filed them under, and only 1,699 men of 1871 had one; everyone else told a
 * story of the town. Now everyone with a record tells their own life, first from its facts, in
 * their own words:
 *
 *   roots   where they were born, about when, and when they came to Chicago
 *   work    their calling (the directory's, where it prints one) and where they work
 *   family  who lives in their house, by name and age: wife or husband, children, parents,
 *           brothers and sisters, boarders, the hired girl
 *   home    where the house stands, and their church
 *
 * and after the facts of each slot, a segment of the scene's library (`life`) for the colour of
 * such a life, chosen as before by the class the record files them under (`life_classes`, written
 * by tools/build_tales.py), their sex and age, and the date; a seeded pick, so they tell it the
 * same each time. A slot no segment fits is told by its facts alone. Everything here is said from
 * the record the card shows (person-card.js personModel): nothing is invented that the card does
 * not say, beyond the library's colour (liberty L-life-stories-3553).
 *
 * The voice says only the library's segments that are recorded (`say`): the facts are each
 * person's own. In 1904 the card can also read the full text with a local device voice.
 */
import { hash, suits, readTeller } from './tales.js';
import { standInOf, isExtra } from './stand-ins.js';

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const num = (n) => NUMBERS[n] ?? String(n);
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const lowerFirst = (s) => (s && /^(A|An|The) /.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const an = (w) => `${/^(?:[aeio]|u(?!ni|se|su|r[aeiou]))/i.test(w) ? 'an' : 'a'} ${w}`;
// T-4172: a married woman the record names by her husband ("Mrs. Edson Keith") is said as Mrs. Keith,
// not by his first name.
const firstName = (name) => {
  const n = String(name ?? '').trim();
  if (/^Mrs\.\s+\S+\s+\S/.test(n)) return `Mrs. ${n.split(/\s+/).slice(-1)[0]}`;
  // T-4186: an officer the record names by his rank ("Lieut. James Allen") is said by it, and his surname.
  const rank = n.match(/^(Lieut|Lt|Capt|Col|Maj|Gen|Ens|Sergt|Sgt|Corp)\.?\s+(?:\S+\s+)*?(\S+)$/);
  if (rank && n.split(/\s+/).length > 1) return `${RANKS[rank[1]] ?? rank[1]} ${rank[2]}`;
  return n.replace(/^(Mrs?\.|Miss|Dr\.|Rev\.)\s+/, '').split(/\s+/)[0] ?? '';
};
const RANKS = { Lieut: 'Lieutenant', Lt: 'Lieutenant', Capt: 'Captain', Col: 'Colonel', Maj: 'Major', Gen: 'General', Ens: 'Ensign',
  Sergt: 'Sergeant', Sgt: 'Sergeant', Corp: 'Corporal' };
/** T-4172: a calling as a record keeps it ("hotel_keeper", "none_recorded", "waitress, house") said in a sentence. */
const callingWords = (c) => String(c ?? '').trim().replace(/^none.*/i, '').replace(/_/g, ' ').replace(/^(.+), (?:private )?house$/i, '$1 in a private house');
/** T-4172: an age the record states (an age band a decade wide, as 1835's, is no age to tell). */
const statedAge = (age, span) => ((span ?? 0) > 1 ? null : age);
// T-4186: "A. A. Carpenter, jr." is a Carpenter.
const surnameOf = (name) => String(name ?? '').trim().split(/\s+/).map((w) => w.replace(/,$/, '')).filter((w, i, all) => i === 0 || !/^(?:jr|sr|ii|iii|2d|3d)\.?$/i.test(w)).slice(-1)[0] ?? '';
const plural = (s) => (/(s|x|z|ch|sh)$/.test(s) ? `${s}es` : `${s}s`);
const STATES = new Set(['Alabama', 'Arkansas', 'California', 'Connecticut', 'Delaware', 'Georgia', 'Illinois', 'Indiana', 'Iowa',
  'Kansas', 'Kentucky', 'Louisiana', 'Maine', 'Maryland', 'Massachusetts', 'Michigan', 'Minnesota', 'Mississippi', 'Missouri',
  'New Hampshire', 'New Jersey', 'New York', 'North Carolina', 'Ohio', 'Pennsylvania', 'Rhode Island', 'South Carolina',
  'Tennessee', 'Vermont', 'Virginia', 'Wisconsin']);

// The directory's calling as said in a sentence, where the book's word is short or run together.
const CALLINGS = { with: '', 'forwarding and commission': 'forwarding and commission merchant', saloon: 'saloon keeper', furniture: 'furniture dealer', hardware: 'hardware dealer',
  restaurant: 'restaurant keeper', confectionery: 'confectioner', lumber: 'lumber dealer', realestate: 'real estate dealer',
  'real estate': 'real estate dealer', laundry: 'laundress', shocmkr: 'shoemaker', bootmkr: 'bootmaker',
  shippingclk: 'shipping clerk', shipcarpenter: 'ship carpenter', brassfinisher: 'brass finisher', harnessmaker: 'harness maker',
  cigarmaker: 'cigar maker', capitalist: 'man of means' };
// Work whose library colour already says what the work is: its own sentence would only say it again.
const SAID_BY_COLOUR = new Set(['school', 'little', 'house', 'servant', 'newsboy', 'errand', 'apprentice', 'study', 'teach',
  'police', 'law', 'board', 'wash']);

// hh_glessner_john_j.json, Charles Nelson: the 1900 census places his family
// in the rear building. The Glessner Journal (August 2021) dates his service
// to 1878–1902. His return to show the stable is the tour's reconstruction
// (T-3584), not evidence of a job or home with the Glessners in 1904.
const NELSON_VISIT = Object.freeze({
  role: 'former coachman for the Glessners',
  work: 'I was the Glessners’ coachman for twenty-four years. I’ve come back to show you the stable.',
  home: 'Martha and I lived with our five children behind the house at 1800 Prairie Avenue.',
});

/** The facts a story is told from, read from the card's model. */
export function lifeFacts(model, { sex = null, date = null } = {}) {
  const m = model ?? {};
  const visit = m.id === 'pa1904_glessner_john_j_c1900_charles_nelson' && /^1904(?:-|$)/.test(date ?? m.year)
    ? NELSON_VISIT : null;
  const facts = Object.fromEntries((m.facts ?? []).map((f) => [f.label, String(f.value ?? '')]));
  const me = (m.kin ?? []).find((k) => k.id === m.id) ?? null;
  const own = (m.story ?? []).join(' ');
  const house = String(m.houseStory ?? '');
  const age = (m.ageSpan ?? 0) > 1 ? NaN : m.age ?? Number(Object.entries(facts).find(([k]) => /^Age in/.test(k))?.[1]?.match(/\d+/)?.[0] ?? NaN);
  const bornIn = facts['Born in'] || (/\d/.test(facts.Born ?? '') ? '' : facts.Born ?? '');
  const calling = callingWords(facts.Calling || facts.Work || '');
  const lower = calling.toLowerCase();
  // T-4172: the calling's own words, first letter small ("private, Heald's company, First Infantry").
  const said = lower in CALLINGS ? CALLINGS[lower] : calling.charAt(0).toLowerCase() + calling.slice(1);
  const where = (text) => text.match(/\b(?:household lives|their family|family|lives) ((?:in the blocks|on the|by the|near the|near) [^.]+?)(?:\.|, and )/)?.[1] ?? '';
  return {
    id: m.id ?? null,
    name: String(m.name ?? ''),
    first: firstName(m.name),
    sex: m.sex ?? sex ?? null,
    age: Number.isFinite(age) ? age : null,
    year: m.year ?? null,
    visit,
    rel: me?.relationship ?? '',
    born: bornIn,
    bornHere: /\bborn in Chicago\b/.test(own),
    came: Number(own.match(/\bcame to Chicago (?:about |in )?(\d{4})/)?.[1] ?? NaN) || null,
    calling,
    callingKey: lower,
    callingSaid: visit?.role ?? said,
    printed: !!facts.Calling && /directory/i.test(facts.Name ?? ''),
    worksAt: String(facts['Works at'] ?? '').replace(/^Works at /i, ''),
    livesAt: facts['Lives at'] || String(m.household ?? '').match(/\bat (\d[^,]*)$/)?.[1] || '',
    household: String(m.household ?? ''),
    // A boarding house the record names by what it is ("A boarding house of river men …"): its
    // head lodges there with the rest, as the card's history says.
    lodging: /^(A|An) /.test(String(m.household ?? '')),
    where: where(own) || where(house),
    // The household's church is the family's: a lodger's or a hired girl's own is not recorded.
    church: (own.match(/\bchurch is ((?:Sts?\. )?[^.]+)\./)
      ?? (['head', 'wife', 'son', 'daughter'].includes(me?.relationship) ? house.match(/\bchurch is ((?:Sts?\. )?[^.]+)\./) : null))?.[1] ?? '',
    shops: own.match(/goes down town to the stores, to (.+?) and along the street/)?.[1] ?? '',
    sundays: /Sunday afternoons to (?:herself|himself)/.test(own),
    kin: (m.kin ?? []).filter((k) => k.id !== m.id).map((k) => ({ ...k, age: statedAge(k.age, k.ageSpan) })),
    // T-4186: the household's roots (1835's records), a Native card's people, and its reconstructed history.
    roots: m.roots ?? null,
    people: facts.People ?? '',
    history: m.historyIsStory && Array.isArray(m.story) ? m.story : null,
  };
}

const kinOf = (f, ...rels) => f.kin.filter((k) => rels.includes(k.relationship));
/** T-4186: a name the record keeps only an initial of ("E. H. Mulford"): said by the surname, or not at all. */
const initial = (k) => /^[A-Z]\.?$/.test(firstName(k?.name));
const ageWords = (a) => (a == null ? '' : a < 1 ? 'a baby' : num(a));
/** "Matthew, who is seven, and Sarah, who is five", or the eldest and the youngest of a long list. */
function namesWithAges(list) {
  // T-4172: a child the record names by the surname alone is counted, not named; with no ages the
  // record's own order stands (eldest first, as a household lists them), so no eldest is named twice.
  const named = list.filter((k) => firstName(k.name) && firstName(k.name) !== surnameOf(k.name));
  const kids = named.every((k) => k.age == null) ? named : [...named].sort((a, b) => (b.age ?? 0) - (a.age ?? 0));
  if (!kids.length) return 'their names are not written down';
  const one = (k) => (k.age == null ? firstName(k.name) : k.age < 1 ? `${firstName(k.name)}, who is a baby` : `${firstName(k.name)}, who is ${num(k.age)}`);
  if (kids.length > 4) return `the eldest is ${one(kids[0])}, and the youngest is ${one(kids[kids.length - 1])}`;
  if (kids.length === 1) return one(kids[0]);
  const head = kids.slice(0, -1).map(one).join(', ');
  return `${head}${kids.every((k) => k.age == null) ? '' : ','} and ${one(kids[kids.length - 1])}`;
}
const where = (born) => (STATES.has(born) ? born : born.split(',')[0].trim());
const country = (born) => (STATES.has(born) ? born : born.split(',').slice(-1)[0].trim());
const pick = (list, key) => list[hash(key) % list.length];

/** The classes the scene's library files this life under, one per slot (null where none). */
export function lifeClasses(lib, f) {
  const t = lib?.life_classes ?? {};
  if (!t.work) return [null, null, null, null];
  const kid = f.age != null && f.age < 16;
  const abroad = f.born && !STATES.has(f.born);
  let roots = null;
  if (f.bornHere) roots = 'chicago';
  else if (kid) roots = abroad ? 'abroad' : null;
  else if (abroad) roots = Object.entries(t.roots ?? {}).find(([com]) => (f.community ?? '') === com)?.[1] ?? null;
  else if (t.roots?.[f.community] === 'black') roots = 'black';
  else roots = (t.east ?? []).includes(f.born) ? 'east' : (t.west ?? []).includes(f.born) ? 'west' : null;
  let work = t.work[f.callingKey] ?? t.work[f.callingSaid] ?? null;
  if (!work && !f.calling && f.sex === 'f' && f.rel === 'daughter' && !kid) work = 'home';
  if (!work && !f.calling && f.sex === 'f' && f.rel === 'head') work = 'house';
  const kids = kinOf(f, 'son', 'daughter').length;
  const wife = kinOf(f, 'wife').length > 0;
  let family = null;
  if ((f.rel === 'son' || f.rel === 'daughter') && kid) family = kids ? 'child_sibs' : 'child_only';
  else if (f.rel === 'son') family = 'son';
  else if (f.rel === 'daughter') family = 'daughter';
  else if (f.rel === 'boarder' || (f.lodging && f.rel === 'head' && f.sex !== 'f')) family = 'boarder';
  else if (f.rel === 'servant') family = 'servant';
  else if (f.rel === 'wife') family = (f.age ?? 0) >= 45 ? (kids ? 'wife_older' : 'wife_grown') : (kids ? 'wife_kids' : 'wife_couple');
  else if (f.rel === 'head' && f.sex === 'f') family = kids ? 'widow' : 'alone_f';
  else if (f.rel === 'head') family = wife ? ((f.age ?? 0) >= 50 ? (kids ? 'older' : 'grown') : (kids ? 'kids' : 'couple')) : 'alone';
  const hopes = f.age == null ? null : kid ? 'child' : f.age < 30 ? 'young' : f.age < 50 ? 'mid' : 'old';
  return [roots, work, family, hopes];
}

function rootsFacts(f) {
  const kid = f.age != null && f.age < 16;
  const by = f.year && f.age != null ? f.year - f.age : null;
  const here = f.bornHere || (f.born === 'Illinois' && f.came && by && f.came <= by);
  const place = here ? 'right here in Chicago' : f.born ? `in ${f.born}` : '';
  const ageAt = f.came && by ? f.came - by : null;
  const came = !here && f.came && ageAt != null && ageAt >= 0
    ? `${kid || f.rel === 'son' || f.rel === 'daughter' ? 'we' : 'I'} came to Chicago about ${f.came}${ageAt < 2 ? ', when I was a baby' : ageAt < 16 ? `, when I was ${num(ageAt)}` : ''}`
    : '';
  if (kid) {
    const out = [f.age != null && f.age >= 1 ? `I'm ${num(f.age)} ${f.age === 1 ? 'year' : 'years'} old.` : ''];
    if (place) out.push(`I was born ${place}${came ? `, and ${came}` : ''}.`);
    return out.filter(Boolean).join(' ');
  }
  if (!place) return came ? `${cap(came)}.` : householdRootsFacts(f);
  return `I was born ${place}${by ? ` about ${by}` : ''}${came ? `, and ${came}` : ''}.`;
}

const FAMILY = new Set(['head', 'wife', 'son', 'daughter']);
/** T-4186: a place as the household's record writes it ("New York.", "The Mid-Atlantic states", "Mackinaw; his father …"), said after "from". */
const PLACE_ABBR = [[/\bCo\./g, 'County'], [/\bN\. ?Y\.?$/, 'New York'], [/\bN\. ?H\.?$/, 'New Hampshire'], [/\bConn\.?$/, 'Connecticut'],
  [/\bMd\.?$/, 'Maryland'], [/\bEng\.?$/, 'England'], [/\bMass\.?$/, 'Massachusetts'], [/\bVt\.?$/, 'Vermont'], [/\bPa\.?$/, 'Pennsylvania']];
const placeWords = (from) => PLACE_ABBR.reduce((t, [re, w]) => t.replace(re, w), String(from ?? '').split(';')[0].trim())
  .replace(/\.$/, '').replace(/^The /, 'the ');
/**
 * T-4186: where a household came to Chicago from, when, and why, as its record says (1835's
 * households carry these where the people have no birthplace of their own), said by one of the
 * family. A lodger or a hired hand is not of the household's roots and says none of them.
 */
const PEOPLE_OF = {
  irish: { said: 'Irish', home: 'Ireland' },
  british: { said: 'English', home: 'England|Britain|Scotland|Wales' },
  german: { said: 'German', home: 'German' },
  french_canadian: { said: 'of the old French families', home: 'French' },
  yankee: { notFrom: /^(England|Ireland|Scotland|Germany)/ },
  new_york: { notFrom: /^(England|Ireland|Scotland|Germany)/ },
};

/** A drawn origin the people they are of would gainsay on the card (an Irish family "from New England"). */
const gainsaid = (r) => {
  const kind = r?.drawn ? PEOPLE_OF[r.community] : null;
  return !!kind && ((kind.home && !new RegExp(kind.home).test(placeWords(r.from))) || (kind.notFrom?.test(placeWords(r.from)) ?? false));
};

function householdRootsFacts(f) {
  const r = f.roots;
  if (!r) return '';
  // A member the census tallies without a relation is of the household; its roots are the household's.
  if (f.rel === 'household_member' && !r.garrison) {
    const from = /^Chicago\b/.test(r.from) ? '' : placeWords(r.from);
    return from || r.came ? `The household I live in came to Chicago${from ? ` from ${from}` : ''}${r.came ? ` ${r.cameRead ? 'in' : 'about'} ${r.came}` : ''}.` : '';
  }
  if (!FAMILY.has(f.rel)) return '';
  const kid = f.rel === 'son' || f.rel === 'daughter';
  // A head with no family in the house came alone, as far as the record says.
  const alone = f.rel === 'head' && !f.kin.some((k) => FAMILY.has(k.relationship));
  let We = kid ? 'My family' : alone ? 'I' : 'We';
  const out = [];
  const here = /^Chicago\b/.test(r.from) && /born/.test(r.from);
  let from = here ? '' : placeWords(r.from);
  const year = r.came ? ` ${r.cameRead ? 'in' : 'about'} ${r.came}` : '';
  // The card names the people they are of (an Irish family, a Yankee); where the household's
  // origin is only drawn, the story says that too, and never a drawn country that gainsays it.
  const kind = PEOPLE_OF[r.community];
  if (r.drawn && kind && !here) {
    if (kind.home && !new RegExp(kind.home).test(from)) {
      out.push(`${kid ? 'My family is' : alone ? 'I am' : 'We are'} ${kind.said}.`);
      if (kid) We = 'We';
    }
    if (kind.notFrom && kind.notFrom.test(from)) from = '';
  }
  if (here) out.push(kid ? 'I was born right here at Chicago.' : 'I was born right here at Chicago, at the settlement.');
  else if (from || year) out.push(`${We} came to Chicago${from ? ` from ${from}` : ''}${year}.`);
  const why = here ? '' : String(r.why ?? '').trim().replace(/\.$/, '');
  if (why) {
    const them = kid ? 'my family' : alone ? 'me' : 'us';
    const who = f.rel === 'head' ? 'I was' : f.rel === 'wife' ? 'My husband was' : 'My father was';
    if (/^To /.test(why)) out.push(`${We} came ${why.replace(/^To /, 'to ')}.`);
    else if (/^(Ordered|Sent|Posted|Appointed) /.test(why)) out.push(`${who} ${why.charAt(0).toLowerCase()}${why.slice(1)}.`);
    else if (/^Following /.test(why)) out.push(`${We} came ${why.charAt(0).toLowerCase()}${why.slice(1).replace(/\btheir\b/g, 'our')}.`);
    else out.push(`What brought ${them} here was ${why.charAt(0).toLowerCase()}${why.slice(1)}.`);
  }
  return out.join(' ');
}

/* T-4186: a Native card's reconstructed history (tools/native_cards_1812.py writes it from a few
 * set sentences), told by the person: each sentence it is made of, in the first person. A
 * sentence not known here is left untold rather than turned by guesswork; one about a later
 * year (the treaties they signed) is no story of the day. */
const GATHERED = '1812-08-13';
const FIRST_PERSON = new Map([
  ['He hunts deer in the oak openings, and in the fall goes after ducks and geese in the marshes of the Calumet.',
    'I hunt deer in the oak openings, and in the fall I go after ducks and geese in the marshes of the Calumet.'],
  ["The winter before, he hunted with his family on the Kankakee and traded the skins at Kinzie's for powder, cloth and kettles.",
    "Last winter I hunted with my family on the Kankakee, and traded the skins at Kinzie's for powder, cloth and kettles."],
  ['In the spring he helped at the sugar camp, and in summer fished the river and the lake while the corn grew at the village.',
    "In the spring I helped at the sugar camp, and this summer I've fished the river and the lake while the corn grows at the village."],
  ['He has a pony, and some winters went as far as the Wabash to hunt.', "I have a pony, and some winters I've gone as far as the Wabash to hunt."],
  ['He knows the portage and the Des Plaines from carrying canoes and packs across it in high water and low.',
    'I know the portage and the Des Plaines from carrying canoes and packs across it in high water and low.'],
  ["The village's children run between the lodges and the river; the older ones carry wood and water for the kettle.",
    "We children of the village run between the lodges and the river; the older ones carry wood and water for the kettle."],
  ['The children of the lodges run between the canoes and the river, and the older ones carry wood and water for the kettle.',
    'We children of the lodges run between the canoes and the river, and the older ones carry wood and water for the kettle.'],
  ['This summer is the first time this child has seen the fort, the soldiers and so many lodges in one place.',
    "This summer is the first time I've seen the fort, the soldiers and so many lodges in one place."],
  ["This child has grown up within sight of the fort, the soldiers and the traders' houses.",
    "I've grown up within sight of the fort, the soldiers and the traders' houses."],
  ['At Chicago he camps with the escort south-west of the fort, with his pony.', 'Here I camp with the escort, south-west of the fort, with my pony.'],
  ["She planted and hoed the village's corn, beans and squash in the spring, and made the rush and cattail mats the lodges here are covered with.",
    "In the spring I planted and hoed the village's corn, beans and squash, and I made the rush and cattail mats our lodges here are covered with."],
  ['In March and April she boiled maple sap at the sugar camp and packed the sugar in birch-bark mococks to trade.',
    'In March and April I boiled maple sap at the sugar camp, and packed the sugar in birch-bark mococks to trade.'],
  ['She gathers wild rice and rushes in the marshes in late summer and dries berries for the winter.',
    'In late summer I gather wild rice and rushes in the marshes, and I dry berries for the winter.'],
  ["She dresses deerskins and sews moccasins, and is known at the Kinzies' for her work.", 'I dress deerskins and sew moccasins, and the Kinzies know me for my work.'],
  ['He has seen the French and the English traders come and go, and the Americans build the fort in 1803.',
    'I have seen the French and the English traders come and go, and the Americans build the fort in 1803.'],
  ['He fishes the river from the bank below the lodges in the warm months, and in the fall goes after ducks and geese in the marshes.',
    'In the warm months I fish the river from the bank below the lodges, and in the fall I go after ducks and geese in the marshes.'],
  ['She boils maple sap in the spring and packs the sugar in birch-bark boxes for the factory, and dresses the deerskins her husband brings in.',
    'In the spring I boil maple sap and pack the sugar in birch-bark boxes for the factory, and I dress the deerskins my husband brings in.'],
  ["She keeps the mats of the lodges in repair, pounds the corn traded from the villages, and sews moccasins that the post's families buy.",
    "I keep the mats of the lodges in repair, pound the corn traded from the villages, and sew moccasins that the post's families buy."],
]);
/** "his father Red Loon Wing, his mother Swift Rabbit Woman and his sister Little Loon Wing (2)", said by them. */
function lodgeKin(list) {
  const items = list.split(/, (?=(?:his|her) )| and (?=(?:his|her) )/).map((t) => t.match(/^(?:his|her) ((?:\S+'s )?\S+) (.+?)(?: \((\d+)\))?$/));
  if (!items.length || items.some((m) => !m)) return '';
  const one = ([, rel, name, age]) => `my ${rel}, ${name}${age == null ? '' : Number(age) < 1 ? ', who is a baby' : `, who is ${num(Number(age))}`}`;
  const said = items.map(one);
  return said.length === 1 ? said[0] : `${said.slice(0, -1).join('; ')}; and ${said[said.length - 1]}`;
}
export function historyInFirstPerson(f, day) {
  const roots = [], work = [], family = [], here = [];
  const kid = f.age != null && f.age < 16;
  if (kid && f.age >= 1) roots.push(`I'm ${num(f.age)} ${f.age === 1 ? 'year' : 'years'} old.`);
  const after13 = !day || day >= GATHERED;
  for (const para of f.history ?? []) {
    const t = String(para).trim();
    let m;
    if ((m = t.match(/^(?:His|Her) family is put with (.+?)(?: \([^)]*\))?, one of the bands of the Chicago country Governor Edwards described that spring\.$/))) {
      const people = String(f.people ?? '').split(/[ (;,]/)[0];
      // "the village on the Little Calumet, on the Little Calumet, …": a place its name already says, once.
      const [name, ...rest] = m[1].split(', ');
      const band = rest.length && name.includes(rest[0].replace(/^(?:on|at|by|in) (?:the )?/, '')) ? [name, ...rest.slice(1)].join(', ') : m[1];
      roots.push(`${people && /^[A-Z][a-z]+$/.test(people) ? `I am ${people}, and my` : 'My'} family is of ${lowerFirst(band)}.`);
    } else if ((m = t.match(/^He came from the (Miami towns about Fort Wayne) on (the upper Wabash and the Maumee), by Fort Wayne, and rode to Chicago with William Wells's escort, which reached the fort on the 13th\.$/))) {
      roots.push(`I am Miami. I came from the ${m[1]}, on ${m[2]}${after13 ? ", and rode here with William Wells's escort; we reached the fort on the 13th" : ''}.`);
    } else if ((m = t.match(/^(?:He|She) is of the (.+?) gens(?: \([^)]*\))?, and (?:his|her) children are of it after (?:him|her)\.$/))) {
      roots.push(`I am of the ${m[1]} gens, and my children are of it after me.`);
    } else if ((m = t.match(/^(?:He|She) is of the (.+?) gens(?: \([^)]*\))?, (?:his|her) father's, and (?:his|her) name is a name of childhood, to be put aside for another as (?:he|she) grows up\.$/))) {
      roots.push(`I am of the ${m[1]} gens, my father's. My name is a name of childhood, to be put aside for another as I grow up.`);
    } else if ((m = t.match(/^She is of the (.+?) gens(?: \([^)]*\))?; her husband, since no one married within the gens, is of another, and her children are of his\.$/))) {
      roots.push(`I am of the ${m[1]} gens. My husband is of another, since no one marries within the gens, and my children are of his.`);
    } else if ((m = t.match(/^In lodge no\. (\d+) (?:he|she) lives with (.+)\.$/))) {
      const kin = lodgeKin(m[2]);
      family.push(kin ? `I live in lodge number ${num(Number(m[1]))} with ${kin}.` : `I live in lodge number ${num(Number(m[1]))}.`);
    } else if ((m = t.match(/^(?:He|She) is here with (.+)\.$/))) {
      const kin = lodgeKin(m[1]);
      if (kin) family.push(`I am here with ${kin}.`);
    } else if (/^(?:He|She) came in when the bands gathered at Chicago in August, and on the 13th was given cloth and blankets when the goods were handed out\.$/.test(t)) {
      here.push(`I came in when the bands gathered here this month${after13 ? ', and on the 13th I was given cloth and blankets when the goods were handed out' : ''}.`);
    } else if (/^When the bands gathered at Chicago in August (?:he|she) was already here, and on the 13th was given cloth and blankets with the rest when the goods were handed out\.$/.test(t)) {
      here.push(`When the bands gathered here this month I was already here${after13 ? ', and on the 13th I was given cloth and blankets with the rest when the goods were handed out' : ''}.`);
    } else if (FIRST_PERSON.has(t)) {
      (/camps with the escort/.test(t) ? here : work).push(FIRST_PERSON.get(t));
    }
  }
  return [roots.join(' '), work.join(' '), family.join(' '), here.join(' ')];
}

const ORDINAL = ['', 'first', 'second', 'third', 'fourth'];
function workFacts(f, cls, coloured) {
  if (f.visit) return f.visit.work;
  const out = [];
  // T-4186: a soldier of 1835's garrison says his company and regiment.
  const g = f.roots?.garrison;
  if (g && /^soldier$/i.test(f.callingKey) && (f.rel === 'household_member' || f.rel === 'head')) {
    return `I'm a soldier of the ${g.company ? `${ORDINAL[g.company] ?? g.company} company of the ` : ''}${g.regiment}.`;
  }
  const w = lowerFirst(f.worksAt);
  if (f.printed && f.callingSaid) out.push(`The city directory has me down as ${an(f.callingSaid)}.`);
  else if (f.callingSaid && !(coloured && SAID_BY_COLOUR.has(cls))) {
    if (cls === 'house' || (!cls && f.rel === 'wife' && f.callingKey === 'domestic')) out.push(f.rel === 'head' ? 'I keep the house myself.' : 'I keep the house.');
    else if (cls === 'servant') out.push('I am the hired girl.');
    else if (cls === 'school') out.push('I go to school.');
    else if (cls === 'little') out.push("I don't go to school yet.");
    else if (f.callingKey === 'widow') out.push("I'm a widow.");
    else out.push(pick([`I'm ${an(f.callingSaid)}.`, `I work as ${an(f.callingSaid)}.`], `${f.id}:calling`));
  }
  // T-4172: a servant with no library class (a year without its library) says whose house too.
  if ((cls === 'servant' || (!cls && f.rel === 'servant')) && f.kin.some((k) => k.relationship === 'head')) {
    const head = kinOf(f, 'head')[0];
    out.push(`I work for the ${plural(surnameOf(head.name))}, and I live in${f.sundays ? '. My Sunday afternoons are my own' : ''}.`);
  }
  if (w) {
    if (/\bat her quay\b|^an? (?:tug|schooner|canal boat|propeller|brig|bark|scow|steamer|three-masted)/.test(w)) out.push(`This week I'm working aboard ${w}.`);
    else if (/\bgoing up\b/.test(w)) out.push(`Just now I'm working on ${w}.`);
    else if (/^a beat\b/.test(w)) out.push(`I walk ${w}.`);
    else if (/^a corner by\b/.test(w)) out.push(`I sell my papers on ${w}.`);
    else if (/^\d/.test(w)) out.push(`I work at ${w}.`);
    else if (/^[A-Z]/.test(w)) out.push(`I work for ${w}.`);
    else out.push(pick([`On working days I go to ${w}.`, `Every working day I go to ${w}.`], `${f.id}:workplace`));
  }
  if (f.shops) out.push(`Some weekday afternoons I go down town to the stores, to ${f.shops}.`);
  return out.join(' ');
}

function familyFacts(f) {
  const out = [];
  const head = kinOf(f, 'head')[0] ?? null;
  const wife = kinOf(f, 'wife')[0] ?? null;
  const kids = kinOf(f, 'son', 'daughter');
  const boarders = kinOf(f, 'boarder');
  const servants = kinOf(f, 'servant');
  const surname = surnameOf(head?.name ?? f.name);
  const children = (we) => (kids.length ? `${we} ${num(kids.length)} ${kids.length === 1 ? 'child' : 'children'}: ${namesWithAges(kids)}.` : '');
  const work = (k) => { const c = callingWords(k?.occupation).toLowerCase(); const s = c in CALLINGS ? CALLINGS[c] : c; return s ? an(s) : ''; };
  // T-1407: a ship's hand or a man of the harbour works has no household here to tell of.
  if (f.roots?.stay?.hand) return '';
  if (f.lodging && (f.rel === 'boarder' || f.rel === 'head')) {
    const others = f.kin.length;
    out.push(`I lodge in ${lowerFirst(f.household)}${others ? `, with ${num(others)} other ${f.kin.every((k) => k.sex !== 'f') ? 'men' : 'lodgers'}` : ''}.`);
  } else if (f.rel === 'head' && f.sex !== 'f') {
    if (wife) {
      const same = wife.born && wife.born === f.born && !STATES.has(f.born);
      out.push(`My wife is ${firstName(wife.name)}${same ? `, and she comes from ${where(f.born)} too` : ''}.`);
      out.push(children('We have'));
    } else if (kids.length) out.push(children('I have'));
    else if (!f.kin.some((k) => !['servant'].includes(k.relationship))) out.push(sideOf(f) && !f.kin.length ? `I live on my own, ${sideOf(f)}.` : 'I live on my own.');
  } else if (f.rel === 'head') {
    if (kids.length) out.push(`I'm a widow, with ${num(kids.length)} ${kids.length === 1 ? 'child' : 'children'} at home: ${namesWithAges(kids)}.`);
    else if (!f.kin.some((k) => !['servant'].includes(k.relationship))) out.push(sideOf(f) && !f.kin.length ? `I live on my own, ${sideOf(f)}.` : 'I live on my own.');
  } else if (f.rel === 'wife') {
    if (head) out.push(`My husband is ${initial(head) ? `Mr. ${surnameOf(head.name)}` : firstName(head.name)}${work(head) ? `, ${work(head)}` : ''}.`);
    out.push(children('We have'));
  } else if (f.rel === 'son' || f.rel === 'daughter') {
    if (head && wife) out.push(`I live with my father${initial(head) ? '' : `, ${firstName(head.name)},`} and my mother, ${firstName(wife.name)}.${work(head) ? ` My father is ${work(head)}.` : ''}`);
    else if (head) out.push(`I live with my ${head.sex === 'f' || /^(Mrs|Miss)\b/.test(head.name) ? 'mother' : 'father'}${initial(head) ? '' : `, ${firstName(head.name)}`}.`);
    if (kids.length) {
      const b = kids.filter((k) => k.relationship === 'son').length;
      const g = kids.length - b;
      const count = (n, one, many) => (n === 1 ? `a ${one}` : `${num(n)} ${many}`);
      const words = [b ? count(b, 'brother', 'brothers') : '', g ? count(g, 'sister', 'sisters') : ''].filter(Boolean);
      // Said in the order the names follow: the eldest's first.
      const eldest = [...kids].sort((x, y) => (y.age ?? 0) - (x.age ?? 0))[0];
      const word = (eldest?.relationship === 'daughter' && words.length > 1 ? words.reverse() : words).join(' and ');
      out.push(`I have ${word}: ${namesWithAges(kids)}.`);
    }
  } else if (f.rel === 'boarder') {
    if (head) out.push(`I board with the ${plural(surname)}.`);
  } else if (f.rel === 'servant' && kids.length && f.sex === 'f' && (!f.callingKey || /servant|nurse|maid|domestic|girl/.test(f.callingKey))) {
    // T-4172: only a hired girl or a nurse minds the children (a coachman or a cook does not)
    out.push(`They have ${num(kids.length)} ${kids.length === 1 ? 'child' : 'children'}, and I help to mind ${kids.length === 1 ? 'that one' : 'them'}.`);
  }
  if ((f.rel === 'head' || f.rel === 'wife') && boarders.length && !f.lodging) {
    out.push(`${num(boarders.length) === 'one' ? 'One boarder lives' : `${cap(num(boarders.length))} boarders live`} with us${boarders.length === 1 ? `, ${firstName(boarders[0].name)}` : ''}.`);
  }
  if ((f.rel === 'head' || f.rel === 'wife') && servants.length) {
    const s = servants[0];
    const named = firstName(s.name) && firstName(s.name) !== surnameOf(s.name) ? `, ${firstName(s.name)}` : '';
    out.push(`We keep ${s.sex === 'm' ? 'a hired man' : 'a hired girl'}${named}${s.born && !STATES.has(s.born) ? `, from ${country(s.born)}` : ''}.`);
  }
  return out.filter(Boolean).join(' ');
}

const SLEEPS = {
  'a tent at the landing place': 'we sleep in a tent at the landing place',
  'a store house thrown open': 'we sleep in a store house thrown open to us',
  'a room in a public house': 'we have a room in a public house',
  'the open sky upon the wharves': 'we sleep under the open sky, on the wharves',
  'the floor of a private house': 'we sleep on the floor of a private house',
  'the floor of that room': 'we sleep on the floor, where the houses are full',
};
function homeFacts(f) {
  if (f.visit) return f.visit.home;
  // T-4186: 1835's strangers of the season and its men in barracks.
  const stay = f.roots?.stay;
  if (stay?.hand === 'crew') return `I'm one of the hands of ${/name the column/.test(stay.of) ? 'a steamboat lying here' : stay.of}, and I sleep aboard her. I'll be gone when she sails.`;
  if (stay?.hand === 'works_gang') return "I'm at work on the harbour piers, for the government. The works find us our board.";
  if (stay && (FAMILY.has(f.rel) || f.rel === 'household_member')) {
    const waiting = /awaiting lots/.test(stay.cohort) ? "We're newly come, and waiting for our lots" : "We're here for the season";
    return `${waiting}${SLEEPS[stay.sleeps] ? `; for now ${SLEEPS[stay.sleeps]}` : ''}.`;
  }
  if (f.roots?.garrison?.formation === 'company' && f.rel === 'household_member') return 'I sleep in the barracks, at the fort.';
  if (f.lodging && !f.livesAt) return '';
  const family = ['head', 'wife', 'son', 'daughter'].includes(f.rel) && (f.rel !== 'head' || f.kin.some((k) => k.relationship !== 'boarder'));
  const who = family ? 'We live' : f.rel === 'servant' || f.rel === 'boarder' ? 'The house is' : 'I live';
  const at = f.livesAt ? `${who === 'The house is' ? '' : ' '}at ${f.livesAt}` : '';
  const out = [];
  if (at || f.where) out.push(`${who}${at}${f.where ? `${at ? ', ' : ' '}${f.where}` : ''}.`);
  // T-4186: 1835's households are placed by the part of the town they live in, where no lot is.
  else if (sideOf(f) && (family || (f.rel === 'head' && f.kin.length))) out.push(`${who} ${sideOf(f)}.`);
  if (f.church && f.rel !== 'boarder') out.push(pick([`On Sundays ${family ? 'we go' : 'I go'} to ${f.church}.`, `${family ? 'Our' : 'My'} church is ${f.church}.`], `${f.id}:church`));
  return out.join(' ').replace(/^The house isat/, 'The house is at');
}

const SIDES = { south: 'on the south side of the river', north: 'on the north side of the river', west: 'on the west side, past the forks', fort: 'at the fort' };
/** The part of the town a household is placed in, where its record gives no lot (the town of the 1830s). */
const sideOf = (f) => (!f.livesAt && (f.year ?? 9999) < 1850 ? SIDES[f.roots?.side] ?? '' : '');

/** The story's title: what they are and where they come from. */
function titleOf(f, cls) {
  const from = f.bornHere || (/^Chicago\b/.test(f.roots?.from ?? '') && /born/.test(f.roots?.from ?? '') && FAMILY.has(f.rel)) ? 'Chicago born' : f.born ? `From ${where(f.born)}` : f.people && /^[A-Z][a-z]+$/.test(f.people) && f.history ? f.people
    : f.roots?.from && FAMILY.has(f.rel) && !/^Chicago\b/.test(f.roots.from) && !gainsaid(f.roots) ? `From ${placeWords(f.roots.from)}` : 'My story';
  const plain = !cls || ['house', 'home', 'school', 'little', 'servant'].includes(cls) || f.callingKey === 'widow';
  if (plain || !f.callingSaid || (f.age != null && f.age < 16)) return from;
  if (!f.born && !f.bornHere) return cap(an(f.callingSaid));
  return f.bornHere ? `${cap(an(f.callingSaid))}, Chicago born` : `${cap(an(f.callingSaid))} from ${where(f.born)}`;
}

const inWindow = (t, day) => !day || ((!t.from || day >= t.from) && (!t.to || day <= t.to));

/**
 * A person's own story from their card's model, with the scene library's colour.
 * @param {object} lib    the scene's tales file (`life`, `life_slots`, `life_classes`)
 * @param {object} model  person-card.js personModel of their record
 * @param {{ date?: string|null, sex?: string|null, community?: string|null }} [o]
 * @returns {{ id: string, title: string, text: string[], segments: string[], say: string[] } | null}
 *          null only where the record says nothing of them at all
 */
export function lifeStory(lib, model, { date = null, sex = null } = {}) {
  if (!model) return null;
  const f = lifeFacts(model, { sex, date });
  f.community = String((model.facts ?? []).find((x) => x.label === 'Community')?.value ?? '').split(' (')[0];
  const classes = lifeClasses(lib, f);
  const day = date ? String(date).slice(0, 10) : null;
  // T-4186: a life written in the person's own words (1812's named people) is told as written,
  // each paragraph on the days it holds.
  if (Array.isArray(model.ownWords)) {
    const text = model.ownWords.filter((p) => typeof p === 'string' || inWindow(p, day)).map((p) => (typeof p === 'string' ? p : String(p.text ?? ''))).filter(Boolean);
    if (text.length) {
      // Their household as the record gives it, where their own words name none of it.
      const kin = familyFacts(f);
      const names = String(kin ?? '').match(/\b[A-Z][a-z]{2,}\b/g)?.filter((w) => !/^(My|We|Our|The|They|And|She|His|Her)$/.test(w)) ?? [];
      const bare = kin?.match(/\b(?:wife|husband) is ([A-Z][a-z]+)\./)?.[1];
      if (kin && names.length && f.rel !== 'wife' && !(bare && f.name.includes(bare)) && !names.some((w) => text.some((t) => t.includes(w)))) {
        const at = model.ownWords.findIndex((p) => typeof p !== 'string');
        text.splice(at < 0 ? text.length : Math.min(at, text.length), 0, kin);
      }
      return { id: `life:${f.id}:own`, title: titleOf(f, null), text, segments: [], say: [], rooted: true, enough: true,
        note: 'Their life as written of them, told in their own words, and only what had happened by this day.' };
    }
  }
  // T-4186: a Native card's reconstructed history, told by them.
  const history = f.history ? historyInFirstPerson(f, day) : null;
  if (history && history.filter(Boolean).length >= 2) {
    return { id: `life:${f.id}:history`, title: titleOf(f, null), text: history.filter(Boolean), segments: [], say: [], rooted: true, enough: true,
      note: 'A reconstructed life, told from their record: their people, band and family, and the summer they are in.' };
  }
  const who = { sex: f.sex, age: f.age };
  const slots = ['roots', 'work', 'family', 'hopes'];
  const facts = [rootsFacts(f), null, familyFacts(f), homeFacts(f)];
  const picked = [];
  const text = [];
  for (const [i, slot] of slots.entries()) {
    const cls = classes[i];
    const fits = !cls ? [] : (lib?.life ?? []).filter((s) => s.slot === slot && s.fits === cls && suits(s, who) && inWindow(s, day)
      && (!s.with || s.with.some((c) => classes.includes(c))));
    let said = i === 1 ? workFacts(f, cls, fits.some((s) => !s.bare)) : facts[i];
    const usable = fits.filter((s) => !s.bare || !said);
    const seg = usable.length ? usable[hash(`${f.id}:${slot}`) % usable.length] : null;
    if (i === 1 && seg) said = workFacts(f, cls, true);
    if (seg) picked.push(seg);
    // An address the record ends in a full stop ("51 Washington av.") ends its sentence once.
    const para = [said, ...(seg?.text ?? [])].filter(Boolean).join(' ').replace(/\.\./g, '.');
    if (para) text.push(para);
  }
  if (!text.length) return null;
  return {
    id: `life:${f.id}${picked.length ? `:${picked.map((s) => s.id).join('+')}` : ''}`,
    title: titleOf(f, classes[1]),
    text,
    segments: picked.map((s) => s.id),
    say: picked.filter((s) => s.voice !== 'later').flatMap((s) => s.text ?? []),
    // T-4172: whether the record says where they come from (a story without it is thin outside 1871)
    rooted: !!facts[0],
    // T-4186: enough of their own to tell, where the scene's library files no lives (Kevin
    // 2026-12-13: "People in 1812 and 1835 still tell a town story, because their records are too
    // thin"): two things of their own at least.
    enough: text.length >= 2,
  };
}

/* T-4185 (Kevin 2026-12-13: "Crowd extras still can't tell stories"): a figure of the crowd no
 * record names (stand-ins.js `extra:` ids) tells a life of its own all the same: the scene
 * library's segments for a life like the one its stand-in's row files (sex, age, where from,
 * what work), picked by the figure's own key, so it tells the same life each time and no two of
 * the crowd tell the same one. No facts: nothing of the stand-in's own record is said. */
const EXTRA_ROOTS = { irish: 'irish', german: 'german', scandinavian: 'scandinavian', bohemian: 'bohemian', british: 'british', french: 'french', black: 'black' };
const EXTRA_WORK = [['needlewoman', 'needle'], ['workman', 'labor'], ['tradesman', 'trade'], ['gentleman', 'office'], ['lady', 'house'], ['woman', 'house'],
  ['newsboy', 'newsboy'], ['youth', 'errand']];
export function extraLife(lib, personId, { date = null } = {}) {
  if (!isExtra(personId) || !lib?.life_classes?.work || !Array.isArray(lib.life)) return null;
  const donor = standInOf(lib.stand_ins, personId);
  const row = donor ? lib.tellers?.[donor] : null;
  if (!row) return null;
  const who = readTeller(row);
  const kid = who.child || (who.age != null && who.age < 16);
  const work = kid ? ((who.age ?? 8) < 6 || who.roles.includes('toddler') ? 'little' : 'school')
    : EXTRA_WORK.find(([r]) => who.roles.includes(r))?.[1] ?? null;
  const hopes = who.age == null ? null : kid ? 'child' : who.age < 30 ? 'young' : who.age < 50 ? 'mid' : 'old';
  const classes = [EXTRA_ROOTS[who.origin] ?? null, work, null, hopes];
  const day = date ? String(date).slice(0, 10) : null;
  const picked = [];
  for (const [i, slot] of (lib.life_slots ?? ['roots', 'work', 'family', 'hopes']).entries()) {
    const cls = classes[i];
    if (!cls) continue;
    const fit = lib.life.filter((t) => t.slot === slot && t.fits === cls && suits(t, who) && inWindow(t, day)
      && (!t.with || t.with.some((c) => classes.includes(c))));
    if (fit.length) picked.push(fit[hash(`${personId}:${slot}`) % fit.length]);
  }
  if (!picked.length) return null;
  return {
    id: `life:${personId}:${picked.map((t) => t.id).join('+')}`,
    title: 'My story',
    text: picked.map((t) => (t.text ?? []).join(' ')).filter(Boolean),
    segments: picked.map((t) => t.id),
    say: picked.filter((t) => t.voice !== 'later').flatMap((t) => t.text ?? []),
    rooted: !!classes[0],
    enough: true,
    note: 'A reconstructed life: no record names them, so it is true to their time and their kind of work, not to them.',
  };
}
