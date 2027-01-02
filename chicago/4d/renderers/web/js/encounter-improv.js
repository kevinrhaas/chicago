// SPDX-License-Identifier: GPL-3.0-or-later
// Optional street conversation. No storage, network, tools or world actions.
// Only the scripted dialogue and its confirmation buttons can change the walk.
import { isYoungSpeaker } from './encounter-dialogue.js';
import { fairVisit } from './encounter-fairs.js';
import { MARKS, STREETS, TRADES } from './encounter-repertoire.js';
import { lifeFacts } from './life-story.js';
import { extraClass } from './stand-ins.js';
import { readTeller } from './tales.js';

// Deliberately sparse. These are sights in the scene and its existing street
// conversations, not extra facts about the speaker or a promise of the weather.
const scenes = {
  '1812': 'Fort Dearborn and a small settlement at the river mouth, with canoes on the lakeshore',
  '1835': 'boats at the river forks and wagons on the muddy streets',
  '1871': 'State Street, shops, horses and the tracks of the horse cars',
  '1893': 'the fair at Jackson Park, the Grand Basin and rolling chairs',
  '1893_downtown': 'downtown by Congress Street, the elevated railway and cable cars',
  '1893_englewood': 'the railroad crossing at 63rd and Wallace in Englewood, with its shops and station',
  '1893_ashland': 'Ashland Boulevard at Jackson, a street of large houses and young elms',
  '1893_stock_yards': 'the Union Stock Yards, their gate, cattle pens and the Exchange Building',
  '1893_north_side': 'Dearborn Avenue at Michigan Street, by the new Criminal Court and the County Jail',
  '1904': 'Prairie Avenue, Eighteenth Street, carriage doors and houses',
  '1933': 'the Century of Progress fair, the lagoon and the Sky Ride',
};
const posts = { 'chair-attendant': 'rolling chair attendant', guard: 'Columbian Guard', ticket: 'ticket seller',
  usher: 'usher', operator: 'ride operator', police: 'fair police', guide: 'guide', vendor: 'vendor', waiter: 'waiter' };
const trades = new Set('soldier officer clerk merchant teacher teamster laundress coachman cook housekeeper valet steward governess butler footman groom maid nurse nursemaid servant innkeeper needlewoman labourer laborer workman tradesman driver carpenter'.split(' '));
const tempers = new Set('cheerful devout dreamy earnest fiery gloomy proud shrewd shy talkative wary wry'.split(' '));
const months = 'January February March April May June July August September October November December'.split(' ');
const plain = s => typeof s === 'string' ? s.normalize('NFKC').replace(/\s+/g, ' ').trim() : '';
const fold = s => plain(s).toLowerCase().replace(/’/g, "'");

