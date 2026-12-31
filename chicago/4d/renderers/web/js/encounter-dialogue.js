// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * A conversation on the street. Pure, one turn at a time, independent of the
 * renderer, storage and voice provider. A visitor's words are matched locally
 * and never saved, sent to the speaker or copied into the response.
 *
 * dialogueTurn({scene, personId, date?, hour?, fire?, model?, lib?, sex?,
 *   role?, age?, child?, name?, here?, places?, destination?, errand?}, previousState, input)
 * Place and destination rows have {id, label, e?, n?, how?}. The game supplies
 * the reachable markers in this district. A named route must be unambiguous.
 *
 * model is the person's card. lib is the scene's existing tales library. Either
 * may be absent. Pass a choice id OR a typed question as input. Save only state
 * under the exact scene and person. Apply effects once on the accepted turn.
 * All responses are reconstructed dialogue. The separate record reader in
 * own-question.js remains the place for citations and later biographical facts.
 */
import { hash, lifeOf, readTeller, suits, tellerRowOf } from './tales.js';
import { extraLife, lifeFacts, lifeStory } from './life-story.js';
import { extraClass } from './stand-ins.js';
import { bearingOf, cardinalWord } from './trek.js';
import { MARKS, STREETS, TRADES, ASK_TERMS } from './encounter-repertoire.js';
import { fairVisit } from './encounter-fairs.js';

const voiceLines = {
  talk: ['Good day to you.', 'smile', 'greet'],
  whisper: ['A little closer, if you please.', 'concentration', 'beckon'],
  shout: ['Over here!', 'surprise', 'beckon'],
  yell: ['Look out!', 'scared', 'point'],
};

const openings = {
  cheerful: 'Well met! I could use a little company.',
  devout: 'Good day. I hope the day has been kind to you.',
  dreamy: 'Oh! I was miles away. What did you want to ask me?',
  earnest: 'Good day. What can I do for you?',
  fiery: 'Speak up, then. What is it?',
  gloomy: 'I could do with a word. Have you a moment?',
  proud: 'Good day. You look as though you have a question.',
  shrewd: 'What brings you this way, if I may ask?',
  shy: 'Were you speaking to me? Go on, I’m listening.',
  talkative: 'I was hoping somebody would stop for a word.',
  wary: 'Yes? I can spare a moment.',
  wry: 'A question? Let’s hope I know the answer.',
};

const feelings = [
  ['smile', 'Better for the company. I’ve had a good deal of time alone with my thoughts.'],
  ['laugh', 'I was in a hurry a moment ago. Now I can’t for the life of me remember why.'],
  ['sad', 'A little homesick. Sometimes it’s a voice in the street that sets me thinking.'],
  ['mad', 'Cross with myself. I promised to remember a name, and it’s gone clean out of my head.'],
  ['surprise', 'I thought I knew you for a moment. Isn’t it strange how a face can bring somebody back?'],
  ['concentration', 'I’m turning a little puzzle over in my mind. Perhaps you can help me with it.'],
];

const clean = (s) => String(s ?? '').trim().replace(/\s+/g, ' ');
const lower = (s) => clean(s).toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const count = (n) => Number.isSafeInteger(n) && n > 0 ? Math.min(n, 1000000) : 0;
const pick = (list, seed) => list[hash(seed) % list.length];
const forDay = (entry, day) => (!entry.from || day >= entry.from) && (!entry.to || day <= entry.to);

// Names on an extra's costume, an uncertain transcription or a collective
// card are not a name the speaker should give as their own.
function spokenName(value) {
  const s = clean(value);
  if (!s || /[?()[\]{}<>_:0-9]|\b(?:unknown|unidentified|unnamed|family|children|household|crowd|also called|or)\b/i.test(s)
    || /^(?:the|an?|someone|person|passerby|visitor|one of)\b/i.test(s)) return '';
  return s.replace(/\.$/, '');
}

