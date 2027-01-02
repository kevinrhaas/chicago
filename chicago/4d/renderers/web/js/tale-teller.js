// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-3553: "Tell me a story" and "Ask a question" for everyone you can greet, in every year.
 * Joins the shared Interact engine (interact.js `extend`): wherever a person offers Greet, Tell
 * me a story and Ask a question follow it. The person stops, turns to you, waves, and talks
 * while the card is open. Each comes to you in their own temper, from their own history
 * (tales.js personaOf), and that temper leans which stories and questions they offer.
 *
 * main.js hands in what it alone knows (the scene, where the data is, the HUD, Find);
 * the stories and the memory of what you heard are tales.js, the questions asks.js, the cards
 * tale-card.js and ask-card.js.
 */

import { createTales, personaOf, mannerOf, lifeOf } from './tales.js';
import { createTaleCard } from './tale-card.js';
import { createAsks } from './asks.js';
import { createAskCard } from './ask-card.js';

import { TALE_ACTION, ASK_ACTION, LIFE_ACTION, storyAction, askAction, lifeAction, withStory } from './tale-actions.js';
export { TALE_ACTION, ASK_ACTION, LIFE_ACTION, storyAction, askAction, lifeAction, withStory };
const TALK_S = 30;                     // the teller's mouth moves this long, then rests

const FEMALE = /woman|girl|lady|wife|mrs|miss|maid|flynn_mary|frances|christine|mattie/i;

/** A figure's sex as best the drawn body tells it, for one the library has no row for. */
function sexOf(thing) {
  const a = thing.actor;
  const s = a?.person?.sex ?? a?.identity?.person?.sex;
  if (s === 'f' || s === 'female') return 'f';
  if (s === 'm' || s === 'male') return 'm';
  const asset = a?.instance?.appearance?.asset_id ?? a?.assetId ?? '';
  return FEMALE.test(asset) || /^(Mrs\.?|Miss)\b/.test(thing.name ?? '') ? 'f' : 'm';
}

/**
 * @param {object} o
 * @param {ReturnType<import('./interact.js').createInteractions>} o.interactions
 * @param {string} o.scene                     '1812' | '1835' | '1904'
 * @param {string} o.base                      the URL data/tales/ is served at
 * @param {() => string|null} [o.date]         the scene date now (ISO)
 * @param {(text: string) => void} [o.say]
 * @param {(id: string) => (true|string)} [o.canFind]
 * @param {(id: string) => void} [o.find]
 * @param {Document} [o.doc]
 * @param {(personId: string) => Promise<object|null>} [o.record]   T-3929: a person's record, read
 * @param {(thing: object, model: object|null, lib: object) => Promise<object>} [o.cast]   same age and voice hints as Talk
 * @param {() => boolean} [o.soundOn]   whether speech is audible
 * @param {() => Promise<void>} [o.enable]   wake speech from a player gesture
 * @param {() => ({ speak: (personId: string, texts: string[]) => Promise<boolean>, stop: () => void }|null)} [o.voice]
 *        T-3553 (the owner, 2026-11-30: "voice answers and stories from everyone"): the scene's
 *        street talk, which says a story or an answer aloud where its words are recorded
 */