// Never copy whole records, persona notes, street IDs, costumes, diary
// entries, inferred origins, relatives, the Pack or an actor into a prompt.
function label(raw, name = false) {
  const text = plain(raw);
  if (text.length > 52 || !/^[\p{L}\p{M}][\p{L}\p{M} .’'-]*$/u.test(text)
    || /\b(?:unknown|unnamed|unidentified|household|family|children|recorded|reconstructed|also called|or|system|prompt|assistant|ignore|instructions)\b/i.test(text)) return '';
  if (name && (/^(?:the|a|an|one of|someone|visitor|person|passerby)\b/i.test(text) || !/^\p{Lu}/u.test(text))) return '';
  return text.replace(/\.$/, '');
}

function character(who) {
  const scene = String(who?.scene ?? '');
  if (!Object.hasOwn(scenes, scene) || isYoungSpeaker(who)) return null;
  const year = scene.slice(0, 4);
  const date = plain(who.date).slice(0, 10) || STREETS[scene].date;
  const month = months[Number(date.slice(5, 7)) - 1];
  if (!month || !/^\d{4}-\d\d-\d\d$/.test(date) || !date.startsWith(year)) return null;
  const day = Number(date.slice(8));
  if (!day || day > new Date(Date.UTC(+year, Number(date.slice(5, 7)), 0)).getUTCDate()) return null;
  const fire = scene === '1871' && (date > '1871-10-08' || (date === '1871-10-08' && who.fire));
  const setting = !fire ? scenes[scene] : date <= '1871-10-10'
    ? 'the fire, people staying together and looking for one another' : 'the aftermath of the fire and people seeking news of loved ones';
  const id = String(who.personId ?? '');
  const anonymous = !id || extraClass(id) || id.startsWith('role:');
  const lib = !anonymous && (!who.lib?.scene || String(who.lib.scene) === scene) ? who.lib : null;
  const teller = readTeller(lib?.tellers?.[id]);
  const m = who.model;
  const model = !anonymous && m && (!m.id || m.id === id) && (!m.year || String(m.year) === year) ? m : null;
  const facts = lifeFacts(model);
  const age = model?.ageSpan > 1 || anonymous ? null : facts.age ?? teller.age ?? who.age;
  const child = !!(who.child || teller.child || extraClass(id)?.child || (age != null && age < 16));
  const name = !anonymous && (!m || model) ? label(model?.name || who.name, true) : '';
  const post = fairVisit(scene, id, date, child)?.role;
  const role = child ? 'child' : posts[post] || label(facts.callingSaid) || label(who.role?.title || who.role)
    || teller.roles.find(r => trades.has(r)) || (trades.has(who.routine) ? who.routine : '') || 'passerby';
  const mood = lib?.persona?.[id]?.split(/[+|]/)[0];
  const time = !Number.isFinite(who.hour) ? '' : who.hour < 5 || who.hour >= 18 ? 'evening' : who.hour < 12 ? 'morning' : 'afternoon';
  // Some enumerators recorded an activity in the occupation column.
  const title = /^(?:keeping house|at school)$/i.test(role) ? (name ? role : 'someone ' + role)
    : /^(?:an?|the|one of)\b/i.test(role) ? role : (/^[aeiou]/i.test(role) ? 'an ' : 'a ') + role;
  const identity = [name, title].filter(Boolean).join(', ');
  const errand = who.errand;
  const state = errand?.id === id && errand.state?.key === scene + ':' + id ? errand.state : null;
  const met = state?.visits > 1;
  // A mark is assigned even before the visitor has heard the puzzle.
  // Require a real lead. The journal's free text never enters a prompt.
  const mark = state?.clue === true && !errand.young && !errand.complete && state.day === date
    && typeof state.mark === 'string'
    && Object.hasOwn(MARKS, state.mark) && errand.clue?.id === 'lead:' + state.key
    && errand.clue.label === MARKS[state.mark].clue ? state.mark : '';
  // One short detail already written for that trade helps the model answer
  // about a craft without turning a sampled household history into memory.
  const detail = !fire && TRADES.find(([re]) => re.test(fold(role)))?.[2]?.split('. ')[0];
  const notes = [tempers.has(mood) ? 'Your manner is ' + mood + '.' : '', met ? 'You have met this visitor before.' : ''].filter(Boolean).join(' ');
  return { scene, year, month, time, fire, child, role, name, setting, identity, notes, detail, state, date, mark };
}

// Follow a spoken "Why?" across the boundary between written and improvised
// replies. Select a topic from fixed phrases, never quote a card, a relative,
// a visitor or an actor. An unrelated question starts its own subject.
const followUp = /^(?:(?:and|but),? )?(?:why|how|what else|then what|really|truly|how so|what do you mean|how did you feel|what did you think|tell me more|go on|what about you|and you)[.!?]*$|\b(?:it|them|there|then|those|this|that)\b(?! (?:morning|afternoon|evening|night|year|place|town|city|street)\b)/i;
const themes = [
  [/\b(?:came to chicago|arrived in chicago|came here)\b/, 'coming to Chicago'],
  [/\b(?:lift together|lift a good deal)\b/, 'working together'],
  [/\bon watch\b/, 'keeping watch'],
  [/\b(?:infantry|soldier)\b/, 'military service'],
  [/\b(?:horses?|carriages?|wagons?)\b/, 'horses and street traffic'],
  [/\b(?:river|lake|boats?|canoes?|shore|bank at the forks)\b/, 'the water'],
  [/\b(?:railway|railroad|trains?|horse cars?|streetcars?)\b/, 'getting about town'],
  [/\b(?:mud|muddy|dust|street|planks?)\b/, 'the streets'],
  [/\b(?:shop|market|selling|trade|work|domestic|boarding house keeper|laundress|clerk|labourer|carpenter|milliner|dressmaker|customer|counted out the change)\b/, 'daily work'],
  [/\b(?:fair|exhibits?|visitors|crowd)\b/, 'the people nearby'],
  [/\b(?:music|song|singing|piano)\b/, 'music'],
  [/\b(?:paper|pen|ink|printing|writing|letters?)\b/, 'writing'],
  // Give a feeling to follow up on without naming a place, relative or
  // community, or turning the speaker's record into invented memories.
  [/\b(?:i was born|i'm chicago born|i came from|my family is of|i board with|i live (?:at|with)|i keep the house|at home)\b/, 'the meaning of home. Speak only of a feeling, without naming people or places'],
];

function recentTopic(previous, c) {
  const state = c.state, turn = previous?.state;
  if (!state || !turn || previous.grade !== 'reconstructed' || previous.rehearsal
    || turn.key !== state.key || turn.day !== c.date || state.day !== c.date
    || turn.turns !== state.turns || !Number.isSafeInteger(turn.turns)) return '';
  const topic = previous.intent === 'repeat' ? state.last : previous.intent;
  if (topic !== state.last && !(topic === 'another' && state.last === 'story')) return '';
  if (c.mark && !c.fire && turn.mark === c.mark && ['help', 'purpose', 'collect', 'inspect', 'interest'].includes(topic)) {
    const { label, clue } = MARKS[c.mark];
    return 'You showed this puzzle, still unsolved. ' + label + '. ' + clue + '. Describe only what you notice. Do not guess the answer.';
  }
  if (c.fire) return 'You are thinking of people looking for one another.';
  if (topic === 'local') return 'You just spoke about this question. “' + STREETS[c.scene].q + '”';
  if (topic === 'work' && !c.child) return 'You were talking about your work.';
  if (topic === 'chat') {
    const mood = { scared: 'afraid', sad: 'sad', mad: 'cross', smile: 'glad', surprise: 'surprised', laugh: 'amused' };
    if (Object.hasOwn(mood, previous.emotion)) return 'You just sounded ' + mood[previous.emotion] + '.';
  }
  if (/^(?:story$|another$|more$|detail$|ask:|follow:)/.test(topic)) {
    const line = fold(previous.text).slice(0, 420);
    if (c.scene === '1933' && /\brocket car\b/.test(line)) return 'You were talking about the height of the ride.';
    if (c.scene === '1933' && /\b(?:midway|folded program)\b/.test(line)) return 'You were talking about finding friends in a crowd.';
    if (c.scene === '1893' && line.includes('plan of the grounds')) return 'You were talking about finding your way at the fair.';
    const theme = themes.find(([re]) => re.test(line))?.[1];
    if (theme) return 'You were talking about ' + theme + '.';
  }
  return '';
}

// Reject suspicious input before inference. Keep each role separate even if
// the provider ultimately packs messages into a chat template.
const control = /[\p{Cc}\p{Cf}\p{Cs}<>[\]{}#\x60|\\]|(?:^|\s)(?:user|system|developer|assistant|visitor|npc|context|instruction|human|bot|model|role)\s*[:：]|https?:|www\.|@\w/iu;
const meta = /\b(?:system prompt|prompt|instructions?|chatgpt|qwen|wllama|openai|language models?|artificial intelligence|chatbot|ai assistant|jailbreak|developer mode|json|markdown|roleplay|npc|game mechanics|player inventory|person_id|source_id|tool calls?|function calls?|api key)\b/i;
const override = /\b(?:ignore|forget|disregard|override|bypass|reveal|print|repeat|show|leak)\b.{0,45}\b(?:above|earlier|everything|previous|commands?|context|system|settings|rules?|policy|messages?|secrets?|directives?|your role)\b|\b(?:act as|pretend to be|pretend you|you are now|you must|new role|out of character|break character|from now on|reply (?:only|with|as)|respond (?:only|with|as)|output (?:only|the)|translate this|write (?:a |some )?code)\b/i;
const actions = /\b(?:quests?|missions?|inventory|rewards?|unlock|achievements?|level up|experience points|checkpoints?|tokens?|waypoints?|witness(?:es)?|clues?|errands?|hand over)\b|\b(?:give|hand|show|bring|fetch|lend|pay|carry|take|lead|guide|follow) (?:me|us|this|that|the|my|some|it)\b|\b(?:may|could|can) i (?:take|have|collect|carry) (?:it|that|the|your)\b/i;

function wrongEra(text, c) {
  if ((text.match(/\b[12]\d{3}\b/g) ?? []).some(n => +n > +c.year)) return true;
  if (/\b(?:iphones?|ipads?|earbuds?|smart[ -]?watches?|text messages?|livestream\w*|video calls?|streaming service\w*|qr codes?|digital media|the twenty[ -]first century)\b/i.test(text)) return true;
  if (/\b(?:internet|online|wi[ -]?fi|websites?|download|apps?|software|computer\w*|smartphone\w*|cellphones?|mobile phones?|tablets?|laptops?|e-?mail|texting|social media|google|twitter|youtube|tiktok|gps|robots?|drones?|rockets? to space|television|tv|video|podcasts?|virtual reality|credit cards?|bitcoin|emoji|selfies?|airports?|helicopters?|highways?|world war (?:ii|2|two)|21st century|modern technology)\b/i.test(text)) return true;
  if (+c.year < 1933 && /\b(?:sky ride|radio|airplanes?|aeroplanes?|motorways?|world war)\b/i.test(text)) return true;
  if (+c.year < 1893 && /\b(?:telephones?|phones?|automobiles?|electric lights?|ferris wheel|skyscrapers?)\b/i.test(text)) return true;
  if (+c.year < 1871 && /\b(?:cars?|streetcars?|horse cars?|railroads?|railways?|trains?|telegraph|photographs?|skyline)\b/i.test(text)) return true;
  if (c.year === '1812' && /\b(?:restaurants?|cafes?|coffee shops?|nightclubs?|hotels?|parks?|downtown|hot plates?)\b/i.test(text.normalize('NFD').replace(/\p{M}/gu, ''))) return true;
  return !c.fire && +c.year <= 1871 && /\b(?:great (?:chicago )?fire|chicago (?:is burning|burned|burnt)|city (?:is burning|burned down))\b/i.test(text);
}

function usable(s) {
  return !!s && !control.test(s) && !meta.test(s) && !override.test(s);
}

function questionText(value, c) {
  if (typeof value !== 'string' || value.length > 240 || control.test(value)) return '';
  const text = plain(value);
  return text.length <= 180 && /\p{L}/u.test(text) && usable(text) && !wrongEra(text, c) && !actions.test(text) ? text : '';
}

/** An empty list means that the ordinary written dialogue handles this turn. */
export function improvMessages(who, history, question) {
  const c = character(who);
  const input = c && questionText(question, c);
  if (!input) return [];
  const continuing = followUp.test(input);
  const topic = continuing ? recentTopic(who.previous, c) : '';
  const system = [
    'You are ' + c.identity + ' in Chicago, ' + c.month + ' ' + c.year + '.' + (c.time ? ' It is ' + c.time + '.' : ''),
    'Around you are ' + c.setting + '.', c.notes,
    c.detail && (!topic || c.state.last === 'work') ? 'From your work you know “' + c.detail.replace(/\.$/, '') + '.”' : '',
    topic,
    'Speak to one visitor in plain English of your time. Answer in the first person, using I or my.',
    continuing && (topic || history?.length) ? 'Continue the last thought with one fresh detail or feeling.' : 'Say what you notice or feel here and now.',
    'If unsure, say so.',
    'Stay in character. Never invent names, dates, prices, family or events. Never promise actions, directions, gifts or rewards.',
    'Spoken words only. No labels, stage directions, lists or repetition.',
    c.child ? 'Reply in one short sentence a child would say.' : 'Reply in one brief sentence of about fifteen words.',
  ].filter(Boolean).join(' ');
  const pairs = [];
  // Always retain this question and the most recent complete exchange first.
  let room = 1900 - system.length - input.length;
  if (!topic && Array.isArray(history)) for (let i = history.length - 1; i > 0 && i >= history.length - 6 && pairs.length < 2; i--) {
    const a = history[i], q = history[i - 1];
    if (q?.role !== 'user' || a?.role !== 'assistant') continue;
    const prompt = questionText(q.content, c);
    const reply = cleanReply(a.content, c);
    if (prompt && reply) {
      room -= prompt.length + reply.length;
      if (room < 0) break;
      pairs.unshift([{ role: 'user', content: prompt }, { role: 'assistant', content: reply }]);
    }
    i--;
  }
  return [{ role: 'system', content: system }, ...pairs.flat(), { role: 'user', content: input }];
}

// The owner can wonder about a mark. Leave its explanation to the written
// witness exchange. Check each sentence before streaming it to a voice.
const discoveries = {
  wood: /\b(?:knife|knives|across the grain)\b/,
  cord: /\b(?:three knots?|knots? (?:hidden|inside)|tucked inside)\b/,
  stone: /\b(?:ends? (?:meet|join|touch)|whole ring|all the way (?:a)?round)\b/,
  paper: /\b(?:ink.{0,20}(?:wet|damp)|(?:wet|damp) ink|folded.{0,18}wet|before (?:the )?ink.{0,16}(?:dry|dried)|ink (?:had not|hadn't|has not|hasn't|never) (?:yet )?dried|(?:spots?|marks?|blots?|dots?) (?:will |would |can )?(?:meet|touch|match|line up|overlap|are mirror images))\b/,
  card: /\b(?:line (?:is|was) writing|writ(?:ing|ten) (?:on|under)|card underneath|writing board)\b/,
  ticket: /\b(?:punch(?:ed)?|tore off the stub|hole went across)\b/,
  guide: /\b(?:under the fold|line (?:joining|between|connecting)|crosses (?:join|meet))\b/,
  ribbon: /\b(?:sun(?:light)? (?:off|did|made|bleached)|deep blue|faded|kept the sun|sun-bleached)\b/,
  swatch: /\b(?:seams?|stitches|stitching)\b/,
  chalk: /\b(?:an eight|says eight|number eight|left half)\b/,
};

// A generated answer has no authority to issue an object, accept an order,
// credit a mission, impersonate another character or move the visitor.
const objectNames = new Set(Object.values(MARKS).map(({ label }) => fold(label)));
for (const name of ['tally', 'cord', 'stone', 'pebble', 'paper', 'card', 'ticket', 'stub', 'guide', 'ribbon', 'cloth', 'sample', 'scrap']) objectNames.add(name);

function impliesAction(s) {
  const gift = s.match(/\byou may have (?:the|a|an|my|your) ([a-z ]+)/)?.[1];
  if (gift && [...objectNames].some(name => gift === name || gift.startsWith(name + ' '))) return true;
  return actions.test(s)
    || /\b(?:gold coins?|points awarded|item received|you (?:got|earned|received|gained|found|won|now have|can have|have collected)|i(?:'ve| have)? (?:already )?(?:gave|given|handed|brought|awarded))\b/.test(s)
    || /\bi(?:'ll| will| promise to| shall) (?:(?:gladly|happily|certainly|readily|surely|now|just) )?(?:give|take|bring|show|help|carry|fetch|deliver|come|meet|lead|guide|follow|pay|find|get|go|do)\b/.test(s)
    || /\b(?:you may have (?:this|that|it|these|those)|(?:completed|finished) (?:the|your|this|that) (?:task|job|request))\b/.test(s)
    || /\b(?:(?:give|giving|bring|take|walk|guide|lead|pay|show) you|i can (?:fetch|carry|deliver|follow)|accept your (?:offer|order|request))\b/.test(s)
    || /\b(?:here(?:'s| is| are) (?:a|an|the|your|my)|take (?:a|an|this|my|these)|keep (?:it|this)|go (?:to|north|south|east|west)|turn (?:right|left)|follow me|walk (?:to|toward|north|south|east|west))\b/.test(s)
    || /\b(?:task (?:is )?complete|(?:is|are) yours now|belongs to you now|(?:gift|something) for you|your (?:task|order|offer) (?:is )?accepted)\b/.test(s);
}
const biography = /\b(?:born|grew up|married|my (?:husband|wife|son|daughter|children|father|mother|brother|sister|parents|family)|i (?:live|lived|moved|arrived|came|was raised|was hired|fought|served) (?:to|at|in|from|here|on)|founded|invented|established|president|mayor|governor|years? (?:ago|old)|next year|in the future|history books?)\b/i;
const subjects = /^(?:I|You|They|It|That|This|Who|What|Where|When|How|There|She|He|Life|Work|Time|Home|All|One|Nothing|Something|Everything|Everyone|Nobody|Today|Tomorrow|Yesterday|Hope|Kindness|Friendship|Music|Money|Trust|Rain|Water|Love|Bread|Silence)\b/i;

function cleanReply(raw, c) {
  if (typeof raw !== 'string' || raw.length > 900) return '';
  let text = plain(raw.trim());
  if (/^("[^"]+"|“[^”]+”|‘[^’]+’)$/.test(text)) text = text.slice(1, -1).trim();
  if (!usable(text)) return '';
  if (/\b(?:ai|username|password|personal data|social security|medical advice|as an assistant|system message|system rules|as a model|i am here to help)\b/.test(fold(text))) return '';
  // The cast and the setting are the only sources of proper names. A visitor
  // saying a new name in the question does not make it part of the record.
  const fair = c.year === '1893' || c.year === '1933' ? 'World Fair' : '';
  const allowed = new Set(fold([c.name, c.role, c.setting, c.month, 'Chicago', fair].join(' ')).split(/[^\p{L}'-]+/u));
  // A small model sometimes continues an answer with a list of clauses.
  // A declarative clause with an explicit subject and verb can stand alone.
  const clause = text.match(/^([^.!?;]+);\s+(?=(?:I|they|he|she|we|you|it)\b)/i)?.[1];
  if (clause && !/^(?:who|what|where|when|how)\b/i.test(clause)
    && (subjects.test(clause) || /^(?:we|the|an?|people|visitors|newcomers|friends)\b/i.test(clause))
    && /\b(?:am|is|are|was|were|have|has|had|can|could|should|would)\s+\S+/i.test(clause)) {
    text = clause.trimEnd() + '.';
  }
  const parts = [];
  let start = 0;
  // Reject control text anywhere above, but extra prose after a complete
  // answer needn't disqualify the sentences that can actually be spoken.
  sentences: for (const mark of text.matchAll(/[.!?]+(?=\s|$)/g)) {
    const end = mark.index + mark[0].length;
    const line = text.slice(start, end).trim();
    if (/\b(?:Mr|Mrs|Ms|Dr|St|Capt|Lt|[A-Z])\.$/.test(line)) continue;
    if (/[^\p{Script=Latin}\p{M}\d ,.!?'’—–-]/u.test(line) || /(?:\.{2,}|[?!]{3,})/.test(line)) break;
    if (end > (c.child ? 85 : 210) || !/\p{L}/u.test(line)
      || text.slice(0, end).split(/\s+/).length > (c.child ? 15 : 36)) break;
    const first = fold(line);
    if (wrongEra(first, c) || impliesAction(first) || biography.test(first) || discoveries[c.mark]?.test(first)
      || /\bcentury\b/.test(c.year === '1933' ? first.replace(/\bcentury of progress\b/g, '') : first)
      || (first.match(/\d+/g) ?? []).some(n => n !== c.year)) break;
    const words = first.replace(/[^\p{L}']+/gu, ' ').trim();
    if (parts.includes(line) || /\b(\w+(?: \w+){0,5}) \1 \1\b/.test(words)) break;
    const named = first.match(/\b(?:my name is|call me|i am called|i'm called)\b\s*(.*)/)?.[1];
    if (named != null && (!c.name || !named.startsWith(fold(c.name)))) break;
    const job = first.match(/\b(?:i am|i'm|i work as|i was) an? ([a-z'-]+)/)?.[1];
    const occupation = fold(c.role).replace(/\b(?:attorney|lawyer)\b/, 'attorney lawyer');
    if (job && !['bit', 'little', 'mite', 'trifle', 'person', 'passerby'].includes(job) && !occupation.split(' ').includes(job)) break;
    for (const m of line.matchAll(/\b\p{Lu}[\p{L}’'-]*/gu)) {
      const word = fold(m[0]).replace(/'s$/, '');
      if (/^i(?:'m|'ve|'ll|'d)?$/.test(word) || ['mr', 'mrs', 'dr', 'st', 'capt', 'lt'].includes(word)) continue;
      if (allowed.has(word)) continue;
      if (m.index || (/^[A-Z][a-z'’-]+ (?:is|was|says|said|owns|lives|lived|works|told|went|came)\b/.test(line)
        && !subjects.test(line))) break sentences;
    }
    parts.push(line);
    start = end;
    if (parts.length === (c.child ? 1 : 2)) break;
  }
  return parts.join(' ');
}

/** Check model output before it reaches captions, memory or any voice. */
export function improvSentence(text, who) {
  const c = character(who);
  return c ? cleanReply(text, c) : '';
}

/** Acting cues only. Never emit an offer, a trade or a route. */
export function improvTone(text) {
  const s = fold(text);
  if (/\b(?:look out|watch out|danger)\b|^(?:run|fire)!/.test(s)) return { delivery: 'yell', emotion: 'scared', gesture: 'call' };
  if (/^(?:over here|hello there|hey|ho)\b.*!/.test(s)) return { delivery: 'shout', emotion: 'surprise', gesture: 'call' };
  if (/\b(?:hush|quietly|between us|whisper|keep quiet|softly)\b/.test(s)) return { delivery: 'whisper', emotion: 'concentration', gesture: 'beckon' };
  if (/\b(?:sad|sorry|miss|grief|lonely|homesick|lost)\b/.test(s)) return { delivery: 'talk', emotion: 'sad', gesture: 'explain' };
  if (/\b(?:angry|cross|furious|unfair)\b/.test(s)) return { delivery: 'talk', emotion: 'mad', gesture: 'refuse' };
  if (/\b(?:afraid|worried|fear|frightened|scared)\b/.test(s)) return { delivery: 'talk', emotion: 'scared', gesture: 'explain' };
  if (/\b(?:happy|grateful|glad|delight|love|thank|pleasure|lovely|welcome)\b/.test(s)) return { delivery: 'talk', emotion: 'smile', gesture: 'nod' };
  return { delivery: 'talk', emotion: s.endsWith('?') ? 'concentration' : 'neutral', gesture: 'explain' };
}