function profile(ctx) {
  const scene = String(ctx.scene), id = String(ctx.personId), key = scene + ':' + id;
  const street = Object.hasOwn(STREETS, scene) ? STREETS[scene] : STREETS.other;
  const day = clean(ctx.date).slice(0, 10) || street.date || '';
  const extra = extraClass(id);
  const lib = ctx.lib && (!ctx.lib.scene || String(ctx.lib.scene) === scene) ? ctx.lib : null;
  const m = ctx.model;
  let model = !extra && m && (!m.id || m.id === id) && (!m.year || +m.year === parseInt(scene, 10)) ? m : null;
  // The town model may assign a household a birthplace by sampling a
  // population, or infer a motive from a trade. Neither is a recollection.
  if (model?.roots) {
    const r = model.roots;
    model = { ...model, roots: { ...r, from: r.drawn ? '' : r.from, drawn: false,
      came: r.cameRead ? r.came : null, why: r.whyDrawn ? '' : r.why } };
  }
  const facts = lifeFacts(model, { sex: ctx.sex });
  // Crowd roles on 8 October switch by date in tellerRowOf, but here the
  // visitor may still be walking the city that morning, before ignition.
  const fire = scene === '1871' && (day > '1871-10-08' || (day === '1871-10-08' && !!ctx.fire));
  const row = readTeller(tellerRowOf(lib, id, fire || day !== '1871-10-08' ? day : null));
  const age = facts.age ?? ((model?.ageSpan ?? 0) > 1 ? null : row.age ?? ctx.age ?? null);
  const errand = ctx.errand?.id === id && ctx.errand?.state?.key === key ? ctx.errand : null;
  const youngBand = model?.ageSpan > 1 && Number.isFinite(model.age) && model.age + model.ageSpan < 5;
  const young = row.roles.includes('toddler') || ctx.toddler === true || youngBand || (age != null ? age < 5 : !!errand?.young);
  const child = young || !!ctx.child || row.child || !!extra?.child || (age != null && age < 14);
  const roleTitle = typeof ctx.role === 'string' ? ctx.role : ctx.role?.title;
  // An asset id is often supplied as the final fallback for a role. It
  // describes an outfit, sometimes a different person's, not an occupation.
  const role = /[_:0-9]/.test(roleTitle) ? '' : roleTitle;
  const fair = extra ? fairVisit(scene, id, day, child) : null;
  const trade = child ? null : [facts.calling, fair?.role, role, ...(facts.calling ? [] : row.roles)].filter(Boolean)
    .map((r) => TRADES.find(([re]) => re.test(lower(r)))).find(Boolean);
  const name = extra || (m && !model) ? '' : spokenName(model?.name ?? (roleTitle ? '' : ctx.name));
  const temper = clean(lib?.persona?.[id]).split(/[+|]/)[0];
  return { scene, id, key, day, street, extra, lib, model, facts, row, age, young, child, trade, name, temper, fire, errand, fair };
}

// No undated borrowed account of a specific day (e.g. "tomorrow" on
// 14 August 1812) may travel to another day with a season change or jaunt.
function personalEntries(p, key) {
  if (p.extra || p.young || p.day !== p.street.date || p.fire) return [];
  const entries = p.lib?.[key]?.[p.id];
  return Array.isArray(entries) ? entries.filter((a) => forDay(a, p.day) && suits(a, p.row)) : [];
}

// Keep authored recordings intact. Shorten long card-derived turns at a
// sentence ending only, never through initials, a date, or a word.
function shortBeats(line) {
  const chunks = [];
  let start = 0;
  for (const m of line.matchAll(/[.!?] +(?=[A-Z])/g)) {
    if (m.index - start < 108 || line.length - m.index < 35) continue;
    if (/\b([A-Z]|Mrs?|Dr|St|Sr|Jr|Capt|Lieut)$/.test(line.slice(0, m.index))) continue;
    chunks.push(line.slice(start, m.index + 1));
    start = m.index + m[0].length;
  }
  return [...chunks, line.slice(start)];
}

function storyBeats(p) {
  if (p.young) return p.age != null && p.age < 2 ? ['Ah!'] : [
    pick(['I found a stone. Look!', 'I’ve got a stone. Want to see?', 'I found it! A little stone!', 'This is my best stone.'], p.key),
    'I turned it over. There’s a line!',
  ];
  if (p.fire) return [
    p.child ? 'I’m keeping close to the others. I don’t want to lose sight of anyone.' : 'I keep thinking of the people I saw before the fire. I’d give a good deal to know they were all together.',
    'If two people get separated, it helps to know where they agreed to meet.',
  ];
  const { day, lib, id, street, model } = p;
  const self = personalEntries(p, 'personal')[0];
  // A few undated paragraphs in the 1812 lives refer to events in April or
  // August. Keep these on their intended day, as with the personal questions.
  const safeModel = p.scene === '1812' && day !== street.date && model
    ? { ...model, ownWords: null, historyIsStory: false } : model;
  const life = (p.extra ? extraLife(lib, id, { date: day }) : lifeStory(lib, safeModel, { date: day, sex: p.row.sex }))
    ?? lifeOf(lib, id, day);
  // A specific first-person telling has precedence over a generic life
  // generated from the same household. They can be different reconstructions.
  const lines = (self?.text ?? (life?.text ?? []).flatMap(shortBeats)).filter((line) =>
    // The whole record may include research and later life. Never read it to
    // the visitor. Even a prepared story cannot carry a later year forward.
    !/\[\?\]|\bunnamed\b/i.test(line)
    && !(line.match(/\b(?:18|19|20)\d\d\b/g) ?? []).some((s) => +s > parseInt(p.scene, 10)));
  const local = p.child ? street.child : pick(street.stories, p.key);
  if (!self && !life?.rooted && lines[0] === 'I live on my own.') lines.shift();
  return [...new Set([...lines, p.fair?.job?.story ?? p.trade?.[2], local].filter(Boolean))];
}