export function createTaleTeller({ interactions, scene, base, date = () => null, say = () => {},
  canFind = () => true, find = () => {}, doc = globalThis.document, fetchJson = null, storage, record = null,
  voice = () => null, soundOn = null, enable = () => {}, cast = null } = {}) {
  const tales = createTales({ scene, base, date, fetchJson, ...(storage !== undefined ? { storage } : {}) });
  let talking = null, quiet = 0, hints = null, visit = 0;
  // The figure told to goes with the words, for one the layer knows by no id (a figure of the crowd).
  const said = async (personId, texts, o) => {
    try { return await voice()?.speak?.(personId, texts, { ...hints, ...o, actor: talking }); }
    catch { return false; }
  };
  const hush = () => {
    try { voice()?.stop?.(); } catch { /* nothing was being said */ }
    clearTimeout(quiet);
    talking?.actions?.setTalk?.(false);
    talking = null;
    hints = null;
  };
  // The next story or question can arrive while an earlier biography is
  // waiting on its record or cast. A closed card must not reopen either.
  const closed = () => { visit++; hush(); };
  const talk = (thing, casting = null) => {
    hush();
    talking = thing.actor ?? null;
    hints = casting;
    talking?.actions?.setTalk?.(true);
    quiet = setTimeout(() => { talking?.actions?.setTalk?.(false); }, TALK_S * 1000);
  };
  const idOf = (thing) => thing.personId ?? thing.actor?.personId ?? String(thing.id).replace(/^person:/, '');
  // All three cards use Talk's profile. A record can be missing for a
  // passer-by, in which case the drawn figure and the library supply hints.
  async function resolveCast(thing, lib, model) {
    if (!cast) return null;
    try {
      if (model === undefined && record) model = await Promise.resolve().then(() => record(idOf(thing))).catch(() => null);
      return await cast(thing, model ?? null, lib);
    } catch { return null; }
  }
  let asked = null;
  const card = createTaleCard({ doc, canFind,
    find: (id) => { card.close(); find(id); },
    another: () => { if (asked) void tell(asked); },
    closed,
    readFull: true,
    reader: soundOn ? { soundOn, enable, prime: () => voice()?.primeReply?.(), stop: () => voice()?.stop?.() } : null,
    said,
  });
  const asks = createAsks({ scene, load: () => tales.load(), date, ...(storage !== undefined ? { storage } : {}) });
  const askCard = createAskCard({ doc, canFind,
    find: (id) => { askCard.close(); find(id); },
    answered: (pid, askId) => asks.asked(pid, askId),
    closed,
    record,
    quiet: () => voice()?.stop?.(),
    said: (id, texts, options) => said(id, texts, { ...options, questionCard: true }),
  });
  async function tell(thing) {
    const turn = ++visit;
    const personId = idOf(thing);
    const sex = sexOf(thing);
    let got = null;
    try { got = await tales.tell(personId, { sex }); } catch { if (turn === visit) say('Stories could not be loaded just now'); return null; }
    if (turn !== visit) return null;
    if (!got) { say(thing.name ? `${thing.name} has no story just now` : 'No story just now'); return null; }
    const lib = await tales.load();
    const casting = await resolveCast(thing, lib);
    if (turn !== visit) return null;
    asked = thing;
    askCard.close();
    talk(thing, casting);
    const persona = personaOf(lib, personId, sex);
    card.show({ teller: thing.name, personId, tale: got.tale, own: got.own, persona,
      manner: mannerOf(lib, persona, `${personId}:${got.tale.id}`) });
    return got;
  }
  /** Tell me your story (Kevin 2026-12-09): their own life. Kevin 2026-12-11 (Dr. William Dunne,
   *  then Delia Drew: "it seemed more like it was a generic story"): told from their own record
   *  first, with the scene's segments for colour (life-story.js), wherever the scene's library
   *  files lives (`life_classes`, 1871); in other years from the record's facts alone (T-4172),
   *  or else cut from the segments alone (tales.js lifeOf).
   *  Only someone with no record and no segments tells a story of their times, and says so. */
  async function life(thing) {
    const turn = ++visit;
    const personId = idOf(thing);
    let lib = null;
    try { lib = await tales.load(); } catch { if (turn === visit) say('Stories could not be loaded just now'); return null; }
    if (turn !== visit) return null;
    let own = null, model = null;
    if (record) {
      const [{ lifeStory }, found] = await Promise.all([import('./life-story.js'), Promise.resolve(record(personId)).catch(() => null)]);
      model = found;
      own = lifeStory(lib, model, { date: date(), sex: sexOf(thing) });
      // T-4172 (L18): every year's people tell their own record too, where the record says where they come from and at least two
      // things more; a thinner record, as before.
      // T-4186: 1812's named people in their own words, its camp people from their histories, and
      // 1835's households from their roots (where they came from, when and why).
      if (!lib?.life_classes?.work && !own?.enough) own = null;
    }
    // T-4185: a figure of the crowd, from its stand-in's kind of life.
    if (!own && /^extra:/.test(personId)) own = (await import('./life-story.js')).extraLife(lib, personId, { date: date() });
    own ??= lifeOf(lib, personId, date());
    if (turn !== visit) return null;
    if (!own) {
      const got = await tell(thing);
      if (got) say(`${thing.name || 'They'} would rather tell you a story of the town`);
      return got;
    }
    const casting = await resolveCast(thing, lib, model);
    if (turn !== visit) return null;
    asked = thing;
    askCard.close();
    talk(thing, casting);
    const persona = personaOf(lib, personId, sexOf(thing));
    card.show({ teller: thing.name, personId, tale: own, own: true, life: true, persona,
      manner: mannerOf(lib, persona, `${personId}:life`) });
    return { tale: own, own: true, life: true };
  }
  async function ask(thing) {
    const turn = ++visit;
    const personId = idOf(thing);
    const sex = sexOf(thing);
    let got = null;
    try { got = await asks.offer(personId, { sex }); } catch { if (turn === visit) say('Questions could not be loaded just now'); return null; }
    if (turn !== visit) return null;
    if (!got.asks.length) { say(thing.name ? `${thing.name} has nothing to say just now` : 'Nothing to say just now'); return null; }
    const casting = await resolveCast(thing, got.lib);
    if (turn !== visit) return null;
    card.close();
    talk(thing, casting);
    askCard.show({ teller: thing.name, personId, persona: got.persona, asks: got.asks, done: got.done,
      manner: (askId) => mannerOf(got.lib, got.persona, `${personId}:${askId}`) });
    return got;
  }
  interactions.extend?.((thing, actions) => withStory(thing, actions, (t) => { void tell(t); }, (t) => { void ask(t); }, (t) => { void life(t); }));
  return { tales, card, tell, asks, askCard, ask, life };
}
