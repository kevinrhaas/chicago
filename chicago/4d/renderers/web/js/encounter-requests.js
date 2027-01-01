// SPDX-License-Identifier: GPL-3.0-or-later
// Resolve a visitor's submitted words against the same choices as Talk. This
// module never sees model output as input, mutates the journal or starts a job.
import { dialogueTurn, isYoungSpeaker } from './encounter-dialogue.js';
import { MARKS } from './encounter-repertoire.js';
import { isExtra } from './stand-ins.js';

const ask = input => ({ kind: 'ask', input });
const blocked = reason => ({ kind: 'blocked', reason });
const unavailable = () => blocked('That request isn’t available here. Check the choices below.');
const checkPack = () => blocked('Check your Pack for the object and the next person to speak to.');
const words = s => String(s ?? '').normalize('NFKC').toLowerCase().replace(/['’]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const preview = (who, text) => dialogueTurn(who, who.errand?.state, text);
const negative = /\b(?:no|not|never|dont|didnt|cant|cannot|wont|wouldnt|shouldnt|couldnt|cancel|instead|maybe|perhaps|suppose|imagine|pretend|if|unless|or)\b/;

// Keep the whole sentence anchored. Speech recognition may add commas,
// contractions, punctuated initials in names and a final question mark.
function requestWords(text) {
  if (typeof text !== 'string' || text.length > 240) return '';
  const raw = text.normalize('NFKC').trim().replace(/[.!?]+$/, '')
    .replace(/\b([A-Z]|Mr|Mrs|Ms|Dr|St)\.(?=\s)/gi, '$1');
  if (/[^\p{L}\p{M}\p{N} '’,&-]/u.test(raw)) return '';
  const s = words(raw).replace(/ (?:please|thanks|thank you)$/, '');
  if (negative.test(s) || /\bstop\b/.test(s) && !/\bnext (?:trek )?stop$/.test(s)) return '';
  return s.replace(/^(?:please )?(?:(?:could|can|would|will) you )?(?:please )?/, '');
}

const aliases = {
  paper: ['paper'], swatch: ['cloth', 'sample'], stone: ['pebble', 'stone'], cord: ['cord'],
  guide: ['plan', 'page', 'guide page'], card: ['card'], ticket: ['ticket', 'stub'],
  wood: ['stick', 'tally'], chalk: ['scrap', 'chalk'], ribbon: ['ribbon'],
};
function objectRef(text) {
  const name = text.replace(/^(?:the|this|that|a|an|your|my) /, '');
  if (/^(?:it|that|this|object|item|token|keepsake)$/.test(name)) return 'any';
  return Object.keys(MARKS).find(key => name === words(MARKS[key].label) || aliases[key]?.includes(name));
}

function sameRow(who, row) {
  return row?.id && row.state?.key === who.scene + ':' + row.id;
}

function canShow(who, row) {
  return sameRow(who, row) && !row.young && !row.complete && row.state.collected && row.state.story
    && row.clue?.id === 'lead:' + row.state.key && row.item?.id === 'token:' + row.state.key
    && Object.hasOwn(MARKS, row.state.mark) && row.item.label === MARKS[row.state.mark].label;
}

// Match what was actually recorded. A speaker can omit a middle initial
// or use a surname, but generic roles and groups keep their complete label.
function namesPerson({ id, name }, spoken) {
  if (words(name) === spoken) return true;
  if (isExtra(id) || String(id).startsWith('role:')) return false;
  if (typeof name !== 'string' || !/^\p{Lu}[\p{L}’'-]+ (?:\p{Lu}\.? )*\p{Lu}[\p{L}’'-]+$/u.test(name)
    || /^(?:the|an?|someone|person|passerby|visitor|unknown|unidentified|unnamed)\b/i.test(name)) return false;
  const parts = words(name).split(' ');
  const last = parts.at(-1);
  return spoken === parts[0] || spoken === parts[0] + ' ' + last
    || spoken.replace(/^(?:mr|mrs|miss|ms|dr) /, '') === last;
}

function lastInspection(who) {
  const prior = who.previous?.intent === 'witness' && who.previous.row;
  return canShow(who, prior) && prior.id !== who.personId && prior.witness?.id === who.personId ? prior : null;
}

function justRead(who, ref) {
  return who.previous?.state?.last === 'reading'
    && (ref === 'any' || who.previous.text === MARKS[ref]?.reply);
}

// The owner's own object and earlier inspections disappear from the
// exchange menu. They still count when deciding what the visitor meant,
// even after a repeated reading or a declined ambiguous handoff.
function alreadyKnown(who, ref, from) {
  const fits = row => sameRow(who, row) && row.item && (ref === 'any' || ref === row.state.mark)
    && (!from || namesPerson(row, from));
  if (who.errand?.id === who.personId && fits(who.errand)) return true;
  return who.inspected?.some(row => row.witness?.id === who.personId && fits(row));
}

// A name can narrow a request but never authorizes an exchange. Even when a
// preferred object is first in the UI, require a unique live row by its ID.
function exchangeFor(who, rows, returning, ref, from) {
  if (isYoungSpeaker(who)) return unavailable();
  const matches = rows.filter(row => {
    if (!canShow(who, row) || (ref !== 'any' && row.state.mark !== ref)) return false;
    if (returning) {
      if (row.id !== who.personId || !row.witness?.id || row.witness.id === row.id
        || !canShow(who, who.errand) || who.errand.id !== row.id || who.errand.witness?.id !== row.witness.id) return false;
    } else if (row.id === who.personId || row.witness) return false;
    return !from || namesPerson(returning ? row.witness : row, from);
  });
  if (matches.length > 1) return blocked('More than one object fits. Choose the one you mean below.');
  return matches.length ? { kind: 'exchange', id: matches[0].id } : checkPack();
}

function exchangeWords(s, who, rows, addressed) {
  const answer = s.match(/^(?:i|ive|i have) (?:heard back|got (?:word|an answer|a reply)) from (.+)$/);
  if (answer) return addressed ? checkPack() : exchangeFor(who, rows, true, 'any', answer[1]);
  const report = s.match(/^(?:(?:i |ive |i have )?(?:bring|brought|bringing) (?:back )?(?:word|news|the answer|the reply)(?: back)?|i(?:ve got| have) (?:word|news|the answer|the reply)|im back with (?:word|news|the answer))(?: from (.+))?$/);
  if (report) {
    if (!report[1] && /\bnews$/.test(s)) return null;
    return addressed ? checkPack() : exchangeFor(who, rows, true, 'any', report[1]);
  }

  const giveBack = s.match(/^(?:(?:can i |may i |id like to |let me |ill )?(?:return|give you back|bring back) (.+)|(?:give|bring) (.+) back(?: to you)?)$/);
  if (giveBack) {
    const ref = objectRef(giveBack[1] || giveBack[2]);
    if (ref) return addressed ? checkPack() : exchangeFor(who, rows, true, ref);
  }

  const here = s.match(/^(?:heres|here is) (.+)$/);
  const show = here || s.match(/^(?:(?:can i |could i |may i |id like to |let me |ill )?(?:show|offer) you|show|inspect|examine|look at|take a look at|have a look at|what do you (?:make|think) of) (.+)$/);
  if (show) {
    // "Page from a guide" is itself the name of one of the objects.
    const suffix = !objectRef(show[1]) && show[1].match(/^(.+) from (.+)$/);
    const noun = suffix ? suffix[1] : show[1];
    const ref = objectRef(noun);
    if (!ref) return null;
    if (noun.startsWith('your ') || (addressed && (here || /^(?:show|offer)\b/.test(s)))) return checkPack();
    // "Here it is" doesn't say what is being handed over. A return to
    // the owner also needs a separate, explicit report from the visitor.
    if (here) {
      if (ref === 'any' || !/^(?:the|this|that|my) /.test(noun)) return null;
      if (!suffix && / plan$/.test(noun)) return null;
    }
    // "What do you think of paper?" is not an offer of a folded paper.
    const opinion = s.startsWith('what ');
    if (opinion && (ref === 'any' || (!suffix && !/^(?:this|that) /.test(noun)
      && noun.replace(/^the /, '') !== words(MARKS[ref].label)))) return null;
    // Once examined, that item disappears from exchangesFor. Don't let an
    // immediate follow-up silently select someone else's matching object.
    const prior = lastInspection(who);
    if (prior && (ref === 'any' || ref === prior.state.mark) && (!suffix || namesPerson(prior, suffix[2]))) {
      return opinion ? ask('inspect') : checkPack();
    }
    if (alreadyKnown(who, ref, suffix?.[2]) || (!suffix && justRead(who, ref))) return checkPack();
    if (opinion && !rows.some(row => row.id !== who.personId && row.state?.mark === ref)) return null;
    return exchangeFor(who, rows, false, ref, suffix?.[2]);
  }
  return null;
}

function takeWords(s, who, own) {
  const take = s.match(/^(?:(?:ill |let me |id like to |(?:can|may|could) i )?(?:take|collect|accept)|(?:can|may|could) i (?:have|carry)|ill carry|(?:give|hand|pass) me) (.+)$/);
  const ref = /^(?:take|collect)$/.test(s) ? 'any' : take && objectRef(take[1]);
  if (!ref) return null;
  if ((ref === 'any' && who.previous?.order) || take?.[1].startsWith('my ')) return checkPack();
  if (isYoungSpeaker(who)) return unavailable();
  if (!own || (ref !== 'any' && ref !== own.state.mark)) return checkPack();
  if (!own.state.story || !own.clue || own.item) return ask('purpose');
  return preview(who, 'collect').effects.some(e => e.type === 'collect') ? ask('collect') : checkPack();
}

const jobPhrases = [
  [/^(?:fetch|bring|get|draw) (?:me |us )?(?:some |the |a (?:bucket|pail|glass) of )?water$/, 'Fetch water'],
  [/^(?:carry|lift|move|take) (?:the |my |this |these |a |some )?(?:box|boxes|goods|crates?|loads?|packages?|parcels?)$/, 'Carry goods'],
  [/^(?:sweep|sweep up|sweep (?:this |the )?(?:room|floor))$/, 'Sweep'],
  [/^(?:do (?:the |my )?laundry|wash (?:the |my )?clothes)$/, 'Do the washing'],
  [/^(?:cook|cook (?:some |the )?food|prepare (?:a |the )?meal)$/, 'Prepare food'],
  [/^mend and repair$/, 'Mend and repair'],
  [/^(?:stand guard|keep a lookout|stand watch)$/, 'Keep watch'],
  [/^(?:go|step|head) (?:back )?(?:inside|indoors)$/, 'Go inside'],
  [/^(?:go|return|head|get) (?:back )?to work$/, 'Go to work'],
];

// Resolve the menu label. dialogueTurn proposes the action. Only the UI
// may confirm a specific proposal, rechecking its ID at that time.
function jobWords(s, who) {
  const task = s.replace(/^help me /, '').replace(/ (?:for me|for us)$/, '');
  const orders = who.orders ?? [];
  const exact = orders.find(a => words(a.label) === task);
  const label = exact?.label || jobPhrases.find(([pattern]) => pattern.test(task))?.[1];
  if (!label && !/^(?:sweep|carry|lift|move|fetch|bring|draw|get|take|go|head|walk|return|step)\b/.test(task)) return null;
  const offer = preview(who, label || task);
  if (!label && offer.intent !== 'request') return null;
  if (!offer.order?.id || orders.filter(a => words(a.label) === words(offer.order.label)).length !== 1) return unavailable();
  return ask(offer.order.label);
}

function directions(s, who) {
  const trek = /^(?:(?:(?:where|what)(?:s| is| are)|(?:show|tell) me|how do i get to) (?:my |the |our )?next (?:trek )?(?:stop|goal|waypoint)|help me with (?:the |my )?trek)$/.test(s);
  const next = /^(?:where to next|which way (?:should|do|can) i go(?: next)?|(?:tell|show) me where to go(?: next)?)$/.test(s);
  const direct = /^(?:guide(?: me| us)?|which way|(?:give me )?(?:some )?directions|(?:show|tell) (?:me|us) the way|point (?:me|us|the way)(?: in the right direction)?|lead (?:me|us)|where (?:should|do|can) i go(?: next)?|im lost|help me find my way)$/.test(s);
  if (trek || direct || next) {
    if (trek && !who.destination?.trek) return unavailable();
    return preview(who, 'guide').target ? ask('guide') : unavailable();
  }
  // A reminder should repeat the last live route, never start a new one
  // toward the nearest landmark if the prior destination has gone away.
  const previous = who.previous?.state;
  const referred = previous?.place && previous.key === who.errand?.state?.key && previous.place === who.errand?.state?.place;
  if (/^(?:which way (?:was it|was that)|where (?:was that|is that)|wheres that)(?: again)?$/.test(s)) {
    return referred ? ask('where') : null;
  }
  if (/^how (?:can|do|would|should) i get there(?: from here| again)?$/.test(s)) s = 'how do i get there';
  const there = /^(?:show me the way|take me|lead me|guide me|how do i get) there$/.test(s);
  const named = s.match(/^(?:where (?:is|are|do i find)|wheres|(?:tell me )?how (?:do |can )?(?:i )?(?:get to|reach|find)|(?:give me |can i get )?directions to|(?:show|tell) me (?:the way|how to get) to|(?:the |which )?way to|(?:guide|take|point|lead) me to|help me (?:find|get to|reach)|show me) (.+)$/);
  if (!there && !named) return null;
  if (there && !referred) return unavailable();
  const input = there ? s : 'Which way to ' + named[1] + '?';
  const turn = preview(who, input);
  if (turn.target) return ask(input);
  if (there) return unavailable();
  // "Where is your home?" and similar questions remain ordinary dialogue.
  return /^(?:where|wheres|how|what|show me (?!the way))\b/.test(s) ? null : unavailable();
}

const requests = [
  [/^(?:tell me (?:a |the |your )?(?:life )?story(?: again)?|(?:share|tell) (?:your |a )?story(?: with me)?|(?:can|may|could) i hear (?:your |a )?story|id like to hear your story|tell me about (?:yourself|your life)|whats your story|what is your story|story)$/, 'story'],
  [/^(?:continue (?:the|your) story|go on with your story|resume(?: your story)?|pick up where you left off)$/, 'resume'],
  [/^(?:tell me )?(?:another story|a different story)$/, 'another'],
  [/^(?:tell me more|go on|what happened next|and then|continue)$/, 'more'],
  [/^(?:repeat(?: that| yourself)?|say (?:that|it) again|what did you (?:just )?say|pardon)$/, 'repeat'],
  [/^(?:who are you|what is your name|whats your name|introduce yourself)$/, 'name'],
  [/^(?:what do you do(?: for (?:work|a living))?|whats your (?:trade|job)|what is your (?:trade|job))$/, 'work'],
  [/^(?:whisper(?: to me)?|quietly|softer|(?:speak|talk) (?:more )?(?:softly|quietly)|lower your voice|keep your voice down)$/, 'whisper'],
  [/^(?:shout(?: to me)?|louder|speak up|call out|call to me|(?:speak|talk) (?:a little )?louder|raise your voice)$/, 'shout'],
  [/^(?:yell(?: a warning)?|scream|warn me|shout a warning)$/, 'yell'],
  [/^(?:talk|speak|normal voice|speak normally|talk normally|say hello|greet me)$/, 'talk'],
  [/^(?:laugh|give me a laugh)$/, 'laugh'],
  [/^(?:sound happy|speak happily)$/, 'happy'],
  [/^(?:sound sad|speak sadly)$/, 'sad'],
  [/^(?:sound angry|speak angrily)$/, 'angry'],
  [/^(?:sound scared|sound afraid)$/, 'scared'],
  [/^(?:give me|show me|tell me|offer me|lend me) (?:a |an |the |some )?(?:clue|hint|hand|help|errand|task|mission|quest)$/, 'help'],
  [/^(?:help|help me|i need (?:your |some )?help|give me a hand|lend me a hand|what can i do|how can i help(?: you)?|(?:may|can|could) i help(?: you)?|do you need (?:a hand|help)|do you have (?:an? |any )?(?:errands?|tasks?|work|missions?|quests?)(?: for me)?|any (?:errands|work|tasks) for me)$/, 'help'],
  [/^(?:help me with|i need help with|what (?:is|about)|whats) (?:(?:this|my|the|your|a) )?(?:errand|mission|quest|task|puzzle)$/, 'help'],
  [/^(?:(?:repeat|remind me (?:of|about)|what (?:is|was)|whats|explain|whisper|can i see) (?:your |the |that |my )?(?:clue|hint|mark|puzzle)(?: again)?|what does (?:the|that) (?:clue|mark) mean|(?:say|show me) the clue again)$/, 'inspect'],
  [/^(?:what (?:do|should|can|am) i (?:supposed to )?do (?:with (?:it|this|that)|about (?:this|the) (?:errand|mission))|what(?:s| is) (?:this|it) for|what (?:did|does) (?:the witness|they) (?:say|think)|who(?:s| is| was) the witness)$/, 'purpose'],
];

/** Only call this on a submitted visitor utterance. Pass refreshed Talk
 * context and exchangesFor(...), not a model's completion or UI transcripts.
 * null leaves an ordinary question for the selected conversation mode. */
export function encounterRequest(text, who, exchanges = []) {
  const s = requestWords(text);
  if (!s || !who?.personId || !who.scene) return null;
  const own = sameRow(who, who.errand) && who.errand.id === who.personId ? who.errand : null;
  if (/^(?:why|why (?:does (?:it|that|this) matter|is (?:it|that|this) (?:so )?important)(?: to you)?|why do you (?:ask|care))$/.test(s)
    && preview(who, 'interest').intent === 'interest') return ask('interest');
  // "Could you take it?" asks the other person to receive something.
  // It is not the visitor accepting the offered object.
  const addressed = /^(?:please )?(?:can|could|will|would) you\b/.test(words(text));
  if (addressed && /^(?:take|accept|collect)(?:$| )/.test(s)
    && (!s.includes(' ') || objectRef(s.slice(s.indexOf(' ') + 1)))) return checkPack();
  const explain = s.match(/^(?:show me|tell me about|what can you tell me about|(?:can|could|may) i (?:see|have another look at|take another look at)|what (?:is|was)|whats) (.+?)(?: again)?$/);
  if (explain) {
    const ref = objectRef(explain[1]);
    const prior = lastInspection(who);
    if (prior && (ref === 'any' || ref === prior.state.mark)) return ask('inspect');
    if (ref && justRead(who, ref) && preview(who, 'repeat').intent === 'repeat') return ask('repeat');
    if (ref === 'any' && own?.clue && ['help', 'inspect', 'collect', 'purpose'].includes(who.previous?.intent)) return ask('inspect');
    if (ref && ref !== 'any' && ref === own?.state.mark && !prior) return ask('inspect');
  }
  const exchange = exchangeWords(s, who, exchanges, addressed);
  if (exchange) return exchange;
  const take = takeWords(s, who, own);
  if (take) return take;
  const job = jobWords(s, who);
  if (job) return job;
  const route = directions(s, who);
  if (route) return route;

  // The witness's own errand is unrelated to the paper in their hand.
  // Preserve the return link through a repeat, but only for a live report.
  const read = justRead(who, 'any') && who.inspected?.find(row =>
    row.id === who.previous.readingFrom && row.witness?.id === who.personId && canShow(who, row));
  const purpose = s.match(/^what (?:should|can|do) i do with (.+?)(?: now| next)?$/);
  if (purpose) {
    const ref = objectRef(purpose[1]);
    if (read && (ref === 'any' || ref === read.state.mark)) return ask('repeat');
    if (ref && (ref === 'any' || ref === (lastInspection(who)?.state.mark ?? own?.state.mark))) return ask('purpose');
  }
  const about = s.match(/^who (?:else )?(?:can help(?: me| us)? with (.+)|(?:do|can|should|could) i show (.+) to(?: next)?)$/);
  if (about) {
    const task = /^(?:(?:this|my|the) )?(?:errand|task|clue|mission|quest|puzzle)$/.test(about[1]);
    const ref = task ? 'any' : objectRef(about[1] || about[2]);
    if (!ref) return null;
    if (ref !== 'any' && ref !== own?.state.mark) return checkPack();
  }
  if (about || /^(?:who (?:else )?(?:can help(?: me| us)?|(?:do|can|should|could) i (?:ask|talk to|speak to))|where (?:can|do) i find a witness|find (?:me )?a witness|i need a witness)$/.test(s)) {
    if (canShow(who, own) && !own.witness && !isYoungSpeaker(who)) return { kind: 'witness' };
    return ask('purpose');
  }
  if (/^(?:what(?:s| is) (?:my |the )?next step|whats? next|what now|what (?:do|should|can|am) i (?:supposed to )?do(?: now| next)|(?:tell|remind) me what (?:to|i should) do(?: next)?|what do you want me to do)$/.test(s)) {
    if (read) return ask('repeat');
    if (lastInspection(who)) return ask('purpose');
    return ask(who.destination?.trek && (!own?.clue || own.complete) && !isYoungSpeaker(who) ? 'guide' : 'purpose');
  }

  for (const [re, input] of requests) {
    if (!re.test(s)) continue;
    if (input === 'purpose' && read) return ask('repeat');
    if (['repeat', 'more', 'resume', 'another'].includes(input)) {
      if (!who.previous && (input === 'repeat' || input === 'more')) return null;
      if (preview(who, input).intent === 'unknown') return null;
    }
    return ask(input);
  }
  return null;
}

// Unmatched Talk questions still benefit from the broad original parser for
// facts, occupations and authored questions. A stray word like "help" in a
// hypothetical may never grant a clue, select a route or propose an order.
export function safeTalkInput(text, who) {
  // The empty string asks for a household list in some older dialogues.
  if (typeof text !== 'string' || !text.trim() || !who?.personId || text.length > 240) return '?';
  const turn = preview(who, text);
  if (turn.effects.length || turn.order || ['collect', 'request', 'guide', 'whisper', 'shout', 'yell'].includes(turn.intent)) return '?';
  if (['help', 'story'].includes(turn.intent)
    && (!requestWords(text) || /\b(?:why|whether|might|should they|does he|does she)\b/.test(words(text)))) return '?';
  return text;
}