// A small selection of the scene's existing role questions about local
// sights and work. Avoid borrowing another person's parents, roots, or trade.
// Every branch is date-, role- and speaker-bound, including typed choice IDs.
const localAsks = new Set([
  'a12-so-boredom', 'a12-so-food', 'a12-pw-rice', 'a12-pm-sugar', 'a12-pm-river-mouth', 'a12-pc-wild', 'a12-ch-fort',
  'a35-tm-mud', 'a35-tm-canal', 'a35-tm-stage', 'a35-tm-frame', 'a35-tw-washing', 'a35-tw-prices', 'a35-ch-boats',
  'a35-so-sentry', 'a35-so-pay', 'a71-gm-palmer', 'a71-ts-car', 'a71-wo-market', 'a71-gm-dry', 'a71-ch-school',
  'a04-md-bells', 'a04-ck-ice', 'a04-ld-irons', 'a04-gt-neighbourhood', 'a04-gt-university', 'a04-cm-park', 'a04-ch-zoo',
]);

function questions(p, previous) {
  const asks = [...personalEntries(p, 'personal_asks')];
  if (p.fair) {
    const eligible = p.fair.asks;
    const preferred = eligible.findIndex(a => a.id === p.fair.job?.ask);
    const pivot = preferred >= 0 ? preferred : hash(p.key) % eligible.length;
    asks.push(...eligible.slice(pivot), ...eligible.slice(0, pivot));
  }
  if (p.day === p.street.date && !p.fire && !p.young && p.row.roles.length) {
    const eligible = (p.lib?.asks ?? []).filter((a) => localAsks.has(a.id) && a.meet?.person !== p.id && suits(a, p.row)
      && forDay(a, p.day) && a.roles.some((role) => p.row.roles.includes(role)));
    const pivot = hash(p.key) % (eligible.length || 1);
    asks.push(...eligible.slice(pivot), ...eligible.slice(0, pivot));
  }
  const active = asks.find((a) => a.id === previous.ask);
  const choices = (active?.more ?? []).map((q, i) => ({ id: 'follow:' + active.id + ':' + i, label: q.q, lines: q.a, ask: active.id, meet: q.meet ?? active.meet }));
  for (const q of asks) choices.push({ id: 'ask:' + q.id, label: q.q, lines: q.a, ask: q.id, meet: q.meet, terms: q.terms });
  return choices;
}

// An actor knows the destinations the walk has actually provided. Never
// send a request for an unknown place to the default waypoint. During a trek
// only its current goal is eligible, so a question cannot redirect the walk.
function namedPlace(ctx, s) {
  const match = s.match(/^(?:(?:please|can you|could you|will you|would you) )?(?:where (?:is|are|do i find)|wheres|how (?:do|can) i (?:get to|reach|find)|(?:the |which )?way to|directions to|show me(?: the way to| how to (?:get to|reach))?|help me (?:find|get to|reach)|guide me to|take me to|point me to|lead me to) (.+)$/);
  if (!match) return null;
  const key = match[1].replace(/^the /, '').replace(/ please$/, '');
  if (key.length < 4 || /^(?:way|road|home|here|there|that|this|house|town|street)$/.test(key)) return null;
  const places = new Map();
  if (!ctx.destination?.trek) for (const place of ctx.places ?? []) if (place?.id && place.label) places.set(place.id, place);
  if (ctx.destination?.id && ctx.destination.label) places.set(ctx.destination.id, ctx.destination);
  const candidates = [...places.values()].filter((a) => (' ' + lower(a.label) + ' ').includes(' ' + key + ' '));
  return candidates.length === 1 ? candidates[0] : null;
}

function direction(here, destination) {
  // Three trek scripts include instructions for the on-screen controls.
  // The banner keeps these. The citizen gives the walking part in period.
  const how = clean(destination.how)
    .replace(/ Use Interact at each (?:closed )?gate\./, '')
    .replace('Follow the route arrow through', 'Walk through')
    .replace('to the marker.', 'to the cable tracks.');
  if (how) return how;
  const label = clean(destination.label).replace(/\.$/, '');
  if ([here?.e, here?.n, destination.e, destination.n].every(Number.isFinite)) {
    if (Math.hypot(here.e - destination.e, here.n - destination.n) < 4) return 'You’re here already. ' + label + '.';
    return label + '? It’s ' + cardinalWord(bearingOf(here, destination)) + ' of here.';
  }
  return 'That way. Look for ' + label + '.';
}

