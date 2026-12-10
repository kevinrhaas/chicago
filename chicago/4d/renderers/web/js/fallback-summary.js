/**
 * fallback-summary.js — the opening of a building's card when nobody has written one
 * (T-2636, design doc "Field Navigator Mk II" §12).
 *
 * A notable building gets an AUTHORED front page, data/summaries/<id>.json, gated by
 * tools/compile_summaries.py. Everything else — most of the town — gets this: a summary
 * built from the sidecar by TEMPLATES, never by printing a raw field. The finding it
 * fixes is the owner's phone screenshot of the 1904 Glessner card (IMG_6942), which
 * opened with the address three times and "on parcel prairie_1800
 * (data/street_grid/1904.json)" twice, because the head printed `symbolic_location`
 * whole and the lead was composed around it.
 *
 * THE RULES, and the test (tools/test_fallback_summary.mjs) holds every structure in
 * every scene to them:
 *
 *  - The address is given ONCE, in the head. It is the first short, clean phrase of the
 *    recorded location — "1800 S. Prairie Avenue", "South bank of the main stem" — and
 *    never the whole field: the field carries survey reasoning, parcel ids and file
 *    paths that belong to the Evidence tab, where they still are. Other names (`aka`)
 *    that only restate the address are not repeated.
 *  - The summary is at most three sentences, each from a template filled with words
 *    the card already prints elsewhere: what it is (its use, its material, its
 *    storeys), when it was built or stood as the record dates it (never a bound), and
 *    who lived here or what it is today.
 *    Nothing is paraphrased and no adjective is added.
 *  - Every phrase that goes in is linted first — no id, snake_case word, file path,
 *    link or ticket number, the same refusals compile_summaries.py makes of an authored
 *    record — and a phrase that fails is LEFT OUT, never shown "cleaned". A visitor
 *    loses a clause; they never read plumbing.
 *
 * Pure: no DOM, so the test can run it over every sidecar in node.
 */

import { rangeEnds, whenSentence } from './range-words.js';

const SNAKE = /[A-Za-z0-9]+(?:_[A-Za-z0-9]+)+/g;
const PATH = new RegExp(
  '(?:(?<![\\w])(?:\\.{1,2}/|/)?(?:data|tools|docs|assets|renderers|generators|site|'
  + 'tickets|research|chicago|walk|js|css)/\\S*)'
  + '|(?:\\b[\\w.-]+\\.(?:json|jsonl|js|mjs|cjs|ts|py|sh|md|html?|css|glb|gltf|bin|png|'
  + 'jpe?g|webp|gif|svg|csv|tsv|txt|pdf|tiff?|xml|ya?ml)\\b)', 'gi');
const LINK = /\b(?:https?:\/\/|www\.)\S+/gi;
const TICKET = /\b(?:T|NAV|PR)-?#?\d{2,5}\b/g;

/**
 * What in a visitor-facing string a visitor must never see. The JavaScript twin of
 * `lint_string` in tools/compile_summaries.py; the test holds the two to the same cases.
 * @param {string} text
 * @returns {string[]} one entry per problem, empty when the text may be shown
 */
export function visitorTextProblems(text) {
  const t = String(text ?? '');
  const out = [];
  for (const m of t.matchAll(LINK)) out.push(`a link "${m[0]}"`);
  const scrubbed = t.replace(LINK, ' ');
  for (const m of scrubbed.matchAll(PATH)) out.push(`a file path "${m[0]}"`);
  for (const m of scrubbed.matchAll(SNAKE)) out.push(`an id or snake_case word "${m[0]}"`);
  for (const m of scrubbed.matchAll(TICKET)) out.push(`a ticket number "${m[0]}"`);
  return out;
}

/**
 * The builders' own talk, which a card's opening must never print (the owner, 2026-12-01,
 * of the 1871 ball grounds' Overview: "dont put technical dates and my name and talk about
 * rulings"). These are the words of the work log that a record's `change_note` carried
 * before `build_note` held them: when a piece was built and under what ticket, whose ask
 * it answered, what it replaced in the model. The reader overlay says a ticket as "other
 * work", so that and its kin are caught here too, in the places the log put them.
 * A history is about the building's own time; any of these is about ours.
 */
