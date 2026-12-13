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
 * person's own and are text only until voicing is approved.
 */
import { hash, suits } from './tales.js';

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
  return n.replace(/^(Mrs?\.|Miss|Dr\.|Rev\.)\s+/, '').split(/\s+/)[0] ?? '';
};
/** T-4172: a calling as a record keeps it ("hotel_keeper", "none_recorded", "waitress, house") said in a sentence. */
const callingWords = (c) => String(c ?? '').trim().replace(/^none.*/i, '').replace(/_/g, ' ').replace(/^(.+), (?:private )?house$/i, '$1 in a private house');
/** T-4172: an age the record states (an age band a decade wide, as 1835's, is no age to tell). */
const statedAge = (age, span) => ((span ?? 0) > 1 ? null : age);
const surnameOf = (name) => String(name ?? '').trim().split(/\s+/).slice(-1)[0] ?? '';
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

/** The facts a story is told from, read from the card's model. */
export function lifeFacts(model, { sex = null } = {}) {
  const m = model ?? {};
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
    rel: me?.relationship ?? '',
    born: bornIn,
    bornHere: /\bborn in Chicago\b/.test(own),
    came: Number(own.match(/\bcame to Chicago (?:about |in )?(\d{4})/)?.[1] ?? NaN) || null,
    calling,
    callingKey: lower,
    callingSaid: said,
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
  };
}

const kinOf = (f, ...rels) => f.kin.filter((k) => rels.includes(k.relationship));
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
  if (!place) return came ? `${cap(came)}.` : '';
  return `I was born ${place}${by ? ` about ${by}` : ''}${came ? `, and ${came}` : ''}.`;
}

function workFacts(f, cls, coloured) {
  const out = [];
  const w = lowerFirst(f.worksAt);
  if (f.printed && f.callingSaid) out.push(`The city directory has me down as ${an(f.callingSaid)}.`);
  else if (f.callingSaid && !(coloured && SAID_BY_COLOUR.has(cls))) {
    if (cls === 'house') out.push(f.rel === 'head' ? 'I keep the house myself.' : 'I keep the house.');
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
  if (f.lodging && (f.rel === 'boarder' || f.rel === 'head')) {
    const others = f.kin.length;
    out.push(`I lodge in ${lowerFirst(f.household)}${others ? `, with ${num(others)} other ${f.kin.every((k) => k.sex !== 'f') ? 'men' : 'lodgers'}` : ''}.`);
  } else if (f.rel === 'head' && f.sex !== 'f') {
    if (wife) {
      const same = wife.born && wife.born === f.born && !STATES.has(f.born);
      out.push(`My wife is ${firstName(wife.name)}${same ? `, and she comes from ${where(f.born)} too` : ''}.`);
      out.push(children('We have'));
    } else if (kids.length) out.push(children('I have'));
    else if (!boarders.length) out.push('I live on my own.');
  } else if (f.rel === 'head') {
    if (kids.length) out.push(`I'm a widow, with ${num(kids.length)} ${kids.length === 1 ? 'child' : 'children'} at home: ${namesWithAges(kids)}.`);
    else if (!boarders.length) out.push('I live on my own.');
  } else if (f.rel === 'wife') {
    if (head) out.push(`My husband is ${firstName(head.name)}${work(head) ? `, ${work(head)}` : ''}.`);
    out.push(children('We have'));
  } else if (f.rel === 'son' || f.rel === 'daughter') {
    if (head && wife) out.push(`I live with my father, ${firstName(head.name)}, and my mother, ${firstName(wife.name)}.${work(head) ? ` My father is ${work(head)}.` : ''}`);
    else if (head) out.push(`I live with my ${head.sex === 'f' || /^(Mrs|Miss)\b/.test(head.name) ? 'mother' : 'father'}, ${firstName(head.name)}.`);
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

function homeFacts(f) {
  if (f.lodging && !f.livesAt) return '';
  const family = ['head', 'wife', 'son', 'daughter'].includes(f.rel) && (f.rel !== 'head' || f.kin.some((k) => k.relationship !== 'boarder'));
  const who = family ? 'We live' : f.rel === 'servant' || f.rel === 'boarder' ? 'The house is' : 'I live';
  const at = f.livesAt ? `${who === 'The house is' ? '' : ' '}at ${f.livesAt}` : '';
  const out = [];
  if (at || f.where) out.push(`${who}${at}${f.where ? `${at ? ', ' : ' '}${f.where}` : ''}.`);
  if (f.church && f.rel !== 'boarder') out.push(pick([`On Sundays ${family ? 'we go' : 'I go'} to ${f.church}.`, `${family ? 'Our' : 'My'} church is ${f.church}.`], `${f.id}:church`));
  return out.join(' ').replace(/^The house isat/, 'The house is at');
}

/** The story's title: what they are and where they come from. */
function titleOf(f, cls) {
  const from = f.bornHere ? 'Chicago born' : f.born ? `From ${where(f.born)}` : 'My story';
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
  const f = lifeFacts(model, { sex });
  f.community = String((model.facts ?? []).find((x) => x.label === 'Community')?.value ?? '').split(' (')[0];
  const classes = lifeClasses(lib, f);
  const day = date ? String(date).slice(0, 10) : null;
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
  };
}