// Match ordinary questions without guessing a fact. Requests with consequences
// have dedicated phrases. A refusal, a negation or a stray noun never accepts an
// item or starts a walk.
function intentOf(input, street, questions, requested, prop) {
  const raw = clean(input);
  if (raw.length > 240) return 'unknown';
  const s = lower(raw);
  const q = questions.find((x) => raw === x.id || lower(x.label) === s);
  if (q) return q.id;
  if (!s || /^(ask|follow):/.test(raw)) return 'unknown';
  if (requested) return 'guide';
  if (/\b(no thanks|no thank you|dont|do not|wont|not now|never mind|stop|cancel|decline)\b/.test(s) || s === 'no') return 'decline';
  if (s === lower(street.q) || s === 'what can i do here') return 'local';
  if (s === 'what did you find') return 'story';
  if (s === 'can you show me') return 'help';
  if (s === 'say hello') return 'talk';
  const taking = s.match(/^(?:please )?(?:take|collect|(?:can|could|may) i (?:take|have|collect|carry)|(?:(?:can|could|will|would) you )?(?:hand|give) me) (?:(?:the|that|your|a|an) )?(.+?)(?: please)?$/);
  if (taking && taking[1] === lower(prop.label)) return 'collect';
  if (/\b(whisper|quietly|softer|lower your voice)\b/.test(s)) return 'whisper';
  if (/\b(yell|scream|warning|warn me)\b/.test(s)) return 'yell';
  if (/\b(shout|louder|call out|call to me|speak up)\b/.test(s)) return 'shout';
  if (/^(talk|speak|normal voice|speak normally|talk normally)$/.test(s)) return 'talk';
  if (/^(?:please )?(?:(?:will|would|can|could) you )?(?:guide(?: me)?|the way|which way|(?:give me )?directions|show (?:me|us) the way|point (?:me|us|the way)(?: in the right direction)?|lead (?:me|us)|where (?:should|do|can) i go(?: next)?|im lost|way to go)(?: please)?$/.test(s)) return 'guide';
  if (/\b(give me a hand|give me a (?:clue|hint)|lend me a hand)\b/.test(s)) return 'help';
  if (/^(?:please )?(collect|accept|take|take it|ill take it|accept it|ill carry it)(?: please)?$/.test(s)
    || /^(?:(?:can|would|could|will) you )?(?:give me|hand me|(?:may|could|can) i (?:have|take|collect|carry)) (?:(?:a|an|the|that|your) )?(?:it|that|one|anything|something|object|gift|keepsake|item|token)(?: please)?$/.test(s)) return 'collect';
  if (/\b(help|clues?|hints?|need a hand|errands?|favor|favour|task|puzzle|what can i do|lend a hand)\b/.test(s)) return 'help';
  if (/^(?:tell me )?(more|continue|go on|then what|what happened next|and then|what else|why|really|and|tell me more about that)(?: please)?$/.test(s)) return 'more';
  const related = questions.find((x) => x.id.startsWith('ask:') && (x.terms ?? ASK_TERMS[x.ask])?.test(s));
  if (related) return related.id;
  if (/\b(where do you (?:live|stay|sleep)|where is your home|your house|your home|your address|home|where is home)\b/.test(s)) return 'home';
  if (/\b(who (?:lives|stays) with you|who do you live with|household|who else lives here)\b/.test(s)) return 'household';
  if (/\b(story|stories|your life|your past|life|history|tell me about yourself|tell me about you)\b/.test(s)) return 'story';
  if (/\b(who are you|your name|what are you called|introduce yourself|name)\b/.test(s)) return 'name';
  if (/\b(age|how old|when were you born)\b/.test(s)) return 'age';
  if (/\b(where (did you come|are you) from|where were you born|birthplace|come from|origin|roots|brought you here|come to chicago|came to chicago|why did you move)\b/.test(s)) return 'roots';
  if (/\b(family|wife|husband|children|parents|mother|father|kin|brothers?|sisters?|siblings?|married)\b/.test(s)) return 'family';
  if (/\b(what do you do|job|occupation|work|working|employer|trade|for a living)\b/.test(s)) return 'work';
  if (/\b(feel|feeling|mood|how are you|how do you do|whats on your mind|chat|happy|sad|angry|afraid|mad|laugh|scared)\b/.test(s)) return 'chat';
  if (/\b(local|around here|around town|this place|what is this place|chicago|where are we|news)\b/.test(s)) return 'local';
  if (/\b(greet|hi|hey|hello|good (morning|afternoon|evening|day)|howdy)\b/.test(s)) return 'greet';
  if (/\b(thanks|thank you|goodbye|good bye|farewell|bye)\b/.test(s)) return 'thanks';
  return 'unknown';
}