const BUILD_TALK = [
  [/\b20[0-9]{2}-[01][0-9]-[0-3][0-9]\b/, 'a work date'],
  [/\bKevin\b/, "the owner's name"],
  [/\bthe owner(?:'s|’s)?\s*(?:,|ruling|report|ask|request|note|said)|\bowner ruling\b/i, 'the owner'],
  [/\bruling\b(?!\s+(?:class|classes|family|families|house|party|elite|chiefs?|passion))|\bruled\s+(?:that|on|it)\b/i, 'a ruling'],
  [/\b(?:built|raised|rebuilt|added|refined|prepared|drawn|moved)\s+(?:by\s+)?(?:other|this|earlier|later) work\b/i, 'the work that built it'],
  [/(?:^|[.;:]\s+)(?:Other|This|Earlier|Later) work\b/, 'the work that built it'],
  [/\b(?:other|this|earlier|later) work(?:'s|’s)\b|\bpiece \d+ of\b/i, 'the work that built it'],
  [/\bflagged for review\b|\bnew record\b|\bnothing moved\b/i, 'a note on the record'],
  [/\b(?:archetype|massing|sidecar|generator|programme|count-unit|context fill|context city)\b/i, 'the model'],
  [/\bthis dataset\b|\bthe (?:1812|1835|1871|1904) scene\b|\bscene date\b|\bin the scene\b/i, 'the model'],
];

/**
 * What in a building's opening is the work log rather than the building's history.
 * @param {string} text
 * @returns {string[]} one entry per problem, empty when the text reads as history
 */
export function buildTalkProblems(text) {
  const t = String(text ?? '');
  const out = [];
  for (const [re, what] of BUILD_TALK) {
    const m = t.match(re);
    if (m) out.push(`${what} "${m[0].trim()}"`);
  }
  return out;
}

/** Abbreviations whose stop ends no sentence: titles, "Jr.", "Co.", "St." and an initial. */
const NOT_AN_END = /(?:\b(?:Mrs|Mr|Messrs|Dr|Rev|Capt|Col|Gen|Lt|Maj|Sgt|Jr|Sr|Co|Bros|St|Ft|Mt|No|vs)|\b[A-Z])$/;

/**
 * How many sentences a history runs to, for the Overview's three-sentence front page. A stop
 * after "Mrs", "Jr", "Co" or an initial ("H. O. Stone", "J. C. Cochrane") ends no sentence.
 * @param {string} text
 * @returns {number}
 */
export function sentenceCount(text) {
  const t = String(text ?? '');
  let n = 0;
  for (const m of t.matchAll(/[.!?](?=['’"”)]*(?:\s|$))/g)) {
    if (m[0] === '.' && NOT_AN_END.test(t.slice(0, m.index))) continue;
    n += 1;
  }
  return n;
}

/** The phrase if it may be shown as a building's history, else ''. */
export function history(text) {
  const t = clean(text);
  return t && !buildTalkProblems(t).length ? t : '';
}

/** The phrase if it may be shown, else ''. */
export function clean(text) {
  const t = String(text ?? '').trim();
  return t && !visitorTextProblems(t).length ? t : '';
}

const words = (t) => String(t).split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w));

/**
 * The address line: the first phrase of the recorded location that is short, says
 * something in words, and is clean. The location is cut at its first colon,
 * semicolon, comma, bracket or dash, and each piece is tried in order, so
 * "1800 S. Prairie Avenue: the south-west corner …, on parcel prairie_1800 (…)" gives
 * "1800 S. Prairie Avenue", and "Anonymous reconstructed roof in … cluster
 * wolcott_kinzie_core; between the north bank and Michigan Street" gives
 * "Between the north bank and Michigan Street". A lot address a source printed
 * (`lot_address`) comes first when the record has one. No clean piece, no line.
 * @param {object} sidecar
 * @returns {string}
 */
export function fallbackAddress(sidecar) {
  const lot = sidecar?.attributes?.lot_address?.value;
  if (typeof lot === 'string' && clean(lot) && words(lot).length <= 12) return lot.trim();
  const where = sidecar?.placement?.symbolic_location;
  if (typeof where !== 'string') return '';
  for (const raw of where.split(/[;:,()[\]]|\s[—–-]\s/)) {
    const piece = raw.trim().replace(/[.\s]+$/, '');
    if (!piece || !clean(piece)) continue;
    if (/^(anonymous|reconstructed|parcel|lot)\b/i.test(piece)) continue;
    const w = words(piece);
    if (w.length > 12 || w.filter((x) => /[A-Za-z]{2,}/.test(x)).length < 2) continue;
    return piece.charAt(0).toUpperCase() + piece.slice(1);
  }
  return '';
}

/** Lower-case, no punctuation, no compass letters — so "1800 Prairie Avenue" and
 *  "1800 S. Prairie Avenue" are one address. */
function addressKey(t) {
  return String(t).toLowerCase().replace(/[.,]/g, ' ')
    .replace(/\b(?:s|south|n|north|e|east|w|west)\b/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

/**
 * The other names the head may print: clean ones that do not restate the address.
 * @param {object} sidecar
 * @param {string} address  what fallbackAddress gave
 * @returns {string[]}
 */
export function otherNames(sidecar, address = '') {
  const aka = Array.isArray(sidecar?.aka) ? sidecar.aka : [];
  const key = address ? addressKey(address) : '';
  const seen = new Set();
  const out = [];
  for (const a of aka) {
    const t = clean(a);
    if (!t) continue;
    const k = addressKey(t);
    if ((key && k === key) || seen.has(k)) continue;
    seen.add(k);
    out.push(t);
  }
  return out;
}

/**
 * The title the card prints. The record's name, less what a visitor must not read: a
 * bracketed aside carrying an id or a ticket number ("(district draft; refined by
 * T-1894)") is dropped whole, and a name that opens with the address the head already
 * gives ("1823 Prairie Avenue — Dent masonry mansion") loses that prefix, so the address
 * is printed once. A name that IS the address, or already contains it ("The trading camp
 * at Wolf Point"), keeps it, and the head prints no second address line (`addressInTitle`).
 * @param {string} title    what display-name.js calls it
 * @param {string} address  what fallbackAddress gave
 * @returns {{ title: string, addressInTitle: boolean }}
 */
export function cardTitle(title, address = '') {
  let t = String(title ?? '').replace(/\s*\(([^()]*)\)/g, (m, inner) => (clean(inner) ? m : '')).trim();
  if (!clean(t)) t = t.split(/\s[—–]\s/).filter((part) => clean(part)).join(' — ');
  let addressInTitle = false;
  if (address && t) {
    const parts = t.split(/\s[—–]\s/);
    if (parts.length > 1 && addressKey(parts[0]) === addressKey(address)) {
      const rest = parts.slice(1).join(' — ');
      t = rest.charAt(0).toUpperCase() + rest.slice(1);
    } else if (addressKey(t) === addressKey(address) || t.toLowerCase().includes(address.toLowerCase())) {
      // "The trading camp at Wolf Point" already says where it is.
      addressInTitle = true;
    }
  }
  if (!t) { t = address || 'A building'; addressInTitle = !!address; }
  return { title: t, addressInTitle };
}

/** A material as an adjective, before the building's noun. */
const MATERIAL = {
  balloon_frame: 'balloon-frame', braced_frame: 'braced-frame', light_frame: 'light-frame',
  frame: 'frame', log: 'log', plank: 'plank', brick: 'brick', stone: 'stone', earth: 'earth',
  split_rail: 'split-rail', timber_crib: 'timber-crib',
  brick_with_stone_front: 'stone-fronted brick', stone_with_brick_rear: 'stone',
};

const NUMBER = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

function storeys(value) {
  return Number.isInteger(value) && value >= 1 && value < NUMBER.length
    ? `${NUMBER[value]}-storey` : '';
}

const article = (w) => (/^(?:one\b|one-|uni|eu)/i.test(w) ? 'a' : /^[aeiou]/i.test(w) ? 'an' : 'a');

/**
 * The templated summary, at most three sentences.
 *
 * @param {object} sidecar  the compiled record
 * @param {object} opts
 * @param {string} [opts.kind]  its use in words, as the card's kind line prints it
 * @param {string} [opts.today] its present status in words, where the record has one
 * @returns {{ text: string, sentences: string[] }}
 */
export function fallbackSummary(sidecar, { kind = '', today = '' } = {}) {
  const attrs = sidecar?.attributes ?? {};
  const noun = clean(kind);
  const material = MATERIAL[attrs.construction?.value] ?? '';
  const tall = storeys(attrs.stories?.value);
  const sentences = [];

  // 1. What it is: its storeys, its material and its use, in that order. The title is
  // printed just above, so the sentence does not repeat it (or the address it may hold).
  const mat = material && !(noun && noun.toLowerCase().includes(material)) ? material : '';
  const what = [tall, mat, noun || ((tall || mat) ? 'building' : '')].filter(Boolean).join(' ');
  sentences.push(what ? `It was ${article(what)} ${what}.` : 'It stood here.');

  // 2. When it stood, and only what the record dates (T-3037, range-words.js): its build
  // date as the sources give it, a phase start a source dates, or a first sighting. The
  // range's start alone is usually a bound — 1736 Prairie's is the 1904 scene's own day,
  // under a picture of the house drawn in 1893 — so an unmarked start says nothing.
  const when = whenSentence(sidecar);
  if (when) sentences.push(when);

  // 3. Who lived here, as the record's first household says it, or else what it is today.
  const h = Array.isArray(sidecar?.residents) ? sidecar.residents[0] : null;
  const who = h?.name && h?.relation
    ? clean(`${String(h.name).trim()} ${String(h.relation).trim().replace(/\.$/, '')}.`) : '';
  const now = clean(today);
  if (who) sentences.push(who);
  else if (now) sentences.push(`Today: ${now.charAt(0).toLowerCase()}${now.slice(1).replace(/\.$/, '')}.`);

  const kept = sentences.filter((s) => clean(s)).slice(0, 3);
  return { text: kept.join(' '), sentences: kept };
}

/*
 * THE OVERVIEW'S PARAGRAPH (T-4118). The owner, 2026-12-09, of the 1871 First Baptist Church,
 * whose Overview read "It was a church. Built in 1866.": "This is an awfully terse summary ...
 * give the historical summaries about the building a bit more than this, maybe at least a
 * paragraph". `overviewMore` gives the sentences that follow the card's opening (its summary
 * record, history, note or the template above) on Inspect's front page, each said from a field
 * the record already holds and nothing else:
 *
 *   who ran it (a "(name, role)" the use's note prints; the directory's listings at the address),
 *   where it stood (the recorded location, where it says more than the head),
 *   when and how it changed (the build note's dated events),
 *   what it was built of (walls, roof and towers graded attested or inferred; their size in feet),
 *   its fate (the 1871 fire's recorded fate, and what its note quotes),
 *   and which sources the card stands on (their own titles).
 *
 * A note is the record's own words with its citations taken out: parentheses, a source's name
 * before a colon, a quotation a source is named for. A clause that talks about the work (the
 * model, a picture's drawing, what is reconstructed or read) is left out whole, never reworded;
 * a sentence with no verb ("Brown School.") is a label, not history, and is left out too. A
 * fact the opening already says is not said twice. Nothing reconstructed is told as history.
 */
/** The Overview's front page: its opening, where the record wrote one this long or shorter, and
 *  the paragraph it goes on into (§08's 3 sentences and 60 words, raised by T-4118). */
export const FRONT_PAGE = Object.freeze({ sentences: 7, words: 150, paragraph: 8 });

const ROLE = /\(([A-Z][^()]{2,60}?),\s*(principal|pastor|rector|priest|foreman|janitor|superintendent|matron|proprietor|keeper|president|minister|chaplain|librarian|manager|captain)\)/;
const SOURCE_WORD = /\b(?:Andreas|Sheahan|Edwards['’]?s?|Colbert|Chamberlin|Fergus|Quaife|Wau-Bun|Currey|chicagology|Sanborn|Blue Book|letterpress|directory|Record|Illustrated|census|vol\.|pp?\.)/;
/** A note's lead-in that names its source in title words ("Chicago and Cook County Cemeteries: "). */
const TITLE_LEAD = /^(?:[A-Z][\w'’&.-]*\s+(?:(?:and|of|the|&)\s+)?){0,6}[A-Z][\w'’&.-]*:\s+/;
/** A clause about the sources or the record rather than the building: who says what, what a word
 *  means, what is guessed, what is left out. */
const META = new RegExp(`^(?:Both|Neither|Nothing|Which|Who held|It may|Recorded as|The (?:value|use|name|phrase|range|hour|index|American))\\b|^(?:[IVXLC]+|\\d+)(?:\\s*:|\\s)|\\b(?:value|vocabulary|documented|documents?|cites?|cited|witness(?:es)?|phrase|passage|guess\\w*|likel(?:y|iest)|says so|index|scan|chapter|unstated|backcast|anachronistic|impl(?:y|ies)|calls (?:it|them)|has it|in terms|rules?|nothing else|anywhere|which is which|no gun|is built|adds|writes|wrote|mentions|evidences?|asserted|argument|established|is why|are what|accounts give|secondary|target date|working state|note['’]s|function|draft['’]?s?|envelope|readings?|agrees?|of that kind|maps?|unread|notation|captions?|quote[sd]?|carries no|not carried|(?:an?|the|third|other|second|both|these) accounts?|chronology|register|estimate|reason for|mention\\w*|silence|notice['’]s|is recorded|marked|calls|Blue Book|candidate|parcel|mechanisms?|a \\d{4} use|(?:Currey|Andreas|Quaife|Sheahan)['’]s\\.?$)\\b|^No household|\\bkey no\\b|^For \\d{4}\\b|\\bdates the\\b|\\bhistory of \\d{4}|\\d{4}-\\d{2}-\\d{2}`, 'i');
const SOURCE_LEAD = new RegExp(`^[A-Z][^:;]{0,50}?${SOURCE_WORD.source}[^:;]{0,90}:\\s+`);
const SOURCE_QUOTE = new RegExp(`^[A-Z][^:;]{0,40}?${SOURCE_WORD.source}?[^:;]{0,20}:\\s*['‘"“]`);
const WORK_TALK = /\b(?:reconstruct\w*|infer\w*|conjectur\w*|project['’]?s?|scene['’]?s?|model\w*|OCR|djvu|transcri\w*|plain|read|reads|reading|drawn|draws|drawing|plate|picture\w*|photograph\w*|stereograph\w*|lithograph\w*|camera|local [EN]|sidecar|placed|placement|stand-?in|we|our|us|liberty|liberties|bound\w*|footprint|generated|template|kit|record['’]?s?|source['’]?s?|evidence|attested|discrepancy|unattested|typology|there|sheet)\b|\bnot (?:given|stated|named|found|recorded|known|shown)\b|\d\s?m\b/i;
/** Words a note shouts ("the TRADE", "PROVISION store") are its argument's, not the building's. */
const SHOUT = /\b[A-Z]{3,}\b|\b[A-Z]{3,}(?:\s+[A-Z]{2,}){2,}\b/;
const VERB = /\b(?:is|was|were|are|had|has|have|stood|stands?|burn(?:ed|t|s)?|fell|lay|ran|run|kept|held|let|left|made|met|took|taken|began|became|built|rebuilt|lists?|names?|says?|said|shows?)\b|\b[a-z]{3,}ed\b|\b[a-z]{3,}ised\b/;
const STOP = new Set(['the', 'a', 'an', 'of', 'and', 'in', 'on', 'at', 'to', 'it', 'its', 'was', 'were', 'by', 'for', 'with', 'from', 'as', 'that', 'this', 'is', 'or', 'but', 'had', 'be']);

const contentWords = (t) => String(t).toLowerCase().match(/[a-z0-9]+/g)?.filter((w) => !STOP.has(w) && w.length > 1) ?? [];
const capFirst = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/** A stop after a citation's abbreviation ("vol. 2, p. 536") ends no sentence of a note either. */
const NOTE_NOT_AN_END = /(?:\b(?:vol|vols|p|pp|nos?|cor|av|ave|ct|cf|ed|eds|ca|bet|prect|capt)|\b[ap]\.\s?m|\b[a-z])$/i;
const OPENS = /(?:^|[\s(])['‘"“]/g;
const CLOSES = /[^\s]['’"”](?=[\s.,;:!?)]|$)/g;

/** The sentences of a text, by the same stops `sentenceCount` counts; a quotation that runs over a
 *  stop is kept whole. */
function sentencesOf(text) {
  const t = String(text ?? '');
  const out = [];
  let start = 0;
  for (const m of t.matchAll(/[.!?](['’"”)]*)(?=\s|$)/g)) {
    const before = t.slice(0, m.index);
    if (m[0].startsWith('.') && (NOT_AN_END.test(before) || NOTE_NOT_AN_END.test(before))) continue;
    const end = m.index + m[0].length;
    const piece = t.slice(start, end);
    if ((piece.match(OPENS) ?? []).length > (piece.match(CLOSES) ?? []).length && end < t.length) continue;
    out.push(piece.trim());
    start = end;
  }
  const rest = t.slice(start).trim();
  if (rest) out.push(rest);
  return out.filter(Boolean);
}

/** A record's note as history sentences: its citations taken out, its work talk left out. */
export function noteSentences(note) {
  let t = String(note ?? '').replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 4 && /\([^()]*\)/.test(t); i++) t = t.replace(/\s*\([^()]*\)/g, '');
  const out = [];
  for (let line of sentencesOf(t)) {
    line = line.replace(SOURCE_LEAD, '').replace(TITLE_LEAD, '');
    const colon = line.indexOf(': ');
    if (colon > 0 && SOURCE_WORD.test(line.slice(colon + 2, colon + 70))) line = line.slice(0, colon);
    const core = line.replace(/\s*[.!?]+(['’"”]*)\s*$/, '$1').trim();
    const kept = core.split(/;\s+/).map((c) => (SOURCE_QUOTE.test(c.trim()) ? '' : c.trim().replace(SOURCE_LEAD, '').replace(TITLE_LEAD, '')))
      .filter((c) => c.split(/\s+/).length >= 3 && !WORK_TALK.test(c) && !SHOUT.test(c) && !META.test(c) && !SOURCE_WORD.test(c) && history(c));
    if (!kept.length) continue;
    const said = capFirst(`${kept.join('; ')}.`).replace(/\.\.$/, '.').replace(/([!?])\.$/, '$1');
    // A quotation cut in two by a dropped clause is not printed half-open.
    const opens = (said.match(OPENS) ?? []).length, closes = (said.match(CLOSES) ?? []).filter((q) => !/s['’]$/.test(q)).length;
    if (opens !== closes) continue;
    if (said.split(/\s+/).length >= 5 && VERB.test(said) && history(said)) out.push(said);
  }
  return out;
}

const SURE = (c) => c === 'attested' || c === 'inferred';
const WALL_WORDS = {
  limestone: 'limestone', limestone_pale: 'pale limestone', limestone_rubble: 'rubble limestone',
  lockport_weathered: 'Lockport stone', brick_red: 'red brick', brick_cream: 'cream-coloured brick',
  brick: 'brick', clapboard: 'painted clapboard', clapboard_bare: 'unpainted clapboard', boards: 'boards',
  marble: 'marble', stone: 'stone', log: 'logs', wrought_iron: 'iron',
};
const COMMON_FIRST = /^(?:brick|stone|red|buff|cream|painted|unpainted|sawn|wood|marble|limestone|rock-faced|light|weathered|clapboard|boards|frame|logs?|white|pale|a|an|grass-grown|cordwood|sand)\b/i;
const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];

const BUILT_OF = {
  brick: 'brick', stone: 'stone', brick_with_stone_front: 'brick behind a stone front', log: 'logs',
  frame: 'wood, on a timber frame', balloon_frame: 'wood, on a balloon frame', braced_frame: 'wood, on a braced timber frame',
  light_frame: 'wood, on a light frame', plank: 'planks', stone_with_brick_rear: 'stone, with a brick rear',
};
const FRONT_OF = { limestone_lemont: 'Lemont limestone', limestone_bedford: 'Bedford limestone', limestone_joliet: 'Joliet limestone',
  sandstone_brown: 'brownstone', sandstone_fawn: 'fawn sandstone', sandstone_red: 'red sandstone', granite: 'granite' };
const ROOF_OF = { mansard: 'a mansard roof', hip: 'a hipped roof', flat: 'a flat roof', gable: 'a gabled roof', gambrel: 'a gambrel roof' };
const COVER = /slate|shingle|tin|copper|tile|gravel/;
const listed = (xs) => (xs.length > 2 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs.join(' and '));

/** What it was built of, from the facts graded attested or inferred only, less what is said. */
function formSentence(s, said = '') {
  const a = s?.attributes ?? {};
  const told = (w) => new RegExp(`\\b${w}`, 'i').test(said);
  const sure = (k) => (SURE(a[k]?.confidence) ? a[k].value : null);
  let walls = '';
  const wm = sure('wall_material');
  if (typeof wm === 'string' && clean(wm) && wm.length < 70) {
    const [head, ...rest] = wm.trim().replace(/\.$/, '').split(/,\s+/);
    const first = COMMON_FIRST.test(head) ? head.charAt(0).toLowerCase() + head.slice(1) : head;
    walls = `${first}${rest.length ? `${/^an? /i.test(rest[0]) ? ', with ' : ', '}${rest.join(', ')}` : ''}`;
  }
  if (!walls) walls = BUILT_OF[sure('construction')] ?? '';
  const comp = a.composition?.value && typeof a.composition.value === 'object' ? a.composition.value : null;
  const compSure = (x) => SURE(x?.confidence ?? comp?.confidence ?? a.composition?.confidence);
  const blocks = (Array.isArray(comp?.blocks) ? comp.blocks : []).filter(compSure);
  if (!walls) {
    const tally = new Map();
    for (const b of blocks) { const w = WALL_WORDS[b.wall]; if (w) tally.set(w, (tally.get(w) ?? 0) + 1); }
    walls = [...tally.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? '';
  }
  const front = FRONT_OF[sure('stone_front')?.fabric] ?? '';
  if (front) walls = walls.replace(/ behind a stone front$/, '');
  const wallWords = walls.toLowerCase().match(/[a-z]{4,}/g)?.filter((w) => !/^(?:with|behind|front)$/.test(w)) ?? [];
  if (wallWords.some(told)) walls = '';
  const rc = sure('roof_covering');
  const cover = String(rc?.material ?? rc?.fabric ?? '').match(COVER)?.[0]
    ?? blocks.map((b) => String(b.roof?.covering ?? '').match(COVER)?.[0]).find(Boolean) ?? '';
  const form = ROOF_OF[sure('roof_form')] ?? '';
  const roof = /,\s*with\b|roof/.test(walls) || told('roof') ? ''
    : form ? `${form}${cover ? ` of ${cover === 'shingle' ? 'shingles' : cover}` : ''}` : cover ? `a ${cover} roof` : '';
  const tops = (Array.isArray(comp?.towers) ? comp.towers : []).filter(compSure);
  const towers = tops.filter((t) => /\btower$/i.test(String(t.name ?? ''))).length;
  const spires = tops.filter((t) => /\bspire$/i.test(String(t.name ?? ''))).length;
  const n = (k, one, many) => (k === 1 ? one : `${NUMBER_WORDS[k] ?? k} ${many}`);
  const withs = [front && !told('front') ? `a front of ${front}` : '', roof,
    towers && !told('tower') ? n(towers, 'a tower', 'towers') : '',
    spires && !told('spire') ? n(spires, 'a spire', 'spires') : ''].filter(Boolean);
  const floors = [sure('stories'), sure('storeys')].find((v) => Number.isInteger(v)) ?? 0;
  const tall = !told('stor(?:ey|ie)s?\\b') && floors >= 1 && floors < NUMBER_WORDS.length
    ? `${NUMBER_WORDS[floors]} ${floors === 1 ? 'storey' : 'storeys'} high` : '';
  if (!walls && !tall) return withs.length ? `It had ${listed(withs)}.` : '';
  const body = walls ? `It was built of ${walls}${tall ? `, ${tall}` : ''}` : `It stood ${tall}`;
  return `${body}${withs.length ? `${/,\s*with\b/.test(walls) && !tall ? ' and' : ', with'} ${listed(withs)}` : ''}.`;
}

/** The last a source shows of it, where the record marks its range's end (range-words.js). */
function laterSentence(s) {
  const scene = Number(/^\d{4}/.exec(String(s?.target_date ?? s?.scene ?? ''))?.[0] ?? NaN);
  const { to } = rangeEnds(s?.documented_range);
  if (!to || !(Number(to.year) > scene)) return '';
  return to.is === 'seen' ? `It was still standing in ${to.year}.` : `It stood like this until ${to.year}.`;
}

/** Its size in feet, from a footprint graded attested or inferred. */
function sizeSentence(s) {
  const f = s?.footprint;
  if (!SURE(f?.confidence) || !Array.isArray(f.polygon) || f.polygon.length < 3) return '';
  const xs = f.polygon.map((p) => p[0]), ys = f.polygon.map((p) => p[1]);
  const ft = (m) => Math.round(m / 0.3048 / 5) * 5;
  const [w, d] = [ft(Math.max(...xs) - Math.min(...xs)), ft(Math.max(...ys) - Math.min(...ys))].sort((x, y) => x - y);
  return w >= 10 && d >= 10 ? `It measured about ${w} by ${d} feet.` : '';
}

/** Where it stood, in a sentence, from the recorded location where it says more than the head. */
function placeSentence(s, head) {
  const loc = String(s?.placement?.symbolic_location ?? '').split(/;|\.\s/)[0].trim().replace(/\.$/, '');
  if (!loc || !clean(loc) || WORK_TALK.test(loc) || loc.split(/\s+/).length > 22) return '';
  const known = new Set(contentWords(head));
  if (contentWords(loc).filter((w) => !known.has(w)).length < 2) return '';
  const lc = loc.charAt(0).toLowerCase() + loc.slice(1);
  if (/^(?:on|at|in|near|between|beside|behind|along|across|opposite|off|facing)\b/i.test(loc)) return `It stood ${lc}.`;
  if (/^(?:the\s+)?(?:north|south|east|west)(?:-?(?:east|west))?\s+(?:side|bank|end|half|shore)\b/i.test(loc)) return `It stood on ${/^the\s/i.test(loc) ? '' : 'the '}${lc}.`;
  if (/^(?:the\s+)?(?:(?:north|south)-?(?:east|west)\s+)?corner\b/i.test(loc)) return `It stood at ${/^the\s/i.test(loc) ? '' : 'the '}${lc}.`;
  if (/^No\.\s*\d|^\d/.test(loc)) return `It stood at ${loc}.`;
  return '';
}

/** Its fate in the Great Fire, as its composition records it (1871). */
const FIRE_WORDS = {
  burned: 'It burned in the Great Fire of October 1871.',
  walls_stand: 'The Great Fire of October 1871 burned it out, but its walls stood.',
  survived: 'It was still standing after the Great Fire of October 1871.',
};

/** Who the use's note names as running it ("(J. K. Merrill, principal)"), and the directory's
 *  listings an 1871 front carries. */
function whoSentences(s) {
  const out = [];
  const fn = s?.attributes?.function;
  const role = SURE(fn?.confidence) ? ROLE.exec(String(fn.note ?? '')) : null;
  if (role && clean(role[1]) && !/[;:]/.test(role[1])) out.push(`Its ${role[2]} was ${role[1].trim()}.`);
  const listed = (k, how) => {
    const v = s?.attributes?.[k];
    const book = (v?.sources ?? []).find((x) => /directory/.test(x));
    if (v?.confidence !== 'attested' || !book || typeof v.value !== 'string' || !clean(v.value)) return;
    const year = /\d{4}/.exec(book)?.[0] ?? /^\d{4}/.exec(String(s?.target_date ?? s?.scene ?? ''))?.[0];
    out.push(`The ${year ? `${year} ` : ''}city directory lists ${v.value.replace(/\.$/, '')}${how}.`);
  };
  listed('firm', ' here'); listed('occupant', ' here'); listed('residents', ' living at this address');
  return out;
}

/** A source's short title as a reader says it: "Andreas, A. T. History of Chicago: From the
 *  Earliest …" is "History of Chicago, by A. T. Andreas"; a title cut short ("…") is not said. */
function readableTitle(t) {
  const title = String(t ?? '').trim();
  if (!title || title.endsWith('…') || /—|^['‘"“(]|'\d|\[|stereograph|photograph|engraving|lithograph|\bplate\b/i.test(title)) return '';
  const m = /^([A-Z][\w’'-]+), ((?:[A-Z]\.\s?)+)\s*(?:\([^()]*\)\.?\s*)?(.+)$/.exec(title);
  if (m) return `${m[3].split(/:\s/)[0].replace(/[.,]$/, '')}, by ${m[2].trim()} ${m[1]}`;
  const jr = /^((?:[A-Z][\w.]*\s)+[A-Z][\w’'-]+), Jr\. (.+)$/.exec(title);
  if (jr) return `${jr[2].replace(/\.\s(\d{4})\.?$/, ' ($1)')}, by ${jr[1]}, Jr.`;
  // A stop inside a title ("Sanborn Map Company. Insurance Maps …") ends no sentence of the card's.
  return title.replace(/\.(["”])/g, '$1').replace(/\b([A-Za-z]{2,})\. (?=[A-Z0-9])/g, (x, w) => (NOT_AN_END.test(w) ? x : `${w}, `));
}

/**
 * The sentences the Overview prints after its opening, so a thin opening reads as a paragraph.
 * @param {object} sidecar  the compiled record (or a card's record of the same shape)
 * @param {object} opts
 * @param {string} [opts.lead]   what the Overview already opens on
 * @param {string} [opts.head]   the title and address the head prints, so the place is not said twice
 * @param {(citation: string) => string} [opts.sourceTitle]  a citation's short title (inspect-sources.js)
 * @param {number} [opts.max]    the paragraph's most sentences, the opening's included
 * @returns {string[]}
 */
// The record may be a committed sidecar or a record the page makes (city-context.js fillers,
// landmarks.js), so it is named `card` here: its directory and fire fields exist only on the latter.
export function overviewMore(card, { lead = '', head = '', sourceTitle = null, max = FRONT_PAGE.paragraph } = {}) {
  const s = card ?? {};
  const a = s.attributes ?? {};
  let said = `${lead} ${head}`;
  const named = new Set(contentWords(head));
  const room = Math.max(0, max - sentenceCount(lead));
  if (!room) return [];
  // A sentence says again what is said when most of its words (less the names the head prints)
  // are already in the paragraph, or when it gives a day already given.
  const saysAgain = (t) => {
    const w = contentWords(t).filter((x) => !named.has(x));
    if (!w.length) return true;
    const known = new Set(contentWords(said));
    const days = String(t).match(/\b\d{1,2} [A-Z][a-z]+ \d{4}\b/g) ?? [];
    return days.some((d) => said.includes(d)) || w.filter((x) => known.has(x)).length / w.length >= 0.6;
  };
  const picks = []; // [order, priority, text]
  const add = (order, priority, text) => {
    if (!text || !clean(text) || !history(text) || saysAgain(text)) return;
    picks.push([order, priority, text]);
    said += ` ${text}`;
  };
  // Its fate first in priority: the fire is the year's story.
  const fire = a.composition?.value?.fire;
  const burned = typeof a.fire?.value === 'string' && /^burned/i.test(a.fire.value) ? 'burned' : '';
  const in1871 = /^1871/.test(String(s.target_date ?? s.scene ?? ''));
  const fate = (in1871 && FIRE_WORDS[fire?.fate]) || (/1871/.test(a.fire?.value) && FIRE_WORDS[burned]) || '';
  if (fate && !/\b(?:burn\w*|fire)\b/i.test(said)) add(60, 1, fate);
  if (fire?.note && SURE(fire.confidence ?? a.composition?.value?.confidence ?? 'inferred')) {
    for (const t of noteSentences(fire.note).filter((x) => x.split(/\s+/).length >= 10).slice(0, 1)) add(61, 3, t);
  }
  for (const t of whoSentences(s)) add(10, 2, t);
  if (SURE(a.function?.confidence)) for (const t of noteSentences(a.function.note).slice(0, 1)) add(11, 4, t);
  if (SURE(a.built?.confidence)) for (const t of noteSentences(a.built.note).slice(0, 1)) add(30, 2, t);
  add(20, 6, placeSentence(s, head));
  add(40, 5, formSentence(s, said));
  add(41, 8, sizeSentence(s));
  add(50, 7, laterSentence(s));
  const pictured = s.grade?.value === 'attested' && (s.grade.pictures ?? []).length && !/\bpicture\b/i.test(said);
  if (pictured) add(70, 9, 'A picture of it survives: see the Photos tab.');
  // The sources, by their own titles, last: always, where there is room for one sentence.
  const titles = [];
  if (typeof sourceTitle === 'function') {
    const pictures = new Set(s.grade?.pictures ?? []);
    for (const c of Array.isArray(s.citations) ? s.citations : []) {
      if (pictures.has(c?.source_id)) continue;
      const t = readableTitle(sourceTitle(c?.citation));
      const k = String(t ?? '').replace(/…$/, '');
      if (t && clean(t) && !titles.some((x) => x.replace(/…$/, '').startsWith(k) || k.startsWith(x.replace(/…$/, '')))) titles.push(t);
    }
  }
  const sourced = titles.length
    ? `This account rests on ${titles.length === 1 ? titles[0] : `${titles.slice(0, Math.min(3, titles.length) - 1).join('; ')}; and ${titles[Math.min(3, titles.length) - 1]}`}.`.replace(/\.\.$/, '.') : '';
  // The most telling facts first, each costing the sentences it runs to, until the paragraph is full.
  let left = room - (sourced && clean(sourced) ? 1 : 0);
  const keep = [];
  for (const p of picks.sort((x, y) => x[1] - y[1])) {
    const cost = Math.max(1, sentenceCount(p[2]));
    if (cost <= left) { keep.push(p); left -= cost; }
  }
  const out = keep.sort((x, y) => x[0] - y[0]).map((p) => p[2]);
  if (sourced && clean(sourced)) out.push(sourced);
  return out;
}