// Match a request against the live day menu. This is a proposal only.
// No route or job changes until the visitor confirms the offered action.
function requestFor(input, orders) {
  const s = lower(input);
  if (!orders || !s || /\b(not|never|dont|cant|wont|why|when|where|how|what)\b/.test(s)) return null;
  const words = s.replace(/^(?:please )?(?:(?:could|would|will|can) you )?(?:please )?(?:help me )?/, '')
    .replace(/(?: for me| for us)?(?: please)?$/, '');
  const action = orders.find(({ label }) => lower(label) === words);
  if (action) return { action };
  const aliases = [
    [/^(?:bring|fetch|draw|get) (?:me |us )?(?:some |a pail of |a bucket of )?water$/, 'Fetch water'],
    [/^(?:carry|move|lift|take) (?:my |the |these |this |some )?(?:goods|box|boxes|crate|load|sacks?|packages?|parcel)$/, 'Carry goods'],
    [/^(?:carry|fetch|bring) (?:some |the )?(?:fire)?wood$/, 'Carry wood'],
    [/^(?:sweep|sweep up|sweep the floor)$/, 'Sweep'],
    [/^(?:head|go|walk|return) (?:back )?home$/, 'Go home'],
    [/^(?:go|step|head) (?:inside|indoors)$/, 'Go inside'],
    [/^(?:go|return|get back) to work$/, 'Go to work'],
  ];
  const label = aliases.find(([re]) => re.test(words))?.[1];
  return label ? { action: orders.find(a => a.label === label) } : null;
}

// Named openings for the authored introductions. For other meetings keep
// the spoken name in the story or the reply to a direct question. A short,
// shared opening can then be heard even without a reader on the device.
const introductions = new Map([
  ['1835:fullerton_alexander', 'Good afternoon. I’m Alexander N. Fullerton.'],
]);
const approaches = [
  'Do you need a hand finding your way?',
  'Have we met before? You look familiar.',
  'I’ve a minute to spare. What’s on your mind?',
];

function greeting(p, state, hour) {
  if (p.young) return p.age != null && p.age < 2 ? 'Ah!' : pick(['Hi!', 'Oh! Hello!', 'Look here!'], p.key);
  if (p.fire) return p.child ? 'Are you looking for someone, too?' : 'Are you all together? Have you found everyone?';
  if (p.errand?.complete) return 'Good to see you again. I’m glad we settled that little puzzle.';
  if (p.errand?.witness) return 'Back already? Well, what did you find out?';
  if (state.collected) return 'Good to see you again. Did you work out the puzzle?';
  if (state.clue) return 'Back to have another look at the ' + MARKS[state.mark].label.toLowerCase() + '?';
  if (state.visits) return pick(['There you are again!', 'I remember you. What else did you want to ask?', 'Good to see you back.'], p.key + state.visits);
  if (p.child) return pick(['Hello! Do you like riddles?', 'What are you looking for?', 'Do you want to see what I found?'], p.key);
  const hello = Number.isFinite(hour) ? hour < 5 || hour >= 18 ? 'Good evening.' : hour < 12 ? 'Good morning.' : 'Good afternoon.' : voiceLines.talk[0];
  const named = p.name && hello + ' I’m ' + p.name + '.';
  const approach = named && introductions.get(p.key) === named ? named : pick(approaches, p.key + '/approach');
  return pick([openings[p.temper] ?? 'Do you have a moment to spare?', hello, approach], p.key);
}

function working(p) {
  if (p.fair?.job) return p.fair.job.work;
  const own = personalEntries(p, 'personal').flatMap((entry) => entry.text);
  const trade = own.find((s) => /\b(I (?:command|keep the post office|taught the first school|cook,|drove cattle|work as)|opened (?:a store|the first drugstore)|keeping tavern|in the forwarding|an engineer|brought a printing press|a teamster|a young lawyer|clerk of the county court|a hired girl)\b/i.test(s));
  if (trade) return trade;
  const { callingSaid: title, worksAt } = p.facts;
  if (title === 'keeping house') return 'I keep house. By the time one meal is cleared away, it’s time to plan the next.';
  if (title === 'at home') return p.young ? 'I play!' : 'I’m at home.';
  if (title === 'at school') return 'I go to school.';
  if (title === 'asst. cr. clerk') return 'I work as a clerk.';
  if (title === 'biksmith') return p.trade?.[2] ?? '';
  if (title === 'tannery office') return 'I work in the office at a tannery.';
  if (title === 'nurse (children)' || title === 'nurse (infant)') return 'I look after the little ones.';
  if (title && title !== 'widow') {
    const job = 'I’m ' + (/^[aeiou]/i.test(title) ? 'an ' : 'a ') + title.replace(/\.$/, '') + '.';
    return p.trade ? job + ' ' + p.trade[2] : job;
  }
  if (worksAt) return 'I work at ' + worksAt.replace(/\.$/, '') + '.';
  return p.trade?.[2] ?? '';
}

// A household is not a family tree. A relation is spoken only where
// the existing story makes the connection. A boarder stays a housemate.
function household(p, question = '') {
  if (p.young || p.fire) return '';
  const words = ' ' + lower(question) + ' ';
  const names = p.facts.kin.map(k => spokenName(k.name)).filter(Boolean);
  if (question) {
    const hits = names.filter(n => words.includes(' ' + lower(n) + ' '));
    if (hits.length === 1) return hits[0] + ' and I are in the same household.';
    const shorter = names.filter(n => {
      const first = lower(n).split(' ')[0];
      return first.length > 2 && !/^(mrs|miss|unknown)$/.test(first) && words.includes(' ' + first + ' ');
    });
    return shorter.length === 1 ? shorter[0] + ' and I are in the same household.' : '';
  }
  if (!names.length) return '';
  const list = names.slice(0, 3);
  const last = list.pop();
  const who = list.length ? list.join(', ') + ' and ' + last : last;
  return 'I live with ' + who + (names.length > 3 ? ', among others.' : '.');
}

function homeLine(p) {
  const { livesAt, where } = p.facts;
  if (p.fire || p.young) return '';
  if (livesAt) return 'I live at ' + livesAt.replace(/\.$/, '') + '.';
  if (where) return 'I live ' + where.replace(/\.$/, '') + '.';
  if (p.scene === '1835') {
    const side = p.facts.roots?.side;
    if (side === 'north' || side === 'south') return 'On the ' + side + ' side of the river.';
    if (side === 'west') return 'On the west side, past the forks.';
    if (side === 'fort') return 'At the fort.';
  }
  return storyBeats(p).find(s => /\b((?:I|we) (?:live (?:on|at|in|with|by)|lodge|sleep)|the house is at)\b/i.test(s));
}

function familyLine(p, question = '') {
  const specific = lower(question).match(/\b(wife|husband|mother|father|brother|sister|child|children|son|daughter)s?\b/)?.[1];
  const head = p.facts.rel === 'head';
  const wife = p.facts.rel === 'wife';
  if (specific && ((head && specific === 'wife') || (wife && specific === 'husband'))) {
    const named = p.facts.kin.find(k => k.relationship === (wife ? 'head' : 'wife'));
    const who = spokenName(named?.name);
    if (who) return 'My ' + specific + ' is ' + who + '.';
  }
  if (head && ['son', 'daughter', 'child', 'children'].includes(specific)) {
    const match = p.facts.kin.filter(k => k.relationship === specific
      || (specific.startsWith('child') && ['son', 'daughter'].includes(k.relationship)));
    const first = spokenName(match[0]?.name);
    if (first) return 'My ' + match[0].relationship + ' is ' + first + '.';
  }
  const lines = storyBeats(p);
  const family = /\b(my (?:wife|husband|mother|father|brothers?|sisters?|family|children)|(?:we|I) have (?:a |\w+ )?child(?:ren)?|the wife of|a widow, with)\b/i;
  if (specific) {
    const kin = new RegExp('\\b' + specific + 's?\\b', 'i');
    return lines.find(s => kin.test(s) && family.test(s));
  }
  return lines.find(s => family.test(s));
}

function prompts(p, state, intent, destination, qs) {
  const choices = [];
  const add = (id, label) => {
    if (id !== intent && choices.length < 5 && !choices.some((c) => c.id === id)) choices.push({ id, label });
  };
  if (!state.story) add('story', p.young ? 'What did you find?' : 'Tell me your story');
  if (!state.clue) add('help', p.young ? 'Can you show me?' : 'Can you help me?');
  if (!p.young && state.story && state.clue && !state.collected) add('collect', 'Take the ' + MARKS[state.mark].label.toLowerCase());
  if (state.next && !/^(ask|follow):/.test(intent)) choices.push({ id: 'more', label: 'Tell me more' });
  if (p.young) {
    add('chat', 'How are you?');
    add('talk', 'Say hello');
    add('whisper', 'Can you whisper?');
    add('thanks', 'Thank you');
    return choices;
  }
  const q = qs.find((x) => x.id !== intent && !state.answered.includes(x.id));
  if (q) add(q.id, q.label);
  if (destination) add('guide', 'Show me the way');
  if (intent === 'story' || intent === 'more' || state.turns % 2) add('chat', 'How are you feeling?');
  if (!p.fire && working(p)) add('work', 'What do you do?');
  add('local', p.fire ? 'What can I do here?' : p.street.q);
  add('chat', 'How are you feeling?');
  if (choices.length < 5 && household(p)) add('household', 'Who lives with you?');
  if (choices.length < 5 && homeLine(p)) add('home', 'Where do you live?');
  if (state.story) add('story', 'Tell me your story again');
  add('thanks', 'Thank you');
  return choices;
}

export function dialogueTurn(ctx, previous, input = 'greet') {
  const p = profile(ctx);
  // Save a mark once it is shown. A later network failure while loading a
  // card must not replace an item midway through an errand.
  const old = previous?.key === p.key ? previous : {};
  // Early saves also used this flag for toddlers showing a pebble, which
  // has no corresponding clue in the Pack and cannot start an errand.
  const hasClue = old.clue === true && !(p.errand?.young && !p.errand.clue);
  const mark = hasClue && Object.hasOwn(MARKS, old.mark) ? old.mark
    : p.child ? 'stone' : p.trade?.[1] ?? pick(p.street.marks, p.key + '/mark');
  const state = {
    key: p.key, visits: count(old.visits), turns: count(old.turns) + 1, mark,
    story: old.story === true, clue: hasClue, collected: old.collected === true,
    next: p.day === old.day ? count(old.next) : 0, day: p.day,
    ask: p.day === old.day && typeof old.ask === 'string' ? old.ask : '',
    answered: p.day === old.day && Array.isArray(old.answered)
      ? old.answered.slice(-20).filter((id) => typeof id === 'string' && /^(ask|follow):/.test(id)) : [],
  };
  const prop = MARKS[mark];
  const clue = { id: 'lead:' + p.key, label: prop.clue, reply: prop.reply };
  const item = { id: 'token:' + p.key, label: prop.label, reply: prop.reply, thanks: prop.thanks };
  const requested = clean(input).length <= 240 ? namedPlace(ctx, lower(input)) : null;
  const destination = requested ?? (ctx.destination?.id && clean(ctx.destination.label) ? ctx.destination : null);
  const effects = [];
  const qs = questions(p, state);
  const job = !p.young && requestFor(input, ctx.orders);
  let intent = job ? 'request' : intentOf(input, p.street, qs, requested, prop);
  if (intent === 'more' && /^(ask|follow):/.test(old.last) && old.day === p.day) {
    const follow = qs.find((q) => q.id.startsWith('follow:') && !state.answered.includes(q.id));
    if (follow) intent = follow.id;
  }
  if (intent === 'unknown' && household(p, input)) intent = 'housemate';
  state.last = intent;
  let meet = null;
  const baby = p.age != null && p.age < 2;
  function say(lines, emotion = 'neutral', gesture = 'explain', delivery = 'talk') {
    const parts = baby ? [delivery === 'whisper' ? 'Mm.' : 'Ah!'] : Array.isArray(lines) ? [...lines] : [lines];
    return { intent, text: parts.join(' '), lines: parts, emotion, gesture, delivery,
      choices: prompts(p, state, intent, destination, state.ask === old.ask ? qs : questions(p, state)), state, effects,
      clue, item, young: p.young, grade: 'reconstructed',
      ...(meet?.person && meet.name && meet.person !== p.id ? { meet: { id: meet.person, label: meet.name } } : {}),
      ...(effects.some(e => e.type === 'guide') ? { target: destination } : {}) };
  }
  if (job) {
    if (!job.action) return say('I can’t do that just now. Is there something else you need?', 'indifferent', 'refuse');
    const { id, label } = job.action;
    return { ...say('I can do that. Shall I start now?', 'smile', 'nod'), order: { id, label } };
  }
  const answer = qs.find((q) => q.id === intent);
  if (answer) {
    state.ask = answer.ask;
    meet = answer.meet;
    if (!state.answered.includes(answer.id)) state.answered.push(answer.id);
    return say(answer.lines, 'concentration');
  }
  if (Object.hasOwn(voiceLines, intent)) {
    const [text, emotion, gesture] = voiceLines[intent];
    const young = { talk: 'Hello!', whisper: 'Shh.', shout: 'Here!', yell: 'Look!' };
    return say(p.young ? young[intent] : text, emotion, gesture, intent);
  }
  switch (intent) {
    case 'greet': {
      const text = greeting(p, state, ctx.hour);
      state.visits++;
      return say(text, p.fire ? 'scared' : p.temper === 'wary' ? 'concentration' : 'smile', 'greet');
    }
    case 'story':
    case 'more': {
      const beats = storyBeats(p);
      const idx = intent === 'more' && state.next < beats.length ? state.next : 0;
      state.story = true;
      state.next = idx + 1 < beats.length ? idx + 1 : 0;
      let line = beats[idx];
      if (idx === 0 && p.name && !p.young && !p.fire && !personalEntries(p, 'personal').length
        && !line.includes(p.name) && !/^(I'm |I am )?[A-Z][a-z]+ [A-Z]/.test(line)
        && !greeting(p, { visits: 0 }, ctx.hour).includes(p.name)) {
        line = (/^(I'm |I am )/.test(line) ? 'My name is ' : 'I’m ') + p.name + '. ' + line;
      }
      const own = personalEntries(p, 'personal')[0];
      if (idx === own?.text?.length - 1) meet = own.meet;
      const emotion = p.fire || /\b(lost|died|death|buried|grief|killed|sorrow)\b/i.test(line) ? 'sad'
        : /\b(laugh|laughed|funny)\b/i.test(line) ? 'laugh' : p.child ? 'smile' : 'concentration';
      return say(line, emotion);
    }
    case 'help':
      if (p.young) return say('See? A white line!', 'concentration', 'beckon', 'whisper');
      if (p.errand?.complete) return say(prop.thanks, 'smile');
      if (p.errand?.witness) return say('You’ve shown it to somebody? Tell me what they said.', 'concentration', 'beckon');
      if (state.collected) return say('Show the ' + prop.label.toLowerCase() + ' to someone else. I’d like to hear what they make of it.', 'smile');
      if (!state.clue) effects.push({ type: 'clue', ...clue });
      state.clue = true;
      return say(prop.hint, 'concentration', 'beckon', 'whisper');
    case 'collect':
      if (p.young) return say('I’m keeping it!', 'indifferent', 'refuse');
      if (state.collected) return say('I had just the one. You took it, remember?', 'surprise', 'refuse');
      if (!state.story || !state.clue) return say(!state.story
        ? 'Wait just a moment. Let me tell you my story first.' : 'There’s a little puzzle to it. Let me show you what to look for first.', 'indifferent', 'refuse');
      state.collected = true;
      effects.push({ type: 'collect', ...item });
      return say(prop.give, 'smile', 'offer');
    case 'guide':
      if (!destination || p.young) return say(p.young ? 'I don’t know.' : 'I’m not sure which way you mean. I’d hate to send you astray.', 'indifferent', 'refuse');
      effects.push({ type: 'guide', id: destination.id, label: destination.label });
      return say(direction(ctx.here, destination), 'concentration', 'point');
    case 'chat': {
      if (p.young) return say('I’m fine!', 'laugh');
      if (p.fire) return say('Frightened. It’s a comfort to hear a friendly voice.', 'scared', 'beckon', 'whisper');
      if (p.child) return say('I was getting bored. Could we play a guessing game?', 'smile');
      const words = lower(input);
      const mood = /\b(angry|mad)\b/.test(words) ? 'mad' : /\bsad\b/.test(words) ? 'sad'
        : /\bhappy\b/.test(words) ? 'smile' : /\blaugh\b/.test(words) ? 'laugh' : null;
      if (/\b(afraid|scared)\b/.test(words)) return say('I start at every noise when I’m uneasy. It helps to have someone near.', 'scared', 'beckon', 'whisper');
      const [emotion, text] = feelings.find(([e]) => mood === e) ?? pick(feelings, p.key + '/mood/' + state.visits);
      return say(text, emotion, 'explain', emotion === 'sad' ? 'whisper' : 'talk');
    }
    case 'name':
      if (p.name) return say('I’m ' + p.name + '.', 'smile', 'greet');
      if (p.fair?.job) return say(p.fair.job.work, 'smile', 'greet');
      return say(p.young ? 'Me!' : 'Just someone passing through. What can I do for you?', 'smile', 'greet');
    case 'age':
      if (p.facts.age != null) return say('I’m about ' + p.facts.age + '.', 'smile');
      break;
    case 'work': {
      const line = working(p);
      if (line) return say(line, 'concentration');
      if (p.child) return say(p.young ? 'I play!' : p.street.child, 'smile');
      break;
    }
    case 'roots': {
      const line = storyBeats(p).find((s) => /\b(born|came (?:to Chicago|here|from)|grew up|family is of)\b/i.test(s));
      if (line) return say(line, 'concentration');
      break;
    }
    case 'home': {
      const line = homeLine(p);
      if (line) return say(line, 'concentration');
      break;
    }
    case 'housemate':
      return say(household(p, input), 'smile');
    case 'household': {
      const line = household(p);
      if (line) return say(line, 'smile');
      break;
    }
    case 'family': {
      const line = familyLine(p, input);
      if (line) return say(line, 'concentration');
      break;
    }
    case 'local':
      if (p.fire && p.young) return say('Look!', 'scared', 'point', 'yell');
      if (p.fire) return say('Look around you. Is there anyone here who has been separated from their family?', 'scared', 'beckon');
      return say(p.young ? 'Look!' : p.street.reply, 'smile', 'explain');
    case 'decline':
      return say(p.young ? 'All right.' : 'Of course. We can leave it there.', 'neutral', 'greet');
    case 'thanks':
      return say(p.young ? 'Bye!' : pick(['You’re welcome.', 'Glad to be of service.', 'Good luck to you.'], p.key), 'smile', 'greet');
  }
  return say(p.young ? 'I don’t know.' : pick(['That I can’t tell you. What else would you like to know?',
    'I’d only be guessing. Is there something else I can help you with?', 'I’m afraid I can’t answer that one.'], p.key + state.turns), 'indifferent', 'refuse');
}
